import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import instructions from "../src/agents/agents.txt";
import { files } from "../src/agents/instructions";
import { namedChoiceSql, queueChoiceSql, skipChoiceSql } from "../src/desk/leases";
import { recordReading } from "../src/desk/reading";
import worker, { app } from "../src/index";
import { db, crashTestDummy, rows } from "./desk-fixtures";
import { device, hidden, origin, redirect, signedInPerson, testEnv } from "./helpers/sign-in";

const version = Number(/^Version: (\d+)$/m.exec(instructions)![1]);
const file = "archive/Field notes";
const holder = "https://holder.example/file/1";
const fingerprint = (page: number) => page.toString(16).padStart(64, "0");

let env: ReturnType<typeof testEnv>;
let key: string;

function collection(id: string, state = "open") {
  return db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', ?, '{"language":"fr"}', 'sample', 0)`).bind(id, state).run();
}

async function agent(id: string, owner = "reader") {
  const bearer = "sa_" + randomId(32);
  await db.prepare(`INSERT INTO agents (id, owner, family, model, name, effort, tool, state, key_hash)
    VALUES (?, ?, 'other', 'reader', ?, 'default', 'local', 'active', ?)`).bind(id, owner, id, await hash(bearer)).run();
  return bearer;
}

beforeEach(async () => {
  env = testEnv();
  await crashTestDummy("reader");
  key = await agent("first");
  await collection("archive");
});

