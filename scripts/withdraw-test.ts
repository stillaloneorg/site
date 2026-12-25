import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { buildWithdrawal } from "./withdraw.ts";
import { settledText } from "../src/desk/compare.ts";
import { validatePageList } from "../src/registry/validate.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const document = "br-test/INVENTED.0.0.1/d001";
const folder = "br/br-test/INVENTED.0.0.1";
const branch = "withdraw/br-test-INVENTED.0.0.1-d001-r2";
const date = "2026-12-04";
const json = (v: unknown) => JSON.stringify(v, null, 1) + "\n";
const hash = (v: Buffer | string) => createHash("sha256").update(v).digest("hex");
const seedRecord = JSON.stringify({ page: document.replace("d001", "p002") });
const seedHash = hash(seedRecord);
const seedSet = JSON.stringify({ pages: [{ page: document.replace("d001", "p002"), record: seedHash }], project: "br-test" });
const seedSetHash = hash(seedSet);

// Extend the repository's byte-identical archive fixture, retaining CRLF, blank pages,
// non-ASCII text and a page marker embedded in a raw reading.
function archiveFiles(): Record<string, Buffer> {
  const source = join(root, "test/fixtures/archive", folder);
  const files = Object.fromEntries(readdirSync(source).map(name => [name, readFileSync(join(source, name))]));
  const audit = JSON.parse(files["d001.audit.json"].toString());
  const raw = "Página do meio\n";
  const middle = { ...audit.pages[1], raw: [1, 2].map(n => ({ reader: "r" + n, bytes: Buffer.byteLength(raw), sha256: hash(raw) })) };
  const blank = { ...audit.pages[1], page: "p003", settled_at: 130 };
  audit.pages = [audit.pages[0], middle, blank];
  audit.english.source_pages.push({ page: "p003", settled_at: 130 });
  audit.english.blocks.push({ ...audit.english.blocks[0], id: document.replace("d001", "p002/l1"),
    lines: [1, 1], text: "Middle page.", sha256: hash("Página do meio") });
  files["d001.audit.json"] = Buffer.from(json(audit));
  for (const n of [1, 2]) {
    const original = files[`d001.raw-${n}.md`];
    files[`d001.raw-${n}.md`] = Buffer.concat([original.subarray(0, original.lastIndexOf(Buffer.from("=== p002 ===\n"))),
      Buffer.from("=== p002 ===\n" + raw + "\n=== p003 ===\n\n")]);
  }
  for (const [name, middleText, lastText] of [
    ["d001.md", "Página do meio  <!-- l1 -->\n", "\n"],
    ["d001.en.md", "<!-- l1 -->\nMiddle page.\n\n", ""],
  ]) {
    const original = files[name];
    files[name] = Buffer.concat([original.subarray(0, original.lastIndexOf(Buffer.from("=== p002 ===\n"))),
      Buffer.from("=== p002 ===\n" + middleText + "=== p003 ===\n" + lastText)]);
  }
  const yaml = JSON.parse(files["file.yaml"].toString());
  yaml.pages.push({ ...yaml.pages[0], page: "p003", position: 3 });
  yaml.cut[0].last = 3;
  yaml.pages.push({ ...yaml.pages[1], page: "p004", position: 4 });
  yaml.cut.push({ document: "d002", first: 4, last: 4 });
  files["file.yaml"] = Buffer.from(json(yaml));
  return files;
}

function prove(files: Record<string, Buffer | null>) {
  const audit = JSON.parse(files["d001.audit.json"]!.toString());
  const texts: string[][] = [[], []];
  for (const reader of [0, 1]) {
    const body = files[`d001.raw-${reader + 1}.md`]!;
    let offset = 0;
    for (const page of audit.pages) {
      const marker = Buffer.from(`=== ${page.page} ===\n`);
      assert.deepEqual(body.subarray(offset, offset + marker.length), marker);
      offset += marker.length;
      const bytes = body.subarray(offset, offset + page.raw[reader].bytes);
      assert.equal(hash(bytes), page.raw[reader].sha256);
      texts[reader].push(bytes.toString());
      offset += bytes.length;
      assert.equal(body[offset++], 10);
    }
    assert.equal(offset, body.length);
  }
  const md = audit.pages.map((p: any, i: number) => {
    const choices = p.choices.map((c: any) => ({ a_start: c.a[0], a_end: c.a[1], b_start: c.b[0], b_end: c.b[1],
      status: "decided", answer: c.answer, text: c.text ?? null }));
    return `=== ${p.page} ===\n` + settledText(texts[0][i], texts[1][i], p.rule, choices).text.split("\n")
      .map((line: string, n: number) => line ? `${line}  <!-- l${n + 1} -->\n` : "\n").join("");
  }).join("");
  assert.equal(files["d001.md"]!.toString(), md);
  const en = audit.pages.map((p: any) => `=== ${p.page} ===\n` + audit.english.blocks
    .filter((b: any) => b.id.split("/").at(-2) === p.page).map((b: any) => {
      const [a, z] = b.lines;
      return `<!-- l${a}${a === z ? "" : "-l" + z} -->\n${b[b.answer ?? "arbiter"]}\n\n`;
    }).join("")).join("");
  assert.equal(files["d001.en.md"]!.toString(), en);
  return audit;
}

function git(dir: string, ...args: string[]) {
  return execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" } }).trim();
}

