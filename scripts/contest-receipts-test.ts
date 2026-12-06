import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(root, ".scope-rounds/receipts-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const database = new DatabaseSync(join(dir, "db.sqlite"));
  for (const name of readdirSync(join(root, "migrations")).filter(n => n.endsWith(".sql")).sort()) {
    database.exec(readFileSync(join(root, "migrations", name), "utf8"));
  }
  database.exec(`INSERT INTO contest_rounds VALUES ('sample', 1, 'scored', 100, '${"a".repeat(64)}', '{}', '${"b".repeat(40)}', 1, NULL);
    INSERT INTO contest_rounds VALUES ('sample', 2, 'open', 200, '${"a".repeat(64)}', '{}', '${"b".repeat(40)}', 1, NULL);
    INSERT INTO contest_cursor (id, pulls_started_at, pulls_seen_at) VALUES (1, 200, 201);
    INSERT INTO contest_authors VALUES (8, 'renamed-fixture', 201);
    INSERT INTO contest_heads VALUES (1, 9, 'head-a', 'base-a', 'open', NULL, 'sample', 'kit', 8, 90);
    INSERT INTO contest_heads VALUES (2, 2, 'head-b', 'base-a', 'open', NULL, 'sample', 'kit', 8, 150);
    INSERT INTO contest_heads VALUES (3, 1, 'head-c', 'base-a', 'closed', 199, 'sample', 'kit', 8, 150);
    INSERT INTO contest_heads VALUES (4, 2, 'head-b', 'base-b', 'open', NULL, NULL, NULL, 8, 210);`);
  t.after(() => database.close());
  writeFileSync(join(dir, "npx"), '#!/bin/sh\nexec "$RECEIPTS_NODE" "$RECEIPTS_DIR/fake.mjs" "$@"\n', { mode: 0o755 });
  writeFileSync(join(dir, "fake.mjs"), `import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const args = process.argv.slice(2);
appendFileSync(process.env.RECEIPTS_DIR + '/calls', JSON.stringify(args) + '\\n');
assert.deepEqual(args.slice(0, 9), ['wrangler','d1','execute','stillalone-production','--remote','--env','production','--json','--command']);
assert.equal(args.length, 10);
if (process.env.RECEIPTS_FAIL === '1') { process.stderr.write('invented private upstream text'); process.exit(1); }
const db = new DatabaseSync(process.env.RECEIPTS_DIR + '/db.sqlite', {readOnly: true});
try { process.stdout.write(JSON.stringify([{success: true, results: db.prepare(args[9]).all()}])); } finally { db.close(); }
`);
  return { dir, database };
}
function run(f: ReturnType<typeof fixture>, args = ["production", "sample", "2"], fail = false) {
  const result = spawnSync(process.execPath, ["scripts/contest-receipts.ts", ...args], { cwd: root, encoding: "utf8",
    env: { ...process.env, PATH: f.dir + ":" + process.env.PATH, RECEIPTS_DIR: f.dir,
      RECEIPTS_NODE: process.execPath, RECEIPTS_FAIL: fail ? "1" : "0", NODE_NO_WARNINGS: "1" } });
  assert.ifError(result.error); return result;
}
function refused(result: ReturnType<typeof run>) {
  assert.equal(result.status, 1); assert.equal(result.stdout, "");
  assert.match(result.stderr, /^[^\r\n]+\n$/);
  assert.doesNotMatch(result.stderr, /invented private upstream text/);
}

// mutation: filter out a pre-window head or a later withdrawal, order equal timestamps by insertion id,
// or drop the id the freeze orders a reopen by.
test("receipts include the histories needed to freeze and current author logins in stable order", t => {
  const f = fixture(t), result = run(f); assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.deepEqual(value.window, { start: 100, close: 200 });
  assert.deepEqual(value.observations.map((o: {pr: number}) => o.pr), [9, 1, 2, 2]);
  assert.deepEqual(value.observations.map((o: {id: number}) => o.id), [1, 3, 2, 4]);
  assert.deepEqual(Object.keys(value.observations[0]), ["id", "pr", "head", "base", "state", "closed_at", "project", "kit", "author_id", "observed_at"]);
  assert.deepEqual(value.authors, [{ author_id: 8, login: "renamed-fixture" }]);
  assert.equal(value.observations[1].closed_at, 199);
  assert.equal(value.observations[3].project, null);
  assert.match(result.stdout, /^\{[^\n]+\}\n$/);
});

// mutation: give round 1 a zero start instead of an unbounded start.
test("the first round has no start", t => {
  const f = fixture(t), result = run(f, ["production", "sample", "1"]);
  assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout).window, { start: null, close: 100 });
});

// mutation: accept pulls_seen_at alone, or compare the completion time rather than the first request time.
test("freeze requires a complete read started at or after the close", t => {
  const f = fixture(t);
  for (const sql of ["pulls_started_at = 199, pulls_seen_at = 201", "pulls_started_at = NULL, pulls_seen_at = 201", "pulls_started_at = 201, pulls_seen_at = NULL"]) {
    f.database.exec("UPDATE contest_cursor SET " + sql); refused(run(f));
  }
});

// mutation: allow an announced round, a missing round or a missing previous window bound.
test("announced and incomplete round windows are refused", t => {
  const f = fixture(t);
  f.database.exec("UPDATE contest_rounds SET phase = 'announced', close = NULL WHERE round = 2"); refused(run(f));
  refused(run(f, ["production", "sample", "3"]));
  f.database.exec("UPDATE contest_rounds SET phase = 'open', close = 200 WHERE round = 2; DELETE FROM contest_rounds WHERE round = 1");
  refused(run(f));
});

// mutation: echo Wrangler stderr or print a partial JSON document before every query succeeds.
test("query failure produces one fixed error and no partial output", t => { refused(run(fixture(t), undefined, true)); });

// mutation: interpolate an unchecked project or accept an extra CLI argument.
test("bad arguments are refused before invoking Wrangler", t => {
  const f = fixture(t);
  for (const args of [["preview", "sample", "2"], ["production", "x'", "2"], ["production", "sample", "0"], ["production", "sample", "2", "extra"]]) refused(run(f, args));
  assert.equal(existsSync(join(f.dir, "calls")), false);
});
