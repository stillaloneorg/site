import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { publishTotals, readTotals } from "../src/desk/totals";
import { app } from "../src/index";
import { eligiblePath } from "../src/tracking/consent";
import { db, fileRow, first, firstReader } from "./desk-fixtures";
import { origin, signedInPerson, testEnv } from "./helpers/sign-in";

const prefix = "/internal/mission-control";
const audience = "mission-control-test-audience";
const client = "mission-control-test-client";
const at = Date.parse("2026-12-15T02:59:59Z") / 1000;
const day = 86400;
const startToday = at + 1 - day;
const alg = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
let keys: CryptoKeyPair;
let publicKey: JsonWebKey;
let team: string;
let valid: string;
let serial = 0;

function base64url(value: string) {
  return btoa(value).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function assertion(claims = {}, header = {}) {
  const data = [
    { alg: "RS256", kid: "first", ...header },
    { iss: team, aud: ["another-audience", audience], exp: at + 900, nbf: at, iat: at, common_name: client, ...claims },
  ].map(value => base64url(JSON.stringify(value))).join(".");
  const signature = await crypto.subtle.sign(alg, keys.privateKey, new TextEncoder().encode(data));
  return `${data}.${base64url(String.fromCharCode(...new Uint8Array(signature)))}`;
}

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["sign", "verify"]);
  if (!("publicKey" in pair)) throw new Error("Expected an RSA key pair");
  keys = pair;
  const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  if (!("kty" in jwk)) throw new Error("Expected an RSA JWK");
  publicKey = jwk;
});

beforeEach(async () => {
  team = `https://mc-test-${++serial}.cloudflareaccess.com`;
  vi.spyOn(Date, "now").mockReturnValue(at * 1000);
  vi.spyOn(globalThis, "fetch").mockImplementation(async input => {
    expect(String(input)).toBe(`${team}/cdn-cgi/access/certs`);
    return Response.json({ keys: [{ ...publicKey, kid: "first" }] });
  });
  valid = await assertion();
});

afterEach(() => vi.restoreAllMocks());

function trackedDb(fail?: RegExp) {
  const statements: string[] = [];
  const DB = new Proxy(db, {
    get(target, key: keyof D1Database) {
      if (key === "prepare") return (sql: string) => {
        statements.push(sql);
        if (fail?.test(sql)) throw new Error("Fixture read failure");
        return target.prepare(sql);
      };
      return (...args: unknown[]) => {
        statements.push(key);
        return Reflect.apply(target[key], target, args);
      };
    },
  });
  return { DB, statements };
}

function request(path: string, options: {
  jwt?: string | null; method?: string; cookie?: string; DB?: D1Database; staging?: boolean; missing?: string;
} = {}) {
  const headers = new Headers();
  const jwt = options.jwt === undefined ? valid : options.jwt;
  if (jwt !== null) headers.set("Cf-Access-Jwt-Assertion", jwt);
  if (options.cookie) headers.set("Cookie", options.cookie);
  const vars: Record<string, string> = { MC_ACCESS_TEAM_DOMAIN: team, MC_ACCESS_AUD: audience, MC_ACCESS_CLIENT_ID: client };
  if (options.missing) delete vars[options.missing];
  return app.request(origin + prefix + path, { method: options.method, headers }, {
    ...testEnv(), ENVIRONMENT: options.staging ? "staging" : "production", DB: options.DB ?? db,
    ...vars, GA4_MEASUREMENT_ID: "G-MCTEST", CLARITY_PROJECT_ID: "mctest",
  });
}

function expectPrivate(response: Response) {
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.has("Set-Cookie")).toBe(false);
}

async function expectRefusal(response: Response) {
  expectPrivate(response);
  expect(response.status).toBe(404);
  if (response.body !== null) {
    const html = await response.text();
    expect(html).toContain("<h1>Page not found</h1>");
    expect(html).not.toContain("/assets/tracking/");
  }
}

async function expectUnavailable(query: string, response: Response) {
  expectPrivate(response);
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ query, as_of: null, rows: [], next: null, error: "unavailable" });
}

function totals(data: Record<string, unknown> | string) {
  return db.prepare("INSERT OR REPLACE INTO totals (id, as_of, data) VALUES (1, ?, ?)")
    .bind(at - 60, typeof data === "string" ? data : JSON.stringify(data)).run();
}