async function page(number = 1, { source = file, opened = 10, scan = "shown", text = "publish", link = null }:
  { source?: string; opened?: number; scan?: string; text?: string; link?: string | null } = {}) {
  const id = source + "/p" + String(number).padStart(3, "0");
  // Stand in for the completed cut that makes these reading jobs eligible.
  await db.prepare("INSERT OR IGNORE INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)")
    .bind(source, source.split("/")[0], opened, opened).run();
  await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, scan_use, text_use,
    holder_url, scan_sha256, opened_at, changed_at) VALUES (?, ?, ?, ?, ?, 'not_started', ?, ?, ?, ?, ?, ?)`)
    .bind(id, source.split("/")[0], source + "/d001", source, number, scan, text, link,
      scan === "shown" ? fingerprint(number) : null, opened, opened).run();
  return id;
}

type Reply = {
  version: number; status: string; lease: string; expires_at: number; document: string;
  pages: { page: string; holder_page: number; scan?: string; scan_sha256?: string; holder_link?: string }[];
  receipts: { page: string; receipt: number }[]; retry_after?: number; field?: string; page?: string;
};

function request(path: string, fields: object | undefined, bearer: string) {
  const headers = new Headers({ Authorization: "Bearer " + bearer });
  if (fields) headers.set("Content-Type", "application/json");
  return app.request(new Request(origin + "/desk/" + path, {
    method: fields ? "POST" : "GET", headers, body: JSON.stringify(fields),
  }), undefined, env);
}

async function reply(path: string, fields: object | undefined, http: number, status: string, bearer = key) {
  const response = await request(path, fields, bearer);
  expect(response.status).toBe(http);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  const raw = await response.text();
  expect(raw.includes(bearer)).toBe(false);
  if (http >= 400) expect(raw).not.toMatch(/constraint|idem_key|500 internal server error/i);
  const body: Reply = JSON.parse(raw);
  expect(body).toMatchObject({ version, status });
  if (["kept", "paused", "project_paused", "no_work"].includes(status)) {
    expect(body.retry_after).toBe(300);
    expect(response.headers.get("Retry-After")).toBe("300");
  }
  return body;
}

function ask(bearer = key, fields = {}) {
  return reply("ask", fields, 201, "leased", bearer);
}

function submission(job: Reply) {
  return { lease: job.lease, pages: job.pages.map(({ page, scan_sha256, holder_page }) =>
    ({ page, scan_sha256, text: "Reading of sheet " + holder_page })) };
}

async function leaseEvent(id: string, action: string, detail: object) {
  const key = id + (action === "taken" ? ":taken" : ":ended");
  const events = await rows("SELECT idem_key, detail FROM events WHERE kind = 'lease' AND ref = ? AND action = ?", id, action);
  expect(events).toHaveLength(1);
  expect(events[0].idem_key).toBe(key);
  expect(JSON.parse(String(events[0].detail))).toEqual(detail);
  if (action !== "taken") {
    expect(await rows("SELECT ended_at FROM leases WHERE id = ?", id)).toEqual([{ ended_at: expect.any(Number) }]);
  }
}

async function minute(scheduledTime = Date.now()) {
  const ctx = createExecutionContext();
  worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime }), { ...env, GITHUB_APP_KEY: "" }, ctx);
  await waitOnExecutionContext(ctx);
  expect(await rows("SELECT outcome, items_changed FROM job_runs WHERE job = 'leases'")).toEqual([{ outcome: "ok", items_changed: 1 }]);
}

it("An agent asks and gets a lease with pages, fingerprints and a scan address", async () => {
  const ids = [await page(), await page(2)];
  const start = now();
  const job = await ask();
  expect(job.lease).toMatch(/^[A-Za-z0-9_-]{22}$/);
  expect(job.expires_at).toBeGreaterThanOrEqual(start + 1200);
  expect(job.expires_at).toBeLessThanOrEqual(now() + 1200);
  expect(job).toMatchObject({ kind: "reading", project: "archive", language: "fr", document: file + "/d001" });
  expect(job.pages).toHaveLength(2);
  for (const [i, id] of ids.entries()) {
    const offered = job.pages.find(p => p.page === id);
    expect(offered).toEqual({ page: id, holder_page: i + 1, scan_sha256: fingerprint(i + 1), scan: expect.any(String) });
    const scan = new URL(offered!.scan!);
    expect([scan.origin, scan.pathname, scan.searchParams.get("page")]).toEqual([origin, "/desk/scan", id]);
  }
  expect(await rows("SELECT * FROM leases")).toEqual([{
    id: job.lease, agent: "first", kind: "reading", collection: "archive", document: job.document,
    taken_at: job.expires_at - 1200, expires_at: job.expires_at, ended_at: null,
  }]);
  await leaseEvent(job.lease, "taken", { expires_at: job.expires_at, pages: { [ids[0]]: "shown", [ids[1]]: "shown" }, describe: true, named_cases: [] });
});

it("A holder-link page comes with the holder's link and no desk scan", async () => {
  const id = await page(1, { scan: "holder_link", link: holder });
  const job = await ask();
  expect(job.pages).toEqual([{ page: id, holder_page: 1, holder_link: holder }]);
  await leaseEvent(job.lease, "taken", { expires_at: job.expires_at, pages: { [id]: "holder_link" }, describe: true, named_cases: [] });
});

it("A held page is never offered", async () => {
  await page(1, { text: "held" });
  await page(2, { scan: "holder_link" });
  const shown = await page(3);
  const job = await ask();
  expect(job.pages.map(p => p.page)).toEqual([shown]);
  await leaseEvent(job.lease, "taken", { expires_at: job.expires_at, pages: { [shown]: "shown" } });
});

it("An agent with a lease is refused a second one and gets its job again", async () => {
  await db.exec("UPDATE people SET project = 1 WHERE id = 'reader'");
  const id = await page();
  await page(1, { source: "archive/Other", opened: 20 });
  const job = await ask();
  const again = await reply("ask", {}, 409, "lease_held");
  expect(again).toMatchObject({ ...job, status: "lease_held" });
  expect(await rows("SELECT id FROM leases")).toEqual([{ id: job.lease }]);
  expect(await rows("SELECT idem_key FROM events WHERE kind = 'lease'")).toEqual([{ idem_key: job.lease + ":taken" }]);
  await leaseEvent(job.lease, "taken", { expires_at: job.expires_at, pages: { [id]: "shown" }, describe: true, named_cases: [] });
});

// If Miniflare serialises the asks, the second agent sees an empty queue before it tries a batch.
it("Two agents asking at once take the only document once", async () => {
  await page();
  const other = await agent("second");
  const responses = await Promise.all([request("ask", {}, key), request("ask", {}, other)]);
  const [empty, leased] = responses.sort((a, b) => a.status - b.status);
  expect([empty.status, leased.status]).toEqual([200, 201]);
  expect(await empty.json()).toMatchObject({ status: "no_work" });
  const job = await leased.json<Reply>();
  expect(job.status).toBe("leased");
  expect(await rows("SELECT ref FROM events WHERE kind = 'lease' AND action = 'taken'")).toEqual([{ ref: job.lease }]);
});

// If Miniflare serialises the asks, the second ask finds the live lease before it tries a batch.
it("Two concurrent asks from one agent return the same lease", async () => {
  await page();
  const responses = await Promise.all([request("ask", {}, key), request("ask", {}, key)]);
  const [leased, held] = responses.sort((a, b) => a.status - b.status);
  expect([leased.status, held.status]).toEqual([201, 409]);
  const job = await leased.json<Reply>();
  expect(job).toMatchObject({ status: "leased", lease: expect.any(String) });
  expect(await held.json()).toMatchObject({ status: "lease_held", lease: job.lease });
});

it("An ask that finds nothing because the agent's other ask took the document returns that job", async ({ onTestFinished }) => {
  const document = (await page()).replace("/p001", "/d001");
  const prepare = env.DB.prepare.bind(env.DB);
  let taken: Reply | undefined;
  // The other ask commits after this one found no live lease and before it chooses.
  const spy = vi.spyOn(env.DB, "prepare").mockImplementation(sql => {
    const statement = prepare(sql);
    if (sql !== namedChoiceSql || taken) return statement;
    return { bind: (...args: unknown[]) => ({ first: async () => {
      spy.mockRestore();
      taken = await ask(key, { document });
      return statement.bind(...args).first();
    } }) } as unknown as D1PreparedStatement;
  });
  onTestFinished(() => spy.mockRestore());
  const held = await reply("ask", { document }, 409, "lease_held");
  expect(taken).toBeDefined();
  expect(held).toEqual({ ...taken, status: "lease_held" });
  await reply("ask", { document }, 200, "no_work", await agent("second"));
});

it("A heartbeat moves the expiry and writes no event", async () => {
  await page();
  const { lease } = await ask();
  const before = await rows("SELECT id FROM events");
  await db.prepare("UPDATE leases SET taken_at = taken_at - 360, expires_at = expires_at - 360 WHERE id = ?").bind(lease).run();
  const start = now();
  const kept = await reply("keep", { lease }, 200, "kept");
  expect(kept.expires_at).toBeGreaterThanOrEqual(start + 1200);
  expect(kept.expires_at).toBeLessThanOrEqual(now() + 1200);
  expect((await reply("keep", { lease }, 200, "kept")).expires_at).toBe(kept.expires_at);
  expect(await rows("SELECT expires_at FROM leases WHERE id = ?", lease)).toEqual([{ expires_at: kept.expires_at }]);
  const taken = now() - 110 * 60;
  await db.prepare("UPDATE leases SET taken_at = ?, expires_at = ? WHERE id = ?").bind(taken, now() + 240, lease).run();
  expect((await reply("keep", { lease }, 200, "kept")).expires_at).toBe(taken + 7200);
  expect(await rows("SELECT expires_at FROM leases WHERE id = ?", lease)).toEqual([{ expires_at: taken + 7200 }]);
  expect(await rows("SELECT id FROM events")).toEqual(before);
});

it("An expired lease is ended by the minute job and its job is offered again first", async () => {
  const oldest = await page();
  await page(1, { source: "archive/Other", opened: 20 });
  const { lease, document } = await ask();
  expect(document).toBe(file + "/d001");
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, lease).run();
  await minute();
  await leaseEvent(lease, "expired", {});
  expect(await rows("SELECT opened_at FROM units WHERE id = ?", oldest)).toEqual([{ opened_at: 10 }]);
  expect((await ask(await agent("second"))).document).toBe(document);
});

it("A late minute job ends an expired lease at the current time", async () => {
  await page();
  const { lease } = await ask();
  await db.prepare("UPDATE leases SET taken_at = taken_at - 1201, expires_at = expires_at - 1201 WHERE id = ?").bind(lease).run();
  const start = now();
  const scheduled = start - 3600;
  await minute(scheduled * 1000);
  const end = await db.prepare(`SELECT l.taken_at, l.ended_at, e.at FROM leases l JOIN events e ON e.ref = l.id
    WHERE l.id = ? AND e.kind = 'lease' AND e.action = 'expired'`).bind(lease)
    .first<{ taken_at: number; ended_at: number; at: number }>();
  expect(end!.ended_at).toBeGreaterThanOrEqual(end!.taken_at);
  expect(end!.ended_at).toBeGreaterThanOrEqual(start);
  expect(end!.ended_at).toBeLessThanOrEqual(now());
  expect(end!.at).toBe(end!.ended_at);
  expect(await rows("SELECT last_attempt FROM job_runs WHERE job = 'leases'")).toEqual([{ last_attempt: scheduled }]);
});

it("A scan is served only to the agent holding its lease", async () => {
  const shown = await page();
  const sibling = await page(2, { text: "held" });
  const bytes = new Uint8Array([0, 255, 32, 13]);
  await env.SCANS.put("scans/archive/Field notes/p001", bytes, {
    httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: fingerprint(1) },
  });
  const job = await ask();
  expect(job.pages.map(p => p.page)).toEqual([shown]);
  const scan = "scan?page=" + encodeURIComponent(shown);
  const response = await request(scan, undefined, key);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Type")).toBe("image/png");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  // Release the sibling after the ask so that only the taken list excludes it.
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(sibling).run();
  await reply("scan?page=" + encodeURIComponent(sibling), undefined, 404, "not_your_lease");
  await reply(scan, undefined, 404, "not_your_lease", await agent("second"));
});

it("A scan with a different or missing stored fingerprint answers scan_missing", async () => {
  const id = await page();
  await ask();
  for (const customMetadata of [{ sha256: fingerprint(2) }, undefined]) {
    await env.SCANS.put("scans/" + id, "stale scan", { customMetadata });
    await reply("scan?page=" + encodeURIComponent(id), undefined, 404, "scan_missing");
  }
});

it("A Blue Book page at the desk", async () => {
  const id = await page();
  const bytes = "Reading copy bytes";
  const digest = await hash(bytes);
  await db.prepare("UPDATE units SET scan_read_sha256 = ? WHERE id = ?").bind(digest, id).run();
  await env.SCANS.put("scans/" + id, "Original scan bytes", {
    httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: fingerprint(1) },
  });
  await env.SCANS.put("scans/" + id + ".read", bytes, {
    httpMetadata: { contentType: "image/webp" }, customMetadata: { sha256: digest },
  });
  const job = await ask();
  expect(job.pages).toEqual([{ page: id, holder_page: 1, scan: expect.any(String), scan_sha256: digest }]);
  const scan = "scan?page=" + encodeURIComponent(id);
  await reply(scan, undefined, 404, "not_your_lease", await agent("second"));
  const response = await request(scan, undefined, key);
  expect(response.status).toBe(200);
  expect(response.headers.get("Content-Type")).toBe("image/webp");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const downloaded = await response.text();
  expect(downloaded).toBe(bytes);
  const downloadedDigest = await hash(downloaded);
  expect(downloadedDigest).toBe(job.pages[0].scan_sha256);
  const body = submission(job);
  body.pages[0].scan_sha256 = downloadedDigest;
  expect((await reply("send", body, 200, "received")).receipts).toEqual([{ page: id, receipt: expect.any(Number) }]);
});

it("A changed reading copy refuses the downloaded digest as scan_changed", async () => {
  const id = await page();
  const bytes = "Reading copy before the change";
  const digest = await hash(bytes);
  await db.prepare("UPDATE units SET scan_read_sha256 = ? WHERE id = ?").bind(digest, id).run();
  await env.SCANS.put("scans/" + id + ".read", bytes, {
    httpMetadata: { contentType: "image/webp" }, customMetadata: { sha256: digest },
  });
  const job = await ask();
  expect(job.pages[0].scan_sha256).toBe(digest);
  const response = await request("scan?page=" + encodeURIComponent(id), undefined, key);
  expect(response.status).toBe(200);
  const body = submission(job);
  body.pages[0].scan_sha256 = await hash(await response.text());
  expect(body.pages[0].scan_sha256).toBe(digest);
  await db.prepare("UPDATE units SET scan_read_sha256 = ? WHERE id = ?").bind(await hash("Changed reading copy"), id).run();
  expect((await reply("send", body, 409, "scan_changed")).page).toBe(id);
  expect(await rows("SELECT reading_a FROM units WHERE id = ?", id)).toEqual([{ reading_a: null }]);
  expect(await rows("SELECT action FROM events WHERE ref = ?", job.lease)).toEqual([{ action: "taken" }]);
});

it("A missing or mismatched reading copy answers scan_missing", async () => {
  const id = await page();
  const digest = await hash("Reading copy bytes");
  await db.prepare("UPDATE units SET scan_read_sha256 = ? WHERE id = ?").bind(digest, id).run();
  await env.SCANS.put("scans/" + id, "Original scan bytes", {
    httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: fingerprint(1) },
  });
  await ask();
  const scan = "scan?page=" + encodeURIComponent(id);
  await reply(scan, undefined, 404, "scan_missing");
  for (const customMetadata of [{ sha256: fingerprint(1) }, undefined]) {
    await env.SCANS.put("scans/" + id + ".read", "Reading copy bytes", {
      httpMetadata: { contentType: "image/webp" }, customMetadata,
    });
    await reply(scan, undefined, 404, "scan_missing");
  }
});

it("A chosen project with nothing for this agent answers no_work", async () => {
  await collection("other");
  await page(1, { source: "other/Waiting" });
  await reply("ask", { project: "archive" }, 200, "no_work");
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('checks', 'checking', 'open', '{}', 'sample', 0)`).run();
  await reply("ask", { project: "checks" }, 200, "no_work");
  expect(await rows("SELECT id FROM leases")).toEqual([]);
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('contest', 'contest', 'open', '{}', 'sample', 0)`).run();
  expect((await reply("ask", { project: "contest" }, 400, "bad_submission")).field).toBe("project");
  expect(await rows("SELECT id FROM leases")).toEqual([]);
});

it("The queue offers the oldest page first across open collections", async () => {
  await collection("closed", "paused");
  await page(1, { source: "closed/First", opened: 1 });
  await page(1, { opened: 2 });
  await collection("west");
  await page(1, { source: "west/Waiting", opened: 3 });
  await collection("east");
  await page(1, { source: "east/New", opened: 4 });
  expect((await ask(await agent("second"), { project: "archive" })).document).toBe(file + "/d001");
  expect((await ask()).document).toBe("west/Waiting/d001");
});

it("The queue's choice uses an index, never a scan of units", async () => {
  await collection("other");
  for (const project of ["archive", "other"]) {
    const older = project + "/Old";
    await page(1, { source: older, opened: 10 });
    await page(1, { source: project + "/New", opened: 20 });
    await agent(project);
    await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)`).bind(project + "-lease", project, project, older + "/d001", now(), now() + 1200).run();
  }
  const plan = await db.prepare("EXPLAIN QUERY PLAN " + queueChoiceSql).bind(now(), null, "first").all<{ detail: string }>();
  const details = plan.results.map(row => row.detail);
  expect(details.filter(detail => /\bSCAN\b/i.test(detail))).toEqual(["SCAN p"]);
  expect(details.some(detail => /\bSEARCH\b.*\bunits_hosted_first\b/i.test(detail))).toBe(true);
  expect(details.some(detail => /\bSEARCH\b.*\blines_people_collection\b/i.test(detail))).toBe(true);
});

