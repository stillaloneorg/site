import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { parse, stringify } from "yaml";
import { effectivePage, type PageList } from "../src/registry/validate.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const file = "ARX.0.0.197";
export const listPath = `projects/br-an/${file}.yaml`;
export const objectPrefix = `/stillalone-scans-staging/scans/br-an/${file}/p`;
export const token = "invented-staging-token";
export const productionToken = "invented-production-token";
export const originalsKey = "invented-originals-id:invented-originals-secret";
export const jpeg = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIs" +
  "IxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAIAAgBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL" +
  "/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJi" +
  "coKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ip" +
  "qrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/AG2fwe6f6N/47X//2Q==",
  "base64",
);
export function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

// Each numbered gray image is different; matching numbers extract byte-identically.
export function fixturePdf(images: (number | "jpeg")[] = ["jpeg", 127], drawing = "") {
  const objects: (string | Buffer)[] = ["<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${images.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${images.length} >>`];
  const font = 3 + images.length * 3;
  for (const [i, image] of images.entries()) {
    const page = 3 + i * 3;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 8 8] /Contents ${page + 1} 0 R /Resources << /XObject << /Im ${page + 2} 0 R >> /Font << /F1 ${font} 0 R >> >> >>`);
    objects.push(stream("", Buffer.from("q 8 0 0 8 0 0 cm /Im Do Q\n" + drawing)));
    const dictionary = "/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8";
    objects.push(stream(dictionary + (image === "jpeg" ? " /Filter /DCTDecode" : " /Filter /FlateDecode"),
      image === "jpeg" ? jpeg : deflateSync(Buffer.alloc(64, image))));
  }
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  return pdfFile(objects);
}
function stream(dictionary: string, bytes: Buffer) {
  return Buffer.concat([Buffer.from(`<< ${dictionary} /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from("\nendstream")]);
}
function pdfFile(objects: (string | Buffer)[]) {
  const parts = [Buffer.from("%PDF-1.4\n")], offsets: number[] = [];
  let length = parts[0].length;
  for (const [i, body] of objects.entries()) {
    offsets.push(length);
    const part = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(body), Buffer.from("\nendobj\n")]);
    parts.push(part);
    length += part.length;
  }
  const entries = offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  parts.push(Buffer.from(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return Buffer.concat(parts);
}
// A white 1×1 inline image stretched by the matrix, as on Forsvaret's pages.
export const white = (matrix: string) => `q ${matrix} cm BI /CS /G /W 1 /H 1 /BPC 8 ID \xff EI Q `;
// One page of `box` points with an all-white stencil /M of `mask` pixels (CCITT G4: one 1 bit per row, then the end of block),
// (and a `crop` box from the origin, or with four numbers its corners, if given), or a Flate one, or damaged CCITT bytes (white samples paint nothing; `ink` inverts them), and the JPEG fixture as /J. `content` places them; it is written as Latin-1 for the inline image byte.
export function stencilPdf(content: string, { box = [144, 288], rotate = 0, mask = [16, 8] as readonly number[], flate = false, damaged = false, ink = false, crop = undefined as number[] | undefined } = {}) {
  const [width, height] = mask;
  const bits = "1".repeat(height) + "000000000001".repeat(2), g4 = Buffer.alloc(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i] === "1") g4[i >> 3] |= 128 >> (i & 7);
  const encoded = flate ? ` /Filter /FlateDecode` : ` /Filter /CCITTFaxDecode /DecodeParms << /K -1 /Columns ${width} /Rows ${height} >>`;
  return pdfFile(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${box.join(" ")}]${crop ? ` /CropBox [${(crop.length === 4 ? crop : [0, 0, ...crop]).join(" ")}]` : ""} /Rotate ${rotate} /Contents 4 0 R /Resources << /XObject << /M 5 0 R /J 6 0 R >> >> >>`,
    stream("", Buffer.from(content, "latin1")),
    stream(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ImageMask true /BitsPerComponent 1${ink ? " /Decode [1 0]" : ""}${encoded}`,
      flate ? deflateSync(Buffer.alloc(Math.ceil(width / 8) * height, 255)) : damaged ? Buffer.alloc(g4.length, 0x0f) : g4),
    stream("/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /DCTDecode", jpeg)]);
}

