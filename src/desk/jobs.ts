import { exportDesk } from "./export";
import { publishTotals } from "./totals";

export async function runJob(db: D1Database, job: "totals" | "export", at: number, work: () => Promise<number>) {
  const attempt = await db.prepare(`INSERT INTO job_runs (job, last_attempt) VALUES (?, ?)
    ON CONFLICT(job) DO UPDATE SET last_attempt = excluded.last_attempt, outcome = NULL, items_changed = NULL, note = NULL
    WHERE excluded.last_attempt >= job_runs.last_attempt`).bind(job, at).run();
  if (!attempt.meta.changes) return;

  try {
    const changed = await work();
    // An older success can finish during a newer attempt. Keep the newer attempt's outcome.
    await db.prepare(`UPDATE job_runs SET last_success = ?1,
      outcome = iif(last_attempt = ?1, 'ok', outcome),
      items_changed = iif(last_attempt = ?1, ?2, items_changed),
      note = iif(last_attempt = ?1, NULL, note)
      WHERE job = ?3 AND (last_success IS NULL OR last_success <= ?1)`).bind(at, changed, job).run();
  } catch (error) {
    const note = error instanceof Error && error.message ? error.message.slice(0, 160) : "Job failed";
    await db.prepare(`UPDATE job_runs SET outcome = 'failed', items_changed = NULL, note = ?
      WHERE job = ? AND last_attempt = ?`).bind(note, job, at).run();
    throw error;
  }
}

export function scheduled(controller: ScheduledController, env: Cloudflare.StagingEnv | Cloudflare.ProductionEnv, ctx: ExecutionContext) {
  const at = Math.floor(controller.scheduledTime / 1000);
  switch (controller.cron) {
    case "* * * * *":
      ctx.waitUntil(runJob(env.DB, "totals", at, () => publishTotals(env.DB, at)));
      break;
    case "0 2 * * *":
      ctx.waitUntil(runJob(env.DB, "export", at, () => exportDesk(env.DB, env.EXPORTS, at)));
      break;
  }
}
