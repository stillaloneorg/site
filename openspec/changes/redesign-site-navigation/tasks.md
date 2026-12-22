## How the build runs

- **A measurement step, then six parts, each its own pull request** from `feat/redesign-site-navigation-<part>` to `main`, in the order below (`design.md` Migration Plan). Each part is deployable alone, and the integrator reviews each.
- **Tests first:** every scenario of the deltas has one test with its exact title, red run recorded, then green.
- **Every part's checks:**
  - `npm run typecheck`, `npm test`, `openspec validate redesign-site-navigation --strict` and `scripts/check-signoff.sh` are green.
  - Bytes are measured against `design.md` D-9 (`wc -c`, `gzip -9`). A page over its target records its bytes and its staging Lighthouse result in the pull request and asks Fred for an exception, as P246 did.
  - Lighthouse mobile on staging after merge for the part's pages: ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, with the command and values in the pull request.
  - Captures at 1440 × 900 and 390 × 844, light and dark, compared with the drawing's picked option and states.
- **Other rules:**
  - A changed file under `public/assets/` gets a new versioned path in the same part.
  - The easter-egg table in `test/design.test.ts` changes in the part that moves a listed file (D-9).
  - Every commit carries `Signed-off-by:`.
  - Heavy steps run under the machine's load gate.

## 1. Proposal

- [x] 1.1 Read `main` at cd0c9d5, the five drawings, the shell, Home, Work, Practice, Review, Analytics, Rankings, Archive, Sightings and the specs that own them
- [x] 1.2 Copy the five drawings to `docs/mockups/nav-*.html` (asset paths only) with their README rows; write `proposal.md`, `design.md` and the deltas; decisions 396 to 405
- [x] 1.3 Round 1 of review (Astra and Fable, both CHANGES) and Fred's answers NQ1a, NQ2a and NQ3a folded in; decisions 406 to 408; `openspec validate redesign-site-navigation --strict` green
- [x] 1.4 Integrator opens the proposal pull request `feat/redesign-site-navigation--proposal` → `main`

## 2. Gate: Fred approves the proposal

