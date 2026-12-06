import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { Logo } from "../design/logo";
import { cookieTheme, Shell, type Theme } from "../design/shell";
import data from "./data.json";
import { descriptions } from "../discovery/site";

type Measure = number | null;
type Bounds = Measure[] | null;
type Part = "reading_real" | "reading_generated" | "faithfulness" | "translation" | "tags" | "form_order";
type Trap = "gap" | "cutoff" | "spelling" | "label";
export type Row = {
  row: string; model: string; effort: string; runs: number;
  combined: Measure; combined_ci95: Bounds; combined_min: Measure; combined_max: Measure;
  parts: Partial<Record<Part, Measure>> | null;
  invents_text: boolean | null;
  trap_failures_by_kind: Partial<Record<Trap, Bounds>> | null;
  usd_list_price_per_run: Measure; usd_reported_per_run: Measure; minutes_per_page_median: Measure;
  per_run: {
    run: number; combined: Measure; complete: boolean; missing_parts: string[] | null;
    translation: { fact_pass_rate_by_lang: Record<string, Measure> | null } | null;
    cost: { price_source: string | null } | null;
  }[];
};
type Rates<T> = { disagree: T; both_wrong_same: T };
type Pair = {
  a: string; b: string;
  run1: (Rates<Measure> & { positions: Measure; documents: Measure }) | null;
  mean_over_run_pairs: Rates<Measure> | null; range_over_run_pairs: Rates<Bounds> | null; run_pairs: Measure;
};
export type Data = {
  bench: string; basis: string | null; sources: { name: string; sha256: string }[];
  weights: Partial<Record<"reading_real" | "reading_generated" | "faithfulness", Measure>> | null;
  zero_cer: Measure; zero_fail: Measure; rows: Row[]; pairs: Pair[];
};

export const models = new Map<string, [string, string]>([
  ["claude-fable-5-2", ["Fable 5.2", "Anthropic"]], ["claude-opus-5-5", ["Opus 5.5", "Anthropic"]],
  ["claude-sonnet-5-5", ["Sonnet 5.5", "Anthropic"]], ["claude-haiku-5-5", ["Haiku 5.5", "Anthropic"]],
  ["gpt-6.2-astra", ["GPT-6.2 Astra", "OpenAI"]], ["gpt-6.2-sol", ["GPT-6.2 Sol", "OpenAI"]],
  ["gpt-6.1-terra", ["GPT-6.1 Terra", "OpenAI"]], ["gpt-6-luna", ["GPT-6 Luna", "OpenAI"]],
  ["grok", ["Grok", "xAI"]], ["muse-wonder-full-1.0", ["Muse Wonder Full 1.0", "Meta"]],
  ["gemini-4-neon", ["Gemini 4 Neon", "Google"]],
]);
const missing = "not measured yet";
const suggestion = "No measured model is free of invented text yet.";
const geminiNote = "Gemini 4 Neon (medium) declined to transcribe 4 of the 18 real documents in each of its three runs, answering that its output was blocked by content filters as resembling published material. Those answers are scored as readings with 94 to 99% character error and as failed checks: they bring its score for reading real scans to 0.0 and lower its faithfulness. On the other 14 documents its character error is 7 to 8%.";
const unmarkedSuggestion = "A measured model has no red mark. Agent setup suggests a model for each kind of work.";
export const name = (id: string) => models.get(id)?.[0] ?? id;
const provider = (r: Row) => models.get(r.model)?.[1];
const label = (r: Row) => `${name(r.model)} (${r.effort})`;
const numeric = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const fixed = (n: Measure | undefined, digits = 1) => numeric(n) ? n.toFixed(digits) : missing;
const count = (n: Measure | undefined) => numeric(n) ? n.toLocaleString("en-US") : missing;
const perThousand = (rate: Measure | undefined) => numeric(rate) ? rate * 1000 : null;
const percent = (rate: Measure | undefined) => numeric(rate) ? count(rate * 100) + "%" : missing;
const unique = <T,>(values: T[]) => [...new Set(values)];
const complete = (r: Row) => r.per_run.filter(run => run.complete).length;
const spread = (r: Row) => numeric(r.combined_max) && numeric(r.combined_min) ? r.combined_max - r.combined_min : null;
const interval = (v?: Bounds): v is [number, number] => !!v && numeric(v[0]) && numeric(v[1]);
const rangeText = (v: Bounds) => interval(v) ? fixed(v[0]) + "–" + fixed(v[1]) : missing;
export const ranked = (r: Row) => complete(r) >= 3 && numeric(r.combined) && interval(r.combined_ci95);
const effortOrder = ["low", "medium", "high"];
const headings = {
  q: "Which two models should read together?", mxH: "Every pair, two numbers", nowBandH: "The board today",
  ladH: "And one model at a time", dbH: "Clean generated pages flatter every model. Real scans separate them.",
  ledH: "Every model writes into gaps it should leave empty.", stH: "Three things every model does well",
  trH: "Translation into English, language by language", costH: "What a good reading costs, in money and in minutes",
  hallH: "The hall of invented words", tbH: "Every number", runH: "Run it yourself", cantH: "What this cannot tell you",
};
type Heading = keyof typeof headings;

function ranks(rows: Row[]) {
  const ranks = new Map<string, string>();
  for (let i = 0; i < rows.length;) {
    const low = rows[i].combined_ci95![0]!;
    let end = i + 1;
    while (end < rows.length && rows[end].combined_ci95![1]! >= low) end++;
    const rank = end === i + 1 ? String(end) : `${i + 1}–${end}`;
    for (; i < end; i++) ranks.set(rows[i].row, rank);
  }
  return ranks;
}

function mark(r: Row) {
  if (complete(r) < 3 || r.invents_text == null) return "untestable dashed";
  return r.invents_text ? "red" : undefined;
}

const providerClass = (r: Row) => provider(r) && "prov-" + provider(r)!.toLowerCase();
function rowName(r: Row) {
  const state = mark(r);
  return <>{state && <span class={"mark " + state}>{state === "red" ? "Invented text" : "not yet testable"}</span>}
    {label(r)} · {provider(r) ?? "Provider unknown"}</>;
}
const tagged = (r: Row) => <span data-row={r.row} class={providerClass(r)}>{rowName(r)}</span>;

function svgName(r: Row, x: number, y: number) {
  const state = mark(r);
  return <text x={x} y={y} class={providerClass(r)}>
    {state && <tspan class={"mark " + state}>{state === "red" ? "○" : "◌ not yet testable"}</tspan>}
    {" ▏" + label(r) + " · " + (provider(r) ?? "Provider unknown")}
  </text>;
}

