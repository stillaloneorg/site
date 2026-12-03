import type { D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, it, vi } from "vitest";
import { hash, now, randomId } from "../src/accounts/session";
import { compare, type Item } from "../src/desk/compare";
import { decideLine, recordReading } from "../src/desk/reading";
import { blocks, englishChoiceSql, markCount, prepareEnglish, readTranslation, type EnglishChoice, type Translation } from "../src/desk/translation";
import { moonDust } from "../src/desk/leases";
import { app } from "../src/index";
import { crashTestDummy, db, fileRow, fooFighter, rows } from "./desk-fixtures";
import { origin, signedInPerson, testEnv } from "./helpers/sign-in";

const bindings = env as Cloudflare.StagingEnv & { TEST_MIGRATIONS: D1Migration[] };
const readers = ["reader-a", "reader-b"];
let testBindings: ReturnType<typeof testEnv>;

beforeEach(async () => {
  testBindings = testEnv();
  for (const [i, reader] of readers.entries()) {
    await crashTestDummy(reader + "-owner");
    await fooFighter(reader, reader + "-owner", i === 0 ? "grok" : "gemini", "invented-reader-" + i);
  }
});

async function project(id: string, language: string) {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES (?, 'collection', 'open', ?, 'sample', 0)`)
    .bind(id, JSON.stringify({ title: "Painted paper slips", language, translation: true })).run();
  const file = id + "/slips";
  await fileRow(file, id, { cut: 0 });
  return { collection: id, file };
}

type Page = { page: string; document: string; collection: string; file: string; sha: string };

async function document(source: Awaited<ReturnType<typeof project>>, number: number, count: number) {
  const document = source.file + "/d" + String(number).padStart(3, "0");
  const pages: Page[] = [];
  // Insert the whole document before settling any page: an absent page cannot block its round.
  for (let n = 1; n <= count; n++) {
    const holderPage = number * 10 + n;
    const page = source.file + "/p" + String(holderPage).padStart(3, "0");
    const bytes = "Invented scan of " + page, sha = await hash(bytes);
    await bindings.SCANS.put("scans/" + page, bytes,
      { httpMetadata: { contentType: "image/png" }, customMetadata: { sha256: sha } });
    await db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at,
      scan_use, scan_sha256, text_use) VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, 'shown', ?, 'publish')`)
      .bind(page, source.collection, document, source.file, holderPage, sha).run();
    pages.push({ page, document, ...source, sha });
  }
  return { document, pages };
}

async function addPage(page: Page, [a, b]: readonly [string, string | null], openCount = 0, at = 100) {
  async function read(text: string, agent: string, time: number, comparison?: { reading: number; items: Item[] }) {
    const lease = randomId(16), digest = await hash(text);
    const json = JSON.stringify([{ page: page.page, text, sha256: digest }]);
    const object = `attempts/${lease}-${await hash(json)}.json`;
    await bindings.SCANS.put(object, json);
    await db.prepare(`INSERT INTO events (at, kind, action, idem_key, ref, agent, person, family, model, collection, document, detail)
      SELECT ?, 'lease', 'submitted', ?, ?, id, owner, family, model, ?, ?, ? FROM agents WHERE id = ?`)
      .bind(time, lease + ":ended", lease, page.collection, page.document,
        JSON.stringify({ texts: object, pages: { [page.page]: digest } }), agent).run();
    return recordReading(db, { page: page.page, agent, attempt: lease + ":" + page.page,
      at: time, result: "passed_checks", comparison });
  }
  const first = await read(a, readers[0], at - 1);
  if (b !== null) {
    const items = compare(a, b).open;
    expect(items).toHaveLength(openCount);
    await read(b, readers[1], at, { reading: first.id, items });
  }
  const lines = await rows("SELECT id, status FROM lines WHERE unit = ? ORDER BY a_start, id", page.page);
  expect(lines.map(l => l.status)).toEqual(Array(openCount).fill("open"));
  return { ...page, lines };
}

