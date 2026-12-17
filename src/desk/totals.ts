import { hasPair } from "./settle";

// Reports count only in open and paused collections and never on a held document.
const disputeVisible = `EXISTS (SELECT 1 FROM projects j WHERE j.id = d.collection AND j.state IN ('open', 'paused'))
  AND NOT EXISTS (SELECT 1 FROM units held INDEXED BY units_document WHERE held.document = d.document AND held.text_use = 'held')`;
// One read of the last 50 closures gives all five outcome figures.
const outcomes = ["accepted", "kept", "uncertain", "overtaken"];
const closures = `(SELECT json_object('disputes_last', count(*), ${outcomes.map(outcome =>
  `'disputes_last_${outcome}', count(*) FILTER (WHERE outcome = '${outcome}')`).join(", ")})
  FROM (SELECT d.outcome FROM disputes d INDEXED BY disputes_closed
    WHERE d.state = 'closed' AND ${disputeVisible} ORDER BY d.closed_at DESC, d.id DESC LIMIT 50))`;

// The page counts share one scan of units filtered by text permission. Each scalar subquery runs once.
const counts = {
  disputes_open: `(SELECT count(*) FROM disputes d INDEXED BY disputes_open WHERE d.state = 'open' AND ${disputeVisible})`,
  disputes_waiting: `(SELECT count(*) FROM disputes d INDEXED BY disputes_open WHERE d.state = 'open'
    AND d.third IS NOT NULL AND d.vote_3 IS NULL AND ${disputeVisible})`,
  agents_24h: "(SELECT count(*) FROM agents WHERE state <> 'removed' AND last_call >= ?1 - 86400)",
  // Recounted every fifth minute (P242 "345.2a"); in between the stored count is kept, and none is a gap.
  // A document with a held page leaves the count, as it leaves documents_finished (row 16 D-4).
  documents_known: `CASE WHEN CAST(?1 / 60 AS INTEGER) % 5 = 0 THEN (SELECT count(*) FROM (SELECT document FROM units
    WHERE document NOT LIKE '%/d000' AND collection NOT IN (SELECT id FROM projects WHERE state IN ('draft', 'approved'))
    GROUP BY document HAVING count(*) FILTER (WHERE text_use = 'held') = 0)
  ) ELSE (SELECT data ->> '$.documents_known' FROM totals WHERE id = 1) END`,
  collections_open: "(SELECT count(*) FROM projects WHERE kind = 'collection' AND state = 'open')",
  science_open: "(SELECT count(*) FROM projects WHERE kind <> 'collection' AND state = 'open')",
  pages_known: "count(*)",
  science_people_waiting: `(SELECT count(*) FROM science_items i JOIN projects p ON p.id = i.project
    WHERE i.state = 'person' AND p.kind = 'checking' AND p.state = 'open')`,
  pages_read_once: "count(*) FILTER (WHERE state <> 'not_started')",
  pages_read_twice: "count(*) FILTER (WHERE state IN ('read_twice', 'waiting', 'finished'))",
  pages_unread: `count(*) FILTER (WHERE state IN ('not_started', 'read_once') AND text_use = 'publish' AND scan_use <> 'none'
    AND collection IN (SELECT id FROM projects WHERE kind = 'collection' AND state = 'open'))`,
  lines_waiting: "(SELECT count(*) FROM lines JOIN units ON units.id = lines.unit WHERE status = 'open' AND lines.third IS NOT NULL AND text_use <> 'held')",
  lines_third_check: `(SELECT count(*) FROM lines l JOIN units u ON u.id = l.unit
    WHERE l.status = 'open' AND l.third IS NULL AND u.text_use <> 'held' AND ${hasPair})`,
  lines_settled_today: "(SELECT count(*) FROM lines INDEXED BY lines_settled WHERE status = 'decided' AND closed_at >= ?1 - (?1 % 86400))",
  english_waiting: `(SELECT count(*) FROM english e WHERE e.ready_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM units u WHERE u.document = e.document AND u.text_use = 'held'))`,
  english_oldest_wait: `(SELECT max(0, ?1 - min(e.opened_at)) FROM english e WHERE e.ready_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM units u WHERE u.document = e.document AND u.text_use = 'held'))`,
  flags_waiting: `(SELECT count(*) FROM flags f JOIN english e ON e.id = f.round WHERE f.status = 'open' AND f.third IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM units u WHERE u.document = e.document AND u.text_use = 'held'))`,
  flags_oldest_wait: `(SELECT max(0, ?1 - min(f.opened_at)) FROM flags f JOIN english e ON e.id = f.round WHERE f.status = 'open' AND f.third IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM units u WHERE u.document = e.document AND u.text_use = 'held'))`,
  documents_finished: `(SELECT count(DISTINCT document) FROM events AS e WHERE kind = 'finished'
    AND EXISTS (SELECT 1 FROM units WHERE document = e.document)
    AND NOT EXISTS (SELECT 1 FROM units h INDEXED BY units_held WHERE h.document = e.document AND h.text_use = 'held'))`,
  volunteers: `(SELECT count(*) FROM people AS p WHERE EXISTS
    (SELECT 1 FROM ledger WHERE person = p.id AND status IN ('counted', 'released')))`,
  project_readers_last_seen: `(SELECT max(a.last_call) FROM people AS p
    JOIN agents AS a ON a.owner = p.id WHERE p.project = 1)`,
  first_event_at: "(SELECT at FROM events ORDER BY id LIMIT 1)",
  // Ledger rows are never deleted, so the highest id is the count: one row read (the size alarm, D5).
  ledger_rows: "(SELECT coalesce(max(id), 0) FROM ledger)",
  ...Object.fromEntries(["claude", "gpt", "gemini", "grok", "muse", "other"].flatMap(family => {
    const waiting = `state = 'read_once' AND a_family = '${family}'`;
    return [
      [`second_waiting_${family}`, `count(*) FILTER (WHERE ${waiting})`],
      [`second_oldest_wait_${family}`, `max(0, ?1 - min(a_at) FILTER (WHERE ${waiting}))`],
      [`second_mean_wait_${family}`, `round(avg(b_wait) FILTER (WHERE b_family = '${family}'))`],
    ];
  })),
  second_waiting_day: "count(*) FILTER (WHERE state = 'read_once' AND a_at <= ?1 - 86400)",
};

