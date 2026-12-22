export type Measure = number | null;
type Bounds = Measure[] | null;
export type Kind = "form" | "typed" | "teletype" | "handwritten" | "other";
export type ErrorKind = "words" | "punctuation" | "omitted" | "added";
export type Row = {
  row: string; model: string; effort: string; runs: number;
  combined: Measure; combined_ci95: Bounds; combined_min: Measure; combined_max: Measure;
  kinds: Partial<Record<Kind, Measure>> | null;
  errors: Partial<Record<ErrorKind, Measure>> | null;
  usd_reported_per_run: Measure; minutes_per_page_median: Measure;
  usd_api_per_page?: Measure; tokens_estimated?: boolean; languages?: Record<string, Measure>;
  per_run: { run: number; combined: Measure; complete: boolean }[];
};
type Rates<T> = { person: T; wrong: T };
type Pair = {
  a: string; b: string; third: string;
  run1: (Rates<Measure> & { pages: Measure; documents: Measure }) | null;
  mean_over_run_pairs: Rates<Measure> | null; range_over_run_pairs: Rates<Bounds> | null; run_pairs: Measure;
};
export type Data = {
  bench: string; basis: string | null; sources: { name: string; sha256: string }[];
  language_pages?: Record<string, { pages: Measure; documents: Measure; collection: string | null }>;
  cost_prices_read?: string;
  pages_scored: Measure; documents_scored: Measure; written: string | null; rows: Row[]; pairs: Pair[];
};

export const models = new Map<string, [string, string]>([
  ["claude-fable-5-2", ["Fable 5.2", "Anthropic"]], ["claude-opus-5-5", ["Opus 5.5", "Anthropic"]],
  ["claude-opus-5-6", ["Opus 5.6", "Anthropic"]], ["claude-sonnet-5-6", ["Sonnet 5.6", "Anthropic"]],
  ["claude-sonnet-5-5", ["Sonnet 5.5", "Anthropic"]], ["claude-haiku-5-5", ["Haiku 5.5", "Anthropic"]],
  ["gpt-6.3-astra", ["GPT-6.3 Astra", "OpenAI"]],
  ["gpt-6.2-astra", ["GPT-6.2 Astra", "OpenAI"]], ["gpt-6.2-sol", ["GPT-6.2 Sol", "OpenAI"]],
  ["gpt-6.1-terra", ["GPT-6.1 Terra", "OpenAI"]], ["gpt-6-luna", ["GPT-6 Luna", "OpenAI"]],
  ["grok", ["Grok 4.7", "xAI"]], ["muse-wonder-full-1.0", ["Muse Wonder Full 1.0", "Meta"]],
  ["muse-spark-1.3", ["Muse Spark 1.3", "Meta"]], ["muse-ember-1.1", ["Muse Ember 1.1", "Meta"]],
  ["gemini-4-neon", ["Gemini 4 Neon", "Google"]],
]);
export const missing = "not measured yet";
export const name = (id: string) => models.get(id)?.[0] ?? id;
export const numeric = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
export const fixed = (n: Measure | undefined, digits = 1) => numeric(n) ? n === 0 ? "0" : n.toFixed(digits) : missing;
export const count = (n: Measure | undefined) => numeric(n) ? n.toLocaleString("en-US") : missing;

const effortOrder = ["minimal", "low", "medium", "high", "xhigh", "default", "ultra", "max"];
export const effortRank = (effort: string) => effortOrder.indexOf(effort) + 1 || effortOrder.length + 1;
export const errorNames = { words: "Words", punctuation: "Punct.", omitted: "Omitted", added: "Added" };
export const kindNames: Record<Kind, string> = { form: "Form", typed: "Typed", teletype: "Teletype", handwritten: "Handwritten", other: "Other" };
export const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
export const apiPrice = (value: number) => "$" + (value < 0.01 ? value.toPrecision(2) : value.toFixed(2));
export const chartIds = ["index", "cost", "time", "effort", "pairs", "kinds", "languages"] as const;

export type ChartRow = Row & { combined: number; name: string; provider: string; best: boolean };
const measured = (r: Row): r is Row & { combined: number } => numeric(r.combined);
export const modelLabel = (r: ChartRow) => `${r.name} (${r.effort})`;
export const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle] + sorted[middle - 1]) / 2;
};
export const mean = (values: (Measure | undefined)[]) => {
  const ns = values.filter(numeric);
  return ns.length ? ns.reduce((sum, n) => sum + n, 0) / ns.length : null;
};
export function groups<T>(items: T[], key: (item: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item), list = grouped.get(id);
    if (list) list.push(item);
    else grouped.set(id, [item]);
  }
  return grouped;
}

