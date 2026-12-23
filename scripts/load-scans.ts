import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createRequire } from "node:module";
import { isMap, isNode, isSeq, parseDocument, Scalar, type YAMLSeq } from "yaml";
import { effectivePage, validatePageList, type PageList, type PageEntry } from "../src/registry/validate.ts";
import { ACCOUNT_ID, LoaderError, endpointOverride, fail, pageId, runCopies, safeFetch, sha256, stagingClient, scansClient,
  productionProbes, originalsClient, readCatalogue, readFetchRecords, readCopiesRecord, type Client } from "./blue-book.ts";
export { LoaderError, stagingClient, visibleDrawing };

const root = fileURLToPath(new URL("../", import.meta.url));
type Environment = "staging" | "production";
type Row = { number: number; file: string; url: string; source: string; pages: string; held: string; checked: string; linked: string };
type Image = { page: number; body: Buffer; fingerprint: string; contentType: string; copy?: "page" | "small" };
function rowFail(row: Row, message: string): never { fail(`row ${row.number} (${row.file}): ${message}`); }
function repository(env: Environment) { return `stillaloneorg/${env === "staging" ? "index-staging" : "index"}`; }
function listPath(project: string, file: string) { return `projects/${project}/${file}.yaml`; }

function argumentsForRun() {
  let values;
  try {
    const parsed = parseArgs({ options: {
      env: { type: "string" }, project: { type: "string" }, index: { type: "string" },
      file: { type: "string" }, url: { type: "string" }, source: { type: "string" }, inventory: { type: "string" },
      scan: { type: "string" }, text: { type: "string" }, apply: { type: "boolean" }, ready: { type: "boolean" },
      pages: { type: "string" }, originals: { type: "string" }, missing: { type: "string" },
      "copies-record": { type: "string" }, batch: { type: "string" }, "originals-check": { type: "boolean" },
      only: { type: "string", multiple: true }, render: { type: "string" }, expect: { type: "string" },
    }, tokens: true });
    const seen = new Set<string>();
    for (const token of parsed.tokens) {
      if (token.kind !== "option") continue;
      if (token.name !== "only" && seen.has(token.name)) fail(`Duplicate option --${token.name}`);
      seen.add(token.name);
    }
    values = parsed.values;
  } catch (error) {
    if (error instanceof LoaderError) throw error;
    if (process.argv.slice(2).some(arg => arg === "--parallel" || arg.startsWith("--parallel="))) fail("--parallel works only with --copies");
    fail("Invalid arguments for load-scans");
  }
  const { env, project, index, inventory, file, url, source, ready, apply } = values;
  if (env !== "staging" && env !== "production") fail("--env must be staging or production");
  if (!project || !/^[a-z0-9-]+$/.test(project)) fail("--project must match [a-z0-9-]+");
  if (!ready && project.indexOf("-") <= 0) fail("--project must contain a hyphen after its first character; publication refuses a project id without one");
  if (!index) fail("--index is required");
  const pages = values.pages, originalsCheck = !!values["originals-check"], copiesRecord = values["copies-record"];
  const recordFlags = values.originals !== undefined || values.missing !== undefined || copiesRecord !== undefined || values.batch !== undefined || values.only !== undefined || originalsCheck;
  if (pages !== undefined || recordFlags) {
    if (!pages || project !== "us-bluebook") fail("Record modes require --project us-bluebook and --pages");
    if (inventory !== undefined || file !== undefined || url !== undefined || source !== undefined || values.scan !== undefined || values.text !== undefined || values.render !== undefined) fail("--pages cannot be combined with inventory or single-file arguments");
    if (ready) {
      if (apply || recordFlags) fail("--ready --pages accepts only --env, --project and --index");
    } else if (originalsCheck) {
      if (apply || copiesRecord !== undefined || values.batch !== undefined || !values.originals) fail("--originals-check needs --originals and accepts no --apply, --batch or --copies-record");
    } else if (!values.originals || !copiesRecord || !/^[1-9]\d*$/.test(values.batch ?? "") || !Number.isSafeInteger(Number(values.batch)) || values.only !== undefined) {
      fail("A record batch needs --originals, --copies-record and a positive --batch");
    }
  } else {
    if (ready && (apply || file !== undefined || url !== undefined || source !== undefined || values.scan !== undefined || values.text !== undefined || values.render !== undefined)) fail("--ready accepts only --env, --project, --index and --inventory");
    if (inventory && (file !== undefined || url !== undefined || source !== undefined)) fail("--inventory cannot be combined with single-file arguments");
    if (!ready && !inventory && (!file || !url)) fail("--file and --url, or --inventory, are required");
  }
  const scan = values.scan ?? "shown", text = values.text ?? "publish";
  if (scan !== "shown" && scan !== "holder_link" && scan !== "none") fail("--scan must be shown, holder_link or none");
  if (text !== "publish" && text !== "held") fail("--text must be publish or held");
  // Opt-in only: without --render every page keeps today's refusals (decision 419).
  const render = values.render === undefined ? undefined : Number(values.render);
  if (render !== undefined && (!/^\d+$/.test(values.render!) || render < 72 || render > 600)) fail("--render must be a whole number of dpi from 72 to 600");
  // The dry run prints the batch's fingerprint; --apply --expect refuses a batch that would load other bytes.
  if (values.expect !== undefined && (render === undefined || !apply || !/^[0-9a-f]{64}$/.test(values.expect))) fail("--expect takes the 64-character fingerprint the dry run printed, with --render and --apply");
  return { env: env as Environment, project, checkout: resolve(index), inventory, file, url, source, ready: !!ready, apply: !!apply, scan, text,
    pages, originals: values.originals, missing: values.missing, copiesRecord, batch: Number(values.batch), originalsCheck, only: values.only ?? [], render, expect: values.expect };
}
type Options = ReturnType<typeof argumentsForRun>;

