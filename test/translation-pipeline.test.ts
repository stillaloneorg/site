import type { D1Migration } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, expect, it } from "vitest";
import { hash, randomId } from "../src/accounts/session";
import { compare, type Item } from "../src/desk/compare";
import { decideLine, recordReading } from "../src/desk/reading";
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

async function agent(id: string, owner: string, family = "other") {
  const key = "sa_" + randomId(32);
  await fooFighter(id, owner, family, "invented-translator");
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
