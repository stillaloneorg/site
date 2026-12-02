## Why

The main menu links to Analytics, but `/analytics` answers the 404 page today. The approved mockup (decision 166) is a mission-control page of about 77 figures: 42 on "The archive and the sky" and 35 on "The work" (`12-plan/data-inventory/figures.md`, ANLA and ANLW). On `main` (`0a7a5d6`) the data behind almost all of them does not exist yet. The minute job publishes eight shared totals (`src/desk/totals.ts`), the registry holds the projects (`migrations/0002_registry.sql`), and no Analytics time series is published. Rows 09 to 14 are not built, and the first slice run (row 15) has not happened. P91 brings this proposal forward anyway. So this change builds the page with the figures that have one real source today and leaves every other section out until its producer exists. The page does not draw empty charts.

## What Changes

- **One route:** `GET /analytics` in the shell, with Analytics marked current in the menu. Two views, "The archive and the sky" (default) and "The work" (`?view=work`), switched by two plain links drawn as the mockup's segmented control. No page script (Question 2).
- **Freshness, shared with Status:** the totals read, the job-run read, the stale rule and the UTC format move into one exported `readPublication(db, requested)` in `src/pages/status.tsx`. Status's output does not change.
- **Ship now and what waits:** listed below and mapped figure by figure in `design.md` D-3.
- **No migration, no new total, no history table and no script.** There is one small new stylesheet, `public/assets/analytics/v1/analytics.css`, for the view switch (about 900 bytes [estimated: the mockup's `.seg` rules rewritten for links]).

## Ship now, and what waits

Ships in this change, from sources on `main`:

- Both views: "Totals last published" in UTC with the live dot while fresh, the five-minute stale notice and the failed last run (ANLA-02). Source: `totals.as_of` and `job_runs`.
- The archive view, "What exists": the registry's open and paused projects by title, grouped as collections, checking projects and detector contests, each labelled Open or Paused (ANLA-10 and ANLA-21, without counts or sizes). Source: `projects`.
- The archive view, "Every page, once": measured pages (ANLA-22). Source: `pages_known`.
- The work view, "From scans to checked text": measured pages, read once and read twice (pages), then lines waiting for a person and finished documents (ANLW-01, ANLW-02 in part, ANLW-08, and the site-wide line count of ANLW-30). It also shows the unread pages line. Sources: `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished`.
- One sentence closing each view: "More sections open as the work they measure starts." (Question 1).

Left out until the producer row lands. Nothing below is rendered, and no field for any of it is promised yet in `src/desk/totals.ts`:

- Night stamp (ANLA-03): row 14.
- Pages read today (ANLA-04): row 09.
- Lines settled today, and people who settled a line in the last hour (ANLA-05, ANLA-08, decision 174b): row 11.
- Sky checks today and Unexplained (ANLA-06, ANLA-09): row 30.
- Agents working, the switch count, agents by family and session rows (ANLA-01, ANLA-07, ANLW-31 to 33): rows 23 and 10, and row 21 for the live-view switch (decision 175).
- Open-project counts, corpus sizes and contest rounds (the rest of ANLA-10 and ANLA-21): the minute publication or row 23, and rows 16, 30 and 32.
- Catalogue, atlas, holdings and size key (ANLA-11 to 13, 15 to 18, 42): row 16.
- Needed most and Needed now (ANLA-14, ANLW-07): row 11.
- Plate map and outcomes (ANLA-19, ANLA-20): row 30.
- Page walls, inset, loupe and legends (ANLA-23 to 28, ANLW-09, 10, 12): row 16.
- Collections by share finished (ANLA-29): rows 13 and 16.
- Languages translated (ANLA-30): row 12.
- Holder kinds, rivers and empty channels (ANLA-31 to 33, ANLW-03, 05): row 16.
- Document years (ANLA-34): rows 16 and 13.
- Sun, Mars and Moon coverage (ANLA-35 to 39): row 30, with rounds from row 32 after row 31.
- Pace since launch (ANLA-40, ANLA-41): history (Question 3) and rows 13, 14 and 30.
- Scan available, translated, published and stamped stages (rest of ANLW-02): rows 16, 12, 13 and 14.
- River dots, "Just now" and the live feed (ANLW-04, 11, 34): row 23.
- Science river and sky grids (ANLW-06, 14 to 21): row 30. Contest chips (ANLW-22): row 32 after 31.
- Scale bar of measured against stated and claimed pages (ANLW-13): row 16.
- Dial, hourly series, weekday grid and family shares (ANLW-23 to 26, 28, 29, 35): history and rows 09, 11, 12, 14 and 30.
- Queue ages and the per-queue breakdown (ANLW-27, rest of ANLW-30): rows 09, 11, 12 and 30.

Also left out: an edge cache (Question 4) and a gallery specimen, because the page adds no shared component.

## What Fred should know

- With every counter at zero, the page shows little: the publication time, the open projects (on staging, `br-an`), and five counts at 0. Everything else appears once its producer row lands. That is the honest state of the work under decisions 197 and 198.
- The view switch keeps the mockup's segmented look, but it is two links that reload the page rather than tabs (Question 2).
- "People who settled a line in the last hour" (174b) needs the settle queue (row 11). Question 5 is decided (P100, "174a"): distinct people who closed a line with a final decision, leaving out returns with `neither` and known-answer check lines; "Pages read today" counts distinct pages with a checked reading since 00:00 UTC.
- The deferred sections come back in one follow-up change after the first slice run (Question 6).
- Two departures from the prompt, by choice: `first_event_at` ("No history yet", "since launch") is not shown because this change draws no history (D-6), and the work view gets a new heading, "From scans to checked text", because the mockup's own heading sits over a deferred chart (D-5).

## Capabilities

### New Capabilities

- `analytics-page`: the `/analytics` page, its two views, the figures it shows today and its rules for gaps, zeros and stale totals.

### Modified Capabilities

None. Status keeps its requirements. Only its read moves into a function that both pages call (D-4).

## Impact

- **New files:** `src/analytics/page.tsx`, `public/assets/analytics/v1/analytics.css`, `test/analytics.test.ts`.
- **Edits outside the new files:**
  - `src/index.tsx`: one `// row 24` block with the import and `app.get("/analytics", analytics)`.
  - `src/pages/status.tsx`: `readPublication(db, requested)` and `utc` exported. The callers of `readPublication` are `status` and `analytics`. Status renders the same HTML.
  - `scripts/gallery-screenshots.sh`: two captures, `/analytics` and `/analytics?view=work`, because each view is its own response.
- **Not touched:** `src/desk/`, `src/registry/`, `migrations/`, `wrangler.jsonc`, `public/_headers`, `public/assets/v2/`, `public/assets/static-pages/`, `src/design/` (no new component, no gallery specimen), `test/design.test.ts` and the other existing tests.
- **Database:** no migration. Reads per request: `totals` and `job_runs` by primary key, and on the archive view only, `projects` filtered by `state`. `projects` is a small registry table, so its scan is a documented exception in D-7, measured on staging.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 (totals), 05 (registry) and 25 (Status, `staticPage`), all on `main`.
- **Parallel rows (P91):** 19, 22, 28 and 33 also add `// row NN` blocks to `src/index.tsx` and captures to the screenshot script. Whichever merges second rebases and runs both rows' tests.