// An inline stencil of `width` x `height` samples, all painting the fill colour, placed by the matrix.
export const inlineMask = (width: number, height: number, matrix: string) =>
  `q ${matrix} cm BI /IM true /W ${width} /H ${height} /BPC 1 ID ${"\x00".repeat(Math.ceil(width / 8) * height)} EI Q `;
// The JBIG2 stream is a page information segment and an all-white MMR generic region, the stencil's G4 rows.
function jbig2() {
  const segment = (number: number, type: number, data: Buffer) => {
    const header = Buffer.alloc(11);
    header.writeUInt32BE(number, 0); header[4] = type; header[6] = 1; header.writeUInt32BE(data.length, 7);
    return Buffer.concat([header, data]);
  };
  const page = Buffer.alloc(19), region = Buffer.alloc(18);
  for (const info of [page, region]) { info.writeUInt32BE(16, 0); info.writeUInt32BE(8, 4); }
  region[17] = 1;
  const bits = "1".repeat(8) + "000000000001".repeat(2), g4 = Buffer.alloc(Math.ceil(bits.length / 8));
  for (let i = 0; i < bits.length; i++) if (bits[i] === "1") g4[i >> 3] |= 128 >> (i & 7);
  return Buffer.concat([segment(0, 48, page), segment(1, 39, Buffer.concat([region, g4]))]);
}
export const tiny = "0 g " + inlineMask(1, 1, "40 0 0 10 20 30") + inlineMask(4, 4, "40 0 0 40 60 120");
// A 144 x 288 pt page. `extra` paints over the page, for example FAA's and DIA's tiny inline stencils.
export function renderPdf(kind: "multiple" | "jpx" | "jbig2" | "none" | "tiny" | "stencil" | "smask-image" | "smask-jpeg", extra = "") {
  if (kind === "stencil") return renderPdf("multiple", inlineMask(17, 1, "40 0 0 10 20 30") + extra);
  if (kind === "smask-image" || kind === "smask-jpeg") {
    const image = "/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8";
    return pdfFile(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 144 288] /Contents 4 0 R /Resources << /XObject << /X 5 0 R >> >> >>",
      stream("", Buffer.from("q 144 0 0 288 0 0 cm /X Do Q " + extra, "latin1")),
      stream(image + " /SMask 6 0 R", Buffer.alloc(64)),
      kind === "smask-jpeg" ? stream(image + " /Filter /DCTDecode", jpeg) : stream(image, Buffer.alloc(64).fill(255, 32))]);
  }
  if (kind === "tiny") return stencilPdf("q 144 0 0 288 0 0 cm /J Do Q " + tiny + extra);
  if (kind === "multiple") return stencilPdf("q 144 0 0 288 0 0 cm /J Do Q " + white("72 0 0 72 36 108") + extra);
  if (kind === "none") return stencilPdf("0 g 10 10 50 50 re f 2 w 0 0 m 144 288 l S " + extra);
  const image = kind === "jpx" ? stream("/Type /XObject /Subtype /Image /Width 16 /Height 12 /Filter /JPXDecode", grayJp2)
    : stream("/Type /XObject /Subtype /Image /Width 16 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /JBIG2Decode", jbig2());
  return pdfFile(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 144 288] /Contents 4 0 R /Resources << /XObject << /X 5 0 R >> >> >>",
    stream("", Buffer.from("q 144 0 0 288 0 0 cm /X Do Q " + extra, "latin1")), image]);
}

export type Stored = { body: Buffer; hash: string; contentType: string; holderHash?: string };
export type Row = { file: string; url?: string; source?: string; pages?: number | string; held?: string; checked?: string; linked?: string };
export const header = "file\turl\tsource\tpages\theld\tchecked";
export type Result = { code: number; stdout: string; stderr: string };

