// Run from the repository root. Raise coverSprite's version before changing a shipped drawing.
import { writeFileSync } from "node:fs";
import { createServer } from "vite";

// Load the same TSX components as the Worker, without listening on a port.
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { coverSprite } = await vite.ssrLoadModule("/src/home/art.tsx");
  const { buildCoverSprite } = await vite.ssrLoadModule("/src/home/cover-sprite.ts");
  const bytes = buildCoverSprite();
  writeFileSync(new URL(`../public${coverSprite}`, import.meta.url), bytes);
  console.log(`${coverSprite}: ${Buffer.byteLength(bytes)} bytes`);
} finally {
  await vite.close();
}
