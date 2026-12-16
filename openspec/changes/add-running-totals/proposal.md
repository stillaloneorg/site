## Why

The C8 load test of 2026-12-16 failed on production at full size (200,000 pages, 1.74 M lines, 2.14 M ledger rows, 2.34 M events). Several reads count the whole history again each time they run, and D1 serves one query at a time, so a slow one delays every page behind it.

- **Rankings' grouped read** took 13.4 to 14.9 s and read 7,213,255 rows. The target is 1 s. Home, Rankings, every profile, every team page and Review for a signed-in person all run it.
- **The minute totals** read about 596,000 rows every minute, and **the collection figures** about 2.08 M every fifth minute [24-hour averages].
- Together that is about 45 billion rows read a month, against 25 billion included.

S1 opened the desk on near-empty data the same day. Fred chose to launch and fix right after, with a size alarm (G4a). Rankings passes 1 s at about 150,000 awards [estimated], so the fix has to land before then.

## What Changes

- **Size alarm, first and in its own pull request.** The minute totals publish `ledger_rows`, and Status shows a notice from 50,000 rows on. It costs one row read a minute.
- **Two running totals, in one migration.** `award_totals` holds awards and points by person, team, kind of work and collection, for all time and for each month. `document_totals` holds page counts by document. Database triggers update them in the same write that changes the ledger row or the page. The migration fills both from the existing rows.
- **Three readers use them.** Rankings' grouped read, the minute totals' page and document counts, and the collection figures' page and document counts. The figures on the pages stay the same.

| Read, at C8's size | Rows today | Rows after | Time today, local | Time after, local |
| --- | ---: | ---: | ---: | ---: |
| Rankings' grouped read | 7,213,000 | 28,003 | 4.7 to 13.3 s | 17 ms |
| Minute totals | 412,022 (812,022 every fifth minute) | 52,048 (652,058 once an hour) | 127 to 190 ms | 12 to 21 ms (about 110 ms once an hour) |
| Collection figures | 1,020,025 | 40,023 | 306 to 329 ms | 11 to 12 ms |

[measured: C8's files in the local D1 runtime, with a prototype of this change; `design.md` has the method]

## What Fred should know

- **Cost:** $0 a month at full size. The triggers add about 6.5 million rows written over the whole load, which takes C8's month from about 32.1 to about 38.6 million of the 50 million included. The two jobs go from about 30 to about 3 billion rows read a month on C8's data.
- **Two definitions move slightly:**
  - "Documents finished" is read from the pages' `finished` state instead of from the `finished` events. The publication job writes both in one batch, and the collection figures already read the pages.
  - The mean wait for a second reading, by family, is recounted once an hour. No page shows it; only the private Mission control read does.
- **The alarm is passive.** Status is a public page, and Fred sees the notice only when he opens it. An email would need his address in the configuration and a record of having sent it.

## Out of scope

- The nightly export's size and its missing retry (C8's export finding): its own change.
- `layout-6`.
- The collection figures' waiting queue, which grows with the pages waiting to be read and not with history (`design.md`, "Left as they are").
- The publication job's candidate query, which grows with the documents waiting to be published. It needs a look before step D5 lifts the pause (`design.md`, "Left as they are").
- Anything else not shown slow by measurement.

## Capabilities

### Modified Capabilities

- `points-ledger`: award totals are kept with the ledger.
- `shared-totals`: page counts are kept by document, "documents finished" is read from page states, and `ledger_rows` is published.
- `rankings` (`add-rankings`, merged and not yet archived): "One board source" reads the award totals.
- `reading-pipeline` (`add-reading-pipeline`, merged and not yet archived): the mean wait is recounted hourly.
- `static-pages` (`add-static-pages`, merged and not yet archived): Status shows the size alarm.

## Impact

- **Database:** migration `0026_running_totals.sql` with two tables and four triggers. About 6 MB at full size.
- **Code:** `src/rankings/board.ts`, `src/desk/totals.ts`, `src/home/counts.ts`, `src/pages/status.tsx`.
- **Interfaces:** `GroupedRow` rows with `this_month` 0 become the all-time figures instead of the other months' figures. Only `buildBoards` and `placing` add them up. `readTotals` gains `ledger_rows`.
- **Export:** the two tables are derived, so they are not exported. Reading an export back fills them, because the triggers run on each inserted row.