export async function storageFixture(t: TestContext, environment = "staging", objectDirectory = "scans") {
  const holder = { bytes: fixturePdf() };
  const objects = new Map<string, Stored>();
  const originals = new Map<string, Buffer>();
  const originalRequests: string[] = [];
  const listing = { pageSize: 2, endWithoutTruncated: false };
  const probes = { staging: 403, production: 200 };
  const wrongEtags = new Set<string>();
  const holds = new Map<string, () => Promise<void>>();
  const requests: string[] = [];
  const conditionals: string[] = [];
  const races = new Set<string>();
  const failures = new Set<string>();
  // A path in flaky answers 503 once, then as usual.
  const flaky = new Set<string>();
  const verification = { status: "active" };
  const server = createServer(async (req, res) => {
    const path = req.url!;
    requests.push(`${req.method} ${path}`);
    // A held HEAD stays in flight, so a test can count how many the loader sends at once.
    if (req.method === "HEAD") await holds.get(path)?.();
    if (req.method === "GET" && path === "/holder.pdf") {
      res.writeHead(200, { "Content-Type": "application/pdf" }).end(holder.bytes);
    } else if (req.method === "GET" && path === "/accounts/bce2723632624f142068cc982049c38c/tokens/verify" &&
        [token, productionToken].some(value => req.headers.authorization === `Bearer ${value}`)) {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        success: true, result: { id: "invented-id", status: verification.status },
      }));
    } else if (req.method === "GET" && path.startsWith("/stillalone-bluebook-originals?")) {
      originalRequests.push(`${req.method} ${path}`);
      const query = new URL(path, "http://fixture.invalid").searchParams;
      const token = query.get("continuation-token");
      if (token !== null && !/^\d+&next$/.test(token)) { res.writeHead(400).end(); return; }
      const keys = [...originals.keys()], offset = Number(token?.split("&")[0] ?? 0);
      const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const next = offset + listing.pageSize < keys.length ? `${offset + listing.pageSize}&next` : null;
      res.writeHead(200, { "Content-Type": "application/xml" }).end(`<ListBucketResult>${next === null && listing.endWithoutTruncated ? "" : `<IsTruncated>${next !== null}</IsTruncated>`}${keys.slice(offset, offset + listing.pageSize).map(key => `<Contents><Key>${escape(key)}</Key></Contents>`).join("")}${next ? `<NextContinuationToken>${escape(next)}</NextContinuationToken>` : ""}</ListBucketResult>`);
    } else if (path.startsWith("/stillalone-bluebook-originals/")) {
      originalRequests.push(`${req.method} ${path}`);
      const body = originals.get(decodeURIComponent(path.slice("/stillalone-bluebook-originals/".length)));
      await holds.get(path)?.();
      res.writeHead(req.method !== "GET" ? 405 : body ? 200 : 404).end(req.method === "GET" ? body : undefined);
    } else if (req.method === "HEAD" && ["/stillalone-scans-staging", "/stillalone-scans-production"].includes(path)) {
      res.writeHead(probes[path.endsWith("staging") ? "staging" : "production"]).end();
    } else if (!path.startsWith(`/stillalone-scans-${environment}/${objectDirectory}/`) || !req.headers.authorization?.startsWith("AWS4-HMAC-SHA256 ")) {
      res.writeHead(403).end();
    } else if (failures.has(path) || flaky.delete(path)) {
      res.writeHead(503).end();
    } else if (req.method === "HEAD") {
      const stored = objects.get(path);
      res.writeHead(stored ? 200 : 404, stored ? { "x-amz-meta-sha256": stored.hash, ...(stored.holderHash ? { "x-amz-meta-holder_sha256": stored.holderHash } : {}) } : {}).end();
    } else if (req.method === "PUT") {
      conditionals.push(String(req.headers["if-none-match"]));
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = Buffer.concat(chunks);
      if (path.includes("/scans/us-bluebook/") && req.headers["x-amz-content-sha256"] !== sha256(body)) { res.writeHead(400).end(); return; }
      if (objects.has(path) && req.headers["if-none-match"] === "*") { res.writeHead(412).end(); return; }
      objects.set(path, { body, hash: String(req.headers["x-amz-meta-sha256"]), contentType: String(req.headers["content-type"]),
        ...(req.headers["x-amz-meta-holder_sha256"] ? { holderHash: String(req.headers["x-amz-meta-holder_sha256"]) } : {}) });
      await holds.get(path)?.();
      res.writeHead(races.delete(path) ? 412 : 200, { ETag: '"' + (wrongEtags.has(path) ? "wrong" : createHash("md5").update(body).digest("hex")) + '"' }).end();
    } else {
      res.writeHead(405).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); }));
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { endpoint, holder, originals, originalRequests, listing, probes, wrongEtags, holds, objects, requests, conditionals, races, failures, flaky, verification };
}

