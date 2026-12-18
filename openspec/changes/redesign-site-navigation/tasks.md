## How the build runs

- **Six parts, each its own pull request** from `feat/redesign-site-navigation-<part>` to `main`, in the order below. Each part is deployable alone, and the integrator reviews each.
- **Tests first:** every scenario of the deltas has one test with its exact title, red run recorded, then green.
- **Every part's checks:**
  - `npm run typecheck`, `npm test`, `openspec validate redesign-site-navigation --strict` and `scripts/check-signoff.sh` are green.
  - Bytes are measured against `design.md` D-9 (`wc -c`, `gzip -9`).
  - Lighthouse mobile on staging after merge for the part's pages: ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, with the command and values in the pull request.
  - Captures at 1440 × 900 and 390 × 844, light and dark, compared with the drawing's picked option and states.
- **Other rules:**
  - A changed file under `public/assets/` gets a new versioned path in the same part.
  - Every commit carries `Signed-off-by:`.
  - Heavy steps run under the machine's load gate.

## 1. Proposal

- [x] 1.1 Read `main` at cd0c9d5, the five drawings, the shell, Home, Work, Practice, Review, Analytics, Rankings, Archive, Sightings and the specs that own them
- [x] 1.2 Copy the five drawings to `docs/mockups/nav-*.html` (asset paths only) with their README rows; write `proposal.md`, `design.md` (D-1 to D-12, six departures, three Open Questions) and ten deltas; decisions 396 to 405
- [x] 1.3 `openspec validate redesign-site-navigation --strict` green
- [ ] 1.4 Integrator opens the proposal pull request `feat/redesign-site-navigation--proposal` → `main`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approves, accepts or answers the six departures and Open Questions 1 to 3; record the answers in `design.md`
- [ ] 2.2 Fred supplies the science denominators with their sources (Open Question 1), recorded in `src/home/coming.ts`. Parts 3 and 4 do not merge with an unsourced figure.

## 3. Part A: Take part (`/take-part`, 301 from `/work` and `/practice`)

- [ ] 3.1 Tests first: "Take part without scripts", "Signed-in doors name the work waiting for the person", "Practice works without scripts and sends nothing", "Science before any project is open" (Take part only), "A planned project without a source", "Launch with one open collection", "Old Work links land on Take part", "A collection opened later"
- [ ] 3.2 `src/home/coming.ts`: the 17 planned projects (D-7) and the `access` openers; it replaces `preparingScience`, and Home's and Work's callers are updated
- [ ] 3.3 `src/home/take-part.tsx` from `work.tsx` and `practice.tsx` (D-4); move `secondReadWords` and update `test/home-and-work.test.ts`; delete `work.tsx` and `practice.tsx`
- [ ] 3.4 Science and catalogued drawings as inline symbols within D-9's art target; `public/assets/take-part/v1/take-part.css`
- [ ] 3.5 Routes: `/take-part`, the two 301s, the `/work/<id>` and `/contests/<project>` breadcrumbs; the callers of D-1 that link `/work` or `/practice` (Home, Collection page, Docs, Support, contests); sitemap and indexing rows
- [ ] 3.6 Part checks; pull request; Fred merges

## 4. Part B: Progress (`/progress`, 301 from `/analytics` and `/rankings`)

- [ ] 4.1 Tests first: every scenario of the `analytics-page` and `rankings` deltas, and "Science before any project is open" (Progress)
- [ ] 4.2 `pages_finished` in the fifth-minute `collection_totals` query (`src/home/counts.ts`), with its test
- [ ] 4.3 `src/progress/page.tsx`: totals row, anchor row, wall and rivers SVGs, sky grids, activity, boards (moved from `src/rankings/page.tsx`, which keeps its exports for profiles and teams), Benchmark section (exported index card, D-6), points
- [ ] 4.4 `rankingsUrl` returns `/progress?…#people`; update callers `src/rankings/page.tsx`, `src/teams/views.tsx`, `src/profiles/page.tsx`; delete `src/analytics/page.tsx`
- [ ] 4.5 `public/assets/progress/v1/progress.css`; routes, the two 301s, sitemap and indexing rows
- [ ] 4.6 Part checks; pull request; Fred merges

