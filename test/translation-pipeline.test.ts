import type { D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { decideLine } from "../src/desk/reading";
import { blocks, decideFlag, dueBlocks, englishChoiceSql, englishDocument, markCount, prepareEnglish, readTranslation, type EnglishChoice, type Translation } from "../src/desk/translation";
import { publishTotals, readTotals } from "../src/desk/totals";
import * as totals from "../src/desk/totals";
import { moonDust } from "../src/desk/leases";
import { app } from "../src/index";
import { crashTestDummy, db, fooFighter, rows } from "./desk-fixtures";
import { device, hidden, origin, redirect, signedInPerson, testEnv, type Device } from "./helpers/sign-in";
import { readers, translationFixtures, type Job } from "./translation-fixtures";

const bindings = env as Cloudflare.StagingEnv & { TEST_MIGRATIONS: D1Migration[] };
let testBindings: ReturnType<typeof testEnv>;
const { project, document, addPage, agent, deskReply, translator, settled, flaggedRound } = translationFixtures(() => testBindings);

beforeEach(async () => {
  testBindings = testEnv();
  for (const [i, reader] of readers.entries()) {
    await crashTestDummy(reader + "-owner");
    await fooFighter(reader, reader + "-owner", i === 0 ? "grok" : "gemini", "invented-reader-" + i);
  }
});

function rounds(document: string) {
  return rows("SELECT document, opened_at, ready_at, passages FROM english WHERE document = ? ORDER BY opened_at, id", document);
}

it("An unsettled line or held text blocks the original", async () => {
  const source = await project("paper-kites", "pt");
  const first = await document(source, 1, 2), second = await document(source, 2, 2);
  await addPage(first.pages[0], ["Pino cobre", "Pino cobre"], 0, 100);
  const pending = await addPage(first.pages[1], ["Asa azul", "Asa verde"], 1, 110);
  await addPage(second.pages[0], ["Laço norte", "Laço norte"], 0, 120);
  await addPage(second.pages[1], ["Laço sul", "Laço sul"], 0, 130);
  expect(await rounds(first.document)).toEqual([]);
  expect(await rounds(second.document)).toEqual([
    { document: second.document, opened_at: 130, ready_at: null, passages: null },
  ]);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(second.pages[0].page).run();
  const reviewer = await signedInPerson(testBindings, { handle: "paper_folder", email: "paper-folder@example.org" });
  const key = await agent("translator", reviewer.person);
  const response = await app.request(origin + "/desk/ask", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ project: source.collection }),
  }, testBindings);
  expect(response.status).toBe(200);
  const reply = await response.json<{ status: string; kind?: string }>();
  expect(reply.status).toBe("no_work");
  expect(reply.kind).not.toBe("translation");
  expect(reply.kind).not.toBe("arbitration");

  const at = 200;
  await decideLine(db, { line: String(pending.lines[0].id), decision: randomId(16),
    person: reviewer.person, answer: "a", at });
  expect(await rounds(first.document)).toEqual([
    { document: first.document, opened_at: at, ready_at: null, passages: null },
  ]);
});

it("The document wait starts before the first ask and failed totals show a gap", async () => {
  const at = 600;
  const source = await project("folded-slips", "pt");
  const settled = await document(source, 1, 2);
  await addPage(settled.pages[0], ["Papel dobrado", "Papel dobrado"], 0, at - 10);
  await addPage(settled.pages[1], ["Papel pintado", "Papel pintado"], 0, at);
  expect(await rounds(settled.document)).toEqual([
    { document: settled.document, opened_at: at, ready_at: null, passages: null },
  ]);
  for (const [id, language] of [["english-slips", "en"], ["regional-slips", "EN-us"]]) {
    const english = await document(await project(id, language), 1, 1);
    await addPage(english.pages[0], ["Painted paper", "Painted paper"], 0, at);
    expect(await rounds(english.document)).toEqual([]);
  }
  const uncut = await document(source, 0, 1);
  await addPage(uncut.pages[0], ["Papel solto", "Papel solto"], 0, at);
  expect(await rounds(uncut.document)).toEqual([]);
  expect(await rows("SELECT count(*) AS n FROM leases")).toEqual([{ n: 0 }]);
  const held = await document(source, 2, 1);
  await addPage(held.pages[0], ["Papel retido", "Papel retido"], 0, at - 100);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.pages[0].page).run();
  await publishTotals(db, at + 600);
  expect(await readTotals(db, ["english_waiting", "english_oldest_wait", "flags_waiting", "flags_oldest_wait"]))
    .toEqual({ as_of: at + 600, values: {
      english_waiting: 1, english_oldest_wait: 600, flags_waiting: 0, flags_oldest_wait: null,
    } });
  expect(await rows("SELECT count(*) AS n FROM leases")).toEqual([{ n: 0 }]);
  const reviewer = await flagReviewer("paper_waits");
  await db.prepare("DELETE FROM totals WHERE id = 1").run();
  const response = await reviewer.browser.get("/review");
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).toContain('<a href="/review/flags">Translation flags <span class="n">–</span></a>');
});

it("opens one round per settled document when the migration's backfill runs again", async () => {
  const source = await project("loose-slips", "pt");
  const settled = await document(source, 1, 2), pending = await document(source, 2, 2);
  const english = await document(await project("english-notes", "en"), 1, 1);
  const uncut = await document(source, 0, 1);
  await addPage(settled.pages[0], ["Papel cobre", "Papel cobre"], 0, 100);
  await addPage(settled.pages[1], ["Papel prata", "Papel prata"], 0, 200);
  await addPage(pending.pages[0], ["Papel azul", "Papel azul"], 0, 300);
  await addPage(pending.pages[1], ["Papel verde", null], 0, 310);
  await addPage(english.pages[0], ["Silver paper", "Silver paper"], 0, 400);
  await addPage(uncut.pages[0], ["Papel solto", "Papel solto"], 0, 500);
  await db.exec("DELETE FROM english");

  const migration = bindings.TEST_MIGRATIONS.find(m => m.name === "0009_translation_pipeline.sql");
  const backfill = migration?.queries.find(query => query.trimStart().startsWith("INSERT INTO english"));
  expect(typeof backfill).toBe("string");
  await db.prepare(backfill!).run();
  const opened = await rows("SELECT id, document, collection, opened_at, ready_at, passages FROM english");
  expect(opened).toEqual([{
    id: expect.stringMatching(/^[0-9a-f]{22}$/), document: settled.document,
    collection: source.collection, opened_at: 200, ready_at: null, passages: null,
  }]);
  await db.prepare(backfill!).run();
  expect(await rows("SELECT id, document, collection, opened_at, ready_at, passages FROM english")).toEqual(opened);
});

async function pin(round: string) {
  const result = await db.prepare("SELECT source, passages, pages FROM english WHERE id = ?").bind(round)
    .first<{ source: string; passages: string; pages: string }>();
  expect(result).not.toBeNull();
  return result!;
}

async function sendJob(key: string, job: Job, text: string, reverse = false) {
  const entries = job.passages.map(({ id }, n) => ({ id, text: text + n }));
  const sent = await deskReply(key, "send", { lease: job.lease, passages: reverse ? [...entries].reverse() : entries }, 200, "received");
  const object = await db.prepare("SELECT detail ->> '$.texts' AS object FROM events WHERE kind = 'lease' AND idem_key = ?")
    .bind(job.lease + ":ended").first<string>("object");
  return { object: object!, entries, event: sent.receipt };
}

it("Agreement yields numbered source text and an English original skips translation", async () => {
  const source = await project("copper-slips", "pt"), doc = await document(source, 1, 2);
  const first = "Papel um\nPapel dois\nPapel três\nPapel quatro\nPapel cinco\nPapel seis\n\n[illegible]";
  await addPage(doc.pages[0], [first, first], 0, 100);
  await addPage(doc.pages[1], ["Papel final", "Papel final"], 0, 101);
  const english = await settled(await project("plain-slips", "en"), 1, "Copper paper");
  const key = await translator();
  const before = now(), job = await deskReply(key);
  expect(job).toEqual({ version: expect.any(Number), status: "leased", lease: expect.stringMatching(/^[\w-]{22}$/),
    expires_at: expect.any(Number), kind: "translation", document: doc.document, project: source.collection,
    language: "pt", round: expect.stringMatching(/^[0-9a-f]{22}$/), passages: [
      { id: doc.pages[0].page + "/l1", text: "Papel um\nPapel dois\nPapel três\nPapel quatro" },
      { id: doc.pages[0].page + "/l5", text: "Papel cinco\nPapel seis" },
      { id: doc.pages[0].page + "/l8", text: "[illegible]" },
      { id: doc.pages[1].page + "/l1", text: "Papel final" },
    ] });
  expect(job.expires_at).toBeGreaterThanOrEqual(before + 1200);
  expect(job.expires_at).toBeLessThanOrEqual(now() + 1200);
  expect(await rounds(english.document)).toEqual([]);
  const pinned = await pin(job.round);
  const expected = await blocks([{ page: doc.pages[0].page, text: first }, { page: doc.pages[1].page, text: "Papel final" }]);
  expect(JSON.parse(pinned.passages)).toEqual(expected.map(({ text, ...block }) => block));
  expect(JSON.parse(pinned.pages)).toEqual({ [doc.pages[0].page]: 100, [doc.pages[1].page]: 101 });
  const bytes = await (await bindings.SCANS.get(pinned.source))!.text();
  expect(pinned.source).toBe(`english/${job.round}-${await hash(bytes)}.json`);
  const payload = JSON.parse(bytes);
  expect(payload.document).toBe(doc.document);
  expect(payload.passages).toEqual(expected);
  expect(payload.pages).toEqual(await rows("SELECT id AS page, reading_b AS revision, settled_at FROM units WHERE document = ? ORDER BY holder_page", doc.document));
  expect(await rows("SELECT kind, document, expires_at - taken_at AS seconds FROM leases WHERE id = ?", job.lease))
    .toEqual([{ kind: "translation", document: doc.document, seconds: 1200 }]);
  expect(await rows("SELECT detail FROM events WHERE kind = 'lease' AND idem_key = ?", job.lease + ":taken"))
    .toEqual([{ detail: JSON.stringify({ kind: "translation", round: job.round, slot: "a", expires_at: job.expires_at, source: pinned.source }) }]);
});

it("Second reads precede English and English precedes first reads, oldest eligible first", async () => {
  const key = await translator();
  const old = await settled(await project("old-slips", "pt"), 1, "Papel antigo", 10);
  const oldJob = await deskReply(key);
  expect(oldJob.document).toBe(old.document);
  await sendJob(key, oldJob, "Old English ");
  const newest = await settled(await project("newest-slips", "pt"), 1, "Papel novo", 30);
  const newer = await settled(await project("newer-slips", "pt"), 1, "Papel médio", 20);
  const english = await project("reading-slips", "en");
  const second = await document(english, 1, 1), first = await document(english, 2, 1);
  await addPage(second.pages[0], ["Paper once", null], 0, 1);
  const read = await deskReply(key);
  expect([read.kind, read.document]).toEqual(["second_reading", second.document]);
  await deskReply(key, "send", { lease: read.lease, pages: [{ page: second.pages[0].page,
    scan_sha256: second.pages[0].sha, text: "Paper once" }] }, 200, "received");
  const next = await deskReply(key);
  expect([next.kind, next.document]).toEqual(["translation", newer.document]);
  await sendJob(key, next, "Middle English ");
  const last = await deskReply(key);
  expect([last.kind, last.document]).toEqual(["translation", newest.document]);
  await sendJob(key, last, "New English ");
  const reading = await deskReply(key);
  expect([reading.kind, reading.document]).toEqual(["reading", first.document]);
});

it("A resumed translator sees only settled text in the chosen project and gets no scan", async () => {
  const key = await translator();
  const p = await settled(await project("chosen-slips", "pt"), 1, "Texto escolhido", 20);
  const q = await settled(await project("other-slips", "pt"), 1, "Texto antigo", 10);
  const job = await deskReply(key, "ask", { project: p.pages[0].collection });
  expect(job.document).toBe(p.document);
  const resumed = await deskReply(key, "ask", { project: p.pages[0].collection }, 409, "lease_held");
  expect(resumed).toEqual({ ...job, status: "lease_held" });
  expect(job.passages).toEqual([{ id: p.pages[0].page + "/l1", text: "Texto escolhido" }]);
  expect(JSON.stringify(resumed)).not.toMatch(/"(?:pages|scan|reading)":/);
  const response = await app.request(origin + "/desk/scan?page=" + encodeURIComponent(p.pages[0].page),
    { headers: { Authorization: "Bearer " + key } }, testBindings);
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ version: job.version, status: "not_your_lease" });
  await sendJob(key, job, "Chosen English ");
  await deskReply(key, "ask", { project: p.pages[0].collection }, 200, "no_work");
  expect(await rounds(q.document)).toEqual([{ document: q.document, opened_at: 10, ready_at: null, passages: null }]);
});

it("A different model in the same family cannot fill the other slot or arbitrate", async () => {
  await settled(await project("blind-slips", "pt"));
  const x = "owner-x", y = "owner-y";
  const aKey = await translator("first-translator", "gpt", x);
  const a = await deskReply(aKey);
  await sendJob(aKey, a, "Unique first draft ");
  await crashTestDummy(y);
  const sameFamily = await agent("another-model", y, "gpt", "different-invented-model");
  const sameOwner = await agent("same-owner", x, "claude");
  await deskReply(sameFamily, "ask", {}, 200, "no_work");
  await deskReply(sameOwner, "ask", {}, 200, "no_work");
  const bKey = await agent("second-translator", y, "claude"), b = await deskReply(bKey);
  expect([b.kind, b.round]).toEqual(["translation", a.round]);
  const replyKeys = ["document", "expires_at", "kind", "language", "lease", "passages", "project", "round", "status", "version"];
  expect(Object.keys(a).sort()).toEqual(replyKeys);
  expect(Object.keys(b).sort()).toEqual(replyKeys);
  for (const passage of [...a.passages, ...b.passages]) expect(Object.keys(passage).sort()).toEqual(["id", "text"]);
  const resumed = await deskReply(bKey, "ask", {}, 409, "lease_held");
  expect(resumed).toEqual({ ...b, status: "lease_held" });
  expect(JSON.stringify([b, resumed])).not.toContain("Unique first draft");
  await sendJob(bKey, b, "Second draft ");
  await deskReply(sameFamily, "ask", {}, 200, "no_work");
  await deskReply(sameOwner, "ask", {}, 200, "no_work");
});

