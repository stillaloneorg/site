## Context

### How it was measured

A copy of the schema at `main` 82527ef took two loads, in this order (2.43 GB in the end):

- **The real pages:** the 155,374 pages and 11,855 files of the index at 079b728, in five open collections. The 138,563 shown pages are cut into 85,786 documents, 1.6 pages each, and wait for a first reading; the rest are not cut. The document sizes are assumed [staging's Blue Book sample: 146 pages in 91 documents].
- **C8's load:** all 33 files, 200,000 settled pages in a paused collection.

The site's own code then ran on it in the local D1 runtime, which reports each query's rows. Rankings read 7,213,000 rows here and 7,213,255 on production, so row counts carry over. Times do not: production took 2 to 4 times as long as this Mac.

### What each read costs today

| Read | Runs | Real pages: rows | With C8's load: rows, time | Grows with |
| --- | --- | ---: | ---: | --- |
| Rankings' grouped read (`groupedSql`) | per Worker instance, at most once a minute | few | 7,213,000, 3.8 to 7.3 s | every award |
| Header points (`src/accounts/session.ts:118`) | every signed-in request | few | 904 for a person with 1,100 awards | that person's awards |
| Minute totals (`publishTotals`) | every minute | 310,762 | 722,764, 0.22 s | every page, every finished document |
| The same, with `documents_known` | every fifth minute | 604,704 | 1,416,707, 0.33 s | every page |
| Collection figures (`writeCollectionTotals`) | every fifth minute | 1,552,480 | 2,572,491, 0.9 s | every page, and the waiting pages |

### Why production read twice as much as the first local copy

The first version of this design measured C8's load alone: 1,020,025 rows for the collection figures, against 2,084,755 on production. The missing half is the real pages. They were there before the load, and each waiting page also costs the waiting queue its lookups.

C8's insights cover 25.1 hours (1,508 minute runs). The load's pages were all in from 01:58Z on 16 December, 12.0 hours before the end, 48% of the window [the load's log]. Weighting the two columns above by that share:

| | Expected | Production | Difference |
| --- | ---: | ---: | ---: |
| Collection figures | 0.52 × 1,552,480 + 0.48 × 2,572,491 = 2.04 million | 2,084,755 | 2% |
| Minute totals | 0.52 × 369,550 + 0.48 × 861,553 = 0.60 million | 596,376 | 1% |

The number of real pages has a second source: C8's row-count query read 169,712 rows more than the load holds, which is the 155,374 pages, the 11,855 files and about 2,500 other real rows. Production today, without the load, must show the first column. PR 2 checks that before its build (task 5.1).

### The pages

- **Home, Rankings, a profile and a team page** run Rankings' read. So do Review's settle pages for a signed-in person, through `placing` [read in the code]. It is 7,213,000 of the 7,214,979 rows Home reads.
- For a visitor, **`/review`** reads 3 rows, **`/review/line`** 5 and **`/sightings`** 1. They are not slow. They answered 500 because neither catches a failed D1 read, while the other pages catch it and show a gap with status 200 [read in the code]. D1 refuses queries once its queue is full [its documentation], which fits. The errors themselves were not recorded.
- **`/about` and `/benchmark`** read nothing from D1 for a visitor, yet timed out 25 and 24 times. Every path had at least 24 timeouts and 4 or 5 connection errors, and at one request a second per path that is about 24 seconds in which nothing answered. That points at the connection or the edge, not at D1, and this change does not address it [inferred; the Mac's connection had dropped several times during the load].

### The 10 requests a second run, repeated locally

C8's script and its 10 pages, 10 requests a second for 300 s, against `wrangler dev` on the full copy. The Worker started cold, the minute jobs ran every minute, and the desk and publication were paused as at C8.

| | Requests | p50 | p95 | Slowest | Not 200 | Grouped reads |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `main` | 2,970 | 15 ms | 5,708 ms | 9.0 s | 0 | 6 |
| PR 1 | 2,969 | 13 ms | 78 ms | 5.8 s | 0 | 6 |
| PR 1 and PR 2 | 2,971 | 12 ms | 74 ms | 4.8 s | 0 | 6 |
| Production at C8 (`main`) | 2,972 | 0.2 to 9.3 s by page | over 30 s | 30 s limit | 486 answers 500, about 410 failures | not recorded |

The slowest requests of the two prototype runs fall in the first minute, when the `hours` job reads the whole ledger because the copy has no hourly record yet. Once it has one, a tick takes 0.09 s. `main`'s run had that record already, from an earlier run with the same result (p95 5,699 ms). Tasks 3.3 and 6.3 repeat the run with the built code.

What this cannot show about production:

- **The collapse itself.** Here SQLite runs in the Worker's own process, so a long read stops every request, `/about` included, and no second read can start behind it. On production the Worker goes on accepting requests, and `readBoards` does not join requests that miss together. Two board pages a second during a 14 s read can queue up to 28 more such reads per instance [computed, not observed]. A read of 6 to 18 ms leaves almost no time for that.
- **Network time, D1's own queue and its overload errors, several Worker instances, and production's speed.**
- **The recovery.** The run is not repeated on staging or production: another load would pass the month's 50 million written rows. Production's figure comes from D1's insights after each deploy, and at real size when the notice shows.

## Decisions

### D1. Triggers keep the totals, not the `hours` checkpoint

The `hours` job reads ledger rows above a stored id. That fits a record that only grows, and fails here twice:

- A hold or a release changes the status of an old ledger row. A checkpoint never sees it, and the boards must drop a held award at the next read.
- A page changes state in place. There is no id to read from, and the old state, which has to be subtracted, is gone.

A trigger sees both, in the same transaction as the write, with no cursor, no job and no lag. The schema already uses triggers to keep events append-only. Acceptance and rates stay in `src/desk/accept.ts`: the triggers only add up what the ledger holds. The change triggers subtract the old row and add the new one, so a correction by hand is counted too.

The prototype's triggers were compared with a fresh count after each of 4,000 random writes: no difference [measured in SQLite 3.53.4].

### D2. `award_totals` (PR 1)

Key `(period, person, team, work, collection)`, with `awards` and `points`. `period` is `all` or a ledger month, and `team` is an empty string when the award has none. Each award adds to two rows.

Rankings reads the `all` rows and the current month's, one row per total: the code already adds them up, so the SQL does not group. At C8's size that is 4,000 rows and 10,002 read in a month with no work yet, and 8,000 rows and 20,003 read in a month with work (28,003 with the grouping). The boards, places and members' points were identical to today's, byte for byte, in both months.

**The bound.** The all-time rows are at most people × kinds of work × collections × teams, counting only combinations with an award, and the month adds at most as many again. C8's people have about one kind of work, one team and one collection each. With 2,000 people, 4 kinds and 5 collections each it would be 40,000 all-time rows, about 200,000 rows read with the month's and about 0.1 s here [estimated from 8,000 rows in 12 to 18 ms]. Awards alone never make it grow.

The header's points read the same table by its key: 3 rows instead of 904. Keeping months only would save one write an award, but All time would then read every month ever.

### D3. `document_totals` (PR 2)

Key `(collection, document)`, with the counts `pages`, `held`, `read_once`, `read_twice`, `finished`, `settled`, `unread` and `shown`. Every count except `held` leaves held pages out. A row goes when its last page leaves, so a recut leaves nothing behind. One pass gives the page counts and both document counts, so:

- `documents_known` is counted every minute again, and the fifth-minute rule (P242) goes;
- `documents_finished` is read from the pages' state instead of the `finished` events;
- the collection figures lose one of their two scans of `units` and read `document_totals` for the other.

This still reads about two rows per document: 106,834 documents here, where the real ones have 1.6 pages each. That is why the totals fall to a third and not to a tenth. Counters by collection would be smaller, but the document counts need a row per document anyway, and one table is simpler than two.

### D4. Second-read waits (PR 2)

Pages waiting for a second reading come from the partial index on `read_once` pages, which holds only the waiting ones. The mean wait needs every page read twice, so it is recounted on the first minute of each hour, or when no totals exist yet, and kept in between. That is the pattern P242 used. If that minute's run fails, the mean stays an hour older with no mark: accepted, because only Mission control reads it.

### D5. Size alarm (PR 1)

`ledger_rows` is `SELECT max(id) FROM ledger`: one row read. Ledger rows are never deleted, so the highest id is the count. Status shows "The points ledger has passed 50,000 rows." from 50,000 on.

`.github/workflows/size-alarm.yml` runs once a day, and by hand, with this step:

```sh
code="$(curl -sS --retry 3 -m 60 -o status.html -w '%{http_code}' https://stillalone.org/status)"
if [ "$code" = 404 ]; then echo "Not public yet"; exit 0; fi
[ "$code" = 200 ]
grep -q "Totals last published" status.html
# Keep this line last: bash -e ignores a negated command anywhere else.
! grep -oE "more than five minutes old|last totals run failed|ledger has passed [0-9,]+ rows" status.html
```

It ran right in four cases: the notice, stale totals, fresh totals and today's 404 [measured, against local copies and the public address]. A failed scheduled run emails the person who last changed the schedule, so Fred makes that commit. A run started by hand emails the person who started it. No email has been tried yet: task 4.7 forces one failing run and checks that it reaches Fred.

- **Before the public switch it does nothing.** The coming-soon page answers `/status` with 404. The other choice, an Access service token as a repository secret, is more to set up and to remove for a few days with an almost empty ledger. The 404 line stays only until the switch: the "Switch to public" pull request removes it (task 4.8), because after it a 404 is an outage.
- **When the notice shows:** run the comparison, read Rankings' read and the two jobs in D1's insights, and deploy PR 2 if it is still open. If the comparison is clean and Rankings is under 1 s, a one-line pull request raises the threshold to 500,000. Until then the workflow fails, and emails, once a day.
- A quiet public repository loses its schedules after 60 days. `docs/launch.md` D2 has the way back.

### D6. Rollout: the fill is one atomic batch

`wrangler d1 migrations apply` sends a migration file as one batch. D1 runs a batch as one transaction, and its documentation says a failed migration is rolled back. A failing file left nothing behind in the local runtime; production was not tried.

Each file creates the triggers first, then empties the totals (`DELETE FROM`) and fills them from the source (`INSERT OR REPLACE`). The delete and the fill are also the rebuild. **They must run as one atomic batch, or while nothing writes to `ledger` or `units`.** Pausing the desk is not enough for the second: jobs in hand, Review and the minute jobs still write.

The order alone does not make it safe. One write between the `DELETE` and the fill is counted once, but several can leave a wrong row under a key that the source no longer has, and the fill never overwrites it [both reproduced in SQLite by the second review]:

- **0026:** two awards of 10 points on team X. One is held, then both are moved to team Y. X keeps −1 award and −10 points.
- **0027:** two pages in `d000`. One is held, then both are cut into `d001`. `d000` keeps −1 pages.

The comparison finds such a row only if it looks both ways: totals that the source does not give, and source sums that the totals lack. Each direction is one SQL statement, because the desk stays open while it runs. An `award_totals` row at 0 counts as absent. A `document_totals` row whose counts are all 0 fails the comparison.

On production the comparison runs after the migration and **before** the Worker that reads the totals is deployed. At full size it takes about 10 s for the awards and 2 s for the pages here, so it is run by hand and not by a job.

## Cost

Rows read a month by the two jobs, over 43,200 minutes [estimated from the local row counts]:

| | Real pages | With C8's load |
| --- | ---: | ---: |
| Totals today | 34,560 × 310,762 + 8,640 × 604,704 = 16.0 billion | 37.2 billion |
| Collections today | 8,640 × 1,552,480 = 13.4 billion | 22.2 billion |
| **Today, and after PR 1** | **29.4 billion** | **59.4 billion** |
| Totals after PR 2 | 42,480 × 173,744 + 720 × 329,113 = 7.6 billion | 10.3 billion |
| Collections after PR 2 | 8,640 × 880,361 = 7.6 billion | 8.0 billion |
| **After PR 2** | **15.2 billion** | **18.2 billion** |

25 billion are included, and each further billion costs $1.

Rankings comes on top, **per Worker instance**: one with steady traffic reads the boards once a minute. That is 43,200 × 7,213,000 = 312 billion rows a month today and 43,200 × 20,003 = 0.9 billion after. With C8's load the allowance leaves room for 7 instances busy all month, and each further one costs about $0.90. How many production runs was not measured.

Rows written by the triggers:

| Change | Rows written today | With the triggers |
| --- | ---: | ---: |
| An award | 3 | 5 |
| A hold or release of one award | 2 | 6 |
| A page's state | 4 | 6 |
| A file of 6 pages recut | 12 to 18 | 28 to 34 |
| A file of 6 pages held | 12 | 24 |

[measured; the call took 4 to 5 ms with and without the triggers, 300 runs each, 60 for the files]

- **Awards:** 2,140,000 × 2 = 4.3 million.
- **Pages:** 1 when a page is added and 2 for each change of document or state. With five changes (cut, first reading, second reading, settlement, publication) that is 11 a page, 2.2 million for 200,000. A recut or a change of permission adds 2 to 3 a page each time.
- **Total:** 6.5 million over a load of C8's size. C8's month wrote about 32.1 million, so about 38.6 of the 50 million included.

Both migrations together took under 8 s at full size, Wrangler's start included, and wrote about 151,000 rows.

## Alternatives rejected

- **A covering index on `units`, with no new table.** One pass still reads every page.
- **Counting pages every fifth minute only.** It divides the cost by five, still grows with every page, and makes Home's page counts up to five minutes old.
- **An index for Rankings' read.** It sums every award whatever the index.
- **Keeping the boards longer than 60 seconds.** Each Worker instance would still pay 13 s for its first read.

From the two reviews, not taken:

- **Joining requests that miss the boards together.** The cause is the length of the read, and that goes.
- **A record of sent alarms, so that each is sent once.** One email a day until the threshold is raised is what the alarm is for.
- **A delete trigger.** No code deletes from `ledger` or `units`. The comparison shows a delete by hand, and the rebuild fixes it.

## Risks

- **`meta.changes` counts the triggers' rows.** An award reports 3 changes instead of 1 [measured]. No code in `src/` checks that number on a write to `ledger` or `units` today. The rule goes into `CLAUDE.md`.
- **GitHub's runners may be refused by Cloudflare.** Not tried. The workflow would then fail and email, so its first scheduled run finds it.

## Left as they are

- **The collection figures' waiting queue:** most of the 880,361 rows that stay on the real pages. It shrinks as pages are read, and stays within the allowance.
- **The publication job's candidate query:** 2,599,992 rows and 5.7 s on C8's load, where 20,000 settled documents wait, about 130 rows each. With nothing waiting it reads 3 rows. Production does not run it while publication is paused. If a backlog has built up when step D5 of the launch lifts the pause, it runs every minute until the backlog is gone, at one new document a minute.
- **A person's own profile:** about 13,000 rows for a person with 1,070 awards. It grows with that person's awards only.
