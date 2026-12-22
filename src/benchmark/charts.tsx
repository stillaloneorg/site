import type { Child } from "hono/jsx";
import {
  apiPrice, fixed, kindNames, languageNames, median, missing, modelLabel, numeric, pairName,
  type Board, type ChartRow, type ReadingPair,
} from "./board";
import { labLogoId } from "./labs";
import { textWidth as measure, wrap } from "./text";

export type ChartId = "index" | "cost" | "time" | "effort" | "pairs" | "kinds" | "languages";
export const wideWidth = (id: ChartId) => id === "pairs" ? 610 : 1038;
const indexUnits = "UAP-Bench index";
const costUnits = "USD per page at API list price (log scale)";
const timeUnits = "Median minutes per page (log scale)";
const personUnits = "Lines left to a person per 100";
const wrongUnits = "Wrong lines published per 100";
const languageUnits = "UAP-Bench index on that language’s pages";
export const units: Record<ChartId, string> = {
  index: `${indexUnits}, 0 to 100`, cost: `${indexUnits} · ${costUnits}`, time: `${indexUnits} · ${timeUnits}`,
  effort: indexUnits, pairs: `${personUnits} · ${wrongUnits}`, kinds: indexUnits, languages: languageUnits,
};

const round = (n: number) => Math.round(n * 10) / 10;
const lin = (lo: number, hi: number, a: number, b: number) => (v: number) => a + (v - lo) / (hi - lo) * (b - a);
const log = (lo: number, hi: number, a: number, b: number) => {
  const scale = lin(Math.log10(lo), Math.log10(hi), a, b);
  return (v: number) => scale(Math.log10(v));
};
const provider = (p: string) => "p-" + p.toLowerCase();
const langClass = (language: string) => `lang-${language}`;

type TextOptions = { size?: number; anchor?: "middle" | "end"; cls?: string; rotate?: number };
function text(x: number, y: number, value: Child, { size = 13, anchor, cls, rotate }: TextOptions = {}) {
  return <text x={round(x) || undefined} y={round(y)} font-size={round(size) === 13 ? undefined : round(size)} text-anchor={anchor} class={cls}
    transform={rotate ? `rotate(${rotate} ${round(x)} ${round(y)})` : undefined}>{value}</text>;
}
function line(x1: number, y1: number, x2: number, y2: number, cls: string) {
  return <line x1={round(x1)} y1={round(y1)} x2={round(x2)} y2={round(y2)} class={cls} />;
}
function rect(x: number, y: number, width: number, height: number, cls: string, rx?: number) {
  return <rect x={round(x) || undefined} y={round(y)} width={round(width)} height={round(height)} rx={rx} class={cls} />;
}
function circle(x: number, y: number, r: number, cls: string) {
  return <circle cx={round(x)} cy={round(y)} r={round(r)} class={cls} />;
}
function pathData(points: Position[]) {
  return points.map((p, i) => `${i ? "L" : "M"}${round(p.x)} ${round(p.y)}`).join("");
}
function path(points: Position[], cls: string) {
  return points.length ? <path d={pathData(points)} class={cls} /> : null;
}
function horizontal(x1: number, y: number, x2: number) {
  return `M${round(x1)} ${round(y)}H${round(x2)}`;
}
function vertical(x: number, y1: number, y2: number) {
  return `M${round(x)} ${round(y1)}V${round(y2)}`;
}
function splitDot(x: number, y: number, r: number, left: string, right: string) {
  const arc = `M${round(x)} ${round(y - r)}a${round(r)} ${round(r)} 0 0`;
  return <><path d={`${arc} 0 0 ${round(2 * r)}Z`} class={`paint ${provider(left)}`} />
    <path d={`${arc} 1 0 ${round(2 * r)}Z`} class={`paint ${provider(right)}`} />
    {circle(x, y, r, "pair-ring")}</>;
}
function labMark(x: number, y: number, s: number, p: string) {
  const id = labLogoId(p);
  return id && <use href={`#${id}`} x={round(x - s / 2)} y={round(y - s / 2)}
    width={round(s)} height={round(s)} class={`paint ${provider(p)}`} aria-hidden="true" />;
}
function barLabMark(x: number, y: number, s: number, p: string) {
  const logo = labMark(x, y, s, p);
  if (logo) return logo;
  return <>
    {rect(x - s / 2, y - s / 2, s, s, `glyph ${provider(p)}`, 3)}
    {text(x, y + s * 0.22, "?", { size: s * 0.67, anchor: "middle", cls: `mono semibold ${provider(p)}` })}
  </>;
}

