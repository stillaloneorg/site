import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import type { PageList } from "../src/registry/validate.ts";

const ACCOUNT_ID = "bce2723632624f142068cc982049c38c";
const bucket = "stillalone-scans-staging";
const encodings = new Set(["jpeg", "image", "ccitt"]);
const context = { repository: "stillaloneorg/index-staging" };

function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

function checkCheckout(index: string) {
  function git(...args: string[]) {
    try {
      return execFileSync("git", ["-C", index, ...args], { encoding: "utf8", stdio: "pipe" }).trim();
    } catch {
      throw new Error(`index checkout: git ${args.join(" ")} failed`);
    }
  }
  if (git("rev-parse", "--show-prefix")) throw new Error("--index must be the checkout root");
  if (git("status", "--porcelain")) throw new Error("index checkout is not clean");
  const origin = git("remote", "get-url", "origin");
  if (!/^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)stillaloneorg\/index-staging(?:\.git)?$/.test(origin)) {
    throw new Error("origin must name the stillaloneorg/index-staging repository");
  }
  git("fetch", "origin", "refs/heads/main:refs/remotes/origin/main");
  const head = git("rev-parse", "HEAD");
  if (head !== git("rev-parse", "origin/main")) {
    throw new Error("index checkout HEAD differs from the fetched origin/main");
  }
}

function inspectImages(pdf: string, previous: PageList | null) {
  // An explicit range makes pdfinfo print the size of each page, including mixed-size dossiers.
  const info = execFileSync("pdfinfo", ["-f", "1", "-l", "2147483647", pdf], { encoding: "utf8" });
  const count = Number(/^Pages:\s+(\d+)$/m.exec(info)?.[1]);
  if (!Number.isSafeInteger(count) || count < 1) throw new Error("page 1: no valid PDF page count");
  if (previous && previous.page_count !== count) {
    throw new Error(`page ${Math.min(count, previous.page_count) + 1}: list has ${previous.page_count} pages, PDF has ${count}`);
  }
  const sizes = new Map<number, [number, number]>();
  for (const match of info.matchAll(/^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+) pts/gm)) {
    sizes.set(Number(match[1]), [Number(match[2]), Number(match[3])]);
  }
  const images = new Map<number, string>();
  const listing = execFileSync("pdfimages", ["-list", pdf], { encoding: "utf8" });
  for (const line of listing.trimEnd().split("\n").slice(2)) {
    const columns = line.trim().split(/\s+/);
    const [pageString, number, type, width, height, , , , encoding] = columns;
    const page = Number(pageString);
    if (!Number.isInteger(page) || page < 1 || page > count) throw new Error(`page ${pageString}: outside 1..${count}`);
    if (images.has(page)) throw new Error(`page ${page}: multiple embedded images`);
    if (type !== "image" || !encodings.has(encoding)) throw new Error(`page ${page}: unsupported ${type} encoding ${encoding}`);
    const size = sizes.get(page);
    if (!size || !size.every(n => n > 0)) throw new Error(`page ${page}: missing page size`);
    const across = Number(width) / Number(columns.at(-4)) * 72;
    const down = Number(height) / Number(columns.at(-3)) * 72;
    if (!(Math.abs(across - size[0]) <= 0.03 * size[0] && Math.abs(down - size[1]) <= 0.03 * size[1])) {
      throw new Error(`page ${page}: image does not cover its page within 3%`);
    }
    images.set(page, `p-${number.padStart(3, "0")}.${encoding === "jpeg" ? "jpg" : "png"}`);
  }
  return Array.from({ length: count }, (_, i) => {
    const name = images.get(i + 1);
    if (!name) throw new Error(`page ${i + 1}: missing embedded image`);
    return name;
  });
}

function endpointOverride(name: string, fallback: string) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`${name} must use localhost or 127.0.0.1 over HTTP(S)`);
  }
  return value;
}

