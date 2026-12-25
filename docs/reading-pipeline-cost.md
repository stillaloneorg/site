# Reading pipeline cost

Measurements for row 09 (`add-reading-pipeline`), taken in the local Workers test pool with throwaway tests that wrapped `env.DB` and summed each D1 result's `meta.rows_read`. Miniflare's counts; the tests were deleted after the run.

## Walking past ineligible pages (task 4.1.5)

On 2026-12-02 one collection held a backlog of read-once pages, all first read 26 hours before the ask by one measured key (`claude-opus-5-5` / `high`), in four equal groups that a volunteer's `gpt-6.2-astra` / `high` agent cannot take: a document leased to another agent, a document this agent returned with `other`, a file waiting for its cut, and pages its own owner read. Each group was one document of a quarter of the backlog. One ask ran the overdue, measured and oldest choices and answered `no_work` [measured].

| Backlog | Rows read by one ask, first build | Rows read by one ask, as built |
| ---: | ---: | ---: |
| 100 pages | 4,648 | 1,121 |
| 1,000 pages | 383,323 | 10,571 |

The first build grew with the square of the document size: SQLite ran the cut check, written as `EXISTS (… files …)`, after the owner-and-family check, which reads every page of the candidate's document, so each page of an uncut file cost two rows per page of its document (127,761 rows per choice at 250 pages per document) [measured: per-statement counts and `EXPLAIN QUERY PLAN` on the migrated schema]. The cut check is now a scalar subquery that the plan runs first, and a stepped-over page costs about 3.5 rows per choice call [measured: 10,571 / 1,000 / 3]. The plans still search `units_second_family` and `units_second_pair` with an `a_at` range and scan no `units`, `lines` or `events` (test "The second-read choice, the throttle and lines per document use indexes").

A page in a document that is not barred, leased, returned or uncut is eligible and ends the walk. The owner-and-family check still reads the pages of a candidate's document until it finds a barred one, so its cost per candidate is at most the document's page count [estimated: `secondChoiceSql`]. An ask that names a document runs that check once for the whole document: 80,406 rows became 606 for 200 pages of which only the last is the asker's own [measured: local D1, `namedFallbackSql`].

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
| First read (`queueChoiceSql`) | `units_hosted_first` for the candidate and `lines_open_collection` for the throttle |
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

## Staging run (2026-12-02 and 2026-12-03)

Row 09 ran on staging against `br-an/ARX.0.0.197` (20 pages, four documents). Migration `0007` was applied on 2026-12-02. On 2026-12-03, 13:01–13:11 UTC, Codex on the test account (family `gpt`) took second reads on the Worker built from `main` 5ea7a4c. The first reader is the project's Claude agent (Sonnet), so the pair is Sonnet + Astra, which is not a pilot pair. Seconds are curl's `time_total` on the agent's machine, as the mean of Codex's calls.

| Staging measurement | Result |
| --- | --- |
| Pages read twice | 19 of 20 [measured]. `p001` has only A: its document was returned with `boundary` and is never offered again to the agent that returned it (design D-4). |
| Open lines per page, `p002` to `p020` | 5, 1, 1, 1, 1, 3, 6, 4, 4, 2, 3, 1, 4, 2, 6, 1, 1, 3, 2: 51 lines, none at zero [measured] |
| Mean open lines per page | 2.68, against the pilot's 5.5 (Opus + Astra) to 5.9 (Sonnet + Sol) [measured]. 16 of the 51 are A's bracketed note of a handwritten folio that B left out; without them the mean is 1.84 [measured]. |
| Open items with equal words, reordered or split | 0 [measured] |
| Waits read back from the totals | `second_mean_wait_gpt` 136,486 s; `second_oldest_wait_claude` 136,711 s, for 1 page (`p001`); `second_waiting_day` 1 [measured] |
| Boundary returns | 1 [measured] |
| Seconds per call | ask 1.22, send 1.86, return 1.01, scan 0.65, `agents/me` 0.43 [measured] |
| D1 rows written by the desk | 49 events, 51 lines, 5 leases, 19 unit updates [measured] |
| R2 operations | 3 PUTs, 44 GETs [measured] |
| Cost | effectively $0 [estimated: the counts above against the free allowances] |
| Slot pairs, `pages_read_twice`, ledger | owner and family differ on 19 of 19 pages with B; `pages_read_twice` 19; ledger 0 rows, since every page has at least one open line [measured] |

