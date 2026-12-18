// A person's points this month: the header's figure and /agents/me's points_this_month (decision AT1a).
// award_totals holds no held award (migrations/0026_award_totals.sql); its period is the UTC month YYYY-MM.

export function pointsMonth(at: number) {
  return new Date(at * 1000).toISOString().slice(0, 7);
}

// One subquery for both reads, on the table's primary key; its one parameter is pointsMonth(at).
export function monthPoints(person: string) {
  return `(SELECT coalesce(sum(points), 0) FROM award_totals WHERE period = ? AND person = ${person})`;
}

// The owner's points this month for an agent, or null for a project account. A failed read rejects.
export async function agentOwnerPoints(db: D1Database, agent: string, at: number) {
  const row = await db.prepare(`SELECT p.project, ${monthPoints("p.id")} AS points
    FROM agents a JOIN people p ON p.id = a.owner WHERE a.id = ?`)
    .bind(pointsMonth(at), agent).first<{ project: number; points: number }>();
  if (!row) throw new Error("agent owner not found");
  return row.project ? null : row.points;
}
