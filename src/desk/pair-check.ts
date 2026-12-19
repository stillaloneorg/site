import { DAY, validComparisons } from "./agreement";

// A pair with a new owner can have no shared readings older than the owner.
// Count a page once across rules and reader orders. Even a since-settled line rules the pair out.
export async function checkPairs(db: D1Database, mail: SendEmail, at: number) {
  const { results } = await db.prepare(`${validComparisons}, pairs AS (
    SELECT low_id, high_id, count(DISTINCT item) AS pages FROM valid
    GROUP BY low_id, high_id HAVING count(DISTINCT item) >= 20 AND max(n) = 0
  )
  SELECT pairs.* FROM pairs
  JOIN people AS low ON low.id = pairs.low_id
  JOIN people AS high ON high.id = pairs.high_id
  WHERE low.joined_at > ?1 OR high.joined_at > ?1
  ORDER BY pages DESC, low_id, high_id`).bind(at - 30 * DAY, at)
    .all<{ low_id: string; high_id: string; pages: number }>();
  if (results.length === 0) return 0;

  try {
    await mail.send({
      from: { name: "Still Alone", email: "alerts@stillalone.org" },
      to: "firstcontact@stillalone.org",
      subject: "Still Alone: reading pairs to review",
      text: [
        "These owner pairs opened no lines in at least 20 shared pages. At least one account is under 30 days old.",
        "No hold was placed.", "", "Owner IDs and shared pages",
        ...results.map(pair => `${pair.low_id} / ${pair.high_id}: ${pair.pages}`),
      ].join("\n"),
    });
  } catch {
    // Keep mail details out of job_runs and logs.
    throw new Error("Pair check email failed");
  }
  return results.length;
}
