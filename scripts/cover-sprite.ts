// Pass --archive for Browse tiles. Raise the target sprite's version before changing a shipped drawing.
import { writeFileSync } from "node:fs";
import { createServer } from "vite";

// Load the same TSX components as the Worker, without listening on a port.
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true } });
try {
  const { coverSprite, tileSprite } = await vite.ssrLoadModule("/src/home/art.tsx");
  const { buildCoverSprite, buildArchiveSprite } = await vite.ssrLoadModule("/src/home/cover-sprite.ts");
  const archive = process.argv.includes("--archive");
  const path = archive ? tileSprite : coverSprite;
  const bytes = archive ? buildArchiveSprite() : buildCoverSprite();
  writeFileSync(new URL(`../public${path}`, import.meta.url), bytes);
  console.log(`${path}: ${Buffer.byteLength(bytes)} bytes`);
} finally {
  await vite.close();
}
