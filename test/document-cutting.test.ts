import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import instructions from "../src/agents/agents.txt";
import { flagged } from "../src/desk/cutting";
import { queueChoiceSql } from "../src/desk/leases";
import { app } from "../src/index";
import { syncRegistry } from "../src/registry/sync";
import { fooFighter, db, first, rows } from "./desk-fixtures";
import { origin, testEnv } from "./helpers/sign-in";
import { FakeGitHub, pages, project, registryEnv } from "./registry-github-fake";

const version = Number(/^Version: (\d+)$/m.exec(instructions)![1]);
const file = "archive/A";
const fingerprint = (page: number) => page.toString(16).padStart(64, "0");
let env: ReturnType<typeof testEnv>;
let registry: Awaited<ReturnType<typeof registryEnv>>;
let gh: FakeGitHub;
let cutter: string;
let reader: string;

async function pairedAgent(id: string, project = false) {
  // Seed the owner, project mark and paired key so each request uses real authentication.
  await db.prepare("INSERT INTO people (id, joined_at, project) VALUES (?, 0, ?)").bind(id, Number(project)).run();
  await fooFighter(id, id);
  const key = "sa_" + randomId(32);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(key), id).run();
  return key;
}

beforeEach(async () => {
  env = testEnv();
  registry = await registryEnv();
  gh = new FakeGitHub();
  for (const state of ["draft", "approved", "open"]) gh.commit({ "archive.yaml": project(state, "archive") });
  cutter = await pairedAgent("cutter", true);
  reader = await pairedAgent("reader");
});

afterEach(() => vi.restoreAllMocks());

async function syncFile(count: number, { name = "A", held = 0, at = 10 } = {}) {
  const list = JSON.parse(pages(name, "publish", count));
  gh.commit({ [`archive/${name}.yaml`]: JSON.stringify({ ...list, scan: "shown", file_sha256: "a".repeat(64),
    pages: Array.from({ length: count }, (_, i) => ({ page: i + 1, sha256: fingerprint(i + 1),
      ...(i + 1 === held ? { text: "held" } : {}) })),
  }) });
  await syncRegistry(registry, at, gh.fetch);
  expect(await db.prepare("SELECT count(*) AS n FROM units WHERE file = ?").bind("archive/" + name).first("n")).toBe(count);
}

async function singleDocument(source: string) {
  // Stand in for a previous cut so the sync and choice tests can run before cut sends exist.
  await db.batch([
    db.prepare("UPDATE units SET document = file || '/d001' WHERE file = ?").bind(source),
    db.prepare("UPDATE files SET cut_at = opened_at + 1 WHERE id = ?").bind(source),
  ]);
}

type Reply = {
  version: number; status: string; lease: string; kind: string; project: string; language: string;
  file: string; document: string; expires_at: number; receipt: number; field?: string; page?: string;
  first?: number; last?: number; flagged?: { document: string; first: number; last: number }[];
  documents: { document: string; first: number; last: number }[]; receipts: { page: string; receipt: number }[];
  pages: { page: string; holder_page: number; scan?: string; scan_sha256?: string; holder_link?: string }[];
};

function request(path: string, fields: object | undefined, bearer: string) {
  // Use the bearer and content headers sent by the JSON desk client.
  const headers = new Headers({ Authorization: "Bearer " + bearer });
  if (fields) headers.set("Content-Type", "application/json");
  const req = new Request(origin + "/desk/" + path, { method: fields ? "POST" : "GET", headers, body: JSON.stringify(fields) });
  return app.request(req, undefined, env);
}

async function reply(path: string, fields: object, http: number, status: string, bearer: string) {
  const response = await request(path, fields, bearer);
  expect(response.status).toBe(http);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Content-Type")).toMatch(/^application\/json\b/);
  const raw = await response.text();
  expect(raw.includes(bearer)).toBe(false);
  expect(/constraint|idem_key|500 internal server error/i.test(raw)).toBe(false);
  const body: Reply = JSON.parse(raw);
  expect([body.version, body.status]).toEqual([version, status]);
  return body;
}

function ask(bearer: string) {
  return reply("ask", {}, 201, "leased", bearer);
}

function boundary(bearer: string, lease: string) {
  return reply("return", { lease, reason: "boundary" }, 200, "returned", bearer);
}

function sendCut(lease: string, ...ends: number[]) {
  const documents = ends.map((last, i) => ({ first: i ? ends[i - 1] + 1 : 1, last }));
  return reply("send", { lease, documents }, 200, "received", cutter);
}

const waitingRecut = () => rows("SELECT document, file FROM recuts ORDER BY document");
const cutTime = () => db.prepare("SELECT cut_at FROM files WHERE id = ?").bind(file).first<number | null>("cut_at");

async function cut(...ends: number[]) {
  return sendCut((await ask(cutter)).lease, ...ends);
}

async function leaseEvent(lease: string, action: string, detail: object) {
  const events = await rows("SELECT idem_key, detail FROM events WHERE kind = 'lease' AND ref = ? AND action = ?", lease, action);
  expect(events.length).toBe(1);
  expect(events[0].idem_key === lease + (action === "taken" ? ":taken" : ":ended")).toBe(true);
  expect(JSON.parse(String(events[0].detail))).toEqual(detail);
}

