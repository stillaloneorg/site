import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const ACCOUNT_ID = "bce2723632624f142068cc982049c38c";
const token = "invented-pool-token";

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

function run(dir: string, args: string[], endpoint?: string) {
  const env = { ...process.env, TMPDIR: dir, PATH: dir + ":" + process.env.PATH };
  if (endpoint) {
    env.POOL_CLOUDFLARE_API = endpoint;
    env.POOL_R2_ENDPOINT = endpoint;
  }
  // spawnSync would block this process, so the local server could not answer.
  if (endpoint) {
    return new Promise<{ status: number; stdout: string; stderr: string }>((resolve, reject) => {
      execFile(process.execPath, ["scripts/pool.ts", ...args], { cwd: root, encoding: "utf8", timeout: 15000, env }, (error, stdout, stderr) => {
        const code = (error as NodeJS.ErrnoException | null)?.code;
        if (typeof code === "string") return reject(error);
        resolve({ status: typeof code === "number" ? code : error ? 1 : 0, stdout, stderr });
      });
    });
  }
  const result = spawnSync(process.execPath, ["scripts/pool.ts", ...args], { cwd: root, encoding: "utf8", timeout: 15000, env });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("verify prints the set and a changed byte stays off stderr", async (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "pool-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "cred"), `#!/bin/sh\n[ "$*" = "get stillalone/cloudflare-r2-pool/staging/site" ] || exit 1\nprintf '%s\\n' '${token}'\n`, { mode: 0o755 });
  const record = `{"document":"sample/f1/d001","file":"sample/f1","lines":[],"page":"sample/f1/p001","readings":[],"rule":"layout-2","scan_sha256":null,"scan_use":"none","settled_at":1,"text":"Invented slip"}`;
  const recordHash = sha256(record);
  const revision = `{"files":["sample/f1"],"language":"pt","pages":[{"page":"sample/f1/p001","record":"${recordHash}"}],"project":"sample"}`;
  const digest = sha256(revision);
  const pageKey = `/stillalone-exports-staging/pool/sample/pages/${recordHash}.json`;
  const setKey = `/stillalone-exports-staging/pool/sample/sets/${digest}.json`;
  const objects = new Map([[pageKey, record], [setKey, revision]]);
  let verifies = 0;
  const requests: string[] = [];
  const server = createServer((req, res) => {
    const path = (req.url ?? "").split("?")[0];
    requests.push(`${req.method} ${path}`);
    if (req.method === "GET" && path === `/accounts/${ACCOUNT_ID}/tokens/verify`) {
      verifies++;
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        success: true, result: { id: "invented-id", status: "active" },
      }));
      return;
    }
    const body = req.method === "GET" || req.method === "HEAD" ? objects.get(path) : undefined;
    if (body === undefined) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(req.method === "HEAD" ? undefined : body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const ok = await run(dir, ["verify", "staging", "sample", digest], endpoint);
  assert.equal(ok.status, 0, `${ok.stderr}\n${requests.join("\n")}`);
  assert.equal(ok.stdout, `pages=1 digest=${digest} ok\n`);
  assert.equal(ok.stderr.includes(token), false);
  assert.equal(ok.stdout.includes(record), false);
  assert.equal(verifies, 1);

  const mutated = `${record.slice(0, -3)}x"}`;
  objects.set(pageKey, mutated);
  const bad = await run(dir, ["verify", "staging", "sample", digest], endpoint);
  assert.equal(bad.status, 1, bad.stderr);
  assert.equal(bad.stdout, "");
  assert.match(bad.stderr, /record hash differs/);
  assert.equal(bad.stderr.includes(record), false);
  assert.equal(bad.stderr.includes(mutated), false);
  assert.equal(bad.stderr.includes(token), false);

  objects.set(pageKey, "\uFEFF" + record);
  const bom = await run(dir, ["verify", "staging", "sample", digest], endpoint);
  assert.equal(bom.status, 1, bom.stderr);
  assert.equal(bom.stdout, "");
  assert.match(bom.stderr, /record hash differs/);
  assert.equal(bom.stderr.includes(record), false);
  assert.equal(bom.stderr.includes(token), false);
});

test("verify rejects a multiline credential without printing it", async (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "pool-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "cred"), "#!/bin/sh\nprintf 'invented-first-half\\ninvented-second-half\\n'\n", { mode: 0o755 });
  const result = await run(dir, ["verify", "staging", "sample", "0".repeat(64)], "http://127.0.0.1:9");
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /R2 credential has a control character/);
  assert.equal(result.stderr.includes("invented-first-half"), false);
  assert.equal(result.stderr.includes("invented-second-half"), false);
});