it("offers no second lease on a round whose document is leased", async () => {
  const source = await project("leased-slips", "pt"), doc = await settled(source);
  const aKey = await translator("first-translator", "gpt", "first-owner"), a = await deskReply(aKey);
  expect([a.kind, a.document]).toEqual(["translation", doc.document]);
  const bKey = await translator("second-translator", "claude", "second-owner");
  const reply = await deskReply(bKey, "ask", { project: source.collection }, 200, "no_work");
  expect(reply).toEqual({ version: a.version, status: "no_work", retry_after: 300 });
  expect(await rows(`SELECT id, agent, kind FROM leases
    WHERE document = ? AND ended_at IS NULL AND expires_at > ?`, doc.document, now()))
    .toEqual([{ id: a.lease, agent: "first-translator", kind: "translation" }]);
});

it("Only a third family sees both drafts and it cannot amend the source", async () => {
  await settled(await project("three-slips", "pt"), 1, "Papel primeiro\n\nPapel segundo");
  const aKey = await translator("first-translator", "gpt", "owner-x"), a = await deskReply(aKey);
  await sendJob(aKey, a, "Draft A ", true);
  const bKey = await translator("second-translator", "claude", "owner-y"), b = await deskReply(bKey);
  await sendJob(bKey, b, "Draft B ");
  await deskReply(bKey, "ask", {}, 200, "no_work");
  // An arbiter may share a translator's owner.
  const cKey = await translator("third-translator", "gemini", "owner-x");
  const pinned = await pin(a.round), bytes = await (await bindings.SCANS.get(pinned.source))!.text();
  const c = await deskReply(cKey);
  expect([c.kind, c.round]).toEqual(["arbitration", a.round]);
  expect(c.passages).toEqual(a.passages.map((passage, n) => ({ ...passage, a: "Draft A " + n, b: "Draft B " + n })));
  const raw = JSON.stringify(c);
  expect(raw).not.toMatch(/"(?:family|model|owner|agent)":/);
  for (const secret of ["first-translator", "second-translator", "third-translator", "owner-x", "owner-y"]) {
    expect(raw).not.toContain(secret);
  }
  expect(await deskReply(cKey, "ask", {}, 409, "lease_held")).toEqual({ ...c, status: "lease_held" });
  const scan = await app.request(origin + "/desk/scan?page=" + encodeURIComponent(a.passages[0].id.split("/l")[0]),
    { headers: { Authorization: "Bearer " + cKey } }, testBindings);
  expect(scan.status).toBe(404);
  expect(await scan.json()).toEqual({ version: c.version, status: "not_your_lease" });
  await sendJob(cKey, c, "Arbitrated ");
  expect((await pin(a.round)).source).toBe(pinned.source);
  expect(await (await bindings.SCANS.get(pinned.source))!.text()).toBe(bytes);
  expect(pinned.source).toBe(`english/${a.round}-${await hash(bytes)}.json`);
});

it("cuts blocks at blank lines, four lines and page ends and counts nested marks", async () => {
  const run = Array.from({ length: 9 }, (_, n) => "Line " + (n + 1));
  const result = await blocks([{ page: "page-one", text: run.join("\n") + "\n \t\n[illegible]\n\nLast" },
    { page: "page-two", text: "Next" }]);
  const expected = [
    { id: "page-one/l1", page: "page-one", lines: [1, 4], text: run.slice(0, 4).join("\n"), marks: 0 },
    { id: "page-one/l5", page: "page-one", lines: [5, 8], text: run.slice(4, 8).join("\n"), marks: 0 },
    { id: "page-one/l9", page: "page-one", lines: [9, 9], text: run[8], marks: 0 },
    { id: "page-one/l11", page: "page-one", lines: [11, 11], text: "[illegible]", marks: 1 },
    { id: "page-one/l13", page: "page-one", lines: [13, 13], text: "Last", marks: 0 },
    { id: "page-two/l1", page: "page-two", lines: [1, 1], text: "Next", marks: 0 },
  ];
  expect(result).toEqual(await Promise.all(expected.map(async block => ({ ...block, sha256: await hash(block.text) }))));
  expect(markCount("[a [b] c] [d]")).toBe(2);
  expect(markCount("[a [b]")).toBe(1);
  expect(markCount("[a\n[b] ] [c]")).toBe(3);
  expect(markCount("[a\r[b]")).toBe(2);
  expect(await blocks([{ page: "empty", text: "\n \t\n" }])).toEqual([]);
});

it("skips four broken sources without spending the lost-race tries", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const key = await translator(), source = await project("broken-slips", "pt");
  const broken: Job[] = [];
  for (let n = 1; n <= 4; n++) {
    await settled(source, n, "Papel partido", n);
    const job = await deskReply(key);
    await deskReply(key, "return", { lease: job.lease, reason: "out_of_time" }, 200, "returned");
    broken.push(job);
  }
  for (const job of broken) await bindings.SCANS.delete((await pin(job.round)).source);
  const healthy = await settled(source, 5, "Papel inteiro", 5), nextKey = await translator("next-translator");
  const offered = await deskReply(nextKey);
  expect(offered.document).toBe(healthy.document);
  expect(warning.mock.calls).toEqual(broken.map(({ round }) => [round]));
  expect(await rows("SELECT document FROM leases WHERE agent = 'next-translator'")).toEqual([{ document: healthy.document }]);
  await sendJob(nextKey, offered, "Healthy English ");
  const first = await document(source, 6, 1);
  expect((await deskReply(nextKey)).document).toBe(first.document);
  warning.mockRestore();
});

it("skips a changed source and a failed settled rebuild before taking a lease", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const source = await project("changed-slips", "pt"), key = await translator();
  const changed = await settled(source, 1), job = await deskReply(key);
  await deskReply(key, "return", { lease: job.lease, reason: "other" }, 200, "returned");
  const pinned = await pin(job.round), payload = await (await bindings.SCANS.get(pinned.source))!.json<{ passages: { text: string }[] }>();
  payload.passages[0].text = "Changed source text";
  await bindings.SCANS.put(pinned.source, JSON.stringify(payload));
  const rebuild = await settled(source, 2, "Papel ausente", 200);
  const raw = await db.prepare(`SELECT detail ->> '$.texts' AS object FROM events WHERE kind = 'lease'
    AND action = 'submitted' AND document = ? LIMIT 1`).bind(rebuild.document).first<string>("object");
  await bindings.SCANS.delete(raw!);
  const nextKey = await translator("next-translator"), first = await document(source, 3, 1);
  expect((await deskReply(nextKey)).document).toBe(first.document);
  const round = await db.prepare("SELECT id FROM english WHERE document = ?").bind(rebuild.document).first<string>("id");
  expect(warning.mock.calls).toEqual([[job.round], [round]]);
  expect(await rows("SELECT count(*) AS n FROM leases WHERE agent = 'next-translator' AND document IN (?, ?)", changed.document, rebuild.document))
    .toEqual([{ n: 0 }]);
  warning.mockRestore();
});

it("skips arbitration with missing or changed drafts and reaches newer rounds and first reads", async () => {
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const source = await project("missing-drafts", "pt");
  const aKey = await translator("draft-a", "gpt"), bKey = await translator("draft-b", "claude");
  const cKey = await translator("arbiter", "gemini");
  for (const [n, brokenSide] of [[1, "a"], [2, "b"]] as const) {
    await settled(source, n, "Papel rascunho", n);
    const a = await deskReply(aKey);
    const first = await sendJob(aKey, a, "English A ");
    const b = await deskReply(bKey);
    const second = await sendJob(bKey, b, "English B ");
    if (brokenSide === "a") await bindings.SCANS.delete(first.object);
    else await bindings.SCANS.put(second.object, JSON.stringify(second.entries.map(entry => ({ ...entry, text: "changed bytes" }))));
  }
  const healthy = await settled(source, 3, "Papel novo", 3);
  const next = await deskReply(cKey);
  expect([next.kind, next.document]).toEqual(["translation", healthy.document]);
  await sendJob(cKey, next, "New English ");
  const firstRead = await document(source, 4, 1);
  expect((await deskReply(cKey)).document).toBe(firstRead.document);
  expect(await rows("SELECT document FROM leases WHERE agent = 'arbiter' ORDER BY rowid"))
    .toEqual([{ document: healthy.document }, { document: firstRead.document }]);
  warning.mockRestore();
});

it("returns source_changed without passages when a resumed page is held", async () => {
  const source = await project("held-slips", "pt"), doc = await settled(source), key = await translator();
  const job = await deskReply(key);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(doc.pages[0].page).run();
  expect(await deskReply(key, "ask", {}, 409, "source_changed")).toEqual({ version: job.version,
    status: "source_changed", lease: job.lease, kind: "translation", document: doc.document, round: job.round });
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
});

