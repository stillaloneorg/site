# Launch rehearsal: landed state, allowances and results

This file records what the launch rehearsal (row 34, `openspec/changes/run-launch-rehearsal/`) found and measured. The steps themselves are in [`docs/launch.md`](launch.md). Each figure is marked [measured], [estimated] or [read], with its source.

## Landed state

Read on 2026-12-05 against `main` at `88a843d`, row 28 added at `2099e0b` the same evening [read: `gh pr list --repo stillaloneorg/site --base main --state merged`, `git ls-tree origin/main openspec/changes/`]. Rows 27 and 30 were read again against `main` at `d229aa3` the next night. The whole table was read again on 2026-12-06 against `main` at `e81f156` with step A1's loop, `contests`' merged pull requests and `ls migrations/`, and again on 2026-12-08 against `main` at `a4e6241` with the same commands: no row changed. It is read again at the cutoff with the command in [`docs/launch.md`](launch.md), step A1.

| Row or change | On `main` | Merge commit | What it means for the launch |
| --- | --- | --- | --- |
| 16 `add-archive-and-document-pages` | yes | `bd1e7c4` (PR 144) | The Archive is checked at C1. |
| 17 `add-desk-safeguards` | yes | `a5751d8` (PR 93) | `DESK_PAUSED`, the production rate-limit namespaces 1711 and 1712; the `POST /agents/pair` rule on each production host (B5, D3). |
| 18 `add-disputes` | yes | `b88dfba` (PR 154) | Review's Disputes tab is live on `/review` (C1); a `/disputes/:ref` page exists only once an agent files a report. |
| 19 `add-rankings` | yes | `8bc110f` (PR 70) | The Rankings read is measured under load (C8, Answer 3). |
| 20 `add-teams` | yes | `5f7a418` (PR 141) | No launch step of its own: its pages need sign-in or a team. |
| 21 `add-profiles-and-badges` | yes | `e5923ae` (PR 142) | `launchDate` lives in `src/profiles/badges.ts` as UTC seconds, `null` until "Switch to public" sets it to the switch's date, 2026-12-23. |
| 22 `add-dashboard-and-agent-setup` | yes | `a763e22` (PR 68) | Checked at C1. |
| 23 `add-home-and-work` | yes | `3a633f1` (PR 123) | Checked at C1. |
| 24 `add-analytics-page` | yes | `f6b4c20` (PR 64) | Checked at C1. |
| 25 `add-static-pages` | yes | `93487ac` (PR 37) | The Terms launch check (gate A2) and the films (D6). |
| 26 `add-benchmark-page` | yes | `0a7a5d6` (PR 39) | Checked at C1. |
| 27 `add-removals-and-reports` | yes | `d229aa3` (PR 149) | Brazil stays closed (308.2a) until its HTTPS link exists. |
| 28 `add-support-and-giving` | yes | `2099e0b` (PR 148) | Gate A5: its owner tasks before launch, done or deferred by Fred; D6's giving steps. |
| 29 `add-collection-onboarding` | yes | `79381d7` (PR 120) | The runbook of C4. |
| 30 `add-checking-engine` | yes | `a4f9965` (PR 151) | No checking project is open; C7's `ask` offers no `check` job. |
| 31 `add-contest-scorer` | built in `contests` (PRs 3, 5) | — | Its site side is row 32. |
| 32 `add-contest-rounds` | yes | `575f698` (PR 161) | Gate A4 applies: the kit, the Publisher App on `contests` and round 1, done or deferred by Fred. |
| 33 `add-tracking-and-consent` | yes | `73a36c2` (PR 72) | The analytics IDs in "Switch to public"; task 6.5's first pass at B7, again at D4. |
| `add-blue-book-images` | yes | `e388a14` (PR 145), `e25bf14` (PR 155) | Gate A3 applies: the production originals check passes before Fred deletes the originals, or Fred defers Blue Book's opening. |
| `add-third-agent-settling` | yes | `dc3e14c` (PR 163) | An open line waits, with no time limit, for a top-tier third reading, by an owner of neither reader and on a model neither reader ran, before Review offers it: C6 needs such an agent, or its open lines never reach the second rehearsal account. |
| `add-discoverability` | yes | `ae74dca` (PR 160) | D6's discoverability checks run. |
| `add-document-descriptions` | yes | `9a76c3d` (PR 157) | A disputed compared description field holds the document's publication until a top-tier description check answers it. |
| `automate-archive-merge` | yes | `1e2ed49` (PR 116) | E1 tries the automatic merge against the real rules. |
| `automate-stamp-merge` (the stamp's self-merge) | no (proposal approved, P244) | — | Fred merges each night's stamp pull request by hand until it lands. |
| `add-algorand-stamp` | yes | `15d7539` (PR 118) | D2's MainNet key and 10 ALGO, after the TestNet run. |
| `add-radio-pulses-kit` (in `contests`) | proposal only (`contests` PR 2, merged; not built) | — | Gate A4. |
| `widen-measured-pages` | yes | `02154ec` (PR 91) | Its tasks 5.4 and 5.5 at A8, the first pass of 5.6 at B7, again at D4. |

- The loader's production refusals ("Production scan uploads outside Blue Book wait for the launch rehearsal.") are removed by this change; each environment reads its own scan credential.
- Migrations on `main` (a4e6241): `0001` to `0024`. This change adds none. Not on `main`: `automate-stamp-merge` and the `contests` kit.
- Merged since `e81f156` that later steps use [read: `git log --first-parent e81f156..origin/main`]: Terms version 2 (PR 168, `2658583`) for A2; the Blue Book staging trial, its fixes and `--parallel` copies (PRs 162, 166, 170) for A3; the measurement settings and task 5.5's run (PR 175, `32499d3`) for A8; production's Stripe, Patreon and Buy Me a Coffee links (PR 179, `6e3a1a0`) for A5 and D6; production's D1 database id (PR 167, `a5c9483`) for B2. None adds a migration.
- Every row not on `main` goes to Fred at the cutoff as passed, failed or deferred (D-2); nothing is skipped silently.

## Allowances and recovery

Read on 2026-12-05 from Cloudflare's documentation [read: the page named on each line]. The account itself is read with the commands below at step C5 and before the load (C8).

| Item | Figure | Source |
| --- | --- | --- |
| D1 Time Travel window | 30 days on Workers Paid (7 on Free) | developers.cloudflare.com/d1/reference/time-travel/ and /d1/platform/limits/ |
| D1 restores | 10 per 10 minutes per database; destructive, in place, in-flight queries cancelled; the output names the previous bookmark, so a restore can be undone | same pages |
| Time Travel commands | `npx wrangler d1 time-travel info <database> [--timestamp=<ISO or unix>]`; `npx wrangler d1 time-travel restore <database> --bookmark=<bookmark>` (or `--timestamp=`) | same page |
| D1 rows read | 25 billion a month included, then $0.001 per million | developers.cloudflare.com/d1/platform/pricing/ |
| D1 rows written | 50 million a month included, then $1.00 per million | same page |
| D1 storage | 5 GB included, then $0.75 per GB-month | same page |
| D1 queries per Worker invocation | 1,000 on Workers Paid; a batch counts as one | developers.cloudflare.com/d1/platform/limits/ |
| Workers requests | 10 million a month included, then $0.30 per million; $5 a month minimum | developers.cloudflare.com/workers/platform/pricing/ |
| Workers CPU time | 30 million CPU ms a month included, then $0.02 per million | same page |
| Cron Trigger CPU time | up to 5 minutes for schedules under an hour (default 30 seconds); 15 minutes wall time | developers.cloudflare.com/workers/platform/limits/ |
| R2 | 10 GB-month, 1 million Class A and 10 million Class B operations a month free; then $0.015 per GB-month, $4.50 and $0.36 per million | developers.cloudflare.com/r2/pricing/ |
| Zero Trust Free users | not stated on the pages read; the design's "50 users" stays [estimated] until read on the account's Zero Trust plan screen | cloudflare.com/plans/zero-trust-services/ |

The allowances are account-wide: staging's use counts against the same month.

On the account, 2026-12-05, read-only [measured]:

- `npx wrangler whoami`: the Wrangler sign-in reaches account `bce2723632624f142068cc982049c38c`, the id the loader and `wrangler.jsonc` use.
- `npx wrangler d1 time-travel info stillalone-staging --env staging` returns the current bookmark and the `restore … --bookmark=` command, so Time Travel answers on this account.
- `npx wrangler d1 list`: only `stillalone-staging` exists; `stillalone-production` is created at B1.
- `npx wrangler d1 info stillalone-staging --env staging`: 512 kB; in the last 24 hours 632,448 rows read and 17,957 rows written. Staging writes about 0.54 million rows a month at that rate [estimated: × 30], small beside the load's expected 29.6 million.
- The plan's 30-day window could not be read from the account with these commands (the staging database is 4 days old); the 30 days come from the documentation for Workers Paid, the plan the design names. C9 checks B0's age against it.

## Production resources (B)

Read from the decision log on 2026-12-12 [read: the decision named on each line].

| Step | Result | Date | Evidence |
| --- | --- | --- | --- |
| B1 Database | done: `stillalone-production` exists | by 2026-12-08 | P400 |
| B2 "Prepare production" | done: production's D1 database id on `main` (PR 167, `a5c9483`) | by 2026-12-08 | P400; landed state above |
| B3 Exports bucket | done | by 2026-12-08 | P400 |
| B4 Secrets | done | by 2026-12-08 | P400 |
| B5 Access and the pairing rule | done; every C1 run finds the preview host answers 302 without the service token | by 2026-12-08 | P400; C1 below |
| B6 Migrations and the first deploy | done | by 2026-12-08 | P400 |
| B7 First pass of 5.6 | deferred (see Deferred steps) | 2026-12-08 | P407 |

## Dress rehearsal (C)

**C1. Every page** [measured: the C1 check script kept with the rehearsal's records, run after each production deploy]. The runs below used the original 29 addresses. For the next run, follow [step C1](launch.md) on the preview host with the service token. Check `/progress` and verify the five 301 destinations separately. Then check that the preview host answers 302 without it, that `workers.dev` and the last version's preview address answer 404, and that both switches (`workers_dev`, previews) are off. `/sign-up` answers 303 to `/sign-in?signup=expired` when no sign-up is pending.

| Date | `main` | Production version | Result | Evidence |
| --- | --- | --- | --- | --- |
| 2026-12-08 | `8868e04` | `2974394e` | PASS 33/33 | P406, `c1-run-20261208-post-deploy.txt` |
| 2026-12-08 | `76b2bf9` | `45e72d80` | PASS 33/33 | P410, `c1-run-20261208-post-189.txt` |
| 2026-12-08 | `d84b7e8` | `d20c3312` | PASS 33/33 | P420, `c1-run-20261208-post-190.txt` |
| 2026-12-09 | `83fc281` | `7acf2d20` | PASS 33/33 | P456 |
| 2026-12-10 | `7bdc986` | `d7c1317c` | PASS 33/33 | P478 |
| 2026-12-10 | `8d66f8a` | `e9a8ecbc` | PASS 33/33 | P479 |
| 2026-12-11 | `9cd1506` | `b10eba1c` | PASS 33/33 | `c1-run-20261211-9cd1506.txt` |
| 2026-12-11 | `e35782b` | `46039edf` | PASS 33/33 | `c1-run-20261211-e35782b.txt` |
| 2026-12-12 | `d22c570` | `fc6f4eb6` | PASS 33/33 (`/agents.txt` Version 26) | `c1-run-20261212-d22c570.txt` |
| 2026-12-12 | `e857330` | `b5776543` | not run; the next run covers it | — |
| 2026-12-13 | `493c637` | not recorded | PASS 30/30 (`/agents.txt` Version 27) | `c1-run-20261213-493c637.txt` |

**C2. Email sign-in**: done on 2026-12-08. Fred signed in by email on the preview host; production then held one person, project 0, with one `account` event [read: P409].

**C3. Project account and its agents**: done on 2026-12-08. The project account signed up on the preview host and the project mark was set on production D1 by handle, one change each to `handles` and `people`, so production held Fred's account (project 0) and the project account (project 1) [read: P410]. The first production project agent (Opus 5.5) was paired the same evening [read: P412].

C4 to C9 were open on 2026-12-12: C4 blocks, C5 waits until all cutting is done (P465), then C6 to C9. S1 to S3 follow C9. Read again on 2026-12-21: C7 passed on staging on 20 December (Restore test below); C8 ran on 16 December and was repeated on 19 December (Load test below). C9 ran on 16 December (below). This file holds no result for C4, C5 or C6. The friends' soft launch has served production on `stillalone.org` behind Access since 20 December (decision 409).

## Restore test

Expectations are written before the run from `src/desk/leases.ts` and kept with the rehearsal's records, outside the repository (`restore-expectations.md`, rewritten on 14 December).

**C7 on staging, 2026-12-20: PASS** [measured: `c7-staging-20261220.md` with the rehearsal's records]. Every step gave the expected result; no defect was found. Fred chose staging (RS1a), so `stillalone-staging` and `stillalone-scans-staging` stood in for production, and SA ran both Time Travel commands. Wrangler 4.171.0 from `main` at `793055e`. Nothing touched production.

Departures from the expectations:

- The lease is a `second_reading`, not a first `reading` (the coordinator's option b): staging offered no first reads, since its 53 unread pages were all in uncut files. The lease rules are the same (1,200 s, keep, send, sweep, `lease_expired`).
- Step 7 checks `pages_read_twice`, up by exactly 1, because `pages_read_once` counts every page read at least once (`migrations/0027_document_totals.sql`) and a second read leaves it unchanged.
- Step 11 expects the same page offered again for a second read, not a first read of the document.
- Step 13 only lists the undone send's `attempts/` object: SA was not allowed to delete bucket keys.

`src/desk/leases.ts` at `793055e` is the file the expectations were written from (last changed in `14a54e7` on 14 December), and every rule in their table holds. One difference from the file's notes: `ask` now looks at disputes, cutting, second reads, English, science, third readings, flag checks and description checks before it offers a first read.

| # | Expected | Observed (UTC) | Result |
| --- | --- | --- | --- |
| 1 | A lease L, one `L:taken` event, `ended_at` NULL | 20:30:18 `leased`, `second_reading`, D = `us-bluebook/302564351/d002`, one page; event 611 `L:taken`; `ended_at` NULL | pass |
| 2 | With 900 s or less left: `kept`, E1 = keep time + 1,200 s | 20:35:39, 881 s left: `kept`, E1 = 20:55:40, under the cap of taken + 7,200 s | pass |
| 3 | Bookmark B1 and time T1 before E1 | T1 = 20:35:45, 19 min 55 s before E1 | pass |
| 4 | `received`; one `submitted` (`L:ended`); one work event per page; one `attempts/` object | 20:35:51 `received`; event 612 `submitted`, event 613 `work`/`reading`; page `read_once` → `waiting` | pass |
| 5 | Restore to B1 before E1: L live with `expires_at` E1, no `L:ended`, no work event, the R2 object still there | Restored 20:36:12–16; lease live, `L:ended` 0, work 0, page back to `read_once`, object still there (505 bytes) | pass |
| 6 | Send again, then once more: `received` with the same receipts; one `submitted` | 20:36:35 and 20:36:39 `received`, same receipt; `submitted` 1, `L:ended` 1, work 1, same object key | pass |
| 7 | The next minute tick counts the send once | 20:37:27: `pages_read_twice` 50 → 51, `pages_read_once` unchanged at 131 | pass |
| 8 | A second restore to B1 before E1, as in step 5 | Restored 20:38:15–19; same state as step 5 | pass |
| 9 | After E1 + 60 s: one `expired` event, detail `{}`, `ended_at` set | 20:57:07: `expired`, `{}`, `ended_at` set | pass |
| 10 | Send: `lease_expired`, no new event | 20:57:13 `lease_expired`; no new event | pass |
| 11 | No live lease on D, then the same page offered again | 0 live leases; 20:57:27 a new `second_reading` lease on the same page, left to expire | pass |
| 12 | No duplicate `(kind, idem_key)` event and no duplicate ledger row | none, after the second restore and again at 20:57:37; totals back to `pages_read_twice` 50 | pass |
| 13 | List the undone send's `attempts/` objects | one object, `stillalone-scans-staging/attempts/jGOOo0DNRUqU57QaojEpow-89ffae….json`, left for Fred to delete | listed |

- Each restore also undid every other staging write after B1 (20:35:45–20:36:16, then 20:36:16–20:38:19): minute jobs and anything else writing then, not checked one by one. The minute jobs rebuild their rows on the next tick. No undo of a restore was needed.
- After a restore, event ids are handed out again: 612 was first `submitted`, then `expired`. A receipt id seen before a restore can later name another event. This is how Time Travel works, not a defect.
- Two earlier tries with other agents got `no_work` and wrote nothing: every cut file's read-once pages had been read first by the owner of both agents.

## Load test

Synthetic data generator and its manifest are kept with the rehearsal's records, outside the repository. Its default manifest (200,000 pages, 1,740,000 settled lines, 2,140,000 awards, 2,000 people and agents, one paused collection) writes 6,426,009 rows: 2,340,000 events, 200,000 units, 1,740,000 lines, 2,140,000 ledger rows and the rest small. Counting one write per index entry, including SQLite's automatic and partial indexes, it estimates 45,368,034 rows written with `main` at e81f156 (37,208,034 at d229aa3; migrations `0018` and `0024` add four partial indexes on `events` and `lines` that it charges for every row, though no synthetic row matches their predicates) [estimated: the generator's manifest, a deliberate over-count], above the design's 29.2 million because today's schema has more indexes than the row-03 schema measured on 2026-12-01 (migration `0019` adds `events_person`, a full index on `events`). With today's partial-index predicates the expected count is 29,579,026 [estimated: one write per applicable index under the generator's own model, computed in the second review of PR 153]. With staging's month (about 0.54 million) the ceiling stays under the 50 million included. Results below.

C8 ran on production on 2026-12-16 with the desk paused and no agents, on the index's real pages plus the synthetic load (8,430,000 rows) [measured: the rehearsal's records, outside the repository]. It failed on Rankings and on the 10 requests a second; `add-running-totals` (decision 390) is the fix.

- Month's D1 rows written before the load: 2.47 million [read in the dashboard on 15 December].
- Rows written by the load: 29,658,662 in 24 hours (`d1 info`), against 29,579,026 expected and the 45.37 million ceiling; the month came to about 32.1 million of the 50 million included. All 33 files loaded, every table equal to the manifest, from 22:30Z on 15 December to 11:33Z on 16 December, an 8-hour stall included (the script did not retry a timeout). The database then held 2.52 GB in 53 tables.
- 02:00 export: not measured. The cron of 16 December recorded no attempt while the load was importing; a local run against production failed at 1,067 s on an R2 put (the export has no retry on a put), and a preview cannot run a cron to the end. Its size and its missing retry are left to their own change.
- Minute totals: the live tail showed 16 to 20 ms of CPU and 2.2 to 2.6 s of wall time a tick. D1's insights over 24 hours: the minute totals read about 596,000 rows a run (437 ms) and the collection figures about 2.08 million every fifth minute (1.78 s), about 45 billion rows a month at this size against 25 billion included [estimated from 24 hours].
- Rankings read at one ledger size (2.14 million synthetic awards and the real ones): 13.4, 14.9 and 13.9 s, 7,213,255 rows read, 4,007 grouped rows, 839 KB. Against Answer 3 (1 second): FAIL. It grows with the ledger and passes 1 s at about 150,000 awards [estimated].
- Desk and page timings and D1 errors at 10 requests a second for 5 minutes: 2,972 requests over 10 pages from Fred's Mac through the preview host, open loop, 30 s client limit. Pages reading D1 had a p50 of 7.5 to 9.3 s and a p95 over 30 s; `/review` and `/sightings` answered 500 on 243 of about 290 requests each, and every page, `/about` and `/benchmark` included, had 24 to 44 timeouts. FAIL. Desk timings were not measured (no agents ran).

### C9 on 16 December, after the load test

Production's database went back to the state before the load test. The 1,060 objects the test had written (656 scan attempts and 404 export parts) were deleted one by one. Not recorded here: the time of the restore, the bookmark, and the results of step C9's checks after it ([step C9](launch.md)). Task 5.8 of `run-launch-rehearsal` stays open.

### Local runs of C8's 10 requests a second (`add-running-totals`)

C8's 10 pages, one request a second each for 300 s, open loop with a 30 s client limit, against `wrangler dev --local` on a full copy: the schema at `main`, the 155,374 real pages and 11,855 files of the index at `079b728` (the 138,529 shown pages cut into 87,674 documents of 1.6 pages, assumed), then C8's 33 load files, 2.43 GB. The Worker started cold, the minute job ran every 60 s through `/__scheduled`, and the desk and publication were paused [measured; method in `openspec/changes/add-running-totals/design.md`].

| Run | Code | Requests | p50 | p95 | Slowest | Not 200 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Proposal stage | `main` | 2,970 | 15 ms | 5,708 ms | 9.0 s | 0 |
| Proposal stage | PR 1 prototype | 2,969 | 13 ms | 78 ms | 5.8 s | 0 |
| Proposal stage | PR 1 and PR 2 prototype | 2,971 | 12 ms | 74 ms | 4.8 s | 0 |
| 2026-12-17, load average 21 to 91 | `main` at `82527ef` | 3,000 | 394 ms | over 30 s | 31.3 s | 2,802 |
| 2026-12-17, load average 22 to 45 | PR 1, built | 3,000 | 204 ms | 2,640 ms | 7.7 s | 0 |
| 2026-12-17, second copy, load average 7 to 18 | `main` at `0ffb026` (PR 1 merged) | 3,000 | 134 ms | 485 ms | 4.3 s | 0 |
| 2026-12-17, second copy, load average 4 to 17 | PR 1 and PR 2, built | 3,000 | 114 ms | 152 ms | 0.9 s | 0 |

The built code's runs shared the Mac with other sessions' test suites, so their times are not comparable with the prototype's; the two runs of 17 December ran back to back on the same copy. On `main` the first minute tick took 41 s and the second 75 s, the Worker stopped answering behind them and Rankings' read, and the dev server's proxy answered 500 ("Network connection lost") 2,357 times; the other 445 failures were client timeouts. On PR 1 every request answered 200; its slowest requests fall at 67 to 68 s, behind the minute job, which took 1.7 to 5.9 s a tick under that load, and PR 2 shortens it. The last two runs used a second copy built the same way (2.44 GB), back to back, after one minute tick of each job had written the hourly record: on `main` the minute ticks took 1.6 to 3.8 s, the totals read 722,339 rows a minute (1,416,248 on the fifth) and the collection figures 2,576,779; with PR 2 the ticks took 0.2 to 0.9 s, the totals read 229,537 rows every minute and the collection figures 927,445 (`docs/d1-size-and-cost.md`, "Document totals"). On `main` the slowest requests sit behind the first minute tick (3.8 s); with PR 2, behind the tick that also ran the collection figures (0.86 s). Production's figures come from D1's insights after each deploy (tasks 4.6 and 7.4).

### Repeat of 19 December (Fred L2a and L3a, no paid writes)

Fred chose not to write C8's load into production again: friends' accounts arrive on 20 December and could not be wiped. Two runs replace it, with C8's open loop, 10 pages, one request a second each for 300 s, and a 30 s client limit.

- **Production, real data:** deploy `7f250ca3`, 179,478 real pages and no reading activity, through the preview host with the service token, from Fred's Mac [measured 2026-12-19 23:02Z]. 3,000 requests, 0 not 200. p50 696 ms, p95 1,260 ms, slowest 2.6 s; the times include the network from the Mac. By page, p50: Review 180 ms, Progress 332 ms, Home and Take part about 470 ms, Archive pages 0.7 to 1.0 s, a Document page 1.25 s. Live tail sampled 385 events with no D1 error code.
- **Local, full size:** `main` at `bc9dcc1` plus `keep-collection-totals-incrementally`, `wrangler dev --local` on the 17 December seed (155,374 real pages) plus C8's 33 load files unchanged, 2.45 GB [measured 2026-12-19]. 3,000 requests, 0 not 200. p50 18 ms, p95 39 ms, slowest 433 ms. Minute ticks 43 to 367 ms, 12,093 rows read each. The collection figures read 33,849 rows in 17 ms. The Mac's load average was 5 to 12. GitHub-dependent jobs and the 02:00 export were not timed.

## Restricted-material check

Counts and commit ids only, never the matched text. Accepted hits (P272) apart. Results: *(at A6 and again at D1)*.

A6 on 2026-12-08 [measured: all five repositories with their pull refs and GitHub texts; the digest list holds 98 digests, and neither exports bucket holds a `pool/` object]: PASS, exit 0. Wiki and Discussions are off on all five.

| Repository | Commits | Verdict | New hits | Accepted | Actions runs to delete |
| --- | ---: | --- | --- | ---: | ---: |
| `site` | 1146 | clean except accepted | none | 276 | 550 |
| `archive` | 17 | clean except accepted | none | 12 | 6 |
| `index` | 13 | clean except accepted | none | 8 | 6 |
| `contests` | 59 | clean except accepted | none | 13 | 0 |
| `benchmark` | 1 | clean | none | 0 | 0 |

D1 runs the check again on each repository's heads.

A first run on 2026-12-05, before A6 [measured: the check on mirrors of all five repositories with their pull refs, and their GitHub texts; no digest list yet]:

| Repository | Commits | New hits | Accepted (proposed reading of P272) | Actions runs to delete |
| --- | ---: | --- | ---: | ---: |
| `site` | 868 | a private-list word in 1 commit (`c2044c5`, 2 hits); the personal author address on 1 merge after the list was made (`c5060bc`); a local path in the texts of pull requests 41, 84 and 121 | 216 (local path 23, user name 22, the path's folder name 22, author address 149) | 415 |
| `archive` | 10 | the personal author address on 6 commits | 0 | 3 |
| `index` | 5 | the personal author address on 3 commits | 0 | 2 |
| `contests` | 30 | a local path and the user name in 1 commit (`c1da038`); the personal author address on 6 commits; the personal address in the text of 1 merge (`e233829`) | 0 | 0 |
| `benchmark` | 1 | none | 0 | 0 |

Each new hit goes to Fred (D-6).

Stated limitation: binary blobs, blobs over 5 MiB and held material that was transformed (re-encoded, cropped, quoted in part) are found only by exact digest. The first run above read neither file paths nor tag objects, nor commit comments, releases, wiki or Discussions; the check covers them from A6 on. Release assets are checked by the digest of their bytes only. An enabled wiki or Discussions cannot be read or accepted: the verdict stays incomplete until it is turned off.

## Deferred steps

*(Each step Fred defers, with its row, at the cutoff.)*

For the soft launch, deferred by Fred by name on 2026-12-08 [read: P407]:

- **A3** Blue Book's full originals check, with a condition: each opened batch needs `originals check: PARTIAL` with zero fail lines, and the full check stays required before any original is deleted. On 2026-12-12 the PARTIAL pass with zero fail lines is recorded for batch 1 only. The full check run on 2026-12-12 failed with 63 lines (62 unlisted pages in 3 files and 1 missing small copy); no original is deleted until they are settled.
- **A4** Contests (`add-contest-rounds`, `add-radio-pulses-kit`).
- **A5** The rest of giving (`add-support-and-giving`): the NIGHT address, the Patreon page published at the switch, the accountant, the company tax form and the $10 test payout.
- **A7** The outsider record, deferred earlier (Fred's answer 509a) and restated in P407.
- **B7** The analytics privacy pass (`widen-measured-pages` task 5.6), owed before real measurement IDs at the switch.

Decided by Fred on 2026-12-21, for a public switch on Wednesday 2026-12-23:

- **A2** passed: Fred read the whole Terms (version 2, PR 168) and approved them; `draftMarks` finds no `[…]`.
- **C5, C6 and C9** deferred: no dress run, and no restore to follow it on production (the C9 of 16 December, after the load test, is under Load test). Production then held no person's work and no points, only cutting (25,176 `work` events) and 20 first readings by project agents on 2026-12-18 between 15:18 and 15:27 UTC, which stay in the launch state. Friends work on production before the switch instead (S2, S3), and a defect is fixed forward. The reference time for any disaster restore is 2026-12-21T17:34Z: D1 Time Travel reaches any minute of the last 30 days without a bookmark.
- **Publication paused** at 2026-12-21T17:34Z (`PUBLICATION_PAUSED` set in production; the runbook assumed it from S1). D5 lifts it.

## Public switch (D and E), 23 December 2026

The public launch happened on 23 December 2026 at 13:43 BRT (16:43 UTC). The visitor check passed 33 of 33.

| Step | Result |
| --- | --- |
| **D1** Restricted check | Clean on all six repositories at the heads that were opened; they became public between 16:40 and 16:41 UTC, each with its rules for `main` |
| **D3** Switch | stillalone.org public at 16:43 UTC: pull request 281 merged (`ede31f3b`), production version `232918e5` |
| **D4** Checks | Visitor check 33/33 at 16:44, 16:48 and 16:54 UTC; the signed-in pages opened as before; checked in full at 17:10 UTC |
| **B7** Measurement | GA4 and Clarity received visits on the day. On 24 December, at 01:30 UTC, `/status` was loaded from Germany, France, the United Kingdom, Switzerland, the United States and Brazil: the four European answers carried the consent notice and no measurement script; the other two carried the script and no notice. No page loads Cloudflare's own analytics |
| **D5** Publication | `PUBLICATION_PAUSED` deleted at 17:53 UTC. The preview host is still up |
| **E1** First automatic merge | `archive` pull request 13, `us-bluebook/28921348/d009`, the first published document |

Still owed: mobile Lighthouse on `/roadmap` and `/sign-in` with the consent notice showing (task 5.6 of `widen-measured-pages`), E2 for the night that covers the first published document, E3 (an agent of another family rebuilds it from the public repositories alone), and the end of the preview host.