async function pageDocuments(source = file) {
  return (await rows("SELECT document FROM units WHERE file = ? ORDER BY holder_page", source)).map(row => row.document);
}

function shown(n: number) {
  const page = file + "/p" + String(n).padStart(3, "0");
  return { page, holder_page: n, scan: origin + "/desk/scan?page=" + encodeURIComponent(page), scan_sha256: fingerprint(n) };
}

it("First reads skip the pages of an uncut file", async () => {
  await syncFile(2);
  await syncFile(2, { name: "B", at: 20 });
  await singleDocument("archive/B");
  const job = await ask(reader);
  expect([job.kind, job.document]).toEqual(["reading", "archive/B/d001"]);
});

it("A project agent gets a cutting job on a whole uncut file", async () => {
  await syncFile(3, { held: 2 });
  const job = await ask(cutter);
  expect([job.kind, job.file, job.project, job.language]).toEqual(["cutting", file, "archive", "pt"]);
  expect(job.flagged).toBeUndefined();
  expect(job.pages).toEqual([shown(1), { page: file + "/p002", holder_page: 2 }, shown(3)]);
  await leaseEvent(job.lease, "taken", { kind: "cutting", expires_at: job.expires_at,
    pages: { [file + "/p001"]: "shown", [file + "/p002"]: "none", [file + "/p003"]: "shown" } });
  expect(await rows("SELECT kind, document FROM leases WHERE id = ?", job.lease)).toEqual([{ kind: "cutting", document: file }]);
  await reply("ask", {}, 200, "no_work", await pairedAgent("other", true));
});

it("A cutter at its usage limit can retry a refused return with the section 10 example", async () => {
  await syncFile(2);
  const { lease } = await ask(cutter);
  const refused = await reply("return", { lease, reason: "usage_limit" }, 400, "bad_submission", cutter);
  expect(refused.field).toBe("reason");

  const section = instructions.split("10. Giving a job back\n")[1].split("11. Cutting a file\n")[0];
  expect(section.replace(/\s+/g, " ")).toMatch(/usage limit[^.]*"out_of_time"/);
  const example = JSON.parse(/'(\{.*\})'/.exec(section)![1]);
  await reply("return", { ...example, lease }, 200, "returned", cutter);
  await leaseEvent(lease, "returned", { reason: "out_of_time" });
  expect((await ask(await pairedAgent("other", true))).file).toBe(file);
});

it("A volunteer's agent is never offered a cutting job", async () => {
  await syncFile(2);
  await reply("ask", { project: "archive" }, 200, "no_work", reader);
  await reply("ask", {}, 200, "no_work", reader);
  expect(await rows("SELECT kind FROM leases")).toEqual([]);
});

it("A cutting reply carries no reading and a repeat keeps every page", async () => {
  await syncFile(1);
  await singleDocument(file);
  const reading = await ask(reader);
  const text = "First reading of the page";
  await reply("send", { lease: reading.lease, pages: [{ page: file + "/p001", scan_sha256: fingerprint(1), text }] },
    200, "received", reader);
  await syncFile(2, { held: 2, at: 20 });
  const job = await ask(cutter);
  const held = await reply("ask", {}, 409, "lease_held", cutter);
  expect(held.lease === job.lease).toBe(true);
  const digest = await hash(text);
  for (const body of [job, held]) {
    expect(body.kind).toBe("cutting");
    expect(body.pages).toEqual([shown(1), { page: file + "/p002", holder_page: 2 }]);
    expect(Object.keys(body).sort()).toEqual(
      ["version", "status", "lease", "expires_at", "kind", "project", "language", "file", "pages", "flagged"].sort());
    expect(body.flagged).toEqual([]);
    const json = JSON.stringify(body);
    expect(json.includes(text) || json.includes(digest)).toBe(false);
  }
});

it("A cutting lease is served the scans of its file", async () => {
  await syncFile(2);
  const bytes = new Uint8Array([0, 255, 32, 13]);
  // Seed the bytes under the object name written by the scan loader.
  await env.SCANS.put("scans/archive/A/p001", bytes, {
    httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: fingerprint(1) },
  });
  const job = await ask(cutter);
  expect(job.kind).toBe("cutting");
  const response = await request("scan?page=" + encodeURIComponent(file + "/p001"), undefined, cutter);
  expect(response.status).toBe(200);
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
});

it("The cutting and first-read choices use an index", async () => {
  const { cuttingChoiceSql } = await import("../src/desk/cutting");
  async function explain(sql: string) {
    const plan = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(now(), null, "cutter").all<{ detail: string }>();
    return plan.results.map(row => row.detail);
  }
  const cutting = await explain(cuttingChoiceSql);
  const reading = await explain(queueChoiceSql);
  expect(cutting.some(line => /\bSEARCH\b.*\bfiles_uncut\b/i.test(line))).toBe(true);
  expect(cutting.some(line => /\bSEARCH\b.*\brecuts_file\b/i.test(line))).toBe(true);
  expect(reading.some(line => /\bSEARCH\b.*\bunits_hosted_first\b/i.test(line))).toBe(true);
  expect(reading.some(line => /\bSEARCH\b.*\bUSING INDEX sqlite_autoindex_files_1\b/i.test(line)
    || /\bSEARCH (?:c|files) USING (?:INTEGER )?PRIMARY KEY\b/i.test(line))).toBe(true);
  for (const plan of [cutting, reading]) {
    expect(plan.filter(line => /\bSCAN\b/i.test(line))).toEqual([expect.stringMatching(/^SCAN (p|projects)\b/i)]);
  }
});