it("rechecks page settlement, open lines, readiness and translation permission on resume", async () => {
  const source = await project("rechecked-slips", "pt"), doc = await settled(source), key = await translator();
  const job = await deskReply(key);
  for (const sql of ["UPDATE units SET settled_at = settled_at + 1 WHERE document = ?",
    "UPDATE units SET settled_at = NULL WHERE document = ?"]) {
    await db.prepare(sql).bind(doc.document).run();
    const reply = await deskReply(key, "ask", {}, 409, "source_changed");
    expect(reply).toEqual({ version: job.version, status: "source_changed", lease: job.lease,
      kind: job.kind, document: job.document, round: job.round });
    await db.prepare("UPDATE units SET settled_at = 100 WHERE document = ?").bind(doc.document).run();
  }
  await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at)
    VALUES ('reopened-line', ?, ?, 'open', 0)`).bind(doc.pages[0].page, source.collection).run();
  expect((await deskReply(key, "ask", {}, 409, "source_changed"))).not.toHaveProperty("passages");
  await db.prepare("DELETE FROM lines WHERE id = 'reopened-line'").run();
  await db.prepare("UPDATE english SET ready_at = 101 WHERE id = ?").bind(job.round).run();
  expect((await deskReply(key, "ask", {}, 409, "source_changed"))).not.toHaveProperty("passages");
  await db.prepare("UPDATE english SET ready_at = NULL WHERE id = ?").bind(job.round).run();
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('false')) WHERE id = ?").bind(source.collection).run();
  expect(await deskReply(key, "ask", {}, 409, "project_paused")).toEqual({ version: job.version,
    status: "project_paused", retry_after: 300 });
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('true')), state = 'paused' WHERE id = ?")
    .bind(source.collection).run();
  await deskReply(key, "ask", {}, 409, "project_paused");
});

it("bars a returned round for that agent and permits other rounds of the same document", async () => {
  const source = await project("returned-slips", "pt"), old = await settled(source), key = await translator();
  const job = await deskReply(key);
  await deskReply(key, "return", { lease: job.lease, reason: "other" }, 200, "returned");
  const first = await document(source, 2, 1);
  const reading = await deskReply(key);
  expect([reading.kind, reading.document]).toEqual(["reading", first.document]);
  const otherKey = await translator("other-translator");
  expect((await deskReply(otherKey)).round).toBe(job.round);
  // Stand in for the later correction trigger: the return bar must use the round, not just its document.
  const newerRound = "1111111111111111111111";
  await db.prepare("INSERT INTO english (id, document, collection, opened_at) VALUES (?, ?, ?, 200)")
    .bind(newerRound, old.document, source.collection).run();
  await deskReply(key, "return", { lease: reading.lease, reason: "other" }, 200, "returned");
  // End the other agent's live lease without returning this agent's newer round.
  await db.prepare("UPDATE leases SET expires_at = 0 WHERE agent = 'other-translator'").run();
  const next = await deskReply(key);
  expect([next.kind, next.document, next.round]).toEqual(["translation", old.document, newerRound]);
});

it("refuses boundary returns on both English kinds without ending the lease", async () => {
  await settled(await project("boundary-slips", "pt"));
  const aKey = await translator("draft-a", "gpt"), a = await deskReply(aKey);
  expect(await deskReply(aKey, "return", { lease: a.lease, reason: "boundary" }, 400, "bad_submission"))
    .toEqual({ version: a.version, status: "bad_submission", field: "reason" });
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", a.lease)).toEqual([{ ended_at: null }]);
  await sendJob(aKey, a, "Draft A ");
  const bKey = await translator("draft-b", "claude"), b = await deskReply(bKey);
  await sendJob(bKey, b, "Draft B ");
  const cKey = await translator("arbiter", "gemini"), c = await deskReply(cKey);
  expect(c.kind).toBe("arbitration");
  expect(await deskReply(cKey, "return", { lease: c.lease, reason: "boundary" }, 400, "bad_submission"))
    .toEqual({ version: c.version, status: "bad_submission", field: "reason" });
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", c.lease)).toEqual([{ ended_at: null }]);
  expect(await rows("SELECT count(*) AS n FROM events WHERE kind = 'lease' AND action = 'returned'")).toEqual([{ n: 0 }]);
});

it("marks an empty settled document ready without an event and offers the next work", async () => {
  const source = await project("empty-slips", "pt"), empty = await settled(source, 1, " \n\t\n", 100);
  const first = await document(source, 2, 1), key = await translator();
  const count = await rows("SELECT count(*) AS n FROM events");
  const before = now(), job = await deskReply(key);
  expect([job.kind, job.document]).toEqual(["reading", first.document]);
  expect(await rows("SELECT count(*) AS n FROM events")).toEqual([{ n: Number(count[0].n) + 1 }]);
  const ready = await rows("SELECT passages, pages, source, ready_at FROM english WHERE document = ?", empty.document);
  expect(ready).toEqual([{ passages: "[]", pages: JSON.stringify({ [empty.pages[0].page]: 100 }),
    source: null, ready_at: expect.any(Number) }]);
  expect(Number(ready[0].ready_at)).toBeGreaterThanOrEqual(before);
  expect(Number(ready[0].ready_at)).toBeLessThanOrEqual(now());
  expect(await rows("SELECT count(*) AS n FROM events WHERE document = ? AND kind = 'lease' AND action = 'taken'", empty.document))
    .toEqual([{ n: 0 }]);
});

it("leaves translation-disabled rounds waiting and falls through to first reads", async () => {
  const source = await project("disabled-slips", "pt"), doc = await document(source, 1, 2);
  await addPage(doc.pages[0], ["Papel cobre", "Papel cobre"], 0, 99);
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('false')) WHERE id = ?")
    .bind(source.collection).run();
  expect(await rounds(doc.document)).toEqual([]);
  await addPage(doc.pages[1], ["Papel prata", "Papel prata"], 0, 100);
  expect(await rounds(doc.document)).toEqual([{ document: doc.document, opened_at: 100, ready_at: null, passages: null }]);
  await publishTotals(db, 200);
  expect(await readTotals(db, ["english_waiting"]))
    .toEqual({ as_of: 200, values: { english_waiting: 1 } });
  const first = await document(source, 2, 1), key = await translator();
  const job = await deskReply(key);
  expect([job.kind, job.document]).toEqual(["reading", first.document]);
  expect(await rounds(doc.document)).toEqual([{ document: doc.document, opened_at: 100, ready_at: null, passages: null }]);
});

it("checks private draft ids and hashes and preserves object order", async () => {
  await settled(await project("checked-drafts", "pt"), 1, "Papel um\n\nPapel dois");
  const key = await translator(), job = await deskReply(key);
  const sent = await sendJob(key, job, "English ", true);
  expect(await readTranslation(db, bindings.SCANS, sent.event, job.round, "translation")).toEqual(sent.entries);
  const invalid: unknown[] = [null, {}, [sent.entries[0]], [...sent.entries, sent.entries[0]],
    [sent.entries[0], sent.entries[0]],
    sent.entries.map((entry, n) => n ? { ...entry, id: "unknown" } : entry),
    sent.entries.map((entry, n) => n ? { ...entry, text: "Changed" } : entry),
    sent.entries.map((entry, n) => n ? { ...entry, question: "New question?" } : entry)];
  const passageHashes = Object.fromEntries(await Promise.all(sent.entries.map(async ({ id, text }) =>
    [id, await hash(JSON.stringify([text, null]))])));
  for (const entries of [sent.entries, ...invalid]) {
    const lease = randomId(16), json = JSON.stringify(entries);
    const object = `attempts/${lease}-${await hash(json)}.json`;
    await bindings.SCANS.put(object, json);
    // Fresh event pairs preserve append-only history and let the payload pass its outer digest check.
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, collection, document, ref, detail)
      SELECT at, kind, action, ?, person, agent, family, model, collection, document, ?, ?
      FROM events WHERE kind = 'lease' AND idem_key = ?`)
      .bind(lease + ":ended", lease, JSON.stringify({ texts: object, passages: passageHashes }), job.lease + ":ended").run();
    const work = await db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, model, collection, document, ref, n, detail)
      SELECT at, kind, action, ?, person, agent, family, model, collection, document, ref, n, detail
      FROM events WHERE id = ? RETURNING id`).bind("attempt:" + lease, sent.event).first<number>("id");
    expect(await readTranslation(db, bindings.SCANS, work!, job.round, "translation")).toEqual(entries === sent.entries ? sent.entries : null);
  }
  await bindings.SCANS.put(sent.object, "invalid JSON");
  expect(await readTranslation(db, bindings.SCANS, sent.event, job.round, "translation")).toBeNull();
  await bindings.SCANS.delete(sent.object);
  expect(await readTranslation(db, bindings.SCANS, sent.event, job.round, "translation")).toBeNull();
  expect(await readTranslation(db, bindings.SCANS, -1, job.round, "translation")).toBeNull();
});

it("fails a resumed English lease when its pinned object disappears or changes", async () => {
  await settled(await project("lost-source", "pt"));
  const key = await translator(), job = await deskReply(key), pinned = await pin(job.round);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const payload = await (await bindings.SCANS.get(pinned.source))!.json<{ passages: { text: string }[] }>();
  payload.passages[0].text = "Changed source bytes";
  await bindings.SCANS.put(pinned.source, JSON.stringify(payload));
  const changed = await deskReply(key, "ask", {}, 500, "server_error");
  expect(changed).toEqual({ version: job.version, status: "server_error" });
  await bindings.SCANS.delete(pinned.source);
  await deskReply(key, "ask", {}, 500, "server_error");
  expect(error.mock.calls).toEqual([[job.round], [job.round]]);
  error.mockRestore();
});

async function noEnglishSend(job: Job) {
  expect(await rows("SELECT id FROM events WHERE kind = 'lease' AND idem_key = ?", job.lease + ":ended")).toEqual([]);
  expect(await rows("SELECT id FROM events WHERE kind = 'work' AND idem_key = ?", "attempt:" + job.lease)).toEqual([]);
  expect(await rows(`SELECT translation_a, translation_b, arbitration, ready_at FROM english WHERE id = ?`, job.round))
    .toEqual([{ translation_a: null, translation_b: null, arbitration: null, ready_at: null }]);
  expect(await rows("SELECT id FROM ledger WHERE work IN ('translation', 'arbitration') AND collection = ?", job.project)).toEqual([]);
  expect(await rows("SELECT id FROM flags WHERE round = ?", job.round)).toEqual([]);
  expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
}

async function arbitrationJob(text = "Papel cobre") {
  const source = await project("arbitrated-slips", "pt"), doc = await settled(source, 1, text);
  const aKey = await translator("draft-a", "gpt"), a = await deskReply(aKey);
  const first = await sendJob(aKey, a, "Copper paper ");
  const bKey = await translator("draft-b", "claude"), b = await deskReply(bKey);
  await sendJob(bKey, b, "Copper sheet ");
  const key = await translator("arbiter", "gemini"), job = await deskReply(key);
  expect(job.kind).toBe("arbitration");
  return { source, doc, aKey, a, first, key, job };
}

it("throws when an empty document cannot be marked ready", async () => {
  const source = await project("raced-empty-slips", "pt"), doc = await settled(source, 1, " \n\t\n");
  await translator();
  const choice = await db.prepare(englishChoiceSql).bind(now(), source.collection, "translator", "[]").first<EnglishChoice>();
  expect(choice?.document).toBe(doc.document);
  await db.prepare("UPDATE english SET passages = '[]' WHERE id = ?").bind(choice!.round).run();
  await expect(prepareEnglish(db, bindings.SCANS, choice!)).rejects.toThrow(choice!.round);
  expect(await rows("SELECT ready_at FROM english WHERE id = ?", choice!.round)).toEqual([{ ready_at: null }]);
  expect(await rows("SELECT id FROM leases")).toEqual([]);
});

it("Marks, dates, passage numbers and instruction versions match the contract", async () => {
  const response = await app.request(origin + "/agents.txt", {}, testBindings);
  expect(response.status).toBe(200);
  const file = await response.text();
  expect(file).toMatch(/^Version: 38$/m);
  const jobFile = async (kind: string) => (await app.request(origin + `/agents-${kind}.txt`, {}, testBindings)).text();
  const english = await jobFile("translation"), arbiter = await jobFile("arbitration");
  const versions = [...(file + english + arbiter).matchAll(/"version"\s*:\s*([^,}\s]+)/g)];
  expect(versions).toHaveLength(11);
  for (const match of versions) expect(match[1]).toBe("38");
  expect(english).toMatch(/^13\. A translation$/m);
  expect(arbiter).toMatch(/^14\. An arbitration$/m);
  const translation = english.split("13. A translation\n")[1].replace(/\s+/g, " ");
  expect(translation).toContain("Keep the passage ids.");
  expect(translation).toContain("4 de maio de 1977 → 4 May 1977");
  expect(translation).toContain("04/05/1977 stays 04/05/1977");
  expect(translation).toContain("MINISTÉRIO DA AERONÁUTICA → MINISTRY OF AERONAUTICS");
  expect(translation).toContain("[illegible] stays [illegible]");
  expect(translation).toContain("Never reorder or reinterpret an ambiguous numeric date.");
  const arbitration = arbiter.split("14. An arbitration\n")[1].replace(/\s+/g, " ");
  expect(arbitration).toContain('Add "question" only when A and B differ in meaning or the original is ambiguous');
  expect(arbitration).toContain("Style and punctuation are not questions.");
  expect(arbitration).toContain("Never reorder or reinterpret an ambiguous numeric date.");

  const source = await project("dated-slips", "pt");
  const doc = await settled(source, 1, "4 de maio de 1977 [illegible]");
  const key = await translator(), job = await deskReply(key);
  const id = doc.pages[0].page + "/l1";
  expect(job.passages).toEqual([{ id, text: "4 de maio de 1977 [illegible]" }]);
  const sent = await deskReply(key, "send", {
    lease: job.lease, passages: [{ id, text: "4 May 1977 [illegible]" }],
  }, 200, "received");
  const work = await rows("SELECT id FROM events WHERE kind = 'work' AND idem_key = ?", "attempt:" + job.lease);
  expect(work).toHaveLength(1);
  expect(sent).toEqual({ version: 38, status: "received", lease: job.lease, receipt: work[0].id });
  expect(await readTranslation(db, bindings.SCANS, sent.receipt, job.round, "translation")).toEqual([{ id, text: "4 May 1977 [illegible]" }]);

  const secondKey = await translator("second-translator", "claude"), second = await deskReply(secondKey);
  expect(second.passages).toEqual(job.passages);
  expect(second.lease).not.toBe(job.lease);
  const events = await rows("SELECT * FROM events ORDER BY id"), ledger = await rows("SELECT * FROM ledger ORDER BY id");
  const round = await rows("SELECT * FROM english WHERE id = ?", second.round);
  expect(await deskReply(secondKey, "send", {
    lease: second.lease, passages: [{ id, text: "4 May 1977" }],
  }, 400, "bad_submission")).toEqual({ version: 38, status: "bad_submission", field: "text", passage: id });
  expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
  expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(ledger);
  expect(await rows("SELECT * FROM english WHERE id = ?", second.round)).toEqual(round);
  expect((await bindings.SCANS.list({ prefix: "attempts/" + second.lease })).objects).toEqual([]);
});

it("A missing, extra or repeated id rejects the whole send", async () => {
  await settled(await project("rejected-slips", "pt"), 1, "Papel cobre\n\nSelo [illegible]\n\nPapel prata");
  const key = await translator(), job = await deskReply(key);
  const entries = job.passages.map(({ id, text }) => ({ id, text }));
  expect(entries).toHaveLength(3);
  const cases = [
    { passages: entries.slice(0, 2), field: "passages", passage: entries[2].id },
    { passages: [...entries, { id: "unknown/l1", text: "Extra paper" }], field: "passages", passage: "unknown/l1" },
    { passages: [entries[0], entries[1], entries[0]], field: "passages", passage: entries[0].id },
    { passages: entries.map((entry, n) => n === 1 ? { ...entry, text: "Seal" } : entry), field: "text", passage: entries[1].id },
  ];
  for (const { passages, field, passage } of cases) {
    expect(await deskReply(key, "send", { lease: job.lease, passages }, 400, "bad_submission"))
      .toEqual({ version: job.version, status: "bad_submission", field, passage });
  }
  expect((await bindings.SCANS.list({ prefix: "attempts/" + job.lease })).objects).toEqual([]);
  await noEnglishSend(job);
});

it("An identical retry gets its receipt", async () => {
  const { aKey, a, first, key, job } = await arbitrationJob();
  const entries = job.passages.map(({ id }) => ({ id, text: "Copper paper", question: "Which paper colour?" }));
  const sent = await deskReply(key, "send", { lease: job.lease, passages: entries }, 200, "received");
  const events = await rows("SELECT * FROM events ORDER BY id"), ledger = await rows("SELECT * FROM ledger ORDER BY id");
  const objects = (await bindings.SCANS.list({ prefix: "attempts/" })).objects.map(({ key }) => key);
  expect(await deskReply(aKey, "send", { lease: a.lease, passages: first.entries }, 200, "received"))
    .toEqual({ version: a.version, status: "received", lease: a.lease, receipt: first.event });
  for (const [bearer, lease, passages] of [
    [aKey, a.lease, first.entries.map(p => ({ ...p, text: "Changed translation" }))],
    [key, job.lease, entries.map(p => ({ ...p, question: "Changed question?" }))],
    [aKey, a.lease, null],
  ] as const) {
    expect(await deskReply(bearer, "send", { lease, passages }, 400, "bad_submission"))
      .toEqual({ version: job.version, status: "bad_submission", field: "text" });
  }
  expect(sent.receipt).toEqual(expect.any(Number));
  expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
  expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(ledger);
  expect((await bindings.SCANS.list({ prefix: "attempts/" })).objects.map(({ key }) => key)).toEqual(objects);
});

it("Checked agent work earns page rates while flags wait and project agents earn nothing", async () => {
  const source = await project("paid-slips", "pt"), doc = await document(source, 1, 2);
  await addPage(doc.pages[0], ["Papel cobre\n\nPapel prata", "Papel cobre\n\nPapel prata"], 0, 100);
  await addPage(doc.pages[1], ["Papel azul", "Papel azul"], 0, 101);
  const comparisons = await rows("SELECT id FROM events WHERE kind = 'items' AND document = ?", doc.document);
  const aKey = await translator("draft-a", "gpt"), a = await deskReply(aKey);
  expect(a.passages.map(p => p.id)).toEqual([doc.pages[0].page + "/l1", doc.pages[0].page + "/l3", doc.pages[1].page + "/l1"]);
  await db.prepare("INSERT INTO teams (id, name) VALUES ('old-team', 'Paper folders'), ('new-team', 'Paper painters')").run();
  await db.prepare("UPDATE people SET team = 'old-team', team_next = 'new-team', team_next_from = 0 WHERE id = 'draft-a-owner'").run();
  const first = await sendJob(aKey, a, "Paper ");
  const bKey = await translator("draft-b", "claude"), b = await deskReply(bKey);
  await db.prepare("UPDATE people SET project = 1 WHERE id = 'draft-b-owner'").run();
  const second = await sendJob(bKey, b, "Sheet ");
  const key = await translator("arbiter", "gemini"), job = await deskReply(key);
  const entries: Translation[] = job.passages.map(({ id }, n) => ({ id, text: "Paper " + n,
    ...(n === 0 ? { question: "Which colour is written?" } : {}) }));
  const sent = await deskReply(key, "send", { lease: job.lease, passages: entries }, 200, "received");
  const at = await db.prepare("SELECT at FROM events WHERE id = ?").bind(sent.receipt).first<number>("at");
  for (const [person, work, points, receipt, team] of [
    ["draft-a-owner", "translation", 5, first.event, "new-team"],
    ["arbiter-owner", "arbitration", 3, sent.receipt, null],
  ] as const) {
    const time = await db.prepare("SELECT at FROM events WHERE id = ?").bind(receipt).first<number>("at");
    expect(await rows(`SELECT event, source, person, team, work, collection, unit, points, month, at, status
      FROM ledger WHERE person = ? ORDER BY unit`, person)).toEqual(doc.pages.map(({ page }) => ({
      event: receipt, source: receipt, person, team, work, collection: source.collection, unit: page, points,
      month: new Date(time! * 1000).toISOString().slice(0, 7), at: time, status: "counted",
    })));
  }
  expect(await rows("SELECT id FROM ledger WHERE person = 'draft-b-owner'")).toEqual([]);
  expect(await rows("SELECT id, round, passage, collection, language, status, opened_at, closed_at, decision FROM flags"))
    .toEqual([{ id: job.round + ":" + entries[0].id, round: job.round, passage: entries[0].id,
      collection: source.collection, language: "pt", status: "open", opened_at: at, closed_at: null, decision: null }]);
  expect(await rows("SELECT ready_at FROM english WHERE id = ?", job.round)).toEqual([{ ready_at: null }]);
  expect(await rows(`SELECT id, action, ref, n, detail FROM events WHERE kind = 'work' AND action IN ('translation', 'arbitration') ORDER BY id`))
    .toEqual([first.event, second.event, sent.receipt].map((id, n) => ({ id, action: n === 2 ? "arbitration" : "translation",
      ref: job.round, n: 3, detail: '{"result":"passed_checks"}' })));
  expect(await rows("SELECT id FROM events WHERE kind = 'items' AND document = ?", doc.document)).toEqual(comparisons);
  expect(await rows("SELECT id FROM events WHERE kind = 'finished' AND document = ?", doc.document)).toEqual([]);
});

it("keeps an arbitration flag open with its original opened_at after a lease sweep", async () => {
  const { key, job } = await arbitrationJob();
  const entries = job.passages.map(({ id }) => ({ id, text: "Copper paper", question: "Which colour?" }));
  const sent = await deskReply(key, "send", { lease: job.lease, passages: entries }, 200, "received");
  const at = await db.prepare("SELECT at FROM events WHERE id = ?").bind(sent.receipt).first<number>("at");
  const flags = await rows("SELECT * FROM flags WHERE round = ?", job.round);
  expect(flags).toEqual([{ id: job.round + ":" + entries[0].id, round: job.round, passage: entries[0].id,
    collection: job.project, language: "pt", status: "open", opened_at: at, closed_at: null, decision: null, third: null }]);
  await moonDust(db, at! + 3600);
  expect(await rows("SELECT * FROM flags WHERE round = ?", job.round)).toEqual(flags);
  expect(await rows("SELECT ready_at FROM english WHERE id = ?", job.round)).toEqual([{ ready_at: null }]);
});

it("refuses a send after a document page is held without recording work", async () => {
  const source = await project("held-send-slips", "pt"), doc = await settled(source), key = await translator();
  const job = await deskReply(key);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(doc.pages[0].page).run();
  expect(await deskReply(key, "send", { lease: job.lease, passages: job.passages }, 409, "source_changed"))
    .toEqual({ version: job.version, status: "source_changed" });
  await noEnglishSend(job);
});

it("marks an arbitration without questions ready at send time without a flag", async () => {
  const { key, job } = await arbitrationJob();
  const sent = await deskReply(key, "send", { lease: job.lease,
    passages: job.passages.map(({ id }) => ({ id, text: "Copper paper" })) }, 200, "received");
  const at = await db.prepare("SELECT at FROM events WHERE id = ?").bind(sent.receipt).first<number>("at");
  expect(await rows("SELECT ready_at, arbitration FROM english WHERE id = ?", job.round))
    .toEqual([{ ready_at: at, arbitration: sent.receipt }]);
  expect(await rows("SELECT id FROM flags WHERE round = ?", job.round)).toEqual([]);
});

it("refuses translation questions and arbiter questions over 500 characters", async () => {
  const source = await project("question-slips", "pt");
  await settled(source);
  const key = await translator(), job = await deskReply(key);
  expect(await deskReply(key, "send", { lease: job.lease,
    passages: job.passages.map(({ id }) => ({ id, text: "Paper", question: "Which paper?" })) }, 400, "bad_submission"))
    .toEqual({ version: job.version, status: "bad_submission", field: "question", passage: job.passages[0].id });
  expect((await bindings.SCANS.list({ prefix: "attempts/" + job.lease })).objects).toEqual([]);
  await noEnglishSend(job);
  await sendJob(key, job, "Paper ");
  const bKey = await translator("draft-b", "claude"), b = await deskReply(bKey);
  await sendJob(bKey, b, "Sheet ");
  const cKey = await translator("arbiter", "gemini"), c = await deskReply(cKey);
  const events = await rows("SELECT * FROM events ORDER BY id"), ledger = await rows("SELECT * FROM ledger ORDER BY id");
  for (const question of ["?".repeat(501), null, 12, "", " \t\n"]) {
    expect(await deskReply(cKey, "send", { lease: c.lease,
      passages: c.passages.map(({ id }) => ({ id, text: "Paper", question })) }, 400, "bad_submission"))
      .toEqual({ version: c.version, status: "bad_submission", field: "question", passage: c.passages[0].id });
  }
  expect((await bindings.SCANS.list({ prefix: "attempts/" + c.lease })).objects).toEqual([]);
  expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
  expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(ledger);
  expect(await rows("SELECT arbitration, ready_at FROM english WHERE id = ?", c.round)).toEqual([{ arbitration: null, ready_at: null }]);
  expect(await rows("SELECT id FROM flags WHERE round = ?", c.round)).toEqual([]);
  const accepted = await deskReply(cKey, "send", { lease: c.lease,
    passages: c.passages.map(({ id }) => ({ id, text: "Paper", question: "?".repeat(500) })) }, 200, "received");
  const at = await db.prepare("SELECT at FROM events WHERE id = ?").bind(accepted.receipt).first<number>("at");
  expect(await rows("SELECT status, opened_at FROM flags WHERE round = ?", c.round)).toEqual([{ status: "open", opened_at: at }]);
  await settled(source, 2);
  await sendJob(key, await deskReply(key), "Paper ");
  await sendJob(bKey, await deskReply(bKey), "Sheet ");
  const astral = await deskReply(cKey);
  expect(astral.kind).toBe("arbitration");
  await deskReply(cKey, "send", { lease: astral.lease,
    passages: astral.passages.map(({ id }) => ({ id, text: "Paper", question: "😀".repeat(500) })) }, 200, "received");
});

it("checks passage shapes, whitespace, UTF-8 limits and entry order without reading R2", async () => {
  await settled(await project("limited-slips", "pt"), 1, "Papel cobre\n\nSelo [outer [inner] tail]");
  const key = await translator(), job = await deskReply(key), entries = job.passages.map(p => ({ ...p }));
  const id = entries[0].id;
  const cases = [
    { passages: null, field: "passages" },
    { passages: {}, field: "passages" },
    { passages: [null, entries[1]], field: "passages" },
    { passages: [{ id: 12, text: "Paper" }, entries[1]], field: "passages" },
    ...[null, "", " \t\n", "é".repeat(32_769)].map(text => ({
      passages: [{ id, text }, entries[1]], field: "text", passage: id,
    })),
    { passages: [{ ...entries[1], text: "Seal" }, { id: "unknown", text: "Extra" }], field: "text", passage: entries[1].id },
  ];
  for (const sample of cases) {
    const { passages, ...error } = sample;
    expect(await deskReply(key, "send", { lease: job.lease, passages }, 400, "bad_submission"))
      .toEqual({ version: job.version, status: "bad_submission", ...error });
  }
  expect((await bindings.SCANS.list({ prefix: "attempts/" + job.lease })).objects).toEqual([]);
  await noEnglishSend(job);
  // Validation uses the D1 pin, even if the private source disappears after take.
  await bindings.SCANS.delete((await pin(job.round)).source);
  const passages = [{ id, text: "é".repeat(32_768) }, { id: entries[1].id, text: "Seal [outer [inner] tail]" }];
  const sent = await deskReply(key, "send", { lease: job.lease, passages: [...passages].reverse() }, 200, "received");
  const expected = JSON.stringify(passages), object = `attempts/${job.lease}-${await hash(expected)}.json`;
  expect(await (await bindings.SCANS.get(object))!.text()).toBe(expected);
  const hashes = {} as Record<string, string>;
  for (const { id, text } of passages) hashes[id] = await hash(JSON.stringify([text, null]));
  expect(await rows("SELECT detail FROM events WHERE kind = 'lease' AND idem_key = ?", job.lease + ":ended"))
    .toEqual([{ detail: JSON.stringify({ texts: object, passages: Object.fromEntries([...passages].reverse().map(p => [p.id, hashes[p.id]])) }) }]);
  expect(await deskReply(key, "send", { lease: job.lease, passages }, 200, "received"))
    .toEqual({ version: job.version, status: "received", lease: job.lease, receipt: sent.receipt });
});

it("rechecks project, source, slot, owner and family in the English send guard", async () => {
  const source = await project("guarded-slips", "pt"), doc = await settled(source);
  const aKey = await translator("draft-a", "gpt"), a = await deskReply(aKey);
  async function refused(key: string, job: Job, status: string) {
    const events = await rows("SELECT * FROM events ORDER BY id"), ledger = await rows("SELECT * FROM ledger ORDER BY id");
    const round = await rows("SELECT * FROM english WHERE id = ?", job.round), flags = await rows("SELECT * FROM flags");
    await deskReply(key, "send", { lease: job.lease, passages: job.passages.map(({ id }) => ({ id, text: "Paper" })) }, 409, status);
    expect(await rows("SELECT * FROM events ORDER BY id")).toEqual(events);
    expect(await rows("SELECT * FROM ledger ORDER BY id")).toEqual(ledger);
    expect(await rows("SELECT * FROM english WHERE id = ?", job.round)).toEqual(round);
    expect(await rows("SELECT * FROM flags")).toEqual(flags);
    expect(await rows("SELECT ended_at FROM leases WHERE id = ?", job.lease)).toEqual([{ ended_at: null }]);
  }
  await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(source.collection).run();
  await refused(aKey, a, "project_paused");
  await noEnglishSend(a);
  await db.prepare("UPDATE projects SET state = 'open' WHERE id = ?").bind(source.collection).run();
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('false')) WHERE id = ?").bind(source.collection).run();
  await refused(aKey, a, "project_paused");
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('true')) WHERE id = ?").bind(source.collection).run();
  await db.prepare("UPDATE units SET settled_at = 101 WHERE document = ?").bind(doc.document).run();
  await refused(aKey, a, "source_changed");
  await db.prepare("UPDATE units SET settled_at = 100 WHERE document = ?").bind(doc.document).run();
  await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at) VALUES ('open-again', ?, ?, 'open', 0)`)
    .bind(doc.pages[0].page, source.collection).run();
  await refused(aKey, a, "source_changed");
  await db.prepare("DELETE FROM lines WHERE id = 'open-again'").run();
  await db.prepare("UPDATE english SET ready_at = 101 WHERE id = ?").bind(a.round).run();
  await refused(aKey, a, "source_changed");
  await db.prepare("UPDATE english SET ready_at = NULL, translation_a = (SELECT reading_a FROM units WHERE id = ?) WHERE id = ?")
    .bind(doc.pages[0].page, a.round).run();
  await refused(aKey, a, "slot_taken");
  await db.prepare("UPDATE english SET translation_a = NULL WHERE id = ?").bind(a.round).run();
  await sendJob(aKey, a, "Paper A ");
  const bKey = await translator("draft-b", "claude"), b = await deskReply(bKey);
  await db.prepare("UPDATE english SET a_owner = 'draft-b-owner', a_family = 'claude' WHERE id = ?").bind(a.round).run();
  await refused(bKey, b, "same_owner");
  await db.prepare("UPDATE english SET a_owner = 'draft-a-owner' WHERE id = ?").bind(a.round).run();
  await refused(bKey, b, "same_family");
  await db.prepare("UPDATE english SET a_family = 'gpt' WHERE id = ?").bind(a.round).run();
  await sendJob(bKey, b, "Paper B ");
  const cKey = await translator("arbiter", "gemini"), c = await deskReply(cKey);
  for (const side of ["a_family", "b_family"]) {
    await db.prepare(`UPDATE english SET ${side} = 'gemini' WHERE id = ?`).bind(a.round).run();
    await refused(cKey, c, "same_family");
    await db.prepare(`UPDATE english SET ${side} = ? WHERE id = ?`).bind(side === "a_family" ? "gpt" : "claude", a.round).run();
  }
  await sendJob(cKey, c, "Paper final ");
});