export async function fixture(t: TestContext, environment = "staging", project = "br-an", objectDirectory = "scans") {
  const dir = mkdtempSync(join(root, ".load-scans-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const pdf = fixturePdf();
  const storage = await storageFixture(t, environment, objectDirectory);
  const { endpoint, holder, objects, requests, conditionals, races, failures } = storage;
  const url = endpoint + "/holder.pdf";
  const marker = join(dir, "cred-ran");
  const ssh = join(dir, "fixture-ssh");
  writeFileSync(ssh, '#!/bin/sh\ncase "$*" in *git-receive-pack*) exec git-receive-pack "$TMPDIR/index.git";; *) exec git-upload-pack "$TMPDIR/index.git";; esac\n', { mode: 0o755 });
  const global = join(dir, "gitconfig");
  // Keep origin and its inherited push URL named for the real target. Git alone
  // redirects pushes locally; never set remote.origin.pushurl to a filesystem path.
  const repository = environment === "production" ? "index" : "index-staging";
  writeFileSync(global, `[url "${join(dir, "index.git")}"]\n\tpushInsteadOf = git@github.com:stillaloneorg/${repository}.git\n`);
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_SSH_COMMAND: undefined, GIT_SSH: ssh, GIT_SSH_VARIANT: "simple",
    GIT_CONFIG_COUNT: "0", GIT_CONFIG_SYSTEM: global, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: global,
    GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined, GIT_OBJECT_DIRECTORY: undefined,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: undefined, TMPDIR: dir, HOME: dir, XDG_CONFIG_HOME: dir,
    npm_config_cache: join(dir, "npm-cache"), PATH: dir + ":" + process.env.PATH,
    LOAD_SCANS_CLOUDFLARE_API: endpoint, LOAD_SCANS_R2_ENDPOINT: endpoint,
    LOAD_SCANS_WRANGLER: join(root, "scripts/fake-wrangler.mjs"), FAKE_D1: join(dir, "ready.sqlite"),
    FAKE_D1_CALLS: join(dir, "wrangler-calls") };
  fakeCredentials(dir);
  const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-C", cwd, "-c", "user.name=Fixture",
    "-c", "user.email=fixture@example.invalid", "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", ...args], { env, stdio: "pipe" }).toString().trim();
  const seed = join(dir, "seed"), bare = join(dir, "index.git"), checkout = join(dir, "checkout");
  git(dir, "init", "-b", "main", seed);
  git(seed, "commit", "--allow-empty", "-m", "Initial fixture");
  git(dir, "clone", "--bare", seed, bare);
  git(dir, "clone", bare, checkout);
  git(checkout, "remote", "set-url", "origin", `git@github.com:stillaloneorg/${repository}.git`);
  function commit() {
    git(checkout, "add", ".");
    git(checkout, "commit", "-m", "Record invented fixture");
    git(checkout, "push", "origin", "main");
    return git(checkout, "rev-parse", "HEAD");
  }
  function write(relative: string, bytes: Buffer | string) {
    const path = join(checkout, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
    return path;
  }
  function source(name: string, bytes = pdf) {
    const path = join(dir, name);
    writeFileSync(path, bytes);
    return path;
  }
  function inventory(rows: Row[], path = join(dir, "inventory.tsv")) {
    // The seventh column, linked, is written only when a row sets it, so every other test keeps a six-column file.
    const seven = rows.some(row => row.linked !== undefined);
    writeFileSync(path, header + (seven ? "\tlinked" : "") + "\n" + rows.map(row => [row.file, row.url ?? "https://holder.invalid/file", row.source ?? "",
      row.pages ?? "", row.held ?? "", row.checked ?? "", ...seven ? [row.linked ?? ""] : []].join("\t")).join("\n") + "\n");
    return path;
  }
  async function invoke(args: string[], overrides: NodeJS.ProcessEnv = {}, script = "load-scans.ts"): Promise<Result> {
    return new Promise((resolve, reject) => {
      execFile(process.execPath, [join(root, "scripts", script), ...args],
        { cwd: root, env: { ...env, ...overrides }, timeout: 15000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
          if (error && typeof error.code !== "number") return reject(error);
          resolve({ code: typeof error?.code === "number" ? error.code : 0, stdout, stderr });
        });
    });
  }
  const base = ["--env", environment, "--project", project, "--index", checkout];
  const batch = (rows: Row[], flags: string[] = [], overrides: NodeJS.ProcessEnv = {}) => invoke([...base, "--inventory", inventory(rows), ...flags], overrides);
  const run = (target = environment) => invoke(["--env", target, "--project", project, "--file", file, "--url", url, "--index", checkout, "--apply"]);
  const path = (name = file) => `projects/${project}/${name}.yaml`;
  const key = (name = file, page = 1) => `/stillalone-scans-${environment}/scans/${project}/${encodeURIComponent(name)}/p${String(page).padStart(3, "0")}`;
  function list(name = file): PageList { return parse(readFileSync(join(checkout, path(name)), "utf8")); }
  function cleanDryRun(before: string) {
    assert.equal(existsSync(marker), false, "dry run must not invoke cred");
    assert.deepEqual(requests.filter(r => r !== "GET /holder.pdf"), [], "dry run must not call API or bucket");
    assert.equal(git(checkout, "status", "--porcelain"), before);
    assert.deepEqual(readdirSync(dir).filter(n => n.startsWith("load-scans-")), [], "temporary extraction folders must be removed");
  }
  return { ...storage, dir, env, git, checkout, bare, base, project, environment, run, invoke, batch, write, source, inventory, commit,
    path, key, list, cleanDryRun, conditionals, races, failures, objects, requests, pdf, url, holder, marker,
    listFile: join(checkout, path()), publishList: commit };
}
export type Fixture = Awaited<ReturnType<typeof fixture>>;

