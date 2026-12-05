import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { stringify } from "yaml";
import { effectivePage, validatePageList } from "../src/registry/validate.ts";
import { editDatabase, file, fixture, fixturePdf, header, jpeg, listPath, objectPrefix, pageList, ready,
  readyDatabase, root, sha256, type Fixture, type Result, type Row } from "./load-scans-fixtures.ts";

test("The production bucket stays empty during the slice", async t => {
  const f = await fixture(t, "production", "sample-collection");
  const result = await f.run();
  assert.equal(result.code, 1);
  assert.equal(result.stderr, "Production scan uploads outside Blue Book wait for the launch rehearsal.\n");
  assert.equal(result.stdout, "");
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
});

test("Endpoint overrides outside loopback stop before checkout or credential access", t => {
  const dir = mkdtempSync(join(root, ".load-scans-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const marker = join(dir, "cred-ran");
  writeFileSync(join(dir, "cred"), '#!/bin/sh\ntouch "$TMPDIR/cred-ran"\nexit 1\n', { mode: 0o755 });
  for (const key of ["LOAD_SCANS_CLOUDFLARE_API", "LOAD_SCANS_R2_ENDPOINT"]) {
    const result = spawnSync(process.execPath, ["scripts/load-scans.ts", "--env", "staging", "--project", "br-an",
      "--file", file, "--url", "http://localhost/holder.pdf", "--index", dir], { cwd: root, encoding: "utf8",
      env: { ...process.env, TMPDIR: dir, PATH: dir + ":" + process.env.PATH, LOAD_SCANS_CLOUDFLARE_API: "http://localhost",
        LOAD_SCANS_R2_ENDPOINT: "http://127.0.0.1", [key]: "https://localhost.example.invalid" } });
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp(key + " must use localhost or 127\\.0\\.0\\.1"));
    assert.equal(existsSync(marker), false);
  }
});

test("A project id publication refuses is named as the project", t => {
  const dir = mkdtempSync(join(root, ".load-scans-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const marker = join(dir, "access-ran");
  for (const command of ["git", "cred"]) {
    writeFileSync(join(dir, command), '#!/bin/sh\ntouch "$TMPDIR/access-ran"\nexit 1\n', { mode: 0o755 });
  }
  const guard = join(dir, "guard.mjs");
  writeFileSync(guard, 'import { writeFileSync } from "node:fs"; globalThis.fetch = async () => { writeFileSync(process.env.TMPDIR + "/access-ran", "fetch"); throw new Error("Unexpected request"); };\n');
  for (const flags of [[], ["--apply"]]) {
    const result = spawnSync(process.execPath, ["--import", guard, "scripts/load-scans.ts", "--env", "staging",
      "--project", "pursue", "--file", file, "--url", "https://holder.invalid/file", "--index", dir, ...flags],
      { cwd: root, encoding: "utf8", env: { ...process.env, TMPDIR: dir, PATH: dir + ":" + process.env.PATH,
        LOAD_SCANS_CLOUDFLARE_API: "http://localhost", LOAD_SCANS_R2_ENDPOINT: "http://127.0.0.1" } });
    assert.equal(result.status, 1);
    assert.equal(result.stderr, "--project must contain a hyphen after its first character; publication refuses a project id without one\n");
    assert.equal(result.stdout, "");
    assert.equal(existsSync(marker), false, "must stop before Git, credentials or requests");
  }
});

test("A scan altered at the holder stops the run", async t => {
  const f = await fixture(t);
  const original = stringify({ file, holder_url: "https://holder.invalid/file", file_sha256: sha256(f.pdf), page_count: 2,
    scan: "shown", text: "publish", pages: [{ page: 1, sha256: sha256(jpeg) }, { page: 2, scan: "holder_link" }] });
  mkdirSync(dirname(f.listFile), { recursive: true });
  writeFileSync(f.listFile, original);
  f.publishList();
  f.holder.bytes = Buffer.concat([f.pdf, Buffer.from("\n% altered\n")]);
  const result = await f.invoke([...f.base, "--file", file, "--url", "https://holder.invalid/file",
    "--source", f.source("changed.pdf", f.holder.bytes), "--apply"]);
  assert.equal(result.code, 1);
  assert.equal(result.stderr.split("\n")[0], "The holder file changed. Check the new copy before loading it.");
  assert.ok(result.stderr.includes(sha256(f.pdf)));
  assert.ok(result.stderr.includes(sha256(f.holder.bytes)));
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(f.marker), false);
  assert.equal(readFileSync(f.listFile, "utf8"), original);
});

test("A holder-link page does not count as a skipped upload", async t => {
  const f = await fixture(t);
  mkdirSync(dirname(f.listFile), { recursive: true });
  writeFileSync(f.listFile, stringify({ file, holder_url: "https://holder.invalid/file", file_sha256: sha256(f.pdf), page_count: 2,
    scan: "holder_link", text: "publish", pages: [{ page: 1, scan: "shown", sha256: sha256(jpeg) }, { page: 2 }] }));
  f.publishList();
  const result = await f.invoke([...f.base, "--file", file, "--url", "https://holder.invalid/file",
    "--source", f.source("mixed.pdf"), "--apply"]);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /pages=2 .*uploaded=1 skipped=0/);
});

test("A held page shown by an exception is never uploaded", async t => {
  const f = await fixture(t);
  f.write(f.path(), stringify({ file, holder_url: "https://holder.invalid/file", file_sha256: sha256(f.pdf), page_count: 2,
    scan: "holder_link", text: "publish", pages: [{ page: 1, scan: "shown", sha256: sha256(jpeg) }, { page: 2 }] }));
  f.publishList();
  const result = await f.batch([{ file, source: f.source("mixed.pdf"), pages: 2, held: "1" }], ["--apply"]);
  assert.equal(result.code, 0, result.stderr);
  assert.ok(!f.requests.includes("PUT " + f.key(file, 1)), "held page must not be uploaded");
  const list = validList(f, file);
  assert.deepEqual(list.pages[0], { page: 1, scan: "none", text: "held" });
  assert.deepEqual(effectivePage(list, list.pages[1]), { scan: "holder_link", text: "publish" });
});

test("A reload uploads nothing", async t => {
  const f = await fixture(t);
  const first = await f.run();
  assert.equal(first.code, 0, first.stderr);
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 2);
  const yaml = readFileSync(f.listFile, "utf8");
  const list = validatePageList(listPath, yaml, null, true, { repository: "stillaloneorg/index-staging" });
  assert.ok(list.ok, JSON.stringify(list));
  assert.equal(list.value.file_sha256, sha256(f.pdf));
  assert.equal(list.value.holder_url, f.url);
  assert.equal(list.value.scan, "shown");
  assert.equal(list.value.text, "publish");
  for (const [index, type] of ["image/jpeg", "image/png"].entries()) {
    const stored = f.objects.get(objectPrefix + "00" + (index + 1))!;
    assert.equal(stored.contentType, type);
    assert.equal(stored.hash, sha256(stored.body));
    assert.deepEqual(list.value.pages[index], { page: index + 1, sha256: stored.hash });
  }
  f.publishList();
  f.requests.length = 0;
  const second = await f.run();
  assert.equal(second.code, 0, second.stderr);
  assert.match(second.stdout, /uploaded=0 skipped=2/);
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 0);
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ")).length, 2);
  assert.equal(f.requests.filter(r => r === "GET /holder.pdf").length, 1);
  assert.equal(readFileSync(f.listFile, "utf8"), yaml);
});

