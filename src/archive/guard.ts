export function archiveProject(db: D1Database, id: string) {
  return db.prepare(`SELECT id, state, data FROM projects
    WHERE id = ? AND kind = 'collection' AND state IN ('open', 'paused')`)
    .bind(id).first<{ id: string; state: "open" | "paused"; data: string }>();
}