type Legend = { label: string; kind: "lab" | "dot" | "language" | "quad" | "pareto" | "faint" | "split" | "hollow" | "ring"; paint?: string };
function legendMark(item: Legend, f: number, x: number, y: number) {
  const r = f * 0.35;
  switch (item.kind) {
    case "lab": return labMark(x, y, 2 * r, item.paint!) ?? rect(x - r, y - r, 2 * r, 2 * r, "paint " + provider(item.paint!), 2);
    case "dot": return circle(x, y, r, "paint " + provider(item.paint!));
    case "language": return circle(x, y, r, langClass(item.paint!));
    case "quad": return rect(x - f * 0.65, y - f * 0.45, f * 1.3, f * 0.9, "quad-key", 2);
    case "pareto": return line(x - f + 2, y, x + f - 2, y, "frontier");
    case "split": return splitDot(x, y, f * 0.4, "Anthropic", "OpenAI");
    case "hollow": return circle(x, y, r, "hollow");
    case "ring": return circle(x, y, r / 2, "mid");
    case "faint": return circle(x, y, r / 1.5, "faint");
  }
}
const legendProviders = (b: Board, kind: "lab" | "dot"): Legend[] => b.providers.map(p => ({ kind, label: p, paint: p }));
const scatterLegend: Legend[] = [{ kind: "quad", label: "Most attractive quadrant" }, { kind: "pareto", label: "Pareto line" }];

function header(width: number, f: number, items: Legend[], wordmark: boolean) {
  const gap = f * 1.3, row = f * 1.75, size = Math.max(13, f * 0.95), logoWidth = 188;
  const markWidth = (item: Legend) => f * (item.kind === "pareto" ? 2 : item.kind === "quad" ? 1.3 : 0.9);
  const widths = items.map(item => markWidth(item) + 6 + measure(item.label, size));
  const logoY = f * 1.05;
  const inlineLogo = wordmark && widths.reduce((a, w) => a + w + gap, 0) - gap < width - logoWidth - 12;
  const limit = inlineLogo ? width - logoWidth - 12 : width;
  let x = 0, y = wordmark && !inlineLogo ? logoY + row : logoY;
  const legend = items.map((item, i) => {
    if (x && x + widths[i] > limit) {
      y += row;
      x = 0;
    }
    const mark = legendMark(item, f, x + markWidth(item) / 2, y - f * 0.34);
    const label = text(x + markWidth(item) + 6, y, item.label, { size, cls: "muted" });
    x += widths[i] + gap;
    return <>{mark}{label}</>;
  });
  const logo = wordmark && <g aria-hidden="true">
    <use href="#benchmark-logo" x={width - logoWidth} y={round(logoY - 24)} width={104} height={39} />
    {text(width, logoY, "· UAP-Bench", { size, anchor: "end", cls: "wordmark serif semibold" })}
  </g>;
  return { svg: <>{logo}{legend}</>, height: (items.length ? y : wordmark ? logoY : 0) + f * 0.9 };
}

type Position = { x: number; y: number };
type Dot = Position & { r: number };
type Box = Position & { w: number; h: number; lead?: Position };
type Bounds = { left: number; right: number; top: number; bottom: number };
type Label = Dot & {
  point?: number; text: string; size: number; weight: 400 | 500 | 600; priority: number; leads: number[];
  model?: string | number; cls?: string; tip?: string; button?: string;
};
const angles = [0, 8, 15, 1, 9, 7, 14, 2, 10, 6, 13, 3, 11, 5, 12, 4];

// Try the eight neighboring positions, then leader lines. The second pass may cover dots.
function place(items: Label[], circles: Dot[], limits: Bounds, reserved: Box[] = []) {
  const occupied = [...reserved], kept: { label: Label; box: Box }[] = [];
  function put(label: Label, avoidDots: boolean) {
    const w = Math.max(...label.text.split("\n").map(s => measure(s, label.size, label.weight)));
    const h = label.size * 1.18 * label.text.split("\n").length, d = label.r + 3;
    function tryBox(box: Box) {
      if (box.x < limits.left || box.x + w > limits.right || box.y < limits.top || box.y + h > limits.bottom) return false;
      if (occupied.some(p => box.x < p.x + p.w + 3 && box.x + w + 3 > p.x && box.y < p.y + p.h && box.y + h > p.y)) return false;
      if (avoidDots && circles.some(c => {
        const x = Math.max(box.x, Math.min(c.x, box.x + w)), y = Math.max(box.y, Math.min(c.y, box.y + h));
        return Math.hypot(x - c.x, y - c.y) < c.r + 1;
      })) return false;
      occupied.push(box);
      kept.push({ label, box });
      return true;
    }
    const near = d * 0.7;
    for (const [dx, dy] of [[d, -h / 2], [-d - w, -h / 2], [near, -near - h], [near, near],
      [-near - w, -near - h], [-near - w, near], [-w / 2, -d - h], [-w / 2, d]]) {
      if (tryBox({ x: label.x + dx, y: label.y + dy, w, h })) return true;
    }
    for (const l of label.leads) for (const step of angles) {
      const a = step * Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
      const x = label.x + (label.r + l) * c, y = label.y + (label.r + l) * s;
      if (tryBox({ x: c > 0.38 ? x : c < -0.38 ? x - w : x - w / 2,
        y: s > 0.38 ? y : s < -0.38 ? y - h : y - h / 2, w, h, lead: { x, y } })) return true;
    }
    return false;
  }
  const missed = [...items].sort((a, b) => b.priority - a.priority).filter(label => !put(label, true));
  for (const label of missed) put(label, false);
  return kept;
}
function leader(label: Label, box: Box) {
  if (!box.lead) return;
  const { x, y } = box.lead;
  const k = (label.r + 1.5) / Math.hypot(x - label.x, y - label.y);
  return [{ x: label.x + (x - label.x) * k, y: label.y + (y - label.y) * k }, box.lead];
}