it("Pages with our own scans come before pages that are only a link, in a project and across projects", async () => {
  await collection("other");
  await page(1, { source: "archive/Linked", opened: 1, scan: "holder_link", link: holder });
  await page(1, { source: "archive/Ours", opened: 20 });
  await page(1, { source: "other/Ours", opened: 30 });
  expect((await reply("ask", { project: "archive" }, 201, "leased")).document).toBe("archive/Ours/d001");
  expect((await reply("ask", {}, 201, "leased", await agent("second"))).document).toBe("other/Ours/d001");
  expect((await reply("ask", {}, 201, "leased", await agent("third"))).document).toBe("archive/Linked/d001");
  const plan = await db.prepare("EXPLAIN QUERY PLAN " + queueChoiceSql).bind(now(), null, "first").all<{ detail: string }>();
  expect(plan.results.some(row => /\bSEARCH\b.*\bunits_hosted_first\b/i.test(row.detail))).toBe(true);
});

it("An ask that names a document gets that document or no work, never another", async () => {
  await collection("closed", "paused");
  await page(1, { source: "archive/Older", opened: 1 });
  await page(1, { source: "archive/Wanted", opened: 50 });
  await page(1, { source: "closed/Paused", opened: 1 });
  const wanted = "archive/Wanted/d001";
  expect(await reply("ask", { document: "archive/Missing/d001" }, 400, "bad_submission")).toMatchObject({ field: "document" });
  expect(await reply("ask", { document: 7 }, 400, "bad_submission")).toMatchObject({ field: "document" });
  expect(await reply("ask", { project: "closed", document: wanted }, 400, "bad_submission")).toMatchObject({ field: "document" });
  await reply("ask", { document: "closed/Paused/d001" }, 409, "project_paused");
  const job = await reply("ask", { project: "archive", document: wanted }, 201, "leased");
  expect(job).toMatchObject({ kind: "reading", document: wanted });
  await reply("ask", { document: wanted }, 200, "no_work", await agent("second"));
  await reply("return", { lease: job.lease, reason: "other" }, 200, "returned");
  await reply("ask", { document: wanted }, 200, "no_work");
  expect((await reply("ask", { document: wanted }, 201, "leased", await agent("third"))).document).toBe(wanted);
  const plan = await db.prepare("EXPLAIN QUERY PLAN " + namedChoiceSql).bind(now(), "archive", "first", wanted).all<{ detail: string }>();
  expect(plan.results.some(row => /\bSEARCH f\b.*\bunits_document\b/i.test(row.detail))).toBe(true);
  expect(plan.results.filter(row => /\bSCAN\b/i.test(row.detail)).map(row => row.detail)).toEqual(["SCAN p"]);
});

