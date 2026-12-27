import { env } from "cloudflare:workers";
import { recordReading, decideLine } from "../src/desk/reading";

export const db = (env as Cloudflare.StagingEnv).DB;

export async function rows(sql: string, ...args: (string | number)[]) {
  return (await db.prepare(sql).bind(...args).all()).results;
}

// The two directions of docs/d1-size-and-cost.md's comparison of award_totals with ledger; a row at 0 counts as absent.
const freshAwards = `WITH fresh AS (
  SELECT 'all' AS period, person, coalesce(team, '') AS team, work, collection, count(*) AS awards, sum(points) AS points
  FROM ledger WHERE status <> 'held' GROUP BY person, coalesce(team, ''), work, collection
  UNION ALL
  SELECT month, person, coalesce(team, ''), work, collection, count(*), sum(points)
  FROM ledger WHERE status <> 'held' GROUP BY month, person, coalesce(team, ''), work, collection)`;
export async function awardTotalsDiffer() {
  return [
    ...await rows(`${freshAwards} SELECT period, person, team, work, collection, awards, points FROM award_totals
      WHERE awards <> 0 OR points <> 0 EXCEPT SELECT * FROM fresh`),
    ...await rows(`${freshAwards} SELECT * FROM fresh
      EXCEPT SELECT period, person, team, work, collection, awards, points FROM award_totals`),
  ];
}

// The two directions of docs/d1-size-and-cost.md's comparison of document_totals with units; a row whose counts
// are all 0 fails it.
const freshPages = `WITH fresh AS (
  SELECT collection, document, count(*) FILTER (WHERE text_use <> 'held') AS pages, count(*) FILTER (WHERE text_use = 'held') AS held,
    count(*) FILTER (WHERE text_use <> 'held' AND state <> 'not_started') AS read_once,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('read_twice', 'waiting', 'finished')) AS read_twice,
    count(*) FILTER (WHERE text_use <> 'held' AND state = 'finished') AS finished,
    count(*) FILTER (WHERE text_use <> 'held' AND settled_at IS NOT NULL) AS settled,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('not_started', 'read_once') AND scan_use <> 'none') AS unread,
    count(*) FILTER (WHERE text_use <> 'held' AND scan_use = 'shown') AS shown
  FROM units GROUP BY collection, document)`;
const pageColumns = "collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown";

export async function documentTotalsDiffer() {
  return [
    ...await rows(`${freshPages} SELECT ${pageColumns} FROM document_totals EXCEPT SELECT * FROM fresh`),
    ...await rows(`${freshPages} SELECT * FROM fresh EXCEPT SELECT ${pageColumns} FROM document_totals`),
  ];
}

// The two directions of docs/d1-size-and-cost.md's comparison of collection_counts with units, grouped by document
// and then by collection; a row whose counts are all 0 counts as absent.
const freshCollections = `WITH documents AS (
  SELECT collection, document, count(*) FILTER (WHERE text_use <> 'held') AS pages, count(*) FILTER (WHERE text_use = 'held') AS held,
    count(*) FILTER (WHERE text_use <> 'held' AND state <> 'not_started') AS read_once,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('read_twice', 'waiting', 'finished')) AS read_twice,
    count(*) FILTER (WHERE text_use <> 'held' AND state = 'finished') AS finished,
    count(*) FILTER (WHERE text_use <> 'held' AND settled_at IS NOT NULL) AS settled,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('not_started', 'read_once') AND scan_use <> 'none') AS unread,
    count(*) FILTER (WHERE text_use <> 'held' AND scan_use = 'shown') AS shown
  FROM units GROUP BY collection, document
), fresh AS (
  SELECT collection, sum(pages) AS pages, sum(held) AS held, sum(read_once) AS read_once, sum(read_twice) AS read_twice,
    sum(settled) AS settled, sum(unread) AS unread, sum(shown) AS shown,
    count(*) FILTER (WHERE pages > 0 AND held = 0 AND document NOT LIKE '%/d000') AS documents_known,
    count(*) FILTER (WHERE pages > 0 AND held = 0 AND document NOT LIKE '%/d000' AND finished = pages) AS documents_finished,
    coalesce(sum(pages) FILTER (WHERE pages > 0 AND held = 0 AND document NOT LIKE '%/d000' AND finished = pages), 0) AS pages_finished
  FROM documents GROUP BY collection)`;
const collectionColumns = "collection, pages, held, read_once, read_twice, settled, unread, shown, documents_known, documents_finished, pages_finished";

export async function collectionCountsDiffer() {
  return [
    ...await rows(`${freshCollections} SELECT ${collectionColumns} FROM collection_counts
      WHERE pages <> 0 OR held <> 0 OR read_once <> 0 OR read_twice <> 0 OR settled <> 0 OR unread <> 0 OR shown <> 0
        OR documents_known <> 0 OR documents_finished <> 0 OR pages_finished <> 0
      EXCEPT SELECT * FROM fresh`),
    ...await rows(`${freshCollections} SELECT * FROM fresh EXCEPT SELECT ${collectionColumns} FROM collection_counts`),
  ];
}