type Fixture = Awaited<ReturnType<typeof fixture>>;
async function fixture(t: TestContext, environment = "staging") {
  const dir = mkdtempSync(join(tmpdir(), "withdraw-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const archive = join(dir, "archive.git"), work = join(dir, "work");
  mkdirSync(archive); mkdirSync(work);
  git(archive, "init", "--bare", "--initial-branch=main");
  git(work, "init", "--initial-branch=main");
  git(work, "config", "user.name", "Fixture Operator");
  git(work, "config", "user.email", "operator@example.invalid");
  for (const [name, bytes] of Object.entries(archiveFiles())) {
    mkdirSync(join(work, folder), { recursive: true }); writeFileSync(join(work, folder, name), bytes);
  }
  const siblingAudit = JSON.parse(archiveFiles()["d001.audit.json"].toString());
  siblingAudit.document = document.replace("d001", "d002");
  siblingAudit.pages = [{ ...siblingAudit.pages[1], page: "p004" }];
  siblingAudit.english.source_pages = [{ page: "p004", settled_at: 120 }];
  siblingAudit.english.blocks = [{ ...siblingAudit.english.blocks[1], id: document.replace("d001", "p004/l1") }];
  siblingAudit.settlers = [];
  writeFileSync(join(work, folder, "d002.audit.json"), json(siblingAudit));
  for (const suffix of ["md", "raw-1.md", "raw-2.md", "en.md"]) {
    const original = archiveFiles()["d001." + suffix];
    const bytes = original.subarray(original.lastIndexOf(Buffer.from("=== p002 ===\n")), original.lastIndexOf(Buffer.from("=== p003 ===\n")));
    writeFileSync(join(work, folder, "d002." + suffix), bytes.toString().replace("=== p002 ===", "=== p004 ==="));
  }
  git(work, "add", "."); git(work, "commit", "-s", "-m", "Invented archive");
  git(work, "remote", "add", "origin", archive); git(work, "push", "origin", "main");
  const dbPath = join(dir, "state.sqlite"), db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE units (id TEXT, document TEXT, file TEXT, collection TEXT, holder_page INTEGER,
    text_use TEXT, scan_use TEXT, scan_sha256 TEXT, holder_url TEXT);
    CREATE TABLE publications (document TEXT, file TEXT, state TEXT, revision INTEGER);
    CREATE TABLE registry_files (path TEXT, blob TEXT, "commit" TEXT);
    CREATE TABLE people (email TEXT); INSERT INTO people VALUES ('private-person@example.invalid');`);
  db.exec(readFileSync(join(root, "migrations/0019_removals_and_reports.sql"), "utf8").split("CREATE TABLE deletion_links")[0]);
  for (let n = 1; n <= 3; n++) db.prepare("INSERT INTO units VALUES (?, ?, ?, 'br-test', ?, 'held', 'none', ?, NULL)")
    .run(document.replace("d001", `p00${n}`), document, document.slice(0, -5), n, hash("scan"));
  db.prepare("INSERT INTO publications VALUES (?, ?, 'merged', 1)").run(document, document.slice(0, -5));
  const statePath = join(dir, "objects.json"), callsPath = join(dir, "calls"), ghPath = join(dir, "prs.json");
  const objects: Record<string, string> = {};
  for (let n = 1; n <= 3; n++) objects[`stillalone-scans-${environment}/scans/${document.replace("d001", `p00${n}`)}`] = "scan";
  objects[`stillalone-exports-${environment}/pool/br-test/pages/${seedHash}.json`] = seedRecord;
  objects[`stillalone-exports-${environment}/pool/br-test/sets/${seedSetHash}.json`] = seedSet;
  writeFileSync(statePath, JSON.stringify(objects)); writeFileSync(ghPath, "[]"); writeFileSync(callsPath, "");
  const wrangler = join(dir, "wrangler.mjs");
  writeFileSync(wrangler, `import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
const a = process.argv.slice(2); appendFileSync(process.env.CALLS, JSON.stringify(['wrangler', ...a])+'\\n');
if (a[0] === 'auth') { console.log(JSON.stringify({type:'oauth',token:'invented-secret-token'})); }
else if (a[0] === 'd1') {
 if (!a.includes('--remote') || !a.includes('--json') || a[2] !== 'stillalone-'+process.env.TARGET_ENV) process.exit(3);
 const db = new DatabaseSync(process.env.DB); const sql = a[a.indexOf('--command')+1];
 const rows = db.prepare(sql).all(); console.log(JSON.stringify([{success:true,results:rows}])); db.close();
} else {
 const objects = JSON.parse(readFileSync(process.env.OBJECTS)); const key = a[3];
 if (!key.startsWith('stillalone-scans-'+process.env.TARGET_ENV+'/') && !key.startsWith('stillalone-exports-'+process.env.TARGET_ENV+'/')) process.exit(3);
 if (a[0] === 'r2' && a[1] === 'object' && a[2] === 'get' && key.startsWith('stillalone-exports-'+process.env.TARGET_ENV+'/pool/br-test/pages/')) process.exit(3);
 if (a[2] === 'delete') { if (!(key in objects)) process.exit(1); delete objects[key]; writeFileSync(process.env.OBJECTS,JSON.stringify(objects)); }
 else if (process.env.R2_ERROR === '1') { console.error('Permission denied'); process.exit(1); }
 else if (!(key in objects)) { console.error('The specified key does not exist.'); process.exit(1); }
 else process.stdout.write(objects[key]);
}`);
  const gh = join(dir, "gh.mjs");
  writeFileSync(gh, `#!/usr/bin/env node
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const a=process.argv.slice(2); appendFileSync(process.env.CALLS,JSON.stringify(['gh',...a])+'\\n');
const prs=JSON.parse(readFileSync(process.env.PRS));
if(a[0]==='api') { console.log(2853530); }
else if(a[1]==='list') { if(process.env.GH_PR_LIST_OUTPUT) process.stdout.write(process.env.GH_PR_LIST_OUTPUT); else console.log(JSON.stringify(prs.filter(p=>p.state==='OPEN'&&p.headRefName===a[a.indexOf('--head')+1]))); }
else if(a[1]==='view') { const p=prs.find(p=>p.number===Number(a[2])); if(!p) process.exit(1); console.log(JSON.stringify(p)); }
else if(a[1]==='create') {
const head=a[a.indexOf('--head')+1]; const oid=execFileSync('git',['-C',process.env.ARCHIVE,'rev-parse','refs/heads/'+head],{encoding:'utf8'}).trim();
const p={number:prs.length+1,url:'https://github.com/stillaloneorg/'+(process.env.TARGET_ENV==='staging'?'archive-staging':'archive')+'/pull/'+(prs.length+1),state:'OPEN',headRefName:head,headRefOid:oid,baseRefName:'main'};
prs.push(p);writeFileSync(process.env.PRS,JSON.stringify(prs));console.log(p.url);
} else process.exit(1);
`, { mode: 0o755 });
  const gitBin = join(dir, "git.mjs");
  writeFileSync(gitBin, `#!/usr/bin/env node
import {appendFileSync} from 'node:fs'; import {spawnSync} from 'node:child_process';
const a=process.argv.slice(2);appendFileSync(process.env.CALLS,JSON.stringify(['git',...a])+'\\n');
const r=spawnSync('git',a,{stdio:'pipe'});process.stdout.write(r.stdout??'');process.stderr.write(r.stderr??'');process.exit(r.status??1);
`, { mode: 0o755 });
  const server = createServer((req, res) => {
    const url = new URL(req.url!, "http://127.0.0.1");
    if (url.pathname === "/holder") { if (holderDown) res.writeHead(503).end(); else res.end(holderBody); return; }
    if (url.pathname.includes("/r2/buckets/")) {
      const stored = JSON.parse(readFileSync(statePath, "utf8"));
      const bucket = url.pathname.split("/buckets/")[1].split("/")[0];
      const prefix = url.searchParams.get("prefix") ?? "";
      const objects = Object.entries(stored).filter(([k]) => k.startsWith(bucket + "/" + prefix))
        .map(([k, body]) => ({ key: k.slice(bucket.length + 1), custom_metadata: { sha256: hash(body as string) } }));
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ success: true, result: objects, result_info: { is_truncated: false } })); return;
    }
    res.writeHead(siteStatus.get(url.pathname + url.search) ?? 404).end();
  });
  let holderDown = false;
  let holderBody = "holder";
  const siteStatus = new Map<string, number>();
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  t.after(() => db.close());
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const list = { file: "INVENTED.0.0.1", holder_url: endpoint + "/holder", file_sha256: hash("holder"), page_count: 3,
    scan: "shown", text: "publish", pages: [1, 2, 3].map(page => ({ page, sha256: hash("scan"),
      page_sha256: hash("page"), small_sha256: hash("small"), read_sha256: hash("read") })) };
  db.prepare("INSERT INTO registry_files VALUES (?, ?, ?)").run("projects/br-test/INVENTED.0.0.1.yaml", createHash("sha1").update(`blob ${Buffer.byteLength(JSON.stringify(list))}\0`).update(JSON.stringify(list)).digest("hex"), "c".repeat(40));
  // The registry blob is fetched through gh, never guessed from units (shown units have no holder URL).
  appendFileSync(gh, "");
  let script = readFileSync(gh, "utf8");
  script = script.replace("if(a[0]==='api') { console.log(2853530); }", "if(a[0]==='api' && a[1].includes('/git/blobs/')) {console.log(JSON.stringify({encoding:'base64',content:Buffer.from(readFileSync(process.env.LIST)).toString('base64')}));} else if(a[0]==='api') { console.log(2853530); }");
  writeFileSync(gh, script); writeFileSync(join(dir, "list"), JSON.stringify(list));
  const env = { ...process.env, TMPDIR: dir, WITHDRAW_WRANGLER: wrangler, WITHDRAW_GIT: gitBin, WITHDRAW_GH: gh,
    WITHDRAW_ARCHIVE_URL: archive, WITHDRAW_SITE: endpoint, WITHDRAW_CLOUDFLARE_API: endpoint,
    DB: dbPath, OBJECTS: statePath, CALLS: callsPath, PRS: ghPath, ARCHIVE: archive, TARGET_ENV: environment,
    LIST: join(dir, "list"), GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_AUTHOR_NAME: "Fixture Operator", GIT_AUTHOR_EMAIL: "operator@example.invalid",
    GIT_COMMITTER_NAME: "Fixture Operator", GIT_COMMITTER_EMAIL: "operator@example.invalid" };
  const run = (command: string, args: string[] = [], extra = {}) => new Promise<{ code: number; stdout: string; stderr: string }>((resolve, reject) => {
    execFile(process.execPath, [join(root, "scripts/withdraw.ts"), command, environment, document, ...args],
      { cwd: root, env: { ...env, ...extra }, encoding: "utf8", timeout: 30000 }, (error, stdout, stderr) => {
        if (error && typeof (error as any).code !== "number") reject(error);
        else resolve({ code: (error as any)?.code ?? 0, stdout, stderr });
      });
  });
  const expect = hash(archiveFiles()["file.yaml"]);
  const prepare = () => run("prepare", ["--pages", "p002", "--expect", expect]);
  const calls = () => readFileSync(callsPath, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
  const prs = () => JSON.parse(readFileSync(ghPath, "utf8"));
  const setPR = (change: any) => { const p = prs(); Object.assign(p[0], change); writeFileSync(ghPath, JSON.stringify(p)); };
  // Fred merges on the UTC day after prepare ran (an evening prepare in Brazil).
  const prepareDay = new Date().toISOString().slice(0, 10);
  const mergedAt = new Date(Date.parse(prepareDay + "T00:30:00Z") + 86400000).toISOString().replace(".000Z", "Z");
  const merge = async () => {
    const result = await prepare(); assert.equal(result.code, 0, result.stderr);
    git(work, "fetch", "origin", branch); git(work, "merge", "--no-ff", "--signoff", "FETCH_HEAD", "-m", "Approve withdrawal");
    git(work, "push", "origin", "main");
    const commit = git(work, "rev-parse", "HEAD");
    setPR({ state: "MERGED", mergedBy: { id: 2853530, login: "fixture-approver" }, mergeCommit: { oid: commit }, mergedAt });
    return commit;
  };
  return { dir, work, archive, db, env, run, prepare, merge, mergedAt, prepareDay, calls, prs, setPR, expect, endpoint, siteStatus,
    holderUnavailable: () => { holderDown = true; }, holderBytes: (text: string) => { holderBody = text; },
    statePath, listPath: join(dir, "list") };
}

// mutation: retain the withdrawn page's English blocks.
test("W1 interior page retains published segments and verifier-shaped invariants", () => {
  const files = archiveFiles();
  const originalAudit = JSON.parse(files["d001.audit.json"].toString());
  assert.ok(originalAudit.english.blocks.some((b: any) => b.id.split("/").at(-2) === "p002"));
  const result = buildWithdrawal(files, "pages", ["p002"], 2, date);
  const audit = prove(result.files);
  assert.deepEqual(audit.pages.map((p: any) => p.page), ["p001", "p003"]); assert.equal(audit.revision, 2);
  assert.equal(audit.english.blocks.some((b: any) => b.id.split("/").at(-2) === "p002"), false);
  assert.deepEqual(audit.english.source_pages.map((p: any) => p.page), ["p001", "p003"]);
  for (const suffix of ["md", "raw-1.md", "raw-2.md", "en.md"]) {
    const name = "d001." + suffix, original = files[name];
    // The final p002 marker is its actual frame; earlier ones are content.
    const from = original.lastIndexOf(Buffer.from("=== p002 ===\n"));
    const to = original.lastIndexOf(Buffer.from("=== p003 ===\n"));
    assert.deepEqual(result.files[name], Buffer.concat([original.subarray(0, from), original.subarray(to)]));
  }
  const yaml = JSON.parse(result.files["file.yaml"]!.toString());
  assert.equal(yaml.pages[1].text, "withdrawn");
  assert.deepEqual(yaml.withdrawals, [{ document: "d001", pages: ["p002"], date, revision: 2 }]);
});

// mutation: advance a segment offset by one extra byte.
test("W2 first and last page offsets preserve exact bytes", () => {
  for (const page of ["p001", "p003"]) {
    const result = buildWithdrawal(archiveFiles(), "pages", [page], 2, date);
    assert.deepEqual(prove(result.files).pages.map((p: any) => p.page), ["p001", "p002", "p003"].filter(p => p !== page));
    if (page === "p001") {
      const audit = JSON.parse(result.files["d001.audit.json"]!.toString());
      assert.equal(audit.english.blocks.length, 1);
    }
  }
  const emptyEnglish = buildWithdrawal(archiveFiles(), "pages", ["p001", "p002"], 2, date);
  const english = prove(emptyEnglish.files).english;
  assert.equal(english.translators, undefined); assert.equal(english.arbiter, undefined);
});

// mutation: omit the every-page selection promotion to document scope.
// mutation: leave .en.md out of a whole-document deletion.
test("W3 whole document and every-page selection delete every document file", () => {
  for (const scope of ["document", "pages"] as const) {
    const result = buildWithdrawal(archiveFiles(), scope, ["p001", "p002", "p003"], 2, date);
    assert.equal(result.scope, "document");
    assert.deepEqual(Object.keys(result.files).sort(), ["d001.audit.json", "d001.description.md", "d001.en.md", "d001.md", "d001.raw-1.md", "d001.raw-2.md", "d001.raw-3.md", "file.yaml"]);
    for (const [name, bytes] of Object.entries(result.files)) if (name !== "file.yaml") assert.equal(bytes, null);
    const yaml = JSON.parse(result.files["file.yaml"]!.toString());
    assert.ok(yaml.pages.slice(0, 3).every((p: any) => p.text === "withdrawn"));
    assert.deepEqual(yaml.withdrawals[0].pages, ["p001", "p002", "p003"]);
    assert.equal(yaml.pages[3].text, "publish");
  }
});

test("W20 each page is rebuilt with the rule its audit names", () => {
  const withRules = (rules: string[]) => {
    const files = archiveFiles(), audit = JSON.parse(files["d001.audit.json"].toString());
    audit.pages.forEach((page: { rule: string }, i: number) => { page.rule = rules[i]; });
    files["d001.audit.json"] = Buffer.from(json(audit));
    return files;
  };
  const mixed = buildWithdrawal(withRules(["layout-2", "layout-3", "layout-3"]), "pages", ["p002"], 2, date);
  assert.deepEqual(JSON.parse(mixed.files["d001.audit.json"]!.toString()).pages.map((p: any) => p.rule), ["layout-2", "layout-3"]);
  // p002 under layout-3: the second reading doubts "meio", which layout-3 settles to that reading with no
  // choice and layout-2 would leave open, so rebuilding it under layout-2 would throw.
  const files = withRules(["layout-2", "layout-3", "layout-3"]), audit = JSON.parse(files["d001.audit.json"].toString());
  const doubted = "Página do [?meio?]\n";
  files["d001.raw-2.md"] = Buffer.from(files["d001.raw-2.md"].toString().replace("=== p002 ===\nPágina do meio\n", "=== p002 ===\n" + doubted));
  audit.pages[1].raw[1] = { ...audit.pages[1].raw[1], bytes: Buffer.byteLength(doubted), sha256: hash(doubted) };
  files["d001.audit.json"] = Buffer.from(json(audit));
  files["d001.md"] = Buffer.from(files["d001.md"].toString().replace("Página do meio  <!-- l1 -->", "Página do [?meio?]  <!-- l1 -->"));
  const kept = buildWithdrawal(files, "pages", ["p003"], 2, date);
  assert.ok(kept.files["d001.md"]!.toString().includes("=== p002 ===\nPágina do [?meio?]  <!-- l1 -->\n"));
  assert.throws(() => buildWithdrawal(withRules(["layout-2", "layout-9", "layout-2"]), "pages", ["p002"], 2, date));
});

// mutation: drop .description.md from the withdrawn suffixes.
test("W18 a whole-document withdrawal deletes its description file", () => {
  const files = { ...archiveFiles(), "d001.description.md": Buffer.from("Invented description\n") };
  const result = buildWithdrawal(files, "document", [], 2, date);
  assert.equal(result.files["d001.description.md"], null);
});

// mutation: keep the description file on a page withdrawal.
test("W19 a page withdrawal deletes the description file and finish checks its absence", async t => {
  const f = await fixture(t);
  writeFileSync(join(f.work, folder, "d001.description.md"), "Invented description\n");
  git(f.work, "add", "."); git(f.work, "commit", "-s", "-m", "Invented description"); git(f.work, "push", "origin", "main");
  const commit = await f.merge();
  assert.equal(git(f.archive, "ls-tree", "--name-only", commit, folder + "/d001.description.md"), "");
  const result = await f.run("finish", ["--pr", "1"]); assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /Withdrawal verified/);
});

// mutation: always choose revision 2.
test("W4 a second withdrawal keeps existing entries and uses revision 3", () => {
  const first = buildWithdrawal(archiveFiles(), "pages", ["p002"], 2, date);
  const second = buildWithdrawal(first.files as Record<string, Buffer>, "pages", ["p001"], 3, date);
  assert.equal(prove(second.files).revision, 3);
  const yaml = JSON.parse(second.files["file.yaml"]!.toString());
  assert.deepEqual(yaml.withdrawals.map((w: any) => w.revision), [2, 3]);
  assert.deepEqual(yaml.pages.map((p: any) => p.text), ["withdrawn", "withdrawn", "publish", "publish"]);
  assert.throws(() => buildWithdrawal(first.files as Record<string, Buffer>, "pages", ["p001"], 2, date));
});

// mutation: skip the markdown concatenation proof.
test("W5 changed markdown fails before any push", async t => {
  const files = archiveFiles(); files["d001.md"][20] ^= 1;
  assert.throws(() => buildWithdrawal(files, "pages", ["p002"], 2, date), /Archive files do not match their audit\./);
  const f = await fixture(t); writeFileSync(join(f.work, folder, "d001.md"), files["d001.md"]);
  git(f.work, "add", "."); git(f.work, "commit", "-s", "-m", "Tamper"); git(f.work, "push", "origin", "main");
  const result = await f.prepare(); assert.equal(result.code, 1); assert.match(result.stderr, /Archive files do not match their audit/);
  assert.equal(f.calls().some(a => a[0] === "git" && a.includes("push")), false);
});

// mutation: drop the open sibling publication check.
// mutation: drop r.scan_use !== "shown" from held().
test("W6 prepare refuses missing hold, stale revision and open sibling without writes", async t => {
  const f = await fixture(t);
  f.db.exec("UPDATE units SET text_use='publish'");
  assert.match((await f.prepare()).stderr, /Hold the pages first\./);
  // Text held but the scan still shown: the hold is not finished.
  f.db.exec("UPDATE units SET text_use='held', scan_use='shown' WHERE holder_page=2");
  assert.match((await f.prepare()).stderr, /Hold the pages first\./);
  f.db.exec("UPDATE units SET text_use='held', scan_use='none'");
  assert.match((await f.run("prepare", ["--pages", "p002", "--expect", "0".repeat(64)])).stderr, /Revision changed\. Preview again\./);
  f.db.prepare("INSERT INTO publications VALUES (?, ?, 'open', 1)").run(document.replace("d001", "d002"), document.slice(0, -5));
  assert.match((await f.prepare()).stderr, /A publication of this file is open\. Close it first\./);
  assert.equal(f.calls().some(a => a.includes("push") || (a[0] === "gh" && a[2] === "create")), false);
});

// mutation: remove reuse of an identical branch and its open pull request.
test("W7 prepare pushes exact signed tree and reuses its PR", async t => {
  const f = await fixture(t), result = await f.prepare(); assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /Awaiting approval\nhttps:/);
  const expected = buildWithdrawal(archiveFiles(), "pages", ["p002"], 2, new Date().toISOString().slice(0, 10));
  for (const [name, bytes] of Object.entries(expected.files)) if (bytes !== null) assert.deepEqual(execFileSync("git", ["-C", f.archive, "show", `${branch}:${folder}/${name}`]), bytes);
  assert.match(git(f.archive, "show", "-s", "--format=%B", branch), /Signed-off-by: Fixture Operator/);
  assert.ok(f.calls().some(a => a[0] === "gh" && a.includes(`Withdraw ${document} r2`)));
  const before = git(f.archive, "rev-parse", branch), pushes = f.calls().filter(a => a.includes("push")).length;
  assert.equal((await f.prepare()).code, 0); assert.equal(git(f.archive, "rev-parse", branch), before);
  assert.equal(f.prs().length, 1); assert.equal(f.calls().filter(a => a.includes("push")).length, pushes);
});

// mutation: skip mergedBy's numeric account check.
test("W8 finish refuses unmerged, wrong approver, wrong branch and changed current files", async t => {
  const f = await fixture(t); await f.merge();
  const valid = structuredClone(f.prs()[0]);
  for (const change of [{ state: "OPEN" }, { mergedBy: { id: 99, login: "other" } }, { headRefName: "other" }, { headRefOid: "0".repeat(40) }]) {
    f.setPR({ ...valid, ...change }); const result = await f.run("finish", ["--pr", "1"]);
    assert.match(result.stdout + result.stderr, /Withdrawal incomplete\. Material remains withheld\./);
    assert.equal(f.db.prepare("SELECT * FROM withdrawals").all().length, 0);
  }
  f.setPR(valid); appendFileSync(join(f.work, folder, "d001.md"), "changed\n");
  git(f.work, "add", "."); git(f.work, "commit", "-s", "-m", "Change surviving file"); git(f.work, "push", "origin", "main");
  assert.match((await f.run("finish", ["--pr", "1"])).stdout, /Withdrawal incomplete/);
  assert.equal(f.db.prepare("SELECT * FROM withdrawals").all().length, 0);
});

// mutation: allow paths outside the document's folder in the head commit (finish's changedPaths check).
test("W17 finish refuses a head commit that also changes another archive path", async t => {
  const f = await fixture(t), prepared = await f.prepare(); assert.equal(prepared.code, 0, prepared.stderr);
  git(f.work, "fetch", "origin", branch); git(f.work, "checkout", "--quiet", "-b", "tampered", "FETCH_HEAD");
  writeFileSync(join(f.work, "README.md"), "Invented unrelated edit\n"); git(f.work, "add", "README.md");
  // Same subject, sign-off and single parent: only the extra path differs.
  git(f.work, "commit", "--quiet", "--amend", "--no-edit");
  const head = git(f.work, "rev-parse", "HEAD");
  git(f.work, "push", "--quiet", "--force", "origin", "HEAD:refs/heads/" + branch);
  git(f.work, "checkout", "--quiet", "main"); git(f.work, "merge", "--quiet", "--no-ff", "--signoff", head, "-m", "Approve withdrawal");
  git(f.work, "push", "--quiet", "origin", "main");
  f.setPR({ state: "MERGED", mergedBy: { id: 2853530, login: "fixture-approver" }, mergeCommit: { oid: git(f.work, "rev-parse", "HEAD") },
    mergedAt: f.mergedAt, headRefOid: head });
  const result = await f.run("finish", ["--pr", "1"]);
  assert.equal(result.code, 1);
  assert.match(result.stdout, /Withdrawal incomplete\. Material remains withheld\./);
  assert.equal(f.db.prepare("SELECT * FROM withdrawals").all().length, 0);
});

// mutation: remove ON CONFLICT DO NOTHING from the withdrawal insert.
// mutation: finish stores the merge's UTC day as the row's date.
// mutation: download each page record again
// mutation: report unrelated sets or duplicate a record shared by sets.
test("W9 finish records exact evidence, deletes scans, lists seed records and repeats safely", async t => {
  const f = await fixture(t), commit = await f.merge();
  const stored = JSON.parse(readFileSync(f.statePath, "utf8"));
  const keptPage = document.replace("d001", "p001"), keptRecord = JSON.stringify({ page: keptPage });
  const keptEntry = { page: keptPage, record: hash(keptRecord) };
  const keptSet = JSON.stringify({ pages: [keptEntry], project: "br-test" });
  const sharedSet = JSON.stringify({ pages: [keptEntry, { page: document.replace("d001", "p002"), record: seedHash }], project: "br-test" });
  stored[`stillalone-exports-staging/pool/br-test/pages/${hash(keptRecord)}.json`] = keptRecord;
  for (const manifest of [keptSet, sharedSet]) stored[`stillalone-exports-staging/pool/br-test/sets/${hash(manifest)}.json`] = manifest;
  // p002 has no reading copy, and p001's copies and the longer page number stay.
  const scan = (name: string) => `stillalone-scans-staging/scans/${document.replace("d001", name)}`;
  for (const name of ["p002.page", "p002.small", "p001.page", "p0021"]) stored[scan(name)] = "copy";
  writeFileSync(f.statePath, JSON.stringify(stored));
  // Exercise gh's login-only mergedBy response and numeric-id fallback.
  f.setPR({ mergedBy: { login: "fixture-approver" } });
  for (let repeat = 0; repeat < 2; repeat++) {
    if (repeat) f.setPR({ mergedBy: { id: "opaque-graphql-id", login: "fixture-approver" } });
    const result = await f.run("finish", ["--pr", "1"]); assert.equal(result.code, 0, result.stderr);
    assert.match(result.stdout, /Checking current files/); assert.match(result.stdout, /Withdrawal verified/);
    assert.deepEqual(result.stdout.split("\n").filter(line => line.startsWith("Seed ")).sort(), [
      `Seed page record for operator deletion: pool/br-test/pages/${seedHash}.json`,
      `Seed set naming a withdrawn page: pool/br-test/sets/${seedSetHash}.json`,
      `Seed set naming a withdrawn page: pool/br-test/sets/${hash(sharedSet)}.json`,
    ].sort());
  }
  const gets = f.calls().filter(a => a[0] === "wrangler" && a[1] === "r2" && a[2] === "object" && a[3] === "get");
  assert.equal(gets.some(a => a[4].startsWith("stillalone-exports-staging/pool/br-test/pages/")), false);
  for (const manifest of [seedSet, keptSet, sharedSet]) {
    assert.equal(gets.filter(a => a[4] === `stillalone-exports-staging/pool/br-test/sets/${hash(manifest)}.json`).length, 2);
  }
  const rows = f.db.prepare("SELECT * FROM withdrawals").all(); assert.equal(rows.length, 1);
  const row = rows[0]; assert.equal(row.document, document); assert.equal(row.revision, 2); assert.equal(row.scope, "pages");
  assert.deepEqual(JSON.parse(row.pages as string), [document.replace("d001", "p002")]);
  assert.equal(row.commit, commit); assert.equal(row.pr, 1); assert.equal(row.at, Date.parse(f.mergedAt) / 1000);
  // The site rebuilds the archive's mark from this row (src/desk/publication.ts); the
  // archive's marks.ts needs it deep-equal, so the day is prepare's, never the merge's.
  const merged = JSON.parse(execFileSync("git", ["-C", f.archive, "show", `${commit}:${folder}/file.yaml`], { encoding: "utf8" }));
  const last = (id: string) => id.slice(id.lastIndexOf("/") + 1);
  assert.notEqual(f.mergedAt.slice(0, 10), f.prepareDay);
  assert.equal(row.date, f.prepareDay);
  assert.deepEqual(merged.withdrawals, [{ document: last(row.document as string),
    pages: JSON.parse(row.pages as string).map(last), date: row.date, revision: row.revision }]);
  assert.equal(row.file_yaml_sha256, hash(execFileSync("git", ["-C", f.archive, "show", `${commit}:${folder}/file.yaml`])));
  for (const [path, value] of Object.entries(JSON.parse(row.files as string)) as [string, any][]) {
    assert.equal(value.sha256, hash(execFileSync("git", ["-C", f.archive, "show", `${commit}:${path}`])));
    assert.equal(value.blob, git(f.archive, "rev-parse", `${commit}:${path}`));
  }
  const objects = JSON.parse(readFileSync(f.statePath, "utf8"));
  assert.deepEqual(Object.keys(objects).filter(key => key.startsWith("stillalone-scans-")).sort(),
    ["p001", "p001.page", "p0021", "p003"].map(scan));
});

// mutation: skip the set digest check
test("W16 a seed set whose bytes differ from its digest stays incomplete", async t => {
  const f = await fixture(t); await f.merge();
  const objects = JSON.parse(readFileSync(f.statePath, "utf8"));
  objects[`stillalone-exports-staging/pool/br-test/sets/${seedSetHash}.json`] = JSON.stringify({ pages: [], project: "br-test" });
  writeFileSync(f.statePath, JSON.stringify(objects));
  const result = await f.run("finish", ["--pr", "1"]);
  assert.equal(result.code, 1);
  assert.match(result.stdout, /Withdrawal incomplete\. Material remains withheld\./);
  assert.match(result.stdout, /— Could not check pool seed page records\./);
});

// mutation: classify every R2 get error as not-found.
test("W10 a scan verification permission error stays incomplete", async t => {
  const f = await fixture(t); await f.merge();
  const result = await f.run("finish", ["--pr", "1"], { R2_ERROR: "1" });
  assert.match(result.stdout, /Withdrawal incomplete\. Material remains withheld\./);
  assert.match(result.stdout, /— Could not check scan object scans\/br-test\/INVENTED\.0\.0\.1\/p002\./);
  assert.match(result.stdout, /— Could not check scan object scans\/br-test\/INVENTED\.0\.0\.1\/p002\.small\./);
});

// mutation: keep one of the four digests in the proposed entry.
// mutation: omit the current sha256 from preview's hold edit.
test("W11 preview prints headings, digest, reversible edits and siblings without writes", async t => {
  const f = await fixture(t);
  f.db.prepare("INSERT INTO publications VALUES (?, ?, 'withdrawn', 1)").run(document, document.slice(0, -5));
  const result = await f.run("preview", ["--pages", "p002"]); assert.equal(result.code, 0, result.stderr);
  for (const text of ["Preview withdrawal", "Environment", "Document or page", "Current revision", "Affected copies", "Page-list edit", "Sibling documents", "d002", "text: held", "scan: none", "sha256", hash("scan"), `--expect ${f.expect}`, "not a withdrawal"]) assert.ok(result.stdout.includes(text), text);
  const list = JSON.parse(readFileSync(f.listPath, "utf8")), path = "projects/br-test/INVENTED.0.0.1.yaml";
  list.pages[1] = JSON.parse(result.stdout.match(/^Page p002 change: .*; entry: (.*)$/m)![1]);
  assert.deepEqual(list.pages[1], { page: 2, text: "held", scan: "none" });
  const edited = validatePageList(path, JSON.stringify(list), null, true, { repository: "stillaloneorg/index-staging" });
  assert.ok(edited.ok, JSON.stringify(edited));
  assert.equal(f.calls().some(a => a.includes("push") || a.includes("delete") || a.some((v: string) => /INSERT|UPDATE|DELETE/.test(v))), false);
});

// mutation: accept any response except 200 as protection.
// mutation: count an unreachable address as 404.
// mutation: ask an address without /archive, or a scan with the digest the hold cleared.
test("W12 hold-check requires 404 at each public address and names the first failed one", async t => {
  const f = await fixture(t, "production"), page = document.replace("d001", "p002");
  f.db.exec("UPDATE units SET text_use='publish' WHERE holder_page=2");
  assert.equal((await f.run("hold-check", ["--pages", "p002"])).stdout.trim(), page);
  f.db.exec("UPDATE units SET text_use='held', scan_sha256=NULL");
  const objects = JSON.parse(readFileSync(f.statePath, "utf8"));
  for (const copy of ["page", "small"]) objects[`stillalone-scans-production/scans/${page}.${copy}`] = copy;
  writeFileSync(f.statePath, JSON.stringify(objects));
  assert.equal((await f.run("hold-check", ["--pages", "p002"])).stdout.trim(), "Material withheld");
  const query = "page=" + encodeURIComponent(page);
  for (const path of ["/archive/" + document, "/archive/" + page + "/l1", `/review/scan?${query}&v=${hash("scan")}`,
    `/review/scan?${query}&size=page&v=${hash("page")}`, `/archive/_scan?${query}&size=page&v=${hash("page")}`,
    `/archive/_scan?${query}&size=small&v=${hash("small")}`]) {
    for (const status of [200, 500]) {
      f.siteStatus.set(path, status); const result = await f.run("hold-check", ["--pages", "p002"]);
      assert.equal(result.code, 1); assert.equal(result.stdout.trim(), f.endpoint + path);
    }
    f.siteStatus.delete(path);
  }
  // A site that refuses the connection proves nothing: its first address is printed.
  const closed = createServer(); closed.listen(0, "127.0.0.1"); await once(closed, "listening");
  const site = `http://127.0.0.1:${(closed.address() as AddressInfo).port}`;
  await new Promise<void>(resolve => closed.close(() => resolve()));
  const refused = await f.run("hold-check", ["--pages", "p002"], { WITHDRAW_SITE: site });
  assert.equal(refused.code, 1);
  assert.equal(refused.stdout.trim(), site + "/archive/" + document);
});

// mutation: print "Material withheld" when an address could not be checked.
test("W21 hold-check says what it could not check", async t => {
  const f = await fixture(t), page = document.replace("d001", "p002");
  const objects = JSON.parse(readFileSync(f.statePath, "utf8"));
  objects[`stillalone-scans-staging/scans/${page}.small`] = "small";
  writeFileSync(f.statePath, JSON.stringify(objects));
  const staging = await f.run("hold-check", ["--pages", "p002"]);
  assert.equal(staging.code, 1);
  assert.match(staging.stdout, /^Hold check incomplete\.\n— Could not check \S+\/archive\/_scan\?\S+: staging shows it only to signed-in people\.\n$/);
  const unlisted = await f.run("hold-check", ["--pages", "p002"], { WITHDRAW_CLOUDFLARE_API: "http://127.0.0.1:1" });
  assert.equal(unlisted.code, 1);
  assert.equal(unlisted.stdout, "Hold check incomplete.\n— Could not check the scan addresses: the stored scans could not be listed.\n");
});

// mutation: leave .raw-3.md out of the withdrawn suffixes.
test("W22 a withdrawal removes the pages from the third raw reading", async t => {
  const files = archiveFiles(), audit = JSON.parse(files["d001.audit.json"].toString());
  const third = { p002: "Página do meio, terceira\n", p003: "=== p002 ===\n" };
  for (const [page, text] of Object.entries(third)) audit.pages.find((p: any) => p.page === page).raw.push({ reader: "r3", bytes: Buffer.byteLength(text), sha256: hash(text) });
  files["d001.audit.json"] = Buffer.from(json(audit));
  files["d001.raw-3.md"] = Buffer.from(`=== p002 ===\n${third.p002}\n=== p003 ===\n${third.p003}\n`);
  const build = (pages: string[], from = files) => buildWithdrawal(from, "pages", pages, 2, date).files["d001.raw-3.md"];
  assert.equal(build(["p002"])!.toString(), `=== p003 ===\n${third.p003}\n`);
  assert.deepEqual(build(["p001"]), files["d001.raw-3.md"]);
  assert.equal(build(["p002", "p003"]), null);
  assert.equal(build(["p001", "p002", "p003"]), null);
  assert.throws(() => build(["p002"], { ...files, "d001.raw-3.md": Buffer.from("=== p002 ===\nother\n") }), /do not match their audit/);
  const f = await fixture(t);
  for (const name of ["d001.audit.json", "d001.raw-3.md"]) writeFileSync(join(f.work, folder, name), files[name]);
  git(f.work, "add", "."); git(f.work, "commit", "-s", "-m", "Invented third reading"); git(f.work, "push", "origin", "main");
  const commit = await f.merge();
  assert.doesNotMatch(git(f.archive, "show", `${commit}:${folder}/d001.raw-3.md`), /terceira/);
  const result = await f.run("finish", ["--pr", "1"]); assert.equal(result.code, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /Withdrawal verified/);
});

// mutation: report a match without checking the holder file.
test("W13 scan compares original, metadata and holder; differing or unavailable bytes leave case open", async t => {
  const f = await fixture(t);
  const run = () => new Promise<{ stdout: string; stderr: string }>((resolve, reject) => execFile(process.execPath,
    [join(root, "scripts/withdraw.ts"), "scan", "staging", document.replace("d001", "p002")],
    { cwd: root, env: f.env, timeout: 15000 }, (e, stdout, stderr) => e ? reject(e) : resolve({ stdout, stderr })));
  const matching = await run();
  assert.match(matching.stdout, /Scan matches the holder's copy\./);
  assert.match(matching.stdout, /Holder file against file_sha256: equal/);
  f.holderBytes("different holder");
  const differingHolder = await run();
  assert.match(differingHolder.stdout, /Original against units.scan_sha256: equal/);
  assert.match(differingHolder.stdout, /Original against object metadata sha256: equal/);
  assert.match(differingHolder.stdout, /Holder file against file_sha256: differs/);
  assert.match(differingHolder.stdout, /Case stays open\./);
  assert.doesNotMatch(differingHolder.stdout, /Scan matches the holder's copy\./);
  f.holderBytes("holder");
  const objects = JSON.parse(readFileSync(f.statePath, "utf8"));
  const objectKey = `stillalone-scans-staging/scans/${document.replace("d001", "p002")}`;
  objects[objectKey] = "different scan"; writeFileSync(f.statePath, JSON.stringify(objects));
  assert.match((await run()).stdout, /differs[\s\S]*Case stays open\./);
  objects[objectKey] = "scan"; writeFileSync(f.statePath, JSON.stringify(objects)); f.holderUnavailable();
  assert.match((await run()).stdout, /not checked[\s\S]*Case stays open\./);
});

// mutation: map staging and production to the same archive repository.
test("W14 environment repositories and buckets stay separate; unknown env fails before tools", async t => {
  for (const environment of ["staging", "production"]) {
    const f = await fixture(t, environment), result = await f.prepare(); assert.equal(result.code, 0, result.stderr);
    const repos = f.calls().filter(a => a[0] === "gh" && a.includes("--repo")).map(a => a[a.indexOf("--repo") + 1]);
    assert.ok(repos.length); assert.ok(repos.every(r => r === `stillaloneorg/${environment === "staging" ? "archive-staging" : "archive"}`));
  }
  const result = await new Promise<string>(resolve => execFile(process.execPath, [join(root, "scripts/withdraw.ts"), "preview", "other", document],
    { cwd: root }, (_e, _out, err) => resolve(err)));
  assert.match(result, /env must be staging or production/);
});

// mutation: print a person row or raw external-tool diagnostics.
test("W15 prepare and finish never print a private address or credential", async t => {
  const f = await fixture(t); const prepared = await f.prepare(); assert.equal(prepared.code, 0, prepared.stderr);
  // Unlike finish's fixed failure result, prepare's PR-list parse error reaches the top-level catch unchanged.
  const failed = await f.run("prepare", ["--pages", "p002", "--expect", f.expect], {
    GH_PR_LIST_OUTPUT: "invented-secret-token private-person@example.invalid",
  });
  assert.notEqual(failed.code, 0);
  assert.equal(failed.stderr, "Withdrawal command could not complete. Material remains withheld.\n");
  await f.merge(); const finished = await f.run("finish", ["--pr", "1"]); assert.equal(finished.code, 0, finished.stderr);
  for (const result of [prepared, finished, failed]) {
    assert.doesNotMatch(result.stdout + result.stderr, /@|invented-secret-token|private-person|operator@example/);
  }
});
