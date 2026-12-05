import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { blueBookFixture, grayJp2, jpeg, originalsKey, productionToken, rgbJp2, sha256, token } from "./load-scans-fixtures.ts";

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
  success(await f.invoke());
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
  assert.deepEqual(f.originalRequests, keys.slice(0, 2).map(key => "GET /stillalone-bluebook-originals/" + key));
  assert.equal(f.recordText(), "");
  release(); success(await running);
  assert.equal(f.saved().length, 3);
  assert.deepEqual(new Set(f.saved().map(row => row.key)), new Set(keys));
});

// Mutation: skip the ceiling, check it after uploading, or omit the candidate bytes.
test("Projection admits encoded bytes before uploads and stops above the fixed ceiling", async t => {
  const { projectStorage, emptyTotals, makeCheckedCopies, STORAGE_CEILING } = await module();
  assert.equal(STORAGE_CEILING, 306 * 10 ** 9);
  const bytes = { full: 10, read: 5, page: 3, small: 2 };
  assert.deepEqual(projectStorage({ jpeg: 10, jp2: 0 }, { jpeg: 1, jp2: 0 }, emptyTotals(), { format: "jpeg", bytes }, 199),
    { bytes: 200, overCeiling: true });
  assert.equal(projectStorage({ jpeg: 10, jp2: 0 }, { jpeg: 1, jp2: 0 }, emptyTotals(), { format: "jpeg", bytes }, 200).overCeiling, false);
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
  const result = projectStorage({ jpeg: 10, jp2: 20 }, { jpeg: 1000, jp2: 2000 }, done);
  assert.equal(result.bytes, 142 / 2 * 10 + (0.996 + 0.560 + 0.183) * 2000 * 20);
  assert.equal(projectStorage({ jpeg: 10, jp2: 0 }, { jpeg: 1000, jp2: 0 }, emptyTotals()).bytes, (0.242 + 0.079 + 0.025) * 1000 * 10);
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
  await assert.rejects(safeFetch(async () => { throw new Error(originalsKey); }, "https://unused.invalid", {}),
    { message: "Scan service request failed" });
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
