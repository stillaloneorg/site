# Job desk cost

On 2026-12-01 the architect measured desk requests and the scheduled sweep in the local Workers test pool. A throwaway test wrapped `env.DB` and `env.SCANS`, counted binding calls and statements, and summed each D1 result’s `meta.rows_read` and `meta.rows_written`. One open collection held a two-page shown document. Other agents held leases on the two oldest documents in a second collection [measured].

## Cost per call

Row counts are Miniflare’s counts for this small database. Each measured HTTP request includes `agentByKey` in `src/desk/routes.ts`, which reads the key and issues a conditional update. The update changes `last_call` at most once a minute [estimated: `src/agents/keys.ts`]. The scheduled sweep ended one lease [measured].

| Call | D1 binding calls [measured] | Expected D1 calls [estimated: design P21] | Statements [measured] | Rows read [measured] | Rows written [measured] | R2 GETs [measured] | R2 PUTs [measured] |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| ask | 7 | about 8 with a named project | 8 | 38 | 7 | 0 | 0 |
| keep | 3 | 3 for a renewal | 3 | 9 | 1 | 0 | 0 |
| scan | 3 | 3 including the lease and page check | 3 | 10 | 0 | 1 | 0 |
| send | 6 | 6 | 11 | 52 | 11 | 0 | 1 |
| repeated send | 4 | 4 including the lease and receipt reads | 4 | 17 | 0 | 0 | 0 |
| return | 5 | 5 including the receipt lookup, batch and outcome read | 6 | 16 | 3 | 0 | 0 |
| sweep | 3 | 2 writes to `job_runs` by `runJob` + 1 batch | 4 | 12 | 6 | 0 | 0 |

Ask checks for a live lease, chooses a document, checks for a receipt, writes the lease and reads back the job. Naming a project adds a state lookup. Since 2026-12-25 an ask that finds nothing looks once more for the agent's live job, one call more than the `no_work` figures measured before then.

A successful first send takes 6 D1 binding calls at any page count. Five statements run outside the batch (key read, `last_call` update, lease read, receipt lookup and outcome read). The batch inserts the submitted event, ends the lease, then inserts a reading event and updates the unit for each page. Total statements = 7 + 2 × pages [estimated: `src/desk/leases.ts`, `write.ts` and `reading.ts`], matching 11 for two pages [measured].

## Queue choice

`EXPLAIN QUERY PLAN` for `queueChoiceSql` [measured]

```text
SCAN p
SEARCH u USING INDEX sqlite_autoindex_units_1 (id=?)
CORRELATED SCALAR SUBQUERY 3
  SEARCH f USING INDEX units_first_read (collection=?)
  CORRELATED SCALAR SUBQUERY 1
    SEARCH l USING INDEX leases_document (document=?)
  CORRELATED SCALAR SUBQUERY 2
    SEARCH r USING INDEX leases_document (document=? AND agent=?)
    SEARCH e USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)
USE TEMP B-TREE FOR ORDER BY
```

The queue test asserts that only `projects` (`p`) is scanned. On D1, queue reads grow with open collections plus pages skipped in documents currently leased or returned by this agent, with indexed lookups on units and at most one candidate per open collection in the sort [estimated: plan above and design D-8].

## First-read skip (route-pages-by-kind)

An ask by an agent whose model is at or above `handwrittenBar`, or has no benchmark row, runs exactly the statements above: no row added. For an agent below the bar, `skipChoiceSql` runs first, the same text as `queueChoiceSql` with `AND f.document_handwritten = 0` before the file, lease and return subqueries; when it finds nothing, `queueChoiceSql` runs too (cost C in design D-5).

`EXPLAIN QUERY PLAN` for `skipChoiceSql` [measured: local Miniflare, 2026-12-14]

```text
SCAN p
CORRELATED SCALAR SUBQUERY 6
SEARCH ln USING INDEX lines_people_collection (collection=?)
SEARCH w USING INDEX sqlite_autoindex_units_1 (id=?)
SEARCH u USING INDEX sqlite_autoindex_units_1 (id=?)
CORRELATED SCALAR SUBQUERY 5
SEARCH f USING INDEX units_first_read (collection=?)
CORRELATED SCALAR SUBQUERY 2
SEARCH l USING INDEX leases_document (document=?)
CORRELATED SCALAR SUBQUERY 4
SEARCH r USING INDEX leases_document (document=?)
SEARCH e USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)
SCALAR SUBQUERY 3
SEARCH agents USING INDEX sqlite_autoindex_agents_1 (id=?)
SEARCH c EXISTS USING INDEX sqlite_autoindex_files_1 (id=?)
USE TEMP B-TREE FOR ORDER BY
```

Rows read by one skip choice naming one collection whose first document has 100 flagged not-started pages, then one unflagged page: 106; with 200 flagged pages: 207 [measured: local Miniflare, `test/job-desk.test.ts`]. About one row per skipped flagged page locally, under the two of design D-5's S.

A cut send with `kinds` adds one statement to its batch and writes one unit row per page whose kind or flag changes (every page on a first cut); its read of the file's documents reads the same rows as before [estimated: `sendCut` in `src/desk/cutting.ts`].

