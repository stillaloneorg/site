import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const ACCOUNT_ID = "bce2723632624f142068cc982049c38c";
const root = fileURLToPath(new URL("../", import.meta.url));
const wranglerBin = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const targets = {
  staging: {
    database: "stillalone-staging",
    scans: "stillalone-scans-staging",
    exports: "stillalone-exports-staging",
  },
  production: {
    database: "stillalone-production",
    scans: "stillalone-scans-production",
    exports: "stillalone-exports-production",
  },
} as const;

const desk = new URL("../src/desk/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(desk) && /^\.\/\w+$/.test(specifier)) specifier += ".ts";
    return next(specifier, context);
  },
});

type Env = keyof typeof targets;
type FetchClient = { fetch(url: string, init?: RequestInit): Promise<Response> };

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function endpointOverride(name: string, fallback: string) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`${name} must use localhost or 127.0.0.1 over HTTP(S)`);
  }
  return value;
}

function usage(): never {
  throw new Error("usage: node scripts/pool.ts seed <env> <project> <file>... | verify <env> <project> <digest> | hold <env> --owner <id> --family <family> --note <text> [--retry <command id>] | release <env> --owner <id> --family <family> [--retry <command id>]");
}

function holdUsage(holding: boolean): never {
  throw new Error(holding
    ? "usage: node scripts/pool.ts hold <env> --owner <id> --family <family> --note <text> [--retry <command id>]"
    : "usage: node scripts/pool.ts release <env> --owner <id> --family <family> [--retry <command id>]");
}

function requireEnv(value: string | undefined): Env {
  if (value !== "staging" && value !== "production") throw new Error("env must be staging or production");
  return value;
}

function requireProject(value: string | undefined) {
  if (!value || !/^[a-z0-9-]+$/.test(value)) throw new Error("project must match [a-z0-9-]+");
  return value;
}

function bind(value: unknown, asLiteral: (value: string | number | null) => string) {
  if (typeof value !== "string" && typeof value !== "number" && value !== null) throw new Error("query argument type");
  return asLiteral(value);
}

// ?1 is one argument even when it repeats; each bare ? takes the next argument.
function inline(sql: string, args: unknown[], asLiteral: (value: string | number | null) => string) {
  let bare = 0;
  let numbered = false;
  const used = new Set<number>();
  const text = sql.replace(/\?(\d+)?/g, (_match, digits: string | undefined) => {
    if (digits === undefined) {
      if (numbered || bare >= args.length) throw new Error("query placeholder mismatch");
      return bind(args[bare++], asLiteral);
    }
    if (bare !== 0) throw new Error("query placeholder mismatch");
    numbered = true;
    const n = Number(digits);
    if (n < 1 || n > args.length) throw new Error("query placeholder mismatch");
    used.add(n);
    return bind(args[n - 1], asLiteral);
  });
  if (numbered ? used.size !== args.length : bare !== args.length) throw new Error("query placeholder mismatch");
  return text;
}

function d1(env: Env, asLiteral: (value: string | number | null) => string) {
  const database = targets[env].database;
  return {
    async all(sql: string, ...args: unknown[]) {
      const command = inline(sql, args, asLiteral);
      let output: string;
      try {
        output = execFileSync(process.execPath, [wranglerBin, "d1", "execute", database, "--env", env, "--remote", "--json", "--command", command], {
          cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024,
        });
      } catch {
        throw new Error("D1 query failed");
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(output);
      } catch {
        throw new Error("D1 query failed");
      }
      const first = Array.isArray(parsed) ? parsed[0] : undefined;
      const results = first && typeof first === "object" && "results" in first ? first.results : undefined;
      if (!Array.isArray(results)) throw new Error("D1 query failed");
      return results;
    },
  };
}

