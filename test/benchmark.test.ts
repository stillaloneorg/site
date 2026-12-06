/// <reference types="vite/client" />

import type { Context } from "hono";
import { expect, expectTypeOf, it, vi } from "vitest";
import { buildData, refresh } from "../scripts/import-benchmark";
import type { Data } from "../src/benchmark/page";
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

const bench = "UAP-Bench v1";
function run(run: number, missing_parts: string[] = []) {
  return { run, combined: 67.9, missing_parts };
}
function row(group: string, model: string, effort: string, per_run: ReturnType<typeof run>[]) {
  return { bench, row: `${group}/${model}/${effort}`, model, effort, runs: per_run.length, per_run };
}
const highA = row("project", "m-a", "high", [run(1), run(2), run(3)]);
const highB = row("project", "m-b", "high", [run(1, ["translation"]), run(2), run(3)]);
const lowA = row("project", "m-a", "low", [run(1)]);
const smoke = row("smoke", "m-a", "high", [run(1)]);
const rows = {
  bench, weights: { reading_real: 41.25, reading_generated: 13.75, faithfulness: 45 },
  zero_cer: 0.12, zero_fail: 0.4, rows: [highB, smoke, lowA, highA],
};
const pairs = {
  bench, basis: "real pages with truth, loose words; run 1 vs run 1",
  pairs: [{ a: highA.row, b: highB.row }, { a: highA.row, b: lowA.row }, { a: smoke.row, b: highB.row }],
};
const status = `# Benchmark run status

Written 2026-12-02 by the benchmark session.

| Model | Effort | Run | Transcribed | Translated | Still empty |
|---|---|---|---|---|---|
| m-a | high | 1 | 42 of 42 | 28 of 28 | 0 |
| m-a | high | 2 | 41 of 42 | 28 of 28 | 0 |
| m-b | high | 1 | 42 of 42 | 28 of 28 | 0 |
| m-b | high | 2 | 42 of 42 | 28 of 28 | 0 |
| m-b | high | 3 | 42 of 42 | 28 of 28 | 0 |
| m-a | low | 1 | 42 of 42 | 28 of 28 | 0 |
`;

function sources() {
  return [
    { name: "rows.json", bytes: encoder.encode(JSON.stringify(rows)) },
    { name: "pairs.json", bytes: encoder.encode(JSON.stringify(pairs)) },
    { name: "status.md", bytes: encoder.encode(status) },
  ];
}

it("Imports reproduce both hashes and failed refreshes preserve the copy", async () => {
  const inputs = sources();
  const data = await buildData(inputs);
  expect(await buildData(inputs)).toBe(data);
  expect(JSON.parse(data).sources).toEqual([
    { name: "rows.json", sha256: "5b93540bcd177163b4a4d3d0a884e582400d8e60899283adcfd21cec8b6b9f17" },
    { name: "pairs.json", sha256: "52d51e362a85bec420b8c01b5acac6e0e7a511011959a3b70d7ae75db335282f" },
    { name: "status.md", sha256: "47af77e2a87ab7dcba8c3ea23069d3e3e07ed26585ee671b8f38554c2eb9dd42" },
  ]);

  const paths = { scoreboard: "/in", status: "/in/status.md", out: "/out/data.json" };
  const files = new Map<string, Uint8Array | string>([[paths.out, "previous copy\n"]]);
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
  for (const { name, bytes } of inputs) files.set(`/in/${name}`, bytes);
  await refresh(io, paths);
  expect(io.write.mock.calls).toEqual([[`${paths.out}.tmp`, data]]);
  expect(io.rename.mock.calls).toEqual([[`${paths.out}.tmp`, paths.out]]);
  expect(files.get(paths.out)).toBe(data);

  const dangling = { ...pairs, pairs: [...pairs.pairs, { a: smoke.row, b: "project/absent/high" }] };
  const mixed = { ...rows, rows: [highB, { ...smoke, bench: "another bench" }, lowA, highA] };
  const duplicate = { ...rows, rows: [highB, smoke, lowA, { ...highA, per_run: [run(1), run(1), run(3)] }] };
  io.write.mockClear();
  io.rename.mockClear();
  for (const [name, invalid] of [["pairs.json", dangling], ["rows.json", mixed], ["rows.json", duplicate]] as const) {
    for (const input of inputs) files.set(`/in/${input.name}`, input.bytes);
    files.set(`/in/${name}`, encoder.encode(JSON.stringify(invalid)));
    await expect(refresh(io, paths)).rejects.toThrow();
    expect(files.get(paths.out)).toBe(data);
    expect(io.write).not.toHaveBeenCalled();
    expect(io.rename).not.toHaveBeenCalled();
  }
});

