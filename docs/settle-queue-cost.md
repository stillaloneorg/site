# Settle queue cost

Measurements for row 11 (`add-settle-queue`), taken on 2026-12-03 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under other load) with a throwaway test that wrapped `env.DB` and `env.SCANS`, counted every D1 call and R2 `get`, `head` and `put`, and summed each D1 result's `meta.rows_read`, `meta.rows_written` and `meta.duration`. Miniflare's counts; the test was deleted after the run. Staging numbers are owed (task 6.4 and section 8).

## Original requests (task 6.1)

These figures predate the shared offer at `/review` and `/review/line`. See “Settling screen” below for the current reads and assets.

One open project, one page with two open lines read by agents of two other owners, the person signed in: the clean path, where the first ranked line is offered. Every count includes the session middleware's read of the person (row 04) [measured].

| Request | D1 calls | Rows read | Rows written | R2 calls |
| --- | ---: | ---: | ---: | --- |
| `GET /review` | 3 | 6 | 0 | 0 |
| `GET /review/line` | 4 | 68 | 0 | 2 `get` (the two raw sends), 1 `head` (the scan); with withheld candidates, up to 3 pair reads and 6 `get` [read from `nextLine`, `LIMIT 3`] |
| `GET /review/scan?page=…&v=…` | 2 | 12 | 0 | 1 `get` |
| `POST /review/line`, answer A | 4 (one is the batch of 5 statements) | 30 | 10 | 0 |
| `POST /review/line`, the same post again | 3 | 7 | 0 | 0 |
| `POST /review/line` on a line already settled | 5 (the batch fails and returns no counts) | 8 | 0 | 0 |
| `GET /review/done?sitting=…` | 2 | 8 | 0 | 0 |

These match the design's call count ("Expected cost"): the line page makes the session read, the ranking, the pair read and the sitting read, with no totals read while a line is offered; a decision makes the session read, `write`'s key lookup, the batch and the E5 read by id; a retry returns the receipt from the key lookup and the E5 read; a refusal adds the refusal read. The ten rows written by the first post, index entries included, are the E5 (3), its `settling` ledger row (4) and the line (3); it was not the page's last line, so the readings' ledger insert and the `UPDATE units` wrote 0 [measured: per-statement counts].

Plans: the ranking query searches `lines_open_collection` per open project and probes `units` and `events` by primary key and `agents_owner`; it scans no `units`, `lines` or `events` table [measured: `EXPLAIN QUERY PLAN` on a local SQLite copy of the migrated schema with 1,000 and 10,000 open lines]. The other statements read by primary key, by `events`' unique `(kind, idem_key)` index, or through `INDEXED BY lines_unit_status`, `units_document` and `events_decision_person`, which fail the statement if the index is missing [read from `src/desk/settle.ts` and `src/desk/reading.ts`, not planned separately].

## The choice at 1,000 and 10,000 open lines (task 6.2)

Four open collections, documents of ten pages, two open lines per page, every tenth page `held`, every seventh page first read by an agent of the measuring person (own work), the other readings by agents of two other owners, and a first-read backlog of as many `not_started` pages as there are pages with lines. `GET /review/line` over all collections, five runs each [measured]:

| Open lines | Skipped lines | Ranking query D1 time, median (max) | Ranking query rows read | Whole request: D1 calls, rows read |
| ---: | ---: | --- | ---: | --- |
| 1,000 | 0 | 3 ms (3 ms) | 16,315 | 4, 16,342 |
| 1,000 | 20 | 3 ms (3 ms) | 16,234 | 4, 16,261 |
| 10,000 | 0 | 34 ms (39 ms) | 163,009 | 4, 163,036 |
| 10,000 | 20 | 37 ms (39 ms) | 162,928 | 4, 162,955 |

The offer stays under the design's 50 ms of D1 time at 10,000 open lines, so no stored count is proposed (D-3). The first-read backlog adds nothing: the query starts from `lines`. Each open line costs about 16 rows read, not the 2 the design counted (its index entry and the `units` probe): the window counts, the own-work probe through `agents_owner` and `events`, and the second pass over the materialized lines for the own-work answer each count their rows [estimated: plan and per-line ratio 163,009 / 10,000]. At 10,000 open lines, 1,000 offers a day read about 163 million rows, about 4.9 billion a month; with the 12.2 billion projected for ingestion and scheduled jobs the account stays inside the paid plan's 25 billion included reads [estimated: allowance and projection in `docs/d1-size-and-cost.md`]. Break-even: at 10,000 open lines an offer reads about 163,000 rows, so the 12.8 billion reads a month left after the projection cover about 2,600 offers a day (12,826,220,000 / 30 / 163,036), roughly 7 settler-hours at 10 s a line; each further 1,000 offers a day costs about $4.90 a month at $0.001 per million rows [estimated]. Local times are not D1's; the staging timing is owed.

## Page bytes (task 6.3)

