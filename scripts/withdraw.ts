import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { registerHooks } from "node:module";
import type { Closed } from "../src/desk/compare.ts";
import { validatePageList, type PageList } from "../src/registry/validate.ts";

// The Worker bundler resolves the desk's extensionless imports. Node 24 needs their .ts suffix.
const desk = new URL("../src/desk/", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(desk) && /^\.\/[\w-]+$/.test(specifier)) specifier += ".ts";
    return next(specifier, context);
  },
});
const { settledText } = await import("../src/desk/rules.ts");

const root = fileURLToPath(new URL("../", import.meta.url));
const targets = {
  staging: { database: "stillalone-staging", scans: "stillalone-scans-staging", exports: "stillalone-exports-staging",
    archive: "stillaloneorg/archive-staging", index: "stillaloneorg/index-staging" },
  production: { database: "stillalone-production", scans: "stillalone-scans-production", exports: "stillalone-exports-production",
    archive: "stillaloneorg/archive", index: "stillaloneorg/index" },
} as const;
const account = "bce2723632624f142068cc982049c38c";
// src/registry/github.ts's approver. A login alone is never approval evidence.
const approver = 2853530;
const mismatch = "Archive files do not match their audit.";
const incomplete = "Withdrawal incomplete. Material remains withheld.";
const json = (value: unknown) => JSON.stringify(value, null, 1) + "\n";
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const last = (value: string) => value.slice(value.lastIndexOf("/") + 1);
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const suffixes = [".md", ".raw-1.md", ".raw-2.md", ".raw-3.md", ".audit.json", ".en.md", ".description.md"];
type Environment = keyof typeof targets;
type Scope = "document" | "pages";
type ArchiveFiles = Record<string, Uint8Array>;
type Mark = { document: string; pages: string[]; date: string; revision: number };
type FileYaml = { file: string; pages: { page: string; position: number; text: string }[];
  cut: { document: string; first: number; last: number }[]; retired: string[]; withdrawals?: Mark[] };
type Raw = { reader: string; bytes: number; sha256: string };
type AuditPage = { page: string; rule: string; raw: Raw[];
  choices: { a: [number, number]; b: [number, number]; answer: Closed["answer"]; text?: string }[] };
type EnglishBlock = { id: string; lines: [number, number]; answer?: "a" | "b" | "arbiter" | "text";
  a: string; b: string; arbiter: string; text?: string };
type Audit = { document: string; revision: number; pages: AuditPage[];
  english?: { source_pages: { page: string }[]; blocks: EnglishBlock[]; translators?: string[]; arbiter?: string } };
export type Withdrawal = { files: Record<string, Buffer | null>; scope: Scope; pages: string[]; revision: number };

function requireThat(condition: unknown, message = mismatch): asserts condition {
  if (!condition) throw new Error(message);
}
function decode(bytes: Uint8Array) { return utf8.decode(bytes); }
function readJson<T>(bytes: Uint8Array): T { return JSON.parse(decode(bytes)) as T; }
function nextRevision(yaml: FileYaml, document: string) {
  return 1 + Math.max(1, ...(yaml.withdrawals ?? []).filter(w => w.document === last(document)).map(w => w.revision));
}
function documentPages(yaml: FileYaml, document: string) {
  const cuts = yaml.cut.filter(c => c.document === last(document));
  requireThat(cuts.length === 1);
  const cut = cuts[0];
  const pages = yaml.pages.filter(p => p.position >= cut.first && p.position <= cut.last);
  requireThat(pages.length === cut.last - cut.first + 1);
  return pages.map(p => p.page);
}
function selection(yaml: FileYaml, document: string, scope: Scope, requested: string[], active: string[]) {
  const all = documentPages(yaml, document);
  requireThat(new Set(all).size === all.length && active.length > 0 && new Set(active).size === active.length);
  requireThat(all.every(p => /^p[0-9]{3,}$/.test(p)) && active.every(p => all.includes(p)));
  if (scope === "document") return { scope, pages: all };
  requireThat(requested.length > 0 && new Set(requested).size === requested.length && requested.every(p => all.includes(p)), "Unknown or duplicate page.");
  // Withdrawing the last remaining pages also removes the document. The mark names
  // its full original range, including any pages withdrawn in earlier revisions.
  if (active.every(p => requested.includes(p))) return { scope: "document" as const, pages: all };
  requireThat(requested.every(p => active.includes(p)), "Page already withdrawn.");
  return { scope, pages: all.filter(p => requested.includes(p)) };
}

/** Validate every page boundary before returning slices of the original buffers.
 * No kept markdown, English or raw text is generated for the output.
 */