test("A stored scan differs", async t => {
  const f = await fixture(t);
  const key = objectPrefix + "001";
  const stored = { body: Buffer.from("old"), hash: sha256(Buffer.from("old")), contentType: "image/jpeg" };
  f.objects.set(key, stored);
  const result = await f.run();
  assert.equal(result.code, 1);
  assert.equal(result.stderr.split("\n")[0], "The saved scan differs. Nothing was replaced.");
  assert.ok(result.stderr.split("\n")[1].includes(file));
  assert.match(result.stderr.split("\n")[1], /(?:page 1|p0*1)\b/);
  assert.ok(result.stderr.includes(stored.hash));
  assert.ok(result.stderr.includes(sha256(jpeg)));
  assert.ok(!f.requests.includes("PUT " + key));
  assert.deepEqual(f.objects.get(key), stored);
  assert.equal(existsSync(f.listFile), false);
});

test("The stored JPEG is byte-identical to the embedded stream", async t => {
  const f = await fixture(t);
  const result = await f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(f.objects.get(objectPrefix + "001")?.body, jpeg);
});

function ok(result: Result) { assert.equal(result.code, 0, result.stderr); }
function line(result: Result, expected: string) {
  assert.ok(result.stdout.split("\n").includes(expected), `Missing line: ${expected}\n${result.stdout}\n${result.stderr}`);
}
function refused(f: Fixture, result: Result, name: string, reason: RegExp, row = 1) {
  assert.equal(result.code, 1, result.stdout);
  assert.ok(result.stderr.startsWith(`row ${row} (${name}): `), result.stderr);
  assert.match(result.stderr, reason);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
}
function validList(f: Fixture, name: string) {
  const checked = validatePageList(f.path(name), readFileSync(join(f.checkout, f.path(name)), "utf8"), null, true,
    { repository: `stillaloneorg/${f.environment === "production" ? "index" : "index-staging"}` });
  assert.ok(checked.ok, JSON.stringify(checked));
  return checked.value;
}
function extractedPng(f: Fixture) {
  const source = f.source("png-source.pdf", fixturePdf([127]));
  execFileSync("pdfimages", ["-png", source, join(f.dir, "png-page")]);
  return readFileSync(join(f.dir, "png-page-000.png"));
}

test("A batch is priced before anything is sent", async t => {
  const f = await fixture(t);
  const source = f.source("pair.pdf", fixturePdf(["jpeg", "jpeg"]));
  const before = f.git(f.checkout, "status", "--porcelain");
  const result = await f.batch([{ file: "pair", source, pages: 2 }, { file: "held", pages: 3, held: "1-3" }]);
  f.cleanDryRun(before);
  ok(result);
  for (const expected of ["lists new=2 changed=0 unchanged=0", "pages shown=2 holder_link=0 none=3 publish=2 held=3",
    `upload pages=2 bytes=${2 * jpeg.length}`, "requests head=4 put=2", "link-only held pages=3",
    "repeated pair p2 = pair p1", `write ${f.path("pair")}`, `write ${f.path("held")}`]) line(result, expected);
  assert.equal(existsSync(join(f.checkout, f.path("pair"))), false);
});

