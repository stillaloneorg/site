## Why

The C8 load test of 2026-12-16 failed on production at full size (200,000 synthetic pages, 1.74 M lines, 2.14 M ledger rows, 2.34 M events, beside the real pages). Several reads count the whole history again each time they run, and D1 serves one query at a time, so a slow one delays every page behind it.

- **Rankings' grouped read** took 13.4 to 14.9 s and read 7,213,255 rows. The target is 1 s. Home, Rankings, every profile, every team page and Review for a signed-in person all run it.
- **The minute totals** read about 596,000 rows every minute, and **the collection figures** about 2.08 M every fifth minute [24-hour averages].
- Together that is about 45 billion rows read a month, against 25 billion included.

S1 opened the desk the same day with an almost empty ledger. Fred chose to launch and fix right after, with a size alarm (G4a). Rankings passes 1 s at about 150,000 awards [estimated], so its fix has to land before then.

The pages are not few. The index lists 155,374 real pages, nearly all waiting for a first reading. On those alone the two jobs read about 29 billion rows a month today [estimated from local row counts], so the cost fix matters now and not only at C8's size.

## What Changes

**PR 1: the pages, and the alarm**

- `award_totals` holds awards and points by person, team, kind of work and collection, for all time and for each month. Database triggers update it in the same write that changes the ledger row. The migration fills it.
- Rankings' grouped read and the points in the signed-in header read it.
- **Size alarm.** The minute totals publish `ledger_rows`, and Status shows a notice from 50,000 rows on. A scheduled GitHub workflow reads Status once a day and fails when the notice shows, the totals are stale or the page is unavailable. GitHub then emails Fred.

**PR 2: the cost of the jobs**

- `document_totals` holds page counts by document, kept the same way.
- The minute totals and the collection figures take their page and document counts from it. The figures on the pages stay the same.

| Read, with C8's load and the real pages | Rows today | Rows after | Time today, local | Time after, local | In |
| --- | ---: | ---: | ---: | ---: | --- |
| Rankings' grouped read | 7,213,000 | 10,002 to 20,003 | 3.8 to 7.3 s | 6 to 18 ms | PR 1 |
| Header points, a person with 1,100 awards | 904 | 3 | about 1 ms | under 1 ms | PR 1 |
| Minute totals | 722,764 (1,416,707 every fifth minute) | 225,746 (981,136 once an hour) | 0.22 s (0.33 s) | 0.04 s (0.15 s) | PR 2 |
| Collection figures | 2,572,491 | 920,369 | 0.9 s | 0.3 s | PR 2 |

| 10 pages at 10 requests a second for 300 s, local | p50 | p95 | Slowest | Errors |
| --- | ---: | ---: | ---: | ---: |
| `main` | 15 ms | 5,708 ms | 9.0 s | 0 |
| PR 1 | 13 ms | 78 ms | 5.8 s | 0 |
| PR 1 and PR 2 | 12 ms | 74 ms | 4.8 s | 0 |

[measured on one Mac with a prototype of this change; `design.md` has the method, the slowest requests and what a local run cannot show]

## What Fred should know

- **Cost:** at C8's size with the real pages, the two jobs go from about 59 to about 18 billion rows read a month. On today's pages they go from about 29 (about $4 a month over the included 25 billion) to about 15. Until PR 2 ships, that $4 stays. The triggers add about 6.5 million rows written over a load of C8's size, inside the 50 million included.
- **Before the public switch the alarm does nothing.** `stillalone.org/status` answers 404 until then, and the workflow passes on a 404. Reading the preview host would need an Access token as a repository secret, for a few days with an almost empty ledger. The "Switch to public" pull request removes that exception, so from then on a 404 fails too.
- **The daily email stops when the number is raised.** When the notice shows, the checks of `design.md` D5 run, and a one-line pull request raises the threshold to 500,000.
- **Two definitions move slightly, in PR 2:**
  - "Documents finished" is read from the pages' `finished` state instead of from the `finished` events. The publication job writes both in one batch, and the collection figures already read the pages.
  - The mean wait for a second reading, by family, is recounted once an hour. No page shows it; only the private Mission control read does.

## Out of scope

- The nightly export's size and its missing retry (C8's export finding): its own change.
- `layout-6`.
- The collection figures' waiting queue, which grows with the pages waiting to be read and not with history (`design.md`, "Left as they are").
- The publication job's candidate query, which grows with the documents waiting to be published. It needs a look before step D5 of the launch lifts the pause (`design.md`, "Left as they are").
- `/review`, `/review/line` and `/sightings` answer 500 when a D1 read fails. This change does not fix that.
- Anything else not shown slow by measurement.

## Capabilities

### Modified Capabilities

- `points-ledger`: award totals are kept with the ledger.
- `shared-totals`: page counts are kept by document, "documents finished" is read from page states, and `ledger_rows` is published.
- `rankings` (`add-rankings`, merged and not yet archived): "One board source" reads the award totals, and so do the header's points.
- `reading-pipeline` (`add-reading-pipeline`, merged and not yet archived): the mean wait is recounted hourly.
- `static-pages` (`add-static-pages`, merged and not yet archived): Status shows the size notice, and a daily check reads it.

## Impact

- **Database:** migrations `0026_award_totals.sql` (PR 1) and `0027_document_totals.sql` (PR 2), one table and two triggers each.
- **Code:** PR 1: `src/rankings/board.ts`, `src/accounts/session.ts`, `src/desk/totals.ts` (one line), `src/pages/status.tsx`, `.github/workflows/size-alarm.yml`. PR 2: `src/desk/totals.ts`, `src/home/counts.ts`.
- **Interfaces:** `GroupedRow` rows with `this_month` 0 become the all-time figures instead of the other months' figures, and a person can have two `reading` rows for one team and collection (readings and description checks). Three places add the rows up: `buildBoards` and `placing` change with this, and `memberPoints` (`src/teams/views.tsx:246`) reads the month's rows only and stays right as it is. `src/rankings/page.tsx:321` only asks whether any row has a team. `readTotals` gains `ledger_rows`.
- **Export:** the two tables are derived, so they are not exported. Reading an export back fills them, because the triggers run on each inserted row.
