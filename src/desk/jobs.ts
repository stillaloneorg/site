// The registry sync's own note on an ok run that has more commits to read.
export const catchingUp = "catching up";

export async function runJob(db: D1Database, job: "totals" | "export" | "registry" | "leases" | "resettle" | "publication" | "science" | "stamps" | "collections" | "hours" | "copies" | "discovery" | "contests" | "pairs", at: number, work: () => Promise<number>) {
  // A registry run is skipped while the one before it still works: overlapping runs of a large index merge
  // overloaded D1 on 22 December 2026. A run that left no outcome stops counting after 15 minutes, a cron's limit.
  const started = await db.prepare(`INSERT INTO job_runs (job, last_attempt) VALUES (?1, ?2)
    ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, outcome = NULL, items_changed = NULL, note = NULL
      WHERE excluded.job <> 'registry' OR job_runs.outcome IS NOT NULL OR job_runs.last_attempt NOT BETWEEN ?2 - 899 AND ?2 - 1
    RETURNING job`)
    .bind(job, at).first();
  if (!started) return;

  try {
    const changed = await work();
    await db.prepare(`UPDATE job_runs SET last_success = ?, outcome = 'ok', items_changed = ?,
      note = CASE WHEN note = ? THEN note END WHERE job = ?`).bind(at, changed, catchingUp, job).run();
  } catch (error) {
    const note = error instanceof Error && error.message ? error.message.slice(0, 160) : "Job failed";
    await db.prepare(`UPDATE job_runs SET outcome = 'failed', items_changed = NULL, note = ?
      WHERE job = ?`).bind(note, job).run();
    throw error;
  }
}