test("A single-file dry run downloads only the holder and removes its temporary folder", async t => {
  const f = await fixture(t);
  const result = await f.invoke([...f.base, "--file", file, "--url", f.url]);
  f.cleanDryRun("");
  assert.deepEqual(f.requests, ["GET /holder.pdf"]);
  ok(result);
  line(result, "lists new=1 changed=0 unchanged=0");
  line(result, "pages shown=2 holder_link=0 none=0 publish=2 held=0");
  line(result, "requests head=4 put=2");
  line(result, `write ${listPath}`);
  assert.match(result.stdout, /^upload pages=2 bytes=\d+$/m);
});

test("Apply checks the last row before sending the first page", async t => {
  const f = await fixture(t);
  const result = await f.batch([{ file: "good", source: f.source("good.pdf") }, { file: "bad", source: f.source("bad.txt", Buffer.from("bad")) }], ["--apply"]);
  refused(f, result, "bad", /unsupported|\.txt|type/i, 2);
  assert.equal(existsSync(join(f.checkout, f.path("good"))), false);
});

test("A wrong target stops first", async t => {
  const f = await fixture(t);
  const source = f.source("local.pdf");
  const single = ["--project", "br-an", "--file", file, "--url", f.url, "--index", f.checkout, "--source", source, "--apply"];
  for (const environment of ["wrong", "production"]) {
    const result = await f.invoke(["--env", environment, ...single]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, environment === "wrong" ? /env|environment/i : /origin|repository|index-staging/i);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
  }
  f.git(f.checkout, "remote", "set-url", "--push", "origin", "https://github.com/stillaloneorg/index.git");
  const push = await f.invoke(["--env", "staging", ...single]);
  assert.equal(push.code, 1);
  assert.match(push.stderr, /push|origin|repository/i);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
});

test("All supported origin URL spellings target the staging repository", async t => {
  const f = await fixture(t);
  for (const url of ["https://github.com/stillaloneorg/index-staging", "ssh://git@github.com/stillaloneorg/index-staging.git", "git@github.com:stillaloneorg/index-staging"]) {
    // Resolve HTTPS transport to named SSH transport, then redirect it locally.
    writeFileSync(f.env.GIT_CONFIG_GLOBAL!, '[url "ssh://git@github.com/stillaloneorg/index-staging.git"]\n\tinsteadOf = https://github.com/stillaloneorg/index-staging\n');
    f.git(f.checkout, "remote", "set-url", "origin", url);
    const result = await f.batch([{ file: "links", pages: 1 }], ["--scan", "holder_link"]);
    f.cleanDryRun("");
    ok(result);
  }
});

test("Production scans stay refused", async t => {
  const f = await fixture(t, "production", "sample-collection");
  const result = await f.batch([{ file: "links", pages: 2, held: "1-2" }, { file: "shown", source: f.source("shown.pdf") }], ["--apply"]);
  assert.equal(result.code, 1);
  assert.equal(result.stderr, "Production scan uploads outside Blue Book wait for the launch rehearsal.\n");
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(join(f.checkout, f.path("links"))), false);
});

test("A link-only list", async t => {
  for (const scan of ["holder_link", "none"]) {
    const f = await fixture(t, "production", "sample-collection");
    // This missing source is deliberately never opened.
    const result = await f.batch([{ file: "links", source: join(f.dir, "absent.pdf"), pages: 4 }], ["--scan", scan, "--apply"]);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
    ok(result);
    const list = validList(f, "links");
    assert.equal(list.page_count, 4);
    assert.equal(list.file_sha256, null);
    assert.equal(list.scan, scan);
    assert.deepEqual(list.pages, [1, 2, 3, 4].map(page => ({ page })));
    line(result, "link-only links pages=4");
    line(result, `write ${f.path("links")}`);
  }
});

test("A held page in production Brazil", async t => {
  const f = await fixture(t, "production");
  const result = await f.batch([{ file: "brazil", pages: 26, held: "1-10;25" }], ["--scan", "holder_link", "--apply"]);
  ok(result);
  const list = validList(f, "brazil");
  assert.equal(list.scan, "holder_link");
  assert.equal(list.file_sha256, null);
  for (const entry of list.pages) {
    assert.deepEqual(effectivePage(list, entry), { scan: "holder_link", text: entry.page <= 10 || entry.page === 25 ? "held" : "publish" });
    assert.equal(entry.sha256, undefined);
  }
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(f.marker), false);
});

test("Inventory accepts 199 rows and refuses 200 before sending", async t => {
  const f = await fixture(t);
  const rows = Array.from({ length: 200 }, (_, i) => ({ file: `roll-${i + 1}`, pages: 1 }));
  for (const flags of [[], ["--apply"]]) {
    const accepted = await f.batch(rows.slice(0, 199), ["--scan", "holder_link", ...flags]);
    ok(accepted);
    const rejected = await f.batch(rows, ["--scan", "holder_link", ...flags]);
    refused(f, rejected, "roll-200", /199|200|fewer|limit|rows/i, 200);
  }
});