function git(checkout: string, ...args: string[]) {
  try {
    return execFileSync("git", ["-C", checkout, ...args], { encoding: "utf8", stdio: "pipe", maxBuffer: 256 * 1024 * 1024 });
  } catch { fail("index checkout: git command failed"); }
}
export function r2Target() {
  const api = endpointOverride("LOAD_SCANS_CLOUDFLARE_API", "https://api.cloudflare.com/client/v4");
  const endpoint = endpointOverride("LOAD_SCANS_R2_ENDPOINT", `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`);
  return { api, endpoint };
}
function checkTarget(options: Options) {
  const { api, endpoint } = r2Target();
  // Inspect configured names before Git transport rewrites (the tests redirect transport locally).
  const fetchUrls = git(options.checkout, "config", "--get-all", "remote.origin.url").trim().split("\n");
  const pushConfig = git(options.checkout, "config", "--get-regexp", "^remote\\.origin\\.(url|pushurl)$");
  const pushUrls = pushConfig.split("\n").filter(line => line.startsWith("remote.origin.pushurl ")).map(line => line.slice(22));
  const pattern = new RegExp(`^(?:https://github\\.com/|ssh://git@github\\.com/|git@github\\.com:)${repository(options.env)}(?:\\.git)?$`);
  if (![...fetchUrls, ...(pushUrls.length ? pushUrls : fetchUrls)].every(url => pattern.test(url))) {
    fail(`origin fetch and push URLs must name the ${repository(options.env)} repository`);
  }
  return { api, endpoint };
}
function checkCheckout(checkout: string) {
  if (git(checkout, "rev-parse", "--show-prefix").trim() || realpathSync(checkout) !== realpathSync(git(checkout, "rev-parse", "--show-toplevel").trim())) {
    fail("--index must be the checkout root");
  }
  git(checkout, "fetch", "origin", "refs/heads/main:refs/remotes/origin/main");
  const main = git(checkout, "rev-parse", "origin/main").trim();
  if (git(checkout, "rev-parse", "HEAD").trim() !== main) fail("index checkout HEAD differs from the fetched origin/main");
  return main;
}
function checkChanges(options: Options, rows: Row[]) {
  const allowed = new Set((options.ready || options.originalsCheck) ? [] : rows.map(row => listPath(options.project, row.file)));
  const records = git(options.checkout, "status", "--porcelain=v1", "-z", "--untracked-files=all").split("\0");
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record) continue;
    if (!allowed.has(record.slice(3))) fail("index checkout has unrelated uncommitted changes");
    if (/[RC]/.test(record.slice(0, 2)) && !allowed.has(records[++i])) fail("index checkout has unrelated uncommitted changes");
  }
}
function noSymlink(path: string) {
  let part = resolve(path);
  for (;;) {
    if (lstatSync(part, { throwIfNoEntry: false })?.isSymbolicLink()) fail("Symbolic link in source or page list path");
    const parent = dirname(part);
    if (part === parent) return;
    part = parent;
  }
}
function inventoryRows(options: Options): Row[] {
  if (options.pages) {
    const catalogue = readCatalogue(options.pages), groups = new Map<string, typeof catalogue>();
    for (const page of catalogue) {
      if (!groups.has(page.record)) groups.set(page.record, []);
      groups.get(page.record)!.push(page);
    }
    const records = [...groups.keys()];
    const selected = options.ready || options.originalsCheck ? records : records.slice((options.batch - 1) * 199, options.batch * 199);
    if (!selected.length) fail("No records in the requested batch");
    return selected.map((record, i) => ({ number: i + 1, file: record, url: `https://catalog.archives.gov/id/${record}`,
      source: "", pages: String(groups.get(record)!.length), held: "", checked: "", linked: "" }));
  }
  if (!options.inventory) return options.ready ? [] : [{ number: 1, file: options.file!, url: options.url!, source: options.source ?? "", pages: "", held: "", checked: "", linked: "" }];
  const path = realpathSync(options.inventory);
  const within = relative(realpathSync(options.checkout), path);
  if (!within || (!within.startsWith(".." + sep) && within !== ".." && !isAbsolute(within))) fail("Inventory must stay outside the index checkout");
  const lines = readFileSync(path, "utf8").replace(/\r\n/g, "\n").split("\n");
  // A seventh column, linked, is optional (DIA C9a); a six-column inventory reads as before.
  const first = lines.shift(), width = first === "file\turl\tsource\tpages\theld\tchecked" ? 6 : first === "file\turl\tsource\tpages\theld\tchecked\tlinked" ? 7 : 0;
  if (!width) fail("Inventory header must contain exactly six tab-separated columns: file url source pages held checked (optionally a seventh, linked)");
  if (lines.at(-1) === "") lines.pop();
  if (!lines.length) fail("Inventory must contain rows");
  return lines.map((line, index) => {
    const columns = line.split("\t");
    const row = { number: index + 1, file: columns[0], url: columns[1], source: columns[2], pages: columns[3], held: columns[4], checked: columns[5], linked: columns[6] ?? "" };
    if (columns.length !== width) rowFail(row, `Expected exactly ${width === 6 ? "six" : "seven"} tab-separated columns`);
    if (!options.ready && index >= 199) rowFail(row, "Inventory must have fewer than 200 rows (199 maximum)");
    return row;
  });
}
// Copied from bundle() in src/desk/publication.ts, without its Worker-only imports.
function publicationName(name: string) {
  return !!name && !name.startsWith(".") && !name.includes("..")
    && !/[\x00-\x1f\x7f\\]/.test(name) && Buffer.byteLength(name) <= 100;
}
function holderLink(address: string | null) {
  // Holder URL predicate from bundle() in src/desk/publication.ts.
  try {
    const url = new URL(address!);
    return !!address?.startsWith("https://") && !url.username && !url.password;
  } catch { return false; }
}
function ranges(value: string, count?: number) {
  const result: [number, number][] = [];
  if (!value) return result;
  for (const range of value.split(";")) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(range);
    const first = Number(match?.[1]), last = Number(match?.[2] ?? match?.[1]);
    if (!match || !Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first || (count !== undefined && last > count)) {
      fail("Invalid page range or page outside page count");
    }
    result.push([first, last]);
  }
  return result;
}
function contains(ranges: [number, number][], page: number) { return ranges.some(([first, last]) => page >= first && page <= last); }
function withRow<T>(row: Row, action: () => T): T {
  try { return action(); } catch (error) {
    if (error instanceof LoaderError) rowFail(row, error.message);
    rowFail(row, "Could not read or inspect input");
  }
}
async function withRowAsync(row: Row, action: () => Promise<void>) {
  try { await action(); } catch (error) { withRow(row, () => { throw error; }); }
}
// Wrangler's installed image library; no package is added to the loader or Worker.
function imageLibrary() {
  return createRequire(createRequire(import.meta.url).resolve("wrangler"))("sharp");
}
// sharp packs the PNG and its bytes can change with its version, so the version stands beside Poppler's wherever that one is named.
let packerVersion: string | undefined;
function packer(): string { return packerVersion ??= imageLibrary().versions.sharp; }
// Draws the whole crop box, as a viewer shows it. Poppler can report syntax problems and still draw the page.
function drawPage(pdf: string, page: string, dpi: number, output: string, png: boolean) {
  const result = spawnSync("pdftoppm", ["-f", page, "-l", page, ...png ? ["-png"] : [], "-r", String(dpi), "-cropbox", "-singlefile", pdf, output], { encoding: "utf8" });
  const error = result.stderr?.split("\n").map(line => line.trim()).find(line => line && !/^Syntax (Warning|Error)\b/.test(line));
  if (result.status !== 0 || error) fail(`page ${page}: pdftoppm reported an error rendering the page${error ? ": " + error : ""}`);
  const path = output + (png ? ".png" : ".ppm");
  if (!existsSync(path) || !lstatSync(path).size) fail(`page ${page}: pdftoppm produced no ${png ? "PNG" : "image"}`);
  const body = readFileSync(path);
  rmSync(path);
  return body;
}
// Poppler spends some 95% of a page's time compressing its PNG. It draws the pixels here and sharp writes the same ones, losslessly.
async function pngOf(ppm: Buffer, page: string): Promise<Buffer> {
  const header = /^P6\s(\d+)\s(\d+)\s255\s/.exec(ppm.subarray(0, 40).toString("latin1"));
  const width = Number(header?.[1]), height = Number(header?.[2]), pixels = ppm.subarray(header?.[0].length ?? 0);
  if (!header || pixels.length !== width * height * 3) fail(`page ${page}: pdftoppm produced an incomplete image`);
  return imageLibrary()(pixels, { raw: { width, height, channels: 3 }, limitInputPixels: false }).png({ compressionLevel: 6, adaptiveFiltering: true }).toBuffer();
}

function prepareLists(options: Options, rows: Row[]) {
  const folder = join(options.checkout, "projects", options.project);
  if (rows.length) withRow(rows[0], () => noSymlink(folder));
  const existing = existsSync(folder) ? readdirSync(folder).filter(name => name.endsWith(".yaml")).map(name => name.slice(0, -5)) : [];
  const seen = new Set<string>();
  return rows.map(row => withRow(row, () => {
    if (!publicationName(row.file) || row.file.includes("/")) fail("File name fails publication path rules (1 to 100 bytes, no leading dot, dot-dot, control or backslash)");
    const lower = row.file.toLowerCase();
    if (seen.has(lower) || existing.some(name => name !== row.file && name.toLowerCase() === lower)) fail("File names collide by case or duplicate name");
    seen.add(lower);
    try { if (!["http:", "https:"].includes(new URL(row.url).protocol)) fail("Holder URL must use HTTP(S)"); }
    catch { fail("Holder URL must use HTTP(S)"); }
    const path = listPath(options.project, row.file), destination = join(options.checkout, path);
    noSymlink(destination);
    const original = existsSync(destination) ? readFileSync(destination, "utf8") : null;
    let previous: PageList | null = null;
    if (original !== null) {
      const checked = validatePageList(path, original, null, true, { repository: repository(options.env) });
      if (!checked.ok) fail(checked.error);
      previous = checked.value;
    }
    if (row.pages && (!/^[1-9]\d*$/.test(row.pages) || !Number.isSafeInteger(Number(row.pages)))) fail("pages must be a positive integer count");
    const count = row.pages ? Number(row.pages) : previous?.page_count;
    const held = ranges(row.held, count), checked = ranges(row.checked, count), linked = ranges(row.linked, count);
    // A linked page's scan is a holder link where the others are shown; under any other --scan the column means nothing.
    if (linked.length && options.scan !== "shown") fail("linked pages need --scan shown");
    // Linking never releases a hold: the run's --text held would hold every page, so a linked page is refused.
    if (linked.length && options.text === "held") fail("linked pages publish their text; --text held would hold them");
    const doc = parseDocument(original ?? "");
    if (!previous) {
      for (const [key, value] of Object.entries({ file: row.file, holder_url: row.url, file_sha256: null,
        page_count: count ?? 1, scan: options.scan, text: options.text, pages: [] })) doc.set(key, value);
    }
    const list = (previous ? structuredClone(previous) : doc.toJS()) as PageList;
    // The inventory's address wins, so a corrected holder link (such as http:// to https://) reaches the list.
    list.holder_url = row.url;
    const applyHolds = (count: number) => {
      ranges(row.held, count); ranges(row.checked, count); ranges(row.linked, count);
      list.page_count = count;
      list.pages = Array.from({ length: count }, (_, i) => ({ ...previous?.pages.find(entry => entry.page === i + 1), page: i + 1 }));
      for (const entry of list.pages) {
        if (contains(held, entry.page)) entry.text = "held";
        // A linked page publishes its text and links the holder's scan, so nothing from it is uploaded, stored or checked.
        if (contains(linked, entry.page)) {
          if (contains(held, entry.page)) fail(`page ${entry.page} is both held and linked`);
          // An existing list's hold (its default or the page's exception) stays: linking never releases a hold.
          if (effectivePage(list, entry).text === "held") fail(`page ${entry.page} is linked but its text is held; linking never releases a hold`);
          entry.scan = "holder_link";
        }
        // A held page's scan is never uploaded, whether the held column, an exception or the default holds it.
        const use = effectivePage(list, entry);
        if (use.text === "held" && use.scan === "shown") entry.scan = "none";
        if (effectivePage(list, entry).scan !== "shown") {
          delete entry.sha256;
          delete entry.read_sha256;
          delete entry.page_sha256;
          delete entry.small_sha256;
        }
      }
    };
    if (count) applyHolds(count);
    const shown = count ? list.pages.some(entry => effectivePage(list, entry).scan === "shown") : list.scan === "shown";
    if (!shown && !row.pages) fail("Link-only files require a pages count");
    if (shown && options.inventory && !row.source) fail("Shown inventory pages require a local source");
    return { row, path, destination, original, previous, doc, list, checked, linked, applyHolds, shown, images: [] as Image[], copies: [] as Image[], flagged: [] as number[], rendered: new Map<number, { reason: Reason; note: string; packed: boolean }>(), commented: false, yaml: "", pdf: undefined as string | undefined, scans: [] as (PageScan | LoaderError)[] };
  }));
}
type Plan = ReturnType<typeof prepareLists>[number];

