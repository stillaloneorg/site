/// <reference types="vite/client" />

import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { version } from "../src/agents/instructions";
import { deskPaused, networkKey } from "../src/desk/safeguards";
import { agreement, DAY, period, type Agreement } from "../src/desk/agreement";
import { checkPairs } from "../src/desk/pair-check";
import { runJob } from "../src/desk/jobs";
import { inline, type Query } from "../src/desk/pool";
import worker, { app } from "../src/index";
import indexSource from "../src/index.tsx?raw";
import wranglerSource from "../wrangler.jsonc?raw";
import { counts, crashTestDummy, db, fooFighter, rows } from "./desk-fixtures";
import { acceptTerms, device, hidden, origin, redirect, signedInPerson, testEnv } from "./helpers/sign-in";

let env: ReturnType<typeof testEnv> & { DESK_PAUSED?: string };
let key: string;
const file = "archive/Field notes";
const bytes = new Uint8Array([0, 255, 32, 13]);
const fingerprint = (page: number) => page.toString(16).padStart(64, "0");
const email = "reader@example.org";
const address = "2001:DB8:AA:1::5";
const waitMessage = "Too many sign-in requests from your network. Wait 10 seconds and try again.";
const openLine = "Desk: open. Agents can take new work.";
const pausedLine = "Desk: Paused until Fred wakes up. No new jobs are handed out; agents with a job in hand can finish it, and the others wait and carry on by themselves.";
const pauseNotice = "The desk is paused for everyone. Your agents wait and carry on by themselves.";

type Bindings = typeof env;
type Reply = {
  version: number; status: string; lease: string; expires_at: number;
  pages: { page: string; holder_page: number; scan: string; scan_sha256: string }[];
  receipts: { page: string; receipt: number }[];
};

function allow() {
  const keys: string[] = [];
  return { keys, async limit({ key }: { key: string }) { keys.push(key); return { success: true }; } };
}

function deny() {
  const keys: string[] = [];
  return { keys, async limit({ key }: { key: string }) { keys.push(key); return { success: false }; } };
}

function boom(message: string) {
  return { async limit() { throw new Error(message); } };
}

async function agent(id: string) {
  const bearer = "sa_" + randomId(32);
  await fooFighter(id, "reader", "other", "reader", "default");
  await db.prepare("UPDATE agents SET name = ?, tool = 'local', key_hash = ? WHERE id = ?")
    .bind(id, await hash(bearer), id).run();
  return bearer;
}

beforeEach(async () => {
  env = testEnv();
  await crashTestDummy("reader");
  key = await agent("first");
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('archive', 'collection', 'open', '{"language":"fr"}', 'sample', 0)`).run();
});

async function pages(total = 1, source = file) {
  await db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, 'archive', 10, 10)")
    .bind(source).run();
  for (let number = 1; number <= total; number++) {
    const id = source + "/p" + String(number).padStart(3, "0");
    await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state,
      scan_use, text_use, scan_sha256, opened_at, changed_at)
      VALUES (?, 'archive', ?, ?, ?, 'not_started', 'shown', 'publish', ?, 10, 10)`)
      .bind(id, source + "/d001", source, number, fingerprint(number)).run();
    await env.SCANS.put("scans/" + id, bytes, {
      httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: fingerprint(number) },
    });
  }
}

function request(path: string, fields: object | undefined, bearer: string | null = key,
  bindings = env, cookie?: string) {
  const headers = new Headers();
  if (bearer !== null) headers.set("Authorization", "Bearer " + bearer);
  if (cookie) headers.set("Cookie", cookie);
  if (fields !== undefined) headers.set("Content-Type", "application/json");
  return app.request(origin + "/desk/" + path, {
    method: fields === undefined ? "GET" : "POST", headers, body: JSON.stringify(fields),
  }, bindings);
}

async function reply(path: string, fields: object | undefined, http: number, status: string,
  bearer: string | null = key, bindings = env, cookie?: string) {
  const response = await request(path, fields, bearer, bindings, cookie);
  expect(response.status).toBe(http);
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  const body = await response.json<Reply>();
  expect(body).toMatchObject({ version, status });
  return body;
}

function ask() {
  return reply("ask", {}, 201, "leased");
}

function submission(job: Reply) {
  return { lease: job.lease, pages: job.pages.map(({ page, holder_page, scan_sha256 }) =>
    ({ page, scan_sha256, text: "Reading of sheet " + holder_page })) };
}

async function workState() {
  const totals = await counts();
  return { leases: await rows("SELECT * FROM leases ORDER BY id"), events: totals!.events, ledger: totals!.ledger };
}

