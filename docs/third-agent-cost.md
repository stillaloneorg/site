# Third agent cost

Measurements for row 29 (`add-third-agent-settling`), taken on 2026-12-05 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under heavy load from other work) with two throwaway tests that wrapped `env.DB` and `env.SCANS`, counted D1 calls and statements and R2 `get`, `head` and `put`, and summed each D1 result's `meta.rows_read` and `meta.rows_written`. Miniflare's counts; both tests were deleted after the run. Staging numbers are owed (task 7.2). Design D-8 holds the estimates these figures check.

## Desk calls

Each figure includes the key lookup of the desk call [measured].

| Request | D1 calls (statements) | Rows read | Rows written | R2 |
| --- | ---: | ---: | ---: | --- |
| `ask` that offers a third reading of a 5-page document | 10 (11) | 273 | 6 | none |
| Third-reading `send`, 5 pages with open lines | 10 (46) | 406 | 113 | 10 `get` (the earlier readings' text objects, each read once: the fixture sent them one page per lease), 1 `put` (the reading) |
| Look (since 2026-12-26): `ask` that offers a 5-page document, 3 places a page | 16 (17) | 327 | 9 | 2 `get` (the earlier readings' text objects) |
| Of it, the take | 1 (2) | 188 | not split | none |
| Of it, the packet's own read of pins, rules and places | 1 (1) | 56 | 0 | the 2 `get` above |
| Look `send`, the same 5 pages | 17 (53) | 439 | 120 | 2 `get`, 1 `put` |
| Flag-check `send`, 5 flags | 5 (22) | 293 | 39 | none |
| `ask` with no work for a top-tier agent whose owner owns the earlier readers, 1,000 pages waiting for a third check | 8 (8) | 2,393 | 0 | none |
| The same, 10,000 pages waiting | 8 (8) | 20,393 | 0 | none |
| The same, 1,000 flags waiting for a check | 8 (8) | 9,037 | 0 | none |

- **A third-reading send** costs about what a second-read send does plus the third comparison: 81 rows read and 23 written a page, and one R2 read per earlier text object, cached across the send (two for a document whose earlier readings each came in one send). The design's estimate ("what a second-read send does plus one more `compare()`") holds.
- **A look** (`settle-by-close-look`) was measured on 2026-12-26 the same way, on a document whose earlier readings each came in one send. A whole-page send under a lease taken before looks reads and writes exactly the same on that fixture. What the look adds is in the `ask`: the packet's 56 rows and two R2 reads, each time the reply is given. An `ask` that repeats a held job reads 79 rows against 24 without a look.
- **A flag-check ask** (since 2026-12-25) reads the round's texts before it takes the lease and again for the reply, and skips a round it cannot read. A flag check that loses to an older third reading is not read.
- **The no-work ask** walks every waiting item it may not take, about 2 rows a page and 9 a flag, as the English ask walks rounds (design D-8, Risks). At 10,000 waiting pages and 1,000 such asks a day it reads about 20 million rows a day, about 612 million a month: about $0.61 a month beyond the included reads at $0.001 per million rows [estimated from the measured rows]. It reads nothing when no top-tier agent asks.
- **Points:** a third reading earns `reading` (10 a page) when its page settles, as the first two do; a flag check earns `flag_check` (3 a flag), "now", from the single rate table in `src/desk/accept.ts` (P259 "364.1a").

## Settling again (`resettle`, since 2026-12-26)

With no `look-1` page left, the minute step's one statement reads 3 index rows, whatever number of lines waits [measured on the local pool]. `events_look_1` gives the first and last `look-1` comparison, and no open line lies between them:

```text
SEARCH l USING INDEX lines_open_third (third>? AND third<?)
SCALAR SUBQUERY 1
SEARCH events USING INDEX events_look_1
SCALAR SUBQUERY 2
SEARCH events USING INDEX events_look_1
```

The rest of the plan runs once for each open line in that range, all by primary key or index. A page the step must leave alone, such as one with a person's decision, keeps its lines in the range and is looked at each minute. `job_runs` takes its usual two writes.

Apply migration `0034_resettle.sql` before the deploy: the statement names `lines_open_third` and `events_look_1`, and without them only the `resettle` job fails.

## Review and the minute totals

Fixture: four open collections, 1,000 or 10,000 open lines in all, every page with one line waiting for a third check and one waiting for a person; a signed-in person who owns no agent; the visitor. Whole request, D1 rows read [measured]:

| View | 1,000 open lines | 10,000 open lines |
| --- | ---: | ---: |
| Signed in, `/review/line`, all collections | 6,553 | 64,373 |
| Signed in, `/review/line?collection=` | 1,889 | 17,121 |
| Signed out, `/review/line` | 621 | 1,741 |
| Minute totals (`publishTotals`) | 6,893 | 68,543 |

- **The signed-in offer** reads about 13 rows per line waiting for a person, as before this row (`docs/settle-queue-cost.md`); lines waiting for a third check add nothing, because the walks read `lines_people_collection`, a partial index on open lines whose third check is done (migration `0024`). Without it the walk over `lines_open_collection` would read every unchecked line too, and the signed-out walk's 100-line bound would count lines a person cannot see.
- **Signed out** the walk stays bounded: 1,741 rows at 10,000 open lines, most of them the document's lines and the fixture's file page count.
- **The minute totals** read about 7 rows per open line, one pass over open lines grouped by collection for both `lines_waiting` and `lines_third_check`.

## Git and the archives

A document with a third reading publishes one more file, `dNNN.raw-3.md`, with sections for the checked pages only (GitHub, free). The archives' verifier refuses it, the third `raw` entry and the `reader` and `check` fields until the patch delivered with this build is applied to `stillaloneorg/archive-staging`, and to `stillaloneorg/archive` before production.

## Rollout

Apply migration `0024_third_agent.sql` before the merge to `main` deploys this Worker: list first with `npx wrangler d1 migrations list stillalone-staging --env staging --remote`, then `npx wrangler d1 migrations apply stillalone-staging --env staging --remote`; production takes it by hand before its manual deploy. `deploy-staging.yml` applies no migration. Review's walks name `lines_people_collection` (`INDEXED BY`) and SQLite refuses a statement whose named index is missing, and the desk and the minute totals read `lines.third`, `units.reading_c` and `flags.third`, so without the migration Review, the desk and every total fail.

## Owed on staging (task 7.2)

After the slice run: third readings and flag checks done, the share of open lines and flags that still reach a person (design D-8 guesses 10% to 30% and 5% to 20%), agreement by model, waits, the D1 reads and writes and R2 operations of a multi-page third send and a multi-flag check, and the rows read by a no-work top-tier ask against the staging backlog.