function labels(items: ReturnType<typeof place>, record: boolean) {
  return items.map(({ label, box }) => {
    const points = leader(label, box);
    return <g class={label.cls ? `placed-label ${label.cls}` : "placed-label"} data-m={label.model} data-label-for={record ? label.point : undefined}
      data-box={record ? [box.x, box.y, box.x + box.w, box.y + box.h].map(round).join(" ") : undefined}
      tabindex={label.button ? 0 : undefined} role={label.button ? "button" : "img"}
      aria-pressed={label.button ? "false" : undefined} data-tip={label.button ? label.tip : undefined}
      aria-label={label.button ?? label.tip}>
      {points && path(points, "leader")}
      {label.text.split("\n").map((s, i) => text(box.x, box.y + label.size * (0.93 + 1.18 * i), s,
        { size: label.size, cls: `halo weight-${label.weight}` }))}
    </g>;
  });
}

type Frame = { width: number; f: number; phone: boolean; wordmark: boolean; height?: number };
type Drawing = { svg: Child; height: number };

function barTip(row: ChartRow, efforts: ChartRow[]) {
  const { combined_min: min, combined_max: max } = row;
  const range = numeric(min) && numeric(max) ? `${fixed(min)}–${fixed(max)}` : missing;
  const every = efforts.length > 1 ? "\n" + efforts.map(r => `${r.effort} ${fixed(r.combined)}`).join(" · ") : "";
  return `${modelLabel(row)} · ${row.provider} · index ${fixed(row.combined)} · run range ${range}${every}`;
}
/** A model's other efforts, as one lighter shape behind its best. */
function otherEfforts(d: string) {
  return d && <path d={d} class="bar-rest" fill-opacity=".38" />;
}

