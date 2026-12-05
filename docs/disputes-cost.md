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
- The minute totals' closure sample reads closed reports ordered by `closed_at` with no index (decision 231). It reads every closed report once a minute; at 1,000 closed reports that is about 1.4 million rows a day [estimated]. An index on `(state, closed_at)` waits for a measured cost.

## Bytes and Lighthouse

- `public/assets/disputes/v1/disputes.css` is 17,280 bytes (4,103 gzip), loaded only by `/disputes/…` and `/review/disputes…`. `public/assets/dashboard/v2/dashboard.css` is 4,831 bytes (1,438 gzip), up from 2,690 in `v1`. No page in this row adds a script.
- Lighthouse 13.7 mobile ran on a static copy of the Worker's HTML served with `public/assets/`, with a placeholder scan [measured]:

| Page | Performance | Accessibility | LCP | CLS | TBT | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Public report, open | 100 | 100 | 1.1 s | 0 | 0 ms | 165 KiB |
| Public report, decided | 100 | 96 | 1.1 s | 0 | 0 ms | 166 KiB |
| Review › Disputes, queue | 100 | 100 | 1.2 s | 0 | 0 ms | 183 KiB |
| Review › Disputes, report | 100 | 98 | 1.2 s | 0 | 0 ms | 194 KiB |
| Dashboard with My reports | 100 | 100 | 1.1 s | 0 | 0 ms | 143 KiB |

The decided page loses accessibility points on the drawn accepted chip's contrast. The report page loses them on the drawn heading level (`differences.md` of the build).

## Owed

- Staging: the same requests on remote D1, and Lighthouse behind sign-in with a real scan.
- Corrections, the Document form and marks, verifiers and `reread`: these come with row 16 (decision 228).
