// Run with `node --test scripts/notes-test.ts`. Scenarios of "The notes report" in openspec/changes/add-page-notes/specs/page-notes/spec.md.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const desk = new URL("../src/desk/", import.meta.url).href;
registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.startsWith(desk) && /^\.\/[\w-]+$/.test(specifier)) specifier += ".ts";
  return next(specifier, context);
} });
const { notesReport, derivedCounts } = await import("../src/desk/notes.ts");

const day = (n: number) => Date.UTC(2026, 11, n) / 1000;
type Side = { lease: string; model?: string; effort?: string; note?: object; at?: number; workAt?: number; text?: string; routing?: string;
  telemetry?: object };

function fixture(t: TestContext, path = ":memory:") {
  const db = new DatabaseSync(path);
  t.after(() => db.isOpen && db.close());
  for (const name of readdirSync(join(root, "migrations")).filter(n => n.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(root, "migrations", name), "utf8"));
  }
  const texts = new Map<string, string>();
  let id = 1;
  const event = (at: number, kind: string, action: string, idem: string, fields: { item?: string; agent?: string; model?: string; ref?: string; detail?: object }) => {
    db.prepare(`INSERT INTO events (id, at, kind, action, idem_key, item, agent, model, ref, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(id, at, kind, action, idem, fields.item ?? null, fields.agent ?? null, fields.model ?? null, fields.ref ?? null,
        fields.detail ? JSON.stringify(fields.detail) : null);
    return id++;
  };
  // One reading send (a job) of one or more pages; its work events carry the declared model and effort.
  function job(side: Side, pages: string[], kinds?: string[]) {
    const at = side.at ?? day(1), model = side.model ?? "gpt-6.2-astra", text = side.text ?? "A\nB\n";
    texts.set("attempts/" + side.lease, JSON.stringify(pages.map(page => ({ page, text }))));
    if (side.routing) event(at - 10, "lease", "taken", side.lease + ":taken", { ref: side.lease, detail: { routing: side.routing } });
    const notes = Object.fromEntries(pages.flatMap((page, i) => {
      const note = kinds ? { ...side.note, kind: kinds[i] } : side.note;
      return note ? [[page, note]] : [];
    }));
    event(at, "lease", "submitted", side.lease + ":ended", { ref: side.lease, agent: "agent-" + side.lease, model, detail: {
      texts: "attempts/" + side.lease, pages: Object.fromEntries(pages.map(page => [page, "sha"])),
      ...(Object.keys(notes).length && { notes }), ...(side.telemetry && { telemetry: side.telemetry }),
      counts: { version: 1, pages: Object.fromEntries(pages.map(page => [page, derivedCounts(text)])) }, instructions: 28,
    } });
    return Object.fromEntries(pages.map(page => [page, event(side.workAt ?? at, "work", "reading", "attempt:" + side.lease + ":" + page,
      { item: page, model, detail: { effort: side.effort ?? "high" } })]));
  }
  // A page's actual pair, its comparison and its decided items: "a", "b", a third answer, or typed text.
  function page(name: string, a: number, b: number, { compared = day(1), settled = null as number | null,
    items = [] as { answer?: string; third?: string; text?: string; a?: [number, number]; b?: [number, number] }[] } = {}) {
    db.prepare(`INSERT INTO units (id, file, document, collection, state, opened_at, changed_at, settled_at, scan_use, text_use, reading_a, reading_b)
      VALUES (?, 'f', 'f/d001', 'c', 'read_twice', 0, 0, ?, 'shown', 'publish', ?, ?)`).run(name, settled, a, b);
    const comparison = event(compared, "items", "compared", "compared:" + name, { item: name, detail: { rule: "layout-5", a, b } });
    for (const [i, item] of items.entries()) {
      const line = name + "/l" + i;
      const third = item.third ? event(compared, "items", "third_compared", "third:" + line, { item: name, detail: { settled: { [line]: item.third } } }) : null;
      db.prepare(`INSERT INTO lines (id, unit, status, opened_at, comparison, third, a_start, a_end, b_start, b_end) VALUES (?, ?, 'decided', 0, ?, ?, ?, ?, ?, ?)`)
        .run(line, name, comparison, third, ...(item.a ?? [0, 1]), ...(item.b ?? [0, 1]));
      if (!item.third) event(settled ?? compared, "decision", "line_settled", "decision:" + line,
        { item: line, detail: { answer: item.answer ?? "text", ...(item.text !== undefined && { text: item.text }) } });
    }
  }
  const query = { async all<T>(sql: string, ...args: unknown[]): Promise<T[]> {
    return db.prepare(sql).all(...args as (string | number | null)[]) as T[];
  } };
  const report = (start: number, end: number) => notesReport(query, async (object: string) => texts.get(object) ?? null, { start, end });
  return { db, job, page, report };
}

const form = { kind: "form_typed", legibility: "clear" };

test("The report joins notes with how readings settled", (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "notes-report-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "report.sqlite"), calls = join(dir, "calls.jsonl");
  const now = Math.floor(Date.now() / 1000) - 3600;
  const f = fixture(t, path);
  for (const [n, items] of [[1, []], [2, [{ third: "b" }]], [3, null]] as const) {
    const name = "p" + n;
    const a = f.job({ lease: "a" + n, note: form, at: now }, [name])[name];
    const b = f.job({ lease: "b" + n, model: "claude-fable-5-2", note: form, at: now }, [name])[name];
    f.page(name, a, b, { compared: now, settled: items ? now : null, items: items ?? [] });
  }
  f.db.close();
  const before = createHash("sha256").update(readFileSync(path)).digest("hex");
  const result = spawnSync(process.execPath, ["scripts/notes.ts", "report", "staging"], { cwd: root, encoding: "utf8", timeout: 30000,
    env: { ...process.env, NOTES_WRANGLER: join(root, "scripts/fake-wrangler.mjs"), FAKE_D1: path, FAKE_D1_CALLS: calls } });
  assert.equal(result.status, 0, result.stderr);
  const out = result.stdout;
  assert.match(out, /^Notes report, staging\nFrom .* UTC to .* UTC \(excluded\)\n/);
  assert.match(out, /Pages compared in the period and not yet settled: 1\n/);
  const readers = out.split("\nreader_rows")[1].split("\njob_rows")[0].split("\n");
  const header = readers[1].split(/\s+/);
  const row = readers.find(line => line.startsWith("gpt-6.2-astra"))!.split(/\s+/);
  const cell = (name: string) => row[header.indexOf(name)];
  assert.deepEqual([cell("effort"), cell("kind"), cell("instructions"), cell("instructions_version"), cell("routing")],
    ["high", "form_typed", "28", "unknown", "none"]);
  assert.deepEqual([cell("pages"), cell("pages_exact"), cell("items_against")], ["2", "1", "1"]);
  for (const range of ["exact_low95", "exact_high95", "against_low95", "against_high95"]) assert.equal(cell(range), "-");
  assert.equal(createHash("sha256").update(readFileSync(path)).digest("hex"), before);
  for (const line of readFileSync(calls, "utf8").trim().split("\n")) assert.match(JSON.parse(line)[8], /^\s*(WITH|SELECT)\b/);
});

test("A typed answer counts for the side it equals", async (t: TestContext) => {
  const f = fixture(t);
  const a = f.job({ lease: "a", text: "Red car\n" }, ["p"]).p, b = f.job({ lease: "b", model: "other", text: "Blue car\n" }, ["p"]).p;
  f.page("p", a, b, { settled: day(1), items: [{ answer: "text", text: "Red", a: [0, 3], b: [0, 4] }] });
  const { reader_rows } = await f.report(day(1), day(2));
  assert.deepEqual(reader_rows.map(r => [r.model, r.items_against]), [["gpt-6.2-astra", 0], ["other", 1]]);
});

test("A job whose pages settle in two periods counts its usage once", async (t: TestContext) => {
  const f = fixture(t);
  const a = f.job({ lease: "a", at: day(1) + 60, telemetry: { usage: { input_tokens: 10, output_tokens: 4 } } }, ["p1", "p2"]);
  const b = f.job({ lease: "b", model: "other", at: day(1) + 60 }, ["p1", "p2"]);
  f.page("p1", a.p1, b.p1, { compared: day(1) + 60, settled: day(1) + 120 });
  f.page("p2", a.p2, b.p2, { compared: day(1) + 60, settled: day(3) + 120 });
  const first = await f.report(day(1), day(2)), third = await f.report(day(3), day(4));
  assert.deepEqual(first.job_rows.map(r => [r.lease, r.output_tokens]), [["a", 4]]);
  assert.deepEqual(third.job_rows, []);
  assert.deepEqual(first.reader_rows.map(r => r.pages), [1, 1]);
  assert.deepEqual(third.reader_rows.map(r => r.pages), [1, 1]);
});

test("A pair sent on two days counts once in agreement_rows", async (t: TestContext) => {
  const f = fixture(t);
  const a = f.job({ lease: "a", at: day(1) + 60, note: form }, ["p"]).p;
  const b = f.job({ lease: "b", model: "other", at: day(2) + 60, note: form }, ["p"]).p;
  f.page("p", a, b, { compared: day(2) + 60 });
  assert.deepEqual((await f.report(day(1), day(2))).agreement_rows, []);
  assert.deepEqual((await f.report(day(2), day(3))).agreement_rows.map(r => [r.field, r.both, r.agree]),
    [["kind", 1, 1], ["legibility", 1, 1]]);
});

test("The comparison time decides the day at midnight", async (t: TestContext) => {
  const f = fixture(t);
  const a = f.job({ lease: "a", at: day(1) + 60, note: form }, ["p"]).p;
  const b = f.job({ lease: "b", model: "other", at: day(2) + 1, workAt: day(2) - 1, note: form }, ["p"]).p;
  f.page("p", a, b, { compared: day(2) - 1 });
  const first = await f.report(day(1), day(2)), second = await f.report(day(2), day(3));
  assert.equal(first.unsettled, 1);
  assert.equal(first.agreement_rows.length, 2);
  assert.equal(second.unsettled, 0);
  assert.deepEqual(second.agreement_rows, []);
});

test("Sampled and preferred readings land in separate rows", async (t: TestContext) => {
  const f = fixture(t);
  for (const routing of ["sampled", "preferred"]) {
    const a = f.job({ lease: "a-" + routing, routing, note: form }, [routing]);
    const b = f.job({ lease: "b-" + routing, model: "other", note: form }, [routing]);
    f.page(routing, a[routing], b[routing], { settled: day(1) });
  }
  const { reader_rows } = await f.report(day(1), day(2));
  assert.deepEqual(reader_rows.filter(r => r.model === "gpt-6.2-astra").map(r => [r.routing, r.pages]).sort(), [["preferred", 1], ["sampled", 1]]);
});

test("Per-kind cost uses single-kind jobs only", async (t: TestContext) => {
  const f = fixture(t);
  const usage = { usage: { input_tokens: 100, output_tokens: 60 } };
  f.job({ lease: "one", note: {}, telemetry: usage }, ["p1", "p2"], ["typed_text", "typed_text"]);
  f.job({ lease: "two", note: {}, telemetry: usage }, ["p3", "p4"], ["typed_text", "table"]);
  const { job_rows, cost_rows } = await f.report(day(1), day(2));
  assert.deepEqual(job_rows.map(r => [r.lease, r.kinds]), [["one", "typed_text"], ["two", "table,typed_text"]]);
  assert.deepEqual(cost_rows.map(r => [r.kind, r.jobs, r.pages, r.output_per_page, r.output_n, r.output_low95]),
    [["typed_text", 1, 2, 30, 1, null]]);
});