function bars(b: Board, frame: Frame): Drawing {
  const { width: w, f, phone, wordmark } = frame;
  const head = header(w, f, legendProviders(b, "lab"), wordmark);
  const top = head.height + f * (phone ? 0.8 : 1.2), size = Math.max(13, f * 0.95);
  const best = b.best, glyphSize = f * 1.5;
  const effortsOf = (r: ChartRow) => b.byModel.get(r.model) ?? [r];
  const most = Math.max(1, ...best.map(r => effortsOf(r).length));
  const ticks = [20, 40, 60, 80, 100];
  if (phone) {
    const start = Math.max(0, ...best.map(r => measure(r.name, size, 500))) + 10;
    const end = w - measure("100.0", f * 1.05, "mono") - 8;
    const x = lin(0, 100, start, end), row = f * 3.5, step = row * 0.84 / most, bar = step - 1, base = top + row * best.length;
    const height = base + 4;
    return { height, svg: <>{head.svg}
      <path class="bar-grid" d={ticks.map(v => vertical(x(v), top, base)).join("")} />
      {line(start, top, start, base, "base")}
      {best.map((r, i) => {
        const middle = top + row * (i + 0.5), min = r.combined_min, max = r.combined_max, efforts = effortsOf(r);
        const at = (j: number) => middle + (j - (efforts.length - 1) / 2) * step, y = at(efforts.indexOf(r));
        return <g class={`bar ${provider(r.provider)}`} data-m={r.model} tabindex="0" role="img" aria-label={barTip(r, efforts)}>
          {rect(0, middle - row / 2, w, row, "hit")}
          {otherEfforts(efforts.map((e, j) => e === r ? "" :
            `${horizontal(start, at(j) - bar / 2, x(e.combined))}v${round(bar)}H${round(start)}Z`).join(""))}
          {rect(start, y - bar / 2, Math.max(0, x(r.combined) - start), bar, "bar-fill", 1.5)}
          {numeric(min) && numeric(max) && <path class="range-tick" d={horizontal(x(min), y, x(max)) +
            [min, max].map(n => vertical(x(n), y - 2, y + 2)).join("")} />}
          {text(0, middle - 2, r.name, { size, cls: "medium plain" })}
          {text(0, middle + 14, r.effort, { cls: "muted" })}
          {text(x(max ?? r.combined) + 7, middle + f * 0.37, fixed(r.combined), { size: f * 1.05, cls: "mono semibold plain" })}
        </g>;
      })}
    </> };
  }
  const widths = best.map(r => measure(modelLabel(r), size, 500));
  const bottom = 24 + glyphSize + Math.max(0, ...widths) * 0.7071 + size;
  let pad = 28, slot = (w - pad - 8) / Math.max(1, best.length);
  for (let i = 0; i < 3; i++) {
    pad = Math.max(28, (widths[0] ?? 0) * 0.7071 + size / 2 - slot / 2 + 4);
    slot = (w - pad - 8) / Math.max(1, best.length);
  }
  const plot = frame.height ? Math.max(160, frame.height - top - bottom) : Math.max(260, Math.min(380, w * 0.3));
  const base = top + plot, y = lin(0, 100, base, top), step = Math.min(24, slot * 0.86 / most), bar = step * 0.87;
  const score = Math.max(13, Math.min(f * 1.25, slot * 0.28));
  return { height: base + bottom, svg: <>{head.svg}
    <path class="bar-grid" d={ticks.map(v => horizontal(pad, y(v), w - 8)).join("")} />
    {line(pad, base, w - 8, base, "base")}
    {best.map((r, i) => {
      const middle = pad + slot * (i + 0.5), efforts = effortsOf(r);
      const at = (j: number) => middle + (j - (efforts.length - 1) / 2) * step;
      const x = at(efforts.indexOf(r)), yt = y(r.combined), x0 = x - bar / 2, radius = round(Math.min(4, bar / 6));
      const min = r.combined_min, max = r.combined_max;
      const low = y(min ?? r.combined), high = y(max ?? r.combined);
      const cap = (level: number) => horizontal(x - bar * 0.28, level, x + bar * 0.28);
      return <g class={`bar ${provider(r.provider)}`} data-m={r.model} tabindex="0" role="img" aria-label={barTip(r, efforts)}>
        {rect(middle - slot / 2, top, slot, base - top + 10 + glyphSize, "hit")}
        {otherEfforts(efforts.map((e, j) => e === r ? "" :
          `${vertical(at(j) - bar / 2, base, y(e.combined))}h${round(bar)}V${round(base)}Z`).join(""))}
        <path d={`M${round(x0)} ${round(base)}V${round(Math.min(base, yt + radius))}q0 -${radius} ${radius} -${radius}H${round(x0 + bar - radius)}q${radius} 0 ${radius} ${radius}V${round(base)}Z`} class="bar-fill" />
        {numeric(min) && numeric(max) && <>
          {low >= yt && <path class="range-tick on-bar" d={vertical(x, low, Math.max(yt, high)) + cap(low) + (high >= yt ? cap(high) : "")} />}
          {high < yt && <path class="range-tick" d={vertical(x, Math.min(yt, low), high) + cap(high) + (low < yt ? cap(low) : "")} />}
        </>}
        {text(middle, Math.min(yt, high) - 7, Math.round(r.combined), { size: score, anchor: "middle", cls: "mono semibold plain" })}
        {barLabMark(middle, base + 10 + glyphSize / 2, glyphSize, r.provider)}
        {text(middle + size * 0.3, base + 20 + glyphSize + size * 0.3,
          <>{r.name}<tspan class="muted weight-400"> ({r.effort})</tspan></>,
          { size, cls: "medium plain", anchor: "end", rotate: -45 })}
      </g>;
    })}
  </> };
}

function series(lo: number, hi: number, step: number) {
  return Array.from({ length: Math.max(0, Math.floor((hi - lo) / step + 1e-9) + 1) }, (_, i) => lo + i * step);
}
function xGrid(ticks: number[], x: (v: number) => number, top: number, bottom: number, f: number, format: (v: number) => string = String) {
  return <><path class="grid" d={ticks.map(v => vertical(x(v), top, bottom)).join("")} />
    {ticks.map(v => text(x(v), bottom + f * 1.4, format(v), { size: f, anchor: "middle", cls: "tick" }))}</>;
}
function yGrid(ticks: number[], y: (v: number) => number, left: number, right: number, f: number, format: (v: number) => string = String) {
  return <><path class="grid" d={ticks.map(v => horizontal(left, y(v), right)).join("")} />
    {ticks.map(v => text(left - 8, y(v) + f * 0.35, format(v), { size: f, anchor: "end", cls: "tick" }))}</>;
}
const rowTip = (row: ChartRow, cost: boolean) =>
  `${modelLabel(row)} · index ${fixed(row.combined)} · ${numeric(row.usd_api_per_page) ? apiPrice(row.usd_api_per_page) : missing} a page · ${fixed(row.minutes_per_page_median, 2)} min a page` +
  (cost && row.tokens_estimated ? " · tokens partly estimated" : "");