function poppler(command: string, args: string[]) {
  try { return execFileSync(command, args, { encoding: "utf8", stdio: "pipe", maxBuffer: 256 * 1024 * 1024 }); }
  catch { fail(`${command} could not inspect the source`); }
}
type Stencil = { width: number; height: number; fill: boolean; render: string[] };
// Report order (decisions 419, 421 and 428). inspectPage chooses one reason before the render check.
const reasons = ["multiple-images", "jpx-jbig2", "no-image", "tiny-stencil", "coverage", "soft-mask", "stencil", "drawn-over"] as const;
type Reason = typeof reasons[number];
const tinyStencil = 16;
type PageScan = { name: string } | Stencil | { reason: Reason; note: string };
// Poppler's version, read once, goes into the dry run's report, each rendered page's list comment and a refusal.
let rendererVersion: string | undefined;
function renderer() {
  rendererVersion ??= /^pdftoppm version (\S+)/m.exec(spawnSync("pdftoppm", ["-v"], { encoding: "utf8" }).stderr ?? "")?.[1] ?? fail("pdftoppm did not report its version");
  return rendererVersion;
}
// Whole-file problems stop at once; each page gets its scan or the refusal, raised only for a shown page (readSource).
function inspectImages(pdf: string, render: boolean): (PageScan | LoaderError)[] {
  const info = poppler("pdfinfo", ["-f", "1", "-l", "2147483647", pdf]);
  const count = Number(/^Pages:\s+(\d+)$/m.exec(info)?.[1]);
  if (!Number.isSafeInteger(count) || count < 1) fail("page 1: no valid PDF page count");
  const sizes = new Map<number, [number, number]>();
  for (const match of info.matchAll(/^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+) pts/gm)) sizes.set(Number(match[1]), [Number(match[2]), Number(match[3])]);
  const rows = new Map<number, string[][]>();
  for (const line of poppler("pdfimages", ["-list", pdf]).trimEnd().split("\n").slice(2)) {
    const columns = line.trim().split(/\s+/), page = Number(columns[0]);
    if (!Number.isInteger(page) || page < 1 || page > count) fail(`page ${columns[0]}: outside 1..${count}`);
    rows.set(page, [...rows.get(page) ?? [], columns]);
  }
  return Array.from({ length: count }, (_, i) => {
    try { return inspectPage(i + 1, rows.get(i + 1) ?? [], sizes.get(i + 1), render); }
    catch (error) { if (error instanceof LoaderError) return error; throw error; }
  });
}
function inspectPage(page: number, rows: string[][], size: [number, number] | undefined, render: boolean): PageScan {
  // Decision 360 takes a matching CCITT stencil at its own resolution, even with --render.
  // Extent in points along the image's own axes; a quarter turn shows as the swapped pairing.
  const extent = (columns: string[]) => [Number(columns[3]) / Number(columns.at(-4)) * 72, Number(columns[4]) / Number(columns.at(-3)) * 72];
  const covers = ([across, down]: number[], [width, height]: number[]) => Math.abs(across - width) <= .03 * width && Math.abs(down - height) <= .03 * height;
  const stencil = rows.at(-1), fill = rows.length === 2 && rows[0][2] === "image" && rows[0][3] === "1" && rows[0][4] === "1" && ["jpeg", "image", "ccitt"].includes(rows[0][8]);
  if (size?.every(n => n > 0) && stencil?.[2] === "stencil" && stencil[8] === "ccitt" && (rows.length === 1 || fill)) {
    const [width, height] = [Number(stencil[3]), Number(stencil[4])], swapped: [number, number] = [size[1], size[0]];
    // The pairing must hold for every row, so a near-square page cannot pick one the 1×1 image fails.
    const turn = ([["direct", size], ["swapped", swapped]] as const).find(([, box]) => rows.every(columns => covers(extent(columns), box)))?.[0];
    const fits = [size, swapped].some(([w, h]) => extent(stencil)[0] <= 1.03 * w && extent(stencil)[1] <= 1.03 * h);
    if (turn || (!fill && fits)) {
      // A covering stencil lands sample for sample at its own size; a smaller one keeps its page at its resolution.
      const render = turn ? ["-scale-to-x", String(turn === "direct" ? width : height), "-scale-to-y", String(turn === "direct" ? height : width)]
        : ["-r", String(Math.max(Number(stencil.at(-4)), Number(stencil.at(-3))))];
      return { width, height, fill, render };
    }
  }
  // Only the opt-in path looks ahead. Otherwise the first refusal in pdfimages order still wins.
  if (render) {
    const stencils = rows.filter(columns => columns[2] === "stencil");
    if (stencils.length) {
      if (stencils.every(columns => Number(columns[3]) * Number(columns[4]) <= tinyStencil)) {
        return { reason: "tiny-stencil", note: `tiny stencils of at most ${tinyStencil} samples` };
      }
      return { reason: "stencil", note: "stencil outside the CCITT page rule" };
    }
    if (rows.some(columns => columns[2] === "smask")) return { reason: "soft-mask", note: "image with a soft mask" };
  }
  const refuse = (reason: Reason, note: string, message: string): PageScan => render ? { reason, note } : fail(message);
  let image: { name: string; object: string } | undefined, uncovered = false;
  for (const columns of rows) {
    const [, number, type, width, height, , , , encoding] = columns;
    // A second placement of the same embedded stream is caught by the render check.
    const object = columns.slice(10, 12).join(" ");
    if (image && image.object !== object) return refuse("multiple-images", "multiple embedded images", `page ${page}: multiple embedded images`);
    if (type === "image" && ["jpx", "jbig2"].includes(encoding)) return refuse("jpx-jbig2", `${encoding} image`, `page ${page}: unsupported ${type} encoding ${encoding}`);
    if (type !== "image" || !["jpeg", "image", "ccitt"].includes(encoding)) fail(`page ${page}: unsupported ${type} encoding ${encoding}`);
    if (image) continue;
    if (!size || !size.every(n => n > 0)) fail(`page ${page}: missing page size`);
    // With --render, an image that does not match its page (FAA's and Australia's cover a MediaBox around a smaller CropBox) is drawn
    // whole at the CropBox, which loses nothing; it is the page's reason only when nothing else refuses it (decision 421).
    if (!covers(extent(columns), size)) { if (!render) fail(`page ${page}: image does not cover its page within 3%`); uncovered = true; }
    image = { name: `p-${number.padStart(3, "0")}.${encoding === "jpeg" ? "jpg" : "png"}`, object };
  }
  if (!image) return refuse("no-image", "no embedded image", `page ${page}: missing embedded image`);
  if (uncovered) return { reason: "coverage", note: "image does not cover its page" };
  return { name: image.name };
}
function visibleDrawing(svg: string, stencil?: Stencil) {
  return drawingNote(svg, stencil) !== undefined;
}
function drawingNote(svg: string, stencil?: Stencil) {
  const stack: { name: string; mask?: string }[] = [];
  // Poppler emits XML, with quoted attributes. Ignore definitions but list visible drawing in order, and each mask's drawing.
  const sizes = new Map([...svg.matchAll(/<image\b[^>]*>/g)].map(match => [/\bid=["']([^"']+)["']/.exec(match[0])?.[1],
    `${/\bwidth=["']([^"']+)["']/.exec(match[0])?.[1]}x${/\bheight=["']([^"']+)["']/.exec(match[0])?.[1]}`]));
  const drawn: string[] = [], masks = new Map<string, string[]>();
  for (const match of svg.matchAll(/<!--[\s\S]*?-->|<\/?([\w:-]+)\b[^>]*>/g)) {
    const tag = match[0], name = match[1]?.split(":").at(-1);
    if (!name) continue;
    if (tag.startsWith("</")) { stack.pop(); continue; }
    const href = /\b(?:xlink:)?href=["']([^"']*)["']/.exec(tag)?.[1];
    const item = name === "path" || (name === "use" && href?.startsWith("#glyph")) ? "draw" : name === "rect" ? "rect"
      : name === "image" ? `image ${sizes.get(/\bid=["']([^"']+)["']/.exec(tag)?.[1]) ?? "?"}`
      : name === "use" && href?.startsWith("#") && sizes.has(href.slice(1)) ? `image ${sizes.get(href.slice(1))}` : name === "use" ? "use" : null;
    const mask = stack.findLast(parent => parent.name === "mask")?.mask;
    const masked = stack.filter(parent => parent.mask !== undefined && parent.name !== "mask").map(parent => parent.mask).join(",");
    // Inside a mask, a group carrying its own mask is recorded too, so it cannot hide ink.
    if (item && mask !== undefined) masks.set(mask, [...masks.get(mask) ?? [], masked ? `masked ${masked} ${item}` : item]);
    else if (item && !stack.some(parent => ["defs", "symbol", "clipPath"].includes(parent.name))) drawn.push(masked ? `masked ${masked} ${item}` : item);
    if (!tag.endsWith("/>")) stack.push({ name, mask: name === "mask" ? /\bid=["']([^"']+)["']/.exec(tag)?.[1] ?? "" : /\bmask=["']url\(#([^)"']+)\)["']/.exec(tag)?.[1] });
  }
  // As before for other pages: any drawing, or a second image. A `use` of anything else is not counted there.
  if (!stencil) {
    const seen = drawn.map(item => item.replace(/^masked \S+ /, "")).filter(item => item !== "use");
    if (seen.some(item => !item.startsWith("image "))) return "extra visible drawing";
    return seen.length > 1 ? "image drawn more than once" : undefined;
  }
  // A stencil page draws its 1×1 image, if it has one, then one rectangle under exactly one mask that draws only the stencil.
  const fill = /^masked ([^ ,]+) rect$/.exec(drawn.at(-1) ?? "")?.[1] ?? "";
  if (drawn.join("|") !== [...stencil.fill ? ["image 1x1"] : [], `masked ${fill} rect`].join("|")
    || masks.get(fill)?.join("|") !== `image ${stencil.width}x${stencil.height}`) return "unexpected drawing on a stencil page";
}
function renderCheck(plan: Plan, pdf: string, page: number) {
  const scan = plan.scans[page - 1];
  const output = join(dirname(pdf), `render-${page}.svg`);
  poppler("pdftocairo", ["-svg", "-f", String(page), "-l", String(page), pdf, output]);
  const note = drawingNote(readFileSync(output, "utf8"), "render" in scan ? scan : undefined);
  return contains(plan.checked, page) ? undefined : note;
}

