## Context

Row 24 adds Mission control, the Analytics page of the approved round-2 mockup (`13-design/round2/analytics.html`, decision 166). It reads rows 03, 05 and 25 and changes none of their behaviour. The facts below were read on `main` at `0a7a5d6` (rows 01 to 08, 25 and 26). Rows 09 to 14 are not built. The first slice run (row 15) has not happened. P91 starts this proposal ahead of it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| The menu already links Analytics to `/analytics`. No handler exists, so the row 25 404 page answers. | `src/design/shell.tsx`, `src/index.tsx` | This row adds the handler (D-1). |
| `totals` keeps one row (`id = 1`) with `as_of` and a JSON `data`. The minute job replaces it. No earlier publication is kept. Events are timestamped and append-only, and the nightly export copies them, but no Analytics series is published. | `migrations/0001_desk.sql`, `src/desk/totals.ts`, `src/desk/export.ts` | No chart over time is drawn (Question 3). |
| The eight published totals are `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished`, `volunteers`, `project_readers_last_seen` and `first_event_at`. `readTotals(db, requested)` returns `null` for any value it cannot read and `as_of = null` when the row is missing or the read fails. It never returns `0` for a gap. `pages_read_once` counts every unit not in `not_started`, so it includes the pages read twice. | `src/desk/totals.ts`, `add-event-log-and-records/specs/shared-totals/spec.md` | The page reads totals only through `readTotals` (D-4). The copy says read twice is part of read once (D-5). |
| Status reads `readTotals`, then `job_runs` (`last_attempt`, `outcome`) for `job = 'totals'`. It calls totals stale when `now() - as_of > STALE_AFTER_SECONDS` (300) and prints times as `YYYY-MM-DD HH:MM UTC` through `utc()`. It shows the live dot only while fresh and a failed run with its own time. | `src/pages/status.tsx` | Both pages share one read, one stale rule and one format (D-4). |
| `staticPage` renders `Shell` with the cookie theme, the menu label and the signed-in person, links `/assets/static-pages/v1/pages.css`, and sends `Cache-Control: private, no-cache` on 200. On signed-in requests the session middleware reads the account and sets `private, no-store`. | `src/pages/page.tsx`, `src/accounts/session.ts` | Analytics uses `staticPage` unchanged (D-2). |
| `projects` has `id` (primary key), `kind` (`collection`, `checking`, `contest`), `state` (`draft`, `approved`, `open`, `paused`) and `data`, the validated registry card with a `title`. There is no index on `state`. Production's registry is empty. Staging has `br-an`. | `migrations/0002_registry.sql`, `src/registry/validate.ts`, P64, P76 | "What exists" lists open and paused projects (D-5). The scan is a documented small-table read (D-7). |
| `.readouts` is a three-column grid, and `.ro:first-child` drops the left rule. The signed-in shell already renders a `.subnav` "Your account". The site-shell contract lets only the two main-menu copies carry `aria-current` on a link. | `public/assets/v2/site.css`, `src/design/shell.tsx`, `add-design-system/specs/site-shell/spec.md` | Readouts go in groups of at most three (D-5). The view switch gets its own small stylesheet and marks the shown view on a non-link (D-2). |
| The shell's own inline script is at most 1,024 bytes. Docs and Roadmap add one deferred page script each. | `add-design-system/specs/site-shell/spec.md`, `src/pages/docs.tsx`, `src/pages/roadmap.tsx` | Analytics adds no script (D-2, D-7). |
| On staging, `/status` scored 100 in mobile Lighthouse with LCP 1.0 s, CLS 0, 10 requests and 128 KB transferred [measured: `14-panel/research/20261202-staging-rows-25-26/README.md`]. Every deployed page also requests Cloudflare's injected beacon, which the Worker does not emit and row 33 settles. | staging check of 2026-12-02 | Analytics has the shape of Status (D-7). |

