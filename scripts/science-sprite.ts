// Writes Take part's science sprite from the drawings (src/home/science-sprite.ts): `node scripts/science-sprite.ts`.
// A drawing or rule change needs a new versioned path (CLAUDE.md): raise the version in `scienceSprite`
// (src/home/coming.ts) before writing, and keep the old file for cached pages.
import { writeFileSync } from "node:fs";
import { registerHooks } from "node:module";

const home = new URL("../src/home/", import.meta.url).href;
// src/home imports its neighbours without an extension, as the Worker's bundler resolves them.
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(home) && /^\.\/[\w-]+$/.test(specifier)) specifier += ".ts";
    return next(specifier, context);
  },
});
const { buildScienceSprite } = await import("../src/home/science-sprite.ts");
const { scienceSprite } = await import("../src/home/coming.ts");

const bytes = buildScienceSprite();
writeFileSync(new URL(`../public${scienceSprite}`, import.meta.url), bytes);
console.log(`${scienceSprite}: ${Buffer.byteLength(bytes)} bytes`);
