import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { agreedText, align, compare, excluded, normalize, rule, script, tokens, W, type Choice, type Item, type Token } from "../src/desk/compare";
import * as layout2 from "../src/desk/compare";
import * as layout3 from "../src/desk/layout-3";
import * as layout4 from "../src/desk/layout-4";
import * as layout5 from "../src/desk/layout-5";
import * as layout6 from "../src/desk/layout-6";
import { current, ruleNamed, settledText } from "../src/desk/rules";
import { firstReadLimit, namedFallbackSql, namedSecondSql, queueChoiceSql, secondChoiceSql, secondFallbackSql, secondTaken } from "../src/desk/leases";
import { digest, family, key, pairs, partners, projectWinners } from "../src/desk/pairs";
import { readingStatements, recordReading } from "../src/desk/reading";
import { write } from "../src/desk/write";
import { thirdOutcome } from "../src/desk/third";
import { publishTotals, readTotals } from "../src/desk/totals";
import worker, { app } from "../src/index";
import { fooFighter, db, decide, fileRow, first, firstReader, page, crashTestDummy, rows, second, secondReader, waiting, thirdChecked } from "./desk-fixtures";
import raw from "./fixtures/pairs.json?raw";
import { origin, testEnv } from "./helpers/sign-in";

const file = "archive/notes";
const hour = 3600;
const pageId = (n: number, source = file) => source + "/p" + String(n).padStart(3, "0");
const documentId = (n: number, source = file) => source + "/d" + String(n).padStart(3, "0");
const fingerprint = (n: number) => n.toString(16).padStart(64, "0");

async function openCollection(source = file, collection = "archive") {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', 'open', '{"language":"pt"}', 'sample', 0)`).bind(collection).run();
  await fileRow(source, collection, { cut: 0 });
}

function shownPage(n: number, { document = n, source = file, sha256 = fingerprint(n), collection = "archive", opened = 0 } = {}) {
  return db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state,
    text_use, scan_use, scan_sha256, opened_at, changed_at)
    VALUES (?, ?, ?, ?, ?, 'not_started', 'publish', 'shown', ?, ?, ?)`)
    .bind(pageId(n, source), collection, documentId(document, source), source, n, sha256, opened, opened);
}

async function readOnce(n: number, reader: string, at: number, document = n) {
  await shownPage(n, { document }).run();
  // Historical sends need both the original event time for ranking and the private text for a later B send.
  const lease = randomId(16), page = pageId(n), text = "First sheet " + n;
  const sha256 = await hash(text);
  const json = JSON.stringify([{ page, text, sha256 }]);
  const texts = "attempts/" + lease + "-" + await hash(json) + ".json";
  await testEnv().SCANS.put(texts, json);
  await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
    SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, 'archive', ?, ? FROM agents WHERE id = ?`)
    .bind(at, lease + ":ended", lease, documentId(document), JSON.stringify({ texts, pages: { [page]: sha256 } }), reader).run();
  await recordReading(db, { page, attempt: lease + ":" + page, agent: reader, at, result: "passed_checks" });
}

async function bearerFor(id: string) {
  const bearer = "sa_" + randomId(32);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(bearer), id).run();
  return bearer;
}

type DeskReply = {
  version: number; status: string; lease: string; expires_at: number; kind: string; document: string;
  receipts: { page: string; receipt: number }[]; page?: string; field?: string;
  project: string; language: string; pages: { page: string; holder_page: number; scan: string; scan_sha256: string }[];
};

function post(bearer: string, path: string, fields: object, bindings = testEnv()) {
  return app.request(origin + "/desk/" + path, { method: "POST", body: JSON.stringify(fields),
    headers: { Authorization: "Bearer " + bearer, "Content-Type": "application/json" } }, bindings);
}

async function reply(bearer: string, path: string, fields: object, http: number, status: string, bindings = testEnv()) {
  const response = await post(bearer, path, fields, bindings);
  expect(response.status).toBe(http);
  const body = await response.json<DeskReply>();
  expect(body.status).toBe(status);
  return body;
}

async function offered(bearer: string, document: number, ...pages: number[]) {
  const job = await reply(bearer, "ask", {}, 201, "leased");
  expect(job).toMatchObject({ kind: "second_reading", document: documentId(document), project: "archive", language: "pt" });
  expect(job.pages).toEqual(pages.map(n => ({ page: pageId(n), holder_page: n, scan_sha256: fingerprint(n),
    scan: origin + "/desk/scan?page=" + encodeURIComponent(pageId(n)) })));
  return job;
}

function submission(job: DeskReply, texts = job.pages.map(p => "Sheet " + p.holder_page)) {
  expect(texts).toHaveLength(job.pages.length);
  return { lease: job.lease, pages: job.pages.map(({ page, scan_sha256 }, i) => ({ page, scan_sha256, text: texts[i] })) };
}

async function readingDesk() {
  await openCollection();
  await crashTestDummy("reader-a");
  await fooFighter("agent-a", "reader-a");
  await secondReader();
  return { firstKey: await bearerFor("agent-a"), secondKey: await bearerFor("agent-b") };
}

async function firstSend(bearer: string, texts: string[]) {
  const job = await reply(bearer, "ask", {}, 201, "leased");
  expect(job.kind).toBe("reading");
  return reply(bearer, "send", submission(job, texts), 200, "received");
}