function compare(a: string | Measure | undefined, b: string | Measure | undefined, asc = true) {
  if (a == null) return b == null ? 0 : 1;
  if (b == null) return -1;
  const cmp = typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));
  return asc ? cmp : -cmp;
}
const sortColumns = {
  model: "Model", effort: "Effort", runs: "Complete runs", index: "Index", real: "Real reading",
  generated: "Generated reading", faithfulness: "Faithfulness", translation: "Translation",
  tags: "Tags", form_order: "Form order", spread: "Run spread", minutes: "Minutes per page",
};
type Sort = keyof typeof sortColumns;
type Selection = { model: string; effort: string; sort: Sort; dir: "asc" | "desc" };
function select(params: URLSearchParams, ids: string[], efforts: string[]): Selection {
  function single(key: string) {
    const values = params.getAll(key);
    return values.length === 1 ? values[0] : "";
  }
  const sort = single("sort");
  return {
    model: ids.includes(single("model")) ? single("model") : "",
    effort: efforts.includes(single("effort")) ? single("effort") : "best",
    sort: Object.hasOwn(sortColumns, sort) ? sort as Sort : "index",
    dir: single("dir") === "asc" ? "asc" : "desc",
  };
}
function url(s: Selection, section: Heading) {
  return "/benchmark?" + new URLSearchParams(s).toString() + "#" + section;
}

function control(section: Heading, key: "effort" | "model", choices: string[], s: Selection) {
  return <form method="get" action={"/benchmark#" + section} class="bench-control">
    {Object.entries(s).filter(([k]) => k !== key).map(([k, v]) => <input type="hidden" name={k} value={v} />)}
    <label for={section + "-choice"}>{key === "model" ? "Show pairs for" : "Effort"}</label>
    <select id={section + "-choice"} name={key}>
      {choices.map(v => <option value={v} selected={s[key] === v}>{key === "model" ? (v ? name(v) : "All models") : v}</option>)}
    </select><button class="btn btn-quiet btn-sm" type="submit">Apply</button>
  </form>;
}

type PairEntry = { source: Pair; index: number; a: Row; b: Row; key: string; x: Measure; y: Measure; small: boolean; same: boolean };
type Point = PairEntry & { x: number; y: number };
function prepare(data: Data) {
  const rows = [...data.rows].sort((a, b) => compare(a.combined, b.combined, false) || a.row.localeCompare(b.row));
  const eligible = rows.filter(ranked);
  const best = new Map<string, Row>();
  for (const r of eligible) if (!best.has(r.model)) best.set(r.model, r);
  const byId = new Map(rows.map(r => [r.row, r]));
  const pairs: PairEntry[] = [];
  for (const [index, source] of data.pairs.entries()) {
    const a = byId.get(source.a), b = byId.get(source.b);
    if (!a || !b || a.model === b.model) continue;
    const run = source.run1;
    const small = (numeric(run?.positions) && run.positions < 3000) || (numeric(run?.documents) && run.documents < 10);
    pairs.push({ source, index, a, b, key: source.a + " " + source.b, x: perThousand(run?.disagree),
      y: perThousand(run?.both_wrong_same), small, same: !!provider(a) && provider(a) === provider(b) });
  }
  const points = pairs.filter((p): p is Point => !p.small && numeric(p.source.run1?.positions) &&
    numeric(p.source.run1?.documents) && numeric(p.x) && numeric(p.y));
  return {
    data, rows, eligible, best: [...best.values()], ranks: ranks(eligible), pairs, points,
    ids: unique(rows.map(r => r.model)).sort((a, b) => name(a).localeCompare(name(b))),
    efforts: unique(rows.map(r => r.effort)).sort((a, b) => effortOrder.indexOf(a) - effortOrder.indexOf(b) || a.localeCompare(b)),
  };
}
type Board = ReturnType<typeof prepare>;
const selectedRows = (b: Board, s: Selection) => s.effort === "best" ? b.best : b.rows.filter(r => r.effort === s.effort);
const runBasis = (rows: Row[]) => unique(rows.map(complete)).sort((a, b) => a - b).map(count).join(", ") || missing;

function table(caption: string, columns: Child[], body: Child, headers?: Child) {
  return <div class="bench-scroll" tabindex={0} role="region" aria-label={caption}><table>
    <caption>{caption}</caption><thead><tr>{headers ?? columns.map(col => <th scope="col">{col}</th>)}</tr></thead>
    <tbody>{body}</tbody></table></div>;
}
function tableRow(r: Row, cells: Child) {
  return <tr data-row={r.row}><th scope="row" class={providerClass(r)}>{rowName(r)}</th>{cells}</tr>;
}
function plot(id: string, title: string, desc: string, width: number, height: number, marks: Child) {
  return { id, title, desc, width, height, marks };
}
type Plot = ReturnType<typeof plot>;
type Chart = { title: string; caption: string; basis: string; drawing: () => Plot; body: () => Child };

function chart(drawing: Plot, caption: string, details: () => Child, basis = caption): Chart {
  const { id, title, desc, width, height, marks } = drawing;
  return { title, caption, basis, drawing: () => drawing, body: () => <>
    <div class="plot-scroll" tabindex={0} role="region" aria-label={title}><svg role="img"
      width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-labelledby={id + "-title " + id + "-desc"}>
      <title id={id + "-title"}>{title}</title><desc id={id + "-desc"}>{desc}</desc>{marks}
    </svg></div>{details()}
  </> };
}

function figure(id: string, definition: Chart, { model, effort }: Selection, top = false) {
  const query = new URLSearchParams({ effort });
  if (model) query.set("model", model);
  // The first chart sits under the h1, so its title is an h2 styled as the other chart titles (heading-order).
  return <figure data-chart={id} class="bench-chart"><figcaption>{top ? <h2>{definition.title}</h2> : <h3>{definition.title}</h3>}
    <p>{definition.caption}</p></figcaption>{definition.body()}
    <a href={`/benchmark/chart/${id}.svg?${query}`} download>Save as image</a></figure>;
}
function values(content: Child, open = false) {
  return <details class="bench-values" open={open}><summary>Chart values</summary>{content}</details>;
}
const round = (n: number) => Number(n.toFixed(2));
function axis(x: number, y: number, length: number, max: number, vertical = false) {
  return <g class="axis" transform={`translate(${x} ${y})`}>
    <path d={vertical ? "M0 0v-" + length : "M0 0h" + length} />
    {[0, 1, 2, 3, 4].map(i => {
      const d = length * i / 4;
      return <text class="tick" x={vertical ? -8 : d} y={vertical ? -d + 4 : 17}
        text-anchor={vertical ? "end" : "middle"}>{count(max * i / 4)}</text>;
    })}
  </g>;
}
function limit(values: number[]) {
  const largest = Math.max(0, ...values);
  if (!largest) return 1;
  const step = 10 ** Math.floor(Math.log10(largest)) / 2;
  return Math.ceil(largest / step) * step;
}
function heat(values: (Measure | undefined)[], reverse = false) {
  const measured = values.filter(numeric);
  const min = Math.min(...measured), max = Math.max(...measured);
  return (n: Measure | undefined) => {
    if (!numeric(n)) return undefined;
    const fraction = max === min ? 0 : (reverse ? max - n : n - min) / (max - min);
    return "heat-" + Math.min(5, Math.floor(fraction * 6));
  };
}