it("A cut covering every page once sets the documents and opens first reads", async () => {
  await syncFile(20);
  const job = await ask(cutter);
  const received = await sendCut(job.lease, 1, 2, 20);
  expect(received.lease === job.lease).toBe(true);
  expect(received.documents).toEqual([
    { document: file + "/d001", first: 1, last: 1 },
    { document: file + "/d002", first: 2, last: 2 },
    { document: file + "/d003", first: 3, last: 20 },
  ]);
  expect(await rows("SELECT id FROM events WHERE kind = 'work' AND action = 'cutting' AND idem_key = ?", "cut:" + job.lease))
    .toEqual([{ id: received.receipt }]);
  expect(await pageDocuments()).toEqual([file + "/d001", file + "/d002", ...Array(18).fill(file + "/d003")]);
  expect(await rows("SELECT cut_at FROM files WHERE id = ?", file)).toEqual([{ cut_at: expect.any(Number) }]);
  const next = await ask(reader);
  expect([next.kind, next.document]).toEqual(["reading", file + "/d001"]);
});

it("A cut that misses or repeats a page is refused bad_submission documents", async () => {
  await syncFile(20);
  const job = await ask(cutter);
  const before = await rows("SELECT id FROM events ORDER BY id");
  for (const documents of [
    [{ first: 1, last: 4 }, { first: 6, last: 20 }],
    [{ first: 1, last: 5 }, { first: 5, last: 20 }],
    [{ first: 1, last: 19 }],
  ]) {
    const refused = await reply("send", { lease: job.lease, documents }, 400, "bad_submission", cutter);
    expect(refused.field).toBe("documents");
  }
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
  expect(await pageDocuments()).toEqual(Array(20).fill(file + "/d000"));
  expect(await rows("SELECT ended_at FROM leases WHERE id = ? AND expires_at > unixepoch()", job.lease)).toEqual([{ ended_at: null }]);
});

it("A repeated cut send returns the first receipt and writes no points", async () => {
  await syncFile(2);
  const { lease } = await ask(cutter);
  const first = await sendCut(lease, 1, 2);
  const retry = await sendCut(lease, 1, 2);
  expect(retry.receipt).toBe(first.receipt);
  expect(first.documents).toEqual([
    { document: file + "/d001", first: 1, last: 1 }, { document: file + "/d002", first: 2, last: 2 },
  ]);
  expect(retry.documents).toEqual(first.documents);
  const changed = await reply("send", { lease, documents: [{ first: 1, last: 2 }] }, 400, "bad_submission", cutter);
  expect(changed.field).toBe("documents");
  await leaseEvent(lease, "submitted", { documents: [[1, 1], [2, 2]] });
  const events = await rows("SELECT id, idem_key, collection, n, detail FROM events WHERE kind = 'work' AND action = 'cutting' AND item = ?", file);
  expect(events.length).toBe(1);
  expect(events[0].idem_key === "cut:" + lease).toBe(true);
  expect([events[0].id, events[0].collection, events[0].n]).toEqual([first.receipt, "archive", 2]);
  expect(JSON.parse(String(events[0].detail))).toEqual({ documents: { [file + "/d001"]: [1, 1], [file + "/d002"]: [2, 2] }, retired: [] });
  expect(await rows("SELECT id FROM ledger")).toEqual([]);
});

it("A cut sent after the lease expired or after the file grew is refused and writes nothing", async () => {
  await syncFile(2);
  await syncFile(2, { name: "B", at: 20 });
  const other = await pairedAgent("other", true);
  const expired = await ask(cutter);
  const growing = await ask(other);
  expect([expired.file, growing.file]).toEqual([file, "archive/B"]);
  // Move only this expiry into the past to exercise send before the minute sweep.
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, expired.lease).run();
  const documents = [{ first: 1, last: 2 }];
  await reply("send", { lease: expired.lease, documents }, 410, "lease_expired", cutter);
  await syncFile(3, { name: "B", at: 30 });
  const refused = await reply("send", { lease: growing.lease, documents }, 409, "scan_changed", other);
  expect(refused.page).toBe("archive/B/p003");
  expect(await rows(`SELECT id FROM events WHERE (kind = 'lease' AND action = 'submitted')
    OR (kind = 'work' AND action = 'cutting')`)).toEqual([]);
  expect(await pageDocuments()).toEqual(Array(2).fill(file + "/d000"));
  expect(await pageDocuments("archive/B")).toEqual(Array(3).fill("archive/B/d000"));
  expect(await rows("SELECT cut_at FROM files")).toEqual([{ cut_at: null }, { cut_at: null }]);
});

