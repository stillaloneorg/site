/// <reference types="vite/client" />

import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { app } from "../src/index";
import { Shell } from "../src/design/shell";

const origin = "https://site.test";
const menu = ["Archive", "Work", "Rankings", "Benchmark", "Analytics", "Roadmap", "Docs", "Support", "About"]
  .map(label => [label, `/${label.toLowerCase()}`]);
const account = [
  ["Dashboard", "/dashboard"], ["Review", "/review"],
  ["Profile and team", "/account"], ["Agent setup", "/agent-setup"],
];
const footer = [
  ["About", "/about"], ["Method", "/about#method"], ["How to verify a document", "/about#verify"],
  ["Status", "/status"], ...menu.slice(0, 5), ["GitHub", "https://github.com/stillaloneorg"],
  ["X", "https://x.com/stillaloneorg"], ["firstcontact@stillalone.org", "mailto:firstcontact@stillalone.org"],
  ["Removal requests", "/removal-requests"],
];

// Use the Workers HTML parser. The panel number distinguishes the compact and avatar menus.
async function elements(html: string, selector: string) {
  const matches: { tag: string; attrs: Record<string, string>; text: string; panel: number }[] = [];
  let panel = 0;
  let count = 0;
  const reader = new HTMLRewriter()
    .on("details", { element(el) {
      panel = ++count;
      el.onEndTag(() => { panel = 0; });
    } })
    .on(selector, {
      element(el) {
        matches.push({ tag: el.tagName, attrs: Object.fromEntries(el.attributes), text: "", panel });
      },
      text(chunk) { matches[matches.length - 1].text += chunk.text; },
    });
  await reader.transform(new Response(html)).text();
  return matches;
}

type Match = Awaited<ReturnType<typeof elements>>[number];

function linkPair(link: Match) {
  return [link.text.trim(), link.attrs.href];
}

async function checkResources(html: string) {
  expect(html).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/i);
  const resources = await elements(html, "script, link, img, source");
  const scripts = resources.filter(el => el.tag === "script");
  expect(scripts).toHaveLength(1);
  expect(scripts[0].attrs.src).toBeUndefined();
  expect(new TextEncoder().encode(scripts[0].text).byteLength).toBeLessThanOrEqual(1024);

  const sheets = await elements(html, 'link[rel~="stylesheet"]');
  expect(sheets.map(el => el.attrs.href)).toEqual(expect.arrayContaining([
    "/assets/v1/tokens.css", "/assets/v1/site.css",
  ]));
  const preloads = await elements(html, 'link[rel~="preload"][as="font"]');
  expect(preloads.length).toBeLessThanOrEqual(1);
  for (const { attrs } of preloads) {
    expect(attrs.href).toBe("/assets/fonts/v1/inter/inter-latin.woff2");
    expect(attrs.crossorigin).toBeDefined();
  }
  for (const { attrs } of resources) {
    const urls = [attrs.src, attrs.href];
    for (const list of [attrs.srcset, attrs.imagesrcset]) {
      for (const candidate of (list ?? "").split(",")) {
        if (candidate.trim()) urls.push(candidate.trim().split(/\s+/)[0]);
      }
    }
    for (const url of urls) {
      if (url !== undefined) expect(new URL(url, origin).origin, url).toBe(origin);
    }
  }
}

