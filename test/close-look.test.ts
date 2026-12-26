import { expect, it } from "vitest";
import { readAudit } from "../src/archive/record";
import { hash } from "../src/accounts/session";
import { send } from "../src/desk/leases";
import { notesReport } from "../src/desk/notes";
import { inline, seedSet, type Query, type Store } from "../src/desk/pool";
import { bundle } from "../src/desk/publication";
import { settle } from "../src/desk/look-1";
import { nextLine, settledPage } from "../src/desk/settle";
import { beforeLooks, counts, crashTestDummy, db, rows } from "./desk-fixtures";
import { testEnv } from "./helpers/sign-in";
import { translationFixtures, type Job } from "./translation-fixtures";

const env = testEnv(), fixtures = translationFixtures(() => env);

/** One document whose n-th page two agents read as the n-th pair, and the look a third agent is offered on it. */
async function look(pairs: [string, string][], language = "en") {
  for (const owner of ["owner-a", "owner-b", "owner-c", "person"]) await crashTestDummy(owner);
  const a = await fixtures.agent("reader-a", "owner-a", "gpt", "gpt-6.2-astra");
  const b = await fixtures.agent("reader-b", "owner-b", "claude", "claude-fable-5-2");
  const c = await fixtures.agent("reader-c", "owner-c", "claude", "claude-opus-5-5");
  const source = await fixtures.project("look-slips", language);
  const { document, pages } = await fixtures.document(source, 1, pairs.length);
  for (const [side, key] of [a, b].entries()) {
    const job = await fixtures.deskReply(key);
    await fixtures.deskReply(key, "send", { lease: job.lease,
      pages: job.pages!.map((p, i) => ({ ...p, text: pairs[i][side] })) }, 200, "received");
  }
  const job = await fixtures.deskReply(c);
  expect(job.kind).toBe("third_reading");
  return { c, source, document, pages: pages.map(p => p.page), job };
}
const answers = (job: Job, places: unknown[]) =>
  job.pages!.map(({ page, scan_sha256 }, i) => ({ page, scan_sha256, places: places[i] }));
const sendLook = (job: Job, places: unknown[]) => send(db, env.SCANS, "reader-c", job.lease, answers(job, places));
const lineRows = (page: string) => rows("SELECT id, status, third FROM lines WHERE unit = ? ORDER BY a_start, id", page);
async function compared(page: string) {
  const [event] = await rows("SELECT n, detail FROM events WHERE action = 'third_compared' AND item = ?", page);
  return { n: event.n, ...JSON.parse(String(event.detail)) };
}

it("The packet shows the agreed text with its places and never a reading", async () => {
  const { c, job, pages } = await look([["Pin copper here\nFlap amber", "Pin silver here\nFlap teal"]]);
  expect(job.pages).toEqual([{ page: pages[0], holder_page: 11, scan: expect.any(String), scan_sha256: expect.any(String),
    text: "Pin ⟦1⟧ here\nFlap ⟦2⟧", places: 2 }]);
  const packet = JSON.stringify(job);
  for (const word of ["copper", "silver", "amber", "teal", "owner-a", "owner-b", "reader-a", "reader-b", "gpt-6.2-astra",
    "claude-fable-5-2", "pins", "look-1", ...(await lineRows(pages[0])).map(line => String(line.id))]) expect(packet).not.toContain(word);
  // Without a reading's text there is no look to show; the reply names the lease, so the agent can return it.
  const [taken] = await rows("SELECT detail FROM events WHERE idem_key = ?", job.lease + ":taken");
  await env.SCANS.delete(JSON.parse(String(taken.detail)).pins[pages[0]].b_object);
  expect(await fixtures.deskReply(c, "ask", {}, 409, "reading_missing")).toMatchObject({ lease: job.lease, page: pages[0] });
});

it("A look that agrees with a reading settles its place with that reading", async () => {
  const { job, pages } = await look([["Pin copper\nFlap amber", "Pin silver\nFlap teal"]]);
  expect(await sendLook(job, [["copper", "teal"]])).toMatchObject({ status: "received" });
  const lines = await lineRows(pages[0]);
  expect(lines.map(line => line.status)).toEqual(["decided", "decided"]);
  expect(await compared(pages[0])).toMatchObject({ n: 2, look: "look-1", texts: {}, open: [],
    settled: { [String(lines[0].id)]: "a", [String(lines[1].id)]: "b" } });
  expect((await settledPage(db, env.SCANS, pages[0]))!.text).toBe("Pin copper\nFlap teal");
});

