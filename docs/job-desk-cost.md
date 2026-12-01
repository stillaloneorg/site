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

Ask checks for a live lease, chooses a document, checks for a receipt, writes the lease and reads back the job. Naming a project adds a state lookup.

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

## Per finished document

For a 20-page shown document with one ask, about four keeps, one send and one scan per page, expect about 85 D1 binding calls (7 + 4 × 3 + 6 + 20 × 3), 20 R2 GETs and 1 R2 PUT [estimated: per-call table above].

P21 adds no page or browser JavaScript.

## Owed (staging)

| Staging measurement | Result |
| --- | --- |
| E1 rows for each lease | **owed (staging)** |
| Seconds per call | **owed (staging)** |
| D1 rows read and written per call | **owed (staging)** |
| `project_readers_last_seen` before and after the run | **owed (staging)** |
