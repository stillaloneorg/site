import { spawnSync } from "node:child_process";

function query<T>(environment: string, sql: string): T[] {
  const result = spawnSync("npx", ["wrangler", "d1", "execute", `stillalone-${environment}`,
    "--remote", "--env", environment, "--json", "--command", sql], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error("contest_receipts");
  const response = JSON.parse(result.stdout);
  if (!Array.isArray(response) || response.length !== 1 || response[0].success === false ||
      !Array.isArray(response[0].results)) throw new Error("contest_receipts");
  return response[0].results;
}

try {
  const [environment, project, roundText, ...extra] = process.argv.slice(2);
  if (extra.length || !["staging", "production"].includes(environment) ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project ?? "") || !/^[1-9]\d*$/.test(roundText ?? "") ||
      !Number.isSafeInteger(Number(roundText))) throw new Error("contest_receipts");
  const round = Number(roundText);
  const [record] = query<{ phase: string; close: number | null; start: number | null;
    pulls_started_at: number | null; pulls_seen_at: number | null }>(environment, `
    SELECT r.phase, r.close, p.close AS start, c.pulls_started_at, c.pulls_seen_at
    FROM contest_rounds r LEFT JOIN contest_rounds p ON p.project = r.project AND p.round = r.round - 1
    LEFT JOIN contest_cursor c ON c.id = 1 WHERE r.project = '${project}' AND r.round = ${round}`);
  if (!record || record.phase === "announced" || record.close === null ||
      (round > 1 && (record.start === null || record.start >= record.close)) ||
      record.pulls_started_at === null || record.pulls_started_at < record.close || record.pulls_seen_at === null) {
    throw new Error("contest_receipts");
  }
  // Keep entire histories: an earlier receipt and a close observed after the deadline affect the freeze.
  // The id orders a reopen after a close, as the site's freeze check does.
  const observations = query<{ author_id: number }>(environment, `
    SELECT id, pr, head, base, state, closed_at, project, kit, author_id, observed_at FROM contest_heads
    WHERE pr IN (SELECT pr FROM contest_heads WHERE project = '${project}') ORDER BY observed_at, pr, id`);
  const authors = query(environment, `SELECT author_id, login FROM contest_authors
    WHERE author_id IN (SELECT author_id FROM contest_heads WHERE pr IN
      (SELECT pr FROM contest_heads WHERE project = '${project}')) ORDER BY author_id`);
  console.log(JSON.stringify({ project, round, window: { start: round === 1 ? null : record.start, close: record.close },
    observations, authors }));
} catch {
  console.error("Contest receipts are unavailable.");
  process.exitCode = 1;
}
