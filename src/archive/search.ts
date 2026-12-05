import { readDescription, type Description } from "./descriptions";
import { parseEnglish, parseOriginal } from "./text";

export type CopyRow = Omit<Description, "tags"> & {
  tags: string | null; document: string; collection: string; country: string; language: string;
  english: number; commit: string; finished_at: number; excerpt: string | null; contributors: number | null;
};
export type Hit = { rowid: number; document: string; line: string; lang: string; s: string };

export function searchWords(words: string): string {
  return words.split(/\s+/u).filter(word => [...word].length >= 2 && /[\p{L}\p{N}]/u.test(word))
    .slice(0, 8).map(word => '"' + word.replaceAll('"', '""') + '"').join(" AND ");
}

// Filters and rights apply within the newest 20,000 matching passages (a rowid floor), so a word found everywhere
// with a filter that matches nothing reads about 60,000 rows at 128,733 pages, not millions (docs/archive-pages-cost.md).
export const searchWindow = 20_000;

export async function searchArchive(db: D1Database, url: URL) {
  const expression = searchWords(url.searchParams.get("q") ?? "");
  let hits: Hit[] = [], failed = false, full = false;
  const metadata = new Map<string, CopyRow>();
  if (expression) {
    const filters: string[] = [], bindings: (string | number)[] = [expression];
    const next = () => "?" + (bindings.length + 1);
    for (const field of ["country", "collection", "language"] as const) {
      const value = url.searchParams.get(field);
      if (value) { filters.push(`c.${field} = ${next()}`); bindings.push(value); }
    }
    if (url.searchParams.get("english") === "1") filters.push("c.english = 1");
    for (const [parameter, comparison] of [["from", ">="], ["to", "<="]] as const) {
      const year = url.searchParams.get(parameter);
      if (year && /^\d{4}$/.test(year)) {
        filters.push(`substr(c.date, 1, 4) ${comparison} ${next()}`); bindings.push(year);
      }
    }
    try {
      const result = await db.prepare(`SELECT p.rowid, p.document, p.line, p.lang,
        snippet(passages, 0, char(57344), char(57345), '…', 12) AS s
        FROM passages p JOIN copies c ON c.document = p.document AND c.revision = 1 AND c.state = 'ready'
        WHERE passages MATCH ?1 AND p.rowid >= coalesce((SELECT min(rowid) FROM (SELECT rowid FROM passages WHERE passages MATCH ?1
          ORDER BY rowid DESC LIMIT ${searchWindow})), 0)
        AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = p.document AND h.text_use = 'held')
        AND EXISTS (SELECT 1 FROM projects p WHERE p.id = c.collection AND p.kind = 'collection' AND p.state IN ('open', 'paused'))
        ${filters.length ? "AND " + filters.join(" AND ") : ""} ORDER BY p.rowid DESC LIMIT 2000`)
        .bind(...bindings).all<Hit>();
      hits = result.results;
      // Under 2,000 hits the filters may have left out older matches, so say when the window was full.
      if (hits.length < 2000) full = (await db.prepare(`SELECT count(*) AS n FROM (SELECT rowid FROM passages
        WHERE passages MATCH ?1 ORDER BY rowid DESC LIMIT ${searchWindow})`).bind(expression).first<number>("n")) === searchWindow;
      if (hits.length) {
        const rows = await db.prepare(`SELECT * FROM copies WHERE revision = 1 AND state = 'ready'
          AND document IN (SELECT value FROM json_each(?))`)
          .bind(JSON.stringify([...new Set(hits.map(hit => hit.document))])).all<CopyRow>();
        for (const row of rows.results) metadata.set(row.document, row);
      }
    } catch { hits = []; failed = true; full = false; }
  }
  const documents = [...new Set(hits.map(hit => hit.document))];
  const requested = Number(url.searchParams.get("page") ?? 1);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const shown = documents.slice((page - 1) * 10, page * 10);
  const facets = { country: new Map<string, number>(), collection: new Map<string, number>(), language: new Map<string, number>(), year: new Map<string, number>() };
  for (const document of documents) {
    const row = metadata.get(document);
    if (!row) continue;
    for (const field of ["country", "collection", "language"] as const) {
      if (row[field]) facets[field].set(row[field], (facets[field].get(row[field]) ?? 0) + 1);
    }
  }
  for (const hit of hits) {
    const row = metadata.get(hit.document);
    if (!row) continue;
    const date = readDescription(row).date;
    if (date) facets.year.set(date.slice(0, 4), (facets.year.get(date.slice(0, 4)) ?? 0) + 1);
  }
  return { hits, documents, shown, page, facets, metadata, failed, full };
}

export async function searchCoverage(db: D1Database): Promise<string[]> {
  try {
    // An E6 waits while its copy is being made or until the claim reaches it (ids above the highest in copies);
    // both reads use an index, so they stay small however many documents are published.
    const row = await db.prepare(`WITH waiting AS (SELECT min(id) AS id FROM (
        SELECT min(event) AS id FROM copies INDEXED BY copies_claim WHERE state = 'copying'
        UNION ALL SELECT min(id) FROM events INDEXED BY events_kind_id WHERE kind = 'finished'
          AND id > coalesce((SELECT max(event) FROM copies), 0) AND idem_key LIKE 'publication:%:1'))
      SELECT (SELECT outcome FROM job_runs WHERE job = 'copies') AS outcome,
        (SELECT at FROM events INDEXED BY events_kind_id WHERE kind = 'finished' AND idem_key LIKE 'publication:%:1'
          AND id < coalesce((SELECT id FROM waiting), 9223372036854775807) ORDER BY id DESC LIMIT 1) AS through,
        (SELECT id FROM waiting) AS waiting`)
      .first<{ outcome: string | null; through: number | null; waiting: number | null }>();
    if (!row) return ["— Search coverage unavailable."];
    if (row.outcome === "failed") return ["— Search update failed."];
    const lines = row.through === null ? ["Waiting for the first search update."]
      : ["Search covers changes up to " + new Date(row.through * 1000).toISOString().slice(0, 10) + "."];
    if (row.waiting !== null) lines.push("Search is being updated.");
    return lines;
  } catch { return ["— Search coverage unavailable."]; }
}

export async function searchPairs(bucket: R2Bucket, document: string, hits: Hit[]) {
  const pairs = new Map<number, { original: string; english: string }>();
  try {
    const object = await bucket.get(`published/${document}/r1.json`);
    if (!object) throw new Error();
    const copy = await object.json<{ document: string; revision: number; files: Record<string, string> }>();
    if (copy.document !== document || copy.revision !== 1) throw new Error();
    const number = document.split("/").at(-1)!;
    const original = parseOriginal(copy.files[number + ".md"]);
    const english = parseEnglish(copy.files[number + ".en.md"] ?? "");
    for (const hit of hits) {
      const address = /^(p\d+)[/-]l(\d+)(?:-l(\d+))?$/.exec(hit.line);
      if (!address) continue;
      const [, page, first, last] = address;
      const start = Number(first), end = Number(last ?? first);
      pairs.set(hit.rowid, {
        original: (original.find(p => p.page === page)?.lines ?? [])
          .filter(line => line.n >= start && line.n <= end).map(line => line.text).join("\n"),
        english: (english.find(p => p.page === page)?.blocks ?? [])
          .filter(block => block.first <= end && block.last >= start).map(block => block.text).join("\n"),
      });
    }
    return pairs;
  } catch { return null; }
}
