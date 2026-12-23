import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";
import { parse, stringify } from "yaml";
import { effectivePage, validatePageList } from "../src/registry/validate.ts";
import { editDatabase, file, fixture, holdHeads, fixturePdf, header, jpeg, listPath, objectPrefix, pageList, ready,
  inlineMask, readyDatabase, renderPdf, root, sha256, stencilPdf, tiny, white, type Fixture, type Result, type Row } from "./load-scans-fixtures.ts";
import { visibleDrawing } from "./load-scans.ts";

test("A production apply with a shown page asks for the production credential only", async t => {
  const f = await fixture(t, "production", "sample-collection");
  ok(await f.batch([{ file: "shown", source: f.source("shown.jpg", jpeg), pages: 1 }], ["--apply"]));
  assert.equal(readFileSync(f.marker, "utf8"), "get stillalone/cloudflare-r2/prod/site\n");
  assert.equal(f.requests[0], "GET /accounts/bce2723632624f142068cc982049c38c/tokens/verify");
  const paths = [f.key("shown"), f.key("shown") + ".page", f.key("shown") + ".small"];
  assert.deepEqual(f.requests.filter(r => r.startsWith("PUT ")).sort(), paths.map(path => "PUT " + path).sort());
  assert.deepEqual(f.requests.slice(1, 3), ["HEAD /stillalone-scans-staging", "HEAD /stillalone-scans-production"]);
  assert.ok(f.requests.slice(3).every(r => /^(HEAD|PUT) \/stillalone-scans-production\/scans\//.test(r)));
});

test("Staging asks for the staging credential only", async t => {
  const f = await fixture(t);
  ok(await f.batch([{ file: "shown", source: f.source("shown.jpg", jpeg), pages: 1 }], ["--apply"]));
  assert.equal(readFileSync(f.marker, "utf8"), "get stillalone/cloudflare-r2/staging/site\n");
});

test("A production dry run and a production link-only list read no credential", async t => {
  const f = await fixture(t, "production", "sample-collection");
  ok(await f.batch([{ file: "shown", source: f.source("shown.jpg", jpeg), pages: 1 }]));
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(join(f.checkout, f.path("shown"))), false);
  ok(await f.batch([{ file: "links", pages: 1 }], ["--scan", "holder_link", "--apply"]));
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
});

test("A missing production credential stops before any request", async t => {
  const f = await fixture(t, "production", "sample-collection");
  writeFileSync(join(f.dir, "cred"), '#!/bin/sh\nprintf \'%s\\n\' "$*" >> "$TMPDIR/cred-ran"\nexit 1\n', { mode: 0o755 });
  const before = readdirSync(f.checkout).filter(name => name !== ".git");
  const result = await f.batch([{ file: "shown", source: f.source("shown.jpg", jpeg), pages: 1 }], ["--apply"]);
  assert.equal(result.code, 1);
  assert.equal(result.stderr, "Could not read the production R2 credential\n");
  assert.equal(readFileSync(f.marker, "utf8"), "get stillalone/cloudflare-r2/prod/site\n");
  assert.deepEqual(f.requests, []);
  assert.deepEqual(readdirSync(f.checkout).filter(name => name !== ".git"), before);
});

test("An inactive production credential stops before any bucket request", async t => {
  const f = await fixture(t, "production", "sample-collection");
  f.verification.status = "disabled";
  const result = await f.batch([{ file: "shown", source: f.source("shown.jpg", jpeg), pages: 1 }], ["--apply"]);
  assert.equal(result.code, 1);
  assert.equal(result.stderr, "Production token verification did not return an active token id\n");
  assert.deepEqual(f.requests, ["GET /accounts/bce2723632624f142068cc982049c38c/tokens/verify"]);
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
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 6);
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
    assert.deepEqual(list.value.pages[index], { page: index + 1, sha256: stored.hash,
      page_sha256: f.objects.get(f.key(file, index + 1) + ".page")!.hash,
      small_sha256: f.objects.get(f.key(file, index + 1) + ".small")!.hash });
  }
  f.publishList();
  f.requests.length = 0;
  const second = await f.run();
  assert.equal(second.code, 0, second.stderr);
  assert.match(second.stdout, /uploaded=0 skipped=2/);
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 0);
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ")).length, 6);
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

function jpegWidth(body: Buffer) {
  assert.equal(body.readUInt16BE(0), 0xffd8);
  for (let offset = 2; offset < body.length;) {
    assert.equal(body[offset], 0xff);
    const marker = body[offset + 1];
    if (marker === 0xc0) return body.readUInt16BE(offset + 7);
    if (marker === 0xda || marker === 0xd9) break;
    offset += 2 + body.readUInt16BE(offset + 2);
  }
  assert.fail("JPEG has no SOF0 header");
}

test("A first load writes JPEG display copies and their own fingerprints", async t => {
  const f = await fixture(t);
  const result = await f.run();
  assert.equal(result.code, 0, result.stderr);
  const list = validList(f, file);
  assert.equal(f.objects.size, 6);
  let bytes = 0;
  for (const entry of list.pages) {
    const key = f.key(file, entry.page);
    const original = f.objects.get(key)!;
    assert.equal(entry.sha256, sha256(original.body));
    for (const [size, width, field] of [["page", 1000, "page_sha256"], ["small", 240, "small_sha256"]] as const) {
      const copy = f.objects.get(key + "." + size)!;
      assert.equal(copy.contentType, "image/jpeg");
      assert.equal(jpegWidth(copy.body), width);
      assert.equal(copy.hash, sha256(copy.body));
      assert.equal(entry[field], copy.hash);
      assert.notEqual(copy.hash, original.hash);
      bytes += copy.body.length;
    }
  }
  assert.match(result.stdout, new RegExp(`copies=4 copy_bytes=${bytes}\\b`));
  assert.ok(f.conditionals.every(value => value === "*"));
  f.publishList();
  const rows = [{ file: "single-jpeg", source: f.source("single.jpg", jpeg) },
    { file: "single-png", source: f.source("single.png", extractedPng(f)) }];
  const singles = await f.batch(rows, ["--apply"]);
  ok(singles);
  for (const row of rows) {
    const entry = validList(f, row.file).pages[0];
    for (const [size, width, field] of [["page", 1000, "page_sha256"], ["small", 240, "small_sha256"]] as const) {
      const copy = f.objects.get(f.key(row.file) + "." + size)!;
      assert.equal(jpegWidth(copy.body), width);
      assert.equal(entry[field], sha256(copy.body));
    }
  }
});