export function pageList(name: string, scan: PageList["scan"] = "holder_link", count = 1): PageList {
  return { file: name, holder_url: "https://holder.invalid/file", file_sha256: scan === "shown" ? sha256(jpeg) : null,
    page_count: count, scan, text: "publish", pages: Array.from({ length: count }, (_, i) =>
      ({ page: i + 1, ...(scan === "shown" ? { sha256: sha256(jpeg) } : {}) })) };
}

// The DB mirrors real Git blobs and the registry's actual event payload, never canned query answers.
export function readyDatabase(f: Fixture, lists: PageList[] = [pageList("roll")], state = "approved") {
  const project = { id: f.project, kind: "collection", state, title: "Invented collection", holder: "Invented holder",
    language: "en", translation: false, unit: "page", gate: { criteria: [], thresholds: {} }, test_set: { sha256: null, size: 0 } };
  f.write(`projects/${f.project}.yaml`, stringify(project));
  for (const list of lists) f.write(f.path(list.file), stringify(list));
  const head = f.commit();
  const database = new DatabaseSync(f.env.FAKE_D1!);
  try {
    for (const name of readdirSync(join(root, "migrations")).filter(n => n.endsWith(".sql")).sort()) {
      database.exec(readFileSync(join(root, "migrations", name), "utf8"));
    }
    database.prepare('INSERT INTO projects (id,kind,state,data,"commit",changed_at) VALUES (?, ?, ?, ?, ?, 100)')
      .run(f.project, "collection", state, JSON.stringify(project), head);
    database.prepare('UPDATE registry_cursor SET "commit" = ?, synced_at = 100 WHERE id = 1').run(head);
    for (const path of [`projects/${f.project}.yaml`, ...lists.map(l => f.path(l.file))]) {
      database.prepare('INSERT INTO registry_files (path,blob,"commit") VALUES (?, ?, ?)').run(path, f.git(f.checkout, "rev-parse", `${head}:${path}`), head);
    }
    for (const list of lists) {
      const id = `${f.project}/${list.file}`;
      database.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, 100, 101)").run(id, f.project);
      for (const entry of list.pages) {
        const use = effectivePage(list, entry);
        database.prepare(`INSERT INTO units (id,collection,document,file,holder_page,scan_sha256,scan_use,text_use,holder_url,state,opened_at,changed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_started', 100, 100)`).run(`${id}/p${String(entry.page).padStart(3, "0")}`,
          f.project, `${id}/d001`, id, entry.page, entry.sha256 ?? null, use.scan, use.text, use.scan === "holder_link" ? list.holder_url : null);
        if (use.scan === "shown") f.objects.set(f.key(list.file, entry.page), { body: jpeg, hash: entry.sha256!, contentType: "image/jpeg" });
      }
    }
    database.prepare("INSERT INTO events (at,kind,action,collection,ref,idem_key,detail) VALUES (100,'registry',?,?,?,'state',?)")
      .run(state, f.project, head, JSON.stringify({ from: "draft", to: state, merger: "fredestante" }));
    // A newer refusal and another project's newer state event must not hide our state change.
    database.prepare("INSERT INTO events (at,kind,action,collection,ref,idem_key,detail) VALUES (101,'registry','refused',?,?,'refused',?)")
      .run(f.project, head, JSON.stringify({ path: f.path("refused"), reason: "invalid" }));
    // A refusal a later recheck accepted is history, and --ready must not print it.
    database.prepare("INSERT INTO events (at,kind,action,collection,ref,idem_key,detail) VALUES (101,'registry','refused',?,?,'cleared-refused',?)")
      .run(f.project, head, JSON.stringify({ path: f.path("cleared"), reason: "not_approver" }));
    database.prepare("INSERT INTO events (at,kind,action,collection,ref,idem_key,detail) VALUES (101,'registry','accepted',?,?,'cleared-accepted',?)")
      .run(f.project, head, JSON.stringify({ path: f.path("cleared"), reason: "recheck" }));
    database.prepare("INSERT INTO events (at,kind,action,collection,ref,idem_key,detail) VALUES (102,'registry','open','other-project',?,'other',?)")
      .run(head, JSON.stringify({ from: "approved", to: "open" }));
  } finally { database.close(); }
  return head;
}
// Each held HEAD of page i waits (20 - i) × 5 ms, so later pages answer first.
export function holdHeads(f: { holds: Map<string, () => Promise<void>> }, paths: string[][]) {
  const count = { now: 0, most: 0 };
  paths.forEach((page, i) => { for (const path of page) f.holds.set(path, async () => {
    count.most = Math.max(count.most, ++count.now);
    await delay((paths.length - i) * 5);
    count.now--;
  }); });
  return count;
}