async function textObject(lease: string) {
  const key = await db.prepare(`SELECT json_extract(detail, '$.texts') AS name FROM events
    WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?`).bind(lease + ":ended").first<string>("name");
  expect(key).toMatch(/^attempts\//);
  return key!;
}

function countedGets() {
  const bindings = testEnv(), gets: string[] = [];
  const SCANS = new Proxy(bindings.SCANS, {
    get(bucket, method: keyof R2Bucket) {
      if (method === "get") return (key: string, options?: R2GetOptions) => {
        gets.push(key);
        return bucket.get(key, options);
      };
      return bucket[method].bind(bucket);
    },
  });
  return { bindings: { ...bindings, SCANS }, gets };
}

it("A second reader may ask for one document; its first reader's family and owner may not have it", async () => {
  const { firstKey, secondKey } = await readingDesk();
  await shownPage(1, { opened: 0 });
  await shownPage(2, { opened: 1 });
  await readOnce(1, "agent-a", now() - 200);
  await readOnce(2, "agent-a", now() - 100);
  await reply(firstKey, "ask", { document: documentId(2) }, 200, "no_work");
  expect(await reply(secondKey, "ask", { document: documentId(2) }, 201, "leased"))
    .toMatchObject({ kind: "second_reading", document: documentId(2) });
});

it("Another account in the same family and another family on the same account cannot fill B", async () => {
  await firstReader();
  const a = await first(100);
  expect(await rows("SELECT a_family, a_pair, a_at FROM units WHERE id = 'p1'"))
    .toEqual([{ a_family: "claude", a_pair: null, a_at: 100 }]);
  const [event] = await rows("SELECT detail FROM events WHERE id = ?", a.id);
  expect(JSON.parse(String(event.detail))).toEqual({ result: "passed_checks", effort: null });

  await crashTestDummy("reader-c");
  await fooFighter("same-family", "reader-c");
  await fooFighter("same-owner", "reader-a", "gpt", "gpt-6.2-astra", "high");
  for (const caller of ["same-family", "same-owner"]) {
    await expect(recordReading(db, {
      page: "p1", attempt: caller, agent: caller, result: "passed_checks", at: 120,
      comparison: { reading: a.id, items: [] },
    })).rejects.toThrow();
    expect(await rows("SELECT reading_b FROM units WHERE id = 'p1'")).toEqual([{ reading_b: null }]);
  }

  await openCollection("portuguese-file");
  await db.prepare(`UPDATE units SET file = 'portuguese-file', holder_page = 1,
    scan_use = 'shown', scan_sha256 = ? WHERE id = 'p1'`).bind(fingerprint(1)).run();
  for (const caller of ["same-family", "same-owner"]) {
    await reply(await bearerFor(caller), "ask", {}, 200, "no_work");
    const id = "claim-" + caller;
    const claim = secondTaken(db, caller, "archive", "portuguese-file/d001", id, now(), []);
    await expect(write(db, "lease", id + ":taken", claim)).rejects.toThrow(/NOT NULL constraint failed: events\.idem_key/);
  }
  expect(await rows("SELECT id FROM events WHERE kind = 'lease' AND action = 'taken'")).toEqual([]);
  expect(await rows("SELECT id FROM leases")).toEqual([]);

  await secondReader();
  // The same document and key list pass the claim guard for an independent volunteer.
  const allowed = secondTaken(db, "agent-b", "archive", "portuguese-file/d001", "allowed", now(), []);
  await write(db, "lease", "allowed:taken", allowed);
  expect(await rows("SELECT agent, kind FROM leases")).toEqual([{ agent: "agent-b", kind: "second_reading" }]);
  const b = await second(a.id, [], 145);
  expect(await rows("SELECT reading_b, b_family, b_wait FROM units WHERE id = 'p1'"))
    .toEqual([{ reading_b: b.id, b_family: "gpt", b_wait: 45 }]);

  await fileRow(file, "archive", { cut: 0 });
  await fooFighter("page-one-reader", "reader-a");
  await readOnce(1, "page-one-reader", 150);
  await readOnce(2, "agent-a", 151, 1);
  await fooFighter("independent", "reader-c", "gemini", "gemini");
  const key = await bearerFor("independent");
  const job = await offered(key, 1, 1, 2);
  const body = submission(job);
  body.pages.reverse(); // The eligible page comes first in the batch.
  const before = await rows("SELECT id FROM events ORDER BY id");
  for (const reason of ["same_owner", "same_family", "slot_taken"]) {
    await db.prepare("UPDATE agents SET owner = ? WHERE id = 'page-one-reader'")
      .bind(reason === "same_owner" ? "reader-c" : "reader-a").run();
    const occupied = reason === "slot_taken" ? b.id : null;
    await db.prepare("UPDATE units SET a_family = ?, reading_b = ? WHERE id = ?")
      .bind(reason === "same_family" ? "gemini" : "claude", occupied, pageId(1)).run();
    expect((await reply(key, "send", body, 409, reason)).page).toBe(pageId(1));
    expect(await rows("SELECT reading_b FROM units WHERE file = ? ORDER BY id", file))
      .toEqual([{ reading_b: occupied }, { reading_b: null }]);
    expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
    expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
  }
});

it("An asking agent gets its best measured eligible second read at any measured effort, oldest first on ties", async () => {
  const midnight = now() - 11 * hour; // The ask is at 11:00 on the scenario clock.
  await openCollection();
  await crashTestDummy("first-owner");
  await fooFighter("opus-high", "first-owner", "claude", "claude-opus-5-5", "high");
  await fooFighter("sonnet", "first-owner", "claude", "claude-sonnet-5-5", "high");
  await fooFighter("opus-medium", "first-owner", "claude", "claude-opus-5-5", "medium");
  await readOnce(1, "opus-high", midnight + 10 * hour);
  await readOnce(2, "sonnet", midnight + 9 * hour);
  await readOnce(3, "opus-medium", midnight + 9.5 * hour);
  await readOnce(4, "opus-medium", midnight + 9.5 * hour, 3);
  await secondReader();
  const astra = await bearerFor("agent-b");
  for (const pages of [[3, 4], [1], [2]]) {
    const job = await offered(astra, pages[0], ...pages);
    expect(await rows("SELECT kind FROM leases WHERE id = ?", job.lease)).toEqual([{ kind: "second_reading" }]);
    const [taken] = await rows("SELECT detail FROM events WHERE kind = 'lease' AND action = 'taken' AND idem_key = ?", job.lease + ":taken");
    expect(JSON.parse(String(taken.detail))).toEqual({
      kind: "second_reading", expires_at: job.expires_at, pages: Object.fromEntries(pages.map(n => [pageId(n), "shown"])),
      describe: true, named_cases: [],
    });
    await reply(astra, "send", submission(job), 200, "received");
  }
});

it("A page that has waited a day goes first to any eligible agent", async () => {
  await openCollection();
  await secondReader();
  await crashTestDummy("volunteer");
  await fooFighter("opus", "volunteer", "claude", "claude-opus-5-5", "high");
  await fooFighter("muse", "volunteer", "muse", "muse", "default");
  await fooFighter("own-claude", "reader-b", "claude", "claude-opus-5-5", "high");
  const at = now();
  await readOnce(1, "opus", at - hour);
  await readOnce(2, "muse", at - 25 * hour);
  await readOnce(3, "own-claude", at - 30 * hour);
  const astra = await bearerFor("agent-b");
  for (const n of [2, 1]) {
    const job = await offered(astra, n, n);
    await reply(astra, "send", submission(job), 200, "received");
  }
  await reply(astra, "ask", {}, 200, "no_work");
});

it("An unmeasured volunteer gets eligible work and the day-old project fallback respects both guards", async () => {
  await openCollection();
  await crashTestDummy("project-owner");
  await db.prepare("UPDATE people SET project = 1 WHERE id = 'project-owner'").run();
  await fooFighter("opus", "project-owner", "claude", "claude-opus-5-5", "high");
  await fooFighter("astra", "project-owner", "gpt", "gpt-6.2-astra", "high");
  await crashTestDummy("grok-owner");
  await fooFighter("grok", "grok-owner", "grok", "grok", "high");
  await crashTestDummy("gemini-owner");
  await fooFighter("gemini", "gemini-owner", "gemini", "gemini", "default");
  const at = now();
  await readOnce(1, "grok", at - 26 * hour);
  await readOnce(2, "grok", at - 2 * hour);
  // A recut joins the two pages after their independent first readings.
  await db.prepare("UPDATE units SET document = ? WHERE id = ?").bind(documentId(1), pageId(2)).run();
  await readOnce(3, "opus", at - 27 * hour);
  const astra = await bearerFor("astra");
  const opus = await bearerFor("opus");
  await reply(astra, "ask", {}, 200, "no_work");
  await offered(await bearerFor("gemini"), 3, 3);
  await readOnce(4, "grok", at - 26 * hour);
  await reply(opus, "ask", {}, 200, "no_work");
  await offered(astra, 4, 4);
});

it("A repeated ask and a scan reveal nothing about the first reading", async () => {
  const marker = "copperfinch";
  const text = "Private first line\n" + marker;
  const scanBytes = "original scan bytes";
  const scanHash = await hash(scanBytes);
  await openCollection();
  await shownPage(1, { sha256: scanHash }).run();
  await testEnv().SCANS.put("scans/" + file + "/p001", scanBytes, { customMetadata: { sha256: scanHash } });

  await crashTestDummy("private-owner");
  await fooFighter("private-agent", "private-owner");
  const firstKey = await bearerFor("private-agent");
  const firstJob = await reply(firstKey, "ask", {}, 201, "leased");
  await reply(firstKey, "send", { lease: firstJob.lease, pages: [{ page: pageId(1), scan_sha256: scanHash, text }] }, 200, "received");
  await secondReader();
  const astra = await bearerFor("agent-b");
  const job = await reply(astra, "ask", {}, 201, "leased");
  // Exact JSON shapes also reject extra fields such as a line count, including on individual pages.
  expect(job).toEqual({ version: expect.any(Number), status: "leased", lease: expect.any(String), expires_at: expect.any(Number),
    kind: "second_reading", document: documentId(1), project: "archive", language: "pt", describe: true, named_cases: [], pages: [
      { page: pageId(1), holder_page: 1, scan: origin + "/desk/scan?page=" + encodeURIComponent(pageId(1)), scan_sha256: scanHash },
    ] });
  const held = await reply(astra, "ask", {}, 409, "lease_held");
  expect(held).toEqual({ ...job, status: "lease_held" });
  const scan = await app.request(job.pages[0].scan, { headers: { Authorization: "Bearer " + astra } }, testEnv());
  expect(scan.status).toBe(200);
  const bytes = await scan.text();
  expect(bytes).toBe(scanBytes);
  const bad = await reply(astra, "send", { lease: job.lease, pages: [] }, 400, "bad_submission");
  expect(bad).toEqual({ version: job.version, status: "bad_submission", field: "pages" });
  const body = submission(job);
  const sent = await reply(astra, "send", body, 200, "received");
  expect(sent).toEqual({ version: job.version, status: "received", lease: job.lease,
    receipts: [{ page: pageId(1), receipt: expect.any(Number) }] });
  const retry = await reply(astra, "send", body, 200, "received");
  expect(retry).toEqual(sent);
  const textHash = await hash(text);
  for (const body of [JSON.stringify(job), JSON.stringify(held), bytes, JSON.stringify(bad), JSON.stringify(sent), JSON.stringify(retry)]) {
    for (const secret of [marker, textHash, "attempts/", "private-agent", "private-owner"]) expect(body).not.toContain(secret);
  }
});

it("Mixed pages after a recut keep their first receipts and the whole offer commits together", async () => {
  const { firstKey, secondKey } = await readingDesk();
  await db.batch([shownPage(1), shownPage(2), shownPage(3, { document: 2 })]);
  const firstJob = await firstSend(firstKey, ["One"]);
  const otherJob = await firstSend(firstKey, ["Two", "Three"]);
  const [one] = firstJob.receipts;
  const [two, three] = otherJob.receipts;
  const priorB = await second(three.receipt, [], now(), pageId(3), "earlier-second");

  // The recut joins the two consecutive page ranges into one document.
  await db.prepare("UPDATE units SET document = ? WHERE document = ?").bind(documentId(1), documentId(2)).run();
  const job = await offered(secondKey, 1, 1, 2);
  const { bindings, gets } = countedGets();
  const batches: number[][] = [];
  const DB = new Proxy(db, {
    get(target, method: keyof D1Database) {
      if (method === "batch") return async (statements: D1PreparedStatement[]) => {
        const result = await target.batch<{ id: number }>(statements);
        batches.push(result.flatMap(statement => statement.results.map(row => row.id)));
        return result;
      };
      return target[method].bind(target);
    },
  });
  const sent = await reply(secondKey, "send", submission(job, ["One", "Changed"]), 200, "received", { ...bindings, DB });
  expect(gets.sort()).toEqual([await textObject(firstJob.lease), await textObject(otherJob.lease)].sort());
  const [end] = await rows("SELECT id FROM events WHERE kind = 'lease' AND action = 'submitted' AND idem_key = ?", job.lease + ":ended");
  const [b1, b2] = sent.receipts;
  expect(batches).toContainEqual(expect.arrayContaining([end.id, b1.receipt, b2.receipt]));
  expect(await rows("SELECT DISTINCT at FROM events WHERE id IN (?, ?)", b1.receipt, b2.receipt))
    .toEqual([{ at: expect.any(Number) }]);
  expect(await rows("SELECT item, n FROM events WHERE kind = 'items' AND action = 'compared' AND item IN (?, ?) ORDER BY item",
    one.page, two.page)).toEqual([{ item: one.page, n: 0 }, { item: two.page, n: 1 }]);
  expect(await rows("SELECT id, reading_a, reading_b FROM units ORDER BY id")).toEqual([
    { id: one.page, reading_a: one.receipt, reading_b: b1.receipt },
    { id: two.page, reading_a: two.receipt, reading_b: b2.receipt },
    { id: three.page, reading_a: three.receipt, reading_b: priorB.id },
  ]);
});

it("A retry returns the original receipt and a later send with changed text fails", async () => {
  const { firstKey, secondKey } = await readingDesk();
  await db.batch([shownPage(1), shownPage(2, { document: 1 })]);
  const a = await firstSend(firstKey, ["One", "Two"]);
  const job = await offered(secondKey, 1, 1, 2);
  const body = submission(job, ["First", "Second"]);
  const { bindings, gets } = countedGets();
  const sent = await reply(secondKey, "send", body, 200, "received", bindings);
  expect(sent.receipts).toEqual([1, 2].map(n => ({ page: pageId(n), receipt: expect.any(Number) })));
  const retry = await reply(secondKey, "send", body, 200, "received", bindings);
  expect(retry).toEqual(sent);
  body.pages[0].text = "Revised";
  expect((await reply(secondKey, "send", body, 400, "bad_submission", bindings)).field).toBe("text");
  expect(gets).toEqual([await textObject(a.lease)]);
  for (const { page, receipt } of sent.receipts) {
    expect(await rows("SELECT reading_b FROM units WHERE id = ?", page)).toEqual([{ reading_b: receipt }]);
    expect(await rows("SELECT id FROM events WHERE kind = 'work' AND agent = 'agent-b' AND item = ?", page))
      .toEqual([{ id: receipt }]);
    expect(await rows("SELECT n FROM events WHERE kind = 'items' AND action = 'compared' AND item = ?", page))
      .toEqual([{ n: 1 }]);
    expect(await rows("SELECT id FROM lines WHERE unit = ?", page)).toEqual([{ id: job.lease + ":" + page + ":1" }]);
  }
});

it("Missing first text, a bad digest or a changed scan leaves the second slot empty", async () => {
  const { firstKey } = await readingDesk();
  const bucket = testEnv().SCANS;
  for (const [i, fault] of ["deleted", "digest", "json", "fingerprint", "holder"].entries()) {
    const n = i + 1, page = pageId(n), privateText = "Private first sheet " + n;
    await shownPage(n).run();
    if (fault === "holder") await db.prepare(`UPDATE units SET scan_use = 'holder_link',
      holder_url = 'https://holder.example/sheet', scan_sha256 = NULL WHERE id = ?`).bind(page).run();
    const a = await firstSend(firstKey, [privateText]);
    const object = await textObject(a.lease);
    const original = await (await bucket.get(object))!.text();
    const id = "second-" + n;
    await fooFighter(id, "reader-b", "gpt", "gpt-6.2-astra", "high");
    const bearer = await bearerFor(id);
    const job = await reply(bearer, "ask", {}, 201, "leased");
    expect(job.kind).toBe("second_reading");
    expect(job.pages.map(p => p.page)).toEqual([page]);
    let damaged = "";
    if (fault === "deleted") await bucket.delete(object);
    if (fault === "digest") {
      const text = "Damaged private text";
      damaged = JSON.stringify([{ page, text, sha256: await hash(text) }]); // Internally consistent, but differs from E1.
      await bucket.put(object, damaged);
    }
    if (fault === "json") {
      damaged = "Private bytes outside JSON";
      await bucket.put(object, damaged);
    }
    if (fault === "fingerprint") await db.prepare("UPDATE units SET scan_sha256 = ? WHERE id = ?").bind(fingerprint(99), page).run();
    if (fault === "holder") await db.prepare("UPDATE units SET holder_url = NULL WHERE id = ?").bind(page).run();
    const before = await rows("SELECT id FROM events ORDER BY id");
    const status = i < 3 ? "reading_missing" : "scan_changed";
    const refused = await reply(bearer, "send", submission(job), 409, status);
    expect(refused).toEqual({ version: job.version, status, page });
    for (const secret of [original, privateText, damaged, "Damaged private text"].filter(Boolean)) {
      expect(JSON.stringify(refused)).not.toContain(secret);
    }
    expect(await rows("SELECT reading_b FROM units WHERE id = ?", page)).toEqual([{ reading_b: null }]);
    expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
    expect(await rows("SELECT id FROM lines WHERE unit = ?", page)).toEqual([]);
    expect(await rows("SELECT ended_at, expires_at FROM leases WHERE id = ?", job.lease))
      .toEqual([{ ended_at: null, expires_at: job.expires_at }]);
    if (status === "reading_missing") expect((await bucket.list({ prefix: "attempts/" + job.lease })).objects).toEqual([]);
  }
});

it("Either reader can return a wrong cut and a retired lease cannot send", async () => {
  const { firstKey, secondKey } = await readingDesk();
  await shownPage(1).run();
  const at = now() - hour;
  await readOnce(2, "agent-a", at);
  await readOnce(3, "agent-a", at + 1, 2);
  const firstJob = await reply(firstKey, "ask", {}, 201, "leased");
  expect(firstJob).toMatchObject({ kind: "reading", document: documentId(1) });
  const secondJob = await offered(secondKey, 2, 2, 3);
  const readings = () => rows("SELECT id, reading_a, a_at, reading_b FROM units WHERE file = ? ORDER BY id", file);
  const before = await readings();

  await fooFighter("probe", "reader-b", "gpt", "gpt-6.2-astra", "high");
  const probe = await bearerFor("probe");
  const returned = (lease: string) => rows(`SELECT detail ->> '$.reason' AS reason FROM events
    WHERE kind = 'lease' AND action = 'returned' AND ref = ?`, lease);
  await reply(firstKey, "return", { lease: firstJob.lease, reason: "boundary" }, 200, "returned");
  expect(await returned(firstJob.lease)).toEqual([{ reason: "boundary" }]);
  const recuts = () => rows("SELECT document FROM recuts ORDER BY document");
  expect(await recuts()).toEqual([{ document: documentId(1) }]);
  await reply(probe, "ask", {}, 200, "no_work");

  const source = "west/notes";
  await openCollection(source, "west");
  await shownPage(1, { source, collection: "west" }).run();
  await firstSend(firstKey, ["West sheet"]);

  await db.prepare("INSERT INTO people (id, joined_at, project) VALUES ('project', 0, 1)").run();
  await fooFighter("cutter", "project");
  const cutter = await bearerFor("cutter");
  const cut = await reply(cutter, "ask", {}, 201, "leased");
  expect(cut).toMatchObject({ kind: "cutting", file });
  await reply(cutter, "send", { lease: cut.lease, documents: [{ first: 1, last: 1 }, { first: 2, last: 2 },
    { first: 3, last: 3 }] }, 200, "received");
  await reply(secondKey, "send", submission(secondJob), 410, "lease_expired");
  expect(await returned(secondJob.lease)).toEqual([{ reason: "recut" }]);
  expect((await testEnv().SCANS.list({ prefix: "attempts/" + secondJob.lease })).objects).toEqual([]);
  expect(await rows("SELECT id FROM events WHERE kind = 'lease' AND action = 'submitted' AND ref = ?", secondJob.lease)).toEqual([]);
  expect(await readings()).toEqual(before);

  const other = await reply(secondKey, "ask", { project: "west" }, 201, "leased");
  expect(other).toMatchObject({ kind: "second_reading", document: documentId(1, source) });
  await reply(secondKey, "return", { lease: other.lease, reason: "boundary" }, 200, "returned");
  expect(await returned(other.lease)).toEqual([{ reason: "boundary" }]);
  expect(await recuts()).toEqual([{ document: documentId(1, source) }]);
  await reply(probe, "ask", { project: "west" }, 200, "no_work");
});

it("A model's refusal shuts a first read to the reader's family", async () => {
  await openCollection();
  await shownPage(1).run();
  await shownPage(2, { opened: 1 }).run();
  for (const [agent, owner, family, model] of [["claude-1", "owner-1", "claude", "claude-opus-5-5"],
    ["claude-2", "owner-2", "claude", "claude-sonnet-5-5"], ["gpt", "owner-3", "gpt", "gpt-6.2-astra"]]) {
    await crashTestDummy(owner);
    await fooFighter(agent, owner, family, model, "high");
  }
  const refused = await reply(await bearerFor("claude-1"), "ask", {}, 201, "leased");
  expect(refused).toMatchObject({ kind: "reading", document: documentId(1) });
  await reply(await bearerFor("claude-1"), "return", { lease: refused.lease, reason: "model_refused" }, 200, "returned");
  expect(await rows(`SELECT family, detail ->> '$.reason' AS reason FROM events
    WHERE kind = 'lease' AND action = 'returned' AND ref = ?`, refused.lease)).toEqual([{ family: "claude", reason: "model_refused" }]);
  const bindings = testEnv();
  const batch = vi.spyOn(bindings.DB, "batch");
  let taken: D1PreparedStatement[];
  try {
    expect(await reply(await bearerFor("claude-2"), "ask", {}, 201, "leased", bindings)).toMatchObject({ kind: "reading", document: documentId(2) });
    taken = batch.mock.calls[0][0];
  } finally {
    batch.mockRestore();
  }
  // A stale choice of the refused document fails the taken guard for another agent of the family.
  await crashTestDummy("owner-4");
  await fooFighter("claude-3", "owner-4", "claude", "claude-opus-5-5", "high");
  await expect(write(db, "lease", "stale:taken", [taken[0].bind("claude-3", "archive", documentId(1), "stale", null),
    taken[1].bind("stale:taken")])).rejects.toThrow(/NOT NULL constraint failed: events\.idem_key/);
  expect(await rows("SELECT id FROM events WHERE ref = 'stale'")).toEqual([]);
  expect(await rows("SELECT id FROM leases WHERE id = 'stale'")).toEqual([]);
  expect(await reply(await bearerFor("gpt"), "ask", {}, 201, "leased")).toMatchObject({ kind: "reading", document: documentId(1) });
});

it("A model's refusal shuts a second read to the reader's family", async () => {
  await openCollection();
  for (const [agent, owner, family, model] of [["gpt", "owner-1", "gpt", "gpt-6.2-astra"],
    ["claude-1", "owner-2", "claude", "claude-opus-5-5"], ["claude-2", "owner-3", "claude", "claude-opus-5-5"],
    ["gemini", "owner-4", "gemini", "gemini"]]) {
    await crashTestDummy(owner);
    await fooFighter(agent, owner, family, model, "high");
  }
  await readOnce(1, "gpt", now() - 25 * hour);
  const claude = await bearerFor("claude-1");
  const job = await offered(claude, 1, 1);
  await reply(claude, "return", { lease: job.lease, reason: "model_refused" }, 200, "returned");
  // A stale choice of the refused document fails the taken guard for another agent of the family.
  await expect(write(db, "lease", "stale:taken", secondTaken(db, "claude-2", "archive", documentId(1), "stale", now(), [])))
    .rejects.toThrow(/NOT NULL constraint failed: events\.idem_key/);
  expect(await rows("SELECT id FROM leases WHERE id = 'stale'")).toEqual([]);
  await reply(await bearerFor("claude-2"), "ask", {}, 200, "no_work");
  await offered(await bearerFor("gemini"), 1, 1);
});

it("model_refused is refused on other job kinds", async () => {
  await openCollection();
  await crashTestDummy("owner");
  await fooFighter("third", "owner");
  await db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
    VALUES ('third-lease', 'third', 'archive', ?, ?, ?, 'third_reading')`).bind(documentId(1), now(), now() + 1200).run();
  const before = await rows("SELECT id FROM events ORDER BY id");
  expect((await reply(await bearerFor("third"), "return", { lease: "third-lease", reason: "model_refused" }, 400, "bad_submission")).field)
    .toBe("reason");
  expect(await rows("SELECT ended_at FROM leases WHERE id = 'third-lease'")).toEqual([{ ended_at: null }]);
  expect(await rows("SELECT id FROM events ORDER BY id")).toEqual(before);
});

it("A collection over its limit refuses new first reads and resumes at the limit", async () => {
  await waiting(["line"]);
  await db.prepare(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
    INSERT INTO lines (id, unit, collection, status, opened_at, third)
    SELECT 'more-' || i, l.unit, l.collection, 'open', l.opened_at, l.third FROM n JOIN lines l`).bind(firstReadLimit).run();
  await page("held");
  await db.exec("UPDATE units SET text_use = 'held' WHERE id = 'held'");
  // A person line on a held page: counted, it would keep the collection over the limit after the decision below.
  await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at, third)
    VALUES ('held-line', 'held', 'archive', 'open', 0, (SELECT max(third) FROM lines))`).run();
  await openCollection();
  await shownPage(1).run();
  await readOnce(2, "agent-a", now() - hour);
  const source = "west/notes";
  await openCollection(source, "west");
  await shownPage(1, { source, collection: "west", opened: 1 }).run();
  await crashTestDummy("third");
  await fooFighter("third-agent", "third");

  const secondJob = await reply(await bearerFor("agent-b"), "ask", { project: "archive" }, 201, "leased");
  expect(secondJob).toMatchObject({ kind: "second_reading", document: documentId(2) });
  const bindings = testEnv();
  const batch = vi.spyOn(bindings.DB, "batch");
  let taken: D1PreparedStatement;
  try {
    const other = await reply(await bearerFor("agent-a"), "ask", {}, 201, "leased", bindings);
    expect(other).toMatchObject({ kind: "reading", project: "west", document: documentId(1, source) });
    taken = batch.mock.calls[0][0][0];
  } finally {
    batch.mockRestore();
  }
  // Bypass queue choice and bind the same first-read event statement to the ready archive document.
  const claim = taken.bind("third-agent", "archive", documentId(1), "over-limit", null);
  await expect(claim.run()).rejects.toThrow(/NOT NULL constraint failed: events\.idem_key/);
  expect(await rows(`SELECT id FROM events WHERE kind = 'lease' AND action = 'taken' AND collection = 'archive'
    AND coalesce(detail ->> '$.kind', 'reading') = 'reading'`)).toEqual([]);

  await decide("a2:1", "close-one", "third");
  const resumed = await reply(await bearerFor("third-agent"), "ask", { project: "archive" }, 201, "leased");
  expect(resumed).toMatchObject({ kind: "reading", project: "archive", document: documentId(1) });
});

it("Lines waiting for a third reading do not slow first reads", async () => {
  await waiting(Array(175).fill("line"), { third: false });
  await openCollection();
  await shownPage(1).run();
  await crashTestDummy("fourth");
  await fooFighter("plain-agent", "fourth", "grok", "grok-5");
  expect(await reply(await bearerFor("plain-agent"), "ask", { project: "archive" }, 201, "leased"))
    .toMatchObject({ kind: "reading", project: "archive", document: documentId(1) });
});

it("Minute totals show waiting pages, oldest wait and mean send-to-send time by family, with a gap on read failure", async () => {
  const at = 100000;
  await firstReader();
  await secondReader();
  await first(at - 90000);
  for (const age of [3600, 600]) {
    const unit = "waiting-" + age;
    await page(unit);
    await first(at - age, unit, unit);
  }
  await page("twice");
  const a = await first(at - 1800, "twice", "first-twice");
  await second(a.id, [], at - 600, "twice", "second-twice");
  await publishTotals(db, at);
  const expected = { second_waiting_claude: 3, second_oldest_wait_claude: 90000, second_mean_wait_gpt: 1200,
    second_waiting_gpt: 0, second_oldest_wait_gpt: null, second_waiting_day: 1 };
  expect(await readTotals(db)).toMatchObject({ as_of: at, values: expected });
  await db.exec("DROP TABLE totals");
  expect(await readTotals(db)).toMatchObject({ as_of: null,
    values: Object.fromEntries(Object.keys(expected).map(name => [name, null])) });
});

it("The mean wait is kept between hours", async () => {
  const ten = Date.parse("2026-12-04T10:00:00Z") / 1000;
  await firstReader();
  await secondReader();
  await page("twice");
  const a = await first(ten - 1800, "twice", "first-twice");
  await second(a.id, [], ten - 600, "twice", "second-twice");
  await publishTotals(db, ten);
  expect((await readTotals(db, ["second_mean_wait_gpt"])).values).toEqual({ second_mean_wait_gpt: 1200 });
  await page("later");
  const later = await first(ten + 10, "later", "first-later");
  await second(later.id, [], ten + 610, "later", "second-later");
  await publishTotals(db, ten + 60);
  expect((await readTotals(db, ["second_mean_wait_gpt"])).values).toEqual({ second_mean_wait_gpt: 1200 });
  await publishTotals(db, ten + 3600);
  expect((await readTotals(db, ["second_mean_wait_gpt"])).values).toEqual({ second_mean_wait_gpt: 900 });
});

it("The second-read choice, the throttle and lines per document use indexes", async () => {
  const at = now();
  const families = ["claude", "gemini", "grok", "muse", "other"];
  const ranked = partners("gpt-6.2-astra", "high");
  async function explain(sql: string, ...args: (number | string | null)[]) {
    const plan = await db.prepare("EXPLAIN QUERY PLAN " + sql).bind(...args).all<{ detail: string }>();
    const details = plan.results.map(row => row.detail);
    // SQLite names the table alias in the plan. Include aliases from each query and its correlated subqueries.
    const tables = new Set(["units", "lines", "events"]);
    for (const match of sql.matchAll(/\b(?:FROM|JOIN)\s+(?:units|lines|events)\s+(?:AS\s+)?(\w+)/gi)) tables.add(match[1]);
    expect(details.filter(detail => tables.has(/^SCAN (\w+)/i.exec(detail)?.[1] ?? ""))).toEqual([]);
    return details.join("\n");
  }
  for (const [sql, choices, cutoff, index] of [
    [secondFallbackSql, families, at - 86400, "units_second_family"],
    [secondChoiceSql, ranked, at, "units_second_pair"],
    [secondFallbackSql, families, at, "units_second_family"],
  ] as const) {
    const plan = await explain(sql, at, null, "astra", "volunteer", "gpt", JSON.stringify(choices), cutoff);
    expect(plan).toMatch(new RegExp(`\\bSEARCH\\b.*\\b${index}\\b.*\\ba_at<`, "i"));
  }
  // A named document's owner-and-family check runs once, not once per candidate page.
  for (const [sql, choices] of [[namedFallbackSql, families], [namedSecondSql, ranked]] as const) {
    const plan = await explain(sql, at, null, "astra", "volunteer", "gpt", JSON.stringify(choices), at, documentId(1));
    expect(plan).toMatch(/(^|\n)SCALAR SUBQUERY \d+\nSEARCH g USING INDEX units_document/);
    expect(plan).not.toMatch(/CORRELATED SCALAR SUBQUERY \d+\nSEARCH g\b/);
  }
  const document = await explain(`SELECT count(*) FROM units u CROSS JOIN lines l
    WHERE u.document = ? AND l.unit = u.id AND l.status = 'open'`, documentId(1));
  expect(document).toMatch(/\bSEARCH\b.*\bunits_document\b/i);
  expect(document).toMatch(/\bSEARCH\b.*\blines_unit_status\b/i);
  expect(await explain(queueChoiceSql, at, null, "astra")).toMatch(/\bSEARCH\b.*\blines_people_collection\b/i);
});

it("A neither decision opens a replacement and keeps the passage waiting", async () => {
  await page();
  await crashTestDummy("reader-a");
  await fooFighter("agent-a", "reader-a", "claude", "claude-opus-5-5", "medium");
  await secondReader();
  const a = await first(100);
  expect(await rows("SELECT a_pair FROM units WHERE id = 'p1'"))
    .toEqual([{ a_pair: JSON.stringify(["claude-opus-5-5", "medium"]) }]);
  const item: Item = { a_start: 3, a_end: 8, b_start: 5, b_end: 9 };
  const { statements } = readingStatements(db, {
    page: "p1", attempt: "a2", agent: "agent-b", at: 145, result: "passed_checks",
    comparison: { reading: a.id, items: [item] },
  });
  await db.batch(statements);
  const [b] = await rows("SELECT id, detail FROM events WHERE kind = 'work' AND action = 'reading' AND idem_key = 'attempt:a2'");
  expect(JSON.parse(String(b.detail))).toEqual({ result: "passed_checks", effort: "high" });
  const [e4] = await rows(`SELECT id, n, detail FROM events
    WHERE kind = 'items' AND action = 'compared' AND idem_key = 'comparison:p1:a2'`);
  expect(e4.n).toBe(1);
  expect(current.rule).toBe("layout-5");
  expect(JSON.parse(String(e4.detail))).toEqual({ rule: current.rule, a: a.id, b: b.id });

  const lines = "SELECT id, status, unit, collection, comparison, a_start, a_end, b_start, b_end FROM lines ORDER BY status";
  const passage = { unit: "p1", collection: "archive", comparison: e4.id, ...item };
  expect(await rows(lines)).toEqual([{ id: "a2:1", status: "open", ...passage }]);
  await crashTestDummy("settler");
  await thirdChecked();
  const decision = await decide("a2:1", "d1", "settler", "neither");
  const [e5] = await rows(`SELECT json_extract(detail, '$.replacement_line') AS replacement FROM events
    WHERE id = ? AND kind = 'decision' AND action = 'line_settled' AND item = 'a2:1'`, decision.id);
  expect(e5.replacement).toEqual(expect.any(String));
  expect(await rows(lines)).toEqual([
    { id: e5.replacement, status: "open", ...passage },
    { id: "a2:1", status: "returned", ...passage },
  ]);
  expect(await rows("SELECT state, settled_at FROM units WHERE id = 'p1'")).toEqual([{ state: "waiting", settled_at: null }]);
  expect(await rows("SELECT id FROM ledger WHERE unit = 'p1' AND work = 'reading'")).toEqual([]);
});

describe("pairs.ts", () => {
  it("Every measured key matches SQLite's json_array", async () => {
    const measured = new Set<string>();
    for (const [a, effortA, b, effortB] of pairs) {
      for (const [model, effort] of [[a, effortA], [b, effortB]]) {
        const tuple = JSON.stringify([model, effort]);
        if (measured.has(tuple)) continue;
        measured.add(tuple);
        expect(family(model)).toBe(model.split("-")[0]);
        const sqlKey = await db.prepare("SELECT json_array(?, ?) AS k").bind(model, effort).first<string>("k");
        expect(key(model, effort)).toBe(sqlKey);
      }
    }
  });

  it("The pinned digest matches the benchmark bytes", async () => {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
    expect(digest).toBe("6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38");
    expect(digest).toBe(hex);
  });

  it("The table contains the 297 cross-family project pairs with their benchmark rates", () => {
    type BenchmarkPair = { a: string; b: string; mean_over_run_pairs: { both_wrong_same: number } };
    const benchmark: { pairs: BenchmarkPair[] } = JSON.parse(raw);
    const expected = [];
    for (const row of benchmark.pairs) {
      const [sourceA, a, effortA] = row.a.split("/");
      const [sourceB, b, effortB] = row.b.split("/");
      if (sourceA !== "project" || sourceB !== "project") continue;
      const familyA = a.split("-")[0];
      const familyB = b.split("-")[0];
      if (familyA !== familyB) expected.push([a, effortA, b, effortB, row.mean_over_run_pairs.both_wrong_same]);
    }
    expect(expected).toHaveLength(297);
    expect(pairs).toHaveLength(expected.length);
    expect(pairs).toEqual(expect.arrayContaining(expected));
  });

  it("Astra high's partners start with both tied Opus keys in key order", () => {
    expect(partners("gpt-6.2-astra", "high").slice(0, 2)).toEqual([
      { k: key("claude-opus-5-5", "high"), r: 0.0081 },
      { k: key("claude-opus-5-5", "medium"), r: 0.0081 },
    ]);
  });

  it("Unmeasured efforts and unknown models have no partners", () => {
    for (const effort of ["default", "xhigh", "max"]) expect(partners("gpt-6.2-astra", effort)).toEqual([]);
    expect(family("unknown-model")).toBe("other");
    expect(partners("unknown-model", "high")).toEqual([]);
  });

  it("Project winners include each tied key once and exclude higher rates", () => {
    const opusHigh = { model: "claude-opus-5-5", effort: "high" };
    const opusMedium = { model: "claude-opus-5-5", effort: "medium" };
    const astraHigh = { model: "gpt-6.2-astra", effort: "high" };
    const aKey = key(astraHigh.model, astraHigh.effort);
    const high = key(opusHigh.model, opusHigh.effort);
    const medium = key(opusMedium.model, opusMedium.effort);
    expect(projectWinners(aKey, [opusMedium, opusHigh, opusHigh, astraHigh]).sort()).toEqual([high, medium]);
    expect(projectWinners(key("grok", "high"), [opusHigh, astraHigh])).toEqual([aKey]);
    expect(projectWinners(aKey, [astraHigh, { model: opusHigh.model, effort: null }])).toEqual([]);
  });
});

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const bytes = (s: string) => encoder.encode(s).length;
const item = (a_start: number, a_end: number, b_start: number, b_end: number): Item =>
  ({ a_start, a_end, b_start, b_end });
// For an unmatched word or a group spanning the entire page, both spans cover all raw bytes.
const whole = (a: string, b: string) => item(0, bytes(a), 0, bytes(b));
type Side = Extract<Choice, { side: string }>["side"];

// Expected offsets and literal slices are independent of the comparison code.
type ExpectedSpan = [number, number, number, number, string, string];
type PageCase = { a: string; b: string; spans?: ExpectedSpan[]; choose?: Side; agreed?: string; fromB?: number };

async function sendPairs(pages: PageCase[], desk?: Awaited<ReturnType<typeof readingDesk>>, start = 1) {
  const { firstKey, secondKey } = desk ?? await readingDesk();
  const numbers = pages.map((_, i) => start + i);
  await db.batch(numbers.map(n => shownPage(n, { document: start })));
  const first = await firstSend(firstKey, pages.map(p => p.a));
  const job = await offered(secondKey, start, ...numbers);
  const body = submission(job, pages.map(p => p.b));
  const sent = await reply(secondKey, "send", body, 200, "received");

  type Stored = { page: string; text: string; sha256: string };
  const stored: Stored[][] = [];
  for (const lease of [first.lease, job.lease]) {
    const object = await testEnv().SCANS.get(await textObject(lease));
    expect(object).not.toBeNull();
    stored.push(await object!.json<Stored[]>());
  }
  const readings = [];
  for (const [i, example] of pages.entries()) {
    const page = pageId(numbers[i]);
    const a = first.receipts.find(r => r.page === page)!.receipt;
    const b = sent.receipts.find(r => r.page === page)!.receipt;
    const expected = example.spans ?? [];
    const [rawA, rawB] = stored.map(entries => entries.find(entry => entry.page === page)!);
    for (const [entry, text] of [[rawA, example.a], [rawB, example.b]] as const) {
      expect(entry).toEqual({ page, text, sha256: await hash(text) });
    }

    const unit = await rows("SELECT state, settled_at, reading_a, reading_b FROM units WHERE id = ?", page);
    expect(unit).toEqual([{ state: expected.length ? "waiting" : "read_twice",
      settled_at: expected.length ? null : expect.any(Number), reading_a: a, reading_b: b }]);
    const events = await rows("SELECT id, n, detail FROM events WHERE kind = 'items' AND action = 'compared' AND item = ?", page);
    expect(events).toHaveLength(1);
    const [e4] = events;
    expect(e4.n).toBe(expected.length);
    expect(JSON.parse(String(e4.detail))).toEqual({ rule: "layout-5", a, b });
    const { results: lines } = await db.prepare(`SELECT id, status, comparison, a_start, a_end, b_start, b_end
      FROM lines WHERE unit = ? ORDER BY id`).bind(page).all<Item & { id: string; status: string; comparison: number }>();
    expect(lines).toHaveLength(expected.length);
    for (const [j, [as, ae, bs, be, left, right]] of expected.entries()) {
      const line = lines[j];
      expect(line).toEqual({ id: job.lease + ":" + page + ":" + (j + 1), status: "open", comparison: e4.id,
        ...item(as, ae, bs, be) });
      expect(decoder.decode(encoder.encode(rawA.text).slice(line.a_start, line.a_end))).toBe(left);
      expect(decoder.decode(encoder.encode(rawB.text).slice(line.b_start, line.b_end))).toBe(right);
    }
    // D-7 only persists open spans. Recompute automatic B choices from the two stored originals.
    const { fromB } = layout5.compare(rawA.text, rawB.text);
    expect(fromB).toHaveLength(example.fromB ?? 0);
    expect(agreedText(rawA.text, rawB.text, [
      ...lines.map((span): Choice => ({ span, side: example.choose ?? "A" })),
      ...fromB.map((span): Choice => ({ span, side: "B" })),
    ])).toBe(example.agreed ?? normalize(example.a));
    readings.push({ page, a, b, lines });
  }
  return { readings, secondKey, body, sent };
}

const card = "RECORD CARD\n1. DATE: 14 May 1952";
const blankCard = "RECORD CARD\n\n1. DATE: 14 May 1952";
const hyphenated = "ALICANTE Y TENE-\nMOS UNA LUZ";

const comparisons: { title: string; pages: PageCase[] }[] = [
  {
    title: "Accents, order, numbers, marks and a split word leave open lines while case and punctuation settle",
    pages: [{
      a: "Entry café end\nOrder red blue here\nTime 1952 today\nMark [illegible] here\nPilot saw air\ncraft at North base\nClear, sky above",
      b: "Entry cafe end\nOrder blue red here\nTime 1953 today\nMark light here\nPilot saw aircraft at\nnorth base\nClear sky above",
      spans: [
        [5, 12, 5, 11, " café ", " cafe "], [21, 31, 20, 30, " red blue ", " blue red "],
        [40, 46, 39, 45, " 1952 ", " 1953 "], [56, 69, 55, 62, " [illegible] ", " light "],
        [83, 94, 76, 86, " air\ncraft ", " aircraft "],
      ],
    }],
  }, {
    title: "An insertion found only in B and repeated words keep both exact spans",
    pages: [{
      a: "the the report\nÍNDICE geral\nnorth field.", b: "the report\nnorth feild.\n[signature]",
      spans: [[3, 8, 3, 4, " the ", " "], [15, 29, 11, 11, "ÍNDICE geral\n", ""],
        [34, 41, 16, 35, " field.", " feild.\n[signature]"]],
      choose: "B", agreed: "the report\nnorth feild.\n[signature]",
    }],
  }, {
    title: "Differences only in punctuation or case settle with the first reading's text",
    pages: [{ a: 'REPORT no. XII\nObject seen, "bright" light at U.S.A. base',
      b: "Report No XII\nobject seen “bright” light. at USA base." }],
  }, {
    title: "A checkbox difference goes to a person",
    pages: [{ a: "Yes ☐ No ☒\nApproved (x)", b: "☐ Yes ☑ No\nApproved ( x )",
      spans: [[0, 14, 0, 14, "Yes ☐ No ☒", "☐ Yes ☑ No"], [23, 27, 23, 29, " (x)", " ( x )"]] }],
  }, {
    title: "A difference in or about a mark goes to a person",
    pages: [{ a: "[stamp: Received.]\nMisc. [?Sighting?]\nseen over [illegible] field",
      b: "[stamp: RECEIVED]\nMisc. [?sighting?]\nseen over field",
      spans: [[7, 18, 7, 17, " Received.]", " RECEIVED]"], [24, 37, 23, 36, " [?Sighting?]", " [?sighting?]"],
        [47, 60, 46, 47, " [illegible] ", " "]] }],
  }, {
    title: "A difference after a mark inside a mark goes to a person",
    pages: [{ a: "[stamp: [illegible] File COPY]\n[handwritten: [?Smith?] noted, filed]\nsee note] Received here",
      b: "[stamp: [illegible] file COPY]\n[handwritten: [?Smith?] noted filed]\nsee note] received here",
      spans: [[19, 25, 19, 25, " File ", " file "], [54, 62, 54, 61, " noted, ", " noted "]] }],
  }, {
    title: "A number that differs only by a separator goes to a person",
    pages: [{ a: "time 21.40 hrs\ndated 31/05/1998\nin 1952.\ncost $25",
      b: "time 21,40 hrs\ndated 31.05.1998\nin 1952\ncost 25",
      spans: [[4, 11, 4, 11, " 21.40 ", " 21,40 "], [20, 31, 20, 31, " 31/05/1998", " 31.05.1998"],
        [34, 40, 34, 39, " 1952.", " 1952"], [45, 49, 44, 47, " $25", " 25"]] }],
  }, {
    title: "An apostrophe or hyphen inside a word goes to a person",
    pages: [{ a: "Officer O'Brien\na well-known light\n\"Light\" seen.", b: "Officer OBrien\na wellknown light\nlight seen",
      spans: [[7, 15, 7, 14, " O'Brien", " OBrien"], [17, 29, 16, 27, " well-known ", " wellknown "]] }],
  }, {
    title: "A blank line on one side only settles with the first reading's lines",
    pages: [{ a: card, b: blankCard }, { a: blankCard, b: card }],
  }, {
    title: "Lines joined or split with the same words settle with the first reading's lines",
    pages: [{ a: "FROM (Agency): Intelligence Office\n61st Troop Carrier Group\n[stamp: DOWNGRADED AT 3 YEAR INTERVALS; DECLASSIFIED AFTER 12 YEARS]",
      b: "FROM (Agency): Intelligence Office 61st Troop Carrier Group\n[stamp: DOWNGRADED AT 3 YEAR INTERVALS;\nDECLASSIFIED AFTER 12 YEARS]" }],
  }, {
    title: "A line break moved past a few words settles with the first reading's lines",
    pages: [{ a: "Telephone No. Extension\nNo. 41 Operator", b: "Telephone No.\nExtension No. 41 Operator" }],
  }, {
    title: "A word hyphenated across a line end on one side keeps the hyphenated side",
    pages: ["ALICANTE Y TENEMOS UNA LUZ", "ALICANTE Y TENE- MOS UNA LUZ"].map(a =>
      ({ a, b: hyphenated, fromB: 1, agreed: hyphenated })),
  }, {
    title: "Lines in a different order go to a person",
    pages: [{ a: "DOD DIR 5200.10\n0 INCLS.", b: "0 INCLS.\nDOD DIR 5200.10",
      spans: [[0, 0, 0, 9, "", "0 INCLS.\n"], [15, 24, 24, 24, "\n0 INCLS.", ""]] }],
  }, {
    title: "A word split at a line end without a hyphen goes to a person",
    pages: [{ a: "SE HAN PA\nRADO MUY POCO\nIN THE SKY\nType: SUSPICIOUS", b: "SE HAN PARADO MUY POCO\nIN THE SKYType: SUSPICIOUS",
      spans: [[6, 15, 6, 14, " PA\nRADO ", " PARADO "], [30, 41, 29, 39, " SKY\nType: ", " SKYType: "]] }],
  }, {
    title: "A layout difference that comes with a different word goes to a person",
    pages: [{ a: "Intelligence Office\n61st Troop", b: "Intelligence Officer 61st Troop",
      spans: [[12, 20, 12, 21, " Office\n", " Officer "]] }],
  }, {
    title: "A doubt mark on text both readings agree on settles to the marked side",
    pages: [{ a: "I am here\n24 333487.\nfiled 2[?1?] May", b: "I [?am?] here\n24 [?333487?].\nfiled [?21?] May",
      fromB: 3, agreed: "I [?am?] here\n24 [?333487?].\nfiled [?21?] May" }],
  }, {
    title: "Neither the doubt test nor the glyph fold settles a different letter, digit or case, or doubts that only overlap",
    pages: [{ a: "[?Smith?] signed\nform 24 [?333487?]\n[?Sighting?] seen\n[?Smi?]th wrote\nArnold’s – 1952",
      b: "Smyth signed\nform 24 333489\nsighting seen\nSm[?ith?] wrote\nArnald's - 1953",
      spans: [[0, 10, 0, 6, "[?Smith?] ", "Smyth "], [24, 35, 20, 27, " [?333487?]", " 333489"],
        [36, 49, 28, 37, "[?Sighting?] ", "sighting "], [54, 64, 42, 52, "[?Smi?]th ", "Sm[?ith?] "],
        [70, 89, 58, 73, "Arnold’s – 1952", "Arnald's - 1953"]] }],
  }, {
    title: "A capitals-only difference inside a mark settles to the capitals",
    pages: [{ a: "[handwritten: received JUN. 1952]\n[stamp: dark band.]", b: "[handwritten: received Jun. 1952]\n[stamp: DARK BAND.]",
      fromB: 1, agreed: "[handwritten: received JUN. 1952]\n[stamp: DARK BAND.]" }],
  }, {
    title: "A mixed-case difference inside a mark stays open",
    pages: [{ a: "[handwritten: Ref.]\n[handwritten: seen.]\n[stamp: Copy here]\n[handwritten: [?Lima?] 3 May [?1952?]]",
      b: "[handwritten: ref.]\n[handwritten: Seen.]\n[stamp: copy here]\n[handwritten: [?lima?] 3 May 1952]",
      spans: [[13, 19, 13, 19, " Ref.]", " ref.]"], [33, 40, 33, 40, " seen.]", " Seen.]"], [48, 54, 48, 54, " Copy ", " copy "],
        [73, 98, 73, 94, " [?Lima?] 3 May [?1952?]]", " [?lima?] 3 May 1952]"]] }],
  }, {
    title: "Spacing next to a mark settles to the side with the space",
    pages: [{ a: "due to darkness. ([redacted])\nsent by A[redacted] to\nseen at [?night?]",
      b: "due to darkness. ( [redacted])\nsent by A [redacted] to\nseen at[?night?]",
      fromB: 2, agreed: "due to darkness. ( [redacted])\nsent by A [redacted] to\nseen at [?night?]" }],
  }, {
    title: "Different characters next to a mark never settle by spacing",
    pages: [{ a: "seen at 9 [redacted]\nthe dogs [x] ran\na [redacted] b", b: "seen at 8[redacted]\nthe dog s[x] ran\na [illegible] b",
      spans: [[7, 20, 7, 19, " 9 [redacted]", " 8[redacted]"], [24, 34, 23, 33, " dogs [x] ", " dog s[x] "],
        [39, 51, 38, 51, " [redacted] ", " [illegible] "]] }],
  }, {
    title: "Quote, dash, bullet and arrow differences settle with the first reading's text",
    pages: [{ a: "Arnold’s report — 3 lights\n• Item one\nA -> B\n[handwritten: – only of lights]",
      b: "Arnold's report - 3 lights\n· Item one\nA → B\n[handwritten: - only of lights]" }],
  }, {
    title: "⊕, ◑ and other symbols never fold",
    pages: [{ a: "Mark ⊕ here\nPhase ◑ seen\nStar ★ one", b: "Mark ● here\nPhase ● seen\nStar * one",
      spans: [[4, 9, 4, 9, " ⊕ ", " ● "], [19, 24, 19, 24, " ◑ ", " ● "], [33, 38, 33, 36, " ★ ", " * "]] }],
  }, {
    title: "The work bound is 4,000,000",
    pages: [500, 700].map(capitals => {
      const a = Array(1500).fill("a").join(" "), b = [...Array(capitals).fill("A"), ...Array(1500 - capitals).fill("a")].join(" ");
      return capitals === 500 ? { a, b } : { a, b, spans: [[0, bytes(a), 0, bytes(b), a, b] as ExpectedSpan] };
    }),
  },
];

for (const { title, pages } of comparisons) {
  it(title, async () => { await sendPairs(pages); });
}

function readingCredits(page: string) {
  return rows("SELECT person, source, points FROM ledger WHERE work = 'reading' AND unit = ? ORDER BY person", page);
}

it("A spacing-only page settles and pays each eligible reader once", async () => {
  const desk = await readingDesk();
  const pair = { a: " Field   notes \n bright\tsky ", b: "Field\tnotes\nbright  sky\n" };
  const { readings: [first], secondKey, body, sent } = await sendPairs([pair], desk);
  const both = [{ person: "reader-a", source: first.a, points: 10 }, { person: "reader-b", source: first.b, points: 10 }];
  expect(await readingCredits(first.page)).toEqual(both);
  expect(await reply(secondKey, "send", body, 200, "received")).toEqual(sent);
  expect(await readingCredits(first.page)).toEqual(both);

  await db.prepare("UPDATE people SET project = 1 WHERE id = 'reader-a'").run();
  const { readings: [next] } = await sendPairs([pair], desk, 2);
  expect(await readingCredits(next.page)).toEqual([{ person: "reader-b", source: next.b, points: 10 }]);
});

it("A waiting page counts as read twice and pays only after its last open line closes", async () => {
  const { readings: [reading] } = await sendPairs([{ a: "red\neast", b: "blue\nwest",
    spans: [[0, 3, 0, 4, "red", "blue"], [4, 8, 5, 9, "east", "west"]] }]);
  await crashTestDummy("settler");
  await thirdChecked(reading.page);
  const at = now();
  for (const [i, line] of reading.lines.entries()) {
    const tick = at + 60 * i;
    const ctx = createExecutionContext();
    worker.scheduled(createScheduledController({ cron: "* * * * *", scheduledTime: tick * 1000 }),
      { ...testEnv(), GITHUB_APP_KEY: "" }, ctx);
    await waitOnExecutionContext(ctx);
    expect(await readTotals(db, ["pages_read_twice", "lines_waiting"])).toEqual({
      as_of: tick, values: { pages_read_twice: 1, lines_waiting: 2 - i },
    });
    expect(await readingCredits(reading.page)).toEqual([]);
    await decide(line.id, "decision-" + i, "settler");
  }
  expect(await rows("SELECT state, settled_at FROM units WHERE id = ?", reading.page))
    .toEqual([{ state: "read_twice", settled_at: expect.any(Number) }]);
  expect(await readingCredits(reading.page)).toEqual([
    { person: "reader-a", source: reading.a, points: 10 }, { person: "reader-b", source: reading.b, points: 10 },
  ]);
});

describe("compare", () => {
  function agreed(a: string, b: string, choices: Side[]) {
    const { open, fromB }: { open: Item[]; fromB: Item[] } = compare(a, b);
    expect(choices).toHaveLength(open.length);
    return agreedText(a, b, [
      ...open.map((span, i) => ({ span, side: choices[i] })),
      ...fromB.map((span): Choice => ({ span, side: "B" })),
    ]);
  }

  function checkItem(a: string, b: string, span: Item, decision: Side | "open") {
    expect(align(a, b), JSON.stringify([a, b])).toEqual([span]);
    expect(compare(a, b), JSON.stringify([a, b])).toEqual({
      open: decision === "open" ? [span] : [], fromB: decision === "B" ? [span] : [],
    });
  }

  it("Token offsets count UTF-8 bytes and break tokens end their original lines", () => {
    // Leading CRLF takes two bytes. É takes two, the emoji four and CRLF two.
    const raw = "\r\n É\t😀 \r\n \t\rZ\nQ\n";
    expect(tokens(raw)).toEqual([
      { text: "É", start: 3, end: 5, line: 2, brk: false },
      { text: "😀", start: 6, end: 10, line: 2, brk: false },
      { text: "\r\n", start: 11, end: 13, line: 2, brk: true },
      { text: "\r", start: 15, end: 16, line: 3, brk: true },
      { text: "Z", start: 16, end: 17, line: 4, brk: false },
      { text: "\n", start: 17, end: 18, line: 4, brk: true },
      { text: "Q", start: 18, end: 19, line: 5, brk: false },
    ]);
    const normalized = "É 😀\n\nZ\nQ";
    expect(normalize(raw)).toBe(normalized);
    expect(align(raw, normalized)).toEqual([]);
    expect(tokens(" \r\n\t")).toEqual([]);
    expect(normalize(" \r\n\t")).toBe("");
    expect(normalize(" \u00a0a\t b\u00a0 ")).toBe("\u00a0a b\u00a0");
  });

  it("The worked page settles the break and hrs and opens only the final line", () => {
    const a = "REPORT  NO. 12\nDate: 3 March 1952 \nObject seen at 21.40 hrs\nover the  north field.";
    const b = "REPORT NO. 12\nDate: 3 March\n1952\nObject seen at 21.40 hrs.\nover the north feild.\n[signature]";
    expect([bytes(a), bytes(b)]).toEqual([82, 92]);
    const final = item(75, 82, 73, 92);
    expect(align(a, b)).toEqual([item(28, 29, 27, 28), item(55, 59, 53, 58), final]);
    expect(compare(a, b)).toEqual({ open: [final], fromB: [] });
    expect(agreed(a, b, ["B"])).toBe("REPORT NO. 12\nDate: 3 March 1952\nObject seen at 21.40 hrs\nover the north feild.\n[signature]");
  });

  it("Repeated words, an interior insertion and edits at the page start keep their separators", () => {
    for (const [a, b, span, edits] of [
      ["the the report", "the report", item(3, 8, 3, 4), "=-="],
      ["red car", "red fast car", item(3, 4, 3, 9), "=+="],
      ["new start of page", "start of page", item(0, 4, 0, 0), "-==="],
      ["start of page", "new start of page", item(0, 0, 0, 4), "+==="],
    ] as const) {
      expect(script(tokens(a), tokens(b))).toEqual([...edits]);
      checkItem(a, b, span, "open");
      expect(agreed(a, b, ["A"])).toBe(a);
      expect(agreed(a, b, ["B"])).toBe(b);
    }
  });

  it("Adjacent changed lines accept opposite choices across a length-changing UTF-8 edit", () => {
    const a = "the the report\nÍNDICE geral\nnorth field.";
    const b = "the report\nnorth feild.\n[signature]";
    const spans = [item(3, 8, 3, 4), item(15, 29, 11, 11), item(34, 41, 16, 35)];
    expect(align(a, b)).toEqual(spans);
    expect(compare(a, b)).toEqual({ open: spans, fromB: [] });
    expect(agreed(a, b, ["B", "A", "B"])).toBe("the report\nÍNDICE geral\nnorth feild.\n[signature]");
    expect(agreed(a, b, ["A", "B", "A"])).toBe("the the report\nnorth field.");
    expect(agreed(a, b, ["B", "B", "B"])).toBe(b);
  });

  it("A moved break takes A, while a nearby word change stays open", () => {
    const a = "x y\nz w", b = "x y z\nw";
    const moved = item(3, 6, 3, 6);
    expect(script(tokens(a), tokens(b))).toEqual(["=", "=", "-", "=", "+", "="]);
    checkItem(a, b, moved, "A");
    expect(agreedText(a, b, [{ span: moved, side: "A" }])).toBe(a);
    expect(agreedText(a, b, [{ span: moved, side: "B" }])).toBe(b);
    expect(agreed(a, b, [])).toBe(a);

    const c = "o p\nq r s", d = "o\np q r s2";
    const last = item(7, 9, 7, 10);
    expect(align(c, d)).toEqual([item(1, 4, 1, 4), last]);
    expect(compare(c, d)).toEqual({ open: [last], fromB: [] });
    expect(agreed(c, d, ["B"])).toBe("o p\nq r s2");
    checkItem("a b\nc d", "a b c e", item(3, 7, 3, 7), "open");
  });

  const dashes = "-‐‑‒–—―";
  const apostrophes = "'‘’";
  const punctuation = new Set(`.,;:!?¡¿…()"'‘’‚“”„«»‹›${dashes}`);

  it("Each listed punctuation character drops at either word edge and unlisted signs survive", () => {
    for (const p of punctuation) {
      for (const a of [p + "word", "word" + p]) checkItem(a, "word", whole(a, "word"), "A");
    }
    // Every non-P sign named in step 7.2, plus a combining mark, another letter and a digit.
    for (const p of "[]{}/\\%‰°º$€£¥+−×÷=<>±#№§&*_@|¦\u0301字٧") {
      const a = "word" + p;
      checkItem(a, "word", whole(a, "word"), "open");
    }
  });

  it("Case folds one code point at a time and preserves accents and dotted İ", () => {
    for (const [a, b] of [
      ["Field", "field"], ["ÍNDICE", "índice"], ["ΟΣ", "οσ"], ["“bright”", '"bright"'], ["REPORT no.", "Report No"],
    ]) {
      checkItem(a, b, whole(a, b), "A");
    }
    // The initial Í takes two UTF-8 bytes and the other five letters take one each.
    checkItem("ÍNDICE", "INDICE", item(0, 7, 0, 6), "open");
    for (const b of ["i", "i\u0307"]) checkItem("İ", b, whole("İ", b), "open");
    checkItem("İ.", "İ", whole("İ.", "İ"), "A");
  });

  it("Punctuation runs touching digits, changed numbers and word order stay open", () => {
    for (const [a, b] of [
      ["21.40", "21,40"], ["1952.", "1952"], ["-5", "5"], ["5200,10", "520010"],
      ["5200.10", "5200,10"], ["31/05/1998", "31.05.1998"], ["$25", "25"],
      ["a.,٣", "a٣"], ["1952", "1925"], ["12 NO.", "NO. 12"],
    ]) checkItem(a, b, whole(a, b), "open");
  });

  it("Signs beside digits across spaces and tabs keep the item open", () => {
    for (const [a, b, span] of [
      ["5 - 3 = 2", "5 3 = 2", item(1, 4, 1, 2)], ["21 . 40", "21 40", item(2, 5, 2, 3)],
      ["21 : 40", "21 40", item(2, 5, 2, 3)], ["3 , 5", "3 5", item(1, 4, 1, 2)],
      ["- 5", "5", item(0, 2, 0, 0)], ["1950 – 1952", "1950 1952", item(4, 9, 4, 5)],
      ["item ( 1 ) here", "item 1 here", item(4, 11, 4, 7)], ["REPORT no. 12", "Report No 12", item(0, 11, 0, 10)],
      ["word.\t𝟘", "word\t𝟘", item(0, 6, 0, 5)], ["Word+here", "word+here", item(0, 9, 0, 9)],
      ["Price€", "price€", item(0, 8, 0, 8)],
    ] as const) {
      checkItem(a, b, span, "open");
      checkItem(b, a, item(span.b_start, span.b_end, span.a_start, span.a_end), "open");
    }
    checkItem("field.", "field", whole("field.", "field"), "A");
    checkItem("21.40 hrs.", "21.40 hrs", item(5, 10, 5, 9), "A");
    checkItem("21 - 40\nfoo", "21 - 40 foo", item(7, 8, 7, 8), "A");
  });

  it("Excluded spans use raw UTF-8 offsets and same-line neighbours", () => {
    for (const [prefix, span, suffix] of [
      ["é ", "☑", ""], ["", "(\t X  )", ""], ["", "]", ""], ["[stamp: ", "word", "]"],
      ["𝟘\t ", "©", ""], ["", ".", "\t٣"], ["", "×", ""], ["", "€", ""],
    ]) expect(excluded(prefix + span + suffix, bytes(prefix), bytes(prefix + span))).toBe(true);
    expect(excluded("3\r.", 2, 3)).toBe(false);
    expect(excluded("[mark]\tfield.\n5", 7, 13)).toBe(false);
  });

  it("The runtime's Unicode tables give the sampled classes and lowercase mappings", () => {
    for (const c of ["0", "٣", "𝟘", "\u{11F50}"]) expect(/\p{Nd}/u.test(c)).toBe(true);
    for (const c of ["²", "½", "Ⅻ"]) expect(/\p{Nd}/u.test(c)).toBe(false);
    for (const c of ["ß", "字", "\u0301", "\u{2EBF0}"]) expect(/[\p{L}\p{M}]/u.test(c)).toBe(true);
    for (const [c, lower] of [["Σ", "σ"], ["ẞ", "ß"], ["\u13A0", "\uAB70"], ["\u{1E900}", "\u{1E922}"]]) {
      expect(c.toLowerCase()).toBe(lower);
    }
    expect([..."İ".toLowerCase()]).toHaveLength(2);
    // D-7 step 9 requires a new rule name if a runtime upgrade changes this mapping.
    expect("\uA7CB".toLowerCase()).toBe("\u0264");
  });

  it("Inner apostrophes and dashes survive while dotted initials and empty folded tokens settle", () => {
    for (const p of apostrophes + dashes) {
      const a = "well" + p + "known";
      checkItem(a, "wellknown", whole(a, "wellknown"), "open");
    }
    for (const [a, b] of [["O'Brien", "OBrien"], ["don't", "dont"], ["e\u0301’-z", "e\u0301z"], ["word,word", "word, word"]]) {
      checkItem(a, b, whole(a, b), "open");
    }
    checkItem("U.S.A.", "USA", whole("U.S.A.", "USA"), "A");
    // The punctuation-only token and spaces lie between the end of "a" and the start of "b".
    checkItem("a … b", "a b", item(1, 6, 1, 2), "A");
  });

  it("Each checkbox glyph and typed stand-in prevents folding the surrounding item", () => {
    for (const box of ["☐", "☑", "☒", "✓", "✔", "✗", "✘", "[]", "[ ]", "[x]", "[X]", "()", "( )", "(x)", "(X)", "( x )", "[ x ]"]) {
      // Two changes on the same line enclose the otherwise shared checkbox.
      const a = "Yes " + box + " No", b = "yes " + box + " no";
      checkItem(a, b, whole(a, b), "open");
    }
    checkItem("Yes x No", "Yes ( x ) No", item(3, 6, 3, 10), "open");
    checkItem("Yes ( x ) No", "Yes x No", item(3, 10, 3, 6), "open");
    // The stand-in occurs on one side only. "Approved" ends at byte 8.
    const a = "Approved (x)", b = "Approved ( x )";
    checkItem(a, b, item(8, bytes(a), 8, bytes(b)), "open");
    checkItem(b, a, item(8, bytes(b), 8, bytes(a)), "open");
    checkItem("Yes ☐ No ☒", "☐ Yes ☑ No", whole("Yes ☐ No ☒", "☐ Yes ☑ No"), "open");
  });

  it("Bracket changes and changes inside an unclosed mark stay open up to the line end", () => {
    checkItem("[illegible]", "north", whole("[illegible]", "north"), "open");
    const a = "[stamp: Received.]", b = "[stamp: RECEIVED]";
    // The shared "[stamp:" ends at byte 7; the following space and changed token extend to EOF.
    checkItem(a, b, item(7, bytes(a), 7, bytes(b)), "open");
    const c = "[stamp: Bright mark\nField", d = "[stamp: bright mark\nfield";
    // Only the space-delimited Bright span is inside the unclosed mark. The LF ends it at byte 20.
    const inside = item(7, 15, 7, 15);
    expect(align(c, d)).toEqual([inside, item(20, 25, 20, 25)]);
    expect(compare(c, d)).toEqual({ open: [inside], fromB: [] });
  });

  it("An extra blank line and joined or split lines keep A in either direction", () => {
    for (const [a, b, span] of [
      ["RECORD CARD\n1. DATE: 14 May 1952", "RECORD CARD\n\n1. DATE: 14 May 1952", item(12, 12, 12, 13)],
      ["Intelligence Office\n61st Troop Carrier Group", "Intelligence Office 61st Troop Carrier Group", item(19, 20, 19, 20)],
    ] as const) {
      checkItem(a, b, span, "A");
      checkItem(b, a, item(span.b_start, span.b_end, span.a_start, span.a_end), "A");
      expect(agreed(a, b, [])).toBe(a);
      expect(agreed(b, a, [])).toBe(b);
    }
  });

  it("Splicing beside a lone CR preserves the chosen number of line breaks", () => {
    for (const [a, b] of [["x\ry", "x\n\ny"], ["x\n\ny", "x\ry"]]) {
      expect(agreed(a, b, [])).toBe(normalize(a));
      for (const side of ["A", "B"] as const) {
        expect(agreedText(a, b, align(a, b).map(span => ({ span, side })))).toBe(normalize(side === "A" ? a : b));
      }
    }
    for (const [a, b] of [["x\ry", "x\n\nnew y"], ["x\n\nnew y", "x\ry"]]) {
      expect(agreed(a, b, ["A"])).toBe(normalize(a));
      expect(agreed(a, b, ["B"])).toBe(normalize(b));
    }
  });

  it("Both TENEMOS and TENE- MOS take the hyphenated side in either direction", () => {
    const b = "Y TENE-\nMOS UNA";
    for (const [a, span] of [
      ["Y TENEMOS UNA", item(1, 10, 1, 12)], ["Y TENE- MOS UNA", item(7, 8, 7, 8)],
    ] as const) {
      checkItem(a, b, span, "B");
      checkItem(b, a, item(span.b_start, span.b_end, span.a_start, span.a_end), "A");
      expect(agreed(a, b, [])).toBe(b);
      expect(agreed(b, a, [])).toBe(b);
    }
  });

  it("Reordered lines, unhyphenated split words and a changed word beside a join stay open", () => {
    const a = "DOD DIR 5200.10\n0 INCLS.", b = "0 INCLS.\nDOD DIR 5200.10";
    // The three DOD words match. B inserts its 8-byte line and LF before DOD;
    // A deletes LF and that line after 5200.10, which ends at byte 15.
    const reordered = [item(0, 0, 0, 9), item(15, 24, 24, 24)];
    expect(align(a, b)).toEqual(reordered);
    expect(compare(a, b)).toEqual({ open: reordered, fromB: [] });
    checkItem("SE HAN PA\nRADO MUY", "SE HAN PARADO MUY", item(6, 15, 6, 14), "open");
    checkItem("Intelligence Office\n61st", "Intelligence Officer 61st", item(12, 20, 12, 21), "open");
    checkItem("SKY\nType", "SKYType", whole("SKY\nType", "SKYType"), "open");
  });

  it("Hyphen breaks on both sides keep differing words and an inner hyphen stays significant", () => {
    const a = "TENE-\nMOS", b = "TE-\nNEMOS";
    // The equal LF splits the edits. The first pair ends before LF and the second starts after it.
    const spans = [item(0, 5, 0, 3), item(6, 9, 4, 9)];
    expect(align(a, b)).toEqual(spans);
    expect(compare(a, b)).toEqual({ open: spans, fromB: [] });
    // A's deleted break joins the next hunk across "bb cc": the span runs from the end of
    // "a-" to "other". Merging only B's "yy-\nz" would match "yyz", but both sides have breaks.
    const c = "a-\nbb cc yyz other", d = "a- bb cc yy-\nz other";
    checkItem(c, d, item(2, 13, 2, 15), "open");
    const broken = "well-\nknown";
    checkItem(broken, "well-known", whole(broken, "well-known"), "open");
    checkItem("wellknown", broken, whole("wellknown", broken), "B");
    checkItem(broken, "wellknown", whole(broken, "wellknown"), "A");
  });

  it("Only the three specified hyphens after a letter make a hyphen break", () => {
    for (const p of "-‐‑") {
      const b = "TENE" + p + "\nMOS";
      checkItem("TENEMOS", b, whole("TENEMOS", b), "B");
    }
    for (const [a, b] of [["TENEMOS", "TENE–\nMOS"], ["1213", "12-\n13"]]) {
      checkItem(a, b, whole(a, b), "open");
    }
    // With the same words, the span is the single byte after "12-". Its break gives B no preference.
    checkItem("12- 13", "12-\n13", item(3, 4, 3, 4), "A");
  });

  it("Layout folds punctuation and case, and compares excluded words exactly as written", () => {
    // The only differing separator follows the A in "[stamp: A" (9 bytes).
    checkItem("[stamp: A\nB]", "[stamp: A B]", item(9, 10, 9, 10), "A");
    // "here" is shared: the span ends after the separator that precedes it.
    checkItem("[?Sighting?]\nhere", "[?sighting?] here", item(0, 13, 0, 13), "open");
    const a = "Field. here", b = "field\nhere";
    checkItem(a, b, item(0, 7, 0, 6), "A");
    // Folded words alone would take A in step 7.3. The break survives that test,
    // so step 7.5 takes B's hyphenated layout. Both spans start at 0 and end before "MOS".
    checkItem("TENE MOS", "TENE-\nMOS", item(0, 5, 0, 6), "B");
    expect(agreed("TENE MOS", "TENE-\nMOS", [])).toBe("TENE-\nMOS");
  });

  it("A B-settled hyphen splice keeps its position between two human choices", () => {
    const a = "é old\nY TENEMOS UNA\nend north", b = "é longer\nY TENE-\nMOS UNA\nend south";
    // The outside spans start after é (two bytes) and "end". The middle span runs from Y to UNA.
    const first = item(2, 6, 2, 9), middle = item(8, 17, 11, 22), last = item(24, 30, 29, 35);
    expect(align(a, b)).toEqual([first, middle, last]);
    expect(compare(a, b)).toEqual({ open: [first, last], fromB: [middle] });
    expect(agreed(a, b, ["B", "A"])).toBe("é longer\nY TENE-\nMOS UNA\nend north");
  });

  type Edit = "=" | "-" | "+";

  // D-7 step 3. Keep V for every d so the traceback repeats the same choice from V[d-1].
  function referenceScript(a: Token[], b: Token[]): Edit[] | null {
    const n = a.length, m = b.length;
    const V: Map<number, number>[] = [];

    function predecessor(d: number, k: number) {
      const down = V[d - 1].get(k + 1);
      const previousRight = V[d - 1].get(k - 1);
      const right = previousRight === undefined ? undefined : previousRight + 1;
      const downFits = down !== undefined && down - k <= m;
      const rightFits = right !== undefined && right <= n;
      if (downFits && (!rightFits || down >= right)) return { x: down, k: k + 1, edit: "+" as const };
      if (rightFits) return { x: right, k: k - 1, edit: "-" as const };
    }

    function traceback(d: number): Edit[] {
      const backwards: Edit[] = [];
      let k = n - m, x = n;
      while (d > 0) {
        const step = predecessor(d, k)!;
        while (x > step.x) {
          backwards.push("=");
          x--;
        }
        backwards.push(step.edit);
        k = step.k;
        d--;
        x = V[d].get(k)!;
      }
      while (x > 0) {
        backwards.push("=");
        x--;
      }
      return backwards.reverse();
    }

    for (let d = 0; ; d++) {
      if (d * (n + m) > 2_000_000) return null;
      V.push(new Map());
      for (let k = -d; k <= d; k += 2) {
        let x = 0;
        if (d > 0) {
          const step = predecessor(d, k);
          if (!step) continue;
          x = step.x;
        }
        let y = x - k;
        while (x < n && y < m && (a[x].brk && b[y].brk ||
          !a[x].brk && !b[y].brk && a[x].text === b[y].text)) {
          x++;
          y++;
        }
        V[d].set(k, x);
        if (x === n && y === m) return traceback(d);
      }
    }
  }

  // Step 7.2, independently of the production tokenizer and folding code.
  function foldWord(word: string) {
    const points = Array.from(word, c => {
      const lower = c.toLowerCase();
      return [...lower].length === 1 ? lower : c;
    });
    let folded = "";
    for (let i = 0; i < points.length;) {
      if (!punctuation.has(points[i])) {
        folded += points[i++];
        continue;
      }
      const start = i;
      while (i < points.length && punctuation.has(points[i])) i++;
      const before = points[start - 1] ?? "", after = points[i] ?? "";
      const run = points.slice(start, i).join("");
      const touchesDigit = /\p{Nd}/u.test(before) || /\p{Nd}/u.test(after);
      const betweenLetters = /[\p{L}\p{M}]/u.test(before) && /[\p{L}\p{M}]/u.test(after);
      if (touchesDigit || (betweenLetters && [...run].some(c => (apostrophes + dashes).includes(c)))) {
        folded += run;
      }
    }
    return folded;
  }

  function joinedWords(raw: string) {
    return raw.split(/[ \t\r\n]+/).map(foldWord).join("");
  }

  function* randomPairs(): Generator<[string, string]> {
    let state = 0x27d4eb2d;
    function pickIndex(size: number) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) % size;
    }
    const words = ["a", "b", "c", "A.", "b,", "21", "40", "-", ".", "(", "x", ")", "☐", "[a]", "O'B"];
    const separators = [" ", "\t", "\n", "\n\n", "\r\n", "\r"];
    function page() {
      const count = pickIndex(10);
      let raw = "";
      for (let i = 0; i < count; i++) {
        if (i) raw += separators[pickIndex(separators.length)];
        raw += words[pickIndex(words.length)];
      }
      return raw;
    }
    for (let i = 0; i < 320; i++) {
      const a = page(), b = page();
      // Shared suffix anchors protect a hyphenation difference on some pairs so the
      // agreed-text property also exercises settlements taking B among unrelated edits.
      if (i % 4 === 0) yield [a + "\nY abc Z", b + "\nY a-\nbc Z"];
      else if (i % 8 === 1) yield [a + "\n21 . 40", b + "\n21 40"];
      else if (i % 8 === 2) yield [a + "\nYes x No", b + "\nYes ( x ) No"];
      else yield [a, b];
    }
  }

  it("Seeded edit scripts match the forward Myers table and its traceback", () => {
    for (const [a, b] of randomPairs()) {
      const left = tokens(a), right = tokens(b);
      expect(script(left, right), JSON.stringify([a, b])).toEqual(referenceScript(left, right));
    }
  });

  it("Choosing either side throughout the seeded alignments restores that normalized page", () => {
    for (const [a, b] of randomPairs()) {
      const spans: Item[] = align(a, b);
      for (const side of ["A", "B"] as const) {
        expect(agreedText(a, b, spans.map(span => ({ span, side }))), JSON.stringify([a, b, side]))
          .toBe(normalize(side === "A" ? a : b));
      }
    }
  });

  it("Every settled seeded item has equal independently folded word lists", () => {
    function passage(raw: string, start: number, end: number) {
      const data = encoder.encode(raw);
      const prefix = decoder.decode(data.subarray(0, start));
      const text = decoder.decode(data.subarray(start, end));
      const suffix = decoder.decode(data.subarray(end));
      const inMark = /\[[^\]\r\n]*$/u.test(prefix) && /^[^\r\n]/.test(text + suffix);
      const literal = inMark || /[☐☑☒✓✔✗✘\[\]\p{Sm}\p{Sc}]|\([ \t]*[xX]?[ \t]*\)/u.test(text) ||
        [...text.matchAll(/[\p{P}\p{S}]/gu)].some(({ 0: sign, index }) =>
          /\p{Nd}[ \t]*$/u.test(prefix + text.slice(0, index)) ||
          /^[ \t]*\p{Nd}/u.test(text.slice(index! + sign.length) + suffix));
      return { text, literal };
    }
    for (const [a, b] of randomPairs()) {
      const { open } = compare(a, b);
      for (const span of align(a, b)) {
        if (open.some(s => s.a_start === span.a_start && s.a_end === span.a_end &&
          s.b_start === span.b_start && s.b_end === span.b_end)) continue;
        const left = passage(a, span.a_start, span.a_end), right = passage(b, span.b_start, span.b_end);
        function words(text: string) {
          const list = text.split(/[ \t\r\n]+/).filter(Boolean);
          return left.literal || right.literal ? list : list.map(foldWord).filter(Boolean);
        }
        if (JSON.stringify(words(left.text)) === JSON.stringify(words(right.text))) continue;
        const join = /(?<=\p{L})[-‐‑][ \t]*(?:\r\n|[\r\n])[ \t]*(?=[^ \t\r\n])/gu;
        expect(words(left.text.replace(join, "")), JSON.stringify([a, b, span]))
          .toEqual(words(right.text.replace(join, "")));
      }
    }
  });

  it("Seeded agreements choosing A on open items preserve A's joined folded words", () => {
    let tookB = false;
    for (const [a, b] of randomPairs()) {
      const { open, fromB }: { open: Item[]; fromB: Item[] } = compare(a, b);
      if (fromB.length) tookB = true;
      expect(joinedWords(agreed(a, b, open.map(() => "A"))), JSON.stringify([a, b])).toBe(joinedWords(a));
    }
    expect(tookB).toBe(true);
  });

  const repeated = (word: string, count: number) => Array<string>(count).fill(word).join(" ");

  it("Disjoint pages cross W between 707 and 708 words per side", () => {
    expect(W).toBe(2_000_000);
    for (const count of [707, 708]) {
      const a = repeated("a", count), b = repeated("b", count);
      const left: Token[] = tokens(a), right: Token[] = tokens(b);
      expect([left.length, right.length]).toEqual([count, count]);
      // No shared token: D = N + M. The one hunk and the one line pair span the same bytes.
      const edits = script(left, right);
      if (count === 707) {
        expect((2 * count) ** 2).toBe(1_999_396);
        expect(edits).toHaveLength(1414);
      } else {
        expect((2 * count) ** 2).toBe(2_005_056);
        expect(edits).toBeNull();
      }
      expect(align(a, b)).toEqual([whole(a, b)]);
    }
  });

  it("A shared first line distinguishes alignment below W from line pairs above W", () => {
    const a = "Same\n" + repeated("a", 706), b = "Same\n" + repeated("b", 706);
    const left: Token[] = tokens(a), right: Token[] = tokens(b);
    // At 708 tokens per side, matching both "Same" and LF costs 1412 edits.
    expect([left.length, right.length]).toEqual([708, 708]);
    expect(1412 * (left.length + right.length)).toBe(1_999_392);
    expect(script(left, right)).toHaveLength(1412 + 2);
    const changed = item(5, bytes(a), 5, bytes(b));
    expect(align(a, b)).toEqual([changed]);

    // Changing one letter leaves LF as the only match. D increases by two at the same token count.
    const above = b.toLowerCase();
    const aboveTokens: Token[] = tokens(above);
    expect(aboveTokens).toHaveLength(708);
    expect(1414 * (left.length + aboveTokens.length)).toBe(2_002_224);
    expect(script(left, aboveTokens)).toBeNull();
    const pairs = [item(0, 4, 0, 4), changed];
    expect(align(a, above)).toEqual(pairs);
    expect(compare(a, above)).toEqual({ open: pairs, fromB: [] });
  });

  it("Fallback opens equal, blank, case-only and layout-only line pairs and joins surplus lines", () => {
    const a = "Same\n\n FIELD. \n" + repeated("a", 708) + "\nlast\nline";
    const b = "Same\n\n field \n" + repeated("b", 708) + "\nlast line";
    // The unmatched padding alone costs at least 1416 edits. Its 708 words and 707 spaces
    // occupy 1415 bytes. Line spans omit edge spaces; the empty line starts after the first LF.
    const spans = [
      item(0, 4, 0, 4), item(5, 5, 5, 5), item(7, 13, 7, 12),
      item(15, 1430, 14, 1429), item(1431, 1440, 1430, 1439),
    ];
    expect(align(a, b)).toEqual(spans);
    expect(compare(a, b)).toEqual({ open: spans, fromB: [] });
    const swapped = spans.map(s => item(s.b_start, s.b_end, s.a_start, s.a_end));
    expect(compare(b, a)).toEqual({ open: swapped, fromB: [] });

    // 1415 unmatched words against no tokens also exceed W. Exclude padding on the nonempty side.
    const one = "\n " + repeated("a", 1415) + "\t\n";
    const alone = item(0, 0, 2, bytes(one) - 2);
    expect(align(" \n", one)).toEqual([alone]);
    expect(compare(" \n", one)).toEqual({ open: [alone], fromB: [] });
  });
});

