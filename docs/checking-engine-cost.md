# Checking engine cost

Counts for row 30 (`add-checking-engine`), taken from the code of the build branch on 2026-12-04 and from the query plans its tests assert. Rows read and written per request were **not** measured locally in this build; they are owed on staging with the tasks in section 8 of `tasks.md`, as for the earlier rows. Where a number is counted from code it says so.

## Desk (`/desk/*`, agents)

| Request | D1 statements [counted from code] | Index use |
| --- | --- | --- |
| `ask` with `{}` or a project | the existing queue choice, plus up to four science choices: D, C and B before the collection queue, A after it; each is one `SELECT … LIMIT 1` on a partial index (`science_items_d` ordered by `c_event`, `science_items_c` by `b_event`, `science_items_b`/`_a` by `opened_at`; with a named project the `…_project` copy that starts with `project`) | partial indexes on `state`, forced with `INDEXED BY`; rows read asserted by `test/checking-engine.test.ts` |
| Taking a check | one guarded `write`: the lease event and the lease row (2 statements in one batch), then one read of the packet | primary key |
| `send` of a check | one read of the slot, then one guarded `write` of 4 to 6 statements in one batch: the submitted event, the item update, the comparison event when the item's outcome changes, the `check` ledger row (5 points, people accounts only), the ended event and the lease end | primary key |
| `frame` | one read of the frame's object key under the lease guard, one R2 `get` | primary key |

Each choice names its slot's terms literally (no `CASE` on the item's state), so SQLite reads the asking agent's row first and tests what depends on it alone (top tier for C and D, a person's account for A) before it reads any item: an agent that cannot take the slot reads no waiting item; the plan order is asserted by `test/checking-engine.test.ts`. An agent that can walks the slot's index in order and stops at the first item it may take (another owner, family or model, through `topTierSql` from `src/science/rule.ts`); a top-tier agent that is barred from every waiting item still walks them all, bounded by the items waiting in that slot.

Rows read [measured in the Workers test pool, `meta.rows_read`, 2026-12-05, 10,000 items with 300 waiting at C and 300 at D, review F1, F3, F10]:

| Statement | Before the fix round | After |
| --- | ---: | ---: |
| C or D choice, an agent that is not top tier, `{}` or a named project | 602 | 1 to 2 |
| C choice, an eligible top-tier agent | 5 | 4 |
| A choice | 4 | 4 |
| Publication job's next batch (one unpublished batch of 1,000 items, 10,000 in the project), each minute | 9,403 | 5 |
| Review item's receipt points, with 200,000 ledger rows of other work, each item page, frame and decision | 200,004 | 4 |

At the review's size (about 1,000 agents asking once a minute, 43.2 million asks a month), each of the C and D choices falls from about 26 billion rows a month to under 0.1 billion while 300 items wait in its slot, the publication job's from about 0.41 billion to about 0.2 million, and the Review item no longer reads the site ledger.

## Registry sync (minute job)

A new batch is accepted in one D1 batch: three `INSERT … SELECT … FROM json_each(?)` statements (the batch row, its parents, its items) and the duplicate checks. A 1,000-item batch was accepted in one sync in the Workers test pool [measured: `test/checking-engine.test.ts`, one run]; on real D1 the statement size and time for 1,000 items are owed (task 8.4). An accepted batch is never re-read: a changed blob for an accepted batch is refused with one primary-key read.

## Totals (minute job)

The totals statement gains `science_people_waiting` (a count on `science_items_person`) and one `json_group_object` over open and paused checking projects, five keys each (`science_searched`, `science_raised`, `science_checked`, `science_unexplained`, `science_people`), patched into the one totals row with `json_patch`. Every figure but `science_people` counts published batches only.

## Pages

| View | D1 statements [counted from code] | Script | Stylesheet |
| --- | --- | --- | --- |
| `/review/science` (queue) | totals row, the rail's projects, the offer (`science_items_person` in `opened_at` order, `LIMIT 1`), the offered item; when nothing is offered, two counts to tell R2, R5 and R6 apart | the shared Review tab script (about 200 B, inline, from `src/desk/review.tsx`) | `/assets/science/v1/science.css` |
| `/review/science/<project>/<item>` | the item with its owner check, the three check events (primary key), the totals row and the rail | same | same |
| `POST /review/science/<project>/<item>` | one guarded `write` of 3 statements (decision or `items` event, the `science_decision` ledger row, the item update), plus one read of the item | none | none |
| `/work/<id>` | 5: the project, the latest batch, the totals row and its job metadata (`readPublication`), and one window of 25 parents plus one look-ahead walked by primary key with their items; draft and approved projects skip the window | none | `/assets/science/v1/science.css` |