async function flagReviewer(handle: string) {
  const signed = await signedInPerson(testBindings, { handle, email: handle + "@example.org" });
  return { ...signed, browser: device(testBindings, signed.cookie) };
}

async function flagOffer(browser: Device, path = "/review/flag?lang=pt") {
  const response = await browser.get(path);
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  const html = await response.text();
  const fields = { flag: hidden(html, "flag"), decision: hidden(html, "decision"), lang: hidden(html, "lang") };
  expect(fields.decision).toMatch(/^[A-Za-z0-9_-]{22}$/);
  return { html, fields };
}

function flagResult(response: Response) {
  expect(response.status).toBe(303);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  const url = new URL(redirect(response), origin);
  expect(url.pathname).toBe("/review/flag");
  return url;
}

async function flagSnapshot() {
  return {
    events: await rows("SELECT * FROM events ORDER BY id"), ledger: await rows("SELECT * FROM ledger ORDER BY id"),
    flags: await rows("SELECT * FROM flags ORDER BY id"), english: await rows("SELECT * FROM english ORDER BY id"),
  };
}

it("Wrong language and own work bar a direct decision POST", async () => {
  const owners = [await flagReviewer("paper_x"), await flagReviewer("paper_y"), await flagReviewer("paper_w")];
  const outsider = await flagReviewer("paper_z");
  const { flags, source } = await flaggedRound({ owners: owners.map(o => o.person) });
  await db.prepare("UPDATE agents SET state = 'removed' WHERE owner = ?").bind(owners[1].person).run();
  const before = await flagSnapshot();
  const fields = { flag: flags[0], decision: randomId(16), lang: "es", answer: "a" };
  const wrong = flagResult(await outsider.browser.post("/review/flag", fields));
  expect(wrong.searchParams.get("refused")).toBe("wrong_language");
  expect(await (await outsider.browser.get(wrong.href)).text()).toContain("This flag is in another language.");
  for (const { browser } of owners) {
    const page = await browser.get("/review/flag?lang=pt");
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("These flags are on work your agents did. Someone else decides them.");
    const result = flagResult(await browser.post("/review/flag", { ...fields, decision: randomId(16), lang: "pt" }));
    expect(result.searchParams.get("refused")).toBe("own_work");
    expect(await (await browser.get(result.href)).text()).toContain("Your agents worked on this document. Someone else decides it.");
  }
  expect(await flagSnapshot()).toEqual(before);
  expect(await rows("SELECT id FROM events WHERE action = 'passage_decided'")).toEqual([]);
  expect(await rows("SELECT id FROM ledger WHERE work = 'bilingual_passage'")).toEqual([]);
  expect(await rows("SELECT status FROM flags WHERE collection = ?", source.collection)).toEqual([{ status: "open" }]);
});

