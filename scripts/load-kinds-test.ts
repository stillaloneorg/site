// Run with `node --test scripts/load-kinds-test.ts`. The one-off load of page kinds (Fred 771a, route-pages-by-kind).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

// A wrangler stand-in over a SQLite file: --command runs one statement, answers JSON and logs its size and rows written.
// `secret list` answers the names in FAKE_SECRETS and is not logged.
const fake = `import { appendFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const args = process.argv.slice(2);
if (args.join(" ") === "secret list --env " + args[3] + " --format json") {
  process.stdout.write(JSON.stringify(process.env.FAKE_SECRETS.split(",").filter(Boolean).map(name => ({ name, type: "secret_text" }))));
  process.exit(0);
}
if (args[0] !== "d1" || args[1] !== "execute" || args[2] !== "stillalone-" + args[4] || args[3] !== "--env" || args[5] !== "--remote"
  || args.includes("--file")) process.exit(2);
const db = new DatabaseSync(process.env.FAKE_D1);
const sql = args[args.indexOf("--command") + 1];
const read = /^\\s*SELECT/.test(sql);
const results = read ? db.prepare(sql).all() : [];
const changes = read ? 0 : Number(db.prepare(sql).run().changes);
appendFileSync(process.env.FAKE_D1_CALLS, JSON.stringify({ command: Buffer.byteLength(sql), read, changes }) + "\\n");
process.stdout.write(JSON.stringify([{ results, success: true, meta: { changes } }]));
db.close();
`;

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "load-kinds-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "d1.sqlite");
  const db = new DatabaseSync(path);
  for (const name of readdirSync(join(root, "migrations")).filter(n => n.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(root, "migrations", name), "utf8"));
  }
  const unit = db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at, page_kind)
    VALUES (?, ?, ?, ?, ?, 'not_started', 0, 0, ?)`);
  for (const [id, kind] of [["a/F/p001", null], ["a/F/p002", "typed_text"], ["a/F/p003", null]] as const) {
    unit.run(id, "a", "a/F/d001", "a/F", Number(id.slice(-3)), kind);
  }
  unit.run("b/G/p001", "b", "b/G/d001", "b/G", 1, null);
  unit.run("b/H/p001", "b", "b/H/d000", "b/H", 1, null);
  db.close();
  writeFileSync(join(dir, "wrangler.mjs"), fake);
  return { dir, path, calls: join(dir, "calls.jsonl"), secrets: "DESK_PAUSED" };
}

function run(f: ReturnType<typeof fixture>, lines: object[], ...flags: string[]) {
  const input = join(f.dir, "kinds.jsonl");
  writeFileSync(input, lines.map(line => JSON.stringify(line)).join("\n") + "\n");
  writeFileSync(f.calls, "");
  const result = spawnSync(process.execPath, [join(root, "scripts/load-kinds.ts"), "staging", input, ...flags], {
    encoding: "utf8", env: { ...process.env, LOAD_KINDS_WRANGLER: join(f.dir, "wrangler.mjs"), FAKE_D1: f.path, FAKE_D1_CALLS: f.calls, FAKE_SECRETS: f.secrets },
  });
  const calls = readFileSync(f.calls, "utf8").split("\n").filter(Boolean).map(line => JSON.parse(line));
  return { ...result, calls };
}

function units(f: ReturnType<typeof fixture>) {
  const db = new DatabaseSync(f.path, { readOnly: true });
  try {
    return db.prepare("SELECT id, page_kind, document_handwritten FROM units ORDER BY id").all()
      .map(row => [row.id, row.page_kind, row.document_handwritten]);
  } finally {
    db.close();
  }
}

const pass = (unit: string, kind: string) => ({ unit, kind, handwriting: kind.includes("handwritten"), conf: 0.9, model: "gemini", res: 1000 });
const lines = [
  pass("a/F/p001", "handwritten_text"), pass("a/F/p002", "form_handwritten"), pass("a/F/p003", "unsure"),
  pass("b/G/p001", "typed_text"), pass("b/H/p001", "form_handwritten"), pass("gone/X/p001", "table"),
];
const before = [
  ["a/F/p001", null, 0], ["a/F/p002", "typed_text", 0], ["a/F/p003", null, 0], ["b/G/p001", null, 0], ["b/H/p001", null, 0],
];

test("A dry run prints counts per collection and kind and the units not found, and writes nothing", t => {
  const f = fixture(t);
  const result = run(f, lines);
  assert.equal(result.status, 0, result.stderr);
  for (const text of ["a\thandwritten_text\t1", "b\tform_handwritten\t1", "b\ttyped_text\t1", "pages to write: 3",
    "kept (a cut set a kind): 1", "unsure, skipped: 1", "units not found: 1", "  gone/X/p001"]) assert.ok(result.stdout.includes(text), text);
  assert.deepEqual(units(f), before);
  assert.ok(result.calls.every(call => call.read));
});

test("--apply writes only NULL kinds and sets the flag on every page of each document by the cut's rule", t => {
  const f = fixture(t);
  const result = run(f, lines, "--apply");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(units(f), [
    ["a/F/p001", "handwritten_text", 1], ["a/F/p002", "typed_text", 1], ["a/F/p003", null, 1],
    ["b/G/p001", "typed_text", 0], ["b/H/p001", "form_handwritten", 0],
  ]);
  assert.ok(result.calls.some(call => !call.read && call.changes));
  const again = run(f, lines, "--apply");
  assert.equal(again.status, 0, again.stderr);
  assert.equal(units(f)[0][2], 1);
  assert.equal(again.calls.reduce((n, call) => n + call.changes, 0), 0);
});

test("A kind outside the 15, or a unit named twice with two kinds, stops before any call", t => {
  const f = fixture(t);
  for (const bad of [[pass("a/F/p001", "photo")], [pass("a/F/p001", "typed_text"), pass("a/F/p001", "table")]]) {
    const result = run(f, bad, "--apply");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /kinds\.jsonl:1|kinds\.jsonl:2/);
    assert.deepEqual(result.calls, []);
  }
  assert.deepEqual(units(f), before);
});

test("Every statement stays under 100 KB", t => {
  const f = fixture(t);
  const db = new DatabaseSync(f.path);
  const unit = db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at)
    VALUES (?, 'big', ?, 'big/a-long-holder-file-name-for-batching', ?, 'not_started', 0, 0)`);
  const many = Array.from({ length: 4000 }, (_, i) => `big/a-long-holder-file-name-for-batching/p${String(i + 1).padStart(4, "0")}`);
  db.exec("BEGIN");
  many.forEach((id, i) => unit.run(id, id.replace("/p", "/d"), i + 1));
  db.exec("COMMIT");
  db.close();
  const result = run(f, many.map(id => pass(id, "handwritten_text")), "--apply");
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.calls.filter(call => !call.read).length > 2);
  for (const call of result.calls) assert.ok(call.command < 100_000);
  assert.ok(result.stdout.includes("big\thandwritten_text\t4000"));
});