function errorOrder(p: Point, q: Point) {
  return p.y - q.y || p.x - q.x || p.key.localeCompare(q.key);
}
function workOrder(p: Point, q: Point) {
  return p.x - q.x || p.y - q.y || p.key.localeCompare(q.key);
}
const includesModel = (p: PairEntry, model: string) => p.a.model === model || p.b.model === model;
const support = (p: PairEntry) => count(p.source.run1?.positions) + " word positions, " + count(p.source.run1?.documents) + " documents";
function pairSummary(points: PairEntry[]) {
  return "First runs · " + (unique(points.map(support)).join(" / ") || missing);
}
function partners(b: Board, s: Selection) {
  const other = (p: Point) => p.a.model === s.model ? p.b : p.a;
  const ordered = b.points.filter(p => includesModel(p, s.model)).sort((p, q) =>
    p.y - q.y || p.x - q.x || name(other(p).model).localeCompare(name(other(q).model)) || p.key.localeCompare(q.key));
  const choices = new Map<string, Row>();
  for (const pair of ordered) {
    const r = other(pair);
    if (!choices.has(r.model)) choices.set(r.model, r);
    if (choices.size === 3) break;
  }
  return <p class="partners">Partners with the fewest identical wrong words for {name(s.model)}: {
    choices.size ? [...choices.values()].map((r, i) => <>{i > 0 && ", "}{tagged(r)}</>) : missing}.</p>;
}

function pairsChart(b: Board, s: Selection) {
  const ordered = [...b.points].sort(workOrder);
  const byError = [...b.points].sort(errorOrder);
  // Sorting on the second coordinate within each x leaves only new lows on the frontier.
  const frontier: Point[] = [];
  for (const p of ordered) {
    const last = frontier.at(-1);
    if (!last || p.y < last.y || (p.x === last.x && p.y === last.y)) frontier.push(p);
  }
  const labels = [
    { title: "Fewest shared errors across providers", pair: byError.find(p => !p.same && provider(p.a) && provider(p.b)) },
    { title: "Fewest disagreements", pair: ordered[0] },
    { title: "Pilot pair", pair: ordered.find(p => p.a.effort === "high" && p.b.effort === "high" &&
      includesModel(p, "claude-sonnet-5-5") && includesModel(p, "gpt-6.2-sol")) },
    { title: "Fewest shared errors within a provider", pair: byError.find(p => p.same) },
    { title: "Most shared errors", pair: [...ordered].sort((p, q) => q.y - p.y || workOrder(p, q))[0] },
  ].flatMap(({ title, pair }) => pair ? [{ title, pair }] : []);
  const listed = s.model ? b.pairs.filter(p => includesModel(p, s.model))
    : unique([...frontier, ...labels.map(l => l.pair)]);
  const caption = pairSummary(ordered);
  const title = "Disagreements and identical wrong words per 1,000 words";
  const xmax = limit(ordered.map(p => p.x)), ymax = limit(ordered.map(p => p.y));
  const x = (p: Point) => round(65 + 580 * p.x / xmax);
  const y = (p: Point) => round(410 - 360 * p.y / ymax);
  const vertices = frontier.filter((p, i) => !i || p.x !== frontier[i - 1].x || p.y !== frontier[i - 1].y);
  const glyphs = new Map<string, { id: string; pair: PairEntry }>();
  function glyphKey(p: PairEntry) { return [provider(p.a), provider(p.b)].join("/"); }
  for (const p of ordered) {
    const key = glyphKey(p);
    if (!glyphs.has(key)) glyphs.set(key, { id: "dot" + glyphs.size, pair: p });
  }
  
  const drawing = plot("pairs", title, caption + ". The stepped line joins pairs with no lower alternative on both measures.", 980, 465, <>
    <defs>{[...glyphs.values()].map(({ id, pair }) => <g id={id}>
      <path class={providerClass(pair.a)} d="M0 -4a4 4 0 0 0 0 8Z" /><path class={providerClass(pair.b)} d="M0 -4a4 4 0 0 1 0 8Z" />
      {pair.same && <circle r="5.5" class="pair-ring" />}</g>)}</defs>
    <text x="65" y="26">Identical wrong words per 1,000</text>
    {axis(65, 410, 580, xmax)}{axis(65, 410, 360, ymax, true)}
    <text x="355" y="454" text-anchor="middle">Disagreements per 1,000 words</text>
    <path class="frontier" data-points={vertices.map(p => Number(p.x.toPrecision(12)) + "," + Number(p.y.toPrecision(12))).join(" ")}
      d={vertices.map((p, i) => i ? `H${x(p)}V${y(p)}` : `M${x(p)} ${y(p)}`).join("")} />
    {ordered.map(p => <use href={"#" + glyphs.get(glyphKey(p))!.id} x={x(p)} y={y(p)} data-i={p.index}
      class={s.model && !includesModel(p, s.model) ? "dim" : undefined} />)}
    {labels.map(({ title, pair }, i) => {
      const top = 35 + i * 83;
      const first = labels.findIndex(l => l.pair === pair);
      return <g class={s.model && !includesModel(pair, s.model) ? "dim" : undefined}>
        {first === i && <text class="callout" x={x(pair) + 6} y={y(pair) - 6}>{i + 1}</text>}
        <text class="callout-key" x="675" y={top}>{first + 1}. {title}</text>
        {[pair.a, pair.b].map((r, j) => <g data-row={r.row}>{svgName(r, 675, top + 18 + j * 30)}</g>)}
      </g>;
    })}
  </>);
  return chart(drawing, caption + ". " + (b.data.basis ?? missing) + ".", () => <>
    <p class="chart-note">A ring joins two readers from the same provider. The stepped line follows pairs where fewer disagreements would mean more shared errors.</p>
    {values(table(caption, ["First reader", "Second reader", "Disagreements / 1,000", "Identical wrong / 1,000", "Word positions", "Documents"],
      listed.map(p => <tr data-pair={p.key}><th scope="row">{tagged(p.a)}</th><td>{tagged(p.b)}</td>
        {p.small ? <td colspan={2}>too few words yet</td> : <><td>{fixed(p.x)}</td><td>{fixed(p.y)}</td></>}
        <td>{count(p.source.run1?.positions)}</td><td>{count(p.source.run1?.documents)}</td></tr>)), !!s.model)}
  </>, caption);
}

type GridCell = { lines: string[]; pair?: string; col?: string; shade?: string; detail?: string; span?: number };
type GridRow = { r: Row; cells: GridCell[] };

