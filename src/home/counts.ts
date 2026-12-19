import { firstReadLimit, live, readable } from "../desk/leases";

export const liveReadingsSql = `SELECT id, at, agent, person, document, item
  FROM events INDEXED BY events_page_readings
  WHERE kind = 'work' AND action = 'reading' ORDER BY id DESC LIMIT 200`;

const families = ["claude", "gpt", "gemini", "grok", "muse", "other"] as const;
type Family = typeof families[number];
type Waiting = { document: string; pages: number; read: "first" | "second"; barred: Family[] };
type CollectionCounts = {
  pages_known: number; pages_read_once: number; pages_read_twice: number; pages_settled: number; pages_finished?: number;
  pages_to_read: number; pages_translated: number; lines_open: number; lines_waiting?: number; pages_scan_shown: number;
  documents_known: number; documents_finished: number;
  second_by_family: Record<Family, number>; oldest: Waiting[];
};
type CollectionRow = { collection: string; as_of: number; data: CollectionCounts };
type HourRow = {
  hour: number; pages: number; decisions: number; lines_waiting: number | null;
  agents_24h: number | null; snap_at: number | null; ledger_id: number;
};

const noLiveLease = `NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = u.document
  AND ${live.replaceAll("unixepoch()", "?1")})`;
const openCollection = "p.kind = 'collection' AND p.state = 'open'";
// Row 16 D-4: paused collections keep a row for the Archive; Home and Work read only open projects' rows.
const shownCollection = "p.kind = 'collection' AND p.state IN ('open', 'paused')";

// Page and document counts come from collection_counts (migration 0029), one row per collection; line aggregates
// stay separate. Row 16's document counts (D-4) are current documents with no held page, and those of them finished:
// the publication job writes the finished event and marks the document's pages finished in one batch, so the
// pages say it without scanning events. Translated pages follow each document's newest English round, looked up by
// key in document_totals. Second reads visit only the read_once pages; first reads walk units_first_read in
// (opened_at, id) order to the first three distinct eligible documents of each collection under the brake, then
// count only those documents' pages (keep-collection-totals-incrementally, Part B).
const firstEligible = (f: string) => `${f}.state = 'not_started' AND ${readable.replaceAll("u.", f + ".")}
    AND ${f}.scan_use <> 'none'
    AND EXISTS (SELECT 1 FROM files c WHERE c.id = ${f}.file AND c.cut_at IS NOT NULL)`;
const firstProbe = (collection: string, after: string) => `(SELECT f.id FROM units f INDEXED BY units_first_read
    WHERE f.collection = ${collection} AND ${firstEligible("f")}${after}
      AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = f.document AND ${live.replaceAll("unixepoch()", "?1")})
      AND NOT EXISTS (SELECT 1 FROM second_documents s WHERE s.document = f.document)
    ORDER BY f.opened_at, f.id LIMIT 1)`;
