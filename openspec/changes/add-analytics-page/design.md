## Context

Row 24 adds Mission control, the Analytics page of the approved round-2 mockup (`13-design/round2/analytics.html`, decision 166). It reads rows 03, 05 and 25 and changes none of their behaviour. The facts below were read on `main` at `0a7a5d6` (rows 01 to 08, 25 and 26). Rows 09 to 14 are not built. The first slice run (row 15) has not happened. P91 starts this proposal ahead of it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| The menu already links Analytics to `/analytics`. No handler exists, so the row 25 404 page answers. | `src/design/shell.tsx`, `src/index.tsx` | This row adds the handler (D-1). |
| `totals` keeps one row (`id = 1`) with `as_of` and a JSON `data`. The minute job replaces it. No earlier publication is kept. | `migrations/0001_desk.sql`, `src/desk/totals.ts` | No history exists, so no chart over time can be drawn (D-6, Open Question 3). |
| The eight published totals are `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished`, `volunteers`, `project_readers_last_seen` and `first_event_at`. `readTotals(db, requested)` returns `null` for any value it cannot read and `as_of = null` when the row is missing or the read fails. It never returns `0` for a gap. | `src/desk/totals.ts`, `add-event-log-and-records/specs/shared-totals/spec.md` | The page reads totals only through `readTotals` (D-4). |
| Status reads `readTotals`, then `job_runs` (`last_attempt`, `outcome`) for `job = 'totals'`. It calls totals stale when `now() - as_of > STALE_AFTER_SECONDS` (300). It shows the live dot only while fresh and a failed run with its own time. | `src/pages/status.tsx` | Both pages share one read and one stale rule (D-4). |
| `staticPage` renders `Shell` with the cookie theme, the menu label and the signed-in person, links `/assets/static-pages/v1/pages.css`, and sends `Cache-Control: private, no-cache` on 200. | `src/pages/page.tsx` | Analytics uses it unchanged (D-2). |
| `projects` has `id` (primary key), `kind` (`collection`, `checking`, `contest`), `state` (`draft`, `approved`, `open`, `paused`) and `data`, the validated registry card with a `title`. Production's registry is empty. Staging has `br-an`. | `migrations/0002_registry.sql`, `src/registry/validate.ts`, P64, P76 | "What exists" lists open and paused projects (D-5). |
| `site.css` already styles `.subnav` links with `aria-current="page"`, `.readouts` and `.ro` readouts and `.ktbl` tables. | `public/assets/v2/site.css` | No new stylesheet is needed (D-7). |
| The shell's inline script is the only JavaScript a shell page has, at most 1,024 bytes. | `add-design-system/specs/site-shell/spec.md` | Analytics adds no script (D-2, D-7). |
| On staging, `/status` scored 100 in mobile Lighthouse with LCP 1.0 s, CLS 0, 10 requests and 128 KB transferred [measured: `14-panel/research/20261202-staging-rows-25-26/README.md`]. Every page also requests Cloudflare's injected beacon, which is row 33's to settle. | staging check of 2026-12-02 | Analytics has the same shape as Status and should land near those numbers (D-7). |

Planning sources read: `12-plan/{00-brief,plan-final}.md` (row 24, "Note for the integrators"); `12-plan/24-prompt-add-analytics-page.md`; `12-plan/data-inventory/{figures,sources,freshness,gaps}.md`; `12-plan/walkthrough/results.md` (R100, R101, R106, R107); `13-design/round2/analytics.html`, `spec-round2.md`, `spec-round3.md`, both Fred review notes of 2026-11-30; `13-design/screens/spec-analytics.md`; `08-brainstorm/decisions-2026-11-28.md` (166, 174, 175, 176, 182, 197, 198, 205); `14-panel/decisoes.md` (P21, P24, P78, P80, P91, P92, P95); `14-panel/comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: a visitor reaches `/analytics` and sees, truthfully, what exists and how far the work has gone. A published zero reads 0, an unread value reads as a gap, and stale totals say so. The page keeps the P21 budget with no script.

Non-goals: any figure without a merged producer, history, sparklines, live motion, a cache layer, a new total, a migration, and a redesign of the mockup.

## Decisions

### D-1. Route and where it lives

`src/analytics/page.tsx` exports `analytics(c)`. A `// row 24` block in `src/index.tsx`, placed before the row 25 block, imports it and registers `app.get("/analytics", analytics)`. Row 25's router and 404 handler are untouched. The query parameter `view` selects the view: `work` gives "The work", and anything else, or nothing, gives "The archive and the sky". The archive view is the default, as Fred asked ("default to The archive and sky", review notes 2026-11-30). Rejected: routing through `src/pages/routes.tsx`, which is row 25's file.

