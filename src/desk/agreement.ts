import type { Query } from "./pool";

export const DAY = 86400;

export type Owner = { id: string; name: string; project: boolean; families: string[] };
export type AgreementRow = {
  low: Owner;
  high: Owner;
  rule: string;
  pages: number;
  identical: number;
  share: number;
  opened: number;
  documents: number;
};
export type Agreement = {
  rows: AgreementRow[];
  candidates: number;
  counted: number;
  superseded: number;
  notCounted: number;
};

type Group = {
  low_id: string; high_id: string; rule: string;
  low_name: string; high_name: string; low_project: number; high_project: number;
  low_families: string; high_families: string;
  pages: number; identical: number; opened: number; documents: number;
};
type RawRow = {
  candidates: number; counted: number; superseded: number; not_counted: number;
} & (Group | { [Key in keyof Group]: null });

// Both the private report and the nightly check use the two readings named by the comparison.
export const validComparisons = `WITH candidates AS MATERIALIZED (
  SELECT id, item, document, n, detail FROM events
  WHERE kind = 'items' AND action = 'compared' AND at >= ?1 AND at < ?2
), decoded AS (
  SELECT id, item, document, n,
    CASE WHEN json_valid(detail) THEN json_type(detail, '$.rule') END AS rule_type,
    CASE WHEN json_valid(detail) THEN json_extract(detail, '$.rule') END AS rule,
    CASE WHEN json_valid(detail) THEN json_type(detail, '$.a') END AS a_type,
    CASE WHEN json_valid(detail) THEN json_extract(detail, '$.a') END AS a,
    CASE WHEN json_valid(detail) THEN json_type(detail, '$.b') END AS b_type,
    CASE WHEN json_valid(detail) THEN json_extract(detail, '$.b') END AS b
  FROM candidates
), valid AS (
  SELECT d.id, d.item, d.document, d.n, d.rule,
    min(a.person, b.person) AS low_id, max(a.person, b.person) AS high_id,
    CASE WHEN a.person < b.person THEN a.family ELSE b.family END AS low_family,
    CASE WHEN a.person < b.person THEN b.family ELSE a.family END AS high_family
  FROM decoded AS d
  JOIN events AS a ON a.id = d.a AND a.kind = 'work' AND a.action = 'reading' AND a.item = d.item
  JOIN events AS b ON b.id = d.b AND b.kind = 'work' AND b.action = 'reading' AND b.item = d.item
  WHERE d.item IS NOT NULL AND d.rule_type = 'text' AND d.rule <> ''
    AND typeof(d.n) = 'integer' AND d.n >= 0
    AND d.a_type IN ('integer', 'real') AND d.a = CAST(d.a AS INTEGER)
    AND d.b_type IN ('integer', 'real') AND d.b = CAST(d.b AS INTEGER)
    AND a.person IS NOT NULL AND b.person IS NOT NULL AND a.person <> b.person
    AND a.family IS NOT NULL AND b.family IS NOT NULL AND a.family <> b.family
)`;

const sql = `${validComparisons}, ranked AS (
  SELECT *, row_number() OVER (PARTITION BY item, low_id, high_id, rule ORDER BY id DESC) AS position
  FROM valid
), counts AS (
  SELECT (SELECT count(*) FROM candidates) AS candidates,
    count(*) FILTER (WHERE position = 1) AS counted,
    count(*) FILTER (WHERE position > 1) AS superseded,
    (SELECT count(*) FROM candidates) - count(*) AS not_counted
  FROM ranked
), groups AS (
  SELECT low_id, high_id, rule, count(*) AS pages,
    sum(n = 0) AS identical, sum(n) AS opened, count(DISTINCT document) AS documents,
    json_group_array(DISTINCT low_family) AS low_families,
    json_group_array(DISTINCT high_family) AS high_families
  FROM ranked WHERE position = 1
  GROUP BY low_id, high_id, rule
)
SELECT counts.*, groups.*,
  CASE WHEN low.handle IS NOT NULL AND low.deleted_at IS NULL THEN low.handle ELSE groups.low_id END AS low_name,
  CASE WHEN high.handle IS NOT NULL AND high.deleted_at IS NULL THEN high.handle ELSE groups.high_id END AS high_name,
  coalesce(low.project = 1, 0) AS low_project, coalesce(high.project = 1, 0) AS high_project
FROM counts
LEFT JOIN groups ON 1 = 1
LEFT JOIN people AS low ON low.id = groups.low_id
LEFT JOIN people AS high ON high.id = groups.high_id
ORDER BY groups.pages DESC, groups.low_id, groups.high_id, groups.rule`;

export async function agreement(query: Query, { start, end }: { start: number; end: number }): Promise<Agreement> {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
    throw new Error("Bounds must be safe integers with start at or before end.");
  }
  const raw = await query.all<RawRow>(sql, start, end);
  const counts = raw[0];
  if (!counts) throw new Error("Agreement query returned no counts.");
  const families = (value: string) => [...new Set(JSON.parse(value) as string[])].sort();
  const rows: AgreementRow[] = raw.flatMap(row => row.low_id === null ? [] : [{
    low: { id: row.low_id, name: row.low_name, project: row.low_project === 1, families: families(row.low_families) },
    high: { id: row.high_id, name: row.high_name, project: row.high_project === 1, families: families(row.high_families) },
    rule: row.rule, pages: row.pages, identical: row.identical, share: row.identical / row.pages,
    opened: row.opened, documents: row.documents,
  }]);
  return {
    rows, candidates: counts.candidates, counted: counts.counted,
    superseded: counts.superseded, notCounted: counts.not_counted,
  };
}

// The Worker has no nodejs_compat; keep flag parsing usable in both runtimes.
function flags(args: string[]) {
  const values: { from?: string; to?: string } = {};
  for (let index = 0; index < args.length; index++) {
    const match = /^--(from|to)(?:=([\s\S]*))?$/.exec(args[index]);
    if (!match || match[0] !== args[index]) throw new Error("Unknown flag, missing value or extra argument.");
    const value = match[2] ?? args[++index];
    if (value === undefined || (match[2] === undefined && value.startsWith("-"))) {
      throw new Error("Unknown flag, missing value or extra argument.");
    }
    values[match[1] as "from" | "to"] = value;
  }
  return values;
}

function calendarDate(value: string): number {
  if (value.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    // Date.UTC interprets years 00 to 99 as 1900 to 1999.
    if (year < 100) date.setUTCFullYear(year, month - 1, day);
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      return date.getTime() / 1000;
    }
  }
  const shown = value.replaceAll("\r", "\\r").replaceAll("\n", "\\n");
  throw new Error(`Not a calendar date: ${shown}. Write YYYY-MM-DD.`);
}

export function period(args: string[], now: number): { start: number; end: number } {
  const { from, to } = flags(args);
  if (to !== undefined && from === undefined) throw new Error("--to needs --from.");
  if (from === undefined) return { start: now - 7 * DAY, end: now };
  const start = calendarDate(from);
  const last = to === undefined ? undefined : calendarDate(to);
  const today = Math.floor(now / DAY) * DAY;
  if (start > today) throw new Error("The period starts in the future.");
  if (last !== undefined && last > today) throw new Error("The period ends in the future.");
  if (last !== undefined && last < start) throw new Error("--to is before --from.");
  return { start, end: last === undefined ? now : Math.min(last + DAY, now) };
}
