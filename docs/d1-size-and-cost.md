# D1 size and cost

**Fits under 10 GB: yes.** At 200,000 accepted pages and 8.7 settled lines per page, the projected database uses 1.081 GB and monthly D1 usage costs $0 with the full account allowances available [estimated: local load B and the design's paid-plan prices].

## Local loads

The architect ran `npm run measure` on 2026-12-01 in the local Workers runtime with `@cloudflare/vitest-plugin` 1.10.1 [measured]. Commit `5995c6e1a926e3f55b6a38be87c5e8bc9631e254` contains the script at `scripts/measure-d1.ts`. Both loads started from the same empty schema and recorded two passing readings and one comparison per page [measured]. In A the readings agreed. In B a third person settled every disagreement. Ingestion includes setup, records and indexes. Jobs were measured separately, including their job-run writes.

| Metric | A [measured] | B [measured] |
| --- | ---: | ---: |
| Accepted pages | 50 | 50 |
| Settled lines | 0 | 435 |
| Empty database, bytes | 122,880 | 122,880 |
| After ingestion, bytes | 159,744 | 393,216 |
| Ingestion rows read | 2,450 | 14,195 |
| Ingestion rows written | 1,112 | 6,767 |
| Minute job queries | 4 | 4 |
| Minute job rows read | 69 | 69 |
| Minute job rows written | 4 | 4 |
| Minute job elapsed, ms | 4 | 1 |
| Export queries | 11 | 11 |
| Export rows read | 311 | 1,615 |
| Export rows written | 3 | 3 |
| Export elapsed, ms | 26 | 30 |
| Export peak memory, bytes | `null` | `null` |

The local runtime does not report peak memory.

| Unit cost | Per accepted page [measured] | Per additional settled line [measured] |
| --- | ---: | ---: |
| Bytes, including indexes | (159,744 − 122,880) / 50 = 737.28 | (393,216 − 159,744) / 435 ≈ 536.72 |
| Rows read | 2,450 / 50 = 49 | (14,195 − 2,450) / 435 = 27 |
| Rows written | 1,112 / 50 = 22.24 | (6,767 − 1,112) / 435 = 13 |

D1's `size_after` moves in 4,096-byte database pages, giving about ±82 bytes per accepted page at 50 pages and about ±9 bytes per settled line [estimated: one database page divided by 50 pages or 435 lines].

## Capacity and export risk

- Settled lines = 200,000 × 8.7 = 1,740,000 [estimated: design workload].
- Size = 122,880 + 200,000 × 737.28 + 1,740,000 × (233,472 / 435) = 1,081,466,880 bytes, leaving 8,918,533,120 bytes under the 10 GB cap [estimated: indexed growth from both loads, decimal GB].
- At 200,000 pages, the nightly export uses about 653 of the 1,000 queries allowed per invocation for this change’s tables alone [estimated from 651 table reads at 10,000 rows per query and two job-run writes]. Later tables, including leases and votes, add queries. The launch rehearsal (row 34) must measure the export at full size and decide whether to increase the page size.
- At the query limit, D1 can also refuse the update that records the failure. An empty `outcome` on a started run means failed. No alert monitors that condition.

## Monthly D1 cost in USD

Assume the entire workload arrives in a 30-day month, with 43,200 minute jobs and 30 nightly exports [estimated: configured schedules]. Storage and scheduled reads use the final inventory throughout the month. Workers subscription and R2 charges are separate.

| Monthly quantity | Calculation and result |
| --- | --- |
| Ingestion rows read | 200,000 × 49 + 1,740,000 × 27 = 56,780,000 [estimated: measured ingestion rates] |
| Ingestion rows written | 200,000 × 22.24 + 1,740,000 × 13 = 27,068,000 [estimated: measured ingestion rates] |
| Minute-job rows read at either local load | 43,200 × 69 = 2,980,800 [estimated: local inventory held for the month] |
| Minute-job rows read at projected inventory | 43,200 × 69 × (200,000 / 50) = 11,923,200,000 [estimated: linear scaling of B, including fixed probes] |
| Export rows read | 30 × 1,615 × (200,000 / 50) = 193,800,000 [estimated: linear scaling of B] |
| Scheduled rows written | 43,200 × 4 + 30 × 3 = 172,890 [estimated: first publication and export writes per run] |
| Total rows read | 56,780,000 + 11,923,200,000 + 193,800,000 = 12,173,780,000 [estimated: ingestion and scheduled reads] |
| Total rows written | 27,068,000 + 172,890 = 27,240,890 [estimated: ingestion and scheduled writes] |
| Read charge | max(0, 12,173,780,000 − 25,000,000,000) / 1,000,000 × $0.001 = $0 [estimated: paid-plan read allowance and rate] |
| Write charge | max(0, 27,240,890 − 50,000,000) / 1,000,000 × $1.00 = $0 [estimated: paid-plan write allowance and rate] |
| Storage charge | max(0, 1.08146688 − 5) × $0.75 = $0 [estimated: included GB and GB-month rate] |
| **Monthly D1 usage charge** | **$0** = $0 reads + $0 writes + $0 storage [estimated: full account allowances available] |

## Award totals (`add-running-totals`)

`award_totals` (migration `0026_award_totals.sql`) keeps the awards and points of ledger rows that are not held, by person, team (`''` for none), kind of work and collection, for all time (`period = 'all'`) and for each ledger month. Two triggers on `ledger` keep it in the same transaction as the write: one on insert, and one on a change of status, person, team, work, collection, points or month, which takes the old row off and puts the new one on. Rankings' grouped read and the points in the signed-in header read it; nothing else does. The table is derived, so the nightly export leaves it out, and reading an export back fills it, because the triggers run on each inserted row.

A write to `ledger` reports the triggers' rows in `meta.changes`: an award reports 3 changes, not 1 [measured in the prototype]. No code checks that number on a write to `ledger`.

### Cost

| Read, with C8's load and the real pages | Rows before | Rows after | Time before, local | Time after, local |
| --- | ---: | ---: | ---: | ---: |
| Rankings' grouped read | 7,213,000 | 10,002 (month without work) to 20,003 | 3.8 to 7.3 s | 5 to 18 ms |
| Header points, a person with 1,100 awards | 904 | 3 | about 1 ms | under 1 ms |

[rows: measured on the prototype, `design.md`; the built code returns the same 4,000 and 8,000 grouped rows on the full local copy in 5 to 6 ms, measured 2026-12-17]

| Change | Rows written before | With the triggers |
| --- | ---: | ---: |
| An award | 3 | 5 |
| A hold or release of one award | 2 | 6 |

Over a load of C8's size the triggers add about 2,140,000 × 2 = 4.3 million rows written [estimated, `design.md` Cost]. Rankings reads 20,003 rows at most once a minute per Worker instance: 43,200 × 20,003 = 0.9 billion rows a month for an instance busy all month, against 312 billion before [estimated].

On the full local copy (2.43 GB: the 155,374 real pages and C8's load), migration `0026` ran in 47 s of wall time with the Mac's load average near 200 from other work, 7.8 s of CPU with Wrangler's start [measured 2026-12-17]; the prototype took under 8 s for both PR 1 and PR 2's migrations.

### Comparison

Run it after the migration and before the deploy of the Worker that reads the table, and again whenever the boards look wrong. Each direction is one statement, so each reads one consistent state while the desk stays open. A row at 0 counts as absent. Both must return no row.

Totals the ledger does not give:

```sql
WITH fresh AS (
  SELECT 'all' AS period, person, coalesce(team, '') AS team, work, collection, count(*) AS awards, sum(points) AS points
  FROM ledger WHERE status <> 'held' GROUP BY person, coalesce(team, ''), work, collection
  UNION ALL
  SELECT month, person, coalesce(team, ''), work, collection, count(*), sum(points)
  FROM ledger WHERE status <> 'held' GROUP BY month, person, coalesce(team, ''), work, collection)
SELECT period, person, team, work, collection, awards, points FROM award_totals
WHERE awards <> 0 OR points <> 0
EXCEPT SELECT * FROM fresh;
```

Sums of the ledger the totals lack:

```sql
WITH fresh AS (
  SELECT 'all' AS period, person, coalesce(team, '') AS team, work, collection, count(*) AS awards, sum(points) AS points
  FROM ledger WHERE status <> 'held' GROUP BY person, coalesce(team, ''), work, collection
  UNION ALL
  SELECT month, person, coalesce(team, ''), work, collection, count(*), sum(points)
  FROM ledger WHERE status <> 'held' GROUP BY month, person, coalesce(team, ''), work, collection)
SELECT * FROM fresh
EXCEPT SELECT period, person, team, work, collection, awards, points FROM award_totals;
```

On the full local copy each direction took about 25 s with the load above [measured 2026-12-17]; the prototype took about 10 s. The tests run the same two statements after each write (`awardTotalsDiffer` in `test/desk-fixtures.ts`).

### Rebuild

The rebuild is the migration's last two statements: `DELETE FROM award_totals;` and the `INSERT OR REPLACE … SELECT` fill under it. **The delete first empties the table. Once the readers have shipped, the two must run as one atomic batch, never statement by statement**: between them Rankings can take an empty or month-only table for a good read and keep it for 60 seconds, and writes between them can leave a wrong row the fill never overwrites (`design.md` D6). D1 runs a batch as one transaction, and `wrangler d1 migrations apply` sends a migration file as one batch. Whether `wrangler d1 execute --remote --file` does the same was not tried [unverified]; if it is used, compare again right after. Then run both directions of the comparison.

### When Status shows the ledger notice

From 50,000 ledger rows (`LEDGER_NOTICE_ROWS` in `src/pages/status.tsx`) Status shows "The points ledger has passed 50,000 rows.", and `.github/workflows/size-alarm.yml` fails, and GitHub emails, once a day. Then:

1. Run both directions of the comparison above.
2. Read the duration and rows of Rankings' read and of the two minute jobs in D1's insights.
3. Deploy PR 2 of `add-running-totals` (page counts by document) if it is still open.
4. If the comparison is clean and Rankings is under 1 s, open a one-line pull request that raises `LEDGER_NOTICE_ROWS` to 500,000.

Until the public switch the workflow passes on a 404, because `stillalone.org/status` answers 404; the "Switch to public" pull request removes that line. A quiet public repository loses its schedules after 60 days; `docs/launch.md` D2 has the way back.

## Document totals (`add-running-totals` PR 2)

`document_totals` (migration `0027_document_totals.sql`) keeps, for each collection and document, the held pages (`held`) and, over the pages not held, the pages, those read once, read twice, finished, settled, waiting for a reading with a scan that is not `none` (`unread`) and with their scan shown. Two triggers on `units` keep it in the same transaction as the write: one on insert, and one on a change of collection, document, state, settlement, text permission or scan use, which takes the old page off, puts the new one on and drops the row once no page is left, so a recut leaves nothing behind. The registry's upsert fires it too, so a hold and a release count. The minute totals and the collection figures read their page and document counts from it; pages to read are `pages - read_twice`. The minute totals still read `units` for the pages waiting for a second reading (the `read_once` pages, through `units_second_family`) and, on the first minute of each hour or when no totals exist, for the mean wait by family, kept in between (`design.md` D4). The table is derived, so the nightly export leaves it out, and reading an export back fills it.

A write to `units` reports the triggers' rows in `meta.changes`, as a write to `ledger` does [inferred from `ledger`, not measured on `units`]. No code checks that number on a write to `units`.

### Cost

Rows read by the two jobs, `main` and this change, on the same local copies in the local D1 runtime, which reports each query's rows [measured 2026-12-17; the design's prototype figures beside them]:

| Read | Real pages, `main` | Real pages, after | With C8's load, `main` | With C8's load, after |
| --- | ---: | ---: | ---: | ---: |
| Minute totals | 310,337 | 177,535 (prototype 173,744) | 722,339 | 229,537 (225,746) |
| The same, every fifth minute before, once an hour after | 604,245 | 487,828 (329,113) | 1,416,248 | 939,831 (981,136) |
| Collection figures, every fifth minute | 1,556,746 | 887,433 (880,361) | 2,576,757 | 927,445 (920,369) |

The local D1 runtime counts each row's lookup in the collection filter as a further row read, so a scan of `units` costs about two rows a page. The hourly recount keeps that filter, so that rows of a draft or approved collection never reach the mean; dropping it read 332,910 rows on the real pages and 584,912 with C8's load, 0.112 billion rows a month less on the real pages and 0.256 billion with C8's load (720 recounts), and was not taken.

| Rows read a month (43,200 minutes) | Real pages | With C8's load |
| --- | ---: | ---: |
| Totals before: 34,560 plain minutes + 8,640 fifth minutes | 15.9 billion | 37.2 billion |
| Collections before: 8,640 runs | 13.5 billion | 22.3 billion |
| **Before** | **29.4 billion** | **59.5 billion** |
| Totals after: 42,480 plain minutes + 720 hours | 7.9 billion | 10.4 billion |
| Collections after: 8,640 runs | 7.7 billion | 8.0 billion |
| **After** | **15.6 billion** | **18.4 billion** |

25 billion are included, and each further billion costs $1 [estimated from the rows above].

| Change | Rows written before | With the triggers |
| --- | ---: | ---: |
| A page's state | 4 | 6 |
| A file of 6 pages recut | 12 to 18 | 28 to 34 |
| A file of 6 pages held | 12 | 24 |

[measured on the prototype, `design.md` Cost] A page costs 1 row written when it is added and 2 for each change of document or state: with five changes (cut, first reading, second reading, settlement, publication) about 11 a page, 2.2 million for 200,000 pages [estimated].

On the full local copy (2.44 GB: the 155,374 real pages and C8's load), migration `0027` ran in 3.6 s with Wrangler's start and filled 108,729 rows [measured 2026-12-17].

### Comparison

Run it after the migration and before the deploy of the Worker that reads the table, and again whenever a page count looks wrong. Each direction is one statement, so each reads one consistent state while the desk stays open. Both must return no row. A row whose counts are all 0 fails the first, because a fresh count never gives one.

Totals the pages do not give:

```sql
WITH fresh AS (
  SELECT collection, document, count(*) FILTER (WHERE text_use <> 'held') AS pages, count(*) FILTER (WHERE text_use = 'held') AS held,
    count(*) FILTER (WHERE text_use <> 'held' AND state <> 'not_started') AS read_once,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('read_twice', 'waiting', 'finished')) AS read_twice,
    count(*) FILTER (WHERE text_use <> 'held' AND state = 'finished') AS finished,
    count(*) FILTER (WHERE text_use <> 'held' AND settled_at IS NOT NULL) AS settled,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('not_started', 'read_once') AND scan_use <> 'none') AS unread,
    count(*) FILTER (WHERE text_use <> 'held' AND scan_use = 'shown') AS shown
  FROM units GROUP BY collection, document)
SELECT collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown FROM document_totals
EXCEPT SELECT * FROM fresh;
```

Counts of the pages the totals lack:

```sql
WITH fresh AS (
  SELECT collection, document, count(*) FILTER (WHERE text_use <> 'held') AS pages, count(*) FILTER (WHERE text_use = 'held') AS held,
    count(*) FILTER (WHERE text_use <> 'held' AND state <> 'not_started') AS read_once,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('read_twice', 'waiting', 'finished')) AS read_twice,
    count(*) FILTER (WHERE text_use <> 'held' AND state = 'finished') AS finished,
    count(*) FILTER (WHERE text_use <> 'held' AND settled_at IS NOT NULL) AS settled,
    count(*) FILTER (WHERE text_use <> 'held' AND state IN ('not_started', 'read_once') AND scan_use <> 'none') AS unread,
    count(*) FILTER (WHERE text_use <> 'held' AND scan_use = 'shown') AS shown
  FROM units GROUP BY collection, document)
SELECT * FROM fresh
EXCEPT SELECT collection, document, pages, held, read_once, read_twice, finished, settled, unread, shown FROM document_totals;
```

On the full local copy the two directions took 1.3 s and 0.5 s and returned no row [measured 2026-12-17]. The tests run the same two statements after each write (`documentTotalsDiffer` in `test/desk-fixtures.ts`).

Before production's deploy (task 7.3), also check that the documents finished counted from events, as `main` counts them, equal those counted from pages, as this change counts them, with each side's own filters (held pages, and draft and approved collections). It reads `units`, so it runs before and after `0027`; the two columns must be equal. One statement reads one state, so a hold or a publication while it runs cannot show a false difference:

```sql
SELECT (SELECT count(DISTINCT document) FROM events AS e WHERE kind = 'finished' AND EXISTS (SELECT 1 FROM units WHERE document = e.document) AND NOT EXISTS (SELECT 1 FROM units h WHERE h.document = e.document AND h.text_use = 'held')) AS from_events, (SELECT count(*) FROM (SELECT document FROM units WHERE document NOT LIKE '%/d000' AND collection NOT IN (SELECT id FROM projects WHERE state IN ('draft', 'approved')) GROUP BY document HAVING count(*) FILTER (WHERE text_use = 'held') = 0 AND count(*) FILTER (WHERE state <> 'finished') = 0)) AS from_pages;
```

It fits on one line for `npx wrangler d1 execute stillalone-<environment> --env <environment> --remote --command "…"`. After `0027` the comparison above shows that `document_totals` gives the same count from pages.

### Rebuild

The rebuild is the migration's last two statements: `DELETE FROM document_totals;` and the `INSERT OR REPLACE … SELECT` fill under it. **The delete first empties the table. Once the readers have shipped, the two must run as one atomic batch, never statement by statement**: between them the minute totals and the collection figures can publish zeros for every page count, and writes between them can leave a wrong row the fill never overwrites, such as a held page cut into another document (`design.md` D6). D1 runs a batch as one transaction, and `wrangler d1 migrations apply` sends a migration file as one batch. Whether `wrangler d1 execute --remote --file` does the same was not tried [unverified]; if it is used, compare again right after. Then run both directions of the comparison.

## Archive, registry and stamp reads

Local D1, 2026-12-19 [measured]. The same statements ran after migrations `0001`–`0027` and again after `0028_growth_indexes.sql`, without `ANALYZE`. All results matched. The table shows the relevant part of `EXPLAIN QUERY PLAN` and the whole statement's `meta.rows_read`.

The six open collections held 11,855 files with one page each. In id order they had 39, 100, 10,716 (Blue Book), 200, 300 and 500 files. The seed spread 100,000 registry and 50,000 finished events evenly over 1,000 days. Every tenth registry event was refused for `not_approver`, leaving 141 refusals in the inclusive 14-day window. All 225 publications in the stamp window (older than 60 hours, at most seven days old) had one matching path, so the check ran to completion.

| Query | Plan through 0027 [measured] | Plan with 0028 [measured] | Before [measured] | After [measured] |
| --- | --- | --- | ---: | ---: |
| Browse, six opening dates | `SEARCH files` per project, no index | `SEARCH files USING COVERING INDEX files_opened (collection=?)` | 71,136 | 12 |
| Blue Book, exact file count | `SCAN files` | `SEARCH files USING COVERING INDEX files_opened (collection=?)` | 11,855 | 10,717 |
| Blue Book, first eight ascending | `SCAN files USING INDEX sqlite_autoindex_files_1` | `SEARCH files USING INDEX files_collection_id (collection=?)` | 210 | 71 |
| Blue Book, first eight descending | Same id scan, reversed | Same collection search, reversed | 1,071 | 71 |
| Blue Book, ascending, offset 8,000 | Same id scan | Same collection search | 8,210 | 8,071 |
| Registry refusal recheck | `SEARCH e USING INDEX events_kind_id (kind=? AND id<?)` | `SEARCH e USING INDEX events_registry_refused_at (action=? AND at>?)` | 100,283 | 423 |
| Stamp overdue | `SEARCH e USING INDEX events_kind_id (kind=?)` | `SEARCH e USING INDEX events_finished_at (kind=? AND at>? AND at<?)` | 50,451 | 676 |
| Five newest Blue Book copies | `SCAN c USING INDEX copies_ready` | Unchanged | 1,005 | 1,005 |
| Stamp keys | `SEARCH events USING COVERING INDEX sqlite_autoindex_events_1 (kind=?)` | Unchanged | 2,000 | 2,000 |
| Proof overdue | `SEARCH w USING INDEX events_kind_id (kind=?)` | Unchanged | 2,997 | 2,997 |

The last three reads use separate data. The newest 1,000 of 50,000 ready copies belonged to another collection, and each of 1,000 nights had a written and a confirmed event.

The count still visits every file in the collection and pagination still walks the offset. Partial indexes on `at` alone left both event queries on `events_kind_id` [measured]. Keeping the equality column first let D1 choose the time ranges with the original SQL.