it("A boundary return pauses only its document until the recut", async () => {
  await syncFile(4);
  await cut(1, 2, 3, 4);
  const at = await cutTime();
  await fooFighter("agent-a", "reader", "gpt", "gpt-6.2-astra", "high");
  await first(now(), shown(3).page);
  await boundary(reader, (await ask(reader)).lease);
  expect(await waitingRecut()).toEqual([{ document: file + "/d001", file }]);
  expect(await cutTime()).toBe(at);

  const offered = [];
  for (const id of ["one", "two", "three"]) {
    const job = await ask(await pairedAgent(id));
    offered.push([job.kind, job.document]);
  }
  expect(offered).toEqual([["second_reading", file + "/d003"], ["reading", file + "/d002"], ["reading", file + "/d004"]]);
  const last = await pairedAgent("last");
  await reply("ask", {}, 200, "no_work", last);

  const recut = await ask(cutter);
  expect([recut.kind, recut.file]).toEqual(["cutting", file]);
  expect(recut.flagged).toEqual([{ document: file + "/d001", first: 1, last: 1 }]);
  await reply("ask", {}, 200, "no_work", last);
  await sendCut(recut.lease, 1, 2, 3, 4);
  expect(await waitingRecut()).toEqual([]);
  expect((await ask(last)).document).toBe(file + "/d001");
  await reply("ask", {}, 200, "no_work", await pairedAgent("other", true));
});

it("The cutting choice takes the oldest file, uncut or waiting for a recut", async () => {
  await syncFile(1);
  await cut(1);
  await boundary(reader, (await ask(reader)).lease);
  await syncFile(1, { name: "B", at: 5 });
  await syncFile(1, { name: "C", at: 20 });
  const files = [];
  for (const id of ["one", "two", "three"]) files.push((await ask(await pairedAgent(id, true))).file);
  expect(files).toEqual(["archive/B", file, "archive/C"]);
});

it("A reader returns a job with boundary and the file is offered for a recut", async () => {
  await syncFile(2);
  await cut(1, 2);
  const other = await pairedAgent("other");
  await ask(other); // Keep d001 leased so only d002 is available to the reader.
  const job = await ask(reader);
  expect(job.document).toBe(file + "/d002");
  await boundary(reader, job.lease);
  await leaseEvent(job.lease, "returned", { reason: "boundary" });
  expect(await waitingRecut()).toEqual([{ document: file + "/d002", file }]);
  const recut = await ask(cutter);
  expect([recut.kind, recut.file]).toEqual(["cutting", file]);
  expect(recut.flagged).toEqual([{ document: file + "/d002", first: 2, last: 2 }]);
  // Each document's leases come first; the other order walks every lease event since the last cut.
  const prepared = vi.spyOn(db, "prepare");
  await flagged(db, file);
  const sql = prepared.mock.calls[0][0]; prepared.mockRestore();
  const plan = (await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(file).all<{ detail: string }>()).results.map(row => row.detail);
  expect(plan).toContain("SEARCH r USING INDEX leases_document (document=?)");
  expect(plan.filter(detail => detail.startsWith("SEARCH e "))).toEqual([expect.stringContaining("(kind=? AND idem_key=?")]);
  const refused = await reply("return", { lease: recut.lease, reason: "boundary" }, 400, "bad_submission", cutter);
  expect(refused.field).toBe("reason");
  await sendCut(recut.lease, 1, 2);
  await reply("ask", {}, 200, "no_work", reader);
  expect((await ask(await pairedAgent("next"))).document).toBe(file + "/d002");
});

it("A boundary return after a recut kept the document is refused", async () => {
  await syncFile(2);
  await cut(1, 2);
  await ask(await pairedAgent("other")); // Keep d001 leased so only d002 is available.
  const returned = await ask(reader);
  expect(returned.document).toBe(file + "/d002");
  await boundary(reader, returned.lease);
  await cut(1, 2);
  const next = await pairedAgent("next");
  const job = await ask(next);
  expect(job.document).toBe(file + "/d002");
  const before = await rows("SELECT id FROM events ORDER BY id");
  const refused = await reply("return", { lease: job.lease, reason: "boundary" }, 400, "bad_submission", next);
  expect(refused.field).toBe("reason");
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
  expect(await rows("SELECT cut_at FROM files WHERE id = ?", file)).toEqual([{ cut_at: expect.any(Number) }]);
  await reply("return", { lease: job.lease, reason: "other" }, 200, "returned", next);
  await boundary(reader, returned.lease);
});

it("A recut retires only the changed ids and never reuses a number", async () => {
  await syncFile(20);
  await cut(1, 2, 20);
  await boundary(reader, (await ask(reader)).lease);
  const recut = await cut(1, 2, 10, 20);
  expect(await pageDocuments()).toEqual([
    file + "/d001", file + "/d002", ...Array(8).fill(file + "/d004"), ...Array(10).fill(file + "/d005"),
  ]);
  const event = await db.prepare(`SELECT detail FROM events WHERE kind = 'work' AND action = 'cutting'
    AND id = ? AND item = ? AND n = 4`).bind(recut.receipt, file).first<string>("detail");
  expect(JSON.parse(event!)).toEqual({ documents: {
    [file + "/d001"]: [1, 1], [file + "/d002"]: [2, 2], [file + "/d004"]: [3, 10], [file + "/d005"]: [11, 20],
  }, retired: [file + "/d003"] });

  const high = "archive/B";
  await syncFile(3, { name: "B", at: 1 });
  // Seed a previous d998/d999 cut directly to reach the padding boundary without 997 earlier cuts.
  await db.batch([
    db.prepare("UPDATE units SET document = file || CASE WHEN holder_page < 3 THEN '/d998' ELSE '/d999' END WHERE file = ?").bind(high),
    db.prepare("UPDATE files SET cut_at = 2 WHERE id = ?").bind(high),
  ]);
  await boundary(reader, (await ask(reader)).lease);
  await cut(1, 2, 3);
  expect(await pageDocuments(high)).toEqual([high + "/d1000", high + "/d1001", high + "/d999"]);
  // Now text ordering would pick d999 as the maximum and reuse d1000.
  await boundary(reader, (await ask(reader)).lease);
  await cut(2, 3);
  expect(await pageDocuments(high)).toEqual([high + "/d1002", high + "/d1002", high + "/d999"]);
});

