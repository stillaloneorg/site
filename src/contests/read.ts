import type { Batch, Entry, Observation, Round } from "./validate";

export type ContestProject = { id: string; state: string; data: { title: string; language?: string; unit?: string; unit_total?: number; kit?: { sha256: string } } };
export type PublicKit = { kit: string; summary: string; match_rule_text: string; lambda: number; round_units: number;
  limits: Record<string, number>; limit_labels: Record<string, string>; bin_labels: Record<string, string | Record<string, string>> };
export type SavedRound = { value: Round; commit: string; refused: string | null; authors: Record<string, string> };
export type EntryRow = { pr: number; author_id: number; login: string; entry: Entry | null; heads: Observation[] };
export type StripRead = { round: Round | null; refused: string | null; received: number | null; updated: number | null };
export type HistoryRead = { state: "out" | "unmatched" | "matched" | "public"; login: string; author: number | null; rows: EntryRow[]; more: boolean };

export async function readProject(db: D1Database, id: string): Promise<ContestProject | null> {
  const row = await db.prepare("SELECT id, state, data FROM projects WHERE id = ? AND kind = 'contest' AND state IN ('approved','open','paused')")
    .bind(id).first<{ id: string; state: string; data: string }>();
  return row ? { ...row, data: JSON.parse(row.data) } : null;
}
export async function readStrip(db: D1Database, project: string): Promise<StripRead | null> {
  try {
    const row = await db.prepare(`SELECT r.data, r.refused,
      (SELECT observed_at FROM contest_cursor WHERE id = 1) AS updated,
      (SELECT count(*) FROM contest_prs p WHERE p.project = ?1 AND EXISTS
        (SELECT 1 FROM contest_heads h WHERE h.pr = p.pr AND h.project = ?1
          AND h.kit = json_extract(r.data, '$.kit') AND (r.close IS NULL OR h.observed_at < r.close)
          AND (r.round = 1 OR h.observed_at >= (SELECT close FROM contest_rounds WHERE project = ?1 AND round = r.round - 1)
            AND NOT EXISTS (SELECT 1 FROM contest_heads prior WHERE prior.pr = h.pr AND prior.head = h.head
              AND prior.observed_at < (SELECT close FROM contest_rounds WHERE project = ?1 AND round = r.round - 1))))) AS received
      FROM (SELECT 1) LEFT JOIN contest_rounds r ON r.project = ?1
        AND r.round = (SELECT max(round) FROM contest_rounds WHERE project = ?1)`)
      .bind(project).first<{ data: string | null; refused: string | null; updated: number | null; received: number }>();
    const round: Round | null = row?.data ? JSON.parse(row.data) : null;
    return { round, refused: row?.refused ?? null, updated: row?.updated ?? null,
      received: round && !["announced", "open"].includes(round.phase) ? round.received.length : row?.received ?? 0 };
  } catch {
    // A failed observation count must not erase a healthy pinned round or kit.
    try {
      const row = await db.prepare(`SELECT data, refused, (SELECT observed_at FROM contest_cursor WHERE id = 1) AS updated
        FROM contest_rounds WHERE project = ? ORDER BY round DESC LIMIT 1`).bind(project)
        .first<{ data: string; refused: string | null; updated: number | null }>();
      if (!row) return null;
      const round: Round = JSON.parse(row.data);
      return { round, refused: row.refused, updated: row.updated,
        received: ["announced", "open"].includes(round.phase) ? null : round.received.length };
    } catch { return null; }
  }
}
export async function readKit(db: D1Database, project: string, commit: string): Promise<PublicKit | null> {
  try {
    const row = await db.prepare("SELECT data FROM contest_kits WHERE project = ? AND kit_commit = ?")
      .bind(project, commit).first<{ data: string }>();
    const value = row ? JSON.parse(row.data) : null;
    return value && typeof value.summary === "string" && typeof value.match_rule_text === "string" && value.bin_labels &&
      value.limit_labels && value.limits && Number.isFinite(value.round_units) ? value : null;
  } catch { return null; }
}
const entryColumns = `p.pr, p.author_id, a.login, e.data,
  (SELECT json_group_array(json(h.data)) FROM (SELECT json_object('id', id, 'pr', pr, 'head', head, 'base', base,
    'state', state, 'closed_at', closed_at, 'project', project, 'kit', kit, 'author_id', author_id, 'observed_at', observed_at) AS data
    FROM contest_heads WHERE pr = p.pr ORDER BY observed_at, id) h) AS heads`;