async function readSource(plan: Plan, options: Options, dir: string) {
  if (!plan.shown) { plan.list.file_sha256 = null; return; }
  let extension = extname(plan.row.source).toLowerCase(), bytes: Buffer;
  if (plan.row.source) {
    withRow(plan.row, () => noSymlink(plan.row.source));
    if (![".pdf", ".jpg", ".jpeg", ".png"].includes(extension)) rowFail(plan.row, `Unsupported source type ${extension || "(no extension)"}`);
    bytes = withRow(plan.row, () => readFileSync(plan.row.source));
  } else {
    // Only the historical single-file mode downloads; inventory rows use local sources.
    let response: Response;
    try { response = await fetch(plan.row.url, { redirect: "error" }); } catch { rowFail(plan.row, "Could not download holder file"); }
    if (!response.ok) rowFail(plan.row, `Holder returned HTTP ${response.status}`);
    try { bytes = Buffer.from(await response.arrayBuffer()); } catch { rowFail(plan.row, "Could not read holder response"); }
    extension = ".pdf";
  }
  const fingerprint = sha256(bytes);
  if (plan.previous?.file_sha256 && plan.previous.file_sha256 !== fingerprint) {
    fail(`The holder file changed. Check the new copy before loading it.\n${plan.row.file}: list ${plan.previous.file_sha256}, source ${fingerprint}`);
  }
  await withRowAsync(plan.row, async () => {
    // Read lazily, so a page that is not shown is never refused or rendered.
    let bodies: (() => { body: Buffer; contentType: string } | Promise<{ body: Buffer; contentType: string }>)[];
    let pdf: string | undefined;
    if (extension === ".pdf") {
      pdf = join(dir, "source.pdf");
      writeFileSync(pdf, bytes);
      plan.scans = inspectImages(pdf, options.render !== undefined);
      poppler("pdfimages", ["-j", "-png", pdf, join(dir, "p")]);
      bodies = plan.scans.map((scan, i) => async () => {
        if (scan instanceof LoaderError) throw scan;
        // With --render the check decides which bytes to hash, price and store. Never check a whole-page render twice.
        if (options.render !== undefined && !("reason" in scan)) {
          const note = renderCheck(plan, pdf!, i + 1);
          if (note) scan = { reason: "drawn-over", note };
        }
        if ("name" in scan) return { body: readFileSync(join(dir, scan.name)), contentType: scan.name.endsWith(".jpg") ? "image/jpeg" : "image/png" };
        const page = String(i + 1);
        if ("reason" in scan) {
          const output = join(dir, `rendered-${page}`), recorded = plan.previous?.pages.find(entry => entry.page === i + 1)?.sha256;
          let body = await pngOf(drawPage(pdf!, page, options.render!, output, false), page);
          const drawn = sha256(body);
          // The digest the first --apply recorded is the check: a later dry run or apply must render the same bytes.
          // A list loaded before sharp packed the PNG recorded the one Poppler wrote, so a digest that differs is compared with that too.
          const packed = !recorded || recorded === drawn;
          if (!packed) body = drawPage(pdf!, page, options.render!, output, true);
          if (!packed && recorded !== sha256(body)) fail(`page ${page}: the render differs from the recorded digest. Nothing was replaced.\nlist ${recorded}, render ${drawn}, pdftoppm ${renderer()} and sharp ${packer()} at ${options.render} dpi`);
          plan.rendered.set(i + 1, { ...scan, packed });
          return { body, contentType: "image/png" };
        }
        const output = join(dir, `stencil-${page}`);
        // Render the crop box pdfinfo measured. Poppler exits 0 on a damaged CCITT stream and paints it blank, so any message refuses.
        const result = spawnSync("pdftoppm", ["-f", page, "-l", page, "-png", "-aa", "no", "-aaVector", "no", "-cropbox", "-singlefile", ...scan.render, pdf!, output], { encoding: "utf8" });
        if (result.status !== 0 || result.stderr.trim()) fail(`page ${page}: pdftoppm reported an error rendering the stencil${result.stderr.trim() ? ": " + result.stderr.trim().split("\n")[0] : ""}`);
        return { body: readFileSync(output + ".png"), contentType: "image/png" };
      });
    } else {
      const png = extension === ".png";
      if (png ? !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) : !bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) fail(`Invalid ${extension} magic bytes`);
      bodies = [() => ({ body: bytes, contentType: png ? "image/png" : "image/jpeg" })];
    }
    if ((plan.row.pages && Number(plan.row.pages) !== bodies.length) || (plan.previous && plan.previous.page_count !== bodies.length)) fail(`Page count differs: source has ${bodies.length} pages`);
    plan.applyHolds(bodies.length);
    plan.list.file_sha256 = fingerprint;
    for (const entry of plan.list.pages) {
      const use = effectivePage(plan.list, entry);
      if (use.scan !== "shown") continue;
      const { body, contentType } = await bodies[entry.page - 1]();
      entry.sha256 = sha256(body);
      plan.images.push({ page: entry.page, body, contentType, fingerprint: entry.sha256 });
    }
    // Without --render the render check still follows list validation.
    if (pdf) plan.pdf = pdf;
  });
}