describe("shell render", () => {
  it("renders both menus, account state, final link targets and the shell resource budget", async () => {
    const member = { handle: "@marta_r", points: 48210 };
    for (const user of [undefined, member]) {
      const html = await Shell({ title: "Docs", theme: "light", current: "Docs", user }).toString();
      expect(html).not.toContain("Docs for agents");
      await checkResources(html);

      const links = await elements(html, "header a");
      const compact = links.find(link => link.panel && link.text.trim() === "Docs")?.panel;
      expect(compact).toBeTruthy();
      const mainNav = (await elements(html, "header nav a")).filter(link => !link.panel);
      const compactLinks = links.filter(link => link.panel === compact);
      for (const group of [mainNav, compactLinks]) {
        expect(group.filter(link => menu.some(([label]) => label === link.text.trim())).map(linkPair)).toEqual(menu);
        expect(group.filter(link => link.attrs["aria-current"] === "page").map(linkPair)).toEqual([["Docs", "/docs"]]);
      }
      expect(await elements(html, "[aria-current]")).toHaveLength(2);
      expect(links.some(link => link.attrs.href === "/" && link.text.includes("Still Alone"))).toBe(true);
      expect((await elements(html, "footer a")).map(linkPair)).toEqual(expect.arrayContaining(footer));
      for (const { attrs } of await elements(html, "[href]")) {
        expect(["", "#"]).not.toContain(attrs.href.trim());
      }
      if (!user) {
        expect(links.filter(link => !link.panel).map(linkPair)).toContainEqual(["Sign in", "/sign-in"]);
        expect(compactLinks.map(linkPair)).toContainEqual(["Sign in", "/sign-in"]);
        continue;
      }

      expect(links.map(linkPair).some(([label, href]) => label === "Sign in" || href === "/sign-in")).toBe(false);
      expect((await elements(html, "header"))[0].text.replace(/\s+/g, " ")).toContain("48,210 pts");
      const chip = (await elements(html, "header summary")).find(el => el.text.includes(user.handle));
      expect(chip).toBeDefined();
      expect(chip!.panel).not.toBe(compact);
      expect(links.filter(link => link.panel === chip!.panel).map(linkPair)).toEqual([
        account[0], account[1], ["Profile", "/account"], account[3],
      ]);
      const buttons = await elements(html, 'form[action="/sign-out"][method="post" i] button');
      expect(buttons.some(el => el.panel === chip!.panel && el.text.trim() === "Sign out"
        && (el.attrs.type ?? "submit").toLowerCase() === "submit")).toBe(true);
    }

    const html = await Shell({ title: "Agent setup", theme: "dark", current: "Agent setup", user: member }).toString();
    const row = (await elements(html, "nav a")).filter(link => !link.panel && account.some(([, href]) => href === link.attrs.href));
    expect(row.map(linkPair)).toEqual(account);
    expect(row.filter(link => link.attrs["aria-current"] === "page").map(linkPair)).toEqual([account[3]]);
    const avatarCurrent = await elements(html, 'details.me a[aria-current="page"]');
    expect(avatarCurrent.map(linkPair)).toEqual([account[3]]);
    expect(await elements(html, "[aria-current]")).toHaveLength(2);
  });
});

