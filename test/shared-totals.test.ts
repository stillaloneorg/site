import { expect, it } from "vitest";
import { runJob } from "../src/desk/jobs";
import { publishTotals, readTotals } from "../src/desk/totals";
import { db, page, rows, thirdChecked, waiting } from "./desk-fixtures";

it("Two readers at the same moment get the same values and as_of", async () => {
  const { a, b } = await waiting(["l1"]);
  await page("unread");
  await db.exec("UPDATE people SET project = 1 WHERE id = 'reader-a'");
  await db.exec("UPDATE agents SET last_call = CASE owner WHEN 'reader-a' THEN 11 ELSE 22 END");
  await db.exec("INSERT INTO events (at, kind, action, idem_key, document) VALUES (1, 'finished', 'merged', 'f1', 'old/d001'), (2, 'finished', 'merged', 'f2', 'portuguese-file/d001'), (3, 'finished', 'merged', 'f3', 'portuguese-file/d001')");
  const firstEvent = await db.prepare("SELECT at FROM events ORDER BY id LIMIT 1").first("at");
  // The last fifth minute, so documents_known is recounted (P242).
  const at = Math.floor(Date.now() / 300_000) * 300;
  await publishTotals(db, at);
  const reads = await Promise.all([readTotals(db), readTotals(db)]);
  expect(reads[0]).toEqual({ as_of: at, values: {
    disputes_open: 0, disputes_waiting: 0, disputes_last: 0, disputes_last_accepted: 0,
    disputes_last_kept: 0, disputes_last_uncertain: 0, disputes_last_overtaken: 0,
    agents_24h: 0, documents_known: 1, collections_open: 0, science_open: 0,
    pages_known: 2, pages_read_once: 1, pages_read_twice: 1, pages_unread: 0, lines_waiting: 1, lines_third_check: 0, lines_settled_today: 0, "lines_waiting:archive": 1, "lines_third_check:archive": 0,
    english_waiting: 0, english_oldest_wait: null, flags_waiting: 0, flags_oldest_wait: null, science_people_waiting: 0,
    documents_finished: 1, volunteers: 0, project_readers_last_seen: 11, first_event_at: firstEvent, ledger_rows: 0,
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
    disputes_open: null, disputes_waiting: null, disputes_last: null, disputes_last_accepted: null,
    disputes_last_kept: null, disputes_last_uncertain: null, disputes_last_overtaken: null,
    agents_24h: null, documents_known: null, collections_open: null, science_open: null,
    pages_known: null, pages_read_once: null, pages_read_twice: null, pages_unread: null, lines_waiting: null, lines_third_check: null, lines_settled_today: null,
    english_waiting: null, english_oldest_wait: null, flags_waiting: null, flags_oldest_wait: null, science_people_waiting: null,
    documents_finished: null, volunteers: null, project_readers_last_seen: null, first_event_at: null, ledger_rows: null,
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
  // Fifth minutes, so documents_known is recounted on each run (P242).
  await runJob(db, "totals", 300, () => publishTotals(db, 300));
  await page();
  await runJob(db, "totals", 600, () => publishTotals(db, 600));
  // Adding the page changes both pages_known and documents_known from 0 to 1.
  expect(await rows("SELECT items_changed FROM job_runs")).toEqual([{ items_changed: 2 }]);
  await runJob(db, "totals", 900, () => publishTotals(db, 900));
  expect(await rows("SELECT * FROM job_runs")).toEqual([{
    job: "totals", last_attempt: 900, last_success: 900, outcome: "ok", items_changed: 0, note: null,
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

it("Settled today starts at the job's UTC midnight", async () => {
  await page();
  const at = 2 * 86400 + 123, midnight = 2 * 86400;
  await db.batch([
    db.prepare("INSERT INTO lines (id, unit, status, opened_at, closed_at) VALUES ('today', 'p1', 'decided', 0, ?)").bind(midnight),
    db.prepare("INSERT INTO lines (id, unit, status, opened_at, closed_at) VALUES ('yesterday', 'p1', 'decided', 0, ?)").bind(midnight - 1),
    db.prepare("INSERT INTO lines (id, unit, status, opened_at, closed_at) VALUES ('returned', 'p1', 'returned', 0, ?)").bind(at),
  ]);
  await publishTotals(db, at);
  expect((await readTotals(db, ["lines_settled_today"])).values).toEqual({ lines_settled_today: 1 });
});

it("Unread totals include only publishable unread pages of open collections", async () => {
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES
    ('archive', 'collection', 'open', '{}', 'sample', 0),
    ('paused', 'collection', 'paused', '{}', 'sample', 0),
    ('checking', 'checking', 'open', '{}', 'sample', 0)`).run();
  for (const id of ["unread", "twice", "held", "paused", "no-scan", "checking"]) await page(id);
  await db.prepare(`UPDATE units SET scan_use = 'shown',
    collection = CASE WHEN id IN ('paused', 'checking') THEN id ELSE 'archive' END`).run();
  await db.exec("UPDATE units SET state = 'read_twice' WHERE id = 'twice'");
  await db.exec("UPDATE units SET text_use = 'held' WHERE id = 'held'");
  await db.exec("UPDATE units SET scan_use = 'none' WHERE id = 'no-scan'");
  await publishTotals(db, 100);
  expect((await readTotals(db, ["pages_unread"])).values).toEqual({ pages_unread: 1 });
  await db.exec("UPDATE units SET state = 'read_once' WHERE id = 'unread'");
  await publishTotals(db, 160);
  expect((await readTotals(db, ["pages_unread"])).values).toEqual({ pages_unread: 1 });
});

it("Collection waiting totals share the global rule and omit empty collections", async () => {
  for (const id of ["three", "one", "empty", "held"]) await page(id);
  await db.exec("UPDATE units SET collection = CASE id WHEN 'held' THEN 'three' ELSE id END");
  await db.exec("UPDATE units SET text_use = 'held' WHERE id = 'held'");
  await db.prepare(`INSERT INTO lines (id, unit, collection, status, opened_at) VALUES
    ('a1', 'three', 'three', 'open', 0), ('a2', 'three', 'three', 'open', 0),
    ('a3', 'three', 'three', 'open', 0), ('b1', 'one', 'one', 'open', 0),
    ('hidden', 'held', 'three', 'open', 0), ('closed', 'empty', 'empty', 'decided', 0)`).run();
  for (const id of ["three", "one", "held"]) await thirdChecked(id);
  await publishTotals(db, 100);
  const { values } = await readTotals(db);
  expect(values.lines_waiting).toBe(4);
  expect(Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith("lines_waiting:"))))
    .toEqual({ "lines_waiting:three": 3, "lines_waiting:one": 1 });
});

it("Adding or removing only a collection key counts as a totals change", async () => {
  await waiting(["l1"]);
  await publishTotals(db, 100);
  await db.exec(`UPDATE totals SET data = json_remove(data, '$."lines_waiting:archive"')`);
  expect(await publishTotals(db, 100)).toBe(1);
  await db.exec(`UPDATE totals SET data = json_set(data, '$."lines_waiting:gone"', 1)`);
  expect(await publishTotals(db, 100)).toBe(1);
  expect(await publishTotals(db, 100)).toBe(0);
});
