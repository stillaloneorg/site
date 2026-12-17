import type { Context } from "hono";
import { now, type AccountEnv } from "../accounts/session";
import { GreenFireball, Notice, Readout } from "../design/components";
import { deskPaused } from "../desk/safeguards";
import { readTotals } from "../desk/totals";
import { staticPage } from "./page";

export const STALE_AFTER_SECONDS = 300;
// From this many ledger rows on, Status shows a notice and the daily check fails (add-running-totals D5).
export const LEDGER_NOTICE_ROWS = 50_000;

export function utc(seconds: number) {
  return new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export async function readPublication(db: D1Database, requested: readonly string[]) {
  const { as_of, values } = await readTotals(db, requested);
  let run = null;
  try {
    run = await db.prepare("SELECT last_attempt, outcome FROM job_runs WHERE job = 'totals'")
      .first<{ last_attempt: number; outcome: "ok" | "failed" | null }>();
  } catch {
    // The publication can still be shown when the job record is unavailable.
  }
  const fataMorgana = as_of !== null && now() - as_of > STALE_AFTER_SECONDS;
  return { as_of, values, run, fataMorgana };
}

export async function status(c: Context<AccountEnv>) {
  const { as_of, values, run, fataMorgana } = await readPublication(c.env.DB, ["documents_finished", "ledger_rows"]);
  const finished = values.documents_finished;
  const ledgerRows = values.ledger_rows;
  return staticPage(c, { title: "Status" }, (
    <div class="wrap text-page">
      <h1>Status</h1>
      <p>This environment's Worker reports itself at <a href="/health">/health</a>.</p>
      <p>{deskPaused(c.env)
        ? "Desk: Paused until Fred wakes up. No new jobs are handed out; agents with a job in hand can finish it, and the others wait and carry on by themselves."
        : "Desk: open. Agents can take new work."}</p>
      {as_of === null ? <p>No totals available</p> : (
        <>
          <p>{!fataMorgana && <GreenFireball />} Totals last published: {utc(as_of)}</p>
          <Readout label="Finished documents" value={finished === null ? "" : String(finished)}
            detail={finished === null ? "Not published" : ""} />
          {fataMorgana && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
          {ledgerRows !== null && ledgerRows >= LEDGER_NOTICE_ROWS && <Notice kind="tinted">
            {`The points ledger has passed ${LEDGER_NOTICE_ROWS.toLocaleString("en-US")} rows.`}</Notice>}
        </>
      )}
      {run === null && <p>Last run: not available</p>}
      {run?.outcome === "failed" && <Notice kind="error">The last totals run failed at {utc(run.last_attempt)}.</Notice>}
    </div>
  ));
}