describe("gallery", () => {
  it("renders the staging theme from query, cookie or default and returns 404 in production", async () => {
    for (const [query, cookie, theme] of [
      ["", "", "light"], ["", "theme=dark", "dark"], ["", "theme=purple", "light"],
      ["?theme=dark", "theme=light", "dark"],
    ]) {
      const response = await exports.default.fetch(`${origin}/_gallery${query}`, {
        headers: cookie ? { Cookie: cookie } : {},
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("text/html");
      const [root] = await elements(await response.text(), "html");
      expect(root?.attrs["data-theme"], `query=${query} cookie=${cookie}`).toBe(theme);
    }
    expect((await app.request("/_gallery", {}, { ENVIRONMENT: "production" })).status).toBe(404);
  });
});

const cssFiles = import.meta.glob<string>("../public/assets/**/*.css", {
  query: "?raw", import: "default", eager: true,
});
const tokensPath = "../public/assets/v1/tokens.css";
const sitePath = "../public/assets/v1/site.css";

function checkFiles() {
  expect(Object.keys(cssFiles)).toEqual(expect.arrayContaining([tokensPath, sitePath]));
  expect(cssFiles[tokensPath], tokensPath).toContain(":root");
  expect(cssFiles[sitePath], sitePath).toContain("@font-face");
}

function stripComments(css: string) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function declarations(block: string): Record<string, string> {
  return Object.fromEntries(Array.from(block.matchAll(/([\w-]+)\s*:\s*([^;{}]+)/g),
    ([, name, value]) => [name, value.trim()]));
}

function compact(value: string) {
  return value.replace(/\s+/g, "").toLowerCase();
}

// Approved light/dark pairs from docs/mockups/home.html lines 11–37, with D-3 names.
const palette = {
  "--page": ["#F7F5F0", "#0E1116"], "--surface": ["#FFFFFF", "#161B22"],
  "--band": ["#EFECE4", "#12161C"], "--text": ["#14171C", "#ECEEF1"],
  "--text-2": ["#5B6470", "#96A0AD"], "--angel-hair": ["#DEDAD0", "#27303B"],
  "--action": ["#0B6B74", "#4FC3CC"], "--action-hover": ["#095A62", "#79D4DB"],
  "--action-press": ["#074A51", "#3AAAB3"], "--on-action": ["#FFFFFF", "#0B1216"],
  "--lgm-1": ["#1E8E5A", "#3FCF8E"], "--venus": ["#F2C230", "#F2C230"],
  "--tint": ["rgba(11,107,116,.08)", "rgba(79,195,204,.10)"],
  "--tint-2": ["rgba(11,107,116,.04)", "rgba(79,195,204,.05)"],
  "--tint-solid": ["#E7F0F0", "#1B3337"], "--shadow": ["rgba(20,23,28,.07)", "rgba(0,0,0,.35)"],
  "--shadow-2": ["rgba(20,23,28,.12)", "rgba(0,0,0,.5)"],
  "--error": ["#B42318", "#F97066"], // P20
};

function colour(value: string) {
  const css = compact(value);
  if (/^#[\da-f]{6}$/.test(css)) {
    return [1, 3, 5].map(i => parseInt(css.slice(i, i + 2), 16)).concat(1);
  }
  const rgba = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(css);
  if (!rgba) throw new Error(`Unsupported token colour: ${value}`);
  return rgba.slice(1).map(Number);
}

function luminance([r, g, b]: number[]) {
  function linear(channel: number) {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function checkContrast(tokens: Record<string, string>, theme: string) {
  const page = colour(tokens["--page"]);
  function check(fg: string, bg: string) {
    const [r, g, b, alpha] = colour(tokens[bg]);
    const blended = [r, g, b].map((channel, i) => channel * alpha + page[i] * (1 - alpha));
    const a = luminance(colour(tokens[fg]));
    const bkg = luminance(blended);
    const ratio = (Math.max(a, bkg) + 0.05) / (Math.min(a, bkg) + 0.05);
    expect(ratio, `${theme}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
  for (const fg of ["--text", "--text-2", "--action", "--action-hover", "--error"]) {
    for (const bg of ["--page", "--surface", "--band", "--tint"]) check(fg, bg);
  }
  for (const bg of ["--action", "--action-hover", "--action-press"]) check("--on-action", bg);
}

const subsets = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF",
};

function checkFonts(site: string) {
  const faces = Array.from(site.matchAll(/@font-face\s*\{([^{}]*)\}/gi), m => declarations(m[1]));
  for (const [family, file, style, weight] of [
    ["Inter", "inter", "normal", "400 700"], ["Inter", "inter-italic", "italic", "400"],
    ["JetBrains Mono", "jetbrains-mono", "normal", "400 600"],
    ["Courier Prime", "courier-prime-400", "normal", "400"], ["Courier Prime", "courier-prime-700", "normal", "700"],
    ["Fraunces", "fraunces", "normal", "600"],
  ]) {
    for (const [subset, range] of Object.entries(subsets)) {
      const dir = family.toLowerCase().replaceAll(" ", "-");
      const url = `/assets/fonts/v1/${dir}/${file}-${subset}.woff2`;
      const face = faces.find(f => f.src?.includes(url));
      expect(face, url).toBeDefined();
      expect(face!["font-family"].replace(/["']/g, "")).toBe(family);
      expect(face!["font-style"]).toBe(style);
      expect(face!["font-weight"].replace(/\s+/g, " ")).toBe(weight);
      expect(face!["font-display"]).toBe("swap");
      expect(compact(face!["unicode-range"])).toBe(compact(range));
      expect(face!.src.replace(/["'\s]/g, "")).toBe(`url(${url})format(woff2)`);
    }
  }
  for (const [family, local, size, ascent, descent] of [
    ["Inter", "Arial", 107.31, 90.27, 22.48], ["JetBrains Mono", "Courier New", 99.98, 102.02, 30],
    ["Courier Prime", "Courier New", 99.92, 78.19, 34.21], ["Fraunces", "Georgia", 107.84, 90.69, 23.65],
  ] as const) {
    const name = `${family} Fallback`;
    const face = faces.find(f => f["font-family"]?.replace(/["']/g, "") === name);
    expect(face, name).toBeDefined();
    expect(face!.src.replace(/["']/g, "").replace(/\(\s*|\s*\)/g, m => m.trim())).toBe(`local(${local})`);
    for (const [key, expected] of Object.entries({
      "size-adjust": size, "ascent-override": ascent, "descent-override": descent, "line-gap-override": 0,
    })) {
      expect(face![key], name).toMatch(/^\d+(?:\.\d+)?%$/);
      expect(parseFloat(face![key]), `${name} ${key}`).toBe(expected);
    }
  }
  for (const face of faces) {
    for (const match of face.src?.matchAll(/url\(\s*["']?([^'")\s]+)["']?\s*\)/gi) ?? []) {
      expect(match[1]).toMatch(/\.woff2$/);
    }
  }
}

describe("tokens and contrast", () => {
  it("matches the approved palette, spacing and font faces and keeps all text pairs at 4.5:1", () => {
    checkFiles();
    const css = stripComments(cssFiles[tokensPath]);
    const media = /@media\s*\(\s*max-width\s*:\s*(\d+)px\s*\)\s*\{\s*:root\s*\{([^{}]*)\}\s*\}/gi;
    const gutters = Object.fromEntries(Array.from(css.matchAll(media), m => [m[1], declarations(m[2])["--gutter"]]));
    expect(gutters).toMatchObject({ "1100": "32px", "820": "16px" });
    const light = declarations(css.replace(media, "").match(/:root\s*\{([^{}]*)\}/)?.[1] ?? "");
    const dark = declarations(css.match(/:root\[data-theme\s*=\s*["']?dark["']?\]\s*\{([^{}]*)\}/)?.[1] ?? "");
    expect(light["--gutter"]).toBe("64px");
    [4, 8, 12, 16, 24, 32, 48, 72, 112].forEach((px, i) => {
      expect(light[`--space-${i + 1}`]).toBe(`${px}px`);
    });
    for (const [i, block] of [light, dark].entries()) {
      for (const [key, values] of Object.entries(palette)) {
        expect(compact(block[key] ?? ""), key).toBe(compact(values[i]));
      }
      const tokens = { ...light, ...block };
      expect(compact(tokens["--shadow-btn"] ?? "")).toBe("rgba(0,0,0,.06)");
      for (const [token, family] of Object.entries({
        "--font": "Inter", "--mono": "JetBrains Mono", "--font-blue-book": "Courier Prime", "--font-logo": "Fraunces",
      })) {
        expect(tokens[token]?.split(",").slice(0, 2).map(s => s.trim().replace(/["']/g, ""))).toEqual([family, `${family} Fallback`]);
      }
      checkContrast(tokens, i === 0 ? "light" : "dark");
    }
    for (const [file, raw] of Object.entries(cssFiles)) {
      expect(raw, file).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/i);
      for (const match of stripComments(raw).matchAll(/url\(\s*["']?([^'")]+?)["']?\s*\)/gi)) {
        expect(match[1], file).toMatch(/^\//);
        expect(new URL(match[1], origin).origin, file).toBe(origin);
      }
    }
    checkFonts(stripComments(cssFiles[sitePath]));
  });
});

function rawColours(file: string, css: string) {
  const literals = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?!\w)|\b(?:rgba?|hsla?)\(/gi;
  return Array.from(stripComments(css).matchAll(literals), m => `${file}: ${m[0]}`);
}

describe("raw colour", () => {
  it("reports literals outside tokens.css and ignores comments, variables and ID selectors", () => {
    const sample = "/* #abc */ #main{color:var(--text)} a{color:#fff;box-shadow:0 0 0 rgba(0,0,0,.1)}";
    expect(rawColours("sample.css", sample)).toEqual(["sample.css: #fff", "sample.css: rgba("]);
    checkFiles();
    for (const [file, css] of Object.entries(cssFiles)) {
      if (file !== tokensPath) expect(rawColours(file, css), file).toEqual([]);
    }
  });
});