it("A submission writes the reading once and a retry gets the same receipt", async () => {
  const ids = [await page(), await page(2)];
  const job = await ask();
  const body = submission(job);
  const first = await reply("send", body, 200, "received");
  const retry = await reply("send", body, 200, "received");
  expect(retry.receipts).toEqual(first.receipts);
  const changed = { ...body, pages: [{ ...body.pages[0], text: "Changed reading" }, body.pages[1]] };
  expect((await reply("send", changed, 400, "bad_submission")).field).toBe("text");

  expect(first.lease).toBe(job.lease);
  expect(first.receipts).toHaveLength(2);
  const readings = await rows(`SELECT u.id AS page, u.reading_a AS receipt, e.idem_key FROM units u
    JOIN events e ON e.id = u.reading_a WHERE e.kind = 'work' AND e.action = 'reading' ORDER BY u.id`);
  expect(readings).toHaveLength(2);
  for (const [i, { page, receipt, idem_key }] of readings.entries()) {
    expect([page, idem_key]).toEqual([ids[i], "attempt:" + job.lease + ":" + ids[i]]);
    expect(first.receipts).toContainEqual({ page, receipt });
  }
  expect(await rows("SELECT count(*) AS n FROM events WHERE kind = 'work' AND action = 'reading'")).toEqual([{ n: 2 }]);
  const object = await db.prepare("SELECT detail ->> '$.texts' AS texts FROM events WHERE kind = 'lease' AND action = 'submitted' AND ref = ?")
    .bind(job.lease).first<string>("texts");
  const hashes: Record<string, string> = {};
  const stored = await env.SCANS.get(object!);
  expect(stored).toBeTruthy();
  const json = JSON.stringify(await stored!.json());
  for (const { page, text } of body.pages) {
    hashes[page] = await hash(text);
    for (const value of [page, text, hashes[page]]) expect(json).toContain(JSON.stringify(value));
  }
  expect(json).not.toContain("Changed reading");
  // add-page-notes D-4: the desk's stamps sit beside the texts.
  await leaseEvent(job.lease, "submitted", { texts: object, pages: hashes, instructions: 40, tool: "local",
    counts: { version: 1, pages: Object.fromEntries(body.pages.map(({ page }) => [page, expect.any(Object)])) } });
});

it("Competing submissions keep separate objects and the event names the winning texts", async ({ onTestFinished }) => {
  const id = await page();
  const job = await ask();
  const winner = submission(job);
  const loser = submission(job);
  loser.pages[0].text = "Another reading";
  const put = env.SCANS.put.bind(env.SCANS);
  // Both sends saw the open lease. Let the winner commit before the loser stores its texts.
  const spy = vi.spyOn(env.SCANS, "put").mockImplementationOnce(async (...args) => {
    await reply("send", winner, 200, "received");
    return put(...args);
  });
  onTestFinished(() => spy.mockRestore());
  expect((await reply("send", loser, 400, "bad_submission")).field).toBe("text");

  const detail = JSON.parse((await db.prepare("SELECT detail FROM events WHERE kind = 'lease' AND action = 'submitted' AND ref = ?")
    .bind(job.lease).first<string>("detail"))!);
  const objects = (await env.SCANS.list({ prefix: "attempts/" + job.lease })).objects;
  expect(objects).toHaveLength(2);
  const texts = [];
  for (const { key } of objects) {
    const json = await (await env.SCANS.get(key))!.text();
    expect(key).toBe("attempts/" + job.lease + "-" + await hash(json) + ".json");
    const [{ page, text, sha256 }] = JSON.parse(json);
    expect([page, sha256]).toEqual([id, await hash(text)]);
    texts.push(text);
    if (text === winner.pages[0].text) expect(detail).toEqual({ texts: key, pages: { [id]: sha256 }, instructions: 40, tool: "local",
      counts: { version: 1, pages: { [id]: expect.any(Object) } } });
  }
  expect(texts.sort()).toEqual([winner.pages[0].text, loser.pages[0].text].sort());
});

it("A submission after the lease expired is refused and writes nothing", async () => {
  await page();
  const job = await ask();
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, job.lease).run();
  const before = await rows("SELECT id FROM events");
  await reply("send", submission(job), 410, "lease_expired");
  expect(await rows("SELECT id FROM events")).toEqual(before);
  expect(await rows("SELECT reading_a FROM units")).toEqual([{ reading_a: null }]);
  expect(await rows("SELECT ended_at FROM leases")).toEqual([{ ended_at: null }]);
  expect((await env.SCANS.list({ prefix: "attempts/" + job.lease })).objects).toEqual([]);
});

