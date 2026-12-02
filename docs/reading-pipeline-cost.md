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
