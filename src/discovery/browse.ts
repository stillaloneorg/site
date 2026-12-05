import { currentPublicCopy, type DescriptionRow } from "./fields";
import { caseSlug, conclusionPath, countryName, usStates } from "./places";

type Copy = Pick<DescriptionRow, "event_date" | "region" | "sighting_country" | "conclusion" | "named_case" | "sightings"> & { document: string };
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

function facets(item: Page) {
  const decade = Object.fromEntries(largest(item.decades, 12));
  const conclusion = Object.fromEntries(largest(item.conclusions, 12));
  const place = Object.fromEntries(largest(item.places, 12));
  switch (item.kind) {
    case "country": case "state": return { decade, conclusion };
    case "year": case "decade": return { conclusion, place };
    case "conclusion": return { decade, place };
    default: return {};
  }
}

export async function rebuildBrowsePages(db: D1Database, S: number): Promise<number> {
  const existing = await db.prepare("SELECT path, members, lastmod FROM browse_pages")
    .all<{ path: string; members: string; lastmod: number }>();
  const old = new Map(existing.results.map(row => [row.path, row]));
  const pages = new Map<string, Page>();
  const hub = page("/sightings", "hub", "");
  const encoder = new TextEncoder();
  let after = "", undetermined = 0;

  for (;;) {
    const { results } = await db.prepare(`SELECT c.document, c.event_date, c.region, c.sighting_country,
      c.conclusion, c.named_case, c.sightings FROM copies c
      WHERE ${currentPublicCopy} AND c.document > ? ORDER BY c.document LIMIT ?`)
      .bind(S, after, 5000).all<Copy>();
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
      members.push(hub);

      await Promise.all(members.map(async item => {
        item.documents++;
        if (year !== null) {
          item.first = item.first === null ? year : Math.min(item.first, year);
          item.last = item.last === null ? year : Math.max(item.last, year);
        }
        if (copy.conclusion === "unidentified") item.unidentified++;
        increment(item.countries, name);
        increment(item.states, state ? usStates[state] : null);
        increment(item.decades, copy.sightings === "one" ? decade : null);
        increment(item.conclusions, conclusion ? copy.conclusion : null);
        increment(item.places, state ? "us-" + state : country);
        const hash = await crypto.subtle.digest("SHA-256", encoder.encode(item.members + "\n" + copy.document));
        item.members = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      }));
    }
    if (results.length < 5000) break;
    after = results[results.length - 1].document;
  }

  if (pages.size) pages.set(hub.path, hub);
  const statements = [db.prepare("DELETE FROM browse_pages")];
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