function scatter(b: Board, frame: Frame, kind: "cost" | "time"): Drawing {
  const { width: w, phone, f, wordmark } = frame, cost = kind === "cost";
  const { points, frontier } = b[kind], onFront = new Set(frontier);
  const pointIds = new Map(points.map((p, i) => [p, i]));
  const size = Math.max(13, f - 1);
  const head = header(w, f, [...legendProviders(b, "dot"), ...scatterLegend], wordmark);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const xmin = Math.min(cost ? 0.0006 : 0.09, ...xs), xmax = Math.max(cost ? 4 : 18, ...xs);
  const ymin = ys.length ? Math.floor((Math.min(...ys) - 1) / 5) * 5 : 0;
  const ymax = ys.length ? Math.ceil(Math.max(...ys) + (phone ? 3.2 : 1.5)) : 100;
  const height = frame.height ?? (phone ? 480 : Math.max(460, Math.min(700, w * 0.62)));
  const left = measure("85", size, "mono") + 10, right = w - 4, top = head.height + f * 2.2, bottom = height - size * 3.4;
  const x = log(xmin, xmax, left, right), y = lin(ymin, ymax, bottom, top);
  const pos = (p: typeof points[number]) => ({ x: x(p.x), y: y(p.y), r: f * (p.row.best ? 0.46 : 0.32) });
  const circles = points.map(pos), bounds = { left: left + 2, right: right - 2, top: top + 2, bottom: bottom - 2 };
  const labelItems: Label[] = points.flatMap(p => {
    const r = p.row, best = r.best, front = onFront.has(p);
    if (!best && (!front || phone)) return [];
    const text = best ? phone ? r.name.replace(/^(.{17,})$/, s => s.replace(/^(\S+ \S+) /, "$1\n")) : modelLabel(r) : r.effort;
    return [{ ...pos(p), point: pointIds.get(p), text, size: Math.max(13, best ? f * 0.95 : f * 0.82),
      weight: best ? 600 : 400, priority: best ? front ? 120 : 100 : 50,
      leads: best ? [14, 26, 40, 56, 76, 100, 130] : [12, 22, 34, 48],
      model: r.model, cls: best ? provider(r.provider) : "fl muted",
      tip: rowTip(r, cost), button: best ? r.name + ", highlight its efforts" : undefined }];
  });
  const placed = place(labelItems, circles, bounds);
  const byRow = new Map(points.map(p => [p.row.row, p]));
  const groups = [...b.byModel.values()].map(rs => rs.flatMap(r => {
    const point = byRow.get(r.row);
    return point ? [point] : [];
  })).filter(rs => rs.length);
  return { height, svg: <>{head.svg}
    {rect(left, top, right - left, bottom - top, "plot")}
    {!!points.length && rect(left, top, x(median(xs)) - left, y(median(ys)) - top, "quad")}
    {yGrid(series(ymin, ymax, 5), y, left, right, size)}
    {xGrid(cost ? [0.001, 0.01, 0.1, 1] : [0.1, 0.3, 1, 3, 10], x, top, bottom, size, v => cost ? "$" + v : String(v))}
    {text(0, top - f * 0.9, indexUnits, { size, cls: "axis-y muted" })}
    {text(right, bottom + size * 2.9, cost ? costUnits : timeUnits, { size, anchor: "end", cls: "axis-x muted" })}
    {groups.map((rs, i) => {
      const row = rs[0].row, id = `benchmark-${kind}-${w}-${i}`, tip = row.name + " · " + rs.map(p => p.row.effort).join(", ");
      return <g class={`series ${provider(row.provider)}`} data-m={row.model} role="img" aria-label={tip}>
        <path id={id} d={pathData(rs.map(pos))} /><use href={`#${id}`} class="series-hit" />
      </g>;
    })}
    {path(frontier.map(pos), "frontier")}
    {[...points].sort((a, b) => Number(onFront.has(a)) - Number(onFront.has(b)) || Number(a.row.best) - Number(b.row.best)).map(p => {
      const { row } = p, dot = pos(p), front = onFront.has(p);
      return <circle cx={round(dot.x)} cy={round(dot.y)} r={round(dot.r)}
        class={`dot ${front ? "front " : ""}${row.best ? "best " : ""}${cost && row.tokens_estimated ? "hollow" : "paint"} ${provider(row.provider)}`}
        opacity={front || row.best ? undefined : 0.7} data-m={row.model} data-point={pointIds.get(p)} tabindex="-1" role="img" aria-label={rowTip(row, cost)} />;
    })}
    {labels(placed, wordmark)}
    {wordmark && groups.map(rs => {
      const model = rs[0].row.model, own = placed.filter(p => p.label.model === model && p.label.button);
      const items = rs.filter(p => !p.row.best || phone || !own.length).map(p => ({
        ...pos(p), text: p.row.effort, size: 13, weight: 600 as const, priority: 100, leads: [10, 18, 28, 40, 56],
      }));
      const positions = place(items, rs.map(pos), bounds, own.map(p => p.box));
      const leaders = positions.map(({ label, box }) => pathData(leader(label, box) ?? [])).join("");
      return <g class={`hl ${provider(rs[0].row.provider)}`} data-m={model} display="none">
        {leaders && <path class="leader" d={leaders} />}
        <text class="halo semibold">{positions.map(({ label, box }) =>
          <tspan x={round(box.x)} y={round(box.y + label.size * 0.93)}>{label.text}</tspan>)}</text>
      </g>;
    })}
    {line(left, bottom, right, bottom, "base")}
  </> };
}

