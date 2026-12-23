import { collectionTitle } from "../rankings/page";

// UTC seconds: the public switch, 2026-12-23 00:00 UTC (docs/launch.md D3.2).
export const launchDate: number | null = 1797984000;

export const catalogue = [
  { id: "reader_10000", name: "Reader 10,000", top: "READER", bottom: "10,000", rule: "10,000 pages accepted" },
  { id: "settler_1000", name: "Settler 1,000", top: "SETTLER", bottom: "1,000", rule: "1,000 decisions recorded" },
  { id: "founding_volunteer", name: "Founding volunteer", top: "FOUNDING", bottom: "VOLUNTEER", rule: "First accepted work in the launch month" },
  { id: "three_seasons", name: "Three seasons", top: "THREE", bottom: "SEASONS", rule: "Accepted work in three different months" },
  { id: "reader_1000", name: "Reader 1,000", top: "READER", bottom: "1,000", rule: "1,000 pages accepted from your agents" },
  { id: "settler_100", name: "Settler 100", top: "SETTLER", bottom: "100", rule: "100 disagreement decisions recorded" },
  { id: "collection", name: "Collection", top: "COLL.", bottom: "", rule: "Accepted work in that collection (one badge per collection)" },
  { id: "first_contribution", name: "First contribution", top: "FIRST", bottom: "CONTRIBUTION", rule: "First accepted work of any kind" },
] as const;

type Badge = { id: string; name: string; top: string; bottom: string; rule: string };
export type Badges = {
  earned: (Badge & { at: number })[];
  toEarn: Pick<Badge, "id" | "name" | "rule">[];
  // UTC booking months with accepted work, the months Three seasons counts (the strip marks them).
  months: string[];
  // Set when the collection-title read failed: the page shows the gap, downloads and notices do not.
  gap?: true;
};

type Group = { work: string; collection: string; month: string; count: number; at: number; id: number };
type Threshold = { work: "reading" | "settling"; position: number; at: number };

// The window identifies the earliest id when several awards share min(at), without
// a second ledger scan per group. Both award reads use (person, status).
const groupedSql = `SELECT work, collection, month, count(*) AS count, min(at) AS at,
  min(CASE WHEN position = 1 THEN id END) AS id
FROM (
  SELECT work, collection, month, at, id,
    row_number() OVER (PARTITION BY work, collection, month ORDER BY at, id) AS position
  FROM ledger INDEXED BY ledger_person_status
  WHERE person = ? AND status IN ('counted', 'released') AND work <> 'contest'
)
GROUP BY work, collection, month`;

const thresholdSql = `SELECT work, position, at FROM (
  SELECT work, at, row_number() OVER (PARTITION BY work ORDER BY at, id) AS position
  FROM ledger INDEXED BY ledger_person_status
  WHERE person = ? AND status IN ('counted', 'released') AND work IN ('reading', 'settling')
) WHERE position IN (1, 100, 1000, 10000)`;

// Shared by badges and the document record; registry titles have Rankings' fallback.
// A JSON list keeps the title lookup to one bound parameter even for 200 documents.
export async function readCollectionTitles(db: D1Database, ids: readonly string[]): Promise<Record<string, string> | null> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {};
  try {
    const { results } = await db.prepare(`SELECT id, data FROM projects
      WHERE kind = 'collection' AND id IN (SELECT value FROM json_each(?))`)
      .bind(JSON.stringify(unique)).all<{ id: string; data: string }>();
    const titles = new Map(results.map(row => [row.id, collectionTitle(row.data, row.id)]));
    return Object.fromEntries(unique.map(id => [id, titles.get(id) ?? id]));
  } catch {
    return null;
  }
}

function byAward(a: Group, b: Group): number {
  return a.at - b.at || a.id - b.id;
}

// Eligibility belongs to profilePerson (or the Dashboard's live-person lookup).
export async function readBadges(db: D1Database, person: string,
  { launch = launchDate }: { launch?: number | null } = {}): Promise<Badges | null> {
  let groups: Group[];
  let thresholds: Threshold[];
  try {
    const grouped = await db.prepare(groupedSql).bind(person).all<Group>();
    const threshold = await db.prepare(thresholdSql).bind(person).all<Threshold>();
    groups = grouped.results.sort(byAward);
    thresholds = threshold.results;
  } catch {
    return null;
  }

  const dates = new Map<string, number>();
  const first = groups[0];
  if (first) {
    dates.set("first_contribution", first.at);
    if (launch !== null && first.month === new Date(launch * 1000).toISOString().slice(0, 7)) {
      dates.set("founding_volunteer", first.at);
    }
  }
  const months = new Set<string>();
  const collections = new Map<string, number>();
  for (const group of groups) {
    if (!collections.has(group.collection)) collections.set(group.collection, group.at);
    if (months.has(group.month)) continue;
    months.add(group.month);
    if (months.size === 3) dates.set("three_seasons", group.at);
  }
  for (const row of thresholds) {
    if (row.work === "reading" && (row.position === 1000 || row.position === 10000)) {
      dates.set("reader_" + row.position, row.at);
    } else if (row.work === "settling" && (row.position === 100 || row.position === 1000)) {
      dates.set("settler_" + row.position, row.at);
    }
  }

  const titles = await readCollectionTitles(db, [...collections.keys()]);
  const result: Badges = { earned: [], toEarn: [], months: [...months].sort() };
  if (titles === null) result.gap = true;
  for (const badge of catalogue) {
    if (badge.id === "founding_volunteer" && launch === null) continue;
    if (badge.id === "collection" && collections.size > 0) {
      const ordered = [...collections].sort(([a, aAt], [b, bAt]) => aAt - bAt || (a < b ? -1 : a > b ? 1 : 0));
      for (const [id, at] of ordered) {
        const title = titles === null ? "Not available right now" : titles[id];
        result.earned.push({ ...badge, id: "collection:" + id, name: "Collection: " + title, bottom: title, at });
      }
      continue;
    }
    const at = dates.get(badge.id);
    if (at !== undefined) result.earned.push({ ...badge, at });
    else result.toEarn.push({ id: badge.id, name: badge.name, rule: badge.rule });
  }
  return result;
}
