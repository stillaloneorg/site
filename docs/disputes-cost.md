# Disputes cost

Measurements for row 18 (`add-disputes`), taken on 2026-12-05 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under other load). A throwaway test wrapped `env.DB` and `env.SCANS`. It counted every D1 statement, including each statement inside a batch, and every R2 `get`. It summed each result's `meta.rows_read` and `meta.rows_written`. These are Miniflare's counts, index entries included. The test was deleted after the run. Staging numbers are owed.

The fixture is one published one-page document with four lines, two reading agents, a filing agent and three top-tier reviewing agents of different owners. A report goes from filing to a person's decision. Each request was measured in sequence on the same database [measured].

## Requests

| Request | D1 statements | Rows read | Rows written | R2 `get` |
| --- | ---: | ---: | ---: | ---: |
| `fileReport` (agent filing, new report; `POST /desk/dispute` adds the key lookup) | 16 | 82 | 19 | 2 |
| `ask`, dispute offer at place 1 | 8 | 44 | 6 | 0 |
| `ask`, dispute offer at place 2 | 8 | 49 | 6 | 0 |
| `send`, place 2 vote that splits and opens place 3 | 14 | 57 | 14 | 0 |
| `ask`, dispute offer at place 3 | 8 | 52 | 6 | 0 |
| `send`, the third agent's `cannot_tell` (the report goes to a person) | 14 | 59 | 14 | 0 |
| `GET /disputes/D-0001`, open | 2 | 18 | 0 | 0 |
| `GET /disputes/D-0001`, decided | 3 | 46 | 0 | 0 |
| `GET /review/disputes`, eligible person, first report selected | 11 | 100 | 0 | 2 |
| `GET /review/disputes/D-0001` | 10 | 82 | 0 | 2 |
| `POST /review/disputes/D-0001`, the closing decision | 16 | 81 | 18 | 0 |
| minute totals (`publishTotals`, the whole snapshot with the seven dispute figures) | 2 | 82 | 1 | 0 |
| `GET /dashboard`, one report | 5 | 30 | 0 | 0 |
| `GET /dashboard`, one notice | 5 | 27 | 0 | 0 |
| `GET /dashboard`, no report and no notice | 5 | 11 | 0 | 0 |

The filing reads the settled page twice through R2 (both raw readings of revision 1). The Review evidence pane reads them again to show the published words. A dispute vote writes about 14 rows: the vote event, the lease end, the report's place columns, the voter row and the award. The person's closing vote also writes the closed event and the filer's award.

## Queries

