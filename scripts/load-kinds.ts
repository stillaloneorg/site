// node scripts/load-kinds.ts <staging|production> <kinds.jsonl>... [--apply]
// Loads the kinds of pages already cut from the one-off Gemini pass (Fred 771a, route-pages-by-kind) into
// units.page_kind, only where no cut set a kind, then sets units.document_handwritten on every document named
// by the cut's rule. Each line is {"unit", "kind", "handwriting", "conf", "model", "res"}; "unsure" is skipped.
// Prints a dry run unless --apply is given.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pageKinds } from "../src/desk/kinds.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
// LOAD_KINDS_WRANGLER exists for scripts/load-kinds-test.ts.
const wranglerBin = process.env.LOAD_KINDS_WRANGLER ?? fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const usage = "usage: node scripts/load-kinds.ts <staging|production> <kinds.jsonl>... [--apply]";
// D1 refuses a statement over 100 KB; stay well under it.
const statementBytes = 90_000;

function wrangler(args: string[]) {
  try {
    return execFileSync(process.execPath, [wranglerBin, ...args], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, WRANGLER_WRITE_LOGS: "false" },
    });
  } catch {
    throw new Error("wrangler d1 execute failed: " + args.slice(0, 5).join(" "));
  }
}

const quote = (text: string) => "'" + text.replaceAll("'", "''") + "'";

// Split items into JSON arrays whose statement stays under the byte bound.
function batches(items: unknown[], statement: (json: string) => string) {
  const overhead = Buffer.byteLength(statement(quote("[]")));
  const out: string[] = [];
  let batch: string[] = [];
  let size = overhead;
  for (const item of items) {
    const text = JSON.stringify(item);
    const bytes = Buffer.byteLength(quote(text)) - 1;
    if (batch.length && size + bytes > statementBytes) {
      out.push(statement(quote("[" + batch.join(",") + "]")));
      batch = [];
      size = overhead;
    }
    batch.push(text);
    size += bytes;
  }
  if (batch.length) out.push(statement(quote("[" + batch.join(",") + "]")));
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const [env, ...files] = args.filter(arg => arg !== "--apply");
  if ((env !== "staging" && env !== "production") || !files.length) throw new Error(usage);
  const database = "stillalone-" + env;

  const kinds = new Map<string, string>();
  const invalid: string[] = [];
  let unsure = 0;
  for (const file of files) {
    readFileSync(file, "utf8").split("\n").forEach((line, i) => {
      if (!line.trim()) return;
      let entry: { unit?: unknown; kind?: unknown };
      try {
        entry = JSON.parse(line);
      } catch {
        entry = {};
      }
      const { unit, kind } = entry ?? {};
      if (kind === "unsure" && typeof unit === "string") return void unsure++;
      if (typeof unit !== "string" || typeof kind !== "string" || !(pageKinds as readonly string[]).includes(kind)
        || (kinds.has(unit) && kinds.get(unit) !== kind)) return void invalid.push(`${file}:${i + 1}`);
      kinds.set(unit, kind);
    });
  }
  if (invalid.length) throw new Error(`invalid or conflicting lines, nothing read or written:\n${invalid.join("\n")}`);

  const found = new Map<string, { collection: string; document: string; page_kind: string | null }>();
  for (const sql of batches([...kinds.keys()], ids => `SELECT id, collection, document, page_kind FROM units
    WHERE id IN (SELECT value FROM json_each(${ids}))`)) {
    const output = wrangler(["d1", "execute", database, "--env", env, "--remote", "--json", "--command", sql]);
    for (const row of JSON.parse(output)[0].results) found.set(row.id, row);
  }
  const missing = [...kinds.keys()].filter(unit => !found.has(unit));
  const kept = [...found.values()].filter(unit => unit.page_kind !== null).length;
  const loads = [...kinds].filter(([unit]) => found.get(unit)?.page_kind === null);
  // Every document named, written or not, so a second run after a failed one still sets every flag.
  const documents = [...new Set([...found.values()].map(unit => unit.document))].filter(document => !document.endsWith("/d000"));

  const counts = new Map<string, number>();
  for (const [unit, kind] of loads) {
    const key = found.get(unit)!.collection + "\t" + kind;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  console.log(`${apply ? "Loading" : "Dry run:"} page kinds on ${env}`);
  console.log("collection\tkind\tpages");
  for (const [key, n] of [...counts].sort()) console.log(`${key}\t${n}`);
  console.log(`pages to write: ${loads.length}; kept (a cut set a kind): ${kept}; unsure, skipped: ${unsure}; documents to flag: ${documents.length}`);
  console.log(`units not found: ${missing.length}`);
  for (const unit of missing) console.log("  " + unit);
  if (!apply) return;

  // Kinds first, only where page_kind is NULL; then the cut's rule on every page of each document named.
  const statements = [
    ...batches(loads.map(([u, k]) => ({ u, k })), json => `UPDATE units SET page_kind = j.value ->> '$.k'
      FROM json_each(${json}) j WHERE units.id = j.value ->> '$.u' AND units.page_kind IS NULL;`),
    ...batches(documents, json => `UPDATE units SET document_handwritten = EXISTS (SELECT 1 FROM units g
      WHERE g.document = units.document AND g.page_kind IN ('handwritten_text', 'form_handwritten'))
      WHERE document IN (SELECT value FROM json_each(${json}));`),
  ];
  const dir = mkdtempSync(join(tmpdir(), "load-kinds-"));
  try {
    statements.forEach((sql, i) => {
      const path = join(dir, `batch-${i}.sql`);
      writeFileSync(path, sql + "\n");
      wrangler(["d1", "execute", database, "--env", env, "--remote", "--yes", "--file", path]);
      console.log(`batch ${i + 1} of ${statements.length} written`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