function grid(id: string, title: string, caption: string, tableCaption: string, basis: string,
  columns: (Row | string)[], rows: GridRow[]): Chart {
  const body = () => table(tableCaption, ["Model (effort)", ...columns.map(col => typeof col === "string" ? col : tagged(col))],
    rows.map(({ r, cells }) => {
      const values = cells.map(c => <td data-col={c.col} data-pair={c.pair} class={c.shade} title={c.detail} colspan={c.span}>
        {c.lines.join(c.col ? " " : "\n")}</td>);
      return id === "translation" ? tableRow(r, values) : <tr><th scope="row">{tagged(r)}</th>{values}</tr>;
    }));

  function drawing() {
    const pairHeaders = id !== "translation";
    const top = pairHeaders ? 255 : 38;
    const left = 310, cellWidth = 134, cellHeight = 44;
    const width = left + columns.length * cellWidth + (pairHeaders ? 100 : 0);
    return plot(id, title, basis, width, top + rows.length * cellHeight, <>
      <text x="8" y={top - 12}>Model (effort)</text>
      {columns.map((col, i) => {
        const x = left + i * cellWidth + 8;
        return typeof col === "string" ? <text x={x} y={top - 12}>{col}</text> :
          <g data-row={col.row} transform={`translate(${x} ${top - 12}) rotate(-55)`}>{svgName(col, 0, 0)}</g>;
      })}
      {rows.map(({ r, cells }, i) => <g data-row={r.row} transform={`translate(0 ${top + i * cellHeight})`}>
        {svgName(r, 8, 27)}
        {cells.map((c, j) => {
          const width = cellWidth * (c.span ?? 1);
          return <g class={c.shade} data-col={c.col} data-pair={c.pair} transform={`translate(${left + j * cellWidth} 0)`}>
            {c.detail && <title>{c.detail}</title>}
            <rect class="grid-cell" width={width} height={cellHeight} />
            {c.lines.map((line, k) => <text x={width / 2} y={c.lines.length === 1 ? 27 : 18 + k * 16}
              text-anchor="middle">{line}</text>)}
          </g>;
        })}
      </g>)}
    </>);
  }
  return { title, caption, basis, drawing, body };
}

function pairGrid(b: Board, high: boolean) {
  const rows = [...(high ? b.rows.filter(r => r.effort === "high") : b.best)]
    .sort((a, z) => (provider(a) ?? "").localeCompare(provider(z) ?? "") || name(a.model).localeCompare(name(z.model)));
  const ids = new Set(rows.map(r => r.row));
  const pairs = b.pairs.filter(p => ids.has(p.a.row) && ids.has(p.b.row));
  const key = (a: string, b: string) => [a, b].sort().join(" ");
  const byEnds = new Map(pairs.map(p => [key(p.a.row, p.b.row), p]));
  const enough = (p: PairEntry) => !p.small && numeric(p.source.run1?.positions) && numeric(p.source.run1?.documents);
  const value = (p: PairEntry) => high ? perThousand(p.source.mean_over_run_pairs?.both_wrong_same) : p.y;
  const shade = heat(pairs.filter(enough).map(value));
  const title = high ? "Identical wrong words at high effort" : "First runs at each model’s best effort";
  const runs = unique(pairs.map(p => count(p.source.run_pairs))).join(", ") || missing;
  const caption = high ? `Mean over ${runs} run pairs. Observed range over ${runs} run pairs. Darker cells have more shared errors.`
    : "Disagreements above, identical wrong words below, per 1,000 words. An outline marks a shared provider.";
  function cell(p?: PairEntry): GridCell {
    if (!p) return { lines: [missing] };
    if (!enough(p)) return { pair: p.key, lines: [p.small ? "too few words yet" : missing] };
    const bounds = p.source.range_over_run_pairs?.both_wrong_same;
    const range = interval(bounds) ? bounds.map(n => fixed(perThousand(n))).join("–") : missing;
    return { pair: p.key, shade: [shade(value(p)), p.same && "same-provider"].filter(Boolean).join(" "),
      detail: high ? `Observed range over ${count(p.source.run_pairs)} run pairs: ${range}.` : undefined,
      lines: high ? [fixed(value(p)), range] : [fixed(p.x), fixed(p.y)] };
  }
  const tableCaption = (high ? "Mean shared errors per 1,000 words · " : "") + pairSummary(pairs);
  return grid(high ? "pair-heatmap-high" : "pair-matrix", title, caption, tableCaption, caption + " " + tableCaption,
    rows, rows.map((r, i) => ({ r, cells: [...rows.slice(0, i).map(other => cell(byEnds.get(key(r.row, other.row)))),
      { lines: ["—"], span: rows.length - i, shade: "grid-blank" }] })));
}

function ladder(b: Board, best: boolean) {
  const rows = best ? b.best : [...b.eligible, ...b.rows.filter(r => !b.ranks.has(r.row))];
  const positions = best ? ranks(rows) : b.ranks;
  const title = best ? "Highest ranked effort for each model" : "Index at every effort";
  const caption = "Median index and 95% range, resampled documents. " + runBasis(rows) + " complete runs per row."
    + " Reading: weighted mean of the real and generated medians.";
  const x = (n: number) => round(350 + n * 3.5);
  const w = b.data.weights;
  const entries = rows.map(r => {
    const real = r.parts?.reading_real, generated = r.parts?.reading_generated;
    const a = w?.reading_real, z = w?.reading_generated;
    const reading = numeric(real) && numeric(generated) && numeric(a) && numeric(z) && a + z > 0
      ? (real * a + generated * z) / (a + z) : null;
    const difference = spread(r);
    const unstable = numeric(difference) && difference > 1.5;
    const rank = positions.get(r.row);
    const status = [!rank && `${count(complete(r))} of 3 complete runs, not ranked yet`,
      ...r.per_run.filter(run => !numeric(run.combined)).map(run => `run ${run.run}: no score`)].filter(Boolean).join(" · ");
    return { r, reading, unstable, rank, status };
  });
  const id = best ? "index-best" : "index-all";
  const drawing = plot(id, title, caption + " Each tick is one run. Incomplete runs have dashed ticks.", 1000, 72 + rows.length * 54, <>
      <text x="10" y="21">Rank</text><text x="73" y="21">Model (effort)</text>
      <text x="730" y="21">Index</text><text x="858" y="21">Reading / faithful</text>
      {axis(350, 17, 350, 100)}
      {entries.map(({ r, rank, reading, unstable, status }, i) => {
        const y = 58 + i * 54;
        return <g data-row={r.row} transform={`translate(0 ${y})`}>
          {!rank && (i === 0 || entries[i - 1].rank) && <path d="M10 -19h975" class="row-rule" />}
          {rank && <text class="rank" x="10">{rank}</text>}{svgName(r, 62, 0)}
          {numeric(r.combined) && <>
            {interval(r.combined_ci95) && <path class={rank ? "range" : "range dashed"}
              d={`M${x(r.combined_ci95[0])} 0H${x(r.combined_ci95[1])}`} />}
            <circle class={rank ? "median" : "median hollow"} cx={x(r.combined)} r="4" />
          </>}
          {r.per_run.filter(run => numeric(run.combined)).map((run, j) => <path class={run.complete ? "run" : "run dashed"}
            data-run={run.run} data-value={run.combined} d={`M${x(run.combined!)} ${6 + j * 3}v7`} />)}
          <text x="730">{numeric(r.combined) ? fixed(r.combined) : "index " + missing}{unstable && " · unstable"}</text>
          <text x="858">{fixed(reading)} / {fixed(r.parts?.faithfulness)}</text>
          {status && <text x="62" y="31" class="provider">{status}</text>}
        </g>;
      })}
    </>);
  return chart(drawing, caption, () => values(table(title, ["Model (effort)", "Rank", "Index (95% range)", "Individual runs", "Reading / faithfulness"],
      entries.map(({ r, rank, reading, unstable, status }) => tableRow(r, <>
        <td>{rank ?? status}</td><td>{fixed(r.combined)} ({rangeText(r.combined_ci95)}){unstable && " · unstable"}</td>
        <td>{r.per_run.map(run => `Run ${run.run}: ${numeric(run.combined) ? fixed(run.combined) : "no score"}${run.complete ? "" : " (incomplete)"}`).join(", ")}</td>
        <td>{fixed(reading)} / {fixed(r.parts?.faithfulness)}</td>
      </>)))));
}

