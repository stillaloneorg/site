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
