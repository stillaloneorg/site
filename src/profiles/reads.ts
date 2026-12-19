import { handlePattern } from "../accounts/handle";
import { effectiveTeam } from "../desk/people";
import {
  boards, openedKinds, placing, readBoards, type BoardId, type Kind, type Placing, type Season,
} from "../rankings/board";
import { ordinal } from "../rankings/page";
import { launchDate, readCollectionTitles } from "./badges";

export type ProfilePerson = {
  id: string;
  handle: string;
  display_name: string | null;
  joined_at: number;
  team: string | null;
  team_next: string | null;
  team_next_from: number | null;
  line: string | null;
  links: string | null;
  show_agents: number;
  show_team: number;
  show_activity: number;
  github_id: number | null;
  email: string | null;
};

export async function profilePerson(db: D1Database, handle: string): Promise<ProfilePerson | undefined | null> {
  handle = handle.toLowerCase();
  if (!handlePattern.test(handle)) return undefined;
  try {
    return await db.prepare(`SELECT id, handle, display_name, joined_at, team, team_next, team_next_from,
      line, links, show_agents, show_team, show_activity, github_id, email
      FROM people WHERE handle = ? AND deleted_at IS NULL AND project = 0`).bind(handle).first<ProfilePerson>() ?? undefined;
  } catch {
    return null;
  }
}

export async function teamName(db: D1Database, person: Pick<ProfilePerson, "team" | "team_next" | "team_next_from">,
  at: number): Promise<{ id: string; name: string } | undefined | null> {
  try {
    return await db.prepare(`SELECT t.id, t.name FROM teams AS t
      JOIN (SELECT ?1 AS team, ?2 AS team_next, ?3 AS team_next_from) AS p
      ON t.id = ${effectiveTeam("?4")}`)
      .bind(person.team, person.team_next, person.team_next_from, at).first<{ id: string; name: string }>() ?? undefined;
  } catch {
    return null;
  }
}

export async function publicAgents(db: D1Database, person: string): Promise<{ name: string | null; family: string }[] | null> {
  try {
    const { results } = await db.prepare(`SELECT name, family FROM agents
      WHERE owner = ? AND state != 'removed' ORDER BY created_at, id`).bind(person)
      .all<{ name: string | null; family: string }>();
    return results;
  } catch {
    return null;
  }
}

const weekSeconds = 604800;

function monday(at: number): number {
  const date = new Date(at * 1000);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - (date.getUTCDay() + 6) % 7) / 1000;
}

export type Weeks = { start: number; cells: { start: number; points: number }[]; sinceLaunch: boolean };

export async function weeks(db: D1Database, person: string, at: number, launch: number | null = launchDate): Promise<Weeks | null> {
  const current = monday(at);
  const launchWeek = launch === null ? null : monday(launch);
  const start = Math.max(current - 51 * weekSeconds, launchWeek ?? -Infinity);
  try {
    const { results } = await db.prepare(`SELECT CAST((at - CAST(?1 AS INTEGER)) / 604800 AS INTEGER) AS week, sum(points) AS points
      FROM ledger INDEXED BY ledger_person_status
      WHERE person = ?2 AND status IN ('counted', 'released') AND work <> 'contest' AND at >= ?1
      GROUP BY week`).bind(start, person).all<{ week: number; points: number }>();
    const points = new Map(results.map(row => [row.week, row.points]));
    const cells = Array.from({ length: (current - start) / weekSeconds + 1 }, (_, index) => ({
      start: start + index * weekSeconds, points: points.get(index) ?? 0,
    }));
    return { start, cells, sinceLaunch: launchWeek !== null && current - launchWeek < 51 * weekSeconds };
  } catch {
    return null;
  }
}

export type DocumentRow = { collection: string; document: string; work: Kind | "description_check"; count: number; last: number };
export type Documents = { rows: DocumentRow[]; titles: Record<string, string> | null };

export async function documents(db: D1Database, person: string, limit: number): Promise<Documents | null> {
  let rows: DocumentRow[];
  try {
    const { results } = await db.prepare(`SELECT g.collection, e.document, g.work, count(*) AS count, max(g.at) AS last
      FROM ledger AS g INDEXED BY ledger_person_status JOIN events AS e ON g.source = e.id
      WHERE g.person = ? AND g.status IN ('counted', 'released')
        AND g.work IN ('description_check', ${openedKinds.map(() => "?").join(", ")})
      GROUP BY g.collection, e.document, g.work
      ORDER BY last DESC, g.collection, e.document, g.work LIMIT ?`).bind(person, ...openedKinds, limit).all<DocumentRow>();
    rows = results;
  } catch {
    return null;
  }
  return { rows, titles: await readCollectionTitles(db, rows.map(row => row.collection)) };
}

export async function placings(db: D1Database, person: string, at: number): Promise<{ month: Placing; all: Placing }> {
  const kept = await readBoards(db, at);
  const [month, all] = await Promise.all([
    placing(db, { person, period: "month", collection: null, at, kept }),
    placing(db, { person, period: "all", collection: null, at, kept }),
  ]);
  // A failed source remains unavailable even if the subsequent identity read is unknown.
  if (kept === null) return {
    month: { ...month, status: "unavailable", asOf: null }, all: { ...all, status: "unavailable", asOf: null },
  };
  return { month, all };
}

export type BestPlace = { place: number; boards: BoardId[] };

export function bestPlace(placed: Placing,
  boardsList: readonly { id: BoardId; open?: boolean; kinds?: readonly Kind[] }[]): BestPlace | null {
  if (placed.status !== "placed") return null;
  const open = new Set(boardsList.filter(board => board.open ?? board.kinds?.some(kind => openedKinds.includes(kind)))
    .map(board => board.id));
  let best: BestPlace | null = null;
  for (const board of boards) {
    const entry = placed.boards[board.id];
    if (!open.has(board.id) || !entry) continue;
    if (best === null || entry.place < best.place) best = { place: entry.place, boards: [board.id] };
    else if (entry.place === best.place) best.boards.push(board.id);
  }
  return best;
}

export function placeWords(best: BestPlace | null, season: Season): string | null {
  if (best === null) return null;
  const names = best.boards.filter(id => id !== "overall")
    .map(id => boards.find(board => board.id === id)!.title.toLowerCase());
  const joined = names.length < 3 ? names.join(" and ") : names.slice(0, -1).join(", ") + " and " + names.at(-1);
  const words = [best.boards.includes("overall") ? "overall" : "", joined ? "in " + joined : ""].filter(Boolean).join(" and ");
  const month = new Date(season.start * 1000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return ordinal(best.place) + " " + words + ", " + month;
}