it("Two answers produce one bilingual decision and award", async () => {
  const { flags, job } = await flaggedRound();
  const people = [await flagReviewer("paper_first"), await flagReviewer("paper_second")];
  await db.prepare("INSERT INTO teams (id, name) VALUES ('past-folders', 'Paper folders'), ('current-folders', 'Paper painters')").run();
  for (const { person } of people) {
    await db.prepare("UPDATE people SET team = 'past-folders', team_next = 'current-folders', team_next_from = 0 WHERE id = ?")
      .bind(person).run();
  }
  const offers = await Promise.all(people.map(p => flagOffer(p.browser)));
  expect(offers.map(o => o.fields.flag)).toEqual([flags[0], flags[0]]);
  const answers = ["a", "b"];
  const results = await Promise.all(people.map((p, n) => p.browser.post("/review/flag", { ...offers[n].fields, answer: answers[n] })));
  const urls = results.map(flagResult);
  const winner = urls.findIndex((url, index) => url.searchParams.get("done") === answers[index]);
  expect(winner).toBeGreaterThanOrEqual(0);
  expect(urls[1 - winner].searchParams.get("refused")).toBe("already_decided");
  expect(await (await people[1 - winner].browser.get(urls[1 - winner].href)).text()).toContain("Someone decided this flag first.");
  expect(await (await people[winner].browser.get(urls[winner].href)).text()).toContain("Recorded: translation " + answers[winner].toUpperCase() + " · <b>+20</b>");
  const events = await rows("SELECT id, at, person, item, ref, detail FROM events WHERE action = 'passage_decided'");
  expect(events).toEqual([{ id: expect.any(Number), at: expect.any(Number), person: people[winner].person,
    item: flags[0], ref: job.round, detail: JSON.stringify({ answer: answers[winner], lang: "pt" }) }]);
  expect(await rows("SELECT event, source, person, team, collection, work, unit, points, month, at, status FROM ledger WHERE work = 'bilingual_passage'"))
    .toEqual([{ event: events[0].id, source: events[0].id, person: people[winner].person,
      team: "current-folders", collection: job.project, work: "bilingual_passage", unit: flags[0], points: 20,
      month: new Date(Number(events[0].at) * 1000).toISOString().slice(0, 7), at: events[0].at, status: "counted" }]);
  expect(await rows("SELECT status, decision, closed_at FROM flags WHERE id = ?", flags[0]))
    .toEqual([{ status: "decided", decision: events[0].id, closed_at: events[0].at }]);
  const before = await flagSnapshot();
  const retry = flagResult(await people[winner].browser.post("/review/flag", { ...offers[winner].fields, answer: answers[1 - winner] }));
  expect(retry.searchParams.get("refused")).toBe("decision_reused");
  expect(await flagSnapshot()).toEqual(before);
  const identical = flagResult(await people[winner].browser.post("/review/flag", { ...offers[winner].fields, answer: answers[winner] }));
  expect(identical.searchParams.get("done")).toBe(answers[winner]);
  expect(await flagSnapshot()).toEqual(before);
});

it("makes a round ready only after its last open flag is decided", async () => {
  const { flags, job } = await flaggedRound({ text: "Papel cobre\n\nPapel prata" });
  const { person } = await flagReviewer("paper_finisher");
  expect(flags).toHaveLength(2);
  for (const [n, flag] of flags.entries()) {
    const result = await decideFlag(db, { flag, decision: randomId(16), person, lang: "pt", answer: "arbiter", at: 1000 + n });
    expect(result.status).toBe("decided");
    expect(await rows("SELECT ready_at FROM english WHERE id = ?", job.round)).toEqual([{ ready_at: n === 0 ? null : 1001 }]);
  }
  expect(await rows("SELECT points FROM ledger WHERE work = 'bilingual_passage' ORDER BY unit")).toEqual([{ points: 20 }, { points: 20 }]);
});

it("refuses a flag decision after a document page is held without writing anything", async () => {
  const { doc } = await flaggedRound(), reviewer = await flagReviewer("paper_guard");
  const { fields } = await flagOffer(reviewer.browser);
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(doc.pages[0].page).run();
  const before = await flagSnapshot();
  const url = flagResult(await reviewer.browser.post("/review/flag", { ...fields, answer: "arbiter" }));
  expect(url.searchParams.get("refused")).toBe("changed");
  expect(await (await reviewer.browser.get(url.href)).text()).toContain("The original changed after it was shown.");
  expect(await flagSnapshot()).toEqual(before);
});

it("checks written flag answers against the pinned marks and normalises line endings", async () => {
  const { flags } = await flaggedRound({ text: "Selo [outer [inner] tail]" });
  const reviewer = await flagReviewer("paper_writer"), { fields } = await flagOffer(reviewer.browser);
  const before = await flagSnapshot();
  for (const text of [" \t\r\n", "Seal", "Seal [mark]\u0000", "é".repeat(32_769) + "[mark]"]) {
    const response = await reviewer.browser.post("/review/flag", { ...fields, answer: "text", text });
    expect(response.status).toBe(422);
    expect(response.headers.get("Location")).toBeNull();
    expect(await response.text()).toContain("That answer was not recorded. A written answer keeps the original&#39;s number of marks.");
    expect(await flagSnapshot()).toEqual(before);
  }
  const text = "Seal [outer [inner] tail]\r\nEnd\r\tKept";
  const url = flagResult(await reviewer.browser.post("/review/flag", { ...fields, answer: "text", text }));
  expect(url.searchParams.get("done")).toBe("text");
  expect(await rows("SELECT detail FROM events WHERE action = 'passage_decided' AND item = ?", flags[0]))
    .toEqual([{ detail: JSON.stringify({ answer: "text", text: "Seal [outer [inner] tail]\nEnd\n\tKept", lang: "pt" }) }]);
});

it("skips a flag with a missing source object and logs only its id", async () => {
  const broken = await flaggedRound({ collection: "broken-flag-slips" });
  const healthy = await flaggedRound({ collection: "healthy-flag-slips" });
  await db.prepare("UPDATE flags SET opened_at = 1 WHERE id = ?").bind(broken.flags[0]).run();
  await bindings.SCANS.delete((await pin(broken.job.round)).source);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const reviewer = await flagReviewer("paper_skipper");
    const { fields } = await flagOffer(reviewer.browser);
    expect(fields.flag).toBe(healthy.flags[0]);
    expect(warn.mock.calls).toEqual([[broken.flags[0]]]);
    const empty = await reviewer.browser.get("/review/flag?lang=pt&skip=" + encodeURIComponent(healthy.flags[0]));
    expect(await empty.text()).toContain("No more flags for you in this language now.");
    expect(warn.mock.calls).toEqual([[broken.flags[0]], [broken.flags[0]]]);
    expect(await rows("SELECT status FROM flags ORDER BY id")).toEqual([{ status: "open" }, { status: "open" }]);
  } finally { warn.mockRestore(); }
});

it("shows the shared flag total and a gap on Review when the snapshot is missing", async () => {
  const reviewer = await flagReviewer("paper_counter");
  await db.prepare("INSERT OR REPLACE INTO totals (id, as_of, data) VALUES (1, ?, ?)")
    .bind(now(), '{"lines_waiting":3,"flags_waiting":27}').run();
  const read = vi.spyOn(totals, "readTotals");
  try {
    let html = await (await reviewer.browser.get("/review")).text();
    expect(html).toContain('Lines <span class="n">3</span>');
    expect(html).toContain('<a href="/review/flags">Translation flags <span class="n">27</span></a>');
    expect(html).not.toContain('class="wbar"');
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(testBindings.DB);
    await db.prepare("DELETE FROM totals WHERE id = 1").run();
    read.mockClear();
    html = await (await reviewer.browser.get("/review")).text();
    expect(html).toContain('Lines <span class="n">–</span>');
    expect(html).toContain('<a href="/review/flags">Translation flags <span class="n">–</span></a>');
    expect(html).not.toContain('class="wbar"');
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(testBindings.DB);
  } finally { read.mockRestore(); }
});

it("names a collection's language in full on the flag pages", async () => {
  const reviewer = await flagReviewer("paper_czech");
  await project("czech-slips", "cs");
  expect(await (await reviewer.browser.get("/review/flags")).text()).toContain('<option value="cs">Czech</option>');
});

it("declares distinct enabled languages and protects the flag routes", async () => {
  const reviewer = await flagReviewer("paper_languages");
  let response = await reviewer.browser.get("/review/flags");
  expect(response.status).toBe(200);
  expect(await response.text()).toContain("No collection needs English now.");
  for (const [n, language] of ["pt", "pt", "es", "fr", "de", "it", "ru", "ja", "zz", "en", "EN-us"].entries()) {
    await project("language-slips-" + n, language);
  }
  await project("disabled-slips", "nl");
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('false')) WHERE id = 'disabled-slips'").run();
  await project("paused-slips", "sv");
  await db.prepare("UPDATE projects SET state = 'paused' WHERE id = 'paused-slips'").run();
  response = await reviewer.browser.get("/review/flags");
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  const html = await response.text();
  expect(html).toContain("Which language do you read well, besides English?");
  expect(html).toContain('<form method="get" action="/review/flag"');
  expect(html).toContain('<select name="lang" id="lang"');
  expect([...html.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map(m => [m[1], m[2]]))
    .toEqual([["de", "German"], ["es", "Spanish"], ["fr", "French"], ["it", "Italian"],
      ["ja", "Japanese"], ["nl", "Dutch"], ["pt", "Portuguese"], ["ru", "Russian"], ["zz", "zz"]]);
  expect(html).toContain('type="submit">Start</button>');
  redirect(await reviewer.browser.get("/review/flag"), "/review/flags");
  const before = await flagSnapshot();
  for (const path of ["/review/flags", "/review/flag?lang=pt"]) {
    expect(await (await device(testBindings).get(path)).text()).toContain("Sign in to continue");
  }
  expect(await (await device(testBindings).post("/review/flag")).text()).toContain("Sign in to continue");
  const forbidden = await app.request(origin + "/review/flag", {
    method: "POST", headers: { Cookie: reviewer.cookie, Origin: "https://other.test" },
  }, testBindings);
  expect(forbidden.status).toBe(403);
  expect(await flagSnapshot()).toEqual(before);
});