test("An inventory inside the checkout is refused", async t => {
  const f = await fixture(t);
  const path = f.inventory([{ file: "links", pages: 1 }], join(f.checkout, "private.tsv"));
  const result = await f.invoke([...f.base, "--inventory", path, "--scan", "holder_link", "--apply"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /inventory.*(?:outside|inside|checkout)/i);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
});

test("Inventory has exactly six tab-separated columns", async t => {
  const f = await fixture(t);
  const path = join(f.dir, "malformed.tsv");
  for (const contents of [
    header + "\nlinks\thttps://holder.invalid/file\textra\tcolumn\t1\t\t\n",
    header + "\nlinks\thttps://holder.invalid/file\t\t1\t\n",
    header.replace("checked", "unknown") + "\nlinks\thttps://holder.invalid/file\t\t1\t\t\n",
    "url\tfile\tsource\tpages\theld\tchecked\nhttps://holder.invalid/file\tlinks\t\t1\t\t\n",
  ]) {
    writeFileSync(path, contents);
    const result = await f.invoke([...f.base, "--inventory", path, "--scan", "holder_link"]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /header|column|tab/i);
    if (contents.startsWith(header + "\n")) assert.ok(result.stderr.startsWith("row 1 (links): "), result.stderr);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
  }
});

for (const [name, value] of [["dot-dot", "a..b"], ["leading dot", ".hidden"], ["over 100 bytes", "é".repeat(51)],
  ["control character", "a\x01b"], ["backslash", "a\\b"]]) {
  test(`Publication refuses an inventory name with ${name}`, async t => {
    const f = await fixture(t);
    const result = await f.batch([{ file: value, pages: 1 }], ["--scan", "holder_link", "--apply"]);
    refused(f, result, value, /name|path|file|100|byte|control|backslash/i);
  });
}

test("Names collide by case with both inventory rows and existing lists", async t => {
  const f = await fixture(t);
  let result = await f.batch([{ file: "Roll", pages: 1 }, { file: "roll", pages: 1 }], ["--scan", "holder_link", "--apply"]);
  refused(f, result, "roll", /case|colli|name|duplicate/i, 2);
  f.write(f.path("Roll"), stringify(pageList("Roll")));
  f.commit();
  result = await f.batch([{ file: "roll", pages: 1 }], ["--scan", "holder_link", "--apply"]);
  refused(f, result, "roll", /case|colli|name|duplicate/i);
});

test("Symbolic-link sources and list paths are refused", async t => {
  const f = await fixture(t);
  const source = f.source("source.pdf");
  const linked = join(f.dir, "link.pdf");
  symlinkSync(source, linked);
  refused(f, await f.batch([{ file: "links", source: linked }], ["--apply"]), "links", /symbolic|symlink/i);
  const original = f.source("original.yaml", Buffer.from(stringify(pageList("links"))));
  mkdirSync(join(f.checkout, `projects/${f.project}`), { recursive: true });
  symlinkSync(original, join(f.checkout, f.path("links")));
  f.commit();
  refused(f, await f.batch([{ file: "links", pages: 1 }], ["--scan", "holder_link", "--apply"]), "links", /symbolic|symlink/i);
  assert.equal(readFileSync(original, "utf8"), stringify(pageList("links")));
});

test("Unsupported sources and missing or mismatched page counts name their row", async t => {
  const f = await fixture(t);
  for (const [row, flags, reason] of [
    [{ file: "bad", source: f.source("bad.gif", Buffer.from("GIF89a")) }, [], /unsupported|\.gif|type/i],
    [{ file: "bad" }, ["--scan", "holder_link"], /pages|count/i],
    [{ file: "bad", source: f.source("two.pdf"), pages: 1 }, [], /pages|count|2/i],
  ] as [Row, string[], RegExp][]) {
    refused(f, await f.batch([row], [...flags, "--apply"]), "bad", reason);
  }
});

test("A holder link publication would refuse", async t => {
  const f = await fixture(t);
  for (const url of ["http://holder.invalid/file", "https://user:pw@holder.invalid/file"]) {
    refused(f, await f.batch([{ file: "links", url, pages: 1 }], ["--scan", "holder_link", "--apply"]), "links", /url|https|credential/i);
  }
});

test("Shown inventory pages require a local source", async t => {
  const f = await fixture(t);
  refused(f, await f.batch([{ file: "shown", url: f.url, pages: 2 }], ["--apply"]), "shown", /source/i);
});

test("Single JPEG and PNG files are stored byte for byte", async t => {
  const f = await fixture(t);
  const png = extractedPng(f);
  const rows = ["jpg", "jpeg", "png"].map(ext => ({ file: ext, source: f.source(`single.${ext}`, ext === "png" ? png : jpeg), pages: 1 }));
  const result = await f.batch(rows, ["--apply"]);
  ok(result);
  for (const row of rows) {
    const bytes = row.file === "png" ? png : jpeg;
    const list = validList(f, row.file);
    assert.equal(list.page_count, 1);
    assert.equal(list.file_sha256, sha256(bytes));
    assert.deepEqual(list.pages, [{ page: 1, sha256: sha256(bytes) }]);
    assert.deepEqual(f.objects.get(f.key(row.file)), { body: bytes, hash: sha256(bytes), contentType: row.file === "png" ? "image/png" : "image/jpeg" });
  }
  assert.deepEqual(f.conditionals, ["*", "*", "*"]);
  assert.doesNotMatch(result.stdout, /^flagged /m);
  assert.match(result.stdout.trimEnd().split("\n").at(-1)!, /^pages=3 bytes=\d+ uploaded=3 skipped=0 seconds=\d+(?:\.\d+)?$/);
});

test("PURSUE release names preserve both copies of holder id X", async t => {
  const f = await fixture(t);
  const rows = [{ file: "r03-X", source: f.source("release3.jpg", jpeg), pages: 1 },
    { file: "r04-X", source: f.source("release4.pdf", fixturePdf(["jpeg", 127])), pages: 2 }];
  const result = await f.batch(rows, ["--apply"]);
  ok(result);
  assert.equal(validList(f, "r03-X").page_count, 1);
  assert.equal(validList(f, "r04-X").page_count, 2);
  assert.equal(f.objects.size, 3);
  line(result, "repeated r04-X p1 = r03-X p1");
  assert.match(result.stdout, /^pages=3 .*uploaded=3 skipped=0 /m);
});

test("Denmark repeats remain ordinary pages in both parts", async t => {
  const f = await fixture(t);
  const rows = [{ file: "part3", source: f.source("part3.pdf", fixturePdf(Array.from({ length: 90 }, (_, i) => i + 1))), pages: 90 },
    { file: "part4", source: f.source("part4.pdf", fixturePdf(Array.from({ length: 10 }, (_, i) => i + 81))), pages: 10 }];
  const dry = await f.batch(rows);
  f.cleanDryRun("");
  ok(dry);
  for (let page = 1; page <= 10; page++) line(dry, `repeated part4 p${page} = part3 p${page + 80}`);
  line(dry, "pages shown=100 holder_link=0 none=0 publish=100 held=0");
  const applied = await f.batch(rows, ["--apply"]);
  ok(applied);
  const a = validList(f, "part3"), b = validList(f, "part4");
  assert.equal(a.pages.length, 90);
  assert.equal(b.pages.length, 10);
  for (const entry of b.pages) {
    assert.equal(entry.sha256, a.pages[entry.page + 79].sha256);
    assert.deepEqual(effectivePage(b, entry), { scan: "shown", text: "publish" });
  }
  assert.equal(f.objects.size, 100);
});

test("A box drawn over the image", async t => {
  const f = await fixture(t);
  const row = { file: "boxed", source: f.source("boxed.pdf", fixturePdf(["jpeg"], "0 0 4 4 re f")), pages: 1 };
  const dry = await f.batch([row]);
  f.cleanDryRun("");
  ok(dry);
  line(dry, "flagged boxed p1");
  refused(f, await f.batch([row], ["--apply"]), "boxed", /^row 1 \(boxed\): page 1 is flagged by the render check\n$/);
  const held = await f.batch([{ ...row, held: "1" }], ["--apply"]);
  ok(held);
  assert.deepEqual(effectivePage(validList(f, "boxed"), f.list("boxed").pages[0]), { scan: "none", text: "held" });
  assert.deepEqual(f.requests, []);
  f.commit(); // The next inventory does not include boxed, so its list must be committed first.
  const checked = await f.batch([{ ...row, file: "checked", checked: "1" }], ["--apply"]);
  ok(checked);
  assert.doesNotMatch(checked.stdout, /^flagged /m);
  assert.ok(f.objects.has(f.key("checked")));
});

test("Stroked paths and visible glyphs flag while invisible OCR and plain images pass", async t => {
  const f = await fixture(t);
  for (const [name, drawing, flagged] of [
    ["stroke", "0 0 m 4 4 l S", true],
    ["glyph", "BT /F1 8 Tf (text) Tj ET", true],
    ["second-image", "q 2 0 0 2 0 0 cm /Im Do Q", true],
    ["ocr", "BT 3 Tr /F1 8 Tf (text) Tj ET", false],
    ["plain", "", false],
  ] as const) {
    const source = f.source(name + ".pdf", fixturePdf(["jpeg"], drawing));
    const dry = await f.batch([{ file: name, source }]);
    f.cleanDryRun("");
    ok(dry);
    if (flagged) line(dry, `flagged ${name} p1`);
    else {
      assert.doesNotMatch(dry.stdout, /^flagged /m);
      ok(await f.batch([{ file: name, source }], ["--apply"]));
      f.commit();
      f.requests.length = 0;
      rmSync(f.marker, { force: true });
    }
  }
});

test("Existing YAML defaults exceptions and comments survive repeated holds", async t => {
  const f = await fixture(t);
  const source = f.source("existing.pdf");
  const original = `# Keep this rights note exactly.\nfile: existing\nholder_url: https://holder.invalid/file\nfile_sha256: ${sha256(f.pdf)} # source note\npage_count: 2\nscan: holder_link # default note\ntext: publish\npages:\n  - page: 1 # shown exception\n    scan: shown\n    sha256: ${sha256(jpeg)}\n  - page: 2 # permanent position\n`;
  f.write(f.path("existing"), original);
  f.commit();
  const row = { file: "existing", source, pages: 2, held: "2" };
  const result = await f.batch([row], ["--scan", "none", "--text", "held", "--apply"]);
  ok(result);
  const saved = readFileSync(join(f.checkout, f.path("existing")), "utf8");
  assert.equal(saved, original + "    text: held\n");
  const list = validList(f, "existing");
  assert.equal(list.scan, "holder_link");
  assert.equal(list.text, "publish");
  assert.deepEqual(list.pages[0], { page: 1, scan: "shown", sha256: sha256(jpeg) });
  assert.deepEqual(effectivePage(list, list.pages[1]), { scan: "holder_link", text: "held" });
  f.requests.length = 0;
  const repeated = await f.batch([row], ["--scan", "shown", "--text", "held", "--apply"]);
  ok(repeated);
  assert.equal(readFileSync(join(f.checkout, f.path("existing")), "utf8"), saved);
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 0);
});