it("A recut keeps page ids, readings and lines on their pages", async () => {
  await syncFile(4);
  await cut(2, 4);
  const flagger = await pairedAgent("flagger");
  const flag = await ask(flagger);
  const reading = await ask(reader);
  const received = await reply("send", { lease: reading.lease, pages: reading.pages.map(({ page, scan_sha256 }) =>
    ({ page, scan_sha256, text: "Reading of " + page })) }, 200, "received", reader);
  // Seed an open comparison line on page 4, which the first-read desk cannot create.
  await db.prepare("INSERT INTO lines (id, unit, status, opened_at) VALUES ('line-4', ?, 'open', 12)").bind(file + "/p004").run();
  // Age the two rows so a recut that rewrites changed_at is visible even within this second.
  await db.prepare("UPDATE units SET changed_at = changed_at - 10 WHERE file = ? AND holder_page >= 3").bind(file).run();
  const units = () => rows("SELECT * FROM units WHERE file = ? ORDER BY holder_page", file);
  const before = await units();
  expect(before[2]).toMatchObject({ id: file + "/p003", document: file + "/d002", state: "read_once", reading_a: expect.any(Number) });
  expect(received.receipts).toContainEqual({ page: file + "/p003", receipt: before[2].reading_a });
  await boundary(flagger, flag.lease);
  await cut(2, 3, 4);
  expect(await units()).toEqual([
    before[0], before[1], { ...before[2], document: file + "/d003" }, { ...before[3], document: file + "/d004" },
  ]);
  expect(await rows("SELECT id, unit, status FROM lines")).toEqual([{ id: "line-4", unit: file + "/p004", status: "open" }]);
});

it("A recut ends open leases on changed documents with reason recut", async () => {
  await syncFile(4);
  await cut(1, 2, 3, 4);
  await fooFighter("agent-a", "reader", "gpt", "gpt-6.2-astra", "high");
  await first(now(), shown(3).page);
  const secondReader = await pairedAgent("second");
  const second = await ask(secondReader);
  expect([second.kind, second.document]).toEqual(["second_reading", file + "/d003"]);
  const keptReader = await pairedAgent("kept");
  const changedReader = await pairedAgent("changed");
  const flag = await ask(reader);
  const kept = await ask(keptReader);
  const changed = await ask(changedReader);
  expect([flag.document, kept.document, changed.document]).toEqual([file + "/d001", file + "/d002", file + "/d004"]);
  await boundary(reader, flag.lease);
  await cut(1, 2, 4);
  for (const [lease, holder] of [[changed.lease, changedReader], [second.lease, secondReader]]) {
    await leaseEvent(lease, "returned", { reason: "recut" });
    expect(await rows("SELECT ended_at FROM leases WHERE id = ?", lease)).toEqual([{ ended_at: expect.any(Number) }]);
    await reply("keep", { lease }, 410, "lease_expired", holder);
  }
  await reply("keep", { lease: kept.lease }, 200, "kept", keptReader);
});

it("A boundary return on a kept document during a recut is offered to the next cut", async () => {
  await syncFile(4);
  await cut(1, 2, 4);
  const middleReader = await pairedAgent("middle");
  const lastReader = await pairedAgent("last");
  const first = await ask(reader);
  const middle = await ask(middleReader);
  const last = await ask(lastReader);
  expect([first.document, middle.document, last.document]).toEqual([file + "/d001", file + "/d002", file + "/d003"]);
  await boundary(lastReader, last.lease);
  const recut = await ask(cutter);
  expect([recut.kind, recut.file]).toEqual(["cutting", file]);
  expect(recut.flagged).toEqual([{ document: file + "/d003", first: 3, last: 4 }]);
  await boundary(reader, first.lease);
  await sendCut(recut.lease, 1, 2, 3, 4);
  expect(await pageDocuments()).toEqual([file + "/d001", file + "/d002", file + "/d004", file + "/d005"]);
  expect(await waitingRecut()).toEqual([{ document: file + "/d001", file }]);
  const next = await ask(cutter);
  expect([next.kind, next.file]).toEqual(["cutting", file]);
  expect(next.flagged).toEqual([{ document: file + "/d001", first: 1, last: 1 }]);
  await sendCut(next.lease, 1, 2, 3, 4);
  expect(await waitingRecut()).toEqual([]);
  const later = await pairedAgent("later");
  const job = await ask(later);
  expect(job.document).toBe(file + "/d001");
  expect((await reply("return", { lease: job.lease, reason: "boundary" }, 400, "bad_submission", later)).field).toBe("reason");
});