async function r2Client(api: string, env: Env) {
  const { AwsClient } = await import("aws4fetch");
  let token: string;
  try {
    token = execFileSync("cred", ["get", `stillalone/cloudflare-r2-pool/${env}/site`], { encoding: "utf8", stdio: "pipe" }).trim();
  } catch {
    throw new Error("Could not read the R2 credential");
  }
  if (!token) throw new Error("Empty R2 credential");
  const response = await fetch(`${api}/accounts/${ACCOUNT_ID}/tokens/verify`, {
    headers: { Authorization: `Bearer ${token}` }, redirect: "error",
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Token verification returned HTTP ${response.status}`);
  }
  let verified: { success?: unknown; result?: { id?: unknown; status?: unknown } };
  try {
    verified = await response.json();
  } catch {
    throw new Error("Token verification did not return an active token id");
  }
  if (verified.success !== true || typeof verified.result?.id !== "string" || !verified.result.id || verified.result.status !== "active") {
    throw new Error("Token verification did not return an active token id");
  }
  return new AwsClient({ accessKeyId: verified.result.id, secretAccessKey: sha256(token), service: "s3", region: "auto", retries: 0 });
}

function objectUrl(endpoint: string, bucket: string, key: string) {
  const path = [bucket, ...key.split("/")].map(part => encodeURIComponent(part)).join("/");
  return `${endpoint.replace(/\/$/, "")}/${path}`;
}

function store(client: FetchClient, endpoint: string, bucket: string) {
  return {
    async get(key: string) {
      const response = await client.fetch(objectUrl(endpoint, bucket, key), { method: "GET", redirect: "error" });
      if (response.status === 404) {
        await response.body?.cancel();
        return null;
      }
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new Error(`GET returned HTTP ${response.status}`);
      }
      return response.text();
    },
    async head(key: string) {
      const response = await client.fetch(objectUrl(endpoint, bucket, key), { method: "HEAD", redirect: "error" });
      await response.body?.cancel();
      if (response.status === 200) return true;
      if (response.status === 404) return false;
      throw new Error(`HEAD returned HTTP ${response.status}`);
    },
    async put(key: string, body: string) {
      const response = await client.fetch(objectUrl(endpoint, bucket, key), {
        method: "PUT", redirect: "error", body,
        headers: { "If-None-Match": "*", "Content-Type": "application/json" },
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`PUT returned HTTP ${response.status}`);
    },
  };
}

function holdFlags(holding: boolean, args: string[]) {
  const env = requireEnv(args[0]);
  const options: { owner: { type: "string" }; family: { type: "string" }; retry: { type: "string" }; note?: { type: "string" } } = {
    owner: { type: "string" }, family: { type: "string" }, retry: { type: "string" },
  };
  if (holding) options.note = { type: "string" };
  let values: { owner?: string; family?: string; note?: string; retry?: string };
  try {
    values = parseArgs({ args: args.slice(1), options, strict: true }).values;
  } catch {
    holdUsage(holding);
  }
  if (values.owner === undefined || values.family === undefined || (holding && values.note === undefined)) holdUsage(holding);
  return { env, owner: values.owner, family: values.family, note: holding ? values.note : undefined, command: values.retry ?? randomUUID() };
}

async function applyHold(holding: boolean, args: string[]) {
  const { env, owner, family, note, command } = holdFlags(holding, args);
  const { literal, holdStatements } = await import("../src/desk/pool.ts");
  const statements = holdStatements({
    action: holding ? "held" : "released", owner, family, command, at: Math.floor(Date.now() / 1000), note,
  });
  // Print before D1 so a lost response can be retried with --retry.
  console.log(`command=${command}`);
  const dir = mkdtempSync(join(tmpdir(), "pool-hold-"));
  try {
    const file = join(dir, "hold.sql");
    writeFileSync(file, statements.join(";\n") + ";\n");
    execFileSync(process.execPath, [wranglerBin, "d1", "execute", targets[env].database, "--env", env, "--remote", "--file", file], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024,
    });
  } catch {
    throw new Error("D1 query failed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const query = d1(env, literal);
  const agents = await query.all<{ id: string; held: number }>(
    "SELECT id, held FROM agents WHERE owner = ? AND family = ? ORDER BY id", owner, family);
  console.log(`held=${agents.map(row => `${row.id}:${row.held}`).join(",")}`);
  const events = await query.all<{ action: string }>(
    "SELECT action FROM events WHERE kind = 'hold' AND person = ? AND family = ? AND detail ->> '$.reason' = 'manual' ORDER BY id DESC LIMIT 1",
    owner, family);
  console.log(`event=${events[0]?.action ?? "none"}`);
}

async function run() {
  const [command, ...args] = process.argv.slice(2);
  if (command === "hold" || command === "release") {
    await applyHold(command === "hold", args);
    return;
  }
  const [envArg, projectArg, ...rest] = args;
  if (command === "seed") {
    if (rest.length < 1) usage();
  } else if (command === "verify") {
    if (rest.length !== 1) usage();
  } else {
    usage();
  }
  const env = requireEnv(envArg);
  const project = requireProject(projectArg);
  if (command === "verify" && !/^[0-9a-f]{64}$/.test(rest[0])) throw new Error("digest must match [0-9a-f]{64}");

  const api = endpointOverride("POOL_CLOUDFLARE_API", "https://api.cloudflare.com/client/v4");
  const endpoint = endpointOverride("POOL_R2_ENDPOINT", `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`);
  const started = performance.now();
  const { literal, seedSet, verifySet } = await import("../src/desk/pool.ts");
  const client = await r2Client(api, env);
  const names = targets[env];
  if (command === "seed") {
    const result = await seedSet(d1(env, literal), store(client, endpoint, names.scans), store(client, endpoint, names.exports), project, rest);
    const seconds = ((performance.now() - started) / 1000).toFixed(2);
    console.log(`pages=${result.pages} skipped=${result.skipped} digest=${result.digest} bytes=${result.bytes} seconds=${seconds}`);
    return;
  }
  const result = await verifySet(store(client, endpoint, names.exports), project, rest[0]);
  console.log(`pages=${result.pages} digest=${result.digest} ok`);
}

try {
  await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
