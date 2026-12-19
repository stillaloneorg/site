// Reuse the same card and tile symbols, local ids and token-free filters as the inline art and science sprite.
import { illustrations } from "../archive/art";
import { Art, ArtDefs, ArtSymbols, coverIds } from "./art";
import { spriteBody, spriteFile } from "./science-sprite";

function collectionSprite(placement: "card" | "tile", extra: string[] = [], rules: string[] = []) {
  const rough = String(ArtDefs()).match(/<filter id="art-def-rough".*?<\/filter>/)![0];
  const symbols = String(ArtSymbols({ ids: coverIds, placements: [placement] })).match(/<symbol .*?<\/symbol>/g)!;
  if (symbols.length !== coverIds.length) throw new Error("Missing collection cover");
  // Keep similar country and collection drawings close enough for gzip to share their paths.
  symbols.push(...extra);
  if (placement === "tile") symbols.sort((a, b) => a.length - b.length);
  return spriteFile(spriteBody(rough + symbols.join("")), [
    ".ps1{fill:none;stroke:var(--stamp)}", ".ps1f{fill:var(--stamp);font-family:var(--type-font)}",
    ".ps2{fill:none;stroke:var(--stamp2)}", ".ps2f{fill:var(--stamp2);font-family:var(--type-font)}",
    ".rdb{fill:var(--redaction-bg)}", ".rdt{fill:var(--redaction-ink);font-family:var(--mono)}",
    ...rules,
  ]);
}

export function buildCoverSprite() {
  return collectionSprite("card");
}

export function buildArchiveSprite() {
  const symbol = (id: string, svg: string) =>
    svg.replace("<svg ", `<symbol id="${id}" `).replace(/<\/svg>$/, "</symbol>");
  const countries = Object.entries(illustrations).map(([key, svg]) => symbol("ca-" + key, svg));
  const fallback = symbol("art-tile-fallback", String(Art({ id: "", placement: "tile" })).replace(' class="art"', ""));
  return collectionSprite("tile", [...countries, fallback], [
    ".ci{fill:none;stroke:var(--text-2)}", ".cif{fill:var(--text-2)}", ".cw{fill:var(--hair)}",
    ".cb{fill:var(--pic-bg)}", ".cm-t{fill:var(--text-2);font-family:var(--mono)}",
  ]);
}