### D-2. Rendering and headers

The handler calls `staticPage(c, { title: "Analytics", current: "Analytics" }, …)`. That gives the shell, the theme cookie, the account header, `private, no-cache` and the existing same-origin `pages.css`. The page has one `h1`, "Mission control". Under it a `.subnav` holds two links, "The archive and the sky" (`/analytics`) and "The work" (`/analytics?view=work`). The link of the view shown carries `aria-current="page"`. Both views work without JavaScript because each one is its own server response. Rejected: one page with a tab script (Open Question 2 b).

### D-3. Every mockup figure, its one source, and what ships

Each figure has one source. A figure without a merged source is not rendered (Open Question 1). The ids are those of `12-plan/data-inventory/figures.md`.

| Figures | Source | In this change |
| --- | --- | --- |
| ANLA-02 freshness | `totals.as_of`, `job_runs` (`totals`) | Shipped: "Totals published HH:MM UTC" (D-4). The mockup's ticking seconds counter was a fake and is replaced. |
| ANLA-10, ANLA-21 open projects | `projects` (`state`, `kind`, `data.title`) | Shipped: titles by kind and the count of each group (D-5). Corpus sizes and contest rounds wait for rows 16, 30 and 32. Catalogue totals (676 collections, 56 countries) wait for row 16. |
| ANLA-22, ANLW-08 measured pages | `pages_known` | Shipped. |
| ANLW-01, ANLW-02 stages: measured, read once, read twice, waiting lines, finished documents | `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished` | Shipped as five readouts (D-5). "Scan available", "Translated" and "Published and stamped" wait for rows 16, 12, 13 and 14. |
| ANLA-01, ANLA-07 agents working | none published | Waits for row 23 (a published count of active leases) and row 10 (held agents). |
| ANLA-03 night stamp | none | Waits for row 14. Row 14's Open Question 5 may give block height only. |
| ANLA-04 pages read today | none | Waits for row 09 (Open Question 5 records the definition to settle then). |
| ANLA-05, ANLA-08 lines settled today, people who settled a line in the last hour (174b) | none | Waits for row 11 (Open Question 5). |
| ANLA-06, ANLA-09, ANLA-19, ANLA-20, ANLA-35 to 39, ANLW-06, ANLW-14 to 21 sky checks, unexplained, plate map, outcomes, Sun, Mars and Moon, science river, sky grids | none | Waits for row 30. Contest rounds (ANLW-22, part of ANLA-21 and 36) wait for rows 31 and 32. |
| ANLA-11 to 18, 42 atlas, holdings, three-tier sizes | none | Waits for row 16. |
| ANLA-14, ANLW-07 needed most, needed now | none | Waits for row 11 (queues by collection) and row 23. |
| ANLA-23 to 28, ANLW-09 to 13 page walls, inset, loupe, legend | none | Waits for row 16. No exclusive page-state count is promised by any row yet. |
| ANLA-29 to 34, ANLW-03, 05 collections by share finished, languages, holder kinds, rivers, years | none | Wait for rows 12, 13 and 16. |
| ANLA-40, 41 pace | none | Waits for history (Open Question 3) and rows 13, 14 and 30. Adding Sun days to plate candidates gives no valid "planned sky" share (ANLA-41), so that line is not drawn even then. |
| ANLW-04, 11, 34 river dots, latest change, live feed | none | Wait for row 23's public event feed. |
| ANLW-23 to 29, 35 dial, hourly series, weekday grid, family shares | none | Wait for history and rows 09, 11, 12 and 30. |
| ANLW-27, 30 queue ages and breakdown | none | Wait for rows 09, 11, 12 and 30. |
| ANLW-31 to 33 agent families, session detail | none | Wait for rows 21 and 23, and the live-view switch of decision 175. |

