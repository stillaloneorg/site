import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, fsyncSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { readFile, realpath } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { parseArgs, promisify } from "node:util";

export const ACCOUNT_ID = "bce2723632624f142068cc982049c38c";
export type Environment = "staging" | "production";
export type Client = { fetch(url: string, init?: RequestInit): Promise<Response> };
// Only composed messages may reach stderr: HTTP and subprocess errors can contain secrets.
export class LoaderError extends Error {}
export function fail(message: string): never { throw new LoaderError(message); }
export function sha256(bytes: Buffer | string) { return createHash("sha256").update(bytes).digest("hex"); }
export function pageId(page: number) { return `p${String(page).padStart(3, "0")}`; }

export function endpointOverride(name: string, fallback: string) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && ["localhost", "127.0.0.1"].includes(url.hostname)
      && !url.username && !url.password && !url.search && !url.hash) return value.replace(/\/$/, "");
  } catch {}
  fail(`${name} must use localhost or 127.0.0.1 over HTTP(S)`);
}
export async function scansClient(api: string, env: Environment): Promise<Client> {
  let token: string;
  try { token = execFileSync("cred", ["get", `stillalone/cloudflare-r2/${env === "production" ? "prod" : "staging"}/site`], { encoding: "utf8", stdio: "pipe" }).trim(); }
  catch { fail(`Could not read the ${env} R2 credential`); }
  if (!token || /[\x00-\x1f\x7f]/.test(token)) fail(`Empty or invalid ${env} R2 credential`);
  const response = await safeFetch(fetch, `${api}/accounts/${ACCOUNT_ID}/tokens/verify`, { headers: { Authorization: `Bearer ${token}` }, redirect: "error" });
  if (!response.ok) { await response.body?.cancel(); fail(`${env === "staging" ? "Staging" : "Production"} token verification returned HTTP ${response.status}`); }
  let verified;
  try { verified = await response.json(); } catch { fail(`${env === "staging" ? "Staging" : "Production"} token verification did not return an active token id`); }
  if (verified?.success !== true || typeof verified.result?.id !== "string" || !verified.result.id || verified.result.status !== "active") fail(`${env === "staging" ? "Staging" : "Production"} token verification did not return an active token id`);
  const { AwsClient } = await import("aws4fetch");
  return new AwsClient({ accessKeyId: verified.result.id, secretAccessKey: sha256(token), service: "s3", region: "auto", retries: 0 });
}
// A request that throws (a dropped connection, never an HTTP status) is tried again after each delay, so one
// lost packet does not end an hour-long check; HTTP answers are returned as they are, on the first attempt.
export const RETRY_DELAYS_MS = [1000, 4000];
export async function safeFetch(fetcher: Client["fetch"], url: string, init: RequestInit, delays = RETRY_DELAYS_MS) {
  for (let attempt = 0; ; attempt++) {
    try { return await fetcher(url, init); }
    catch {
      if (attempt >= delays.length) fail("Scan service request failed");
      await new Promise(resolve => setTimeout(resolve, delays[attempt]));
    }
  }
}

export function stagingClient(api: string) { return scansClient(api, "staging"); }

export const STORAGE_CEILING = 306 * 10 ** 9;
export type Format = "jpeg" | "jp2" | "tiff";
const formats: Format[] = ["jpeg", "jp2", "tiff"];
const kinds = ["full", "read", "page", "small"] as const;
type Kind = typeof kinds[number];
export type CopyBytes = Record<Kind, number>;
export type CopyBodies = Record<Kind, Buffer>;
export type Page = { key: string; record: string; position: number; format: Format; url: string };
type Original = { key: string; sha256: string; size: number };
export type CopiesRecord = { key: string; record: string; position: number; holder_sha256: string; sha256: string;
  read_sha256: string; page_sha256: string; small_sha256: string; width: number; height: number; bytes: CopyBytes };
