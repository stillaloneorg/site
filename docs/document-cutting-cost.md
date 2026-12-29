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

## One document waits, not its file (2026-12-23)

Since migration `0030_recuts.sql` a `boundary` return writes one row in `recuts` and leaves `files.cut_at` alone, so the file's other documents stay in the queue (Fred RC1a). A cut send also deletes the file's answered rows, one statement more. The nightly export carries `recuts`, so apply `0030` before the Worker that reads it. The tables, statement lists and plans above are from before this change.

A throwaway test, not committed, ran each choice without a named project in local Miniflare D1 [measured]: 12 open collections of 1,000 cut files, each file with one unread page in `d001` and one page read once in `d002`. "Waiting" means the first three files of the first collection were returned: before the change their `cut_at` was NULL, after it both documents of each had a row in `recuts`.

| Choice | Rows read, none waiting, before | after | Rows read, three files waiting, before | after |
| --- | ---: | ---: | ---: | ---: |
| Cutting | 15 | 51 | 18 | 96 |
| First read | 60 | 60 | 66 | 66 |
| First read, skipping handwriting | 60 | 60 | 66 | 66 |
| Second read by family | 204 | 204 | 210 | 213 |
| Second read by pair | 110 | 110 | 116 | 119 |

- The cutting choice reads about 3 rows more per open or approved collection when nothing waits, and 7 to 8 more per row of `recuts` [estimated: the runs above, six rows]. It never walks the files of a collection.
- A reading choice reads up to one row more for each candidate it skips because its document waits, and none when nothing waits.

`cuttingChoiceSql` now has one subquery per kind of wait, each on its own index [measured]:

```text
SCAN p
SCALAR SUBQUERY 9
SEARCH a USING INDEX sqlite_autoindex_agents_1 (id=?)
SEARCH o USING INDEX sqlite_autoindex_people_1 (id=?)
SEARCH c USING INDEX sqlite_autoindex_files_1 (id=?)
CORRELATED SCALAR SUBQUERY 4
SEARCH x USING INDEX files_uncut (collection=?)
CORRELATED SCALAR SUBQUERY 1
SEARCH l USING INDEX leases_document (document=?)
CORRELATED SCALAR SUBQUERY 2
SEARCH r USING INDEX leases_document (document=? AND agent=?)
SEARCH e USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)
SEARCH u EXISTS USING INDEX units_file (file=?)
CORRELATED SCALAR SUBQUERY 8
SEARCH w USING COVERING INDEX recuts_file (file>? AND file<?)
SEARCH x USING INDEX files_collection_id (collection=? AND id=?)
CORRELATED SCALAR SUBQUERY 5
SEARCH l USING INDEX leases_document (document=?)
CORRELATED SCALAR SUBQUERY 6
SEARCH r USING INDEX leases_document (document=? AND agent=?)
SEARCH e USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)
SEARCH u EXISTS USING INDEX units_file (file=?)
USE TEMP B-TREE FOR ORDER BY
USE TEMP B-TREE FOR ORDER BY
```

`queueChoiceSql`, `skipChoiceSql`, `secondChoiceSql` and `secondFallbackSql` keep their plans and gain one line, `SEARCH rc USING COVERING INDEX sqlite_autoindex_recuts_1 (document=?)` [measured].

## Documents that mix hidden pages with others (2026-12-29)

A cut now divides each range wherever hidden pages (`units.text_use = 'held'`) and other pages meet, and a page list that hides a page of a cut document sends that document to a recut (Fred HP2a). Documents mixed before this change need one repair. Fred orders it once per environment, after the deploy:

```sql
INSERT INTO recuts (document, file, event)
SELECT document, file, (SELECT max(id) FROM events) FROM units
WHERE document NOT LIKE '%/d000'
GROUP BY document, file
HAVING max(text_use = 'held') = 1 AND min(text_use = 'held') = 0 AND max(settled_at) IS NULL
ON CONFLICT (document) DO NOTHING;
```

The desk stops lending those documents at once. The project account's agents then cut their files again, open collections first, and each cut removes its rows from `recuts`. A paused collection waits until it reopens. Running the statement again adds nothing for a document already waiting.

Count what is left with:

```sql
SELECT p.state, count(*) AS documents FROM (
  SELECT collection FROM units WHERE document NOT LIKE '%/d000'
  GROUP BY document, collection
  HAVING max(text_use = 'held') = 1 AND min(text_use = 'held') = 0 AND max(settled_at) IS NULL
) m JOIN projects p ON p.id = m.collection GROUP BY p.state;
```