// Aggregate parents separately from items so a parent with many items contributes its units once.
const science = `(SELECT json_group_object('science_' || figures.key || ':' || p.id, figures.value)
  FROM projects p
  LEFT JOIN (
    SELECT i.project,
      count(*) FILTER (WHERE i.state = 'person') AS people,
      count(*) FILTER (WHERE b.published_at IS NOT NULL) AS raised,
      count(*) FILTER (WHERE b.published_at IS NOT NULL AND i.final IS NOT NULL AND i.final <> 'more_evidence') AS checked,
      count(*) FILTER (WHERE b.published_at IS NOT NULL AND i.lead = 1) AS unexplained
    FROM science_items i JOIN science_batches b ON b.project = i.project AND b.batch = i.batch
    WHERE i.project IN (SELECT id FROM projects WHERE kind = 'checking' AND state IN ('open', 'paused'))
    GROUP BY i.project
  ) items ON items.project = p.id
  LEFT JOIN (
    SELECT r.project, sum(r.units) AS searched
    FROM science_parents r JOIN science_batches b ON b.project = r.project AND b.batch = r.batch
    WHERE b.published_at IS NOT NULL AND r.status = 'searched'
      AND r.project IN (SELECT id FROM projects WHERE kind = 'checking' AND state IN ('open', 'paused'))
    GROUP BY r.project
  ) parents ON parents.project = p.id
  JOIN json_each(json_object('searched', coalesce(parents.searched, 0), 'raised', coalesce(items.raised, 0),
    'checked', coalesce(items.checked, 0), 'unexplained', coalesce(items.unexplained, 0), 'people', coalesce(items.people, 0))) figures
  WHERE p.kind = 'checking' AND p.state IN ('open', 'paused'))`;

const names = [...Object.keys(counts), "disputes_last", ...outcomes.map(outcome => "disputes_last_" + outcome)];
const fields = Object.entries(counts).map(([name, sql]) => `'${name}', ${sql}`).join(", ");
type Values = Record<string, number | null>;

export async function publishTotals(db: D1Database, at: number) {
  const [previous, published] = await db.batch<{ data: string }>([
    db.prepare("SELECT data FROM totals WHERE id = 1"),
    db.prepare(`WITH line_counts AS MATERIALIZED (
        SELECT l.collection, count(*) FILTER (WHERE l.third IS NOT NULL) AS waiting,
          count(*) FILTER (WHERE l.third IS NULL AND ${hasPair}) AS third_check
        FROM lines l JOIN units u ON u.id = l.unit
        WHERE l.status = 'open' AND u.text_use <> 'held' AND l.collection IS NOT NULL GROUP BY l.collection
      ) INSERT INTO totals (id, as_of, data)
      SELECT 1, ?1, json_patch(json_patch(json_patch(json_patch(json_object(${fields}), ${closures}),
        (SELECT json_group_object('lines_waiting:' || collection, waiting) FROM line_counts)),
        (SELECT json_group_object('lines_third_check:' || collection, third_check) FROM line_counts)), ${science})
      FROM units WHERE text_use <> 'held' AND collection NOT IN (SELECT id FROM projects WHERE state IN ('draft', 'approved'))
      ON CONFLICT(id) DO UPDATE SET as_of = excluded.as_of, data = excluded.data
      RETURNING data`).bind(at),
  ]);
  const before: Values = JSON.parse(previous.results[0]?.data ?? "{}");
  const after: Values = JSON.parse(published.results[0].data);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter(name => (before[name] ?? null) !== (after[name] ?? null)).length;
}

export async function readTotals(db: D1Database, requested?: readonly string[], options?: { strict: true }) {
  let as_of: number | null = null;
  let data: Values = {};
  try {
    const row = await db.prepare("SELECT as_of, data FROM totals WHERE id = 1").first<{ as_of: number; data: string }>();
    if (row) {
      const values = JSON.parse(row.data);
      if (values && typeof values === "object" && !Array.isArray(values)) {
        data = values;
        as_of = row.as_of;
      }
    }
  } catch {
    // A failed query or unreadable JSON leaves a gap for every requested total.
  }
  const keys = requested ?? new Set([...names, ...Object.keys(data)]);
  if (options?.strict && [...keys].some(name => Object.hasOwn(data, name)
    && data[name] !== null && typeof data[name] !== "number")) {
    as_of = null;
  }
  const values: Values = Object.fromEntries(Array.from(keys, name =>
    [name, Object.hasOwn(data, name) && typeof data[name] === "number" ? data[name] : null]));
  return { as_of, values };
}
