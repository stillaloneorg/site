import { write } from "./write";

// SQL for the effective team of people AS p at the given timestamp expression.
export function effectiveTeam(at: string) {
  return `CASE WHEN ${at} >= p.team_next_from THEN p.team_next ELSE p.team END`;
}

export function deleteAccount(db: D1Database, { person, at = Math.floor(Date.now() / 1000) }: {
  person: string; at?: number;
}) {
  const key = `delete:${person}`;
  return write(db, "account", key, [
    db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team)
      VALUES (?1, 'account', 'deleted', (SELECT ?2 FROM people WHERE id = ?3), ?3,
        (SELECT ${effectiveTeam("?1")} FROM people AS p WHERE p.id = ?3))
      RETURNING id, at`).bind(at, key, person),
    db.prepare(`UPDATE people SET handle = NULL, email = NULL, display_name = NULL, deleted_at = ?
      WHERE id = ?`).bind(at, person),
  ]);
}