function effort(b: Board, frame: Frame): Drawing {
  const { width: w, phone, f, wordmark } = frame, size = Math.max(13, f * 0.95);
  const head = header(w, f, [{ kind: "hollow", label: "Lowest effort" }, { kind: "ring", label: "Efforts between" },
    { kind: "dot", paint: "Anthropic", label: "Highest effort (provider colour)" }], wordmark);
  const values = b.effort.flatMap(e => [e.low, ...e.middle, e.high].map(row => row.combined));
  const lo = values.length ? Math.floor(Math.min(...values) - 1) : 0, hi = values.length ? Math.ceil(Math.max(...values) + 1) : 100;
  const step = hi - lo > 12 ? 5 : 2;
  const top = head.height + f * 2, rowH = phone ? f * 3.3 : f * 2.35;
  const left = phone ? 0 : Math.max(0, ...b.effort.map(e => measure(e.low.name, size, 500))) + 18;
  const right = w - (phone ? 6 : measure("+0.0", size, "mono") + measure("  minimal → xhigh", 13) + 28);
  const x = lin(lo, hi, left + 8, right - 8), bottom = top + Math.max(1, b.effort.length) * rowH, height = bottom + 40;
  return { height, svg: <>{head.svg}
    {xGrid(series(Math.ceil(lo / step) * step, hi, step), x, top - 4, bottom, 13)}
    {text(right - 8, bottom + 36, indexUnits, { cls: "muted axis-x", anchor: "end" })}
    {!phone && text(w, top - f * 0.8, "Change", { cls: "muted", anchor: "end" })}
    {b.effort.map(({ low, high, middle, gain }, i) => {
      const labelY = top + rowH * i + (phone ? size * 1.05 : rowH / 2 + size * 0.35);
      const y = phone ? labelY + rowH * 0.42 : top + rowH * (i + 0.5);
      const p = provider(low.provider), change = (gain > 0.05 ? "+" : gain < -0.05 ? "−" : "") + Math.abs(gain).toFixed(1);
      const span = low.effort + " → " + high.effort;
      const label = `${low.name} · ${low.effort} ${fixed(low.combined)} · ${middle.map(r => r.effort + " " + fixed(r.combined)).concat(high.effort + " " + fixed(high.combined)).join(" · ")} · change ${change}`;
      return <g data-m={low.model} aria-label={label} role="img">
        {rect(0, top + rowH * i, w, rowH, "hit")}
        {text(0, labelY, low.name, { size, cls: "medium" })}
        {text(w, labelY, <>{change}<tspan class="sans muted weight-400">  {span}</tspan></>, { size, cls: "mono semibold", anchor: "end" })}
        {line(x(low.combined), y, x(high.combined), y, `series dumbbell ${p}`)}
        {middle.map(r => circle(x(r.combined), y, 3, "mid"))}
        {circle(x(low.combined), y, f * 0.36, `hollow ${p}`)}
        {circle(x(high.combined), y, f * 0.4, `paint ${p} edge`)}
      </g>;
    })}
  </> };
}