type Totals = Record<Format, { count: number; bytes: CopyBytes }>;
type FormatCounts = Record<Format, number>;
const zeroBytes = (): CopyBytes => ({ full: 0, read: 0, page: 0, small: 0 });
export function emptyTotals(): Totals { return { jpeg: { count: 0, bytes: zeroBytes() }, jp2: { count: 0, bytes: zeroBytes() }, tiff: { count: 0, bytes: zeroBytes() } }; }
function addPage(totals: Totals, format: Format, bytes: CopyBytes) {
  totals[format].count++;
  for (const kind of kinds) totals[format].bytes[kind] += bytes[kind];
}
export function projectStorage(counts: FormatCounts, means: FormatCounts, done: Totals,
  candidate?: { format: Format; bytes: CopyBytes }, ceiling = STORAGE_CEILING) {
  let bytes = 0;
  for (const format of formats) {
    const sample = done[format], extra = candidate?.format === format ? candidate.bytes : undefined;
    const count = sample.count + (extra ? 1 : 0);
    const total = kinds.reduce((sum, kind) => sum + sample.bytes[kind] + (extra?.[kind] ?? 0), 0);
    // TIFF has no measured ratios yet; until its first page is done it borrows JPEG's.
    const ratios = format === "jp2" ? 0.996 + 0.560 + 0.183 : 0.242 + 0.079 + 0.025;
    bytes += (count ? total / count : ratios * means[format]) * counts[format];
  }
  return { bytes, overCeiling: bytes > ceiling };
}
function storageWords(bytes: number) { return `${(bytes / 10 ** 9).toFixed(3)} GB, $${(bytes / 10 ** 9 * 0.015).toFixed(2)} a month`; }

export function copiesArguments(args: string[]) {
  let values;
  try {
    const parsed = parseArgs({ args, options: { copies: { type: "boolean" }, apply: { type: "boolean" },
      env: { type: "string" }, project: { type: "string" }, pages: { type: "string" }, originals: { type: "string" }, "originals-dir": { type: "string" },
      missing: { type: "string" }, only: { type: "string", multiple: true }, parallel: { type: "string" } }, tokens: true });
    const seen = new Set<string>();
    for (const token of parsed.tokens) if (token.kind === "option") {
      if (token.name !== "only" && seen.has(token.name)) fail(`Duplicate option --${token.name}`);
      seen.add(token.name);
    }
    values = parsed.values;
  } catch (error) {
    if (error instanceof LoaderError) throw error;
    if (error instanceof Error && error.message.includes("--parallel")) fail("--parallel must be a whole number from 1 to 16");
    fail("Invalid arguments for --copies; it accepts only --apply, --env, --project, --pages, --originals, --originals-dir, --missing, --only and --parallel");
  }
  if (!values.apply) fail("--copies sends copies, so it needs --apply; there is no dry run");
  if (values.env !== "staging" && values.env !== "production") fail("--env must be staging or production");
  if (values.env === "staging" && !values.only?.length) fail("On staging the copies run needs --only");
  if (values.project !== "us-bluebook") fail("--copies requires --project us-bluebook");
  if (!values.pages || !values.originals) fail("--copies needs --pages and --originals");
  if (values.parallel !== undefined && !/^([1-9]|1[0-6])$/.test(values.parallel)) fail("--parallel must be a whole number from 1 to 16");
  // The root is resolved once; each page's file is resolved again and must stay inside it.
  let originalsDir = values["originals-dir"];
  if (originalsDir !== undefined) {
    let folder = false;
    try { folder = originalsDir !== "" && statSync(originalsDir).isDirectory(); originalsDir = realpathSync(originalsDir); } catch { folder = false; }
    if (!folder) fail("--originals-dir must be an existing folder");
  }
  return { env: values.env as Environment, pages: values.pages, originals: values.originals, originalsDir, missing: values.missing, only: values.only ?? [],
    parallel: Number(values.parallel ?? 2) };
}

