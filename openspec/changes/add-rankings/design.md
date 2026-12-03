## Context

Row 03 writes awards to `ledger` (R6): `person`, `team` (the effective team at acceptance), `work`, `collection`, `unit`, `points`, `month` (UTC `YYYY-MM`), `at`, `status` (`counted`, `held`, `released`), unique on `(source, work, unit)`, indexed by `(person, status)`. `settlePage` in `src/desk/reading.ts` pays readings when a page settles and skips project readers; `decideLine` pays a settler, including a project account. `setHold` in `src/desk/holds.ts` sets awards to `held` or `released` by source (never back to `counted`), keeping month and team. `src/desk/accept.ts` holds the only rate table (`pointsPerUnit`). `people.project` marks project accounts; `deleteAccount` clears a person's identity and keeps their awards. `teams` holds an id and a name. The registry mirror `projects` holds collections with `kind` and `state`. `publishTotals` counts as `volunteers` everyone with a counted or released award, project accounts included. The shell links "Rankings" to `/rankings`, which answers the 404 page.

Not built yet: hidden tests and holds as Fred places them (10, rewritten by P92), Review (11), translation (12), disputes (18), teams (20), badges and profiles (21), the checking engine (30).

Sources: `13-design/round2/rankings.html` (approved, decision 166; Fred's round-2 note: a smaller first screen so the tables show), `13-design/round2/spec-round3.md`, the season decision and decisions 58, 99, 102, 103, 152, 176, 177, 193, 199 and 224 in `08-brainstorm/decisions-2026-11-28.md`, P21, P80, P91, P92 in `14-panel/decisoes.md`, `12-plan/walkthrough/results.md` (R024, R054 to R058, R061), `12-plan/data-inventory/` (R6, F-27, RANK rows of `figures.md`), `docs/d1-size-and-cost.md`. The prompt is `12-plan/19-prompt-add-rankings.md`.

## Goals / Non-Goals

**Goals:** boards that are true with an empty ledger and stay true as rows 09 to 30 add work; one source for every number on the page; project accounts never ranked; no migration, job or ledger writer; no page script.

**Non-Goals:** new scoring or payment rules, badge thresholds, team pages, profiles, contest standings, a Previous months view, a daily snapshot (Question 8), daily bars, a public API.

## Decisions

### D-1. Route and page

`GET /rankings` is registered in a `// row 19` block of `src/index.tsx`, rendered by `src/rankings/page.tsx` in `Shell` with `current="Rankings"`, the cookie theme and the session user, as `benchmarkPage` does. Query parameters, all optional and checked against fixed lists: `view` (`people` or `teams`), `period` (`month` or `all`), `collection` (matching `[a-z0-9-]+`, the registry's id pattern, and escaped wherever it is printed); anything else falls back to the default (people, this month, all collections), except that a well-formed collection is kept when the collections read fails (D-4). `find` (People view only) is trimmed, loses one leading `@`, is lowercased and must match `handlePattern` from `src/accounts/handle.ts`. Controls are links and two GET forms; boards are labelled tables; each kind board sits in a `<details open>` under Overall, open at every width (a viewport cannot choose without script), so a phone reader can fold it. No page script.

First screen (Fred's round-2 note): one short intro line, the season chip ("December 2026 · day 2 of 31 · closes 00:00 UTC", computed in UTC from the request time), the controls and the leaders strip (one chip per board, Overall included; shared leaders read "@first and N more tied · P points", or the first team name and "N more tied" in Teams view), so that at 1440 × 900 the boards start within 380 px of the top with at least six rows of each visible where data exists [measured: `13-design/round2/spec-round3.md`, rankings]; checked in the staging captures.

### D-2. The season

A season is the calendar month in UTC, from its first instant up to, not including, the first instant of the next. An award belongs to its `ledger.month`, which the writer sets from the time of acceptance: a reading sent before midnight and settled after it counts in the month it settled (decision 224); a hold and its release keep the original month (`setHold` changes status only). This month = `month` equal to the current UTC month; All time = every month. Nothing else is stored for seasons. Cutoff: the month is taken from the request time and is part of the key of the kept rows (D-3), so a This month result read before 00:00 UTC is never served after it; a computation that runs across midnight is labelled with the month it was keyed under and its observation time, written "as of YYYY-MM-DD HH:MM UTC".

### D-3. One grouped read, one result

```sql
SELECT g.person, p.handle, p.deleted_at IS NOT NULL AS deleted, g.team, t.name AS team_name,
       g.work, g.collection, g.month = ?1 AS this_month, sum(g.points) AS points, count(*) AS units
FROM ledger g JOIN people p ON p.id = g.person LEFT JOIN teams t ON t.id = g.team
WHERE g.status IN ('counted', 'released') AND p.project = 0
GROUP BY g.person, g.team, g.work, g.collection, this_month
```

`?1` is the current UTC month. One read serves both periods: This month uses the rows with `this_month` set, All time all rows, so both share one cutoff and a person's This month never exceeds their All time. The grouped rows are kept in the Worker isolate's memory for at most 60 seconds, keyed by month (D-2) [decision: F-27 refreshes boards each minute, `12-plan/data-inventory/freshness.md`], with the request time at which the read started (the read takes about 1 to 3 seconds at the projected size, so the label and the 60-second window start that much early), shown as "as of YYYY-MM-DD HH:MM UTC". A failed read is not kept. No Cache API is used: it would add a serialised response and a key for rows the isolate can hold, and its behaviour behind Access, where staging runs, is not checked [to confirm in the build if the Cache API is ever proposed]. Each request derives only its own scope (view, period, collection) from the kept rows, before truncation, so places below the shown list, the finder, "You" and the lookup all use the same ranks. The board functions take the request time `at`, as the desk writers do, and the kept rows can be cleared from tests, so the 60-second window, month changes and a failed read followed by recovery can be tested.

How to check a placing: a place is the rank of summed `counted` or `released` points of non-project people (or of `ledger.team`) for the month or for all months, under the tie rule, at the "as of" time; the nightly export already includes `ledger`, so anyone with the export can redo it.

Within a scope: people boards drop rows with `deleted` set (Question 7), before ranking, so the next person moves up at once; team boards keep those rows (credit stays with the team) and drop rows with no team (unassigned awards stay personal). Team names come from the same read (`LEFT JOIN teams`). Rows are ranked by summed points, highest first; a person or team with 0 points in a board's kinds does not place on it. People rows show handle, points and units, with no team label; team rows show team name, points and units, with no member count or member handles.

Held awards are not counted. A project account's awards never enter a board, a team sum, the finder or "You". A change to `people.project` or a deletion shows on the boards when the kept rows expire, at most 60 seconds later; in that window a kept row can still show a deleted person's old handle while the finder and "You" already treat them as gone. This departs from the prompt, which asks that old handles leave cached displays; accepted because both changes are rare, Fred makes the project mark, and the window closes by itself, while a live check of every shown id on every request costs a read per view.

"One source" covers the board figures only: places, points, units and parts on `/rankings` and from the lookup. The shell's header still shows a signed-in person's live points this month (all their work, all collections, a project account's private credit included); beside "You" the page says "Your header points count all your work this month; boards count ranked work in this choice." The published volunteers total (from `readTotals`, counting project accounts) is not shown on Rankings.

Rejected for now: publishing placings into a table on the minute tick (the same scan every minute whether or not anyone looks, plus a migration, a job key, an export and a restore test); running totals kept by the award writers (edits row 03's writers). D-6 and Question 3 give the numbers.

### D-4. Collections and the Overall formula

The collection choice lists `projects` with `kind = 'collection'` and `state` `open` or `paused`, in id order, by title from its registry data; an admitted collection with no awards, and a paused one, stay selectable so past credit is findable (R024). If that read fails, the choice reads "Collections not available right now", and a well-formed collection already in the URL is still applied by id, never widened to all collections.

Formulas, per person or team:
Overall adds only opened kinds (D-5), so it always matches the open boards beside it.

- All collections: Overall = Reading + Settling + Translating + Side track + disputes.
- One collection C: Reading, Settling and Translating count only awards in C; Side track counts every project and says so ("Side track counts every project"), as the mockup does, and is not part of Overall for C; Overall for C = Reading in C + Settling in C + Translating in C + disputes in C (Question 4).

Example, with every kind opened, as a test builds it (Question 4 (a)): 10 Reading points in Denmark, 5 Side track points and 10 dispute points in Denmark give Overall 20 for Denmark, Overall 25 for all collections, and Side track 5 in both. Each Overall row shows its parts, disputes included, and the parts add up to the row.

### D-5. Boards and opened work

| Board | Work kinds | Places | Ranked by | Shown with |
| --- | --- | --- | --- | --- |
| Overall | all kinds below plus `dispute_review`, `dispute_accepted` | 20 | points | points and its parts |
| Reading | `reading` | 10 | points | credited readings |
| Settling | `settling` | 10 | points | lines |
| Translating | `translation`, `arbitration`, `bilingual_passage` | 10 | points | points, and the units of each opened kind |
| Side track | `check`, `science_decision` | 10 | points | points, and the units of each opened kind |

[Places: the mockup's BOARDS list, `13-design/round2/rankings.html`.] `contest` is not ranked (contests have their own standings). A credited reading is one ledger row per reader and page, not a distinct page. Units of each kind follow the accepted-unit definitions of the points-ledger spec; mixed kinds are never added as one unit and points are never divided by a rate.

A board is "open" when at least one of its kinds has a writer in the code; the page keeps that list as one constant, passed to the board builder so tests can open kinds that have no writer yet. Open now: `reading` and `settling`, whose writers are in `src/desk/reading.ts` (`recordReading` and its private `settlePage`, `decideLine`). Since row 09 the live desk takes second readings too, so reading awards reach the ledger when a page settles; settling awards wait until row 11 serves `decideLine`, and the Settling board reads "Nothing accepted here yet for this choice." until then. Not open: the translation kinds (row 12), the side-track kinds (row 30) and the dispute kinds (row 18); each of those rows adds its kinds to the constant in its own change. Until then their rows, if any existed, count nowhere, Overall included. A rate in `accept.ts` alone does not open a board.

"How points work" lists, for opened kinds only, the rate from `pointsPerUnit`, its unit and the board it counts on.

### D-6. Cost

At launch the ledger is empty and grows with accepted work. One grouped read visits each counted or released ledger row once (no index orders the ledger by month, so This month visits the whole table too), probes `people` and `teams` per row and groups in temporary storage [measured: `EXPLAIN QUERY PLAN` on migration 0001 by the final review: `SCAN g USING INDEX ledger_person_status`, `SEARCH p`, `USE TEMP B-TREE FOR GROUP BY`]. At the archive's projected size the ledger holds about 2.14 million award rows [estimated: 200,000 pages × 2 readings + 1,740,000 settled lines, `docs/d1-size-and-cost.md`]. Read once a minute in one isolate, that is about 92.4 billion ledger rows in 30 days [estimated: 43,200 × 2.14 million], at least that many billed rows read, before the `people` and `teams` probes and before other isolates and simultaneous misses repeat it. The minute job reads about 11.9 billion rows a month at that size, and the cost document plans about 12.2 billion for everything [estimated: `docs/d1-size-and-cost.md`].

The prompt asks for precomputed placings when direct reads grow with all awards, and they do. P21 also says no page waits on a query that scans a large table (`14-panel/comum-executoras.md`, Performance), and D1 runs one query at a time per database, so a long public scan can delay `/desk/*` writes. This change makes that exception knowingly while the ledger is small; production also opens with an empty ledger (decision 197), so the exception lasts until the ledger reaches the size at which one read passes Fred's limits. The cures, compared: publishing placings on the minute tick with a full re-read (the same scan every minute whether anyone looks or not; no cure); an index on `ledger(month, status)` (bounds This month only, not All time); running totals per person, team, kind, collection and month, kept by the award writers or refreshed incrementally from new ledger ids on the minute tick (bounds both periods; needs a migration and touches row 03's writers or adds a job). D-6's own figure already breaks any budget near the cost document's: reading on request defers the cure, it does not avoid it. So this change reads on request, measures locally (task 3.1) the ledger size at which one read passes Fred's latency or reads limit, and Question 3 records that size as a launch condition; a second change builds running totals before the ledger reaches it.

### D-7. Ties and places

Places follow Question 1 (decided (a), P100: equal points share a place, the next place is skipped, and everyone tied at the last place shown is listed, up to 50 rows per board, then "and N more tied" with the finder [a chosen cap, not measured]). Equal rows are shown in handle order (people) or team-name order (teams) for display only. A board never shows padding rows.

### D-8. People, "You" and the finder

People boards show the public handle as escaped text, unlinked until row 21 serves profiles. No email, internal id or accuracy is shown (decision 176). The finder (`?find=handle`, GET, People view only; Teams view has no finder) first resolves the normalised handle (D-1) against `people` (not deleted, `project = 0`; `people.handle` has no index, so this read scans `people`, small at launch and measured in task 3.1), then looks the person up in the scope's full ranking (R057): a volunteer with a place gets it on each open board ("@handle · Settling 4th · Overall 12th"); a volunteer with nothing accepted in the scope, even with no ledger rows at all, reads "No place in this choice yet"; an unknown, deleted or project handle reads "No volunteer with that handle"; a failed identity read reads "Not available right now", never "unknown". "You" appears in People view only: a signed-in person is checked against `people` by primary key, and a volunteer gets a pinned row with their place and points on Overall and each open board for the scope, or "No place in this choice yet" when they have none; if the `people` read fails, the row reads "Not available right now"; a project account or a signed-out visitor gets none. Profile switches govern the profile only (R061): Rankings always shows the public handle. Team rows for a person belong to row 20's team page. "To the next place" follows Question 6.

### D-9. Lookup for rows 20, 21 and 22

`src/rankings/board.ts` exports `placing(db, { period, collection, person | handle | team, at })`; the view follows from the target. It returns a status, `placed`, `no_place`, `unknown` (no such eligible person or team) or `unavailable` (a failed read), and when placed, from the same kept rows as the page: the place and points on each open board, the points and units of each opened kind; always the season as a half-open UTC range [first instant, first instant of the next month), the observation time and the `/rankings` URL of the same scope. When the page and the lookup use the same kept rows, they return the same place, points and time; after expiry or in another isolate the time may differ. Rows 20 (team page), 21 (profile, badges) and 22 (Dashboard) call it; this row builds none of their pages and keeps team and profile names unlinked. Season top ten for badges follows Question 2. No closed month is read here: no page of this row shows one. Callers pass a listed collection id or none; `placing()` does not check the registry.

### D-10. Empty, unopened, failed

Outcomes stay apart, asserted by field: an unopened board ("Not open yet"); an open board with nothing in this choice ("Nothing accepted here yet for this choice."); a successful empty ledger (each open board empty, no leader, no Overall parts; rates, season dates and the observation time still show); a failed read (each board "Not available right now", no zero, no leader, no Overall parts; the controls still work; the next request reads again); the time of the result ("as of HH:MM UTC"). The launch opens with every counter at zero (decision 197).

### D-11. Look and budget

`public/assets/rankings/v1/rankings.css`, under 6 KiB raw [estimated: the mockup's board, bar and control rules without its sample-data styles, against row 25's `pages.css` at 7,837 bytes, measured]. The mockup's `--k-read`, `--k-set`, `--k-tr` and `--k-oth` are defined in this file with `var()` and `color-mix()` of tokens in `public/assets/v2/tokens.css`, so colour literals stay in the token sheet (invariant 10). Each Overall row's parts are a stacked bar drawn in CSS from widths in the HTML, with the numbers in text; the dispute part gets its colour with row 18, which opens it. The mockup's Overall ring chart of shares is not built: each row's bar already shows its parts. No image, no page script, no third-party request. No egg names in visible text, ARIA, URLs or figures (invariants 8 and 11).

The page is `private, no-cache` for visitors and `private, no-store` when signed in ("You" is personal); what is shared is the kept rows in memory, not the HTML.

## Performance budget (P21)

Budget from `14-panel/comum-executoras.md`, Performance: mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95; shell inline script at most 1,024 raw bytes (`openspec/changes/add-design-system/specs/site-shell/spec.md`). How Rankings keeps it: server-rendered HTML; 0 bytes of page JavaScript; one stylesheet under 6 KiB [estimated]; fixed table layouts so nothing shifts; same-origin resources only. Database per view: the session lookup when signed in, the grouped read when the kept rows are missing or older than 60 seconds, one read of `projects`, one `people` read for "You" or the finder. A request that misses waits for the grouped read: the known exception to P21's rule against waiting on a large scan, recorded at the synthetic sizes (task 3.1) and closed by Question 3's gate before production launch. Lighthouse is run locally before the pull request and on staging; field INP is owed until there is traffic.

## Risks / Trade-offs

- **Cost and latency grow with all awards ever made** (D-6), and a long scan can delay desk writes. Bounded by measurement and Fred's answer to Question 3 before production launch.
- **For up to 60 seconds after a deletion or project mark**, a board can still show the person while the finder does not (D-3).
- **Kept rows are per isolate**, so two visitors may see results read up to a minute apart, each with its own "as of" time.
- **Empty boards at launch.** Accepted: decision 197.
- **A hold, a release, a deletion or a project mark** shows at the next read, within 60 seconds; a release returns points to their original month and team. Places are not stored, so past places cannot be recovered later (Question 8).

## Answers

Fred approved the proposal on 2026-12-02 with every suggested answer (P100, "178a": (a) on all except question 2, (b) on question 2), in the chat of S-033, recorded in `14-panel/decisoes.md`. Each chosen option is the one this design proposed, so nothing else above changes; each question is kept with its options and the chosen one marked. Question 3 (a) still needs from Fred the monthly reads budget and the latency limit; the build measures against them (task 3.1), and the launch condition is written once he sets them.

1. **Ties.** (a) Equal points share the place, the next place is skipped (1, 2, 2, 4), and everyone tied at the last place shown is listed, up to 50 rows per board, then "and N more tied" with the finder; equal rows in handle or team-name order for display only. (b) Keep the list at twenty or ten and add "and N more tied" linking to the finder. Proposed: (a), shared leaders included. **Chosen: (a)** ("178a").
2. **Season top ten (the badge).** (a) Everyone tied at the tenth place qualifies, as R058 suggests. (b) Rankings passes places to row 21 and row 21 decides who qualifies. Proposed: (b): badges are row 21's. Note for row 21: places are recomputed live, so a later hold, release, deletion or project mark changes a past month's places; R058's close 48 hours after the month ends needs row 21 to freeze them. **Chosen: (b)** ("178a").
3. **Cost of reading the boards from the ledger.** (a) Read on request with the 60-second kept rows (D-3); measure rows read and latency per read locally with synthetic ledgers of 100,000 and 1,000,000 award rows (chosen test sizes; never loaded on the shared staging database); Fred sets a monthly reads budget and a latency limit; the measured ledger size at which one read breaks either is written in `docs/decisions.md` as a launch condition, and running totals (D-6) are built in a second change before the ledger reaches it. This defers the cure; D-6's projection says it will be needed. (b) Build now a placings table published on the existing minute tick, with its migration, job key, export and restore test. Proposed: (a): (b) costs the same scan every minute; the real cure needs a migration and row 03's writers or a new job, which only measured numbers justify. **Chosen: (a)** ("178a").
4. **Disputes in a filtered Overall.** (a) A collection filter includes the dispute points for that collection in Overall, as an Overall-only part (D-4 example). (b) Disputes count only in Overall for all collections. Proposed: (a), following R056. **Chosen: (a)** ("178a").
5. **Teams before row 20.** (a) Keep the Teams choice; while no team has accepted work it reads "No team has accepted work yet. Teams open with the team pages." (b) Hide the Teams choice until row 20 opens. Proposed: (a). Row 20 settles closed team names (R050). **Chosen: (a)** ("178a").
6. **"To the next place."** (a) The pinned "You" row on Overall shows "N points to the next place", the gap to the next higher place in the same scope (shared or not); not shown in first place, shared or not. (b) Leave it out. Proposed: (a). The mockup's "lines to the next place" converts mixed work into one unit, so points are used. **Chosen: (a)** ("178a").
7. **Deleted accounts on people boards.** (a) Remove them from This month and All time; those below move up under the tie rule. (b) Remove them from This month; keep their All time place as an unlinked "former volunteer" (decision 177). Proposed: (a). Team credit stays either way. **Chosen: (a)** ("178a").
8. **"Since yesterday" arrows.** They need a stored snapshot of places at 00:00 UTC each day (F-27); the prompt asked this row to capture it, and this proposal departs from the prompt here. Places are not stored anywhere else, so every midnight not captured is lost for good. (a) Leave arrows out at launch. (b) Store a midnight snapshot: a new table written at UTC date rollover on the existing minute tick, holding per scope and person or team the place, points, tie rule and observation time, with a missed-midnight state, a migration, a job key, an export entry and a restore test. Proposed: (a); nobody has a yesterday on day one, and the table can start when Fred asks. The mockup's daily bars are a different thing: they can be drawn later from `ledger.at` without a snapshot, and are left out to keep this page small. **Chosen: (a)** ("178a").

## Open Questions

None. Questions 1 to 8 are answered above; question 3 waits only for Fred's two numbers.

## Migration Plan

No migration, binding, job or cron. Deploy with the Worker. Rollback: revert the row; `/rankings` returns the 404 page; the ledger, teams, events and totals are untouched; the asset folder stays.
