// UAP-Bench v2 import (update-benchmark-v2 D-2): one scoreboard.json from the v2 harness becomes src/benchmark/data.json.
// Everything is checked before anything is written; the same input gives the same bytes. Aggregates only (invariant 5):
// a key outside the page fields, such as a page id, refuses the whole file.
type Source = { name: string; bytes: Uint8Array };
type Io = {
  read(path: string): Promise<Uint8Array>;
  write(path: string, text: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
};
type Fields = Record<string, unknown>;

const top = ["bench", "basis", "pages_scored", "documents_scored", "written", "rows", "pairs"];
const rowKeys = ["row", "model", "effort", "runs", "combined", "combined_ci95", "combined_min", "combined_max", "kinds", "errors",
  "minutes_per_page_median", "usd_reported_per_run", "per_run"];
const runKeys = ["run", "combined", "complete"];
const kindKeys = ["form", "typed", "teletype", "handwritten", "other"];
const errorKeys = ["words", "punctuation", "omitted", "added"];
const pairKeys = ["a", "b", "third", "run1", "mean_over_run_pairs", "range_over_run_pairs", "run_pairs"];
const run1Keys = ["person", "wrong", "pages", "documents"];
const rateKeys = ["person", "wrong"];

/** The family a model id belongs to; pairs must join two families, as on the desk. */
export function family(model: string) {
  return model.startsWith("claude-") ? "anthropic" : model.startsWith("gpt-") ? "openai" : model.startsWith("grok") ? "xai"
    : model.startsWith("muse-") ? "meta" : model.startsWith("gemini-") ? "google" : null;
}

function only(value: unknown, keys: string[], where: string): Fields {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${where}: not an object`);
  const extra = Object.keys(value).filter(key => !keys.includes(key));
  if (extra.length) throw new Error(`${where}: unexpected key ${extra[0]}`);
  return value as Fields;
}
const isMeasure = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));
function measure(v: unknown, where: string) {
  if (v === undefined || !isMeasure(v)) throw new Error(`${where}: not a number or null`);
  return v as number | null;
}
function bounds(v: unknown, where: string) {
  if (v === null || v === undefined) return null;
  if (!Array.isArray(v) || v.length !== 2) throw new Error(`${where}: not a range`);
  return v.map((n, i) => measure(n, `${where}[${i}]`));
}
function record(v: unknown, keys: string[], where: string, map: (v: unknown, where: string) => unknown = measure) {
  if (v === null || v === undefined) return null;
  const fields = only(v, keys, where);
  return Object.fromEntries(keys.map(key => [key, map(fields[key] ?? null, `${where}.${key}`)]));
}
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export async function buildData(sources: Source[]): Promise<string> {
  if (sources.length !== 1) throw new Error("One scoreboard.json is expected");
  const board = only(JSON.parse(new TextDecoder().decode(sources[0].bytes)), top, "scoreboard");
  if (board.bench !== "UAP-Bench v2" && (typeof board.bench !== "string" || !board.bench)) throw new Error("Missing bench");
  if (!Array.isArray(board.rows) || !Array.isArray(board.pairs)) throw new Error("Missing rows or pairs");

  const rows = board.rows.map((value: unknown, i: number) => {
    const row = only(value, rowKeys, `rows[${i}]`);
    const id = row.row;
    if (typeof id !== "string" || !id.startsWith("project/")) throw new Error(`rows[${i}]: invalid row name`);
    if (typeof row.model !== "string" || !family(row.model) || typeof row.effort !== "string" || !row.effort) {
      throw new Error(`Missing model, family or effort for ${id}`);
    }
    const runs = row.per_run;
    if (!Array.isArray(runs) || runs.length !== row.runs || !runs.every(run => Number.isInteger((run as Fields)?.run)) ||
        new Set(runs.map(run => (run as Fields).run)).size !== row.runs) throw new Error(`Invalid runs for ${id}`);
    return {
      row: id, model: row.model, effort: row.effort, runs: row.runs,
      combined: measure(row.combined, `${id}.combined`), combined_ci95: bounds(row.combined_ci95, `${id}.combined_ci95`),
      combined_min: measure(row.combined_min, `${id}.combined_min`), combined_max: measure(row.combined_max, `${id}.combined_max`),
      kinds: record(row.kinds, kindKeys, `${id}.kinds`), errors: record(row.errors, errorKeys, `${id}.errors`),
      minutes_per_page_median: measure(row.minutes_per_page_median ?? null, `${id}.minutes`),
      usd_reported_per_run: measure(row.usd_reported_per_run ?? null, `${id}.usd`),
      per_run: runs.map(value => {
        const run = only(value, runKeys, `${id}.per_run`);
        if (typeof run.complete !== "boolean") throw new Error(`${id}: run without complete`);
        return { run: run.run as number, combined: measure(run.combined, `${id}.run`), complete: run.complete };
      }).sort((a, b) => a.run - b.run),
    };
  }).sort((a, b) => compare(a.row, b.row));

  const models = new Map(rows.map(row => [row.row, row.model]));
  if (models.size !== rows.length) throw new Error("A row name appears twice");
  const pairs = board.pairs.map((value: unknown, i: number) => {
    const pair = only(value, pairKeys, `pairs[${i}]`);
    const a = models.get(pair.a as string), b = models.get(pair.b as string);
    if (!a || !b) throw new Error("Pair references unknown row");
    if (family(a) === family(b)) throw new Error(`Pair of one family: ${pair.a} ${pair.b}`);
    if (typeof pair.third !== "string" || !pair.third) throw new Error(`Pair without third reader: ${pair.a} ${pair.b}`);
    return {
      a: pair.a as string, b: pair.b as string, third: pair.third,
      run1: record(pair.run1, run1Keys, `pairs[${i}].run1`),
      mean_over_run_pairs: record(pair.mean_over_run_pairs, rateKeys, `pairs[${i}].mean`),
      range_over_run_pairs: record(pair.range_over_run_pairs, rateKeys, `pairs[${i}].range`, bounds),
      run_pairs: measure(pair.run_pairs ?? null, `pairs[${i}].run_pairs`),
    };
  }).sort((p, q) => compare(p.a, q.a) || compare(p.b, q.b));

  const digest = await crypto.subtle.digest("SHA-256", sources[0].bytes);
  const data = {
    bench: board.bench, basis: typeof board.basis === "string" ? board.basis : null,
    sources: [{ name: sources[0].name.split(/[\\/]/).pop(),
      sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("") }],
    pages_scored: measure(board.pages_scored ?? null, "pages_scored"),
    documents_scored: measure(board.documents_scored ?? null, "documents_scored"),
    written: typeof board.written === "string" ? board.written : null,
    rows, pairs,
  };
  return JSON.stringify(data, null, 2) + "\n";
}

export async function refresh(io: Io, { scoreboard, out }: { scoreboard: string; out: string }) {
  const data = await buildData([{ name: scoreboard, bytes: await io.read(scoreboard) }]);
  await io.write(`${out}.tmp`, data);
  await io.rename(`${out}.tmp`, out);
  return data;
}

const argv = globalThis.process?.argv;
if (argv?.[1] && import.meta.url.startsWith("file:") && (await import("node:url")).pathToFileURL(argv[1]).href === import.meta.url) {
  const [, , scoreboard] = argv;
  if (!scoreboard) throw new Error("Usage: node scripts/import-benchmark.ts <scoreboard.json>");
  const fs = await import("node:fs/promises");
  const { fileURLToPath, URL } = await import("node:url");
  const out = fileURLToPath(new URL("../src/benchmark/data.json", import.meta.url));
  const data = await refresh({
    read: fs.readFile,
    async write(path, text) {
      await fs.mkdir(new URL("../src/benchmark/", import.meta.url), { recursive: true });
      await fs.writeFile(path, text);
    },
    rename: fs.rename,
  }, { scoreboard, out });
  for (const { name, sha256 } of JSON.parse(data).sources) console.log(name, sha256);
}