Planning sources read: `12-plan/{00-brief,plan-final}.md` (row 24, "Note for the integrators"); `12-plan/24-prompt-add-analytics-page.md`; `12-plan/data-inventory/{figures,sources,freshness,gaps}.md`; `12-plan/walkthrough/results.md` (R098, R100, R101, R106, R107); `13-design/round2/analytics.html`, `spec-round2.md`, `spec-round3.md`, both Fred review notes of 2026-11-30; `13-design/screens/spec-analytics.md`; `08-brainstorm/decisions-2026-11-28.md` (150, 166, 174, 175, 176, 182, 197, 198, 205); `14-panel/decisoes.md` (P21, P24, P78, P80, P91, P92, P95); `14-panel/comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: a visitor reaches `/analytics` and sees, truthfully, what exists and how far the work has gone. A published zero reads 0, an unread value reads as a gap, and stale totals say so. The page keeps the P21 budget with no script.

Non-goals: any figure without a merged producer, history, sparklines, live motion, a cache layer, a new total, a migration, and a redesign of the mockup.

## Decisions

### D-1. Route and where it lives

`src/analytics/page.tsx` exports `analytics(c)`. A `// row 24` block in `src/index.tsx`, placed before the row 25 block, imports it and registers `app.get("/analytics", analytics)`. Row 25's router and 404 handler are untouched. The query parameter `view` selects the view: `work` gives "The work", and anything else, or nothing, gives "The archive and the sky". The archive view is the default, as Fred asked ("Default to 'The archive and sky'", review notes 2026-11-30). Rejected: routing through `src/pages/routes.tsx`, which is row 25's file.

### D-2. Rendering, headers and the view switch

The handler calls `staticPage(c, { title: "Analytics", current: "Analytics" }, …)`. That gives the shell, the theme cookie, the account header, and `private, no-cache` when signed out. The session middleware sets `private, no-store` when signed in. The content starts with a link to `/assets/analytics/v1/analytics.css`, after `pages.css`. The page has one `h1`, "Mission control".

Under the `h1`, `<nav class="seg" aria-label="Analytics views">` holds the two views. The view not shown is a link (`/analytics` or `/analytics?view=work`). The view shown is a `<span aria-current="true">` with the same label. Under the site-shell contract only the main-menu copies may carry `aria-current` on a link, so the shown view is not a link. `analytics.css` restyles the mockup's segmented control (`analytics.html` `.seg`, round 2) for an `a` and a `span`. It uses tokens only and holds about 900 bytes [estimated]. The mockup's `--hair` is not a token on `main` and becomes `--angel-hair`; every `var()` in the file must name a token of `public/assets/v2/tokens.css`. Both views work without JavaScript because each one is its own server response. Departure from the mockup: the switch reloads the page instead of swapping tabs in place, and arrow-key switching is dropped (Question 2).

### D-3. Every mockup figure, its one source, and what ships

Each figure has one source. A figure without a merged source is not rendered (Question 1). The ids are those of `12-plan/data-inventory/figures.md`. Repeats are given together. "Freshness" is how old the value may be before the stale notice shows.