function inputLines(path: string, label: string): { value: any; line: number }[] {
  let text: string;
  try { text = readFileSync(path, "utf8"); } catch { fail(`Could not read ${label}`); }
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines.map((text, i) => {
    try {
      const value = JSON.parse(text);
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
      return { value, line: i + 1 };
    } catch { fail(`${label} line ${i + 1}: unreadable JSON`); }
  });
}
export function readCatalogue(path: string): Page[] {
  const seen = new Set<string>(), positions = new Map<string, number>();
  return inputLines(path, "pages.jsonl").map(({ value, line }) => {
    const key = value.key;
    if (typeof key !== "string" || !/^(597821|595175|23857152|23857158|23857159)\/\d+\/[^/\x00-\x1f\x7f\\]+$/.test(key)) fail(`pages.jsonl line ${line}: invalid key`);
    if (seen.has(key)) fail(`pages.jsonl line ${line}: duplicate key ${key}`);
    seen.add(key);
    const format = /\.jpe?g$/i.test(key) ? "jpeg" : /\.jp2$/i.test(key) ? "jp2" : /\.tiff?$/i.test(key) ? "tiff" : null;
    if (!format) fail(`pages.jsonl line ${line}: unsupported format ${key}`);
    const record = key.split("/")[1], position = (positions.get(record) ?? 0) + 1;
    positions.set(record, position);
    return { key, record, position, format, url: value.url };
  });
}
export function readFetchRecords(options: { pages: string; originals: string; missing?: string; only: string[] }) {
  const pages = readCatalogue(options.pages), catalogue = new Map(pages.map(page => [page.key, page]));
  const originals = new Map<string, Original>(), missing = new Set<string>();
  for (const { value, line } of inputLines(options.originals, "manifest.jsonl")) {
    const key = value.key;
    if (typeof key !== "string" || !catalogue.has(key)) fail(`manifest.jsonl line ${line}: key absent from pages.jsonl ${typeof key === "string" ? key : "(invalid key)"}`);
    if (originals.has(key)) fail(`manifest.jsonl: duplicate key ${key}`);
    if (typeof value.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(value.sha256) || !Number.isSafeInteger(value.size) || value.size < 1) fail(`manifest.jsonl: invalid digest or size for ${key}`);
    originals.set(key, { key, sha256: value.sha256.toLowerCase(), size: value.size });
  }
  if (options.missing) for (const { value, line } of inputLines(options.missing, "missing.jsonl")) {
    const key = value.key;
    if (typeof key !== "string" || !catalogue.has(key)) fail(`missing.jsonl line ${line}: key absent from pages.jsonl ${typeof key === "string" ? key : "(invalid key)"}`);
    if (originals.has(key)) fail(`Key in both manifest.jsonl and missing.jsonl: ${key}`);
    if (missing.has(key)) fail(`missing.jsonl: duplicate key ${key}`);
    missing.add(key);
  }
  const records = new Set(pages.map(page => page.record));
  for (const record of options.only) if (!records.has(record)) fail(`--only record ${record} is absent from pages.jsonl`);
  return { pages, originals, missing };
}
function readInputs(options: ReturnType<typeof copiesArguments>) {
  const input = readFetchRecords(options);
  const catalogue = new Map(input.pages.map(page => [page.key, page]));
  const folder = join(homedir(), "bluebook-copies", options.env), recordPath = join(folder, "copies.jsonl");
  const copies = readCopiesRecord(recordPath, catalogue);
  try { mkdirSync(folder, { recursive: true }); } catch { fail("Could not create the copies record folder"); }
  return { ...input, recordPath, ...copies };
}