const collectionSql = `WITH translated AS MATERIALIZED (
  SELECT e.document FROM english e
  WHERE e.ready_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM english n WHERE n.document = e.document
    AND (n.opened_at > e.opened_at OR (n.opened_at = e.opened_at AND n.id > e.id)))
), line_counts AS MATERIALIZED (
  SELECT ln.collection, count(*) AS lines_open,
    count(*) FILTER (WHERE ln.third IS NOT NULL) AS lines_waiting FROM lines ln JOIN units w ON w.id = ln.unit
  WHERE ln.status = 'open' AND w.text_use <> 'held' GROUP BY ln.collection
), second_documents AS MATERIALIZED (
  SELECT u.collection, u.document, count(*) AS pages, min(u.a_at) AS oldest_at, min(u.id) AS first_id,
    (SELECT json_group_array(DISTINCT g.a_family) FROM units g
      WHERE g.document = u.document AND g.state = 'read_once'
        AND ${readable.replaceAll("u.", "g.")}) AS barred
  FROM projects p CROSS JOIN units u INDEXED BY units_second_family ON u.collection = p.id
  WHERE u.state = 'read_once' AND ${openCollection} AND ${readable} AND u.reading_a IS NOT NULL
    AND (SELECT c.cut_at FROM files c WHERE c.id = u.file) IS NOT NULL
    AND ${noLiveLease}
  GROUP BY u.collection, u.document
), first_walk (collection, document, opened_at, id, picked) AS (
  SELECT p.id, f.document, f.opened_at, f.id, json_array(f.document)
  FROM projects p LEFT JOIN line_counts ln ON ln.collection = p.id
  JOIN units f ON f.id = ${firstProbe("p.id", "")}
  WHERE ${openCollection} AND coalesce(ln.lines_waiting, 0) <= ${firstReadLimit}
  UNION ALL
  SELECT w.collection, f.document, f.opened_at, f.id, json_insert(w.picked, '$[#]', f.document)
  FROM first_walk w JOIN units f ON f.id = ${firstProbe("w.collection", `
      AND (f.opened_at, f.id) > (w.opened_at, w.id)
      AND f.document NOT IN (SELECT value FROM json_each(w.picked))`)}
  WHERE json_array_length(w.picked) < 3
), first_documents AS MATERIALIZED (
  SELECT w.collection, w.document,
    (SELECT count(*) FROM units u INDEXED BY units_document
      WHERE u.document = w.document AND u.collection = w.collection AND ${firstEligible("u")}) AS pages,
    w.opened_at AS oldest_at, w.id AS first_id, '[]' AS barred
  FROM first_walk w
), waiting AS (
  SELECT *, 'second' AS read FROM second_documents UNION ALL SELECT *, 'first' AS read FROM first_documents
)
INSERT INTO collection_totals (collection, as_of, data)
SELECT p.id, ?1, json_object(
  'pages_known', coalesce(cc.pages, 0), 'pages_read_once', coalesce(cc.read_once, 0),
  'pages_read_twice', coalesce(cc.read_twice, 0), 'pages_settled', coalesce(cc.settled, 0),
  'pages_finished', coalesce(cc.pages_finished, 0),
  'pages_to_read', coalesce(cc.pages - cc.read_twice, 0),
  'pages_translated', (SELECT coalesce(sum(d.pages), 0) FROM translated t
    CROSS JOIN document_totals d ON d.collection = p.id AND d.document = t.document),
  'lines_open', coalesce(ln.lines_open, 0), 'lines_waiting', coalesce(ln.lines_waiting, 0), 'pages_scan_shown', coalesce(cc.shown, 0),
  'documents_known', coalesce(cc.documents_known, 0), 'documents_finished', coalesce(cc.documents_finished, 0),
  'second_by_family', json_object(${families.map(family => `'${family}',
    (SELECT coalesce(sum(s.pages), 0) FROM second_documents s WHERE s.collection = p.id
      AND NOT EXISTS (SELECT 1 FROM json_each(s.barred) WHERE value = '${family}'))`).join(", ")}),
  'oldest', (SELECT json_group_array(json_object('document', document, 'pages', pages, 'read', read,
    'barred', json((SELECT json_group_array(value) FROM (
      SELECT value FROM json_each(barred) ORDER BY CASE value
        ${families.map((family, i) => `WHEN '${family}' THEN ${i}`).join(" ")} END)))))
    FROM (SELECT * FROM waiting WHERE collection = p.id ORDER BY oldest_at, first_id LIMIT 3)))
FROM projects p LEFT JOIN collection_counts cc ON cc.collection = p.id
LEFT JOIN line_counts ln ON ln.collection = p.id
WHERE ${shownCollection}
ON CONFLICT(collection) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`;

export function isCollectionMinute(at: number) {
  return new Date(at * 1000).getUTCMinutes() % 5 === 0;
}

export async function writeCollectionTotals(db: D1Database, at: number) {
  const [, written] = await db.batch([
    db.prepare(`DELETE FROM collection_totals WHERE collection NOT IN
      (SELECT id FROM projects WHERE kind = 'collection' AND state = 'open')`),
    db.prepare(collectionSql).bind(at),
  ]);
  return written.meta.changes;
}

type Increment = { hour: number; pages: number; decisions: number; n: number; ledger_id: number };

