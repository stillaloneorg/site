## Why

The main menu links to Analytics, but `/analytics` answers the 404 page today. The approved mockup (decision 166) is a mission-control page of about 77 figures: 42 on "The archive and the sky" and 35 on "The work" (`12-plan/data-inventory/figures.md`, ANLA and ANLW). On `main` (`0a7a5d6`) the data behind almost all of them does not exist yet. The minute job publishes eight shared totals (`src/desk/totals.ts`), the registry holds the projects (`migrations/0002_registry.sql`), and nothing keeps a history. Rows 09 to 14 are not built, and the first slice run (row 15) has not happened. P91 brings this proposal forward anyway. So this change builds the page with the figures that have one real source today and leaves every other section out until its producer exists. The page does not draw empty charts.

## What Changes

- **One route:** `GET /analytics` in the shell, with Analytics marked current in the menu. Two views, "The archive and the sky" (default) and "The work" (`?view=work`), switched by plain links in the existing `.subnav` style. No page script (Open Question 2).
- **Ship now, from sources that exist on `main`:**
  - Both views: when the totals were last published, in UTC, with the live dot while fresh, the five-minute stale notice and a failed last run. These are Status's rules, and the read moves into one shared function.
  - The archive view, "What exists": the open and paused projects in the registry, grouped as collections, checking projects and detector contests. Titles and the count of each group come from the same read of `projects`.
  - The archive view, "Every page, once": the number of measured pages (`pages_known`), as text.
  - The work view, "From scans to checked text": measured pages, pages read once, pages read twice, lines waiting for a person, and finished documents (`pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished`). The unread pages are shown as "N of M measured pages are not yet read" when M is above 0.
  - One plain sentence on each view: "More sections open as the work they measure starts." (Open Question 1).
- **Every other section waits.** These are the six headline tiles, the stamp strip, the atlas and holdings, the walls, the sky maps and grids, the collection rivers, the 24-hour dial, the queues and their ages, the families, the live feed and the pace chart. None is rendered (Open Question 1). `design.md` D-3 maps each mockup figure to its one source or its producer row. The sections are added later by one follow-up change after the first slice run (Open Question 6).
- **No migration, no new total, no history table, no new asset, no script.** The page reads one row of `totals` and one of `job_runs` by primary key, plus the small `projects` table.

Left out: every figure whose producer is not merged, any history or sparkline (Open Question 3), an edge cache (Open Question 4), and a gallery specimen, because the page adds no shared component.

## What Fred should know

- With every counter at zero, the page shows little: the publication time, the open projects (on staging, `br-an`), and five counts at 0. Everything else appears once its producer row lands. That is the honest state of the work under decisions 197 and 198.
- "People who settled a line in the last hour" (decision 174b) needs the settle queue (row 11). Until then the tile is not shown. Open Question 5 asks which closings count.
- A follow-up change after row 15 brings the deferred sections. Its size depends on what rows 09 to 16 and 30 to 32 actually publish.

## Capabilities

### New Capabilities

- `analytics-page`: the `/analytics` page, its two views, the figures it shows today and its rules for gaps, zeros and stale totals.

### Modified Capabilities

None. Status keeps its behaviour and its requirements. Only its read moves into a function that both pages call (D-4).

## Impact

- **New files:** `src/analytics/page.tsx`, `test/analytics.test.ts`.
- **Edits outside the new files:**
  - `src/index.tsx`: one `// row 24` block with the import and `app.get("/analytics", analytics)`.
  - `src/pages/status.tsx`: the totals and job-run read and the stale test move into an exported `readPublication(db)`. Its two callers are `status` and `analytics`. Status renders the same HTML.
  - `scripts/gallery-screenshots.sh`: two captures, `/analytics` and `/analytics?view=work`.
- **Not touched:** `src/desk/`, `src/registry/`, `migrations/`, `wrangler.jsonc`, `public/` (no new asset), `src/design/` (no new component, no gallery specimen), `test/design.test.ts`, the other tests.
- **Database:** no migration. Reads are `totals` and `job_runs` by primary key, and `projects` filtered by `state` (a registry table of tens of rows [estimated: mockup ANLA-10 shows 6 collections and 17 sky projects open]).
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 (totals), 05 (registry) and 25 (Status, `staticPage`), all on `main`.
- **Parallel rows (P91):** 19, 22, 28 and 33 also add `// row NN` blocks to `src/index.tsx` and captures to the screenshot script. Whichever merges second rebases and runs both rows' tests.