// Keep the original byte offset: a torn UTF-8 tail must be truncated by bytes, not characters.
export function readCopiesRecord(path: string, catalogue: Map<string, Page>) {
  let body: Buffer;
  try { body = existsSync(path) ? readFileSync(path) : Buffer.alloc(0); } catch { fail("Could not read the copies record"); }
  const saved = new Map<string, CopiesRecord>();
  let offset = 0, truncateTo = body.length;
  while (offset < body.length) {
    const newline = body.indexOf(10, offset), end = newline < 0 ? body.length : newline;
    let value;
    try { value = JSON.parse(body.subarray(offset, end).toString("utf8")); }
    catch {
      if (newline < 0 || end === body.length - 1) { truncateTo = offset; break; }
      fail(`Unreadable copies record line before the last line (byte ${offset})`);
    }
    const page = catalogue.get(value?.key);
    if (!page || value.record !== page.record || value.position !== page.position ||
      !["holder_sha256", "sha256", "read_sha256", "page_sha256", "small_sha256"].every(field => typeof value[field] === "string" && /^[0-9a-f]{64}$/.test(value[field])) ||
      ![value.width, value.height].every(n => Number.isSafeInteger(n) && n > 0) ||
      !kinds.every(kind => Number.isSafeInteger(value.bytes?.[kind]) && value.bytes[kind] > 0)) fail(`Invalid copies record for ${page?.key ?? "unknown page"}`);
    if (saved.has(value.key)) fail(`Duplicate copies record key ${value.key}`);
    saved.set(value.key, value);
    offset = newline < 0 ? body.length : newline + 1;
  }
  return { saved, truncateTo, needsNewline: truncateTo > 0 && body[truncateTo - 1] !== 10 };
}

