import { write } from "./write";

// SQL for the effective team of people AS p at the given timestamp expression.
export function effectiveTeam(at: string) {
  return `CASE WHEN ${at} >= p.team_next_from THEN p.team_next ELSE p.team END`;
}

// Start with the person's primary key; membership probes use the two team indexes.
export function foundedTeamWithMembers(db: D1Database, person: string, at = Math.floor(Date.now() / 1000)) {
  return db.prepare(`SELECT t.id, t.name FROM people p JOIN teams t ON t.id = ${effectiveTeam("?2")}
    WHERE p.id = ?1 AND t.founder = p.id AND t.closed_at IS NULL
      AND EXISTS (SELECT 1 FROM people other WHERE other.deleted_at IS NULL AND other.id != p.id
        AND ((other.team = t.id AND (other.team_next_from IS NULL OR other.team_next_from > ?2))
          OR (other.team_next = t.id AND other.team_next_from <= ?2))) LIMIT 1`)
    .bind(person, at).first<{ id: string; name: string }>();
}

export async function deleteAccount(db: D1Database, { person, at = Math.floor(Date.now() / 1000) }: {
  person: string; at?: number;
}) {
  const key = `delete:${person}`;
  try {
    return await write(db, "account", key, [
      db.prepare(`INSERT INTO events (at, kind, action, idem_key, person, team)
        VALUES (?1, 'account', 'deleted', (SELECT ?2 FROM people AS p WHERE p.id = ?3
          AND NOT EXISTS (SELECT 1 FROM teams t WHERE t.id = ${effectiveTeam("?1")}
            AND t.founder = p.id AND t.closed_at IS NULL
            AND EXISTS (SELECT 1 FROM people other WHERE other.deleted_at IS NULL AND other.id != p.id
              AND ((other.team = t.id AND (other.team_next_from IS NULL OR other.team_next_from > ?1))
                OR (other.team_next = t.id AND other.team_next_from <= ?1))))), ?3,
          (SELECT ${effectiveTeam("?1")} FROM people AS p WHERE p.id = ?3))
        RETURNING id, at`).bind(at, key, person),
      db.prepare(`UPDATE teams SET closed_at = ?1, invite = NULL
        WHERE id = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ?2)
          AND founder = ?3 AND closed_at IS NULL`).bind(at, key, person),
      db.prepare(`UPDATE people SET team_next = NULL, team_next_from = NULL
        WHERE team_next = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ?2)
          AND team_next_from > ?1 AND EXISTS (SELECT 1 FROM teams
            WHERE id = people.team_next AND founder = ?3 AND closed_at = ?1)`)
        .bind(at, key, person),
      db.prepare(`UPDATE team_requests SET answer = 'closed', answered_at = ?1
        WHERE team = (SELECT team FROM events WHERE kind = 'account' AND idem_key = ?2)
          AND answer IS NULL AND EXISTS (SELECT 1 FROM teams
            WHERE id = team_requests.team AND founder = ?3 AND closed_at = ?1)`)
        .bind(at, key, person),
      db.prepare(`UPDATE people SET team = NULL, team_next = NULL, team_next_from = NULL,
        team_since = NULL, left_team = NULL, left_at = NULL
        WHERE id = ?1 AND EXISTS (SELECT 1 FROM events WHERE kind = 'account' AND idem_key = ?2)`)
        .bind(person, key),
      db.prepare(`DELETE FROM team_requests WHERE person = ?1
        AND EXISTS (SELECT 1 FROM events WHERE kind = 'account' AND idem_key = ?2)`).bind(person, key),
      db.prepare("DELETE FROM sign_in_links WHERE email = (SELECT email FROM people WHERE id = ?)").bind(person),
      db.prepare("DELETE FROM pending_sign_ups WHERE person = ?1 OR email = (SELECT email FROM people WHERE id = ?1)").bind(person),
      db.prepare("DELETE FROM sessions WHERE person = ?").bind(person),
      db.prepare(`UPDATE people SET handle = NULL, email = NULL, github_id = NULL, display_name = NULL, line = NULL, links = NULL, deleted_at = ?
        WHERE id = ?`).bind(at, person),
      db.prepare("DELETE FROM pairings WHERE person = ?1 OR agent IN (SELECT id FROM agents WHERE owner = ?1)").bind(person),
      db.prepare("UPDATE agents SET name = NULL, state = 'removed' WHERE owner = ?").bind(person),
      db.prepare("DELETE FROM deletion_links WHERE person = ? AND used_at IS NULL").bind(person),
      db.prepare("UPDATE deletion_links SET email = NULL WHERE person = ?").bind(person),
      db.prepare("UPDATE account_exports SET state = 'expired' WHERE person = ?").bind(person),
    ]);
  } catch (error) {
    if (await foundedTeamWithMembers(db, person, at)) throw new Error("founder_with_members");
    throw error;
  }
}