No figure in the mockup is computed by this page from raw records. The only count it makes is the length of the project list it shows (D-5).

### D-4. One read and one stale rule, shared with Status

`src/pages/status.tsx` gains an exported `readPublication(db, requested)`. It calls `readTotals(db, requested)` once, reads `job_runs` for `totals` by primary key in a `try`, and returns `{ as_of, values, run, stale }`. `stale` is `as_of !== null && now() - as_of > STALE_AFTER_SECONDS`. `status()` calls it with `["documents_finished"]` and renders exactly what it renders today. `analytics()` calls it with the five fields of D-3. The freshness line follows Status:

- `as_of` present and fresh: the live dot and "Totals published HH:MM UTC".
- `as_of` present and stale: no dot, the same line, and the tinted notice "These totals are more than five minutes old."
- `as_of` null (no row, unreadable JSON, failed read): "No totals available", and every figure is a gap.
- Last run failed: the error notice "The last totals run failed at HH:MM UTC.", shown beside any earlier publication.
- Run unreadable: "Last run: not available". A missing run does not hide valid totals.

The job's private `note` is never read.

### D-5. What each view shows

**The archive and the sky.**

- "What exists": one sentence built from one `SELECT id, kind, state, data FROM projects WHERE state IN ('open', 'paused') ORDER BY kind, id`. It reads "N collections, N checking projects and N detector contests are open." and lists each group's titles, with "Paused" after a paused title. With no rows it says "No project is open yet." If the read throws, it says "Project list not available." and shows no count. A card whose JSON or `title` cannot be read is listed by its `id`. Draft and approved projects are not shown (decision 150: Fred opens projects). The count is the length of the list on the same page, so it is not a second source of a shared total. If row 23 later makes "open projects" a published total, this page switches to it.
- "Every page, once": `pages_known` as "Measured pages".

**The work.**

- "From scans to checked text": five `Readout`s in `.readouts`, in this order. They are "Measured pages" (`pages_known`), "Read once" (`pages_read_once`), "Read twice" (`pages_read_twice`), "Lines waiting for a person" (`lines_waiting`) and "Finished documents" (`documents_finished`). Each readout gives its unit in the detail line: pages, pages, pages, lines, documents. Under them: "Read once and read twice count pages whose readings passed their automatic checks." (P24). The copy never calls them accepted.
- Unread pages: "N of M measured pages are not yet read." with M = `pages_known` and N = `pages_known − pages_read_once`, from the same publication. The line is shown only when both values are numbers and M > 0. With M = 0 it reads "No pages measured yet.". With either value null the line is not shown, because the readouts already show the gap.

**Both views** end with the sentence "More sections open as the work they measure starts." (Open Question 1 a).

### D-6. Every counter at zero, and gaps

| Field | Shown | Empty desk (published 0 or null) | Gap (missing, malformed, failed read) |
| --- | --- | --- | --- |
| `pages_known` | both views | `0`, and "No pages measured yet." | empty value, detail "Not published" |
| `pages_read_once` | work | `0` | same |
| `pages_read_twice` | work | `0` | same |
| `lines_waiting` | work | `0` | same |
| `documents_finished` | work | `0` | same |
| `first_event_at` | no | no history is shown, so "since launch" never appears | not shown |
| `volunteers` | no | no ranking or volunteer figure in the mockup's Analytics | not shown |
| `project_readers_last_seen` | no | a private operating signal ("Note for the integrators") | not shown |

A published `0` prints `0`. A gap prints an empty value with "Not published", as Status does (invariant 2, R100). No share or percentage is drawn in this change, so no division by zero can occur.

### D-7. Performance (P21)