function project(id: string, state: string, kind = "collection") {
  return db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES (?, ?, ?, '{}', 'sha', 0)`)
    .bind(id, kind, state).run();
}

describe("Mission control Access", () => {
  it("refuses missing configuration, staging, missing or malformed assertions and non-GET methods without D1", async () => {
    const { DB, statements } = trackedDb();
    for (const options of [
      { missing: "MC_ACCESS_TEAM_DOMAIN" }, { missing: "MC_ACCESS_AUD" }, { missing: "MC_ACCESS_CLIENT_ID" },
      { staging: true }, { jwt: null }, { jwt: "this.is.not+a-jwt" }, { method: "POST" }, { method: "HEAD" },
      { jwt: await assertion({}, { alg: "HS256" }) },
    ]) {
      await expectRefusal(await request("/totals", { ...options, DB }));
    }
    expect(statements).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a bad signature and mismatched or expired claims without D1", async () => {
    const { DB, statements } = trackedDb();
    const badSignature = valid.slice(0, valid.lastIndexOf(".") + 1) + base64url("\0".repeat(256));
    for (const jwt of [badSignature, await assertion({ iss: "https://other.cloudflareaccess.com" }),
      await assertion({ aud: [audience + "-other"] }), await assertion({ exp: at }), await assertion({ nbf: at + 61 }),
      await assertion({ iat: at + 61 }), await assertion({ common_name: client + "-other" })]) {
      await expectRefusal(await request("/totals", { DB, jwt }));
    }
    expect(statements).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps keys for ten minutes, refreshes once for an unknown kid and refuses if it stays unknown", async () => {
    const { DB, statements } = trackedDb();
    await totals({ pages_unread: 1 });
    expect((await request("/totals")).status).toBe(200);
    expect((await request("/totals")).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
    await expectRefusal(await request("/totals", { DB, jwt: await assertion({}, { kid: "unknown" }) }));
    expect(statements).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.mocked(Date.now).mockReturnValue((at + 600) * 1000);
    expect((await request("/totals")).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("refuses a certs request that times out without touching D1", async () => {
    const { DB, statements } = trackedDb();
    vi.mocked(fetch).mockImplementationOnce(async (_input, init) => {
      const signal = init?.signal;
      if (!signal) throw new Error("Missing certs timeout signal");
      return new Promise<Response>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
    });
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await expectRefusal(await request("/totals", { DB }));
    expect(timeout).toHaveBeenCalledWith(3000);
    expect(statements).toEqual([]);
  }, 10_000);

  it("ignores a signed-in person's session on both refusal and success, and writes nothing", async () => {
    const { person, cookie } = await signedInPerson(testEnv());
    const lastSeen = at - 3601;
    await db.prepare("UPDATE sessions SET last_seen = ? WHERE person = ?").bind(lastSeen, person).run();
    await totals({ pages_unread: 7 });

    const { DB, statements } = trackedDb();
    await expectRefusal(await request("/totals", { DB, cookie, jwt: "invalid" }));
    await expectRefusal(await request("/no/such/path", { DB, cookie }));
    await expectRefusal(await request("", { DB, cookie }));
    await expectRefusal(await request("/", { DB, cookie }));
    expect(statements).toEqual([]);
    const response = await request("/totals", { DB, cookie });
    expect(response.status).toBe(200);
    expectPrivate(response);
    expect(statements).toEqual(["SELECT as_of, data FROM totals WHERE id = 1"]);
    expect(await db.prepare("SELECT last_seen FROM sessions WHERE person = ?").bind(person).first("last_seen")).toBe(lastSeen);
  });

  it("refuses an unknown query and rejects unknown or malformed parameters before reading", async () => {
    const { DB, statements } = trackedDb();
    await expectRefusal(await request("/unknown", { DB }));
    await expectRefusal(await request("/constructor", { DB }));
    for (const path of ["/totals?limit=100000", "/hours?since=YQ", "/collections?offset=0", "/collections?since=",
      "/collections?since=%2F", "/collections?since=YQ&since=Yg"]) {
      const response = await request(path, { DB });
      expectPrivate(response);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "bad_parameter" });
    }
    expect(statements).toEqual([]);
    expect(eligiblePath("/internal")).toBe(false);
    expect(eligiblePath("/internal/child")).toBe(false);
    expect(eligiblePath("/internal-help")).toBe(true);
  });
});

describe("Mission control catalogue", () => {
  it("returns only the declared totals, preserving missing and stored nulls and genuine zeros", async () => {
    await expectUnavailable("totals", await request("/totals"));
    await totals("not-json");
    await expectUnavailable("totals", await request("/totals"));
    await totals({ pages_unread: "five" });
    await expectUnavailable("totals", await request("/totals"));
    expect(await readTotals(db, ["pages_unread"])).toEqual({ as_of: at - 60, values: { pages_unread: null } });
    await totals({ pages_known: 9, pages_unread: 0, flags_waiting: null, internal_extra: "hidden" });
    const response = await request("/totals");
    expect(response.status).toBe(200);
    const expected: Record<string, number | null> = { pages_known: 9, pages_unread: 0 };
    const keys = ["pages_known", "pages_read_once", "pages_read_twice", "pages_unread", "lines_waiting", "lines_third_check",
      "lines_settled_today", "documents_known", "documents_finished", "collections_open", "english_waiting", "english_oldest_wait",
      "flags_waiting", "flags_oldest_wait", "agents_24h", "volunteers", "second_waiting_day",
      ...["claude", "gpt", "gemini", "grok", "muse", "other"].flatMap(family =>
        [`second_waiting_${family}`, `second_oldest_wait_${family}`, `second_mean_wait_${family}`])].sort();
    expect(await response.json()).toEqual({ query: "totals", as_of: at - 60, next: null,
      rows: keys.map(key => ({ key, value: expected[key] ?? null })) });
  });

  it("publishes zero elapsed wait when a first reading arrives after the scheduled tick", async () => {
    const scheduled = at - at % 60;
    await firstReader();
    await first(scheduled + 1);
    await publishTotals(db, scheduled);
    const response = await request("/totals");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ as_of: scheduled, rows: expect.arrayContaining([
      { key: "second_oldest_wait_claude", value: 0 },
      { key: "second_oldest_wait_gpt", value: null },
    ]) });
  });

  it("keeps old collection totals and hourly rows, including null snapshots and empty tables", async () => {
    for (const [query, table] of [["collection-totals", "collection_totals"], ["hours", "hours"]]) {
      const { DB } = trackedDb(new RegExp(`FROM ${table}`));
      await expectUnavailable(query, await request(`/${query}`, { DB }));
      const response = await request(`/${query}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ query, as_of: at, rows: [], next: null });
    }
    const counts = { pages_known: 12, pages_read_once: 10, pages_read_twice: 8, pages_settled: 7, pages_to_read: 2,
      pages_translated: 5, lines_open: 6, lines_waiting: 4, pages_scan_shown: 12, documents_known: 9, documents_finished: 5 };
    const second_by_family = { claude: 1, gpt: 2, gemini: 3, grok: 4, muse: 5, other: 0 };
    const older = at - 7200, newer = at - 3600;
    await db.prepare("INSERT INTO collection_totals VALUES ('b', ?, ?), ('a', ?, ?)")
      .bind(older, JSON.stringify({ ...counts, second_by_family, oldest: [] }), newer,
        JSON.stringify({ ...counts, second_by_family, oldest: [{ document: "a/file/d001" }] })).run();
    const byFamily = { second_claude: 1, second_gpt: 2, second_gemini: 3, second_grok: 4, second_muse: 5, second_other: 0 };
    const collectionResponse = await request("/collection-totals", { DB: trackedDb().DB });
    expect(await collectionResponse.json()).toEqual({ query: "collection-totals", as_of: newer, next: null, rows: [
      { collection: "a", as_of: newer, ...counts, ...byFamily }, { collection: "b", as_of: older, ...counts, ...byFamily },
    ] });
    const hour = Math.floor((at - 7 * day) / 3600) * 3600;
    await db.prepare("INSERT INTO hours VALUES (?, 5, 6, 7, 8, ?, 99), (?, 0, 4, NULL, NULL, NULL, 98)")
      .bind(hour + 3600, hour + 3900, hour).run();
    const hourResponse = await request("/hours", { DB: trackedDb().DB });
    expect(await hourResponse.json()).toEqual({ query: "hours", as_of: hour + 3600, next: null, rows: [
      { hour, pages: 0, decisions: 4, lines_waiting: null, agents_24h: null, snap_at: null },
      { hour: hour + 3600, pages: 5, decisions: 6, lines_waiting: 7, agents_24h: 8, snap_at: hour + 3900 },
    ] });
  });

  it("reads queues and stops from the publication even with 128,000 pages awaiting a second read", async () => {
    await expectUnavailable("queues", await request("/queues"));
    await project("a", "open");
    await project("b", "open");
    await project("us-bluebook", "open");
    await project("paused", "paused");
    await db.prepare(`WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i < 128000)
      INSERT INTO units (id, collection, document, state, opened_at, changed_at)
      SELECT 'us-bluebook/f/p' || i, 'us-bluebook', 'us-bluebook/f/d001', 'read_once', 0, 0 FROM n`).run();
    const counts = { pages_unread: 90, second_waiting_claude: 1, second_waiting_gpt: 2, second_waiting_grok: 3,
      second_waiting_gemini: 4, second_waiting_muse: 5, second_waiting_other: 6, lines_third_check: 17,
      lines_waiting: 1001, english_waiting: 11, flags_waiting: 4, "lines_waiting:a": 4000, "lines_waiting:b": 4001 };
    await totals(counts);
    const { DB, statements } = trackedDb();
    const response = await request("/queues", { DB });
    expect(response.status).toBe(200);
    expect(statements).toHaveLength(2);
    expect(statements[0]).toBe("SELECT as_of, data FROM totals WHERE id = 1");
    expect(statements[1]).toMatch(/^SELECT id AS collection FROM projects\s+WHERE kind = 'collection' AND state = 'open' ORDER BY id$/);
    expect(await response.json()).toEqual({ query: "queues", as_of: at - 60, next: null, rows: [
      { kind: "queue", queue: "first_reads", unit: "pages", waiting: 90 },
      { kind: "queue", queue: "second_reads", unit: "pages", waiting: 21 },
      { kind: "queue", queue: "third_readings", unit: "lines", waiting: 17 },
      { kind: "queue", queue: "people", unit: "lines", waiting: 1001 },
      { kind: "queue", queue: "english", unit: "documents", waiting: 11 },
      { kind: "queue", queue: "flags", unit: "flags", waiting: 4 },
      { kind: "stop", collection: "a", lines_waiting: 4000, limit: 4000, headroom: 0, blocked: 0 },
      { kind: "stop", collection: "b", lines_waiting: 4001, limit: 4000, headroom: 0, blocked: 1 },
      { kind: "stop", collection: "us-bluebook", lines_waiting: 0, limit: 4000, headroom: 4000, blocked: 0 },
    ] });
    await totals({ ...counts, pages_unread: null, second_waiting_gpt: undefined });
    const gap = await (await request("/queues")).json<{ rows: { waiting: number | null }[] }>();
    expect(gap.rows.slice(0, 2).map(row => row.waiting)).toEqual([null, null]);
    await expectUnavailable("queues", await request("/queues", { DB: trackedDb(/FROM projects/).DB }));
  }, 20_000);

  it("allows 5,000 queue rows and refuses 5,001", async () => {
    await totals({});
    await db.prepare(`WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i < 4994)
      INSERT INTO projects (id, kind, state, data, "commit", changed_at)
      SELECT 'c' || i, 'collection', 'open', '{}', 'sha', 0 FROM n`).run();
    const response = await request("/queues");
    expect(response.status).toBe(200);
    expect((await response.json<{ rows: unknown[] }>()).rows).toHaveLength(5_000);
    await project("extra", "open");
    await expectUnavailable("queues", await request("/queues"));
  });

  it("sweeps two collection slices, counting cut files by their latest São Paulo day", async () => {
    await project("a-open", "open");
    await project("b-files-only", "approved");
    await project("us-bluebook", "paused");
    await project("q-draft", "draft");
    await project("other-kind", "open", "checking");
    await fileRow("a-open/cut", "a-open", { cut: startToday - day });
    await db.prepare("UPDATE files SET cut_at = ? WHERE id = 'a-open/cut'").bind(startToday).run();
    await fileRow("a-open/uncut", "a-open");
    await fileRow("b-files-only/cut", "b-files-only", { cut: startToday - 27 * day });
    await fileRow("us-bluebook/old", "us-bluebook", { cut: startToday - 27 * day - 1 });
    await db.prepare(`WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i < 5999)
      INSERT INTO units (id, collection, document, file, state, text_use, opened_at, changed_at)
      SELECT printf('a-open/cut/p%05d', i), 'a-open', 'a-open/cut/d001', 'a-open/cut', 'not_started',
        CASE WHEN i = 1 THEN 'held' ELSE 'publish' END, 0, 0 FROM n`).run();
    await db.prepare(`INSERT INTO units (id, collection, document, file, state, opened_at, changed_at) VALUES
      ('a-open/uncut/p001', 'a-open', 'a-open/uncut/d001', 'a-open/uncut', 'not_started', 0, 0),
      ('q-draft/file/p001', 'q-draft', 'q-draft/file/d001', 'q-draft/file', 'not_started', 0, 0),
      ('us-bluebook/old/p001', 'us-bluebook', 'us-bluebook/old/d001', 'us-bluebook/old', 'not_started', 0, 0)`).run();
    const response = await request("/collections");
    expect(response.status).toBe(200);
    const first = await response.json<{ next: string }>();
    expect(first.next).toMatch(/^[A-Za-z0-9_-]{1,400}$/);
    const days = Array<number>(28).fill(0);
    expect(first).toEqual({ query: "collections", as_of: at, next: first.next, rows: [
      { collection: "a-open", state: "open", files: 2, files_cut: 1, files_eligible: null,
        cut_by_day: [...days.slice(1), 1], pages: 6000, held: 1, pages_in_cut_files: 5999 },
      { collection: "b-files-only", state: "approved", files: 1, files_cut: 1, files_eligible: null,
        cut_by_day: [1, ...days.slice(1)], pages: 0, held: 0, pages_in_cut_files: 0 },
      { collection: "us-bluebook", state: "paused", files: 1, files_cut: 1, files_eligible: null,
        cut_by_day: days, pages: 0, held: 0, pages_in_cut_files: 0 },
    ] });
    const continuation = await request(`/collections?since=${first.next}`);
    expect(continuation.status).toBe(200);
    expect(await continuation.json()).toEqual({ query: "collections", as_of: at, next: null, rows: [
      { collection: "us-bluebook", state: null, files: null, files_cut: null, files_eligible: null,
        cut_by_day: null, pages: 1, held: 0, pages_in_cut_files: 1 },
    ] });
    await expectUnavailable("collections", await request("/collections", { DB: trackedDb(/FROM files GROUP BY/).DB }));
  });

  it("refuses to encode a forbidden unit ID in a collections cursor", async () => {
    await project("c0", "open");
    await db.prepare(`WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i < 6000)
      INSERT INTO units (id, collection, document, state, opened_at, changed_at)
      SELECT CASE WHEN i = 6000 THEN 'c0/person@example.org/p6800' ELSE printf('c0/file/p%04d', i) END,
        'c0', 'c0/file/d001', 'not_started', 0, 0 FROM n`).run();
    await expectUnavailable("collections", await request("/collections"));
  });

  it("pages through a file name with spaces and parentheses", async () => {
    await project("c0", "open");
    await db.prepare(`WITH RECURSIVE n(i) AS (VALUES (1) UNION ALL SELECT i+1 FROM n WHERE i < 6000)
      INSERT INTO units (id, collection, document, state, opened_at, changed_at)
      SELECT printf('c0/Field notes (1)/p%04d', i), 'c0', 'c0/Field notes (1)/d001', 'not_started', 0, 0 FROM n`).run();
    const response = await request("/collections");
    expect(response.status).toBe(200);
    expect((await response.json<{ next: string | null }>()).next).not.toBeNull();
  });

  it.each(["person@example.org", "https://example.org/record", "archive/file/d001"])(
    "rejects a forbidden value in a collection field (%s)", async collection => {
      await project(collection, "open");
      await totals({});
      await expectUnavailable("queues", await request("/queues"));
    },
  );
});
