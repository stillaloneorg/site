import { expect, it } from "vitest";
import { runJob } from "../src/desk/jobs";
import { publishTotals, readTotals } from "../src/desk/totals";
import { db, page, rows, waiting } from "./desk-fixtures";

it("Two readers at the same moment get the same values and as_of", async () => {
  const { a, b } = await waiting(["l1"]);
  await page("unread");
  await db.exec("UPDATE people SET project = 1 WHERE id = 'reader-a'");
  await db.exec("UPDATE agents SET last_call = CASE owner WHEN 'reader-a' THEN 11 ELSE 22 END");
  await db.exec("INSERT INTO events (at, kind, action, idem_key, document) VALUES (1, 'finished', 'merged', 'f1', 'old/d001'), (2, 'finished', 'merged', 'f2', 'portuguese-file/d001'), (3, 'finished', 'merged', 'f3', 'portuguese-file/d001')");
  const firstEvent = await db.prepare("SELECT at FROM events ORDER BY id LIMIT 1").first("at");
  const at = Math.floor(Date.now() / 1000);
  await publishTotals(db, at);
  const reads = await Promise.all([readTotals(db), readTotals(db)]);
  expect(reads[0]).toEqual({ as_of: at, values: {
    pages_known: 2, pages_read_once: 1, pages_read_twice: 1, lines_waiting: 1,
    english_waiting: 0, english_oldest_wait: null, flags_waiting: 0, flags_oldest_wait: null,
    documents_finished: 1, volunteers: 0, project_readers_last_seen: 11, first_event_at: firstEvent,
    second_waiting_claude: 0, second_oldest_wait_claude: null, second_mean_wait_claude: null,
    second_waiting_gpt: 0, second_oldest_wait_gpt: null, second_mean_wait_gpt: b.at - a.at,
    second_waiting_gemini: 0, second_oldest_wait_gemini: null, second_mean_wait_gemini: null,
    second_waiting_grok: 0, second_oldest_wait_grok: null, second_mean_wait_grok: null,
    second_waiting_muse: 0, second_oldest_wait_muse: null, second_mean_wait_muse: null,
    second_waiting_other: 0, second_oldest_wait_other: null, second_mean_wait_other: null,
    second_waiting_day: 0,
  } });
  expect(reads[1]).toEqual(reads[0]);
});

it("A total whose read failed comes back as a gap", async () => {
  await publishTotals(db, 100);
  expect(await readTotals(db, ["pages_known", "unpublished"])).toEqual({
    as_of: 100, values: { pages_known: 0, unpublished: null },
  });
});

it("A failed read of the totals row gives gaps for every total", async () => {
  const gaps = { as_of: null, values: {
    pages_known: null, pages_read_once: null, pages_read_twice: null, lines_waiting: null,
    english_waiting: null, english_oldest_wait: null, flags_waiting: null, flags_oldest_wait: null,
    documents_finished: null, volunteers: null, project_readers_last_seen: null, first_event_at: null,
    second_waiting_claude: null, second_oldest_wait_claude: null, second_mean_wait_claude: null,
    second_waiting_gpt: null, second_oldest_wait_gpt: null, second_mean_wait_gpt: null,
    second_waiting_gemini: null, second_oldest_wait_gemini: null, second_mean_wait_gemini: null,
    second_waiting_grok: null, second_oldest_wait_grok: null, second_mean_wait_grok: null,
    second_waiting_muse: null, second_oldest_wait_muse: null, second_mean_wait_muse: null,
    second_waiting_other: null, second_oldest_wait_other: null, second_mean_wait_other: null,
    second_waiting_day: null,
  } };
  expect(await readTotals(db)).toEqual(gaps);
  await db.exec("DROP TABLE totals");
  expect(await readTotals(db)).toEqual(gaps);
});

it("A job that ran with nothing to change records success", async () => {
  await runJob(db, "totals", 100, () => publishTotals(db, 100));
  await page();
  await runJob(db, "totals", 160, () => publishTotals(db, 160));
  expect(await rows("SELECT items_changed FROM job_runs")).toEqual([{ items_changed: 1 }]);
  await runJob(db, "totals", 220, () => publishTotals(db, 220));
  expect(await rows("SELECT * FROM job_runs")).toEqual([{
    job: "totals", last_attempt: 220, last_success: 220, outcome: "ok", items_changed: 0, note: null,
  }]);
});

it("A failed job leaves its last success unchanged", async () => {
  await runJob(db, "totals", 100, () => publishTotals(db, 100));
  await expect(runJob(db, "totals", 160, async () => {
    expect(await rows("SELECT last_attempt, last_success FROM job_runs"))
      .toEqual([{ last_attempt: 160, last_success: 100 }]);
    throw new Error("fixture failure");
  })).rejects.toThrow("fixture failure");
  expect(await rows("SELECT * FROM job_runs")).toEqual([{
    job: "totals", last_attempt: 160, last_success: 100, outcome: "failed", items_changed: null,
    note: "fixture failure",
  }]);
});