function finishList(plan: Plan, options: Options) {
  withRow(plan.row, () => {
    const { list, doc, previous } = plan;
    if (list.pages.some(entry => effectivePage(list, entry).scan === "holder_link") && !holderLink(list.holder_url)) fail("Holder URL must be credential-free HTTPS for holder_link pages");
    // Set only changed scalars, preserving the parsed nodes, their comments and all per-page exceptions.
    for (const key of ["holder_url", "file_sha256", "page_count"] as const) {
      if (doc.get(key) !== list[key]) doc.set(key, list[key]);
    }
    if (!previous || options.pages) doc.set("pages", list.pages);
    else for (const entry of list.pages) {
      const oldIndex = previous.pages.findIndex(old => old.page === entry.page);
      if (oldIndex === -1) doc.addIn(["pages"], entry);
      else for (const key of ["sha256", "scan", "text", "read_sha256", "page_sha256", "small_sha256"] as const) {
        if (entry[key] === undefined) doc.deleteIn(["pages", oldIndex, key]);
        else if (doc.getIn(["pages", oldIndex, key]) !== entry[key]) doc.setIn(["pages", oldIndex, key], entry[key]);
      }
    }
    // A rendered page says so beside its number: the scan is the page as Poppler drew it, not the holder's embedded image.
    // A list written by this run holds plain values, which carry no comment until they become nodes.
    if (plan.rendered.size && !isSeq(doc.get("pages"))) doc.set("pages", doc.createNode(doc.get("pages")));
    for (const [page, scan] of plan.rendered) {
      // The document keeps the operator's order (a list may hold page 2 before page 1), so find the entry by its number.
      const pages = doc.get("pages") as YAMLSeq, index = pages.items.findIndex(item => (isMap(item) ? item.get("page") : (item as PageEntry | undefined)?.page) === page);
      if (index === -1) fail(`page ${page}: no list entry for the rendered page`);
      if (!isNode(pages.items[index])) pages.items[index] = doc.createNode(pages.items[index]);
      const node = doc.getIn(["pages", index, "page"], true) as Scalar | undefined;
      const note = `rendered by pdftoppm ${renderer()} at ${options.render} dpi${scan.packed ? `, packed by sharp ${packer()}` : ""}: ${scan.note}`;
      if (node && !node.comment?.includes(note)) { node.comment = `${node.comment ? node.comment + ";" : ""} ${note}`; plan.commented = true; }
    }
    // An untouched document is kept byte for byte, even if the operator used unusual YAML formatting; a new note is a change.
    plan.yaml = plan.original !== null && !plan.commented && JSON.stringify(previous) === JSON.stringify(list) ? plan.original : doc.toString();
    const checked = validatePageList(plan.path, plan.yaml, previous, true, { repository: repository(options.env) });
    if (!checked.ok) fail(checked.error);
  });
}
function renderChecks(plans: Plan[], options: Options) {
  for (const plan of plans) withRow(plan.row, () => {
    if (!plan.pdf) return;
    for (const image of plan.images) {
      const entry = plan.list.pages.find(entry => entry.page === image.page)!;
      if (effectivePage(plan.list, entry).text === "held" || !renderCheck(plan, plan.pdf, image.page)) continue;
      plan.flagged.push(image.page);
      if (options.apply) fail(`page ${image.page} is flagged by the render check`);
    }
  });
}

function adoptCopy(stored: Awaited<ReturnType<typeof head>>, plan: Plan, image: Image) {
  const size = image.copy!, field = size === "page" ? "page_sha256" : "small_sha256";
  const fingerprint = stored.fingerprint;
  if (!fingerprint || !/^[0-9a-f]{64}$/.test(fingerprint)) fail(`page ${image.page}: stored ${size} copy has no sha256 metadata`);
  const expected = plan.previous?.pages.find(entry => entry.page === image.page)?.[field];
  if (expected !== undefined && fingerprint !== expected) fail(`page ${image.page}: stored ${size} copy ${fingerprint}, list ${expected}`);
  plan.list.pages.find(entry => entry.page === image.page)![field] = fingerprint;
}
async function displayCopies(plans: Plan[], options: Options, dir: string, client: Client | null, endpoint: string) {
  // Every stored copy is checked before applyPlans can upload anything or write any list.
  const sizes = [["page", 1000, "page_sha256"], ["small", 240, "small_sha256"]] as const;
  for (const plan of plans) {
    const needed: { copy: Image; width: number; field: "page_sha256" | "small_sha256" }[] = [];
    for (const image of plan.images) {
      for (const [size, width, field] of sizes) {
        const copy: Image = { ...image, copy: size };
        if (client) {
          const stored = await head(client, objectUrl(options, endpoint, plan.row.file, image.page) + "." + size);
          if (stored.exists) { adoptCopy(stored, plan, copy); continue; }
        }
        needed.push({ copy, width, field });
      }
    }
    const folder = join(dir, String(plan.row.number));
    try {
      // One pdftoppm call per size over the pages that need it; its file names carry the page number.
      const rendered = new Map<string, Buffer>();
      // A rendered page's copies come from its scan, so they show the same crop box and nothing the holder cropped out.
      const fromScan = (page: number) => !plan.pdf || plan.rendered.has(page);
      if (plan.pdf) for (const [size, width] of sizes) {
        const pages = needed.filter(item => item.copy.copy === size && !fromScan(item.copy.page)).map(item => item.copy.page);
        if (pages.length === 0) continue;
        poppler("pdftoppm", ["-f", String(Math.min(...pages)), "-l", String(Math.max(...pages)), "-jpeg", "-jpegopt", "quality=80,optimize=y",
          "-scale-to-x", String(width), "-scale-to-y", "-1", plan.pdf, join(folder, `copy-${size}`)]);
        for (const name of readdirSync(folder)) {
          const match = new RegExp(`^copy-${size}-(\\d+)\\.jpg$`).exec(name);
          if (match) rendered.set(`${size}:${Number(match[1])}`, readFileSync(join(folder, name)));
        }
      }
      for (const item of needed) {
        if (!fromScan(item.copy.page)) {
          const body = rendered.get(`${item.copy.copy}:${item.copy.page}`);
          if (!body) throw new Error("missing copy");
          item.copy.body = body;
        } else {
          item.copy.body = await imageLibrary()(item.copy.body).flatten({ background: "#ffffff" }).resize({ width: item.width }).jpeg({ quality: 80 }).toBuffer();
        }
      }
    } catch (error) {
      if (error instanceof LoaderError) rowFail(plan.row, error.message);
      rowFail(plan.row, "Could not render display copy");
    }
    for (const { copy, field } of needed) {
      copy.fingerprint = sha256(copy.body);
      copy.contentType = "image/jpeg";
      plan.list.pages.find(entry => entry.page === copy.page)![field] = copy.fingerprint;
      plan.copies.push(copy);
    }
  }
}
// One digest of what a --render batch loads, in inventory and page order: the dpi, each file's SHA-256 and each shown page's scan.
function batchFingerprint(plans: Plan[], options: Options) {
  return sha256([`dpi ${options.render}`, ...plans.flatMap(plan => [`file ${plan.row.file} ${plan.list.file_sha256 ?? "-"}`,
    ...plan.images.map(image => `page ${image.page} ${image.fingerprint}`)])].join("\n"));
}
function printPlan(plans: Plan[], options: Options, storedHeads = 0) {
  const lists = { new: 0, changed: 0, unchanged: 0 };
  const pages = { shown: 0, holder_link: 0, none: 0, publish: 0, held: 0 };
  let bytes = 0, uploads = 0, copies = 0, copyBytes = 0;
  for (const plan of plans) {
    lists[plan.original === null ? "new" : plan.yaml === plan.original ? "unchanged" : "changed"]++;
    for (const entry of plan.list.pages) { const use = effectivePage(plan.list, entry); pages[use.scan]++; pages[use.text]++; }
    for (const image of plan.images) { bytes += image.body.length; uploads++; }
    for (const image of plan.copies) { copyBytes += image.body.length; copies++; }
  }
  console.log(`lists new=${lists.new} changed=${lists.changed} unchanged=${lists.unchanged}`);
  console.log(`pages shown=${pages.shown} holder_link=${pages.holder_link} none=${pages.none} publish=${pages.publish} held=${pages.held}`);
  console.log(`upload pages=${uploads} bytes=${bytes} copies=${copies} copy_bytes=${copyBytes}`);
  console.log(`requests head=${storedHeads + 2 * (uploads + copies)} put=${uploads + copies}`);
  const seen = new Map<string, string>();
  for (const plan of plans) {
    if (!plan.list.pages.some(page => effectivePage(plan.list, page).scan === "shown")) console.log(`link-only ${plan.row.file} pages=${plan.list.page_count}`);
    const linked = plan.list.pages.filter(page => contains(plan.linked, page.page)).length;
    if (linked) console.log(`linked ${plan.row.file} pages=${linked}`);
    for (const page of plan.flagged) console.log(`flagged ${plan.row.file} p${page}`);
    if (plan.rendered.size) {
      const counts = reasons.map(reason => `${reason}=${[...plan.rendered.values()].filter(value => value.reason === reason).length}`).join(" ");
      console.log(`rendered ${plan.row.file} pages=${plan.rendered.size} ${counts} dpi=${options.render} pdftoppm=${renderer()}${[...plan.rendered.values()].some(value => value.packed) ? ` sharp=${packer()}` : ""}`);
    }
    for (const image of plan.images) {
      const label = `${plan.row.file} p${image.page}`, first = seen.get(image.fingerprint);
      if (first) console.log(`repeated ${label} = ${first}`);
      else seen.set(image.fingerprint, label);
    }
    if (plan.yaml !== plan.original) console.log(`write ${plan.path}`);
  }
  if (options.render !== undefined) console.log(`fingerprint ${batchFingerprint(plans, options)}`);
}
function objectUrl(options: Options, endpoint: string, file: string, page: number) {
  return `${endpoint.replace(/\/$/, "")}/stillalone-scans-${options.env}/scans/${options.project}/${encodeURIComponent(file)}/${pageId(page)}`;
}
export async function head(client: Client, url: string) {
  const response = await safeFetch(client.fetch.bind(client), url, { method: "HEAD", redirect: "error" });
  await response.body?.cancel();
  if (response.status !== 200 && response.status !== 404) fail(`HEAD returned HTTP ${response.status}`);
  return { exists: response.status === 200, fingerprint: response.headers.get("x-amz-meta-sha256"), holderFingerprint: response.headers.get("x-amz-meta-holder_sha256") };
}
// The opening and originals checks and list batch apply send their HEADs eight pages at a time
// (speed-up-load-checks, speed-up-list-apply).
const CHECK_CONCURRENCY = 8;
// The originals check reads a copy that failed once more, 5 s later, before it counts: in each full Blue Book check
// (runs 3 to 5, 13 Dec) R2 failed a few of ~515,000 HEADs, on different pages each run, and those pages read clean after.
const COPY_RECHECK_MS = 5000;
// Runs `task` on up to eight items at once and returns the results in item order. After an error no new item
// starts; the ones in flight finish and the first error in item order is thrown, as a one-at-a-time loop would.
async function inOrder<T, R>(items: T[], task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length), errors = new Map<number, unknown>();
  let next = 0;
  async function worker() {
    while (next < items.length && !errors.size) {
      const index = next++;
      try { results[index] = await task(items[index]); } catch (error) { errors.set(index, error); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CHECK_CONCURRENCY, items.length) }, worker));
  if (errors.size) throw errors.get(Math.min(...errors.keys()));
  return results;
}
export async function put(client: Client, url: string, body: ArrayBuffer, contentType: string, fingerprint: string): Promise<Response> {
  const response = await safeFetch(client.fetch.bind(client), url, { method: "PUT", redirect: "error", body,
    headers: { "If-None-Match": "*", "Content-Type": contentType, "x-amz-meta-sha256": fingerprint } });
  await response.body?.cancel();
  return response;
}
function compareStored(stored: Awaited<ReturnType<typeof head>>, plan: Plan, image: Image) {
  if (stored.fingerprint !== image.fingerprint) fail(`The saved scan differs. Nothing was replaced.\n${plan.row.file} page ${image.page}: stored ${stored.fingerprint && /^[0-9a-f]{64}$/.test(stored.fingerprint) ? stored.fingerprint : "(missing or invalid sha256)"}, extracted ${image.fingerprint}`);
}
function atomicList(plan: Plan) {
  noSymlink(plan.destination);
  mkdirSync(dirname(plan.destination), { recursive: true });
  const pending = plan.destination + "." + randomUUID();
  try {
    writeFileSync(pending, plan.yaml, { flag: "wx" });
    renameSync(pending, plan.destination);
  } finally { rmSync(pending, { force: true }); }
}
async function applyPlans(plans: Plan[], options: Options, client: Client | null, endpoint: string, start: number) {
  let uploaded = 0, skipped = 0, bytes = 0, copies = 0, copyBytes = 0;
  async function store(plan: Plan, image: Image) {
    const url = objectUrl(options, endpoint, plan.row.file, image.page) + (image.copy ? "." + image.copy : "");
    if (!image.copy) {
      const stored = await head(client!, url);
      if (stored.exists) { compareStored(stored, plan, image); skipped++; return; }
    }
    const response = await put(client!, url, new Uint8Array(image.body).buffer, image.contentType, image.fingerprint);
    if (response.status === 412) {
      const raced = await head(client!, url);
      if (!raced.exists) fail("Conditional PUT lost a race but no stored scan was found");
      if (image.copy) adoptCopy(raced, plan, image);
      else { compareStored(raced, plan, image); skipped++; }
      return;
    }
    if (!response.ok) fail(`page ${image.page}: PUT returned HTTP ${response.status}`);
    if (image.copy) { copies++; copyBytes += image.body.length; }
    else { uploaded++; bytes += image.body.length; }
  }
  // Each file's objects go up eight at a time (parallel-load-uploads, Fred C47a): its scans first, then its copies,
  // so a scan that differs still stops the run before a copy made from it is stored; files stay one after another,
  // so a stopped batch keeps the lists of the files before it, as before.
  for (const plan of plans) {
    await inOrder(plan.images, image => store(plan, image));
    await inOrder(plan.copies, image => store(plan, image));
    finishList(plan, options);
    if (plan.yaml !== plan.original) atomicList(plan);
  }
  console.log(`pages=${plans.reduce((n, plan) => n + plan.list.page_count, 0)} bytes=${bytes} uploaded=${uploaded} skipped=${skipped} copies=${copies} copy_bytes=${copyBytes} seconds=${((performance.now() - start) / 1000).toFixed(2)}`);
}

