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

## Second-read ask, send and retry

On 2026-12-02 the conductor measured one document of N shown pages in the local Workers test pool. One volunteer’s agent read it first (A). A different owner’s `gpt` agent read it second (B). The texts differed by one word on each page, so each page opened one line. Throwaway tests counted D1 binding calls, statements, `meta.rows_read` and `meta.rows_written` on `env.DB`, and gets, puts and bytes on `env.SCANS`. The tests were deleted after the run.

Each series below gives the results for N = 1, 2, 4 and 8 pages, in that order. A single value was the same at every size [measured].

| Call | D1 binding calls | Statements | Rows read | Rows written | R2 gets (bytes) | R2 puts (bytes) |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Ask for a second read | 10 | 11 | 99, 107, 123, 155 | 7, 6, 6, 6 | 0 | 0 |
| Send | 7 | 14, 20, 32, 56 | 60, 100, 180, 340 | 14, 25, 47, 91 | 1 (138, 275, 549, 1,103) | 1 (139, 277, 553, 1,111) |
| Retry with the same body | 4 | 4 | 14, 17, 23, 35 | 0 | 0 | 0 |

The following formulas fit all four measured sizes [estimated from N = 1, 2, 4 and 8 above].

| Call | Statements | Rows read | Rows written |
| --- | ---: | ---: | --- |
| Ask for a second read | 11 | 91 + 8N | 7 at N = 1, otherwise 6 in these runs |
| Send, one open line per page | 8 + 6N | 20 + 40N | 3 + 11N |
| Retry with the same body | 4 | 11 + 3N | 0 |

Each further open line adds its row and index entries. The send reads one R2 object per distinct first send and writes one object with B’s texts. A recut can combine several first sends in one document, as the test “Mixed pages after a recut keep their first receipts and the whole offer commits together” checks. Bytes depend on the serialized JSON of the pages, texts and hashes [estimated from the measured objects and the send format].

The design estimated 8 to 11 D1 binding calls for the ask, 7 for the send and 4 for the retry. The measurements fit those counts and the expected R2 operations. The write figures use different units. The design counted the lease and its taken event for the ask, and the submitted event, lease update, reading events, page updates, comparisons, lines and any settlement for the send. D1’s request totals include index writes and any `last_call` update. No page settled in this sample [measured]. [Expected cost (P21)](../openspec/changes/add-reading-pipeline/design.md#expected-cost-p21)

## Query plans

These are the `EXPLAIN QUERY PLAN` searches asserted on the migrated schema by “The second-read choice, the throttle and lines per document use indexes” and “The queue's choice uses an index, never a scan of units” [measured in the Workers tests].

| Choice or count | Index searches |
| --- | --- |
| Oldest overdue second read (`secondFallbackSql`, `?7 = now − 86400`) | `units_second_family` by collection and family, with an `a_at` range |
| Best measured second read (`secondChoiceSql`) | `units_second_pair` by collection and pair key, with an `a_at` range |
| Oldest eligible second read (`secondFallbackSql`, `?7 = now`) | `units_second_family` by collection and family, with an `a_at` range |
| First read (`queueChoiceSql`) | `units_first_read` for the candidate and `lines_open_collection` for the throttle |
| Open lines of one document | `units_document` for the pages, then `lines_unit_status` for each page’s open lines |

None of these plans scans `units`, `lines` or `events`.

## What `layout-2` settles on the pilot’s pages

On 2026-12-02 a throwaway script ran the steps in `src/desk/compare.ts` on the same 73 pilot pages for each pair. It read the texts as `06-pilot/digitisation/settle-exp/linebreaks/lb.py` does, with Sonnet or Opus as A. Percentages use all items formed in step 6 as the denominator [measured].

| Result [measured] | Sonnet + Sol | Opus + Astra |
| --- | ---: | ---: |
| Pages | 73 | 73 |
| Pages taking the line-pair fallback | 0 | 0 |
| Items of step 6 | 935 | 812 |
| Settled by step 7.3 (punctuation and case) | 63 (6.7%) | 92 (11.3%) |
| Settled by step 7.5 (layout), same words | 250 | 156 |
| Settled by step 7.5, hyphen rejoin (iv-a) | 3 | 11 |
| Settled by step 7.5 in all | 253 (27.1%) | 167 (20.6%) |
| Open for a person | 619 (66.2%), 8.5 per page | 553 (68.1%), 7.6 per page |
| Open items whose span holds or starts inside a mark | 423 | 374 |
| Open items whose span holds a checkbox | 14 | 14 |
| Open only because of the mark exclusion | 16 | 13 |
| Open only because of the checkbox exclusion | 0 | 0 |
| Settled by layout with an exclusion, words equal as written | 15 | 19 |

The pilot’s R1 removed about 45% of line decisions under its loose punctuation and case rule. Its items contained no line breaks [measured, `followup-results.md` section A]. With the loose rule and the safe layout changes together, the pilot left 5.9 decisions per page for Sonnet + Sol and 5.5 for Opus + Astra [measured, `settle-exp/linebreaks/REPORT.md`]. [Pilot results quoted in the design](../openspec/changes/add-reading-pipeline/design.md#answers)

Under `layout-2` the items include line breaks. Digits and punctuation touching them, inner apostrophes and hyphens, and word boundaries can change the reading. Those differences go to a person. For a mark or checkbox, a layout change settles only when the words match as written. A line-end hyphen rejoin tests word equality and keeps the hyphenated side’s text. These checks leave more decisions per page. At 8.5 to 7.6 open lines per page, the limit of 174 open lines represents about 20 to 23 pages of a collection, close to the 20 pages assumed in D-11 [estimated from the two measured open-line rates above].

## Minute job

On 2026-12-02 the conductor measured the totals statement on 1,000 pages in the local Workers pool. With the 8 old totals it read 1,054 rows. With all 27 totals it also read 1,054 rows. The 19 new totals filter the existing scan of `units` and add no rows read. The statement took at most 1 ms before and after, at the pool clock’s millisecond resolution [measured]. The full `publishTotals` call, including the read of the previous totals row and the upsert, read 1,058 rows and wrote 1 [measured].

## Why a page waits

For a document whose oldest read-once page has waited more than a day, this query returns its live-lease flag and every read-once page in that document, including younger pages. Each page shows the owner recorded in its first reading event, the recorded family and the model and effort pair key. A null key means the first reading has no recorded effort. A separate row lists the distinct registered project keys once, including paused and held agents. Compare those keys with the pinned ranks in `src/desk/pairs.ts`.

Replace `<database>` with the D1 database name. The query writes nothing. It was checked with `sqlite3` after applying `migrations/*.sql` in order to an in-memory database.

```sh
wrangler d1 execute <database> --remote --command "
SELECT u.document,
       EXISTS (SELECT 1 FROM leases l
               WHERE l.document = u.document AND l.ended_at IS NULL
                 AND l.expires_at > unixepoch()) AS live_lease,
       json_group_array(json_object(
         'page', u.id, 'owner', e.person, 'family', u.a_family,
         'pair_key', json(u.a_pair)
       )) AS read_once_pages,
       NULL AS project_keys
FROM units u
LEFT JOIN events e ON e.id = u.reading_a
WHERE u.state = 'read_once'
GROUP BY u.document
HAVING min(u.a_at) <= unixepoch() - 86400
UNION ALL
SELECT NULL, NULL, NULL, json_group_array(DISTINCT json_array(a.model, a.effort))
FROM agents a JOIN people p ON p.id = a.owner
WHERE p.project = 1 AND a.state <> 'removed';"
```
