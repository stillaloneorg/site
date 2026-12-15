/// <reference types="vite/client" />

import type { Context } from "hono";
import { expect, expectTypeOf, it, vi } from "vitest";
import { buildData, refresh } from "../scripts/import-benchmark";
import { chartSvg, name, type Data } from "../src/benchmark/page";
import committed from "../src/benchmark/data.json";
import { Shell } from "../src/design/shell";
import { app } from "../src/index";
import { signedInPerson, testEnv } from "./helpers/sign-in";

const encoder = new TextEncoder();
const styles = import.meta.glob<string>(["../public/assets/*/tokens.css", "../public/assets/v1/benchmark.css"], {
  query: "?raw", import: "default", eager: true,
});
const media = /@media\s*\(\s*max-width\s*:[^)]+\)\s*\{\s*:root\s*\{[^{}]*\}\s*\}/g;

function themes(raw: string, darkSelector = /:root\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/) {
  const css = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(media, "");
  function declarations(selector: RegExp): Record<string, string> {
    const block = css.match(selector)?.[1];
    if (!block) throw new Error(`Missing theme block for ${selector}`);
    return Object.fromEntries(Array.from(block.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g),
      ([, name, value]) => [name, value.trim()]));
  }
  return {
    light: declarations(/:root\s*\{([^{}]*)\}/),
    dark: declarations(darkSelector),
  };
}

function cssValues(sheet: string, selector: string, property: string, grouped = false) {
  const values: string[] = [];
  for (const [, selectors, block] of sheet.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const candidates = grouped ? selectors.split(",") : [selectors];
    if (!candidates.some(candidate => candidate.trim() === selector)) continue;
    for (const [, name, value] of block.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)) {
      if (name === property) values.push(value.trim());
    }
  }
  return values;
}

