# Mission control reads cost

The projection uses 153,487 units and 11,141 files across five collections. `P` is the number of rows in `projects`, including any other project kinds. `C` is the number of `collection_totals` rows and `H` the number of `hours` rows. The table uses `P = C = 5` and a full 744-hour history. It shows cold reads, including SQLite's temporary grouping reads.

| Query | Rows read per call | Projected rows read |
| --- | --- | ---: |
| `totals` | One lookup of the minute publication by its primary key | 1 |
| `collection-totals` | `max(1, C)` in collection order | 5 |
| `hours` | `max(1, min(H, 744))` in descending hour order | 744 |
| `queues` | `1 + max(1, P)` for the minute publication and the project scan | 6 |
| `collections`, first | `max(1, P) + max(1, 2S + 2G) + max(1, 2F)` | 46,287 |
| `collections`, continuation | `max(1, P) + max(1, 2S + 2G)` | 24,005 |

`F` is the number of files. `S` is the smaller of 6,000 and the number of units after the cursor. `G` is the number of collection and file groups in that slice, at most `S`. The projection charges two reads per sliced unit for indexed traversal and grouping, two per group for grouped output and the file lookup, and two per file for the first call's file scan and grouping. With `S = G = 6,000`, `F = 11,141` and `P = 5`, the first call reads at most `5 + 24,000 + 22,282 = 46,287` rows. The continuation drops the file scan. `queues` reads the same two tables regardless of the backlog.

Local workerd SQLite on a synthetic fixture at those sizes confirmed the slice uses the `units.id` index with `id > ?1`, with one indexed join to `files` per group. The worst-case slice of 6,800 units with one unit per file matched the then-projected 27,200 reads for that statement. The files statement scanned and grouped 11,141 rows for 22,282 reads. These costs required lowering `SLICE` from 25,000. The local run used the relevant tables and indexes in a SQLite-backed Durable Object. SA will check D1's `meta.rows_read`, `meta.duration` and `EXPLAIN QUERY PLAN` for each query, including the first and continuation calls of `collections`, on staging after rebasing. The limit is 50,000 rows and 1 s per call.

Staging measurement (SA, 2026-12-15, `wrangler d1 execute stillalone-staging --env staging --remote --json`, all statements of a call summed; staging holds 16,186 units and 575 files):

| Query | Rows read | Duration |
| --- | ---: | ---: |
| `totals` | 1 | 0.5 ms |
| `collection-totals` | 2 | 0.2 ms |
| `hours` | 256 | 0.8 ms |
| `queues` | 4 | 0.5 ms |
| `collections`, first call | 14,107 | 10.9 ms |
| `collections`, continuation | 12,077 | 8.3 ms |

Query plans: the slice is `SEARCH units USING INDEX sqlite_autoindex_units_1 (id>?)` with a temporary B-tree per `GROUP BY` and the `files` join `SEARCH … sqlite_autoindex_files_1 (id=?)`; the first call's file count is one `SCAN files`. Every call is within 50,000 rows read and 1 s; the production bound is the projection above.

Plans of the other statements on staging:

- `totals / queues`: `SEARCH totals USING INTEGER PRIMARY KEY (rowid=?)`
- `collection-totals`: `SCAN collection_totals USING INDEX sqlite_autoindex_collection_totals_1`
- `hours`: `SCAN hours`
- `queues stops`: `SCAN projects USING INDEX sqlite_autoindex_projects_1`
- `collections projects`: `SCAN projects USING INDEX sqlite_autoindex_projects_1`
