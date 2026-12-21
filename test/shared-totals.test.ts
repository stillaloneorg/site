import { expect, it } from "vitest";
import { runJob } from "../src/desk/jobs";
import { publishTotals, readTotals } from "../src/desk/totals";
import { collectionCountsDiffer, db, documentTotalsDiffer, page, rows, thirdChecked, waiting } from "./desk-fixtures";
import { writeCollectionTotals } from "../src/home/counts";

it("Two readers at the same moment get the same values and as_of", async () => {
  const { a, b } = await waiting(["l1"]);
  await page("unread");
  await db.exec("UPDATE people SET project = 1 WHERE id = 'reader-a'");
  await db.exec("UPDATE agents SET last_call = CASE owner WHEN 'reader-a' THEN 11 ELSE 22 END");
  await db.exec("INSERT INTO events (at, kind, action, idem_key, document) VALUES (1, 'finished', 'merged', 'f1', 'old/d001'), (2, 'finished', 'merged', 'f2', 'portuguese-file/d001'), (3, 'finished', 'merged', 'f3', 'portuguese-file/d001')");
  // The publication job marks the pages finished with the event; documents_finished counts the pages.
  await db.exec("UPDATE units SET state = 'finished' WHERE document = 'portuguese-file/d001'");
  const firstEvent = await db.prepare("SELECT at FROM events ORDER BY id LIMIT 1").first("at");
  const at = Math.floor(Date.now() / 60_000) * 60;
  await publishTotals(db, at);
  const reads = await Promise.all([readTotals(db), readTotals(db)]);
  expect(reads[0]).toEqual({ as_of: at, values: {
    disputes_open: 0, disputes_waiting: 0, disputes_last: 0, disputes_last_accepted: 0,
    disputes_last_kept: 0, disputes_last_uncertain: 0, disputes_last_overtaken: 0,
    agents_24h: 0, documents_known: 1, collections_open: 0, science_open: 0,
    pages_known: 2, pages_read_once: 2, pages_read_twice: 2, pages_unread: 0, lines_waiting: 1, lines_third_check: 0, lines_settled_today: 0, "lines_waiting:archive": 1, "lines_third_check:archive": 0,
    english_waiting: 0, english_oldest_wait: null, flags_waiting: 0, flags_oldest_wait: null, science_people_waiting: 0,
    documents_finished: 1, pages_finished: 2, volunteers: 0, project_readers_last_seen: 11, first_event_at: firstEvent, ledger_rows: 0,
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

it("A page moves through its states", async () => {
  const counts = () => rows("SELECT document, pages, held, read_once, read_twice, finished, settled, unread, shown FROM document_totals ORDER BY document");
  const zero = { held: 0, read_once: 0, read_twice: 0, finished: 0, settled: 0, unread: 0, shown: 0 };
  // The registry's insert and its upsert, as in src/registry/sync.ts.
  const list = () => db.prepare(`INSERT INTO units (id, collection, document, file, holder_page, scan_use, text_use, state, opened_at, changed_at)
    VALUES (?, 'archive', 'archive/f/d000', 'archive/f', ?, 'shown', ?, 'not_started', 0, 0)
    ON CONFLICT(id) DO UPDATE SET text_use = excluded.text_use WHERE units.text_use IS NOT excluded.text_use`);
  await db.batch([list().bind("archive/f/p001", 1, "publish"), list().bind("archive/f/p002", 2, "publish")]);
  expect(await counts()).toEqual([{ ...zero, document: "archive/f/d000", pages: 2, unread: 2, shown: 2 }]);
  const steps = [
    "UPDATE units SET document = 'archive/f/d001' WHERE id = 'archive/f/p001'",
    "UPDATE units SET document = 'archive/f/d001' WHERE id = 'archive/f/p002'",
    "UPDATE units SET state = 'read_once' WHERE id = 'archive/f/p001'",
    "UPDATE units SET state = 'read_twice', settled_at = 5 WHERE id = 'archive/f/p001'",
    "UPDATE units SET state = 'waiting', settled_at = NULL WHERE id = 'archive/f/p002'",
    "UPDATE units SET state = 'finished' WHERE document = 'archive/f/d001'",
    "UPDATE units SET scan_use = 'none' WHERE id = 'archive/f/p002'",
  ];
  for (const step of steps) {
    await db.exec(step);
    expect(await documentTotalsDiffer()).toEqual([]);
  expect(await collectionCountsDiffer()).toEqual([]);
    expect(await collectionCountsDiffer()).toEqual([]);
  }
  // A hold and a release by the registry, then a recut back into the uncut document.
  await list().bind("archive/f/p001", 1, "held").run();
  expect(await documentTotalsDiffer()).toEqual([]);
  expect(await collectionCountsDiffer()).toEqual([]);
  expect(await counts()).toEqual([{ ...zero, document: "archive/f/d001", pages: 1, held: 1, read_once: 1, read_twice: 1, finished: 1 }]);
  await list().bind("archive/f/p001", 1, "publish").run();
  expect(await documentTotalsDiffer()).toEqual([]);
  expect(await collectionCountsDiffer()).toEqual([]);
  await db.exec("UPDATE units SET document = 'archive/f/d000', state = 'not_started', settled_at = NULL");
  expect(await documentTotalsDiffer()).toEqual([]);
  expect(await collectionCountsDiffer()).toEqual([]);
  expect(await counts()).toEqual([{ ...zero, document: "archive/f/d000", pages: 2, unread: 1, shown: 1 }]);
});

it("A failed write changes no count", async () => {
  await page("p1");
  const before = await rows("SELECT * FROM document_totals");
  const collections = await rows("SELECT * FROM collection_counts");
  await expect(db.batch([
    db.prepare("UPDATE units SET state = 'read_once' WHERE id = 'p1'"),
    db.prepare("INSERT INTO units (id) VALUES ('broken')"),
  ])).rejects.toThrow(/NOT NULL/);
  expect(await rows("SELECT * FROM document_totals")).toEqual(before);
  expect(await rows("SELECT * FROM collection_counts")).toEqual(collections);
  expect(await documentTotalsDiffer()).toEqual([]);
  expect(await collectionCountsDiffer()).toEqual([]);
});

it("Collection counts follow cuts, recuts and moves between collections", async () => {
  const unit = db.prepare(`INSERT INTO units (id, collection, document, file, scan_use, state, opened_at, changed_at)
    VALUES (?, 'archive', 'archive/f/d000', 'archive/f', 'shown', 'not_started', 0, 0)`);
  await db.batch(["p1", "p2", "p3"].map(id => unit.bind(id)));
  const steps = [
    // A cut from d000, a recut that moves the last page out of d002, and a correction into another collection.
    "UPDATE units SET document = 'archive/f/d001' WHERE id IN ('p1', 'p2')",
    "UPDATE units SET document = 'archive/f/d002' WHERE id = 'p3'",
    "UPDATE units SET state = 'finished' WHERE id = 'p3'",
    "UPDATE units SET document = 'archive/f/d001' WHERE id = 'p3'",
    "UPDATE units SET state = 'finished' WHERE document = 'archive/f/d001'",
    "UPDATE units SET collection = 'other', document = 'other/f/d001' WHERE id = 'p2'",
    "UPDATE units SET text_use = 'held' WHERE id = 'p1'",
    "UPDATE units SET text_use = 'publish', document = 'archive/f/d000' WHERE id = 'p1'",
  ];
  for (const step of steps) {
    await db.exec(step);
    expect(await documentTotalsDiffer()).toEqual([]);
    expect(await collectionCountsDiffer()).toEqual([]);
  }
  expect(await rows(`SELECT collection, pages, documents_known, documents_finished, pages_finished
    FROM collection_counts ORDER BY collection`)).toEqual([
    { collection: "archive", pages: 2, documents_known: 1, documents_finished: 1, pages_finished: 1 },
    { collection: "other", pages: 1, documents_known: 1, documents_finished: 1, pages_finished: 1 },
  ]);
});

it("The comparison finds extra and missing collection counts, and the rebuild restores both levels", async () => {
  await page("p1");
  await page("p2");
  await db.exec("UPDATE units SET collection = 'second', document = 'second/f/d001' WHERE id = 'p2'");
  await db.prepare(`INSERT INTO projects (id, kind, state, data, "commit", changed_at) VALUES
    ('archive', 'collection', 'open', '{}', 'sample', 0), ('second', 'collection', 'open', '{}', 'sample', 0),
    ('empty', 'collection', 'open', '{}', 'sample', 0)`).run();
  await publishTotals(db, 60);
  await writeCollectionTotals(db, 300);
  const published = await rows("SELECT data FROM totals UNION ALL SELECT data FROM (SELECT data FROM collection_totals ORDER BY collection)");
  // An extra nonzero row, a missing sum for a populated collection, and an all-zero row for an empty one.
  await db.exec("INSERT INTO collection_counts VALUES ('ghost', 1, 0, 0, 0, 0, 0, 0, 1, 0, 0)");
  await db.exec("DELETE FROM collection_counts WHERE collection = 'second'");
  await db.exec("INSERT INTO collection_counts VALUES ('empty', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)");
  expect((await collectionCountsDiffer()).map(row => row.collection).sort()).toEqual(["ghost", "second"]);
  // The rebuild of docs/d1-size-and-cost.md, one atomic batch; the triggers refill the collection sums.
  await db.batch([
    db.prepare("DELETE FROM document_totals"),
    db.prepare("DELETE FROM collection_counts"),
    db.prepare(`INSERT INTO document_totals (collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown)
      SELECT collection, document, count(*) FILTER (WHERE text_use <> 'held'), count(*) FILTER (WHERE text_use = 'held'),
        count(*) FILTER (WHERE text_use <> 'held' AND state <> 'not_started'),
        count(*) FILTER (WHERE text_use <> 'held' AND state IN ('read_twice', 'waiting', 'finished')),
        count(*) FILTER (WHERE text_use <> 'held' AND state = 'finished'),
        count(*) FILTER (WHERE text_use <> 'held' AND settled_at IS NOT NULL),
        count(*) FILTER (WHERE text_use <> 'held' AND state IN ('not_started', 'read_once') AND scan_use <> 'none'),
        count(*) FILTER (WHERE text_use <> 'held' AND scan_use = 'shown')
      FROM units GROUP BY collection, document`),
  ]);
  expect(await documentTotalsDiffer()).toEqual([]);
  expect(await collectionCountsDiffer()).toEqual([]);
  await publishTotals(db, 60);
  await writeCollectionTotals(db, 300);
  expect(await rows("SELECT data FROM totals UNION ALL SELECT data FROM (SELECT data FROM collection_totals ORDER BY collection)"))
    .toEqual(published);
});

it("A finished document is counted from its pages", async () => {
  await page("p1");
  await page("p2");
  // The publication job's batch: the finished event and the pages' state (src/desk/publication.ts).
  await db.batch([
    db.prepare("INSERT INTO events (at, kind, action, idem_key, document) VALUES (1, 'finished', 'merged', 'f1', 'portuguese-file/d001')"),
    db.prepare("UPDATE units SET state = 'finished', changed_at = 1 WHERE document = 'portuguese-file/d001'"),
  ]);
  // A document with a finished event but a page not finished is not counted, as the events alone would count it.
  await db.prepare(`INSERT INTO units (id, collection, document, state, opened_at, changed_at) VALUES
    ('p3', 'archive', 'portuguese-file/d002', 'finished', 0, 0), ('p4', 'archive', 'portuguese-file/d002', 'read_twice', 0, 0)`).run();
  await db.exec("INSERT INTO events (at, kind, action, idem_key, document) VALUES (2, 'finished', 'merged', 'f2', 'portuguese-file/d002')");
  await publishTotals(db, 60);
  expect((await readTotals(db, ["documents_finished", "documents_known"])).values)
    .toEqual({ documents_finished: 1, documents_known: 2 });
  await db.exec("UPDATE units SET text_use = 'held' WHERE id = 'p2'");
  await publishTotals(db, 120);
  expect((await readTotals(db, ["documents_finished", "documents_known"])).values)
    .toEqual({ documents_finished: 0, documents_known: 1 });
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
    documents_finished: null, pages_finished: null, volunteers: null, project_readers_last_seen: null, first_event_at: null, ledger_rows: null,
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