it("A recut of a settled page is refused", async () => {
  await syncFile(3);
  await cut(1, 3);
  // The timestamp and completed reading state stand in for row 03's settling of page 1.
  await db.prepare("UPDATE units SET settled_at = 15, state = 'read_twice' WHERE id = ?").bind(file + "/p001").run();
  await boundary(reader, (await ask(reader)).lease);
  const { lease } = await ask(cutter);
  const before = await rows("SELECT id FROM events ORDER BY id");
  const refused = await reply("send", { lease, documents: [{ first: 1, last: 2 }, { first: 3, last: 3 }] },
    409, "page_settled", cutter);
  expect([refused.page, refused.document, refused.first, refused.last]).toEqual([file + "/p001", file + "/d001", 1, 1]);
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
  expect(await pageDocuments()).toEqual([file + "/d001", file + "/d002", file + "/d002"]);
  await sendCut(lease, 1, 2, 3);
});

async function expectCutUnwritten(lease: string, documents: string[], cutAt: number | null) {
  expect(await rows(`SELECT id FROM events WHERE (kind = 'lease' AND action = 'submitted' AND ref = ?)
    OR (kind = 'work' AND action = 'cutting' AND idem_key = ?)`, lease, "cut:" + lease)).toEqual([]);
  expect(await rows(`SELECT l.id FROM leases l JOIN events e ON e.ref = l.id
    WHERE l.kind = 'reading' AND e.kind = 'lease' AND e.action = 'returned' AND e.detail ->> '$.reason' = 'recut'`)).toEqual([]);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", lease)).toEqual([{ ended_at: null }]);
  expect(await pageDocuments()).toEqual(documents);
  expect(await cutTime()).toBe(cutAt);
}

it("A page added during a cut send is refused scan_changed inside the batch", async () => {
  await syncFile(2);
  const { lease } = await ask(cutter);
  const batch = env.DB.batch.bind(env.DB);
  let before: Awaited<ReturnType<typeof rows>>;
  const spy = vi.spyOn(env.DB, "batch").mockImplementationOnce(async <T>(statements: D1PreparedStatement[]) => {
    await syncFile(3, { at: 30 });
    before = await rows("SELECT id FROM events ORDER BY id");
    return batch<T>(statements);
  });
  const refused = await reply("send", { lease, documents: [{ first: 1, last: 2 }] }, 409, "scan_changed", cutter);
  expect(spy).toHaveBeenCalled();
  expect(refused.page).toBe(file + "/p003");
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before!);
  await expectCutUnwritten(lease, Array(3).fill(file + "/d000"), null);
});

it("A page settled during a cut send is refused page_settled inside the batch", async () => {
  await syncFile(3);
  await cut(1, 3);
  const cutAt = await cutTime();
  const first = await ask(reader);
  await ask(await pairedAgent("other")); // Keep a reading lease on d002 that a successful recut would end.
  await boundary(reader, first.lease);
  const { lease } = await ask(cutter);
  const batch = env.DB.batch.bind(env.DB);
  const spy = vi.spyOn(env.DB, "batch").mockImplementationOnce(async <T>(statements: D1PreparedStatement[]) => {
    await db.prepare("UPDATE units SET settled_at = 15, state = 'read_twice' WHERE id = ?").bind(file + "/p001").run();
    return batch<T>(statements);
  });
  const before = await rows("SELECT id FROM events ORDER BY id");
  const refused = await reply("send", { lease, documents: [{ first: 1, last: 2 }, { first: 3, last: 3 }] },
    409, "page_settled", cutter);
  expect(spy).toHaveBeenCalledOnce();
  expect([refused.page, refused.document, refused.first, refused.last]).toEqual([file + "/p001", file + "/d001", 1, 1]);
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
  await expectCutUnwritten(lease, [file + "/d001", file + "/d002", file + "/d002"], cutAt);
  expect(await waitingRecut()).toEqual([{ document: file + "/d001", file }]);
});

// route-pages-by-kind: the cut send names the kind of every page it was given an image or link for.
function ranges(...ends: number[]) {
  return ends.map((last, i) => ({ first: i ? ends[i - 1] + 1 : 1, last }));
}

function sendKinds(lease: string, ends: number[], kinds: unknown, http = 200, status = "received") {
  return reply("send", { lease, documents: ranges(...ends), kinds }, http, status, cutter);
}

async function kindsOf(source = file) {
  return (await rows("SELECT page_kind, document_handwritten FROM units WHERE file = ? ORDER BY holder_page", source))
    .map(row => [row.page_kind, row.document_handwritten]);
}

async function refusedKinds(lease: string, ends: number[], kinds: unknown) {
  const before = await rows("SELECT id FROM events ORDER BY id");
  const units = await rows("SELECT * FROM units WHERE file = ? ORDER BY id", file);
  expect((await sendKinds(lease, ends, kinds, 400, "bad_submission")).field).toBe("kinds");
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
  expect(await rows("SELECT * FROM units WHERE file = ? ORDER BY id", file)).toEqual(units);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", lease)).toEqual([{ ended_at: null }]);
}