test("A held range on a shown file never uploads its held pages", async t => {
  const f = await fixture(t);
  const rows = [{ file: "held", source: f.source("held.pdf", fixturePdf([1, 2, 3, 4])), pages: 4, held: "1-2;4" }];
  const result = await f.batch(rows, ["--apply"]);
  ok(result);
  const list = validList(f, "held");
  assert.equal(list.pages.length, 4);
  for (const entry of list.pages) {
    assert.deepEqual(effectivePage(list, entry), { scan: entry.page === 3 ? "shown" : "none", text: entry.page === 3 ? "publish" : "held" });
    if (entry.page !== 3) assert.equal(entry.sha256, undefined);
  }
  assert.deepEqual([...f.objects.keys()], [f.key("held", 3)]);
  const again = await f.batch(rows, ["--apply"]);
  ok(again);
  assert.deepEqual(f.list("held"), list);
});

test("A page held by the list default or an exception never uploads its scan", async t => {
  const f = await fixture(t);
  f.write(f.path("excepted"), stringify({ file: "excepted", holder_url: "https://holder.invalid/file", file_sha256: sha256(jpeg),
    page_count: 1, scan: "shown", text: "publish", pages: [{ page: 1, text: "held", sha256: sha256(jpeg) }] }));
  f.commit();
  const source = f.source("held.jpg", jpeg);
  const result = await f.batch([{ file: "excepted", source, pages: 1 }, { file: "default", source, pages: 1 }],
    ["--text", "held", "--apply"]);
  ok(result);
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false, "a held page must not be uploaded");
  for (const name of ["excepted", "default"]) {
    const list = validList(f, name);
    assert.deepEqual(effectivePage(list, list.pages[0]), { scan: "none", text: "held" });
    assert.equal(list.pages[0].sha256, undefined);
  }
});

