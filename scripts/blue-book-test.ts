import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { stringify } from "yaml";
import { validatePageList, type PageList } from "../src/registry/validate.ts";
import { blueBookFixture, fixture, holdHeads, readyDatabase, grayJp2, jpeg, originalsKey, productionToken, rgbJp2, sha256, token } from "./load-scans-fixtures.ts";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("wrangler"))("sharp");
const module = () => import("./blue-book.ts");
const firstKey = "597821/100/1-small.jpg";
const puts = (f: Awaited<ReturnType<typeof blueBookFixture>>) => f.requests.filter(r => r.startsWith("PUT "));
function success(result: { code: number; stderr: string }) { assert.equal(result.code, 0, result.stderr); }

// Mutation: omit a copy, its metadata, or either resize rule.
test("Four checked copies preserve dimensions, types, digests and catalogue positions", async t => {
  const f = await blueBookFixture(t);
  const large = await sharp({ create: { width: 3000, height: 700, channels: 3, background: "#808080" } }).jpeg().toBuffer();
  const images = [{ key: firstKey, body: jpeg }, { key: "597821/100/2-gray.JP2", body: grayJp2 },
    { key: "595175/100/3-rgb.jp2", body: rgbJp2 }, { key: "597821/100/4-large.JPEG", body: large }];
  f.inputs(images);
  const result = await f.invoke();
  success(result);
  assert.match(result.stdout, /^Pages done: JPEG=2 JPEG 2000=2$/m);
  assert.equal(f.objects.size, 16);
  const saved = f.saved().sort((a, b) => a.position - b.position);
  for (const [i, image] of images.entries()) {
    const dimensions = i === 0 ? [8, 8] : i === 3 ? [3000, 700] : [16, 12];
    const row = saved[i];
    assert.equal(row.key, image.key);
    assert.equal(row.record, "100");
    assert.equal(row.position, i + 1);
    assert.equal(row.holder_sha256, sha256(image.body));
    assert.deepEqual([row.width, row.height], dimensions);
    for (const [suffix, type, field, kind] of [["", "webp", "sha256", "full"], [".read", "webp", "read_sha256", "read"],
      [".page", "jpeg", "page_sha256", "page"], [".small", "jpeg", "small_sha256", "small"]]) {
      const stored = f.objects.get(f.key(i + 1) + suffix)!;
      assert.equal(stored.contentType, "image/" + type);
      assert.equal(stored.hash, sha256(stored.body));
      assert.equal(stored.holderHash, sha256(image.body));
      assert.equal(row[field], stored.hash);
      assert.equal(row.bytes[kind], stored.body.length);
      const metadata = await sharp(stored.body).metadata();
      assert.equal(metadata.format, type);
      if (!suffix) assert.deepEqual([metadata.width, metadata.height], dimensions);
      if (suffix === ".read") assert.equal(Math.max(metadata.width, metadata.height), Math.min(2576, Math.max(...dimensions)));
      if (suffix === ".page" || suffix === ".small") assert.equal(metadata.width, suffix === ".page" ? 1000 : 240);
    }
  }
  assert.ok(f.conditionals.every(value => value === "undefined"));
  assert.deepEqual(readdirSync(f.dir).filter(name => name.startsWith("blue-book-page-")), []);
});

// Mutation: skip the original SHA-256 check, or stop without listing all refusals.
test("Changed and undecodable originals are refused by key without uploads", async t => {
  const f = await blueBookFixture(t);
  f.inputs([{ key: firstKey, body: jpeg }, { key: "597821/100/2-broken.jpg", body: Buffer.from("broken image") }]);
  f.originals.set(firstKey, Buffer.from("changed"));
  const result = await f.invoke();
  assert.equal(result.code, 1);
  assert.match(result.stdout, /refused 597821\/100\/1-small.jpg: The original differs from the fetch record\./);
  assert.match(result.stdout, /refused 597821\/100\/2-broken.jpg: Could not decode the original\./);
  assert.deepEqual(puts(f), []);
  assert.equal(f.recordText(), "");
});

// Mutation: drop a sister-series key, decode TIFF as JPEG 2000, read --originals-dir pages from R2 or its credential,
// skip the local SHA-256 check, or decode only the first page of a multi-page TIFF, even under a .jpg key.
test("Sister-series TIFF pages are read from --originals-dir, checked against the manifest and never touch the originals bucket", async t => {
  const f = await blueBookFixture(t);
  const tiff = await sharp({ create: { width: 16, height: 12, channels: 3, background: "#808080" } }).tiff({ compression: "lzw" }).toBuffer();
  const frames = await Promise.all(["#808080", "#202020"].map(background =>
    sharp({ create: { width: 16, height: 12, channels: 3, background } }).png().toBuffer()));
  const twoPages = await sharp(frames, { join: { animated: true } }).tiff().toBuffer();
  assert.equal((await sharp(twoPages).metadata()).pages, 2);
  const images = [{ key: "23857158/100/1-page.tif", body: tiff }, { key: "23857159/100/2-page.TIFF", body: tiff },
    { key: "23857158/100/3-changed.tif", body: tiff }, { key: "23857158/100/4-absent.tif", body: tiff },
    { key: "23857159/100/5-two-pages.tiff", body: twoPages }, { key: "23857159/100/6-disguised.jpg", body: twoPages }];
  f.inputs(images);
  f.originals.clear();
  const folder = join(f.dir, "originals");
  for (const image of images.filter(image => !image.key.includes("absent"))) {
    mkdirSync(dirname(join(folder, image.key)), { recursive: true });
    writeFileSync(join(folder, image.key), image.key.includes("changed") ? Buffer.concat([tiff, Buffer.from("x")]) : image.body);
  }
  const result = await f.invoke([...f.args, "--originals-dir", folder]);
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stdout, /Pages done: JPEG=0 JPEG 2000=0 TIFF=2/);
  assert.match(result.stdout, /refused 23857158\/100\/3-changed.tif: The original differs from the fetch record\./);
  assert.match(result.stdout, /refused 23857158\/100\/4-absent.tif: Could not read the original from --originals-dir/);
  assert.match(result.stdout, /refused 23857159\/100\/5-two-pages.tiff: The original holds 2 pages; a key must hold one page\./);
  assert.match(result.stdout, /refused 23857159\/100\/6-disguised.jpg: The original holds 2 pages; a key must hold one page\./);
  assert.deepEqual(f.originalRequests, []);
  assert.doesNotMatch(readFileSync(f.marker, "utf8"), /bluebook-originals/);
  const saved = f.saved().sort((a, b) => a.position - b.position);
  assert.deepEqual(saved.map(row => [row.key, row.position, row.width, row.height, row.holder_sha256]),
    [["23857158/100/1-page.tif", 1, 16, 12, sha256(tiff)], ["23857159/100/2-page.TIFF", 2, 16, 12, sha256(tiff)]]);
  assert.equal(puts(f).length, 8);
  assert.equal((await sharp(f.objects.get(f.key(1))!.body).metadata()).format, "webp");
  rmSync(f.marker, { force: true });
  const absent = await f.invoke([...f.args, "--originals-dir", join(f.dir, "no-such-folder")]);
  assert.equal(absent.code, 1);
  assert.match(absent.stderr, /--originals-dir must be an existing folder/);
  assert.equal(existsSync(f.marker), false);
});