it("A look that differs from both readings publishes its text, and only a word a reading has too is certain", async () => {
  const { job, pages, source, document } = await look([["Pin old copper\nFlap amber", "Pin new silver\nFlap teal"]]);
  expect(await sendLook(job, [["old silver", "gold"]])).toMatchObject({ status: "received" });
  const lines = await lineRows(pages[0]), [unit] = await rows("SELECT reading_c FROM units WHERE id = ?", pages[0]);
  expect(await compared(pages[0])).toMatchObject({ n: 2, settled: { [String(lines[0].id)]: "text", [String(lines[1].id)]: "text" },
    texts: { [String(lines[0].id)]: "old silver", [String(lines[1].id)]: "[?gold?]" } });
  const settled = (await settledPage(db, env.SCANS, pages[0]))!, raw = '["old silver","gold"]';
  expect(settled).toMatchObject({ text: "Pin old silver\nFlap [?gold?]", revision: lines[0].third, evidence: { look: "look-1", settlers: [] } });
  expect(settled.evidence.choices.map(({ answer, text, ...choice }) => [answer, text, "reader" in choice && choice.reader]))
    .toEqual([["text", "old silver", unit.reading_c], ["text", "[?gold?]", unit.reading_c]]);

  // The public files.
  for (const id of ["owner-a", "owner-b", "owner-c"]) {
    await db.prepare("UPDATE people SET handle = ? WHERE id = ?").bind(id.replace("-", "_"), id).run();
  }
  await db.batch([
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, ended_at, kind)
      VALUES ('evidence-cut', 'reader-a', ?, ?, 1, 1201, 10, 'cutting')`).bind(source.collection, source.file),
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, item, detail)
      VALUES (10, 'work', 'cutting', 'cut:evidence-cut', ?, ?, ?)`)
      .bind(source.collection, source.file, JSON.stringify({ documents: { [document]: [11, 11] }, retired: [] })),
    db.prepare('INSERT INTO registry_files (path, blob, "commit") VALUES (?, ?, ?)')
      .bind("projects/" + source.file + ".yaml", "b".repeat(40), "c".repeat(40)),
  ]);
  const result = await bundle(env, document);
  if (!("files" in result)) throw new Error("Fixture publication refused");
  const files = Object.fromEntries(result.files.map(f => [f.path.split("/").at(-1)!, new TextDecoder().decode(f.bytes)]));
  expect(files["d001.md"]).toBe("=== p011 ===\nPin old silver  <!-- l1 -->\nFlap [?gold?]  <!-- l2 -->\n");
  expect(files["d001.raw-3.md"]).toBe("=== p011 ===\n" + raw + "\n");
  const [page] = JSON.parse(files["d001.audit.json"]).pages;
  expect(page).toMatchObject({ look: "look-1", choices: [{ answer: "text", text: "old silver", reader: "r3" },
    { answer: "text", text: "[?gold?]", reader: "r3" }] });
  expect(page.raw[2]).toEqual({ reader: "r3", bytes: raw.length, sha256: await hash(raw) });
  // The Document page reads this audit, and a typed answer by an agent only where the page names the look.
  expect(readAudit(files["d001.audit.json"], document)).not.toBeNull();
  expect(readAudit(files["d001.audit.json"].replace(/\s*"look": "look-1",/, ""), document)).toBeNull();

  // The private export and the notes report read the same decision.
  const query: Query = { all: async (sql, ...args) => (await db.prepare(inline(sql, args)).all()).results as never };
  const store = (bucket: R2Bucket): Store => ({ get: async key => (await bucket.get(key))?.text() ?? null,
    head: async key => (await bucket.head(key)) !== null, put: async (key, body) => { await bucket.put(key, body); } });
  const seed = await seedSet(query, store(env.SCANS), store(env.EXPORTS), source.collection, [source.file]);
  const set = await (await env.EXPORTS.get(`pool/${source.collection}/sets/${seed.digest}.json`))!.json<{ pages: { record: string }[] }>();
  expect(await (await env.EXPORTS.get(`pool/${source.collection}/pages/${set.pages[0].record}.json`))!.json())
    .toMatchObject({ text: settled.text, lines: [{ answer: "text", text: "old silver" }, { answer: "text", text: "[?gold?]" }] });
  const report = await notesReport(query, async key => (await env.SCANS.get(key))?.text() ?? null, { start: 0, end: 2 ** 40 });
  expect(report.reader_rows.map(row => [row.items, row.items_against])).toEqual([[2, 2], [2, 2]]);
});

