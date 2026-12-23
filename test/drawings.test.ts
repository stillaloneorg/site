import { expect, it } from "vitest";
import { app } from "../src/index";
import { origin, testEnv } from "./helpers/sign-in";

const sprites = import.meta.glob<string>("../public/assets/drawings/v1/*.svg", { query: "?raw", import: "default", eager: true });
const sheets = import.meta.glob<string>("../public/assets/{drawings/v1/drawings,v8/site,agents/v2/pair}.css", { query: "?raw", import: "default", eager: true });

async function page(path: string) {
  const response = await app.request(origin + path, undefined, testEnv());
  expect(response.status, path).toBe(200);
  return response.text();
}

/** Every drawing of `file` on the page is hidden from assistive technology and names a shape its same-origin sprite holds. */
function drawn(html: string, file: string) {
  const svgs = Array.from(html.matchAll(/<svg\b([^>]*)>((?:(?!<\/svg>)[\s\S])*)<\/svg>/g)).filter(([, , inner]) => inner.includes(`/drawings/v1/${file}.svg#`));
  expect(svgs.length, file).toBeGreaterThan(0);
  for (const [, attrs, inner] of svgs) {
    expect(attrs, file).toContain('aria-hidden="true"');
    for (const [, href] of inner.matchAll(/<use href="([^"]*)"/g)) {
      const id = new RegExp(`^/assets/drawings/v1/${file}\\.svg#([\\w-]+)$`).exec(href)?.[1];
      expect(id, href).toBeDefined();
      expect(sprites[`../public/assets/drawings/v1/${file}.svg`], href).toContain(`id="${id}"`);
    }
  }
}

it("Archive draws the shapes people reported as a card, with no count", async () => {
  const html = await page("/archive");
  drawn(html, "shapes");
  const card = html.match(/<section class="spot" aria-labelledby="shapes-h">[\s\S]*?<\/section>/)![0];
  expect(card).toContain('<h3 id="shapes-h">Shapes people reported</h3>');
  expect(card).toContain("Drawn for this site like a wartime spotting card. A drawing, not a count.");
  expect(card.match(/<li>/g)).toHaveLength(9);
  expect(card).not.toMatch(/reports:/i);
  expect(html.indexOf('id="shapes-h"')).toBeGreaterThan(html.indexOf("Where and when the sightings happened"));
});

it("About draws how a sighting becomes a file right after What this is", async () => {
  const html = await page("/about");
  drawn(html, "story");
  const story = html.match(/<ol class="story">[\s\S]*?<\/ol>/)![0];
  expect(Array.from(story.matchAll(/<b>([^<]*)<\/b>/g), m => m[1])).toEqual(["1 Seen", "2 Checked", "3 Typed", "4 Stamped", "5 Boxed", "6 Read"]);
  expect(Array.from(html.matchAll(/<section[^>]*\bid="([^"]+)"/g), m => m[1]).slice(0, 2)).toEqual(["what", "file"]);
  expect(html).toContain('href="#file"');
});

it("The shared footer has the night sky behind its top, after its links in the source", async () => {
  for (const path of ["/", "/about", "/sign-in"]) {
    const footer = (await page(path)).match(/<footer[\s\S]*?<\/footer>/)![0];
    drawn(footer, "sky");
    expect(footer.indexOf('class="sky"')).toBeGreaterThan(footer.indexOf("foot-grid"));
  }
});

it("Review with no line waiting draws the lamp above its heading", async () => {
  const html = await page("/review");
  drawn(html, "lamp");
  expect(html).toContain('href="/assets/drawings/v1/drawings.css"');
  expect(html.indexOf('class="calm-lamp"')).toBeLessThan(html.indexOf("No lines are waiting for you."));
});

it("Take part draws the sky search in Science with its caption", async () => {
  const html = await page("/take-part");
  drawn(html, "search");
  const science = html.slice(html.indexOf('id="science"'));
  expect(science.match(/<figure class="search">[\s\S]*?<\/figure>/)![0].replaceAll("&#39;", "'"))
    .toContain("<figcaption>How a sky search works: name every dot you can. Look again at the one you can't.</figcaption>");
});

it("The drawings hold no colour of their own, load nothing and make no claim to be a record", () => {
  expect(Object.keys(sprites)).toHaveLength(5);
  for (const [file, svg] of Object.entries(sprites)) {
    // A paint server's id reference (#name) is not a colour; a colour literal is three to eight hex digits in a value.
    expect(svg, file).not.toMatch(/(?:[:"\s])#[\da-f]{3,8}\b|\b(?:rgb|hsl)a?\(/i);
    expect(svg, file).not.toMatch(/https?:(?!\/\/www\.w3\.org\/)|<script|<image|\bdata:/i);
    expect(svg, file).not.toMatch(/box 12|plate 0841|reports:/i);
    // The only words are these plain labels: nothing that reads as a real case, place or date.
    const words = new Set(Array.from(svg.matchAll(/<text[^>]*>([^<]*)/g), m => m[1]));
    expect([...words].filter(word => /\d/.test(word)), file).toEqual([]);
    if (file.endsWith("/story.svg")) expect([...words].sort()).toEqual(["DATE", "HOUR", "PLACE", "RECEIVED", "REPORT", "SIGHTINGS"]);
    if (file.endsWith("/search.svg")) expect([...words].sort()).toEqual(["?", "aircraft", "satellite", "star"]);
  }
});

it("The drawings move only by transform and opacity, and only for people who accept motion", () => {
  expect(Object.keys(sheets)).toHaveLength(3);
  for (const [file, css] of Object.entries(sheets)) {
    for (const [, body] of css.matchAll(/@keyframes (?:sky|lamp|search|se)[\w-]*\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g))
      for (const [, name] of body.matchAll(/[{;]\s*([\w-]+)\s*:/g)) expect(["transform", "opacity", "animation-timing-function"], file).toContain(name);
  }
  const css = sheets["../public/assets/drawings/v1/drawings.css"]!;
  expect(css.slice(0, css.indexOf("prefers-reduced-motion:no-preference"))).not.toMatch(/animation|@keyframes/);
});