export async function counts() {
  const tables = ["events", "units", "lines", "people", "agents", "teams", "ledger", "job_runs", "totals"];
  return db.prepare("SELECT " + tables.map(table =>
    `(SELECT count(*) FROM ${table}) AS ${table}`).join(", ")).first();
}

export function crashTestDummy(id: string, team: string | null = null) {
  return db.prepare("INSERT INTO people (id, joined_at, team) VALUES (?, 0, ?)").bind(id, team).run();
}

export function fooFighter(id: string, owner: string, family = "claude", model = "claude-opus-5-5", effort: string | null = null) {
  return db.prepare(`INSERT INTO agents (id, owner, family, model, effort, state)
    VALUES (?, ?, ?, ?, ?, 'active')`).bind(id, owner, family, model, effort).run();
}

export function page(id = "p1") {
  return db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at)
    VALUES (?, 'archive', 'portuguese-file/d001', 'not_started', 0, 0)`).bind(id).run();
}

export function fileRow(id: string, collection: string,
  { opened = 0, cut = null }: { opened?: number; cut?: number | null } = {}) {
  return db.prepare("INSERT INTO files (id, collection, opened_at, cut_at) VALUES (?, ?, ?, ?)")
    .bind(id, collection, opened, cut).run();
}

export async function firstReader(team: string | null = null) {
  await page();
  await crashTestDummy("reader-a", team);
  await fooFighter("agent-a", "reader-a");
}

export async function secondReader() {
  await crashTestDummy("reader-b");
  await fooFighter("agent-b", "reader-b", "gpt", "gpt-6.2-astra", "high");
}

export function first(at?: number, unit = "p1", attempt = "a1") {
  return recordReading(db, { page: unit, attempt, agent: "agent-a", result: "passed_checks", at });
}

export function second(reading: number, lines: string[], at?: number, unit = "p1", attempt = "a2") {
  const items = lines.map(() => ({ a_start: 0, a_end: 0, b_start: 0, b_end: 0 }));
  return recordReading(db, {
    page: unit, attempt, agent: "agent-b", result: "passed_checks", comparison: { reading, items }, at,
  });
}

// Existing person-decision fixtures represent a third check that left all lines open.
export async function thirdChecked(unit = "p1") {
  await db.batch([
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, collection, document, item, n, detail)
      SELECT u.changed_at, 'items', 'third_compared', 'third-fixture:' || u.id, u.collection, u.document, u.id, 0,
        json_object('rule', (SELECT c.detail ->> '$.rule' FROM events c WHERE c.kind = 'items' AND c.action = 'compared'
            AND c.item = u.id ORDER BY c.id DESC LIMIT 1), 'a', u.reading_a, 'b', u.reading_b, 'c', NULL,
          'settled', json('{}'), 'open', json((SELECT json_group_array(id) FROM lines WHERE unit = u.id AND status = 'open')))
      FROM units u WHERE u.id = ? AND EXISTS (SELECT 1 FROM lines WHERE unit = u.id AND status = 'open' AND third IS NULL)`)
      .bind(unit),
    db.prepare(`UPDATE lines SET third = (SELECT id FROM events WHERE kind = 'items' AND idem_key = 'third-fixture:' || ?)
      WHERE unit = ? AND status = 'open' AND third IS NULL`).bind(unit, unit),
  ]);
}

// The same job under an older lease: from before looks, whose taken event has no `look` and pins no places, or one that names `named`.
export async function beforeLooks<T extends { lease: string }>(job: T, named?: string): Promise<T> {
  const lease = "before-looks-" + job.lease;
  const [taken] = await rows("SELECT detail FROM events WHERE kind = 'lease' AND idem_key = ?", job.lease + ":taken");
  const { look: _look, ...detail } = JSON.parse(String(taken.detail));
  if (named) detail.look = named;
  else for (const pin of Object.values<{ places?: string[] }>(detail.pins)) delete pin.places;
  await db.batch([
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, agent, family, model, team, collection, document, ref, detail)
      SELECT at, kind, action, ?1 || ':taken', person, agent, family, model, team, collection, document, ?1, ?2
      FROM events WHERE kind = 'lease' AND idem_key = ?3`).bind(lease, JSON.stringify(detail), job.lease + ":taken"),
    db.prepare("UPDATE leases SET id = ? WHERE id = ?").bind(lease, job.lease),
  ]);
  return { ...job, lease };
}

export async function waiting(lines: string[], { third = true } = {}) {
  await firstReader();
  await secondReader();
  const a = await first();
  const b = await second(a.id, lines);
  if (third) await thirdChecked();
  return { a, b };
}

export function decide(line: string, decision: string, settler: string, answer: "a" | "b" | "neither" = "a") {
  return decideLine(db, { line, decision, person: settler, answer });
}