async function stagingClient(api: string) {
  const { AwsClient } = await import("aws4fetch");
  let token: string;
  try {
    token = execFileSync("cred", ["get", "stillalone/cloudflare-r2/staging/site"], { encoding: "utf8", stdio: "pipe" }).trim();
  } catch {
    throw new Error("Could not read the staging R2 credential");
  }
  if (!token) throw new Error("Empty staging R2 credential");
  const response = await fetch(`${api}/accounts/${ACCOUNT_ID}/tokens/verify`, {
    headers: { Authorization: `Bearer ${token}` }, redirect: "error",
  });
  if (!response.ok) throw new Error(`Staging token verification returned HTTP ${response.status}`);
  const verified = await response.json();
  if (verified.success !== true || typeof verified.result?.id !== "string" || !verified.result.id || verified.result.status !== "active") {
    throw new Error("Staging token verification did not return an active token id");
  }
  return new AwsClient({ accessKeyId: verified.result.id, secretAccessKey: sha256(token), service: "s3", region: "auto", retries: 0 });
}

async function run() {
  const args = process.argv.slice(2);
  const environments = args.flatMap((arg, i) => arg === "--env" ? [args[i + 1]] : arg.startsWith("--env=") ? [arg.slice(6)] : []);
  if (environments.includes("production")) throw new Error("No production scan token exists before the launch rehearsal.");
  if (environments.length !== 1 || environments[0] !== "staging") throw new Error("--env staging is required");

  const { values: { project, file, url, index } } = parseArgs({ args, options: {
    env: { type: "string" }, project: { type: "string" }, file: { type: "string" }, url: { type: "string" }, index: { type: "string" },
  } });
  if (!project || !/^[a-z0-9-]+$/.test(project)) throw new Error("--project must match [a-z0-9-]+");
  if (!file || file.includes("/") || file === "." || file === "..") throw new Error("--file must be a single file reference");
  if (!url || !["http:", "https:"].includes(new URL(url).protocol)) throw new Error("--url must be an HTTP(S) holder URL");
  if (!index) throw new Error("--index is required");
  const api = endpointOverride("LOAD_SCANS_CLOUDFLARE_API", "https://api.cloudflare.com/client/v4");
  const endpoint = endpointOverride("LOAD_SCANS_R2_ENDPOINT", `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`);
  const checkout = resolve(index);
  checkCheckout(checkout);
  const path = `projects/${project}/${file}.yaml`;
  const destination = join(checkout, path);
  for (const part of [join(checkout, "projects"), dirname(destination), destination]) {
    if (lstatSync(part, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`Symlink in page list path: ${part}`);
  }

  const start = performance.now();
  const { validatePageList, effectivePage } = await import("../src/registry/validate.ts");
  const { stringify } = await import("yaml");
  let previous: PageList | null = null;
  if (existsSync(destination)) {
    const result = validatePageList(path, readFileSync(destination, "utf8"), null, true, context);
    if (!result.ok) throw new Error(result.error);
    previous = result.value;
  }
  const client = await stagingClient(api);
  const response = await fetch(url, { redirect: "error" });
  if (!response.ok) throw new Error(`Holder returned HTTP ${response.status}`);
  const pdf = Buffer.from(await response.arrayBuffer());
  const hash = sha256(pdf);
  if (previous?.file_sha256 && previous.file_sha256 !== hash) {
    throw new Error(`holder file changed: list ${previous.file_sha256}, downloaded ${hash}`);
  }

  const dir = mkdtempSync(join(tmpdir(), "load-scans-"));
  try {
    const source = join(dir, "holder.pdf");
    writeFileSync(source, pdf);
    const names = inspectImages(source, previous);
    execFileSync("pdfimages", ["-j", "-png", source, join(dir, "p")]);
    const list: PageList = { file, holder_url: url, file_sha256: hash, page_count: names.length,
      scan: previous?.scan ?? "shown", text: previous?.text ?? "publish", pages: [] };
    const entries = new Map(previous?.pages.map(entry => [entry.page, entry]));
    const uploads = [];
    let originals = 0;
    for (const [i, name] of names.entries()) {
      const page = i + 1;
      const entry = { ...entries.get(page), page };
      const body = readFileSync(join(dir, name));
      const fingerprint = sha256(body);
      if (effectivePage(list, entry).scan === "shown") {
        entry.sha256 = fingerprint;
        const key = `scans/${project}/${encodeURIComponent(file)}/p${String(page).padStart(3, "0")}`;
        const objectUrl = `${endpoint}/${bucket}/${key}`;
        originals++;
        uploads.push({ page, url: objectUrl, body, fingerprint, copy: false,
          contentType: name.endsWith(".jpg") ? "image/jpeg" : "image/png" });
        for (const [size, width, field] of [["page", 1000, "page_sha256"], ["small", 240, "small_sha256"]] as const) {
          const copyUrl = objectUrl + "." + size;
          const head = await client.fetch(copyUrl, { method: "HEAD", redirect: "error" });
          if (head.status === 200) {
            const stored = head.headers.get("x-amz-meta-sha256");
            if (!stored) throw new Error(`page ${page}: stored ${size} copy has no sha256 metadata`);
            if (entry[field] !== undefined && stored !== entry[field]) {
              throw new Error(`page ${page}: stored ${size} copy ${stored}, list ${entry[field]}`);
            }
            entry[field] = stored;
            continue;
          }
          if (head.status !== 404) throw new Error(`page ${page}: HEAD returned HTTP ${head.status}`);
          const prefix = join(dir, `p${page}.${size}`);
          execFileSync("pdftoppm", ["-f", String(page), "-l", String(page), "-jpeg", "-jpegopt", "quality=80,optimize=y",
            "-scale-to-x", String(width), "-scale-to-y", "-1", "-singlefile", source, prefix]);
          const copyBody = readFileSync(prefix + ".jpg");
          entry[field] = sha256(copyBody);
          uploads.push({ page, url: copyUrl, body: copyBody, fingerprint: entry[field], copy: true, contentType: "image/jpeg" });
        }
      } else {
        delete entry.page_sha256;
        delete entry.small_sha256;
      }
      list.pages.push(entry);
    }
    const yaml = stringify(list);
    const checked = validatePageList(path, yaml, previous, true, context);
    if (!checked.ok) throw new Error(checked.error);

    let uploaded = 0, bytes = 0, copies = 0, copyBytes = 0;
    for (const image of uploads) {
      if (!image.copy) {
        const head = await client.fetch(image.url, { method: "HEAD", redirect: "error" });
        if (head.status === 200) {
          const stored = head.headers.get("x-amz-meta-sha256");
          if (stored !== image.fingerprint) {
            throw new Error(`page ${image.page}: stored ${stored ?? "(missing sha256)"}, extracted ${image.fingerprint}`);
          }
          continue;
        }
        if (head.status !== 404) throw new Error(`page ${image.page}: HEAD returned HTTP ${head.status}`);
      }
      const put = await client.fetch(image.url, { method: "PUT", redirect: "error", body: image.body,
        headers: { "If-None-Match": "*", "Content-Type": image.contentType, "x-amz-meta-sha256": image.fingerprint } });
      if (!put.ok) throw new Error(`page ${image.page}: PUT returned HTTP ${put.status}`);
      if (image.copy) {
        copies++;
        copyBytes += image.body.length;
      } else {
        uploaded++;
        bytes += image.body.length;
      }
    }

    mkdirSync(dirname(destination), { recursive: true });
    const pending = destination + "." + randomUUID();
    try {
      writeFileSync(pending, yaml, { flag: "wx" });
      renameSync(pending, destination);
    } finally {
      rmSync(pending, { force: true });
    }
    console.log(`pages=${names.length} bytes=${bytes} uploaded=${uploaded} skipped=${originals - uploaded} copies=${copies} copy_bytes=${copyBytes} seconds=${((performance.now() - start) / 1000).toFixed(2)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

try {
  await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