| Figures | Source | Unit, window, freshness | Gap text | In this change |
| --- | --- | --- | --- | --- |
| ANLA-02 | `totals.as_of`, `job_runs` (`totals`) | time, current, 300 s | "No totals available", "Last run: not available" | Shipped (D-4). The mockup's ticking seconds counter is replaced by the publication time. |
| ANLA-10, ANLA-21 (titles and states) | `projects` (`state`, `kind`, `data.title`) | projects, current, read per request | "Project list not available." | Shipped without counts or sizes (D-5). |
| ANLA-22 = ANLW-08 | `pages_known` | pages, current, 300 s | empty value, "Not published" | Shipped on both views. |
| ANLW-01, ANLW-02 (measured, read once, read twice, waiting lines, finished documents), ANLW-30 (site-wide line count only) | `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished` | pages, pages, pages, lines, documents; current; 300 s | empty value, "Not published" | Shipped (D-5). |
| Unread line (ANLW-08's "N in M still unread") | `pages_known − pages_read_once`, same publication | pages, current, 300 s | "Unread pages: not published." | Shipped (D-5). |
| ANLA-01 = ANLA-07 = ANLW-31; ANLW-32, 33 | none | | | Rows 23 and 10, and row 21 for the live-view switch. One observation of distinct unheld agents with an unexpired, unreturned lease (F-06, F-18), not a count of leases. |
| ANLA-03 | none | | | Row 14. Its Open Question 5 may give block height only, so block time stays open. |
| ANLA-04 | none | | | Row 09. Distinct pages with a reading that passed its checks since 00:00 UTC (Question 5 (a)). |
| ANLA-05, ANLA-08 | none | | | Row 11. Distinct people who closed a line with a final decision in the rolling hour ending at `as_of`, leaving out returns with `neither` and known-answer check lines (decision 174b, Question 5 (a)). |
| ANLA-06, ANLA-09, ANLA-19, ANLA-20, ANLA-35 to 39, ANLW-06, ANLW-14 to 21 | none | | | Row 30. Each final unexplained candidate counts once (F-09). Rounds (ANLW-22, parts of ANLA-21 and 36) come from row 32 after row 31. |
| ANLA-11 to 13, 15 to 18, 42; ANLW-13 | none | | | Row 16. Measured, stated and claimed sizes are never summed (decision 182). |
| ANLA-14 = ANLW-07 | none | | | Row 11. Queues by collection with their oldest item. |
| ANLA-23 to 28, ANLW-09, 10, 12 (ANLA-28 = ANLW-12) | none | | | Row 16. Row 16 promises neither scan availability nor exclusive page-state counts. A cumulative milestone cannot colour exclusive states. |
| ANLA-29 | none | | | Rows 13 and 16. |
| ANLA-30 | none | | | Row 12. Its Question 3 covers pending counts and waits only. Completed pages by language await a handoff. |
| ANLA-31 to 34, ANLW-03, 05 | none | | | Row 16, with row 13 for document years. |
| ANLA-40, ANLA-41 | none | | | History (Question 3) and rows 13, 14 and 30. Adding Sun days to plate candidates gives no valid "planned sky" share, so that line is not drawn even then. |
| ANLW-04, 11, 34 | none | | | Row 23's public event feed. |
| ANLW-23 to 26, 28, 29, 35 | none | | | History and rows 09, 11, 12 and 30, plus row 14 for the stamp mark on the dial and the hourly series. |
| ANLW-27, rest of ANLW-30 | none | | | Rows 09, 11, 12 and 30. |

No figure is computed by this page from raw records. The unread line subtracts two values of the same publication. It is a reading of those two totals, not a second count.

### D-4. One read and one format, shared with Status

`src/pages/status.tsx` exports `utc` and a new `readPublication(db, requested)`. The function calls `readTotals(db, requested)` once, reads `job_runs` for `totals` by primary key in a `try`, and returns `{ as_of, values, run, fataMorgana }`. `fataMorgana` is `as_of !== null && now() - as_of > STALE_AFTER_SECONDS`. `status()` calls it with `["documents_finished"]` and renders exactly what it renders today. `analytics()` calls it with the five fields of D-3. The freshness lines reuse Status's words and format:

- Fresh: the live dot and "Totals last published: YYYY-MM-DD HH:MM UTC".
- Stale: no dot, the same line, and the tinted notice "These totals are more than five minutes old."
- `as_of` null (no row, unreadable JSON, failed read): "No totals available", and, as on Status, no readout and no unread line are drawn. "Not published" is kept for a single value missing from a readable publication. The project list is unaffected.
- Last run failed: the error notice "The last totals run failed at YYYY-MM-DD HH:MM UTC.", shown beside any earlier publication.
- Run unreadable: "Last run: not available". A missing run does not hide valid totals.

The job's private `note` is never read.

### D-5. What each view shows

**The archive and the sky.**

- "What exists": one read, `SELECT id, kind, state, data FROM projects WHERE state IN ('open', 'paused') ORDER BY kind, id`, run only on this view. The projects are listed under three headings, Collections, Checking projects and Detector contests, a heading shown only when it has a project. Each title carries "Open" or "Paused", as Roadmap labels them. With no rows the section says "No project is open yet." If the read throws, it says "Project list not available." A card whose JSON or `title` cannot be read is listed by its `id`. Draft and approved projects are not shown (decision 150). No count is printed: "how many projects are open" is a shared figure (F-08, also on Home), and it belongs in the minute publication or with row 23, not in a request-time count.
- "Every page, once": one `Readout`, "Measured pages", unit pages.

**The work.**

Both views put their content in the site's `.wrap`, not the 72-character `.text-page` column, so the readout labels have the full grid width.

- "From scans to checked text" (a heading this change adds; the mockup's work tab opens with a sentence over a chart that is deferred): two `.readouts` groups, so that no group has more than the grid's three columns. The first group is pages: "Measured pages" (`pages_known`), "Read once" (`pages_read_once`), "Read twice" (`pages_read_twice`). The second is "Lines waiting for a person" (`lines_waiting`, unit lines) and "Finished documents" (`documents_finished`, unit documents). Under them: "Read once and read twice count pages whose readings passed their automatic checks. Pages read twice are also counted as read once." (P24). The copy never calls them accepted.
- The unread line, from the same publication:
  - `pages_known` > 0 and both values numbers: "N of M measured pages are not yet read." with M = `pages_known` and N = `pages_known − pages_read_once`.
  - `pages_known` = 0: "No pages measured yet."
  - Either value null: "Unread pages: not published."

**Both views** end with "More sections open as the work they measure starts." (Question 1 a).

Numbers print with comma thousands separators (`1,234`), as in the mockup. Status keeps its own output, so the same `documents_finished` can read `1234` there; accepted, and noted for row 23 if Home shares the helper.

### D-6. Every counter at zero, and gaps

| Field | Shown | Published 0 | Gap (value missing or malformed in a readable publication) |
| --- | --- | --- | --- |
| `pages_known` | both views | `0`, and "No pages measured yet." on The work | empty value and "Not published"; "Unread pages: not published." |
| `pages_read_once` | The work | `0` | empty value and "Not published"; "Unread pages: not published." |
| `pages_read_twice` | The work | `0` | empty value and "Not published" |
| `lines_waiting` | The work | `0` | same |
| `documents_finished` | The work | `0` | same |
| `first_event_at` | no | | |
| `volunteers` | no | | |
| `project_readers_last_seen` | no | | |

A published `0` prints `0`. A gap prints an empty value with "Not published", as Status does (invariant 2, R100). `first_event_at` dates "since launch" (decision 182). This change draws no history, so the phrase and its "No history yet" state appear nowhere. They come with the first series (Question 3). `volunteers` is not an Analytics figure in the mockup. `project_readers_last_seen` is an operating signal for the integrators ("Note for the integrators"), not a public figure.

### D-7. Performance (P21)

- Server-rendered HTML. No client framework, no chart, no SVG and no page script: Analytics adds 0 bytes of JavaScript [estimated: plain links and readouts only]. The shell's inline script is unchanged.
- One new stylesheet, `/assets/analytics/v1/analytics.css`, about 900 bytes [estimated], cached for a year under the existing `/assets/*` header. Otherwise it reuses `/assets/v2/site.css` and `/assets/static-pages/v1/pages.css` (7,837 bytes [measured: file size]).
- The Worker's HTML requests only its own origin. The deployed page still carries Cloudflare's injected beacon until Fred and row 33 settle it. This row's staging check records it and does not count it against this page.
- Database: `totals` and `job_runs` by primary key on both views, plus the `projects` read on the archive view. `projects` has no index on `state`, so that read scans the table. The P21 rule forbids waiting on a scan of a large table. `projects` holds one row per registry project, and each one is opened by Fred (decision 150), so tens of rows [estimated: the mockup shows 6 collections and 17 sky projects open]. The staging run records the query plan and rows read. An index is added only if that measurement shows a cost. Signed-in requests add the session middleware's own account read.
- Expected cost: the shape of `/status` (Lighthouse 100, LCP 1.0 s, CLS 0, 128 KB, 10 requests [measured: staging 2026-12-02]) plus one small stylesheet and up to about 3 KB of HTML [estimated: five readouts and a list of up to 23 titles].
- No edge cache (Question 4 a), like Status.

### D-8. Invariants

- 2, one source per shared total: every figure is a `totals` field read through `readTotals`, or the project list itself, which prints no count. Gaps are never zero (D-6).
- 3 and 5: counts only. No reading text, hidden test or hold-out data is shown.
- 6 and 7: no key, link token or secret is read or shown. The job `note` is not read.
- 8 and 11: no easter egg is added. The live dot is the existing `GreenFireball`. The mockup's "We publish that too." line belongs to the deferred Unexplained tile.
- 10: `analytics.css` uses tokens only and passes the existing colour-literal check in `test/design.test.ts`.
- 13: the Analytics figures include no points, no ranking and no score. The shell's account header shows the signed-in person's own points as on every page. No rule here scores, ranks, pays or punishes anyone.
- P80: no local path or user name in any file.

### D-9. What later rows build on

`readPublication` is the one read for any page that shows totals and their age. Row 23 (Home) is expected to call it too. The follow-up change of Question 6 adds the deferred sections, each from the field or record its producer row publishes. The figure ids in D-3 are the checklist.

## What may change after the first slice run

"Note for the integrators" names three waits that can hold the counters at zero: pages waiting for a second reader, by model family (row 09); settled originals waiting for English (row 12); and when the project's readers were last seen (`project_readers_last_seen`, where null means unknown). The slice may show which of them the public page should explain. Captions, costs and the follow-up's scope are revised from that evidence. Staging data is discarded before launch (decision 197), so no history carries over.

## Risks

- A page this sparse may read as unfinished. Accepted: decisions 197 and 198 open the site at zero, and an empty chart would be worse (R101). Question 1 b is the alternative.
- Rows 09 to 16 and 30 to 32 may publish shapes this map does not foresee. D-3 names only the producer row, never a field, so nothing here needs undoing.
- The `projects` scan grows with the registry. It is measured on staging (D-7), and an index is one migration away.
- Parallel rows edit `src/index.tsx` and the screenshot script. Each row edits only its own block or line.

## Rollback

Remove the row 24 block, `src/analytics/`, `public/assets/analytics/v1/`, the two screenshot entries and `test/analytics.test.ts`. `/analytics` falls back to the 404 page. `readPublication` can stay because Status uses it, or it can be inlined back into `status()`. No data is affected.

## Answers

Fred approved the proposal on 2026-12-02 with every suggested answer (P100, "174a": option (a) on all, and (a) and (a) on question 5), in the chat of S-033, recorded in `14-panel/decisoes.md`. Every suggested answer was the design's default, so nothing else above changes; question 5's two definitions are now written into D-3 (ANLA-04, ANLA-05 and ANLA-08). Each question is kept with its options and the chosen one marked.

1. **Sections without a source.** (a) Leave them out, and end each view with "More sections open as the work they measure starts." (b) Draw every mockup section with labelled gaps. Suggested: (a). An empty chart claims a shape that no producer has fixed yet, and it adds bytes to every view. **Chosen: (a)** ("174a").
2. **The view switch.** (a) Two server-rendered views, `/analytics` and `/analytics?view=work`, drawn as the mockup's segmented control, with no script. The switch reloads the page, and arrow-key switching is dropped. (b) One page with both views and a deferred script for in-place tabs, arrow keys and `#work`, about 700 bytes [estimated: click, arrow keys and fragment handling]. Suggested: (a). It costs no script and nothing on P21. **Chosen: (a)** ("174a").
3. **History.** (a) No series and no sparkline until the slice run shows which charts are worth keeping and what they cost. (b) Add an hourly snapshot table now. It would need a producer in the minute job, one row per UTC hour, the source time of each sample, retry and missed-sample handling (a missed hour stays a gap; later events cannot recover a queue depth), retention, and a place in the nightly export. Suggested: (a). Nothing would fill it before launch (decision 197 discards staging data), and a table "for later" is what the rules forbid. **Chosen: (a)** ("174a").
4. **Edge cache.** (a) None, like Status. (b) Cache signed-out, cookie-free 200 responses for up to 60 seconds [estimated: the minute publication interval]. Signed-in, Access-protected and failed responses stay out of the shared cache. Suggested: (a). The reads are two primary-key reads and one small-table read. Revisit only if staging shows the page slow. **Chosen: (a)** ("174a").
5. **Definitions for later tiles (applied when rows 09 and 11 land).** "Pages read today": (a) distinct pages with a reading that passed its checks since 00:00 UTC; (b) readings, counting both passes. "People who settled a line in the last hour" (174b): (a) distinct people who closed a line with a final decision in the hour ending at the publication time, leaving out returns with `neither` and known-answer check lines; (b) everyone who recorded any decision. Suggested: (a) and (a). Each counts finished work once. `decideLine` records `line_settled` even for a return [measured: `src/desk/reading.ts`], so the exclusion must be explicit. **Chosen: (a) and (a)** ("174a").
6. **Who adds the deferred sections.** (a) One follow-up change after the first slice run (row 15), adding every section whose producer has merged. (b) Each producer row adds its own section to this page. (c) This row also extends the minute job now with an "agents working" total, agreed with row 23. Suggested: (a). One owner keeps the page coherent, rows 09 to 14 keep their scope, and (c) adds a total before any agent can work. **Chosen: (a)** ("174a").

## Open Questions for Fred

None. Questions 1 to 6 are answered above.

## Cross-review of the draft

Astra high (Codex, read-only) said "reject", with 18 findings. Gemini Neon high (Antigravity) said "approve with changes", with 15 findings. Both reviewed the draft of 2026-12-02 (`e3f8504`). All findings were applied in one round, except these:

- Refused: an index or a primary-key lookup for `projects` (Astra 1, Neon 2). The table is small, and there is no fixed list of ids to look up. D-7 records the exception, and staging measures the plan and the rows read.
- Refused: showing `first_event_at` as "No history yet" or "Since …" (Astra 3, Neon 5). This change draws no history, so there is nothing for that state to describe (D-6). It comes with the first series.
- Refused: a gallery specimen (Astra 10). The page adds no shared component. Kept: two screenshot captures, one per view.
- Refused: a captioned table instead of readouts (Astra 11). The readouts follow Status and carry visible labels and units.
- Refused: asserting a single publication read per response (Astra 14). The shared function makes it structural.
- Changed: paused projects are no longer counted as open (Astra 2, Neon 1), and no project count is printed at all. Readouts are split into groups of at most three instead of adding CSS for five (Neon 4). The view switch gets the mockup's segmented look in one small stylesheet, and it marks the shown view on a non-link to keep the site-shell rule on `aria-current` (Astra 11, Neon 10).

## Final-text review

Fable (read-only) found 1 blocker, 4 should-fix and 5 nits in the text at `2775161`. Fixed in one commit:

- Blocker: an exact 300-second boundary cannot be tested without a faked clock, so the scenario now uses 299 and 301 seconds.
- An unreadable publication now draws no readout, as Status does, instead of five "Not published" readouts.
- The mockup's `--hair` maps to `--angel-hair`, and a task checks every `var()`.
- Two departures from the prompt are stated in "What Fred should know".
- The wrapper is named, and the screenshot slugs are given.

Left as nits: a negative unread count from hand-edited data (the minute job cannot produce one), the extra stylesheet request (Question 2 decides it), and the two number formats (noted in D-5).