function pairTip(p: ReadingPair) {
  return `${pairName(p)}\n${fixed(p.x)} lines left to a person · ${fixed(p.y)} wrong lines published, per 100`;
}
function pairs(b: Board, frame: Frame): Drawing {
  const { width: w, phone, f, wordmark } = frame, size = Math.max(13, f - 1);
  const head = header(w, f, [{ kind: "split", label: "Pair on the Pareto line (its two providers)" }, { kind: "faint", label: "Other pair" },
    ...scatterLegend], wordmark);
  const height = frame.height ?? (phone ? 540 : Math.max(440, Math.min(640, w * 0.9)));
  const left = measure("10.5", size, "mono") + 10, right = w - 4, top = head.height + f * 2.2, bottom = height - size * 3.4;
  const xs = b.pairs.map(p => p.x), ys = b.pairs.map(p => p.y);
  const xmin = xs.length ? Math.floor(Math.min(...xs) - 0.5) : 0, xmax = xs.length ? Math.ceil(Math.max(...xs) + 0.5) : 10;
  const ymin = ys.length ? Math.floor((Math.min(...ys) - 0.25) * 2) / 2 : 0;
  const ymax = ys.length ? Math.ceil((Math.max(...ys) + 0.25) * 2) / 2 : 5;
  const x = lin(xmin, xmax, left, right), y = lin(ymin, ymax, bottom, top);
  const front = b.pairs.filter(p => p.front).sort((a, b) => a.x - b.x), r = f * 0.46;
  const pointIds = new Map(b.pairs.map((p, i) => [p, i]));
  const pos = (p: ReadingPair) => ({ x: x(p.x), y: y(p.y), r });
  const placed = place(front.map((p, i) => ({
    ...pos(p), point: pointIds.get(p), model: pointIds.get(p), tip: pairTip(p), text: phone ? p.a.name + " +\n" + p.b.name : pairName(p), size: Math.max(13, f * 0.95),
    priority: 100 - i, weight: 500, leads: [14, 26, 40, 56, 76, 100, 130, 160, 190, 220, 250, 280],
  })), front.map(pos), { left: left + 2, right: right - 2, top: top + 2, bottom: bottom - 2 });
  return { height, svg: <>{head.svg}
    {rect(left, top, right - left, bottom - top, "plot")}
    {!!b.pairs.length && rect(left, y(median(ys)), x(median(xs)) - left, bottom - y(median(ys)), "quad")}
    {yGrid(series(ymin, ymax, Math.max(0.5, Math.ceil((ymax - ymin) / 9) / 2)), y, left, right, size, v => fixed(v))}
    {xGrid(series(xmin, xmax, Math.max(1, Math.ceil((xmax - xmin) / (phone ? 8 : 18)))), x, top, bottom, size)}
    {text(0, top - f * 0.9, wrongUnits, { size, cls: "muted axis-y" })}
    {text(right, bottom + size * 2.9, personUnits, { size, cls: "muted axis-x", anchor: "end" })}
    {b.pairs.filter(p => !p.front).map(p => <circle cx={round(x(p.x))} cy={round(y(p.y))} r={round(f * 0.26)}
      class="dot faint" data-m={pointIds.get(p)} tabindex="-1" role="img" aria-label={pairTip(p)} />)}
    {path(front.map(pos), "frontier")}
    {front.map(p => <g class="dot front" data-m={pointIds.get(p)} tabindex="0" role="img" aria-label={pairTip(p)}>
      {splitDot(x(p.x), y(p.y), r, p.a.provider, p.b.provider)}
    </g>)}
    {labels(placed, wordmark)}
    {line(left, bottom, right, bottom, "base")}
  </> };
}

function kinds(b: Board, frame: Frame): Drawing {
  const { width: w, phone, f, wordmark } = frame, size = Math.max(13, f * 0.95);
  const head = header(w, f, [], wordmark), types = b.kindMeans.map(k => k.key);
  const values = b.best.flatMap(row => types.map(k => row.kinds?.[k])).filter(numeric);
  const vmax = values.length ? Math.ceil(Math.max(...values)) : 100, vmin = values.length ? Math.floor(Math.min(...values)) : 0;
  const nameWidth = Math.max(0, ...b.best.map(r => measure(r.name, size, 500))) + 12;
  const idx = phone ? 0 : measure("100.0", size, "mono") + 20, left = nameWidth + idx;
  const cw = Math.min(140, (w - left - 6) / types.length), top = head.height + f * 2.2;
  const rowH = phone ? 32 : f * 2.35, height = top + rowH * b.best.length + 30;
  const short = { form: "Form", typed: "Typed", teletype: "Telet.", handwritten: "Hand", other: "Other" };
  const keyEnd = left + cw * types.length, keyWidth = Math.min(28, cw * types.length / 14), keyStart = keyEnd - 6 * keyWidth;
  const keyY = height - 12;
  function heat(x: number, y: number, width: number, height: number, ratio: number) {
    return <rect x={round(x)} y={round(y)} width={round(width)} height={round(height)} rx="3"
      fill={`color-mix(in srgb,var(--heat-hi) ${Math.round(ratio * 100)}%,var(--heat-lo))`} />;
  }
  return { height, svg: <>{head.svg}
    {!phone && text(left - 16, top - f * 0.7, "Index", { anchor: "end", cls: "semibold muted" })}
    {types.map((k, i) => text(left + cw * (i + 0.5), top - f * 0.7, phone ? short[k] : kindNames[k], { anchor: "middle", cls: "semibold muted" }))}
    {b.best.map((r, i) => {
      const y = top + rowH * i, base = y + rowH / 2 + size * 0.35;
      return <g data-m={r.model} aria-label={modelLabel(r) + " · " + types.map(k => kindNames[k] + " " + fixed(r.kinds?.[k])).join(" · ")} role="img">
        {text(0, base, r.name, { size, cls: "medium" })}
        {!phone && text(left - 16, base, fixed(r.combined), { size, anchor: "end", cls: "mono semibold" })}
        {types.map((k, j) => {
          const v = r.kinds?.[k], ratio = numeric(v) ? (vmax - v) / Math.max(1, vmax - vmin) : 0;
          const cx = left + cw * j;
          return <>{numeric(v) && heat(cx + 1, y + 1, cw - 2, rowH - 2, ratio)}
            {text(cx + cw / 2, base, numeric(v) ? phone ? Math.round(v) : fixed(v) : phone ? "" : missing,
              { size, anchor: "middle", cls: ratio > 0.55 ? "mono semibold heat-ink-2" : "mono heat-ink" })}
            {!numeric(v) && phone && text(cx + cw / 2, base - 3, <>not<tspan x={round(cx + cw / 2)} dy="9">measured yet</tspan></>,
              { size: 8, anchor: "middle", cls: "muted" })}
          </>;
        })}
      </g>;
    })}
    {text(keyStart - 8, keyY + 4, vmax, { anchor: "end", cls: "tick" })}
    {series(0, 5, 1).map(i => heat(keyStart + i * keyWidth, keyY - 7, keyWidth, 12, i / 5))}
    {text(keyEnd - 2, keyY + 4, vmin, { anchor: "end", cls: "tick heat-ink-2" })}
  </> };
}

