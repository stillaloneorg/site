import type { Context } from "hono";
import type { AccountEnv } from "../accounts/session";
import { notFoundHandler } from "../pages/routes";
import { validIndexNowKey } from "./indexnow";
import { catalogueCsv } from "./csv";

const headers = (type: string) => ({ "Content-Type": type + "; charset=utf-8", "Cache-Control": "public, max-age=3600" });
export function exportIsFresh(object: Pick<R2Object, "uploaded">): boolean {
  return object.uploaded.getTime() >= Date.now() - 48 * 3600 * 1000;
}
async function serve(c: Context<AccountEnv>, key: string, type: string) {
  const object = await c.env.EXPORTS.get(key);
  if (!object || !exportIsFresh(object)) return notFoundHandler(c);
  return new Response(object.body, { headers: headers(type) });
}
export function sitemap(c: Context<AccountEnv>) {
  if (c.env.ENVIRONMENT !== "production") return notFoundHandler(c);
  const name = c.req.path.slice(1);
  if (!/^sitemap(?:-(?:pages|documents-[1-9][0-9]*))?\.xml$/.test(name)) return notFoundHandler(c);
  return serve(c, "site/" + name, "application/xml");
}
export function llms(c: Context<AccountEnv>) { return serve(c, "site/llms.txt", "text/plain"); }
export async function collectionCsv(c: Context<AccountEnv>) {
  const file = c.req.param("file") ?? "";
  if (!/^[a-z0-9-]+\.csv$/.test(file)) return notFoundHandler(c);
  const collection = await c.env.DB.prepare("SELECT id FROM projects WHERE id = ? AND kind = 'collection' AND state IN ('open', 'paused')")
    .bind(file.slice(0, -4)).first();
  if (!collection) return notFoundHandler(c);
  return serve(c, "site/data/" + file, "text/csv");
}
export function catalogueDownload() { return new Response(catalogueCsv(), { headers: headers("text/csv") }); }
export function indexNowKey(c: Context<AccountEnv>) {
  const key = (c.req.param("key") ?? "").slice(0, -4);
  if (c.env.ENVIRONMENT !== "production" || !validIndexNowKey(key) || key !== c.env.INDEXNOW_KEY) return notFoundHandler(c);
  return new Response(key, { headers: headers("text/plain") });
}
