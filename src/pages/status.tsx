import type { Context } from "hono";
import { now, type AccountEnv } from "../accounts/session";
import { LiveDot, Notice, Readout } from "../design/components";
import { readTotals } from "../desk/totals";
import { staticPage } from "./page";

export const STALE_AFTER_SECONDS = 300;

function utc(seconds: number) {
  return new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export async function status(c: Context<AccountEnv>) {
  const db = c.env.DB;
  const { as_of, values } = await readTotals(db, ["documents_finished"]);
  let run = null;
  try {
    run = await db.prepare("SELECT last_attempt, outcome FROM job_runs WHERE job = 'totals'")
      .first<{ last_attempt: number; outcome: "ok" | "failed" | null }>();
  } catch {
    // The publication can still be shown when the job record is unavailable.
  }
  const stale = as_of !== null && now() - as_of > STALE_AFTER_SECONDS;
  const finished = values.documents_finished;
  return staticPage(c, { title: "Status" }, (
    <div class="wrap text-page">
      <h1>Status</h1>
      <p>This environment's Worker reports itself at <a href="/health">/health</a>.</p>
      {as_of === null ? <p>No totals available</p> : (
        <>
          <p>{!stale && <LiveDot />} Totals last published: {utc(as_of)}</p>
          <Readout label="Finished documents" value={finished === null ? "" : String(finished)}
            detail={finished === null ? "Not published" : ""} />
          {stale && <Notice kind="tinted">These totals are more than five minutes old.</Notice>}
        </>
      )}
      {run === null && <p>Last run: not available</p>}
      {run?.outcome === "failed" && <Notice kind="error">The last totals run failed at {utc(run.last_attempt)}.</Notice>}
    </div>
  ));
}