export function getOnlyClient(client: Client): Client {
  return { async fetch(url, init = {}) {
    if ((init.method ?? "GET").toUpperCase() !== "GET") fail("The originals client allows GET only");
    return client.fetch(url, { ...init, method: "GET" });
  } };
}
export async function originalsClient(): Promise<Client> {
  let value: string;
  try { value = execFileSync("cred", ["get", "stillalone/cloudflare-r2/prod/bluebook-originals"], { encoding: "utf8", stdio: "pipe" }).trim(); }
  catch { fail("Could not read the originals R2 credential"); }
  const colon = value.indexOf(":"), accessKeyId = value.slice(0, colon), secretAccessKey = value.slice(colon + 1);
  if (colon < 1 || !secretAccessKey || /[\x00-\x1f\x7f]/.test(value)) fail("Empty or invalid originals R2 credential");
  const { AwsClient } = await import("aws4fetch");
  return getOnlyClient(new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto", retries: 0 }));
}
export async function productionProbes(client: Client, endpoint: string) {
  const staging = await safeFetch(client.fetch.bind(client), `${endpoint}/stillalone-scans-staging`, { method: "HEAD", redirect: "error" });
  await staging.body?.cancel();
  if (staging.status !== 403) fail("The production key reaches another bucket.");
  const production = await safeFetch(client.fetch.bind(client), `${endpoint}/stillalone-scans-production`, { method: "HEAD", redirect: "error" });
  await production.body?.cancel();
  if (production.status !== 200) fail(`The production bucket returned HTTP ${production.status}`);
}

const require = createRequire(import.meta.url);
function imageDecoder() { return createRequire(require.resolve("wrangler"))("sharp"); }
type Pixels = { data: Buffer; info: { width: number; height: number; channels: number } };
export async function encodeCopies(pixels: Pixels): Promise<CopyBodies> {
  const sharp = imageDecoder(), { width, height, channels } = pixels.info;
  const image = () => sharp(pixels.data, { raw: { width, height, channels } });
  return {
    full: await image().webp({ quality: 90 }).toBuffer(),
    read: await image().resize({ width: 2576, height: 2576, fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toBuffer(),
    page: await image().flatten({ background: "#ffffff" }).resize({ width: 1000 }).jpeg({ quality: 80 }).toBuffer(),
    small: await image().flatten({ background: "#ffffff" }).resize({ width: 240 }).jpeg({ quality: 80 }).toBuffer(),
  };
}
export async function makeCheckedCopies(source: Buffer, encoder = encodeCopies, format?: Format) {
  const sharp = imageDecoder();
  // One key is one page: sharp would silently decode only the first page of a multi-page TIFF.
  // The bytes decide, not the extension, so a TIFF under another extension is checked too.
  const head = source.subarray(0, 4).toString("hex");
  if (format === "tiff" || ["49492a00", "4d4d002a", "49492b00", "4d4d002b"].includes(head)) {
    let pages: number | undefined;
    try { pages = (await sharp(source).metadata()).pages; } catch { fail("Could not decode the original."); }
    if (pages !== undefined && pages > 1) fail(`The original holds ${pages} pages; a key must hold one page.`);
  }
  let pixels: Pixels;
  try { pixels = await sharp(source).raw().toBuffer({ resolveWithObject: true }); }
  catch { fail("Could not decode the original."); }
  const { width, height, channels } = pixels.info;
  let bodies: CopyBodies;
  try { bodies = await encoder(pixels); } catch { fail("Could not encode the copies."); }
  const digests = {} as Record<Kind, string>, bytes = zeroBytes();
  for (const kind of kinds) {
    const name = kind === "full" ? "F" : kind === "read" ? "R" : kind;
    let decoded;
    try { decoded = await sharp(bodies[kind]).raw().toBuffer({ resolveWithObject: true }); }
    catch { fail(`${name} copy cannot be decoded`); }
    const w = decoded.info.width, h = decoded.info.height;
    if (kind === "full" && (w !== width || h !== height)) fail("F copy dimension check failed");
    if (kind === "read") {
      if (Math.max(w, h) !== Math.min(2576, Math.max(width, height))) fail("R copy long edge check failed");
      if (Math.abs((w / h) / (width / height) - 1) > 0.01) fail("R copy aspect check failed");
    }
    if ((kind === "page" || kind === "small") && w !== (kind === "page" ? 1000 : 240)) fail(`${name} copy width check failed`);
    if (kind === "full") {
      const before: Buffer = await sharp(pixels.data, { raw: { width, height, channels } }).greyscale().raw().toBuffer();
      const after: Buffer = await sharp(decoded.data, { raw: { width: w, height: h, channels: decoded.info.channels } }).greyscale().raw().toBuffer();
      let difference = 0;
      for (let i = 0; i < before.length; i++) difference += Math.abs(before[i] - after[i]);
      if (before.length !== after.length || difference / before.length > 3) fail("F copy pixel check failed (mean greyscale difference exceeds 3 of 255)");
    }
    bytes[kind] = bodies[kind].length;
    digests[kind] = sha256(bodies[kind]);
  }
  return { width, height, bodies, bytes, digests };
}
async function readOriginal(page: Page, client: Client | undefined, endpoint: string, originalsDir: string | undefined) {
  if (originalsDir !== undefined) {
    let file: string;
    try { file = await realpath(join(originalsDir, page.key)); } catch { fail("Could not read the original from --originals-dir"); }
    const inside = relative(originalsDir, file);
    if (!inside || inside.startsWith("..") || isAbsolute(inside)) fail("The original resolves outside --originals-dir");
    try { return await readFile(file); } catch { fail("Could not read the original from --originals-dir"); }
  }
  const url = `${endpoint}/stillalone-bluebook-originals/${page.key.split("/").map(encodeURIComponent).join("/")}`;
  const response = await safeFetch(client!.fetch.bind(client), url, { method: "GET", redirect: "error" });
  if (!response.ok) { await response.body?.cancel(); fail(`Original GET returned HTTP ${response.status}`); }
  try { return Buffer.from(await response.arrayBuffer()); } catch { fail("Could not read the original response"); }
}
async function preparePage(page: Page, original: Original, client: Client | undefined, endpoint: string, originalsDir?: string) {
  const source = await readOriginal(page, client, endpoint, originalsDir);
  if (sha256(source) !== original.sha256) fail("The original differs from the fetch record.");
  if (page.format !== "jp2") return makeCheckedCopies(source, encodeCopies, page.format);
  const dir = mkdtempSync(join(tmpdir(), "blue-book-page-"));
  try {
    const input = join(dir, "original.jp2"), output = join(dir, "original.tif");
    writeFileSync(input, source);
    try { await promisify(execFile)("opj_decompress", ["-i", input, "-o", output]); }
    catch { fail("Could not decode the original."); }
    return await makeCheckedCopies(readFileSync(output));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function uploadPage(page: Page, original: Original, copies: Awaited<ReturnType<typeof makeCheckedCopies>>,
  client: Client, endpoint: string, env: Environment): Promise<CopiesRecord> {
  const base = `${endpoint}/stillalone-scans-${env}/scans/us-bluebook/${page.record}/${pageId(page.position)}`;
  for (const kind of kinds) {
    const body = copies.bodies[kind], digest = copies.digests[kind];
    const response = await safeFetch(client.fetch.bind(client), base + (kind === "full" ? "" : "." + kind), {
      method: "PUT", redirect: "error", body: new Uint8Array(body).buffer,
      headers: { "Content-Type": kind === "full" || kind === "read" ? "image/webp" : "image/jpeg",
        "x-amz-meta-sha256": digest, "x-amz-meta-holder_sha256": original.sha256, "x-amz-content-sha256": digest },
    });
    await response.body?.cancel();
    if (!response.ok) fail(`${kind} PUT returned HTTP ${response.status}`);
    if (response.headers.get("ETag")?.replace(/^"|"$/g, "") !== createHash("md5").update(body).digest("hex")) fail(`${kind} PUT ETag differs from the bytes sent`);
  }
  return { key: page.key, record: page.record, position: page.position, holder_sha256: original.sha256,
    sha256: copies.digests.full, read_sha256: copies.digests.read, page_sha256: copies.digests.page, small_sha256: copies.digests.small,
    width: copies.width, height: copies.height, bytes: copies.bytes };
}

export async function runCopies(args: string[]) {
  const options = copiesArguments(args);
  const api = endpointOverride("LOAD_SCANS_CLOUDFLARE_API", "https://api.cloudflare.com/client/v4");
  const endpoint = endpointOverride("LOAD_SCANS_R2_ENDPOINT", `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`);
  const input = readInputs(options);
  // With --originals-dir the originals bucket and its credential are never touched.
  const target = await scansClient(api, options.env), originals = options.originalsDir === undefined ? await originalsClient() : undefined;
  if (options.env === "production") await productionProbes(target, endpoint);
  const counts: FormatCounts = { jpeg: 0, jp2: 0, tiff: 0 }, means: FormatCounts = { jpeg: 0, jp2: 0, tiff: 0 };
  const fetched: FormatCounts = { jpeg: 0, jp2: 0, tiff: 0 }, done = emptyTotals();
  for (const page of input.pages) {
    counts[page.format]++;
    const original = input.originals.get(page.key);
    if (original) { means[page.format] += original.size; fetched[page.format]++; }
    const saved = input.saved.get(page.key);
    if (saved) addPage(done, page.format, saved.bytes);
  }
  for (const format of formats) means[format] = fetched[format] ? means[format] / fetched[format] : 0;
  // Reservations include admitted work until the run ends, even after a partial PUT failure.
  // This keeps simultaneous uploads and leftover partial objects inside the admission estimate.
  const admitted: Totals = structuredClone(done);
  const pages = input.pages.filter(page => (!options.only.length || options.only.includes(page.record)) &&
    !input.saved.has(page.key) && !input.missing.has(page.key));
  const refused = new Map<string, string>();
  let next = 0, stopping = false, descriptor: number | undefined, writerFailed = false;
  type Event = { kind: "admit"; page: Page; bytes: CopyBytes; reply: (admit: boolean) => void } |
    { kind: "finished"; page: Page; record: CopiesRecord; reply: (saved: boolean) => void } |
    { kind: "refused"; page: Page; reason: string } | { kind: "exit" };
  const queue: Event[] = [];
  let wake: (() => void) | undefined;
  function send(event: Event) { queue.push(event); wake?.(); wake = undefined; }
  function report() {
    console.log(`Projected storage: ${storageWords(projectStorage(counts, means, admitted).bytes)}`);
    // The TIFF counter shows only when the catalogue has TIFF pages, so a Blue Book-only run prints as before.
    console.log(`Pages done: JPEG=${done.jpeg.count} JPEG 2000=${done.jp2.count}` + (counts.tiff ? ` TIFF=${done.tiff.count}` : ""));
    console.log("GB stored: " + kinds.map(kind => `${kind}=${(formats.reduce((sum, format) => sum + done[format].bytes[kind], 0) / 10 ** 9).toFixed(6)}`).join(" "));
  }
  async function worker() {
    try {
      while (!stopping && next < pages.length) {
        const page = pages[next++];
        try {
          const original = input.originals.get(page.key);
          if (!original) fail("not fetched");
          const copies = await preparePage(page, original, originals, endpoint, options.originalsDir);
          const accepted = await new Promise<boolean>(reply => send({ kind: "admit", page, bytes: copies.bytes, reply }));
          if (!accepted) return;
          const record = await uploadPage(page, original, copies, target, endpoint, options.env);
          if (!await new Promise<boolean>(reply => send({ kind: "finished", page, record, reply }))) return;
        } catch (error) {
          send({ kind: "refused", page, reason: error instanceof LoaderError ? error.message : "Could not complete the page" });
          await new Promise<void>(resolve => setImmediate(resolve));
        }
      }
    } finally { send({ kind: "exit" }); }
  }
  const workers = Array.from({ length: options.parallel }, () => worker());
  try {
    let active = workers.length;
    while (active) {
      if (!queue.length) await new Promise<void>(resolve => { wake = resolve; });
      const event = queue.shift()!;
      if (event.kind === "exit") { active--; continue; }
      if (event.kind === "refused") { refused.set(event.page.key, event.reason); continue; }
      if (event.kind === "admit") {
        if (stopping) { event.reply(false); continue; }
        const projection = projectStorage(counts, means, admitted, { format: event.page.format, bytes: event.bytes });
        if (projection.overCeiling) {
          stopping = true;
          const reason = `Storage ceiling: projected ${storageWords(projection.bytes)}`;
          console.log(reason);
          refused.set(event.page.key, reason);
          event.reply(false);
        } else {
          addPage(admitted, event.page.format, event.bytes);
          event.reply(true);
        }
        continue;
      }
      // This loop is the only writer. Workers await admission and hand back confirmed records.
      // Open lazily so that a torn tail is changed only immediately before the first append.
      try {
        if (writerFailed) fail("Could not append and flush the copies record");
        if (descriptor === undefined) {
          descriptor = openSync(input.recordPath, "a");
          ftruncateSync(descriptor, input.truncateTo);
          if (input.needsNewline) writeSync(descriptor, "\n");
        }
        writeFileSync(descriptor, JSON.stringify(event.record) + "\n");
        fsyncSync(descriptor);
        addPage(done, event.page.format, event.record.bytes);
        if ((done.jpeg.count + done.jp2.count + done.tiff.count) % 1000 === 0) report();
        event.reply(true);
      } catch {
        writerFailed = true; stopping = true;
        refused.set(event.page.key, "Could not append and flush the copies record");
        event.reply(false);
      }
    }
    await Promise.all(workers);
  } finally { if (descriptor !== undefined) closeSync(descriptor); }
  report();
  for (const page of pages) if (refused.has(page.key)) console.log(`refused ${page.key}: ${refused.get(page.key)}`);
  if (refused.size) process.exitCode = 1;
}
