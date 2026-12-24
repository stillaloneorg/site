import { rebuildBrowsePages } from "./browse";
import { writeCsvs } from "./csv";
import { indexNowDifference, postIndexNow, validIndexNowKey, type DiscoveryFetch } from "./indexnow";
import { writeLlms } from "./llms";
import { writePictures } from "./pictures";
import { writeSitemap } from "./sitemap";

type DiscoveryEnv = { DB: D1Database; EXPORTS: R2Bucket; ENVIRONMENT: string; INDEXNOW_KEY: string };
export type DiscoveryOptions = { fetch?: DiscoveryFetch; shardSize?: number; batchSize?: number; putSize?: number; partSize?: number };

export async function runDiscovery(env: DiscoveryEnv, S: number, options: DiscoveryOptions = {}): Promise<number> {
  const notes: string[] = [];
  let changed = 0, browseReady = false, indexWritten = false;
  let difference: string[] | null = null, csvKeys = new Set<string>();
  try { changed += await rebuildBrowsePages(env.DB, S); browseReady = true; }
  catch (error) { notes.push("browse_pages: " + (error instanceof Error ? error.message : "rebuild failed")); }
  const ping = browseReady && env.ENVIRONMENT === "production" && validIndexNowKey(env.INDEXNOW_KEY);
  if (ping) {
    try { difference = await indexNowDifference(env.DB, env.EXPORTS, S, env.ENVIRONMENT); }
    catch { notes.push("indexnow diff failed"); }
  }
  try {
    const csv = await writeCsvs(env.DB, env.EXPORTS, S, env.ENVIRONMENT, notes, options);
    changed += csv.written; csvKeys = csv.keys;
  } catch { notes.push("csv step failed"); }
  try { changed += await writePictures(env.DB, env.EXPORTS, S, notes); }
  catch { notes.push("pictures failed"); }
  if (browseReady) {
    try {
      const sitemap = await writeSitemap(env.DB, env.EXPORTS, S, env.ENVIRONMENT, notes, options.shardSize);
      changed += sitemap.written; indexWritten = sitemap.indexWritten;
    } catch { notes.push("sitemap failed"); }
    try { changed += await writeLlms(env.DB, env.EXPORTS, S, env.ENVIRONMENT, csvKeys); }
    catch { notes.push("llms.txt failed"); }
    if (ping && indexWritten && difference !== null) {
      try { await postIndexNow(difference, env.ENVIRONMENT, env.INDEXNOW_KEY, notes, options.fetch, options.batchSize); }
      catch { notes.push("indexnow failed"); }
    }
  }
  if (notes.length) throw new Error(notes.join("; "));
  return changed;
}