export function editDatabase(f: Fixture, sql: string) {
  const database = new DatabaseSync(f.env.FAKE_D1!);
  try { database.exec(sql); } finally { database.close(); }
}
function tree(f: Fixture, folder = f.checkout, prefix = ""): [string, string][] {
  return readdirSync(folder, { withFileTypes: true }).filter(e => e.name !== ".git").flatMap(e => {
    const relative = prefix + e.name;
    return e.isDirectory() ? tree(f, join(folder, e.name), relative + "/") : [[relative, readFileSync(join(folder, e.name)).toString("hex")]];
  });
}
export async function ready(f: Fixture, inventory?: string) {
  const before = { db: readFileSync(f.env.FAKE_D1!), objects: structuredClone([...f.objects]), tree: tree(f), head: f.git(f.checkout, "rev-parse", "HEAD"), status: f.git(f.checkout, "status", "--porcelain") };
  const result = await f.invoke([...f.base, "--ready", ...(inventory ? ["--inventory", inventory] : [])]);
  assert.deepEqual(readFileSync(f.env.FAKE_D1!), before.db, "--ready changed SQLite bytes");
  assert.deepEqual(structuredClone([...f.objects]), before.objects, "--ready changed bucket objects");
  assert.deepEqual(tree(f), before.tree, "--ready changed checkout bytes");
  assert.equal(f.git(f.checkout, "rev-parse", "HEAD"), before.head, "--ready moved checkout HEAD");
  assert.equal(f.git(f.checkout, "status", "--porcelain"), before.status);
  assert.equal(f.requests.some(r => r.startsWith("PUT ")), false);
  if (!inventory || !/^state approved$/m.test(result.stdout)) assert.deepEqual(f.requests, [], "status must make no bucket/API request");
  if (existsSync(f.env.FAKE_D1_CALLS!)) {
    for (const line of readFileSync(f.env.FAKE_D1_CALLS!, "utf8").trim().split("\n")) {
      const args = JSON.parse(line);
      assert.deepEqual(args.slice(0, 8), ["d1", "execute", `stillalone-${f.environment}`, "--env", f.environment, "--remote", "--json", "--command"]);
      assert.equal(args.length, 9);
    }
  }
  return result;
}