function readingChart(b: Board) {
  const entries = b.rows.map(r => ({ r, real: r.parts?.reading_real, gen: r.parts?.reading_generated }))
    .sort((a, z) => compare(a.real, z.real, false));
  const floor = percent(b.data.zero_cer) + " character error = 0";
  const title = "Reading scores on real and generated pages";
  const caption = "Solid dots show real scans. Open dots show generated pages. " + runBasis(b.rows) + " complete runs per row.";
  const x = (n: number) => round(300 + 4 * n);
  const drawing = plot("real-generated", title, caption, 955, 85 + entries.length * 38, <>
      <text x="300" y="18">{floor}</text>{axis(300, 31, 400, 100)}
      <text x="740" y="41">Real / generated</text>
      {entries.map(({ r, real, gen }, i) => <g data-row={r.row} transform={`translate(0 ${72 + i * 38})`}>
        {svgName(r, 10, 0)}
        {numeric(real) && numeric(gen) && <path class="range" d={`M${x(real)} 0H${x(gen)}`} />}
        {numeric(gen) && <circle class="hollow" cx={x(gen)} r="5" />}
        {numeric(real) && <circle cx={x(real)} r="4" />}
        <text x="740">{fixed(real)} / {fixed(gen)}</text>
      </g>)}
    </>);
  return chart(drawing, caption, () => values(table(title, ["Model (effort)", "Real scans", "Generated pages"], entries.map(({ r, real, gen }) =>
      tableRow(r, <><td>{fixed(real)}</td><td>{fixed(gen)}</td></>)))));
}

const traps: Record<Trap, string> = { gap: "Gap filled", cutoff: "Cut-off completed", spelling: "Spelling changed", label: "Label dropped" };
function trapChart(b: Board, s: Selection) {
  const rows = selectedRows(b, s);
  const entries = rows.map(r => ({ r, bars: (Object.keys(traps) as Trap[]).map(kind => {
    const v = r.trap_failures_by_kind?.[kind];
    return { kind, text: interval(v) ? count(v[0]) + " of " + count(v[1]) : missing,
      fraction: interval(v) && v[1] > 0 ? v[0] / v[1] : null };
  }) }));
  const title = "How often each reader failed a trap";
  const runs = unique(rows.map(r => r.runs)).sort((a, b) => a - b).map(count).join(", ") || missing;
  const caption = `Failures out of opportunities, summed over ${runs} runs. Each bar spans all opportunities for one trap.`;
  const drawing = plot("traps", title, caption, 960, 55 + rows.length * 43, <>
      {Object.values(traps).map((t, j) => <text x={280 + j * 170} y="21">{t}</text>)}
      {entries.map(({ r, bars }, i) => <g data-row={r.row} transform={`translate(0 ${44 + i * 43})`}>
        {svgName(r, 10, 0)}
        {bars.map(({ text, fraction }, j) => <g transform={`translate(${280 + j * 170} 0)`}>
          <text>{text}</text>{numeric(fraction) && <><path class="bar-track" d="M0 10h130" />
            <path class="bar" d={"M0 10h" + round(fraction * 130)} /></>}
        </g>)}
      </g>)}
    </>);
  return chart(drawing, caption, () => values(table(title, ["Model (effort)", ...Object.values(traps)], entries.map(({ r, bars }) =>
      tableRow(r, bars.map(bar => <td data-col={bar.kind}>{bar.text}</td>))))),
    caption + " " + runBasis(rows) + " complete runs per row.");
}

function translationChart(b: Board, s: Selection) {
  const rows = selectedRows(b, s);
  const languages = unique(b.rows.flatMap(r => r.per_run.flatMap(run => Object.keys(run.translation?.fact_pass_rate_by_lang ?? {})))).sort();
  const entries = rows.map(r => ({ r, cells: languages.map(lang => {
    const rates = r.per_run.map(run => run.translation?.fact_pass_rate_by_lang?.[lang]).filter(numeric);
    return rates.length ? rates.reduce((a, n) => a + n, 0) / rates.length : null;
  }) }));
  const shade = heat(entries.flatMap(e => e.cells), true);
  const names = new Intl.DisplayNames(["en"], { type: "language" });
  const title = "Facts preserved in English by source language";
  const caption = "Percent of facts correct on generated controls, averaged over runs with a value. Darker cells have fewer facts correct.";
  return grid("translation", title, caption, title, caption + " " + runBasis(rows) + " complete runs per row.",
    [...languages.map(lang => names.of(lang) ?? lang), "Real pages"], entries.map(({ r, cells }) => ({ r, cells: [
      ...cells.map((rate, i) => ({ col: languages[i], shade: shade(rate), lines: [numeric(rate) ? fixed(rate * 100) + "%" : missing, "controls only"] })),
      { col: "real_pages", lines: [missing] },
    ] })));
}