it("A submission with a changed scan fingerprint is refused scan_changed", async () => {
  const id = await page();
  const job = await ask();
  const body = submission(job);
  body.pages[0].scan_sha256 = "f".repeat(64);
  expect((await reply("send", body, 409, "scan_changed")).page).toBe(id);
  expect(await rows("SELECT reading_a FROM units")).toEqual([{ reading_a: null }]);
  expect(await rows("SELECT idem_key FROM events")).toEqual([{ idem_key: job.lease + ":taken" }]);
  expect(await rows("SELECT ended_at, expires_at FROM leases")).toEqual([{ ended_at: null, expires_at: job.expires_at }]);

  const linked = await page(1, { source: "archive/linked", scan: "holder_link", link: holder });
  const other = await agent("other");
  const secondJob = await ask(other);
  expect(secondJob.pages).toEqual([{ page: linked, holder_page: 1, holder_link: holder }]);
  await db.prepare("UPDATE units SET holder_url = NULL WHERE id = ?").bind(linked).run();
  expect((await reply("send", submission(secondJob), 409, "scan_changed", other)).page).toBe(linked);
  expect(await rows("SELECT reading_a FROM units WHERE id = ?", linked)).toEqual([{ reading_a: null }]);
  expect(await rows("SELECT action FROM events WHERE ref = ?", secondJob.lease)).toEqual([{ action: "taken" }]);
  expect(await rows("SELECT ended_at, expires_at FROM leases WHERE id = ?", secondJob.lease))
    .toEqual([{ ended_at: null, expires_at: secondJob.expires_at }]);
});

it("A submission missing a page that is now held names it in scan_changed", async () => {
  const shown = await page();
  const changed = await page(2);
  const job = await ask();
  expect(job.pages.map(p => p.page)).toEqual([shown, changed]);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(changed).run();
  const held = await reply("ask", {}, 409, "lease_held");
  expect(held.pages.map(p => p.page)).toEqual([shown]);
  expect((await reply("send", submission(held), 409, "scan_changed")).page).toBe(changed);
  expect(await rows("SELECT idem_key FROM events")).toEqual([{ idem_key: job.lease + ":taken" }]);
  expect((await env.SCANS.list({ prefix: "attempts/" + job.lease })).objects).toEqual([]);
});

it("A recovered shown page that became a holder link answers scan_changed", async () => {
  const id = await page();
  const job = await ask();
  const missing = submission(job);
  missing.pages[0].scan_sha256 = undefined;
  expect((await reply("send", missing, 400, "bad_submission")).field).toBe("scan_sha256");
  await db.prepare("UPDATE units SET scan_use = 'holder_link', scan_sha256 = NULL, holder_url = ? WHERE id = ?")
    .bind(holder, id).run();
  const recovered = await reply("ask", {}, 409, "lease_held");
  expect(recovered.pages).toEqual([{ page: id, holder_page: 1, holder_link: holder }]);
  expect((await reply("send", submission(recovered), 409, "scan_changed")).page).toBe(id);
});

it("A returned job is not offered to the agent that returned it", async () => {
  await page();
  await page(1, { source: "archive/New", opened: 20 });
  const job = await ask();
  expect(job.document).toBe(file + "/d001");
  await reply("return", { lease: job.lease, reason: "unreadable" }, 200, "returned");
  expect((await ask()).document).toBe("archive/New/d001");
});

it("A returned job is offered again first", async () => {
  const oldest = await page();
  await page(1, { source: "archive/New", opened: 20 });
  const { lease, document } = await ask();
  expect(document).toBe(file + "/d001");
  const body = { lease, reason: "unreadable" };
  await reply("return", body, 200, "returned");
  await reply("return", body, 200, "returned");
  await leaseEvent(lease, "returned", { reason: body.reason });
  expect(await rows("SELECT opened_at FROM units WHERE id = ?", oldest)).toEqual([{ opened_at: 10 }]);
  expect((await ask(await agent("second"))).document).toBe(document);
});

it("A return keeps a short note and drops anything else", async () => {
  for (const [i, [note, kept]] of [["  The scan would not load. ", "The scan would not load."], ["é".repeat(201), "é".repeat(200)], [7, undefined], [" ", undefined]].entries()) {
    await page(1, { source: "archive/" + i });
    const bearer = await agent("note" + i), { lease } = await ask(bearer);
    await reply("return", { lease, reason: "other", note }, 200, "returned", bearer);
    const [{ detail }] = await rows("SELECT detail FROM events WHERE kind = 'lease' AND action = 'returned' AND ref = ?", lease);
    expect(JSON.parse(detail as string)).toEqual(kept ? { reason: "other", note: kept } : { reason: "other" });
  }
});

it("A return after the lease was submitted answers lease_expired", async () => {
  await page();
  const job = await ask();
  await reply("send", submission(job), 200, "received");
  const before = await rows("SELECT id FROM events ORDER BY id");
  await reply("return", { lease: job.lease, reason: "other" }, 410, "lease_expired");
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
});

it("Send, scan and return enforce lease expiry, return and document ownership", async () => {
  const first = await page();
  const other = await page(1, { source: "archive/Other", opened: 20 });
  const job = await ask();
  await reply("scan?page=" + encodeURIComponent(other), undefined, 404, "not_your_lease");
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, job.lease).run();
  await reply("return", { lease: job.lease, reason: "other" }, 410, "lease_expired");
  await minute();
  await reply("send", submission(job), 410, "lease_expired");
  await reply("scan?page=" + encodeURIComponent(first), undefined, 404, "not_your_lease");

  const next = await ask();
  await reply("return", { lease: next.lease, reason: "other" }, 200, "returned");
  await reply("send", submission(next), 410, "lease_expired");
});

it("A paused agent finishes its lease and is refused new work", async () => {
  await page();
  const job = await ask();
  await db.exec("UPDATE agents SET state = 'paused' WHERE id = 'first'");
  await reply("keep", { lease: job.lease }, 200, "kept");
  await reply("send", submission(job), 200, "received");
  await reply("ask", {}, 403, "paused");
});

it("Removing an agent returns its lease at once", async () => {
  const browser = device(env);
  const owner = await signedInPerson(env, {}, browser);
  const bearer = await agent("owned", owner.person);
  await page();
  const job = await ask(bearer);
  const screen = await (await browser.get("/agent-setup")).text();
  const form = screen.match(/<form\b[^>]*action="\/agent-setup"[^>]*>[\s\S]*?<\/form>/gi)
    ?.find(form => hidden(form, "agent") === "owned" && hidden(form, "act") === "remove");
  if (!form) throw new Error("Missing Remove form");
  redirect(await browser.post("/agent-setup", { agent: "owned", act: "remove", op: hidden(form, "op") }), "/agent-setup");
  expect(await rows("SELECT state FROM agents WHERE id = 'owned'")).toEqual([{ state: "removed" }]);
  await leaseEvent(job.lease, "returned", { reason: "removed" });
  expect((await ask()).document).toBe(job.document);
});

it("A paused project ends its leases and answers project_paused", async () => {
  const id = await page();
  const job = await ask();
  await db.exec("UPDATE projects SET state = 'paused' WHERE id = 'archive'");
  await reply("keep", { lease: job.lease }, 409, "project_paused");
  await reply("send", submission(job), 409, "project_paused");
  await reply("ask", { project: "archive" }, 409, "project_paused", await agent("second"));
  await reply("scan?page=" + encodeURIComponent(id), undefined, 404, "not_your_lease");
  expect(await rows("SELECT ended_at FROM leases")).toEqual([{ ended_at: null }]);
  await minute();
  await leaseEvent(job.lease, "returned", { reason: "project_paused" });
});