test("--apply refuses while a cutting lease is live, after one read and before any write", t => {
  const f = fixture(t);
  const db = new DatabaseSync(f.path);
  db.exec("PRAGMA foreign_keys = OFF");
  db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
    VALUES ('cut', 'agent', 'a', 'a/F', unixepoch(), unixepoch() + 1200, 'cutting')`).run();
  db.close();
  const result = run(f, lines, "--apply");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /1 cutting lease\(s\) live on staging; wait for them to end/);
  assert.equal(result.calls.length, 1);
  assert.ok(result.calls[0].read);
  assert.deepEqual(units(f), before);
  assert.equal(run(f, lines).status, 0, "a dry run still runs");
});

test("--apply refuses while the desk is not paused, before any D1 call", t => {
  const f = fixture(t);
  f.secrets = "OTHER_SECRET";
  const result = run(f, lines, "--apply");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /the desk on staging is not paused/);
  assert.deepEqual(result.calls, []);
  assert.deepEqual(units(f), before);
  assert.equal(run(f, lines).status, 0, "a dry run still runs");
});

test("One large document is flagged by one pass over its pages, and a repeat writes nothing", t => {
  const f = fixture(t);
  const db = new DatabaseSync(f.path);
  const unit = db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at)
    VALUES (?, 'big', 'big/one/d001', 'big/one', ?, 'not_started', 0, 0)`);
  const pages = Array.from({ length: 3000 }, (_, i) => `big/one/p${String(i + 1).padStart(4, "0")}`);
  db.exec("BEGIN");
  pages.forEach((id, i) => unit.run(id, i + 1));
  db.exec("COMMIT");
  db.close();
  const input = pages.map((id, i) => pass(id, i === 2999 ? "handwritten_text" : "typed_text"));
  const result = run(f, input, "--apply");
  assert.equal(result.status, 0, result.stderr);
  const flagged = new DatabaseSync(f.path, { readOnly: true });
  assert.deepEqual(flagged.prepare("SELECT document_handwritten AS flag, count(*) AS n FROM units WHERE document = 'big/one/d001' GROUP BY 1").all()
    .map(row => [row.flag, row.n]), [[1, 3000]]);
  flagged.close();
  const writes = result.calls.filter(call => !call.read);
  assert.equal(writes.at(-1).changes, 3000);
  const again = run(f, input, "--apply");
  assert.equal(again.status, 0, again.stderr);
  assert.equal(again.calls.reduce((n, call) => n + call.changes, 0), 0);
});

test("An id too large for its own statement, in ASCII or multibyte, stops before any call", t => {
  const f = fixture(t);
  for (const unit of ["a/" + "x".repeat(95_000), "a/" + "é".repeat(46_000)]) {
    assert.ok(unit.length < 96_000);
    const result = run(f, [pass("a/F/p001", "typed_text"), pass(unit, "typed_text")], "--apply");
    assert.equal(result.status, 1);
    assert.match(result.stderr, /oversized lines[\s\S]*kinds\.jsonl:2/);
    assert.deepEqual(result.calls, []);
  }
  assert.deepEqual(units(f), before);
});

test("A line whose statement would be exactly 90,000 bytes stops before any call; one byte less loads", t => {
  const f = fixture(t);
  const at = run(f, [pass("a/" + "x".repeat(89_835), "typed_text")], "--apply");
  assert.equal(at.status, 1);
  assert.match(at.stderr, /oversized lines[\s\S]*kinds\.jsonl:1/);
  assert.deepEqual(at.calls, []);
  const db = new DatabaseSync(f.path);
  db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, state, opened_at, changed_at)
    VALUES (?, 'a', 'a/F/d001', 'a/F', 9, 'not_started', 0, 0)`).run("a/" + "x".repeat(89_834));
  db.close();
  const under = run(f, [pass("a/" + "x".repeat(89_834), "typed_text")], "--apply");
  assert.equal(under.status, 0, under.stderr);
  assert.equal(under.calls.find(call => !call.read).command, 89_999);
});
