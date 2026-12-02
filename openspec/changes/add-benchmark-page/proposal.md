## Why

Volunteers choose which model their agent runs, and row 09 pairs a second reader from a different owner and family. Both need the measured answer to one question: which two models are rarely wrong in the same way, and how much work their disagreements send to a person. The benchmark has that answer for 30 project rows (ten models at low, medium and high effort, three complete runs each, 90 runs [measured: `11-benchmark/build/scoreboard-latest/rows.json`, `11-benchmark/status.md`]). It lives only in iCloud. `agents.txt` section 5 already links `{origin}/benchmark`, which answers 404 until this row (P47). Decisions 89 and 91 make the benchmark page part of the first release; 158, 161, 162 and 167 approve its pairs-first layout with real results labelled preliminary and "Save as image" on each chart.

## What Changes

- **`GET /benchmark`**, rendered on the server from one committed data file, with no D1 query for anonymous visitors, no live fetch and no page JavaScript. It follows the approved mockup's section order, pairs first, under a sticky "UAP-Bench v1 · preliminary" sub-header. Every figure comes from the data file; every absent measure reads "not measured yet", and a measured zero reads 0.
- **One data file, `src/benchmark/data.json`**, made by `scripts/import-benchmark.ts` from three upstream files: `rows.json`, `pairs.json` and `status.md`. It copies only the page fields, drops smoke rows and their pairs, records each source's name and SHA-256 over its original bytes, validates the version and every pair reference before it writes, and gives byte-identical output for the same input. One refresh is one commit.
- **Rules printed and applied**: rank only rows with three complete runs; rows whose 95% ranges overlap the bracket leader's range share one rank range; one tick per run; spreads above 1.5 points flagged; every numeric axis starts at zero; "12% character error = 0" at the reading floor; pair rates shown only past 3,000 word positions over at least ten documents; the imported red mark on every chart; no reader recommended. Today's suggestion line: "No measured model is free of invented text yet."
- **Save as image**: each of ten charts (the empty money chart included, decision 161) has a same-origin link, `GET /benchmark/chart/<id>.svg`, that renders the same chart function with the same selection as a standalone SVG, carrying the imported version ("UAP-Bench v1"), the preliminary label, units, its own run basis and the logo, and no easter-egg name.
- **GET controls** for the approved selections: model on the pairs chart, effort on the per-model sections, column and direction on the full table.
- **Design tokens v2**: `public/assets/v2/tokens.css` copies v1 and adds provider, red-mark and heat colours for both themes; `Shell` links v2. Page rules live in `public/assets/v1/benchmark.css`, without colour literals.

Not built here: harness publication, scorer changes, new result fields, document-resampled pair intervals and cleared excerpts (all upstream, in `stillaloneorg/benchmark`); model runs, Gemini, the B2 audit; desk pairing (row 09); community rows; a submission service; share-image presets ("Made to be posted" was removed by decision 161); edge caching of the HTML.

## What Fred should know

- One file outside the prompt's boundary changes by one line: `wrangler.jsonc` gains `"binding": "ASSETS"` on its existing `assets` block, so the SVG download can inline the token colours and stay true to invariant 10 offline (D-7). That is Open Question 6.
- 28 of 30 rows have run spreads above 1.5 points [measured: `rows.json`, `combined_max - combined_min`], so the "unstable" flag marks almost every row today.
- The 95% range in `rows.json` resamples documents, not pages [measured: `11-benchmark/build/harness/uapbench.py` lines 540 to 553]; the page's caption says documents.
- Every row today carries the red mark, so the page recommends no model. What the suggestion says once a ranked model has no mark is Open Question 4.
- "Overlapping ranges share a rank" is not transitive: chaining overlaps ties all 30 rows; the proposed leader rule gives four brackets (Open Question 5).
- The reading and faithfulness parts are medians taken separately and do not add up to the index, so the mockup's split bar is replaced by two numbers (D-6).

## Capabilities

### New Capabilities

- `benchmark-page`: the `/benchmark` route, the data file and its import, field meanings and missing states, ranking and tie rules, the red mark and the suggestion line, the approved section order, GET controls, the SVG downloads, the v2 tokens and the page's performance budget.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). The design-system contract names the tokens file "initially" `public/assets/v1/tokens.css` and links "the current versioned URLs", so moving the link to v2 needs no delta.

## Impact

- **New files:** `src/benchmark/page.tsx` (page, chart functions, SVG route handler), `src/benchmark/data.json`, `scripts/import-benchmark.ts`, `public/assets/v1/benchmark.css`, `public/assets/v2/tokens.css`, `test/benchmark.test.ts`.
- **Edits, named:**
  - `src/index.tsx`: a new `// row 26` block registering `GET /benchmark` and `GET /benchmark/chart/:file`; nothing outside it.
  - `src/design/shell.tsx`: the one tokens `<link>` in `Shell`'s head moves to `/assets/v2/tokens.css`. No new `Shell` prop; `Footer` is row 25's.
  - `test/design.test.ts`: `tokensPath` and the expected stylesheet URL in `checkResources` move to v2; the raw-colour check exempts exactly the v1 and v2 token files; the token-value check reads v2.
  - `wrangler.jsonc`: `"binding": "ASSETS"` inside `assets` (D-7); `worker-configuration.d.ts` is regenerated, not committed.
  - Knowledge layer: `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md` (appended rows).
- **Not touched:** `public/assets/v1/tokens.css`, `public/assets/v2/site.css`, fonts, `src/design/gallery.tsx`, `test/site.test.ts`, `test/agent-instructions.test.ts`, `src/desk/`, `src/registry/`, `src/agents/` (so `agents.txt` keeps its wording and version), `src/accounts/`, `migrations/`.
- **Database:** none.
- **Depends on:** `main` at 24874f3 (rows 01 to 08 and PR 30). Row 25 (`add-static-pages`) edits `Footer` in the same file; the second to merge rebases and runs both rows' tests.
- **Outside the repository (Fred):** the Open Questions in `design.md`; the staging run in tasks section 8 needs a signed-in Access session in a browser (P27).
