import { hash } from "../accounts/session";
import { actor, askFailure, eventColumns, live } from "./leases";
import { settledDocument } from "./settle";

export type Block = { id: string; page: string; lines: [number, number]; text: string; sha256: string; marks: number };
type Pin = Omit<Block, "text">;
type Previous = { round: string; passages: { id: string; sha256: string }[] };
export type Translation = { id: string; text: string; question?: string };
type Source = { document: string; pages: { page: string; revision: number; settled_at: number }[]; passages: Block[] };
export type EnglishChoice = {
  round: string; collection: string; document: string; slot: "a" | "b" | "arbiter";
  passages: string | null; pages: string | null; source: string | null; opened_at: number;
  translation_a: number | null; translation_b: number | null;
};
export type EnglishPin = { passages: string; pages: string; source: string };

export function markCount(text: string) {
  let depth = 0, count = 0;
  for (const char of text) {
    if (char === "\n" || char === "\r") depth = 0;
    else if (char === "[") {
      if (depth === 0) count++;
      depth++;
    } else if (char === "]" && depth) depth--;
  }
  return count;
}

export async function blocks(pages: { page: string; text: string }[]): Promise<Block[]> {
  const result: Block[] = [];
  for (const { page, text } of pages) {
    const lines = text.split("\n");
    for (let start = 0; start < lines.length;) {
      if (!lines[start].trim()) { start++; continue; }
      let end = start + 1;
      while (end < lines.length && end - start < 4 && lines[end].trim()) end++;
      const text = lines.slice(start, end).join("\n");
      result.push({ id: page + "/l" + (start + 1), page, lines: [start + 1, end], text,
        sha256: await hash(text), marks: markCount(text) });
      start = end;
    }
  }
  return result;
}

export function dueBlocks(previous: Previous[], current: Block[]) {
  const due: Block[] = [], carried: { block: Block; round: string }[] = [];
  for (const block of current) {
    let match: Previous | undefined;
    for (let n = previous.length - 1; n >= 0; n--) {
      if (previous[n].passages.some(p => p.id === block.id && p.sha256 === block.sha256)) { match = previous[n]; break; }
    }
    if (match) carried.push({ block, round: match.round });
    else due.push(block);
  }
  return { due, carried };
}

export async function readTranslation(db: D1Database, scans: R2Bucket, event: number): Promise<Translation[] | null> {
  const row = await db.prepare(`SELECT s.detail ->> '$.texts' AS object, s.detail -> '$.passages' AS passages
    FROM events w JOIN events s ON s.kind = 'lease' AND s.action = 'submitted'
      AND s.idem_key = substr(w.idem_key, length('attempt:') + 1) || ':ended'
    WHERE w.id = ? AND w.kind = 'work' AND w.action IN ('translation', 'arbitration')
      AND w.idem_key LIKE 'attempt:%'`).bind(event).first<{ object: string; passages: string }>();
  if (!row?.object) return null;
  try {
    const body = await scans.get(row.object), entries: unknown = await body?.json();
    const hashes: unknown = JSON.parse(row.passages);
    if (!hashes || typeof hashes !== "object" || Array.isArray(hashes) || !Array.isArray(entries)
      || entries.length !== Object.keys(hashes).length) return null;
    const seen = new Set<string>();
    for (const entry of entries) {
      if (typeof entry?.id !== "string" || typeof entry.text !== "string"
        || (entry.question !== undefined && typeof entry.question !== "string")
        || seen.has(entry.id) || !Object.hasOwn(hashes, entry.id)
        || (hashes as Record<string, unknown>)[entry.id] !== await hash(JSON.stringify([entry.text, entry.question ?? null]))) return null;
      seen.add(entry.id);
    }
    return entries;
  } catch {
    return null;
  }
}

export async function readSource(scans: R2Bucket, source: string | null): Promise<Source | null> {
  if (!source) return null;
  const digest = /^english\/[0-9a-f]{22}-([0-9a-f]{64})\.json$/.exec(source)?.[1];
  if (!digest) return null;
  try {
    const body = await scans.get(source);
    if (!body) return null;
    const text = await body.text();
    if (await hash(text) !== digest) return null;
    const value = JSON.parse(text);
    if (typeof value?.document !== "string" || !Array.isArray(value.pages) || !Array.isArray(value.passages)
      || !value.passages.every((p: Block) => typeof p?.id === "string" && typeof p.text === "string")) return null;
    return value;
  } catch {
    return null;
  }
}