// Mutation: refuse the earlier record's pages as unknown, redo or read a recorded page, move an earlier position,
// or decode a JPEG with the TIFF page-count check.
test("A combined catalogue keeps the earlier copies record and copies only the new local TIFF pages", async t => {
  const f = await blueBookFixture(t);
  const tiff = await sharp({ create: { width: 16, height: 12, channels: 3, background: "#808080" } }).tiff().toBuffer();
  f.inputs([{ key: firstKey, body: jpeg }]);
  success(await f.invoke());
  const before = f.recordText();
  assert.equal(f.saved().length, 1);
  const sister = [{ key: "23857158/101/1-page.tif", body: tiff }, { key: "23857159/102/1-page.tiff", body: tiff }];
  f.inputs([{ key: firstKey, body: jpeg }, ...sister]);
  f.originals.clear();
  f.requests.length = 0; f.originalRequests.length = 0;
  const folder = join(f.dir, "originals");
  for (const image of sister) {
    mkdirSync(dirname(join(folder, image.key)), { recursive: true });
    writeFileSync(join(folder, image.key), image.body);
  }
  const result = await f.invoke([...f.args, "--only", "101", "--only", "102", "--originals-dir", folder]);
  success(result);
  assert.match(result.stdout, /^Pages done: JPEG=1 JPEG 2000=0 TIFF=2$/m);
  assert.ok(f.recordText().startsWith(before));
  assert.deepEqual(f.saved().map(row => [row.key, row.record, row.position]).sort(),
    [["23857158/101/1-page.tif", "101", 1], ["23857159/102/1-page.tiff", "102", 1], [firstKey, "100", 1]]);
  assert.equal(puts(f).length, 8);
  assert.equal(puts(f).some(r => r.includes("/us-bluebook/100/")), false);
  assert.deepEqual(f.originalRequests, []);
});

// Mutation: read a file through a symlink that leaves --originals-dir, or refuse a symlink that stays inside it.
test("A symlink out of --originals-dir is refused before its file is read", async t => {
  const f = await blueBookFixture(t);
  const tiff = await sharp({ create: { width: 16, height: 12, channels: 3, background: "#808080" } }).tiff().toBuffer();
  const images = [{ key: "23857158/100/1-inside.tif", body: tiff }, { key: "23857158/100/2-file.tif", body: tiff },
    { key: "23857159/100/3-folder.tif", body: tiff }];
  f.inputs(images);
  f.originals.clear();
  const folder = join(f.dir, "originals"), outside = join(f.dir, "outside");
  mkdirSync(join(folder, "23857158", "100"), { recursive: true });
  mkdirSync(join(outside, "100"), { recursive: true });
  writeFileSync(join(folder, "kept.tif"), tiff);
  writeFileSync(join(outside, "page.tif"), tiff);
  writeFileSync(join(outside, "100", "3-folder.tif"), tiff);
  symlinkSync(join(folder, "kept.tif"), join(folder, images[0].key));
  symlinkSync(join(outside, "page.tif"), join(folder, images[1].key));
  mkdirSync(join(folder, "23857159"));
  symlinkSync(join(outside, "100"), join(folder, "23857159", "100"));
  const result = await f.invoke([...f.args, "--originals-dir", folder]);
  assert.equal(result.code, 1, result.stderr);
  assert.deepEqual(f.saved().map(row => row.key), ["23857158/100/1-inside.tif"]);
  assert.match(result.stdout, /refused 23857158\/100\/2-file.tif: The original resolves outside --originals-dir/);
  assert.match(result.stdout, /refused 23857159\/100\/3-folder.tif: The original resolves outside --originals-dir/);
  assert.equal(puts(f).length, 4);
});

// Mutation: skip the full/read/page/small dimension checks, aspect check or F pixel check.
test("Stubbed encoders fail each dimension, reading aspect and full-copy pixel check", async () => {
  const { makeCheckedCopies, encodeCopies } = await module();
  const wrong = await sharp({ create: { width: 9, height: 12, channels: 3, background: "#000000" } }).webp().toBuffer();
  for (const [kind, label] of [["full", "F"], ["read", "R"], ["page", "page"], ["small", "small"]] as const) {
    await assert.rejects(makeCheckedCopies(jpeg, async pixels => ({ ...await encodeCopies(pixels), [kind]: wrong })),
      new RegExp(label + ".*(?:dimension|width|long edge)"));
  }
  const black = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#000000" } }).webp().toBuffer();
  await assert.rejects(makeCheckedCopies(jpeg, async pixels => ({ ...await encodeCopies(pixels), full: black })), /F.*pixel/);
  const rectangle = await sharp({ create: { width: 16, height: 12, channels: 3, background: "#808080" } }).jpeg().toBuffer();
  const square = await sharp(black).resize(16, 16).webp().toBuffer();
  await assert.rejects(makeCheckedCopies(rectangle, async pixels => ({ ...await encodeCopies(pixels), read: square })), /R.*aspect/);
});

// Mutation: append for a partially uploaded page, or conditionally PUT on resume.
test("An interrupted page rewrites all four objects and records exactly once", async t => {
  const f = await blueBookFixture(t);
  f.failures.add(f.key() + ".page");
  const stopped = await f.invoke();
  assert.equal(stopped.code, 1);
  assert.equal(f.objects.size, 2);
  assert.equal(f.recordText(), "");
  assert.match(stopped.stdout, /refused .*: page PUT returned HTTP 503/);
  f.failures.clear(); f.requests.length = 0;
  success(await f.invoke());
  assert.deepEqual(puts(f), ["PUT " + f.key(), "PUT " + f.key() + ".read", "PUT " + f.key() + ".page", "PUT " + f.key() + ".small"]);
  assert.equal(f.saved().length, 1);
});

