import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { html } from "hono/html";
import { jsx, type Child } from "hono/jsx";
import { Card, Notice } from "../design/components";
import { cookieTheme, Shell } from "../design/shell";
import { monthPoints, pointsMonth } from "./points";

export type AccountEnv = { Bindings: Cloudflare.StagingEnv | Cloudflare.ProductionEnv };
type Person = { id: string; handle: string; points: number };

declare module "hono" {
  interface ContextVariableMap {
    person?: Person;
  }
}

export const now = () => Math.floor(Date.now() / 1000);
const lifetimes = { sa_session: 30 * 86400, sa_link: 900, sa_oauth: 600, sa_signup: 1800, sa_pair: 900, sa_invite: 2700 };

export function readCookie(c: Context, name: keyof typeof lifetimes) {
  return getCookie(c, name, "host");
}

export function writeCookie(c: Context, name: keyof typeof lifetimes, value: string) {
  setCookie(c, name, value, {
    prefix: "host", httpOnly: true, secure: true, sameSite: "Lax", path: "/",
    maxAge: value ? lifetimes[name] : 0,
  });
}

export function randomId(bytes: 16 | 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function hash(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function reviewDocument(value: unknown): string {
  return typeof value === "string" && /^[a-z0-9-]+\/[A-Za-z0-9._-]{1,100}\/d(?!000)[0-9]{3,}$/.test(value) ? value : "";
}

export function safeNext(value: string | null | undefined, requestUrl: string, referer?: string) {
  if (value == null && referer) {
    // Compare parsed origins, but check the original path before URL normalization.
    const parts = /^(https?:\/\/[^/@?#\\\s]+)(\/.*)$/i.exec(referer);
    if (parts && URL.canParse(parts[1]) && new URL(parts[1]).origin === new URL(requestUrl).origin) value = parts[2];
  }
  if (value === "/review/disputes") return value;
  if (value) {
    const origin = new URL(requestUrl).origin;
    let target: URL;
    try { target = new URL(value, origin); } catch { return "/"; }
    if (target.origin !== origin) return "/";
    const document = reviewDocument(target.searchParams.get("document"));
    if (target.pathname === "/review/line" && target.searchParams.size === 1 && document) {
      return "/review/line?document=" + encodeURIComponent(document);
    }
  }
  const teamPath = value?.match(/^\/team\/[a-z0-9](?:[a-z0-9-]{0,33}[a-z0-9])?$/)?.[0];
  if (teamPath && teamPath === value) return value;
  if (value?.startsWith("/review")) return "/review";
  switch (value) {
    case "/account/team":
    case "/join":
    case "/pair/approve":
    case "/agent-setup":
    case "/dashboard":
    case "/account":
    case "/sign-out-everywhere":
    case "/_gallery":
    case "/_gallery?theme=light":
    case "/_gallery?theme=dark":
      return value;
    default:
      return "/";
  }
}

function deviceLabel(agent: string) {
  const browsers = [[/Edg(?:e|A|iOS)?\//, "Edge"], [/(?:Chrome|CriOS)\//, "Chrome"],
    [/(?:Firefox|FxiOS)\//, "Firefox"], [/Safari\//, "Safari"]] as const;
  const systems = [[/Windows/, "Windows"], [/iPhone|iPad|iPod/, "iOS"], [/Mac OS X/, "macOS"],
    [/Android/, "Android"], [/Linux/, "Linux"]] as const;
  const browser = browsers.find(([pattern]) => pattern.test(agent));
  const system = systems.find(([pattern]) => pattern.test(agent));
  return browser && system ? browser[1] + " on " + system[1] : "Unknown device";
}

export async function prepareSession(c: Context<AccountEnv>, person: string, at: number, afterPendingDelete = false) {
  const token = randomId(32);
  const idHash = await hash(token);
  const db = c.env.DB;
  const previous = readCookie(c, "sa_session");
  return {
    token, idHash,
    statements: [
      db.prepare(`INSERT INTO sessions (id_hash, person, device, created_at, last_seen)
        SELECT ?1, id, ?3, ?4, ?4 FROM people WHERE id = ?2 AND deleted_at IS NULL
        ${afterPendingDelete ? "AND changes() = 1" : ""}`)
        .bind(idHash, person, deviceLabel(c.req.header("User-Agent") ?? ""), at),
      db.prepare(`DELETE FROM sessions WHERE (person = ? AND last_seen <= ?)
        OR (id_hash = ? AND EXISTS (SELECT 1 FROM sessions WHERE id_hash = ?))`)
        .bind(person, at - lifetimes.sa_session, previous ? await hash(previous) : null, idHash),
    ],
  };
}

export const session: MiddlewareHandler<AccountEnv> = async (c, next) => {
  const token = readCookie(c, "sa_session");
  if (token === undefined) return next();
  const idHash = await hash(token);
  const at = now();
  const db = c.env.DB;
  const person = await db.prepare(`SELECT p.id, p.handle, s.last_seen, ${monthPoints("p.id")} AS points
    FROM sessions s JOIN people p ON p.id = s.person
    WHERE s.id_hash = ? AND p.deleted_at IS NULL AND s.last_seen > ?`)
    .bind(pointsMonth(at), idHash, at - lifetimes.sa_session)
    .first<Person & { last_seen: number }>();
  if (!person) {
    writeCookie(c, "sa_session", "");
    return next();
  }
  c.set("person", { id: person.id, handle: person.handle, points: person.points });
  await next();
  // The capability-only invite hop keeps its explicit no-store header even for a signed-in visitor.
  if (!(c.req.method === "GET" && c.req.path.startsWith("/join/"))) {
    c.header("Cache-Control", c.req.path.startsWith("/disputes/") ? "private, no-cache" : "private, no-store");
  }
  // The gift return stores nothing about the visitor (row 28), so it never refreshes the session.
  // Any method: Hono answers HEAD with the GET handler while c.req.method stays HEAD.
  const giftReturn = c.req.path === "/support" && c.req.query("gift") !== undefined;
  if (at - person.last_seen > 3600 && c.res.status < 400 && !giftReturn
    && !c.res.headers.getSetCookie().some(line => line.startsWith("__Host-sa_session="))) {
    const updated = await db.prepare("UPDATE sessions SET last_seen = ? WHERE id_hash = ? AND last_seen = ?")
      .bind(at, idHash, person.last_seen).run();
    if (updated.meta.changes) writeCookie(c, "sa_session", token);
  }
};

// Only Home and Take part supply the count from their own reads. The shell never queries the desk.
export function shellUser(c: Pick<Context, "var">, lines?: number | null) {
  const person = c.var.person;
  return person && { handle: "@" + person.handle, points: person.points, lines: lines ?? undefined };
}

export function page(c: Context<AccountEnv>, title: string, content: Child, error?: string, layout = "form-page") {
  const alert = error && jsx("div", { role: "alert" }, jsx(Notice, { kind: "error", children: error }));
  return c.html(html`<!DOCTYPE html>${jsx(Shell, {
    title: error ? "Error: " + title : title, theme: cookieTheme(c),
    user: shellUser(c),
  }, jsx("div", { class: "wrap " + layout }, alert, content))}`);
}

export const requirePerson: MiddlewareHandler<AccountEnv> = async (c, next) => {
  if (c.var.person) return next();
  const url = new URL(c.req.url);
  const path = safeNext(url.pathname + url.search, c.req.url);
  const title = "Sign in to continue";
  c.header("Cache-Control", "no-store");
  return page(c, title, jsx(Card, {
    title, text: "This page needs an account.", action: "Sign in", href: "/sign-in?next=" + encodeURIComponent(path),
  }));
};