test("A corrected holder address in the inventory reaches an existing list", async t => {
  const f = await fixture(t);
  f.write(f.path("moved"), stringify({ file: "moved", holder_url: "http://holder.invalid/file", file_sha256: null,
    page_count: 1, scan: "holder_link", text: "publish", pages: [{ page: 1 }] }));
  f.commit();
  const result = await f.batch([{ file: "moved", url: "https://holder.invalid/moved", pages: 1 }], ["--apply"]);
  ok(result);
  line(result, "lists new=0 changed=1 unchanged=0");
  assert.equal(validList(f, "moved").holder_url, "https://holder.invalid/moved");
});

test("A conditional PUT race is checked again and counted as stored", async t => {
  const f = await fixture(t);
  f.races.add(f.key("race"));
  const result = await f.batch([{ file: "race", source: f.source("race.jpg", jpeg) }], ["--apply"]);
  ok(result);
  assert.deepEqual(f.requests.filter(r => /^(HEAD|PUT) /.test(r)), ["HEAD " + f.key("race"), "PUT " + f.key("race"), "HEAD " + f.key("race")]);
  assert.deepEqual(f.conditionals, ["*"]);
  assert.match(result.stdout, /^pages=1 bytes=0 uploaded=0 skipped=1 seconds=/m);
  validList(f, "race");
});

test("An interrupted batch is repeated", async t => {
  const f = await fixture(t);
  const rows = ["first", "second"].map(file => ({ file, source: f.source(file + ".jpg", jpeg) }));
  f.failures.add(f.key("second"));
  const stopped = await f.batch(rows, ["--apply"]);
  assert.equal(stopped.code, 1);
  validList(f, "first");
  assert.equal(existsSync(join(f.checkout, f.path("second"))), false);
  assert.ok(f.objects.has(f.key("first")));
  f.failures.clear();
  f.requests.length = 0;
  const repeated = await f.batch(rows, ["--apply"]);
  ok(repeated);
  validList(f, "first");
  validList(f, "second");
  assert.deepEqual(f.requests.filter(r => r.startsWith("PUT ")), ["PUT " + f.key("second")]);
  assert.match(repeated.stdout, /^pages=2 .*uploaded=1 skipped=1 seconds=/m);
});