function channels(hex: string) {
  const rgb = hex.length === 4 ? hex.slice(1).replace(/./g, "$&$&") : hex.slice(1);
  return [0, 2, 4].map(i => parseInt(rgb.slice(i, i + 2), 16));
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

it("Benchmark colours come from the v2 tokens", async () => {
  const v1 = styles["../public/assets/v1/tokens.css"];
  const v2 = styles["../public/assets/v2/tokens.css"];
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(v1));
  expect(Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join(""))
    .toBe("fa301296685af73d53b662951f0f52629feb4ac814d409327187fce5b68c4edd");
  const gutters = v1.match(media);
  expect(gutters).toHaveLength(2);
  for (const block of gutters!) expect(v2).toContain(block);

  const old = themes(v1);
  const current = themes(v2);
  const marks = ["anthropic", "openai", "google", "xai", "meta"].map(name => `--provider-${name}`);
  const labels = marks.map(mark => `${mark}-text`);
  const other = ["--red-mark", "--heat-lo", "--heat-hi", "--heat-ink", "--heat-ink-2", "--chart-rule"];
  const allowed = new Set([
    "--page", "--surface", "--band", "--text", "--text-2", "--action", "--action-hover", "--action-press",
    "--on-action", "--error", "--tint", "--tint-2", "--tint-solid", "--shadow", "--shadow-2", "--shadow-btn",
    "--gutter", "--font", "--mono", ...Array.from({ length: 9 }, (_, i) => `--space-${i + 1}`),
    ...marks, ...labels, ...other,
  ]);
  const sheet = styles["../public/assets/v1/benchmark.css"];
  expect(sheet).toBeDefined();
  const rules = sheet.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [, name] of rules.matchAll(/var\(\s*(--[^\s,)]+)/gi)) expect(allowed.has(name), name).toBe(true);
  for (const [, name] of rules.matchAll(/(?:^|[;{])\s*(--[^\s:;{}]+)\s*:/gm)) expect(allowed.has(name), name).toBe(true);
  for (const [, name] of rules.matchAll(/@property\s+(--[^\s{]+)/gi)) expect(allowed.has(name), name).toBe(true);
  for (const theme of ["light", "dark"] as const) {
    const block = current[theme];
    for (const [name, value] of Object.entries(old[theme])) {
      expect(block[name]?.replace(/\s+/g, ""), `${theme} ${name}`).toBe(value.replace(/\s+/g, ""));
    }
    for (const name of [...marks, ...labels, ...other]) {
      expect(block[name], `${theme} ${name}`).toMatch(/^#(?:[\da-f]{3}|[\da-f]{6})$/i);
    }
    const tokens = { ...current.light, ...block };
    for (const label of labels) {
      for (const background of ["--page", "--surface", "--band"]) {
        const a = luminance(channels(tokens[label]));
        const b = luminance(channels(tokens[background]));
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        expect(ratio, `${theme} ${label} on ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    const hi = channels(tokens["--heat-hi"]), lo = channels(tokens["--heat-lo"]);
    for (let n = 0; n <= 5; n++) {
      const bin = `.heat-${n}`;
      const [background] = cssValues(sheet, bin, "background");
      const mix = background?.match(/^color-mix\(\s*in srgb\s*,\s*var\(--heat-hi\)\s+([\d.]+)%\s*,\s*var\(--heat-lo\)\s*\)$/);
      expect(mix, bin).toBeTruthy();
      const weight = Number(mix![1]) / 100;
      const inks = cssValues(sheet, ".benchmark " + bin, "color", true);
      expect(inks, bin).toHaveLength(1);
      const ink = inks[0].match(/^var\((--heat-ink(?:-2)?)\)$/);
      expect(ink, bin).toBeTruthy();
      const a = luminance(channels(tokens[ink![1]]));
      const b = luminance(hi.map((channel, i) => channel * weight + lo[i] * (1 - weight)));
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      expect.soft(ratio, `${theme} heat-${n}`).toBeGreaterThanOrEqual(4.5);
    }
  }
  const html = await Shell({ title: "Benchmark", theme: "light", current: "Benchmark" }).toString();
  expect(html).toContain('href="/assets/v5/tokens.css"');
  expect(html).not.toContain('href="/assets/v1/tokens.css"');
});

const bench = "UAP-Bench v2";
type BoardRun = { run: number; combined: number | null; complete: boolean };
function boardRun(run: number, combined: number | null = 70, complete = true): BoardRun {
  return { run, combined, complete };
}
function boardRow(model: string, effort: string, per_run: BoardRun[] = [boardRun(1)]) {
  return {
    row: `project/${model}/${effort}`, model, effort, runs: per_run.length,
    combined: 70, combined_ci95: [66, 74], combined_min: 70, combined_max: 70,
    kinds: { form: 71, typed: 72, teletype: 69, handwritten: 60, other: null },
    errors: { words: 10, punctuation: 8, omitted: 3, added: 0 },
    minutes_per_page_median: 0.2, usd_reported_per_run: null, per_run,
  };
}
const opusLow = boardRow("claude-opus-5-5", "low");
const sonnetHigh = boardRow("claude-sonnet-5-5", "high");
const astraHigh = boardRow("gpt-6.2-astra", "high", [boardRun(1), boardRun(2, 71)]);
function boardPair(a: { row: string }, b: { row: string }) {
  return {
    a: a.row, b: b.row, third: "claude-fable-5-2",
    run1: { person: 6.5, wrong: 19.4, pages: 54, documents: 18 },
    mean_over_run_pairs: { person: 6.5, wrong: 19.4 },
    range_over_run_pairs: { person: [6.5, 6.5], wrong: [19.4, 19.4] }, run_pairs: 1,
  };
}
const scoreboard = {
  bench, basis: "fixture scans with a checked answer key", pages_scored: 54, documents_scored: 18, written: "2026-12-09",
  rows: [sonnetHigh, astraHigh, opusLow], pairs: [boardPair(sonnetHigh, astraHigh), boardPair(opusLow, astraHigh)],
};

it("Imports reproduce the hash and failed refreshes preserve the copy", async () => {
  const bytes = encoder.encode(JSON.stringify(scoreboard));
  const inputs = [{ name: "scoreboard.json", bytes }];
  const data = await buildData(inputs);
  expect(await buildData(inputs)).toBe(data);
  const built: Data = JSON.parse(data);
  expect(built.bench).toBe(bench);
  expect(built.sources).toEqual([
    { name: "scoreboard.json", sha256: "2459efe9d8f112f28f2398d123bf613c62c9f77079e7889f11118fc009f6fede" },
  ]);
  expect(built.rows.map(row => row.row)).toEqual([opusLow.row, sonnetHigh.row, astraHigh.row]);
  expect(built.pairs.map(pairKey)).toEqual([pairKey(boardPair(opusLow, astraHigh)), pairKey(boardPair(sonnetHigh, astraHigh))]);

  const paths = { scoreboard: "/in/scoreboard.json", out: "/out/data.json" };
  const files = new Map<string, Uint8Array | string>([[paths.out, "previous copy\n"], [paths.scoreboard, bytes]]);
  const io = {
    async read(path: string) {
      const value = files.get(path);
      if (value === undefined) throw new Error(`Missing file ${path}`);
      return typeof value === "string" ? encoder.encode(value) : value;
    },
    write: vi.fn(async (path: string, text: string) => { files.set(path, text); }),
    rename: vi.fn(async (from: string, to: string) => {
      const value = files.get(from);
      if (value === undefined) throw new Error(`Missing file ${from}`);
      files.set(to, value);
      files.delete(from);
    }),
  };
  await refresh(io, paths);
  expect(io.write.mock.calls).toEqual([[`${paths.out}.tmp`, data]]);
  expect(io.rename.mock.calls).toEqual([[`${paths.out}.tmp`, paths.out]]);
  expect(files.get(paths.out)).toBe(data);

  const absent = { ...boardPair(opusLow, astraHigh), b: "project/gpt-6.2-sol/high" };
  const invalid = [
    [{ ...scoreboard, pairs: [...scoreboard.pairs, absent] }, /unknown row/],
    [{ ...scoreboard, pairs: [...scoreboard.pairs, boardPair(opusLow, sonnetHigh)] }, /one family/],
    [{ ...scoreboard, rows: [sonnetHigh, astraHigh, { ...opusLow, runs: 2, per_run: [boardRun(1), boardRun(1)] }] }, /Invalid runs/],
    [{ ...scoreboard, rows: [sonnetHigh, astraHigh, { ...opusLow, pages: 54 }] }, /unexpected key pages/],
  ] as const;
  io.write.mockClear();
  io.rename.mockClear();
  for (const [board, reason] of invalid) {
    files.set(paths.scoreboard, encoder.encode(JSON.stringify(board)));
    await expect(refresh(io, paths)).rejects.toThrow(reason);
    expect(files.get(paths.out)).toBe(data);
    expect(io.write).not.toHaveBeenCalled();
    expect(io.rename).not.toHaveBeenCalled();
  }
});

/*
 * Page markup hooks
 * Sections use aria-labelledby with their heading id. .subhead precedes #q.
 * .suggestion and .partners hold the two pair sentences; .partners names each partner in [data-row].
 * [data-count="ranked|models"] holds the corresponding board count.
 * [data-chart] wraps the SVG and values table (just the table for a grid); its value is the D-4 chart id.
 * Named SVG rows, table rows, and each of the two labels in a pairs table row carry data-row with the imported row id.
 * In a ladder SVG row, .rank holds rank text, .median and .range are the plotted marks, and ticks have
 * data-run and data-value (index points). Incomplete ticks carry .dashed. SVG numeric axes use .axis with
 * tick labels in text.tick, in value order.
 * Scatter dots carry data-i, the index in data.pairs. Pairs table rows and matrix/heat cells have data-pair="a b"
 * (imported row ids). The frontier path has data-points="x,y x,y …" listing the measured vertices, omitting step corners.
 * Value cells use data-col: a kind of page, a kind of error, tool_reported, price_per_page, run_date,
 * returned_model_id, producing_commit or raw_files. Sort links sit in th. Forms have named controls.
 */

const origin = "https://staging.stillalone.org";
const section = (id: string) => `section[aria-labelledby="${id}"]`;
const chart = (id: string) => `[data-chart="${id}"]`;
const fullRows = section("tbH") + " table tr[data-row]";
const ladder = chart("index-all") + " svg [data-row]";
const pairRows = chart("pairs") + " table tr[data-pair]";
// Keep route and import scenarios collectable before the fixture renderer exists.
const pageModule = import.meta.glob<typeof import("../src/benchmark/page")>("../src/benchmark/page.tsx");

function request(path: string, env = testEnv(), cookie?: string) {
  return app.request(new Request(new URL(path, origin), { headers: cookie ? { Cookie: cookie } : {} }), undefined, env);
}

async function served(query = "") {
  const response = await request("/benchmark" + query);
  expect(response.status).toBe(200);
  return response.text();
}

async function render(data: Data, query = "") {
  const load = pageModule["../src/benchmark/page.tsx"];
  expect(load, "src/benchmark/page.tsx").toBeTypeOf("function");
  const { BenchmarkContent, benchmarkPage } = await load();
  expectTypeOf(benchmarkPage).toMatchTypeOf<(c: Context) => Response | Promise<Response>>();
  return BenchmarkContent({ data, params: new URLSearchParams(query) }).toString();
}

// 'within' groups peer matches by their enclosing row, axis or form in DOM order.
function collect(reader: HTMLRewriter, selector: string, within?: string) {
  const matches: { tag: string; attrs: Record<string, string>; text: string; group: number }[] = [];
  let group = -1;
  if (within) {
    reader.on(within, { element() { group++; } });
    selector = selector.split(",").map(part => within + " " + part.trim()).join(", ");
  }
  reader.on(selector, {
    element(el) { matches.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes), text: "", group }); },
    text(chunk) { matches[matches.length - 1].text += chunk.text; },
  });
  return matches;
}

async function elements(html: string, selector: string, within?: string) {
  const reader = new HTMLRewriter();
  const matches = collect(reader, selector, within);
  await reader.transform(new Response(html)).text();
  for (const match of matches) {
    if (match.tag !== "script") match.text = match.text.trim().replace(/\s+/g, " ");
  }
  return matches;
}

type Match = Awaited<ReturnType<typeof elements>>[number];

async function oneText(html: string, selector: string) {
  const matches = await elements(html, selector);
  expect(matches, selector).toHaveLength(1);
  return matches[0].text;
}

async function rowIds(html: string, selector: string) {
  return (await elements(html, selector)).map(el => el.attrs["data-row"]);
}

function href(link: Match) {
  return new URL(link.attrs.href.replaceAll("&amp;", "&"), origin);
}

const firstRuns = `first runs · ${committed.pages_scored} pages, ${committed.documents_scored} documents`;
const runPairs = [...new Set(committed.pairs.map(p => p.run_pairs))].join(", ");
const rowRunCounts = [...new Set(committed.rows.map(row => row.per_run.filter(run => run.complete).length))]
  .sort((a, b) => a - b).join(", ");
const rowRuns = rowRunCounts + (rowRunCounts === "1" ? " complete run per row" : " complete runs per row");
const chartLabels = {
  pairs: ["lines left to a person per 100 lines", "wrong lines published per 100 lines", firstRuns],
  "pair-matrix": ["per 100 lines", firstRuns],
  "pair-heatmap-high": ["wrong lines published per 100 lines", `mean over ${runPairs} run pairs`],
  "index-best": ["index", "95% range, resampled documents", rowRuns],
  "index-all": ["index", "95% range, resampled documents", rowRuns],
  kinds: ["index on each kind of page", rowRuns],
  errors: ["lines wrong per 100 lines", rowRuns],
  "index-time": ["minutes per page", rowRuns],
};
type ChartId = keyof typeof chartLabels;
const chartIds = Object.keys(chartLabels) as ChartId[];
const grids = new Set<ChartId>(["pair-matrix", "pair-heatmap-high", "kinds"]);

// For a plot, ignore its separate HTML values table. For a grid, the table is the chart.
function collectMarks(reader: HTMLRewriter, scope: string) {
  const hooks = ["data-row", "data-pair", "data-i", "data-points", "data-run", "data-value", "data-col"] as const;
  const values: Record<typeof hooks[number], string[]> = {
    "data-row": [], "data-pair": [], "data-i": [], "data-points": [], "data-run": [], "data-value": [], "data-col": [],
  };
  const dimmed = new Set<string>();
  reader.on(hooks.map(attr => `${scope} [${attr}]`).join(", "), {
    element(el) {
      for (const attr of hooks) {
        const value = el.getAttribute(attr);
        if (value !== null) values[attr].push(value);
      }
      const pair = el.getAttribute("data-pair") ?? el.getAttribute("data-i");
      if (pair && el.getAttribute("class")?.split(/\s+/).includes("dim")) dimmed.add(pair);
    },
  });
  return { ...values, dimmed };
}

async function pageMarks(html: string) {
  const reader = new HTMLRewriter();
  const marks = new Map(chartIds.map(id => [id, collectMarks(reader, chart(id) + (grids.has(id) ? " table" : " svg"))]));
  await reader.transform(new Response(html)).text();
  return marks;
}

async function downloadMarks(svg: string) {
  const reader = new HTMLRewriter();
  const marks = collectMarks(reader, "svg");
  await reader.transform(new Response(svg)).text();
  return marks;
}

async function saveLinks(html: string, selection: URLSearchParams) {
  const reader = new HTMLRewriter();
  const figures = collect(reader, "[data-chart]");
  const all = collect(reader, "a");
  const within = collect(reader, "a", "[data-chart]");
  await reader.transform(new Response(html)).text();
  const isSave = (link: Match) => link.text.trim().replace(/\s+/g, " ") === "Save as image";
  expect(all.filter(isSave)).toHaveLength(chartIds.length);
  const links = within.filter(isSave);
  expect(links.map(link => figures[link.group].attrs["data-chart"]).sort()).toEqual([...chartIds].sort());
  return links.map(link => {
    const id = figures[link.group].attrs["data-chart"] as ChartId;
    expect(link.attrs).toHaveProperty("download");
    expect(link.attrs.href).toMatch(/^\/benchmark\/chart\//);
    const url = href(link);
    expect(url.pathname).toBe(`/benchmark/chart/${id}.svg`);
    for (const [name, value] of selection) expect(url.searchParams.getAll(name), url.href).toEqual([value]);
    return [id, url.href] as const;
  });
}

type PageRow = Data["rows"][number];
type PagePair = Data["pairs"][number];

function pageRow(model: string, median: number | null = 60, scores: (number | null)[] = [median], effort = "high"): PageRow {
  const measured = scores.filter((n): n is number => n !== null);
  return {
    row: `project/${model}/${effort}`, model, effort, runs: scores.length,
    combined: median, combined_ci95: median === null ? null : [median - 3, median + 3],
    combined_min: measured.length ? Math.min(...measured) : null, combined_max: measured.length ? Math.max(...measured) : null,
    kinds: { form: 61, typed: 62, teletype: 63, handwritten: 50, other: 40 },
    errors: { words: 20, punctuation: 10, omitted: 5, added: 2 },
    usd_reported_per_run: null, minutes_per_page_median: 1,
    per_run: scores.map((combined, i) => ({ run: i + 1, combined, complete: true })),
  };
}

function fixture(rows: PageRow[], pairs: PagePair[] = []): Data {
  return { bench, basis: "fixture scans with a checked answer key", sources: [], pages_scored: 54, documents_scored: 18,
    written: null, rows, pairs };
}

it("The served agent link opens /benchmark as HTML with status 200", async () => {
  const instructions = await request("/agents.txt");
  expect(instructions.status).toBe(200);
  const suggested = (await instructions.text()).split("5. Suggested models\n")[1].split("6. Replies\n")[0];
  const address = suggested.match(/https:\/\/[^\s]+\/benchmark\b/)?.[0];
  expect(address).toBe(origin + "/benchmark");
  const page = await request(address!);
  expect(page.status).toBe(200);
  expect(page.headers.get("Content-Type")).toContain("text/html");
  expect(await oneText(await page.text(), "h1")).toBe("Which two models should read together?");
});

it("Both themes mark Benchmark current and staging sends noindex", async () => {
  const env = testEnv();
  const member = await signedInPerson(env);
  for (const [cookie, theme] of [[undefined, "light"], ["theme=dark", "dark"], [member.cookie, "light"]] as const) {
    const response = await request("/benchmark", env, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await response.text();
    expect((await elements(html, "html"))[0].attrs["data-theme"]).toBe(theme);
    expect(await elements(html, "[aria-current]")).toHaveLength(2);
    for (const nav of ['nav[aria-label="Main"]', 'details nav[aria-label="Main (compact)"]']) {
      expect(await oneText(html, nav + ' a[href="/benchmark"][aria-current="page"]')).toBe("Benchmark");
    }
    if (cookie === member.cookie) {
      expect(await oneText(html, "header")).toContain("@marta_r");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    }
  }
  const missing = await request("/benchmark/chart/unknown.svg", env);
  expect(missing.status).toBe(404);
  expect(missing.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
});

it("Anonymous rendering needs no D1 and stays within D-16", async () => {
  const env = testEnv();
  const reject = vi.fn((): never => { throw new Error("Unexpected binding access or fetch"); });
  const guarded = { ...env, DB: new Proxy(env.DB, { get: reject }), SCANS: new Proxy(env.SCANS, { get: reject }),
    EXPORTS: new Proxy(env.EXPORTS, { get: reject }) };
  const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(reject);
  let html: string;
  try {
    const response = await request("/benchmark", guarded);
    expect(response.status).toBe(200);
    html = await response.text();
    expect(reject).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
  const resources = await elements(html, "script, link, img, source");
  const scripts = resources.filter(el => el.tag === "script" && el.attrs.type !== "application/ld+json");
  expect(scripts).toHaveLength(1);
  expect(scripts[0].attrs.src).toBeUndefined();
  expect(encoder.encode(scripts[0].text).byteLength).toBeLessThanOrEqual(1024);
  const shell = await Shell({ title: "Benchmark", theme: "light" }).toString();
  expect(scripts[0].text).toBe(await oneText(shell, "script"));
  expect((await elements(html, 'link[rel~="preload"][as="font"]')).length).toBeLessThanOrEqual(1);
  const sheets = await elements(html, 'link[rel~="stylesheet"]');
  expect(sheets.map(el => el.attrs.href)).toEqual(expect.arrayContaining([
    "/assets/v5/tokens.css", "/assets/v4/site.css", "/assets/v1/benchmark.css",
  ]));
  for (const { attrs } of resources) {
    const urls = [attrs.src, attrs.href];
    for (const list of [attrs.srcset, attrs.imagesrcset]) {
      for (const candidate of (list ?? "").split(",")) {
        if (candidate.trim()) urls.push(candidate.trim().split(/\s+/)[0]);
      }
    }
    for (const url of urls) if (url !== undefined) expect(new URL(url, origin).origin, url).toBe(origin);
  }
  expect((await elements(html, "main > *"))[0]).toMatchObject({
    tag: "link", attrs: { rel: "stylesheet", href: "/assets/v1/benchmark.css" },
  });
  expect(html).not.toMatch(/per_run|range_over_run_pairs/);
});

const headings = {
  q: "Which two models should read together?",
  mxH: "Every pair, two numbers",
  nowBandH: "The board today",
  ladH: "And one model at a time",
  dbH: "By kind of page",
  ledH: "What goes wrong",
  costH: "What a good reading costs, in minutes",
  tbH: "Every number",
  runH: "Run it yourself",
  cantH: "What this cannot tell you",
};

it("Sections follow the approved order under the sub-header", async () => {
  const html = await served();
  const sequence = await elements(html, [".subhead", ...Object.keys(headings).map(id => "#" + id)].join(", "));
  const [subhead, ...titles] = sequence;
  expect(subhead.attrs.class.split(/\s+/)).toContain("subhead");
  expect(subhead.text).toContain("UAP-Bench v2");
  expect(subhead.text).not.toContain("preliminary");
  for (const effort of new Set(committed.rows.map(row => row.effort))) expect(subhead.text).toContain(effort);
  const runs = [...new Set(committed.rows.flatMap(row => row.per_run.map(run => run.run)))].sort((a, b) => a - b);
  expect(subhead.text).toContain("runs: " + runs.join(", "));
  expect(titles.map(el => [el.attrs.id, el.text])).toEqual(Object.entries(headings));
  for (const el of titles) expect(el.tag).toMatch(/^h[1-6]$/);
  expect(await elements(html, section("q") + " h1#q")).toHaveLength(1);
  expect(await elements(html, section("q") + " h2#mxH")).toHaveLength(1);
  expect(await elements(html, "#stH, #trH, #hallH")).toHaveLength(0);
  const body = await oneText(html, "body");
  expect(body).not.toMatch(/official/i);
  expect(body).not.toMatch(/controls only|invented words/i);
  expect(await oneText(html, section("ladH"))).toContain("100 minus the lines wrong per 100 lines of the checked answer key");
  for (const id of ["index-best", "index-all"]) {
    const caption = await oneText(html, chart(id) + " figcaption");
    expect(caption, id).toContain("100 minus lines wrong per 100 lines against the checked answer key");
    expect(caption, id).toContain("95% range, resampled documents");
  }
  expect(await oneText(html, section("runH"))).toMatch(/pending/i);
  for (const link of await elements(html, section("runH") + " a")) expect(link.attrs.href).toMatch(/^#.+/);
  const axes = await elements(html, "main svg .axis");
  const ticks = await elements(html, "text.tick", "main svg .axis");
  expect(axes.length).toBeGreaterThan(0);
  axes.forEach((_, i) => expect(ticks.find(tick => tick.group === i)?.text).toBe("0"));
  for (const id of ["pairs", "index-best", "index-all", "index-time"]) {
    expect((await elements(html, chart(id) + " svg .axis")).length, id).toBeGreaterThan(0);
  }
});

it("Overlaps tie and run ticks show actual coverage", async () => {
  const table: [number, number, number, number[]][] = [
    [82, 78, 86, [83, 81, 82]], [80, 76, 84, [80.75, 79.25, 80]], [75, 71, 79, [75]], [60, 55, 65, [60]],
  ];
  const ranked = table.map(([median, lower, upper, scores], i) => {
    const row = pageRow("reader-" + i, median, scores);
    row.combined_ci95 = [lower, upper];
    return row;
  });
  const html = await render(fixture([...ranked].reverse()));
  const shown = await elements(html, ladder);
  expect(shown.map(el => el.attrs["data-row"])).toEqual(ranked.map(row => row.row));
  expect((await elements(html, ".rank", ladder)).map(el => [el.group, el.text]))
    .toEqual([[0, "1–3"], [1, "1–3"], [2, "1–3"], [3, "4"]]);
  const ticks = await elements(html, "[data-run]", ladder);
  expect(await elements(html, "[data-run].dashed", ladder)).toHaveLength(0);
  ranked.forEach((row, i) => {
    const values = ticks.filter(tick => tick.group === i)
      .map(({ attrs }) => [Number(attrs["data-run"]), Number(attrs["data-value"])])
      .sort(([a], [b]) => a - b);
    expect(values).toEqual(row.per_run.map(({ run, combined }) => [run, combined]));
    expect(values).toHaveLength([3, 3, 1, 1][i]);
    expect(shown[i].text.includes("unstable"), row.row).toBe(i === 0);
  });
});

it("Rows without a complete run stay unranked", async () => {
  const ranked = pageRow("ranked", 40);
  const incomplete = pageRow("incomplete", 80);
  incomplete.per_run[0].complete = false;
  const absent = pageRow("absent", null, [null]);
  absent.per_run[0].complete = false;
  const html = await render(fixture([absent, incomplete, ranked]));
  const shown = await elements(html, ladder);
  expect(shown.map(el => el.attrs["data-row"])).toEqual([ranked.row, incomplete.row, absent.row]);
  for (const el of shown.slice(1)) expect(el.text).toContain("not ranked yet");
  expect((await elements(html, ".rank", ladder)).map(el => [el.group, el.text])).toEqual([[0, "1"]]);
  const tick = ladder + `[data-row="${incomplete.row}"] [data-run="1"]`;
  expect(await elements(html, tick)).toHaveLength(1);
  expect(await elements(html, tick + ".dashed")).toHaveLength(1);
  const missing = ladder + `[data-row="${absent.row}"]`;
  const text = await oneText(html, missing);
  expect(text).toContain("run 1: no score");
  expect(text).toContain("index not measured yet");
  expect(await elements(html, "[data-run]", missing)).toHaveLength(0);
  expect(await elements(html, ".median, .range", missing)).toHaveLength(0);
});

it("The page points to Agent setup and recommends nothing itself", async () => {
  const html = await served();
  const order = await elements(html, `${section("q")} .suggestion, ${chart("pairs")}`);
  expect(order.map(el => el.attrs["data-chart"] ?? "suggestion")).toEqual(["suggestion", "pairs"]);
  expect(order[0].text).toBe("Agent setup suggests a model for each kind of work.");
  const links = await elements(html, section("q") + " .suggestion a");
  expect(links.map(link => link.attrs.href)).toEqual(["/agent-setup#models"]);
  expect(await oneText(html, "body")).not.toMatch(/recommended|we recommend|best model/i);
});

function pagePair(a: PageRow, b: PageRow, x: number, y: number, pages = 50, documents = 10, third = "claude-fable-5-2"): PagePair {
  return {
    a: a.row, b: b.row, third, run1: { person: x, wrong: y, pages, documents },
    mean_over_run_pairs: { person: x, wrong: y },
    range_over_run_pairs: { person: [x, x], wrong: [y, y] },
    run_pairs: 1,
  };
}

function pairKey(pair: { a: string; b: string }) {
  return pair.a + " " + pair.b;
}

const committedRows = new Map(committed.rows.map(row => [row.row, row]));

it("Pair labels name the measure, the runs and the third reader", async () => {
  const html = await served();
  const svg = (await oneText(html, chart("pairs") + " svg")).toLowerCase();
  for (const label of chartLabels.pairs) expect(svg).toContain(label);
  const values = (await oneText(html, chart("pairs") + " table")).toLowerCase();
  for (const label of [firstRuns, "third reader"]) expect(values).toContain(label);
  const heat = chart("pair-heatmap-high");
  const heatText = await oneText(html, heat);
  expect(heatText).toContain(`Mean over ${runPairs} run pairs`);
  expect(heatText).toContain(`Observed range over ${runPairs} run pairs`);
  const high = committed.pairs.filter(p => p.a.endsWith("/high") && p.b.endsWith("/high"));
  const highByPair = new Map(high.map(p => [pairKey(p), p]));
  const cells = await elements(html, heat + " td[data-pair]");
  expect(new Set(cells.map(el => el.attrs["data-pair"]))).toEqual(new Set(highByPair.keys()));
  for (const cell of cells) {
    const p = highByPair.get(cell.attrs["data-pair"])!;
    for (const value of p.range_over_run_pairs.wrong.map(rate => rate.toFixed(1))) {
      expect(cell.attrs.title, pairKey(p)).toContain(value);
      expect(cell.text, pairKey(p)).toContain(value);
    }
  }

  // Following one model's link lists every pair of that model, with both efforts, both figures, the third reader and the support.
  const opusLink = (await elements(html, section("q") + " a")).find(el => el.text === "List the pairs of Opus 5.5");
  expect(opusLink).toBeDefined();
  const opusPage = await served(href(opusLink!).search);
  const opusPairs = committed.pairs.filter(p => [p.a, p.b].some(id => committedRows.get(id)!.model === "claude-opus-5-5"));
  expect(opusPairs.length).toBeGreaterThan(0);
  const listed = await elements(opusPage, pairRows);
  expect(listed.map(el => el.attrs["data-pair"]).sort()).toEqual(opusPairs.map(pairKey).sort());
  for (const p of opusPairs) {
    const text = await oneText(opusPage, pairRows + `[data-pair="${pairKey(p)}"]`);
    for (const id of [p.a, p.b]) {
      const row = committedRows.get(id)!;
      expect(text).toContain(`${name(row.model)} (${row.effort})`);
    }
    for (const value of [name(p.third), p.run1.person.toFixed(1), p.run1.wrong.toFixed(1),
      p.run1.pages.toLocaleString("en-US"), p.run1.documents.toLocaleString("en-US")]) expect(text, pairKey(p)).toContain(value);
  }

  const opus = pageRow("claude-opus-5-5", 60, [60], "low");
  const sonnet = pageRow("claude-sonnet-5-5");
  const sol = pageRow("gpt-6.2-sol");
  const astra = pageRow("gpt-6.2-astra");
  const grok = pageRow("grok");
  const spark = pageRow("muse-spark-1.3");
  const frontier = [pagePair(opus, grok, 5, 11), pagePair(opus, sol, 8, 8), pagePair(sonnet, astra, 12, 3)];
  const hidden = pagePair(opus, astra, 10.4, 9.6, 50, 10, "claude-fable-5-2");
  const measured = [...frontier, hidden, pagePair(sonnet, sol, 20, 20), pagePair(grok, astra, 15, 13)];
  const small = [pagePair(opus, spark, 2, 1, 49, 10), pagePair(sonnet, spark, 1, 2, 50, 9)];
  const data = fixture([opus, sonnet, sol, astra, grok, spark], [...small, ...measured]);
  const all = await render(data);
  const scatter = chart("pairs") + " svg";
  const keys = (await elements(all, scatter + " use")).map(({ attrs }) => {
    expect(attrs).not.toHaveProperty("data-pair");
    expect(attrs["data-i"]).toMatch(/^\d+$/);
    return pairKey(data.pairs[Number(attrs["data-i"])]);
  });
  expect(keys.sort()).toEqual(measured.map(pairKey).sort());
  for (const p of small) {
    expect(await oneText(all, chart("pair-matrix") + ` td[data-pair="${pairKey(p)}"]`)).toBe("too few pages yet");
  }
  // Matrix rows run Anthropic (Opus, Sonnet), Meta (Spark), OpenAI (Astra, Sol), xAI (Grok); a row's cells face the rows above it.
  // A cell without a pair reads "same family" for two rows of one provider, and "not measured yet" across families.
  const matrix = await elements(all, "td", chart("pair-matrix") + " table tbody tr");
  const rowCells = (i: number) => matrix.filter(cell => cell.group === i);
  expect(rowCells(1)[0]).toMatchObject({ text: "same family" });
  expect(rowCells(1)[0].attrs).not.toHaveProperty("data-pair");
  expect(rowCells(4).slice(2, 4).map(cell => cell.text)).toEqual(["not measured yet", "same family"]);
  expect(rowCells(5).map(cell => cell.text).filter(text => text === "same family")).toEqual([]);
  const line = await elements(all, scatter + " [data-points]");
  expect(line).toHaveLength(1);
  const points = line[0].attrs["data-points"].trim().split(/\s+/).map(point => point.split(",").map(Number));
  expect(points).toEqual([[5, 11], [8, 8], [12, 3]]);
  const labelled = (await elements(all, pairRows)).map(el => el.attrs["data-pair"]);
  for (const p of frontier) expect(labelled).toContain(pairKey(p));
  expect(labelled).not.toContain(pairKey(hidden));
  const link = (await elements(all, section("q") + " a")).find(el => el.text === "List the pairs of Opus 5.5");
  expect(link).toBeDefined();
  const target = href(link!);
  expect(target.origin).toBe(origin);
  expect(target.pathname).toBe("/benchmark");
  expect(target.searchParams.get("model")).toBe(opus.model);
  const selected = await render(data, target.search);
  expect((await elements(selected, pairRows)).map(el => el.attrs["data-pair"]).sort())
    .toEqual([...small, ...measured].filter(p => p.a === opus.row || p.b === opus.row).map(pairKey).sort());
  const detail = pairRows + `[data-pair="${pairKey(hidden)}"]`;
  const text = await oneText(selected, detail);
  for (const label of ["Opus 5.5 (low)", "GPT-6.2 Astra (high)", "Fable 5.2"]) expect(text).toContain(label);
  const figures = (await elements(selected, detail + " td")).map(cell => cell.text).join(" ");
  for (const value of [/\b10\.4\b/, /\b9\.6\b/, /\b50\b/, /\b10\b(?!\.\d)/]) expect(figures).toMatch(value);
  expect(await oneText(selected, pairRows + `[data-pair="${pairKey(small[0])}"]`)).toContain("too few pages yet");
});

function cellText(html: string, scope: string, row: PageRow, col: string) {
  return oneText(html, `${scope} tr[data-row="${row.row}"] [data-col="${col}"]`);
}

it("Missing values differ from measured zero", async () => {
  const zero = pageRow("zero");
  zero.errors = { ...zero.errors, added: 0 };
  zero.kinds = { ...zero.kinds, other: null };
  const reported = pageRow("reported", 50);
  reported.usd_reported_per_run = 6.16;
  const data = fixture([zero, reported]);
  const html = await render(data);
  const table = section("tbH");
  for (const scope of [table, chart("errors")]) expect(await cellText(html, scope, zero, "added")).toMatch(/^0(?:\.0+)?$/);
  expect(await cellText(html, chart("kinds"), zero, "other")).toBe("not measured yet");
  expect(await cellText(html, chart("kinds"), reported, "other")).toBe("40.0");
  expect(await oneText(html, table + ' th[data-col="tool_reported"]')).toMatch(/tool[ -]reported/i);
  expect(await cellText(html, table, reported, "tool_reported")).toMatch(/\b6\.16\b/);
  expect(await cellText(html, table, zero, "tool_reported")).toBe("not measured yet");
  const cells = await elements(html, table + ` tr[data-row="${reported.row}"] td`);
  expect(cells.filter(el => el.text.includes("6.16")).map(el => el.attrs["data-col"])).toEqual(["tool_reported"]);
  for (const row of [zero, reported]) {
    for (const col of ["price_per_page", "run_date", "returned_model_id", "producing_commit", "raw_files"]) {
      expect(await cellText(html, table, row, col)).toBe("not measured yet");
    }
  }
  expect(await oneText(`<main>${html}</main>`, "main")).not.toMatch(/list price/i);

  const css = { tokens: styles["../public/assets/v2/tokens.css"], chart: styles["../public/assets/v1/benchmark.css"] };
  const kinds = chartSvg(data, "kinds", new URLSearchParams(), "light", css)!;
  expect(await oneText(kinds, `[data-row="${zero.row}"] [data-col="other"]`)).toBe("not measured yet");
  const errors = chartSvg(data, "errors", new URLSearchParams(), "light", css)!;
  expect(await oneText(errors, `[data-row="${zero.row}"] [data-col="added"]`)).toMatch(/^0(?:\.0+)?$/);
});

it("Sorting and effort selection work without JavaScript", async () => {
  const model = "claude-opus-5-5";
  const selections = { sort: "minutes", dir: "asc", effort: "low", model };
  const html = await served("?" + new URLSearchParams(selections));
  const ordered = await rowIds(html, fullRows);
  expect([...ordered].sort()).toEqual(committed.rows.map(row => row.row).sort());
  const minutes = ordered.map(id => committedRows.get(id)!.minutes_per_page_median);
  expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
  const kinds = chart("kinds") + " table tr[data-row]";
  expect((await rowIds(html, kinds)).sort())
    .toEqual(committed.rows.filter(row => row.effort === "low").map(row => row.row).sort());

  const models = new Map(committed.rows.map(row => [row.row, row.model]));
  const pairs = committed.pairs.filter(p => models.get(p.a) === model || models.get(p.b) === model);
  const other = (p: typeof pairs[number]) => models.get(models.get(p.a) === model ? p.b : p.a)!;
  const byError = [...pairs].sort((p, q) => p.run1.wrong - q.run1.wrong || p.run1.person - q.run1.person
    || name(other(p)).localeCompare(name(other(q))) || pairKey(p).localeCompare(pairKey(q)));
  const expected = [...new Set(byError.map(other))].slice(0, 3);
  const partners = await elements(html, section("q") + " .partners [data-row]");
  expect(partners.map(el => models.get(el.attrs["data-row"]))).toEqual(expected);
  const listed = await elements(html, pairRows);
  expect(listed.map(el => el.attrs["data-pair"]).sort()).toEqual(pairs.map(pairKey).sort());

  const forms = await elements(html, "form");
  const inputs = await elements(html, "input[name], select[name], button[name]", "form");
  const offered = new Set<string>();
  for (const [i, form] of forms.entries()) {
    expect(form.attrs.method?.toLowerCase()).toBe("get");
    const target = new URL(form.attrs.action, origin);
    expect(form.attrs.action).toBe("/benchmark" + target.hash);
    expect(Object.keys(headings)).toContain(target.hash.slice(1));
    const controls = inputs.filter(el => el.group === i);
    for (const [name, value] of Object.entries(selections)) {
      const fields = controls.filter(el => el.attrs.name === name);
      if (fields.some(el => el.attrs.type !== "hidden")) {
        offered.add(target.hash + "/" + name);
      } else {
        expect(fields.map(el => el.attrs.value), target.hash + " " + name).toEqual([value]);
      }
    }
  }
  expect([...offered].sort()).toEqual(["#dbH/effort", "#ledH/effort", "#q/model"]);
  const links = await elements(html, section("tbH") + " th a");
  const sortKeys = ["model", "effort", "runs", "index", "words", "punctuation", "omitted", "added", "spread", "minutes"];
  expect(links.map(el => href(el).searchParams.get("sort")).sort()).toEqual(sortKeys.sort());
  for (const link of links) {
    const url = href(link);
    expect(url.origin + url.pathname).toBe(origin + "/benchmark");
    expect(url.searchParams.get("effort")).toBe("low");
    expect(url.searchParams.get("model")).toBe(model);
    expect(["asc", "desc"]).toContain(url.searchParams.get("dir"));
  }

  const fast = pageRow("fast");
  const slow = pageRow("slow");
  const missing = pageRow("missing");
  fast.minutes_per_page_median = 0.1;
  slow.minutes_per_page_median = 1.5;
  missing.minutes_per_page_median = null;
  const times = fixture([missing, slow, fast]);
  for (const dir of ["asc", "desc"]) {
    const sorted = await render(times, "sort=minutes&dir=" + dir);
    expect(await rowIds(sorted, fullRows)).toEqual(dir === "asc"
      ? [fast.row, slow.row, missing.row] : [slow.row, fast.row, missing.row]);
  }
  const defaults = await served();
  const invalid = await served("?sort=bogus&effort=bogus");
  expect(await rowIds(invalid, fullRows)).toEqual(await rowIds(defaults, fullRows));
  expect(await rowIds(invalid, kinds)).toEqual(await rowIds(defaults, kinds));
});

const namedColours = new Set(`
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
  darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
  mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
  paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue
  saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen
  steelblue tan teal thistle tomato transparent turquoise violet wheat white whitesmoke yellow yellowgreen
`.trim().split(/\s+/));

const svgTokens = [
  "--page", "--surface", "--band", "--text", "--text-2", "--font", "--mono",
  ...["anthropic", "openai", "google", "xai", "meta"].flatMap(name => [`--provider-${name}`, `--provider-${name}-text`]),
  "--red-mark", "--heat-lo", "--heat-hi", "--heat-ink", "--heat-ink-2", "--chart-rule",
];

function checkSvgStyle(svg: string, id: ChartId) {
  const blocks = [...svg.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)];
  expect(blocks, id).toHaveLength(1);
  const css = blocks[0][1].replace(/\/\*[\s\S]*?\*\//g, "");
  expect(css, id).not.toContain("var(--action)");
  const names = Array.from(css.matchAll(/(--[\w-]+)\s*:/g), match => match[1]);
  expect(new Set(names), id).toEqual(new Set(svgTokens));
  const source = themes(styles["../public/assets/v2/tokens.css"]);
  const embedded = themes(css.replaceAll("&quot;", '"').replaceAll("&#39;", "'"),
    /(?:^|[}])\s*(?:svg|:root)?\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/);
  for (const name of svgTokens) {
    expect(embedded.light[name], `${id} light ${name}`).toBe(source.light[name]);
    expect(embedded.dark[name] ?? embedded.light[name], `${id} dark ${name}`)
      .toBe(source.dark[name] ?? source.light[name]);
  }
  if (id === "pairs") expect(css).toMatch(/\.dim\s*\{[^}]*\bopacity\s*:/);

  const outside = svg.replace(blocks[0][0], "");
  expect(outside, id).not.toMatch(/#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})\b|\b(?:rgba?|hsla?)\s*\(/i);
  // A colour word can also be a class (e.g. .mark.red). Check paint values and inline declarations.
  const paint = /\s(?:style|fill|stroke|color|stop-color|flood-color|lighting-color|solid-color|viewport-fill)\s*=\s*(["'])(.*?)\1/gis;
  for (const [, , value] of outside.matchAll(paint)) {
    const words = value.toLowerCase().replace(/url\([^)]*\)/g, "").match(/[\w-]+/g) ?? [];
    expect(words.filter(word => namedColours.has(word)), id).toEqual([]);
  }
  return outside;
}

it("Each save link returns its own labelled SVG", async () => {
  expect.soft(cssValues(styles["../public/assets/v1/benchmark.css"], ".bench-chart .frontier", "stroke"))
    .toContain("var(--text)");
  const params = new URLSearchParams({ model: "gpt-6.2-astra" });
  const env = testEnv();
  for (const [theme, cookie] of [["light", undefined], ["dark", "theme=dark"]] as const) {
    const page = await request("/benchmark?" + params, env, cookie);
    expect(page.status).toBe(200);
    const html = await page.text();
    const plotted = await pageMarks(html);
    expect(plotted.get("pairs")!.dimmed.size).toBeGreaterThan(0);
    for (const [id, url] of await saveLinks(html, params)) {
      const response = await request(url, env, cookie);
      expect(response.status, id).toBe(200);
      expect(response.headers.get("Content-Type"), id).toMatch(/^image\/svg\+xml(?:\s*;|$)/i);
      expect(response.headers.get("Content-Disposition"), id).toBe(`attachment; filename="uap-bench-v2-${id}.svg"`);
      expect(response.headers.get("X-Content-Type-Options"), id).toBe("nosniff");
      const svg = await response.text();
      expect(svg, id).toMatch(/^\s*(?:<\?xml\b[^?]*\?>\s*)?<svg\b/);
      const body = checkSvgStyle(svg, id);
      const [root] = await elements(body, "svg");
      expect(root.attrs, id).toMatchObject({ xmlns: "http://www.w3.org/2000/svg", "data-theme": theme });
      expect(await elements(body, 'polygon[points="26,40 62,40 78,106 10,106"]'), id).toHaveLength(1);
      const text = await oneText(`<main>${body}</main>`, "main");
      expect(text, id).toContain("UAP-Bench v2");
      expect(text.toLowerCase(), id).not.toContain("preliminary");
      for (const label of ["stillalone.org/benchmark", ...chartLabels[id]]) {
        expect(text.toLowerCase(), id).toContain(label);
      }
      expect(await downloadMarks(body), id).toEqual(plotted.get(id));
    }
  }
  expect((await request("/benchmark/chart/unknown.svg", env)).status).toBe(404);
  for (const file of ["constructor.svg", "pairs", "PAIRS.svg"]) {
    expect((await request("/benchmark/chart/" + file, env)).status, file).toBe(404);
  }
});

it("The whole logo name shows in a chart download with any fallback font", async () => {
  for (const id of ["pairs", "index-best"]) {
    const response = await request(`/benchmark/chart/${id}.svg`);
    expect(response.status, id).toBe(200);
    const svg = await response.text();
    // The download's font is a fallback serif, wider than the site's; the logo's frames must not cut the name.
    expect(await elements(svg, "svg.logo-frame text.logo-name"), id).toHaveLength(1);
    const style = svg.match(/<style>([\s\S]*?)<\/style>/)![1];
    for (const selector of [".logo-frame", ".logo-frame svg"]) {
      expect(cssValues(style, selector, "overflow", true), `${id} ${selector}`).toEqual(["visible"]);
    }
  }
});

it("Heading levels descend without a skip on the default and model views", async () => {
  for (const query of ["", "?model=" + encodeURIComponent(committed.rows[0].model)]) {
    const levels = (await elements(await served(query), "main h1, main h2, main h3, main h4, main h5, main h6"))
      .map(el => Number(el.tag.slice(1)));
    expect(levels[0], query).toBe(1);
    levels.forEach((level, i) => { if (i) expect(level - levels[i - 1], `${query} heading ${i}`).toBeLessThanOrEqual(1); });
  }
  const sheet = styles["../public/assets/v1/benchmark.css"];
  expect(cssValues(sheet, ".benchmark .bench-chart h2", "font-size", true)).toEqual(["20px"]);
});

it("Chart value toggles and image links are at least 24 pixels tall", () => {
  const sheet = styles["../public/assets/v1/benchmark.css"];
  for (const selector of [".bench-values summary", ".bench-chart > a[download]"]) {
    expect(cssValues(sheet, selector, "min-height", true), selector).toEqual(["24px"]);
    expect(cssValues(sheet, selector, "min-width", true), selector).toEqual(["24px"]);
  }
});
