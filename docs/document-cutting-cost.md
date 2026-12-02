# Document cutting cost

On 2026-12-02 the reviewer ran a throwaway test in the local Workers test pool [measured]. The test was not committed. It wrapped `env.DB`, counted D1 binding calls (`first`, `all`, `run`, `batch`) and statements, and summed each result’s `meta.rows_read` and `meta.rows_written`. The registry sync loaded one shown file in one open collection. A project agent cut it, then a volunteer’s agent took a first read. The runs used N = 2, 20 and 60 pages [measured]. Each request includes `agentByKey`. Rows are Miniflare’s counts for this small database, including index entries.

## Cost per call

All entries are [measured]. N is the file’s page count.

| Call | N | HTTP result | D1 binding calls | Statements | Rows read | Rows written |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Cutting ask | 2 | 201 leased | 7 | 8 | 34 | 7 |
| Cutting ask | 20 | 201 leased | 7 | 8 | 106 | 7 |
| Cutting ask | 60 | 201 leased | 7 | 8 | 266 | 7 |
| Ask with cutting lease held | 2 | 409 lease_held | 3 | 3 | 14 | 0 |
| Ask with cutting lease held | 20 | 409 lease_held | 3 | 3 | 68 | 0 |
| Ask with cutting lease held | 60 | 409 lease_held | 3 | 3 | 188 | 0 |
| Send first cut, 2 documents | 2 | 200 received | 7 | 13 | 55 | 10 |
| Send first cut, 2 documents | 20 | 200 received | 7 | 13 | 253 | 46 |
| Send first cut, 2 documents | 60 | 200 received | 7 | 13 | 693 | 126 |
| Send first cut, 1 document | 20 | 200 received | 7 | 13 | 253 | 46 |
| Repeat cut send, each run | 2, 20, 60 | 200 received | 4 | 4 | 12 | 0 |
| Volunteer’s first-read ask after cut | 2 | 201 leased | 8 | 9 | 34 | 7 |
| Volunteer’s first-read ask after cut | 20 | 201 leased | 8 | 9 | 79 | 7 |
| Volunteer’s first-read ask after cut | 60 | 201 leased | 8 | 9 | 179 | 7 |
| Volunteer’s ask, file uncut | 20 | 200 no_work | 5 | 5 | 52 | 1 |
| Return reading lease with `boundary`, 2-page document | — | 200 returned | 6 | 8 | 20 | 5 |
| Recut ask, 1 flagged document | 20 | 201 leased | 8 | 9 | 166 | 6 |
| Send recut, 2-page document split in two, other kept, no lease ended | 20 | 200 received | 7 | 13 | 189 | 10 |
| Send recut, both documents retired, all pages changed, 1 live reading lease ended | 20 | 200 received | 7 | 13 | 290 | 49 |

- A cutting ask on a new file takes 7 binding calls and 8 statements at any N without a named project. It reads about 4N + 26 rows and writes 7 [estimated: fit to the measured N = 2, 20, 60].
- A first cut send takes 7 binding calls and 13 statements at any N and any document count. It reads about 11N + 33 rows and writes about 2N + 6 because every page moves out of `d000` [estimated: fit to the measured N = 2, 20, 60].
- On a recut, only pages whose document changes are written. Allow 6 fixed rows, 2 per changed page and about 3 per live reading lease ended [estimated: the two recut runs, 10 and 49 rows].
- Every ask that chooses new work tries the cutting choice first. A volunteer’s first-read ask takes 8 calls against 7 in row 07 [measured]. A `boundary` return takes 6 calls against 5 for a row 07 return [measured]. In `returnLease` in `src/desk/leases.ts`, the extra call reads the lease kind before the write. The batch also updates `files`. [Job desk cost](job-desk-cost.md)

The cut send took 7 calls as expected. The cutting ask took 7 and the recut ask took 8 [measured]. The design allowed about 8 for a cutting ask and 9 for a recut [estimated: design, Expected cost]. The run named no project. Naming one adds the project-state lookup.