test("Other uncommitted changes and a freshly fetched main ahead stop loading", async t => {
  const f = await fixture(t);
  f.write(f.path("other"), stringify(pageList("other")));
  f.commit();
  const source = f.source("input.jpg", jpeg);
  for (const path of ["unrelated.txt", f.path("other")]) {
    const before = existsSync(join(f.checkout, path)) ? readFileSync(join(f.checkout, path)) : null;
    f.write(path, "# hand edit\n");
    const result = await f.batch([{ file: "input", source }], ["--apply"]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /checkout|uncommitted|clean|change/i);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
    if (before) f.write(path, before); else rmSync(join(f.checkout, path));
  }
  const clone = join(f.dir, "ahead");
  f.git(f.dir, "clone", f.bare, clone);
  f.git(clone, "commit", "--allow-empty", "-m", "Advance remote main");
  f.git(clone, "push", "origin", "main");
  const ahead = await f.batch([{ file: "input", source }], ["--apply"]);
  assert.equal(ahead.code, 1);
  assert.match(ahead.stderr, /HEAD|main|checkout/i);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
});

function openingFailure(result: Result, cause: string, name: string) {
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stdout, /^opening check: FAIL$/m);
  const names = [name, `br-an/${name}`];
  assert.ok(result.stdout.split("\n").some(l => names.some(n => l === `fail ${cause} ${n}`)), result.stdout);
}

test("Ready status prints each state and registry evidence without bucket access", async t => {
  for (const state of ["draft", "approved", "open", "paused"]) {
    const f = await fixture(t);
    const head = readyDatabase(f, undefined, state);
    const result = await ready(f);
    ok(result);
    line(result, `state ${state}`);
    line(result, `cursor ${head} main ${head} equal`);
    line(result, `last-state-change ${state} 100`);
    line(result, `refused ${f.path("refused")} invalid 101`);
    assert.doesNotMatch(result.stdout, /^opening check:/m, "omitting inventory requests status only");
    assert.deepEqual(f.requests, []);
    assert.equal(existsSync(f.marker), false);
    assert.ok(existsSync(f.env.FAKE_D1_CALLS!), "status must query D1 through fake wrangler");
    if (state !== "approved") {
      const opening = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
      openingFailure(opening, "state", state);
      line(opening, `state ${state}`);
      assert.deepEqual(f.requests, []);
    }
  }
});

test("Ready passes a cut approved collection and HEADs each shown page once", async t => {
  const f = await fixture(t);
  const head = readyDatabase(f, [pageList("shown", "shown", 2), pageList("links")]);
  const result = await ready(f, f.inventory([{ file: "shown", pages: 2 }, { file: "links", pages: 1 }]));
  ok(result);
  line(result, "state approved");
  line(result, `cursor ${head} main ${head} equal`);
  line(result, "opening check: PASS");
  assert.deepEqual(f.requests.filter(r => r.startsWith("HEAD ")), ["HEAD " + f.key("shown", 1), "HEAD " + f.key("shown", 2)]);
  assert.equal(readFileSync(f.marker, "utf8"), "get stillalone/cloudflare-r2/staging/site\n");
});

test("Ready reports a missing cursor and a cursor behind fetched main", async t => {
  const f = await fixture(t);
  const head = readyDatabase(f);
  for (const cursor of [null, "0".repeat(40)]) {
    editDatabase(f, `UPDATE registry_cursor SET "commit" = ${cursor === null ? "NULL" : `'${cursor}'`}`);
    const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
    assert.equal(result.code, 1);
    line(result, `cursor ${cursor ?? "none"} main ${head} behind`);
    assert.match(result.stdout, /^fail cursor .+$/m);
    line(result, "opening check: FAIL");
  }
});

for (const [name, path] of [["project", "projects/br-an.yaml"], ["list", "projects/br-an/roll.yaml"]]) {
  test(`Ready refuses an unaccepted or refused ${name} blob`, async t => {
    const f = await fixture(t);
    readyDatabase(f);
    for (const sql of [`UPDATE registry_files SET blob = '${"0".repeat(40)}' WHERE path = '${path}'`,
      `DELETE FROM registry_files WHERE path = '${path}'`]) {
      editDatabase(f, sql);
      const status = await ready(f);
      ok(status);
      line(status, `differs ${path}`);
      line(status, `refused ${f.path("refused")} invalid 101`);
      const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
      openingFailure(result, "differs", path);
    }
  });
}

test("Ready names an accepted path missing from Git", async t => {
  const f = await fixture(t);
  readyDatabase(f);
  f.git(f.checkout, "rm", f.path("roll"));
  const head = f.commit();
  editDatabase(f, `UPDATE registry_cursor SET "commit" = '${head}'`);
  const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
  line(result, `differs ${f.path("roll")}`);
  openingFailure(result, "differs", f.path("roll"));
});

test("A missing roll blocks opening", async t => {
  const f = await fixture(t);
  readyDatabase(f);
  const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }, { file: "missing", pages: 2 }]));
  openingFailure(result, "missing-list", "missing");
});

test("An accepted list without an inventory row blocks opening", async t => {
  const f = await fixture(t);
  readyDatabase(f, [pageList("roll"), pageList("extra")]);
  const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
  openingFailure(result, "missing-row", "extra");
});

test("An uncut file blocks opening", async t => {
  const f = await fixture(t);
  readyDatabase(f);
  editDatabase(f, "UPDATE files SET cut_at = NULL WHERE id = 'br-an/roll'");
  openingFailure(await ready(f, f.inventory([{ file: "roll", pages: 1 }])), "uncut", "roll");
});

