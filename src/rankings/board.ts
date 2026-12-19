import { handlePattern } from "../accounts/handle";

export type Kind = "reading" | "settling" | "translation" | "arbitration" | "bilingual_passage" | "flag_check"
  | "check" | "science_decision" | "dispute_review" | "dispute_accepted";
export type BoardId = "overall" | "reading" | "settling" | "translating" | "side_track";
export type Part = Exclude<BoardId, "overall"> | "disputes";
export type View = "people" | "teams";
export type Period = "month" | "all";
export type Scope = { view: View; period: Period; collection: string | null };

// The one place rows 12, 18 and 30 open their boards.
export const openedKinds: readonly Kind[] = ["reading", "settling", "translation", "arbitration", "bilingual_passage", "flag_check", "check", "science_decision", "dispute_review", "dispute_accepted"];
export const boards: readonly { id: BoardId; title: string; kinds: readonly Kind[]; places: number }[] = [
  { id: "overall", title: "Overall", places: 20, kinds: [
    "reading", "settling", "translation", "arbitration", "bilingual_passage", "flag_check",
    "check", "science_decision", "dispute_review", "dispute_accepted",
  ] },
  { id: "reading", title: "Reading", places: 10, kinds: ["reading"] },
  { id: "settling", title: "Settling", places: 10, kinds: ["settling"] },
  { id: "translating", title: "Translating", places: 10, kinds: ["translation", "arbitration", "bilingual_passage", "flag_check"] },
  { id: "side_track", title: "Side track", places: 10, kinds: ["check", "science_decision"] },
];

export type GroupedRow = {
  person: string;
  handle: string | null;
  deleted: number;
  team: string | null;
  team_name: string | null;
  work: string;
  collection: string;
  this_month: number;
  points: number;
  units: number;
};
export type Kept = { month: string; asOf: number; rows: GroupedRow[] };

// Decision F-27 refreshes boards each minute.
let keptRows: Kept | null = null;

// One row per running total (add-running-totals D2): the all-time rows (this_month 0) and the month's
// (this_month 1); the code adds them up, so the SQL does not group. P305: a description check's points
// count with reading and its units stay pages, so a person can have two reading rows for one team and collection.
const groupedSql = `SELECT a.person, p.handle, p.deleted_at IS NOT NULL AS deleted, nullif(a.team, '') AS team, t.name AS team_name,
       CASE a.work WHEN 'description_check' THEN 'reading' ELSE a.work END AS work, a.collection,
       a.period = ?1 AS this_month, a.points, CASE a.work WHEN 'description_check' THEN 0 ELSE a.awards END AS units
FROM award_totals a JOIN people p ON p.id = a.person LEFT JOIN teams t ON t.id = a.team
WHERE a.period IN ('all', ?1) AND a.awards <> 0 AND p.project = 0`;

export function clearKept(): void {
  keptRows = null;
}

function utcMonth(at: number): string {
  return new Date(at * 1000).toISOString().slice(0, 7);
}

function fresh(at: number): Kept | null {
  if (!keptRows || keptRows.month !== utcMonth(at)) return null;
  const age = at - keptRows.asOf;
  return age >= 0 && age < 60 ? keptRows : null;
}

export async function readBoards(db: D1Database, at: number): Promise<Kept | null> {
  const hit = fresh(at);
  if (hit) return hit;
  try {
    const { results } = await db.prepare(groupedSql).bind(utcMonth(at)).all<GroupedRow>();
    keptRows = {
      month: utcMonth(at),
      asOf: at,
      rows: results.map(row => ({
        person: row.person,
        handle: row.handle,
        deleted: Number(row.deleted) ? 1 : 0,
        team: row.team,
        team_name: row.team_name,
        work: row.work,
        collection: row.collection,
        this_month: Number(row.this_month) ? 1 : 0,
        points: Number(row.points) || 0,
        units: Number(row.units) || 0,
      })),
    };
    return keptRows;
  } catch {
    return null;
  }
}

export type Entry = {
  id: string;
  name: string;
  place: number;
  points: number;
  units: Partial<Record<Kind, number>>;
  parts?: Partial<Record<Part, number>>;
};
export type Board = {
  id: BoardId;
  title: string;
  open: boolean;
  entries: Entry[];
  moreTied: number;
  ranking: Entry[];
};

