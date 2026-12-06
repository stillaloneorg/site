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
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { parse, stringify } from "yaml";
import { effectivePage, type PageList } from "../src/registry/validate.ts";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const file = "ARX.0.0.197";
export const listPath = `projects/br-an/${file}.yaml`;
export const objectPrefix = `/stillalone-scans-staging/scans/br-an/${file}/p`;
const token = "invented-staging-token";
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
  object(`<< /Type /Pages /Kids [${images.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${images.length} >>`);
  const font = 3 + images.length * 3;
  for (const [i, image] of images.entries()) {
    const page = 3 + i * 3;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 8 8] /Contents ${page + 1} 0 R /Resources << /XObject << /Im ${page + 2} 0 R >> /Font << /F1 ${font} 0 R >> >> >>`);
    stream("", Buffer.from("q 8 0 0 8 0 0 cm /Im Do Q\n" + drawing));
    const dictionary = "/Type /XObject /Subtype /Image /Width 8 /Height 8 /ColorSpace /DeviceGray /BitsPerComponent 8";
    stream(dictionary + (image === "jpeg" ? " /Filter /DCTDecode" : " /Filter /FlateDecode"),
      image === "jpeg" ? jpeg : deflateSync(Buffer.alloc(64, image)));
  }
  object("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const entries = offsets.slice(1).map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  parts.push(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`));
  return Buffer.concat(parts);
}

export type Stored = { body: Buffer; hash: string; contentType: string };
export type Row = { file: string; url?: string; source?: string; pages?: number | string; held?: string; checked?: string };
export const header = "file\turl\tsource\tpages\theld\tchecked";
export type Result = { code: number; stdout: string; stderr: string };

export async function fixture(t: TestContext, environment = "staging", project = "br-an", objectDirectory = "scans") {
  const dir = mkdtempSync(join(root, ".load-scans-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const pdf = fixturePdf();
  const holder = { bytes: pdf };
  const objects = new Map<string, Stored>();
  const requests: string[] = [];
  const conditionals: string[] = [];
  const races = new Set<string>();
  const failures = new Set<string>();
  const verification = { status: "active" };
  const server = createServer(async (req, res) => {
    const path = req.url!;
    requests.push(`${req.method} ${path}`);
    if (req.method === "GET" && path === "/holder.pdf") {
      res.writeHead(200, { "Content-Type": "application/pdf" }).end(holder.bytes);
    } else if (req.method === "GET" && path === "/accounts/bce2723632624f142068cc982049c38c/tokens/verify" &&
        req.headers.authorization === `Bearer ${token}`) {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({
        success: true, result: { id: "invented-id", status: verification.status },
      }));
    } else if (!path.startsWith(`/stillalone-scans-${environment}/${objectDirectory}/`) || !req.headers.authorization?.startsWith("AWS4-HMAC-SHA256 ")) {
      res.writeHead(403).end();
    } else if (failures.has(path)) {
      res.writeHead(503).end();
    } else if (req.method === "HEAD") {
      const stored = objects.get(path);
      res.writeHead(stored ? 200 : 404, stored ? { "x-amz-meta-sha256": stored.hash } : {}).end();
    } else if (req.method === "PUT") {
      conditionals.push(String(req.headers["if-none-match"]));
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = Buffer.concat(chunks);
      if (objects.has(path)) { res.writeHead(412).end(); return; }
      objects.set(path, { body, hash: String(req.headers["x-amz-meta-sha256"]), contentType: String(req.headers["content-type"]) });
      res.writeHead(races.delete(path) ? 412 : 200).end();
    } else {
      res.writeHead(405).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); }));
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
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
    GIT_ALTERNATE_OBJECT_DIRECTORIES: undefined, TMPDIR: dir, XDG_CONFIG_HOME: dir,
    npm_config_cache: join(dir, "npm-cache"), PATH: dir + ":" + process.env.PATH,
    LOAD_SCANS_CLOUDFLARE_API: endpoint, LOAD_SCANS_R2_ENDPOINT: endpoint,
    LOAD_SCANS_WRANGLER: join(root, "scripts/fake-wrangler.mjs"), FAKE_D1: join(dir, "ready.sqlite"),
    FAKE_D1_CALLS: join(dir, "wrangler-calls") };
  // Each environment has a credential; record which one the loader asks for.
  writeFileSync(join(dir, "cred"), `#!/bin/sh\nprintf '%s\\n' "$*" >> "$TMPDIR/cred-ran"\ncase "$*" in 'get stillalone/cloudflare-r2/staging/site'|'get stillalone/cloudflare-r2/prod/site') echo ${token};; *) exit 1;; esac\n`, { mode: 0o755 });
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
    writeFileSync(path, header + "\n" + rows.map(row => [row.file, row.url ?? "https://holder.invalid/file", row.source ?? "",
      row.pages ?? "", row.held ?? "", row.checked ?? ""].join("\t")).join("\n") + "\n");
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
  return { dir, env, git, checkout, bare, base, project, environment, run, invoke, batch, write, source, inventory, commit,
    path, key, list, cleanDryRun, conditionals, races, failures, verification, objects, requests, pdf, url, holder, marker,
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
    database.prepare("INSERT INTO events (at,kind,action,collection,ref,idem_key,detail) VALUES (102,'registry','open','other-project',?,'other',?)")
      .run(head, JSON.stringify({ from: "approved", to: "open" }));
  } finally { database.close(); }
  return head;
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
