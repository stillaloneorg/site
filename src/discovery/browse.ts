import { currentPublicCopy, type DescriptionRow } from "./fields";
import { caseSlug, conclusionPath, countryName, usStates } from "./places";

type Copy = Pick<DescriptionRow, "event_date" | "region" | "sighting_country" | "conclusion" | "named_case" | "sightings">
  & { document: string; undated: number; dated: string };
type Kind = "hub" | "country" | "state" | "year" | "decade" | "conclusion" | "case";
type Counts = Map<string, number>;
type Page = {
  path: string; kind: Kind; value: string; parent: string | null;
  documents: number; first: number | null; last: number | null; unidentified: number;
  countries: Counts; states: Counts; decades: Counts; conclusions: Counts; places: Counts;
  members: string;
};

function page(path: string, kind: Kind, value: string, parent: string | null = null): Page {
  return { path, kind, value, parent, documents: 0, first: null, last: null, unidentified: 0,
    countries: new Map(), states: new Map(), decades: new Map(), conclusions: new Map(), places: new Map(), members: "" };
}

function increment(counts: Counts, key: string | null) {
  if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
}

function largest(counts: Counts, limit: number) {
  return [...counts].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : a > b ? 1 : 0)).slice(0, limit);
}

function places(item: Page): string[] {
  if (item.kind === "hub" || item.kind === "state" || (item.kind === "country" && item.value !== "us")) return [];
  if (item.kind === "country" || (item.countries.size === 1 && item.countries.has(countryName("US")!))) {
    return largest(item.states, 3).map(([name]) => name);
  }
  return largest(item.countries, 3).map(([name]) => name);
}

type Field = "decade" | "conclusion" | "place";
// The rail's filters on each kind of page, in the rail's order.
const filterFields: Record<Kind, Field[]> = { hub: [], case: [], country: ["decade", "conclusion"], state: ["decade", "conclusion"],
  year: ["conclusion", "place"], decade: ["conclusion", "place"], conclusion: ["decade", "place"] };

function facets(item: Page) {
  const counts = { decade: item.decades, conclusion: item.conclusions, place: item.places };
  return Object.fromEntries(filterFields[item.kind].map(field => [field, Object.fromEntries(largest(counts[field], 12))]));
}