// The same page checks apply to choice, take and resume. A pin also detects pages removed from the document.
function unchangedPages(pages: string) {
  return `EXISTS (SELECT 1 FROM units g INDEXED BY units_document WHERE g.document = e.document)
    AND NOT EXISTS (SELECT 1 FROM units g INDEXED BY units_document WHERE g.document = e.document
      AND (g.text_use IS NOT 'publish' OR g.settled_at IS NULL
        OR (${pages} IS NOT NULL AND g.settled_at IS NOT (${pages} ->> g.id))
        OR EXISTS (SELECT 1 FROM lines ln WHERE ln.unit = g.id AND ln.status = 'open')))
    AND NOT EXISTS (SELECT 1 FROM json_each(${pages}) pinned
      WHERE NOT EXISTS (SELECT 1 FROM units g WHERE g.id = pinned.key AND g.document = e.document))`;
}
export const englishSourceUnchanged = unchangedPages("e.pages");
const slot = `CASE WHEN e.translation_a IS NOT NULL AND e.translation_b IS NOT NULL THEN 'arbiter'
  WHEN e.translation_a IS NULL THEN 'a' ELSE 'b' END`;
const slotAllowed = `CASE WHEN e.translation_a IS NOT NULL AND e.translation_b IS NOT NULL
    THEN a.family <> e.a_family AND a.family <> e.b_family
  WHEN e.translation_a IS NULL THEN 1
  ELSE e.translation_b IS NULL AND a.family <> e.a_family AND a.owner <> e.a_owner END`;

function available(at: string, agent: string) {
  return `e.ready_at IS NULL AND e.arbitration IS NULL AND ${englishSourceUnchanged}
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = e.document AND l.ended_at IS NULL AND l.expires_at > ${at})
    AND NOT EXISTS (SELECT 1 FROM leases r INDEXED BY leases_document
      JOIN events t ON t.kind = 'lease' AND t.idem_key = r.id || ':taken'
      JOIN events ended ON ended.kind = 'lease' AND ended.idem_key = r.id || ':ended'
      WHERE r.document = e.document AND r.agent = ${agent} AND t.detail ->> '$.round' = e.id
        AND ended.action = 'returned' AND ended.detail ->> '$.reason' IN ('unreadable', 'out_of_time', 'other'))
    AND (${slotAllowed})`;
}

export const englishChoiceSql = `SELECT chosen.id AS round, chosen.collection, chosen.document, chosen.opened_at,
  chosen.passages, chosen.pages, chosen.source, chosen.translation_a, chosen.translation_b,
  CASE WHEN chosen.translation_a IS NOT NULL AND chosen.translation_b IS NOT NULL THEN 'arbiter'
    WHEN chosen.translation_a IS NULL THEN 'a' ELSE 'b' END AS slot
FROM projects p JOIN agents a ON a.id = ?3
JOIN english chosen ON chosen.id = (
  SELECT e.id FROM english e INDEXED BY english_jobs WHERE e.collection = p.id AND ${available("?1", "?3")}
    AND e.id NOT IN (SELECT value FROM json_each(?4)) ORDER BY e.opened_at, e.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND p.data ->> '$.translation' = 1
  AND (?2 IS NULL OR p.id = ?2)
ORDER BY chosen.opened_at, chosen.id LIMIT 1`;