// All callers reach this after the endpoint, origin, fetched-main and checkout checks.
async function bucketClient(options: Options, api: string, endpoint: string) {
  const client = await scansClient(api, options.env);
  if (options.env === "production") await productionProbes(client, endpoint);
  return client;
}
const copyFields = [["", "sha256"], [".read", "read_sha256"], [".page", "page_sha256"], [".small", "small_sha256"]] as const;
function fetchRecords(options: Options) {
  return readFetchRecords({ pages: options.pages!, originals: options.originals!, missing: options.missing, only: options.only });
}
async function recordLists(options: Options, rows: Row[], api: string, endpoint: string) {
  const input = fetchRecords(options);
  const { saved } = readCopiesRecord(options.copiesRecord!, new Map(input.pages.map(page => [page.key, page])));
  const plans = prepareLists(options, rows);
  let heads = 0;
  for (const plan of plans) withRow(plan.row, () => {
    const pages = input.pages.filter(page => page.record === plan.row.file);
    plan.list.scan = "shown"; plan.list.text = "publish";
    plan.doc.set("scan", "shown"); plan.doc.set("text", "publish");
    plan.list.pages = pages.map((page): PageEntry => {
      if (!holderLink(page.url)) fail(`Invalid page holder address ${page.key}`);
      if (input.missing.has(page.key)) return { page: page.position, holder_url: page.url, scan: "none", text: "held" };
      const copy = saved.get(page.key), original = input.originals.get(page.key);
      if (!copy || !original) fail(`Page has no fetched copies record ${page.key}`);
      if (copy.holder_sha256 !== original.sha256) fail(`Copies holder digest differs from manifest ${page.key}`);
      heads += 4;
      return { page: page.position, holder_url: page.url, holder_sha256: original.sha256,
        sha256: copy.sha256, read_sha256: copy.read_sha256, page_sha256: copy.page_sha256, small_sha256: copy.small_sha256 };
    });
    plan.list.file_sha256 = sha256(plan.list.pages.map(page => (page.holder_sha256 ?? "-") + "\n").join(""));
    const file = new Scalar(plan.row.file); file.type = "QUOTE_DOUBLE";
    plan.doc.set("file", file);
    finishList(plan, options);
  });
  printPlan(plans, options, heads);
  for (const plan of plans) {
    const pages = input.pages.filter(page => page.record === plan.row.file);
    console.log(`holders ${plan.row.file} first=${pages[0].key.split("/").at(-1)} last=${pages.at(-1)!.key.split("/").at(-1)}`);
    for (const page of pages) if (input.missing.has(page.key)) console.log(`404 ${page.key}`);
  }
  if (!options.apply) return;
  const client = heads ? await bucketClient(options, api, endpoint) : null;
  // Inspect the entire batch before writing the first list; this mode never uploads. Eight pages at a time; a
  // differing copy throws inside its page, so the first failure in page order stops the batch, as before.
  const shown = plans.flatMap(plan => plan.list.pages.filter(page => effectivePage(plan.list, page).scan === "shown").map(page => ({ plan, page })));
  await inOrder(shown, async ({ plan, page }) => {
    for (const [suffix, field] of copyFields) {
      const stored = await head(client!, objectUrl(options, endpoint, plan.row.file, page.page) + suffix);
      if (!stored.exists || stored.fingerprint !== page[field]) fail(`Stored copy differs ${plan.row.file}/${pageId(page.page)}${suffix}`);
    }
  });
  for (const plan of plans) if (plan.yaml !== plan.original) atomicList(plan);
}

