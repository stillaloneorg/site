## Context

### How it was measured

All 33 C8 files were loaded into a copy of the schema at `main` 82527ef (2.39 GB). The site's own page handlers and jobs then ran against it in the local D1 runtime, and every query's rows and time were logged. Rankings read 7,213,000 rows locally and 7,213,255 on production, so the row counts carry over. Times do not: production took about 2 to 3 times as long as this Mac [C8's 13.4 to 14.9 s and 437 ms against the local times].

C8's data has every page settled, none published, and its one collection paused. A second, **mixed** copy covers what that hides: the collection open, 120,000 pages finished, 20,000 read once and 60,000 not started.

### What each read costs today

| Read | Runs | C8 copy: rows, time | Mixed copy: rows, time | Grows with |
| --- | --- | ---: | ---: | --- |
| Rankings' grouped read (`groupedSql`) | per Worker instance, at most once a minute | 7,213,000, 4.7 to 13.3 s | same | every award |
| Minute totals (`publishTotals`) | every minute | 412,022, 127 ms | 436,024, 152 to 192 ms | every page, every finished document |
| The same, with `documents_known` | every fifth minute | 812,022, 186 to 189 ms | 836,024, 217 to 249 ms | every page |
| Collection figures (`writeCollectionTotals`) | every fifth minute | 1,020,025, 306 to 329 ms | 1,402,016, 587 to 871 ms | every page, and the waiting pages |

Production's averages for the two jobs (596,376 and 2,084,755 rows) cover 24 hours in which the load was still arriving, and include the real data that was there before it (B1).

The `line_counts` part of the minute totals, which gives the query its name in D1's insights, reads open lines only and cost nothing here. The rows come from the scans of `units` in the same statement.

### The pages

- **Home (`/`)** read 7,214,979 rows, 7,213,000 of them in Rankings' grouped read. Its own feed, live line and hourly record read 1,940. Its 40 s on production fits one such read waiting behind others [inferred].
- **Rankings, a profile (`/@handle`) and a team page** run the same read. So do Review's settle pages for a signed-in person, through `placing` [read in the code].
- For a visitor, **`/review`** reads 3 rows, **`/review/line`** 5 and **`/sightings`** 1. They are not slow. They answered 500 because neither catches a failed D1 read, while the other pages catch it and show a gap with status 200 [read in the code; the errors themselves were not recorded]. Removing the slow reads removes the cause, so this change leaves their error handling alone.

## Decisions

### D1. Triggers keep the totals, not the `hours` checkpoint

The `hours` job reads ledger rows above a stored id. That fits a record that only grows, and fails here twice:

- A hold or a release changes the status of an old ledger row. A checkpoint never sees it, and the boards must drop a held award at the next read.
- A page changes state in place. There is no id to read from, and the old state, which has to be subtracted, is gone.

A trigger sees both, in the same transaction as the write, with no cursor, no job and no lag. The schema already uses triggers to keep events append-only. Acceptance and rates stay in `src/desk/accept.ts`: the triggers only add up what the ledger holds.

### D2. `award_totals`

Key `(period, person, team, work, collection)`, with `awards` and `points`. `period` is `all` or a ledger month, and `team` is an empty string when the award has none. Each award adds to two rows. A hold subtracts from the same two and a release adds back.

Rankings reads the `all` rows and the current month's. At C8's size that is 8,000 rows in a month with work: 28,003 rows read, 17 ms. It grows with the people, teams and collections that have points, not with their awards. The boards built from it were identical to today's, for people and teams, month and all time, in a month with work and one without [measured: same digest].

Keeping months only would save one write an award, but All time would then read every month ever.

### D3. `document_totals`

Key `(collection, document)`, with the counts `pages`, `held`, `read_once`, `read_twice`, `finished`, `settled`, `unread` and `shown`. Every count except `held` leaves held pages out. One pass gives the page counts and both document counts, so:

- `documents_known` is counted every minute again, and the fifth-minute rule (P242) goes;
- `documents_finished` is read from the pages' state. Counting the events read 24,001 rows for 12,000 documents, every minute;
- the collection figures lose one of their two scans of `units` and read `document_totals` for the other.

This still reads one row per document: 20,000 at C8's size, which D1 counts as about 40,000. Counters by collection would be smaller, but the document counts need a row per document anyway, and one table is simpler than two.

### D4. Second-read waits

Pages waiting for a second reading come from the partial index on `read_once` pages, which holds only the waiting ones. The mean wait needs every page read twice, so it is recounted on the first minute of each hour, or when no totals exist yet, and kept in between. That is the pattern P242 used.

### D5. Size alarm

`ledger_rows` is `SELECT max(id) FROM ledger`: one row read. Ledger rows are never deleted, so the highest id is the count. Status shows "The points ledger has passed 50,000 rows." from 50,000 on. A note in `job_runs` was the other option, but `runJob` clears it on success and no page shows it.

It ships first because it protects the time before the fix. Afterwards it is the cue to compare the running totals with the ledger at real size.

## Cost

Rows read a month by the two jobs, over 43,200 minutes:

| | C8 copy | Mixed copy |
| --- | ---: | ---: |
| Totals today | 34,560 × 412,022 + 8,640 × 812,022 = 21.3 billion | 22.3 billion |
| Collections today | 8,640 × 1,020,025 = 8.8 billion | 12.1 billion |
| **Today** | **30.1 billion** | **34.4 billion** |
| Totals after | 42,480 × 52,048 + 720 × 652,058 = 2.7 billion | 5.2 billion |
| Collections after | 8,640 × 40,023 = 0.3 billion | 3.6 billion |
| **After** | **3.0 billion** | **8.8 billion** |

Rankings comes on top. One Worker instance with steady traffic reads the boards once a minute: 43,200 × 7,213,000 = 312 billion rows a month today, and 43,200 × 28,003 = 1.2 billion after.

Rows written by the triggers:

- **Awards:** 2 each [measured: 5 rows written instead of 3]. 2,140,000 × 2 = 4.3 million.
- **Pages:** 1 when a page is added and 2 each time its document or state changes [measured]. With at most five changes (cut, first reading, second reading, settlement, publication) that is 11 a page. 200,000 × 11 = 2.2 million.
- **Total:** 6.5 million over the whole load. C8's month wrote about 32.1 million, so about 38.6 of the 50 million included.

The migration's fill read 4.96 million rows, wrote 64,000 and took about 6 s at full size. On the data of launch week it is immediate.

## Alternatives rejected

- **A covering index on `units`, with no new table.** One pass still read 420,000 rows in 68 ms, so the minute totals alone would read 18 billion rows a month.
- **Counting pages every fifth minute only.** It divides the cost by five, still grows with every page, and makes Home's page counts up to five minutes old.
- **An index for Rankings' read.** It sums every award whatever the index.
- **Keeping the boards longer than 60 seconds.** Each Worker instance would still pay 13 s for its first read.

## Risks

- **`meta.changes` counts the triggers' rows.** An award reports 3 changes instead of 1 [measured]. No code in `src/` checks that number on a write to `ledger` or `units` today. The rule goes into `CLAUDE.md`.
- **A delete by hand is not counted.** No code deletes from `ledger` or `units`, so there is no delete trigger. `docs/d1-size-and-cost.md` gets a command that compares the totals with their source and one that rebuilds them.
- **A write during the migration.** If one lands between the fill and the triggers, the comparison shows it and the rebuild fixes it.

## Left as they are

- **The collection figures' waiting queue:** about 4.8 rows for each page waiting for a reading (382,000 rows and about 130 ms at 80,000 waiting pages). It shrinks as pages are read, and stays within the allowance.
- **The publication job's candidate query:** 2,599,992 rows and 5.7 s on the C8 copy, where 20,000 settled documents wait, about 130 rows each. With nothing waiting it reads 3 rows. Production does not run it while publication is paused. If a backlog has built up when D5 lifts the pause, it runs every minute until the backlog is gone, at one new document a minute.
- **A person's own pages:** a profile reads about 13,000 rows for a person with 1,070 awards, and the signed-in header sums the person's awards. Both grow with that person's awards only.