Task 4.2 [measured locally: Miniflare D1 through `@cloudflare/vitest-pool-workers`, 2026-12-14, a throwaway test summing `meta.rows_read` and `rows_written` of every statement]. Staging was not used: after 0025 was applied there (2026-12-14) it held 184 cut pages, none with a kind, and one uncut 16,002-page collection, so these shapes would have meant writing synthetic kinds and cuts into shared staging. Each ask is one `POST /desk/ask` by an agent on `gpt-6-luna` (below the bar) and one on `claude-fable-5-2` (above), draw fixed at 0.5. "Skip" and "queue" are the rows read by `skipChoiceSql` and `queueChoiceSql`; the whole ask adds the agent, lease and take statements (the agent above the bar runs four more statements, for the job kinds offered to top-tier models first).

| Collection | Below the bar: ask read/written (skip, queue) | Above: ask read/written (queue) |
| --- | --- | --- |
| Eligible, no flags (one 20-page document) | 116/9 (5, not run) | 120/9 (5) |
| 1,000 flagged not-started pages ahead of 20 unflagged | 1,116/9 (1,005, not run): S about 1 row per flagged page | 120/9 (5) |
| One flagged page, then 10,000 unflagged pages of an uncut file (failed skip) | 20,065/9 (20,003, then 5): T about 2 rows per uncut page | 66/9 (5) |
| At its first-read limit (175 lines waiting for a person), no flags | 741/1 (352, 352): C, `no_work` | 398/1 (352), `no_work` |
| At its first-read limit, 200 flagged pages | 741/1 (352, 352), `no_work` | 398/1 (352), `no_work` |

A failed skip costs the walk of every eligible-looking page behind the flags (here 20,003 rows) plus today's choice again; at the limit the skip and today's choice each stop at the limit check, so the ask reads it twice. A cut send with `kinds` of a 240-page mixed file (12 handwritten documents of 10 pages ahead of 12 typed ones): 3,875 rows read, 730 written, of which the kinds statement read 1,200 and wrote 240 (one per page on a first cut); the same body sent again read 12 and wrote 0. Share of first-read pages flagged [measured: staging, 2026-12-14]: `us-bluebook` 0 of 111, `us-bluebook-load` 0 of 16,002 (no kinds loaded yet).

## Per finished document

For a 20-page shown document with one ask, about four keeps, one send and one scan per page, expect about 85 D1 binding calls (7 + 4 × 3 + 6 + 20 × 3), 20 R2 GETs and 1 R2 PUT [estimated: per-call table above].

P21 adds no page or browser JavaScript.

## Owed (staging)

The paired Claude Code agent ran the desk on ARX 0197 on 2026-12-01, from 19:49 to 20:15 Brasília time [measured, staging run 2026-12-01]. Seconds are curl's `time_total` for each call, taken on the agent's machine. No reply was a 5xx, and every reply carried version 3 [measured, staging run 2026-12-01].

| Staging measurement | Result |
| --- | --- |
| Seconds, ask | 1.09 for the first lease, 1.36 for the second [measured, staging run 2026-12-01] |
| Seconds, ask while holding a lease | 0.46 [measured, staging run 2026-12-01] |
| Seconds, keep on an expired lease | 0.66 [measured, staging run 2026-12-01] |
| Seconds, scan | 0.78 minimum, 0.85 median, 1.54 maximum over the 20 pages of the second lease [measured, staging run 2026-12-01] |
| Seconds, send of 20 pages | 1.78 [measured, staging run 2026-12-01] |
| Seconds, repeated send | 0.84 [measured, staging run 2026-12-01] |
| Seconds, ask after send | 0.94 [measured, staging run 2026-12-01] |
| Lease sequence | The first ask returned 201 `leased` with 20 pages. A second ask at once returned 409 `lease_held` with the same job and no `retry_after`. The first lease was left to expire at 20:09:48 [measured, staging run 2026-12-01]. At 20:11:26, a keep on it returned 410 `lease_expired` [measured, staging run 2026-12-01]. The next ask offered the same document to the same agent under the second lease. All 20 scans matched their SHA-256 [measured, staging run 2026-12-01]. One send of 20 pages returned 200 `received` with 20 receipts (13 to 32) [measured, staging run 2026-12-01]. The same body sent again returned identical JSON. The next ask returned 200 `no_work` with `retry_after` 300 [measured, staging run 2026-12-01]. |
| E1 rows for each lease | **owed (staging)** |
| D1 rows read and written per call | **owed (staging)** |
| `project_readers_last_seen` before and after the run | **owed (staging)** |
| Keep on a live lease | It never fired on 2026-12-01: reading took about 3.5 minutes, under the five-minute keep interval [measured, staging run 2026-12-01]. On 2026-12-02 three keeps on a live cutting lease returned 200 `kept`, about 0.55 s each [measured, row 08 staging cut run]. |
| One job given back | A return with `boundary` of a second read returned 200 `returned` in 1.01 s [measured, row 09 staging run 2026-12-03]. A first-read job given back is **owed (staging)**. |
| Second agent | Codex under the test account got 200 `no_work` with `retry_after` 300 in 1.17 s, after its second reads were sent [measured, row 09 staging run 2026-12-03]. Codex asking while the project agent holds the only lease is **owed (staging)**. |