it("shows the source, three anonymous texts, age and script-free flag controls", async () => {
  const { flags, job } = await flaggedRound(), reviewer = await flagReviewer("paper_viewer");
  await db.prepare("UPDATE flags SET opened_at = ? WHERE id = ?").bind(now() - 3 * 3600 - 12 * 60, flags[0]).run();
  const skips = Array.from({ length: 22 }, (_, n) => "skipped-" + n);
  const query = new URLSearchParams({ lang: "pt" });
  skips.forEach(id => query.append("skip", id));
  const { html, fields } = await flagOffer(reviewer.browser, "/review/flag?" + query);
  expect(fields.flag).toBe(flags[0]);
  for (const text of ["Which paper colour is written?", "Waiting 3 h 12 min", "Settled original", "Papel cobre",
    "Translation A", "<u>A</u>", "Translation B", "<u>B</u>", "The arbiter&#39;s English", "<u>English</u>"]) {
    expect(html).toContain(text);
  }
  expect(html).toContain('<div class="lbl">Settled original · <span>Portuguese</span></div><p class="otext" lang="pt">Papel cobre</p>');
  let readings = 0, buttons = 0;
  const readingTexts: string[] = [];
  await new HTMLRewriter().on(".tcard", { element(el) {
    readings++;
    if (el.tagName === "button") buttons++;
  }, text(chunk) { readingTexts.push(chunk.text); } }).transform(new Response(html)).text();
  expect(readings).toBe(3);
  expect(buttons).toBe(0);
  expect(readingTexts.join("")).not.toContain("Settled original");
  expect(html).toContain('<label class="qb" for="write-english">Write it</label>');
  expect(html).toContain('id="text" rows="3">Papel cobre English</textarea>');
  expect(html).toContain('name="answer" value="text">Record English</button>');
  expect(html).not.toContain("/assets/review/v1/review.js");
  expect(html.match(/<section[^>]*id="flags"[\s\S]*?<\/section>/)?.[0]).not.toMatch(/\sstyle=/);
  for (const word of ["gpt", "claude", "gemini", "flagged-slips-owner", "flag-agent-", "invented-translator"]) {
    expect(html).not.toContain(word);
  }
  expect([...html.matchAll(/name="skip" value="([^"]*)"/g)].map(m => m[1])).toEqual(skips.slice(-20));
  const href = html.match(/href="([^"]*)">Skip<\/a>/)?.[1].replaceAll("&amp;", "&");
  expect(href).toBeDefined();
  const skipUrl = new URL(href!, origin);
  expect(skipUrl.searchParams.getAll("skip")).toEqual([...skips, flags[0]].slice(-20));
  expect(await (await reviewer.browser.get(skipUrl.href)).text()).toContain("No more flags for you in this language now.");
  for (const [seconds, label] of [[12 * 60, "Waiting 12 min"], [48 * 3600, "Waiting 48 h 0 min"], [49 * 3600, "Waiting 2 d 1 h"]] as const) {
    await db.prepare("UPDATE flags SET opened_at = ? WHERE id = ?").bind(now() - seconds, flags[0]).run();
    expect((await flagOffer(reviewer.browser)).html).toContain(label);
  }
  const response = await reviewer.browser.post("/review/flag", { ...fields, answer: "arbiter", text: "Unused textarea",
    skip: "kept-skip" });
  const url = flagResult(response);
  expect(url.searchParams.get("done")).toBe("arbiter");
  expect(url.searchParams.get("lang")).toBe("pt");
  expect(url.searchParams.getAll("skip")).toEqual(["kept-skip"]);
  expect(await rows("SELECT detail FROM events WHERE action = 'passage_decided' AND ref = ?", job.round))
    .toEqual([{ detail: '{"answer":"arbiter","lang":"pt"}' }]);
});

it("records the rendered translation b answer and returns its shown english", async () => {
  const { doc, flags, job } = await flaggedRound(), reviewer = await flagReviewer("paper_choice");
  const { html, fields } = await flagOffer(reviewer.browser);
  const answers: { label: string; text: string; value: string | null }[] = [];
  await new HTMLRewriter()
    .on('.tcard', { element(el) { answers.push({ label: "", text: "", value: el.getAttribute("data-c") }); } })
    .on('.tcard .lbl', { text(chunk) { answers.at(-1)!.label += chunk.text; } })
    .on('.tcard .t', { text(chunk) { answers.at(-1)!.text += chunk.text; } })
    .transform(new Response(html)).text();
  for (const answer of answers) answer.label = answer.label.replaceAll("&#39;", "'");
  expect(answers.map(({ label, text }) => ({ label, text }))).toEqual([
    { label: "Translation A", text: "Papel cobre A" },
    { label: "Translation B", text: "Papel cobre B" },
    { label: "The arbiter's English", text: "Papel cobre English" },
  ]);
  const chosen = answers.find(answer => answer.label === "Translation B")!;
  const result = flagResult(await reviewer.browser.post("/review/flag", { ...fields, answer: chosen.value! }));
  expect(result.searchParams.get("done")).toBe("b");
  expect(await rows(`SELECT detail ->> '$.answer' AS answer FROM events
    WHERE kind = 'decision' AND action = 'passage_decided' AND item = ?`, flags[0]))
    .toEqual([{ answer: "b" }]);
  expect((await englishDocument(db, bindings.SCANS, doc.document))?.map(({ id, english }) => ({ id, english })))
    .toEqual([{ id: job.passages[0].id, english: chosen.text }]);
  expect(answers.map(({ value }) => value)).toEqual(["a", "b", "arbiter"]);
});

it("checks every flag object hash and serves a healthy flag after three broken ones", async () => {
  const { flags, job } = await flaggedRound({ text: "Papel um\n\nPapel dois\n\nPapel três" });
  const healthy = await flaggedRound({ collection: "healthy-hash-slips", text: "Papel quatro" });
  await db.prepare("UPDATE flags SET opened_at = 1 WHERE round = ?").bind(job.round).run();
  await db.prepare("UPDATE flags SET opened_at = 2 WHERE round = ?").bind(healthy.job.round).run();
  expect(flags).toHaveLength(3);
  const reviewer = await flagReviewer("paper_hashes");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const round = await db.prepare("SELECT translation_a, translation_b, arbitration FROM english WHERE id = ?")
      .bind(job.round).first<{ translation_a: number; translation_b: number; arbitration: number }>();
    const objects = [(await pin(job.round)).source];
    for (const event of [round!.translation_a, round!.translation_b, round!.arbitration]) {
      objects.push((await db.prepare(`SELECT s.detail ->> '$.texts' AS object FROM events w JOIN events s
        ON s.kind = 'lease' AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
        WHERE w.id = ?`).bind(event).first<string>("object"))!);
    }
    for (const object of objects) {
      const original = await (await bindings.SCANS.get(object))!.text();
      const changed = JSON.parse(original);
      if (Array.isArray(changed)) changed[0].text = "Changed English";
      else changed.passages[0].text = "Changed original";
      await bindings.SCANS.put(object, JSON.stringify(changed));
      warn.mockClear();
      const { html, fields } = await flagOffer(reviewer.browser);
      expect(fields.flag).toBe(healthy.flags[0]);
      expect(html).toContain("Which paper colour is written?");
      expect(html).toContain("Papel quatro");
      expect(warn.mock.calls).toEqual([[flags[0]]]);
      await bindings.SCANS.put(object, original);
    }
    expect((await flagOffer(reviewer.browser)).fields.flag).toBe(flags[0]);
    expect(await rows("SELECT status FROM flags ORDER BY id")).toEqual(Array(4).fill({ status: "open" }));
  } finally { warn.mockRestore(); }
});

it("rechecks flag source and project guards and refuses unknown flags", async () => {
  const { flags, doc, source } = await flaggedRound(), reviewer = await flagReviewer("paper_rechecks");
  const { fields } = await flagOffer(reviewer.browser);
  async function refused(reason: string) {
    const before = await flagSnapshot();
    const url = flagResult(await reviewer.browser.post("/review/flag", { ...fields, answer: "a" }));
    expect(url.searchParams.get("refused")).toBe(reason);
    expect(await flagSnapshot()).toEqual(before);
  }
  await db.prepare("UPDATE units SET settled_at = settled_at + 1 WHERE id = ?").bind(doc.pages[0].page).run();
  await refused("changed");
  await db.prepare("UPDATE units SET settled_at = settled_at - 1 WHERE id = ?").bind(doc.pages[0].page).run();
  await db.prepare("INSERT INTO lines (id, unit, collection, status, opened_at) VALUES ('reopened-source', ?, ?, 'open', 0)")
    .bind(doc.pages[0].page, source.collection).run();
  await refused("changed");
  await db.prepare("DELETE FROM lines WHERE id = 'reopened-source'").run();
  await db.prepare("UPDATE projects SET state = 'paused' WHERE id = ?").bind(source.collection).run();
  await refused("project_paused");
  const before = await flagSnapshot();
  const result = await decideFlag(db, { flag: flags[0] + "-absent", decision: randomId(16), person: reviewer.person, lang: "pt", answer: "a" });
  expect(result).toEqual({ status: "refused", reason: "unknown_flag" });
  expect(await flagSnapshot()).toEqual(before);
});

it("matches a flag receipt to the person, flag, answer, text and language", async () => {
  const { flags } = await flaggedRound({ text: "Papel cobre\n\nPapel prata" });
  const reviewer = await flagReviewer("paper_receipt"), other = await flagReviewer("paper_other");
  const input = { flag: flags[0], decision: randomId(16), person: reviewer.person, lang: "pt", answer: "text" as const, text: "Copper paper" };
  const receipt = await decideFlag(db, input);
  expect(receipt.status).toBe("decided");
  const before = await flagSnapshot();
  for (const change of [{ person: other.person }, { flag: flags[1] }, { answer: "arbiter" as const, text: undefined },
    { text: "Silver paper" }, { lang: "es" }]) {
    expect(await decideFlag(db, { ...input, ...change })).toEqual({ status: "refused", reason: "decision_reused" });
    expect(await flagSnapshot()).toEqual(before);
  }
  expect(await decideFlag(db, input)).toEqual(receipt);
  expect(await flagSnapshot()).toEqual(before);
});

it("rejects malformed flag answers and aborts for missing or deleted people", async () => {
  const { flags } = await flaggedRound(), reviewer = await flagReviewer("paper_invalid");
  const input = { flag: flags[0], decision: randomId(16), person: reviewer.person, lang: "pt", answer: "a" as const };
  const before = await flagSnapshot();
  for (const change of [{ answer: "unknown" }, { decision: "short" }, { decision: "x".repeat(23) },
    { answer: "text", text: 12 }, { answer: "text", text: undefined }, { text: "Extra text" }]) {
    await expect(decideFlag(db, { ...input, ...change } as Parameters<typeof decideFlag>[1])).rejects.toThrow("bad_answer");
    expect(await flagSnapshot()).toEqual(before);
  }
  await expect(decideFlag(db, { ...input, person: "absent-person" })).rejects.toThrow("NOT NULL constraint failed: events.idem_key");
  expect(await flagSnapshot()).toEqual(before);
  await db.prepare("UPDATE people SET deleted_at = 123 WHERE id = ?").bind(reviewer.person).run();
  await expect(decideFlag(db, input)).rejects.toThrow("NOT NULL constraint failed: events.idem_key");
  expect(await flagSnapshot()).toEqual(before);
});

it("Only changed passages get new work and carried English keeps its source revision", async () => {
  const page = "invented-page";
  const lines = ["Um", "Dois", "Três", "Quatro", "", "Seis", "Sete", "", "Nove", "Dez"];
  const original = await blocks([{ page, text: lines.join("\n") }]);
  expect(original.map(({ id, lines }) => ({ id, lines }))).toEqual([
    { id: page + "/l1", lines: [1, 4] }, { id: page + "/l6", lines: [6, 7] }, { id: page + "/l9", lines: [9, 10] },
  ]);
  const previous = [{ round: "earlier", passages: original }];
  const edit = await blocks([{ page, text: lines.map((line, n) => n === 1 ? "Dois editado" : line).join("\n") }]);
  expect(dueBlocks(previous, edit)).toEqual({ due: [edit[0]], carried: [
    { block: edit[1], round: "earlier" }, { block: edit[2], round: "earlier" },
  ] });
  const inserted = await blocks([{ page, text: [...lines.slice(0, 7), "Oito novo", ...lines.slice(7)].join("\n") }]);
  expect(inserted.map(b => [b.id, b.text])).toEqual([
    [page + "/l1", "Um\nDois\nTrês\nQuatro"], [page + "/l6", "Seis\nSete\nOito novo"], [page + "/l10", "Nove\nDez"],
  ]);
  expect(dueBlocks(previous, inserted)).toEqual({ due: inserted.slice(1), carried: [{ block: inserted[0], round: "earlier" }] });
  const removed = await blocks([{ page, text: lines.filter((_, n) => n !== 5).join("\n") }]);
  expect(removed.map(b => [b.id, b.text])).toEqual([
    [page + "/l1", "Um\nDois\nTrês\nQuatro"], [page + "/l6", "Sete"], [page + "/l8", "Nove\nDez"],
  ]);
  const result = dueBlocks(previous, removed);
  expect(result).toEqual({ due: removed.slice(1), carried: [{ block: removed[0], round: "earlier" }] });
  expect([...result.due, ...result.carried.map(c => c.block)].map(b => b.id)).not.toContain(page + "/l9");
  expect(dueBlocks([...previous, { round: "later", passages: original }], original))
    .toEqual({ due: [], carried: original.map(block => ({ block, round: "later" })) });
});