type RawEntry = { pr: number; author_id: number; login: string; data: string | null; heads: string | Observation[] };
function decodeEntry(row: RawEntry): EntryRow {
  return { pr: row.pr, author_id: row.author_id, login: row.login, entry: row.data ? JSON.parse(row.data) : null, heads: typeof row.heads === "string" ? JSON.parse(row.heads) : row.heads };
}
export async function readEntries(db: D1Database, project: string): Promise<EntryRow[] | null> {
  try {
    const { results } = await db.prepare(`SELECT ${entryColumns} FROM contest_prs p
      LEFT JOIN contest_entries e ON e.project = ?1 AND e.pr = p.pr
      LEFT JOIN contest_authors a ON a.author_id = p.author_id WHERE p.project = ?1
      ORDER BY (SELECT max(observed_at) FROM contest_heads WHERE pr = p.pr) DESC, p.pr DESC`).bind(project).all<RawEntry>();
    return results.map(decodeEntry);
  } catch { return null; }
}
export async function readStandings(db: D1Database, project: string): Promise<SavedRound[] | null> {
  try {
    const { results } = await db.prepare(`SELECT r.data, r."commit", r.refused,
      (SELECT json_group_object(key, login) FROM (
        SELECT CAST(j.value ->> '$.author_id' AS TEXT) AS key, a.login FROM json_each(r.data, '$.received') j
          LEFT JOIN contest_authors a ON a.author_id = j.value ->> '$.author_id'
        UNION ALL SELECT 'pr:' || p.pr AS key, a.login FROM contest_prs p
          LEFT JOIN contest_authors a ON a.author_id = p.author_id
          WHERE p.pr IN (r.data ->> '$.incumbent.pr', r.data ->> '$.standings.champion.pr'))) AS authors
      FROM contest_rounds r WHERE r.project = ? ORDER BY r.round DESC`).bind(project)
      .all<{ data: string; commit: string; refused: string | null; authors: string }>();
    return results.map(row => ({ value: JSON.parse(row.data), commit: row.commit, refused: row.refused, authors: JSON.parse(row.authors) }));
  } catch { return null; }
}
export async function readHistory(db: D1Database, project: string, person: string | null, author: number | null, page: number): Promise<HistoryRead | null> {
  try {
    // The private match stays inside this read. Public author selection must have an entry here.
    const row = await db.prepare(`WITH identity AS (SELECT
      (SELECT github_id FROM people WHERE id = ?2 AND deleted_at IS NULL AND NOT EXISTS
        (SELECT 1 FROM contest_authors a WHERE a.author_id = people.github_id AND a.login = 'ghost')) AS own,
      (SELECT author_id FROM contest_prs WHERE author_id = ?3 AND project = ?1 LIMIT 1) AS selected),
      choice AS (SELECT *, coalesce(selected, own) AS author FROM identity),
      page AS MATERIALIZED (SELECT ${entryColumns} FROM contest_prs p
        LEFT JOIN contest_entries e ON e.project = ?1 AND e.pr = p.pr
        LEFT JOIN contest_authors a ON a.author_id = p.author_id
        WHERE p.author_id = (SELECT author FROM choice) AND p.project = ?1
        ORDER BY (SELECT max(observed_at) FROM contest_heads WHERE pr = p.pr) DESC, p.pr DESC LIMIT 11 OFFSET ?4)
      SELECT own IS NOT NULL AS matched, selected, author,
      (SELECT login FROM contest_authors WHERE author_id = choice.author) AS login,
      (SELECT json_group_array(json_object('pr', pr, 'author_id', author_id,
        'login', login, 'data', data, 'heads', json(heads))) FROM page) AS items
      FROM choice`).bind(project, person, author, (page - 1) * 10)
      .first<{ matched: number; selected: number | null; author: number | null; login: string; items: string }>();
    if (!row) return null;
    const items: RawEntry[] = JSON.parse(row.items);
    return { state: row.selected !== null ? "public" : person === null ? "out" : row.matched ? "matched" : "unmatched",
      login: row.login, author: row.selected, rows: items.slice(0, 10).map(decodeEntry), more: items.length > 10 };
  } catch { return null; }
}
export async function readCandidates(db: D1Database, project: string): Promise<Batch[] | null> {
  try {
    return (await db.prepare("SELECT data FROM contest_batches WHERE project = ? ORDER BY batch DESC").bind(project)
      .all<{ data: string }>()).results.map(row => JSON.parse(row.data));
  } catch { return null; }
}

export async function readContestSlots(db: D1Database) {
  try {
    const projects = (await db.prepare("SELECT id, state, data FROM projects WHERE kind = 'contest' AND state IN ('approved','open','paused')")
      .all<{ id: string; state: string; data: string }>()).results.map(row => ({ ...row, data: JSON.parse(row.data) })) as ContestProject[];
    return await Promise.all(projects.map(async project => {
      const [strip, standings] = await Promise.all([readStrip(db, project.id), readStandings(db, project.id)]);
      return { project, strip, standings };
    }));
  } catch { return null; }
}
export type ContestSlot = NonNullable<Awaited<ReturnType<typeof readContestSlots>>>[number];