// R2's LIST response is XML: decode entities only after separating the element text.
function xmlText(text: string) {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
    if (entity.startsWith("#")) return String.fromCodePoint(parseInt(entity.slice(entity[1] === "x" ? 2 : 1), entity[1] === "x" ? 16 : 10));
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[entity];
  });
}
async function originalKeys(client: Client, endpoint: string) {
  const keys = new Set<string>(), tokens = new Set<string>();
  let token: string | undefined;
  do {
    const query = new URLSearchParams({ "list-type": "2" });
    if (token !== undefined) query.set("continuation-token", token);
    const response = await safeFetch(client.fetch.bind(client), `${endpoint}/stillalone-bluebook-originals?${query}`, { method: "GET", redirect: "error" });
    if (!response.ok) { await response.body?.cancel(); fail(`Originals LIST returned HTTP ${response.status}`); }
    let xml: string;
    try { xml = await response.text(); } catch { fail("Could not read originals LIST"); }
    if (!/<ListBucketResult(?:\s[^>]*)?>/.test(xml) || !/<\/ListBucketResult>/.test(xml)) fail("Invalid originals LIST response");
    for (const match of xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)) {
      const key = xmlText(match[1]);
      if (key.startsWith("_manifest/")) continue;
      if (keys.has(key)) fail(`Duplicate originals bucket key ${key}`);
      keys.add(key);
    }
    const next = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml);
    token = next ? xmlText(next[1]) : undefined;
    if (!token && !/<IsTruncated>\s*false\s*<\/IsTruncated>/.test(xml)) fail("Originals LIST ended without IsTruncated false");
    if (token !== undefined && (!token || tokens.has(token))) fail("Originals LIST repeated its continuation token");
    if (token !== undefined) tokens.add(token);
  } while (token !== undefined);
  return keys;
}
async function originalsCheck(options: Options, main: string, api: string, endpoint: string) {
  console.log(`index commit ${main} endpoint ${endpoint}`);
  // A test endpoint can answer the LIST and HEADs itself, so an override never makes a deletion check.
  const scoped = options.env === "staging" || options.only.length > 0;
  const partial = scoped || process.env.LOAD_SCANS_R2_ENDPOINT !== undefined || process.env.LOAD_SCANS_CLOUDFLARE_API !== undefined;
  if (partial) console.log("partial, not a deletion check");
  const input = fetchRecords(options), failures = new Set<string>();
  const failure = (cause: string, name: string) => failures.add(`fail ${cause} ${name}`);
  const pages = input.pages.filter(page => !options.only.length || options.only.includes(page.record));
  const groups = new Map<string, typeof pages>();
  for (const page of pages) {
    if (!groups.has(page.record)) groups.set(page.record, []);
    groups.get(page.record)!.push(page);
  }
  const records = new Set(groups.keys());
  for (const page of pages) if (!input.originals.has(page.key) && !input.missing.has(page.key)) failure("unrecorded", page.key);
  const folder = join(options.checkout, "projects", options.project);
  noSymlink(folder);
  const blobs = new Map<string, string>(), names = new Set<string>();
  for (const entry of git(options.checkout, "ls-tree", "-r", "-z", main, "--", `projects/${options.project}/`).split("\0")) {
    if (!entry) continue;
    const match = /^(\d+) blob ([0-9a-f]+)\t([\s\S]+)$/.exec(entry);
    if (!match || !match[3].endsWith(".yaml")) continue;
    const path = match[3], name = path.slice(`projects/${options.project}/`.length, -5);
    if (match[1] !== "100644" && match[1] !== "100755") { failure("path", path); continue; }
    if (!publicationName(name) || name.includes("/") || names.has(name.toLowerCase())) { failure("path", path); continue; }
    names.add(name.toLowerCase()); blobs.set(name, match[2]);
  }
  const lists = new Map<string, PageList>();
  for (const record of records) {
    const blob = blobs.get(record);
    if (!blob) continue;
    noSymlink(join(folder, record + ".yaml"));
    const checked = validatePageList(listPath(options.project, record), git(options.checkout, "cat-file", "blob", blob), null, true, { repository: repository(options.env) });
    if (!checked.ok) { failure("list", `${record} ${checked.error}`); continue; }
    lists.set(record, checked.value);
    const expected = groups.get(record)!;
    if (checked.value.page_count !== expected.length) failure("page-count", record);
    const digest = sha256(expected.map(page => (input.originals.get(page.key)?.sha256 ?? "-") + "\n").join(""));
    if (checked.value.file_sha256 !== digest) failure("file-digest", record);
  }
  const scans = await bucketClient(options, api, endpoint), originals = await originalsClient();
  const keys = await originalKeys(originals, endpoint);
  const expected = new Set(pages.filter(page => input.originals.has(page.key)).map(page => page.key));
  for (const key of keys) {
    if (scoped && !records.has(key.split("/")[1])) continue;
    if (!expected.has(key)) failure("extra-original", key);
  }
  for (const key of expected) if (!keys.has(key)) failure("missing-original", key);
  // Pages are checked eight at a time; each page's lines are kept and printed in page order below.
  const outcomes = await inOrder(pages, async page => {
    const found: [string, string][] = [], failure = (cause: string, name: string) => { found.push([cause, name]); };
    const list = lists.get(page.record), entry = list?.pages.find(entry => entry.page === page.position);
    const name = `${page.record}/${pageId(page.position)}`, original = input.originals.get(page.key);
    if (input.missing.has(page.key)) {
      if (!list || !entry || !holderLink(page.url) || effectivePage(list, entry).scan !== "none" || effectivePage(list, entry).text !== "held" || entry.holder_url !== page.url || entry.holder_sha256 !== undefined || copyFields.some(([, field]) => entry[field] !== undefined)) failure("404", name);
      return { missing: true, found };
    }
    if (!original) return { missing: false, found };
    if (!list || !entry) { failure("missing-list", name); return { missing: false, found }; }
    if (effectivePage(list, entry).scan !== "shown") { failure("shown", name); return { missing: false, found }; }
    if (!holderLink(page.url) || entry.holder_url !== page.url) failure("holder-url", name);
    if (entry.holder_sha256 !== original.sha256) failure("holder-digest", name);
    for (const [suffix, field] of copyFields) {
      if (!entry[field]) { failure("digest", name + suffix); continue; }
      const url = objectUrl(options, endpoint, page.record, page.position) + suffix;
      const stored = async () => {
        try {
          const found = await head(scans, url);
          return found.exists && found.fingerprint === entry[field] && found.holderFingerprint === original.sha256;
        } catch (error) {
          if (!(error instanceof LoaderError)) throw error;
          return false;
        }
      };
      if (await stored()) continue;
      await new Promise(resolve => setTimeout(resolve, COPY_RECHECK_MS));
      if (!await stored()) failure("copy", name + suffix);
    }
    return { missing: false, found };
  });
  pages.forEach((page, index) => {
    if (outcomes[index].missing) console.log(`404 ${page.key}`);
    for (const [cause, name] of outcomes[index].found) failure(cause, name);
  });
  for (const message of failures) console.log(message);
  console.log(`originals check: ${failures.size ? "FAIL" : partial ? "PARTIAL" : "PASS"}`);
  if (failures.size || partial) process.exitCode = 1;
}