async function agent(id: string, owner: string, family = "other", model = "invented-translator") {
  const key = "sa_" + randomId(32);
  await fooFighter(id, owner, family, model);
  await db.prepare("UPDATE agents SET key_hash = ? WHERE id = ?").bind(await hash(key), id).run();
  return key;
}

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
  // totals half: task 7.1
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

type Job = {
  version: number; status: string; lease: string; expires_at: number; kind: string; document: string;
  project: string; language: string; round: string; receipt: number; field?: string; passage?: string;
  passages: { id: string; text: string; a?: string; b?: string }[];
  pages?: { page: string; scan_sha256: string }[];
};

async function deskReply(key: string, path = "ask", body: object = {}, http = 201, status = "leased") {
  const response = await app.request(origin + "/desk/" + path, {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, testBindings);
  expect(response.status).toBe(http);
  const reply = await response.json<Job>();
  expect(reply.status).toBe(status);
  return reply;
}

async function translator(id = "translator", family = "gpt", owner = id + "-owner") {
  if (!(await rows("SELECT id FROM people WHERE id = ?", owner)).length) await crashTestDummy(owner);
  return agent(id, owner, family);
}

async function settled(source: Awaited<ReturnType<typeof project>>, number = 1, text = "Papel cobre", at = 100) {
  const doc = await document(source, number, 1);
  await addPage(doc.pages[0], [text, text], 0, at);
  return doc;
}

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
  const resumed = await deskReply(bKey, "ask", {}, 409, "lease_held");
  expect(resumed).toEqual({ ...b, status: "lease_held" });
  expect(JSON.stringify([b, resumed])).not.toContain("Unique first draft");
  await sendJob(bKey, b, "Second draft ");
  await deskReply(sameFamily, "ask", {}, 200, "no_work");
  await deskReply(sameOwner, "ask", {}, 200, "no_work");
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
  const source = await project("disabled-slips", "pt"), doc = await settled(source);
  await db.prepare("UPDATE projects SET data = json_set(data, '$.translation', json('false')) WHERE id = ?")
    .bind(source.collection).run();
  const first = await document(source, 2, 1), key = await translator();
  const job = await deskReply(key);
  expect([job.kind, job.document]).toEqual(["reading", first.document]);
  expect(await rounds(doc.document)).toEqual([{ document: doc.document, opened_at: 100, ready_at: null, passages: null }]);
});

it("checks private draft ids and hashes and preserves object order", async () => {
  await settled(await project("checked-drafts", "pt"), 1, "Papel um\n\nPapel dois");
  const key = await translator(), job = await deskReply(key);
  const sent = await sendJob(key, job, "English ", true);
  expect(await readTranslation(db, bindings.SCANS, sent.event)).toEqual(sent.entries);
  const invalid: unknown[] = [null, {}, [sent.entries[0]], [...sent.entries, sent.entries[0]],
    sent.entries.map((entry, n) => n ? { ...entry, id: "unknown" } : entry),
    sent.entries.map((entry, n) => n ? { ...entry, text: "Changed" } : entry),
    sent.entries.map((entry, n) => n ? { ...entry, question: "New question?" } : entry)];
  for (const entries of invalid) {
    await bindings.SCANS.put(sent.object, JSON.stringify(entries));
    expect(await readTranslation(db, bindings.SCANS, sent.event)).toBeNull();
  }
  await bindings.SCANS.put(sent.object, "invalid JSON");
  expect(await readTranslation(db, bindings.SCANS, sent.event)).toBeNull();
  await bindings.SCANS.delete(sent.object);
  expect(await readTranslation(db, bindings.SCANS, sent.event)).toBeNull();
  expect(await readTranslation(db, bindings.SCANS, -1)).toBeNull();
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
    collection: job.project, language: "pt", status: "open", opened_at: at, closed_at: null, decision: null }]);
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
  await settled(await project("question-slips", "pt"));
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