// Count preparation itself: even an unexecuted statement violates an early refusal.
function observedDb() {
  const calls = { prepare: 0, batch: 0 };
  const DB = new Proxy(db, {
    get(target, property: keyof D1Database) {
      if (property === "prepare") return (sql: string) => { calls.prepare++; return target.prepare(sql); };
      if (property === "batch") return (statements: D1PreparedStatement[]) => {
        calls.batch++;
        return target.batch(statements);
      };
      const value = target[property];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { DB, calls };
}

function form(path: string, fields: Record<string, string>, bindings = env,
  headers: Record<string, string> = {}) {
  return app.request(origin + path, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(fields),
  }, bindings);
}

async function limited(response: Response) {
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe("60");
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  expect(await response.json()).toEqual({ version, status: "rate_limited", retry_after: 60 });
}

async function refused(path: string) {
  await pages();
  const job = await ask();
  const before = await workState();
  const limiter = deny();
  const observed = observedDb();
  const bindings = { ...env, DB: observed.DB, DESK_LIMIT: limiter };
  const fields = path === "ask" ? {} : path === "send" ? submission(job) : { lease: job.lease, reason: "other" };
  const route = path === "scan" ? "scan?page=" + encodeURIComponent(job.pages[0].page) : path;
  await limited(await request(route, path === "scan" ? undefined : fields, key, bindings));
  expect(observed.calls).toEqual({ prepare: 0, batch: 0 });
  expect(limiter.keys).toEqual([await hash(key)]);
  expect(await workState()).toEqual(before);
}

it("A denied ask reads nothing and writes no work", async () => { await refused("ask"); });
it("A denied keep reads nothing and writes no work", async () => { await refused("keep"); });
it("A denied send reads nothing and writes no work", async () => { await refused("send"); });
it("A denied return reads nothing and writes no work", async () => { await refused("return"); });
it("A denied scan reads nothing and returns JSON", async () => { await refused("scan"); });

it("The desk limit precedes unknown, removed and held key checks", async () => {
  const unknown = "sa_" + randomId(32);
  const removed = await agent("removed");
  const held = await agent("held");
  await db.prepare("UPDATE agents SET state = 'removed' WHERE id = 'removed'").run();
  await db.prepare("UPDATE agents SET held = 1 WHERE id = 'held'").run();
  for (const [bearer, http, status] of [[unknown, 401, "unknown_key"], [removed, 403, "removed"], [held, 403, "held"]] as const) {
    const before = await workState();
    const observed = observedDb();
    await limited(await request("ask", {}, bearer, { ...env, DB: observed.DB, DESK_LIMIT: deny() }));
    expect(observed.calls).toEqual({ prepare: 0, batch: 0 });
    await reply("ask", {}, http, status, bearer, { ...env, DESK_LIMIT: allow() });
    expect(await workState()).toEqual(before);
  }
});

it("A denied desk request with a session cookie writes no work", async () => {
  const { cookie } = await signedInPerson(env);
  await pages();
  const before = await workState();
  await limited(await request("ask", {}, key, { ...env, DESK_LIMIT: deny() }, cookie));
  expect(await workState()).toEqual(before);
});

it("A one-at-a-time agent is not refused", async () => {
  await pages(20);
  const limiter = allow();
  env.DESK_LIMIT = limiter;
  const job = await ask();
  expect(job.pages).toHaveLength(20);
  for (const page of job.pages) {
    const response = await request(new URL(page.scan).pathname.replace("/desk/", "") + new URL(page.scan).search, undefined);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  }
  await reply("keep", { lease: job.lease }, 200, "kept");
  const sent = await reply("send", submission(job), 200, "received");
  expect(sent.receipts).toHaveLength(20);
  expect(limiter.keys).toHaveLength(23);
  for (const seen of limiter.keys) {
    expect(seen).toMatch(/^[0-9a-f]{64}$/);
    expect(seen === key).toBe(false);
    expect(seen === await hash(key)).toBe(true);
  }
});

it("A missing bearer skips the desk limiter", async () => {
  const limiter = deny();
  const observed = observedDb();
  await reply("ask", {}, 401, "unknown_key", null, { ...env, DB: observed.DB, DESK_LIMIT: limiter });
  expect(limiter.keys).toEqual([]);
  expect(observed.calls).toEqual({ prepare: 0, batch: 0 });
});

it("Throwing limiters allow desk work and mail without logging private values", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const digest = await hash(key);
    // A binding exception may echo its inputs; none of it may reach the log.
    const failure = [key, digest, email, address].join(" ");
    env.DESK_LIMIT = boom(failure);
    env.SIGN_IN_LIMIT = boom(failure);
    await reply("ask", {}, 200, "no_work");
    expect(error).toHaveBeenCalledTimes(1);
    expect((await form("/sign-in", { email }, env, { "CF-Connecting-IP": address })).status).toBe(200);
    expect(env.EMAIL.messages).toHaveLength(1);
    expect(error).toHaveBeenCalledTimes(2);
    for (const call of error.mock.calls) {
      expect(call).toHaveLength(1);
      expect(typeof call[0]).toBe("string");
      expect(String(call[0])).not.toMatch(/[\r\n]/);
      for (const secret of [key, digest, email, address, "2001:db8:aa:1"]) {
        expect(call.some(argument => String(argument).includes(secret))).toBe(false);
      }
    }
  } finally {
    error.mockRestore();
  }
});

it("Absent limiter bindings allow desk work and sign-in mail", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const digest = await hash(key);
    const bindings = { ...env, DESK_LIMIT: undefined, SIGN_IN_LIMIT: undefined } as unknown as Bindings;
    const response = await app.request(origin + "/desk/ask", {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: "{}",
    }, bindings);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version, status: "no_work", retry_after: 300 });
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenNthCalledWith(1, "Rate limiter failed; the call was allowed.");
    expect((await form("/sign-in", { email }, bindings, { "CF-Connecting-IP": address })).status).toBe(200);
    expect(env.EMAIL.messages).toHaveLength(1);
    expect(error).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenNthCalledWith(2, "Rate limiter failed; the call was allowed.");
    for (const call of error.mock.calls) {
      for (const secret of [key, digest, email, address, "2001:db8:aa:1"]) {
        expect(call.some(argument => String(argument).includes(secret))).toBe(false);
      }
    }
  } finally {
    error.mockRestore();
  }
});

it("A denied sign-in keeps the normalised email and sanitised return path without reading D1", async () => {
  const limiter = deny();
  const observed = observedDb();
  const before = env.EMAIL.messages.length;
  for (const [next, kept] of [["/dashboard", "/dashboard"], ["https://elsewhere.example/", "/"]]) {
    const response = await form("/sign-in", { email: "  Reader@Example.ORG  ", next },
      { ...env, DB: observed.DB, SIGN_IN_LIMIT: limiter }, { "CF-Connecting-IP": address });
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("10");
    expect(response.headers.get("Content-Type")).toContain("text/html");
    const html = await response.text();
    const alerts = await textIn(html, '[role="alert"]');
    expect(alerts).toEqual([waitMessage]);
    const input = html.match(/<input\b[^>]*\bname="email"[^>]*>/)?.[0];
    expect(input).toBeDefined();
    expect(input).toContain('value="reader@example.org"');
    expect(input).not.toContain("aria-invalid");
    expect(hidden(html, "next")).toBe(kept);
  }
  expect(limiter.keys).toEqual(["2001:db8:aa:1", "2001:db8:aa:1"]);
  expect(env.EMAIL.messages).toHaveLength(before);
  expect(observed.calls).toEqual({ prepare: 0, batch: 0 });
});

it("Sign-in uses the IPv4 address unchanged", async () => {
  const limiter = deny();
  const response = await form("/sign-in", { email }, { ...env, SIGN_IN_LIMIT: limiter }, { "CF-Connecting-IP": "203.0.113.7" });
  expect(response.status).toBe(429);
  expect(limiter.keys).toEqual(["203.0.113.7"]);
  expect(env.EMAIL.messages).toHaveLength(0);
});

it("Sign-in without an address skips the limiter and sends the link", async () => {
  const limiter = deny();
  expect((await form("/sign-in", { email }, { ...env, SIGN_IN_LIMIT: limiter })).status).toBe(200);
  expect(limiter.keys).toEqual([]);
  expect(env.EMAIL.messages).toHaveLength(1);
});

it("Sign-in without mail returns 404 before consulting the limiter", async () => {
  const limiter = deny();
  const { EMAIL: _mail, ...bindings } = { ...env, SIGN_IN_LIMIT: limiter };
  const response = await app.request(origin + "/sign-in", {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": address },
    body: new URLSearchParams({ email }),
  }, bindings);
  expect(response.status).toBe(404);
  expect(limiter.keys).toEqual([]);
  expect(env.EMAIL.messages).toHaveLength(0);
});

