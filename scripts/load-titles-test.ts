import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

test("Check all ids before writing, parse the catalogue and protect its titles on a rerun", t => {
  const dir = mkdtempSync(join(process.cwd(), "node_modules", ".titles-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "test.sqlite");
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE files (id TEXT PRIMARY KEY)");
  db.exec(readFileSync("migrations/0033_file_titles.sql", "utf8"));
  const fake = join(dir, "wrangler.mjs");
  writeFileSync(fake, `import { DatabaseSync } from "node:sqlite";
    import assert from "node:assert/strict";
    assert.deepEqual(process.argv.slice(2,10), ["d1","execute","stillalone-staging","--env","staging","--remote","--json","--command"]);
    const sql = process.argv[10];
    assert.ok(Buffer.byteLength(sql) < 100000);
    const db = new DatabaseSync(process.env.FAKE_D1);
    console.log(JSON.stringify([{ results: db.prepare(sql).all() }]));`);
  const cat = join(dir, "catalogue.tsv"), agent = join(dir, "agent.tsv");
  const run = (...args: string[]) => spawnSync(process.execPath, ["scripts/load-titles.ts", "staging", cat, agent, ...args],
    { encoding: "utf8", env: { ...process.env, FAKE_D1: path, LOAD_TITLES_WRANGLER: fake } });
  const header = "collection\tfile\ttitle\r\n";
  const examples = [
    ["O'Neil, N. Mex., July 1952 - Incident Number: [ILLEGIBLE]", "NM", 1952],
    ["[Illegible], Iowa, April 1967", "IA", 1967],
    ["D. C., [ILLEGIBLE] 1947", "DC", 1947],
    ["New Mexico, N.Dak., June 1970", "ND", null],
    ["Overseas, [BLANK] 1955", null, 1955],
    ["Hills, New Mex., January 1956", "NM", 1956],
    ["Hills, W. Va.", "WV", null],
    ["March AFB, Calif., October 1950", "CA", 1950],
    ["Washington, D C, January 1954", "DC", 1954],
  ];
  writeFileSync(cat, header + examples.map(([title], i) => `us-bluebook\t${i}\t${title}\r\n`).join("")
    + "us-bluebook\tx\t[BLANK], [BLANK]\nus-bluebook\ty\t[ILLEGIBLE], July 1948\nus-bluebook\tz\t\nother\ta\tIgnored\n");
  const add = db.prepare("INSERT INTO files VALUES (?)");
  examples.forEach((_, i) => add.run("us-bluebook/" + i));
  const many = Array.from({ length: 500 }, (_, i) => {
    add.run("other/" + i);
    return `other\t${i}\t${"á".repeat(100)}\n`;
  }).join("");
  const agents = header + 'us-bluebook\t0\tAgent\nother\ta\t"Ohio, ""test"", 1952"\n';
  writeFileSync(agent, agents + many);
  const count = () => db.prepare("SELECT count(*) AS n FROM file_titles").get()!.n;
  const missing = run("--apply");
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /other\/a/);
  assert.equal(count(), 0);
  add.run("other/a");
  const dry = run();
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(count(), 0);
  const load = run("--apply");
  assert.equal(load.status, 0, load.stderr);
  assert.equal(count(), examples.length + 501);
  const read = db.prepare("SELECT title, source, state, year FROM file_titles WHERE file = ?");
  for (const [i, [title, state, year]] of examples.entries()) {
    assert.deepEqual({ ...read.get("us-bluebook/" + i) }, { title: String(title).replace(/\[.*?\]/g, s => s.toLowerCase()), source: "catalogue", state, year });
  }
  assert.deepEqual({ ...read.get("other/a") }, { title: 'Ohio, "test", 1952', source: "agent", state: null, year: null });
  writeFileSync(cat, header);
  writeFileSync(agent, agents.replace("Ohio", "Updated"));
  const again = run("--apply");
  assert.equal(again.status, 0, again.stderr);
  assert.equal(read.get("us-bluebook/0")!.source, "catalogue");
  assert.equal(read.get("other/a")!.title, 'Updated, "test", 1952');
  db.close();
});
