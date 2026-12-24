import { shellUser } from "../accounts/session";
import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { raw } from "hono/html";
import { Logo } from "../design/logo";
import { cookieTheme, Shell, type Theme } from "../design/shell";
import data from "./data.json";
import { descriptions, projectRef } from "../discovery/site";
import { draw, units, wideWidth, type ChartId } from "./charts";
import { LabSymbols } from "./labs";
import { wrap } from "./text";
import {
  apiPrice, chartIds, compare, count, effortRank, errorNames, fixed, groups, kindNames, languageNames, mean, missing, models, name,
  numeric, pairName, prepare, type Board, type Data, type ErrorKind, type Kind, type Measure, type Row,
} from "./board";

export { models, name, type Row, type Data } from "./board";

export const ranked = (r: Row) => r.per_run.some(run => run.complete) && numeric(r.combined) && !!r.combined_ci95 &&
  numeric(r.combined_ci95[0]) && numeric(r.combined_ci95[1]);

const neutral = {
  index: "Index at each model's best effort", cost: "Index against cost per page", time: "Index against time per page",
  effort: "Index at lowest and highest effort", pairs: "Reading pairs", kinds: "Index by kind of page",
  languages: "Index by language of the page",
};
function indexTitle(b: Board) {
  const [top, ...others] = b.best;
  if (!top || !others.length) return { title: neutral.index, headline: neutral.index };
  const runs = top.per_run.map(r => r.combined).filter(numeric);
  const otherMax = others.map(row => row.per_run.map(r => r.combined).filter(numeric));
  if (runs.length !== top.runs || !runs.length || otherMax.some((ns, i) => !ns.length || ns.length !== others[i].runs)) {
    return { title: neutral.index, headline: neutral.index };
  }
  const second = others.find((_, i) => Math.max(...otherMax[i]) >= Math.min(...runs));
  if (second) {
    const text = `${top.name} has the highest index; its run range overlaps ${second.name}'s`;
    return { title: text, headline: text };
  }
  const number = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][runs.length] ?? runs.length;
  const title = `${top.name} reads UAP files best`;
  return { title, headline: `${title}; all ${number} of its runs beat every other model at its best effort` };
}
function costTitle(b: Board) {
  const top = b.best[0]?.combined;
  const point = b.cost.frontier.find(p => top - p.y <= 0.5);
  if (!point) return neutral.cost;
  const gap = (top - point.y).toFixed(1);
  const finding = gap === "0.0" ? "has the top index" : `comes within ${gap} points of the top`;
  return `${point.row.name} at ${point.row.effort} effort ${finding} for ${apiPrice(point.x)} a page`;
}
function timeTitle(b: Board) {
  const points = b.time.frontier;
  const last = points[points.length - 1], top = b.best[0];
  if (!last || !top || last.y < top.combined) return neutral.time;
  let i = points.length - 1;
  while (i > 0 && points[i - 1].row.model === last.row.model) i--;
  const start = points[i];
  return `From ${Math.round(start.x * 60)} seconds a page up, ${last.row.name} is the best reader at any speed`;
}
function effortTitle(b: Board) {
  const n = b.effort.length, small = b.effort.filter(e => Math.abs(e.gain) < 1).length;
  if (!n) return neutral.effort;
  return small >= n / 2 ? `Thinking harder moves ${small} of ${n} models by less than a point`
    : `Thinking harder moves ${n - small} of ${n} models by a point or more`;
}
function pairsTitle(b: Board) {
  const front = b.pairs.filter(p => p.front);
  const votes = b.best.map(row => ({ name: row.name, n: front.filter(p => p.a === row || p.b === row).length }));
  const first = votes.sort((a, b) => b.n - a.n)[0];
  return first?.n ? `${first.name} is in ${first.n} of the ${front.length} best reading pairs` : neutral.pairs;
}
function kindsTitle(b: Board) {
  const kinds = b.kindMeans.filter(k => k.mean !== null), hardest = kinds[kinds.length - 1]?.key;
  if (!hardest || kinds.length < 2) return neutral.kinds;
  const n = b.best.filter(row => {
    const value = row.kinds?.[hardest], others = kinds.filter(k => k.key !== hardest).map(k => row.kinds?.[k.key]).filter(numeric);
    return numeric(value) && others.length && others.every(other => value <= other);
  }).length;
  if (!n) return neutral.kinds;
  return hardest === "handwritten" ? `Handwriting is the hardest page for ${n === b.best.length ? "all " : ""}${n} models`
    : `${kindNames[hardest]} pages are the hardest for ${n} models`;
}
function languagesTitle(b: Board) {
  if (!["en", "pt", "es"].every(l => b.languages.includes(l))) return neutral.languages;
  const gaps = ["pt", "es"].map(lang => ({ lang, gap: mean(b.best.map(row => {
    const english = row.languages?.en, other = row.languages?.[lang];
    return numeric(english) && numeric(other) ? english - other : null;
  })) })).sort((a, b) => compare(a.gap, b.gap, false));
  const [a, c] = gaps;
  if (!numeric(a.gap) || !numeric(c.gap) || c.gap <= 0) return neutral.languages;
  const lang = languageNames.of(a.lang);
  return a.gap - c.gap < 1 ? `${lang} and ${languageNames.of(c.lang)} pages score ${a.gap.toFixed(1)} and ${c.gap.toFixed(1)} points below English`
    : `${lang} pages are the hardest, ${a.gap.toFixed(1)} points below English`;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
function date(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : missing;
}
type Copy = { title: string; sub: string; caption?: string; note?: string };
function cards(b: Board): Record<ChartId, Copy> {
  const timeModels = groups(b.time.frontier.map(p => p.row), r => r.model);
  const cap = (list: string[]) => list.length ? "On the Pareto line: " + list.join(", ") + "." : undefined;
  const estimated = b.cost.points.filter(p => p.row.tokens_estimated).map(({ row }) => `${row.name} ${row.effort}`);
  const zeros = b.rows.filter(r => r.minutes_per_page_median === 0).length;
  const costZeros = b.rows.filter(r => r.usd_api_per_page === 0).length;
  const costNotes = [
    estimated.length ? `Hollow dots: tokens partly estimated (${estimated.join(", ")}).` : "",
    costZeros ? `${costZeros} at $0 not drawn on the log scale` : "",
  ].filter(Boolean).join(" ");
  const enBest = b.best.filter(r => numeric(r.languages?.en) && b.languages.every(lang => {
    const value = r.languages?.[lang];
    return !numeric(value) || value <= r.languages!.en!;
  })).length;
  const { es, pt } = b.languagePages;
  return {
    index: { title: indexTitle(b).title, sub: "Counts wrong words, punctuation, omitted and added lines; ranked at best effort, with other efforts lighter, lowest first." },
    cost: { title: costTitle(b), sub: `Tokens each run used, priced at each provider’s public API list price (read ${date(b.data.cost_prices_read)})`,
      caption: cap([...new Set(b.cost.frontier.map(p => p.row.name))]),
      note: costNotes },
    time: { title: timeTitle(b), sub: "Median minutes per page, log scale; one line per model through its efforts.",
      caption: cap([...timeModels.values()].map(rs => `${rs[0].name} (${rs.map(r => r.effort).join(", ")})`)),
      note: zeros ? `${zeros} at 0 minutes not drawn on the log scale` : undefined },
    effort: { title: effortTitle(b), sub: "Index at lowest effort (hollow) and highest (filled)." },
    pairs: { title: pairsTitle(b), sub: "Two readers per page, both at best effort; lower is better on both axes." },
    kinds: { title: kindsTitle(b), sub: "Best effort per model; the stronger the shade, the more lines wrong." },
    languages: { title: languagesTitle(b), sub: `Best effort per model, ${b.runCount} runs pooled, gaps averaged over models; languages under 10 pages left out.`,
      caption: es && pt ? `English reads best for ${enBest} of ${b.best.length} models; the Spanish (${count(es.documents)} documents) and Portuguese (mostly ${pt.collection ?? missing}) sets also differ in paper.` : undefined },
  };
}

function PairList({ board }: { board: Board }) {
  const runs = [...new Set(board.pairs.map(p => p.runs))].sort((a, b) => compare(a, b));
  return <div class="pair-list">
    <h3>Fewest wrong lines published</h3>
    <div class="pl-head"><span></span><span>Pair</span><span>Wrong</span><span>Person</span></div>
    <ol>{board.pairs.slice(0, 10).map((p, i) => <li class={p.front ? "front" : undefined}>
      <span class="rk mono">{i + 1}{p.front && <span class="fdot" role="img" aria-label="On the Pareto line" />}</span>
      <span class="pn">{p.a.name} <i>+</i> {p.b.name}</span>
      <span class="pv mono"><b>{fixed(p.y)}</b></span><span class="pv mono">{fixed(p.x)}</span>
    </li>)}</ol>
    <p class="note"><span class="fdot"></span> on the Pareto line · mean of {runs.length ? runs.map(count).join(", ") : missing} run pairs</p>
  </div>;
}

const cssPath = "/assets/benchmark/v2/benchmark.css";
const scriptPath = "/assets/benchmark/v1/benchmark.js";

function chartMarkup(svg: Child) {
  // Hono has already escaped the values. HTML permits unquoted simple attributes
  // and SVG permits self-closing empty elements inside the drawing. Only the tests read a label's box and point (from
  // draw() itself), so the page leaves them out.
  return raw(String(svg).replace(/<([a-z][\w:-]*)((?: [\w:-]+="[^"]*")*)>(<\/\1>)?/gi,
    (_tag, name: string, attributes: string, empty?: string) => {
      const compact = attributes.replace(/ data-(?:box|label-for)="[^"]*"/g, "").replace(/( [\w:-]+=)"([\w.#%+-]+)"|( [\w:-]+="[^"]*")/g,
        (_attr, key: string, value: string, quoted: string) => quoted ?? key + value);
      return `<${name}${compact}${empty ? " />" : ">"}`;
    }));
}

export function Card({ board, id, copy = cards(board)[id] }: { board: Board; id: ChartId; copy?: Copy }) {
  const chart = <div class="chart">
    {(["wide", "narrow"] as const).map(size => {
      const width = size === "wide" ? wideWidth(id) : 332;
      const { svg, height } = draw(id, board, width);
      return <svg class={`${size} bench-svg`} width={width} height={height} viewBox={`0 0 ${width} ${height}`}
        role="group" aria-label={units[id]}>{chartMarkup(svg)}</svg>;
    })}
  </div>;
  return <figure class="card" id={id} aria-labelledby={`${id}-heading`}>
    <div class="card-head"><h2 id={`${id}-heading`}>{copy.title}</h2><p class="sub">{copy.sub}</p></div>
    {id === "pairs" ? <div class="pairs-grid">{chart}<PairList board={board} /></div> : chart}
    {copy.caption && <p class="caption">{copy.caption}</p>}
    {copy.note && <p class="fnote">{copy.note}</p>}
    <div class="card-foot"><a href={`/benchmark/chart/${id}.svg`} download>Download SVG</a></div>
  </figure>;
}

const columns = {
  model: "Model", effort: "Effort", index: "Index", range: "Run range",
  typed: kindNames.typed, form: kindNames.form, teletype: kindNames.teletype, handwritten: kindNames.handwritten, other: kindNames.other,
  ...errorNames,
  minutes: "Min / page", api: "$ / page (API)", reported: "$ / run reported",
};
type Sort = keyof typeof columns;
const keys = Object.keys(columns) as Sort[];
function sort(params: URLSearchParams) {
  const key = params.getAll("sort"), dir = params.getAll("dir");
  if (key.length === 1 && Object.hasOwn(columns, key[0]) &&
    (!dir.length || dir.length === 1 && (dir[0] === "asc" || dir[0] === "desc"))) {
    return { key: key[0] as Sort, dir: dir[0] === "asc" ? "asc" : "desc", open: true } as const;
  }
  return { key: "index", dir: "desc", open: false } as const;
}
function value(row: Row, key: Sort) {
  switch (key) {
    case "model": return name(row.model);
    case "effort": return effortRank(row.effort);
    case "index": return row.combined;
    case "range": return row.combined_min;
    case "minutes": return row.minutes_per_page_median;
    case "api": return row.usd_api_per_page;
    case "reported": return row.usd_reported_per_run;
    case "words": case "punctuation": case "omitted": case "added": return row.errors?.[key];
    default: return row.kinds?.[key];
  }
}
function resultCell(r: Row, key: Sort): Child {
  switch (key) {
    case "model": return <><span class={`pdot paint p-${models.get(r.model)?.[1].toLowerCase()}`} />{name(r.model)}</>;
    case "effort": return r.effort;
    case "index": return <b>{fixed(r.combined)}</b>;
    case "range": return numeric(r.combined_min) && numeric(r.combined_max) ? `${fixed(r.combined_min)}–${fixed(r.combined_max)}` : missing;
    case "reported": return numeric(r.usd_reported_per_run) ? fixed(r.usd_reported_per_run, 2) : <span class="na">—</span>;
    case "api": return numeric(r.usd_api_per_page) ? fixed(r.usd_api_per_page, r.usd_api_per_page < 0.01 ? 4 : 3) + (r.tokens_estimated ? "*" : "") : missing;
    default: return fixed(value(r, key) as Measure | undefined, key === "minutes" ? 2 : 1);
  }
}

function Results({ board, params }: { board: Board; params: URLSearchParams }) {
  const selected = sort(params);
  const rows = [...board.data.rows].sort((a, b) => compare(value(a, selected.key), value(b, selected.key), selected.dir === "asc"));
  const details = <details class="results card" id="results" open={selected.open}>
    <summary><span class="sum-title">All results</span><span class="sum-meta">{rows.length} model-effort settings · click a column to sort</span></summary>
    <div class="tbl-scroll"><table class="tbl">
      {[4, 5, 4, 3].map(span => <colgroup span={span} />)}
      <thead><tr class="grp"><td colSpan={4}></td><th scope="colgroup" colSpan={5}>Index by kind of page</th>
        <th scope="colgroup" colSpan={4}>Wrong lines per 100, by error</th><td colSpan={3}></td></tr>
      <tr>{keys.map((key, i) => {
        const current = key === selected.key, dir = current && selected.dir === "asc" ? "desc" : current ? "asc" : selected.dir;
        return <th scope="col" class={i < 2 ? "l" : undefined}
          aria-sort={current ? selected.dir === "asc" ? "ascending" : "descending" : undefined}>
          <a href={`/benchmark?sort=${key}&dir=${dir}#results`}>{columns[key]}</a>
        </th>;
      })}</tr></thead>
      <tbody>{rows.map(row => <tr data-row={row.row}>{keys.map((key, i) =>
        <td class={i < 2 ? "l" : undefined}>{resultCell(row, key)}</td>)}</tr>)}</tbody>
    </table></div>
    <p class="note">Index: median of {board.runCount} runs. $ / page (API): tokens priced at API list price, {date(board.data.cost_prices_read)} (* tokens partly estimated). $ / run reported: what the tool reported for one {count(board.data.pages_scored)}-page run; — means no cost was reported.</p>
    <h2 class="pairs-table-title">All pairs</h2>
    <div class="tbl-scroll"><table class="tbl">
      <thead><tr><th scope="col" class="l">Pair</th><th scope="col">Lines left to a person per 100</th>
        <th scope="col">Wrong lines published per 100</th><th scope="col">On the Pareto line</th></tr></thead>
      <tbody>{board.pairs.map((p, i) => <tr data-pair={i}><th scope="row" class="l">{pairName(p)}</th>
        <td>{fixed(p.x)}</td><td>{fixed(p.y)}</td><td>{p.front ? "Yes" : "No"}</td></tr>)}</tbody>
    </table></div>
  </details>;
  // Cell and row end tags are optional in these tables.
  return raw(String(details).replace(/<\/t[dh]>(?=<t[dh]\b|<\/tr>)|<\/tr>(?=<tr\b|<\/t(?:head|body)>)/g, ""));
}

export function BenchmarkLogo() {
  return <symbol id="benchmark-logo" viewBox="0 0 318 120" class="logo-frame"><Logo /></symbol>;
}

export function BenchmarkContent({ data, params }: { data: Data; params: URLSearchParams }) {
  const board = prepare(data), copy = cards(board);
  return <>
    <link rel="stylesheet" href={cssPath} />
    <div class="benchmark">
      <svg class="bench-svg" width="0" height="0" aria-hidden="true" style="position:absolute">
        <BenchmarkLogo />
        <LabSymbols />
      </svg>
      <section class="hero" id="opening">
        <p class="kicker mono">{data.bench}</p>
        <h1>{indexTitle(board).headline}</h1>
        <p class="lede">AI models transcribe scanned government UAP files, scored line by line against an answer key. Index: 100 minus wrong lines per 100.</p>
        <p class="runline mono">{date(data.written)} · {count(data.pages_scored)} pages · {count(data.documents_scored)} documents · {board.modelCount} models · {board.runLabel}</p>
      </section>
      <div class="cards">
        {chartIds.map(id => <Card board={board} id={id} copy={copy[id]} />)}
        <Results board={board} params={params} />
        <section class="method" id="method">
          <h2>How it is measured</h2>
          <ul>
            <li><b>Pages.</b> {count(data.pages_scored)} scans, {count(data.documents_scored)} government UAP documents.</li>
            <li><b>Keys.</b> Where key lines were in doubt, a person settled some and models ranked here settled the rest, so the keys may lean their way.</li>
            <li><b>Runs.</b> {board.runCount} per model and effort; median reported.</li>
            <li><b>Index.</b> 100 minus wrong lines per 100 key lines.</li>
            <li><b>Pairs.</b> Two blind readers; a third model, then a person, settles disagreements.</li>
            <li><b>Cost and time.</b> Tokens at API list price; median minutes per page.</li>
          </ul>
          <p><a href="/benchmark/scoreboard.csv">Download the scores (CSV)</a>, free to reuse under CC BY 4.0 · <a href="/about#method">How a page becomes text</a></p>
        </section>
      </div>
    </div>
    <script src={scriptPath} defer />
  </>;
}

export function benchmarkHead(origin: string) {
  const canonical = origin + "/benchmark";
  const description = descriptions.benchmark;
  const structured = {
    "@context": "https://schema.org", "@type": "Dataset", name: data.bench,
    description, url: canonical, inLanguage: "en", creator: projectRef(origin),
    isAccessibleForFree: true, license: "https://creativecommons.org/licenses/by/4.0/", dateModified: data.written,
    measurementTechnique: data.bench + ": " + data.basis,
    variableMeasured: ["combined", ...Object.keys(kindNames), ...Object.keys(errorNames)],
    distribution: [{ "@type": "DataDownload", encodingFormat: "text/csv", contentUrl: origin + "/benchmark/scoreboard.csv" }],
  };
  return { description, canonical, structured };
}

export function benchmarkPage(c: Context) {
  return c.render(<Shell {...benchmarkHead(new URL(c.req.url).origin)} title="UAP-Bench: AI models reading UFO files" theme={cookieTheme(c)}
    user={shellUser(c)}>
    <BenchmarkContent data={data} params={new URL(c.req.url).searchParams} />
  </Shell>);
}
export function csvField(value: string | number | boolean | null | undefined): string {
  const text = value == null ? "" : String(value);
  return /[,"\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function scoreboardCsv(c: Context) {
  const header = "row,model,effort,runs,combined,combined_ci95_low,combined_ci95_high,form,typed,teletype,handwritten,other,words,punctuation,omitted,added,usd_reported_per_run,minutes_per_page_median";
  const rows = (data.rows as Row[]).map(row => [
    row.row, row.model, row.effort, row.runs, row.combined, row.combined_ci95?.[0], row.combined_ci95?.[1],
    ...(Object.keys(kindNames) as Kind[]).map(k => row.kinds?.[k]), ...(Object.keys(errorNames) as ErrorKind[]).map(k => row.errors?.[k]),
    row.usd_reported_per_run, row.minutes_per_page_median,
  ].map(csvField).join(","));
  return c.text([header, ...rows].join("\r\n"), 200, {
    "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "public, max-age=3600",
  });
}

type ChartCss = { tokens: string; chart: string };
const imageTokens = new Set([
  "--page", "--surface", "--band", "--text", "--text-2", "--font", "--mono", "--font-logo",
  ...["anthropic", "openai", "google", "xai", "meta"].flatMap(p => ["--provider-" + p, "--provider-" + p + "-text"]),
  "--heat-lo", "--heat-hi", "--heat-ink", "--heat-ink-2", "--chart-rule",
  "--lang-en", "--lang-pt", "--lang-es", "--chart-quad", "--chart-quad-line", "--chart-plot", "--chart-faint", "--chart-bar-ink",
]);

function imageStyle(css: ChartCss) {
  const themes = [];
  for (const [, selector, block] of css.tokens.matchAll(/(:root(?:\[data-theme="dark"\])?)\s*\{([^{}]*)\}/g)) {
    const declarations = Array.from(block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g))
      .filter(([, name]) => imageTokens.has(name)).map(([, name, value]) => `${name}:${value.trim()};`);
    // The later :root blocks only adjust the site gutter.
    if (declarations.length) themes.push(`${selector} { ${declarations.join(" ")} }`);
  }
  const chartStyles = css.chart.split("/* SVG styles */")[1];
  if (chartStyles === undefined) throw new Error("Missing SVG styles marker");
  return themes.join("\n") + chartStyles;
}

function knownChart(id: string): id is ChartId {
  return (chartIds as readonly string[]).includes(id);
}

export function chartSvg(data: Data, id: string, theme: Theme, css: ChartCss): string | null {
  if (!knownChart(id)) return null;
  const b = prepare(data), copy = cards(b)[id], width = 1600, height = 900, pad = 64, innerWidth = width - pad * 2;
  // The serif fallback can be wider than the Inter advances used by wrap.
  const title = wrap(copy.title, (innerWidth - 360) * 0.85, 50, 600), subtitle = wrap(copy.sub, innerWidth, 22, 400);
  const top = 132 + 56 * (title.length - 1) + 28 * subtitle.length;
  const available = height - top - 58, drawing = draw(id, b, innerWidth, available), scale = Math.min(1, available / drawing.height);
  return (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width={width} height={height} data-theme={theme}
    class="bench-svg download" role="img" aria-labelledby="title desc">
    <title id="title">{copy.title}</title><desc id="desc">{units[id]}</desc>
    <style dangerouslySetInnerHTML={{ __html: imageStyle(css) }} />
    {id === "index" && <defs><LabSymbols providers={b.providers} /></defs>}
    <rect class="frame" width={width} height={height} />
    <svg x={width - pad - 334} y="40" width="172" height="64" class="logo-frame"><Logo /></svg>
    <text class="serif semibold" x={width - pad} y="80" font-size="22" text-anchor="end">· {data.bench}</text>
    {title.map((line, i) => <text x={pad} y={100 + i * 56} font-size="50" class="serif semibold">{line}</text>)}
    {subtitle.map((line, i) => <text x={pad} y={top - 24 - (subtitle.length - 1 - i) * 28} font-size="22" class="muted">{line}</text>)}
    <g class="chart" transform={`translate(${pad + (innerWidth - innerWidth * scale) / 2} ${top}) scale(${scale})`}>{drawing.svg}</g>
    <text x={pad} y={height - 32} font-size="17" class="muted">{b.source}</text>
    <text x={width - pad} y={height - 32} font-size="17" class="muted" text-anchor="end">{units[id]}</text>
    {copy.note && <text x={pad} y={height - 12} font-size="13" class="muted">{copy.note}</text>}
  </svg>).toString();
}

export async function benchmarkChart(c: Context<{ Bindings: Cloudflare.Env }, "/benchmark/chart/:file">) {
  const file = c.req.param("file"), id = file.slice(0, -4);
  if (!file.endsWith(".svg") || !knownChart(id)) return c.notFound();
  async function stylesheet(path: string) {
    const response = await c.env.ASSETS.fetch(new Request(new URL(path, c.req.url)));
    if (!response.ok) throw new Error("Stylesheet unavailable");
    return response.text();
  }
  let svg: string | null;
  try {
    const [tokens, chart] = await Promise.all([stylesheet("/assets/v6/tokens.css"), stylesheet(cssPath)]);
    svg = chartSvg(data, id, cookieTheme(c), { tokens, chart });
  } catch {
    return c.text("Chart styles unavailable.", 503);
  }
  const slug = data.bench.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return new Response(svg, { headers: {
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Content-Disposition": `attachment; filename="${slug}-${id}.svg"`,
    "X-Content-Type-Options": "nosniff",
  } });
}
