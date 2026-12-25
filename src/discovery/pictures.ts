import { countryOf } from "../archive/browse";
import { servedPage } from "../archive/scan";
import type { pageKinds } from "../desk/kinds";

// Pages cut before the kinds existed have none; they count and show under "unmarked".
export type PictureKind = typeof pageKinds[number] | "unmarked";
/** One country's servable pages as of last night: how many of each kind, the first of each for the mixed wall, and one page
 *  to stand for each collection. Unit ids only: a page is looked up again before it is shown. */
export type Pictures = { as_of: number; counts: Partial<Record<PictureKind, number>>; pages: Partial<Record<PictureKind, string[]>>; covers: Record<string, string> };
type Row = { id: string; document: string; kind: PictureKind; servable: number };

export const picturesKey = (code: string) => `site/pictures/${code.toLowerCase()}.json`;
/** The whole list of one kind that has a button: 99 screens of 48 at most. */
export const kindKey = (code: string, kind: string) => `site/pictures/${code.toLowerCase()}/${kind}.json`;
export const kindLimit = 99 * 48;
/** The kinds with a button on a country's page, in its order. */
export const buttons = { photograph: "Photographs", drawing: "Drawings and charts", map: "Maps", form_handwritten: "Handwritten forms",
  handwritten_text: "Handwritten pages", teletype: "Telexes" } as const;
export type Button = keyof typeof buttons;
const mixedLimit = 120;
const coverOrder: PictureKind[] = ["photograph", "drawing", "map", "mixed"];

// One page from each collection in turn, so that the largest collection does not fill the first screens.
function inTurn(lists: string[][], limit: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < limit && lists.some(list => i < list.length); i++) for (const list of lists) if (i < list.length) out.push(list[i]);
  return out.slice(0, limit);
}

async function country(db: D1Database, collections: string[], S: number, readSize: number): Promise<{ file: Pictures; lists: Map<Button, string[]> }> {
  const counts: Pictures["counts"] = {}, covers: Pictures["covers"] = {};
  const kinds = new Map<PictureKind, string[][]>();
  for (const collection of collections) {
    const own = new Map<PictureKind, { documents: Set<string>; first: string[]; rest: string[] }>();
    // A unit id starts with its collection's id and a slash, and "0" is the character after the slash. The limit counts
    // every page passed, servable or not, so one read never runs past it.
    for (let after = collection + "/"; ;) {
      const { results } = await db.prepare(`SELECT u.id, u.document, coalesce(u.page_kind, 'unmarked') AS kind,
        u.text_use = 'publish' AND u.scan_small_sha256 IS NOT NULL AND ${servedPage} AS servable
        FROM units u WHERE u.id > ? AND u.id < ? ORDER BY u.id LIMIT ?`).bind(after, collection + "0", readSize).all<Row>();
      for (const { id, document, kind, servable } of results) {
        if (!servable) continue;
        counts[kind] = (counts[kind] ?? 0) + 1;
        let kept = own.get(kind);
        if (!kept) own.set(kind, kept = { documents: new Set(), first: [], rest: [] });
        // No more than the kind's longest file holds: a new document's page takes the place of the last of the rest.
        const limit = kind in buttons ? kindLimit : mixedLimit;
        if (kept.first.length === limit) continue;
        if (!kept.documents.has(document)) {
          kept.documents.add(document);
          if (kept.first.push(id) + kept.rest.length > limit) kept.rest.pop();
        } else if (kept.first.length + kept.rest.length < limit) kept.rest.push(id);
      }
      if (results.length < readSize) break;
      after = results[results.length - 1].id;
    }
    for (const [kind, { first, rest }] of own) kinds.set(kind, [...(kinds.get(kind) ?? []), [...first, ...rest]]);
    const cover = [...coverOrder, ...[...own.keys()].filter(kind => kind !== "blank")].find(kind => own.has(kind));
    if (cover) covers[collection] = own.get(cover)!.first[0];
  }
  const lists = new Map<Button, string[]>();
  for (const kind of Object.keys(buttons) as Button[]) if (kinds.has(kind)) lists.set(kind, inTurn(kinds.get(kind)!, kindLimit));
  return { file: { as_of: S, counts, covers, pages: Object.fromEntries([...kinds].map(([kind, own]) => [kind, inTurn(own, mixedLimit)])) }, lists };
}

/** Writes site/pictures/<code>.json and one list per button for every country with an open or paused collection, the ones the
 *  scan route serves. The lists go first, so a button never counts pages its list does not have yet. */
export async function writePictures(db: D1Database, bucket: R2Bucket, S: number, notes: string[], readSize = 5000): Promise<number> {
  const { results } = await db.prepare(`SELECT id FROM projects WHERE kind = 'collection' AND state IN ('open', 'paused') ORDER BY id`).all<{ id: string }>();
  const countries = new Map<string, string[]>();
  for (const { id } of results) countries.set(countryOf(id), [...(countries.get(countryOf(id)) ?? []), id]);
  const put = (key: string, value: unknown) => bucket.put(key, JSON.stringify(value), { httpMetadata: { contentType: "application/json" } });
  let written = 0;
  for (const [code, collections] of countries) {
    try {
      const { file, lists } = await country(db, collections, S, readSize);
      for (const [kind, list] of lists) await put(kindKey(code, kind), list);
      await put(picturesKey(code), file);
      written += 1 + lists.size;
    } catch { notes.push(`pictures ${code} failed`); }
  }
  return written;
}