- [x] 2.1 (NV1a, NV2a, decision 410) Fred approves the proposal, its eight departures and D-13's targets. The three Open Questions are answered (`design.md`, "Answers to the Open Questions").
- [x] 2.2 The science figures follow NQ1a: the integrator writes the 17 figures with their sources in `src/home/coming.ts` in part A, and Fred checks them in that pull request (task 4.2, merged in #239).

## 3. Measurement before part A (D-13)

- [x] 3.1 Seed a local D1 at full size as D-13 lists, and the separate worst-case seed of 10,000 own lines ahead of fewer than 100 offerable ones, in the local D1 runtime that reports each query's rows
- [x] 3.2 The pill's statement: query plan, rows read and latency for a person with no agent, with 300 own lines and with 10,000
- [x] 3.3 The Archive filtered list, its count and the search with filters: query plan, rows read and latency on a rare value, an empty result, a combined filter, page 50 and with `q`
- [x] 3.4 Record the numbers in `docs/settle-queue-cost.md` and `docs/archive-pages-cost.md`. Below the targets, go on. Above, report the smallest fix and wait for Fred's decision. Result: the pill misses (50,996 rows, 14 ms for 10,000 own lines; fix proposed: Home and Take part only, chosen by Fred as D13a, decision 412); Archive stands (at most 129,747 rows, 54 ms).

## 4. Part A: Take part (`/take-part`, 301 from `/work` and `/practice`)

- [x] 4.1 Tests first: "Take part without scripts", "Signed-in doors name the work waiting for the person", "Practice works without scripts and sends nothing", "Science before any project is open" (Take part only), "A planned project without a source", "Practice works without scripts and sends nothing" with measurement on, "Launch with one open collection", "Catalogued sizes follow their tier" (Take part and `/archive`, sizes as written with their tier), "Old Work links land on Take part", "A redirect reads and writes nothing", "A collection opened later"; the `contest-rounds` and `support` deltas' scenarios
- [x] 4.2 `src/home/coming.ts`: the 17 planned projects (D-7) with NQ2a's stamps and the figures and sources of NQ1a; it replaces `preparingScience`, and Home's and Work's callers are updated. Built with the 17 projects, stamps and openers; the 17 figures and their sources are written (2.2, NQ1a) for Fred to check in the part A pull request
- [x] 4.3 `pagesOf` returns its tier; Archive and Take part print the tier's words (D-7); Progress prints them in part B
- [x] 4.4 `src/home/take-part.tsx` from `work.tsx` and `practice.tsx` (D-4); move `secondReadWords` and update `test/home-and-work.test.ts`; delete `work.tsx` and `practice.tsx`
- [x] 4.5 Art as drawn, inline, with lossless minification only (D-9); Take part's measured bytes and staging Lighthouse result in the pull request, with an exception asked of Fred if over target. Art inline and bytes measured (`docs/home-and-work-cost.md`: visitor 257,213 B, 49,216 B gzipped); Fred's exception NB1a (decision 418, D-9) moved the 17 science drawings to `public/assets/take-part/art/v1/science.svg`, and the visitor page measures 67,672 B (12,809 B gzipped) under a test that holds it below 120,000 B; staging Lighthouse scored 73 on mobile (TBT 1,320 ms, mostly Style & Layout), fix round 2 of #239 put `content-visibility: auto` on the drawing boxes (local CPU ×12: TBT 700–1,150 ms → 363–452 ms, `docs/home-and-work-cost.md`). SA records the follow-up staging result in 10.2.
- [x] 4.6 `public/assets/take-part/v1/take-part.css`; `public/assets/v6/site.css` (`v5` plus `.stamp`), linked by the shell
- [x] 4.7 Routes: `/take-part`; the redirect block before `session` with `/work` and `/practice`; the `/work/<id>` and `/contests/<project>` breadcrumbs; contests' "View checking project" → `/work/<id>`; Home's `joinHref` → `/take-part?open=<id>#documents`; the callers of D-1 that link `/work` or `/practice` (Collection page, Docs, Support); sitemap and indexing rows; the egg table rows of D-9
- [x] 4.8 Part checks and merge (#239).

## 5. Part B: Progress (`/progress`, 301 from `/analytics` and `/rankings`)

- [x] 5.1 Tests first: every scenario of the `analytics-page` and `rankings` deltas (the current menu item is checked in part E), "Science before any project is open" and "Catalogued sizes follow their tier" (Progress), the `profiles` delta's "Profile links point at Progress" and the `tracking-and-consent` delta's "Pages a person browses carry measurement"
- [x] 5.2 `pages_finished` in the fifth-minute `collection_totals` query (`src/home/counts.ts`) with the documents' predicate, and the disjoint stages with their sum test (D-5)
- [x] 5.3 `src/progress/page.tsx`: totals row, anchor row, wall and rivers SVGs, sky grids, activity, boards (moved from `src/rankings/page.tsx`, which keeps its exports for profiles), Benchmark section (`Card` and `BenchmarkLogo` exported, D-6), points
- [x] 5.4 `rankingsUrl` returns `/progress?…#people`; update `src/rankings/page.tsx`, `src/teams/views.tsx`, `src/profiles/page.tsx`, `card.tsx`, `images.tsx` and `editor.tsx`; delete `src/analytics/page.tsx`
- [x] 5.5 `public/assets/progress/v1/progress.css`; `/analytics` and `/rankings` in the redirect block; sitemap and indexing rows; the egg table rows of D-9
- [x] 5.6 Part checks and merge (#249).

## 6. Part C: Archive filters, atlas band and the Sightings hub

- [x] 6.1 Tests first: every scenario of the `archive-pages` and `discoverability` deltas but "The settling screen in production" (part D), with place and year fixtures kept apart and the sitemap and IndexNow lists asserted separately (no `/sightings` link in the header or footer is part E's check), and the `design-system` delta's "Rendered pages and their headers carry no egg"
- [x] 6.2 `src/discovery/membership.ts` (`sightingKeys` and its SQL fragments), used by `src/discovery/browse.ts`, the list, the count and `searchArchive`, with the test that both forms give the same members
- [x] 6.3 `src/archive/browse.tsx`: filters (`place`, `year`, `case`, `collection`, `conclusion`, `language`) on one list without `q` and through `searchArchive` with `q`; the catalogue search; `rel="nofollow"` filter links; the atlas band; the being-read and catalogued grids; "Where and when"; the `browse_pages` read
- [x] 6.4 `src/discovery/pages.tsx`: delete the hub, breadcrumb root "Archive" in the page and `BreadcrumbList`; `/sightings` in the redirect block; `sitemap.ts` (no hub address), `llms.ts`
- [x] 6.5 `public/assets/archive/v5/archive.css`; `archive.js` only if needed (then `v2`)
- [x] 6.6 Part checks and merge (#251).

## 7. Part D: The settling screen

- [x] 7.1 Tests first: every scenario of the `settle-queue`, `translation-pipeline`, `disputes` and `checking-engine` deltas, and the `discoverability` delta's "The settling screen in production"; the script's scenarios in headless Chrome (`test/review-script.node-test.ts`); the scan-report entry in `test/removals-and-reports.test.ts`
- [x] 7.2 `src/desk/review.tsx`: the bare frame and focus bar, the queue menu, `/review` serving the next line, page pane and loupe on the page copy, the outline on every page, "Look for", no-script zoom links, F, empty and end states, the scan-report entry; remove the landing, tabs, rail and speed bars, and the middleware's `/review` exemption
- [x] 7.3 `sitting()` returns each decision's `control` from the same statement (D-10)
- [x] 7.4 `src/desk/flags.tsx`, `src/disputes/review-page.tsx`, `src/science/review.tsx` in the frame
- [x] 7.5 `public/assets/review/v6/review.css` and `review.js` (≤ 6,144 B); the egg table row of D-9
- [ ] 7.6 Fred or a volunteer still needs to test uneven pages on staging (forms, two-column, short pages), find each line with the outline and ↑/↓ or send it back with F, and record the count of F presses in #247.
- [x] 7.7 Part checks and merge (#247).

## 8. Part E: Shell, menu, pill and footer

- [x] 8.1 Tests first: every scenario of the `site-shell` delta, including the current item on `/take-part` and `/progress`; the `tracking-and-consent` delta's "Personal figures are masked from recordings", to which the header mask test of `test/tracking.test.ts` moves
- [x] 8.2 `src/design/shell.tsx` (D-2); `shellUser` (D-3) at every call site that passes `user`, with a count from Home and Take part only (D13a)
- [x] 8.3 `public/assets/v7/site.css` (menu, pill, avatar head, footer, one 1100 px breakpoint); the shell links it
- [x] 8.4 Part checks and merge (#252).

## 9. Part F: Home

- [x] 9.1 Tests first: "Home signed out keeps the queue in the first screen", "Home signed in shows the status line", "Illustrations are labelled", "Science before any project is open" (Home), and "Empty states fill by themselves" (`test/home-and-work.test.ts`'s "First accepted work after launch" checks Progress's boards in place of Home's top five)
- [x] 9.2 `src/home/page.tsx` (D-12): hero A1, the signed-in status line (its count passed to the shell), the sky ticket and readout, steps 3 and 4 stamps, before and after labelled, doors; the links of D-1; remove "Where the work is", "Who is doing the work", "In numbers" and `readBoards`
- [x] 9.3 `public/assets/home/v5/home.css`
- [x] 9.4 Part checks and merge (#253).
- [x] 9.5 One page, one lamp (Fred MF1d and MF2a, 22 December, replacing HM1a): the hero of "Home as drawn", `src/home/lamp.tsx`, `public/assets/home/v10/` (`home.css`, `join.js`), and the job tickets, command bar and live line removed with the reads only they used

## 10. Knowledge layer and close

- [x] 10.1 Checked the routes and assets after parts A–F in `CLAUDE.md` and `AGENTS.md` ("Where things live", "State", invariant 11's P175 and departure 8), `README.md`, `docs/home-and-work-cost.md`, `docs/discoverability-cost.md`, `docs/launch.md`, `docs/launch-rehearsal.md`, `docs/contest-rounds-cost.md`, `docs/archive-pages-cost.md`, `docs/settle-queue-cost.md`, `scripts/gallery-screenshots.sh`
- [x] 10.2 After part F: the full Lighthouse table for Home, Archive, Take part, Progress and the settling screen, run on production's preview host (version d1262c98, mobile, 19/12), is in the last pull request. Home scored 73 (TBT 860 ms, Style & Layout), so it is the one page owed a fix; the other four scored 97 to 99.