export async function rebuildBrowsePages(db: D1Database, S: number, listBytes = 1_000_000): Promise<number> {
  const existing = await db.prepare("SELECT path, members, lastmod FROM browse_pages")
    .all<{ path: string; members: string; lastmod: number }>();
  const old = new Map(existing.results.map(row => [row.path, row]));
  const pages = new Map<string, Page>();
  const hub = page("/sightings", "hub", "");
  const encoder = new TextEncoder();
  let after: [number, string, string] = [0, "", ""], undetermined = 0;
  // Copies arrive in the cards' order, so each list fills in order and is written 50 ids at a time,
  // in bulk statements of about 1 MB to stay far below the per-invocation query limit.
  const lists = new Map<string, { path: string; filter: string; page: number; documents: string[] }>();
  let pending: [string, string, number, string][] = [], size = 0;
  function write(entry: { path: string; filter: string; page: number; documents: string[] }) {
    const documents = JSON.stringify(entry.documents);
    pending.push([entry.path, entry.filter, entry.page, documents]);
    size += entry.path.length + entry.filter.length + documents.length + 20;
  }
  async function flush(all: boolean) {
    if (!pending.length || (!all && size < listBytes)) return;
    await db.prepare(`INSERT OR REPLACE INTO browse_lists (path, filter, page, snapshot, documents)
      SELECT value ->> 0, value ->> 1, value ->> 2, ?, value ->> 3 FROM json_each(?)`).bind(S, JSON.stringify(pending)).run();
    pending = []; size = 0;
  }
  function list(path: string, filter: string, document: string) {
    let entry = lists.get(path + "?" + filter);
    if (!entry) { entry = { path, filter, page: 1, documents: [] }; lists.set(path + "?" + filter, entry); }
    entry.documents.push(document);
    if (entry.documents.length === 50) { write(entry); entry.page++; entry.documents = []; }
  }

  for (;;) {
    const { results } = await db.prepare(`SELECT c.document, c.event_date, c.region, c.sighting_country,
      c.conclusion, c.named_case, c.sightings, coalesce(c.event_date, '') = '' AS undated, coalesce(c.event_date, '') AS dated
      FROM copies c WHERE ${currentPublicCopy} AND (coalesce(c.event_date, '') = '', coalesce(c.event_date, ''), c.document) > (?, ?, ?)
      ORDER BY undated, dated, c.document LIMIT ?`)
      .bind(S, ...after, 5000).all<Copy>();
    for (const copy of results) {
      const yearText = copy.event_date?.match(/^\d{4}/)?.[0] ?? null;
      const year = yearText === null ? null : Number(yearText);
      const decade = yearText === null ? null : yearText.slice(0, 3) + "0s";
      const code = copy.sighting_country ?? "";
      const name = /^[a-z]{2}$/i.test(code) ? countryName(code) : null;
      const country = name ? code.toLowerCase() : null;
      const stateCode = country === "us" ? copy.region?.match(/^US-([A-Z]{2})$/)?.[1].toLowerCase() : null;
      const state = stateCode && Object.hasOwn(usStates, stateCode) ? stateCode : null;
      const conclusion = conclusionPath(copy.conclusion);
      const members: Page[] = [];
      function include(path: string, kind: Kind, value: string, parent: string | null = null) {
        let item = pages.get(path);
        if (!item) { item = page(path, kind, value, parent); pages.set(path, item); }
        members.push(item);
      }

      if (copy.sightings === "one") {
        if (country) {
          const path = "/sightings/place/" + country;
          include(path, "country", country);
          if (state) include(path + "/" + state, "state", state, path);
        } else undetermined++;
        if (yearText && decade) {
          const path = "/sightings/decade/" + decade;
          include(path, "decade", decade);
          include("/sightings/year/" + yearText, "year", yearText, path);
        }
      }
      if (conclusion) include("/sightings/conclusion/" + conclusion, "conclusion", copy.conclusion!);
      if (copy.named_case) include("/cases/" + caseSlug(copy.named_case), "case", copy.named_case);
      if (!members.length) continue;
      const keys = { decade: copy.sightings === "one" ? decade : null, conclusion: conclusion ? copy.conclusion : null,
        place: state ? "us-" + state : country };
      for (const item of members) {
        list(item.path, "", copy.document);
        for (const field of filterFields[item.kind]) if (keys[field]) list(item.path, field + "=" + keys[field], copy.document);
      }
      members.push(hub);
      await flush(false);

      await Promise.all(members.map(async item => {
        item.documents++;
        if (year !== null) {
          item.first = item.first === null ? year : Math.min(item.first, year);
          item.last = item.last === null ? year : Math.max(item.last, year);
        }
        if (copy.conclusion === "unidentified") item.unidentified++;
        increment(item.countries, name);
        increment(item.states, state ? usStates[state] : null);
        increment(item.decades, keys.decade);
        increment(item.conclusions, keys.conclusion);
        increment(item.places, keys.place);
        const hash = await crypto.subtle.digest("SHA-256", encoder.encode(item.members + "\n" + copy.document));
        item.members = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      }));
    }
    if (results.length < 5000) break;
    const last = results[results.length - 1];
    after = [last.undated, last.dated, last.document];
  }
  for (const entry of lists.values()) if (entry.documents.length) { write(entry); await flush(false); }
  await flush(true);

  if (pages.size) pages.set(hub.path, hub);
  const statements = [db.prepare("DELETE FROM browse_pages"), db.prepare("DELETE FROM browse_lists WHERE snapshot <> ?").bind(S)];
  for (const item of pages.values()) {
    const parent = item.parent ? pages.get(item.parent) : null;
    const indexable = item.kind === "hub" || item.kind === "case"
      || (item.documents >= 3 && item.documents !== parent?.documents) ? 1 : 0;
    const header = { documents: item.documents, first: item.first, last: item.last,
      unidentified: item.unidentified, places: places(item), facets: facets(item),
      ...(item.kind === "hub" ? { undetermined } : {}) };
    const previous = old.get(item.path);
    const lastmod = previous?.members === item.members ? previous.lastmod : S;
    statements.push(db.prepare(`INSERT INTO browse_pages
      (path, kind, value, parent, documents, indexable, header, members, lastmod, snapshot)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(item.path, item.kind, item.value, item.parent, item.documents, indexable,
        JSON.stringify(header), item.members, lastmod, S));
  }
  const swapped = await db.batch(statements);
  if (swapped.some(result => !result.success)) throw new Error("browse_pages swap failed");
  return pages.size;
}