A successful cut send runs 13 statements [measured]. The split is six outside the batch and seven inside [estimated: `sendCut` in `src/desk/cutting.ts`]. Outside, it reads the key, updates `last_call`, reads the lease and the current documents, looks up the receipt, then reads the outcome after the batch. In order, the batch inserts E1 `submitted`, ends the cutting lease, inserts E2 `cutting`, inserts all recut endings with one `INSERT … SELECT`, updates the leases those endings name, assigns changed pages with one `UPDATE units … FROM json_each`, and runs `UPDATE files SET cut_at`. [Cut send](../src/desk/cutting.ts)

## Query plans

The reviewer ran `EXPLAIN QUERY PLAN` in the same pool with `?1` set to the current time, `?2` to NULL and `?3` to an agent id [measured].

`cuttingChoiceSql` [measured]

```text
SCAN p
SCALAR SUBQUERY 4
  SEARCH a USING INDEX sqlite_autoindex_agents_1 (id=?)
  SEARCH o USING INDEX sqlite_autoindex_people_1 (id=?)
SEARCH c USING INDEX sqlite_autoindex_files_1 (id=?)
CORRELATED SCALAR SUBQUERY 3
  SEARCH x USING INDEX files_uncut (collection=?)
  CORRELATED SCALAR SUBQUERY 1
    SEARCH l USING INDEX leases_document (document=?)
  CORRELATED SCALAR SUBQUERY 2
    SEARCH r USING INDEX leases_document (document=? AND agent=?)
    SEARCH e USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)
USE TEMP B-TREE FOR ORDER BY
```

`queueChoiceSql` [measured]

```text
SCAN p
SEARCH u USING INDEX sqlite_autoindex_units_1 (id=?)
CORRELATED SCALAR SUBQUERY 4
  SEARCH f USING INDEX units_first_read (collection=?)
  CORRELATED SCALAR SUBQUERY 2
    SEARCH l USING INDEX leases_document (document=?)
  CORRELATED SCALAR SUBQUERY 3
    SEARCH r USING INDEX leases_document (document=? AND agent=?)
    SEARCH e USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)
  SEARCH c EXISTS USING INDEX sqlite_autoindex_files_1 (id=?)
USE TEMP B-TREE FOR ORDER BY
```

Both plans scan only `projects` (`p`). The project-account check runs once per cutting choice as an uncorrelated scalar subquery. The first-read walk adds one primary-key search on `files` per walked page [measured]. “The cutting and first-read choices use an index” checks both queue indexes, the file lookup and the sole scan in each plan. [Index test](../test/document-cutting.test.ts)

While a file is uncut in an open collection, each first-read ask that walks its pages finds no work in that file [estimated: design.md, Risks].

## Per cut file

For a 20-page shown file, allow one cutting ask, at most one keep while the cut takes minutes, one scan per shown page and one send. With one keep, that is about 7 + 3 + 20 × 3 + 7 = 77 D1 binding calls and 20 R2 GETs. The cut lives in E2 and takes no R2 PUT [estimated: table above and row 07 keep and scan costs]. [Job desk cost](job-desk-cost.md)

P21 adds no page or browser JavaScript.

## Owed (staging)

| Staging measurement | Result |
| --- | --- |
| ARX 0197 pages whose state differs from `not_started` before migration | **owed (staging)** |
| Live leases before migration | **owed (staging)** |
| Leases and events on the placeholder `br-an/ARX.0.0.197/d001` before migration | **owed (staging)** |
| Files affected and pages moved to `d000` by migration `0006` | **owed (staging)** |
| Seconds for a cutting ask, a cut send and a repeated send, each timed separately | **owed (staging)** |
| Documents the cutter chose on ARX 0197, one line per document | **owed (staging)** |
| Seconds and pages per minute for each cut, compared with the largest launch file under the two-hour cap | **owed (staging)** |
| Document flagged by a `boundary` return, its recut and the ids retired | **owed (staging)** |
| E1 and E2 rows for each cut | **owed (staging)** |
| D1 rows read and written per call | **owed (staging)** |
| ARX 0197 first-read pages per hour for Open Question 3 | **owed (staging)** |
