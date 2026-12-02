# Reading pipeline cost

Measurements for row 09 (`add-reading-pipeline`), taken in the local Workers test pool with throwaway tests that wrapped `env.DB` and summed each D1 result's `meta.rows_read`. Miniflare's counts; the tests were deleted after the run.

## Walking past ineligible pages (task 4.1.5)

On 2026-12-02 one collection held a backlog of read-once pages, all first read 26 hours before the ask by one measured key (`claude-opus-5-5` / `high`), in four equal groups that a volunteer's `gpt-6.2-astra` / `high` agent cannot take: a document leased to another agent, a document this agent returned with `other`, a file waiting for its cut, and pages its own owner read. Each group was one document of a quarter of the backlog. One ask ran the overdue, measured and oldest choices and answered `no_work` [measured].

| Backlog | Rows read by one ask, first build | Rows read by one ask, as built |
| ---: | ---: | ---: |
| 100 pages | 4,648 | 1,121 |
| 1,000 pages | 383,323 | 10,571 |

The first build grew with the square of the document size: SQLite ran the cut check, written as `EXISTS (… files …)`, after the owner-and-family check, which reads every page of the candidate's document, so each page of an uncut file cost two rows per page of its document (127,761 rows per choice at 250 pages per document) [measured: per-statement counts and `EXPLAIN QUERY PLAN` on the migrated schema]. The cut check is now a scalar subquery that the plan runs first, and a stepped-over page costs about 3.5 rows per choice call [measured: 10,571 / 1,000 / 3]. The plans still search `units_second_family` and `units_second_pair` with an `a_at` range and scan no `units`, `lines` or `events` (test "The second-read choice, the throttle and lines per document use indexes").

A page in a document that is not barred, leased, returned or uncut is eligible and ends the walk. The owner-and-family check still reads the pages of a candidate's document until it finds a barred one, so its cost per candidate is at most the document's page count [estimated: `secondChoiceSql`].

## Comparing a page (task 5.2)

On 2026-12-02, in the local Workers test pool (workerd through Vitest, an Apple M-series laptop under other load), a throwaway test timed `compare` with `performance.now()`, which advanced during computation there (a 30-million-step loop read 31 ms), over 11 runs after 3 warm-ups [measured]:

| Pair | N + M | D × (N + M) | Median | Max |
| --- | ---: | ---: | ---: | ---: |
| 707 words each, nothing in common (the worst shape at W) | 1,414 | 1,999,396 | 7 to 9 ms | 12 ms |
| Two 64 KB pages, 42 words changed, D = 84 | 23,664 | 1,987,776 | 4 ms | 5 ms |

One page stays well under the 50 ms budget of D-7 step 9, so W stays 2,000,000 and is fixed with `layout-2`. A whole second-read send of 20 such 64 KB pages through `/desk/send` took 115 ms wall time in the same pool, D1 and R2 included; it read one R2 object of 1,331,141 bytes (the first send's texts) and wrote one of 1,331,141 bytes [measured]. Peak memory was not measurable in the pool: the trace keeps (D + 1)(D + 2) / 2 integers, about 1 million (4 MB) at D = 1,414 and about 3,600 at D = 84, plus one small object per token, about 12,000 per 64 KB page [estimated: `compare.ts`]. A Worker's 128 MB holds the 20 pages' texts and one page's trace at a time.

## The first-read throttle (task 6.2)

On 2026-12-02 a throwaway test ran `queueChoiceSql` naming one collection and summed `meta.rows_read` [measured]:

| Open lines in the collection | Rows read by the choice | Rows read by the throttle's `NOT EXISTS` alone |
| --- | ---: | ---: |
| 175 on pages not held | 352 | 350 |
| 175 not held and 500 on a held page | 1,352 | 1,350 |
| 675, all on held pages | 1,355 (the choice offers the page) | 1,350 |

Each open line visited costs two rows: its `lines_open_collection` entry and the primary-key probe of its page's `text_use`. So the throttle reads at most 2 × (175 + the collection's open lines on held pages) rows per candidate collection, once in the choice and once in the `taken` guard. Held pages are row 10's and few; 500 open lines on them cost 1,000 rows per call.