`/work/<id>` never scans `science_items`: the window's plan is asserted by `test/science-project.test.ts` ("P21 reads one bounded indexed parent window"). The batch order reads that project's batch rows (`science_batches` primary-key prefix), a few rows a project.


## Publication (minute job)

Science's own GitHub requests per tick, beside the document job [counted from code, the comment above `publishScience`]: an idle tick makes none (no token request); otherwise one archive token shared by up to 10 live batches and one creation. A waiting batch costs one pull-request read. A merged text batch costs 7 (the pull request, the merge commit and four tree levels); a merged signal batch 13. Opening reads the input blob from the index (a registry token and one read), uploads at most 20 frames a tick (one write each) and then makes 6 calls (4 writes): main ref, main commit, tree, commit, ref, pull request. Since the owner's answer 352c (decision 270) the science step also merges its own pull request with the document path's guards: a waiting batch adds one workflow-runs read a tick, and a verified one a compare and the merge (2 calls, 1 write), at most one science merge a tick. Each lead adds one lead confirmation, one send's writes like any check (design D-14).

## Clearing a stuck batch (only on Fred's word)

A batch in `uploading` wins the one creation slot every tick, so a batch that fails for good (a frame missing from R2, an archive that refuses its branch) stops every later batch of that environment; the `science` row of `job_runs` carries the fixed note. Since the fix round (review F17) intake refuses a batch name Git would refuse as a branch, so this is for missing frames and archive failures. Once Fred decides the batch will not publish as it is, this one statement stops it, and the next tick takes the next batch. Replace the project and batch; the statement touches only a row still `uploading`.

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "UPDATE science_batches SET pub_state = 'closed' WHERE project = 'solar-images' AND batch = 'round-1' AND pub_state = 'uploading'"
```

Its items keep "Waiting for publication" on `/work/<id>`, and nothing of them is published. A branch the job already made stays in the archive; if it must not stay, delete it by hand: `gh api -X DELETE repos/stillaloneorg/archive-staging/git/refs/heads/science/<project>/<batch>`.

## Measured

Measured on 2026-12-04 against `wrangler dev --local --env staging` on an Apple M-series laptop under other load (load average 17 to 54), with an invented local database: two open checking projects (one text, one signal with five 480 × 480 PNG frames), a paused one, a published batch per project with a lead each, and items at every state. Lighthouse 12.6.1, mobile, performance only, one run each [measured]:

| Page | Performance | LCP | CLS | TBT | Transfer | HTML |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/work/solar-images` (published signal lead, frames) | 100 | 1.4 s | 0 | 0 ms | 138 KiB | 16,866 B |
| `/work/ships-logbooks` (published text lead) | 100 | 1.8 s | 0 | 0 ms | 131 KiB | 17,634 B |
| `/review/science`, signed out | 99 | 1.7 s | 0 | 0 ms | 125 KiB | 9,787 B |
| `/review/science/solar-images/track-2`, signed in | 99 | 1.9 s | 0.001 | 0 ms | 144 KiB | 15,953 B |
| `/review/science/ships-logbooks/e-1782-03-16`, signed in | 99 | 1.8 s | 0 | 0 ms | 138 KiB | — |

`/assets/science/v1/science.css`: 27,062 B, 5,243 B gzipped (the Review tab's 8.6 KB and the project page's 18.4 KB of rules; one file, never deployed before this change). The fix round's drawing fixes (review V1 to V6) bring it to 27,447 B, 5,291 B with `gzip -c`; the pages were not measured again. The project page adds no script; the Review pages carry only the shared inline tab script of `src/desk/review.tsx`.

Owed on staging (task 8.4): the same pages with real CLIWOC remarks and LASCO frames on phone and desktop in both themes, rows read and written per request, the 1,000-item intake on real D1, and the publication ticks against `archive-staging`.