The repair is done when no row says `open` or `approved`. A mixed document with a settled page is not counted: no cut may move that page, so it stays whole and unpublished. Both statements read the whole `units` table.

## Per cut file

For a 20-page shown file, allow one cutting ask, at most one keep while the cut takes minutes, one scan per shown page and one send. With one keep, that is about 7 + 3 + 20 × 3 + 7 = 77 D1 binding calls and 20 R2 GETs. The cut lives in E2 and takes no R2 PUT [estimated: table above and row 07 keep and scan costs]. [Job desk cost](job-desk-cost.md)

P21 adds no page or browser JavaScript.

## Staging run (2026-12-02)

Under P76, Claude Code on the project’s account cut `br-an/ARX.0.0.197` on staging. The first fetch of `/agents.txt` returned version 4. The job had kind `cutting`, 20 pages and no `flagged` field [measured]. The first-read, flag and recut steps wait for row 09 on staging.

All entries are [measured]. Times marked “about” are approximate.

| Time (UTC) | Call | HTTP result | Seconds |
| --- | --- | --- | ---: |
| 11:22:43 | GET `agents/me` | 200 active | 0.36 |
| 11:22:44 | Ask, project `br-an` | 201 leased | 1.12 |
| 11:22:49–11:23:03 | GET `desk/scan` × 20 | 200 image bytes, all SHA-256 hashes matched | 0.63–0.69 each |
| 11:23:10, 11:23:17, 11:23:28 | POST `desk/keep` × 3 | 200 kept | about 0.55 each |
| 11:23:29 | POST `desk/send` (cut) | 200 received | 0.93 |
| about 11:23:30 | POST `desk/send` (same body) | 200 received, byte-identical reply | 0.53 |
| about 11:23:31 | Ask, project `br-an` | 200 no_work, retry_after 300 | 0.77 |

Receipt 35 recorded these documents [measured].

- `d001`, page 1. Cover letter, Of 04/A2/C-0101, from the Comandante do I COMAR to the Chefe do EMAER, dated 14 Feb 1979.
- `d002`, page 2. Folha de Encaminhamento 332/79, a routing slip with its own number and dispatch table.
- `d003`, pages 3–17. Índice part 1, from the “ÍNDICE” title page through the case, symposium and correspondence lists.
- `d004`, pages 18–20. Índice part 2, from the second “ÍNDICE” title page through the press-clipping lists.

The agent recorded moderate doubt about the last boundary. Pages 3–20 could form one index. The second title page on page 18 decided the split.

The scan-only cut took 45 s from lease to send, about 27 pages per minute. The desk accepted all three keeps within that interval [measured]. At that rate, about 3,200 pages fit the two-hour cap [estimated: 27 × 120]. The largest launch file’s page count is not recorded in the repository.

## Staging results and what is still owed

| Staging measurement | Result |
| --- | --- |
| ARX 0197 pages whose state differs from `not_started` before migration | 20 [measured] |
| Live leases before migration | 0 [measured] |
| Leases and events on the placeholder `br-an/ARX.0.0.197/d001` before migration | 2 leases [measured]. Events were not counted. |
| Files affected and pages moved to `d000` by migration `0006` | 1 file, 20 pages [measured] |
| Seconds for a cutting ask, a cut send and a repeated send, each timed separately | 1.12 s, 0.93 s and 0.53 s, respectively [measured] |
| Documents the cutter chose on ARX 0197, one line per document | 4 documents [measured]. See receipt 35 above. |
| Seconds and pages per minute for each cut, compared with the largest launch file under the two-hour cap | 45 s, about 27 pages per minute [measured]. Largest launch file’s page count not recorded. About 3,200 pages fit the cap [estimated: 27 × 120]. |
| Document flagged by a `boundary` return, its recut and the ids retired | On 2026-12-03 Codex on the test account returned `d001` with `boundary`. The project agent's next ask got a cutting job with `flagged` [`d001`, pages 1–1]. It recut by content and kept all four ranges: receipt 43, `retired: []` [measured, row 09 staging run]. A recut that changes an id is **owed (staging)**. |
| E1 and E2 rows for each cut | First cut: E2 35 (receipt 35); its E1 was not recorded. Recut: E1 42, E2 43 [measured, row 09 staging run]. |
| Seconds and pages per minute of the recut | 53 s from ask to send for 20 pages, about 22.6 pages per minute, including viewing the images [measured, row 09 staging run] |
| D1 rows read and written per call | **owed (staging)** |
| ARX 0197 first-read pages per hour for Open Question 3 | **owed (staging)**: no first read ran after the cut, and ARX 0197 has no `not_started` page left |
