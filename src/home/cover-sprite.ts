// Reuse the same card symbols, local ids and token-free filters as the inline art and science sprite.
import { ArtDefs, ArtSymbols, coverIds } from "./art";
import { spriteBody, spriteFile } from "./science-sprite";

export function buildCoverSprite() {
  const rough = String(ArtDefs()).match(/<filter id="art-def-rough".*?<\/filter>/)![0];
  const cards = String(ArtSymbols({ ids: coverIds, placements: ["card"] })).match(/<symbol .*?<\/symbol>/g)!;
  if (cards.length !== coverIds.length) throw new Error("Missing collection cover");
  return spriteFile(spriteBody(rough + cards.join("")), [
    ".ps1{fill:none;stroke:var(--stamp)}", ".ps1f{fill:var(--stamp);font-family:var(--type-font)}",
    ".ps2{fill:none;stroke:var(--stamp2)}", ".ps2f{fill:var(--stamp2);font-family:var(--type-font)}",
    ".rdb{fill:var(--redaction-bg)}", ".rdt{fill:var(--redaction-ink);font-family:var(--mono)}",
  ]);
}