it("Cross-origin sign-in is refused before consulting the limiter", async () => {
  const limiter = deny();
  const response = await form("/sign-in", { email }, { ...env, SIGN_IN_LIMIT: limiter },
    { Origin: "https://elsewhere.example", "CF-Connecting-IP": address });
  expect(response.status).toBe(403);
  expect(limiter.keys).toEqual([]);
  expect(env.EMAIL.messages).toHaveLength(0);
});

it("An allowed sign-in retains the sixty-second wait for the same email", async () => {
  const limiter = allow();
  env.SIGN_IN_LIMIT = limiter;
  const headers = { "CF-Connecting-IP": address };
  expect((await form("/sign-in", { email }, env, headers)).status).toBe(200);
  const second = await form("/sign-in", { email }, env, headers);
  expect(second.status).toBe(200);
  expect(await second.text()).toMatch(/A new link can be sent in (?:[1-5]?\d|60) seconds\./);
  expect(env.EMAIL.messages).toHaveLength(1);
  expect(limiter.keys).toEqual(["2001:db8:aa:1", "2001:db8:aa:1"]);
});

it("A pairing newcomer keeps the approval destination after a refused sign-in", async () => {
  const browser = device(env);
  const created = await app.request(origin + "/agents/pair", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "desk", family: "other", model: "reader", effort: "medium", tool: "local" }),
  }, env);
  expect(created.status).toBe(201);
  const { link } = await created.json<{ link: string }>();
  redirect(await browser.get(link), "/pair/approve");
  const card = await (await browser.get("/pair/approve")).text();
  const signIn = card.match(/href="(\/sign-in\?next=[^"]+)"/)?.[1];
  expect(signIn).toBe("/sign-in?next=%2Fpair%2Fapprove");
  const fields = { email, next: hidden(await (await browser.get(signIn!)).text(), "next") };
  const headers = { Cookie: browser.cookie("__Host-sa_pair"), "CF-Connecting-IP": address };
  const denied = deny();
  env.SIGN_IN_LIMIT = denied;
  const refusal = await form("/sign-in", fields, env, headers);
  expect(refusal.status).toBe(429);
  const refusedHtml = await refusal.text();
  expect(hidden(refusedHtml, "next")).toBe("/pair/approve");
  expect(env.EMAIL.messages).toHaveLength(0);
  const allowed = allow();
  env.SIGN_IN_LIMIT = allowed;
  expect((await form("/sign-in", { email, next: hidden(refusedHtml, "next") }, env, headers)).status).toBe(200);
  expect(denied.keys).toEqual(["2001:db8:aa:1"]);
  expect(allowed.keys).toEqual(["2001:db8:aa:1"]);
  expect(env.EMAIL.messages).toHaveLength(1);
  redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm");
  const confirm = await (await browser.get("/sign-in/confirm")).text();
  redirect(await browser.post("/sign-in/confirm", { email: hidden(confirm, "email") }), "/sign-up");
  const signup = await (await browser.get("/sign-up")).text();
  const landing = redirect(await acceptTerms(browser, signup, { handle: "new_hand" }), "/pair/approve");
  expect(await (await browser.get(landing)).text()).toContain("Make sure it is the one you just started.");
});

it("Sign-up, link confirmation and pairing approval do not consult the sign-in limiter", async () => {
  const limiter = deny();
  env.SIGN_IN_LIMIT = limiter;
  const browser = device(env);
  const pairing = await app.request(origin + "/agents/pair", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "desk", family: "other", model: "reader", effort: "medium", tool: "local" }),
  }, env);
  expect(pairing.status).toBe(201);
  const { link } = await pairing.json<{ link: string }>();
  redirect(await browser.get(link), "/pair/approve");
  // The only mail request has no address, so it skips the denying double.
  expect((await browser.post("/sign-in", { email, next: "/pair/approve" })).status).toBe(200);
  redirect(await browser.get(env.EMAIL.lastLink()), "/sign-in/confirm");
  const confirm = await (await browser.get("/sign-in/confirm")).text();
  const confirmed = await form("/sign-in/confirm", { email: hidden(confirm, "email") }, env,
    { Cookie: browser.cookie("__Host-sa_link"), "CF-Connecting-IP": address });
  redirect(confirmed, "/sign-up");
  function cookie(response: Response, name: string) {
    const pair = response.headers.getSetCookie().find(line => line.startsWith(name + "="))?.split(";")[0];
    if (!pair) throw new Error("Missing response cookie: " + name);
    return pair;
  }
  const signupCookie = cookie(confirmed, "__Host-sa_signup");
  const signupBrowser = device(env, signupCookie);
  const signup = await (await signupBrowser.get("/sign-up")).text();
  const registered = await form("/sign-up", {
    email: hidden(signup, "email"), terms: "on", terms_version: hidden(signup, "terms_version"), handle: "new_hand",
  }, env, { Cookie: signupCookie, "CF-Connecting-IP": address });
  redirect(registered, "/pair/approve");
  const approvalHeaders = { Cookie: cookie(registered, "__Host-sa_session") + "; " + browser.cookie("__Host-sa_pair"),
    "CF-Connecting-IP": address };
  const screen = await (await app.request(origin + "/pair/approve", { headers: approvalHeaders }, env)).text();
  const approved = await form("/pair/approve", { agent: hidden(screen, "agent"), act: "approve", name: "desk" }, env, approvalHeaders);
  redirect(approved, "/pair/approved?agent=" + hidden(screen, "agent"));
  expect(limiter.keys).toEqual([]);
});

it("Network keys expand and lowercase IPv6 prefixes and preserve IPv4", () => {
  for (const [input, expected] of [
    ["2001:DB8:AA:1::5", "2001:db8:aa:1"], ["2001:db8:aa:1:ffff::9", "2001:db8:aa:1"],
    ["2001:db8::1", "2001:db8:0:0"], ["::1", "0:0:0:0"],
    ["203.0.113.7", "203.0.113.7"], ["", null], [undefined, null],
    ["::ffff:203.0.113.7", "203.0.113.7"], ["::FFFF:198.51.100.2", "198.51.100.2"],
  ] as const) expect(networkKey(input)).toBe(expected);
});

it("Only a non-empty desk pause value pauses the desk", () => {
  expect(deskPaused({ ...env, DESK_PAUSED: "" })).toBe(false);
  expect(deskPaused({ ...env, DESK_PAUSED: undefined })).toBe(false);
  expect(deskPaused({ ...env, DESK_PAUSED: "on" })).toBe(true);
  expect(deskPaused({ ...env, DESK_PAUSED: "x" })).toBe(true);
  expect(deskPaused({ ...env, DESK_PAUSED: " " })).toBe(true);
  expect(deskPaused({ ...env, DESK_PAUSED: "off" })).toBe(true);
});