it("A lost word, a doubled word, a dropped [redacted], unbalanced brackets, null, a control character and an endless answer each stay open for a person", async () => {
  const pair: [string, string] = ["Pin red lamp old", "Pin blue lamp new"];
  const { job, pages } = await look([pair, pair, ["Pin red [redacted] old", "Pin blue [redacted] new"], pair, pair, pair, pair]);
  expect(job.pages!.map(p => p.text)).toEqual(Array(7).fill("Pin ⟦1⟧"));
  expect(await sendLook(job, [["red old"], ["red lamp lamp old"], ["red old"], ["[stamp: red lamp old"], [null],
    ["red lamp old\u0000"], ["red lamp old " + "x ".repeat(2000)]]))
    .toMatchObject({ status: "received" });
  for (const page of pages) {
    const lines = await lineRows(page);
    expect(lines, page).toMatchObject([{ status: "open", third: expect.any(Number) }]);
    expect(await compared(page), page).toMatchObject({ n: 0, look: "look-1", settled: {}, texts: {}, open: [lines[0].id] });
  }
  expect(await rows("SELECT id FROM ledger")).toEqual([]);
  expect(await nextLine(db, env.SCANS, "person", { collection: null, skip: [] })).toMatchObject({ state: "line", line: { page: pages[0] } });
});

it("A wrong number or type of places is refused and writes nothing", async () => {
  const { job } = await look([["Pin copper\nFlap amber", "Pin silver\nFlap teal"]]), before = await counts();
  for (const places of [undefined, "copper", [], ["copper"], ["copper", "teal", "x"], ["copper", 7], ["copper", "x".repeat(65_536)]]) {
    expect(await sendLook(job, [places])).toEqual({ status: "bad_submission", field: "places" });
  }
  expect(await counts()).toEqual(before);
});

it("A retry returns the same receipts", async () => {
  const { job } = await look([["Pin copper", "Pin silver"], ["Flap amber", "Flap teal"]]);
  const first = await sendLook(job, [["silver"], [null]]), before = await counts();
  expect(first).toMatchObject({ status: "received", receipts: [{ receipt: expect.any(Number) }, { receipt: expect.any(Number) }] });
  expect(await sendLook(job, [["silver"], [null]])).toEqual(first);
  expect(await sendLook(job, [["silver"], ["teal"]])).toMatchObject({ status: "bad_submission" });
  expect(await counts()).toEqual(before);
});

it("A lease taken before looks still shows and sends a whole page", async () => {
  const { c, job, pages } = await look([["Pin copper\nFlap amber", "Pin silver\nFlap teal"]]), old = await beforeLooks(job);
  const held = await fixtures.deskReply(c, "ask", {}, 409, "lease_held");
  expect(held.pages).toEqual([{ page: pages[0], holder_page: 11, scan: expect.any(String), scan_sha256: expect.any(String) }]);
  const text = "Pin silver\nFlap gold";
  expect(await sendLook(old, [["silver", "gold"]])).toEqual({ status: "bad_submission", field: "text" });
  await fixtures.deskReply(c, "send", { lease: old.lease, pages: held.pages!.map(p => ({ ...p, text })) }, 200, "received");
  const lines = await lineRows(pages[0]), [unit] = await rows("SELECT reading_a, reading_b, reading_c FROM units WHERE id = ?", pages[0]);
  expect(lines.map(line => line.status)).toEqual(["decided", "open"]);
  expect(await compared(pages[0])).toEqual({ n: 1, rule: "layout-5", a: unit.reading_a, b: unit.reading_b, c: unit.reading_c,
    settled: { [String(lines[0].id)]: "b" }, open: [lines[1].id] });
});

