// The 17 science drawings of Take part as one same-origin SVG sprite (Fred NB1a, decision 418, 2026-12-18): the page
// keeps each <use> placement and points it at `scienceSprite` (src/home/coming.ts) instead of an inline symbol.
// Write the file with `node scripts/science-sprite.ts`; test/home-and-work.test.ts checks that the committed file is
// exactly what this builds from src/home/coming-art.ts, which stays the drawings' source as drawn.
//
// Only the worker's tests and the write script import this module, so the drawings do not ship in the Worker.
//
// Why the sprite is not the inline markup byte for byte. A browser clones an external symbol into the <use> element's
// shadow tree: the page's stylesheets do not reach the clone, so the sprite carries the class rules below, and the
// clone inherits the page's custom properties from the <use> element, so `var(--token)` still follows the theme.
// A gradient, mask or filter that a drawing names with url(#…) is not cloned; it is styled inside the sprite's own
// document, where no token is defined (an @import of tokens.css is not loaded there either). Every paint server here
// is therefore colourless, and its colour moves to a token class on the shape in the clone:
// - a token-coloured radial gradient fill becomes the same gradient's opacities as an alpha mask over the shape,
//   filled by the class that names the gradient's token (corona, plate vignette, paper vignette);
// - the paper grain filter takes its colour from the shape's fill (SourceGraphic) instead of a flood;
// - a page shadow becomes a blurred, offset copy of the page in the shadow token at the flood's opacity, under the page.
// Chrome then draws seven drawings exactly as inline and the others within a few levels of 255 (masks round to 8 bits;
// the two paper drawings composite page and shadow apart); test/take-part-browser.node-test.ts holds each drawing to
// its measured bound in both themes. Exact paper drawings would need the three paper token values as colour literals
// in the sprite, which invariant 10 forbids (decision 418).
import { scienceArt } from "./coming-art";
import { planned } from "./coming";

/** The class rules the 17 drawings use, copied verbatim from home/v1/art.css and take-part/v2/take-part.css. */
export const spriteRules = [
  ".pp{fill:var(--paper)}", ".pp2{fill:var(--paper-2)}", ".pp3{fill:var(--paper-3)}",
  ".pedge{fill:none;stroke:var(--paper-edge);stroke-width:.6}",
  ".pt{fill:var(--type);font-family:var(--type-font)}", ".pk{fill:var(--ink);font-family:var(--type-font)}", ".pi{fill:none;stroke:var(--ink)}",
  ".nsheet{fill:var(--neg-sheet)}", ".ng{fill:var(--neg-ground)}", ".nout{fill:var(--neg-out)}", ".nd{fill:var(--neg-disc)}",
  ".nr{fill:none;stroke:var(--neg-ring)}", ".np{fill:var(--neg-point)}", ".nps{stroke:var(--neg-point);fill:none}",
  ".nst{fill:var(--neg-corona)}", ".nl{fill:var(--neg-label);font-family:var(--mono)}",
  ".lf{fill:var(--light)}", ".as{fill:none;stroke:var(--action)}",
  ".t0{fill:var(--ter-0)}", ".t1{fill:var(--ter-1)}", ".t2{fill:var(--ter-2)}", ".tsh{fill:var(--ter-sh)}", ".thi{fill:var(--ter-hi)}",
  ".t2s{fill:none;stroke:var(--ter-2)}",
] as const;
/** The rules for the colours that left the paint servers: the gradients' and filters' own tokens. */
export const movedRules = [".pvig{fill:var(--paper-vignette)}", ".grn{fill:var(--grain-ink)}", ".psh{fill:var(--page-shadow-ink)}"] as const;

/** ArtDefs' two blurs (src/home/art.tsx), copied verbatim: they carry no colour. */
export const keptDefs = [
  `<filter id="art-def-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>`,
  `<filter id="art-def-softer" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter>`,
] as const;

// Each mask keeps its gradient's geometry and stop opacities from ArtDefs; the stop colour is the class's token.
const mask = (id: string, geometry: string, stops: [string, string][]) =>
  `<radialGradient id="${id}-alpha" ${geometry}>${stops.map(([offset, opacity]) => `<stop offset="${offset}" stop-opacity="${opacity}"/>`).join("")}</radialGradient>`
  + `<mask id="${id}" maskContentUnits="objectBoundingBox" mask-type="alpha"><rect width="1" height="1" fill="url(#${id}-alpha)"/></mask>`;
