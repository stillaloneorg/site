import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { parse, stringify } from "yaml";
import { validatePageList } from "../src/registry/validate.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = "ARX.0.0.197";
const listPath = `projects/br-an/${file}.yaml`;
const objectPrefix = `/stillalone-scans-staging/scans/br-an/${file}/p`;
const token = "invented-staging-token";
const jpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIs" +
  "IxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAIAAgBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL" +
  "/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJi" +
  "coKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ip" +
  "qrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/AG2fwe6f6N/47X//2Q==",
  "base64",
);

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

function fixturePdf() {
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets = [0];
  let length = parts[0].length;
  function object(body: string | Buffer) {
    offsets.push(length);
    const part = Buffer.concat([Buffer.from(`${offsets.length - 1} 0 obj\n`), Buffer.from(body), Buffer.from("\nendobj\n")]);
    parts.push(part);
    length += part.length;
  }
  function stream(dictionary: string, bytes: Buffer) {
    object(Buffer.concat([Buffer.from(`<< ${dictionary} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from("\nendstream")]));
  }
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>");
  for (const image of [6, 7]) {
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 8 8] /Contents 5 0 R /Resources << /XObject << /Im ${image} 0 R >> >> >>`);
  }
  stream("", Buffer.from("q 8 0 0 8 0 0 cm /Im Do Q"));
  const image = "/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8";
  stream(image + " /Filter /DCTDecode", jpeg);
  stream(image + " /Filter /FlateDecode", deflateSync(Buffer.alloc(64, 127)));
  const entries = offsets.slice(1).map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  parts.push(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return Buffer.concat(parts);
}

type Stored = { body: Buffer; hash: string; contentType: string };

async function fixture(t: TestContext) {
  const dir = mkdtempSync(join(root, ".load-scans-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const pdf = fixturePdf();
  const holder = { bytes: pdf };
  const objects = new Map<string, Stored>();
  const requests: string[] = [];
  const server = createServer(async (req, res) => {
    const path = req.url!;
    requests.push(`${req.method} ${path}`);
    if (req.method === "GET" && path === "/holder.pdf") {
      res.writeHead(200, { "Content-Type": "application/pdf" }).end(holder.bytes);
    } else if (req.method === "GET" && path === "/accounts/bce2723632624f142068cc982049c38c/tokens/verify" &&
        req.headers.authorization === `Bearer ${token}`) {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        success: true, result: { id: "invented-id", status: "active" },
      }));
    } else if (!path.startsWith(objectPrefix) || !req.headers.authorization?.startsWith("AWS4-HMAC-SHA256 ")) {
      res.writeHead(403).end();
    } else if (req.method === "HEAD") {
      const stored = objects.get(path);
      res.writeHead(stored ? 200 : 404, stored?.hash ? { "x-amz-meta-sha256": stored.hash } : {}).end();
    } else if (req.method === "PUT") {
      assert.equal(req.headers["if-none-match"], "*");
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      objects.set(path, { body: Buffer.concat(chunks), hash: String(req.headers["x-amz-meta-sha256"]),
        contentType: String(req.headers["content-type"]) });
      res.writeHead(200).end();
    } else {
      res.writeHead(405).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = endpoint + "/holder.pdf";
  const marker = join(dir, "cred-ran");
  // The staging SSH URL reads the local bare repository throughout the test.
  const ssh = join(dir, "fixture-ssh");
  writeFileSync(ssh, '#!/bin/sh\nexec git-upload-pack "$TMPDIR/index-staging.git"\n', { mode: 0o755 });
  const env = { ...process.env, GIT_SSH_COMMAND: undefined, GIT_SSH: ssh, GIT_SSH_VARIANT: "simple", TMPDIR: dir, npm_config_cache: join(dir, "npm-cache"), PATH: dir + ":" + process.env.PATH,
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", LOAD_SCANS_CLOUDFLARE_API: endpoint, LOAD_SCANS_R2_ENDPOINT: endpoint };
  writeFileSync(join(dir, "cred"), `#!/bin/sh\ntouch "$TMPDIR/cred-ran"\n[ "$*" = "get stillalone/cloudflare-r2/staging/site" ] || exit 1\necho ${token}\n`, { mode: 0o755 });
  const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-C", cwd, "-c", "user.name=Fixture",
    "-c", "user.email=fixture@example.invalid", ...args], { env, stdio: "pipe" });
  const seed = join(dir, "seed"), bare = join(dir, "index-staging.git"), checkout = join(dir, "checkout");
  git(dir, "init", "-b", "main", seed);
  git(seed, "commit", "--allow-empty", "-m", "Initial fixture");
  git(dir, "clone", "--bare", seed, bare);
  git(dir, "clone", bare, checkout);
  git(checkout, "remote", "set-url", "origin", "git@github.com:stillaloneorg/index-staging.git");
  git(checkout, "remote", "set-url", "--push", "origin", bare);
  function publishList() {
    git(checkout, "add", listPath);
    git(checkout, "commit", "-m", "Record fixture page list");
    git(checkout, "push", "origin", "main");
  }
  function run(environment = "staging") {
    return new Promise<{ code: number | string; stdout: string; stderr: string }>((resolve, reject) => {
      execFile("npm", ["run", "--silent", "load-scans", "--", "--env", environment, "--project", "br-an",
        "--file", file, "--url", url, "--index", checkout], { cwd: root, env }, (error, stdout, stderr) => {
        if (error && typeof error.code !== "number") return reject(error);
        resolve({ code: error?.code ?? 0, stdout, stderr });
      });
    });
  }
  return { run, objects, requests, pdf, url, holder, marker, dir, list: join(checkout, listPath), publishList };
}

test("The production bucket stays empty during the slice", async t => {
  const f = await fixture(t);
  const result = await f.run("production");
  assert.equal(result.code, 1);
  assert.equal(result.stderr, "No production scan token exists before the launch rehearsal.\n");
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

test("A scan altered at the holder stops the run", async t => {
  const f = await fixture(t);
  const original = stringify({ file, holder_url: f.url, file_sha256: sha256(f.pdf), page_count: 2,
    scan: "shown", text: "publish", pages: [{ page: 1, sha256: sha256(jpeg) }, { page: 2, scan: "holder_link" }] });
  mkdirSync(dirname(f.list), { recursive: true });
  writeFileSync(f.list, original);
  f.publishList();
  f.holder.bytes = Buffer.concat([f.pdf, Buffer.from("\n% altered\n")]);
  const result = await f.run();
  assert.equal(result.code, 1);
  assert.equal(result.stderr.trim(), `holder file changed: list ${sha256(f.pdf)}, downloaded ${sha256(f.holder.bytes)}`);
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
  assert.equal(readFileSync(f.list, "utf8"), original);
});

test("A holder-link page does not count as a skipped upload", async t => {
  const f = await fixture(t);
  mkdirSync(dirname(f.list), { recursive: true });
  writeFileSync(f.list, stringify({ file, holder_url: f.url, file_sha256: sha256(f.pdf), page_count: 2,
    scan: "holder_link", text: "publish", pages: [{ page: 1, scan: "shown", sha256: sha256(jpeg) }, { page: 2 }] }));
  f.publishList();
  const result = await f.run();
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /pages=2 .*uploaded=1 skipped=0/);
  assert.equal(f.objects.size, 3);
  assert.equal(f.requests.some(r => r.includes(objectPrefix + "002")), false);
  const list = parse(readFileSync(f.list, "utf8"));
  assert.deepEqual(list.pages[1], { page: 2 });
  assert.match(result.stdout, /copies=2 copy_bytes=\d+/);
});

test("A reload uploads nothing", async t => {
  const f = await fixture(t);
  const first = await f.run();
  assert.equal(first.code, 0, first.stderr);
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 6);
  const yaml = readFileSync(f.list, "utf8");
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
      page_sha256: f.objects.get(objectPrefix + "00" + (index + 1) + ".page")!.hash,
      small_sha256: f.objects.get(objectPrefix + "00" + (index + 1) + ".small")!.hash });
  }
  f.publishList();
  f.requests.length = 0;
  const second = await f.run();
  assert.equal(second.code, 0, second.stderr);
  assert.match(second.stdout, /uploaded=0 skipped=2/);
  assert.equal(f.requests.filter(r => r.startsWith("PUT ")).length, 0);
  assert.equal(f.requests.filter(r => r.startsWith("HEAD ")).length, 6);
  assert.match(second.stdout, /copies=0 copy_bytes=0/);
  assert.equal(f.requests.filter(r => r === "GET /holder.pdf").length, 1);
  assert.equal(readFileSync(f.list, "utf8"), yaml);
});

test("A stored scan with another fingerprint is never overwritten", async t => {
  const f = await fixture(t);
  const key = objectPrefix + "001";
  const stored = { body: Buffer.from("old"), hash: sha256(Buffer.from("old")), contentType: "image/jpeg" };
  f.objects.set(key, stored);
  const result = await f.run();
  assert.equal(result.code, 1);
  assert.match(result.stderr, /page 1\b/);
  assert.ok(result.stderr.includes(stored.hash));
  assert.ok(result.stderr.includes(sha256(jpeg)));
  assert.ok(!f.requests.includes("PUT " + key));
  assert.deepEqual(f.objects.get(key), stored);
  assert.equal(existsSync(f.list), false);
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
  const list = validatePageList(listPath, readFileSync(f.list, "utf8"), null, true,
    { repository: "stillaloneorg/index-staging" });
  assert.ok(list.ok, JSON.stringify(list));
  assert.equal(f.objects.size, 6);
  let bytes = 0;
  for (const entry of list.value.pages) {
    const key = objectPrefix + String(entry.page).padStart(3, "0");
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
});

test("Existing display copies supply their stored digests without rendering", async t => {
  const f = await fixture(t);
  for (const page of [1, 2]) {
    for (const size of ["page", "small"]) {
      const body = Buffer.concat([jpeg, Buffer.from(`stored ${page} ${size}`)]);
      f.objects.set(objectPrefix + String(page).padStart(3, "0") + "." + size,
        { body, hash: sha256(body), contentType: "image/jpeg" });
    }
  }
  // Any attempt to render a stored copy fails, including on the first list creation.
  writeFileSync(join(f.dir, "pdftoppm"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const first = await f.run();
  assert.equal(first.code, 0, first.stderr);
  const yaml = readFileSync(f.list, "utf8");
  const list = parse(yaml);
  for (const entry of list.pages) {
    const key = objectPrefix + String(entry.page).padStart(3, "0");
    assert.equal(entry.page_sha256, f.objects.get(key + ".page")!.hash);
    assert.equal(entry.small_sha256, f.objects.get(key + ".small")!.hash);
  }
  assert.equal(f.requests.filter(r => r.startsWith("PUT ") && /\.(page|small)$/.test(r)).length, 0);
  f.publishList();
  f.requests.length = 0;
  const reload = await f.run();
  assert.equal(reload.code, 0, reload.stderr);
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
  assert.equal(readFileSync(f.list, "utf8"), yaml);
});

test("A stored display copy differing from the list stops before uploads or a list write", async t => {
  for (const size of ["page", "small"]) {
    const f = await fixture(t);
    const first = await f.run();
    assert.equal(first.code, 0, first.stderr);
    const yaml = readFileSync(f.list, "utf8");
    const expected = parse(yaml).pages[0][size + "_sha256"];
    f.publishList();
    const key = objectPrefix + "001." + size;
    const changed = { body: jpeg, hash: sha256(jpeg), contentType: "image/jpeg" };
    f.objects.set(key, changed);
    f.requests.length = 0;
    const result = await f.run();
    assert.equal(result.code, 1);
    assert.equal(result.stderr.trim(), `page 1: stored ${size} copy ${changed.hash}, list ${expected}`);
    assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
    assert.deepEqual(f.objects.get(key), changed);
    assert.equal(readFileSync(f.list, "utf8"), yaml);
  }
});

test("A stored display copy without sha256 metadata stops without writing a list", async t => {
  for (const size of ["page", "small"]) {
    const f = await fixture(t);
    f.objects.set(objectPrefix + "001." + size, { body: jpeg, hash: "", contentType: "image/jpeg" });
    const result = await f.run();
    assert.equal(result.code, 1);
    assert.equal(result.stderr.trim(), `page 1: stored ${size} copy has no sha256 metadata`);
    assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
    assert.equal(existsSync(f.list), false);
  }
});
