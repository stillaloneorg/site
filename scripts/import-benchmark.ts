// UAP-Bench v2 import: join the aggregate scoreboard and the approved API cost figures.
// Everything is checked before anything is written; the same input gives the same bytes. Aggregates only (invariant 5):
// a key outside the page fields, such as a page id, refuses the whole file.
type Source = { name: string; bytes: Uint8Array };
type Io = {
  read(path: string): Promise<Uint8Array>;
  write(path: string, text: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
};
type Fields = Record<string, unknown>;

const top = ["bench", "basis", "pages_scored", "documents_scored", "written", "rows", "pairs", "language_pages"];
const rowKeys = ["row", "model", "effort", "runs", "combined", "combined_ci95", "combined_min", "combined_max", "kinds", "errors",
  "minutes_per_page_median", "usd_reported_per_run", "per_run", "languages"];
const runKeys = ["run", "combined", "complete"];
const kindKeys = ["form", "typed", "teletype", "handwritten", "other"];
const errorKeys = ["words", "punctuation", "omitted", "added"];
const pairKeys = ["a", "b", "third", "run1", "mean_over_run_pairs", "range_over_run_pairs", "run_pairs"];
const run1Keys = ["person", "wrong", "pages", "documents"];
const rateKeys = ["person", "wrong"];
const costTop = ["bench", "written", "source", "method", "prices", "rows"];
const costKeys = ["model", "effort", "tokens_total_3_runs", "tokens_per_run", "reasoning_inside_tokens_out",
  "usd_api_equiv_per_run_mean", "usd_api_equiv_per_page_mean", "min", "max", "usd_per_run_each", "reported_usd_per_run",
  "sanity", "coverage", "minutes_per_page_median", "price_source_url", "prices_per_mtok"];
const coverageKeys = ["scored_calls_with_tokens", "scored_calls_expected", "all_logged_calls", "all_calls_with_tokens",
  "scored_calls_estimated", "scored_calls_recovered_from_codex_sessions", "complete", "note"];
const languageKeys = Array.from({ length: 676 }, (_, i) => String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26));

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
  if (sources.length !== 2) throw new Error("A scoreboard and an API cost file are expected");
  const board = only(JSON.parse(new TextDecoder().decode(sources[0].bytes)), top, "scoreboard");
  if (board.bench !== "UAP-Bench v2" && (typeof board.bench !== "string" || !board.bench)) throw new Error("Missing bench");
  if (!Array.isArray(board.rows) || !Array.isArray(board.pairs)) throw new Error("Missing rows or pairs");
  const costs = only(JSON.parse(new TextDecoder().decode(sources[1].bytes)), costTop, "API costs");
  if (costs.bench !== board.bench || !Array.isArray(costs.rows)) throw new Error("Invalid API cost bench or rows");
  if (!costs.prices || typeof costs.prices !== "object" || Array.isArray(costs.prices)) throw new Error("Missing prices");
  const pricesRead = (costs.prices as Fields).read_date;
  if (typeof pricesRead !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(pricesRead)) throw new Error("Invalid prices.read_date");
  const settings = new Map<string, { usd_api_per_page: number; tokens_estimated: boolean; minutes: number | null }>();
  const settingKey = (model: string, effort: string) => JSON.stringify([model, effort]);
  for (const value of costs.rows) {
    const cost = only(value, costKeys, "cost row");
    if (typeof cost.model !== "string" || typeof cost.effort !== "string") throw new Error("Missing API cost setting");
    const key = settingKey(cost.model, cost.effort);
    if (settings.has(key)) throw new Error(`Duplicate API cost for ${key}`);
    const api = measure(cost.usd_api_equiv_per_page_mean, key);
    if (api === null || api <= 0) throw new Error(`API cost must be above 0 for ${key}`);
    const coverage = only(cost.coverage, coverageKeys, "coverage");
    const estimated = measure(coverage.scored_calls_estimated, "scored_calls_estimated");
    settings.set(key, { usd_api_per_page: api, tokens_estimated: (estimated ?? 0) > 0,
      minutes: measure(cost.minutes_per_page_median, "cost minutes") });
  }
  const languagePages = Object.fromEntries(Object.entries(only(board.language_pages, languageKeys, "language_pages"))
    .sort(([a], [b]) => compare(a, b)).flatMap(([lang, value]) => {
      const entry = only(value, ["pages", "documents", "collection"], `language_pages.${lang}`);
      const pages = measure(entry.pages, `${lang}.pages`), documents = measure(entry.documents, `${lang}.documents`);
      return (pages ?? 0) >= 10 && (documents ?? 0) >= 3
        ? [[lang, { pages, documents, collection: typeof entry.collection === "string" ? entry.collection : null }]] : [];
    }));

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
    const key = settingKey(row.model, row.effort);
    const cost = settings.get(key);
    if (!cost) throw new Error(`Missing API cost for ${key}`);
    settings.delete(key);
    const minutes = measure(row.minutes_per_page_median ?? null, `${id}.minutes`);
    if (minutes !== cost.minutes) throw new Error(`API cost minutes differ for ${id}`);
    const languages = Object.fromEntries(Object.entries(only(row.languages, languageKeys, `${id}.languages`))
      .sort(([a], [b]) => compare(a, b)).map(([lang, value]) => {
        if (!Object.hasOwn(languagePages, lang)) throw new Error(`${id}: ${lang} is below the language floor`);
        return [lang, measure(value, `${id}.${lang}`)];
      }));
    return {
      row: id, model: row.model, effort: row.effort, runs: row.runs,
      combined: measure(row.combined, `${id}.combined`), combined_ci95: bounds(row.combined_ci95, `${id}.combined_ci95`),
      combined_min: measure(row.combined_min, `${id}.combined_min`), combined_max: measure(row.combined_max, `${id}.combined_max`),
      kinds: record(row.kinds, kindKeys, `${id}.kinds`), errors: record(row.errors, errorKeys, `${id}.errors`),
      minutes_per_page_median: minutes,
      usd_reported_per_run: measure(row.usd_reported_per_run ?? null, `${id}.usd`),
      per_run: runs.map(value => {
        const run = only(value, runKeys, `${id}.per_run`);
        if (typeof run.complete !== "boolean") throw new Error(`${id}: run without complete`);
        return { run: run.run as number, combined: measure(run.combined, `${id}.run`), complete: run.complete };
      }).sort((a, b) => a.run - b.run),
      languages, usd_api_per_page: cost.usd_api_per_page, tokens_estimated: cost.tokens_estimated,
    };
  }).sort((a, b) => compare(a.row, b.row));
  if (settings.size) throw new Error("API cost for an unknown setting");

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

  const hashes = await Promise.all(sources.map(async ({ name, bytes }) => {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return { name: name.split(/[\\/]/).pop(),
      sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("") };
  }));
  const data = {
    bench: board.bench, basis: typeof board.basis === "string" ? board.basis : null,
    sources: hashes,
    pages_scored: measure(board.pages_scored ?? null, "pages_scored"),
    documents_scored: measure(board.documents_scored ?? null, "documents_scored"),
    written: typeof board.written === "string" ? board.written : null,
    rows, pairs, language_pages: languagePages, cost_prices_read: pricesRead,
  };
  return JSON.stringify(data, null, 2) + "\n";
}

export async function refresh(io: Io, { scoreboard, cost, out }: { scoreboard: string; cost: string; out: string }) {
  const data = await buildData(await Promise.all([scoreboard, cost].map(async name => ({ name, bytes: await io.read(name) }))));
  await io.write(`${out}.tmp`, data);
  await io.rename(`${out}.tmp`, out);
  return data;
}

const argv = globalThis.process?.argv;
if (argv?.[1] && import.meta.url.startsWith("file:") && (await import("node:url")).pathToFileURL(argv[1]).href === import.meta.url) {
  const [, , scoreboard, cost] = argv;
  if (!scoreboard || !cost) throw new Error("Usage: node scripts/import-benchmark.ts <scoreboard.json> <api-cost.json>");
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
  }, { scoreboard, cost, out });
  for (const { name, sha256 } of JSON.parse(data).sources) console.log(name, sha256);
}
