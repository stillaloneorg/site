## 1. Board source (tests first)

- [x] 1.1 Tests (`test/rankings.test.ts`, Vitest in the Workers pool; awards written through the real writers where they exist, `recordReading` (which settles pages) and `decideLine`, and `setHold`; plain inserts only where no writer exists yet, labelled as such: ledger rows of unopened kinds, `teams` rows and `people.team`/`team_next` for the team switch) [12 tests, red 12 of 12 "not built" before 1.2 (385ae00)]:
  - "Only agreement or final settlement pays readers, once": the board shows one credited reading per reader and page after settlement, none before.
  - "A paid project settler counts in volunteers and in no rank or team sum": in `volunteers` from `publishTotals`, on no board, team sum, leader, finder result or "You"; a `people.project` change shows within the kept rows' 60 seconds.
  - "A late settlement, switch, hold and release keep the credited month and team": a November award settled on team A; a reading sent at 23:59 UTC on 30 November (absent from This month on 30 November) and settled at 00:01 UTC on 1 December after a switch to team B (in December, team B); All time on 1 December keeps team A's November points; hold and release through `setHold`.
  - "Overall reconciles with its parts for every filter": the D-4 example (Denmark 20, all collections 25, Side track 5) for a person and a team; both views, both periods.
  - "Boundary ties, handles below the list and You use the same ranks": ties at first place and at the last place shown; a tie group larger than the 50-row cap; the finder below the list; "You" for the same person; "N points to the next place" (Question 6 default).
  - "Deletion removes identity and keeps team points": deleting the leader with rows already kept promotes the next person once the kept rows expire (at most 60 s, `at` moved forward); the old handle is gone then; the finder says "No volunteer with that handle" at once; the team total is unchanged.
  - The finder: `@Handle` and surrounding spaces normalised; a volunteer with no ledger rows; a project handle; an unknown handle; a malformed handle; a failed identity read. "You" with no place and with a failed `people` read.
  - Opened kinds passed to the builder: at launch Overall excludes unopened kinds; with every kind opened, the D-4 example holds.
  - The lookup: `placed`, `no_place`, `unknown` and `unavailable`, half-open season bounds.
  - Units: credited readings, lines, and units per opened kind kept apart on mixed boards; the lookup returns season bounds, observation time and the scope's URL.
- [x] 1.2 `src/rankings/board.ts`: the grouped read (D-3), the build of every board, leaders, Overall parts, finder and "You" from it, with the request time `at` as an argument and a way for tests to clear the kept rows, the grouped rows kept in isolate memory for 60 seconds in one entry keyed by month that serves both periods (a failed read not kept), and `placing()` for rows 20 to 22 (D-9). [12 tests red against stubs (commit 385ae00), then 12 of 12 green, `vitest run test/rankings.test.ts`, 3.3 s, typecheck clean; one kept entry keyed by month serves both periods (D-3)]

## 2. Page

- [x] 2.1 Tests [7 HTTP tests in `test/rankings.test.ts`, red 7 of 7 with 404 before the route (921da1f), green after 2.2 to 2.5]:
  - "Empty, unopened, failed and as-of have distinct output", by field: empty ledger (no leader or Overall parts; rates, season and time shown), an unopened board, an open board with nothing in the choice, a failed grouped read with no kept rows (gap, no zero) followed by recovery on the next request.
  - Collections: an admitted collection with no awards and a paused one are selectable; a failed `projects` read never widens a well-formed chosen collection; a malformed id falls back to all collections and is never printed unescaped.
  - Teams view with no team awards reads "No team has accepted work yet. Teams open with the team pages."; tied leaders read "@first and N more tied".
  - "Filters work without script and sessions never share personal results": every control is a link or GET form; unknown values fall back to the defaults; "You" only in People view and only for the signed-in volunteer; `private, no-store` signed in, `private, no-cache` for a visitor.
  - "Launch shows no sample data": with an empty ledger, no handle, leader or Overall parts.
  - Escaped handles; no email, internal id or accuracy in the HTML; no page script; same-origin resources only; the existing design checks cover invariants 8, 10 and 11 for the new stylesheet.
- [x] 2.2 `src/rankings/page.tsx` in `Shell` with `current="Rankings"` (D-1, D-4, D-5, D-7, D-8, D-10). [19 of 19 rankings tests green, 2.0 s]
- [x] 2.3 `public/assets/rankings/v1/rankings.css` from tokens, kind colours with `color-mix()` (D-11); record its bytes. [6,140 bytes raw, 1,640 gzipped; no colour literal (design tests pass)]
- [x] 2.4 `src/index.tsx`: one `// row 19` block registering `GET /rankings`. [one block after `// end row 26`]
- [x] 2.5 `scripts/gallery-screenshots.sh`: one `/rankings` capture. [one line after `/about`; not run here (needs the dev server)]

## 3. Checks before the pull request