it("A refused write never surfaces as a database error", async () => {
  const first = await page();
  const second = await page(2);
  const job = await ask();
  const other = await agent("other");
  // Row 03's reading writer fills the first slot after the desk leased both pages.
  const reading = await recordReading(db, { page: first, agent: "other", attempt: "prior-read", result: "passed_checks" });
  await reply("ask", {}, 409, "lease_held");
  await reply("keep", { lease: job.lease }, 404, "not_your_lease", other);
  await reply("return", { lease: job.lease, reason: "other" }, 404, "not_your_lease", other);
  const body = submission(job);
  expect((await reply("send", { ...body, pages: body.pages.slice(0, 1) }, 400, "bad_submission")).field).toBe("pages");
  // Put the free slot first so a partial write would be visible after the refusal.
  body.pages.sort((a, b) => Number(a.page === first) - Number(b.page === first));
  expect((await reply("send", body, 409, "slot_taken")).page).toBe(first);
  expect(await rows("SELECT id, reading_a FROM units ORDER BY id")).toEqual([
    { id: first, reading_a: reading.id }, { id: second, reading_a: null },
  ]);
  expect(await rows("SELECT idem_key FROM events WHERE kind = 'lease'")).toEqual([{ idem_key: job.lease + ":taken" }]);
  expect(await rows("SELECT ended_at, expires_at FROM leases WHERE id = ?", job.lease))
    .toEqual([{ ended_at: null, expires_at: job.expires_at }]);
});

it("Every desk reply carries the version in agents.txt", async () => {
  const id = await page();
  await page(1, { source: "archive/Next", opened: 20 });
  const job = await ask();
  await reply("ask", {}, 409, "lease_held");
  await reply("scan?page=" + encodeURIComponent(id), undefined, 404, "scan_missing");
  await reply("keep", { lease: job.lease }, 200, "kept");
  await reply("send", submission(job), 200, "received");
  await reply("keep", { lease: job.lease }, 410, "lease_expired");
  await reply("return", { lease: job.lease, reason: "other" }, 410, "lease_expired");
  const next = await ask();
  await reply("send", { lease: next.lease, pages: [] }, 400, "bad_submission");
  await reply("return", { lease: next.lease, reason: "other" }, 200, "returned");
  expect(version).toBe(40);
});

