import { rebuildBrowsePages } from "./browse";

export async function runDiscovery(env: { DB: D1Database }, S: number): Promise<number> {
  const failures: string[] = [];
  let changed = 0;
  try {
    changed += await rebuildBrowsePages(env.DB, S);
    // Later dependent steps follow the successful browse_pages swap here:
    // CSVs, sitemap shards and index, llms.txt, then IndexNow.
  } catch (error) {
    failures.push("browse_pages: " + (error instanceof Error ? error.message : "rebuild failed"));
  }
  if (failures.length) throw new Error(failures.join("; "));
  return changed;
}