function scatterData(rows: ChartRow[], value: (row: ChartRow) => Measure | undefined) {
  const points = rows.flatMap(row => {
    const x = value(row);
    return numeric(x) && x > 0 ? [{ row, x, y: row.combined }] : [];
  });
  const frontier = points.filter(p => !points.some(q => q.x <= p.x && q.y >= p.y && (q.x < p.x || q.y > p.y)))
    .sort((a, b) => a.x - b.x);
  return { points, frontier };
}

function readingPairs(pairs: Pair[], best: ChartRow[]) {
  const byId = new Map(best.map(row => [row.row, row]));
  const seen = new Set<string>();
  const points = pairs.flatMap(pair => {
    const a = byId.get(pair.a), b = byId.get(pair.b), x = pair.mean_over_run_pairs?.person, y = pair.mean_over_run_pairs?.wrong;
    const pages = pair.run1?.pages, documents = pair.run1?.documents;
    if (!a || !b || a.provider === b.provider || !numeric(x) || !numeric(y) ||
      !numeric(pages) || pages < 50 || !numeric(documents) || documents < 10) return [];
    const id = [a.model, b.model].sort().join("+");
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ a, b, x, y, id, runs: pair.run_pairs }];
  });
  return points.sort((a, b) => a.y - b.y || a.x - b.x).map(p => ({
    ...p, front: !points.some(q => q.x <= p.x && q.y <= p.y && (q.x < p.x || q.y < p.y)),
  }));
}
export type ReadingPair = ReturnType<typeof readingPairs>[number];
export const pairName = (p: ReadingPair) => `${p.a.name} + ${p.b.name}`;

function effortData(byModel: Map<string, ChartRow[]>) {
  return [...byModel.values()].flatMap(rows => {
    const named = rows.filter(row => row.effort !== "default");
    if (rows.length < 3 || named.length < 2) return [];
    const low = named[0], high = named[named.length - 1];
    return [{ low, high, middle: rows.filter(r => r !== low && r !== high), gain: Number((high.combined - low.combined).toFixed(2)) }];
  }).sort((a, b) => b.gain - a.gain || a.low.model.localeCompare(b.low.model));
}

export function prepare(data: Data) {
  const providers = ["Anthropic", "OpenAI", "Meta", "xAI", "Google"];
  const rows: ChartRow[] = data.rows.filter(measured).map(r => ({
    ...r, name: name(r.model), provider: models.get(r.model)?.[1] ?? "Unknown", best: false,
  })).sort((a, b) => b.combined - a.combined || a.row.localeCompare(b.row));
  const byModel = groups(rows, r => r.model);
  const best = [...byModel.values()].map(group => group[0]);
  for (const row of best) row.best = true;
  for (const group of byModel.values()) group.sort((a, b) => effortRank(a.effort) - effortRank(b.effort) || a.row.localeCompare(b.row));
  const kindMeans = (Object.keys(kindNames) as Kind[]).map(key => ({ key, mean: mean(best.map(r => r.kinds?.[key])) }));
  kindMeans.sort((a, b) => compare(a.mean, b.mean, false));
  const languagePages = data.language_pages ?? {};
  const languages = Object.keys(languagePages).sort((a, b) => {
    const order = ["en", "pt", "es"];
    return (order.indexOf(a) + 1 || 4) - (order.indexOf(b) + 1 || 4) || a.localeCompare(b);
  });
  const runs = data.rows.map(r => r.runs).filter(numeric);
  const minRuns = Math.min(...runs), maxRuns = Math.max(...runs);
  const runCount = runs.length ? minRuns === maxRuns ? `${minRuns}` : `${minRuns} to ${maxRuns}` : missing;
  const runLabel = runCount + (minRuns !== maxRuns || !runs.length ? " runs" : minRuns === 1 ? " run each" : " runs each");
  return { data, best, byModel, languages, languagePages, kindMeans, rows, runCount, runLabel,
    cost: scatterData(rows, r => r.usd_api_per_page), time: scatterData(rows, r => r.minutes_per_page_median),
    pairs: readingPairs(data.pairs, best), effort: effortData(byModel), modelCount: new Set(data.rows.map(r => r.model)).size,
    providers: providers.filter(p => rows.some(r => r.provider === p)),
    source: `${data.bench} · ${count(data.pages_scored)} pages, ${count(data.documents_scored)} documents · ${runLabel} · stillalone.org/benchmark`,
  };
}
export type Board = ReturnType<typeof prepare>;

export function compare(a: string | Measure | undefined, b: string | Measure | undefined, asc = true) {
  if (a == null) return b == null ? 0 : 1;
  if (b == null) return -1;
  const cmp = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
  return asc ? cmp : -cmp;
}