// Like scripts/pool.ts: inline values safely, then pass one read-only statement to wrangler.
function sqlString(value: string) { return "'" + value.replace(/'/g, "''") + "'"; }
function databaseRows<T>(env: Environment, sql: string): T[] {
  const wrangler = process.env.LOAD_SCANS_WRANGLER ?? fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
  try {
    const output = execFileSync(process.execPath, [wrangler, "d1", "execute", `stillalone-${env}`, "--env", env, "--remote", "--json", "--command", sql], {
      cwd: root, encoding: "utf8", stdio: "pipe", maxBuffer: 256 * 1024 * 1024, env: { ...process.env, WRANGLER_WRITE_LOGS: "false" },
    });
    const parsed = JSON.parse(output);
    if (!Array.isArray(parsed) || parsed[0]?.success === false || !Array.isArray(parsed[0]?.results)) fail("D1 query failed");
    return parsed[0].results;
  } catch { fail("D1 query failed"); }
}
type Unit = { id: string; file: string; document: string; holder_page: number; scan_use: string; text_use: string; holder_url: string | null; scan_sha256: string | null };
// JavaScript twin of readable in src/desk/leases.ts.
function readable(unit: Unit) { return unit.text_use === "publish" && (unit.scan_use === "shown" || (unit.scan_use === "holder_link" && unit.holder_url !== null)); }
async function readyStatus(options: Options, rows: Row[], main: string, api: string, endpoint: string) {
  const projectValue = sqlString(options.project), projectPath = `projects/${options.project}.yaml`, prefix = `projects/${options.project}/`;
  const query = <T>(sql: string) => databaseRows<T>(options.env, sql);
  const state = query<{ state: string }>(`SELECT state FROM projects WHERE id = ${projectValue}`)[0]?.state ?? "none";
  const cursor = query<{ commit: string | null }>('SELECT "commit" FROM registry_cursor WHERE id = 1')[0]?.commit ?? null;
  const accepted = new Map(query<{ path: string; blob: string }>(`SELECT path, blob FROM registry_files WHERE path = ${sqlString(projectPath)} OR substr(path, 1, ${prefix.length}) = ${sqlString(prefix)} ORDER BY path`).map(row => [row.path, row.blob]));
  const tree = new Map<string, string>();
  for (const entry of git(options.checkout, "ls-tree", "-r", "-z", main, "--", projectPath, prefix).split("\0")) {
    if (!entry) continue;
    const match = /^(\d+) blob ([0-9a-f]+)\t([\s\S]+)$/.exec(entry);
    if (match && (match[3] === projectPath || /^projects\/[^/]+\/[^/]+\.yaml$/.test(match[3]))) {
      if (match[1] === "120000") fail("Symbolic link in page list path");
      tree.set(match[3], match[2]);
    }
  }
  const differs = [...new Set([projectPath, ...tree.keys(), ...accepted.keys()])].filter(path => !tree.has(path) || tree.get(path) !== accepted.get(path));
  console.log(`state ${state}`);
  console.log(`cursor ${cursor ?? "none"} main ${main} ${cursor === main ? "equal" : "behind"}`);
  for (const path of differs) console.log(`differs ${path}`);
  const last = query<{ action: string; at: number }>(`SELECT action, at FROM events WHERE kind = 'registry' AND collection = ${projectValue} AND action IN ('draft','approved','open','paused') ORDER BY id DESC LIMIT 1`)[0];
  console.log(`last-state-change ${last?.action ?? "none"} ${last?.at ?? "none"}`);
  // Each refusal carries its time, so a refusal older than the merge being checked can be told apart.
  // A refusal a later acceptance of the same path cleared (a recheck, decision 425) is history, not a current refusal.
  const refusals = query<{ path: string; reason: string; at: number }>(`SELECT r.detail ->> '$.path' AS path, r.detail ->> '$.reason' AS reason, r.at FROM events r WHERE r.kind = 'registry' AND r.collection = ${projectValue} AND r.action = 'refused' AND NOT EXISTS (SELECT 1 FROM events a WHERE a.kind = 'registry' AND a.collection = r.collection AND a.action = 'accepted' AND a.id > r.id AND a.detail ->> '$.path' = r.detail ->> '$.path') ORDER BY r.id`);
  for (const refusal of refusals) console.log(`refused ${refusal.path} ${refusal.reason} ${refusal.at}`);
  if (!options.inventory && !options.pages) return;

  const failures = new Set<string>();
  const failure = (cause: string, name: string) => failures.add(`fail ${cause} ${name}`);
  if (state !== "approved") failure("state", state);
  if (cursor !== main) failure("cursor", cursor ?? "none");
  for (const path of differs) failure("differs", path);
  const acceptedLists = [...accepted.keys()].filter(path => path.startsWith(prefix) && path.endsWith(".yaml"));
  const inventory = new Set(rows.map(row => row.file));
  for (const row of rows) if (!accepted.has(listPath(options.project, row.file))) failure("missing-list", row.file);
  for (const path of acceptedLists) if (!inventory.has(path.slice(prefix.length, -5))) failure("missing-row", path.slice(prefix.length, -5));

  const files = query<{ id: string; cut_at: number | null }>(`SELECT id, cut_at FROM files WHERE collection = ${projectValue} ORDER BY id`);
  const units = query<Unit>(`SELECT id, file, document, holder_page, scan_use, text_use, holder_url, scan_sha256 FROM units WHERE collection = ${projectValue} ORDER BY file, holder_page`);
  const lists = new Map<string, PageList>();
  const names = [...new Set([...acceptedLists.map(path => path.slice(prefix.length, -5)), ...files.map(file => file.id.slice(options.project.length + 1)), ...rows.map(row => row.file)])];
  for (const name of names) {
    if (options.project.indexOf("-") <= 0 || !publicationName(name) || name.includes("/") || names.some(other => other !== name && other.toLowerCase() === name.toLowerCase())) failure("path", name);
  }
  for (const path of acceptedLists) {
    // Read the accepted blob, rather than an unaccepted edit in the working tree.
    if (tree.get(path) !== accepted.get(path)) continue;
    noSymlink(join(options.checkout, path));
    const checked = validatePageList(path, git(options.checkout, "cat-file", "blob", accepted.get(path)!), null, true, { repository: repository(options.env) });
    if (!checked.ok) { failure("differs", path); continue; }
    lists.set(checked.value.file, checked.value);
    if (checked.value.pages.some(page => effectivePage(checked.value, page).scan === "holder_link") && !holderLink(checked.value.holder_url)) failure("url", checked.value.file);
  }
  for (const unit of units) if (unit.scan_use === "holder_link" && !holderLink(unit.holder_url)) failure("url", unit.id.slice(options.project.length + 1));
  for (const file of files) {
    const pages = units.filter(unit => unit.file === file.id), name = file.id.slice(options.project.length + 1);
    if (!pages.some(readable)) { console.log(`note no-readable-page ${name}`); continue; }
    if (file.cut_at === null) failure("uncut", name);
    if (pages.some(page => page.document === file.id + "/d000")) failure("d000", name);
  }
  for (const [name, list] of lists) {
    const file = `${options.project}/${name}`, pages = units.filter(unit => unit.file === file);
    if (!files.some(row => row.id === file) || pages.length !== list.page_count) failure("missing-list", name);
  }
  const documents = new Set(units.map(unit => unit.document));
  for (const document of documents) {
    const pages = units.filter(unit => unit.document === document);
    if (pages.some(readable) && pages.some(unit => unit.text_use === "held")) console.log(`note mixed-document ${document}`);
  }
  const readableCount = units.filter(readable).length;
  console.log(`pages physical=${units.length} held=${units.filter(unit => unit.text_use === "held").length} readable=${readableCount} documents=${documents.size}`);
  if (!readableCount) failure("unreadable", options.project);

  const shown = [...lists.values()].flatMap(list => list.pages.filter(page => effectivePage(list, page).scan === "shown").map(page => ({ file: list.file, page: page.page, fingerprint: page.sha256, readFingerprint: page.read_sha256 })));
  if (state === "approved" && shown.length) {
    const client = await bucketClient(options, api, endpoint);
    // Eight pages at a time; the outcomes are applied in page order, and a HEAD error stops the run as before.
    const outcomes = await inOrder(shown, async page => {
      const stored = await head(client, objectUrl(options, endpoint, page.file, page.page));
      const read = page.readFingerprint ? await head(client, objectUrl(options, endpoint, page.file, page.page) + ".read") : null;
      return { scan: stored.exists && stored.fingerprint === page.fingerprint, read: !read || (read.exists && read.fingerprint === page.readFingerprint) };
    });
    shown.forEach((page, index) => {
      if (!outcomes[index].scan) failure("scan", `${page.file}/${pageId(page.page)}`);
      if (!outcomes[index].read) failure("read", `${page.file}/${pageId(page.page)}`);
    });
  }
  for (const message of failures) console.log(message);
  console.log(`opening check: ${failures.size ? "FAIL" : "PASS"}`);
  if (failures.size) process.exitCode = 1;
}

async function run() {
  if (process.argv.slice(2).some(arg => arg === "--copies" || arg.startsWith("--copies="))) { await runCopies(process.argv.slice(2)); return; }
  const start = performance.now(), options = argumentsForRun();
  const { api, endpoint } = checkTarget(options);
  const main = checkCheckout(options.checkout);
  if (options.originalsCheck) {
    try {
      checkChanges(options, []);
      await originalsCheck(options, main, api, endpoint);
    } catch (error) {
      if (!(error instanceof LoaderError)) throw error;
      console.log(`fail input ${error.message}`);
      console.log("originals check: FAIL");
      process.exitCode = 1;
    }
    return;
  }
  const rows = inventoryRows(options);
  checkChanges(options, rows);
  if (options.ready) { await readyStatus(options, rows, main, api, endpoint); return; }
  if (options.pages) { await recordLists(options, rows, api, endpoint); return; }
  const plans = prepareLists(options, rows);
  const dir = mkdtempSync(join(tmpdir(), "load-scans-"));
  try {
    for (const plan of plans) {
      const folder = join(dir, String(plan.row.number));
      mkdirSync(folder);
      await readSource(plan, options, folder);
    }
    for (const plan of plans) finishList(plan, options);
    if (options.render === undefined) renderChecks(plans, options);
    if (options.expect !== undefined && options.expect !== batchFingerprint(plans, options)) {
      fail(`The batch differs from the dry run's fingerprint. Nothing was sent.\nexpected ${options.expect}, batch ${batchFingerprint(plans, options)}`);
    }
    const client = options.apply && plans.some(plan => plan.images.length > 0) ? await bucketClient(options, api, endpoint) : null;
    await displayCopies(plans, options, dir, client, endpoint);
    for (const plan of plans) finishList(plan, options);
    printPlan(plans, options);
    if (!options.apply) return;
    await applyPlans(plans, options, client, endpoint, start);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (import.meta.main) {
  try { await run(); }
  catch (error) {
    console.error(error instanceof LoaderError ? error.message : "Could not complete scan loading");
    process.exitCode = 1;
  }
}