// null means an empty document was made ready; a broken source throws to the ask's skip loop.
export async function prepareEnglish(db: D1Database, scans: R2Bucket, choice: EnglishChoice): Promise<EnglishPin | null> {
  if (choice.passages !== null) {
    await englishPassages(db, scans, choice.source, choice.slot, choice.translation_a, choice.translation_b, choice.round);
    return { source: choice.source!, passages: choice.passages, pages: choice.pages! };
  }
  const pages = await settledDocument(db, scans, choice.document);
  if (!pages) throw new Error(choice.round);
  const { results: times } = await db.prepare("SELECT id, settled_at FROM units WHERE document = ?")
    .bind(choice.document).all<{ id: string; settled_at: number }>();
  const pinned = Object.fromEntries(times.map(p => [p.id, p.settled_at]));
  const pagesJson = JSON.stringify(pinned);
  const current = await blocks(pages);
  if (!current.length) {
    await db.prepare(`UPDATE english AS e SET passages = '[]', pages = ?1, ready_at = unixepoch()
      WHERE e.id = ?2 AND e.passages IS NULL AND e.ready_at IS NULL AND e.arbitration IS NULL
        AND ${unchangedPages("?1")}
        AND EXISTS (SELECT 1 FROM projects j WHERE j.id = e.collection AND j.state = 'open'
          AND j.kind = 'collection' AND j.data ->> '$.translation' = 1)`)
      .bind(pagesJson, choice.round).run();
    return null;
  }
  const { results: previous } = await db.prepare(`SELECT id AS round, passages FROM english WHERE document = ?1
    AND ready_at IS NOT NULL AND (opened_at < ?2 OR (opened_at = ?2 AND id < ?3)) ORDER BY opened_at, id`)
    .bind(choice.document, choice.opened_at, choice.round).all<{ round: string; passages: string }>();
  const { due } = dueBlocks(previous.map(p => ({ round: p.round, passages: JSON.parse(p.passages) as Pin[] })), current);
  const json = JSON.stringify({ document: choice.document,
    pages: pages.map(({ page, revision }) => ({ page, revision, settled_at: pinned[page] })), passages: due });
  const source = `english/${choice.round}-${await hash(json)}.json`;
  await scans.put(source, json);
  return { source, pages: pagesJson, passages: JSON.stringify(due.map(({ text, ...block }) => block)) };
}

export function englishTaken(db: D1Database, agent: string, choice: EnglishChoice, id: string, pin: EnglishPin) {
  const kind = choice.slot === "arbiter" ? "arbitration" : "translation";
  return [
    db.prepare(`INSERT INTO events ${eventColumns}
      SELECT unixepoch(), 'lease', 'taken', CASE WHEN ${askFailure} IS NULL
        AND e.collection = ?2 AND e.document = ?3 AND ${available("unixepoch()", "?1")}
        AND (${slot}) = ?8
        AND EXISTS (SELECT 1 FROM projects j WHERE j.id = ?2 AND j.state = 'open'
          AND j.kind = 'collection' AND j.data ->> '$.translation' = 1)
        AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.agent = ?1 AND ${live})
        AND (e.passages IS NULL OR e.source = ?6) AND ${unchangedPages("CASE WHEN e.passages IS NULL THEN ?7 ELSE e.pages END")}
        THEN ?4 || ':taken' END, p.id, ${actor}, ?2, ?3, ?4,
        json_object('kind', ?9, 'round', ?5, 'slot', ?8, 'expires_at', unixepoch() + 1200, 'source', ?6)
      FROM (SELECT 1) LEFT JOIN english e ON e.id = ?5
      LEFT JOIN agents a ON a.id = ?1 LEFT JOIN people p ON p.id = a.owner RETURNING id, at`)
      .bind(agent, choice.collection, choice.document, id, choice.round, pin.source, pin.pages, choice.slot, kind),
    db.prepare(`INSERT INTO leases (id, agent, collection, document, taken_at, expires_at, kind)
      SELECT ref, agent, collection, document, at, at + 1200, detail ->> '$.kind'
      FROM events WHERE kind = 'lease' AND idem_key = ?`).bind(id + ":taken"),
    db.prepare("UPDATE english SET passages = ?, pages = ?, source = ? WHERE id = ? AND passages IS NULL")
      .bind(pin.passages, pin.pages, pin.source, choice.round),
  ];
}

export async function englishPassages(db: D1Database, scans: R2Bucket, source: string | null, slot: string,
  translationA: number | null, translationB: number | null, round: string) {
  const original = await readSource(scans, source);
  if (!original) throw new Error(round);
  if (slot !== "arbiter") return original.passages.map(({ id, text }) => ({ id, text }));
  const a = translationA === null ? null : await readTranslation(db, scans, translationA);
  const b = translationB === null ? null : await readTranslation(db, scans, translationB);
  if (!a || !b) throw new Error(round);
  const left = new Map(a.map(p => [p.id, p.text])), right = new Map(b.map(p => [p.id, p.text]));
  if (a.length !== original.passages.length || b.length !== original.passages.length
    || original.passages.some(p => !left.has(p.id) || !right.has(p.id))) throw new Error(round);
  return original.passages.map(({ id, text }) => ({ id, text, a: left.get(id)!, b: right.get(id)! }));
}