function sideTrack(work: string): boolean {
  return work === "check" || work === "science_decision";
}

function partFor(work: Kind): Part {
  if (work === "reading" || work === "settling") return work;
  if (sideTrack(work)) return "side_track";
  if (work === "dispute_review" || work === "dispute_accepted") return "disputes";
  return "translating";
}

function onBoard(work: string, collection: string, board: BoardId, chosen: string | null): boolean {
  if (chosen === null || board === "side_track") return true;
  return !sideTrack(work) && collection === chosen;
}

function kindCounts(work: string, collection: string, chosen: string | null): boolean {
  return chosen === null || sideTrack(work) || collection === chosen;
}

type Acc = {
  id: string;
  name: string;
  points: number;
  units: Partial<Record<Kind, number>>;
  parts: Partial<Record<Part, number>>;
};

function byRank(a: Acc, b: Acc): number {
  return b.points - a.points || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function buildOne(def: (typeof boards)[number], rows: GroupedRow[], scope: Scope, opened: ReadonlySet<string>): Board {
  const open = def.kinds.some(kind => opened.has(kind));
  const empty = { id: def.id, title: def.title, open, entries: [], moreTied: 0, ranking: [] };
  if (!open) return empty;

  const byId = new Map<string, Acc>();
  for (const row of rows) {
    if (!opened.has(row.work) || !def.kinds.includes(row.work as Kind)) continue;
    if (!onBoard(row.work, row.collection, def.id, scope.collection)) continue;
    const id = scope.view === "people" ? row.person : row.team;
    if (id === null) continue;
    const name = scope.view === "people" ? "@" + (row.handle ?? "") : (row.team_name ?? "");
    const acc = byId.get(id) ?? { id, name, points: 0, units: {}, parts: {} };
    const work = row.work as Kind;
    acc.points += row.points;
    acc.units[work] = (acc.units[work] ?? 0) + row.units;
    if (def.id === "overall" && row.points > 0) {
      const part = partFor(work);
      acc.parts[part] = (acc.parts[part] ?? 0) + row.points;
    }
    byId.set(id, acc);
  }

  const sorted = [...byId.values()].filter(acc => acc.points > 0).sort(byRank);
  const ranking: Entry[] = [];
  for (const acc of sorted) {
    const previous = ranking.at(-1);
    const entry: Entry = {
      id: acc.id,
      name: acc.name,
      place: previous && previous.points === acc.points ? previous.place : ranking.length + 1,
      points: acc.points,
      units: acc.units,
    };
    if (def.id === "overall") entry.parts = acc.parts;
    ranking.push(entry);
  }
  const qualified = ranking.filter(entry => entry.place <= def.places);
  const entries = qualified.slice(0, 50);
  return { ...empty, entries, moreTied: qualified.length - entries.length, ranking };
}

export function buildBoards(kept: Kept, scope: Scope, opened: readonly Kind[] = openedKinds): Board[] {
  const openSet = new Set<string>(opened);
  const rows = kept.rows.filter(row => {
    if (row.this_month !== (scope.period === "month" ? 1 : 0)) return false;
    return scope.view === "people" ? !row.deleted : row.team !== null;
  });
  return boards.map(def => buildOne(def, rows, scope, openSet));
}

export function leader(board: Board): { first: Entry; tied: number } | null {
  const first = board.ranking[0];
  if (!first) return null;
  let sharing = 0;
  for (const entry of board.ranking) {
    if (entry.place !== first.place) break;
    sharing++;
  }
  return { first, tied: sharing - 1 };
}

export function normaliseHandle(find: string): string | null {
  const handle = find.trim().replace(/^@/, "").toLowerCase();
  return handlePattern.test(handle) ? handle : null;
}

export type Season = { month: string; start: number; end: number };
export type Placing = {
  status: "placed" | "no_place" | "unknown" | "unavailable";
  boards: Partial<Record<BoardId, { place: number; points: number; toNext?: number }>>;
  kinds: Partial<Record<Kind, { points: number; units: number }>>;
  season: Season;
  asOf: number | null;
  url: string;
};

function seasonOf(at: number): Season {
  const month = utcMonth(at);
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1;
  return { month, start: Date.UTC(year, index, 1) / 1000, end: Date.UTC(year, index + 1, 1) / 1000 };
}

export function rankingsUrl(scope: Scope, find: string | null = null): string {
  const parts: string[] = [];
  if (scope.view === "teams") parts.push("view=teams");
  if (scope.period === "all") parts.push("period=all");
  if (scope.collection !== null) parts.push("collection=" + encodeURIComponent(scope.collection));
  if (find !== null && scope.view === "people") parts.push("find=" + encodeURIComponent(find));
  return "/progress" + (parts.length ? "?" + parts.join("&") : "") + "#people";
}

function gap(ranking: Entry[], points: number): number | undefined {
  const index = ranking.findIndex(entry => entry.points === points);
  if (index <= 0) return undefined;
  return ranking[index - 1].points - points;
}

type Target = {
  period: Period; collection: string | null; at: number; opened?: readonly Kind[]; kept?: Kept | null;
} & ({ person: string } | { handle: string } | { team: string });

function blank(scope: Scope, status: Placing["status"], at: number, asOf: number | null): Placing {
  return { status, boards: {}, kinds: {}, season: seasonOf(at), asOf, url: rankingsUrl(scope) };
}

export async function placing(db: D1Database, target: Target): Promise<Placing> {
  const scope: Scope = {
    view: "team" in target ? "teams" : "people",
    period: target.period,
    collection: target.collection,
  };
  const provided = target.kept && target.kept.month !== utcMonth(target.at) ? undefined : target.kept;
  const opened = target.opened ?? openedKinds;
  let id: string | null = null;
  try {
    if ("team" in target) {
      id = await db.prepare("SELECT id FROM teams WHERE id = ?").bind(target.team).first<string>("id");
    } else if ("handle" in target) {
      const handle = normaliseHandle(target.handle);
      id = handle === null ? null : await db.prepare(
        "SELECT id FROM people WHERE handle = ? AND deleted_at IS NULL AND project = 0",
      ).bind(handle).first<string>("id");
    } else {
      id = await db.prepare(
        "SELECT id FROM people WHERE id = ? AND deleted_at IS NULL AND project = 0",
      ).bind(target.person).first<string>("id");
    }
  } catch {
    return blank(scope, "unavailable", target.at, (provided !== undefined ? provided : fresh(target.at))?.asOf ?? null);
  }
  if (!id) return blank(scope, "unknown", target.at, (provided !== undefined ? provided : fresh(target.at))?.asOf ?? null);

  const kept = provided !== undefined ? provided : await readBoards(db, target.at);
  if (!kept) return blank(scope, "unavailable", target.at, null);

  const built = buildBoards(kept, scope, opened);
  const boardsOut: Placing["boards"] = {};
  for (const board of built) {
    if (!board.open) continue;
    const entry = board.ranking.find(item => item.id === id);
    if (!entry) continue;
    const placed: { place: number; points: number; toNext?: number } = { place: entry.place, points: entry.points };
    if (board.id === "overall") {
      const toNext = gap(board.ranking, entry.points);
      if (toNext !== undefined) placed.toNext = toNext;
    }
    boardsOut[board.id] = placed;
  }

  const result = blank(scope, Object.keys(boardsOut).length ? "placed" : "no_place", target.at, kept.asOf);
  if (result.status !== "placed") return result;
  result.boards = boardsOut;
  const openSet = new Set<string>(opened);
  for (const row of kept.rows) {
    if (row.this_month !== (scope.period === "month" ? 1 : 0)) continue;
    const rowId = scope.view === "people" ? (row.deleted ? null : row.person) : row.team;
    if (rowId !== id || !openSet.has(row.work) || !kindCounts(row.work, row.collection, scope.collection)) continue;
    const work = row.work as Kind;
    const current = result.kinds[work] ?? { points: 0, units: 0 };
    current.points += row.points;
    current.units += row.units;
    if (current.points > 0) result.kinds[work] = current;
  }
  return result;
}