- Server-rendered HTML. No client framework, no chart, no SVG and no page script: page JavaScript is 0 bytes [estimated: plain links and readouts only]. The shell's inline script stays the only script.
- No new asset. It reuses `/assets/v2/site.css` and `/assets/static-pages/v1/pages.css` (7,837 bytes [measured: file size]), both already cached for a year.
- First render requests only the site's own origin. Row 33 owns the injected Cloudflare beacon. This page adds no third-party request.
- Database: one primary-key row of `totals`, one primary-key row of `job_runs`, and one read of `projects`. On a miss each page costs those three reads. The minute job, not the request, computes every shared total (P24).
- Expected cost: the shape of `/status` (Lighthouse 100, LCP 1.0 s, CLS 0, 128 KB, 10 requests [measured: staging 2026-12-02]) plus up to about 3 KB of HTML [estimated: five readouts, a list of up to 23 titles]. The build measures both views on staging (tasks 6).
- No edge cache (Open Question 4 a). The page is `private, no-cache` like Status. Its reads are primary-key reads [measured: `src/desk/totals.ts`, `src/pages/status.tsx`].

### D-8. Invariants

- 2, one source per shared total: every figure is a `totals` field read through `readTotals`, or the project list itself. Gaps are never zero (D-6).
- 3 and 5: the page shows counts only. No reading text, hidden test or hold-out data is shown.
- 6 and 7: no key, link token or secret is read or shown. The job `note` is not read.
- 8 and 11: no easter egg is added. The live dot is the existing `LiveDot` (`green-fireball`, already allowed). The mockup's "We publish that too." line goes with the deferred Unexplained tile.
- 10: no new CSS, so no colour outside the tokens.
- 13: the page shows no points, no ranking and no score. No rule here scores, ranks, pays or punishes anyone.
- P80: no local path or user name in any file.

### D-9. What later rows build on

`readPublication` is the one read for any page that shows totals and their age. Row 23 (Home) is expected to call it too. The follow-up change of Open Question 6 adds the deferred sections, each from the field or record its producer row publishes. The figure ids in D-3 are the checklist.

## Risks

- A page this sparse may read as unfinished. Accepted: decisions 197 and 198 open the site at zero, and an empty chart would be worse (R101). Open Question 1 b is the alternative.
- Rows 09 to 16 and 30 to 32 may publish shapes this map does not foresee. D-3 names only the producer row, never a field, so nothing here needs undoing.
- The project list is counted at request time while Home (row 23) might count open projects elsewhere. D-5 says this page switches to the published total if one appears.
- Parallel rows edit `src/index.tsx` and the screenshot script. Each row edits only its own block or line.

## Rollback

Remove the row 24 block, `src/analytics/` and `test/analytics.test.ts`. `/analytics` falls back to the 404 page. `readPublication` can stay because Status uses it, or it can be inlined back. No data or asset is affected.

## Open Questions for Fred

1. **Sections without a source.** (a) Leave them out, and end each view with "More sections open as the work they measure starts." (b) Draw every mockup section with labelled gaps. Suggested: (a). An empty chart claims a shape that no producer has fixed yet, and it adds bytes to every view.
2. **The view switch.** (a) Two server-rendered views, `/analytics` and `/analytics?view=work`, plain links and no script. (b) One page with both views and a deferred script for the tabs and `#work`, about 700 bytes [estimated: click, arrow keys and fragment handling]. Suggested: (a). It needs no script and costs nothing on P21.
3. **History.** (a) No series and no sparkline until the slice run shows which charts are worth keeping and what they cost. (b) Add an hourly snapshot table now. Suggested: (a). Nothing would fill it before launch (decision 197 discards staging data), and a table "for later" is what the rules forbid.
4. **Edge cache.** (a) None, like Status. (b) Cache anonymous, cookie-free 200 responses for up to 60 seconds [estimated: the minute publication interval]. Suggested: (a). The reads are three small primary-key or small-table reads. Revisit only if staging shows the page slow.
5. **Definitions for later tiles (answer when rows 09 and 11 land).** "Pages read today": (a) distinct pages with a reading that passed its checks since 00:00 UTC; (b) readings, counting both passes. "People who settled a line in the last hour" (174b): (a) distinct people who closed a line with a final decision, leaving out returns with `neither` and known-answer check lines; (b) everyone who recorded any decision. Suggested: (a) and (a). Each counts finished work once, and `decideLine` records `line_settled` even for a return [measured: `src/desk/reading.ts`].
6. **Who adds the deferred sections.** (a) One follow-up change after the first slice run (row 15), adding every section whose producer has merged. (b) Each producer row adds its own section to this page. Suggested: (a). One owner keeps the page coherent, and rows 09 to 14 keep their scope.