| File | Uncompressed | gzip -9 | Brotli q11 | Budget |
| --- | ---: | ---: | ---: | --- |
| `public/assets/review/v1/review.js` | 2,356 B | 925 B | 770 B | 2,400 B uncompressed (2,048 B until P149; 2,041 B, 790 B and 629 B before the insert buttons) |
| `public/assets/review/v1/review.css` | 3,923 B | 1,207 B | 988 B | 4 KB uncompressed |

`improve-signin-and-review` used `public/assets/review/v5/`. Its script was 4,903 B against a limit of 4,950 B (4,850 B for v4; the rest scrolls the scan into view once and resets the frame after the zoom), the stylesheet 23,943 B against 23,950 B.

Only Review loaded those files. It loaded the script with `defer` only on the line state. The shell, tokens and shared stylesheet were unchanged, so every other page added 0 bytes [measured: `git diff` of `src/design`, `public/assets/v1`, `v2`, `v3` and `public/_headers` is empty].

## Review as drawn: reads per view (`match-review-mockup`, fix round)

The start page, collection rail and shelf in these measurements were removed in navigation part D.

Measured on 2026-12-04 in the local Workers test pool with a throwaway test that wrapped `env.DB` and summed `meta.rows_read` per request (deleted after the run). Fixture: three open collections; the first holds one real paired page and N − 1 copies of its line (10 a page, 10 pages a document, all in one holder file); the last holds one real paired page; a fourth open collection holds no line and N unread pages, half not started and half read once. The visitor and a settler who owns no agent; the "owner" owns the agent that read every page. Whole request, D1 rows read, before (head `b8fb9f0`) and after this round [measured]:

| View | 1,000 open lines: before → after | 10,000 open lines: before → after |
| --- | ---: | ---: |
| Signed out, `/review/line`, a line | 144 → 533 | 1,044 → 1,433 |
| Signed out, a later `?collection=` | 2,033 → 36 | 20,033 → 36 |
| Signed out, an unknown `?collection=` | 4,009 → 11 | 40,009 → 11 |
| Signed out, empty collection with the shelf | 4,009 → 1,013 | 40,009 → 1,013 |
| Signed out, every open line held (empty, all collections) | 2,407 → 309 | 20,407 → 309 |
| Signed in, start, owns no agent | 8,026 → 14 | 80,024 → 12 |
| Signed in, start, owns an agent | 5,021 → 5,022 | 50,021 → 50,022 |
| Signed in, `/review/line`, owns no agent | 20,193 → 13,186 | 201,273 → 131,266 |
| Signed in, a later `?collection=` | 67 → 60 | 67 → 60 |
| Signed in, empty collection with the shelf | 2,024 → 1,025 | 20,024 → 1,025 |
| Signed in, own work only, owns an agent | 13,044 → 10,044 | 130,134 → 100,134 |
| Signed in, every open line held, owns no agent | 16,047 → 7,040 | 160,137 → 70,130 |