test("Existing display copies supply their stored digests without rendering", async t => {
  const f = await fixture(t);
  for (const page of [1, 2]) {
    for (const size of ["page", "small"]) {
      const body = Buffer.concat([jpeg, Buffer.from(`stored ${page} ${size}`)]);
      f.objects.set(f.key(file, page) + "." + size, { body, hash: sha256(body), contentType: "image/jpeg" });
    }
  }
  // Any attempt to render a stored copy fails, including on the first list creation.
  writeFileSync(join(f.dir, "pdftoppm"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const first = await f.run();
  assert.equal(first.code, 0, first.stderr);
  const yaml = readFileSync(f.listFile, "utf8");
  for (const entry of validList(f, file).pages) {
    const key = f.key(file, entry.page);
    assert.equal(entry.page_sha256, f.objects.get(key + ".page")!.hash);
    assert.equal(entry.small_sha256, f.objects.get(key + ".small")!.hash);
  }
  assert.equal(f.requests.some(r => r.startsWith("PUT ") && /\.(page|small)$/.test(r)), false);
  f.publishList();
  f.requests.length = 0;
  const reload = await f.run();
  assert.equal(reload.code, 0, reload.stderr);
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
  assert.equal(readFileSync(f.listFile, "utf8"), yaml);
});

test("A stored display copy differing from the list stops before uploads or a list write", async t => {
  for (const size of ["page", "small"]) {
    const f = await fixture(t);
    const first = await f.run();
    assert.equal(first.code, 0, first.stderr);
    const yaml = readFileSync(f.listFile, "utf8");
    const expected = parse(yaml).pages[1][size + "_sha256"];
    f.publishList();
    const key = f.key(file, 2) + "." + size;
    const changed = { body: jpeg, hash: sha256(jpeg), contentType: "image/jpeg" };
    f.objects.set(key, changed);
    // The earlier page needs uploads, but a later copy mismatch must stop all writes.
    for (const suffix of ["", ".page", ".small"]) f.objects.delete(f.key(file, 1) + suffix);
    f.requests.length = 0;
    const result = await f.run();
    assert.equal(result.code, 1);
    assert.equal(result.stderr.trim(), `page 2: stored ${size} copy ${changed.hash}, list ${expected}`);
    assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
    assert.deepEqual(f.objects.get(key), changed);
    assert.equal(readFileSync(f.listFile, "utf8"), yaml);
  }
});

test("A stored display copy without sha256 metadata stops without writing a list", async t => {
  for (const size of ["page", "small"]) {
    const f = await fixture(t);
    f.objects.set(f.key(file, 2) + "." + size, { body: jpeg, hash: "", contentType: "image/jpeg" });
    const result = await f.run();
    assert.equal(result.code, 1);
    assert.equal(result.stderr.trim(), `page 2: stored ${size} copy has no sha256 metadata`);
    assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
    assert.equal(existsSync(f.listFile), false);
  }
});

test("Unshown and held pages carry no display-copy digests or copy requests", async t => {
  const f = await fixture(t);
  const pdf = fixturePdf([1, 2, 3, 4]);
  f.write(f.path(), stringify({ file, holder_url: "https://holder.invalid/file", file_sha256: sha256(pdf),
    page_count: 4, scan: "shown", text: "publish", pages: [{ page: 1, sha256: sha256("original") },
      { page: 2, scan: "holder_link" }, { page: 3, scan: "none" },
      { page: 4, text: "held", sha256: sha256("original"), page_sha256: sha256("page"), small_sha256: sha256("small") }] }));
  f.publishList();
  const result = await f.batch([{ file, source: f.source("rights.pdf", pdf), pages: 4 }], ["--apply"]);
  ok(result);
  const list = validList(f, file);
  assert.equal(f.objects.size, 3);
  for (const entry of list.pages.slice(1)) {
    assert.equal(entry.page_sha256, undefined);
    assert.equal(entry.small_sha256, undefined);
    assert.equal(f.requests.some(r => r.endsWith(f.key(file, entry.page)) || r.includes(f.key(file, entry.page) + ".")), false);
  }
  assert.deepEqual(list.pages[1], { page: 2, scan: "holder_link" });
  assert.deepEqual(list.pages[2], { page: 3, scan: "none" });
  assert.deepEqual(list.pages[3], { page: 4, text: "held", scan: "none" });
});

test("A raced display copy adopts the stored digest and reload uploads nothing", async t => {
  const f = await fixture(t);
  for (const size of ["page", "small"]) f.races.add(f.key() + "." + size);
  const first = await f.run();
  ok(first);
  const yaml = readFileSync(f.listFile, "utf8");
  for (const size of ["page", "small"] as const) {
    assert.equal(f.requests.filter(r => r === "HEAD " + f.key() + "." + size).length, 2);
    assert.equal(f.list().pages[0][`${size}_sha256`], f.objects.get(f.key() + "." + size)!.hash);
  }
  assert.match(first.stdout, /copies=2 copy_bytes=\d+ seconds=/);
  assert.ok(f.conditionals.every(value => value === "*"));
  f.publishList();
  f.requests.length = 0;
  const reload = await f.run();
  ok(reload);
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
  assert.equal(readFileSync(f.listFile, "utf8"), yaml);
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
    "requests head=12 put=6", "link-only held pages=3",
    "repeated pair p2 = pair p1", `write ${f.path("pair")}`, `write ${f.path("held")}`]) line(result, expected);
  assert.match(result.stdout, new RegExp(`^upload pages=2 bytes=${2 * jpeg.length} copies=4 copy_bytes=[1-9]\\d*$`, "m"));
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
  line(result, "requests head=12 put=6");
  line(result, `write ${listPath}`);
  assert.match(result.stdout, /^upload pages=2 bytes=\d+ copies=4 copy_bytes=[1-9]\d*$/m);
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

test("A production opening check asks for the production credential only", async t => {
  const f = await fixture(t, "production", "sample-collection");
  readyDatabase(f, [pageList("shown", "shown", 2), pageList("links")]);
  const result = await ready(f, f.inventory([{ file: "shown", pages: 2 }, { file: "links", pages: 1 }]));
  ok(result);
  line(result, "opening check: PASS");
  assert.equal(readFileSync(f.marker, "utf8"), "get stillalone/cloudflare-r2/prod/site\n");
  // The page HEADs run at once, so they may arrive in either order.
  assert.deepEqual(f.requests.slice(0, 3), ["GET /accounts/bce2723632624f142068cc982049c38c/tokens/verify",
    "HEAD /stillalone-scans-staging", "HEAD /stillalone-scans-production"]);
  assert.deepEqual(f.requests.slice(3).sort(), ["HEAD " + f.key("shown", 1), "HEAD " + f.key("shown", 2)]);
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
    [{ file: "bad", source: f.source("bad.pdf", Buffer.from("invalid PDF")) }, ["--render", "300"], /^row 1 \(bad\): pdfinfo could not inspect the source\n$/],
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
    const pageDigest = sha256(f.objects.get(f.key(row.file) + ".page")!.body);
    const smallDigest = sha256(f.objects.get(f.key(row.file) + ".small")!.body);
    assert.match(list.pages[0].page_sha256!, /^[0-9a-f]{64}$/);
    assert.match(list.pages[0].small_sha256!, /^[0-9a-f]{64}$/);
    assert.deepEqual(list.pages, [{ page: 1, sha256: sha256(bytes), page_sha256: pageDigest, small_sha256: smallDigest }]);
    assert.deepEqual(f.objects.get(f.key(row.file)), { body: bytes, hash: sha256(bytes), contentType: row.file === "png" ? "image/png" : "image/jpeg" });
  }
  assert.deepEqual(f.conditionals, Array(9).fill("*"));
  assert.doesNotMatch(result.stdout, /^flagged /m);
  assert.match(result.stdout.trimEnd().split("\n").at(-1)!, /^pages=3 bytes=\d+ uploaded=3 skipped=0 copies=6 copy_bytes=\d+ seconds=\d+(?:\.\d+)?$/);
});

test("PURSUE release names preserve both copies of holder id X", async t => {
  const f = await fixture(t);
  const rows = [{ file: "r03-X", source: f.source("release3.jpg", jpeg), pages: 1 },
    { file: "r04-X", source: f.source("release4.pdf", fixturePdf(["jpeg", 127])), pages: 2 }];
  const result = await f.batch(rows, ["--apply"]);
  ok(result);
  assert.equal(validList(f, "r03-X").page_count, 1);
  assert.equal(validList(f, "r04-X").page_count, 2);
  assert.equal(f.objects.size, 9);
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
  assert.equal(f.objects.size, 300);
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

// Forsvaret's layout on a 144 x 288 pt page: a white 1×1 image, then the black stencil, both turned a quarter.
const turned = "0 288 -144 0 144 0", stencilPage = white(turned) + `0 g q ${turned} cm /M Do Q `;
function pngSize(body: Buffer) { return [body.readUInt32BE(16), body.readUInt32BE(20)]; }

test("A Forsvaret stencil page loads black on white and upright", async t => {
  const f = await fixture(t);
  const row = { file: "dk", source: f.source("dk.pdf", readFileSync(join(root, "test/fixtures/scans/dk-forsvaret-del-2-p10.pdf"))), pages: 1 };
  const dry = await f.batch([row]);
  f.cleanDryRun("");
  ok(dry);
  assert.doesNotMatch(dry.stdout, /^flagged /m);
  ok(await f.batch([row], ["--apply"]));
  const stored = f.objects.get(f.key("dk"))!;
  assert.equal(stored.contentType, "image/png");
  assert.equal(f.list("dk").pages[0].sha256, sha256(stored.body));
  assert.ok(f.objects.has(f.key("dk") + ".page") && f.objects.has(f.key("dk") + ".small"));
  const sharp = createRequire(createRequire(import.meta.url).resolve("wrangler"))("sharp");
  const { data, info } = await sharp(stored.body).greyscale().raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [2482, 3510]);
  const ink = (x: number, y: number) => {
    let black = 0;
    for (let row = y; row < y + 32; row++) for (let column = x; column < x + 32; column++) if (data[row * info.width + column] < 128) black++;
    return black;
  };
  assert.ok(ink(1280, 544) > 100, "ink near the top");
  assert.equal(ink(1170, 2934), 0, "white at the opposite position");
  f.commit();
  f.requests.length = 0;
  ok(await f.batch([row], ["--apply"]));
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
});

test("Turned, rotated and lone stencils are stored at the mask's resolution along the displayed page", async t => {
  const f = await fixture(t);
  const cases = [
    ["turned-90", stencilPage, {}, [8, 16]],
    ["turned-270", white("0 -288 144 0 0 288") + "0 g q 0 -288 144 0 0 288 cm /M Do Q", {}, [8, 16]],
    ["rotate-90", white("144 0 0 288 0 0") + "0 g q 144 0 0 288 0 0 cm /M Do Q", { rotate: 90, mask: [8, 16] }, [16, 8]],
    ["turned-rotate-90", stencilPage, { rotate: 90 }, [16, 8]],
    ["lone", `0 g q ${turned} cm /M Do Q`, {}, [8, 16]],
    // 8 x 16 samples on one inch: 8 and 16 ppi, so the page renders at 16 ppi.
    ["lone-half", "0 g q 72 0 0 72 36 108 cm /M Do Q", { mask: [8, 16], ink: true }, [32, 64]],
  ] as const;
  const result = await f.batch(cases.map(([name, content, options]) => ({ file: name, source: f.source(name + ".pdf", stencilPdf(content, options)), pages: 1 })), ["--apply"]);
  ok(result);
  assert.doesNotMatch(result.stdout, /^flagged /m);
  for (const [name, , , size] of cases) assert.deepEqual(pngSize(f.objects.get(f.key(name))!.body), size, name);
  // The stencil paints one colour inside its inch and the margin stays white.
  const sharp = createRequire(createRequire(import.meta.url).resolve("wrangler"))("sharp");
  const { data } = await sharp(f.objects.get(f.key("lone-half"))!.body).greyscale().raw().toBuffer({ resolveWithObject: true });
  assert.equal(data[0], 255, "margin");
  assert.notEqual(data[32 * 32 + 16], 255, "inside the stencil");
});

test("Other stencil layouts keep their refusals unless rendered whole, and a damaged exact stencil still fails", async t => {
  const f = await fixture(t);
  for (const [name, content, options, reason] of [
    ["lone-large", "0 g q 0 576 -288 0 288 0 cm /M Do Q", {}, "unsupported stencil encoding ccitt"],
    ["half-with-fill", white("144 0 0 288 0 0") + "0 g q 0 144 -72 0 72 0 cm /M Do Q", {}, "multiple embedded images"],
    ["flate", white(turned) + `0 g q ${turned} cm /M Do Q`, { flate: true }, "image does not cover its page within 3%"],
    ["beside-jpeg", `0 g q ${turned} cm /M Do Q q 144 0 0 288 0 0 cm /J Do Q`, {}, "unsupported stencil encoding ccitt"],
    ["late-fill", `0 g q ${turned} cm /M Do Q ` + white(turned), {}, "unsupported stencil encoding ccitt"],
    ["damaged", stencilPage, { damaged: true }, "pdftoppm reported an error rendering the stencil: Syntax Error \\(\\d+\\): CCITTFax row is wrong length \\(\\d+\\)"],
  ] as const) {
    const row = { file: name, source: f.source(name + ".pdf", stencilPdf(content, options)), pages: 1 };
    const message = new RegExp(`^row 1 \\(${name}\\): page 1: ${reason}\\n$`);
    refused(f, await f.batch([row]), name, message);
    const dry = await f.batch([row], ["--render", "300"]);
    if (name === "damaged") refused(f, dry, name, message);
    else {
      ok(dry);
      renderedLine(dry, name, 1, 300, { stencil: 1 });
      f.cleanDryRun("");
    }
  }
});

test("Extra drawing on a stencil page is flagged", async t => {
  const f = await fixture(t);
  const row = { file: "boxed", source: f.source("boxed.pdf", stencilPdf(stencilPage + "0 0 10 10 re f")), pages: 1 };
  line(await f.batch([row]), "flagged boxed p1");
  refused(f, await f.batch([row], ["--apply"]), "boxed", /^row 1 \(boxed\): page 1 is flagged by the render check\n$/);
  ok(await f.batch([{ ...row, checked: "1" }], ["--apply"]));
  assert.ok(f.objects.has(f.key("boxed")));
  // A CCITT stencil cannot carry drawing inside its mask, so the real page's SVG is edited.
  execFileSync("pdftocairo", ["-svg", join(root, "test/fixtures/scans/dk-forsvaret-del-2-p10.pdf"), join(f.dir, "dk.svg")]);
  const svg = readFileSync(join(f.dir, "dk.svg"), "utf8"), stencil = { width: 3510, height: 2482, fill: true, render: [] };
  assert.equal(visibleDrawing(svg, stencil), false);
  assert.equal(visibleDrawing(svg), true, "without the stencil rule the page is flagged, as before");
  assert.equal(visibleDrawing(svg.replace("</mask>", '<path d="M 0 0 L 9 9 Z"/></mask>'), stencil), true);
  assert.equal(visibleDrawing(svg, { ...stencil, fill: false }), true);
  const fill = /<rect [^>]*\/>/.exec(svg)![0];
  for (const [label, edited] of [
    ["masked path", svg.replace(fill, '<path d="M 0 0 L 9 9 Z"/>')],
    ["second mask", svg.replace('<g mask="url(#mask-0)">', '<g mask="url(#mask-9)"><g mask="url(#mask-0)">').replace(fill, fill + "</g>")],
    ["other use", svg.replace("</svg>", '<use xlink:href="#group-1"/></svg>')],
    ["mask inside the mask", svg.replace('<g filter="url(#filter-remove-color)">', '<g filter="url(#filter-remove-color)" mask="url(#mask-9)">')],
  ]) assert.equal(visibleDrawing(edited, stencil), true, label);
});

test("A page that is not shown is not refused for its images", async t => {
  const f = await fixture(t);
  writeFileSync(join(f.dir, "a.pdf"), fixturePdf(["jpeg"]));
  writeFileSync(join(f.dir, "b.pdf"), stencilPdf(`q ${turned} cm /J Do Q`));
  execFileSync("pdfunite", [join(f.dir, "a.pdf"), join(f.dir, "b.pdf"), join(f.dir, "mixed.pdf")]);
  const row = { file: "mixed", source: join(f.dir, "mixed.pdf"), pages: 2 };
  refused(f, await f.batch([row]), "mixed", /^row 1 \(mixed\): page 2: image does not cover its page within 3%\n$/);
  ok(await f.batch([{ ...row, held: "2" }], ["--apply"]));
  assert.ok(f.objects.has(f.key("mixed", 1)));
  assert.equal(f.objects.has(f.key("mixed", 2)), false);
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
  const pageDigest = sha256(f.objects.get(f.key("existing") + ".page")!.body);
  const smallDigest = sha256(f.objects.get(f.key("existing") + ".small")!.body);
  assert.equal(saved, original.replace(`    sha256: ${sha256(jpeg)}\n`,
    `    sha256: ${sha256(jpeg)}\n    page_sha256: ${pageDigest}\n    small_sha256: ${smallDigest}\n`) + "    text: held\n");
  const list = validList(f, "existing");
  assert.equal(list.scan, "holder_link");
  assert.equal(list.text, "publish");
  assert.deepEqual(list.pages[0], { page: 1, scan: "shown", sha256: sha256(jpeg), page_sha256: pageDigest, small_sha256: smallDigest });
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
  assert.deepEqual([...f.objects.keys()], [f.key("held", 3), f.key("held", 3) + ".page", f.key("held", 3) + ".small"]);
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
  // The two copies go up at once (parallel-load-uploads), so their order is not fixed.
  const sent = f.requests.filter(r => /^(HEAD|PUT) /.test(r));
  assert.deepEqual([...sent.slice(0, 5), ...sent.slice(5).sort()], ["HEAD " + f.key("race") + ".page", "HEAD " + f.key("race") + ".small",
    "HEAD " + f.key("race"), "PUT " + f.key("race"), "HEAD " + f.key("race"),
    "PUT " + f.key("race") + ".page", "PUT " + f.key("race") + ".small"]);
  assert.deepEqual(f.conditionals, ["*", "*", "*"]);
  assert.match(result.stdout, /^pages=1 bytes=0 uploaded=0 skipped=1 copies=2 copy_bytes=\d+ seconds=/m);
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
  assert.deepEqual(f.requests.filter(r => r.startsWith("PUT ")), ["PUT " + f.key("second"),
    "PUT " + f.key("second") + ".page", "PUT " + f.key("second") + ".small"]);
  assert.match(repeated.stdout, /^pages=2 .*uploaded=1 skipped=1 copies=2 copy_bytes=\d+ seconds=/m);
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
    assert.doesNotMatch(result.stdout, new RegExp(`^refused ${f.path("cleared")} `, "m"), "a refusal a later acceptance cleared is not printed");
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
  assert.deepEqual(f.requests.filter(r => r.startsWith("HEAD ")).sort(), ["HEAD " + f.key("shown", 1), "HEAD " + f.key("shown", 2)]);
  assert.equal(readFileSync(f.marker, "utf8"), "get stillalone/cloudflare-r2/staging/site\n");
});

// Mutations: a pool of 1 (most is 1) or unbounded (most is 20); apply each page's outcome when it answers.
test("The opening check HEADs eight pages at a time and prints its lines in page order", async t => {
  const f = await fixture(t);
  readyDatabase(f, [pageList("shown", "shown", 20)]);
  for (const page of [3, 7, 12]) f.objects.get(f.key("shown", page))!.hash = "0".repeat(64);
  const count = holdHeads(f, Array.from({ length: 20 }, (_, i) => [f.key("shown", i + 1)]));
  const result = await ready(f, f.inventory([{ file: "shown", pages: 20 }]));
  assert.equal(result.code, 1, result.stderr);
  assert.equal(count.most, 8);
  assert.deepEqual(result.stdout.split("\n").filter(l => l.startsWith("fail ")), ["fail scan shown/p003", "fail scan shown/p007", "fail scan shown/p012"]);
  line(result, "opening check: FAIL");
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ")).length, 20);
});

// Mutation: start the next page after an error, or catch the error as a fail line.
test("A HEAD error in the opening check stops it while other HEADs are in flight", async t => {
  const f = await fixture(t);
  readyDatabase(f, [pageList("shown", "shown", 20)]);
  holdHeads(f, Array.from({ length: 20 }, (_, i) => i === 4 ? [] : [f.key("shown", i + 1)]));
  f.failures.add(f.key("shown", 5));
  const result = await ready(f, f.inventory([{ file: "shown", pages: 20 }]));
  assert.equal(result.code, 1);
  assert.match(result.stderr, /HEAD returned HTTP 503/);
  assert.doesNotMatch(result.stdout, /opening check:/);
  assert.ok(f.requests.filter(r => r.startsWith("HEAD ")).length <= 8, f.requests.join("\n"));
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
  const require = createRequire(import.meta.url);
  const sharp = createRequire(require.resolve("wrangler"))("sharp");
  const unchanged = pageList("unchanged", "shown");
  for (const [field, width] of [["page_sha256", 1000], ["small_sha256", 240]] as const) {
    unchanged.pages[0][field] = sha256(await sharp(jpeg).flatten({ background: "#ffffff" }).resize({ width }).jpeg({ quality: 80 }).toBuffer());
  }
  f.write(f.path("unchanged"), stringify(unchanged));
  f.write(f.path("changed"), stringify(pageList("changed", "shown")));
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

// Mutations: remove delete entry.read_sha256 from applyHolds; omit read_sha256 from finishList's key loop.
test("Holding a shown page removes its reading and display digests and preserves a valid list", async t => {
  const f = await fixture(t);
  const list = pageList("read-copy", "shown");
  Object.assign(list.pages[0], { read_sha256: sha256("read"), page_sha256: sha256("page"), small_sha256: sha256("small") });
  f.write(f.path(list.file), stringify(list)); f.commit();
  ok(await f.batch([{ file: list.file, pages: 1, held: "1" }], ["--apply"]));
  const held = validList(f, list.file);
  assert.deepEqual(held.pages, [{ page: 1, scan: "none", text: "held" }]);
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(f.marker), false);
});

// The same PDFs exercise the original refusals and the opt-in whole-page renders.
const poppler = /^pdftoppm version (\S+)/.exec(spawnSync("pdftoppm", ["-v"], { encoding: "utf8" }).stderr)![1];
const packer: string = createRequire(createRequire(import.meta.url).resolve("wrangler"))("sharp").versions.sharp;
const versions = `pdftoppm ${poppler} and sharp ${packer}`.replace(/\./g, "\\.");
async function rgb(png: Buffer): Promise<Buffer> {
  // 8-bit truecolour with no palette, as Poppler writes it.
  assert.deepEqual([...png.subarray(24, 26)], [8, 2]);
  return createRequire(createRequire(import.meta.url).resolve("wrangler"))("sharp")(png, { limitInputPixels: false }).raw().toBuffer();
}
function renderedLine(result: Result, file: string, pages: number, dpi: number, counts: Record<string, number>, packed = true) {
  const reasons = ["multiple-images", "jpx-jbig2", "no-image", "tiny-stencil", "coverage", "soft-mask", "stencil", "drawn-over"];
  const totals = reasons.map(reason => `${reason}=${counts[reason] ?? 0}`).join(" ");
  line(result, `rendered ${file} pages=${pages} ${totals} dpi=${dpi} pdftoppm=${poppler}${packed ? ` sharp=${packer}` : ""}`);
}
const renderCases = [["multiple", "multiple embedded images", "multiple-images", "multiple embedded images"],
  ["jpx", "unsupported image encoding jpx", "jpx-jbig2", "jpx image"], ["jbig2", "unsupported image encoding jbig2", "jpx-jbig2", "jbig2 image"],
  ["none", "missing embedded image", "no-image", "no embedded image"],
  ["smask-image", "unsupported smask encoding image", "soft-mask", "image with a soft mask"],
  ["smask-jpeg", "unsupported smask encoding jpeg", "soft-mask", "image with a soft mask"],
  ["stencil", "multiple embedded images", "stencil", "stencil outside the CCITT page rule"],
  ["tiny", "multiple embedded images", "tiny-stencil", "tiny stencils of at most 16 samples"]] as const;

test("Without --render, two images, JPEG 2000, JBIG2, no image, soft masks and stencils keep today's refusals", async t => {
  const f = await fixture(t);
  for (const [kind, reason] of renderCases) {
    refused(f, await f.batch([{ file: kind, source: f.source(kind + ".pdf", renderPdf(kind)), pages: 1 }], ["--apply"]), kind,
      new RegExp(`^row 1 \\(${kind}\\): page 1: ${reason}\\n$`));
  }
});

for (const [kind, , reason, note] of renderCases) {
  test(`--render stores a ${kind} page as the page rendered at that resolution`, async t => {
    const f = await fixture(t);
    const row = { file: kind, source: f.source(kind + ".pdf", renderPdf(kind)), pages: 1 };
    const dry = await f.batch([row], ["--render", "300"]);
    f.cleanDryRun("");
    ok(dry);
    renderedLine(dry, kind, 1, 300, { [reason]: 1 });
    // The whole page is the scan, so drawing on it is not flagged.
    assert.doesNotMatch(dry.stdout, /^flagged /m);
    ok(await f.batch([row], ["--render", "300", "--apply"]));
    const stored = f.objects.get(f.key(kind))!;
    assert.equal(stored.contentType, "image/png");
    assert.deepEqual(pngSize(stored.body), [600, 1200]);
    // The pixels are the page's: an independent render matches, and every page but the all-white JBIG2 one has ink and paper.
    execFileSync("pdftoppm", ["-png", "-r", "300", "-cropbox", "-singlefile", row.source, join(f.dir, kind + "-reference")]);
    const pixels = await grey(stored.body), reference = await grey(readFileSync(join(f.dir, kind + "-reference.png")));
    assert.ok(pixels.equals(reference), "the stored scan is the page's render");
    if (kind !== "jbig2") assert.ok(pixels.some(value => value < 64) && pixels.some(value => value > 160), "a blank page would fail here");
    const entry = validList(f, kind).pages[0];
    assert.equal(entry.sha256, sha256(stored.body));
    assert.equal(entry.page_sha256, f.objects.get(f.key(kind) + ".page")!.hash);
    assert.equal(entry.small_sha256, f.objects.get(f.key(kind) + ".small")!.hash);
    const yaml = readFileSync(join(f.checkout, f.path(kind)), "utf8");
    assert.match(yaml, new RegExp(`- page: 1 # rendered by pdftoppm ${poppler.replace(/\./g, "\\.")} at 300 dpi, packed by sharp ${packer.replace(/\./g, "\\.")}: ${note}$`, "m"));
    // The render is byte-identical on the reload, so it uploads nothing and keeps the list.
    f.commit();
    f.requests.length = 0;
    const again = await f.batch([row], ["--render", "300", "--apply"]);
    ok(again);
    assert.match(again.stdout, /uploaded=0 skipped=1 copies=0/);
    assert.equal(readFileSync(join(f.checkout, f.path(kind)), "utf8"), yaml);
  });
}

test("--render stores the drawing the check flagged and keeps checked images and exact stencils", async t => {
  const f = await fixture(t);
  const boxed = fixturePdf(["jpeg"], "0 0 4 4 re f");
  const cases = [
    ["boxed", boxed, "extra visible drawing"],
    ["twice", fixturePdf(["jpeg"], "q 2 0 0 2 0 0 cm /Im Do Q"), "image drawn more than once"],
    ["marked", stencilPdf(stencilPage + "0 0 10 10 re f"), "unexpected drawing on a stencil page"],
  ] as const;
  const rows: Row[] = cases.map(([file, pdf]) => ({ file, source: f.source(file + ".pdf", pdf), pages: 1 }));
  rows.push({ file: "checked", source: rows[0].source, pages: 1, checked: "1" },
    { file: "exact", source: f.source("exact.pdf", stencilPdf(stencilPage)), pages: 1 });
  const flags = ["--render", "150"];
  const dry = await f.batch(rows, flags);
  ok(dry);
  f.cleanDryRun("");
  assert.doesNotMatch(dry.stdout, /^flagged |^rendered (checked|exact) /m);
  const fingerprint = /^fingerprint ([0-9a-f]{64})$/m.exec(dry.stdout)![1];
  ok(await f.batch(rows, [...flags, "--apply", "--expect", fingerprint]));
  for (const [file, , note] of cases) {
    renderedLine(dry, file, 1, 150, { "drawn-over": 1 });
    const reference = join(f.dir, file + "-reference");
    execFileSync("pdftoppm", ["-png", "-r", "150", "-cropbox", "-singlefile", join(f.dir, file + ".pdf"), reference]);
    const stored = f.objects.get(f.key(file))!;
    assert.ok((await rgb(stored.body)).equals(await rgb(readFileSync(reference + ".png"))));
    assert.equal(validList(f, file).pages[0].sha256, sha256(stored.body));
    assert.ok(readFileSync(join(f.checkout, f.path(file)), "utf8").includes(`# rendered by pdftoppm ${poppler} at 150 dpi, packed by sharp ${packer}: ${note}`));
  }
  assert.deepEqual(f.objects.get(f.key("checked"))!.body, jpeg);
  assert.deepEqual(pngSize(f.objects.get(f.key("exact"))!.body), [8, 16]);
  f.commit();
  const again = await f.batch(rows, [...flags, "--apply", "--expect", fingerprint]);
  ok(again);
  assert.match(again.stdout, /uploaded=0 skipped=5 copies=0/);
});

test("--render leaves an extractable page extracted and counts rendered pages per file", async t => {
  const f = await fixture(t);
  writeFileSync(join(f.dir, "a.pdf"), fixturePdf(["jpeg"]));
  for (const kind of ["none", "multiple"] as const) writeFileSync(join(f.dir, kind + ".pdf"), renderPdf(kind));
  execFileSync("pdfunite", ["a.pdf", "none.pdf", "multiple.pdf", "none.pdf", "mixed.pdf"].map(name => join(f.dir, name)));
  const result = await f.batch([{ file: "mixed", source: join(f.dir, "mixed.pdf"), pages: 4, held: "4" }], ["--render", "150", "--apply"]);
  ok(result);
  renderedLine(result, "mixed", 2, 150, { "multiple-images": 1, "no-image": 1 });
  assert.deepEqual(f.objects.get(f.key("mixed", 1))!.body, jpeg);
  assert.deepEqual(pngSize(f.objects.get(f.key("mixed", 2))!.body), [300, 600]);
  assert.equal(f.objects.has(f.key("mixed", 4)), false, "a held page is neither rendered nor uploaded");
});

test("--render reports tiny stencils as the reason even when the page has no other image, a JPEG 2000 or JBIG2 one, or two", async t => {
  const f = await fixture(t);
  const kinds = ["none", "jpx", "jbig2", "multiple"] as const;
  for (const kind of kinds) writeFileSync(join(f.dir, kind + ".pdf"), renderPdf(kind, tiny));
  execFileSync("pdfunite", [...kinds, "combined"].map(name => join(f.dir, name + ".pdf")));
  const row = { file: "combined", source: join(f.dir, "combined.pdf"), pages: kinds.length };
  const result = await f.batch([row], ["--render", "150", "--apply"]);
  ok(result);
  renderedLine(result, "combined", 4, 150, { "tiny-stencil": 4 });
  const yaml = readFileSync(join(f.checkout, f.path("combined")), "utf8");
  for (const page of [1, 2, 3, 4]) {
    assert.match(yaml, new RegExp(`- page: ${page} # rendered by pdftoppm \\S+ at 150 dpi, packed by sharp \\S+: tiny stencils of at most 16 samples$`, "m"));
  }
});

test("--render reports tiny stencils as the reason over an image that does not cover its page", async t => {
  const f = await fixture(t);
  const row = { file: "small", source: f.source("small.pdf", stencilPdf("q 72 0 0 144 0 0 cm /J Do Q " + tiny)), pages: 1 };
  refused(f, await f.batch([row]), "small", /^row 1 \(small\): page 1: image does not cover its page within 3%\n$/);
  const result = await f.batch([row], ["--render", "300", "--apply"]);
  ok(result);
  renderedLine(result, "small", 1, 300, { "tiny-stencil": 1 });
});

// Decision 421: an image that does not cover its page is no loss once the page is drawn whole at its CropBox.
test("--render draws a page whose only refusal is an image not covering it, at the CropBox", async t => {
  const f = await fixture(t);
  const cases = [
    // FAA's and Australia's layout: one JPEG covering the MediaBox, around a CropBox 6 pt in on each side.
    ["cropped", stencilPdf("q 144 0 0 288 0 0 cm /J Do Q", { crop: [6, 6, 138, 282] }), [550, 1150]],
    ["half", stencilPdf("q 144 0 0 144 0 0 cm /J Do Q"), [600, 1200]],
    ["turned-jpeg", stencilPdf(`q ${turned} cm /J Do Q`), [600, 1200]],
  ] as const;
  const rows = cases.map(([name, pdf]) => ({ file: name, source: f.source(name + ".pdf", pdf), pages: 1 }));
  for (const row of rows) refused(f, await f.batch([row], ["--apply"]), row.file, /^row 1 \(\S+\): page 1: image does not cover its page within 3%\n$/);
  const result = await f.batch(rows, ["--render", "300", "--apply"]);
  ok(result);
  for (const [[name, , size], row] of cases.map((item, i) => [item, rows[i]] as const)) {
    renderedLine(result, name, 1, 300, { coverage: 1 });
    const stored = f.objects.get(f.key(name))!;
    assert.deepEqual(pngSize(stored.body), size, name);
    execFileSync("pdftoppm", ["-png", "-r", "300", "-cropbox", "-singlefile", row.source, join(f.dir, name + "-reference")]);
    const pixels = await grey(stored.body), reference = await grey(readFileSync(join(f.dir, name + "-reference.png")));
    assert.ok(pixels.equals(reference), `${name}: the stored scan is the page's render`);
    assert.ok(pixels.some(value => value < 64) && pixels.some(value => value > 160), `${name}: a blank page would fail here`);
    assert.match(readFileSync(join(f.checkout, f.path(name)), "utf8"),
      new RegExp(`- page: 1 # rendered by pdftoppm \\S+ at 300 dpi, packed by sharp \\S+: image does not cover its page$`, "m"));
  }
});

test("--render counts a large stencil before coverage", async t => {
  const f = await fixture(t);
  const pdf = stencilPdf("q 72 0 0 144 0 0 cm /J Do Q 0 g " + inlineMask(5, 5, "40 0 0 40 60 120"));
  const row = { file: "large", source: f.source("large.pdf", pdf), pages: 1 };
  refused(f, await f.batch([row]), "large", /^row 1 \(large\): page 1: image does not cover its page within 3%\n$/);
  const result = await f.batch([row], ["--render", "300", "--apply"]);
  ok(result);
  renderedLine(result, "large", 1, 300, { stencil: 1 });
  assert.deepEqual(pngSize(f.objects.get(f.key("large"))!.body), [600, 1200]);
});

test("--render counts one stencil of more than 16 samples beside tiny ones as a large stencil", async t => {
  const f = await fixture(t);
  for (const [name, mask] of [["square", [5, 5]], ["strip", [17, 1]]] as const) {
    const pdf = stencilPdf("q 144 0 0 288 0 0 cm /J Do Q 0 g " + inlineMask(1, 1, "40 0 0 10 20 30") + inlineMask(mask[0], mask[1], "40 0 0 40 60 120"));
    const row = { file: name, source: f.source(name + ".pdf", pdf), pages: 1 };
    refused(f, await f.batch([row]), name, new RegExp(`^row 1 \\(${name}\\): page 1: multiple embedded images\\n$`));
    const result = await f.batch([row], ["--render", "300"]);
    ok(result);
    renderedLine(result, name, 1, 300, { stencil: 1 });
    f.cleanDryRun("");
  }
});

test("A render that differs from the recorded digest stops before anything is sent", async t => {
  const f = await fixture(t);
  const pdf = renderPdf("none"), recorded = sha256("an earlier render");
  const original = stringify({ file: "none", holder_url: "https://holder.invalid/file", file_sha256: sha256(pdf), page_count: 1,
    scan: "shown", text: "publish", pages: [{ page: 1, sha256: recorded }] });
  f.write(f.path("none"), original);
  f.commit();
  const result = await f.batch([{ file: "none", source: f.source("none.pdf", pdf), pages: 1 }], ["--render", "300", "--apply"]);
  refused(f, result, "none", new RegExp(`^row 1 \\(none\\): page 1: the render differs from the recorded digest\\. Nothing was replaced\\.\\n` +
    `list ${recorded}, render [0-9a-f]{64}, ${versions} at 300 dpi\\n$`));
  assert.equal(readFileSync(join(f.checkout, f.path("none")), "utf8"), original);
});

test("A list that recorded Poppler's own PNG reloads unchanged, with its old note", async t => {
  const f = await fixture(t);
  const row = { file: "none", source: f.source("none.pdf", renderPdf("none")), pages: 1 }, flags = ["--render", "300"];
  execFileSync("pdftoppm", ["-png", "-r", "300", "-cropbox", "-singlefile", row.source, join(f.dir, "old")]);
  const old = readFileSync(join(f.dir, "old.png"));
  f.write(f.path("none"), `file: none\nholder_url: https://holder.invalid/file\nfile_sha256: ${sha256(renderPdf("none"))}\npage_count: 1\nscan: shown\ntext: publish\npages:\n` +
    `  - page: 1 # rendered by pdftoppm ${poppler} at 300 dpi: no embedded image\n    sha256: ${sha256(old)}\n`);
  f.commit();
  const dry = await f.batch([row], flags);
  ok(dry);
  renderedLine(dry, "none", 1, 300, { "no-image": 1 }, false);
  ok(await f.batch([row], [...flags, "--apply"]));
  assert.ok(f.objects.get(f.key("none"))!.body.equals(old));
  const yaml = readFileSync(join(f.checkout, f.path("none")), "utf8");
  assert.match(yaml, new RegExp(`- page: 1 # rendered by pdftoppm ${poppler.replace(/\./g, "\\.")} at 300 dpi: no embedded image$`, "m"));
  assert.doesNotMatch(yaml, /packed by/);
});

test("Grey, colour and very large pages keep every pixel Poppler draws, in 8-bit RGB", async t => {
  const f = await fixture(t);
  const pages = { grey: stencilPdf("0.5 g 10 10 50 50 re f"), colour: stencilPdf("1 0.2 0 rg 10 10 50 50 re f 0 0.4 0.9 RG 5 w 20 90 m 130 250 l S"),
    large: stencilPdf("0 0.5 0.3 rg 100 100 900 1200 re f 9 w 0 0 m 1440 1800 l S", { box: [1440, 1800], crop: [1440, 1800] }) };
  const rows = Object.entries(pages).map(([file, pdf]) => ({ file, source: f.source(file + ".pdf", pdf), pages: 1 }));
  ok(await f.batch(rows, ["--render", "200", "--apply"]));
  for (const row of rows) {
    execFileSync("pdftoppm", ["-png", "-r", "200", "-cropbox", "-singlefile", row.source, join(f.dir, row.file + "-reference")]);
    assert.ok((await rgb(f.objects.get(f.key(row.file))!.body)).equals(await rgb(readFileSync(join(f.dir, row.file + "-reference.png")))), row.file);
  }
  assert.deepEqual(pngSize(f.objects.get(f.key("large"))!.body), [4000, 5000]);
});

test("--render takes a resolution from 72 to 600 dpi and only where a source is read", async t => {
  const f = await fixture(t);
  const row = { file: "none", source: f.source("none.pdf", renderPdf("none")), pages: 1 };
  for (const value of ["0", "71", "601", "300dpi", "1e3"]) {
    const result = await f.batch([row], ["--render", value]);
    assert.equal(result.code, 1);
    assert.equal(result.stderr, "--render must be a whole number of dpi from 72 to 600\n");
  }
  const ready = await f.invoke([...f.base, "--ready", "--render", "300"]);
  assert.equal(ready.code, 1);
  assert.equal(ready.stderr, "--ready accepts only --env, --project, --index and --inventory\n");
  assert.deepEqual(f.requests, []);
});

async function grey(png: Buffer): Promise<Buffer> {
  const sharp = createRequire(createRequire(import.meta.url).resolve("wrangler"))("sharp");
  return sharp(png).greyscale().raw().toBuffer();
}

test("--render keeps what the holder cropped out of the scan and of both copies", async t => {
  const f = await fixture(t);
  // The same page, on a wider MediaBox; the second also draws a square outside the CropBox.
  const rows = ["inside", "outside"].map((name, i) => ({ file: name, pages: 1,
    source: f.source(name + ".pdf", stencilPdf("0 g 10 10 50 50 re f" + (i ? " 200 10 50 50 re f" : ""), { box: [288, 288], crop: [144, 288] })) }));
  ok(await f.batch(rows, ["--render", "72", "--apply"]));
  assert.deepEqual(pngSize(f.objects.get(f.key("inside"))!.body), [144, 288]);
  for (const suffix of ["", ".page", ".small"]) {
    assert.ok(f.objects.get(f.key("inside") + suffix)!.body.equals(f.objects.get(f.key("outside") + suffix)!.body), `scan${suffix}`);
  }
});

test("--render keeps a PNG that Poppler drew despite a Syntax Error", async t => {
  const f = await fixture(t);
  const row = { file: "warned", source: f.source("warned.pdf", stencilPdf("0 g 10 10 50 50 re f foo")), pages: 1 };
  refused(f, await f.batch([row]), "warned", /^row 1 \(warned\): page 1: missing embedded image\n$/);
  const reference = join(f.dir, "reference");
  const result = spawnSync("pdftoppm", ["-png", "-r", "300", "-cropbox", "-singlefile", row.source, reference], { encoding: "utf8" });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /Syntax Error.*Unknown operator 'foo'/);
  for (const flags of [[], ["--apply"]]) {
    const run = await f.batch([row], ["--render", "300", ...flags]);
    ok(run);
    assert.equal(run.stderr, "");
  }
  assert.ok((await rgb(f.objects.get(f.key("warned"))!.body)).equals(await rgb(readFileSync(reference + ".png"))));
});

test("--render accepts a Syntax Warning only with a successful exit and a complete image", async t => {
  const f = await fixture(t);
  const row = { file: "warned", source: f.source("warned.pdf", renderPdf("none")), pages: 1 };
  execFileSync("pdftoppm", ["-r", "72", "-cropbox", "-singlefile", row.source, join(f.dir, "reference")]);
  const reference = readFileSync(join(f.dir, "reference.ppm"));
  writeFileSync(join(f.dir, "pdftoppm"), `#!/bin/sh
if [ "$1" = "-v" ]; then echo "pdftoppm version fixture" >&2; exit 0; fi
for output do :; done
echo "Syntax Warning: Could not parse ligature component" >&2
case "$MODE" in
  missing) exit 0;;
  empty) : > "$output.ppm"; exit 0;;
  short) head -c 5000 "$HOME/reference.ppm" > "$output.ppm"; exit 0;;
esac
cp "$HOME/reference.ppm" "$output.ppm" || exit 1
if [ "$MODE" = failed ]; then echo "write failed" >&2; exit 1; fi
exit 0
`, { mode: 0o755 });
  const flags = ["--render", "72", "--apply"];
  for (const MODE of ["missing", "empty"]) {
    refused(f, await f.batch([row], flags, { MODE }), "warned", /^row 1 \(warned\): page 1: pdftoppm produced no image\n$/);
  }
  refused(f, await f.batch([row], flags, { MODE: "short" }), "warned", /^row 1 \(warned\): page 1: pdftoppm produced an incomplete image\n$/);
  refused(f, await f.batch([row], flags, { MODE: "failed" }), "warned",
    /^row 1 \(warned\): page 1: pdftoppm reported an error rendering the page: write failed\n$/);
  assert.equal(existsSync(join(f.checkout, f.path("warned"))), false);
  const result = await f.batch([row], flags, { MODE: "ok" });
  ok(result);
  assert.equal(result.stderr, "");
  assert.ok(reference.subarray(-144 * 288 * 3).equals(await rgb(f.objects.get(f.key("warned"))!.body)));
});

test("A reload at another resolution stops at the recorded digest, in a dry run and with --apply", async t => {
  const f = await fixture(t);
  const row = { file: "none", source: f.source("none.pdf", renderPdf("none")), pages: 1 };
  ok(await f.batch([row], ["--render", "72", "--apply"]));
  f.commit();
  const yaml = readFileSync(join(f.checkout, f.path("none")), "utf8"), recorded = validList(f, "none").pages[0].sha256;
  f.requests.length = 0;
  rmSync(f.marker);
  for (const flags of [[], ["--apply"]]) {
    refused(f, await f.batch([row], ["--render", "96", ...flags]), "none", new RegExp(`^row 1 \\(none\\): page 1: the render differs from the recorded digest\\. ` +
      `Nothing was replaced\\.\\nlist ${recorded}, render [0-9a-f]{64}, ${versions} at 96 dpi\\n$`));
  }
  assert.equal(readFileSync(join(f.checkout, f.path("none")), "utf8"), yaml);
});

test("The rendered note lands on its own page whatever the list's order, and a missing note is a change", async t => {
  const f = await fixture(t);
  writeFileSync(join(f.dir, "a.pdf"), fixturePdf(["jpeg"]));
  writeFileSync(join(f.dir, "none.pdf"), renderPdf("none"));
  execFileSync("pdfunite", ["none.pdf", "a.pdf"].map(name => join(f.dir, name)).concat(join(f.dir, "two.pdf")));
  const row = { file: "two", source: join(f.dir, "two.pdf"), pages: 2 };
  ok(await f.batch([row], ["--render", "72", "--apply"]));
  const note = new RegExp(`^\\s*- page: 1 # rendered by pdftoppm \\S+ at 72 dpi, packed by sharp \\S+: no embedded image$`, "m");
  assert.match(readFileSync(join(f.checkout, f.path("two")), "utf8"), note);
  const loaded = parse(readFileSync(join(f.checkout, f.path("two")), "utf8"));
  // The same values without the note: the dry run writes it back.
  f.write(f.path("two"), stringify(loaded)); f.commit();
  rmSync(f.marker); f.requests.length = 0;
  const dry = await f.batch([row], ["--render", "72"]);
  f.cleanDryRun("");
  ok(dry);
  line(dry, "lists new=0 changed=1 unchanged=0");
  line(dry, `write ${f.path("two")}`);
  // Page 2 first, as an operator may write it: the note goes beside page 1, not on the first item.
  f.write(f.path("two"), stringify({ ...loaded, pages: [...loaded.pages].reverse() })); f.commit();
  ok(await f.batch([row], ["--render", "72", "--apply"]));
  const yaml = readFileSync(join(f.checkout, f.path("two")), "utf8");
  assert.match(yaml, note);
  assert.equal(yaml.match(/# rendered/g)!.length, 1, yaml);
  assert.deepEqual(validList(f, "two").pages.map(entry => entry.page), [2, 1]);
});

test("--apply --expect refuses a batch other than the dry run's before any request", async t => {
  const f = await fixture(t);
  const row = { file: "none", source: f.source("none.pdf", renderPdf("none")), pages: 1 };
  const fingerprint = (result: Result) => /^fingerprint ([0-9a-f]{64})$/m.exec(result.stdout)![1];
  const dry = await f.batch([row], ["--render", "72"]);
  f.cleanDryRun("");
  ok(dry);
  const at96 = await f.batch([row], ["--render", "96"]);
  f.cleanDryRun("");
  assert.equal(fingerprint(await f.batch([row], ["--render", "72"])), fingerprint(dry), "the same batch prints the same fingerprint");
  f.cleanDryRun("");
  assert.notEqual(fingerprint(at96), fingerprint(dry));
  const other = await f.batch([row], ["--render", "72", "--apply", "--expect", fingerprint(at96)]);
  assert.equal(other.code, 1);
  assert.equal(other.stderr, `The batch differs from the dry run's fingerprint. Nothing was sent.\nexpected ${fingerprint(at96)}, batch ${fingerprint(dry)}\n`);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(join(f.checkout, f.path("none"))), false);
  ok(await f.batch([row], ["--render", "72", "--apply", "--expect", fingerprint(dry)]));
  assert.ok(f.objects.has(f.key("none")));
  for (const flags of [["--expect", fingerprint(dry)], ["--render", "72", "--expect", fingerprint(dry)], ["--render", "72", "--apply", "--expect", "abc"]]) {
    const result = await f.batch([row], flags);
    assert.equal(result.code, 1);
    assert.equal(result.stderr, "--expect takes the 64-character fingerprint the dry run printed, with --render and --apply\n");
  }
});

// DIA C9a (COLL, 19/12): text published on every page, the scan linked on photo pages.
test("A six-column inventory and a seven-column one with no linked pages write the same lists", async t => {
  const f = await fixture(t);
  const rows = [{ file: "plain", source: f.source("plain.pdf", fixturePdf([1, 2, 3])), pages: 3, held: "3" }];
  const sevenRows = rows.map(row => ({ ...row, linked: "" }));
  const six = await f.batch(rows);
  ok(six);
  assert.ok(readFileSync(join(f.dir, "inventory.tsv"), "utf8").startsWith(header + "\n"));
  const seven = await f.batch(sevenRows);
  ok(seven);
  assert.ok(readFileSync(join(f.dir, "inventory.tsv"), "utf8").startsWith(header + "\tlinked\n"));
  assert.equal(seven.stdout, six.stdout);
  assert.doesNotMatch(seven.stdout, /^linked /m);
  ok(await f.batch(rows, ["--apply"]));
  const yaml = readFileSync(join(f.checkout, f.path("plain")), "utf8");
  rmSync(join(f.checkout, f.path("plain")));
  f.objects.clear();
  ok(await f.batch(sevenRows, ["--apply"]));
  assert.equal(readFileSync(join(f.checkout, f.path("plain")), "utf8"), yaml);
});

test("Linked pages publish their text, link the holder's scan and are never uploaded", async t => {
  const f = await fixture(t);
  const row = { file: "photos", url: "https://holder.invalid/photos.pdf", source: f.source("photos.pdf", fixturePdf([1, 2, 3, 4])), pages: 4, linked: "2;4" };
  const dry = await f.batch([row]);
  ok(dry);
  line(dry, "pages shown=2 holder_link=2 none=0 publish=4 held=0");
  line(dry, "linked photos pages=2");
  assert.match(dry.stdout, /^upload pages=2 bytes=\d+ copies=4 /m);
  ok(await f.batch([row], ["--apply"]));
  const list = validList(f, "photos");
  assert.equal(list.holder_url, "https://holder.invalid/photos.pdf");
  for (const entry of list.pages) {
    assert.deepEqual(effectivePage(list, entry), { scan: entry.page % 2 ? "shown" : "holder_link", text: "publish" });
    if (entry.page % 2 === 0) assert.deepEqual(entry, { page: entry.page, scan: "holder_link" });
  }
  assert.deepEqual([...f.objects.keys()].sort(), [1, 3].flatMap(page => [f.key("photos", page), f.key("photos", page) + ".page", f.key("photos", page) + ".small"]).sort());
  // A page shown by an earlier run and linked now drops its digests, as a held page does.
  f.commit();
  ok(await f.batch([{ ...row, linked: "2-4" }], ["--apply"]));
  assert.deepEqual(validList(f, "photos").pages.slice(2), [{ page: 3, scan: "holder_link" }, { page: 4, scan: "holder_link" }]);
});

test("A page both held and linked, a linked page outside the file and linked pages without --scan shown are refused", async t => {
  const f = await fixture(t);
  const source = f.source("four.pdf", fixturePdf([1, 2, 3, 4]));
  refused(f, await f.batch([{ file: "both", source, pages: 4, held: "1-2", linked: "2-3" }]), "both", /page 2 is both held and linked/);
  refused(f, await f.batch([{ file: "outside", source, pages: 4, linked: "4-5" }]), "outside", /page outside page count/);
  // Without a pages count the range is checked against the source's pages.
  refused(f, await f.batch([{ file: "counted", source, linked: "5" }]), "counted", /page outside page count/);
  for (const scan of ["holder_link", "none"]) {
    refused(f, await f.batch([{ file: "links", pages: 4, linked: "1" }], ["--scan", scan]), "links", /linked pages need --scan shown/);
  }
  assert.equal(existsSync(join(f.checkout, "projects", f.project)), false);
});

test("Linking never releases a hold: --text held and a list's held page are refused", async t => {
  const f = await fixture(t);
  const source = f.source("four.pdf", fixturePdf([1, 2, 3, 4]));
  refused(f, await f.batch([{ file: "run", source, pages: 4, linked: "2" }], ["--text", "held"]), "run", /^row 1 \(run\): linked pages publish their text; --text held would hold them\n$/);
  // A list held by default (an earlier --text held run) and one held by a page's exception keep their holds.
  ok(await f.batch([{ file: "default", source, pages: 4 }], ["--text", "held", "--apply"]));
  f.commit();
  ok(await f.batch([{ file: "exception", source, pages: 4, held: "3" }], ["--apply"]));
  f.commit();
  const lists = ["default", "exception"].map(name => readFileSync(join(f.checkout, f.path(name)), "utf8"));
  f.requests.length = 0;
  rmSync(f.marker, { force: true });
  refused(f, await f.batch([{ file: "default", source, pages: 4, linked: "2" }], ["--apply"]), "default", /page 2 is linked but its text is held; linking never releases a hold/);
  refused(f, await f.batch([{ file: "exception", source, pages: 4, linked: "3" }], ["--apply"]), "exception", /page 3 is linked but its text is held; linking never releases a hold/);
  assert.deepEqual(["default", "exception"].map(name => readFileSync(join(f.checkout, f.path(name)), "utf8")), lists);
});

test("Under --render a linked page is neither rendered nor refused, and the fingerprint leaves it out", async t => {
  const f = await fixture(t);
  writeFileSync(join(f.dir, "a.pdf"), fixturePdf(["jpeg"]));
  // The large stencil and the page without an image would both render if shown.
  writeFileSync(join(f.dir, "large.pdf"), stencilPdf("0 g q 0 576 -288 0 288 0 cm /M Do Q"));
  writeFileSync(join(f.dir, "none.pdf"), renderPdf("none"));
  execFileSync("pdfunite", ["a.pdf", "large.pdf", "none.pdf", "mixed.pdf"].map(name => join(f.dir, name)));
  const row = { file: "mixed", source: join(f.dir, "mixed.pdf"), pages: 3 };
  refused(f, await f.batch([row]), "mixed", /^row 1 \(mixed\): page 2: unsupported stencil encoding ccitt\n$/);
  const shown = await f.batch([row], ["--render", "150"]);
  ok(shown);
  renderedLine(shown, "mixed", 2, 150, { "no-image": 1, stencil: 1 });
  const dry = await f.batch([{ ...row, linked: "2-3" }], ["--render", "150"]);
  ok(dry);
  assert.doesNotMatch(dry.stdout, /^rendered /m);
  line(dry, "linked mixed pages=2");
  const fingerprint = /^fingerprint ([0-9a-f]{64})$/m.exec(dry.stdout)![1];
  // Only page 1's scan and the whole source file count, worked out here apart from the loader.
  assert.equal(fingerprint, sha256(Buffer.from(["dpi 150", `file mixed ${sha256(readFileSync(join(f.dir, "mixed.pdf")))}`, `page 1 ${sha256(jpeg)}`].join("\n"))));
  // Linking other pages loads other bytes, so the old fingerprint refuses before any bucket access.
  const relinked = await f.batch([{ ...row, linked: "1-2" }], ["--render", "150", "--apply", "--expect", fingerprint]);
  assert.equal(relinked.code, 1);
  assert.match(relinked.stderr, new RegExp(`^The batch differs from the dry run's fingerprint\\. Nothing was sent\\.\nexpected ${fingerprint}, batch (?!${fingerprint})[0-9a-f]{64}\n$`));
  assert.deepEqual(f.requests, []);
  assert.equal(f.objects.size, 0);
  assert.equal(existsSync(join(f.checkout, f.path("mixed"))), false);
  ok(await f.batch([{ ...row, linked: "2-3" }], ["--render", "150", "--apply", "--expect", fingerprint]));
  const list = validList(f, "mixed");
  assert.deepEqual(list.pages.map(entry => effectivePage(list, entry).scan), ["shown", "holder_link", "holder_link"]);
  assert.doesNotMatch(readFileSync(join(f.checkout, f.path("mixed")), "utf8"), /rendered by/);
  assert.deepEqual(f.objects.get(f.key("mixed", 1))!.body, jpeg);
  assert.equal(f.objects.has(f.key("mixed", 2)) || f.objects.has(f.key("mixed", 3)), false);
});

test("The opening check reads a seven-column inventory and HEADs only the shown pages", async t => {
  const f = await fixture(t);
  const list = pageList("photos", "shown", 2);
  list.pages[1] = { page: 2, scan: "holder_link" };
  readyDatabase(f, [list]);
  const result = await ready(f, f.inventory([{ file: "photos", pages: 2, linked: "2" }]));
  ok(result);
  line(result, "pages physical=2 held=0 readable=2 documents=1");
  line(result, "opening check: PASS");
  assert.deepEqual(f.requests.filter(r => r.startsWith("HEAD ")), ["HEAD " + f.key("photos", 1)]);
});
