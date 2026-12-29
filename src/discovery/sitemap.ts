import { path } from "../archive/collection";
import benchmark from "../benchmark/data.json";
import { catalogue } from "../archive/catalogue";
import { casePath } from "../cases/path";
import { countriesPath, countryPath, heldIn } from "./countries";
import { currentPublicCopy } from "./fields";
import { siteOrigin } from "./site";

export const sitemapShardSize = 50_000;
export type Address = { address: string; lastmod: string };
const declaration = '<?xml version="1.0" encoding="UTF-8"?>';
const namespace = ' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
export const xml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
export const day = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
export const urlEntry = (row: Address) => `<url><loc>${xml(row.address)}</loc>${row.lastmod ? `<lastmod>${row.lastmod}</lastmod>` : ""}</url>`;
export const urlset = (rows: Address[]) => declaration + "<urlset" + namespace + ">" + rows.map(urlEntry).join("") + "</urlset>";

export async function pageAddresses(db: D1Database, S: number, environment: string): Promise<Address[]> {
  const origin = siteOrigin(environment);
  const pages = new Map<string, string>(["/", "/archive", "/take-part", "/progress", "/benchmark", "/docs", "/about", "/roadmap", "/terms", "/support", "/removal-requests", casePath].map(p => [p, ""]));
  pages.set("/benchmark", benchmark.written);
  for (const page of [countriesPath, ...heldIn.map(([code]) => countryPath(code))]) pages.set(page, catalogue.meta.made);
  // A collection changes when its record does or a document in it is published, not when an agent reads a page.
  const collections = await db.prepare(`SELECT p.id, max(p.changed_at, coalesce((SELECT max(c.finished_at) FROM copies c
    WHERE c.collection = p.id AND ${currentPublicCopy}), 0)) AS changed FROM projects p
    WHERE p.kind = 'collection' AND p.state IN ('open', 'paused') ORDER BY p.id`).bind(S).all<{ id: string; changed: number }>();
  for (const row of collections.results) pages.set(path(row.id), day(Math.min(row.changed, S)));
  const latest = Math.max(0, ...collections.results.map(row => Math.min(row.changed, S)));
  if (latest) pages.set("/archive", day(latest));
  // From the documents, never from `files`: comparing each of 20,942 files with each public copy read 15 million rows
  // and overloaded D1 on 29 December 2026. A document's id is its file's id and its number.
  const files = await db.prepare(`SELECT DISTINCT substr(c.document, 1, length(rtrim(c.document, '0123456789')) - 2) AS id
    FROM copies c WHERE ${currentPublicCopy} ORDER BY id`)
    .bind(S).all<{ id: string }>();
  for (const row of files.results) pages.set(path(row.id), "");
  const browse = await db.prepare("SELECT path, lastmod FROM browse_pages WHERE indexable = ? AND path <> ? ORDER BY path")
    .bind(1, "/sightings").all<{ path: string; lastmod: number }>();
  for (const row of browse.results) pages.set(row.path, day(row.lastmod));
  return [...pages].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([p, lastmod]) => ({ address: origin + p, lastmod }));
}

export async function* documentAddresses(db: D1Database, S: number, environment: string): AsyncGenerator<Address> {
  let after = "";
  for (;;) {
    const { results } = await db.prepare(`SELECT c.document, c.finished_at FROM copies c
      WHERE ${currentPublicCopy} AND c.document > ? ORDER BY c.document LIMIT ?`)
      .bind(S, after, 5000).all<{ document: string; finished_at: number }>();
    for (const row of results) yield { address: siteOrigin(environment) + path(row.document), lastmod: day(row.finished_at) };
    if (results.length < 5000) break;
    after = results[results.length - 1].document;
  }
}

export async function writeSitemap(db: D1Database, bucket: R2Bucket, S: number, environment: string,
  notes: string[], shardSize = sitemapShardSize) {
  if (environment !== "production") return { written: 0, indexWritten: false };
  if (!Number.isInteger(shardSize) || shardSize < 1 || shardSize > sitemapShardSize) throw new Error("invalid sitemap shard size");
  const keys: string[] = [], changed = new Map<string, string>();
  let written = 0, count = 0;
  async function shard(key: string, rows: Address[]) {
    try { await bucket.put(key, urlset(rows)); written++; keys.push(key); changed.set(key, rows.reduce((last, row) => row.lastmod > last ? row.lastmod : last, "")); }
    catch {
      notes.push(`${key.slice(5)} failed`);
      try { if (await bucket.head(key)) keys.push(key); }
      catch { notes.push(`${key.slice(5)} lookup failed`); }
    }
  }
  await shard("site/sitemap-pages.xml", await pageAddresses(db, S, environment));
  let rows: Address[] = [];
  for await (const row of documentAddresses(db, S, environment)) {
    rows.push(row);
    if (rows.length === shardSize) { await shard(`site/sitemap-documents-${++count}.xml`, rows); rows = []; }
  }
  if (rows.length) await shard(`site/sitemap-documents-${++count}.xml`, rows);
  await bucket.put("site/sitemap.xml", declaration + "<sitemapindex" + namespace + ">"
    + keys.map(key => `<sitemap><loc>${xml(siteOrigin(environment) + "/" + key.slice(5))}</loc>${changed.get(key) ? `<lastmod>${changed.get(key)}</lastmod>` : ""}</sitemap>`).join("") + "</sitemapindex>");
  written++;
  try {
    let cursor: string | undefined;
    do {
      const listed = await bucket.list({ prefix: "site/sitemap-documents-", cursor });
      for (const object of listed.objects) {
        const number = object.key.match(/^site\/sitemap-documents-([1-9][0-9]*)\.xml$/)?.[1];
        if (number && Number(number) > count) await bucket.delete(object.key);
      }
      cursor = listed.truncated ? listed.cursor : undefined;
    } while (cursor);
  } catch { notes.push("sitemap cleanup failed"); }
  return { written, indexWritten: true };
}