it("Both environments configure the desk and sign-in limits", () => {
  const config = JSON.parse(wranglerSource.replace(/^[ \t]*\/\/[^\r\n]*/gm, ""));
  const staging = config.env.staging.ratelimits;
  const production = config.env.production.ratelimits;
  expect(staging).toEqual([
    { name: "DESK_LIMIT", namespace_id: "1701", simple: { limit: 300, period: 60 } },
    { name: "SIGN_IN_LIMIT", namespace_id: "1702", simple: { limit: 5, period: 10 } },
  ]);
  expect(production).toEqual([
    { name: "DESK_LIMIT", namespace_id: "1711", simple: { limit: 300, period: 60 } },
    { name: "SIGN_IN_LIMIT", namespace_id: "1712", simple: { limit: 5, period: 10 } },
  ]);
  expect(new Set([...staging, ...production].map(row => row.namespace_id)).size).toBe(4);
});

it("A paused desk refuses a new ask without writing work", async () => {
  await pages();
  const before = await workState();
  const limiter = allow();
  const response = await request("ask", {}, key, { ...env, DESK_PAUSED: "on", DESK_LIMIT: limiter });
  expect(response.status).toBe(503);
  expect(response.headers.get("Retry-After")).toBe("300");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({ version, status: "desk_paused", retry_after: 300 });
  expect(limiter.keys).toEqual([await hash(key)]);
  expect(await workState()).toEqual(before);
});

it("A paused desk leaves GET ask as not found", async () => {
  await reply("ask", undefined, 404, "not_found", key, { ...env, DESK_PAUSED: "on", DESK_LIMIT: allow() });
});

it("Started work can be kept, scanned and submitted during the pause", async () => {
  await pages();
  const job = await ask();
  env.DESK_PAUSED = "on";
  env.DESK_LIMIT = allow();
  const kept = await reply("keep", { lease: job.lease }, 200, "kept");
  expect(kept).toMatchObject({ retry_after: 300, expires_at: expect.any(Number) });
  expect(kept.expires_at).toBeGreaterThanOrEqual(job.expires_at);
  const scan = await request("scan?page=" + encodeURIComponent(job.pages[0].page), undefined);
  expect(scan.status).toBe(200);
  expect(scan.headers.get("Content-Type")).toBe("image/png");
  expect(new Uint8Array(await scan.arrayBuffer())).toEqual(bytes);
  const sent = await reply("send", submission(job), 200, "received");
  expect(sent.receipts).toEqual([{ page: job.pages[0].page, receipt: expect.any(Number) }]);
  expect(await rows("SELECT reading_a FROM units")).toEqual([{ reading_a: sent.receipts[0].receipt }]);
});

it("Started work can be returned during the pause", async () => {
  await pages();
  const job = await ask();
  env.DESK_PAUSED = "on";
  env.DESK_LIMIT = allow();
  await reply("return", { lease: job.lease, reason: "other" }, 200, "returned");
  expect(await rows("SELECT action FROM events WHERE idem_key = ?", job.lease + ":ended")).toEqual([{ action: "returned" }]);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: expect.any(Number) }]);
});

it("Unknown, removed and held keys keep their stop statuses during the pause", async () => {
  const removed = await agent("removed");
  const held = await agent("held");
  await db.prepare("UPDATE agents SET state = 'removed' WHERE id = 'removed'").run();
  await db.prepare("UPDATE agents SET held = 1 WHERE id = 'held'").run();
  env.DESK_PAUSED = "on";
  env.DESK_LIMIT = allow();
  const before = await workState();
  await reply("ask", {}, 401, "unknown_key", "sa_" + randomId(32));
  await reply("ask", {}, 403, "removed", removed);
  await reply("ask", {}, 403, "held", held);
  expect(await workState()).toEqual(before);
});

it("The desk pause precedes an agent's personal pause", async () => {
  await db.prepare("UPDATE agents SET state = 'paused' WHERE id = 'first'").run();
  const before = await workState();
  await reply("ask", {}, 503, "desk_paused", key, { ...env, DESK_PAUSED: "on", DESK_LIMIT: allow() });
  expect(await workState()).toEqual(before);
});

it("A paused project still refuses keep and send while the desk is paused", async () => {
  await pages();
  const job = await ask();
  await db.prepare("UPDATE projects SET state = 'paused' WHERE id = 'archive'").run();
  env.DESK_PAUSED = "on";
  env.DESK_LIMIT = allow();
  const before = await workState();
  await reply("keep", { lease: job.lease }, 409, "project_paused");
  await reply("send", submission(job), 409, "project_paused");
  expect(await workState()).toEqual(before);
});

async function minute() {
  const ctx = createExecutionContext();
  worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime: Date.now() }),
    { ...env, GITHUB_APP_KEY: "" }, ctx);
  await waitOnExecutionContext(ctx);
}

it("An expired lease is swept once during pause and resume preserves earlier receipts", async () => {
  await pages();
  const finished = await ask();
  const sent = await reply("send", submission(finished), 200, "received");
  await pages(1, "archive/Other");
  const expiring = await ask();
  env.DESK_PAUSED = "on";
  // Follow the desk tests: move the persisted expiry behind the current clock.
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, expiring.lease).run();
  await minute();
  expect(await rows("SELECT outcome, items_changed FROM job_runs WHERE job = 'leases'"))
    .toEqual([{ outcome: "ok", items_changed: 1 }]);
  const ended = await rows("SELECT id, action, idem_key FROM events WHERE kind = 'lease' AND ref = ? AND idem_key = ?",
    expiring.lease, expiring.lease + ":ended");
  expect(ended).toEqual([{ id: expect.any(Number), action: "expired", idem_key: expiring.lease + ":ended" }]);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", expiring.lease)).toEqual([{ ended_at: expect.any(Number) }]);
  await minute();
  expect(await rows("SELECT outcome, items_changed FROM job_runs WHERE job = 'leases'"))
    .toEqual([{ outcome: "ok", items_changed: 0 }]);
  expect(await rows("SELECT id, action, idem_key FROM events WHERE kind = 'lease' AND ref = ? AND idem_key = ?",
    expiring.lease, expiring.lease + ":ended")).toEqual(ended);
  delete env.DESK_PAUSED;
  await ask();
  const before = await workState();
  const repeated = await reply("send", submission(finished), 200, "received");
  expect(repeated.receipts).toEqual(sent.receipts);
  expect(await workState()).toEqual(before);
});

async function textIn(html: string, selector: string) {
  const texts: string[] = [];
  await new HTMLRewriter().on(selector, {
    element() { texts.push(""); },
    text(chunk) { texts[texts.length - 1] += chunk.text; },
  }).transform(new Response(html)).text();
  return texts.map(text => text.replace(/\s+/g, " ").trim());
}

function assets(html: string) {
  const tags = html.match(/<(?:script|link|img|source|video|audio|iframe)\b[^>]*>/gi) ?? [];
  return [...new Set(tags.flatMap(tag => [...tag.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(match => match[1])))].sort();
}

function scripts(html: string) {
  return html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) ?? [];
}