## 5. Part C: Archive filters, atlas band and the Sightings hub

- [ ] 5.1 Tests first: every scenario of the `archive-pages` and `discoverability` deltas
- [ ] 5.2 `src/archive/browse.tsx`: filters (`place`, `year`, `case`, `collection`, `conclusion`, `language`) on one list without `q` and through `searchArchive` with `q`; the atlas band; the being-read and catalogued grids; "Where and when"; the `browse_pages` read
- [ ] 5.3 `src/discovery/pages.tsx`: delete the hub, breadcrumb root "Archive" in the page and `BreadcrumbList`; `/sightings` 301; `sitemap.ts`, `llms.ts`
- [ ] 5.4 `public/assets/archive/v5/archive.css`; `archive.js` only if needed (then `v2`)
- [ ] 5.5 Measure the filtered list's rows read on staging (D1's own counts) and record them in `docs/archive-pages-cost.md`
- [ ] 5.6 Part checks; pull request; Fred merges

## 6. Part D: Shell, menu, pill and footer

- [ ] 6.1 Tests first: every scenario of the `site-shell` delta
- [ ] 6.2 `src/design/shell.tsx` (D-2); the capped count in the session read (`src/accounts/session.ts`, D-3) and `lines` at the 19 call sites
- [ ] 6.3 `public/assets/v6/site.css` (menu, pill, avatar head, stamps, footer, one 1100 px breakpoint); every shell page links it
- [ ] 6.4 Measure the session read with and without the subquery on staging; above 5 ms more, move the count to shell page renders (D-3 risk)
- [ ] 6.5 Part checks; pull request; Fred merges

## 7. Part E: Home

- [ ] 7.1 Tests first: "Home signed out keeps the queue in the first screen", "Home signed in shows the status line", "Illustrations are labelled", "Science before any project is open" (Home)
- [ ] 7.2 `src/home/page.tsx` (D-12): hero A1, the signed-in status line, the coming-soon sky ticket and readout, steps 3 and 4 stamps, before and after labelled, doors; remove "Where the work is", "Who is doing the work", "In numbers" and their reads
- [ ] 7.3 `public/assets/home/v5/home.css`
- [ ] 7.4 Part checks; pull request; Fred merges

## 8. Part F: The settling screen

- [ ] 8.1 Tests first: every scenario of the `settle-queue`, `translation-pipeline`, `disputes` and `checking-engine` deltas; the script's scenarios in headless Chrome (`test/review-script.node-test.ts`)
- [ ] 8.2 `src/desk/review.tsx`: the bare frame and focus bar, the queue menu, `/review` serving the next line, page pane and loupe, "Look for", outline, no-script zoom links, F, empty and end states; remove the landing, tabs, rail and speed bars
- [ ] 8.3 `src/desk/flags.tsx`, `src/disputes/review-page.tsx`, `src/science/review.tsx` in the frame
- [ ] 8.4 `public/assets/review/v6/review.css` and `review.js` (≤ 6,144 B)
- [ ] 8.5 A test pass on staging by Fred or a volunteer on uneven pages (forms, two-column, short pages): each line found with the outline and ↑/↓ or sent back with F; note the count of F presses in the pull request
- [ ] 8.6 Part checks; pull request; Fred merges

## 9. Knowledge layer and close

- [ ] 9.1 With the part that moves each route: `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `README.md`, `docs/home-and-work-cost.md`, `docs/discoverability-cost.md`, `docs/launch.md`, `docs/launch-rehearsal.md`, `docs/contest-rounds-cost.md`, `docs/archive-pages-cost.md`, `docs/settle-queue-cost.md`, `scripts/gallery-screenshots.sh`
- [ ] 9.2 After part F: a full Lighthouse table for Home, Archive, Take part, Progress and the settling screen in the last pull request
