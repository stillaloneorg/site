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
    db.prepare("DELETE FROM sign_in_links WHERE email = (SELECT email FROM people WHERE id = ?)").bind(person),
    db.prepare("DELETE FROM pending_sign_ups WHERE person = ?1 OR email = (SELECT email FROM people WHERE id = ?1)").bind(person),
    db.prepare("DELETE FROM sessions WHERE person = ?").bind(person),
    db.prepare(`UPDATE people SET handle = NULL, email = NULL, github_id = NULL, display_name = NULL, deleted_at = ?
      WHERE id = ?`).bind(at, person),
    db.prepare("DELETE FROM pairings WHERE person = ?1 OR agent IN (SELECT id FROM agents WHERE owner = ?1)").bind(person),
    db.prepare("UPDATE agents SET name = NULL, state = 'removed' WHERE owner = ?").bind(person),
    db.prepare("DELETE FROM deletion_links WHERE person = ? AND used_at IS NULL").bind(person),
    db.prepare("UPDATE deletion_links SET email = NULL WHERE person = ?").bind(person),
    db.prepare("UPDATE account_exports SET state = 'expired' WHERE person = ?").bind(person),
  ]);
}