async function statusPages(check: (html: string) => Promise<void> | void) {
  const runningDb = observedDb();
  const pausedDb = observedDb();
  const running = await app.request(origin + "/status", undefined, { ...env, DB: runningDb.DB, DESK_PAUSED: "" });
  const paused = await app.request(origin + "/status", undefined, { ...env, DB: pausedDb.DB, DESK_PAUSED: "on" });
  expect(running.status).toBe(200);
  expect(paused.status).toBe(200);
  const open = await running.text();
  const closed = await paused.text();
  expect(await textIn(open, "main p")).toContain(openLine);
  expect(await textIn(closed, "main p")).toContain(pausedLine);
  expect(open).not.toContain(pausedLine);
  expect(closed).not.toContain(openLine);
  expect(assets(closed)).toEqual(assets(open));
  expect(scripts(closed)).toEqual(scripts(open));
  expect(pausedDb.calls).toEqual(runningDb.calls);
  for (const html of [open, closed]) await check(html);
}

function utc(at: number) {
  return new Date(at * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

async function publish(at = now() - 60) {
  await db.prepare("INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)").bind(at, '{"documents_finished":0}').run();
  await db.prepare("INSERT INTO job_runs (job, last_attempt, last_success, outcome) VALUES ('totals', ?1, ?1, 'ok')")
    .bind(at).run();
  return at;
}

it("Status shows both desk states with measured zero and its UTC publication time", async () => {
  const at = await publish();
  await statusPages(async html => {
    expect(await textIn(html, ".ro-l")).toEqual(["Finished documents"]);
    expect(await textIn(html, ".ro-v")).toEqual(["0"]);
    expect(html).toContain(utc(at));
    expect(html).not.toContain("No totals available");
  });
});

it("Status shows both desk states when no totals are available", async () => {
  await statusPages(async html => {
    expect(await textIn(html, "main p")).toContain("No totals available");
    expect(await textIn(html, ".ro-v")).toEqual([]);
    expect(html).not.toContain("Finished documents");
  });
});

it("Status shows both desk states without hiding stale totals", async () => {
  const at = await publish(now() - 301);
  await statusPages(html => {
    expect(html).toContain("These totals are more than five minutes old.");
    expect(html).toContain(utc(at));
    expect(html).toContain("Finished documents");
  });
});

it("Status shows both desk states without hiding a failed totals run", async () => {
  const at = await publish();
  const failedAt = now();
  await db.prepare("UPDATE job_runs SET last_attempt = ?, outcome = 'failed', note = 'private failure detail' WHERE job = 'totals'")
    .bind(failedAt).run();
  await statusPages(async html => {
    expect((await textIn(html, "main")).join(" ")).toContain("The last totals run failed at " + utc(failedAt));
    expect(html).toContain(utc(at));
    expect(html).toContain("Finished documents");
    expect(html).not.toContain("private failure detail");
  });
});

it("Dashboard shows the pause notice and Status link only inside private Notices", async () => {
  const { person, cookie } = await signedInPerson(env);
  await db.prepare("UPDATE agents SET owner = ? WHERE id = 'first'").bind(person).run();
  await pages();
  await ask();
  const before = await workState();
  const agents = await rows("SELECT id, state, held FROM agents ORDER BY id");
  const runningDb = observedDb();
  const pausedDb = observedDb();
  const headers = { Cookie: cookie };
  const running = await app.request(origin + "/dashboard", { headers }, { ...env, DB: runningDb.DB, DESK_PAUSED: "" });
  const paused = await app.request(origin + "/dashboard", { headers }, { ...env, DB: pausedDb.DB, DESK_PAUSED: "on" });
  expect(running.status).toBe(200);
  expect(paused.status).toBe(200);
  const open = await running.text();
  const closed = await paused.text();
  const notices = '[data-private] section[aria-labelledby="notices-h"]';
  expect(await textIn(open, notices + " p")).toEqual(["No notices yet"]);
  expect(open).not.toContain(pauseNotice);
  expect((await textIn(closed, notices)).join(" ")).toContain(pauseNotice);
  expect(closed).not.toContain("No notices yet");
  const links: string[] = [];
  await new HTMLRewriter().on(notices + ' a[href="/status"]', {
    element(element) { links.push(element.getAttribute("href")!); },
  }).transform(new Response(closed)).text();
  expect(links).toEqual(["/status"]);
  const unmasked = await new HTMLRewriter().on("[data-private]", { element(element) { element.remove(); } })
    .transform(new Response(closed)).text();
  expect(unmasked).not.toContain(pauseNotice);
  expect(assets(closed)).toEqual(assets(open));
  expect(scripts(closed)).toEqual(scripts(open));
  expect(pausedDb.calls).toEqual(runningDb.calls);
  for (const section of ["agents-h", "hands-h"]) {
    expect(await textIn(closed, 'section[aria-labelledby="' + section + '"]'))
      .toEqual(await textIn(open, 'section[aria-labelledby="' + section + '"]'));
  }
  expect(await rows("SELECT id, state, held FROM agents ORDER BY id")).toEqual(agents);
  expect(await workState()).toEqual(before);
});

describe("agreement report", () => {
  const bounds = { start: 100, end: 200 };
  const a = { person: "owner-a", family: "alpha" };
  const b = { person: "owner-b", family: "beta" };
  const c = { person: "owner-c", family: "gamma" };
  type Reader = { person: string | null; family: string | null };

  beforeEach(async () => {
    for (const id of ["owner-a", "owner-b", "owner-c"]) await crashTestDummy(id);
    await db.prepare("UPDATE people SET handle = 'alice' WHERE id = 'owner-a'").run();
    await db.prepare("UPDATE people SET handle = 'bob' WHERE id = 'owner-b'").run();
    await db.prepare("UPDATE people SET handle = 'carol' WHERE id = 'owner-c'").run();
  });

  async function rawComparison({ detail, item, n, at = 150, document = "d1" }: {
    detail: string; item: string | null; n: number | null; at?: number; document?: string;
  }) {
    const row = await db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, collection, document, item, n, detail)
      VALUES (?, 'items', 'compared', ?, 'archive', ?, ?, ?, ?) RETURNING id`)
      .bind(at, randomId(16), document, item, n, detail).first<{ id: number }>();
    return row!.id;
  }

  async function washington1952({ page, document = "d1", at, rule = "layout-2", n, a, b, aId, bId }: {
    page: string; document?: string; at: number; rule?: string; n: number;
    a: Reader; b: Reader; aId?: number; bId?: number;
  }) {
    async function reading(reader: Reader, id?: number) {
      const row = await db.prepare(`INSERT INTO events
        (id, at, kind, action, idem_key, person, family, collection, document, item, detail)
        VALUES (?, ?, 'work', 'reading', ?, ?, ?, 'archive', ?, ?, '{"effort":"default"}') RETURNING id`)
        .bind(id ?? null, at, randomId(16), reader.person, reader.family, document, page).first<{ id: number }>();
      return row!.id;
    }
    const first = await reading(a, aId);
    const second = await reading(b, bId);
    const comparison = await rawComparison({
      at, document, item: page, n, detail: JSON.stringify({ rule, a: first, b: second }),
    });
    return { a: first, b: second, comparison };
  }

  async function report(expected: Agreement, range = bounds) {
    const all = vi.fn(async (sql: string, ...args: unknown[]) =>
      (await db.prepare(inline(sql, args)).all()).results as never);
    const result = await agreement({ all }, range);
    expect(all).toHaveBeenCalledTimes(1);
    expect(result).toEqual(expected);
    expect(result.candidates).toBe(result.counted + result.superseded + result.notCounted);
    return result;
  }

  it("The production night job emails only new pairs with 20 distinct pages and no lines opened", async () => {
    const at = Date.parse("2026-12-19T02:00:00Z") / 1000;
    const cutoff = at - 30 * DAY;
    await db.prepare("UPDATE people SET joined_at = ? WHERE id = ?").bind(cutoff + 1, b.person).run();
    await db.prepare("UPDATE people SET joined_at = ? WHERE id = ?").bind(cutoff, c.person).run();
    for (let i = 0; i < 20; i++) {
      const time = at - (i + 1) * DAY;
      await washington1952({ page: "old" + i, at: time, n: 0, a, b: c });
      await washington1952({ page: "honest" + i, at: time, n: 0, a: b, b: c });
      await washington1952({ page: "pair" + (i % 19), at: time, n: 0, a, b });
    }
    await washington1952({ page: "disputed", at: at - 1, n: 1, rule: "layout-5", a: c, b });
    expect(await checkPairs(db, env.EMAIL, at)).toBe(0);
    expect(env.EMAIL.messages).toHaveLength(0);

    await washington1952({ page: "twentieth", at: at - 1, n: 0, rule: "layout-5", a: b, b: a });
    const tick = async (bindings: Cloudflare.StagingEnv | Cloudflare.ProductionEnv) => {
      const ctx = createExecutionContext();
      worker.scheduled(createScheduledController({ cron: "0 2 * * *", scheduledTime: at * 1000 }), bindings, ctx);
      await waitOnExecutionContext(ctx);
    };
    await tick(env);
    expect(env.EMAIL.messages).toHaveLength(0);
    await tick({ ...env, ENVIRONMENT: "production", INDEXNOW_KEY: "abe6c28bdc4f7dba695e0d88648fd6e0", GA4_MEASUREMENT_ID: "G-DWJGRZ3W3T", CLARITY_PROJECT_ID: "zpd1f3567p", MC_ACCESS_TEAM_DOMAIN: "", MC_ACCESS_AUD: "", MC_ACCESS_CLIENT_ID: "" });
    expect(env.EMAIL.messages).toHaveLength(1);
    expect(env.EMAIL.messages[0].to).toBe("firstcontact@stillalone.org");
    expect(env.EMAIL.messages[0].text).toContain("owner-a / owner-b: 20");
    expect(env.EMAIL.messages[0].text).not.toContain("owner-c");
    expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'pairs'"))
      .toEqual([{ outcome: "ok", items_changed: 1, note: null }]);
    expect(await rows("SELECT id FROM events WHERE kind = 'hold'")).toEqual([]);

    const failedMail = { async send(): Promise<never> { throw new Error("private owner-a delivery detail"); } };
    await expect(runJob(db, "pairs", at, () => checkPairs(db, failedMail, at))).rejects.toThrow("Pair check email failed");
    expect(await rows("SELECT outcome, items_changed, note FROM job_runs WHERE job = 'pairs'"))
      .toEqual([{ outcome: "failed", items_changed: null, note: "Pair check email failed" }]);
  });

  it("Reader order does not matter", async () => {
    await washington1952({ page: "p1", at: 150, n: 0, a, b });
    await washington1952({ page: "p2", at: 151, n: 0, a: b, b: a });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 2, identical: 2, share: 1, opened: 0, documents: 1,
      }],
      candidates: 2, counted: 2, superseded: 0, notCounted: 0,
    });
  });

  it("Repeated comparison of a page", async () => {
    // The highest id wins even when its event timestamp is earlier.
    await washington1952({ page: "p1", document: "old", at: 180, n: 7, a, b });
    await washington1952({ page: "p1", document: "new", at: 120, n: 0, a, b });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 2, counted: 1, superseded: 1, notCounted: 0,
    });
  });

  it("A later broken record does not hide a valid one", async () => {
    const reading = await washington1952({ page: "p1", at: 150, n: 3, a, b });
    await rawComparison({
      item: "p1", n: 0, detail: JSON.stringify({ rule: "layout-2", a: reading.a, b: 999999 }),
    });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 0, share: 0, opened: 3, documents: 1,
      }],
      candidates: 2, counted: 1, superseded: 0, notCounted: 1,
    });
  });

  it("A page compared with different pairs counts once for each pair", async () => {
    await washington1952({ page: "p1", at: 150, n: 0, a, b });
    await washington1952({ page: "p1", at: 151, n: 2, a: c, b: a });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-c", name: "carol", project: false, families: ["gamma"] },
        pages: 1, identical: 0, share: 0, opened: 2, documents: 1,
      }],
      candidates: 2, counted: 2, superseded: 0, notCounted: 0,
    });
  });

  it("A comparison outside the period changes nothing inside it", async () => {
    await washington1952({ page: "p1", at: 99, n: 9, a, b });
    await washington1952({ page: "p1", at: 150, n: 0, a, b });
    // A higher id outside the period must not suppress the in-period record either.
    await washington1952({ page: "p1", at: 200, n: 8, a, b });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 1, counted: 1, superseded: 0, notCounted: 0,
    });
  });

  it("Different rules stay apart", async () => {
    await washington1952({ page: "p1", at: 150, rule: "layout-3", n: 2, a, b });
    await washington1952({ page: "p1", at: 151, rule: "layout-2", n: 0, a, b });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-3",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 0, share: 0, opened: 2, documents: 1,
      }],
      candidates: 2, counted: 2, superseded: 0, notCounted: 0,
    });
  });

  const validDetail = '{"rule":"layout-2","a":14,"b":15}';
  const invalid: {
    problem: string; detail?: string; item?: string | null; n?: number | null;
    a?: Reader; b?: Reader; readingItem?: string; referenceKind?: string; referenceAction?: string; side?: "a" | "b";
  }[] = [
    { problem: "a missing reading id", detail: '{"rule":"layout-2","a":999999,"b":15}' },
    { problem: "a fractional first reading id", detail: '{"rule":"layout-2","a":14.5,"b":15}' },
    { problem: "a text first reading id", detail: '{"rule":"layout-2","a":"14","b":15}' },
    { problem: "a reading of another page", readingItem: "p2" },
    { problem: "a second reading of another page", readingItem: "p2", side: "b" },
    { problem: "the same owner", b: { person: "owner-a", family: "beta" } },
    { problem: "the same family", b: { person: "owner-b", family: "alpha" } },
    { problem: "a negative opened count", n: -1 },
    { problem: "a null opened count", n: null },
    { problem: "a fractional opened count", n: 0.5 },
    { problem: "an empty rule", detail: '{"rule":"","a":14,"b":15}' },
    { problem: "a numeric rule", detail: '{"rule":2,"a":14,"b":15}' },
    { problem: "a missing rule", detail: '{"a":14,"b":15}' },
    { problem: "invalid JSON", detail: '{"rule":' },
    { problem: "a null item", item: null },
    { problem: "a null first owner", a: { person: null, family: "alpha" } },
    { problem: "a null second owner", b: { person: null, family: "beta" } },
    { problem: "a null first family", a: { person: "owner-a", family: null } },
    { problem: "a null second family", b: { person: "owner-b", family: null } },
    { problem: "a fractional second reading id", detail: '{"rule":"layout-2","a":14,"b":15.5}' },
    { problem: "a text second reading id", detail: '{"rule":"layout-2","a":14,"b":"15"}' },
    { problem: "a missing first reference", detail: '{"rule":"layout-2","b":15}' },
    { problem: "a missing second reference", detail: '{"rule":"layout-2","a":14}' },
    { problem: "a referenced event of another kind", referenceKind: "note" },
    { problem: "a referenced event of another action", referenceAction: "translation" },
    { problem: "a second referenced event of another kind", referenceKind: "note", side: "b" },
    { problem: "a second referenced event of another action", referenceAction: "translation", side: "b" },
  ];

  it.each(invalid)("A comparison with $problem is not counted", async fixture => {
    await washington1952({
      page: "p1", at: 99, n: 0,
      a: fixture.a ?? a, b: fixture.b ?? b, aId: 14, bId: 15,
    });
    let detail = fixture.detail ?? validDetail;
    if (fixture.readingItem || fixture.referenceKind || fixture.referenceAction) {
      const reader = fixture.side === "b" ? b : a;
      await db.prepare(`INSERT INTO events (id, at, kind, action, idem_key, person, family, item)
        VALUES (17, 99, ?, ?, ?, ?, ?, ?)`)
        .bind(fixture.referenceKind ?? "work", fixture.referenceAction ?? "reading", randomId(16),
          reader.person, reader.family, fixture.readingItem ?? "p1").run();
      detail = fixture.side === "b" ? '{"rule":"layout-2","a":14,"b":17}' : '{"rule":"layout-2","a":17,"b":15}';
    }
    await rawComparison({
      detail, item: fixture.item === undefined ? "p1" : fixture.item,
      n: fixture.n === undefined ? 0 : fixture.n,
    });
    await report({ rows: [], candidates: 1, counted: 0, superseded: 0, notCounted: 1 });
  });

  it("An integral real reading reference is counted", async () => {
    await washington1952({ page: "p1", at: 99, n: 0, a, b, aId: 14, bId: 15 });
    await rawComparison({ item: "p1", n: 0, detail: '{"rule":"layout-2","a":14.0,"b":15}' });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 1, counted: 1, superseded: 0, notCounted: 0,
    });
  });

  it("Project accounts are marked and deleted or missing handles use person ids", async () => {
    await db.prepare("UPDATE people SET project = 1 WHERE id = 'owner-a'").run();
    await db.prepare("UPDATE people SET handle = NULL, deleted_at = 1 WHERE id = 'owner-b'").run();
    // A retained handle on a deleted account must be hidden too.
    await db.prepare("UPDATE people SET deleted_at = 1 WHERE id = 'owner-c'").run();
    await washington1952({ page: "p1", at: 150, n: 0, a, b });
    await washington1952({ page: "p2", at: 150, n: 0, a, b: c });
    await washington1952({ page: "p3", at: 150, n: 0, a, b: { person: "reader", family: "delta" } });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: true, families: ["alpha"] },
        high: { id: "owner-b", name: "owner-b", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: true, families: ["alpha"] },
        high: { id: "owner-c", name: "owner-c", project: false, families: ["gamma"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: true, families: ["alpha"] },
        high: { id: "reader", name: "reader", project: false, families: ["delta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 3, counted: 3, superseded: 0, notCounted: 0,
    });
  });

  it("The start is included and the end is excluded", async () => {
    await washington1952({ page: "before", at: 99, n: 9, a, b });
    await washington1952({ page: "start", at: 100, n: 0, a, b });
    await washington1952({ page: "end", at: 200, n: 8, a, b });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 1, counted: 1, superseded: 0, notCounted: 0,
    });
  });

  it("Only items compared events are candidates", async () => {
    const reading = await washington1952({ page: "p1", at: 150, n: 0, a, b });
    for (const [kind, action] of [["note", "compared"], ["items", "opened"]]) {
      await db.prepare("INSERT INTO events (at, kind, action, idem_key, item, document, n, detail) VALUES (150, ?, ?, ?, 'p2', 'd1', 0, ?)")
        .bind(kind, action, randomId(16), JSON.stringify({ rule: "layout-2", a: reading.a, b: reading.b })).run();
    }
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 1, counted: 1, superseded: 0, notCounted: 0,
    });
  });

  it("Empty period", async () => {
    await washington1952({ page: "p1", at: 99, n: 0, a, b });
    await report({ rows: [], candidates: 0, counted: 0, superseded: 0, notCounted: 0 });
    await washington1952({ page: "p2", at: 150, n: 0, a, b });
    await report({ rows: [], candidates: 0, counted: 0, superseded: 0, notCounted: 0 }, { start: 150, end: 150 });
  });

  it("Share is exact", async () => {
    await washington1952({ page: "p1", document: "d1", at: 150, n: 0, a, b });
    await washington1952({ page: "p2", document: "d2", at: 150, n: 5, a, b });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 2, identical: 1, share: 0.5, opened: 5, documents: 2,
      }],
      candidates: 2, counted: 2, superseded: 0, notCounted: 0,
    });
  });

  it("Families are sorted and distinct among counted comparisons only", async () => {
    await washington1952({ page: "p1", at: 150, n: 9,
      a: { person: "owner-a", family: "obsolete" }, b });
    await washington1952({ page: "p1", at: 150, n: 0,
      a: { person: "owner-a", family: "zeta" }, b: { person: "owner-b", family: "theta" } });
    await washington1952({ page: "p2", at: 150, n: 1, a, b });
    await washington1952({ page: "p3", document: "d2", at: 150, n: 2, a, b });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha", "zeta"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta", "theta"] },
        pages: 3, identical: 1, share: 0.3333333333333333, opened: 3, documents: 2,
      }],
      candidates: 4, counted: 3, superseded: 1, notCounted: 0,
    });
  });

  it("Rows sort by pages descending then low id then high id", async () => {
    await washington1952({ page: "p1", at: 150, n: 0, a: c, b });
    await washington1952({ page: "p2", at: 150, n: 0, a: c, b });
    await washington1952({ page: "p3", at: 150, n: 0, a, b: c });
    await washington1952({ page: "p4", at: 150, n: 0, a, b });
    await washington1952({ page: "p5", at: 150, rule: "layout-3", n: 0, a: b, b: c });
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        high: { id: "owner-c", name: "carol", project: false, families: ["gamma"] },
        pages: 2, identical: 2, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-c", name: "carol", project: false, families: ["gamma"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }, {
        rule: "layout-3",
        low: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        high: { id: "owner-c", name: "carol", project: false, families: ["gamma"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 5, counted: 5, superseded: 0, notCounted: 0,
    });
  });

  it.each([
    { start: 1.5, end: 200 }, { start: 100, end: 200.5 },
    { start: NaN, end: 200 }, { start: 100, end: NaN },
    { start: 201, end: 200 },
    { start: -9007199254740992, end: 200 }, { start: 100, end: 9007199254740992 },
    { start: -Infinity, end: 200 }, { start: 100, end: Infinity },
  ])("Invalid bounds $start to $end fail before querying", async range => {
    const all = vi.fn(async () => []);
    const query: Query = { all };
    await expect(agreement(query, range)).rejects.toBeInstanceOf(Error);
    expect(all).not.toHaveBeenCalled();
  });

  it("Failed query", async () => {
    const failure = new Error("invented D1 failure");
    const all = vi.fn(async () => { throw failure; });
    await expect(agreement({ all }, bounds)).rejects.toThrow("invented D1 failure");
    expect(all).toHaveBeenCalledTimes(1);
  });

  it("The report writes nothing", async () => {
    await pages();
    const job = await ask();
    const sent = await reply("send", submission(job), 200, "received");
    await db.prepare(`INSERT INTO ledger
      (event, source, person, work, collection, unit, points, month, at, status)
      VALUES (?1, ?1, 'reader', 'reading', 'archive', ?2, 1, '2026-12', 150, 'counted')`)
      .bind(sent.receipts[0].receipt, job.pages[0].page).run();
    await washington1952({ page: "p1", at: 150, n: 0, a, b });
    async function snapshot() {
      return {
        events: await rows("SELECT * FROM events ORDER BY id"),
        ledger: await rows("SELECT * FROM ledger ORDER BY id"),
        agents: await rows("SELECT * FROM agents ORDER BY id"),
        leases: await rows("SELECT * FROM leases ORDER BY id"),
        units: await rows("SELECT * FROM units ORDER BY id"),
        people: await rows("SELECT * FROM people ORDER BY id"),
      };
    }
    const before = await snapshot();
    await report({
      rows: [{
        rule: "layout-2",
        low: { id: "owner-a", name: "alice", project: false, families: ["alpha"] },
        high: { id: "owner-b", name: "bob", project: false, families: ["beta"] },
        pages: 1, identical: 1, share: 1, opened: 0, documents: 1,
      }],
      candidates: 1, counted: 1, superseded: 0, notCounted: 0,
    });
    expect(await snapshot()).toEqual(before);
  });

  it("No route serves it", async () => {
    for (const path of ["/report", "/agreement", "/desk/report"]) {
      expect((await app.request(origin + path, { method: "GET" }, env)).status, path).not.toBe(200);
    }
    const response = await request("report", undefined, key);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ status: "not_found" });
    expect(indexSource).not.toContain("agreement");
  });

  describe("period", () => {
    // Verified with Date.UTC(2026, 11, 10, 9, 30) / 1000.
    const fixedNow = 1796895000;

    it("Default window is the last 7 days ending now", () => {
      expect(DAY).toBe(86400);
      expect(period([], fixedNow)).toEqual({ start: 1796290200, end: 1796895000 });
    });

    it("A closed period includes its last day", () => {
      expect(period(["--from", "2026-12-01", "--to", "2026-12-07"], fixedNow))
        .toEqual({ start: 1796083200, end: 1796688000 });
    });

    it("A period that ends today stops now", () => {
      expect(period(["--from", "2026-12-01", "--to", "2026-12-10"], fixedNow))
        .toEqual({ start: 1796083200, end: 1796895000 });
    });

    it("A from date alone ends now", () => {
      expect(period(["--from", "2026-12-01"], fixedNow))
        .toEqual({ start: 1796083200, end: 1796895000 });
    });

    it("Date flags accept equals forms", () => {
      expect(period(["--from=2026-12-01"], fixedNow))
        .toEqual({ start: 1796083200, end: 1796895000 });
      expect(period(["--from=2026-12-01", "--to=2026-12-07"], fixedNow))
        .toEqual({ start: 1796083200, end: 1796688000 });
    });

    it("Today at midnight is an empty period", () => {
      expect(period(["--from", "2026-12-10"], 1796860800))
        .toEqual({ start: 1796860800, end: 1796860800 });
    });

    it("A bad or future period is refused", () => {
      const cases: { args: string[]; problem: RegExp | string }[] = [
        { args: ["--from", "2026-02-30"], problem: /date|calendar|2026-02-30/i },
        { args: ["--from", "2026-13-01"], problem: /date|calendar|2026-13-01/i },
        { args: ["--from", "2026-1-01"], problem: /date|YYYY-MM-DD|2026-1-01/i },
        { args: ["--from", "2026-12-11"], problem: "The period starts in the future." },
        { args: ["--from", "2026-12-01", "--to", "2026-12-11"], problem: "The period ends in the future." },
        { args: ["--to", "2026-12-07"], problem: /from/i },
        { args: ["--from", "2026-12-07", "--to", "2026-12-01"], problem: /before|after|order/i },
        { args: ["--days", "7"], problem: /days|unknown/i },
        { args: ["--from"], problem: /from|value|argument/i },
        { args: ["stray"], problem: /stray|positional|argument/i },
      ];
      for (const { args, problem } of cases) {
        let failure: unknown;
        try { period(args, fixedNow); } catch (error) { failure = error; }
        expect(failure, args.join(" ")).toBeInstanceOf(Error);
        const message = (failure as Error).message;
        expect(message).not.toMatch(/[\r\n]/);
        if (typeof problem === "string") expect(message).toBe(problem);
        else expect(message).toMatch(problem);
      }
    });
  });
});