// Mutation: request a recorded page, fail to truncate a torn tail, or accept duplicate record keys.
test("Recorded pages are untouched, torn tails are replaced, and duplicate records refuse startup", async t => {
  const f = await blueBookFixture(t);
  success(await f.invoke());
  const line = f.recordText();
  f.requests.length = 0;
  success(await f.invoke());
  assert.deepEqual(f.originalRequests, ["GET /stillalone-bluebook-originals/" + firstKey]);
  assert.deepEqual(puts(f), []);
  for (const tail of ['{"key":', '{"key":\n']) {
    f.writeRecord(tail); f.requests.length = 0;
    success(await f.invoke());
    assert.equal(puts(f).length, 4);
    assert.equal(f.saved().length, 1);
  }
  for (const text of [line + line, "broken\n" + line]) {
    f.writeRecord(text); f.requests.length = 0; rmSync(f.marker, { force: true });
    const result = await f.invoke();
    assert.equal(result.code, 1);
    assert.match(result.stderr, /copies record/);
    assert.deepEqual(f.requests, []);
    assert.equal(existsSync(f.marker), false);
  }
  // A complete last line without a newline must not be joined to the next record.
  f.inputs([{ key: firstKey, body: jpeg }, { key: "597821/100/2-next.jpg", body: jpeg }]);
  f.writeRecord(line.trimEnd());
  success(await f.invoke());
  assert.equal(f.saved().length, 2);
});

// Mutation: write the record before the fourth confirmed PUT, or accept a wrong ETag.
test("The single writer waits for the fourth confirmation and refuses wrong ETags", async t => {
  const f = await blueBookFixture(t);
  let entered!: () => void, release!: () => void;
  const fourth = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  t.after(() => release());
  f.holds.set(f.key() + ".small", () => { entered(); return gate; });
  const running = f.invoke();
  await Promise.race([fourth, running.then(result => assert.fail(result.stderr))]);
  assert.equal(f.recordText(), "");
  assert.equal(f.objects.size, 4);
  release(); success(await running);
  assert.equal(f.saved().length, 1);
  f.holds.clear(); f.writeRecord(""); f.wrongEtags.add(f.key() + ".small");
  const wrong = await f.invoke();
  assert.equal(wrong.code, 1);
  assert.match(wrong.stdout, /refused .*: small PUT ETag differs/);
  assert.equal(f.recordText(), "");
});