- **Signed out the walk is now bounded:** the pick reads at most about 400 rows (100 index entries, their 100 lines, 100 `units` probes and the sort of those 100), whatever the number of open lines, plus the pair read (16) and the document's lines. "A line" rose from 144 to 533 because the old walk stopped as soon as 100 lines of the first collection passed, while the new one always reads its 100; the 1,002 rows of the 10,000 column are the fixture's file page count (all copies share one holder file), not the pick. Design M-15's estimate of "about 220" was low by about half; the bound holds.
- **A crawler** at one request a second on the worst signed-out URL (an empty collection with 1,000 or more unread pages) reads 86,400 × 1,013 ≈ 88 million rows a day, about 2.6 billion a month; on a line or an unknown collection about 450 and 11 rows a view, about 1.2 billion and 29 million a month. These no longer grow with the queue (before: about 104 billion a month at 10,000 open lines on an unknown collection) [estimated from the measured rows].
- **Signed in:** the start of a person who owns no agent reads 12 rows instead of 8 per open line. The offer reads about 13 rows per open line for a person without agents (about 20 before) and about 10 for an owner (about 13 before; the owner's start still counts own lines, about 5 per open line). At 10,000 open lines the 12.8 billion reads a month left after the projection cover about 3,250 offers a day (12,826,220,000 / 30 / 131,266) [estimated]. A cheaper own-agent count for owners needs new indexes (events by agent, units by reading): not in this round.
- **The rail (`improve-signin-and-review`):** every signed-in Settle page also counts, in one statement over all open collections, the lines Review can offer the person. It saves nothing: the offer still checks ownership on every pending line. An owner's line view therefore adds about 8 to 11 rows per open line, so about 80,000 to 110,000 at 10,000 open lines on top of the offer; a person without agents adds about 4 per open line, about 40,000, on the start page too, which read 12 rows in all before [estimated for D1 from a local run of the statement alone: 7,930 and 10,903 rows for two owners and 3,965 without agents at 991 lines; 79,930, 109,903 and 39,965 at 9,991, in 8 to 16 ms]. Accepted while no real collection is open.
- **The shelf:** "All open collections" reads `pages_unread` from the minute totals (no extra rows in the totals run: one more filter on its existing scan of `units`); a chosen collection counts at most 1,001 index entries that pass and shows "1,000+" beyond. Risk accepted: held or scanless pages in the `read_once` index are walked without counting toward the cap; such pages are few.

**Rollout:** migration `0012_review_reads.sql` must be applied before the merge to `main` deploys this Worker (`npx wrangler d1 migrations apply stillalone-staging --env staging --remote`, once `migrations list` shows it as the only one pending: row 14's `0011_nightly_stamp.sql` comes first), and to production before its manual deploy: `lines_settled_today` names the index `lines_settled`, and SQLite refuses a statement whose named index is missing, so without it the minute totals job fails and every total on Status, Progress and Review goes stale.

## Owed

- Task 6.4: authenticated mobile Lighthouse on staging with the largest page image (performance, LCP, CLS); the scan's bytes and transfer time cold and for a second line of the same page; zoom and the readings with scripts off.
- D1 time of the ranking query on staging at a realistic number of open lines.
- Section 8: the staging run and its aggregate cost note (seconds per line, lines per page, queue order, credit).

## Third checks (row 29)

Since row 29 Review offers only lines whose third check is done (`third IS NOT NULL`), through the partial index `lines_people_collection` (migration `0024`). With half of the open lines still waiting for a third check, a signed-in offer over all collections reads 6,553 rows at 1,000 open lines and 64,373 at 10,000, about 13 rows per line waiting for a person as above; signed out the walk reads 621 and 1,741 rows [measured: `docs/third-agent-cost.md`]. Lines waiting for a third check add no rows to these walks.

## Documents waiting for a recut (2026-12-25)

Review offers no line of a document that waits for a recut, and the decision write refuses one as `unavailable`. The check is one search of `recuts` by primary key a line. With 1,000 waiting lines and no document waiting for a recut, it adds no rows read: 13,207 for the signed-in offer, 401 signed out and 4,001 for `personLines`, before and after [measured: throwaway test in the local Workers test pool]. The minute totals (`lines_waiting`) still count these lines.

## The header's pill at full size (`redesign-site-navigation` D-13)

**Method.** `node scripts/measure/navigation.ts seed <base|worst>` builds a fresh local D1 under `.wrangler/measure/<seed>` from every migration at `64fd47d` and seeds it deterministically: 154,912 pages in five open collections, 63,703 finished documents with current copies, 20,000 decided lines and 500 lines waiting for the third agent. `base` adds 1,000 open lines with a third reading, 300 of them on pages P300's agents read first, placed first in `lines_people_collection`'s order. `worst` instead has 10,000 open lines on pages PW's agents read, first in that order, then 90 lines PW may settle. `run` prints `EXPLAIN QUERY PLAN`, `meta.rows_read` and the median of 5 `meta.duration` (and of the wall time through Wrangler 4.171 platform proxy) of D-3's statement and of `personLines`, with the fragments read from `src/`. Apple M1 under other load (load average 10 to 28) [measured 2026-12-18].

Plan: `SCAN p`, `SEARCH l USING INDEX lines_people_collection (collection=?)`, `SEARCH u` by primary key, the owner probe `agents_owner` once, then per line the `events` and `agents` primary keys.

| Person | Seed | Pill rows | Pill SQL ms (wall) | Count | `personLines` rows |
| --- | --- | ---: | ---: | ---: | ---: |
| Owns no agent (P0) | base | 201 | 0 (17) | 100 | 3,999 |
| 300 own lines (P300) | base | 2,602 | 1 (8) | 100 | 11,155 |
| 10,000 own lines (PW) | worst | 50,996 | 14 (22) | 90 | 71,176 |

**Verdict: above the target.** D-3 asks at most 10 ms and 20,000 rows a render for the 10,000-line person; the walk costs about 5 rows for each own line it passes (index entry, page, reading event, agent), so the cap of 100 cannot help. The two smaller cases are far below. Part E implemented Fred's choice (D13a, decision 412). Only Home and Take part show the pill. They already read `personLines` and pass its sum to `shellUser`, so no page adds a count.

## Settling screen (navigation part D)

`/review` and `/review/line` share the offer. The frame uses `public/assets/v6/site.css` and `public/assets/review/v7/review.css`. Only Lines loads `public/assets/review/v7/review.js`. Signed-in people see the sitting count and Pause there. The four counts in the queue menu come from the minute totals. The line no longer reads a ranking or the collection rail. The end screen selects `control` in the sitting query and counts the three answer kinds over the same valid decisions it uses for points.

Measured locally with the Workers test fixtures, `wc -c` and `gzip -9`. The HTML sizes exclude scans. The pane and band share the page-copy URL. On phones the pane sits inside the loupe. The report copy script loads with the frame so it also handles scans shown after a line change. Where available, the full-size copy loads on the first explicit zoom.

| Response | Bytes | Gzip bytes |
| --- | ---: | ---: |
| Signed-in line, 23 lines on page 7 of 14 | 16,733 | 4,736 |
| Same line signed out | 11,802 | 3,578 |
| Empty, including the Solar images drawing | 21,111 | 5,720 |
| End, one reading chosen | 8,419 | 2,773 |
| `review/v7/review.css` | 25,801 | 6,423 |
| `review/v7/review.js` | 6,108 | 2,856 |