export function buildWithdrawal(files: ArchiveFiles, scope: Scope, pages: string[], revision: number, date: string): Withdrawal {
  try {
    const yaml = readJson<FileYaml>(files["file.yaml"]);
    const auditNames = Object.keys(files).filter(n => /^d[0-9]+\.audit\.json$/.test(n));
    requireThat(auditNames.length === 1);
    const name = auditNames[0].slice(0, -".audit.json".length);
    const audit = readJson<Audit>(files[auditNames[0]]);
    requireThat(last(audit.document) === name && yaml.file === audit.document.slice(0, audit.document.lastIndexOf("/"))
      && Buffer.from(files[auditNames[0]]).equals(Buffer.from(json(audit))));
    requireThat(audit.revision === nextRevision(yaml, audit.document) - 1);
    requireThat(Number.isSafeInteger(revision) && revision === nextRevision(yaml, audit.document), "Revision changed. Preview again.");
    requireThat(/^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date + "T00:00:00Z").toISOString().slice(0, 10) === date);
    const selected = selection(yaml, audit.document, scope, pages, audit.pages.map(p => p.page));
    const withdrawn = new Set(selected.pages);
    const segments: Record<string, Buffer[]> = {};
    const texts: string[][] = [[], [], []];
    const marker = (page: string) => Buffer.from(`=== ${page} ===\n`);
    // The raw byte counts are length frames, not character counts or delimiters.
    // The third file holds only the pages a third agent read (src/desk/publication.ts).
    for (const reader of [0, 1, 2]) {
      const path = `${name}.raw-${reader + 1}.md`;
      if (reader === 2 && !audit.pages.some(page => page.raw[2])) { requireThat(files[path] === undefined); continue; }
      const original = Buffer.from(files[path]);
      let offset = 0;
      segments[path] = audit.pages.map(page => {
        const start = offset, prefix = marker(page.page), raw = page.raw[reader];
        if (reader === 2 && !raw) return original.subarray(start, start);
        requireThat(raw && Number.isSafeInteger(raw.bytes) && raw.bytes >= 0);
        requireThat(original.subarray(offset, offset + prefix.length).equals(prefix)); offset += prefix.length;
        const body = original.subarray(offset, offset + raw.bytes);
        requireThat(body.length === raw.bytes && hash(body) === raw.sha256);
        texts[reader].push(decode(body)); offset += raw.bytes;
        requireThat(original[offset++] === 10);
        return original.subarray(start, offset);
      });
      requireThat(offset === original.length && Buffer.concat(segments[path]).equals(original));
    }
    function splitProved(path: string, expected: Buffer[]) {
      const original = Buffer.from(files[path]);
      requireThat(Buffer.concat(expected).equals(original));
      let offset = 0;
      segments[path] = expected.map(part => { const start = offset; offset += part.length; return original.subarray(start, offset); });
      requireThat(Buffer.concat(segments[path]).equals(original));
    }
    const lineCounts: number[] = [];
    splitProved(name + ".md", audit.pages.map((page, i) => {
      const choices: Closed[] = page.choices.map(c => ({ a_start: c.a[0], a_end: c.a[1], b_start: c.b[0], b_end: c.b[1],
        status: "decided", answer: c.answer, text: c.text ?? null }));
      const lines = settledText(texts[0][i], texts[1][i], page.rule, choices).text.split("\n");
      lineCounts.push(lines.length);
      return Buffer.from(`=== ${page.page} ===\n` + lines.map((line, n) => line === "" ? "\n" : `${line}  <!-- l${n + 1} -->\n`).join(""));
    }));
    if (audit.english) {
      const english = audit.english;
      requireThat(JSON.stringify(english.source_pages.map(p => p.page)) === JSON.stringify(audit.pages.map(p => p.page)));
      requireThat(english.blocks.every(b => audit.pages.some(p => b.id.startsWith(audit.document.slice(0, audit.document.lastIndexOf("/") + 1) + p.page + "/l"))));
      splitProved(name + ".en.md", audit.pages.map((page, i) => {
        const blocks = english.blocks.filter(b => b.id.split("/").at(-2) === page.page);
        return Buffer.from(`=== ${page.page} ===\n` + blocks.map(b => {
          const [first, end] = b.lines;
          requireThat(Number.isSafeInteger(first) && Number.isSafeInteger(end) && first > 0 && end >= first && end <= lineCounts[i]);
          const answer = b.answer ?? "arbiter";
          requireThat(["a", "b", "arbiter", "text"].includes(answer) && typeof b[answer] === "string");
          return `<!-- l${first}${first === end ? "" : "-l" + end} -->\n${b[answer]}\n\n`;
        }).join(""));
      }));
    } else requireThat(files[name + ".en.md"] === undefined);
    const output: Record<string, Buffer | null> = {};
    if (selected.scope === "document") for (const suffix of suffixes) output[name + suffix] = null;
    else {
      for (const [path, parts] of Object.entries(segments)) output[path] = Buffer.concat(parts.filter((_, i) => !withdrawn.has(audit.pages[i].page)));
      audit.pages = audit.pages.filter(p => !withdrawn.has(p.page));
      if (output[name + ".raw-3.md"]?.length === 0) output[name + ".raw-3.md"] = null;
      if (audit.english) {
        audit.english.source_pages = audit.english.source_pages.filter(p => !withdrawn.has(p.page));
        audit.english.blocks = audit.english.blocks.filter(b => !withdrawn.has(b.id.split("/").at(-2)!));
        if (!audit.english.blocks.length) { delete audit.english.translators; delete audit.english.arbiter; }
      }
      audit.revision = revision;
      output[name + ".audit.json"] = Buffer.from(json(audit));
      // The description may draw on any page, so every withdrawal removes it.
      output[name + ".description.md"] = null;
    }
    for (const page of yaml.pages) if (withdrawn.has(page.page)) page.text = "withdrawn";
    const mark: Mark = { document: name, pages: selected.pages, date, revision };
    if (yaml.withdrawals) yaml.withdrawals.push(mark);
    else {
      // Preserve the key order, inserting the new key immediately after retired.
      requireThat(Object.hasOwn(yaml, "retired"));
      const ordered: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(yaml)) { ordered[key] = value; if (key === "retired") ordered.withdrawals = [mark]; }
      output["file.yaml"] = Buffer.from(json(ordered));
    }
    output["file.yaml"] ??= Buffer.from(json(yaml));
    return { files: output, ...selected, revision };
  } catch (error) {
    if (error instanceof Error && [mismatch, "Revision changed. Preview again.", "Unknown or duplicate page.", "Page already withdrawn."].includes(error.message)) throw error;
    throw new Error(mismatch);
  }
}