test("bad arguments exit before reading a credential", (t: TestContext) => {
  const dir = mkdtempSync(join(tmpdir(), "pool-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const marker = join(dir, "cred-ran");
  writeFileSync(join(dir, "cred"), '#!/bin/sh\ntouch "$TMPDIR/cred-ran"\nexit 1\n', { mode: 0o755 });
  for (const args of [["nonsense"], ["verify", "staging", "sample", "not-a-digest"]]) {
    const result = run(dir, args);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(existsSync(marker), false);
  }
});

function reportFixture(t: TestContext, populated: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "pool-report-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "report.sqlite");
  const database = new DatabaseSync(path);
  try {
    const migrations = join(root, "migrations");
    for (const name of readdirSync(migrations).filter(name => name.endsWith(".sql")).sort()) {
      database.exec(readFileSync(join(migrations, name), "utf8"));
    }
    if (populated) {
      database.exec("INSERT INTO people (id, handle, project, joined_at) VALUES ('owner-a', 'alice', 1, 0), ('owner-b', 'bob', 0, 0)");
      const at = Math.floor(Date.now() / 1000) - 60;
      const reading = database.prepare("INSERT INTO events (id, at, kind, action, idem_key, person, family, item, document) VALUES (?, ?, 'work', 'reading', ?, ?, ?, ?, 'd1')");
      const comparison = database.prepare("INSERT INTO events (at, kind, action, idem_key, item, document, n, detail) VALUES (?, 'items', 'compared', ?, ?, 'd1', ?, ?)");
      reading.run(1, at, "reading-1", "owner-a", "zeta", "p1");
      reading.run(2, at, "reading-2", "owner-b", "theta", "p1");
      comparison.run(at, "comparison-1", "p1", 0, '{"rule":"layout-2","a":1,"b":2}');
      // The first comparison takes id 3.
      reading.run(4, at, "reading-4", "owner-a", "alpha", "p2");
      reading.run(5, at, "reading-5", "owner-b", "beta", "p2");
      comparison.run(at, "comparison-2", "p2", 3, '{"rule":"layout-2","a":4,"b":5}');
    }
  } finally {
    database.close();
  }
  const fake = join(dir, "wrangler.mjs");
  writeFileSync(fake, [
    'import assert from "node:assert/strict";',
    'import { appendFileSync } from "node:fs";',
    'import { join } from "node:path";',
    'import { DatabaseSync } from "node:sqlite";',
    'const args = process.argv.slice(2);',
    'appendFileSync(join(process.env.TMPDIR, "wrangler-calls"), JSON.stringify(args) + "\\n");',
    'assert.deepEqual(args.slice(0, 8), ["d1", "execute", "stillalone-staging", "--env", "staging", "--remote", "--json", "--command"]);',
    'assert.equal(args.length, 9);',
    'if (process.env.FAKE_FAIL === "1") process.exit(1);',
    'const database = new DatabaseSync(join(process.env.TMPDIR, "report.sqlite"), { readOnly: true });',
    'try {',
    '  const rows = database.prepare(args[8]).all();',
    '  process.stdout.write(JSON.stringify([{ results: rows }]));',
    '} finally { database.close(); }',
    "",
  ].join("\n"));
  return { dir, fake, calls: join(dir, "wrangler-calls") };
}

function runReport(fixture: ReturnType<typeof reportFixture>, args: string[] = [], fail = false) {
  const result = spawnSync(process.execPath, ["scripts/pool.ts", "report", "staging", ...args], {
    cwd: root, encoding: "utf8", timeout: 15000,
    env: { ...process.env, TMPDIR: fixture.dir, POOL_WRANGLER: fixture.fake, FAKE_FAIL: fail ? "1" : "0" },
  });
  assert.ifError(result.error);
  return result;
}

function reportBounds(stdout: string, before: number, after: number) {
  const lines = stdout.trimEnd().split("\n");
  assert.equal(lines[0], "Agreement report, staging");
  const match = /^From (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) UTC to (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) UTC \(excluded\)$/.exec(lines[1]);
  assert.ok(match, "Both UTC bounds must appear in the second header line");
  const start = Date.parse(match[1].replace(" ", "T") + "Z") / 1000;
  const end = Date.parse(match[2].replace(" ", "T") + "Z") / 1000;
  assert.equal(end - start, 604800);
  assert.ok(end >= before && end <= after, "The default window must end at the command's current whole second");
  return { start: match[1] + " UTC", end: match[2] + " UTC" };
}

test("report prints exact shares and refuses failed queries without an empty report", (t: TestContext) => {
  const fixture = reportFixture(t, true);
  const before = Math.floor(Date.now() / 1000);
  const ok = runReport(fixture);
  const after = Math.floor(Date.now() / 1000);
  assert.equal(ok.status, 0, ok.stderr);
  reportBounds(ok.stdout, before, after);
  assert.match(ok.stdout, /50%/);
  assert.match(ok.stdout, /alice \(project\)/);
  assert.match(ok.stdout, /bob/);
  assert.match(ok.stdout, /alpha, zeta/);
  assert.match(ok.stdout, /beta, theta/);
  assert.equal(ok.stdout.trimEnd().split("\n").at(-1),
    "Comparisons in the period: 2 = counted 2 + superseded 0 + not counted 0");
  assert.equal(readFileSync(fixture.calls, "utf8").trimEnd().split("\n").length, 1);

  const failed = runReport(fixture, [], true);
  assert.equal(failed.status, 1, failed.stderr);
  assert.match(failed.stderr, /D1 query failed/i);
  assert.doesNotMatch(failed.stdout, /%|No comparison events/);
  const failureLines = failed.stdout.trimEnd().split("\n").filter(Boolean);
  assert.ok(failureLines.length <= 2, "A failed query must not print a table");
  if (failureLines.length > 0) assert.equal(failureLines[0], "Agreement report, staging");
  assert.equal(readFileSync(fixture.calls, "utf8").trimEnd().split("\n").length, 2);
});

test("report keeps rounded shares distinct from zero and full agreement", (t: TestContext) => {
  const fixture = reportFixture(t, false);
  const database = new DatabaseSync(join(fixture.dir, "report.sqlite"));
  try {
    database.exec("INSERT INTO people (id, handle, joined_at) VALUES ('owner-a', 'alice', 0), ('owner-b', 'bob', 0)");
    const at = Math.floor(Date.now() / 1000) - 60;
    const reading = database.prepare("INSERT INTO events (id, at, kind, action, idem_key, person, family, item) VALUES (?, ?, 'work', 'reading', ?, ?, ?, ?)");
    const comparison = database.prepare("INSERT INTO events (at, kind, action, idem_key, item, document, n, detail) VALUES (?, 'items', 'compared', ?, ?, 'd1', ?, ?)");
    let id = 1;
    for (const [rule, identical] of [["layout-2", 1], ["layout-3", 200]] as const) {
      for (let page = 0; page < 201; page++, id += 3) {
        const item = rule + "/p" + page;
        reading.run(id, at, "reading-" + id, "owner-a", "alpha", item);
        reading.run(id + 1, at, "reading-" + (id + 1), "owner-b", "beta", item);
        comparison.run(at, "comparison-" + id, item, page < identical ? 0 : 1,
          JSON.stringify({ rule, a: id, b: id + 1 }));
      }
    }
  } finally {
    database.close();
  }
  const result = runReport(fixture);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\blayout-2\s+201\s+1\s+<1%\s/);
  assert.match(result.stdout, /\blayout-3\s+201\s+200\s+>99%\s/);
});

test("report refuses bad periods before Wrangler and prints empty periods with both bounds", (t: TestContext) => {
  const fixture = reportFixture(t, false);
  for (const { args, problem } of [
    { args: ["--to", "2026-12-07"], problem: /from/i },
    { args: ["--from", "2026-02-30"], problem: /date|calendar|2026-02-30/i },
  ]) {
    const refused = runReport(fixture, args);
    assert.equal(refused.status, 1, refused.stderr);
    const errors = refused.stderr.trimEnd().split("\n");
    assert.match(errors[0], problem);
    assert.doesNotMatch(errors[0], /usage:/i);
    assert.match(errors.slice(1).join("\n"), /^usage:.*report/im);
    assert.equal(refused.stdout, "");
    assert.equal(existsSync(fixture.calls), false);
  }

  const before = Math.floor(Date.now() / 1000);
  const empty = runReport(fixture);
  const after = Math.floor(Date.now() / 1000);
  assert.equal(empty.status, 0, empty.stderr);
  const bounds = reportBounds(empty.stdout, before, after);
  assert.ok(empty.stdout.includes("No comparison events from " + bounds.start + " to " + bounds.end + "."));
  assert.doesNotMatch(empty.stdout, /%/);
  assert.equal(empty.stdout.trimEnd().split("\n").at(-1),
    "Comparisons in the period: 0 = counted 0 + superseded 0 + not counted 0");
  assert.equal(readFileSync(fixture.calls, "utf8").trimEnd().split("\n").length, 1);
});


async function seedFixture(t: TestContext) {
  const desk = new URL("../src/desk/", import.meta.url).href;
  const hook = registerHooks({ resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(desk) && /^\.\/[\w-]+$/.test(specifier)) specifier += ".ts";
    return next(specifier, context);
  } });
  t.after(() => hook.deregister());
  const { seedSet } = await import("../src/desk/pool.ts");
  const { compare } = await import("../src/desk/compare.ts");
  const database = new DatabaseSync(":memory:");
  t.after(() => database.close());
  for (const name of readdirSync(join(root, "migrations")).filter(n => n.endsWith(".sql")).sort()) {
    database.exec(readFileSync(join(root, "migrations", name), "utf8"));
  }
  database.exec(`INSERT INTO projects (id, kind, state, data, "commit", changed_at)
    VALUES ('sample', 'collection', 'open', '{"language":"pt"}', 'sample', 0);
    INSERT INTO units (id, file, document, collection, state, opened_at, changed_at, settled_at, scan_use, text_use)
    VALUES ('sample/f1/p001', 'sample/f1', 'sample/f1/d001', 'sample', 'read_twice', 0, 50, 50, 'shown', 'publish');`);
  const page = "sample/f1/p001", objects = new Map<string, string>();
  for (const [i, text] of ["Pin copper\nFlap amber", "Pin silver\nFlap teal"].entries()) {
    const id = i + 1, object = "attempts/" + id + ".json";
    objects.set(object, JSON.stringify([{ page, text, sha256: sha256(text) }]));
    database.prepare(`INSERT INTO events (id, at, kind, action, idem_key, item, agent, person, family, model)
      VALUES (?, 10, 'work', 'reading', ?, ?, ?, ?, ?, ?)`)
      .run(id, "attempt:lease-" + id + ":" + page, page, "agent-" + id, "owner-" + id, "other", "model-" + id);
    database.prepare(`INSERT INTO events (id, at, kind, action, idem_key, detail)
      VALUES (?, 11, 'lease', 'submitted', ?, ?)`)
      .run(id + 2, "lease-" + id + ":ended", JSON.stringify({ texts: object, pages: { [page]: sha256(text) } }));
  }
  database.exec(`INSERT INTO events (id, at, kind, action, idem_key, item, detail) VALUES
    (5, 20, 'items', 'compared', 'comparison', 'sample/f1/p001', '{"rule":"layout-2","a":1,"b":2}'),
    (6, 30, 'items', 'third_compared', 'third', 'sample/f1/p001', '{"settled":{"line-one":"b"},"c":1}'),
    (7, 40, 'decision', 'line_settled', 'person-final', 'line-two', '{"answer":"a"}');
    UPDATE units SET reading_a = 1, reading_b = 2;
    INSERT INTO lines (id, unit, status, opened_at, comparison, third, a_start, a_end, b_start, b_end) VALUES
    ('line-one', 'sample/f1/p001', 'decided', 20, 5, 6, 3, 10, 3, 10),
    ('line-two', 'sample/f1/p001', 'decided', 20, 5, 6, 15, 21, 15, 20);`);
  for (const [i, span] of compare("Pin copper\nFlap amber", "Pin silver\nFlap teal").open.entries()) {
    database.prepare("UPDATE lines SET a_start = ?, a_end = ?, b_start = ?, b_end = ? WHERE id = ?")
      .run(span.a_start, span.a_end, span.b_start, span.b_end, i === 0 ? "line-one" : "line-two");
  }
  const query = { async all<T>(sql: string, ...args: unknown[]): Promise<T[]> {
    return database.prepare(sql).all(...args as (string | number | null)[]) as T[];
  } };
  const output = new Map<string, string>();
  const store = (map: Map<string, string>) => ({
    async get(key: string) { return map.get(key) ?? null; },
    async head(key: string) { return map.has(key); },
    async put(key: string, body: string) { map.set(key, body); },
  });
  return { database, output, async seed() { return seedSet(query, store(objects), store(output), "sample", ["sample/f1"]); } };
}

test("seed exports a mixed third-settled and person-settled page", async (t: TestContext) => {
  const fixture = await seedFixture(t);
  const result = await fixture.seed();
  assert.equal(result.pages, 1);
  const record = JSON.parse([...fixture.output.entries()].find(([key]) => key.includes("/pages/"))![1]);
  assert.equal(record.text, "Pin silver\nFlap amber");
  assert.deepEqual(record.lines.map((line: { answer: string }) => line.answer), ["b", "a"]);
});

test("seed refuses a decided line with neither final choice before exporting", async (t: TestContext) => {
  const fixture = await seedFixture(t);
  fixture.database.exec("UPDATE lines SET third = NULL WHERE id = 'line-one'");
  await assert.rejects(fixture.seed(), /line decision missing/);
  assert.equal(fixture.output.size, 0);
});

test("seed refuses a decided line with both final choices before exporting", async (t: TestContext) => {
  const fixture = await seedFixture(t);
  fixture.database.exec(`INSERT INTO events (at, kind, action, idem_key, item, detail)
    VALUES (45, 'decision', 'line_settled', 'duplicate-final', 'line-one', '{"answer":"a"}')`);
  await assert.rejects(fixture.seed(), /line decision missing/);
  assert.equal(fixture.output.size, 0);
});