// Mutation: start more or fewer than two workers, or begin a third page before a worker finishes.
test("Exactly two workers keep pages in catalogue order while the writer waits", async t => {
  const f = await blueBookFixture(t);
  const keys = [firstKey, "597821/100/2-next.jpg", "597821/100/3-last.jpg"];
  f.inputs(keys.map(key => ({ key, body: jpeg })));
  let arrived = 0, both!: () => void, release!: () => void;
  const two = new Promise<void>(resolve => { both = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  t.after(() => release());
  for (const key of keys.slice(0, 2)) f.holds.set("/stillalone-bluebook-originals/" + key, () => {
    if (++arrived === 2) both();
    return gate;
  });
  const running = f.invoke();
  await Promise.race([two, running.then(result => assert.fail(result.stderr))]);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.deepEqual([...f.originalRequests].sort(), keys.slice(0, 2).map(key => "GET /stillalone-bluebook-originals/" + key).sort());
  assert.equal(f.recordText(), "");
  release(); success(await running);
  assert.equal(f.saved().length, 3);
  assert.deepEqual(new Set(f.saved().map(row => row.key)), new Set(keys));
});

// Mutation: ignore --parallel, or start one worker more or fewer than it asks.
test("--parallel 3 starts exactly three workers and records every page", async t => {
  const f = await blueBookFixture(t);
  const keys = [1, 2, 3, 4].map(n => `597821/100/${n}-page.jpg`);
  f.inputs(keys.map(key => ({ key, body: jpeg })));
  let arrived = 0, three!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { three = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  t.after(() => release());
  for (const key of keys) f.holds.set("/stillalone-bluebook-originals/" + key, () => {
    if (++arrived === 3) three();
    return gate;
  });
  const running = f.invoke([...f.args, "--parallel", "3"]);
  await Promise.race([started, running.then(result => assert.fail(result.stderr))]);
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(f.originalRequests.length, 3);
  release(); success(await running);
  assert.deepEqual(f.saved().map(row => row.key).sort(), keys);
});

// Mutation: skip the ceiling, check it after uploading, or omit the candidate bytes.
test("Projection admits encoded bytes before uploads and stops above the fixed ceiling", async t => {
  const { projectStorage, emptyTotals, makeCheckedCopies, STORAGE_CEILING } = await module();
  assert.equal(STORAGE_CEILING, 306 * 10 ** 9);
  const bytes = { full: 10, read: 5, page: 3, small: 2 };
  assert.deepEqual(projectStorage({ jpeg: 10, jp2: 0, tiff: 0 }, { jpeg: 1, jp2: 0, tiff: 0 }, emptyTotals(), { format: "jpeg", bytes }, 199),
    { bytes: 200, overCeiling: true });
  assert.equal(projectStorage({ jpeg: 10, jp2: 0, tiff: 0 }, { jpeg: 1, jp2: 0, tiff: 0 }, emptyTotals(), { format: "jpeg", bytes }, 200).overCeiling, false);
  const f = await blueBookFixture(t, "production");
  const image = await sharp(randomBytes(3000 * 1000), { raw: { width: 3000, height: 1000, channels: 1 } }).jpeg({ quality: 90 }).toBuffer();
  const copies = await makeCheckedCopies(image);
  const count = Math.floor(STORAGE_CEILING / Object.values(copies.bytes).reduce((sum, size) => sum + size, 0)) + 1;
  f.inputs([{ key: firstKey, body: image }]);
  const catalogue = Array.from({ length: count }, (_, i) => ({ key: `597821/100/${i + 1}-small.jpg`, url: "https://holder.invalid/page.jpg", catalog_size: null }));
  f.records(f.pagesPath, catalogue);
  const missing = f.records(join(f.dir, "missing.jsonl"), catalogue.slice(1).map(({ key }) => ({ key })));
  const result = await f.invoke([...f.args, "--missing", missing]);
  assert.equal(result.code, 1, result.stderr);
  assert.deepEqual(puts(f), []);
  assert.equal(f.recordText(), "");
  assert.match(result.stdout, /Storage ceiling: projected [\d.]+ GB, \$\d+\.\d{2} a month/);
});

// Mutation: project JPEG 2000 using JPEG's bytes, or omit 404s from format counts.
test("Unconverted JPEG 2000 uses its own fetched mean and the 30-page ratios", async () => {
  const { projectStorage, emptyTotals } = await module();
  const done = emptyTotals();
  done.jpeg = { count: 2, bytes: { full: 100, read: 30, page: 10, small: 2 } };
  const result = projectStorage({ jpeg: 10, jp2: 20, tiff: 0 }, { jpeg: 1000, jp2: 2000, tiff: 0 }, done);
  assert.equal(result.bytes, 142 / 2 * 10 + (0.996 + 0.560 + 0.183) * 2000 * 20);
  assert.equal(projectStorage({ jpeg: 10, jp2: 0, tiff: 0 }, { jpeg: 1000, jp2: 0, tiff: 0 }, emptyTotals()).bytes, (0.242 + 0.079 + 0.025) * 1000 * 10);
  assert.equal(projectStorage({ jpeg: 0, jp2: 0, tiff: 10 }, { jpeg: 0, jp2: 0, tiff: 1000 }, emptyTotals()).bytes, (0.242 + 0.079 + 0.025) * 1000 * 10);
});

// Mutation: read credentials or endpoints before argument guards; accept a ceiling flag.
test("Copies argument guards reject dry runs, broad staging, extra flags and duplicate options before access", async t => {
  const f = await blueBookFixture(t);
  for (const [args, reason] of [
    [f.args.filter(value => value !== "--apply"), /--copies sends copies, so it needs --apply; there is no dry run/],
    [f.args.slice(0, -2), /On staging the copies run needs --only/],
    [f.args.map(value => value === "us-bluebook" ? "br-an" : value), /us-bluebook/],
    ...["--index", "--inventory", "--file", "--ceiling"].map(flag => [[...f.args, flag, "ignored"], /Invalid arguments|accepts only/] as const),
    [[...f.args, "--env", "staging"], /Duplicate option --env/],
    ...[["0"], ["17"], ["2.5"], ["x"], [""], ["-1"], []].map(n => [[...f.args, "--parallel", ...n], /--parallel must be a whole number from 1 to 16/] as const),
  ] as const) {
    const result = await f.invoke([...args], { LOAD_SCANS_R2_ENDPOINT: "https://outside.invalid" });
    assert.equal(result.code, 1);
    assert.match(result.stderr, reason);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
  }
  success(await f.invoke([...f.args, "--only", "100"]));
});

// Mutation: skip either bucket probe, accept other statuses, or read the token before checking endpoints.
test("Production checks endpoints before credentials and requires both bucket probes", async t => {
  const f = await blueBookFixture(t, "production");
  for (const name of ["LOAD_SCANS_CLOUDFLARE_API", "LOAD_SCANS_R2_ENDPOINT"]) {
    const invalid = await f.invoke(f.args, { [name]: "https://outside.invalid" });
    assert.equal(invalid.code, 1);
    assert.match(invalid.stderr, /must use localhost or 127\.0\.0\.1/);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
  }
  for (const status of [200, 404, 500]) {
    f.probes.staging = status;
    const unsafe = await f.invoke();
    assert.equal(unsafe.code, 1);
    assert.equal(unsafe.stderr, "The production key reaches another bucket.\n");
    assert.deepEqual(puts(f), []);
  }
  f.probes.staging = 403; f.probes.production = 404;
  const missing = await f.invoke();
  assert.equal(missing.code, 1);
  assert.match(missing.stderr, /production bucket.*404/i);
  assert.deepEqual(puts(f), []);
  f.requests.length = 0; f.probes.production = 200;
  success(await f.invoke());
  assert.deepEqual(f.requests.slice(0, 3), ["GET /accounts/bce2723632624f142068cc982049c38c/tokens/verify",
    "HEAD /stillalone-scans-staging", "HEAD /stillalone-scans-production"]);
  assert.match(readFileSync(f.marker, "utf8"), /get stillalone\/cloudflare-r2\/prod\/site\nget stillalone\/cloudflare-r2\/prod\/bluebook-originals/);
});

// Mutation: allow originals writes/DELETE, or print either credential or HTTP errors.
test("Originals are GET only, no DELETE is sent, and credentials never reach output or records", async t => {
  const f = await blueBookFixture(t, "production");
  const result = await f.invoke(); success(result);
  assert.ok(f.originalRequests.length > 0);
  assert.ok(f.originalRequests.every(request => request.startsWith("GET ")));
  assert.ok(f.requests.every(request => !request.startsWith("DELETE ")));
  const { getOnlyClient, safeFetch } = await module();
  let calls = 0;
  const client = getOnlyClient({ fetch: async () => { calls++; return new Response(); } });
  for (const method of ["PUT", "HEAD", "DELETE", "POST"]) await assert.rejects(client.fetch("https://unused.invalid", { method }), /GET only/);
  assert.equal(calls, 0);
  await client.fetch("https://unused.invalid?list-type=2", { method: "GET" });
  assert.equal(calls, 1);
  let thrown = 0;
  await assert.rejects(safeFetch(async () => { thrown++; throw new Error(originalsKey); }, "https://unused.invalid", {}, [0, 0]),
    { message: "Scan service request failed" });
  assert.equal(thrown, 3);
  let dropped = 0;
  const answer = await safeFetch(async () => { if (++dropped < 3) throw new Error("dropped"); return new Response(null, { status: 404 }); },
    "https://unused.invalid", {}, [0, 0]);
  assert.equal(answer.status, 404);
  assert.equal(dropped, 3);
  for (const secret of [token, productionToken, originalsKey, ...originalsKey.split(":"), "Authorization", "AWS4-HMAC", "X-Amz-Signature"]) {
    assert.equal((result.stdout + result.stderr + f.recordText()).includes(secret), false, secret);
  }
});

// Mutation: read credentials before validating input sets, silently deduplicate, or accept unsupported formats.
test("Record-set conflicts, unknown filters and unsupported catalogue lines refuse before credentials", async t => {
  const f = await blueBookFixture(t);
  const missing = join(f.dir, "missing.jsonl");
  const cases = [
    () => { const row = JSON.parse(readFileSync(f.pagesPath, "utf8")); f.records(f.pagesPath, [row, row]); },
    () => { const row = JSON.parse(readFileSync(f.manifestPath, "utf8")); f.records(f.manifestPath, [row, row]); },
    () => { f.records(missing, [{ key: firstKey }]); },
    () => { f.records(f.manifestPath, [{ key: "597821/999/absent.jpg", sha256: sha256(jpeg), size: 1 }]); },
    () => { f.records(missing, [{ key: "597821/999/absent.jpg" }]); },
    () => { f.records(f.pagesPath, [{ key: "597821/100/unsupported.png" }]); },
  ];
  for (const change of cases) {
    f.inputs(); f.records(missing, []); change();
    const result = await f.invoke([...f.args, "--missing", missing]);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /597821\//);
    if (result.stderr.includes("unsupported")) assert.match(result.stderr, /line 1/);
    assert.equal(existsSync(f.marker), false);
    assert.deepEqual(f.requests, []);
  }
  f.inputs();
  const filter = await f.invoke([...f.args, "--only", "999"]);
  assert.equal(filter.code, 1); assert.match(filter.stderr, /999/);
  assert.equal(existsSync(f.marker), false);
  const { readCatalogue } = await module();
  f.records(f.pagesPath, ["23857158/7/a.tif", "23857159/8/b.TIFF", "23857152/9/c.jp2", "595175/1/d.JPG"].map(key => ({ key })));
  assert.deepEqual(readCatalogue(f.pagesPath).map(page => page.format), ["tiff", "tiff", "jp2", "jpeg"]);
  f.records(f.pagesPath, [{ key: firstKey }, { key: "23857160/100/other-series.tif" }]);
  assert.throws(() => readCatalogue(f.pagesPath), /pages\.jsonl line 2: invalid key/);
});

// Mutation: convert a missing page, ignore --only, reorder positions, or silently skip a not-fetched page.
test("Filters and missing pages retain catalogue positions and not-fetched pages are named", async t => {
  const f = await blueBookFixture(t);
  f.inputs([{ key: firstKey, body: jpeg }, { key: "597821/100/2-missing.jpg", body: jpeg },
    { key: "597821/200/3-unselected.jpg", body: jpeg }, { key: "597821/100/4-not-fetched.jpg", body: jpeg }]);
  const manifest = readFileSync(f.manifestPath, "utf8").trim().split("\n").map(line => JSON.parse(line));
  f.records(f.manifestPath, [manifest[0], manifest[2]]);
  const missing = f.records(join(f.dir, "missing.jsonl"), [{ key: "597821/100/2-missing.jpg" }]);
  const result = await f.invoke([...f.args, "--missing", missing]);
  assert.equal(result.code, 1);
  assert.match(result.stdout, /refused 597821\/100\/4-not-fetched.jpg: not fetched/);
  assert.deepEqual(f.originalRequests, ["GET /stillalone-bluebook-originals/" + firstKey]);
  assert.equal(f.saved()[0].position, 1);
  assert.equal(f.saved().length, 1);
});

// These records are independent of the loader's list builder and need no image conversion.
async function recordFixture(t: TestContext, environment = "production", keys = [firstKey, "597821/100/9-last.jpg"], missingKeys: string[] = []) {
  const f = await fixture(t, environment, "us-bluebook");
  const records = (path: string, rows: object[]) => { writeFileSync(path, rows.map(row => JSON.stringify(row) + "\n").join("")); return path; };
  const pages = keys.map(key => ({ key, url: "https://catalog.archives.gov/medialive/" + key, catalog_size: null }));
  const positions = new Map<string, number>();
  const copies = pages.filter(page => !missingKeys.includes(page.key)).map(page => {
    const record = page.key.split("/")[1];
    const position = pages.filter(p => p.key.split("/")[1] === record).findIndex(p => p.key === page.key) + 1;
    return { key: page.key, record, position, holder_sha256: sha256("holder " + page.key), sha256: sha256("full " + page.key),
      read_sha256: sha256("read " + page.key), page_sha256: sha256("page " + page.key), small_sha256: sha256("small " + page.key),
      width: 8, height: 8, bytes: { full: 1, read: 1, page: 1, small: 1 } };
  });
  const manifest = copies.map(copy => ({ key: copy.key, sha256: copy.holder_sha256, size: 1,
    url: pages.find(page => page.key === copy.key)!.url, fetched_at: "2026-12-05T00:00:00Z" }));
  const pagesPath = records(join(f.dir, "pages.jsonl"), pages);
  const manifestPath = records(join(f.dir, "manifest.jsonl"), manifest);
  const copiesPath = records(join(f.dir, "copies.jsonl"), [...copies].reverse());
  const missingPath = records(join(f.dir, "missing.jsonl"), missingKeys.map(key => ({ key, url: pages.find(p => p.key === key)!.url, at: "2026-12-05T00:00:00Z" })));
  const lists = new Map<string, PageList>();
  for (const page of pages) {
    const record = page.key.split("/")[1], position = (positions.get(record) ?? 0) + 1;
    positions.set(record, position);
    if (!lists.has(record)) lists.set(record, { file: record, holder_url: "https://catalog.archives.gov/id/" + record,
      file_sha256: null, page_count: 0, scan: "shown", text: "publish", pages: [] });
    const list = lists.get(record)!, copy = copies.find(copy => copy.key === page.key);
    list.pages.push(copy ? { page: position, holder_url: page.url, holder_sha256: copy.holder_sha256, sha256: copy.sha256,
      read_sha256: copy.read_sha256, page_sha256: copy.page_sha256, small_sha256: copy.small_sha256 }
      : { page: position, holder_url: page.url, scan: "none", text: "held" });
    if (copy) {
      f.originals.set(page.key, Buffer.from("original"));
      for (const [suffix, field] of [["", "sha256"], [".read", "read_sha256"], [".page", "page_sha256"], [".small", "small_sha256"]] as const) {
        f.objects.set(f.key(record, position) + suffix, { body: jpeg, hash: copy[field], holderHash: copy.holder_sha256, contentType: "image/webp" });
      }
    }
  }
  for (const list of lists.values()) {
    list.page_count = list.pages.length;
    list.file_sha256 = sha256(list.pages.map(page => (page.holder_sha256 ?? "-") + "\n").join(""));
  }
  const inputs = ["--pages", pagesPath, "--originals", manifestPath, "--missing", missingPath];
  const batchArgs = [...f.base, ...inputs, "--copies-record", copiesPath, "--batch", "1"];
  const check = [...f.base, "--originals-check", ...inputs];
  const publish = () => { for (const list of lists.values()) f.write(f.path(list.file), stringify(list)); return f.commit(); };
  return { ...f, pages, copies, manifest, lists, pagesPath, manifestPath, copiesPath, missingPath, records, batchArgs, check, publish };
}

// Mutations: `const records = [...groups.keys()]` -> `const records = [...groups.keys()].sort()`;
// in readCatalogue insert `.sort((a, b) => a.value.key.localeCompare(b.value.key))` before `.map`;
// in recordLists replace `page.holder_sha256 ?? "-"` with `page.sha256 ?? "-"`.
test("Record batches keep first-appearance groups of 199 and catalogue positions, holder evidence and 404s", async t => {
  const keys = Array.from({ length: 200 }, (_, i) => `597821/${300 - i}/9-first.jpg`);
  keys.push("597821/101/5-missing.jpg", "597821/101/1-last.jpg");
  const f = await recordFixture(t, "staging", keys, [keys[200]]);
  const args = f.batchArgs.map((value, i, all) => all[i - 1] === "--batch" ? "2" : value);
  const dry = await f.invoke(args); success(dry);
  assert.match(dry.stdout, /lists new=1 changed=0 unchanged=0/);
  assert.match(dry.stdout, /write projects\/us-bluebook\/101.yaml/);
  assert.match(dry.stdout, /first=9-first.jpg last=1-last.jpg/);
  assert.match(dry.stdout, /404 597821\/101\/5-missing.jpg/);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(existsSync(join(f.checkout, f.path("101"))), false);
  success(await f.invoke([...args, "--apply"]));
  assert.deepEqual(readdirSync(join(f.checkout, "projects/us-bluebook")), ["101.yaml"]);
  const yaml = readFileSync(join(f.checkout, f.path("101")), "utf8");
  assert.match(yaml, /^file: "101"$/m);
  const checked = validatePageList(f.path("101"), yaml, null, true, { repository: "stillaloneorg/index-staging" });
  assert.ok(checked.ok, JSON.stringify(checked));
  assert.deepEqual(checked.value, f.lists.get("101"));
  assert.equal(checked.value.file_sha256, sha256(f.copies.find(c => c.key === keys[199])!.holder_sha256 + "\n-\n" + f.copies.at(-1)!.holder_sha256 + "\n"));
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ")).length, 8);
  assert.equal(f.requests.some(r => /^(PUT|DELETE) /.test(r)), false);
});

// Mutation: continue instead of failing when neither saved nor missing has the page.
test("An unfinished record refuses the whole list batch by record name before any access", async t => {
  const f = await recordFixture(t, "staging", [firstKey, "597821/200/1-unfinished.jpg"]);
  f.records(f.copiesPath, f.copies.slice(0, 1));
  const result = await f.invoke([...f.batchArgs, "--apply"]);
  assert.equal(result.code, 1); assert.match(result.stderr, /200/);
  assert.equal(existsSync(join(f.checkout, "projects/us-bluebook")), false);
  assert.equal(existsSync(f.marker), false); assert.deepEqual(f.requests, []);
});

// Mutation: in recordLists replace `if (!stored.exists || stored.fingerprint !== page[field])` with `if (!stored.exists)`.
test("List apply checks all four stored digests before writing any record", async t => {
  const f = await recordFixture(t, "staging", [firstKey, "597821/200/1-next.jpg"]);
  for (const suffix of ["", ".read", ".page", ".small"]) {
    const stored = f.objects.get(f.key("200") + suffix)!, hash = stored.hash;
    stored.hash = "0".repeat(64);
    const result = await f.invoke([...f.batchArgs, "--apply"]);
    assert.equal(result.code, 1); assert.match(result.stderr, /200.*p001|597821\/200/);
    assert.equal(existsSync(join(f.checkout, "projects/us-bluebook")), false);
    assert.equal(f.requests.some(r => /^(PUT|DELETE) /.test(r)), false);
    stored.hash = hash;
  }
  f.requests.length = 0;
  success(await f.invoke([...f.batchArgs, "--apply"]));
  for (const record of ["100", "200"]) for (const suffix of ["", ".read", ".page", ".small"]) assert.ok(f.requests.includes("HEAD " + f.key(record) + suffix));
});

// Mutations: a pool of 1 (most is 1), unbounded (most is 20) or one pool per record (most is 16).
test("List apply HEADs eight pages at a time across records and writes the same lists", async t => {
  const keys = Array.from({ length: 20 }, (_, i) => `597821/${i < 10 ? 100 : 200}/${i % 10 + 1}-page.jpg`);
  const f = await recordFixture(t, "staging", keys);
  const count = holdHeads(f, keys.map((_, i) => ["", ".read", ".page", ".small"].map(suffix => f.key(i < 10 ? "100" : "200", i % 10 + 1) + suffix)));
  success(await f.invoke([...f.batchArgs, "--apply"]));
  assert.equal(count.most, 8);
  for (const record of ["100", "200"]) {
    const checked = validatePageList(f.path(record), readFileSync(join(f.checkout, f.path(record)), "utf8"), null, true, { repository: "stillaloneorg/index-staging" });
    assert.ok(checked.ok, JSON.stringify(checked));
    assert.deepEqual(checked.value, f.lists.get(record));
  }
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ") && r.includes("/scans/")).length, 80);
});

// Mutation: apply each page's outcome when it answers (page 7 answers first and would be named).
test("List apply names the first differing page in page order and writes no list", async t => {
  const keys = Array.from({ length: 20 }, (_, i) => `597821/100/${i + 1}-page.jpg`);
  const f = await recordFixture(t, "staging", keys);
  for (const page of [3, 7]) f.objects.get(f.key("100", page))!.hash = "0".repeat(64);
  holdHeads(f, keys.map((_, i) => ["", ".read", ".page", ".small"].map(suffix => f.key("100", i + 1) + suffix)));
  const result = await f.invoke([...f.batchArgs, "--apply"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /^Stored copy differs 100\/p003$/m);
  assert.equal(existsSync(join(f.checkout, "projects/us-bluebook")), false);
});

// Mutation: start the next page after an error.
test("A HEAD error in list apply stops it while other HEADs are in flight", async t => {
  const keys = Array.from({ length: 20 }, (_, i) => `597821/100/${i + 1}-page.jpg`);
  const f = await recordFixture(t, "staging", keys);
  holdHeads(f, keys.map((_, i) => i === 4 ? [] : ["", ".read", ".page", ".small"].map(suffix => f.key("100", i + 1) + suffix)));
  f.failures.add(f.key("100", 5));
  const result = await f.invoke([...f.batchArgs, "--apply"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /HEAD returned HTTP 503/);
  assert.equal(existsSync(join(f.checkout, "projects/us-bluebook")), false);
  assert.equal(f.requests.some(r => /\/scans\/us-bluebook\/100\/p(009|01\d|020)/.test(r)), false, f.requests.join("\n"));
});

// Mutation: delete `if (options.env === "production") await productionProbes(client, endpoint);` from bucketClient.
test("Production list batches check the origin before the token and refuse a key that reaches staging", async t => {
  const f = await recordFixture(t);
  f.git(f.checkout, "remote", "set-url", "origin", "git@github.com:stillaloneorg/index-staging.git");
  const wrong = await f.invoke([...f.batchArgs, "--apply"]);
  assert.equal(wrong.code, 1); assert.match(wrong.stderr, /origin/);
  assert.equal(existsSync(f.marker), false); assert.deepEqual(f.requests, []);
  f.git(f.checkout, "remote", "set-url", "origin", "git@github.com:stillaloneorg/index.git");
  success(await f.invoke(f.batchArgs));
  assert.equal(existsSync(f.marker), false); assert.deepEqual(f.requests, []);
  f.probes.staging = 200;
  const unsafe = await f.invoke([...f.batchArgs, "--apply"]);
  assert.equal(unsafe.code, 1); assert.match(unsafe.stderr, /The production key reaches another bucket\./);
  assert.equal(existsSync(join(f.checkout, "projects/us-bluebook")), false);
  assert.match(readFileSync(f.marker, "utf8"), /get stillalone\/cloudflare-r2\/prod\/site/);
});

// Mutations: delete `if (token !== undefined) query.set("continuation-token", token);`;
// delete `if (key.startsWith("_manifest/")) continue;`;
// replace originalsCheck's `git(options.checkout, "cat-file", "blob", blob)` with `readFileSync(join(folder, record + ".yaml"), "utf8")`;
// drop the endpoint override term from originalsCheck's `partial`.
test("Originals check reconciles paged keys, prints its commit and 404s, and only reads Git and buckets", async t => {
  const missing = "597821/100/5-missing.jpg";
  const f = await recordFixture(t, "production", [firstKey, missing, "597821/100/9-last.jpg"], [missing]);
  f.originals.set("_manifest/backup.jsonl", Buffer.from("backup"));
  const commit = f.publish(), before = f.git(f.checkout, "status", "--porcelain"), objects = [...f.objects].map(([key, value]) => [key, { ...value, body: Buffer.from(value.body) }]);
  // Even a working-tree edit hidden from status cannot replace the committed evidence.
  f.git(f.checkout, "update-index", "--assume-unchanged", f.path("100"));
  f.write(f.path("100"), "invalid working-tree list\n");
  const result = await f.invoke(f.check);
  // The fixture's localhost endpoints are overrides, so even a whole production check is partial.
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.ok(result.stdout.split("\n").includes(`index commit ${commit} endpoint ${f.endpoint}`), result.stdout);
  assert.match(result.stdout, /^404 597821\/100\/5-missing.jpg$/m);
  assert.match(result.stdout, /^partial, not a deletion check$/m);
  assert.match(result.stdout, /^originals check: PARTIAL$/m); assert.doesNotMatch(result.stdout, /PASS|^fail /m);
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ") && r.includes("/scans/")).length, 8);
  assert.equal(f.originalRequests.filter(r => r.includes("list-type=2")).length, 2);
  assert.ok(f.originalRequests.some(r => r.includes("continuation-token=")));
  assert.ok(f.originalRequests.every(r => r.startsWith("GET ") && r.includes("list-type=2")));
  assert.equal(f.requests.some(r => /^(PUT|DELETE) /.test(r)), false);
  assert.deepEqual([...f.objects].map(([key, value]) => [key, { ...value, body: Buffer.from(value.body) }]), objects);
  assert.equal(f.git(f.checkout, "status", "--porcelain"), before);
  assert.equal(readFileSync(join(f.checkout, f.path("100")), "utf8"), "invalid working-tree list\n");
  assert.equal(existsSync(f.env.FAKE_D1_CALLS!), false);
});

// Mutations: a pool of 1 (most is 1) or unbounded; apply each page's outcome when it answers; drop the second read
// of a failed copy (p007 fails, 76 HEADs) or read every copy twice.
test("Originals check HEADs eight pages at a time, keeps 404 and fail lines in page order, fails a 503 copy and reads a failed copy once more", async t => {
  const keys = Array.from({ length: 20 }, (_, i) => `597821/100/${i + 1}-page.jpg`);
  const f = await recordFixture(t, "production", keys, [keys[5]]);
  f.publish();
  f.objects.get(f.key("100", 3) + ".small")!.hash = "0".repeat(64);
  f.objects.delete(f.key("100", 9) + ".read");
  f.failures.add(f.key("100", 4) + ".page");
  f.flaky.add(f.key("100", 7) + ".read");
  const count = holdHeads(f, keys.map((_, i) => i === 5 ? [] : ["", ".read", ".page", ".small"].map(suffix => f.key("100", i + 1) + suffix)));
  const result = await f.invoke(f.check);
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.equal(count.most, 8);
  assert.deepEqual(result.stdout.split("\n").filter(l => /^(404|fail) /.test(l)),
    ["404 597821/100/6-page.jpg", "fail copy 100/p003.small", "fail copy 100/p004.page", "fail copy 100/p009.read"]);
  assert.match(result.stdout, /^originals check: FAIL$/m);
  // 76 copies, read again: the three that fail and p007's flaky .read.
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ") && r.includes("/scans/")).length, 80);
});

// Mutation: restore `if (/<IsTruncated>\s*true\s*<\/IsTruncated>/.test(xml) && !token)` in originalKeys.
test("Originals check fails when the last LIST page does not say IsTruncated false", async t => {
  const f = await recordFixture(t, "production", [firstKey, "597821/100/5-next.jpg", "597821/100/9-last.jpg"]);
  f.publish(); f.listing.endWithoutTruncated = true;
  const result = await f.invoke(f.check);
  assert.equal(result.code, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /^fail .*Originals LIST ended without IsTruncated false$/m);
  assert.match(result.stdout, /^originals check: FAIL$/m);
  assert.equal(f.originalRequests.filter(r => r.includes("list-type=2")).length, 2);
});

// Mutations: compare only set sizes; allow scan !== shown; skip suffix .read; omit holder metadata comparison;
// skip extra originals on `partial` in place of `scoped` in originalsCheck.
for (const defect of ["no-list", "holder-link", "holder-digest", "missing-read", "copy-digest", "copy-holder", "extra-key", "missing-key", "same-count-keys", "overlap", "duplicate-manifest", "duplicate-pages", "duplicate-missing", "unrecorded", "missing-404-list"] as const) {
  test(`Originals check names ${defect} evidence and fails without writes`, async t => {
    const missing = "597821/200/2-missing.jpg";
    const f = await recordFixture(t, "production", [firstKey, missing], [missing]);
    const list = f.lists.get("100")!;
    let named = "100/p001";
    if (defect === "no-list") f.lists.delete("100");
    if (defect === "holder-link") { list.scan = "holder_link"; list.pages = [{ page: 1, holder_url: f.pages[0].url, holder_sha256: f.copies[0].holder_sha256 }]; }
    if (defect === "holder-digest") list.pages[0].holder_sha256 = "0".repeat(64);
    if (defect === "missing-read") f.objects.delete(f.key("100") + ".read");
    if (defect === "copy-digest") f.objects.get(f.key("100") + ".small")!.hash = "0".repeat(64);
    if (defect === "copy-holder") f.objects.get(f.key("100") + ".read")!.holderHash = "0".repeat(64);
    // An extra key in a record outside the catalogue: a whole check must still report it.
    if (defect === "extra-key") { named = "597821/999/extra.jpg"; f.originals.set(named, jpeg); }
    if (defect === "same-count-keys") { named = "597821/100/extra.jpg"; f.originals.set(named, jpeg); }
    if (defect === "missing-key" || defect === "same-count-keys") { f.originals.delete(firstKey); if (defect === "missing-key") named = firstKey; }
    if (defect === "overlap") { named = firstKey; f.records(f.missingPath, [{ key: firstKey }]); }
    if (defect === "duplicate-manifest") { named = firstKey; f.records(f.manifestPath, [...f.manifest, f.manifest[0]]); }
    if (defect === "duplicate-pages") { named = firstKey; f.records(f.pagesPath, [...f.pages, f.pages[0]]); }
    if (defect === "duplicate-missing") { named = missing; f.records(f.missingPath, [{ key: missing }, { key: missing }]); }
    if (defect === "unrecorded") { named = missing; f.records(f.missingPath, []); }
    if (defect === "missing-404-list") { named = "200/p001"; f.lists.delete("200"); }
    f.publish();
    const result = await f.invoke(f.check);
    assert.equal(result.code, 1, result.stdout + result.stderr);
    assert.ok(result.stdout.split("\n").some(line => line.startsWith("fail ") && line.includes(named)), result.stdout + result.stderr);
    if (defect === "holder-link") assert.match(result.stdout, /^fail shown 100\/p001$/m);
    if (defect.startsWith("duplicate-")) assert.match(result.stdout, /fail .*duplicate/i);
    if (defect === "same-count-keys") assert.match(result.stdout, /fail .*597821\/100\/1-small.jpg/);
    assert.match(result.stdout, /^originals check: FAIL$/m);
    assert.equal(f.requests.some(r => /^(PUT|DELETE) /.test(r)), false);
    assert.equal(existsSync(f.env.FAKE_D1_CALLS!), false);
  });
}

// Mutations: replace `if (failures.size || partial)` with `if (failures.size)` in originalsCheck;
// replace `partial ? "PARTIAL" : "PASS"` with `"PASS"`; drop `options.env === "staging"` from originalsCheck's `scoped`.
test("Originals checks with only or staging remain partial even when every selected page passes", async t => {
  for (const environment of ["production", "staging"]) {
    const f = await recordFixture(t, environment, [firstKey, "597821/200/1-other.jpg"]);
    f.publish();
    if (environment === "production") f.objects.delete(f.key("200") + ".read");
    // Staging checks only the records in its pages, so an original of any other record is not reported.
    if (environment === "staging") f.originals.set("597821/999/extra.jpg", jpeg);
    const result = await f.invoke([...f.check, ...(environment === "production" ? ["--only", "100"] : [])]);
    assert.equal(result.code, 1); assert.match(result.stdout, /partial, not a deletion check/);
    assert.match(result.stdout, /^originals check: PARTIAL$/m); assert.doesNotMatch(result.stdout, /PASS|^fail /m);
    if (environment === "production") assert.equal(f.requests.some(r => r.includes("/scans/us-bluebook/200/")), false);
    assert.equal(f.requests.some(r => /^(PUT|DELETE) /.test(r)), false);
  }
});

// Mutation: replace `if (page.readFingerprint)` with `if (false)` in readyStatus.
test("Ready takes expected records from pages and requires each listed read copy", async t => {
  for (const environment of ["staging", "production"]) {
    const f = await recordFixture(t, environment, [firstKey]);
    readyDatabase(f, [...f.lists.values()]);
    const args = [...f.base, "--ready", "--pages", f.pagesPath];
    success(await f.invoke(args));
    for (const absent of [true, false]) {
      const copy = f.objects.get(f.key("100") + ".read")!;
      if (absent) f.objects.delete(f.key("100") + ".read");
      else f.objects.set(f.key("100") + ".read", { ...copy, hash: "0".repeat(64) });
      const result = await f.invoke(args);
      assert.equal(result.code, 1); assert.match(result.stdout, /^fail read 100\/p001$/m);
      f.objects.set(f.key("100") + ".read", { body: jpeg, hash: f.copies[0].read_sha256, contentType: "image/webp" });
    }
    f.records(f.pagesPath, [...f.pages, { key: "597821/200/1-absent.jpg", url: "https://catalog.archives.gov/absent", catalog_size: null }]);
    const missing = await f.invoke(args);
    assert.equal(missing.code, 1); assert.match(missing.stdout, /^fail missing-list 200$/m);
    f.records(f.pagesPath, [{ key: "597821/200/1-absent.jpg", url: "https://catalog.archives.gov/absent", catalog_size: null }]);
    assert.match((await f.invoke(args)).stdout, /^fail missing-row 100$/m);
    assert.equal(f.requests.some(r => /^(PUT|DELETE) /.test(r)), false);
  }
});