function command(binary: string, args: string[], message: string): Buffer {
  try {
    return execFileSync(binary, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024,
      timeout: 120000, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  } catch { throw new Error(message); } // Never echo tool diagnostics, arguments or credentials.
}
function wrangler(args: string[]) {
  const binary = process.env.WITHDRAW_WRANGLER ?? fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
  return command(process.execPath, [binary, ...args], "Cloud storage command failed.");
}
function gh(args: string[]) { return decode(command(process.env.WITHDRAW_GH ?? "gh", args, "Archive request failed." )).trim(); }
function git(dir: string, args: string[]) { return command(process.env.WITHDRAW_GIT ?? "git", ["-C", dir, ...args], "Archive command failed."); }
function gitText(dir: string, args: string[]) { return decode(git(dir, args)).trim(); }
function quote(value: string | number) {
  if (typeof value === "number") { requireThat(Number.isSafeInteger(value), "Invalid query value."); return String(value); }
  requireThat(!value.includes("\0"), "Invalid query value.");
  return "'" + value.replaceAll("'", "''") + "'";
}
function query<T>(env: Environment, sql: string, values: (string | number)[] = []): T[] {
  let index = 0;
  const bound = sql.replace(/\?/g, () => { requireThat(index < values.length, "Query placeholder mismatch."); return quote(values[index++]); });
  requireThat(index === values.length, "Query placeholder mismatch.");
  try {
    const data = readJson<{ results: T[]; success?: boolean; error?: unknown }[]>(wrangler(["d1", "execute", targets[env].database,
      "--env", env, "--remote", "--json", "--command", bound]));
    requireThat(Array.isArray(data) && data.length === 1 && data[0].success !== false && !data[0].error && Array.isArray(data[0].results));
    return data[0].results;
  } catch { throw new Error("D1 query failed."); }
}
type Unit = { id: string; file: string; document: string; collection: string; holder_page: number;
  text_use: string; scan_use: string; scan_sha256: string | null; holder_url: string | null };
const unitColumns = "id, file, document, collection, holder_page, text_use, scan_use, scan_sha256, holder_url";
function units(env: Environment, document: string) {
  const rows = query<Unit>(env, `SELECT ${unitColumns} FROM units WHERE document = ? ORDER BY holder_page`, [document]);
  requireThat(rows.length > 0 && rows.every(p => p.collection === document.split("/")[0] && Number.isSafeInteger(p.holder_page) && p.holder_page > 0 && p.file === document.slice(0, document.lastIndexOf("/")) && p.id === p.file + "/p" + String(p.holder_page).padStart(3, "0")), "Document units unavailable.");
  return rows;
}
function held(rows: Unit[], pages: string[]) {
  requireThat(pages.length > 0 && pages.every(page => rows.some(r => last(r.id) === page && r.text_use === "held" && r.scan_use !== "shown")), "Hold the pages first.");
}
function publications(env: Environment, file: string) {
  return query<{ document: string; revision: number; state: string }>(env,
    "SELECT document, revision, state FROM publications WHERE file = ? ORDER BY document, revision", [file]);
}
function noOpenPublication(env: Environment, file: string) {
  requireThat(!publications(env, file).some(p => ["opening", "open"].includes(p.state)), "A publication of this file is open. Close it first.");
}
function folderFor(document: string) {
  const [collection, file] = document.split("/");
  requireThat(collection.includes("-"), "Document has no archive path.");
  return `${collection.slice(0, collection.indexOf("-"))}/${collection}/${file}`;
}
function branchFor(document: string, revision: number) { return `withdraw/${document.replaceAll("/", "-")}-r${revision}`; }
function loopbackOverride(name: string, fallback: string) {
  const value = process.env[name]; if (!value) return fallback;
  const url = new URL(value);
  requireThat(["http:", "https:"].includes(url.protocol) && ["127.0.0.1", "localhost"].includes(url.hostname) && !url.username && !url.password && !url.search && !url.hash, "Invalid local endpoint.");
  return value.replace(/\/$/, "");
}
function siteFor(env: Environment) {
  if (env === "production") return "https://stillalone.org";
  // This repository's JSONC uses whole-line comments. A syntax change fails
  // closed rather than falling back to a possibly stale staging hostname.
  const config = JSON.parse(readFileSync(join(root, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  const routes = config.env?.staging?.routes as { pattern: string; custom_domain?: boolean }[] | undefined;
  requireThat(Array.isArray(routes), "Staging site unavailable.");
  const domains = routes.filter(r => r.custom_domain === true);
  requireThat(domains.length === 1 && /^[a-z0-9.-]+$/.test(domains[0].pattern), "Staging site unavailable.");
  return "https://" + domains[0].pattern;
}
function clone(env: Environment) {
  const dir = mkdtempSync(join(tmpdir(), "withdraw-"));
  try {
    const override = process.env.WITHDRAW_ARCHIVE_URL;
    // An override is only a local bare repository, never another environment's URL.
    requireThat(override === undefined || isAbsolute(override), "Archive override must be a local absolute path.");
    git(dir, ["clone", "--quiet", "--no-checkout", "--origin", "origin", "--", override ?? `https://github.com/${targets[env].archive}.git`, dir]);
    git(dir, ["fetch", "--quiet", "origin", "refs/heads/main:refs/remotes/origin/main"]);
    return dir;
  } catch (error) { rmSync(dir, { recursive: true, force: true }); throw error; }
}
function paths(dir: string, ref: string) {
  return decode(git(dir, ["ls-tree", "-r", "--name-only", "-z", ref])).split("\0").filter(Boolean);
}
function blob(dir: string, ref: string, path: string) { return git(dir, ["show", `${ref}:${path}`]); }
function archiveFiles(dir: string, ref: string, document: string): Record<string, Buffer> {
  const folder = folderFor(document), name = last(document), available = new Set(paths(dir, ref));
  const files: Record<string, Buffer> = { "file.yaml": blob(dir, ref, folder + "/file.yaml") };
  for (const suffix of suffixes) {
    const path = `${folder}/${name}${suffix}`;
    if (available.has(path)) files[name + suffix] = blob(dir, ref, path);
    else requireThat([".raw-3.md", ".en.md", ".description.md"].includes(suffix), mismatch);
  }
  return files;
}
function prUrl(env: Environment, url: unknown) {
  requireThat(typeof url === "string" && new RegExp(`^https://github\\.com/${targets[env].archive}/pull/[1-9][0-9]*$`).test(url), "Invalid archive pull request address.");
  return url;
}
function registryList(env: Environment, file: string): PageList {
  const path = "projects/" + file + ".yaml";
  const rows = query<{ blob: string }>(env, "SELECT blob FROM registry_files WHERE path = ?", [path]);
  requireThat(rows.length === 1 && /^[a-f0-9]{40}$/.test(rows[0].blob), "Registry page list unavailable.");
  const result = JSON.parse(gh(["api", `repos/${targets[env].index}/git/blobs/${rows[0].blob}`]));
  requireThat(result.encoding === "base64" && typeof result.content === "string", "Registry page list unavailable.");
  const content = Buffer.from(result.content, "base64");
  // GitHub identifies this blob; parse only after checking its content address.
  const digest = createHash("sha1").update(`blob ${content.length}\0`).update(content).digest("hex");
  requireThat(digest === rows[0].blob, "Registry page list digest differs.");
  const valid = validatePageList(path, decode(content), null, true, { repository: targets[env].index });
  requireThat(valid.ok, "Registry page list invalid.");
  return valid.value;
}

async function prepare(env: Environment, document: string, requested: string[] | undefined, expect: string) {
  const rows = units(env, document), file = rows[0].file;
  // Refuse a missing hold even before downloading the archive.
  held(rows, requested ?? rows.map(p => last(p.id)));
  noOpenPublication(env, file);
  const dir = clone(env);
  try {
    const files = archiveFiles(dir, "origin/main", document), yaml = readJson<FileYaml>(files["file.yaml"]);
    requireThat(hash(files["file.yaml"]) === expect, "Revision changed. Preview again.");
    const revision = nextRevision(yaml, document), branch = branchFor(document, revision);
    let date = new Date().toISOString().slice(0, 10);
    const remote = gitText(dir, ["ls-remote", "--heads", "origin", "refs/heads/" + branch]);
    let existing: string | undefined;
    if (remote) {
      requireThat(/^[a-f0-9]{40}\s/.test(remote), "Archive branch unavailable.");
      existing = remote.split(/\s/)[0]; git(dir, ["fetch", "--quiet", "origin", "refs/heads/" + branch]);
      const previous = readJson<FileYaml>(blob(dir, existing, folderFor(document) + "/file.yaml"));
      const marks = (previous.withdrawals ?? []).filter(w => w.document === last(document) && w.revision === revision);
      requireThat(marks.length === 1, "Archive branch differs."); date = marks[0].date;
    }
    const result = buildWithdrawal(files, requested ? "pages" : "document", requested ?? [], revision, date);
    held(rows, result.pages);
    git(dir, ["checkout", "--quiet", "-b", branch, "origin/main"]);
    for (const [name, bytes] of Object.entries(result.files)) {
      const path = join(dir, folderFor(document), name);
      if (bytes === null) rmSync(path, { force: true }); else writeFileSync(path, bytes);
    }
    git(dir, ["add", "--", folderFor(document)]);
    const tree = gitText(dir, ["write-tree"]);
    const open = JSON.parse(gh(["pr", "list", "--repo", targets[env].archive, "--head", branch, "--base", "main", "--state", "open",
      "--json", "url,state,headRefOid,headRefName,baseRefName"]));
    requireThat(Array.isArray(open), "Archive pull requests unavailable.");
    if (existing) {
      requireThat(gitText(dir, ["rev-parse", existing + "^{tree}"]) === tree, "Archive branch differs.");
      if (open.length) {
        requireThat(open.length === 1 && open[0].headRefOid === existing && open[0].headRefName === branch && open[0].baseRefName === "main" && open[0].state === "OPEN", "Archive pull request differs.");
        console.log("Awaiting approval"); console.log(prUrl(env, open[0].url)); return;
      }
      // A push succeeded but PR creation failed: the identical existing branch can
      // acquire its first PR without moving its head.
    } else {
      requireThat(open.length === 0, "Archive pull request differs.");
      git(dir, ["commit", "--quiet", "-s", "-m", `Withdraw ${document} r${revision}`]);
      held(units(env, document), result.pages); noOpenPublication(env, file);
      git(dir, ["push", "--quiet", "origin", `HEAD:refs/heads/${branch}`]);
      const head = gitText(dir, ["rev-parse", "HEAD"]);
      requireThat(gitText(dir, ["ls-remote", "origin", "refs/heads/" + branch]).split(/\s/)[0] === head, "Archive push could not be verified.");
    }
    const body = `Scope: ${result.scope}\nPages: ${result.pages.join(", ")}\nRevision: r${revision}\n`;
    const bodyFile = join(dir, "withdraw-pr-body"); writeFileSync(bodyFile, body, { mode: 0o600 });
    const url = gh(["pr", "create", "--repo", targets[env].archive, "--base", "main", "--head", branch,
      "--title", `Withdraw ${document} r${revision}`, "--body-file", bodyFile]);
    console.log("Awaiting approval"); console.log(prUrl(env, url));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// Wrangler has no object-list or custom-metadata output. Use its existing login
// for the R2 API's paginated listing; never print or persist that credential.
type ListedObject = { key: string; custom_metadata?: Record<string, string> };
async function listObjects(bucket: string, prefix: string): Promise<ListedObject[]> {
  const credentials = readJson<{ type: string; token?: string }>(wrangler(["auth", "token", "--json"]));
  requireThat(["oauth", "api_token"].includes(credentials.type) && typeof credentials.token === "string" && !/[\x00-\x20\x7f]/.test(credentials.token), "R2 listing credentials unavailable.");
  const base = loopbackOverride("WITHDRAW_CLOUDFLARE_API", "https://api.cloudflare.com/client/v4");
  const objects: ListedObject[] = [], cursors = new Set<string>();
  let cursor: string | undefined;
  do {
    const url = new URL(`${base}/accounts/${account}/r2/buckets/${bucket}/objects`);
    url.searchParams.set("prefix", prefix);
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, { headers: { Authorization: "Bearer " + credentials.token }, redirect: "error", signal: AbortSignal.timeout(30000) });
    requireThat(response.ok, "R2 listing failed.");
    const data = await response.json() as { success: boolean; result: ListedObject[];
      result_info?: { is_truncated?: boolean; cursor?: string } };
    requireThat(data.success === true && Array.isArray(data.result) && typeof data.result_info?.is_truncated === "boolean", "R2 listing failed.");
    for (const item of data.result) {
      requireThat(typeof item.key === "string" && item.key.startsWith(prefix) && !/[\x00-\x1f\x7f]/.test(item.key), "R2 listing failed.");
      objects.push(item);
    }
    if (!data.result_info!.is_truncated) break;
    cursor = data.result_info!.cursor;
    requireThat(typeof cursor === "string" && cursor.length > 0 && !cursors.has(cursor), "R2 listing incomplete."); cursors.add(cursor);
  } while (true);
  requireThat(new Set(objects.map(o => o.key)).size === objects.length, "R2 listing inconsistent.");
  return objects;
}
function r2Get(bucket: string, key: string) { return wrangler(["r2", "object", "get", bucket + "/" + key, "--remote", "--pipe"]); }
function r2Gone(bucket: string, key: string) {
  const binary = process.env.WITHDRAW_WRANGLER ?? fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
  const result = spawnSync(process.execPath, [binary, "r2", "object", "get", bucket + "/" + key, "--remote", "--pipe"],
    { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000,
      maxBuffer: 256 * 1024 * 1024, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  // This is Wrangler's specific missing-object error, not an arbitrary HTTP/error
  // substring (a permission, timeout or bucket failure proves nothing).
  const diagnostic = result.stderr.replace(/\x1b\[[0-9;]*m/g, "");
  return !result.error && result.status === 1 && /(?:^|\n)\s*(?:✘\s*)?(?:\[ERROR\]\s*)?The specified key does not exist\.(?:\s|$)/.test(diagnostic);
}
function checkFiles(dir: string, ref: string, document: string, result: Withdrawal, exactYaml: boolean) {
  const folder = folderFor(document), available = new Set(paths(dir, ref));
  for (const [name, expected] of Object.entries(result.files)) {
    const path = folder + "/" + name;
    if (expected === null) requireThat(!available.has(path), incomplete);
    else if (name !== "file.yaml" || exactYaml) requireThat(available.has(path) && hash(blob(dir, ref, path)) === hash(expected), incomplete);
  }
  const yaml = readJson<FileYaml>(blob(dir, ref, folder + "/file.yaml"));
  const expected = readJson<FileYaml>(result.files["file.yaml"]!);
  requireThat(yaml.file === expected.file && result.pages.every(p => yaml.pages.some(v => v.page === p && v.text === "withdrawn")), incomplete);
  requireThat((expected.withdrawals ?? []).every(w => (yaml.withdrawals ?? []).some(v => JSON.stringify(v) === JSON.stringify(w))), incomplete);
}
type WithdrawalRow = { document: string; revision: number; scope: Scope; pages: string; date: string; at: number; commit: string; pr: number;
  files: string; file_yaml_sha256: string };
const rowColumns = 'document, revision, scope, pages, date, at, "commit", pr, files, file_yaml_sha256';
function checkRow(env: Environment, row: WithdrawalRow) {
  const rows = query<WithdrawalRow>(env, `SELECT ${rowColumns} FROM withdrawals WHERE document = ? AND revision = ?`, [row.document, row.revision]);
  requireThat(rows.length === 1 && (Object.keys(row) as (keyof WithdrawalRow)[]).every(k => rows[0][k] === row[k]), incomplete);
}
async function finish(env: Environment, document: string, pr: number) {
  console.log("Checking current files");
  let dir: string | undefined;
  const failures = new Set<string>();
  try {
    const info = JSON.parse(gh(["pr", "view", String(pr), "--repo", targets[env].archive,
      "--json", "state,mergedBy,mergeCommit,headRefName,headRefOid,baseRefName,mergedAt"]));
    requireThat(info.state === "MERGED" && info.baseRefName === "main" && /^[a-f0-9]{40}$/.test(info.mergeCommit?.oid)
      && /^[a-f0-9]{40}$/.test(info.headRefOid), incomplete);
    let id = info.mergedBy?.id;
    if (typeof id !== "number") {
      requireThat(typeof info.mergedBy?.login === "string" && /^[a-zA-Z0-9-]+$/.test(info.mergedBy.login), incomplete);
      id = Number(gh(["api", "users/" + info.mergedBy.login, "--jq", ".id"]));
    }
    requireThat(id === approver, incomplete);
    const at = Date.parse(info.mergedAt) / 1000;
    requireThat(typeof info.mergedAt === "string" && Number.isSafeInteger(at) && at > 0, incomplete);
    dir = clone(env);
    const commit = info.mergeCommit.oid as string;
    git(dir, ["fetch", "--quiet", "origin", commit, info.headRefOid]);
    requireThat(gitText(dir, ["merge-base", commit, "origin/main"]) === commit, incomplete);
    const parent = gitText(dir, ["rev-parse", commit + "^1"]);
    const files = archiveFiles(dir, parent, document), yaml = readJson<FileYaml>(files["file.yaml"]);
    const revision = nextRevision(yaml, document), folder = folderFor(document);
    requireThat(info.headRefName === branchFor(document, revision), incomplete);
    requireThat(gitText(dir, ["show", "-s", "--format=%s", info.headRefOid]) === `Withdraw ${document} r${revision}`, incomplete);
    const mergedYaml = readJson<FileYaml>(blob(dir, commit, folder + "/file.yaml"));
    const marks = (mergedYaml.withdrawals ?? []).filter(w => w.document === last(document) && w.revision === revision);
    requireThat(marks.length === 1, incomplete);
    const mark = marks[0];
    const result = buildWithdrawal(files, "pages", mark.pages, revision, mark.date);
    // Prove the proposed head itself was a single withdrawal commit, with no
    // unrelated edits. A merge may carry independent sibling changes on main.
    const headParents = gitText(dir, ["show", "-s", "--format=%P", info.headRefOid]).split(" ");
    requireThat(headParents.length === 1, incomplete);
    const headFiles = archiveFiles(dir, headParents[0], document);
    const headResult = buildWithdrawal(headFiles, "pages", mark.pages, revision, mark.date);
    checkFiles(dir, info.headRefOid, document, headResult, true);
    const changedPaths = decode(git(dir, ["diff", "--name-only", "-z", headParents[0], info.headRefOid])).split("\0").filter(Boolean);
    requireThat(changedPaths.every(p => Object.hasOwn(headResult.files, p.slice(folder.length + 1)) && p.startsWith(folder + "/")), incomplete);
    requireThat(result.scope === headResult.scope && JSON.stringify(result.pages) === JSON.stringify(headResult.pages), incomplete);
    for (const [name, expected] of Object.entries(result.files)) {
      if (name === "file.yaml") continue;
      const proposed = headResult.files[name];
      requireThat(expected === null ? proposed === null : proposed !== null && proposed !== undefined && hash(expected) === hash(proposed), incomplete);
    }
    checkFiles(dir, commit, document, result, true);
    checkFiles(dir, "origin/main", document, result, false);
    const rows = units(env, document); held(rows, result.pages);
    const fullPages = result.pages.map(p => { const matches = rows.filter(r => last(r.id) === p); requireThat(matches.length === 1, incomplete); return matches[0].id; });
    const surviving: Record<string, { blob: string; sha256: string }> = {};
    for (const name of Object.keys(result.files).sort()) {
      const bytes = result.files[name]; if (name === "file.yaml" || bytes === null) continue;
      const path = folder + "/" + name;
      surviving[path] = { blob: gitText(dir, ["rev-parse", `${commit}:${path}`]), sha256: hash(bytes) };
    }
    // date is the merged mark's day (prepare's), which the site writes back into file.yaml.
    const row: WithdrawalRow = { document, revision, scope: result.scope, pages: JSON.stringify(fullPages), date: mark.date, at, commit, pr,
      files: JSON.stringify(surviving), file_yaml_sha256: hash(blob(dir, commit, folder + "/file.yaml")) };
    query(env, `INSERT INTO withdrawals (${rowColumns}) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE (SELECT count(*) FROM units WHERE document = ? AND id IN (${fullPages.map(() => "?").join(", ")})
        AND text_use = 'held' AND scan_use <> 'shown') = ?
      ON CONFLICT (document, revision) DO NOTHING`, [...Object.values(row), document, ...fullPages, fullPages.length]);
    checkRow(env, row);
    const scans = fullPages.flatMap(page => ["", ".page", ".small", ".read"].map(copy => "scans/" + page + copy));
    // Only stored objects are deleted. Without a listing every delete is tried; the check below decides either way.
    let stored: Set<string> | undefined;
    try { stored = new Set((await listObjects(targets[env].scans, "scans/" + rows[0].file + "/")).map(o => o.key)); } catch { /* Checked below. */ }
    for (const key of scans) {
      if (stored && !stored.has(key)) continue;
      try { wrangler(["r2", "object", "delete", targets[env].scans + "/" + key, "--remote"]); }
      catch { failures.add("scan object " + key); }
    }
    // TODO(row 27 part 2): delete stale prepared account ZIPs before verification.
    // TODO(row 27 part 2): check copies, passages and all published/<document>/r*.json revisions after the copy job applies the withdrawal.
    try {
      git(dir, ["fetch", "--quiet", "origin", "refs/heads/main:refs/remotes/origin/main"]);
      checkFiles(dir, "origin/main", document, result, false); held(units(env, document), result.pages);
    } catch { failures.add("archive head files and mark"); }
    try { checkRow(env, row); } catch { failures.add("withdrawals row"); }
    for (const key of scans) if (!r2Gone(targets[env].scans, key)) failures.add("scan object " + key);
    try {
      const project = rows[0].collection, prefix = "pool/" + project + "/sets/";
      const keys = await listObjects(targets[env].exports, prefix);
      const records = new Set<string>();
      for (const object of keys) {
        // Only seed set and record keys are printable, never arbitrary object names/data.
        requireThat(new RegExp("^" + prefix + "[a-f0-9]{64}\\.json$").test(object.key), "Seed listing failed.");
        const bytes = r2Get(targets[env].exports, object.key);
        requireThat(hash(bytes) === last(object.key).slice(0, -5), "Seed set digest differs.");
        const manifest = readJson<{ project: string; pages: { page: string; record: string }[] }>(bytes);
        requireThat(manifest && manifest.project === project && Array.isArray(manifest.pages)
          && manifest.pages.every(entry => entry && typeof entry.page === "string"
            && typeof entry.record === "string" && /^[a-f0-9]{64}$/.test(entry.record)), "Seed set invalid.");
        let matches = false;
        for (const entry of manifest.pages) if (fullPages.includes(entry.page)) {
          matches = true;
          const key = "pool/" + project + "/pages/" + entry.record + ".json";
          if (!records.has(key)) {
            records.add(key);
            console.log("Seed page record for operator deletion: " + key);
          }
        }
        if (matches) console.log("Seed set naming a withdrawn page: " + object.key);
      }
    } catch { failures.add("pool seed page records"); }
  } catch { failures.add("archive withdrawal evidence"); }
  finally { if (dir) rmSync(dir, { recursive: true, force: true }); }
  if (failures.size) {
    console.log(incomplete); for (const copy of failures) console.log(`— Could not check ${copy}.`); process.exitCode = 1;
  } else console.log("Withdrawal verified");
}

async function preview(env: Environment, document: string, requested: string[] | undefined) {
  const rows = units(env, document), dir = clone(env);
  try {
    const files = archiveFiles(dir, "origin/main", document), yaml = readJson<FileYaml>(files["file.yaml"]);
    const audit = readJson<Audit>(files[last(document) + ".audit.json"]);
    const chosen = selection(yaml, document, requested ? "pages" : "document", requested ?? [], audit.pages.map(p => p.page));
    requireThat(yaml.cut.every(c => /^d[0-9]{3,}$/.test(c.document)), "Archive cut unavailable.");
    const publicationRows = publications(env, rows[0].file), list = registryList(env, rows[0].file);
    // Read everything before printing a usable preview: a failed source is a gap.
    console.log("Preview withdrawal"); console.log("Environment: " + env);
    console.log(`Document or page: ${document}${chosen.scope === "pages" ? " · " + chosen.pages.join(", ") : " · whole document"}`);
    console.log(`Current revision: r${nextRevision(yaml, document) - 1}; file.yaml sha256 ${hash(files["file.yaml"])}; --expect ${hash(files["file.yaml"])}`);
    console.log("Affected copies:");
    for (const name of Object.keys(files)) console.log("Archive file: " + folderFor(document) + "/" + name);
    for (const page of chosen.pages) console.log(`Scan object: scans/${rows[0].file}/${page}, with its .page, .small and .read copies where stored`);
    // TODO(row 27 part 2): preview copies, passages, published objects and prepared ZIPs when those stores exist.
    console.log("Copies, passages, published objects and prepared ZIPs: pending row 27 part 2.");
    console.log("Page-list edit: projects/" + rows[0].file + ".yaml");
    console.log(`Current defaults: text: ${list.text}; scan: ${list.scan}`);
    const scan = env === "production" && rows[0].collection === "br-an" ? "holder_link" : "none";
    // The registry refuses a digest on a page whose scan is not shown.
    const digests = ["sha256", "page_sha256", "small_sha256", "read_sha256"] as const;
    for (const page of chosen.pages) {
      const unit = rows.find(p => last(p.id) === page); requireThat(unit, "Document units unavailable.");
      const entry = list.pages.find(p => p.page === unit.holder_page); requireThat(entry, "Registry page missing.");
      console.log(`Page ${page} current entry: ${JSON.stringify(entry)}; effective text: ${entry.text ?? list.text}; scan: ${entry.scan ?? list.scan}`);
      const next = { ...entry, text: "held", scan }; for (const digest of digests) delete next[digest];
      console.log(`Page ${page} change: text: held; scan: ${scan}; remove ${digests.join(", ")}; entry: ${JSON.stringify(next)}`);
    }
    const anotherShown = list.pages.some(p => !chosen.pages.some(id => Number(id.slice(1)) === p.page) && (p.scan ?? list.scan) === "shown");
    console.log(`file_sha256 current: ${list.file_sha256 ?? "null"}; after hold: ${anotherShown ? list.file_sha256 : "null"}`);
    console.log("Sibling documents: " + yaml.cut.filter(c => c.document !== last(document)).map(c => rows[0].file + "/" + c.document).join(", "));
    for (const row of publicationRows) {
      requireThat(typeof row.document === "string" && /^[a-z0-9-]+\/[A-Za-z0-9][A-Za-z0-9._-]*\/d[0-9]+$/.test(row.document) && ["opening", "open", "merged", "closed", "withdrawn", "changed", "failed"].includes(row.state) && Number.isSafeInteger(row.revision), "Publication row invalid.");
      console.log(`Publication: ${row.document} r${row.revision} ${row.state}${row.document === document && row.state === "withdrawn" ? " (not a withdrawal)" : ""}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function holdCheck(env: Environment, document: string, requested: string[] | undefined) {
  const rows = units(env, document), selected = requested ? rows.filter(p => requested.includes(last(p.id))) : rows;
  requireThat(selected.length > 0 && (!requested || selected.length === requested.length), "Unknown or duplicate page.");
  const site = loopbackOverride("WITHDRAW_SITE", siteFor(env));
  for (const page of selected) if (page.text_use !== "held" || page.scan_use === "shown") { console.log(page.id); process.exitCode = 1; return; }
  const addresses = [site + "/archive/" + document], unchecked: string[] = [];
  // The hold cleared the digests in units. The stored copies keep the ones their addresses were served with.
  let stored: Map<string, ListedObject> | undefined;
  try { stored = new Map((await listObjects(targets[env].scans, "scans/" + rows[0].file + "/")).map(o => [o.key, o])); }
  catch { unchecked.push("the scan addresses: the stored scans could not be listed"); }
  for (const page of selected) {
    addresses.push(site + "/archive/" + page.id + "/l1");
    const query = "page=" + encodeURIComponent(page.id);
    for (const [copy, path] of [["", "/review/scan?" + query], [".page", "/review/scan?" + query + "&size=page"],
      [".page", "/archive/_scan?" + query + "&size=page"], [".small", "/archive/_scan?" + query + "&size=small"]]) {
      const object = stored?.get("scans/" + page.id + copy);
      if (!object) continue; // Both routes read the stored copy: without one there is nothing to serve.
      const digest = object.custom_metadata?.sha256;
      if (!digest || !/^[a-f0-9]{64}$/.test(digest)) { unchecked.push(site + path + ": the stored copy has no digest"); continue; }
      const address = site + path + "&v=" + digest;
      // Staging answers 404 to a signed-out request, held or not (needsSignIn in src/archive/scan.ts).
      if (env === "staging" && path.startsWith("/archive/")) unchecked.push(address + ": staging shows it only to signed-in people");
      else addresses.push(address);
    }
  }
  for (const address of addresses) {
    try {
      const response = await fetch(address, { redirect: "manual", signal: AbortSignal.timeout(30000) });
      await response.body?.cancel();
      if (response.status === 404) continue;
    } catch { /* An unreachable address is not evidence of a hold. */ }
    console.log(address); process.exitCode = 1; return;
  }
  if (unchecked.length) {
    console.log("Hold check incomplete."); for (const what of unchecked) console.log("— Could not check " + what + "."); process.exitCode = 1;
  } else console.log("Material withheld");
}
async function scan(env: Environment, page: string) {
  const rows = query<Unit>(env, `SELECT ${unitColumns} FROM units WHERE id = ?`, [page]);
  requireThat(rows.length === 1, "Page unavailable.");
  const unit = rows[0], key = "scans/" + page;
  let allEqual = true, original: Buffer | undefined;
  const notChecked = (what: string, why: string) => { allEqual = false; console.log(`${what}: not checked (${why})`); };
  const compared = (what: string, actual: string, expected: string | null | undefined) => {
    if (!expected || !/^[a-f0-9]{64}$/.test(expected)) { notChecked(what, "digest unavailable"); return; }
    const equal = actual === expected; allEqual &&= equal; console.log(`${what}: ${equal ? "equal" : "differs"}`);
  };
  try { original = r2Get(targets[env].scans, key); compared("Original against units.scan_sha256", hash(original), unit.scan_sha256); }
  catch { notChecked("Original against units.scan_sha256", "object unavailable"); }
  try {
    const objects = await listObjects(targets[env].scans, key);
    const metadata = objects.find(o => o.key === key)?.custom_metadata?.sha256;
    if (original) compared("Original against object metadata sha256", hash(original), metadata);
    else notChecked("Original against object metadata sha256", "object unavailable");
  } catch { notChecked("Original against object metadata sha256", "metadata unavailable"); }
  // TODO(row 27 part 2): compare page/small scan digests with their registry columns and stored object metadata.
  try {
    const list = registryList(env, unit.file);
    if (!list.file_sha256) notChecked("Holder file against file_sha256", "digest unavailable");
    else {
      const url = new URL(list.holder_url);
      requireThat(!url.username && !url.password && ["https:", "http:"].includes(url.protocol), "Holder address unavailable.");
      const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(30000) });
      if (!response.ok) { await response.body?.cancel(); notChecked("Holder file against file_sha256", "holder unreachable"); }
      else compared("Holder file against file_sha256", hash(new Uint8Array(await response.arrayBuffer())), list.file_sha256);
    }
  } catch { notChecked("Holder file against file_sha256", "holder or registry unavailable"); }
  console.log(allEqual ? "Scan matches the holder's copy." : "Case stays open.");
}

async function run() {
  const [subcommand, envArg, item, ...rest] = process.argv.slice(2);
  requireThat(envArg === "staging" || envArg === "production", "env must be staging or production");
  requireThat(["prepare", "finish", "preview", "hold-check", "scan"].includes(subcommand), "Unknown withdrawal command.");
  const env = envArg;
  requireThat(typeof item === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)+\/[A-Za-z0-9][A-Za-z0-9._-]*\/(?:d[0-9]{3,}|p[0-9]{3,})$/.test(item) && !item.includes(".."), "Invalid document or page id.");
  requireThat(new RegExp(subcommand === "scan" ? "/p[0-9]+$" : "/d[0-9]+$").test(item), "Invalid document or page id.");
  const { values, positionals } = parseArgs({ args: rest, options: { pages: { type: "string" }, expect: { type: "string" }, pr: { type: "string" } }, strict: true });
  requireThat(positionals.length === 0, "Unexpected argument.");
  const pages = values.pages?.split(",");
  requireThat(!pages || (pages.length > 0 && pages.every(p => /^p[0-9]{3,}$/.test(p) && Number(p.slice(1)) > 0) && new Set(pages).size === pages.length), "Invalid page list.");
  requireThat(subcommand === "prepare" ? typeof values.expect === "string" && /^[a-f0-9]{64}$/.test(values.expect) : values.expect === undefined, "Expected file.yaml SHA-256 required for prepare only.");
  requireThat(subcommand === "finish" ? typeof values.pr === "string" && /^[1-9][0-9]*$/.test(values.pr) && Number.isSafeInteger(Number(values.pr)) : values.pr === undefined, "Pull request number required for finish only.");
  requireThat(!["finish", "scan"].includes(subcommand) || pages === undefined, "Page list is not allowed for this command.");
  if (subcommand === "prepare") return prepare(env, item, pages, values.expect!);
  if (subcommand === "finish") return finish(env, item, Number(values.pr));
  if (subcommand === "preview") return preview(env, item, pages);
  if (subcommand === "hold-check") return holdCheck(env, item, pages);
  return scan(env, item);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await run(); }
  catch (error) {
    // Only our fixed diagnostics are printable. Parser, network and JSON errors
    // may include an untrusted response, argument or credential-bearing URL.
    const safe = new Set([mismatch, "Revision changed. Preview again.", "Unknown or duplicate page.", "Page already withdrawn.",
      "Hold the pages first.", "A publication of this file is open. Close it first.", "D1 query failed.",
      "env must be staging or production", "Unknown withdrawal command.", "Invalid document or page id.", "Invalid page list.",
      "Expected file.yaml SHA-256 required for prepare only.", "Pull request number required for finish only.", "Page list is not allowed for this command.",
      "Archive branch differs.", "Archive pull request differs.", "Archive command failed.", "Archive request failed.", "Registry page list digest differs."]);
    console.error(error instanceof Error && safe.has(error.message) ? error.message : "Withdrawal command could not complete. Material remains withheld.");
    process.exitCode = 1;
  }
}