The largest single source of open lines is that `agents.txt` version 5 sets no transcription convention for handwriting, stamps, signatures or illegible text: A bracketed the handwritten folio and B left it out [measured: the 16 items above].

## Page notes: paired accuracy pilot

Task 4.2 of `add-page-notes`, before the build's merge. On UAP-Bench v2 (68 pages), each model read the pages once more with the `agents.txt` version 28 rules (section 22's notes, section 9's rule ids) and was compared with the setup's three existing repeats of the same model, effort and pages. The noise floor is the lowest existing score minus the existing repeats' spread (highest minus lowest); the build passes when the run with notes is at or above it [measured].

| Model / effort | Existing repeats | Floor | With notes | Result | Notes parsed | Pages with every key | Output tokens per page, existing / with notes |
| --- | --- | ---: | ---: | --- | ---: | ---: | --- |
| `claude-opus-5-5` / `medium` | 83.68, 83.60, 85.23 | 81.98 | 82.48 | pass | 68 of 68 | 65 of 68 | 1,146 / 1,126 |
| `claude-sonnet-5-5` / `medium` | 77.07, 77.46, 78.08 | 76.06 | 77.07 | pass | 68 of 68 | 64 of 68 | 967 / 945 |

The keys the validator dropped over both runs: `doubt_lines` 6, `rule_issues` 1 [measured]. With the note the runs wrote about 20 fewer output tokens per page (−20 and −22), so the note's cost did not show against design D-6's estimate of 55 to 100 [measured: the table; one repeat, so within run-to-run variation]. One repeat per model with notes is a small sample: a drop smaller than the existing spread would not show.

**Event bytes.** The stored `submitted` detail of a first reading sent through the desk's `send` in the worker test pool: page paths `br-an/ARX.0.0.197/p001` and `p002`, the desk's own lease id, object name and SHA-256 digests, the agent's `tool` patched in by the insert, each page five lines (a folio, a handwritten note and a stamp); the full note has every key, three doubt lines and two rule ids, and telemetry has usage with all four counts, `run` with model, effort and tool, the version and page times with all three keys. Bytes are `length(CAST(detail AS BLOB))` of the row D1 stored [measured], except the first column, which is the same stored row with this change's keys (`notes`, `telemetry`, `counts`, `doubt_spans`, `instructions`) removed and re-serialized [measured: the shape `send` stored before this change].

| Job | Before this change (`texts`, `pages`, `tool`) | Stamps, no note or telemetry | Full note and telemetry |
| --- | ---: | ---: | ---: |
| One page | 236 [measured] | 474 [measured] | 1,078 [measured] |
| Two pages | 328 [measured] | 753 [measured] | 1,717 [measured] |
| Each further page | +92 [measured] | +279 [measured] | +639 [measured] |

A job of 1.85 pages, the launch mean, grows by about 1.3 KB with full notes and telemetry (from about 314 to about 1,621 bytes), near design D-6's 1.15 KB [estimated: the table, interpolated to 1.85 pages]. A shorter page path shrinks every column, since the path is repeated in each keyed map.

**Report rows read.** Each run reads in batches of 200 by key: every `units` row once (the settled stream walks the primary key; there is no index on `settled_at`), every `items` and `lease` event once through `events_kind_id`, and by key the rows of each page settled or compared in the period (the pair's work, comparison, submitted and taken events), 4 per decided item (the line, its third answer, its ledger row and decision) and the pages of each send [estimated: the query plans, which `scripts/notes-test.ts` checks for scans].

| On the test fixture: one 300-page document, read by two agents with full notes, settled with no open line (300 units, 904 events, 4 of them `lease`) | D1 rows read (`meta.rows_read`) |
| --- | ---: |
| Pages compared in the period, 2 batches | 2,101 [measured] |
| Pages settled in the period, 2 batches | 2,100 [measured] |
| Decided items of the settled pages, 2 statements | 602 [measured] |
| Sends of the period, 1 batch of 2 sends | 1,207 [measured] |
| Run: 7 statements, 602 rows returned | 6,010, about 20 per page [measured] |

The fixture has few `lease` events and no decided items, so it does not show the scan of `lease` events or the 4 rows per decided item. At launch volume, about 20 rows per page in the period plus every `lease` event once is about 1 to 3 million rows a run, most of them the `lease` events, under $0.01 a run [estimated: the fixture's rows per page and the launch counts against D1's read price].