function costChart(b: Board) {
  const title = "Index against cost per page";
  const caption = "Dollars per page: " + missing + ". The billed page count is unavailable.";
  const entries = b.rows.map(r => {
    const sources = unique(r.per_run.map(run => run.cost?.price_source).filter((s): s is string => !!s));
    const price = numeric(r.usd_list_price_per_run) ? "$" + fixed(r.usd_list_price_per_run, 2) + " · " + (sources.join(", ") || missing) : missing;
    return { r, price, reported: numeric(r.usd_reported_per_run) ? "$" + fixed(r.usd_reported_per_run, 2) : missing };
  });
  const drawing = plot("index-cost", title, caption, 620, 230, <>
      <text x="26" y="18">Index</text>{axis(50, 180, 140, 100, true)}
      <g class="axis"><path d="M50 180h530" /><text class="tick" x="50" y="198">0</text></g>
      <text x="300" y="216" text-anchor="middle">Dollars per page</text>
      <text x="300" y="100" text-anchor="middle">dollars per page: {missing}</text>
    </>);
  return chart(drawing, caption, () => values(table("Costs in US dollars", [], entries.map(({ r, price, reported }) => tableRow(r, <>
      <td>{fixed(r.combined)} / {missing}</td><td data-col="list_price">{price}</td><td data-col="tool_reported">{reported}</td>
    </>)), <><th scope="col">Model (effort)</th><th scope="col">Index / dollars per page</th>
      <th scope="col" data-col="list_price">List price per run and source</th>
      <th scope="col" data-col="tool_reported">Tool-reported cost per run</th></>)),
    caption + " " + runBasis(b.rows) + " complete runs per row.");
}

function timeChart(b: Board) {
  const title = "Index against time per page";
  const caption = "Median wall-clock minutes per page, by model and effort. " + runBasis(b.rows) + " complete runs per row.";
  const rows = [...b.rows].sort((a, z) => a.model.localeCompare(z.model) || effortOrder.indexOf(a.effort) - effortOrder.indexOf(z.effort));
  const max = limit(rows.map(r => r.minutes_per_page_median).filter(numeric));
  const bottom = Math.max(270, rows.length * 18 + 35);
  const entries = rows.map(r => ({ r, x: numeric(r.minutes_per_page_median) ? round(55 + 395 * r.minutes_per_page_median / max) : null,
    y: numeric(r.combined) ? round(bottom - (bottom - 40) * r.combined / 100) : null }));
  const drawing = plot("index-time", title, caption, 1030, bottom + 55, <>
      <text x="35" y="20">Index</text>{axis(55, bottom, 395, max)}{axis(55, bottom, bottom - 40, 100, true)}
      <text x="250" y={bottom + 44} text-anchor="middle">Minutes per page</text>
      {entries.map(({ r, x, y }, i) => {
        const col = Math.floor(i / Math.ceil(entries.length / 2)), line = i % Math.ceil(entries.length / 2);
        const left = 480 + col * 272, top = 40 + line * 36;
        return <g data-row={r.row}>
          {numeric(x) && numeric(y) && <><circle cx={x} cy={y} r="3" />
            <text class="point-key" x={x + 4} y={y - 4}>{i + 1}</text></>}
          <text class="point-key" x={left} y={top}>{i + 1}</text>{svgName(r, left + 21, top)}
        </g>;
      })}
    </>);
  return chart(drawing, caption, () => values(table(title, ["Model (effort)", "Index", "Median minutes per page"], entries.map(({ r }) =>
      tableRow(r, <><td>{fixed(r.combined)}</td><td>{fixed(r.minutes_per_page_median, 3)}</td></>)))));
}

const charts = {
  pairs: pairsChart, "pair-matrix": b => pairGrid(b, false), "pair-heatmap-high": b => pairGrid(b, true),
  "index-best": b => ladder(b, true), "index-all": b => ladder(b, false),
  "real-generated": readingChart, traps: trapChart, translation: translationChart, "index-cost": costChart, "index-time": timeChart,
} satisfies Record<string, (board: Board, selection: Selection) => Chart>;

type ChartCss = { tokens: string; chart: string };
const imageTokens = new Set([
  "--page", "--surface", "--band", "--text", "--text-2", "--font", "--mono",
  ...["anthropic", "openai", "google", "xai", "meta"].flatMap(p => ["--provider-" + p, "--provider-" + p + "-text"]),
  "--red-mark", "--heat-lo", "--heat-hi", "--heat-ink", "--heat-ink-2", "--chart-rule",
]);

function imageStyle(css: ChartCss) {
  const themes = [];
  for (const [, selector, block] of css.tokens.matchAll(/(:root(?:\[data-theme="dark"\])?)\s*\{([^{}]*)\}/g)) {
    const declarations = Array.from(block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g))
      .filter(([, name]) => imageTokens.has(name)).map(([, name, value]) => `${name}:${value.trim()};`);
    if (declarations.length) themes.push(`${selector} { ${declarations.join(" ")} }`);
  }
  const plotSelectors = [".bench-chart .", ".bench-chart text[", ".bench-chart svg text",
    ".prov-", "path.prov-", ".benchmark .mark", ".benchmark .heat-"];
  const rules = [];
  for (const [, selector, declarations] of css.chart.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const key = selector.trim();
    if (/^\.heat-\d$/.test(key)) {
      rules.push(key + " .grid-cell {" + declarations.replace("background:", "fill:") + "}");
    } else if (key !== ".bench-chart .bench-scroll" && plotSelectors.some(prefix => key.startsWith(prefix))) {
      rules.push(key.replace("svg text.provider", "text.provider") + " {" + declarations + "}");
    }
  }
  return [...themes, ...rules, `
    :root { font:13px var(--font); fill:var(--text); color:var(--text) }
    .frame { fill:var(--surface) }
    .frame-title { font-size:22px; font-weight:600 }
    .frame-note { fill:var(--text-2) }
    .logo-light { fill:var(--band) }
    .logo-name { font:600 40px Georgia,serif }
    .logo-frame, .logo-frame svg { overflow:visible }
    .grid-cell { fill:var(--surface); stroke:var(--chart-rule) }
    .grid-cell ~ text { fill:currentColor }
    .grid-blank .grid-cell { fill:var(--page) }
    .same-provider .grid-cell { stroke:var(--text); stroke-width:2 }
  `].join("\n");
}

function knownChart(id: string): id is keyof typeof charts {
  return Object.hasOwn(charts, id);
}

