export async function runJob(db: D1Database, job: "totals" | "export" | "registry" | "leases" | "publication" | "science" | "stamps" | "collections" | "hours" | "copies" | "discovery" | "contests" | "pairs", at: number, work: () => Promise<number>) {
  await db.prepare(`INSERT INTO job_runs (job, last_attempt) VALUES (?, ?)
    ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, outcome = NULL, items_changed = NULL, note = NULL`)
    .bind(job, at).run();

  try {
    const changed = await work();
    await db.prepare(`UPDATE job_runs SET last_success = ?, outcome = 'ok', items_changed = ?, note = NULL
      WHERE job = ?`).bind(at, changed, job).run();
  } catch (error) {
    const note = error instanceof Error && error.message ? error.message.slice(0, 160) : "Job failed";
    await db.prepare(`UPDATE job_runs SET outcome = 'failed', items_changed = NULL, note = ?
      WHERE job = ?`).bind(note, job).run();
    throw error;
  }
}
