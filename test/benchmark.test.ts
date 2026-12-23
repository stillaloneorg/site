/// <reference types="vite/client" />

import type { Context } from "hono";
import { expect, expectTypeOf, it, vi } from "vitest";
import { chartSvg, models, name, type Data, type Row } from "../src/benchmark/page";
import { prepare } from "../src/benchmark/board";
import { draw, wideWidth } from "../src/benchmark/charts";
import committed from "../src/benchmark/data.json";
import { hasAdvance, textWidth } from "../src/benchmark/text";
import { Shell } from "../src/design/shell";
import { app } from "../src/index";
import { signedInPerson, testEnv } from "./helpers/sign-in";

const encoder = new TextEncoder();
const styles = import.meta.glob<string>(["../public/assets/*/tokens.css", "../public/assets/benchmark/v2/benchmark.css"], {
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

const origin = "https://staging.stillalone.org";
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

type PageRow = Row;
type PagePair = Data["pairs"][number];
const bench = "UAP-Bench v2";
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

function pagePair(a: PageRow, b: PageRow, x: number, y: number, pages = 50, documents = 10, third = "claude-fable-5-2"): PagePair {
  return {
    a: a.row, b: b.row, third, run1: { person: x, wrong: y, pages, documents },
    mean_over_run_pairs: { person: x, wrong: y },
    range_over_run_pairs: { person: [x, x], wrong: [y, y] },
    run_pairs: 1,
  };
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
  const html = await page.text();
  expect((await oneText(html, "h1")).replaceAll("&#39;", "'")).toBe(headline);
  const structured = await elements(html, 'script[type="application/ld+json"]');
  expect(structured.map(el => JSON.parse(el.text))).toContainEqual(expect.objectContaining({ "@type": "Dataset", name: "UAP-Bench v2" }));
});

it("Both themes link Benchmark in the footer and staging sends noindex", async () => {
  const env = testEnv();
  const member = await signedInPerson(env);
  for (const [cookie, theme] of [[undefined, "light"], ["theme=dark", "dark"], [member.cookie, "light"]] as const) {
    const response = await request("/benchmark", env, cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await response.text();
    expect((await elements(html, "html"))[0].attrs["data-theme"]).toBe(theme);
    expect(await elements(html, "header [aria-current]")).toHaveLength(0);
    expect(await oneText(html, 'footer a[href="/benchmark"]')).toBe("Benchmark");
    if (cookie === member.cookie) {
      expect(await oneText(html, "header")).toContain("@marta_r");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    }
  }
  const missing = await request("/benchmark/chart/unknown.svg", env);
  expect(missing.status).toBe(404);
  expect(missing.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
});

it("Anonymous rendering needs no D1, loads one deferred script and is complete without it", async () => {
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
  expect(scripts).toHaveLength(2);
  const deferred = scripts.find(el => el.attrs.src);
  expect(deferred?.attrs).toMatchObject({ src: "/assets/benchmark/v1/benchmark.js", defer: "" });
  const asset = await env.ASSETS.fetch(new Request(new URL(deferred!.attrs.src, origin)));
  expect(asset.status).toBe(200);
  expect((await asset.arrayBuffer()).byteLength).toBeLessThanOrEqual(3072);
  const inline = scripts.find(el => !el.attrs.src)!;
  expect(encoder.encode(inline.text).byteLength).toBeLessThanOrEqual(1024);
  const shell = await Shell({ title: "Benchmark", theme: "light" }).toString();
  expect(inline.text).toBe(await oneText(shell, "script"));
  expect((await elements(html, 'link[rel~="preload"][as="font"]')).length).toBeLessThanOrEqual(1);
  const sheets = await elements(html, 'link[rel~="stylesheet"]');
  expect(sheets.map(el => el.attrs.href)).toEqual(expect.arrayContaining([
    "/assets/v6/tokens.css", "/assets/v8/site.css", "/assets/benchmark/v2/benchmark.css",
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
    tag: "link", attrs: { rel: "stylesheet", href: "/assets/benchmark/v2/benchmark.css" },
  });
  expect(await titles(html)).toEqual(approved);
  expect(await elements(html, ".chart > svg")).toHaveLength(14);
  expect(await elements(html, ".pair-list li")).toHaveLength(10);
  expect(await elements(html, "#results tbody tr[data-row]")).toHaveLength(76);
  expect(await elements(html, "#results tbody tr[data-pair]")).toHaveLength(77);
  expect(html).not.toMatch(/per_run|range_over_run_pairs/);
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

const newTokens = ["--lang-en", "--lang-pt", "--lang-es", "--chart-quad", "--chart-quad-line", "--chart-plot", "--chart-faint", "--chart-bar-ink"];
const svgTokens = [
  "--page", "--surface", "--band", "--text", "--text-2", "--font", "--mono", "--font-logo",
  ...["anthropic", "openai", "google", "xai", "meta"].flatMap(name => [`--provider-${name}`, `--provider-${name}-text`]),
  ...newTokens, "--heat-lo", "--heat-hi", "--heat-ink", "--heat-ink-2", "--chart-rule",
];

function checkSvgStyle(svg: string, id: string) {
  const blocks = [...svg.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)];
  expect(blocks, id).toHaveLength(1);
  const css = blocks[0][1].replace(/\/\*[\s\S]*?\*\//g, "");
  expect(css, id).not.toContain("var(--action)");
  const names = Array.from(css.matchAll(/(--[\w-]+)\s*:/g), match => match[1]);
  expect(new Set(names), id).toEqual(new Set(svgTokens));
  const source = themes(styles["../public/assets/v6/tokens.css"]);
  const embedded = themes(css.replaceAll("&quot;", '"').replaceAll("&#39;", "'"),
    /(?:^|[}])\s*(?:svg|:root)?\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/);
  for (const name of svgTokens) {
    expect(embedded.light[name], `${id} light ${name}`).toBe(source.light[name]);
    expect(embedded.dark[name] ?? embedded.light[name], `${id} dark ${name}`)
      .toBe(source.dark[name] ?? source.light[name]);
  }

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

it("The whole logo name shows in a chart download with any fallback font", async () => {
  for (const id of ["pairs", "index"]) for (const cookie of [undefined, "theme=dark"]) {
    const response = await request(`/benchmark/chart/${id}.svg`, testEnv(), cookie);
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


const ids = ["index", "cost", "time", "effort", "pairs", "kinds", "languages"];
const headline = "Fable 5.2 has the highest index; its run range overlaps Opus 5.6's";
const approved = [
  headline,
  "Fable 5.2 at low effort comes within 0.3 points of the top for $0.26 a page",
  "From 11 seconds a page up, Fable 5.2 is the best reader at any speed",
  "Thinking harder moves 9 of 15 models by less than a point",
  "Fable 5.2 is in 6 of the 10 best reading pairs",
  "Handwriting is the hardest page for all 15 models",
  "Spanish and Portuguese pages score 5.8 and 5.8 points below English",
];
const titles = async (html: string) => (await elements(html, "figure.card h2")).map(el => el.text.replaceAll("&#39;", "'"));
const css = {
  get tokens() { return styles["../public/assets/v6/tokens.css"]; },
  get chart() { return styles["../public/assets/benchmark/v2/benchmark.css"]; },
};
const compareContrast = (tokens: Record<string, string>, foreground: string, background: string) => {
  const a = luminance(channels(tokens[foreground])), b = luminance(channels(tokens[background]));
  expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), foreground + " / " + background).toBeGreaterThanOrEqual(4.5);
};

it("Benchmark colours come from the v6 tokens", async () => {
  const previous = styles["../public/assets/v5/tokens.css"];
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(previous));
  expect(Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join(""))
    .toBe("19c84aaf2e163040d9de947a023218228e66f90ffd8696525c93613474ce5512");
  expect(css.tokens).toBeDefined();
  expect(css.chart).toBeDefined();
  const before = themes(previous), after = themes(css.tokens);
  const labels = ["anthropic", "google", "meta", "openai", "xai"].map(p => `--provider-${p}-text`);
  for (const theme of ["light", "dark"] as const) {
    expect(after[theme]).toMatchObject(before[theme]);
    expect(Object.keys(after[theme]).filter(key => !(key in before[theme])).sort()).toEqual([...newTokens].sort());
    const tokens = { ...after.light, ...after[theme] };
    for (const label of [...labels, "--lang-en", "--lang-pt", "--lang-es"]) {
      for (const background of ["--page", "--surface"]) compareContrast(tokens, label, background);
    }
    for (const fill of labels) compareContrast(tokens, "--chart-bar-ink", fill);
  }
  const allowed = new Set([...svgTokens, "--action", "--gutter", "--tint-2", "--shadow", "--shadow-2"]);
  for (const match of css.chart.matchAll(/var\((--[\w-]+)/g)) expect(allowed.has(match[1]), match[1]).toBe(true);
  expect(css.chart).toContain("var(--provider-meta)");
  expect(css.chart).toContain("var(--provider-meta-text)");
});

it("The committed data gives the approved titles", async () => {
  const html = await served();
  expect((await oneText(html, "h1")).replaceAll("&#39;", "'")).toBe(headline);
  expect(await titles(html)).toEqual(approved);
});

function result(model: string, scores: number[], effort = "high") {
  return pageRow(model, scores[1], scores, effort);
}
it("Titles follow other data", async () => {
  const html = await render(fixture([
    result("claude-opus-5-5", [88, 89, 90]), result("claude-fable-5-2", [83, 84, 85]),
  ]));
  expect(await oneText(html, "h1")).toBe("Opus 5.5 reads UAP files best; all three of its runs beat every other model at its best effort");
  expect((await titles(html))[0]).toBe("Opus 5.5 reads UAP files best");
  expect(await titles(html)).not.toContain(approved[0]);
});

it("Overlapping run ranges give the cautious headline whatever the medians", async () => {
  for (const [a, b] of [[[80, 81, 82], [79, 79.5, 80.5]], [[80, 80.4, 82], [79, 80.3, 81]]]) {
    const html = await render(fixture([result("claude-opus-5-5", a), result("grok", b)]));
    const title = "Opus 5.5 has the highest index; its run range overlaps Grok 4.7's";
    expect(await oneText(html, "h1")).toMatch(/Opus 5\.5 has the highest index; its run range overlaps Grok 4\.7(?:'|&#39;)s/);
    expect((await titles(html))[0].replaceAll("&#39;", "'")).toBe(title);
    expect(html).not.toContain("run range of");
  }
});

it("Each chart's title follows changed data", async () => {
  type Edit = (data: Data) => void;
  const changeRows = (data: Data, model: string) => data.rows.filter(row => row.model === model);
  const cases: { id: string; edit: Edit; title: string | RegExp; affected: string[] }[] = [
    { id: "cost", edit: d => {
      Object.assign(d.rows.find(r => r.model === "claude-opus-5-5" && r.effort === "xhigh")!, { usd_api_per_page: 0.012, combined: 84.9 });
    }, title: "Opus 5.5 at xhigh effort comes within 0.4 points of the top for $0.01 a page", affected: ["cost"] },
    { id: "time", edit: d => {
      const top = changeRows(d, "claude-opus-5-5").find(r => r.effort === "xhigh")!;
      Object.assign(top, { combined: 91, combined_min: 90, combined_max: 92, minutes_per_page_median: 1.7,
        per_run: [90, 91, 92].map((combined, index) => ({ run: index + 1, combined, complete: true })) });
    }, title: "From 102 seconds a page up, Opus 5.5 is the best reader at any speed", affected: ["time", "index", "cost", "pairs"] },
    { id: "effort", edit: d => {
      const order = ["minimal", "low", "medium", "high", "xhigh", "default", "ultra", "max"];
      [...new Set(d.rows.map(r => r.model))].forEach((model, i) => {
        const rs = changeRows(d, model).filter(r => r.effort !== "default").sort((a, b) => order.indexOf(a.effort) - order.indexOf(b.effort));
        const best = changeRows(d, model).sort((a, b) => b.combined! - a.combined!)[0], low = rs[0], high = rs.at(-1)!;
        const gain = i < 6 ? 0.2 : 1.2;
        if (best === low || i === 5 && best !== high) {
          if (best !== low) low.combined = best.combined! - 1;
          high.combined = low.combined! - gain;
        } else {
          if (best !== high) high.combined = best.combined! - 1;
          low.combined = high.combined! - gain;
        }
      });
    }, title: "Thinking harder moves 9 of 15 models by a point or more", affected: ["cost", "time", "effort"] },
    { id: "pairs", edit: d => {
      d.pairs.forEach(p => {
        if (!p.a.includes("grok") && !p.b.includes("grok")) p.mean_over_run_pairs = null;
      });
    }, title: /^Grok 4\.7 is in \d+ of the \d+ best reading pairs$/, affected: ["pairs"] },
    { id: "kinds", edit: d => {
      const modelIds = [...new Set(d.rows.map(r => r.model))];
      d.rows.forEach(r => { r.kinds = { ...r.kinds, typed: modelIds.indexOf(r.model) < 9 ? 20 : 100 }; });
    }, title: "Typed pages are the hardest for 9 models", affected: ["kinds"] },
    { id: "languages", edit: d => {
      d.rows.forEach(r => { r.languages = { ...r.languages, pt: 100 }; });
    }, title: "Index by language of the page", affected: ["languages"] },
  ];
  for (const { id, edit, title, affected } of cases) {
    const data: Data = structuredClone(committed);
    edit(data);
    const found = await titles(await render(data));
    if (typeof title === "string") expect(found[ids.indexOf(id)]).toBe(title);
    else expect(found[ids.indexOf(id)]).toMatch(title);
    ids.forEach((key, i) => { if (!affected.includes(key)) expect(found[i]).toBe(approved[i]); });
    if (id === "time") expect(found[0]).toBe("Opus 5.5 reads UAP files best");
    for (const [i, key] of ids.entries()) {
      const svg = chartSvg(data, key, "light", css);
      expect((await oneText(svg!, "svg > title")).replaceAll("&#39;", "'")).toBe(found[i].replaceAll("&#39;", "'"));
    }
  }
});

it("Sections follow the approved order", async () => {
  const html = await served();
  expect((await elements(html, ".hero, figure.card, #results, #method")).map(el => el.attrs.id)).toEqual(["opening", ...ids, "results", "method"]);
  expect(await oneText(html, ".kicker")).toBe(bench);
  expect(await oneText(html, ".runline")).toBe("23 Dec 2026 · 68 pages · 32 documents · 15 models · 3 runs each");
  expect(html).not.toMatch(/id="(?:q|mxH|nowBandH|ladH|dbH|ledH|costH|tbH|runH|cantH)"|\b(?:preliminary|official|recommended|we recommend|best model|Danish)\b/i);
  for (const id of ids) expect((await elements(html, `#${id} .chart > svg`)).map(el => (el.attrs.viewBox ?? el.attrs.viewbox).split(" ")[2]))
    .toEqual([id === "pairs" ? "610" : "1038", "332"]);
  const bars = await elements(html, "#index .wide .bar, #index .narrow .bar");
  expect(bars).toHaveLength(30);
  expect(bars.slice(0, 15).map(b => b.attrs["aria-label"])).toEqual(bars.slice(15).map(b => b.attrs["aria-label"]));
  expect(await elements(html, "#index .wide .bar path.bar-fill")).toHaveLength(15);
  expect(await elements(html, "#index .wide .bar rect.glyph")).toHaveLength(0);
  for (const size of ["wide", "narrow"]) {
    const rest = await elements(html, `#index .${size} .bar path.bar-rest`);
    expect(rest).toHaveLength(15);
    expect(rest.reduce((sum, el) => sum + el.attrs.d.split("M").length - 1, 0)).toBe(76 - 15);
  }
  const opus = bars.find(b => b.attrs["data-m"] === "claude-opus-5-6")!.attrs["aria-label"];
  expect(opus).toContain("Opus 5.6 (max) · Anthropic · index 84.6 · run range 84.1–85.3\nlow 83.2 · medium 83.0 · high 83.3 · xhigh 83.3 · max 84.6");
  for (const el of await elements(html, "#index .narrow .bar rect.bar-fill")) expect(+el.attrs.width).toBeGreaterThan(+el.attrs.height);
  for (const size of ["wide", "narrow"]) {
    const effortRows = await elements(html, `#effort .${size} g[data-m]`);
    expect(effortRows.slice(-3).map(row => row.attrs["data-m"])).toEqual(["claude-fable-5-2", "claude-opus-5-5", "gpt-6.2-astra"]);
  }
  expect(await elements(html, "#effort .small-value")).toHaveLength(0);
  expect(await oneText(html, "#languages .sub")).toMatch(/languages under 10 pages left out\.$/);
  for (const lang of ["English", "Portuguese", "Spanish"]) expect(await oneText(html, "#languages .wide")).toContain(lang);
});

it("Index bars and legends reference shared lab logos on the page and in the SVG download", async () => {
  const html = await render({
    ...committed, rows: [...committed.rows, result("gemini-4-neon", [69, 70, 71])],
  });
  const labs = ["anthropic", "google", "meta", "openai", "xai"].map(p => `lab-${p}`);
  async function checkSymbols(document: string, selector: string, expected: string[]) {
    const symbols = await elements(document, `${selector}[id^='lab-']`);
    expect(symbols.map(el => el.attrs.id).sort()).toEqual(expected);
    for (const id of expected) {
      const paths = await elements(document, `symbol[id='${id}'] > path`);
      expect(paths).toHaveLength(1);
      expect(paths[0].attrs).not.toHaveProperty("fill");
    }
  }
  async function checkBars(document: string, scope: string, count: number) {
    const selector = `${scope} .bar`;
    const bars = await elements(document, selector);
    const logos = await elements(document, "use", selector);
    expect(bars).toHaveLength(count);
    for (const [i, { attrs }] of bars.entries()) {
      const [, lab] = models.get(attrs["data-m"])!;
      expect(attrs["aria-label"]).toContain(` · ${lab} · `);
      const marks = logos.filter(logo => logo.group === i);
      expect(marks).toMatchObject([{ attrs: {
        href: `#lab-${lab.toLowerCase()}`, class: `paint p-${lab.toLowerCase()}`, "aria-hidden": "true",
      } }]);
    }
  }
  await checkSymbols(html, "symbol", labs);
  await checkBars(html, "#index .wide", 16);
  for (const size of ["wide", "narrow"]) {
    const legend = `#index .${size} > use`;
    expect((await elements(html, legend)).map(el => el.attrs.href).sort()).toEqual(labs.map(id => `#${id}`));
    expect(await elements(html, `#index .${size} > rect.paint`)).toHaveLength(0);
  }
  const response = await request("/benchmark/chart/index.svg");
  expect(response.status).toBe(200);
  const svg = await response.text();
  const references = await elements(svg, ".chart use[href^='#lab-']");
  const used = [...new Set(references.map(el => el.attrs.href.slice(1)))].sort();
  await checkSymbols(svg, "defs > symbol", used);
  await checkBars(svg, ".chart", 15);
});

it("Axes and word budget", async () => {
  const html = await served();
  // 76 rows and every effort in the first chart: 341,196 bytes raw and 48,721 with gzip -9, under the 50,000 the page is held to in transfer (D-10, decision 439).
  expect(encoder.encode(html).length).toBeLessThanOrEqual(345_000);
  for (const axis of await elements(html, "#index .chart > svg")) {
    expect(axis.attrs["aria-label"]).toBe("UAP-Bench index, 0 to 100");
  }
  const [base] = await elements(html, "#index .wide line.base");
  for (const bar of await elements(html, "#index .wide .bar-fill")) {
    expect(bar.attrs.d.endsWith(`V${base.attrs.y1}Z`)).toBe(true);
  }
  expect(await elements(html, "#index .chart .tick")).toHaveLength(0);
  for (const id of ["cost", "time"]) expect(await oneText(html, `#${id} .wide .axis-x`)).toContain("(log scale)");
  const withoutCharts = await new HTMLRewriter().on("main svg, main details, main script", {
    element(element) { element.remove(); },
  }).transform(new Response(html)).text();
  const main = withoutCharts.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)![1];
  const words = main.replace(/<[^>]+>/g, " ").trim().split(/\s+/);
  expect(words.length).toBeLessThan(600);
});

it("Pair labels name the measure, the runs and the best pairs", async () => {
  const html = await served();
  expect(await oneText(html, "#pairs .wide .axis-x")).toBe("Lines left to a person per 100");
  expect(await oneText(html, "#pairs .wide .axis-y")).toBe("Wrong lines published per 100");
  expect(await oneText(html, "#pairs .pair-list .note")).toContain("mean of 9 run pairs");
  const list = await elements(html, "#pairs li");
  expect(list).toHaveLength(10);
  expect(list[0].text).toMatch(/GPT-6\.3 Astra \+ Grok 4\.7.*8\.4.*10\.7/);
  expect(list[0].attrs.class).toBe("front");
  const dots = await elements(html, "#pairs .wide .dot");
  const table = await elements(html, "#results tr[data-pair]");
  expect(dots).toHaveLength(77);
  expect(table).toHaveLength(dots.length);
  for (const dot of dots) {
    const match = table.find(tr => tr.attrs["data-pair"] === dot.attrs["data-m"]);
    expect(match?.text).toContain(dot.attrs["aria-label"].match(/([\d.]+) lines left/)![1]);
    expect(match?.text).toContain(dot.attrs["aria-label"].match(/([\d.]+) wrong lines/)![1]);
  }
  const a = pageRow("claude-opus-5-5"), b = pageRow("grok"), c = pageRow("gpt-6.2-astra"), d = pageRow("muse-ember-1.1");
  const shown = await render(fixture([a, b, c, d], [
    pagePair(a, b, 3, 7), pagePair(a, c, 7, 3), pagePair(a, d, 7, 7),
    pagePair(b, c, 1, 1, 49), pagePair(b, d, 1, 1, 50, 9),
  ]));
  expect(await elements(shown, "#pairs .wide .dot")).toHaveLength(3);
  expect((await elements(shown, "#pairs .wide .dot[tabindex='0']")).map(d => d.attrs["aria-label"]))
    .toEqual(expect.arrayContaining([expect.stringContaining("Opus 5.5 + Grok 4.7"), expect.stringContaining("Opus 5.5 + GPT-6.2 Astra")]));
  expect(await elements(shown, "#pairs .wide .dot[tabindex='0']")).toHaveLength(2);
});

it("Missing values differ from measured zero", async () => {
  const a = { ...pageRow("grok"), errors: { added: 0 }, kinds: { other: null }, minutes_per_page_median: 0 };
  const b = { ...pageRow("claude-opus-5-5"), usd_reported_per_run: 6.16, minutes_per_page_median: null };
  const html = await render(fixture([a, b]));
  const headings = await elements(html, "#results thead a");
  const cell = async (row: Row, col: string) => {
    const index = headings.findIndex(({ attrs }) => attrs.href.startsWith(`/benchmark?sort=${col}&`));
    return (await elements(html, `tr[data-row="${row.row}"] td`))[index].text;
  };
  expect(await cell(a, "added")).toBe("0");
  expect(await cell(a, "other")).toBe("not measured yet");
  expect(await cell(a, "reported")).toBe("—");
  expect(await cell(a, "minutes")).toBe("0");
  expect(await cell(b, "reported")).toBe("6.16");
  expect(await cell(b, "minutes")).toBe("not measured yet");
  expect(html.match(/6\.16/g)).toHaveLength(1);
  expect(html).toContain("— means no cost was reported");
  expect(html).not.toContain("subscription");
  expect(await elements(html, "#time .dot")).toHaveLength(0);
  expect(await oneText(html, "#time .fnote")).toBe("1 at 0 minutes not drawn on the log scale");
});

it("Sorting works without JavaScript", async () => {
  const html = await served("?sort=minutes&dir=asc");
  expect((await elements(html, "#results"))[0].attrs).toHaveProperty("open");
  const minutes = committed.rows.slice().sort((a, b) => a.minutes_per_page_median - b.minutes_per_page_median);
  expect(await rowIds(html, "#results tr[data-row]")).toEqual(minutes.map(row => row.row));
  const links = await elements(html, "#results thead a");
  expect(links).toHaveLength(16);
  for (const { attrs } of links) expect(attrs.href).toMatch(/^\/benchmark\?sort=\w+&(?:amp;)?dir=(?:asc|desc)#results$/);
  for (const query of ["?sort=bogus&dir=up&model=grok&effort=low", "?sort=minutes&dir=up", "?sort=index&sort=time"]) {
    const malformed = await served(query), plain = await served();
    expect((await elements(malformed, "#results"))[0].attrs).not.toHaveProperty("open");
    expect(await rowIds(malformed, "#results tr[data-row]")).toEqual(await rowIds(plain, "#results tr[data-row]"));
    expect(malformed.match(/<figure[\s\S]*?<\/figure>/g)).toEqual(plain.match(/<figure[\s\S]*?<\/figure>/g));
  }
});

it("Each download link returns its own labelled SVG", async () => {
  const html = await served();
  const links = await elements(html, "figure a[download]");
  expect(links.map(el => el.attrs.href)).toEqual(ids.map(id => `/benchmark/chart/${id}.svg`));
  const markSelector = "[data-m][aria-label]:not(.placed-label)";
  for (const [i, id] of ids.entries()) {
    const marks = await elements(html, `#${id} .wide ${markSelector}`);
    expect(marks.length, id).toBeGreaterThan(0);
    for (const [cookie, theme] of [[undefined, "light"], ["theme=dark", "dark"]] as const) {
      const response = await request(links[i].attrs.href, testEnv(), cookie);
      expect(response.status, id).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("image/svg+xml");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Disposition")).toBe(`attachment; filename="uap-bench-v2-${id}.svg"`);
      const svg = await response.text();
      expect((await elements(svg, "svg"))[0].attrs).toMatchObject({ "data-theme": theme });
      expect(svg).toContain('viewBox="0 0 1600 900"');
      expect((await oneText(svg, "svg > title")).replaceAll("&#39;", "'")).toBe(approved[i]);
      expect(svg).toContain("UAP-Bench v2 · 68 pages, 32 documents · 3 runs each · stillalone.org/benchmark");
      expect(svg).toContain("Still Alone");
      expect(svg).toMatch(/<desc id="desc">[^<]+<\/desc>/);
      const units = await oneText(svg, "svg.download > desc");
      expect((await elements(svg, "svg.download > text")).map(el => el.text)).toContain(units);
      const saved = await elements(svg, `.chart ${markSelector}`);
      expect(saved.map(el => el.attrs["aria-label"]).sort()).toEqual(marks.map(el => el.attrs["aria-label"]).sort());
      checkSvgStyle(svg, id);
    }
  }
  for (const id of ["pair-matrix", "pair-heatmap-high", "index-best", "index-all", "errors", "index-time"]) {
    expect((await request(`/benchmark/chart/${id}.svg`)).status).toBe(404);
  }
});

it("Kept labels do not overlap and required labels are kept at both widths", async () => {
  expect(await served()).not.toMatch(/data-(?:box|label-for)=/);
  const board = prepare(committed as unknown as Data);
  for (const id of ["cost", "time", "pairs"] as const) {
    for (const size of ["wide", "narrow"]) {
      const scope = `#${id} .${size}`;
      const html = `<div id="${id}"><svg class="${size}">${draw(id, board, size === "wide" ? wideWidth(id) : 332).svg}</svg></div>`;
      const drawings = await elements(html, `${scope} .placed-label[data-box]`);
      const labels = drawings.map(el => el.attrs["data-box"].split(" ").map(Number));
      expect(labels.length).toBeGreaterThan(0);
      for (const [i, [left, top, right, bottom]] of labels.entries()) {
        for (const [l, t, r, b] of labels.slice(i + 1)) {
          expect(left < r && right > l && top < b && bottom > t, scope).toBe(false);
        }
      }
      const required = (await elements(html, `${scope} .dot.front`))
        .filter(el => id === "pairs" || size === "wide" || el.attrs.class.split(" ").includes("best"));
      expect(required.length).toBeGreaterThan(0);
      for (const dot of required) {
        const point = dot.attrs[id === "pairs" ? "data-m" : "data-point"];
        expect(drawings.map(label => label.attrs["data-label-for"])).toContain(point);
      }
      if (id !== "pairs") expect(await elements(html, `${scope} .placed-label[role="button"]`)).toHaveLength(15);
    }
  }
});


it("Committed chart labels have measured advances and unknown glyphs use the widest advance", async () => {
  const html = await served();
  const labels = await elements(html, ".chart text");
  for (const { text } of labels) {
    const plain = text.replaceAll("&amp;", "&").replaceAll("&#39;", "'").replaceAll("&gt;", ">");
    for (const char of plain) expect(hasAdvance(char), char).toBe(true);
  }
  const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "—–−·’→";
  for (const font of [400, 500, 600, "mono"] as const) {
    expect(textWidth("界", 1000, font)).toBe(Math.max(...[...ascii].map(char => textWidth(char, 1000, font))));
  }
});