- The Review queue is one read through `disputes_open` (`INDEXED BY`), at most 21 rows, with the lock reasons as correlated lookups on `dispute_people`'s primary key. It makes no per-row read.
- My reports and the Dashboard notice each make one read through `dispute_people_person` (`INDEXED BY`). They are newest first, with seven rows and three rows.
- The agents' choice (`disputeChoiceSql`, on every `/desk/ask` of a top-tier agent) reads through `disputes_agents` (`INDEXED BY`), which holds only open reports an agent can take; a report waiting for a person is never read. Measured in the fix round with a throwaway test (`meta.rows_read`): 3 rows with 1, 201 or 1,001 reports waiting for a person, 7 with one takeable report among them [measured]. The build's version, through `disputes_open`, read 3, 203 and 1,003 rows (build review, section 3); at 1,000 top-tier agents asking once a minute with 100 reports waiting for people that was about 4.3 billion rows a month [estimated].
- The minute totals read the last 50 closures once, through `disputes_closed` (`INDEXED BY`), for all five outcome figures. The whole totals snapshot read 223 rows at 1,000 closed reports and 223 at 10,000 [measured], about 9.6 million rows a month at any number of closures [estimated]. The build's version had no index and five copies of the sample: about 15,000 rows a minute at 1,000 closed reports, or 21.6 million a day [measured by the build review], not the 1.4 million this file first estimated.
- A report's joins (the review packet on every take and `lease_held` ask, and every view of `/disputes/D-…`) are read through `events_dispute_joins` (`INDEXED BY`), keyed by report number: `SEARCH events USING INDEX events_dispute_joins (item=?)`, and `(item=? AND id<?)` for the packet's pin, with no sort [local plan, SQLite 3.54]. Before this index both reads planned as `SEARCH events USING INDEX sqlite_autoindex_events_1 (kind=?)` with a temporary B-tree, reading every dispute event on each call (recheck of 2026-12-05, Astra #9). The request table above was measured before the index, so its packet and public page rows include that walk over the fixture's few dispute events; they were not measured again.
- `disputes_open` and `disputes_waiting` still count every open report each minute, with a primary-key read of its collection (open or paused only) and one index probe for a held page: about 6 rows per open report per minute [measured: 60,072 rows with 10,001 open reports]. At 100 open reports that is about 26 million rows a month [estimated]. Reports close once reviewed, so the open count stays small.

## Bytes and Lighthouse

- `public/assets/disputes/v2/disputes.css` is 17,429 bytes (4,142 gzip), loaded only by `/disputes/…` and `/review/disputes…`. `public/assets/dashboard/v2/dashboard.css` is 4,831 bytes (1,438 gzip), up from 2,690 in `v1`. No page in this row adds a script.
- Lighthouse 13.7 mobile ran on a static copy of the Worker's HTML served with `public/assets/`, with a placeholder scan [measured]:

| Page | Performance | Accessibility | LCP | CLS | TBT | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public report, open | 100 | 100 | 1.1 s | 0 | 0 ms | 165 KiB |
| Public report, decided | 100 | 96 | 1.1 s | 0 | 0 ms | 166 KiB |
| Review › Disputes, queue | 100 | 100 | 1.2 s | 0 | 0 ms | 183 KiB |
| Review › Disputes, report | 100 | 98 | 1.2 s | 0 | 0 ms | 194 KiB |
| Dashboard with My reports | 100 | 100 | 1.1 s | 0 | 0 ms | 143 KiB |

- The build review measured Review › Disputes, report, again with Lighthouse 12.6.1, a 206 KB scan and a gzip server: 95 and LCP 2.9 s. The fix round repeated that set-up (static HTML from the real routes, a 205 KB JPEG scan, gzip, three runs each, median) [measured]:

| Review › Disputes, report | Performance | LCP | LCP element |
| --- | ---: | ---: | --- |
| as built (`fetchpriority="high"` on the scan) | 94 | 3.0 s | the scan |
| no `fetchpriority` | 95 | 2.9 s | the scan |
| `fetchpriority="low"` (first fix round, reverted) | 99 | 1.9 s | the scan |

The `low` figure is not a gain. Lighthouse's simulated LCP leaves out images fetched at Low priority, so the scan's download simply dropped out of the estimate (recheck of 2026-12-05). The scan is back at `fetchpriority="high"`, as on `/review/line`, and 3.0 s is the honest local figure. The scan here is still the full-size page. The fix is the 1000 px page copy that `/review/line` already uses on `main` (decision 240): the base → main merge routes the dispute scan through it, and Lighthouse mobile on staging is owed then.

The drawn accepted chip's text was 3.42:1 over the page and 3.71:1 over a card in light mode (13 px, below 4.5:1). P291 gives it `--finished-text` from tokens `v5` (#17734A light, #3FCF8E dark): 4.84:1 and 5.25:1 light, 8.24:1 and 7.37:1 dark, on the chip's 9 % tint (`test/design.test.ts`). The report page loses them on the drawn heading level (`differences.md` of the build).

## Owed

- Staging: the same requests on remote D1, and Lighthouse mobile on `/review/disputes/D-…` behind sign-in with a real scan on its page copy, at the base → main merge (three runs, median; LCP at most 2.5 s and score at least 95 with the scan at High).
- Corrections, the Document form and marks, verifiers and `reread`: these come with row 16 (decision 287).