test("A page left in d000 blocks opening even when cut_at is set", async t => {
  const f = await fixture(t);
  readyDatabase(f);
  editDatabase(f, "UPDATE units SET document = 'br-an/roll/d000'");
  openingFailure(await ready(f, f.inventory([{ file: "roll", pages: 1 }])), "d000", "roll");
});

test("A missing scan blocks opening", async t => {
  const f = await fixture(t);
  readyDatabase(f, [pageList("roll", "shown")]);
  for (const hash of [null, sha256("different")]) {
    if (hash === null) f.objects.delete(f.key("roll"));
    else f.objects.set(f.key("roll"), { body: Buffer.from("different"), hash, contentType: "image/jpeg" });
    const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
    openingFailure(result, "scan", "roll/p001");
    assert.equal(f.requests.filter(r => r === "HEAD " + f.key("roll")).length, 1);
    f.requests.length = 0;
  }
});

test("Ready checks a holder link on every sibling page", async t => {
  const f = await fixture(t);
  const list = pageList("roll", "shown", 2);
  list.pages[1] = { page: 2, scan: "holder_link" };
  readyDatabase(f, [list]);
  for (const url of ["http://holder.invalid/file", "https://user:pw@holder.invalid/file"]) {
    editDatabase(f, `UPDATE units SET holder_url = '${url}' WHERE holder_page = 2`);
    const result = await ready(f, f.inventory([{ file: "roll", pages: 2 }]));
    // A sibling can prevent the whole file's publication even with a safe shown page.
    assert.equal(result.code, 1);
    assert.match(result.stdout, /^fail url (?:br-an\/)?roll(?:\/p002)?$/m);
    line(result, "opening check: FAIL");
    f.requests.length = 0;
  }
});

test("Ready applies publication path rules", async t => {
  for (const names of [["a..b"], [".hidden"], ["é".repeat(51)]]) {
    const f = await fixture(t);
    readyDatabase(f, names.map(name => pageList(name)));
    const result = await ready(f, f.inventory(names.map(file => ({ file, pages: 1 }))));
    assert.equal(result.code, 1);
    assert.ok(result.stdout.split("\n").some(line => line === `fail path ${names[0]}` || line === `fail path br-an/${names[0]}`), result.stdout);
    line(result, "opening check: FAIL");
  }
});

test("A collection without a readable page blocks opening", async t => {
  for (const list of [pageList("roll", "none"), { ...pageList("roll"), text: "held" as const }]) {
    const f = await fixture(t);
    readyDatabase(f, [list]);
    editDatabase(f, "UPDATE files SET cut_at = NULL");
    const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }]));
    openingFailure(result, "unreadable", "br-an");
    line(result, "note no-readable-page roll");
    assert.doesNotMatch(result.stdout, /^fail uncut /m);
  }
});

test("A wholly held file does not block", async t => {
  const f = await fixture(t);
  const held = { ...pageList("held"), text: "held" as const };
  readyDatabase(f, [pageList("roll"), held]);
  editDatabase(f, "UPDATE files SET cut_at = NULL WHERE id = 'br-an/held'; UPDATE units SET document = 'br-an/held/d000' WHERE file = 'br-an/held'");
  const result = await ready(f, f.inventory([{ file: "roll", pages: 1 }, { file: "held", pages: 1 }]));
  ok(result);
  line(result, "note no-readable-page held");
  line(result, "opening check: PASS");
});

test("A mixed document is reported without blocking opening", async t => {
  const f = await fixture(t);
  const list = pageList("roll", "holder_link", 2);
  list.pages[1].text = "held";
  readyDatabase(f, [list]);
  const result = await ready(f, f.inventory([{ file: "roll", pages: 2 }]));
  ok(result);
  line(result, "note mixed-document br-an/roll/d001");
  line(result, "opening check: PASS");
});

test("Ready accepts 400 inventory rows without credentials or bucket requests", async t => {
  const f = await fixture(t, "production", "sample-collection");
  const lists = Array.from({ length: 400 }, (_, i) => pageList(`roll-${i + 1}`));
  readyDatabase(f, lists);
  const result = await ready(f, f.inventory(lists.map(l => ({ file: l.file, pages: 1 }))));
  ok(result);
  line(result, "opening check: PASS");
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(f.marker), false);
  const calls = readFileSync(f.env.FAKE_D1_CALLS!, "utf8");
  assert.match(calls, /stillalone-production/);
});


test("Dry-run list counts distinguish new changed and unchanged files", async t => {
  const f = await fixture(t);
  for (const name of ["unchanged", "changed"]) f.write(f.path(name), stringify(pageList(name, "shown")));
  f.commit();
  const source = f.source("same.jpg", jpeg);
  const result = await f.batch([{ file: "unchanged", source, pages: 1 },
    { file: "changed", source, pages: 1, held: "1" }, { file: "new", source, pages: 1 }]);
  f.cleanDryRun("");
  ok(result);
  line(result, "lists new=1 changed=1 unchanged=1");
  line(result, "pages shown=2 holder_link=0 none=1 publish=2 held=1");
  line(result, `write ${f.path("changed")}`);
  line(result, `write ${f.path("new")}`);
  assert.equal(result.stdout.split("\n").includes(`write ${f.path("unchanged")}`), false);
});
