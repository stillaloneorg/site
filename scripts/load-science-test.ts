import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { stringify } from "yaml";
import { fixture, jpeg, sha256 } from "./load-scans-fixtures.ts";

async function scienceFixture(t: TestContext) {
  const f = await fixture(t, "staging", "solar-images", "science");
  const bodies = [jpeg, Buffer.concat([jpeg, Buffer.from("comparison")])];
  const hashes = bodies.map(sha256);
  const folder = join(f.dir, "frames");
  mkdirSync(folder);
  for (const [index, hash] of hashes.entries()) writeFileSync(join(folder, hash), bodies[index]);
  const batchFile = join(f.dir, "first.yaml");
  writeFileSync(batchFile, stringify({ batch: "first", path: "signal", revision: "sample-1", settings: {},
    question: "What explains this candidate?", results: ["instrument"], tests: ["Compare frames"],
    source: { credit: "Sample holder", url: "https://example.org/source", rights: "Public domain", copy: true },
    parents: [{ ref: "day-1", status: "searched", units: 1, unit: "frames", domain: "Sample day" }],
    items: [{ id: "candidate-1", parent: "day-1", ref: "Candidate 1", date: "2026-01-01",
      frames: hashes.map((hash, index) => ({ sha256: hash, caption: "Frame " + index,
        role: index === 0 ? "marked" : "comparison" })), known_objects: [] }],
  }));
  const keys = hashes.map(hash => `/stillalone-scans-staging/science/solar-images/${hash}`);
  const run = (flags: string[] = [], environment = "staging") => f.invoke([
    "--env", environment, "--project", "solar-images", "--batch", batchFile, "--frames", folder, ...flags,
  ], {}, "load-science.ts");
  return { ...f, bodies, hashes, folder, batchFile, keys, run };
}

test("Science dry run lists frames, count and bytes without credentials or requests", async t => {
  const f = await scienceFixture(t);
  const before = readFileSync(f.batchFile, "utf8");
  const result = await f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.ok(result.stdout.includes(f.batchFile));
  for (const hash of f.hashes) assert.ok(result.stdout.includes(`science/solar-images/${hash}`));
  assert.match(result.stdout, new RegExp(`frames=2 bytes=${f.bodies.reduce((n, body) => n + body.length, 0)}`));
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(f.objects.size, 0);
  assert.equal(readFileSync(f.batchFile, "utf8"), before);
});

test("Science apply puts each frame with SHA-256 metadata and a conditional write", async t => {
  const f = await scienceFixture(t);
  const result = await f.run(["--apply"]);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /uploaded=2 skipped=0/);
  assert.deepEqual(f.requests.filter(request => request.startsWith("PUT ")), f.keys.map(key => "PUT " + key));
  assert.deepEqual(f.conditionals, ["*", "*"]);
  for (const [index, key] of f.keys.entries()) {
    assert.deepEqual(f.objects.get(key), { body: f.bodies[index], hash: f.hashes[index], contentType: "image/jpeg" });
  }
  assert.equal(readFileSync(f.marker, "utf8").trim(), "get stillalone/cloudflare-r2/staging/site");
});

test("Science refuses a mismatched later frame before any credential or put", async t => {
  const f = await scienceFixture(t);
  writeFileSync(join(f.folder, f.hashes[1]), "changed bytes");
  const result = await f.run(["--apply"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Frame bytes do not match SHA-256/);
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(f.objects.size, 0);
});

test("Science skips an existing object with the same fingerprint", async t => {
  const f = await scienceFixture(t);
  for (const [index, key] of f.keys.entries()) f.objects.set(key, {
    body: f.bodies[index], hash: f.hashes[index], contentType: "image/jpeg",
  });
  const before = structuredClone([...f.objects]);
  const result = await f.run(["--apply"]);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /uploaded=0 skipped=2/);
  assert.equal(f.requests.filter(request => request.startsWith("PUT ")).length, 0);
  assert.deepEqual(structuredClone([...f.objects]), before);
});

test("Science refuses an existing object with a different fingerprint", async t => {
  const f = await scienceFixture(t);
  f.objects.set(f.keys[0], { body: Buffer.from("old"), hash: sha256("old"), contentType: "image/jpeg" });
  const before = structuredClone([...f.objects]);
  const result = await f.run(["--apply"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /The saved frame differs. Nothing was replaced./);
  assert.equal(f.requests.filter(request => request.startsWith("PUT ")).length, 0);
  assert.deepEqual(structuredClone([...f.objects]), before);
});

test("Science refuses production before credentials or requests", async t => {
  const f = await scienceFixture(t);
  for (const flags of [[], ["--apply"]]) {
    const result = await f.run(flags, "production");
    assert.equal(result.code, 1);
    assert.equal(result.stderr, "Science frames are staging only: no production scan token exists before the launch rehearsal.\n");
  }
  assert.equal(existsSync(f.marker), false);
  assert.deepEqual(f.requests, []);
  assert.equal(f.objects.size, 0);
});