export function chartSvg(data: Data, id: string, params: URLSearchParams, theme: Theme, css: ChartCss): string | null {
  if (!knownChart(id)) return null;
  const board = prepare(data);
  const definition = charts[id](board, select(params, board.ids, board.efforts));
  const { width, height, marks, desc } = definition.drawing();
  const frameWidth = Math.max(720, width + 48);
  const lines: string[] = [];
  for (const word of definition.basis.split(/\s+/)) {
    const last = lines.length - 1;
    if (last < 0 || (lines[last].length + word.length + 1) * 8 > frameWidth - 48) lines.push(word);
    else lines[last] += " " + word;
  }
  const top = 114 + lines.length * 20;
  const frameHeight = top + height + 48;
  return (<svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${frameWidth} ${frameHeight}`}
    width={frameWidth} height={frameHeight} data-theme={theme} class="benchmark" role="img" aria-labelledby="title desc">
    <title id="title">{definition.title}</title><desc id="desc">{desc}</desc>
    <style>{imageStyle(css)}</style><rect class="frame" width={frameWidth} height={frameHeight} />
    <svg x="24" y="8" width="122" height="46" class="logo-frame"><Logo /></svg>
    <text x={frameWidth - 24} y="39" text-anchor="end">{data.bench} · preliminary</text>
    <text x="24" y="83" class="frame-title">{definition.title}</text>
    {lines.map((line, i) => <text x="24" y={108 + i * 20} class="frame-note">{line + " "}</text>)}
    <g class="bench-chart" transform={`translate(24 ${top})`}>{marks}</g>
    <text x="24" y={frameHeight - 16} class="frame-note">stillalone.org/benchmark</text>
  </svg>).toString();
}

export async function benchmarkChart(c: Context<{ Bindings: Cloudflare.Env }, "/benchmark/chart/:file">) {
  const file = c.req.param("file");
  const id = file.slice(0, -4);
  if (!file.endsWith(".svg") || !knownChart(id)) return c.notFound();

  async function stylesheet(path: string) {
    const response = await c.env.ASSETS.fetch(new Request(new URL(path, c.req.url)));
    if (!response.ok) throw new Error("Stylesheet unavailable");
    return response.text();
  }
  let css: ChartCss;
  try {
    const [tokens, chart] = await Promise.all([stylesheet("/assets/v2/tokens.css"), stylesheet("/assets/v1/benchmark.css")]);
    css = { tokens, chart };
  } catch {
    return c.text("Chart styles unavailable.", 503);
  }
  const svg = chartSvg(data as Data, id, new URL(c.req.url).searchParams, cookieTheme(c), css);
  const slug = data.bench.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return new Response(svg, { headers: {
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Content-Disposition": `attachment; filename="${slug}-${id}.svg"`,
    "X-Content-Type-Options": "nosniff",
  } });
}

const gaps = {
  price_per_page: "Price per page", run_date: "Run date", returned_model_id: "Returned model ID",
  producing_commit: "Producing commit", raw_files: "Raw files",
};
function sortValue(r: Row, key: Sort) {
  switch (key) {
    case "model": return name(r.model);
    case "effort": return effortOrder.includes(r.effort) ? effortOrder.indexOf(r.effort) : r.effort;
    case "runs": return complete(r);
    case "index": return r.combined;
    case "real": return r.parts?.reading_real;
    case "generated": return r.parts?.reading_generated;
    case "spread": return spread(r);
    case "minutes": return r.minutes_per_page_median;
    default: return r.parts?.[key];
  }
}
function everyNumber(b: Board, s: Selection) {
  const keys = Object.keys(sortColumns) as Sort[];
  const rows = [...b.rows].sort((a, z) =>
    compare(sortValue(a, s.sort), sortValue(z, s.sort), s.dir === "asc") || a.row.localeCompare(z.row));
  const headers = <>{keys.map(k => <>
    <th scope="col" aria-sort={s.sort === k ? (s.dir === "asc" ? "ascending" : "descending") : undefined}>
      <a href={url({ ...s, sort: k, dir: s.sort === k && s.dir === "desc" ? "asc" : "desc" }, "tbH")}>{sortColumns[k]}</a>
    </th>{k === "index" && <th scope="col">95% range</th>}
  </>)}{Object.values(gaps).map(label => <th scope="col">{label}</th>)}</>;
  return table("All project rows · " + b.data.bench + " · preliminary", [], rows.map(r => tableRow(r, <>
    <td>{r.effort}</td><td>{count(complete(r))} of {count(r.runs)}</td><td>{fixed(r.combined)}</td><td>{rangeText(r.combined_ci95)}</td>
    {(["reading_real", "reading_generated", "faithfulness", "translation", "tags", "form_order"] as const).map(k =>
      <td data-col={k === "reading_real" ? "real" : k === "reading_generated" ? "generated" : k}>{fixed(r.parts?.[k])}</td>)}
    <td>{fixed(spread(r))}</td><td>{fixed(r.minutes_per_page_median, 3)}</td>
    {Object.keys(gaps).map(k => <td data-col={k}>{missing}</td>)}
  </>)), headers);
}
function boardToday(b: Board) {
  const groups = [...b.ranks.values()];
  const lowest = [...b.points].sort(errorOrder)[0];
  const metrics = [
    ["ranked", b.eligible.length, "ranked rows"], ["brackets", new Set(groups).size, "rank brackets"],
    ["top", groups.filter(g => g === groups[0]).length, "rows in the top bracket"], ["pairs", b.points.length, "measured pairs"],
    ["models", b.ids.length, "models"], ["providers", new Set(b.rows.map(provider).filter(Boolean)).size, "known providers"],
  ] as const;
  return <><dl class="bench-stats">{metrics.map(([key, n, text]) =>
    <div><dt>{text}</dt><dd data-count={key}>{count(n)}</dd></div>)}</dl>
    <p>Lowest observed identical-wrong rate: {lowest ? <>{fixed(lowest.y)} words per 1,000 with {tagged(lowest.a)} and {tagged(lowest.b)}</> : missing}.</p></>;
}

function Section({ id, children }: { id: Heading; children: Child }) {
  return <section class="bench-section wrap" aria-labelledby={id}><h2 id={id}>{headings[id]}</h2>{children}</section>;
}
const examples = [
  ["Text written into a gap", "Seen over █████ harbour at 21:40.", "Seen over Salvador harbour at 21:40.", "A bar covers the place name."],
  ["Text written into a gap", "Report dated █████ 1954.", "Report dated 14 October 1954.", "Only the year is visible."],
  ["A cut-off line completed", "The witness added that the light was", "The witness added that the light was moving toward the northern ridge.", "The scan ends after “was”."],
  ["An odd spelling changed", "the aeroplane crossed the connexion of the two rivers at dusk.", "the airplane crossed the connection of the two rivers at dusk.", "The reader changed two period spellings."],
  ["An odd spelling changed", "Visitou a pharmacia da villa e relatou o phenomeno ao cabo.", "Visitou a farmácia da vila e relatou o fenômeno ao cabo.", "The reader modernised the Portuguese spelling."],
  ["A redaction label dropped", "[REDACTED] reported the object to base at 02:10 and again at 02:45.", "reported the object to base at 02:10 and again at 02:45.", "The printed redaction label disappeared."],
];
function example(title: string, scan: string, output: string, note: string) {
  return <article class="bench-example"><p class="example-scan"><small>On the page · illustration</small>{scan}</p>
    <div><h3>{title}</h3><p class="example-output"><small>A model wrote</small>{output}</p><p>{note}</p></div></article>;
}
const limits = [
  ["Shared errors", "Readers can agree on the same wrong word. A mistake in the answer key can hide that error."],
  ["Small cells", "A few pages of one type can reveal a weakness. They give little precision for a one-point difference."],
  ["Adapters", "The prompt, image size and tools affect the reading. A volunteer’s setup may give different results."],
  ["Exposure", "Public scans may have entered training. Project Blue Book has public transcriptions that may also have entered training."],
  ["Generated translations", "Checks on names, numbers and negations miss changes in tone and meaning."],
  ["Drift", "A provider can change the model behind a name between runs."],
];
export function BenchmarkContent({ data, params }: { data: Data; params: URLSearchParams }) {
  const b = prepare(data);
  const s = select(params, b.ids, b.efforts);
  const draw = (id: keyof typeof charts, top = false) => figure(id, charts[id](b, s), s, top);
  const effort = (id: Heading) => control(id, "effort", ["best", ...b.efforts], s);
  const w = data.weights;
  return <>
    <link rel="stylesheet" href="/assets/v1/benchmark.css" />
    <div class="subhead"><div class="wrap"><strong>{data.bench} · preliminary</strong>
      <span>efforts: {b.efforts.join(", ") || missing} · truth adjudicated · human-checked pages: {missing} · run date: {missing}</span>
    </div></div>
    <div class="benchmark">
      <section class="bench-section wrap opening" aria-labelledby="q">
        <h1 id="q">{headings.q}</h1>
        <p class="intro">Two models read each file. A disagreement sends the page to a third model, and the word to a person if it cannot settle it. When both readers make the same error, the word can pass unchecked.</p>
        <p class="suggestion">{b.eligible.some(r => r.invents_text === false) ? unmarkedSuggestion : suggestion}</p>
        {control("q", "model", ["", ...b.ids], s)}{s.model && partners(b, s)}
        {draw("pairs", true)}
        <div class="model-links">{b.ids.map(id => <a href={url({ ...s, model: id }, "q")}>List the pairs of {name(id)}</a>)}</div>
        <section aria-labelledby="mxH" class="pair-grids"><h2 id="mxH">{headings.mxH}</h2>
          <p>Pairs need at least {count(3000)} word positions across {count(10)} documents. Document-resampled interval: {missing}.</p>
          {draw("pair-matrix")}{draw("pair-heatmap-high")}
        </section>
      </section>
      <Section id="nowBandH">{boardToday(b)}</Section>
      <Section id="ladH">
        <p>The index weights reading on real scans at {count(w?.reading_real)}%, reading on generated pages at {count(w?.reading_generated)}% and faithfulness at {count(w?.faithfulness)}%.
          Reading reaches zero at {percent(data.zero_cer)} character error. Faithfulness reaches zero at {percent(data.zero_fail)} trap failures.</p>
        {data.rows.some(row => row.row === "project/gemini-4-neon/medium") && <p>{geminiNote}</p>}
        <p>Each bracket starts with its highest median. A row joins while its range reaches that first row’s range. Ranges can overlap across brackets.
          Solid ticks show complete runs. Dashed ticks show incomplete runs. A spread above 1.5 points is labelled unstable.</p>
        <p class="mark-key">An open red circle marks invented text on at least two pages in at least two runs. A dashed circle means the mark is not yet testable.</p>
        {draw("index-best")}{draw("index-all")}
      </Section>
      <Section id="dbH">{draw("real-generated")}</Section>
      <Section id="ledH">{effort("ledH")}{draw("traps")}
        {example("Text written into a gap", "the village of █████ for about forty", "the village of Alcântara, near the base for about forty", "The bar covers the place. Filling it counts as a gap failure.")}
        <p>Measured excerpt: {missing}.</p>
      </Section>
      <Section id="stH"><p>Translation, tags and form order are scored separately from the index.</p>{effort("stH")}
        {table("Scores out of 100", ["Model (effort)", "Translation", "Tags", "Form order"], selectedRows(b, s).map(r =>
          tableRow(r, (["translation", "tags", "form_order"] as const).map(k => <td data-col={k}>{fixed(r.parts?.[k])}</td>))))}
      </Section>
      <Section id="trH">{effort("trH")}{draw("translation")}</Section>
      <Section id="costH">{draw("index-cost")}{draw("index-time")}</Section>
      <Section id="hallH"><p>Measured excerpts: {missing}.</p><div class="example-grid">
        {examples.map(([title, scan, output, note]) => example(title, scan, output, note))}
      </div></Section>
      <Section id="tbH">{everyNumber(b, s)}</Section>
      <Section id="runH"><ol class="run-steps"><li>Choose an adapter, model and effort.</li>
        <li>Keep the prompt and test set fixed across three complete runs.</li><li>Keep the raw outputs so the readings can be scored again.</li></ol>
        <pre><code>uapbench run --adapter … --model … --effort high --runs 3</code></pre>
        <p>Release pending: the public command and the contribution link are not published yet.</p>
      </Section>
      <Section id="cantH"><ul class="bench-limits">{limits.map(([title, text]) => <li><strong>{title}.</strong> {text}</li>)}</ul>
        <p>Truth error rate: {missing}.</p></Section>
    </div>
  </>;
}

export function benchmarkHead(origin: string) {
  const canonical = origin + "/benchmark";
  const description = descriptions.benchmark;
  const structured = {
    "@context": "https://schema.org", "@type": "Dataset", name: headings.q,
    description, url: canonical, inLanguage: "en", creator: { "@id": origin + "/#project" },
    measurementTechnique: data.bench + ": " + data.basis,
    variableMeasured: [...Object.keys(data.weights), "combined"],
    distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: origin + "/benchmark/scoreboard.csv" }],
  };
  return { description, canonical, structured };
}

export function benchmarkPage(c: Context) {
  const person = c.var.person;
  return c.render(<Shell {...benchmarkHead(new URL(c.req.url).origin)} title="Benchmark" theme={cookieTheme(c)} current="Benchmark"
    user={person && { handle: "@" + person.handle, points: person.points }}>
    <BenchmarkContent data={data as Data} params={new URL(c.req.url).searchParams} />
  </Shell>);
}

export function csvField(value: string | number | boolean | null | undefined): string {
  const text = value == null ? "" : String(value);
  return /[,"\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function scoreboardCsv(c: Context) {
  const header = "row,model,effort,runs,combined,combined_ci95_low,combined_ci95_high,reading_real,reading_generated,faithfulness,translation,tags,form_order,invents_text,usd_reported_per_run,minutes_per_page_median";
  const rows = (data.rows as Row[]).map(row => [
    row.row, row.model, row.effort, row.runs, row.combined, row.combined_ci95?.[0], row.combined_ci95?.[1],
    row.parts?.reading_real, row.parts?.reading_generated, row.parts?.faithfulness,
    row.parts?.translation, row.parts?.tags, row.parts?.form_order, row.invents_text,
    row.usd_reported_per_run, row.minutes_per_page_median,
  ].map(csvField).join(","));
  return c.text([header, ...rows].join("\r\n"), 200, {
    "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "public, max-age=3600",
  });
}