export async function recordHours(db: D1Database, at: number) {
  const startingCursor = await db.prepare("SELECT max(ledger_id) AS cursor FROM hours").first<number>("cursor");
  const currentHour = at - at % 3600;
  const { results: increments } = await db.prepare(`SELECT ledger.at - ledger.at % 3600 AS hour,
    count(DISTINCT CASE WHEN ledger.work = 'reading' THEN ledger.unit END) AS pages,
    count(*) FILTER (WHERE ledger.work = 'settling' AND people.project = 0) AS decisions,
    count(*) AS n, max(ledger.id) AS ledger_id
    FROM ledger LEFT JOIN people ON people.id = ledger.person
    WHERE ledger.id > ?1 AND ledger.status IN ('counted', 'released') GROUP BY hour ORDER BY hour`)
    .bind(startingCursor ?? 0).all<Increment>();
  const newCursor = Math.max(startingCursor ?? 0, ...increments.map(row => row.ledger_id));
  const current = increments.find(row => row.hour === currentHour)
    ?? { hour: currentHour, pages: 0, decisions: 0, n: 0, ledger_id: newCursor };
  const earlier = increments.filter(row => row.hour !== currentHour)
    .map(row => ({ ...row, ledger_id: startingCursor ?? 0 }));

  // On the first run, the NULL cursor must survive until all initial hours are inserted.
  // Materialize the guard once for that ordered insert; later runs write older hours separately.
  const upsert = (rows: Increment[]) => db.prepare(`WITH checkpoint AS MATERIALIZED (
      SELECT (SELECT max(ledger_id) FROM hours) IS ?1 AS unchanged
    ), snapshot AS MATERIALIZED (
      SELECT as_of, data FROM totals WHERE id = 1 AND as_of >= ?2 AND as_of < ?2 + 3600
    )
    INSERT INTO hours (hour, pages, decisions, lines_waiting, agents_24h, snap_at, ledger_id)
    SELECT value ->> '$.hour', value ->> '$.pages', value ->> '$.decisions',
      snapshot.data ->> '$.lines_waiting', snapshot.data ->> '$.agents_24h', snapshot.as_of,
      value ->> '$.ledger_id'
    FROM json_each(?3) LEFT JOIN snapshot ON value ->> '$.hour' = ?2
    WHERE (SELECT unchanged FROM checkpoint)
    ORDER BY (value ->> '$.hour' = ?2), value ->> '$.hour'
    ON CONFLICT(hour) DO UPDATE SET pages = hours.pages + excluded.pages,
      decisions = hours.decisions + excluded.decisions,
      lines_waiting = CASE WHEN excluded.snap_at IS NOT NULL THEN excluded.lines_waiting ELSE hours.lines_waiting END,
      agents_24h = CASE WHEN excluded.snap_at IS NOT NULL THEN excluded.agents_24h ELSE hours.agents_24h END,
      snap_at = coalesce(excluded.snap_at, hours.snap_at), ledger_id = excluded.ledger_id`)
    .bind(startingCursor, currentHour, JSON.stringify(rows));
  const statements = startingCursor === null ? [] : earlier.map(row => upsert([row]));
  // Carry the starting cursor into this hour before pruning its last older copy.
  if (startingCursor !== null) statements.push(db.prepare(`INSERT INTO hours (hour, ledger_id)
    SELECT ?1, ?2 WHERE (SELECT max(ledger_id) FROM hours) IS ?2
    ON CONFLICT(hour) DO NOTHING`).bind(currentHour, startingCursor));
  // Prune before raising the cursor, and never delete the current hour's row.
  statements.push(db.prepare(`DELETE FROM hours WHERE hour < ?1 AND hour <> ?2
    AND (SELECT max(ledger_id) FROM hours) IS ?3`).bind(at - 31 * 86400, currentHour, startingCursor));
  statements.push(upsert([...(startingCursor === null ? earlier : []), { ...current, ledger_id: newCursor }]));
  const written = await db.batch(statements);
  return written[written.length - 1].meta.changes ? increments.reduce((sum, row) => sum + row.n, 0) : 0;
}

let keptCollections: { at: number; db: D1Database; rows: CollectionRow[] } | null = null;
let keptHours: { at: number; db: D1Database; rows: HourRow[] } | null = null;

export function forgetKept() {
  keptCollections = null;
  keptHours = null;
}

export async function readCollectionTotals(db: D1Database, at: number): Promise<CollectionRow[] | null> {
  if (keptCollections?.db === db && at >= keptCollections.at && at - keptCollections.at < 60) return keptCollections.rows;
  try {
    const { results } = await db.prepare("SELECT collection, as_of, data FROM collection_totals ORDER BY collection")
      .all<{ collection: string; as_of: number; data: string }>();
    const rows = results.map(row => ({ ...row, data: JSON.parse(row.data) as CollectionCounts }));
    keptCollections = { at, db, rows };
    return rows;
  } catch {
    return null;
  }
}

export async function readHours(db: D1Database, at: number, limit: number): Promise<HourRow[] | null> {
  if (keptHours?.db !== db || at < keptHours.at || at - keptHours.at >= 60) {
    try {
      const { results } = await db.prepare("SELECT * FROM hours ORDER BY hour DESC LIMIT 744").all<HourRow>();
      keptHours = { at, db, rows: results };
    } catch {
      return null;
    }
  }
  return keptHours.rows.slice(0, limit).reverse();
}