// Generated once with opj_compress -n 3 from 16 x 12 PGM/PPM gradients (lossless).
export const grayJp2 = Buffer.from("AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAADAAAABAAAQcHAAAAAAAPY29scgEAAAAAABEAAACyanAyY/9P/1EAKQAAAAAAEAAAAAwAAAAAAAAAAAAAABAAAAAMAAAAAAAAAAAAAQcBAf9SAAwAAAABAAIEBAAB/1wACkBASEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAAOgAB/5PfgGgGpdNhWHGOflsXLEVSwfOEgPhDABv1/38MvX/A+QLAOhg2nSV+P0CNv//Z", "base64");
export const rgbJp2 = Buffer.from("AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAADAAAABAAAwcHAAAAAAAPY29scgEAAAAAABAAAADIanAyY/9P/1EALwAAAAAAEAAAAAwAAAAAAAAAAAAAABAAAAAMAAAAAAAAAAAAAwcBAQcBAQcBAf9SAAwAAAABAQIEBAAB/1wACkBASEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAAASgAB/5PPtDQI4ia4Cc0OfBRpCyqnwfIDAjSGwfIDCOyawfOEgPhDABv1/38MvX+AgMD5AsA6GDadJX4/QI2/gID/2Q==", "base64");

function fakeCredentials(dir: string) {
  writeFileSync(join(dir, "cred"), `#!/bin/sh
printf '%s\\n' "$*" >> "$HOME/cred-ran"
case "$*" in
'get stillalone/cloudflare-r2/staging/site') echo ${token};;
'get stillalone/cloudflare-r2/prod/site'|'get stillalone/cloudflare-r2/production/site') echo ${productionToken};;
'get stillalone/cloudflare-r2/prod/bluebook-originals') echo ${originalsKey};;
*) exit 1;; esac
`, { mode: 0o755 });
}

export async function blueBookFixture(t: TestContext, environment = "staging") {
  const dir = mkdtempSync(join(root, ".blue-book-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const storage = await storageFixture(t, environment);
  fakeCredentials(dir);
  const env = { ...process.env, HOME: dir, TMPDIR: dir, PATH: dir + ":" + process.env.PATH,
    LOAD_SCANS_CLOUDFLARE_API: storage.endpoint, LOAD_SCANS_R2_ENDPOINT: storage.endpoint };
  const pagesPath = join(dir, "pages.jsonl"), manifestPath = join(dir, "manifest.jsonl");
  const recordPath = join(dir, "bluebook-copies", environment, "copies.jsonl");
  function records(path: string, rows: object[]) { writeFileSync(path, rows.map(row => JSON.stringify(row) + "\n").join("")); return path; }
  function inputs(images: { key: string; body: Buffer }[] = [{ key: "597821/100/1-small.jpg", body: jpeg }]) {
    records(pagesPath, images.map(({ key }) => ({ key, url: "https://holder.invalid/" + key, catalog_size: null })));
    records(manifestPath, images.map(({ key, body }) => ({ key, sha256: sha256(body), size: body.length,
      url: "https://holder.invalid/" + key, fetched_at: "2026-12-04T14:42:03Z" })));
    storage.originals.clear();
    for (const image of images) storage.originals.set(image.key, image.body);
  }
  inputs();
  const args = ["--copies", "--apply", "--env", environment, "--project", "us-bluebook", "--pages", pagesPath,
    "--originals", manifestPath, ...(environment === "staging" ? ["--only", "100"] : [])];
  function invoke(flags = args, overrides: NodeJS.ProcessEnv = {}): Promise<Result> {
    return new Promise((resolve, reject) => execFile(process.execPath, [join(root, "scripts/load-scans.ts"), ...flags],
      { cwd: root, env: { ...env, ...overrides }, timeout: 60000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
        if (error && typeof error.code !== "number") return reject(error);
        resolve({ code: typeof error?.code === "number" ? error.code : 0, stdout, stderr });
      }));
  }
  function recordText() { return existsSync(recordPath) ? readFileSync(recordPath, "utf8") : ""; }
  function saved() { return recordText().trim().split("\n").filter(Boolean).map(line => JSON.parse(line)); }
  function writeRecord(text: string) { mkdirSync(dirname(recordPath), { recursive: true }); writeFileSync(recordPath, text); }
  return { ...storage, dir, env, args, invoke, records, inputs, pagesPath, manifestPath, recordPath, recordText, saved,
    writeRecord, marker: join(dir, "cred-ran"), key: (position = 1) => `/stillalone-scans-${environment}/scans/us-bluebook/100/p${String(position).padStart(3, "0")}` };
}