describe("layout-3", () => {
  const settled = { open: [], fromB: [] };

  it("The fold is for comparison only: spans count raw bytes and the agreed text keeps raw glyphs", () => {
    expect(layout3.compare("-> cat", "→ dog")).toEqual({ open: [item(2, 6, 3, 7)], fromB: [] });
    expect(layout3.compare("RE—\nPORT", "REPORT")).toEqual(settled);
    expect(layout3.agreedText("RE—\nPORT", "REPORT", [])).toBe("RE—\nPORT");
    expect(layout2.compare("RE—\nPORT", "REPORT").open).toHaveLength(1);
  });

  it("Exclusions read the folded text", () => {
    expect(layout3.compare("A⋅", "a•")).toEqual(settled);
    expect(layout3.compare("A➜", "a➜")).toEqual({ open: [item(0, 4, 0, 4)], fromB: [] });
    expect(layout2.compare("A⋅", "a•").open).toHaveLength(1);
    expect(layout2.compare("A➜", "a➜")).toEqual(settled);
  });

  it("A nested doubt lasts until its outer mark closes, and [? must stand in one reading", () => {
    // Only the nested side doubts c, so it covers the other side and keeps that doubt in either order.
    expect(layout3.compare("[?ab?]c", "[?a[?b?]c?]")).toEqual({ open: [], fromB: [item(0, 7, 0, 11)] });
    expect(layout3.compare("[?a[?b?]c?]", "[?ab?]c")).toEqual({ open: [], fromB: [] });
    // Neither reading holds [?; joining them must not make one.
    expect(layout3.compare("x[", "?]x[").open).toHaveLength(1);
  });

  it("Outside the three changes the outcome is layout-2's", () => {
    const glyphs = /[‘’‚‛“”„‟‐‑‒–—―•∙⋅●◦▪‣·⟶➔➝➞➜⇾⟵⟹]|->|<-|=>/;
    const cases = comparisons.flatMap(c => c.pages).filter(({ a, b }) => !/\[\?/.test(a + b) && !glyphs.test(a + b)
      && layout2.script(layout2.tokens(a), layout2.tokens(b)) !== null);
    expect(cases.length).toBeGreaterThan(10);
    for (const { a, b } of cases) expect(layout3.compare(a, b), JSON.stringify([a, b])).toEqual(layout2.compare(a, b));
  });
});

describe("layout-4", () => {
  // Made-up lines in the shape of the measured pairs; the hold-out's own words stay out of Git (invariant 5).
  const settle = (caps: string, other: string) => {
    expect(layout3.compare(caps, other).open, "layout-3 leaves it open").toHaveLength(1);
    const [back] = layout3.compare(other, caps).open;
    expect(layout4.compare(caps, other), JSON.stringify([caps, other])).toEqual({ open: [], fromB: [] });
    expect(layout4.compare(other, caps), JSON.stringify([other, caps])).toEqual({ open: [], fromB: [back] });
    expect(layout4.agreedText(other, caps, [{ span: back, side: "B" }])).toBe(caps);
  };
  const open = (a: string, b: string) => {
    for (const [x, y] of [[a, b], [b, a]]) expect(layout4.compare(x, y), JSON.stringify([x, y])).toEqual(layout3.compare(x, y));
    expect(layout4.compare(a, b).open, JSON.stringify([a, b])).toHaveLength(1);
  };

  it("A capitals-only difference inside a mark settles to the capitals on either reading", () => {
    settle("[stamp: FEB.]", "[stamp: Feb.]");
    settle("[handwritten: NOTED]", "[handwritten: Noted]");
    settle("[handwritten: THE LIGHT TURNED]", "[handwritten: the light turned]");
    settle("[handwritten: A.M. ÉTÉ]", "[handwritten: a.m. été]");
  });

  it("Mixed case, or case that comes with a doubt mark, a letter or punctuation, stays open", () => {
    open("[stamp: Ref.]", "[stamp: ref.]");
    open("[handwritten: Noted]", "[handwritten: noted]");
    open("[handwritten: Noted]", "[handwritten: nOTED]");
    open("[handwritten: [?NOTED?]]", "[handwritten: noted]");
    open("[handwritten: [?NOTED?]]", "[handwritten: [?noted]");
    open("[stamp: FILED]", "[stamp: filled]");
    open("[stamp: FILED]", "[stamp: filed.]");
    open("[stamp: 1952]", "[stamp: 1953]");
  });

  it("The capitals test reaches every excluded item, not only marks", () => {
    settle("[X]", "[x]");
    expect(layout4.compare("JUN. 1952", "Jun. 1952")).toEqual({ open: [], fromB: [] });
    expect(layout3.compare("JUN. 1952", "Jun. 1952").open).toHaveLength(1);
  });

  it("The line-pair fallback settles nothing by capitals", () => {
    const a = Array(1500).fill("[a]").join(" "), b = a.toUpperCase();
    expect(layout4.compare(a, b)).toEqual({ open: [whole(a, b)], fromB: [] });
  });

  it("Outside the capitals test the outcome is layout-3's", () => {
    const words = (s: string) => s.split(/[ \t\r\n]+/).filter(Boolean).join(" ");
    const lower = (s: string) => Array.from(s, p => Array.from(p.toLowerCase()).length === 1 ? p.toLowerCase() : p).join("");
    const capitalsSide = (a: string, b: string) => lower(a) === lower(b)
      && (/\p{L}/u.test(a) && !/\p{Ll}/u.test(a) && /\p{Ll}/u.test(b) ? "A" : /\p{L}/u.test(b) && !/\p{Ll}/u.test(b) && /\p{Ll}/u.test(a) ? "B" : null);
    let same = 0, settled = 0;
    for (const { a, b } of comparisons.flatMap(c => c.pages)) {
      const three = layout3.compare(a, b), four = layout4.compare(a, b);
      const sides = three.open.map(i => capitalsSide(words(decoder.decode(encoder.encode(a).slice(i.a_start, i.a_end))),
        words(decoder.decode(encoder.encode(b).slice(i.b_start, i.b_end)))));
      if (sides.every(side => !side)) {
        expect(four, JSON.stringify([a, b])).toEqual(three);
        same++;
        continue;
      }
      // Every item layout-3 opened and layout-4 settled takes the side with no lowercase letter.
      expect(four.open).toEqual(three.open.filter((_, i) => !sides[i]));
      expect(four.fromB).toEqual([...three.fromB, ...three.open.filter((_, i) => sides[i] === "B")]
        .sort((x, y) => x.a_start - y.a_start));
      settled++;
    }
    expect(same).toBeGreaterThan(10);
    expect(settled).toBe(1);
  });

});

describe("layout-5", () => {
  // C6 measurement for the pinned rule. Check the private replay before changing how new pages handle signs.
  it("Measures lone typed signs against a blank field or an empty table cell", () => {
    for (const sign of ["-", "?", "%", "./.", "+", "0", "[mark: no answer]"]) {
      for (const [blank, filled] of [["F:\nG:", "F: " + sign + "\nG:"], ["X |  | Y", "X | " + sign + " | Y"]]) {
        for (const [a, b] of [[blank, filled], [filled, blank]]) {
          if (sign === "-" || sign === "?") {
            expect(layout5.settledText(a, b, "layout-5", []).text).toBe(layout5.normalize(a));
          } else {
            expect(layout5.compare(a, b).open, sign).toHaveLength(1);
          }
        }
      }
    }
  });

  // Made-up lines; the hold-out's own words stay out of Git (invariant 5).
  it("Spacing next to a mark settles to the side with more spaces, the first reading on a tie", () => {
    for (const [tight, spaced] of [["([redacted])", "( [redacted])"], ["A[redacted]", "A [redacted]"],
      ["at[?night?]", "at [?night?]"], ["[x]Yes", "[x] Yes"], ["sent [redacted]to", "sent [redacted] to"]]) {
      expect(layout4.compare(tight, spaced).open, "layout-4 leaves it open").toHaveLength(1);
      const [back] = layout4.compare(spaced, tight).open;
      expect(layout5.compare(tight, spaced), JSON.stringify([tight, spaced])).toEqual({ open: [], fromB: layout4.compare(tight, spaced).open });
      expect(layout5.compare(spaced, tight), JSON.stringify([spaced, tight])).toEqual({ open: [], fromB: [] });
      expect(layout5.agreedText(spaced, tight, [{ span: back, side: "A" }])).toBe(spaced);
    }
  });

  it("Different characters next to a mark stay open", () => {
    for (const [a, b] of [["9 [redacted]", "8[redacted]"], ["dogs [x] ran", "dog s[x] ran"], ["a [redacted] b", "a [illegible] b"],
      ["([redacted])", "( [redacted]) ."], ["A [redacted]", "A[redacted: B]"]]) {
      for (const [x, y] of [[a, b], [b, a]]) expect(layout5.compare(x, y), JSON.stringify([x, y])).toEqual(layout4.compare(x, y));
      expect(layout5.compare(a, b).open, JSON.stringify([a, b])).toHaveLength(1);
    }
  });

  it("The line-pair fallback settles nothing by mark spacing", () => {
    const a = Array(1500).fill("a[x]").join(" "), b = Array(1500).fill("a [x]").join(" ");
    expect(layout5.compare(a, b)).toEqual({ open: [whole(a, b)], fromB: [] });
  });

  it("Outside the mark-spacing test the outcome is layout-4's", () => {
    const pages = comparisons.flatMap(c => c.pages);
    const changed = pages.filter(({ a, b }) => JSON.stringify(layout5.compare(a, b)) !== JSON.stringify(layout4.compare(a, b)));
    expect(pages.length).toBeGreaterThan(10);
    expect(changed.map(p => p.a)).toEqual(["due to darkness. ([redacted])\nsent by A[redacted] to\nseen at [?night?]"]);
  });

  it("New comparisons use layout-5 and a page compared under layout-4 keeps it", () => {
    expect([current.rule, ruleNamed("layout-5").rule, ruleNamed("layout-4").rule, ruleNamed("layout-3").rule, ruleNamed("layout-2").rule])
      .toEqual(["layout-5", "layout-5", "layout-4", "layout-3", "layout-2"]);
    const a = "due to darkness. ([redacted])", b = "due to darkness. ( [redacted])", { open: [line], fromB } = layout4.compare(a, b);
    expect([line, fromB]).toEqual([item(16, 29, 16, 30), []]);
    const closed = [{ ...line, status: "decided" as const, answer: "b" as const, text: null }];
    expect(settledText(a, b, "layout-4", closed).text).toBe(b);
    expect(() => settledText(a, b, "layout-5", closed)).toThrow("decision matches no open item");
    expect(settledText(a, b, "layout-5", []).text).toBe(b);
  });
});

describe("layout-6", () => {
  const same = (a: string, b: string) => expect(layout6.compare(a, b), JSON.stringify([a, b])).toEqual(layout5.compare(a, b));
  const settle = (rule: typeof layout5 | typeof layout6, a: string, b: string) => rule.settledText(a, b, rule.rule, []).text;
  // The settled text with every open line left as A.
  const provisional = (a: string, b: string) => layout6.agreedText(a, b, layout6.compare(a, b).fromB.map(span => ({ span, side: "B" as const })));

  it("A lone dash one reading has where the other has nothing is kept in either order", () => {
    for (const [without, dashed] of [["Navn:\nStilling:\nSyn:", "Navn:\n— Stilling:\nSyn:"], ["Navn:\nStilling: Syn:", "Navn:\n– Stilling: Syn:"],
      ["Testigos\nSlut", "Testigos -----\nSlut"], ["A | | B", "A | - | B"], ["Navn:\nStilling:", "Navn: —\nStilling:"],
      ["Navn:\nStilling:\nAdresse:\nSlut", "Navn:\n— Stilling:\n– Adresse:\nSlut"]]) {
      expect(settle(layout5, without, dashed), "layout-5 drops it").toBe(without);
      expect(settle(layout6, without, dashed)).toBe(dashed);
      expect(settle(layout6, dashed, without)).toBe(dashed);
      expect(layout6.compare(without, dashed).open).toEqual(layout5.compare(without, dashed).open);
    }
  });

  it("A dash that would add, remove or join a line settles as under layout-5", () => {
    for (const [a, b] of [["Navn:\nStilling:", "Navn: — Stilling:"], ["Del\nSlut", "Del\n-\nSlut"], ["Navn:", "Navn:\n—"]]) {
      same(a, b);
      same(b, a);
    }
    expect(settle(layout6, "Navn:\nStilling:", "Navn: — Stilling:")).toBe("Navn:\nStilling:");
  });

  it("A moved dash blocks insertion even when it is part of a word", () => {
    const pages = [["— Stilling:\nNavn:\nAlder:", "Navn:\n— Alder:"], ["—Stilling:\nNavn:\nAlder:", "Stilling:\nNavn:\n— Alder:"],
      ["— Stilling: lærer\nAlder:", "Stilling: Lærer\n— Alder:"], ["Felt A:\n—\nFelt B:\nSlut", "Felt A:\nFelt B:\n—\nSlut"],
      ["Navn—Stilling:\nAdresse:\nAlder:", "Navn Stilling:\nAdresse:\n— Alder:"],
      ["Navn-Stilling:\nAdresse:\nAlder:", "Navn Stilling:\nAdresse:\n- Alder:"],
      ["Navn − Stilling:\nAdresse:\nAlder:", "Navn Stilling:\nAdresse:\n— Alder:"]];
    for (const [a, b] of pages) {
      same(a, b);
      same(b, a);
      for (const [x, y] of [[a, b], [b, a]]) expect(provisional(x, y).match(/[-‐‑‒–—―−]/g)?.length, JSON.stringify([x, y])).toBe(1);
    }
  });

  it("A word of A with a dash that B does not match byte for byte holds the dash back", () => {
    for (const [a, b] of [["Ref. INT-20209\nNavn:\nStilling:", "Ref. INT-2o2o9\nNavn:\n— Stilling:"],
      ["[handwritten: 2135 -]\nNavn:\nStilling:", "[handwritten: 2135 - 2142]\nNavn:\n— Stilling:"],
      ["Del — to\nNavn:\nStilling:", "Del - to\nNavn:\n— Stilling:"]]) same(a, b);
    expect(provisional("Del — to\nNavn:\nStilling:", "Del — to\nNavn:\n– Stilling:")).toBe("Del — to\nNavn:\n– Stilling:");
  });

  it("A third reading maps to the same side as under layout-5", () => {
    const pages = [["— Stilling:\nNavn:\nAlder:", "Navn:\n— Alder:"], ["Stilling: — lærer\nNavn:\nAlder:", "-\nNavn:\n— Alder:"]];
    for (const [a, b] of pages) for (const [x, y] of [[a, b], [b, a]]) {
      const lines = layout6.compare(x, y).open;
      for (const c of [a, b]) {
        expect(thirdOutcome(x, y, c, lines, layout6), JSON.stringify([x, y, c])).toEqual(thirdOutcome(x, y, c, lines, layout5));
      }
    }
    for (const [a, b] of pages) expect(thirdOutcome(a, b, b, layout6.compare(a, b).open, layout6), JSON.stringify([a, b])).toEqual([null]);
  });

  function settleThird(rule: typeof layout5 | typeof layout6, a: string, b: string, c: string) {
    const { open } = rule.compare(a, b);
    expect(open).toHaveLength(1);
    const [answer] = thirdOutcome(a, b, c, open, rule);
    if (answer === null) {
      expect(() => settledText(a, b, rule.rule, [])).toThrow("final decision missing");
      return null;
    }
    const closed = [{ ...open[0], status: "decided" as const, answer, text: null }];
    return { answer, text: settledText(a, b, rule.rule, closed).text };
  }

  it("The insertion introduces no additional duplication when a third reading settles a moved dash", () => {
    const a = "— Stilling:\nNavn:\nAlder:", b = "By:\nNavn:\n— Alder:", plain = "By:\nNavn:\nAlder:";
    for (const [x, y] of [[a, b], [b, a]]) {
      same(x, y);
      for (const c of [a, b, plain]) {
        expect(settleThird(layout6, x, y, c)).toEqual(settleThird(layout5, x, y, c));
      }
    }
    // Both outcomes already occur under layout-5, with no insertion.
    expect(settleThird(layout5, a, b, plain)).toEqual({ answer: "b", text: plain });
    expect(settleThird(layout5, b, a, a)).toEqual({ answer: "b", text: "— Stilling:\nNavn:\n— Alder:" });
  });

  it("An insertion beside an existing dash is refused in either order", () => {
    for (const [a, b] of [["— Stilling:", "— — Stilling:"], ["—Stilling:", "– —Stilling:"],
      ["Stilling:—", "Stilling:— -"], ["Felt −", "Felt − —"]]) {
      for (const [x, y] of [[a, b], [b, a]]) {
        same(x, y);
        expect(settle(layout6, x, y)).toBe(x);
      }
    }
  });

  it("A third reading settles the name and keeps a separate field's lone dash in either order", () => {
    const a = "— Navn: Ole\nBy:\nStilling:", b = "— Navn: Per\nBy:\n— Stilling:";
    for (const [x, y] of [[a, b], [b, a]]) for (const c of [a, b]) {
      const answer = c === x ? "a" : "b";
      const text = c === a ? "— Navn: Ole\nBy:\n— Stilling:" : b;
      expect(settleThird(layout5, x, y, c)).toEqual({ answer, text: x === a ? text.replace("— Stilling:", "Stilling:") : text });
      expect(settleThird(layout6, x, y, c)).toEqual({ answer, text });
    }
  });

  it("Words, digits, spacing, hyphens and other signs settle as under layout-5", () => {
    for (const [a, b] of [["— Stilling:", "— Skilling:"], ["Stilling:", "— Skilling:"], ["kl. 19 51", "kl. 1951"], ["kl. 35 - 36", "kl. 35-36"],
      ["kl. 35 - 36", "kl. 35 36"], ["et lys-\nglimt", "et lys glimt"], ["et lys-\nglimt", "et lysglimt"], ["Felt — ti", "Felt + ti"],
      ["[handwritten: SV]", "[handwritten: - SV]"], ["Felt", "Felt •"], ["(Del", "( Del"], ["Del", "Del . . ."], ["Stilling", "— stilling."], ["et lys-\nglimt\nNavn:", "et lysglimt\n— Navn:"]]) {
      same(a, b);
      same(b, a);
    }
    const pages = comparisons.flatMap(c => c.pages);
    expect(pages.length).toBeGreaterThan(10);
    for (const { a, b } of pages) same(a, b);
  });

  it("New comparisons still use layout-5 and a page compared under layout-6 keeps it", () => {
    expect([current.rule, ...["layout-6", "layout-5", "layout-4", "layout-3", "layout-2"].map(name => ruleNamed(name).rule)])
      .toEqual(["layout-5", "layout-6", "layout-5", "layout-4", "layout-3", "layout-2"]);
    const a = "Navn:\nStilling:", b = "Navn:\n— Stilling:";
    expect(settledText(a, b, "layout-5", []).text).toBe(a);
    expect(settledText(a, b, "layout-6", []).text).toBe(b);
  });
});