export const movedDefs = [
  mask("art-mask-corona", `cx="50%" cy="50%" r="50%"`, [["22%", ".6"], ["100%", "0"]]),
  mask("art-mask-plateVig", `cx="50%" cy="50%" r="70%"`, [["60%", "0"], ["100%", ".9"]]),
  mask("art-mask-paperVig", `cx="48%" cy="44%" r="72%"`, [["58%", "0"], ["100%", ".24"]]),
  // art-def-grain with its feFlood replaced by the shape's own fill.
  `<filter id="art-def-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.05" numOctaves="2" seed="7" stitchTiles="stitch" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .7 -.25" result="grainAlpha"/><feComposite in="SourceGraphic" in2="grainAlpha" operator="in"/></filter>`,
  // art-def-pageShadow's feDropShadow (dy 3, deviation 3.5, same region) without its flood.
  `<filter id="art-def-pageShadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.5"/><feOffset dy="3"/></filter>`,
  // The page itself still draws through a filter of the same region, so its edges rasterise as they did over its shadow.
  `<filter id="art-def-page" x="-20%" y="-20%" width="140%" height="140%"><feOffset/></filter>`,
];

const spriteDefs = new Set([...[...keptDefs, ...movedDefs].join("").matchAll(/ id="([^"]+)"/g)].map(match => match[1]));
const fills: [string, string, string][] = [
  ["art-def-corona", "nst", "art-mask-corona"], ["art-def-plateVig", "nout", "art-mask-plateVig"], ["art-def-paperVig", "pvig", "art-mask-paperVig"],
];

/** One drawing's body as the sprite carries it; throws on a use of a paint server it does not know how to move. */
export function spriteBody(body: string) {
  let out = body;
  for (const [def, token, maskId] of fills) {
    out = out.replace(new RegExp(`<(\\w+)((?: [\\w-]+="[^"]*")*?) fill="url\\(#${def}\\)"`, "g"), (whole, tag: string, attrs: string) => {
      if (/ class="/.test(attrs)) throw new Error(`${def} on a shape that already has a class: ${whole}`);
      return `<${tag}${attrs} class="${token}" mask="url(#${maskId})"`;
    });
  }
  out = out.replace(/<rect((?: [\w-]+="[^"]*")*?) filter="url\(#art-def-grain\)"/g, (whole, attrs: string) => {
    if (/ class="/.test(attrs)) throw new Error(`art-def-grain on a shape that already has a class: ${whole}`);
    return `<rect${attrs} class="grn" filter="url(#art-def-grain)"`;
  });
  out = out.replace(/<rect((?: (?!class=)[\w-]+="[^"]*")*) class="(\w+)" filter="url\(#art-def-pageShadow\)"\/>/g,
    (_, attrs: string, kind: string) => `<rect${attrs} class="psh" opacity=".22" filter="url(#art-def-pageShadow)"/><rect${attrs} class="${kind}" filter="url(#art-def-page)"/>`);
  if (out.split('filter="url(#art-def-pageShadow)"').length !== out.split('class="psh"').length) throw new Error("A page shadow was not moved");
  // Every url(#…) left must name a colourless def of the sprite or an element the drawing defines itself.
  const own = new Set([...out.matchAll(/ id="([^"]+)"/g)].map(match => match[1]));
  for (const [, id] of out.matchAll(/url\(#([^)]+)\)/g)) if (!spriteDefs.has(id) && !own.has(id)) throw new Error(`Unmoved paint server: ${id}`);
  return out;
}

/** The sprite file's bytes: one <style>, the colourless defs, then the 17 symbols in Take part's order. */
export function buildScienceSprite() {
  const symbols = planned.map(project => {
    const art = scienceArt[project.id];
    if (!art) throw new Error(`No drawing for ${project.id}`);
    return `<symbol id="sci-${project.id}" viewBox="${art.viewBox}">${spriteBody(art.body)}</symbol>`;
  });
  return spriteFile(symbols.join(""));
}

export function spriteFile(symbols: string, extraRules: string[] = []) {
  return `<svg xmlns="http://www.w3.org/2000/svg"><style>${[...spriteRules, ...movedRules, ...extraRules].join("")}</style>`
    + `<defs>${[...keptDefs, ...movedDefs].join("")}</defs>${symbols}</svg>\n`;
}
