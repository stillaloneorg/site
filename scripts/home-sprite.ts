// node scripts/home-sprite.ts. Use a new versioned path when a drawing changes.
// The ticket, card and door drawings share one symbol per original in art.tsx.
// The solar comparison in nav-home.html uses the same frame on both sides.
import { readFileSync, writeFileSync } from "node:fs";
import { createViteServer } from "vitest/node";

const vite = await createViteServer({ configFile: false, logLevel: "error", appType: "custom",
  server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
try {
  const { homePictures, ArtDefs } = await vite.ssrLoadModule("/src/home/art.tsx");
  const { keptDefs, movedDefs, movedRules, spriteBody } = await vite.ssrLoadModule("/src/home/science-sprite.ts");
  const mockup = readFileSync("docs/mockups/nav-home.html", "utf8");
  const [, frame, checks] = mockup.match(/<g class="sci-base">([\s\S]*?)<\/g>([\s\S]*?)<\/svg>/)!;
  const pictures = [...homePictures(), { id: "frame", viewBox: "0 0 600 450", body: frame },
    { id: "checks", viewBox: "0 0 600 450", body: checks }];
  const rough = ArtDefs().toString().match(/<filter id="art-def-rough"[^>]*>.*?<\/filter>/)[0];
  const styles = readFileSync("public/assets/home/v1/art.css", "utf8").split(".art-defs")[0];
  const symbols = pictures.map(({ id, viewBox, body }) =>
    `<symbol id="${id}" viewBox="${viewBox}">${body.replace(/__art(\d+)__/g, `${id}-detail-$1`)}</symbol>`).join("");
  const sprite = `<svg xmlns="http://www.w3.org/2000/svg"><style>${styles}${movedRules.join("")}</style>`
    + `<defs>${[...keptDefs, ...movedDefs].join("")}</defs>${spriteBody(rough + symbols)}</svg>\n`;
  if (process.argv.includes("--stdout")) process.stdout.write(sprite);
  else writeFileSync("public/assets/home/v5/pictures.svg", sprite);
} finally { await vite.close(); }
