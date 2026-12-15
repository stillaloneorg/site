import { Hono } from "hono";
import type { NotFoundHandler } from "hono";
import { now, type AccountEnv } from "../accounts/session";
import { notFoundHandler } from "../pages/routes";
import { catalogue, integer, unitId } from "./catalogue";

type AccessBindings = {
  ENVIRONMENT: string;
  MC_ACCESS_TEAM_DOMAIN?: string;
  MC_ACCESS_AUD?: string;
  MC_ACCESS_CLIENT_ID?: string;
};

const headers = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" };
const base64url = /^[A-Za-z0-9_-]+$/;
const cursorPattern = /^[A-Za-z0-9_-]{1,400}$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const rs256 = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
const rowLimit = 5_000;

function decode(part: string) {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), byte => byte.charCodeAt(0));
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

type Key = JsonWebKey & { kid?: string };
let keptKeys: { team: string; expires: number; keys: Key[] } | undefined;

async function fetchKeys(team: string) {
  const response = await fetch(`${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(3000), redirect: "error" });
  if (!response.ok) throw new Error("Access certs unavailable");
  const { keys } = await response.json<{ keys: Key[] }>();
  if (!Array.isArray(keys)) throw new Error("Invalid Access certs");
  keptKeys = { team, expires: now() + 600, keys };
  return keys;
}

async function authorised(request: Request, env: AccessBindings) {
  const { MC_ACCESS_TEAM_DOMAIN: team, MC_ACCESS_AUD: audience, MC_ACCESS_CLIENT_ID: client } = env;
  if (env.ENVIRONMENT !== "production" || request.method !== "GET"
    || typeof team !== "string" || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(team)
    || typeof audience !== "string" || !audience.trim() || typeof client !== "string" || !client.trim()) return false;
  const parts = request.headers.get("Cf-Access-Jwt-Assertion")?.split(".");
  if (parts?.length !== 3 || !parts.every(part => base64url.test(part))) return false;
  const [header, payload, signature] = parts;
  try {
    const { alg, kid } = JSON.parse(decoder.decode(decode(header)));
    if (alg !== "RS256" || typeof kid !== "string" || !kid) return false;
    const keys = keptKeys?.team === team && now() < keptKeys.expires ? keptKeys.keys : await fetchKeys(team);
    const jwk = keys.find(key => key?.kid === kid) ?? (await fetchKeys(team)).find(key => key?.kid === kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, rs256, false, ["verify"]);
    if (!await crypto.subtle.verify(rs256, key, decode(signature), encoder.encode(`${header}.${payload}`))) return false;
    const { iss, aud, exp, nbf, iat, common_name } = JSON.parse(decoder.decode(decode(payload)));
    const at = now();
    return iss === team && Array.isArray(aud) && aud.includes(audience) && common_name === client
      && Number.isFinite(exp) && exp > at && Number.isFinite(nbf) && nbf <= at + 60 && Number.isFinite(iat) && iat <= at + 60;
  } catch {
    return false;
  }
}

const refuse: NotFoundHandler<AccountEnv> = async c => {
  const response = await notFoundHandler(c);
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
};

export const reads = new Hono<AccountEnv>();

reads.get("/:query", async c => {
  const query = c.req.param("query");
  if (!Object.hasOwn(catalogue, query) || !await authorised(c.req.raw, c.env)) return refuse(c);
  const { input, fields, read } = catalogue[query];
  const parameters = new URL(c.req.url).searchParams;
  let since: string | null = null;
  const badParameter = () => c.json({ error: "bad_parameter" }, 400, headers);
  if (parameters.size) {
    const cursor = parameters.get("since");
    if (input !== "since" || parameters.size !== 1 || cursor === null || !cursorPattern.test(cursor)) return badParameter();
    try {
      const bytes = decode(cursor);
      if (encode(bytes) !== cursor) return badParameter();
      since = decoder.decode(bytes);
    } catch {
      return badParameter();
    }
  }
  try {
    const result = await read(c.env.DB, now(), since);
    if (result && integer(result.as_of) && (result.last == null || unitId(result.last))
      && result.rows.length <= rowLimit && result.rows.every(row =>
        fields.some(shape => Object.keys(row).length === Object.keys(shape).length
          && Object.entries(shape).every(([key, accepts]) => Object.hasOwn(row, key) && accepts(row[key]))))) {
      const next = result.last == null ? null : encode(encoder.encode(result.last));
      if (next === null || cursorPattern.test(next)) {
        return c.json({ query, as_of: result.as_of, rows: result.rows, next }, 200, headers);
      }
    }
  } catch {
    // A failed statement or invalid stored value leaves the whole read unavailable.
  }
  return c.json({ query, as_of: null, rows: [], next: null, error: "unavailable" }, 503, headers);
});

reads.all("*", refuse);