- [x] 3.1 Locally, on a local D1, never on the shared staging database: `EXPLAIN QUERY PLAN`, rows read, duration and result bytes for the grouped read (This month, All time) on synthetic ledgers of 100,000 and 1,000,000 award rows (chosen test sizes), plus the finder's `people` scan and a below-list lookup; project them to 2.14 million rows and compare with the minute job's projected reads at the same size (`docs/d1-size-and-cost.md`), for Question 3. "All time stays bounded at projected load" is this task's gate, decided by Fred, not a test of this change. [measured on a local D1 file (sqlite3 3.54 `.scanstats`, `wrangler d1 execute --local`): plan `SCAN g USING INDEX ledger_person_status`, `SEARCH p`, `SEARCH t`, `USE TEMP B-TREE FOR GROUP BY`; 100,000 rows: 100K ledger + 98K people + 98K teams rows visited, 118 to 134 ms; 1,000,000 rows: 1.00M + 980K + 980K, 1,308 to 1,328 ms; result 11,050 grouped rows (1,250 this month), 1.74 to 1.76 MB as JSON for this fixture; the size follows the five grouping keys (person, team at acceptance, work kind, collection and the current-month flag), not the ledger size; finder `SCAN people` 5,000 rows, under 1 ms; lookup by id 1 row; projected to 2.14 million rows: about 6.3 million rows visited and about 2.8 s per read [estimated: linear], against the minute job's projected 276,000 rows per run (about 11.9 billion a month) (`docs/d1-size-and-cost.md`); Fred's budget and latency limit still owed]
- [ ] 3.2 Local throttled mobile Lighthouse for `/rankings`; HTML and CSS bytes raw and gzipped; 0 bytes of page script. [bytes measured, empty ledger: HTML 8,976 raw, 2,685 gzipped; CSS 6,140 raw, 1,640 gzipped; 0 bytes of page script (the shell's one inline script only). Lighthouse owed: not run in this build]
- [x] 3.3 `npm run typecheck`, `npm test` (with the points-ledger, shared-totals, design and site tests), `openspec validate add-rankings --strict`; signed-off commits. [typecheck clean; `npm test` 256 of 256 in 19 files (12.3 s), points-ledger, shared-totals, design and site tests included; `openspec validate add-rankings --strict` valid; every commit signed off]

## 4. Staging run (owed, behind Access)

- [ ] 4.1 Clean boards; then small, labelled fixtures and the row 15 slice: a paid project decision traced off the boards, a held and released award, ties, the finder, a midnight rollover, a failed read. Both themes at 1440, 1024 and 390 px; first-screen density (D-1); phone overflow; keyboard; no JavaScript; reduced motion. Captures kept outside Git.
- [ ] 4.2 Query plans, D1 rows read, duration and result age against the row 03 load; Lighthouse score, LCP, CLS, cold requests and bytes. Field INP owed until there is traffic. Missed budgets reported to Fred.

## 5. Knowledge layer

- [x] 5.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Rankings page and board source; "State"), `docs/decisions.md` (the board source, its cost and Fred's answers, and Question 3's measured ledger size as an open launch condition, checked in row 34's launch rehearsal). [four "Where things live" rows and one "State" sentence in `README.md`, `CLAUDE.md`, `AGENTS.md`; decisions 122 to 131 in `docs/decisions.md`, row 131 the open Question 3 launch condition with the task 3.1 numbers]

Not in this change, from the prompt's test list, because the midnight snapshot is deferred (Question 8): "Yesterday's rank survives a later hold", "missing midnight" output and "An interrupted refresh and retry preserve a complete result" (there is no refresh job; a failed computation is a failed read and is not cached).

## 6. Build review fixes (review of pull request 56, `revg-add-rankings`)

- [x] 6.1 Row 2: base merged (`main` with row 09); this change's decisions renumbered 80–89 → 122–131 (96–121 reserved for other changes); one State sentence in `CLAUDE.md` and `AGENTS.md`; D-5's ledger sentence corrected now that row 09 credits readings; nit 15 wordings (two GET forms; one kept entry keyed by month). [merge 4239ee5]
- [x] 6.2 Row 1: fixtures fitted to row 09's `recordReading` (second readers of another family, `items`, line ids `<attempt>:N`). [16 red → 320/320 on the merged tree, typecheck clean]
- [x] 6.3 Row 3: `placing()` takes the page's `kept`; a failed page read gives "unavailable" without a second grouped read. [new test with the first grouped read failing once; mutation "page omits `kept`" red]
- [x] 6.4 Rows 4–8: the lookup matches the page over HTTP; a non-open collection and a malformed id with a failed `projects` read fall back; "points to the next place", "more tied" and You's failed read asserted; `kinds` under a collection; team names and titles escaped. [mutations red: place + 1, `some` → true, pattern check removed, toNext removed, more-tied removed, You's failed branch, `kindCounts` dropped, raw name cell]
- [x] 6.5 Easter-egg rename (P109–P112): `.rk-season` → `.tic-tac`; stylesheet 6,140 bytes raw, 1,640 gzipped. [`git grep -n -w rk-season -- src test public` empty]
- [x] 6.6 Nits 10–14, 16 and 17 in code, tests or design wording (14: the design now names the request time; 17: the page tests fake only `Date`, fixed mid-month, plus a Teams tied leader). [mutations red: side-track note unconditional, chip after controls, blank find searched] Row 9 (task 3.2 Lighthouse) stays owed before the merge into the base or at the staging run.
- [x] 6.7 Second review (`revf-add-rankings`) rows 1, 2, 3, 4 and 7: the chip is found by its text, not its class; the exact season label is asserted under the pinned clock; `placing()` takes its as-of time from the passed `kept`; the full People "more tied" line is asserted. [mutation `month + 1` → `month` in `seasonLabel` red; `git grep -n tic-tac -- test` empty; final count `npm test` 324 of 324 in 20 files, typecheck clean]