it("A flag survives the sweep, ages and leaves source-line counts alone", async () => {
  const { key, job, source } = await arbitrationJob();
  const pending = await document(source, 2, 1);
  await addPage(pending.pages[0], ["Papel azul", "Papel verde"], 1, 200);
  await publishTotals(db, now());
  const before = (await readTotals(db, ["lines_waiting"])).values;
  expect(before).toEqual({ lines_waiting: 1 });
  const sent = await deskReply(key, "send", { lease: job.lease, passages: job.passages.map(({ id }) => ({
    id, text: "Copper paper", question: "Which colour?",
  })) }, 200, "received");
  const opened = (await db.prepare("SELECT at FROM events WHERE id = ?").bind(sent.receipt).first<number>("at"))!;
  const flag = job.round + ":" + job.passages[0].id;
  const held = await flaggedRound({ collection: "held-hour-slips" });
  await db.prepare("UPDATE flags SET opened_at = ? WHERE id = ?").bind(opened - 100, held.flags[0]).run();
  await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(held.doc.pages[0].page).run();
  // This existing person-facing scenario starts after the flag's third check.
  await db.prepare("UPDATE flags SET third = (SELECT arbitration FROM english WHERE id = flags.round) WHERE round = ?")
    .bind(job.round).run();
  await moonDust(db, opened + 3600);
  await publishTotals(db, opened + 3600);
  const reviewer = await flagReviewer("paper_hour");
  const offer = await flagOffer(reviewer.browser);
  expect(offer.fields.flag).toBe(flag);
  const skip = offer.html.match(/href="([^"]*)">Skip<\/a>/)?.[1].replaceAll("&amp;", "&");
  expect(typeof skip).toBe("string");
  const skipped = await reviewer.browser.get(skip!);
  expect(skipped.status).toBe(200);
  expect(await skipped.text()).toContain("No more flags for you in this language now.");
  expect(await rows("SELECT status, opened_at, closed_at, decision FROM flags WHERE id = ?", flag))
    .toEqual([{ status: "open", opened_at: opened, closed_at: null, decision: null }]);
  expect((await readTotals(db, ["flags_waiting", "flags_oldest_wait", "english_waiting", "english_oldest_wait", "lines_waiting"])).values)
    .toEqual({ flags_waiting: 1, flags_oldest_wait: 3600, english_waiting: 1, english_oldest_wait: opened + 3500, ...before });
  const first = await document(source, 3, 1), reader = await translator("first-reader", "gpt");
  const reading = await deskReply(reader, "ask", { project: source.collection });
  expect([reading.kind, reading.document]).toEqual(["reading", first.document]);
});

it("Changed rights or a reopened original block send, decision and readiness", async () => {
  const flagged = await flaggedRound({ collection: "rights-flag-slips" });
  const source = await project("rights-lease-slips", "pt"), doc = await settled(source);
  const key = await translator(), job = await deskReply(key, "ask", { project: source.collection });
  const reviewer = await flagReviewer("paper_rights"), { fields } = await flagOffer(reviewer.browser);
  for (const page of [doc.pages[0].page, flagged.doc.pages[0].page]) {
    await db.prepare("UPDATE units SET text_use = 'held' WHERE id = ?").bind(page).run();
  }
  const before = await flagSnapshot();
  expect(await deskReply(key, "ask", {}, 409, "source_changed")).toEqual({
    version: job.version, status: "source_changed", lease: job.lease, kind: "translation", document: doc.document, round: job.round,
  });
  expect(await deskReply(key, "send", { lease: job.lease, passages: job.passages }, 409, "source_changed"))
    .toEqual({ version: job.version, status: "source_changed" });
  expect(flagResult(await reviewer.browser.post("/review/flag", { ...fields, answer: "b" })).searchParams.get("refused"))
    .toBe("changed");
  expect(await flagSnapshot()).toEqual(before);
  await noEnglishSend(job);
  expect(await rows("SELECT ready_at FROM english ORDER BY id")).toEqual([{ ready_at: null }, { ready_at: null }]);
  expect(await englishDocument(db, bindings.SCANS, doc.document)).toBeNull();
  expect(await englishDocument(db, bindings.SCANS, flagged.doc.document)).toBeNull();
});

it("The last flag makes English ready without E6 or a finished count", async () => {
  const { key, job, doc } = await arbitrationJob("Papel cobre\n\nPapel prata\n\nPapel azul");
  await deskReply(key, "send", { lease: job.lease, passages: job.passages.map(({ id }, n) => ({
    id, text: "Arbiter paper " + n, ...(n < 2 ? { question: "Which paper?" } : {}),
  })) }, 200, "received");
  // This existing person-facing scenario starts after the flag's third check.
  await db.prepare("UPDATE flags SET third = (SELECT arbitration FROM english WHERE id = flags.round) WHERE round = ?")
    .bind(job.round).run();
  const reviewer = await flagReviewer("paper_pair");
  await publishTotals(db, now());
  const finished = (await readTotals(db, ["documents_finished"])).values;
  expect(finished).toEqual({ documents_finished: 0 });
  const first = await flagOffer(reviewer.browser);
  expect(first.fields.flag).toBe(job.round + ":" + job.passages[0].id);
  expect(flagResult(await reviewer.browser.post("/review/flag", { ...first.fields, answer: "b" })).searchParams.get("done"))
    .toBe("b");
  expect(await englishDocument(db, bindings.SCANS, doc.document)).toBeNull();
  const second = await flagOffer(reviewer.browser);
  expect(second.fields.flag).toBe(job.round + ":" + job.passages[1].id);
  expect(flagResult(await reviewer.browser.post("/review/flag", { ...second.fields, answer: "text", text: "Silver paper written" }))
    .searchParams.get("done")).toBe("text");
  const ready = await rows("SELECT ready_at FROM english WHERE id = ?", job.round);
  expect(ready).toEqual([{ ready_at: expect.any(Number) }]);
  const before = await flagSnapshot();
  const pair = await englishDocument(db, bindings.SCANS, doc.document);
  const original = await blocks([{ page: doc.pages[0].page, text: "Papel cobre\n\nPapel prata\n\nPapel azul" }]);
  const pinned = await pin(job.round);
  const revision = await db.prepare("SELECT reading_b FROM units WHERE id = ?").bind(doc.pages[0].page).first<number>("reading_b");
  const { results: slots } = await db.prepare(`SELECT w.id AS event, w.agent, w.family, w.model, w.person,
      s.detail ->> '$.texts' AS object, s.detail ->> '$.passages' AS hashes
    FROM english e JOIN events w ON w.id IN (e.translation_a, e.translation_b, e.arbitration)
    JOIN events s ON s.kind = 'lease' AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
    WHERE e.id = ? ORDER BY w.id`).bind(job.round).all<{
      event: number; agent: string; family: string; model: string; person: string; object: string; hashes: string;
    }>();
  const objectHashes = await Promise.all(slots.map(async slot =>
    hash(await (await bindings.SCANS.get(slot.object))!.text())));
  const decisions = await rows(`SELECT id AS event, person, detail ->> '$.answer' AS answer, detail ->> '$.text' AS text
    FROM events WHERE action = 'passage_decided' ORDER BY id`);
  expect(pair).toEqual(original.map(({ text, marks, ...block }, n) => ({
    ...block, source: text, english: ["Copper sheet 0", "Silver paper written", "Arbiter paper 2"][n], round: job.round, revision,
    evidence: {
      source: { object: pinned.source, sha256: pinned.source.slice(-69, -5) },
      ...Object.fromEntries(slots.map(({ hashes, ...slot }, i) => [["a", "b", "arbiter"][i], {
        ...slot, sha256: objectHashes[i], passage_sha256: JSON.parse(hashes)[block.id],
      }])),
      ...(n < 2 ? { decision: decisions[n] } : {}),
    },
  })));
  expect(await flagSnapshot()).toEqual(before);
  expect(await rows("SELECT id FROM events WHERE kind = 'finished'")).toEqual([]);
  await publishTotals(db, now());
  expect((await readTotals(db, ["documents_finished"])).values).toEqual(finished);
});

it("waits when a ready round still has an open flag", async () => {
  const { job, doc, flags } = await flaggedRound();
  await db.prepare("UPDATE english SET ready_at = 301 WHERE id = ?").bind(job.round).run();
  expect(await rows("SELECT status FROM flags WHERE id = ?", flags[0])).toEqual([{ status: "open" }]);
  expect(await rows("SELECT ready_at FROM english WHERE id = ?", job.round)).toEqual([{ ready_at: 301 }]);
  expect(await englishDocument(db, bindings.SCANS, doc.document)).toBeNull();
});

it("refuses slot evidence from another round", async () => {
  const { key, job, doc } = await arbitrationJob();
  await sendJob(key, job, "Final paper ");
  expect(await englishDocument(db, bindings.SCANS, doc.document)).not.toBeNull();
  const later = "eeeeeeeeeeeeeeeeeeeeee";
  await db.prepare(`INSERT INTO english (id, document, collection, opened_at, passages, pages, source,
      translation_a, translation_b, arbitration, ready_at)
    SELECT ?, document, collection, opened_at + 1, passages, pages, source,
      translation_a, translation_b, arbitration, ready_at FROM english WHERE id = ?`)
    .bind(later, job.round).run();
  await expect(englishDocument(db, bindings.SCANS, doc.document)).rejects.toThrow(later);
});

it("refuses slot evidence with the wrong action", async () => {
  const { key, job, doc } = await arbitrationJob();
  await sendJob(key, job, "Final paper ");
  const events = (await db.prepare("SELECT translation_a, translation_b, arbitration FROM english WHERE id = ?")
    .bind(job.round).first<{ translation_a: number; translation_b: number; arbitration: number }>())!;
  for (const slot of ["translation_a", "translation_b", "arbitration"] as const) {
    const wrong = slot === "arbitration" ? events.translation_a : events.arbitration;
    await db.prepare(`UPDATE english SET ${slot} = ? WHERE id = ?`).bind(wrong, job.round).run();
    await expect(englishDocument(db, bindings.SCANS, doc.document)).rejects.toThrow(job.round);
    await db.prepare(`UPDATE english SET ${slot} = ? WHERE id = ?`).bind(events[slot], job.round).run();
  }
  expect(await englishDocument(db, bindings.SCANS, doc.document)).not.toBeNull();
});

it("throws when a ready round's source or slot object is missing or changed", async () => {
  const { key, job, doc } = await arbitrationJob();
  await sendJob(key, job, "Final paper ");
  const events = await rows("SELECT translation_a, translation_b, arbitration FROM english WHERE id = ?", job.round);
  const objects = [(await pin(job.round)).source];
  for (const event of Object.values(events[0])) {
    objects.push((await db.prepare(`SELECT s.detail ->> '$.texts' AS object FROM events w JOIN events s
      ON s.kind = 'lease' AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
      WHERE w.id = ?`).bind(event).first<string>("object"))!);
  }
  const before = await flagSnapshot();
  for (const object of objects) {
    const bytes = await (await bindings.SCANS.get(object))!.text();
    await bindings.SCANS.put(object, bytes + " ");
    await expect(englishDocument(db, bindings.SCANS, doc.document)).rejects.toThrow(job.round);
    await bindings.SCANS.delete(object);
    await expect(englishDocument(db, bindings.SCANS, doc.document)).rejects.toThrow(job.round);
    await bindings.SCANS.put(object, bytes);
  }
  expect((await englishDocument(db, bindings.SCANS, doc.document))?.map(p => p.english)).toEqual(["Final paper 0"]);
  expect(await flagSnapshot()).toEqual(before);
});

