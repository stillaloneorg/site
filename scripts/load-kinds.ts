// node scripts/load-kinds.ts <staging|production> <kinds.jsonl>... [--apply]
// Loads the kinds of pages already cut from the one-off Gemini pass (Fred 771a, route-pages-by-kind) into
// units.page_kind, only where no cut set a kind, then sets units.document_handwritten on every document named
// by the cut's rule. Each line is {"unit", "kind", "handwriting", "conf", "model", "res"}; "unsure" is skipped.
// Prints a dry run unless --apply is given.
// --apply refuses to start unless the desk is paused (DESK_PAUSED among the environment's secret names) and no
// cutting lease is live: a cut between the load's read and its writes could leave a flag wrong.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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
    throw new Error("wrangler failed: " + args.slice(0, 5).join(" "));
  }
}

const quote = (text: string) => "'" + text.replaceAll("'", "''") + "'";

const lookup = (ids: string) => `SELECT id, collection, document, page_kind FROM units
    WHERE id IN (SELECT value FROM json_each(${ids}))`;
const writeKinds = (json: string) => `UPDATE units SET page_kind = j.value ->> '$.k'
      FROM json_each(${json}) j WHERE units.id = j.value ->> '$.u' AND units.page_kind IS NULL`;
// The cut's rule, computed once per document; only pages whose flag differs are written.
const writeFlags = (json: string) => `UPDATE units SET document_handwritten = h.flag
      FROM (SELECT document, max(coalesce(page_kind IN ('handwritten_text', 'form_handwritten'), 0)) AS flag FROM units
        WHERE document IN (SELECT value FROM json_each(${json})) GROUP BY document) h
      WHERE units.document = h.document AND units.document_handwritten <> h.flag`;
const fits = (item: unknown, statement: (json: string) => string) =>
  Buffer.byteLength(statement(quote("[" + JSON.stringify(item) + "]"))) < statementBytes;

// Split items into JSON arrays whose statement stays under the byte bound.
function batches(items: unknown[], statement: (json: string) => string) {
  const overhead = Buffer.byteLength(statement(quote("[]")));
  const out: string[] = [];
  let batch: string[] = [];
  let size = overhead;
  for (const item of items) {
    const text = JSON.stringify(item);
    const bytes = Buffer.byteLength(quote(text)) - 1;
    if (overhead + bytes > statementBytes) throw new Error("an item does not fit one statement: " + text.slice(0, 80));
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
        || (kinds.has(unit) && kinds.get(unit) !== kind) || !fits(unit, lookup) || !fits({ u: unit, k: kind }, writeKinds)) {
        return void invalid.push(`${file}:${i + 1}`);
      }
      kinds.set(unit, kind);
    });
  }
  if (invalid.length) throw new Error(`invalid, conflicting or oversized lines, nothing read or written:\n${invalid.join("\n")}`);
  const d1 = (sql: string) => JSON.parse(wrangler(["d1", "execute", database, "--env", env, "--remote", "--json", "--command", sql]))[0];

  if (apply) {
    // Names only: the list never carries values. Without the pause a new lease could start after the check below.
    const secrets: { name: string }[] = JSON.parse(wrangler(["secret", "list", "--env", env, "--format", "json"]));
    if (!secrets.some(secret => secret.name === "DESK_PAUSED")) {
      throw new Error(`the desk on ${env} is not paused; run \`echo on | npx wrangler secret put DESK_PAUSED --env ${env}\`, then --apply again. Nothing written.`);
    }
    const { live } = d1(`SELECT count(*) AS live FROM leases
      WHERE kind = 'cutting' AND ended_at IS NULL AND expires_at > unixepoch()`).results[0];
    if (live) throw new Error(`${live} cutting lease(s) live on ${env}; wait for them to end, then run --apply again. Nothing written.`);
  }

  const found = new Map<string, { collection: string; document: string; page_kind: string | null }>();
  for (const sql of batches([...kinds.keys()], lookup)) {
    for (const row of d1(sql).results) found.set(row.id, row);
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
  const statements = [...batches(loads.map(([u, k]) => ({ u, k })), writeKinds), ...batches(documents, writeFlags)];
  statements.forEach((sql, i) => {
    d1(sql);
    console.log(`batch ${i + 1} of ${statements.length} written`);
  });
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