it("Smoke rows contribute to no figure", async () => {
  const data: Data = JSON.parse(await buildData(sources()));
  expect(data.rows).toMatchObject([
    { row: highA.row, per_run: [{ run: 1, complete: true }, { run: 2, complete: false }, { run: 3, complete: false }] },
    { row: lowA.row, per_run: [{ run: 1, complete: true }] },
    { row: highB.row, per_run: [{ run: 1, complete: false }, { run: 2, complete: true }, { run: 3, complete: true }] },
  ]);
  expect(data.pairs).toMatchObject([{ a: highA.row, b: highB.row }]);
  const html = await render(data);
  expect(html).not.toContain(smoke.row);
  expect(await oneText(`<main>${html}</main>`, "main")).not.toContain(smoke.row);
  expect((await rowIds(html, fullRows)).sort()).toEqual([highA.row, lowA.row, highB.row].sort());
  const board = section("nowBandH");
  expect(await oneText(html, board + ' [data-count="ranked"]')).toBe("0");
  expect(await oneText(html, board + ' [data-count="models"]')).toBe("2");

  const { chartSvg } = await pageModule["../src/benchmark/page.tsx"]();
  expectTypeOf(chartSvg).toEqualTypeOf<(data: Data, id: string, params: URLSearchParams, theme: "light" | "dark",
    css: { tokens: string; chart: string }) => string | null>();
  const css = { tokens: styles["../public/assets/v2/tokens.css"], chart: styles["../public/assets/v1/benchmark.css"] };
  // No fixture row is ranked. Select high to exercise the effort-dependent charts as well.
  const params = new URLSearchParams({ effort: "high" });
  const plotted = await pageMarks(await render(data, params.toString()));
  expect(chartSvg(data, "unknown", params, "light", css)).toBeNull();
  for (const [id, expected] of plotted) {
    const svg = chartSvg(data, id, params, "light", css);
    expect(svg, id).toBeTypeOf("string");
    expect(svg, id).not.toContain(smoke.row);
    const actual = await downloadMarks(svg!);
    expect(actual, id).toEqual(expected);
    if (id === "index-all") expect([...actual["data-row"]].sort()).toEqual([highA.row, highB.row, lowA.row].sort());
    if (id === "pair-heatmap-high") expect(actual["data-pair"]).toEqual([pairKey({ a: highA.row, b: highB.row })]);
  }
});

