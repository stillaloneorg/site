## Context

Row 03 writes awards to `ledger` (R6): `person`, `team` (the effective team at acceptance), `work`, `collection`, `unit`, `points`, `month` (UTC `YYYY-MM`), `at`, `status` (`counted`, `held`, `released`), unique on `(source, work, unit)`, indexed by `(person, status)`. `settlePage` in `src/desk/reading.ts` pays readings when a page settles and skips project readers; `decideLine` pays a settler, including a project account. `setHold` in `src/desk/holds.ts` moves awards between `counted`, `held` and `released` by source, keeping month and team. `src/desk/accept.ts` holds the only rate table (`pointsPerUnit`). `people.project` marks project accounts; `deleteAccount` clears a person's identity and keeps their awards. `teams` holds an id and a name. The registry mirror `projects` holds collections with `kind` and `state`. `publishTotals` counts as `volunteers` everyone with a counted or released award, project accounts included. The shell links "Rankings" to `/rankings`, which answers the 404 page.

Not built yet: second readings (09), hidden tests and holds as Fred places them (10, rewritten by P92), Review (11), translation (12), disputes (18), teams (20), badges and profiles (21), the checking engine (30).

Sources: `13-design/round2/rankings.html` (approved, decision 166; Fred's round-2 note: a smaller first screen so the tables show), `13-design/round2/spec-round3.md`, the season decision and decisions 58, 99, 102, 103, 152, 176, 177, 193, 199 and 224 in `08-brainstorm/decisions-2026-11-28.md`, P21, P80, P91, P92 in `14-panel/decisoes.md`, `12-plan/walkthrough/results.md` (R024, R054 to R058, R061), `12-plan/data-inventory/` (R6, F-27, RANK rows of `figures.md`), `docs/d1-size-and-cost.md`. The prompt is `12-plan/19-prompt-add-rankings.md`.

## Goals / Non-Goals

**Goals:** boards that are true with an empty ledger and stay true as rows 09 to 30 add work; one source for every number on the page; project accounts never ranked; no migration, job or ledger writer; no page script.

**Non-Goals:** new scoring or payment rules, badge thresholds, team pages, profiles, contest standings, a Previous months view, a daily snapshot (Open Question 8), a public API.

## Decisions

### D-1. Route and page

`GET /rankings` is registered in a `// row 19` block of `src/index.tsx`, rendered by `src/rankings/page.tsx` in `Shell` with `current="Rankings"`, the cookie theme and the session user, as `benchmarkPage` does. Query parameters, all optional and checked against fixed lists: `view` (`people` or `teams`), `period` (`month` or `all`), `collection` (an id from D-4); anything else falls back to the default (people, this month, all collections). Controls are links and one GET form; boards are labelled tables; on phones each kind board is a native `<details>` under Overall. No page script.

First screen (Fred's round-2 note): one short intro line, the season chip ("December 2026 · day 2 of 31 · closes 00:00 UTC", computed in UTC from the request time), the controls and the leaders strip, so that at 1440 × 900 the boards start within 380 px of the top with at least six rows of each visible where data exists [measured: `13-design/round2/spec-round3.md`, rankings]; checked in the staging captures.

### D-2. The season

A season is the calendar month in UTC, from its first instant up to, not including, the first instant of the next. An award belongs to its `ledger.month`, which the writer sets from the time of acceptance: a reading sent before midnight and settled after it counts in the month it settled (decision 224); a hold and its release keep the original month (`setHold` changes status only). This month = `month` equal to the current UTC month; All time = every month. Nothing else is stored for seasons. Cutoff: the month is taken from the request time and is part of the cache key, so a This month result computed before 00:00 UTC is never served after it; a computation that runs across midnight is labelled with the month it was keyed under and its "as of" time.

### D-3. One grouped read, one result

```sql
SELECT g.person, g.team, g.work, g.collection, sum(g.points) AS points, count(*) AS units
FROM ledger g JOIN people p ON p.id = g.person
WHERE g.status IN ('counted', 'released') AND p.project = 0
  AND (?1 IS NULL OR g.month = ?1)
GROUP BY g.person, g.team, g.work, g.collection
```

`?1` is the current month for This month, null for All time. `src/rankings/board.ts` builds from these rows, in code: each board (D-5) for people and for teams, for all collections and for each collection; the leaders strip; each Overall row's share by kind; the finder; "You"; and the lookups of D-9. People boards drop rows whose person has `deleted_at` set (Open Question 7); team boards keep them (credit stays with the team) and drop rows with no team (unassigned awards stay personal). Handles are read from `people` for the rows shown, by primary key.

The result for each period is kept in the Workers cache (`caches.default`) for 60 seconds under a key that names the period and, for This month, the month (D-2) [decision: F-27 caches boards for one minute, `12-plan/data-inventory/freshness.md`], with its computation time, shown as "as of HH:MM UTC". The collection and view filters are applied in code to the cached result, so they cost no extra read.

Held awards are not counted. A project account's awards never enter a board or a team sum; that account still counts in `volunteers` (`publishTotals` is not changed). `units` is the number of ledger rows: credited readings for reading (one per reader and page, not distinct pages), lines for settling; mixed kinds (Translating, Side track, Overall) show points only, never points divided by a rate.

Rejected for now: publishing placings into a table on the minute tick (the same scan every minute whether or not anyone looks, plus a migration, a job key, an export and a restore test); running totals kept by the award writers (edits row 03's writers). D-6 and Open Question 3 give the numbers.

### D-4. Collections

The collection choice lists `projects` with `kind = 'collection'` and `state` `open` or `paused`, in id order, by title from its registry data; a paused collection stays so past credit is findable (R024: every admitted collection, even with no awards). A collection filters Reading, Settling and Translating and the Overall parts from those kinds; Side track ignores the collection and says so ("Side track counts every project"); disputes in a filtered Overall follow Open Question 4.

### D-5. Boards and opened work

| Board | Work kinds | Places | Unit shown |
| --- | --- | --- | --- |
| Overall | all kinds below plus `dispute_review`, `dispute_accepted` | 20 | points |
| Reading | `reading` | 10 | credited readings |
| Settling | `settling` | 10 | lines |
| Translating | `translation`, `arbitration`, `bilingual_passage` | 10 | points |
| Side track | `check`, `science_decision` | 10 | points |

[Places: the mockup's BOARDS list, `13-design/round2/rankings.html`.] `contest` is not ranked (contests have their own standings). A board is "open" when at least one of its kinds has a producer in the code; the page keeps that list as one constant. Open now: `reading` and `settling`, whose writers are in `src/desk/reading.ts` (`settlePage`, `decideLine`), so Reading, Settling and Overall read "Nothing accepted here yet" until rows 09 and 11 bring the work. Not open: the translation kinds (row 12), the side-track kinds (row 30) and the dispute kinds (row 18); each of those rows adds its kinds to the constant in its own change. A rate in `accept.ts` alone does not open a board. Overall's parts add up to Overall for every filter, because both come from the same rows.

"How points work" lists, for opened kinds only, the rate from `pointsPerUnit` and the board it counts on; tagging is not shown while closed.

### D-6. Cost

At launch the ledger is empty and grows with accepted work. One computation reads each counted or released ledger row of its period once: no index orders the ledger by month, so This month also reads the whole table. At the archive's projected size the ledger holds about 2.1 million award rows [estimated: 200,000 pages × 2 readings + 1,740,000 settled lines, from `docs/d1-size-and-cost.md`]. One All time computation then reads about 2.1 million rows; one a minute would read about 92 billion rows a month [estimated: 43,200 × 2.1 million], against about 12.2 billion a month for everything the cost document plans [estimated: `docs/d1-size-and-cost.md`, total rows read].

The prompt asks for precomputed placings when direct reads grow with all awards, and they do. But publishing placings on the minute tick reads the same rows every minute whether anyone looks or not, so it does not cure the growth; only an index by month (This month reads one month) or running totals kept by the award writers (row 03's code, outside this row) do. With the cache, reads are bounded by visits: at most one computation per period per minute per Workers location, and none when nobody looks. So this change reads on request, measures on staging (task 6.3), and Open Question 3 brings Fred the numbers and the two real cures before anything is built for scale.

### D-7. Ties and places

Places follow Open Question 1 (default: shared place, the next place skipped, everyone tied at the last place shown; equal rows in handle order for display only). A board never shows padding rows; it shows what exists.

### D-8. People, "You" and the finder

People boards show the public handle as escaped text, unlinked until row 21 serves profiles. No email, internal id or accuracy is shown (decision 176). The finder (`?find=handle`, GET) searches the whole result before truncation (R057): a volunteer with a place gets it on each board ("@handle · Settling 4th · Overall 12th"); an eligible person with nothing accepted in the scope reads "No place in this choice yet"; an unknown, deleted or project handle reads "No volunteer with that handle". A signed-in volunteer gets a pinned "You" row with their place and points on Overall and each open board for the scope; a project account or a signed-out visitor gets none. "To the next place" follows Open Question 6.

A deleted person leaves the people boards and the finder at once (from the next computation, at most 60 seconds), and their team keeps the points; Open Question 7 asks about All time.

### D-9. Lookups for rows 20, 21 and 22

`src/rankings/board.ts` exports `placing(db, cache, { period, view, collection, person | team })`, returning the place, points and units per board, or "no place", with the result's time, from the same cached result. Rows 20 (team page), 21 (profile, badges) and 22 (Dashboard) call it; this row builds none of their pages. Season top ten for badges follows Open Question 2.

### D-10. Empty, unopened, failed

Five outcomes stay apart: an unopened board ("Not open yet"); an open board with nothing in this choice ("Nothing accepted here yet for this choice."); a successful empty ledger (every board empty, no leader, no share, no arrow); a failed read (each board "Not available right now", never zeros; the controls still work); and the time of the result ("as of HH:MM UTC"). The launch opens with every counter at zero (decision 197).

### D-11. Look and budget

`public/assets/rankings/v1/rankings.css`, under 6 KiB raw [estimated: the mockup's board, bar and control rules without its sample-data styles, against row 25's `pages.css` at 7,837 bytes, measured]. The mockup's `--k-read`, `--k-set`, `--k-tr` and `--k-oth` are defined in this file with `var()` and `color-mix()` of tokens in `public/assets/v2/tokens.css`, so colour literals stay in the token sheet (invariant 10). Each Overall row's share by kind is a stacked bar drawn in CSS from widths in the HTML, with the numbers in text. No image, no page script, no third-party request. No egg names in visible text, ARIA, URLs or figures (invariants 8 and 11).

The page is `private, no-cache` for visitors and `private, no-store` when signed in ("You" is personal); the shared part is the cached result, not the HTML.

## Performance budget (P21)

Budget from `14-panel/comum-executoras.md`, Performance: mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95; shell inline script at most 1,024 raw bytes. How Rankings keeps it: server-rendered HTML; 0 bytes of page JavaScript; one stylesheet under 6 KiB [estimated]; fixed table layouts so nothing shifts; same-origin resources only. Database per view: the session lookup when signed in, the cached result (one grouped read per period per minute per Workers location at most), a primary-key read of the shown handles, and one read of `projects` for the collection list. Lighthouse is run locally before the pull request and on staging; field INP is owed until there is traffic.

## Risks / Trade-offs

- **Cost grows with all awards ever made** (D-6). Mitigated by the cache and the staging measurement; Open Question 3.
- **The Workers cache is per location**, so two visitors in different places may see results computed up to a minute apart, each with its own "as of" time.
- **Empty boards at launch.** Accepted: decision 197.
- **A hold moves points off a board** at the next computation; a release puts them back in their original month and team. No history of places is kept (Open Question 8).

## Open Questions

1. **Ties.** (a) Equal points share the place, the next place is skipped (1, 2, 2, 4), and everyone tied at the last place shown is listed; equal rows are shown in handle order for display only. (b) Keep the list at twenty or ten and add "and N more tied" linking to the finder. Proposed: (a), shared leaders included.
2. **Season top ten (the badge).** (a) Everyone tied at the tenth place qualifies, as R058 suggests. (b) Rankings passes places to row 21 and row 21 decides who qualifies. Proposed: (b): badges are row 21's.
3. **Cost of reading the boards from the ledger.** (a) Read on request with the 60-second cache (D-3); measure rows read per computation on staging with a labelled synthetic ledger of 100,000 and 1,000,000 award rows; when the measured monthly reads pass a budget Fred sets, bring back one of the two cures of D-6 (an index by month, or running totals in the award writers) with numbers. (b) Build now a placings table published on the existing minute tick, with its migration, job key, export and restore test. Proposed: (a): (b) costs the same scan every minute, and the real cures change row 03's table or writers.
4. **Disputes in a filtered Overall.** (a) A collection filter includes the dispute points for that collection in Overall, as an Overall-only part. (b) Disputes count only in Overall for all collections. Proposed: (a), following R056.
5. **Teams before row 20.** (a) Keep the Teams choice; until any team exists it reads "No teams yet. Teams open with the team pages." (b) Hide the Teams choice until row 20 opens. Proposed: (a). Row 20 settles closed team names (R050).
6. **"To the next place."** (a) The pinned "You" row on Overall shows "N points to the next place", the gap to the next higher place in the same scope; not shown for first place or a tie. (b) Leave it out. Proposed: (a). The mockup's "lines to the next place" converts mixed work into one unit, so points are used.
7. **Deleted accounts on people boards.** (a) Remove them from This month and All time; those below move up under the tie rule. (b) Remove them from This month; keep their All time place as an unlinked "former volunteer" (decision 177). Proposed: (a). Team credit stays either way.
8. **"Since yesterday" arrows and daily bars (mockup).** Both need a stored snapshot of places at 00:00 UTC each day (F-27); the prompt asked this row to capture it. This proposal departs from the prompt here. (a) Leave both out at launch; nobody has a yesterday on day one. (b) Store a midnight snapshot: a new table written at UTC date rollover on the existing minute tick, with a migration, a job key, an export entry and a restore test. Proposed: (a); revisit with traffic.

## Migration Plan

No migration, binding, job or cron. Deploy with the Worker. Rollback: revert the row; `/rankings` returns the 404 page; the ledger, teams, events and totals are untouched; the asset folder stays.