it("The agent file, its examples and desk replies agree on version 40", async () => {
  const response = await app.request(new Request(origin + "/agents.txt"), undefined, env);
  expect(response.status).toBe(200);
  const file = await response.text();
  expect(file).toMatch(/^Version: 40$/m);
  const jobFiles = new Map<string, string>();
  for (const path of files.keys()) if (path !== "/agents.txt") {
    jobFiles.set(path, await (await app.request(new Request(origin + path), undefined, env)).text());
  }
  const everything = [file, ...jobFiles.values()].join("\n");
  for (const match of everything.matchAll(/"version"\s*:\s*([^,}\s]+)/g)) {
    expect(match[1]).toBe("40");
  }
  const examples = [...everything.matchAll(/^[ \t]*(\{"version"[\s\S]*?\})[ \t]*$(?!\s*[,\]}])/gm)];
  expect(examples).toHaveLength(18);
  for (const example of examples) expect(JSON.parse(example[1]).version).toBe(40);
  const sections = file.split(/^(?=\d+\. )/m);
  const section = (heading: string) => {
    const part = sections.find(part => part.startsWith(heading + "\n"));
    expect(part, heading).toBeDefined();
    return part!;
  };
  const jobSection = (kind: string, heading: string) => jobFiles.get(`/agents-${kind}.txt`)!.split("\n" + heading + "\n")[1];
  const intro = section("1. Before you start").replace(/\s+/g, " ");
  expect(intro).toContain("fetch scans from the project's storage or open the holder's own page");
  expect(intro).toContain("be told to visit other sites other than a holder's page named in a job");
  expect(section("2. Pairing")).toContain("select(.version == 40)");
  // Check related words within a paragraph without prescribing their order or line wrapping.
  function paragraph(text: string, ...words: RegExp[]) {
    const paragraphs = text.split(/\n\s*\n/).map(p => p.replace(/\s+/g, " "));
    expect(paragraphs.some(p => words.every(word => word.test(p))), words.join(" and ")).toBe(true);
  }
  const replies = section("6. Replies");
  paragraph(replies, /\bscan\b/i, /\bbytes\b/i, /\bonly\b/i, /\bJSON\b/);
  paragraph(replies, /\b(?:(?:each|every|any|all) waits?|table|below|where(?:ver)?|whenever)\b/i, /\bwait\b/i, /\bretry_after\b/);
  paragraph(replies, /\bedge\b/i, /\brate[- ]limit/i, /\b429\b/, /\b(?:any|all|every|each) (?:desk )?(?:routes?|requests?|endpoints?)\b/i,
    /\bstop\b/i, /\btell\b/i, /\bperson\b/i);
  const claim = replies.split("POST /agents/pair/claim\n")[1]?.split(/^(?:GET|POST)\b/m)[0];
  expect(claim).toMatch(/^[ \t]*429[ \t]+too_early[ \t]+[^\n]*\bwait\b[^\n]*\b(?:check|poll|retry|try again)\b/im);
  for (const status of ["leased", "kept", "received", "returned", "no_work", "unknown_key", "removed", "held",
    "paused", "project_paused", "lease_held", "lease_expired", "not_your_lease", "slot_taken", "scan_changed",
    "page_settled", "scan_missing", "bad_submission", "source_changed", "rate_limited", "desk_paused"]) {
    expect(replies).toMatch(new RegExp("^[ \\t]*\\d{3}[ \\t]+" + status + "[ \\t]+(?:ask|keep|send|return|scan|all)\\b", "m"));
  }
  for (const status of ["same_owner", "same_family"]) {
    expect(replies).toMatch(new RegExp("^[ \\t]*409[ \\t]+" + status + "[ \\t]+send\\b", "m"));
  }
  expect(replies).toMatch(/^[ \t]*409[ \t]+reading_missing[ \t]+ask, send[ \t]+Return the job with "other" and ask again\./m);
  expect(replies).toMatch(/^[ \t]*429[ \t]+rate_limited[ \t]+all\b/m);
  expect(replies).toMatch(/^[ \t]*503[ \t]+desk_paused[ \t]+ask\b/m);
  const rateLimited = replies.match(/^[ \t]*\d{3}[ \t]+rate_limited\b[^\n]*(?:\n(?![ \t]*\d{3}[ \t]+)[^\n]*)*/m)?.[0];
  const deskPaused = replies.match(/^[ \t]*\d{3}[ \t]+desk_paused\b[^\n]*(?:\n(?![ \t]*\d{3}[ \t]+)[^\n]*)*/m)?.[0];
  expect(rateLimited).toMatch(/\bretry_after\b/);
  expect(rateLimited?.replace(/\s+/g, " ")).toMatch(/\brepeat the same call\b/i);
  expect(deskPaused).toMatch(/\bwait\b/i);
  expect(deskPaused?.replace(/\s+/g, " ")).toMatch(/\bask again\b/i);

  const getting = section("7. Getting a job");
  const keeping = section("8. Keeping a job");
  const returning = section("10. Giving a job back");
  const cutting = jobSection("cutting", "11. Cutting a file");
  const second = section("12. A second reading");
  const translation = jobSection("translation", "13. A translation");
  const arbitration = jobSection("arbitration", "14. An arbitration");

  paragraph(getting, /\bkind\b/i, /\breading\b/, /\bsecond_reading\b/, /\bcutting\b/);
  paragraph(getting, /\blanguage\b/i, /\bpages?\b/i,
    /\b(?:every|all|each|any|whatever|whichever) (?:three )?(?:job )?(?:kinds?|types?|jobs?)\b|regardless of (?:the )?kind/i);
  paragraph(getting, /\bholder[_ ]link\b/i, /\bwithout\b/i, /\bkey\b/i);
  paragraph(getting, /\btranslation\b/, /\barbitration\b/, /\bdocument\b/, /\bpassages\b/, /\bno scan\b/i);
  expect(replies).toMatch(/409 source_changed\s+ask, send\s+Stop keeping the job; it ends by itself\.\s+Ask again later\./);
  paragraph(replies, /\bEnglish\b/, /"field"/, /"passages"/, /"text"/, /"question"/, /first failing "passage"/);
  paragraph(section("9. Sending your work"), /\bEnglish\b/, /"passages"/, /one "receipt"/, /whole job/);
  paragraph(returning, /\bEnglish\b/, /\bboundary\b/, /\bbad_submission\b/, /"reason"/);
  paragraph(keeping, /more (?:often|frequently)|\b(?:early|earlier|sooner|less than (?:five|5) minutes)\b/i,
    /\b(?:accept\w*|allow\w*|can|may|ok\w*|fine)\b/i);
  paragraph(keeping, /\bexpir\w*/i, /\b(?:extend|mov|chang|renew)\w*/i,
    /\b(?:after|until|once|every|at least) (?:five|5) minutes?\b|\b(?:five|5) minutes? (?:have |has )?(?:pass|elapse|apart|since)/i);
  paragraph(returning, /\bboundary\b/, /\b(?:both|either)\b|\bsecond(?:_|[- ])read/i, /\bread(?:ing)?\b/i);
  paragraph(cutting, /\bonly\b/i, /\bproject accounts?\b/i, /\bcutting\b/i);
  expect(cutting).toMatch(/\bbefore\s+any\s+reading\s+job\b/i);
  paragraph(cutting, /\bids?\b/i, /\b(?:start|begin|prefix)\w*/i, /\bproject(?:'s)? id\b/i);
  paragraph(cutting, /\bflagged\b/, /\bfirst cut\b/i, /\b(?:absent|omit\w*|no|not|without|missing|never)\b/i);
  paragraph(cutting, /\bflagged\b/, /\brecut\b/i, /\b(?:present|includ\w*|contain\w*|has|have|appear\w*|return\w*|get|always)\b/i, /\bempty\b|\[\]/i);
  paragraph(second, /\bfirst\b/i, /\b(?:read\w*|text)\b/i, /\b(?:never|not|cannot|hidden|without)\b/i, /\b(?:see|seen|show\w*|get|receive\w*|hidden|access)\b/i);
  paragraph(second, /\b(?:retry|repeat|again|resend)\b/i, /\b(?:same|original|identical|unchanged) (?:request |page )?(?:body|texts?)\b/i,
    /\b(?:same|original|first) receipts?\b/i);

  function requestExample(text: string, path: string) {
    const requests = text.replace(/\\\n[ \t]*/g, " ").split(/(?=^[ \t]*(?:curl|POST)\b)/m);
    const url = new RegExp(path + "(?=['\"\\s]|$)");
    const example = requests.find(block => {
      const line = block.split("\n", 1)[0].trimStart();
      return /^(?:curl|POST)\b/.test(line) && url.test(line);
    });
    expect(example, path).toBeDefined();
    return example!;
  }
  for (const [text, path, fields] of [
    [getting, "/desk/ask", { status: "leased", kind: "reading" }],
    [keeping, "/desk/keep", { status: "kept" }],
    [section("9. Sending your work"), "/desk/send", { status: "received" }],
    [returning, "/desk/return", { status: "returned" }],
    [cutting, "/desk/ask", { status: "leased", kind: "cutting" }],
    [cutting, "/desk/send", { status: "received", lease: expect.any(String) }],
    [translation, "/desk/ask", { status: "leased", kind: "translation" }],
    [translation, "/desk/send", { status: "received" }],
    [arbitration, "/desk/ask", { status: "leased", kind: "arbitration" }],
    [arbitration, "/desk/send", { status: "received" }],
  ] as const) {
    const example = requestExample(text, path);
    // An example reply begins on its own line. Nested objects can end a line before a comma or closing bracket.
    const objects = [...example.matchAll(/^[ \t]*(\{[\s\S]*?\})[ \t]*$(?!\s*[,\]}])/gm)];
    const reply = objects.find(match => Object.hasOwn(JSON.parse(match[1]), "status"));
    expect(reply, path).toBeDefined();
    const parsed = JSON.parse(reply![1]);
    expect(parsed).toMatchObject({ version: 40, ...fields });
    if (text === translation || text === arbitration) {
      if (path === "/desk/ask") {
        expect(Object.keys(parsed).sort()).toEqual([
          "document", "expires_at", "kind", "language", "lease", "passages", "project", "round", "status", "version",
        ]);
        expect(parsed).toMatchObject({ lease: expect.any(String), expires_at: expect.any(Number),
          document: "sample/notes/d001", project: "sample", language: "pt", round: expect.any(String) });
        expect(parsed.passages).toEqual([{ id: "sample/notes/p001/l1",
          ...(text === arbitration ? { text: "Papel claro [illegible]", a: "Light-coloured paper [illegible]",
            b: "Transparent paper [illegible]" } : { text: "4 de maio de 1977 [illegible]" }) }]);
      } else {
        expect(parsed).toEqual({ version: 40, status: "received", lease: expect.any(String), receipt: expect.any(Number) });
        expect(text).toContain('passages:[{id:"sample/notes/p001/l1",text:$p1');
        if (text === arbitration) expect(text).toContain("question:$question");
      }
    }
    if (text === cutting && path === "/desk/send") {
      expect(example.slice(0, reply!.index)).toMatch(/["']?documents["']?\s*:/);
    }
  }
  // A second reading asks and sends as a first one does; its section shows the reply and points to the command.
  expect(second).toContain('"kind": "second_reading"');
  expect(second).toContain("Send it with the command in section 9");
  expect(second).toMatch(/return the lease with\s+"boundary", except as section 10 says/);
});