it("uses the latest ready round's source revision and waits for any unfinished round", async () => {
  const { key, job, doc } = await arbitrationJob();
  await sendJob(key, job, "Final paper ");
  const later = "eeeeeeeeeeeeeeeeeeeeee", pinned = await pin(job.round);
  const source = await (await bindings.SCANS.get(pinned.source))!.json<{ pages: { revision: number }[] }>();
  source.pages[0].revision = 4321;
  const json = JSON.stringify(source), object = `english/${later}-${await hash(json)}.json`;
  await bindings.SCANS.put(object, json);
  await db.prepare(`INSERT INTO english (id, document, collection, opened_at, passages, pages, source, ready_at)
    SELECT ?, document, collection, opened_at + 1, passages, pages, ?, ready_at
    FROM english WHERE id = ?`).bind(later, object, job.round).run();
  const events = (await db.prepare("SELECT translation_a, translation_b, arbitration FROM english WHERE id = ?")
    .bind(job.round).first<{ translation_a: number; translation_b: number; arbitration: number }>())!;
  for (const slot of ["translation_a", "translation_b", "arbitration"] as const) {
    const lease = randomId(16);
    // Each round has fresh submitted and work events; the immutable object can be reused.
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, collection, document, ref, detail)
      SELECT s.at, s.kind, s.action, ?, s.person, s.agent, s.family, s.model, s.collection, s.document, ?, s.detail
      FROM events w JOIN events s ON s.kind = 'lease' AND s.action = 'submitted'
        AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
      WHERE w.id = ?`).bind(lease + ":ended", lease, events[slot]).run();
    const event = await db.prepare(`INSERT INTO events
      (at, kind, action, idem_key, person, agent, family, model, collection, document, ref, n, detail)
      SELECT at, kind, action, ?, person, agent, family, model, collection, document, ?, n, detail
      FROM events WHERE id = ? RETURNING id`).bind("attempt:" + lease, later, events[slot]).first<number>("id");
    await db.prepare(`UPDATE english SET ${slot} = ? WHERE id = ?`).bind(event!, later).run();
  }
  const pair = await englishDocument(db, bindings.SCANS, doc.document);
  expect(pair?.map(({ round, revision, english, evidence }) => ({ round, revision, english, source: evidence.source })))
    .toEqual([{ round: later, revision: 4321, english: "Final paper 0", source: { object, sha256: await hash(json) } }]);
  await db.prepare("INSERT INTO english (id, document, collection, opened_at) VALUES ('ffffffffffffffffffffff', ?, ?, 300)")
    .bind(doc.document, job.project).run();
  expect(await englishDocument(db, bindings.SCANS, doc.document)).toBeNull();
  await db.prepare("UPDATE english SET ready_at = 301 WHERE id = 'ffffffffffffffffffffff'").run();
  expect(await englishDocument(db, bindings.SCANS, doc.document)).toEqual(pair);
  await db.prepare("UPDATE english SET passages = '[]' WHERE document = ?").bind(doc.document).run();
  expect(await englishDocument(db, bindings.SCANS, doc.document)).toBeNull();
});


it("Broken rounds cost one pass each", async () => {
  const broken = await flaggedRound({ collection: "broken-round-flags", text: "Papel um\n\nPapel dois" });
  const healthy = await flaggedRound({ collection: "healthy-round-flag" });
  expect(broken.flags).toHaveLength(2);
  await db.prepare("UPDATE flags SET opened_at = 1 WHERE round = ?").bind(broken.job.round).run();
  await db.prepare("UPDATE flags SET opened_at = 2 WHERE round = ?").bind(healthy.job.round).run();
  const object = await db.prepare(`SELECT s.detail ->> '$.texts' AS object
    FROM english e JOIN events w ON w.id = e.translation_a
    JOIN events s ON s.kind = 'lease' AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
    WHERE e.id = ?`).bind(broken.job.round).first<string>("object");
  expect(object).not.toBeNull();
  await bindings.SCANS.delete(object!);
  const reviewer = await flagReviewer("round_skipper");
  const get = vi.spyOn(testBindings.SCANS, "get"), warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const { fields } = await flagOffer(reviewer.browser);
    expect(fields.flag).toBe(healthy.flags[0]);
    expect(get.mock.calls.filter(([key]) => key === object)).toHaveLength(1);
    expect(warn.mock.calls).toEqual([[broken.flags[0]]]);
    get.mockClear();
    warn.mockClear();
    const skipped = await reviewer.browser.get("/review/flag?lang=pt&skip=" + encodeURIComponent(healthy.flags[0]));
    expect(await skipped.text()).toContain("No more flags for you in this language now.");
    expect(get.mock.calls.filter(([key]) => key === object)).toHaveLength(1);
    expect(warn.mock.calls).toEqual([[broken.flags[0]]]);
    expect(await rows("SELECT status FROM flags ORDER BY id")).toEqual(Array(3).fill({ status: "open" }));
  } finally { get.mockRestore(); warn.mockRestore(); }
});

it("refuses a round whose translation slots name the same event", async () => {
  const { key, job } = await arbitrationJob();
  await db.prepare("UPDATE english SET translation_b = translation_a WHERE id = ?").bind(job.round).run();
  const before = await flagSnapshot();
  await deskReply(key, "send", { lease: job.lease,
    passages: job.passages.map(({ id }) => ({ id, text: "English paper" })) }, 409, "slot_taken");
  expect(await flagSnapshot()).toEqual(before);
  await deskReply(key, "return", { lease: job.lease, reason: "other" }, 200, "returned");
  await translator("fresh-arbiter", "gemini");
  expect(await db.prepare(englishChoiceSql).bind(now(), job.project, "fresh-arbiter", "[]").first()).toBeNull();
});

it("reads translation evidence only for its round and action", async () => {
  const { job } = await flaggedRound();
  const slots = (await db.prepare("SELECT translation_a, arbitration FROM english WHERE id = ?")
    .bind(job.round).first<{ translation_a: number; arbitration: number }>())!;
  expect(await readTranslation(db, bindings.SCANS, slots.translation_a, job.round, "translation")).not.toBeNull();
  expect(await readTranslation(db, bindings.SCANS, slots.arbitration, job.round, "arbitration")).not.toBeNull();
  const get = vi.spyOn(bindings.SCANS, "get");
  try {
    expect(await readTranslation(db, bindings.SCANS, slots.translation_a, "another-round", "translation")).toBeNull();
    expect(await readTranslation(db, bindings.SCANS, slots.translation_a, job.round, "arbitration")).toBeNull();
    expect(await readTranslation(db, bindings.SCANS, slots.arbitration, job.round, "translation")).toBeNull();
    expect(get).not.toHaveBeenCalled();
  } finally { get.mockRestore(); }
});

it("A flag in the settling screen", async () => {
  const first = await flaggedRound({ collection: "local-name-flags", question: "translate it or keep the local name?",
    translations: ["the sucker", "chupa-chupa", "chupa-chupa"] });
  const second = await flaggedRound({ collection: "next-name-flags" });
  await db.prepare("UPDATE flags SET opened_at = ? WHERE round = ?").bind(now() - 180, first.job.round).run();
  await publishTotals(db, now());
  const reviewer = await flagReviewer("local_names"), offer = await flagOffer(reviewer.browser);
  expect(offer.fields.flag).toBe(first.flags[0]);
  expect(offer.html).toContain('href="/review/flags" aria-current="page">Translation flags <span class="n">2</span>');
  expect(offer.html).toContain(`Portuguese → English · ${first.job.passages[0].id} · Waiting 3 min`);
  expect(offer.html).toContain('<h1>translate it or keep the local name?</h1>');
  expect(offer.html).toContain('<span class="ptsb">20 pts</span>');
  expect(offer.html.replace(/<[^>]*>/g, '')).toContain('Settled original · Portuguese');
  expect(offer.html).toContain('<u>sucker</u>');
  expect(offer.html).not.toContain("<script");
  expect(offer.html).toContain("TRANSLATION FLAG");
  const flagMarkup = offer.html.match(/<section\b[^>]*\bid="flags"[^>]*>[\s\S]*?<\/section>/)![0];
  expect(flagMarkup).not.toMatch(/<(?:script|details)\b/);
  const skip = offer.html.match(/href="([^"]*)">Skip<\/a>/)![1].replaceAll("&amp;", "&");
  const skipped = await flagOffer(reviewer.browser, skip);
  expect(skipped.fields.flag).toBe(second.flags[0]);
  expect(skipped.html).toContain('Skipped. The flag goes to someone else.');
  const url = flagResult(await reviewer.browser.post("/review/flag", { ...skipped.fields, answer: "a" }));
  expect(url.searchParams.get("done")).toBe("a");
  expect(await (await reviewer.browser.get(url.href)).text()).toContain('Recorded: translation A · <b>+20</b>');
});

it("A refused written answer keeps the typed text", async () => {
  const { flags } = await flaggedRound({ text: "Papel [illegible]" });
  const reviewer = await flagReviewer("kept_english"), { fields } = await flagOffer(reviewer.browser);
  const before = await flagSnapshot(), typed = 'Paper <unmarked> & "mine"';
  const response = await reviewer.browser.post("/review/flag", { ...fields, answer: "text", text: typed });
  expect(response.status).toBe(422);
  expect(response.headers.get("Location")).toBeNull();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  const html = await response.text();
  expect(hidden(html, "flag")).toBe(flags[0]);
  expect(html).toMatch(/<input[^>]*id="write-english"[^>]*checked/);
  expect(html).toContain('<label for="write-english" class="btn btn-quiet btn-sm">Cancel</label>');
  let value = "";
  await new HTMLRewriter().on('textarea', { text(chunk) { value += chunk.text; } }).transform(new Response(html)).text();
  expect(value.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&amp;", "&")).toBe(typed);
  expect(html).toContain('<div class="toast" data-refused="bad_answer" role="status">That answer was not recorded. A written answer keeps the original&#39;s number of marks.</div>');
  expect(await flagSnapshot()).toEqual(before);
});

it("selects the flag queue on both pages and leaves a gap after a failed totals read", async () => {
  await flaggedRound();
  const reviewer = await flagReviewer("flag_tabs");
  await publishTotals(db, now());
  // Flags, Disputes and Science have no script: the theme link itself keeps the choice, and only a real one.
  for (const path of ["/review/flags", "/review/disputes", "/review/science"]) {
    for (const theme of ["dark", "light"]) expect((await reviewer.browser.get(path + "?theme=" + theme)).headers.get("Set-Cookie"))
      .toBe(`theme=${theme}; Max-Age=31536000; Path=/; Secure; SameSite=Lax`);
    for (const query of ["", "?theme=other"]) expect((await reviewer.browser.get(path + query)).headers.get("Set-Cookie") ?? "").not.toContain("theme=");
  }
  for (const path of ["/review/flags", "/review/flag?lang=pt"]) {
    const html = await (await reviewer.browser.get(path)).text();
    expect(html).toContain('href="/review/flags" aria-current="page">Translation flags <span class="n">1</span>');
    expect(html).toContain("TRANSLATION FLAG");
    expect(html).toContain("Your choice is final when you submit it.");
    expect(html).not.toContain("Undo, for 5 s");
    expect(html).toContain("browser’s access key");
    for (const line of ["Zoom on the line", "Move the outline a line", "Can’t find the line"]) expect(html).not.toContain(line);
    expect(html).not.toMatch(/<header|<footer|<script|class="tabs"/);
    expect(html).toContain('/assets/review/v7/review.css');
    expect(html).not.toContain('/assets/review/v1/');
    expect(html).not.toMatch(/\/assets\/review\/v[12]\/review\.js/);
    const flagMarkup = html.match(/<section\b[^>]*\bid="flags"[^>]*>[\s\S]*?<\/section>/)![0];
    expect(flagMarkup).not.toMatch(/<(?:script|details)\b/);
    expect(html).not.toContain('Translation flags waiting');
  }
  const prepare = testBindings.DB.prepare.bind(testBindings.DB);
  const failure = vi.spyOn(testBindings.DB, "prepare").mockImplementation(sql => {
    if (sql === "SELECT as_of, data FROM totals WHERE id = 1") throw new Error("Totals unavailable");
    return prepare(sql);
  });
  try {
    for (const path of ["/review/flags", "/review/flag?lang=pt"]) {
      expect(await (await reviewer.browser.get(path)).text()).toContain('href="/review/flags" aria-current="page">Translation flags <span class="n">–</span>');
    }
  } finally { failure.mockRestore(); }
});

it("underlines only words absent from both pairwise word subsequences", async () => {
  await flaggedRound({ translations: ["shared alpha together", "shared beta together", "shared gamma"] });
  const { html } = await flagOffer((await flagReviewer("word_comparison")).browser);
  const cards: { text: string; underlined: string[] }[] = [];
  await new HTMLRewriter()
    .on('.tcard', { element() { cards.push({ text: "", underlined: [] }); } })
    .on('.tcard .t', { text(chunk) { cards.at(-1)!.text += chunk.text; } })
    .on('.tcard u', { element() { cards.at(-1)!.underlined.push(""); }, text(chunk) {
      const underlined = cards.at(-1)!.underlined;
      underlined[underlined.length - 1] += chunk.text;
    } }).transform(new Response(html)).text();
  expect(cards).toEqual([
    { text: "shared alpha together", underlined: ["alpha"] },
    { text: "shared beta together", underlined: ["beta"] },
    { text: "shared gamma", underlined: ["gamma"] },
  ]);
  expect(html).toContain('<div class="tf-bar"><span>The original is settled; only the English is in question.</span></div>');
  expect(html).not.toContain('<mark>');
});

it("uses ordered word matches rather than word membership and preserves whitespace", async () => {
  await flaggedRound({ translations: ["one\t two\nthree", "two one three", "two one three"] });
  const { html } = await flagOffer((await flagReviewer("word_order")).browser);
  // The deterministic LCS keeps 'one three'; 'two' occurs in all cards but is out of order in A.
  expect(html).toContain('<p class="t">one\t <u>two</u>\nthree</p>');
});

it("renders read-only cards, outline answers and a checkbox editor with a Cancel label", async () => {
  await flaggedRound();
  const { html } = await flagOffer((await flagReviewer("flag_controls")).browser);
  for (const [value, label] of [["a", "Translation A"], ["b", "Translation B"], ["arbiter", "The arbiter&#39;s English"]]) {
    expect(html).toContain(`class="btn btn-outline" type="submit" name="answer" value="${value}">${label}</button>`);
  }
  expect(html).toContain('<input type="checkbox" class="sr-only" id="write-english"');
  expect(html).toContain('<label class="qb" for="write-english">Write it</label>');
  expect(html).toContain('<div class="edit write"><label for="text">Write English</label>');
  expect(html).toContain('<textarea name="text" id="text" rows="3">Papel cobre English</textarea>');
  expect(html).toContain('<label for="write-english" class="btn btn-quiet btn-sm">Cancel</label>');
  expect(html).toContain('name="answer" value="text">Record English</button>');
  const skip = new URL(html.match(/href="([^"]*)">Skip<\/a>/)![1].replaceAll("&amp;", "&"), origin);
  expect(skip.searchParams.get("skipped")).toBe("1");
  const flagMarkup = html.match(/<section\b[^>]*\bid="flags"[^>]*>[\s\S]*?<\/section>/)![0];
  expect(flagMarkup).not.toContain('<details');
});

it.each([["a", "translation A"], ["b", "translation B"], ["arbiter", "the arbiter&#39;s English"], ["text", "your English"]])(
  "shows the recorded toast for done=%s", async (answer, label) => {
    await flaggedRound();
    const reviewer = await flagReviewer("toast_" + answer), { fields } = await flagOffer(reviewer.browser);
    const url = flagResult(await reviewer.browser.post("/review/flag", { ...fields, answer, text: "Written English" }));
    expect(url.searchParams.get("done")).toBe(answer);
    expect(await (await reviewer.browser.get(url.href)).text()).toContain(`<div class="toast" role="status">Recorded: ${label} · <b>+20</b></div>`);
  });

it("puts declaration and undrawn empty states in the drawn card", async () => {
  const reviewer = await flagReviewer("flag_states");
  let html = await (await reviewer.browser.get("/review/flags")).text();
  expect(html).toContain('<div class="state-card"><h1>No collection needs English now.</h1></div>');
  const own = await flaggedRound({ owners: [reviewer.person] });
  html = await (await reviewer.browser.get("/review/flags")).text();
  expect(html).toContain('<div class="state-card"><h1>Which language do you read well, besides English?</h1>');
  expect(html).toContain('<option value="pt">Portuguese</option>');
  expect(html).toContain('type="submit">Start</button>');
  html = await (await reviewer.browser.get("/review/flag?lang=pt")).text();
  expect(html).toContain('<div class="state-card"><h1>These flags are on work your agents did. Someone else decides them.</h1></div>');
  await db.prepare("UPDATE flags SET status = 'decided' WHERE id = ?").bind(own.flags[0]).run();
  html = await (await reviewer.browser.get("/review/flag?lang=pt&skipped=1")).text();
  expect(html).toContain('<div class="state-card"><h1>No more flags for you in this language now.</h1></div>');
  expect(html).toContain('<div id="toast"><div class="toast" role="status">Skipped. The flag goes to someone else.</div></div>');
});