async function uncut() {
  // Send the file back to the cutting choice, as pages added to it do.
  await db.prepare("UPDATE files SET cut_at = NULL WHERE id = ?").bind(file).run();
}

it("A cut on an approved collection by a project agent is received", async () => {
  await syncFile(2);
  await db.prepare("UPDATE projects SET state = 'approved' WHERE id = 'archive'").run();
  const job = await ask(cutter);
  await sendKinds(job.lease, [2], { 1: "typed_text", 2: "handwritten_text" });
  expect(await kindsOf()).toEqual([["typed_text", 1], ["handwritten_text", 1]]);
});

it("A cut with kinds stores them and flags the handwritten document", async () => {
  await syncFile(3);
  const job = await ask(cutter);
  await sendKinds(job.lease, [2, 3], { 1: "form_typed", 2: "handwritten_text", 3: "blank" });
  expect(await kindsOf()).toEqual([["form_typed", 1], ["handwritten_text", 1], ["blank", 0]]);
  await leaseEvent(job.lease, "submitted", { documents: [[1, 2], [3, 3]] });
});

it("A handwritten form flags its document", async () => {
  await syncFile(2);
  await sendKinds((await ask(cutter)).lease, [2], { 1: "form_handwritten", 2: "typed_text" });
  expect(await kindsOf()).toEqual([["form_handwritten", 1], ["typed_text", 1]]);
});

it("A cut without the field leaves kinds unset", async () => {
  await syncFile(2);
  await cut(2);
  expect(await kindsOf()).toEqual([[null, 0], [null, 0]]);
});

it("An invalid kinds object is refused and writes nothing", async () => {
  await syncFile(3);
  const job = await ask(cutter);
  for (const kinds of [
    { 1: "typed_text", 2: "typed_text" },
    { 1: "typed_text", 2: "typed_text", 3: "typed_text", 4: "typed_text" },
    { "01": "typed_text", 2: "typed_text", 3: "typed_text" },
    { 1: "photo", 2: "typed_text", 3: "typed_text" },
    ["typed_text", "typed_text", "typed_text"],
  ]) await refusedKinds(job.lease, [2, 3], kinds);
});

it("A page without an image gets no kind", async () => {
  await syncFile(3, { held: 3 });
  const job = await ask(cutter);
  await refusedKinds(job.lease, [2, 3], { 1: "form_typed", 2: "handwritten_text", 3: "blank" });
  await refusedKinds(job.lease, [2, 3], { 1: "form_typed" });
  await sendKinds(job.lease, [2, 3], { 1: "form_typed", 2: "handwritten_text" });
  expect(await kindsOf()).toEqual([["form_typed", 1], ["handwritten_text", 1], [null, 0]]);
});

it("A page held after the take refuses kinds and accepts the cut without them", async () => {
  await syncFile(2);
  await sendKinds((await ask(cutter)).lease, [2], { 1: "form_typed", 2: "typed_text" });
  await uncut();
  const job = await ask(cutter);
  expect(job.pages).toEqual([shown(1), shown(2)]);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(file + "/p002").run();
  await refusedKinds(job.lease, [2], { 1: "form_typed" });
  await sendCut(job.lease, 2);
  expect(await kindsOf()).toEqual([["form_typed", 0], ["typed_text", 0]]);
});

it("A page released after the take refuses kinds and accepts the cut without them", async () => {
  await syncFile(2, { held: 2 });
  await sendKinds((await ask(cutter)).lease, [1, 2], { 1: "form_typed" });
  await uncut();
  const job = await ask(cutter);
  expect(job.pages).toEqual([shown(1), { page: file + "/p002", holder_page: 2 }]);
  await db.prepare("UPDATE units SET text_use = 'publish' WHERE id = ?").bind(file + "/p002").run();
  await refusedKinds(job.lease, [1, 2], { 1: "form_typed", 2: "handwritten_text" });
  await sendCut(job.lease, 1, 2);
  expect(await kindsOf()).toEqual([["form_typed", 0], [null, 0]]);
});

it("An expired lease answers 410 before the field is checked", async () => {
  await syncFile(2);
  const job = await ask(cutter);
  await db.prepare("UPDATE leases SET expires_at = ? WHERE id = ?").bind(now() - 1, job.lease).run();
  await sendKinds(job.lease, [2], { 0: "form_typed" }, 410, "lease_expired");
});

it("A resend answers with the first receipt and refuses an invalid object", async () => {
  await syncFile(2);
  const job = await ask(cutter);
  const first = await sendKinds(job.lease, [2], { 1: "handwritten_text", 2: "form_typed" });
  const again = await sendKinds(job.lease, [2], { 1: "form_typed", 2: "form_typed" });
  expect(again.receipt).toBe(first.receipt);
  expect(again.documents).toEqual(first.documents);
  expect(await kindsOf()).toEqual([["handwritten_text", 1], ["form_typed", 1]]);
  expect((await sendKinds(job.lease, [2], { 1: "form_typed" }, 400, "bad_submission")).field).toBe("kinds");
});

it("A recut moves the flag with the pages", async () => {
  await syncFile(3);
  await sendKinds((await ask(cutter)).lease, [2, 3], { 1: "typed_text", 2: "handwritten_text", 3: "typed_text" });
  const job = await ask(reader);
  expect(job.document).toBe(file + "/d001");
  await boundary(reader, job.lease);
  await cut(1, 3);
  expect(await kindsOf()).toEqual([["typed_text", 0], ["handwritten_text", 1], ["typed_text", 1]]);
});