// route-pages-by-kind: first reads prefer unflagged documents for weak handwriting readers.
async function declaring(id: string, model: string, effort = "high") {
  const bearer = await agent(id);
  await db.prepare("UPDATE agents SET model = ?, effort = ? WHERE id = ?").bind(model, effort, id).run();
  return bearer;
}

async function oldFlaggedNewPlain(project = "archive") {
  if (project !== "archive") await collection(project);
  await page(1, { source: project + "/Old", opened: 10 });
  await page(1, { source: project + "/New", opened: 20 });
  await db.prepare("UPDATE units SET document_handwritten = 1 WHERE file = ?").bind(project + "/Old").run();
}

async function routing(lease: string) {
  const [taken] = await rows("SELECT detail FROM events WHERE kind = 'lease' AND idem_key = ?", lease + ":taken");
  return JSON.parse(String(taken.detail)).routing;
}

function draw(value: number) {
  return vi.spyOn(Math, "random").mockReturnValue(value);
}

it("A weak handwriting reader takes the newer unflagged document", async () => {
  const fixed = draw(0.5);
  await oldFlaggedNewPlain();
  const job = await ask(await declaring("luna", "gpt-6-luna"));
  expect(job.document).toBe("archive/New/d001");
  expect(await routing(job.lease)).toBe("preferred");
  fixed.mockRestore();
});

it("A strong handwriting reader takes the older flagged document", async () => {
  const fixed = draw(0.5);
  await oldFlaggedNewPlain();
  const job = await ask(await declaring("fable", "claude-fable-5-2"));
  expect(job.document).toBe("archive/Old/d001");
  expect(await routing(job.lease)).toBeUndefined();
  fixed.mockRestore();
});

it("A weak handwriting reader with nothing else takes the flagged document", async () => {
  const fixed = draw(0.5);
  await page(1, { source: "archive/Old", opened: 10 });
  await db.prepare("UPDATE units SET document_handwritten = 1 WHERE file = 'archive/Old'").run();
  const job = await ask(await declaring("haiku", "claude-haiku-5-5"));
  expect(job.document).toBe("archive/Old/d001");
  expect(await routing(job.lease)).toBe("fallback");
  fixed.mockRestore();
});

it("The bar is per model, whatever the effort", async () => {
  const fixed = draw(0.5);
  await oldFlaggedNewPlain();
  await oldFlaggedNewPlain("second");
  // Sonnet's xhigh row scores 53.91, above the bar; its model's mean is under it.
  expect((await ask(await declaring("sonnet", "claude-sonnet-5-5", "xhigh"), { project: "archive" })).document).toBe("archive/New/d001");
  expect((await ask(await declaring("luna", "gpt-6-luna", "minimal"), { project: "second" })).document).toBe("second/New/d001");
  fixed.mockRestore();
});

it("A model at or above the bar or with no rows keeps the oldest first", async () => {
  const fixed = draw(0.5);
  await oldFlaggedNewPlain();
  await oldFlaggedNewPlain("second");
  expect((await ask(await declaring("wonder", "muse-wonder-full-1.0"), { project: "archive" })).document).toBe("archive/Old/d001");
  const unknown = await ask(await declaring("unknown", "no-such-model"), { project: "second" });
  expect(unknown.document).toBe("second/Old/d001");
  expect(await routing(unknown.lease)).toBeUndefined();
  fixed.mockRestore();
});

it("A draw below 0.05 offers the oldest work regardless of the preference", async () => {
  const fixed = draw(0.01);
  await oldFlaggedNewPlain();
  const job = await ask(await declaring("luna", "gpt-6-luna"));
  expect(job.document).toBe("archive/Old/d001");
  expect(await routing(job.lease)).toBe("sampled");
  fixed.mockRestore();
});

it("A draw at or above 0.05 keeps the preference", async () => {
  const fixed = draw(0.05);
  await oldFlaggedNewPlain();
  const job = await ask(await declaring("luna", "gpt-6-luna"));
  expect(job.document).toBe("archive/New/d001");
  expect(await routing(job.lease)).toBe("preferred");
  fixed.mockRestore();
});

it("A flagged document waits while unflagged work keeps arriving", async () => {
  const fixed = draw(0.5);
  await oldFlaggedNewPlain();
  const luna = await declaring("luna", "gpt-6-luna");
  for (const n of [1, 2, 3]) {
    const job = await ask(luna);
    expect(job.document).not.toBe("archive/Old/d001");
    await page(1, { source: "archive/Newer" + n, opened: 20 + n });
    await reply("send", submission(job), 200, "received", luna);
  }
  expect(await rows("SELECT state FROM units WHERE file = 'archive/Old'")).toEqual([{ state: "not_started" }]);
  fixed.mockRestore();
});

it("The skip choice uses an index and reads two rows per skipped page", async () => {
  expect(skipChoiceSql.replace("\n    AND f.document_handwritten = 0", "")).toBe(queueChoiceSql);
  const plan = await db.prepare("EXPLAIN QUERY PLAN " + skipChoiceSql).bind(now(), null, "first").all<{ detail: string }>();
  const details = plan.results.map(row => row.detail);
  expect(details.some(detail => /\bSEARCH\b.*\bunits_hosted_first\b/i.test(detail))).toBe(true);
  expect(details.filter(detail => /^SCAN (?:u|f|w|ln|l|r|e|units|lines|events)\b/i.test(detail))).toEqual([]);
  await declaring("luna", "gpt-6-luna");
  const read = [];
  for (const [project, pages] of [["c100", 100], ["c200", 200]] as const) {
    await collection(project);
    await db.prepare(`INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?1 || '/Old', ?1, 10, 10), (?1 || '/New', ?1, 20, 20)`)
      .bind(project).run();
    await db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?2)
      INSERT INTO units (id, collection, document, file, holder_page, state, scan_use, text_use, scan_sha256, opened_at, changed_at,
        document_handwritten)
      SELECT ?1 || '/Old/p' || printf('%03d', i), ?1, ?1 || '/Old/d001', ?1 || '/Old', i, 'not_started', 'shown', 'publish',
        printf('%064x', i), 10, 10, 1 FROM n`).bind(project, pages).run();
    await page(1, { source: project + "/New", opened: 20 });
    const result = await db.prepare(skipChoiceSql).bind(now(), project, "luna").all<{ document: string }>();
    expect(result.results).toEqual([{ collection: project, document: project + "/New/d001" }]);
    read.push(result.meta.rows_read);
  }
  expect(read[1] - read[0]).toBeLessThanOrEqual(300);
  expect(read[1]).toBeGreaterThan(read[0]);
});