/*
 * Section 4 markup hooks
 * Sections use aria-labelledby with their heading id. .subhead precedes #q.
 * .suggestion and .partners hold the two pair sentences. .partners names each
 * partner in [data-row]. Hall cards and the worked example are <article>s.
 * [data-count="ranked|models"] holds the corresponding board count.
 * [data-chart] wraps the SVG and values table (just the table for a grid).
 * Its value is the D-7 chart id. Named SVG rows, table rows, and each of the
 * two labels in a pairs table row carry data-row with the imported row id.
 * Each row label contains one .mark.red or .mark.untestable when applicable.
 * In a ladder SVG row, .rank holds rank text, .median and .range are the
 * plotted marks, and ticks have data-run and data-value (index points).
 * Incomplete ticks and untestable marks carry .dashed. SVG numeric axes
 * use .axis with tick labels in text.tick, in value order.
 * Scatter dots carry data-i, the index in data.pairs. Pairs table rows and matrix/heat
 * cells have data-pair="a b" (imported row ids). The frontier path/polyline has data-points="x,y x,y …"
 * listing the measured vertices in words per 1,000, omitting step corners.
 * Value cells use data-col: form_order, label, tags, list_price, tool_reported,
 * price_per_page, run_date, returned_model_id, producing_commit, raw_files,
 * language codes or real_pages. Price column headers also carry data-col.
 * Sort links sit in th. Forms have named controls.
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

const firstRuns = "first runs · 9,263 word positions, 18 documents";
const rowRuns = "3 complete runs per row";
const chartLabels = {
  pairs: ["per 1,000 words", firstRuns],
  "pair-matrix": ["per 1,000 words", firstRuns],
  "pair-heatmap-high": ["per 1,000 words", "mean over 9 run pairs"],
  "index-best": ["index", rowRuns],
  "index-all": ["index", rowRuns],
  "real-generated": ["12% character error = 0", rowRuns],
  traps: ["failures out of opportunities", rowRuns],
  translation: ["percent of facts correct", rowRuns],
  "index-cost": ["dollars per page", rowRuns],
  "index-time": ["minutes per page", rowRuns],
};
type ChartId = keyof typeof chartLabels;
const chartIds = Object.keys(chartLabels) as ChartId[];
const grids = new Set<ChartId>(["pair-matrix", "pair-heatmap-high", "translation"]);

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

function pageRow(model: string, median = 60, scores = [median, median, median], effort = "high"): PageRow {
  return {
    row: `project/${model}/${effort}`, model, effort, runs: scores.length,
    combined: median, combined_ci95: [median - 3, median + 3],
    combined_min: Math.min(...scores), combined_max: Math.max(...scores),
    parts: { reading_real: 40, reading_generated: 70, faithfulness: 80, translation: 95, tags: 90, form_order: 100 },
    invents_text: true, trap_failures_by_kind: { gap: [1, 20], cutoff: [1, 10], spelling: [2, 15], label: [1, 12] },
    usd_list_price_per_run: null, usd_reported_per_run: null, minutes_per_page_median: 1,
    per_run: scores.map((combined, i) => ({
      run: i + 1, combined, complete: true, missing_parts: [],
      translation: { fact_pass_rate_by_lang: { fr: 0.95 } }, cost: { price_source: null },
    })),
  };
}

function fixture(rows: PageRow[], pairs: PagePair[] = []): Data {
  return { bench, sources: [], weights: { reading_real: 41.25, reading_generated: 13.75, faithfulness: 45 },
    zero_cer: 0.12, zero_fail: 0.4, basis: "real pages with truth, loose words; run 1 vs run 1", rows, pairs };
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
    "/assets/v5/tokens.css", "/assets/v3/site.css", "/assets/v1/benchmark.css",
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
  dbH: "Clean generated pages flatter every model. Real scans separate them.",
  ledH: "Every model writes into gaps it should leave empty.",
  stH: "Three things every model does well",
  trH: "Translation into English, language by language",
  costH: "What a good reading costs, in money and in minutes",
  hallH: "The hall of invented words",
  tbH: "Every number",
  runH: "Run it yourself",
  cantH: "What this cannot tell you",
};

it("Sections follow the approved order under the preliminary label", async () => {
  const html = await served();
  const sequence = await elements(html, [".subhead", ...Object.keys(headings).map(id => "#" + id)].join(", "));
  const [subhead, ...titles] = sequence;
  expect(subhead.attrs.class.split(/\s+/)).toContain("subhead");
  expect(subhead.text).toContain("UAP-Bench v1 · preliminary");
  for (const effort of new Set(committed.rows.map(row => row.effort))) expect(subhead.text).toContain(effort);
  for (const label of ["human-checked pages", "run date"]) {
    expect(subhead.text.toLowerCase()).toContain(label + ": not measured yet");
  }
  expect(titles.map(el => [el.attrs.id, el.text])).toEqual(Object.entries(headings));
  for (const el of titles) expect(el.tag).toMatch(/^h[1-6]$/);
  expect(await elements(html, section("q") + " h1#q")).toHaveLength(1);
  expect(await elements(html, section("q") + " h2#mxH")).toHaveLength(1);
  expect(await oneText(html, "body")).not.toMatch(/official/i);
  for (const [id, count] of [["hallH", 6], ["ledH", 1]] as const) {
    const examples = await elements(html, section(id) + " article");
    expect(examples).toHaveLength(count);
    for (const card of examples) expect(card.text).toMatch(/illustration/i);
  }
  expect(await oneText(html, section("runH"))).toMatch(/pending/i);
  for (const link of await elements(html, section("runH") + " a")) expect(link.attrs.href).toMatch(/^#.+/);
  const axes = await elements(html, "main svg .axis");
  const ticks = await elements(html, "text.tick", "main svg .axis");
  expect(axes.length).toBeGreaterThan(0);
  axes.forEach((_, i) => expect(ticks.find(tick => tick.group === i)?.text).toBe("0"));
  for (const id of ["pairs", "index-best", "index-all", "real-generated", "index-cost", "index-time"]) {
    expect((await elements(html, chart(id) + " svg .axis")).length, id).toBeGreaterThan(0);
  }
  for (const id of ["index-best", "index-all"]) {
    expect.soft(await oneText(html, chart(id) + " figcaption"), id)
      .toContain("Reading: weighted mean of the real and generated medians.");
  }
  expect(await oneText(html, chart("real-generated"))).toContain("12% character error = 0");
});

it("Gemini 4 Neon is named and its refusals are explained", async () => {
  const neon = committed.rows.find(row => row.row === "project/gemini-4-neon/medium");
  expect(neon?.parts?.reading_real).toBe(0);

  const html = await served();
  const explained = "Gemini 4 Neon (medium) declined to transcribe 4 of the 18 real documents "
    + "in each of its three runs, answering that its output was blocked by content filters "
    + "as resembling published material. Those answers are scored as readings with 94 to 99% "
    + "character error and as failed checks: they bring its score for reading real scans "
    + "to 0.0 and lower its faithfulness. On the other 14 documents its "
    + "character error is 7 to 8%.";
  expect((await oneText(html, section("ladH"))).replace(/\s+/g, " ")).toContain(explained);

  const header = section("tbH") + ' tr[data-row="project/gemini-4-neon/medium"] th';
  const label = await oneText(html, header);
  expect(label).toContain("Gemini 4 Neon (medium) · Google");
  expect(label).not.toContain("Provider unknown");
  expect(await oneText(html, "body")).not.toContain("gemini-4-neon (medium)");

  const plain = await render(fixture([pageRow("claude-opus-5-5")]));
  expect(await oneText(plain, section("ladH"))).not.toContain("declined to transcribe");
});

it("Overlaps tie and run ticks show actual coverage", async () => {
  const ranked = [
    [80, 70, 90, 2], [75, 68, 82, 1], [60, 50, 71, 2], [40, 30, 52, 0.5],
  ].map(([median, lower, upper, spread], i) => {
    const row = pageRow("reader-" + i, median, [median + spread / 2, median - spread / 2, median]);
    row.combined_ci95 = [lower, upper];
    return row;
  });
  const html = await render(fixture([...ranked].reverse()));
  const shown = await elements(html, ladder);
  expect(shown.map(el => el.attrs["data-row"])).toEqual(ranked.map(row => row.row));
  expect((await elements(html, ".rank", ladder)).map(el => [el.group, el.text]))
    .toEqual([[0, "1–3"], [1, "1–3"], [2, "1–3"], [3, "4"]]);
  const ticks = await elements(html, "[data-run]", ladder);
  const dashed = await elements(html, "[data-run].dashed", ladder);
  expect(dashed).toHaveLength(0);
  ranked.forEach((row, i) => {
    const values = ticks.filter(tick => tick.group === i)
      .map(({ attrs }) => [Number(attrs["data-run"]), Number(attrs["data-value"])])
      .sort(([a], [b]) => a - b);
    expect(values).toEqual(row.per_run.map(({ run, combined }: PageRow["per_run"][number]) => [run, combined]));
    expect(shown[i].text.includes("unstable")).toBe(i === 0 || i === 2);
  });
});

it("Incomplete rows stay unranked", async () => {
  const two = pageRow("two", 85, [84, 86]);
  const incomplete = pageRow("incomplete", 80);
  incomplete.per_run[2].complete = false;
  incomplete.per_run[2].missing_parts = ["translation"];
  const absent = pageRow("absent");
  absent.combined = absent.per_run[2].combined = null;
  absent.per_run[2].complete = false;
  const ranked = pageRow("ranked", 40);
  const html = await render(fixture([two, absent, ranked, incomplete]));
  const shown = await elements(html, ladder);
  expect(shown).toHaveLength(4);
  expect(shown[0].attrs["data-row"]).toBe(ranked.row);
  expect(shown.slice(1).map(el => el.attrs["data-row"]).sort()).toEqual([two.row, incomplete.row, absent.row].sort());
  for (const el of shown.slice(1)) expect(el.text).toContain("2 of 3 complete runs, not ranked yet");
  expect((await elements(html, ".rank", ladder)).map(el => [el.group, el.text])).toEqual([[0, "1"]]);
  const third = ladder + `[data-row="${incomplete.row}"] [data-run="3"]`;
  expect(await elements(html, third)).toHaveLength(1);
  expect(await elements(html, third + ".dashed")).toHaveLength(1);
  const missing = ladder + `[data-row="${absent.row}"]`;
  const text = await oneText(html, missing);
  expect(text).toContain("run 3: no score");
  expect(text).toContain("index not measured yet");
  expect((await elements(html, "[data-run]", missing)).map(el => el.attrs["data-run"]).sort()).toEqual(["1", "2"]);
  expect(await elements(html, ".median, .range", missing)).toHaveLength(0);
});

function expectRedMarks(labels: Match[], marks: Match[], scope: string) {
  expect(marks.map(mark => mark.group), scope).toEqual(labels.map((_, i) => i));
  for (const mark of marks) {
    expect(mark.attrs.class.split(/\s+/)).toContain("red");
    expect(mark.attrs.class.split(/\s+/)).not.toContain("untestable");
  }
}

it("Every current reader is marked and none is recommended", async () => {
  for (const effort of [undefined, "best", ...new Set(committed.rows.map(row => row.effort))]) {
    const params = new URLSearchParams();
    if (effort) params.set("effort", effort);
    const html = await served(effort ? "?" + params : "");
    const scopes = [fullRows, pairRows + " [data-row]", chart("pairs") + " svg [data-row]"];
    for (const id of ["index-best", "index-all", "real-generated", "traps", "translation", "index-time"]) {
      if (id !== "translation") scopes.push(chart(id) + " svg [data-row]");
      scopes.push(chart(id) + " table tr[data-row]");
    }
    const reader = new HTMLRewriter();
    const groups = scopes.map(scope => ({ scope, labels: collect(reader, scope), marks: collect(reader, ".mark", scope) }));
    await reader.transform(new Response(html)).text();
    for (const { scope, labels, marks } of groups) {
      expect(labels.length, scope).toBeGreaterThan(0);
      expectRedMarks(labels, marks, scope);
    }
    const pairs = await elements(html, pairRows);
    const ends = await elements(html, "[data-row]", pairRows);
    pairs.forEach((pair, i) => {
      expect(ends.filter(el => el.group === i).map(el => el.attrs["data-row"]).sort())
        .toEqual(pair.attrs["data-pair"].split(" ").sort());
    });
    expect(await oneText(html, section("q") + " .suggestion")).toBe("No measured model is free of invented text yet.");
    expect(await oneText(html, "body")).not.toMatch(/recommended|we recommend|best model/i);

    const plotted = await pageMarks(html);
    for (const [id, url] of await saveLinks(html, params)) {
      const response = await request(url);
      expect(response.status, id).toBe(200);
      const svg = await response.text();
      const reader = new HTMLRewriter();
      const labels = collect(reader, "svg [data-row]");
      const marks = collect(reader, ".mark", "svg [data-row]");
      const text = collect(reader, "main");
      await reader.transform(new Response(`<main>${svg}</main>`)).text();
      expect(labels.map(label => label.attrs["data-row"]), id).toEqual(plotted.get(id)!["data-row"]);
      expectRedMarks(labels, marks, id);
      expect(text[0].text.replace(/\s+/g, " "), id).not.toMatch(/recommended|we recommend|best model/i);
    }
  }
  const two = pageRow("two", 80, [79, 81]);
  const html = await render(fixture([two]));
  const label = ladder + `[data-row="${two.row}"]`;
  expect(await oneText(html, label)).toMatch(/not yet testable/i);
  expect(await elements(html, label + " .mark.untestable.dashed")).toHaveLength(1);
  expect(await elements(html, label + " .mark.red")).toHaveLength(0);
});

function pagePair(a: PageRow, b: PageRow, x: number, y: number, positions = 3000, documents = 10): PagePair {
  const disagree = x / 1000;
  const both_wrong_same = y / 1000;
  return {
    a: a.row, b: b.row, run1: { disagree, both_wrong_same, positions, documents },
    mean_over_run_pairs: { disagree, both_wrong_same },
    range_over_run_pairs: { disagree: [disagree, disagree], both_wrong_same: [both_wrong_same, both_wrong_same] },
    run_pairs: 9,
  };
}

function pairKey(pair: { a: string; b: string }) {
  return pair.a + " " + pair.b;
}

it("Pair labels distinguish first runs, cross-run means and ranges", async () => {
  const html = await served();
  for (const selector of ["svg", "table"]) {
    const text = (await oneText(html, chart("pairs") + " " + selector)).toLowerCase();
    for (const label of ["first runs", "9,263 word positions", "18 documents"]) expect(text).toContain(label);
  }
  const heat = chart("pair-heatmap-high");
  const heatText = await oneText(html, heat);
  expect(heatText).toMatch(/mean over 9 run pairs/i);
  expect(heatText).toMatch(/observed range over 9 run pairs/i);
  expect(await oneText(html, section("mxH"))).toMatch(/document-resampled interval: not measured yet/i);
  const high = committed.pairs.filter(p => p.a.endsWith("/high") && p.b.endsWith("/high"));
  const cells = await elements(html, heat + " td[data-pair]");
  expect.soft(cssValues(styles["../public/assets/v1/benchmark.css"], ".benchmark td[data-pair]", "white-space"))
    .toContain("pre-line");
  const highByPair = new Map(high.map(p => [pairKey(p), p]));
  expect(new Set(cells.map(el => el.attrs["data-pair"]))).toEqual(new Set(highByPair.keys()));
  for (const cell of cells) {
    const p = highByPair.get(cell.attrs["data-pair"])!;
    const range = p.range_over_run_pairs.both_wrong_same.map(rate => (rate * 1000).toFixed(1));
    const title = cell.attrs.title ?? "";
    for (const label of [title, cell.text]) {
      for (const value of range) expect(label, pairKey(p)).toContain(value);
    }
  }

  const opus = pageRow("claude-opus-5-5", 60, [60, 60, 60], "low");
  const sonnet = pageRow("claude-sonnet-5-5");
  const sol = pageRow("gpt-6.2-sol");
  const astra = pageRow("gpt-6.2-astra");
  const grok = pageRow("grok");
  const frontier = [pagePair(opus, sonnet, 5, 11), pagePair(opus, sol, 8, 8), pagePair(sonnet, astra, 12, 3)];
  const hidden = pagePair(opus, astra, 10.4, 9.6);
  const measured = [...frontier, hidden, pagePair(sonnet, sol, 20, 20), pagePair(astra, sol, 15, 13)];
  const small = [pagePair(opus, grok, 2, 1, 2999, 10), pagePair(sonnet, grok, 1, 2, 3000, 9)];
  const data = fixture([opus, sonnet, sol, astra, grok], [...small, ...measured]);
  const all = await render(data);
  const scatter = chart("pairs") + " svg";
  const plotted = await elements(all, scatter + " use");
  const keys = plotted.map(({ attrs }) => {
    expect(attrs).not.toHaveProperty("data-pair");
    const i = attrs["data-i"];
    expect(i).toMatch(/^\d+$/);
    return pairKey(data.pairs[Number(i)]);
  });
  expect(keys.sort()).toEqual(measured.map(pairKey).sort());
  for (const p of small) {
    expect(await oneText(all, chart("pair-matrix") + ` td[data-pair="${pairKey(p)}"]`)).toMatch(/too few words yet/i);
  }
  const line = await elements(all, scatter + " [data-points]");
  expect(line).toHaveLength(1);
  expect(["path", "polyline"]).toContain(line[0].tag);
  const points = line[0].attrs["data-points"].trim().split(/\s+/).map(point => point.split(",").map(Number));
  if (points[0][0] > points[points.length - 1][0]) points.reverse();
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
  const detail = pairRows + `[data-pair="${pairKey(hidden)}"]`;
  const text = await oneText(selected, detail);
  for (const name of ["Opus 5.5 (low)", "GPT-6.2 Astra (high)"]) expect(text).toContain(name);
  const values = (await elements(selected, detail + " td")).map(cell => cell.text).join(" ");
  for (const value of [/\b10\.4\b/, /\b9\.6\b/, /\b3,000\b/, /\b10\b(?!\.\d)/]) expect(values).toMatch(value);
});

function cellText(html: string, scope: string, row: PageRow, col: string) {
  return oneText(html, `${scope} tr[data-row="${row.row}"] [data-col="${col}"]`);
}

it("Missing values differ from measured zero", async () => {
  const zero = pageRow("zero");
  zero.parts!.form_order = 0;
  zero.trap_failures_by_kind!.label = [0, 174];
  zero.usd_list_price_per_run = 2.75;
  for (const run of zero.per_run) run.cost = { price_source: "fixture price sheet" };
  const absent = pageRow("absent");
  absent.parts!.tags = null;
  absent.usd_reported_per_run = 6.16;
  const html = await render(fixture([zero, absent]));
  const table = section("tbH");
  expect(await cellText(html, table, zero, "form_order")).toMatch(/^0(?:\.0+)?$/);
  expect(await cellText(html, chart("traps"), zero, "label")).toBe("0 of 174");
  expect(await cellText(html, table, absent, "tags")).toBe("not measured yet");
  const cost = section("costH");
  expect(await oneText(html, cost + ' th[data-col="list_price"]')).toMatch(/list price per run/i);
  expect(await oneText(html, cost + ' th[data-col="tool_reported"]')).toMatch(/tool[ -]reported/i);
  expect(await cellText(html, cost, absent, "list_price")).toBe("not measured yet");
  expect(await cellText(html, cost, absent, "tool_reported")).toMatch(/\b6\.16\b/);
  const priced = await cellText(html, cost, zero, "list_price");
  expect(priced).toContain("2.75");
  expect(priced).toContain("fixture price sheet");
  for (const row of [zero, absent]) {
    for (const col of ["price_per_page", "run_date", "returned_model_id", "producing_commit", "raw_files"]) {
      expect(await cellText(html, table, row, col)).toBe("not measured yet");
    }
  }
  const reported = await elements(html, cost + ` tr[data-row="${absent.row}"] td`);
  expect(reported.filter(el => el.text.includes("6.16")).map(el => el.attrs["data-col"])).toEqual(["tool_reported"]);
});

it("Generated language cells say controls only", async () => {
  const html = await served();
  const rows = chart("translation") + " table tr[data-row]";
  const shown = await rowIds(html, rows);
  expect(shown.length).toBeGreaterThan(0);
  const cells = await elements(html, "td[data-col]", rows);
  shown.forEach((id, i) => {
    const row = committed.rows.find(row => row.row === id)!;
    const languages = new Set(row.per_run.flatMap(run => Object.keys(run.translation.fact_pass_rate_by_lang)));
    const values = cells.filter(cell => cell.group === i);
    for (const lang of languages) {
      expect(values.find(cell => cell.attrs["data-col"] === lang)?.text, id + " " + lang).toMatch(/controls only/i);
    }
    expect(values.find(cell => cell.attrs["data-col"] === "real_pages")?.text).toBe("not measured yet");
  });
});

it("Sorting and effort selection work without JavaScript", async () => {
  const model = "claude-opus-5-5";
  const selections = { sort: "minutes", dir: "asc", effort: "low", model };
  const html = await served("?" + new URLSearchParams(selections));
  const ordered = await rowIds(html, fullRows);
  expect([...ordered].sort()).toEqual(committed.rows.map(row => row.row).sort());
  const minutes = ordered.map(id => committed.rows.find(row => row.row === id)!.minutes_per_page_median);
  expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
  const translation = chart("translation") + " tr[data-row]";
  expect((await rowIds(html, translation)).sort())
    .toEqual(committed.rows.filter(row => row.effort === "low").map(row => row.row).sort());

  const models = new Map(committed.rows.map(row => [row.row, row.model]));
  const pairs = committed.pairs.filter(p => models.get(p.a) === model || models.get(p.b) === model);
  const other = (p: typeof pairs[number]) => models.get(models.get(p.a) === model ? p.b : p.a)!;
  const byError = [...pairs].sort((p, q) => p.run1.both_wrong_same - q.run1.both_wrong_same
    || p.run1.disagree - q.run1.disagree || other(p).localeCompare(other(q)));
  const expected = [...new Set(byError.map(other))].slice(0, 3);
  const partners = await elements(html, section("q") + " .partners [data-row]");
  expect(partners.map(el => models.get(el.attrs["data-row"]))).toEqual(expected);
  const modelLinks = await elements(html, section("q") + " a");
  partners.forEach((partner, i) => {
    const link = modelLinks.find(el => el.text.startsWith("List the pairs of ") && href(el).searchParams.get("model") === expected[i]);
    expect(link).toBeDefined();
    expect(partner.text).toContain(link!.text.slice("List the pairs of ".length));
  });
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
  for (const choice of ["#q/model", "#ledH/effort", "#stH/effort", "#trH/effort"]) expect(offered).toContain(choice);
  const links = await elements(html, section("tbH") + " th a");
  const sortKeys = ["model", "effort", "runs", "index", "real", "generated", "faithfulness",
    "translation", "tags", "form_order", "spread", "minutes"];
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
  const invalid = await served("?sort=bogus&effort=max");
  expect(await rowIds(invalid, fullRows)).toEqual(await rowIds(defaults, fullRows));
  expect(await rowIds(invalid, translation)).toEqual(await rowIds(defaults, translation));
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
      expect(response.headers.get("Content-Disposition"), id).toBe(`attachment; filename="uap-bench-v1-${id}.svg"`);
      expect(response.headers.get("X-Content-Type-Options"), id).toBe("nosniff");
      const svg = await response.text();
      expect(svg, id).toMatch(/^\s*(?:<\?xml\b[^?]*\?>\s*)?<svg\b/);
      const body = checkSvgStyle(svg, id);
      const [root] = await elements(body, "svg");
      expect(root.attrs, id).toMatchObject({ xmlns: "http://www.w3.org/2000/svg", "data-theme": theme });
      expect(await elements(body, 'polygon[points="26,40 62,40 78,106 10,106"]'), id).toHaveLength(1);
      const text = await oneText(`<main>${body}</main>`, "main");
      expect(text, id).toContain("UAP-Bench v1");
      for (const label of ["preliminary", "stillalone.org/benchmark", ...chartLabels[id]]) {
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