it("Ten or more places are numbered by position, not by line id", async () => {
  const row = (word: string) => Array.from({ length: 12 }, (_, i) => `Row ${word}${i + 1}`).join("\n");
  const { job, pages } = await look([[row("a"), row("b")]]);
  expect(job.pages![0]).toMatchObject({ places: 12, text: Array.from({ length: 12 }, (_, i) => `Row ⟦${i + 1}⟧`).join("\n") });
  // The ids sort as text: line 10 comes before line 2.
  const byId = await rows("SELECT id, a_start FROM lines WHERE unit = ? ORDER BY id", pages[0]);
  expect(byId.map(line => Number(line.a_start))).not.toEqual(byId.map(line => Number(line.a_start)).sort((x, y) => x - y));
  await sendLook(job, [Array.from({ length: 12 }, (_, i) => (i % 2 ? "b" : "a") + (i + 1))]);
  expect((await settledPage(db, env.SCANS, pages[0]))!.text)
    .toBe(Array.from({ length: 12 }, (_, i) => `Row ${i % 2 ? "b" : "a"}${i + 1}`).join("\n"));
});

it("A page not in English opens its English round once the look settles it", async () => {
  const { job, document } = await look([["Papel cobre", "Papel prata"]], "pt");
  await sendLook(job, [["ouro"]]);
  expect(await rows("SELECT document FROM english")).toEqual([{ document }]);
  const job2 = await fixtures.deskReply(await fixtures.translator("english-reader", "gpt"));
  expect(job2).toMatchObject({ kind: "translation", passages: [{ text: "Papel [?ouro?]" }] });
});

it("look-1 publishes nothing as certain that no reading has, and loses or repeats nothing that both have", () => {
  // Each page: its places as [reading A, reading B, look], and what comes out: a, b, null or the text.
  const cases: [page: string, places: [string, string, string | null][], out: (string | null)[]][] = [
    ["Total ⟦1⟧ kg", [["5", "6", "≤5"]], ["[?≤5?]"]],
    ["Total ⟦1⟧ kg", [["5", "6", "–5"]], ["[?–5?]"]],
    ["Total ⟦1⟧ kg", [["5", "6", ".5"]], ["[?.5?]"]],
    ["Total ⟦1⟧ kg", [["5", "6", "- 5"]], [null]],
    ["⟦1⟧", [["10 | 20", "30 | 40", "10 | 30"]], ["10 | [?30?]"]],
    ["⟦1⟧", [["10 | 20", "30 | 40", "10 | | 40"]], [null]],
    ["⟦1⟧", [["Round [x] Oval 5", "Rownd [x] Oval 6", "Round Oval 5"]], [null]],
    ["He ⟦1⟧ there.\nIt did ⟦2⟧ land.", [["was not seen", "is not seer", "was seen"], ["not", "now", "not"]], [null, "a"]],
    ["X ⟦1⟧\nY ⟦2⟧", [["[signature]", "", ""], ["", "[signature]", ""]], [null, null]],
    ["X ⟦1⟧\nY ⟦2⟧", [["[signature]", "", ""], ["", "[signature]", "[signature]"]], ["b", "b"]],
    // The second place opens for its repeated word, so the first can no longer count on it.
    ["Pin ⟦1⟧\nFlap ⟦2⟧", [["red lamp old", "blue lamp new", "red lamp new"], ["tin", "zinc", "Flap tin"]], ["red lamp new", null]],
    ["A ⟦1⟧\nB ⟦2⟧", [["lamp", "light", "light"], ["light", "lamp", null]], [null, null]],
    ["[folio: [?No ⟦1⟧", [["33?]]", "38?]]", "33]]"]], [null]],
    ["[folio: [?No ⟦1⟧", [["33?]]", "38?]]", "33?]]"]], ["a"]],
    ["⟦1⟧", [["[stamp: A] B", "C [stamp: D]", "] B [stamp: D"]], [null]],
    ["⟦1⟧", [["Dayton", "Daytona", "[illegible]"]], [null]],
    ["⟦1⟧", [["[?Dayton?]", "[?Dalton?]", "[illegible]"]], ["[illegible]"]],
    ["⟦1⟧", [["red", "blue", "red\ud800"]], [null]],
  ];
  for (const [page, places, out] of cases) {
    const full = (side: 0 | 1) => page.replace(/⟦(\d+)⟧/g, (_, n) => places[n - 1][side]);
    const outcomes = settle(page, places.map(([a, b]) => ({ a, b })), places.map(place => place[2]), { a: full(0), b: full(1) });
    expect(outcomes.map(o => o && (o.answer === "text" ? o.text : o.answer)), JSON.stringify([page, places])).toEqual(out);
  }
});
