# Settle queue cost

Measurements for row 11 (`add-settle-queue`), taken on 2026-12-03 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under other load) with a throwaway test that wrapped `env.DB` and `env.SCANS`, counted every D1 call and R2 `get`, `head` and `put`, and summed each D1 result's `meta.rows_read`, `meta.rows_written` and `meta.duration`. Miniflare's counts; the test was deleted after the run. Staging numbers are owed (task 6.4 and section 8).

## Requests (task 6.1)

One open project, one page with two open lines read by agents of two other owners, the person signed in: the clean path, where the first ranked line is offered. Every count includes the session middleware's read of the person (row 04) [measured].

| Request | D1 calls | Rows read | Rows written | R2 calls |
| --- | ---: | ---: | ---: | --- |
| `GET /review` | 3 | 6 | 0 | 0 |
| `GET /review/line` | 4 | 68 | 0 | 2 `get` (the two raw sends), 1 `head` (the scan); with withheld candidates, up to 3 pair reads and 6 `get` [read from `nextLine`, `LIMIT 3`] |
| `GET /review/scan?page=…&v=…` | 2 | 12 | 0 | 1 `get` |
| `POST /review/line`, answer A | 4 (one is the batch of 5 statements) | 30 | 10 | 0 |
| `POST /review/line`, the same post again | 3 | 7 | 0 | 0 |
| `POST /review/line` on a line already settled | 5 (the batch fails and returns no counts) | 8 | 0 | 0 |
| `GET /review/done?sitting=…` | 2 | 8 | 0 | 0 |

These match the design's call count ("Expected cost"): the line page makes the session read, the ranking, the pair read and the sitting read, with no totals read while a line is offered; a decision makes the session read, `write`'s key lookup, the batch and the E5 read by id; a retry returns the receipt from the key lookup and the E5 read; a refusal adds the refusal read. The ten rows written by the first post, index entries included, are the E5 (3), its `settling` ledger row (4) and the line (3); it was not the page's last line, so the readings' ledger insert and the `UPDATE units` wrote 0 [measured: per-statement counts].

Plans: the ranking query searches `lines_open_collection` per open project and probes `units` and `events` by primary key and `agents_owner`; it scans no `units`, `lines` or `events` table [measured: `EXPLAIN QUERY PLAN` on a local SQLite copy of the migrated schema with 1,000 and 10,000 open lines]. The other statements read by primary key, by `events`' unique `(kind, idem_key)` index, or through `INDEXED BY lines_unit_status`, `units_document` and `events_decision_person`, which fail the statement if the index is missing [read from `src/desk/settle.ts` and `src/desk/reading.ts`, not planned separately].

## The choice at 1,000 and 10,000 open lines (task 6.2)

Four open collections, documents of ten pages, two open lines per page, every tenth page `held`, every seventh page first read by an agent of the measuring person (own work), the other readings by agents of two other owners, and a first-read backlog of as many `not_started` pages as there are pages with lines. `GET /review/line` over all collections, five runs each [measured]:

| Open lines | Skipped lines | Ranking query D1 time, median (max) | Ranking query rows read | Whole request: D1 calls, rows read |
| ---: | ---: | --- | ---: | --- |
| 1,000 | 0 | 3 ms (3 ms) | 16,315 | 4, 16,342 |
| 1,000 | 20 | 3 ms (3 ms) | 16,234 | 4, 16,261 |
| 10,000 | 0 | 34 ms (39 ms) | 163,009 | 4, 163,036 |
| 10,000 | 20 | 37 ms (39 ms) | 162,928 | 4, 162,955 |

The offer stays under the design's 50 ms of D1 time at 10,000 open lines, so no stored count is proposed (D-3). The first-read backlog adds nothing: the query starts from `lines`. Each open line costs about 16 rows read, not the 2 the design counted (its index entry and the `units` probe): the window counts, the own-work probe through `agents_owner` and `events`, and the second pass over the materialized lines for the own-work answer each count their rows [estimated: plan and per-line ratio 163,009 / 10,000]. At 10,000 open lines, 1,000 offers a day read about 163 million rows, about 4.9 billion a month; with the 12.2 billion projected for ingestion and scheduled jobs the account stays inside the paid plan's 25 billion included reads [estimated: allowance and projection in `docs/d1-size-and-cost.md`]. Break-even: at 10,000 open lines an offer reads about 163,000 rows, so the 12.8 billion reads a month left after the projection cover about 2,600 offers a day (12,826,220,000 / 30 / 163,036), roughly 7 settler-hours at 10 s a line; each further 1,000 offers a day costs about $4.90 a month at $0.001 per million rows [estimated]. Local times are not D1's; the staging timing is owed.

## Page bytes (task 6.3)

| File | Uncompressed | gzip -9 | Brotli q11 | Budget |
| --- | ---: | ---: | ---: | --- |
| `public/assets/review/v1/review.js` | 2,356 B | 925 B | 770 B | 2,400 B uncompressed (2,048 B until P149; 2,041 B, 790 B and 629 B before the insert buttons) |
| `public/assets/review/v1/review.css` | 3,923 B | 1,207 B | 988 B | 4 KB uncompressed |

Only Review loads them; the script only on the line state, with `defer`. The shell, tokens and shared stylesheet are unchanged, so every other page adds 0 bytes [measured: `git diff` of `src/design`, `public/assets/v1`, `v2`, `v3` and `public/_headers` is empty].

## Owed

- Task 6.4: authenticated mobile Lighthouse on staging with the largest page image (performance, LCP, CLS); the scan's bytes and transfer time cold and for a second line of the same page; zoom and the readings with scripts off.
- D1 time of the ranking query on staging at a realistic number of open lines.
- Section 8: the staging run and its aggregate cost note (seconds per line, lines per page, queue order, credit).