it("A recut that keeps the ranges clears the last handwritten page", async () => {
  await syncFile(3);
  await sendKinds((await ask(cutter)).lease, [2, 3], { 1: "typed_text", 2: "handwritten_text", 3: "form_typed" });
  const returned = await ask(reader);
  expect(returned.document).toBe(file + "/d001");
  const held = await ask(await pairedAgent("other"));
  expect(held.document).toBe(file + "/d002");
  await boundary(reader, returned.lease);
  const recut = await ask(cutter);
  const received = await sendKinds(recut.lease, [2, 3], { 1: "typed_text", 2: "typed_text", 3: "form_typed" });
  expect(received.documents.map(d => d.document)).toEqual([file + "/d001", file + "/d002"]);
  expect(await kindsOf()).toEqual([["typed_text", 0], ["typed_text", 0], ["form_typed", 0]]);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", held.lease)).toEqual([{ ended_at: null }]);
});

const hold = (...ns: number[]) => db.batch(ns.map(n =>
  db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(shown(n).page)));

// Mutation: sendCut writes the agent's ranges as they came, or compares a resend with the divided ones.
it("A range over shown, held and shown pages is divided in three, and the page read once keeps its reading", async () => {
  await syncFile(3);
  await cut(3);
  await fooFighter("agent-a", "reader", "gpt", "gpt-6.2-astra", "high");
  await first(now(), shown(1).page);
  await hold(2);
  await uncut();
  const units = () => rows("SELECT * FROM units WHERE file = ? ORDER BY holder_page", file);
  const before = await units();
  expect(before[0]).toMatchObject({ state: "read_once", reading_a: expect.any(Number) });
  const { lease } = await ask(cutter);
  const received = await sendCut(lease, 3);
  const documents = [1, 2, 3].map(n => ({ document: file + "/d00" + (n + 1), first: n, last: n }));
  expect(received.documents).toEqual(documents);
  expect(await units()).toEqual(before.map((row, i) => ({ ...row, document: documents[i].document })));
  await leaseEvent(lease, "submitted", { documents: [[1, 3]] });
  const [event] = await rows("SELECT n, detail FROM events WHERE idem_key = ?", "cut:" + lease);
  expect([event.n, JSON.parse(String(event.detail))]).toEqual([3, { documents: {
    [file + "/d002"]: [1, 1], [file + "/d003"]: [2, 2], [file + "/d004"]: [3, 3],
  }, retired: [file + "/d001"] }]);
  expect(await sendCut(lease, 3)).toEqual(received);
  const second = await ask(await pairedAgent("second"));
  expect([second.kind, second.document]).toEqual(["second_reading", file + "/d002"]);
});

// Mutation: sendCut divides every mixed range, so the settled page answers 409 page_settled on every send.
it("A mixed document with a settled page stays whole while the next one is divided", async () => {
  await syncFile(4);
  await cut(2, 4);
  await hold(2, 4);
  await db.batch([
    db.prepare("UPDATE units SET settled_at = 15, state = 'read_twice' WHERE id = ?").bind(shown(1).page),
    db.prepare("INSERT INTO recuts (document, file, event) SELECT DISTINCT document, file, 1 FROM units WHERE file = ?").bind(file),
  ]);
  await cut(2, 4);
  expect(await pageDocuments()).toEqual([file + "/d001", file + "/d001", file + "/d003", file + "/d004"]);
  expect(await waitingRecut()).toEqual([]);
});

// Mutation: the sync adds no row, or one for a document that is all held, not mixed, or has a settled page.
it("A page list that holds a page of a cut file sends only its mixed document to a recut", async () => {
  await syncFile(5);
  await cut(2, 4, 5);
  await db.prepare("UPDATE units SET settled_at = 15, state = 'read_twice' WHERE id = ?").bind(shown(3).page).run();
  for (const [held, waiting] of [[5, []], [4, []], [2, [{ document: file + "/d001", file }]]] as const) {
    await syncFile(5, { held, at: 20 });
    expect(await waitingRecut()).toEqual(waiting);
  }
  const offered = [];
  for (const id of ["one", "two"]) offered.push((await ask(await pairedAgent(id))).document);
  expect(offered).toEqual([file + "/d002", file + "/d003"]);
  await reply("ask", {}, 200, "no_work", reader);
  await cut(2, 4, 5);
  expect(await waitingRecut()).toEqual([]);
  expect((await ask(reader)).document).toBe(file + "/d004");
});

// Mutation: sendCut takes the retired documents from the agent's ranges, so the reader keeps a job that no longer exists.
it("A live reading lease on a divided document ends with reason recut", async () => {
  await syncFile(3);
  await cut(3);
  const job = await ask(reader);
  expect(job.document).toBe(file + "/d001");
  await hold(2);
  await uncut();
  await cut(3);
  await leaseEvent(job.lease, "returned", { reason: "recut" });
  await reply("keep", { lease: job.lease }, 410, "lease_expired", reader);
  expect((await ask(reader)).document).toBe(file + "/d002");
});