function languages(b: Board, frame: Frame): Drawing {
  const { width: w, phone, f, wordmark } = frame, size = Math.max(13, f * 0.95);
  const listed = b.languages;
  const head = header(w, f, listed.map(lang => ({ kind: "language", paint: lang,
    label: `${languageNames.of(lang)} · ${b.languagePages[lang].pages ?? missing} pages` })), wordmark);
  const values = b.best.flatMap(row => listed.map(lang => row.languages?.[lang])).filter(numeric);
  const lo = values.length ? Math.floor((Math.min(...values) - 0.4) / 5) * 5 : 0;
  const hi = values.length ? Math.ceil((Math.max(...values) + 0.4) / 5) * 5 : 100;
  const colWidth = measure(!phone && values.length < listed.length * b.best.length ? missing : "100.0", size, "mono") + (phone ? 6 : 14);
  const colX = (i: number) => w - colWidth * (listed.length - 1 - i);
  const left = phone ? 8 : Math.max(0, ...b.best.map(r => measure(r.name, size, 500))) + 28;
  const right = phone ? w - 8 : Math.max(left + 24, w - colWidth * listed.length - 24);
  const x = lin(lo, hi, left, right), top = head.height + f * 2.1, rowH = phone ? f * 3.2 : f * 2.35;
  const bottom = top + rowH * Math.max(1, b.best.length), height = bottom + 40;
  return { height, svg: <>{head.svg}
    {xGrid(series(lo, hi, 5), x, top - 4, bottom, 13)}
    {text(right, bottom + 36, languageUnits, { anchor: "end", cls: "muted axis-x" })}
    {!phone && listed.map((lang, i) => text(colX(i), top - f * 0.8, lang.toUpperCase(),
      { anchor: "end", cls: `mono semibold ${langClass(lang)}` }))}
    {b.best.map((r, i) => {
      const y = top + rowH * i, base = phone ? y + size * 1.1 : y + rowH / 2 + size * 0.35;
      const cy = phone ? base + rowH * 0.42 : y + rowH / 2;
      const observed = listed.map(lang => r.languages?.[lang]).filter(numeric);
      const label = `${r.name} · ` + listed.map(lang => `${languageNames.of(lang)} ${fixed(r.languages?.[lang])}`).join(" · ");
      return <>{i % 2 === 1 && rect(0, y, w, rowH, "plot")}
        <g data-m={r.model} aria-label={label} role="img">
          {rect(0, y, w, rowH, "hit")}
          {text(0, base, r.name, { size, cls: "medium" })}
          {listed.map((lang, j) => {
            const v = r.languages?.[lang], column = colX(j);
            const short = phone && !numeric(v);
            return text(column, short ? base - 4 : base,
              short ? <>not<tspan x={column} dy="9">measured yet</tspan></> : fixed(v),
              { size: short ? 8 : size, anchor: "end", cls: `mono semibold ${langClass(lang)}` });
          })}
          {!!observed.length && line(x(Math.min(...observed)), cy, x(Math.max(...observed)), cy, "language-range")}
          {[...listed].reverse().map(lang => {
            const v = r.languages?.[lang];
            return numeric(v) && circle(x(v), cy, f * 0.42, `edge ${langClass(lang)}`);
          })}
        </g></>;
    })}
  </> };
}

export function draw(id: ChartId, b: Board, width: number, height?: number) {
  const phone = width < 560, frame = { width, f: height ? 20 : phone ? 13 : 14, phone, wordmark: height === undefined, height };
  const chart = id === "index" ? bars(b, frame) : id === "cost" || id === "time" ? scatter(b, frame, id) :
    id === "effort" ? effort(b, frame) : id === "pairs" ? pairs(b, frame) : id === "kinds" ? kinds(b, frame) : languages(b, frame);
  const sources = frame.wordmark ? wrap(b.source, width, 13, "mono") : [];
  return {
    height: round(chart.height + sources.length * 17 + (sources.length ? 8 : 0)),
    svg: <>{chart.svg}{sources.map((source, i) => text(0, chart.height + 21 + i * 17, source, { cls: "muted mono" }))}</>,
  };
}
