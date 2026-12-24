import { countryOf } from "../archive/browse";
import { servedPage } from "../archive/scan";
import type { pageKinds } from "../desk/kinds";

// Pages cut before the kinds existed have none; they count and show under "unmarked".
export type PictureKind = typeof pageKinds[number] | "unmarked";
/** One country's servable pages as of last night: how many of each kind, and up to 240 of each as [unit id, small copy's digest]. */
export type Pictures = { as_of: number; counts: Partial<Record<PictureKind, number>>; pages: Partial<Record<PictureKind, [string, string][]>> };
type Row = { id: string; document: string; kind: PictureKind; small: string | null };

export const picturesKey = (code: string) => `site/pictures/${code.toLowerCase()}.json`;
const perKind = 240;

async function country(db: D1Database, collections: string[], S: number, readSize: number): Promise<Pictures> {
  const kinds = new Map<PictureKind, { n: number; documents: Set<string>; first: [string, string][]; rest: [string, string][] }>();
  for (const collection of collections) {
    // A unit id starts with its collection's id and a slash, and "0" is the character after the slash. The limit counts
    // every page passed, servable or not, so one read never runs past it.
    for (let after = collection + "/"; ;) {
      const { results } = await db.prepare(`SELECT u.id, u.document, coalesce(u.page_kind, 'unmarked') AS kind,
        CASE WHEN u.text_use = 'publish' AND ${servedPage} THEN u.scan_small_sha256 END AS small
        FROM units u WHERE u.id > ? AND u.id < ? ORDER BY u.id LIMIT ?`).bind(after, collection + "0", readSize).all<Row>();
      for (const { id, document, kind, small } of results) {
        if (!small) continue;
        let kept = kinds.get(kind);
        if (!kept) kinds.set(kind, kept = { n: 0, documents: new Set(), first: [], rest: [] });
        kept.n++;
        if (kept.first.length === perKind) continue;
        const list = kept.documents.has(document) ? kept.rest : kept.first;
        kept.documents.add(document);
        if (list.length < perKind) list.push([id, small]);
      }
      if (results.length < readSize) break;
      after = results[results.length - 1].id;
    }
  }
  return { as_of: S, counts: Object.fromEntries([...kinds].map(([kind, { n }]) => [kind, n])),
    pages: Object.fromEntries([...kinds].map(([kind, { first, rest }]) => [kind, [...first, ...rest].slice(0, perKind)])) };
}

/** Writes site/pictures/<code>.json for every country with an open or paused collection, the ones the scan route serves. */
export async function writePictures(db: D1Database, bucket: R2Bucket, S: number, notes: string[], readSize = 5000): Promise<number> {
  const { results } = await db.prepare(`SELECT id FROM projects WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id`).all<{ id: string }>();
  const countries = new Map<string, string[]>();
  for (const { id } of results) countries.set(countryOf(id), [...(countries.get(countryOf(id)) ?? []), id]);
  let written = 0;
  for (const [code, collections] of countries) {
    try {
      await bucket.put(picturesKey(code), JSON.stringify(await country(db, collections, S, readSize)), { httpMetadata: { contentType: "application/json" } });
      written++;
    } catch { notes.push(`pictures ${code} failed`); }
  }
  return written;
}
