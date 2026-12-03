## Context

Row 26 turns the benchmark's scoreboard into the page `agents.txt` already links. It adds one route family, one data file, one import script and two stylesheets, and changes one line in the shell. The facts below were read on `main` at 24874f3 (rows 01 to 08 and PR 30; row 08's ab4874f is an ancestor) and in the planning folder on 2026-12-02. The accumulator `feat/add-benchmark-page` is at 24874f3 [measured: `git ls-remote`].

| Fact | Where | Consequence here |
| --- | --- | --- |
| `src/index.tsx` has blocks for rows 02 to 07 and none for 26; `/benchmark` answers 404 (P47). `/_gallery` uses `jsxRenderer()` and `c.render(<Shell …>)`. | `src/index.tsx`, `src/design/gallery.tsx:12-18` | A `// row 26` block registers two routes with the gallery's pattern (D-1). |
| The session middleware reads D1 only when a `__Host-sa_session` cookie is present; a signed-in response gets `Cache-Control: private, no-store` after the handler. | `src/accounts/session.ts` (`session`) | Anonymous rendering needs no D1; signed-in responses stay private without new code (D-1, D-9). |
| `Shell` links `/assets/v1/tokens.css` then `/assets/v2/site.css`, takes `title`, `theme`, `current`, `user`, `children`, and has one inline script. | `src/design/shell.tsx` | Row 26 changes the one tokens link; the page puts its own stylesheet link first in its content (D-8). |
| `checkResources` expects `/assets/v1/tokens.css`; `tokensPath` is v1; the raw-colour check exempts only `tokensPath`; the CSS glob covers `public/assets/**/*.css`. | `test/design.test.ts:51-80, 230-240, 393-406` | Three edits in that test (D-8). |
| `wrangler.jsonc` serves `./public` as static assets with no binding; Text modules are Wrangler's defaults (`agents.txt` is imported that way); no `nodejs_compat` flag. | `wrangler.jsonc`, `src/agents/instructions.ts:1` | The Worker cannot read a stylesheet today; the SVG download needs an `ASSETS` binding (D-7). The importer keeps Node APIs out of its top level so the Workers pool can import it (D-2). |
| `agents.txt` §5: "The benchmark at {origin}/benchmark will show which models score best for each job. Following it is a suggestion, not a rule." Its test is "The link opens the benchmark address". | `src/agents/agents.txt:156-160`, `test/agent-instructions.test.ts:84-89` | Unchanged; the new test follows that link (spec, first scenario). |
| `rows.json`: 3,623,708 bytes, SHA-256 `ccf008ac…7c51d8`; top level `bench` "UAP-Bench v1", `weights` {reading_real 41.25, reading_generated 13.75, faithfulness 45}, `zero_cer` 0.12, `zero_fail` 0.4, `zero_order` 0.15, `no_truth_yet`; 33 rows: 30 `project/…`, 3 `smoke/…`. Every project row has 3 runs, empty `missing_parts`, a `combined_ci95` and `invents_text: true`. `usd_list_price_per_run` is set only for Astra and Sol (6 rows); `usd_reported_per_run` only for Claude and Grok rows (15). | `11-benchmark/build/scoreboard-latest/rows.json` [measured 2026-12-02] | Field map and missing states (D-3). |
| `pairs.json`: 240,502 bytes, SHA-256 `6bd47871…ac32c38`; `basis` "real pages with truth, loose words; run 1 vs run 1"; 528 pairs: 435 between project rows (405 of them between distinct models), 93 touching smoke rows. Every project pair has `run1.positions` 9,263, `run1.documents` 18 and `run_pairs` 9. | `pairs.json` [measured] | Smoke pairs dropped at import; every distinct-model pair passes the 3,000 / 10 threshold today (D-4). |
| `status.md` lists 90 runs, each "42 of 42" transcribed, "28 of 28" translated, 0 still empty. `rows.json` has no per-run document count. | `11-benchmark/status.md` [measured] | Completeness can only be checked against `status.md`, so it is the third source (D-2). |
| The harness sets `invents_text` to null under two runs, else true when at least two pages failed a `gap` or `cutoff` trap in at least two runs; `trap_failures_by_kind` sums failures and opportunities over all runs; the 95% range is a bootstrap over **documents**. | `11-benchmark/build/harness/uapbench.py:25-26, 540-558` | The page shows the imported mark (D-5), says "summed over three runs" and "resampled documents" (D-4). |
| `per_run[].translation.fact_pass_rate_by_lang` has the same ten keys (da, de, es, fr, it, nl, no, pt, ru, zh) in every project run, all from generated control documents (`chrf_by_doc` keys start with `C`). | `rows.json` [measured] | Every translation cell is "controls only"; real-page translation is "not measured yet" (D-3). |
| Tie rules on today's 30 rows, sorted by median: chaining any two adjacent overlapping ranges gives one bracket of 30; joining a row to the bracket while its upper bound reaches the bracket leader's lower bound gives 1–12, 13–25, 26–27 and 28–30. | computed from `rows.json` [measured] | The leader rule (D-4). |
| 28 of 30 rows spread more than 1.5 points between their lowest and highest run. The first-run frontier (no pair lower on both counts) has 11 pairs. | computed from `rows.json`, `pairs.json` [measured] | D-4; the frontier line is short. |
| `stillaloneorg/benchmark` is a skeleton at 86be3f5 (README, licences, decisions): no harness or results published. | a local checkout of `stillaloneorg/benchmark`, outside this repository | No figure is "official" (decision 207); `#runH` says the release is pending. |
| Approved mockup: 502,644 bytes raw, 67,536 with `gzip -c`; its page-specific CSS 36,907 raw, 8,136 gzip; it draws with client JavaScript and plots cost and time on log scales. | `13-design/round2/benchmark.html` [measured by the orchestrator and by this proposal, 2026-12-02] | A reference, not a budget. The later rule "every axis starts at zero" (spec-benchmark rule 3, prompt item 4) replaces the log scales. |
| A shell page (`/sign-in`) renders 6,654 bytes, 2,134 with `gzip -6`, on local dev. | `npm run dev`, 2026-12-02 [measured] | Baseline for D-9. |
| Mockup palette text colours on `--page`, `--surface` and `--band`: light 4.55:1 (Meta on band) to 6.18:1; dark 6.21:1 to 8.72:1. Mark colours: light Meta `#B8860B` is 2.76:1 to 3.25:1. | computed with the WCAG formula [measured] | Text colours pass 4.5:1; mark colours never carry information alone (D-8). |

Planning sources read: `12-plan/README.md`, `00-brief.md` row 26, `plan-final.md` rows 06, 09, 15, 26, 34, `walkthrough/results.md` R021, R089, R102; `13-design/round2/benchmark.html` and both Fred review notes; `13-design/screens/spec-benchmark.md`, `spec-screens-shared.md`; `11-benchmark/design.md`, `status.md`, `audit-pages.md`, `build/SPEC.md`, `build/harness/README.md`; decisions 89, 91, 157, 158, 161, 162, 167, 207, 212, 213, 214, 217, 218 and P14, P21, P27, P46, P47, P72, P75; `14-panel/INTEGRACAO.md`, `comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: every figure on the page traces to one hashed upstream file; a missing measure never looks like a zero; no reader is recommended while every measured model invents text; the page works with scripts off and stays within the performance budget; each chart can be saved as the same image the page shows.

Non-goals (owned elsewhere): harness publication, scorer changes, new bundle fields, document-resampled pair intervals, cleared excerpts (benchmark session, `stillaloneorg/benchmark`); model runs, Gemini, levels above high, the B2 audit (benchmark session and Fred); desk pairing and its fallback (row 09); community rows (built when one exists); publication at launch (row 34; decisions 213, 214); moving all benchmark work into its repository before launch (`INTEGRACAO.md`, a separate change or row 34).

Left out to keep the change small: share-image presets and sizes (decision 161 removed "Made to be posted"); PNG rendering (Open Question 2); edge caching of the HTML; per-language and per-page-type filters of the old design §6 (not in the approved mockup); hover tooltips beyond SVG `<title>`; a display-name registry (a ten-entry map in `page.tsx`); a table of the 405 pairs on the default view (the model selector lists one model's pairs, D-6).

## Decisions

### D-1. Routes, files and the row 26 block

- `src/index.tsx` gains, between `// row 26: benchmark page` and `// end row 26`: `app.get("/benchmark", jsxRenderer(), benchmarkPage)` and `app.get("/benchmark/chart/:file", benchmarkChart)`. Nothing else in the file changes.
- `src/benchmark/page.tsx` holds the page, the ten chart definitions, the SVG handler and the display-name map. `import data from "./data.json"` bundles the data into the Worker: no D1 query (the session middleware reads D1 only for a session cookie), no R2, no fetch to render the page.
- The page renders `<Shell title="Benchmark" theme={cookieTheme(c)} current="Benchmark" user={…}>` with the signed-in person from `c.var.person` in the same form as `page()` in `session.ts`. Its first child is `<link rel="stylesheet" href="/assets/v1/benchmark.css">`. No `Shell` prop is added.
- Unknown chart ids answer 404. Unknown or malformed query values fall back to the defaults (D-6) and never error.

### D-2. The import: three sources, one data file

`node scripts/import-benchmark.ts <scoreboard dir> <status.md>` (Node 24 runs TypeScript directly, as `load-scans.ts`).

- **Sources.** `rows.json`, `pairs.json` and `status.md`. Each is read as bytes; `sources[]` in the output records its file name and SHA-256 of those bytes, in that order.
- **Shape.** The module exports `buildData(sources: { name: string; bytes: Uint8Array }[]): Promise<string>` and `refresh(io)`, where `io` reads and writes paths. It has no static `node:` import and no unguarded `process` reference, and hashes with `crypto.subtle`, so `test/benchmark.test.ts` imports it in the Workers pool; the CLI loads `node:fs/promises` with a dynamic import and passes it as `io` only when `globalThis.process?.argv[1]` is this file. Task 3.2 confirms the Workers pool imports it.
- **Validation before any write, on the whole input.** `bench` of `rows.json`, `pairs.json` and every row is the same string; every pair's `a` and `b` name a row present in `rows.json` (smoke rows included, so the 93 real smoke pairs pass); every `project/` row has `model`, `effort`, `runs`, and `per_run[]` with distinct `run` numbers whose count equals `runs`; `status.md` parses as the run table. Any failure throws, and `refresh` writes nothing, so the committed `data.json` stays as it was.
- **What is copied, after validation.** Only rows whose id starts with `project/`, and pairs whose two ends are copied rows of different models (a model at two efforts is never shown as a pair, D-4); only the page fields of D-3. Smoke rows, their pairs and same-model pairs never reach the file.
- **Completeness.** A `status.md` line is `| model | effort | run | X of Y | U of V | E |`; a run is complete when its line exists with `X = Y > 0`, `U = V > 0` and `E = 0`, and its `missing_parts` is empty and its `combined` is a number. The file stores `complete: true|false` per run. A run absent from `status.md` is incomplete.
- **Determinism.** Rows sorted by id, pairs by `a` then `b`, keys in a fixed order, numbers as read, two-space indentation, final newline. The same three inputs give byte-identical output. `refresh` writes a temporary file and renames it over `src/benchmark/data.json`.
- **Commits.** One refresh is one commit that changes only `src/benchmark/data.json`; its message names the three hashes.
- Today's output: about 295 KB with two-space indentation, 18 KB gzipped, 30 rows and 405 pairs [measured: a draft extraction of these fields, with `complete` and three sources, in the scratch folder]. `status.md` is 6,170 bytes, SHA-256 `5f2c0c7b…2e0bd7` [measured]. It is bundled into the Worker, never sent to a browser.
- Rejected: reading the scoreboard live from iCloud or the benchmark repository (a live fetch, and the repository is a skeleton); D1 (invariant 1 puts benchmark results, R7, in Git); trusting `missing_parts` alone (a run cut short at 37 of 42 documents still scores, `rows.json` has no document count).

### D-3. Fields and missing states

Row and pair keys start at `rows[]` and `pairs[]`. `null` or an absent key is "not measured yet"; a number, including 0, is printed. The page never turns `null` into 0 or 0 into a gap (invariant 2).

| Page field | Source key | Missing state today |
| --- | --- | --- |
| Version and scales | `rows.json` top level: `bench`, `weights`, `zero_cer`, `zero_fail` | — |
| Row, runs, index | `row`, `model`, `effort`, `runs`, `combined`, `combined_ci95`, `combined_min`, `combined_max`, `per_run[].combined`, `per_run[].missing_parts`, plus `complete` from D-2 | — |
| Parts | `parts.{reading_real, reading_generated, faithfulness, translation, tags, form_order}` | — |
| Languages | `per_run[].translation.fact_pass_rate_by_lang` (mean over the runs that have a value for the language; none: "not measured yet") | Real-page translation: "not measured yet" |
| Mark and traps | `invents_text`, `trap_failures_by_kind` | Cleared truth and output excerpts: "not measured yet" |
| Pairs | `pairs.json` `basis`; per pair `a`, `b`, `run1.{disagree, both_wrong_same, positions, documents}`, `mean_over_run_pairs`, `range_over_run_pairs`, `run_pairs` | Document-resampled pair interval: "not measured yet" |
| Money and time | `usd_list_price_per_run`, `usd_reported_per_run`, `per_run[].cost.price_source`, `minutes_per_page_median` | Dollars per page (no billed page count): "not measured yet" |
| Audit and evidence | — | Human-checked page count, truth error, run date, returned model id, producing commit, public raw URLs: "not measured yet" |

Rates in `pairs.json` are fractions; the page prints them per 1,000 words with one decimal. Display names follow `spec-benchmark.md` (`claude-opus-5-5` → "Opus 5.5", `gpt-6.2-astra` → "GPT-6.2 Astra", …, Muse by its own name), always followed by the effort in brackets. Providers: Anthropic (Fable, Opus, Sonnet, Haiku), OpenAI (Astra, Sol, Terra, Luna), xAI (Grok), Meta (Muse). A model id missing from the map prints as its id with no provider colour.

### D-4. Scales, ranks and ties

- **Index.** The row's `combined` is the median of its runs; its range is `combined_ci95`, captioned "95% range, resampled documents" (the harness resamples documents, Context). Index = 0.55 × reading + 0.45 × faithfulness; reading = 0.75 × real + 0.25 × generated; the caption is built from `weights`, `zero_cer` and `zero_fail`, so a new version changes it with the data.
- **Ranked rows.** A row is ranked when it has at least three complete runs and numeric `combined` and `combined_ci95`. Other rows sit below the ranked ones, drawn dashed, with "n of 3 complete runs, not ranked yet"; a null median reads "index not measured yet" and draws no dot or range.
- **Ties (leader rule).** Ranked rows are sorted by median, highest first. The first row opens a bracket; each next row joins the open bracket while its upper bound is at or above the bracket leader's lower bound, and otherwise opens a new one. A bracket's rank is written "first–last" ("1–12"); a bracket of one is a single number. Never "#1". Chaining adjacent overlaps ties all 30 rows today (Context). The sources say only "overlapping ranges share a rank", which is not transitive, so the rule is Open Question 5 (default: the leader rule). The ladder's caption says that a row's range can still overlap rows of the next bracket.
- **Ticks and spread.** One tick per run with a numeric `per_run[].combined`, solid when the run is complete and dashed when not; a run with no score draws nothing on the axis, and the row's label says "run n: no score". A row whose `combined_max - combined_min` exceeds 1.5 points carries "unstable" beside its median.
- **Axes.** Every numeric axis starts at zero and is never cut, cost and time included (linear, not the mockup's log scale). The reading axis prints "12% character error = 0" at its zero, from `zero_cer`.
- **Pairs.** A pair is shown only between distinct models (a model at two efforts is not a pair), and only when `run1.positions` ≥ 3,000 and `run1.documents` ≥ 10; otherwise its cell reads "too few words yet". First-run rates are labelled "first runs"; `mean_over_run_pairs` "mean over n run pairs"; `range_over_run_pairs` "observed range over n run pairs". Support prints positions and documents.
- **Best effort.** A model's best effort is its ranked row with the highest median; a model with no ranked row has none and appears only in the all-efforts views.
- **A model's partners.** With `model` set, the sentence names three distinct partner models: for each other model, its pair with the selected model (any efforts) that has the fewest identical wrong words; the three lowest of those, ties broken by fewer disagreements, then by name.

### D-5. The red mark and the suggestion line

- Coverage comes first: a row with fewer than three complete runs shows a dashed circle and "not yet testable" whatever its `invents_text` (the harness can set true after two runs, spec-benchmark rule 5). A row with three complete runs carries the red open circle when `invents_text` is true and no circle when it is false; null reads "not yet testable". The page does not recompute the mark.
- The mark sits at the left of the row's label on every chart that names the row, in the downloads too; ranks and the pair table stay visible.
- The suggestion is one text block above the pairs chart, in `page.tsx` as one constant so row 09 or a later decision changes one place. When every ranked row carries the mark (today: 30 of 30), it reads "No measured model is free of invented text yet." (Open Question 3). The page names no reader and gives no "best model" anywhere; "best pair" and "best effort" are labelled as observed figures. When a ranked row has no mark, Open Question 4 applies.
- Row 09 owns the desk's pair choice and fallback (decision 157); this page reads the same data but writes nothing to the desk.

### D-6. Sections, controls and copy

Sections in this HTML order, with the approved headings and ids. Captions are filled from the data.

| Heading · id | Shows |
| --- | --- |
| Sticky sub-header | "UAP-Bench v1 · preliminary · efforts: low, medium, high" (the efforts present in the data) "· truth adjudicated · human-checked pages: not measured yet · run date: not measured yet". `position: sticky` under the site header. |
| Which two models should read together? · `#q` | The suggestion line (D-5); the scatter of first-run disagreements (x) against identical wrong words (y), per 1,000 words, one dot of two half-discs per distinct-model pair, a ring on same-provider pairs, the frontier as a stepped line, five labelled dots as in the mockup, four measured extremes and the pilot's pair: best cross-provider (fewest identical wrong words among pairs of different providers), least work (fewest disagreements), the pilot's pair Sonnet (high) + Sol (high), best same-provider (fewest identical wrong words among same-provider pairs), worst (most identical wrong words); ties by the other rate, then by name. The model selector, as a GET form and as ten plain links "List the pairs of <model>", one click to any plotted pair's values: with `model` set, other pairs are dimmed, a sentence names that model's three partners (D-4), and a table lists all its pairs. Under the chart: the frontier and the five labels as a table; "First runs only. 9,263 word positions, 18 documents." from the data. |
| Every pair, two numbers · `#mxH`, an `<h2>` inside the `#q` section | Triangle table, one cell per pair of models at their best efforts: first-run words to a person (top) and identical wrong words (bottom), same-provider cells outlined. Then the high-effort heatmap of `mean_over_run_pairs.both_wrong_same`, darker is worse, with "mean over 9 run pairs", the observed range per cell in its `<title>` and table, and "document-resampled interval: not measured yet". |
| The board today · `#nowBandH` | Counts: ranked rows, brackets and the size of the top one, measured pairs, models, providers; the lowest observed identical-wrong rate and its pair, stated as an observation. |
| And one model at a time · `#ladH` | The index caption; the best-effort ladder (one row per model); the all-efforts ladder with brackets, ranges, medians, run ticks, red marks, and the reading and faithfulness figures as two numbers, reading being the weighted mean of the real and generated medians and so captioned (amended after the build review of pull request 35) (no additive split bar: the parts are medians taken separately and do not sum to the index, e.g. Fable 5.2 (high) 69.14 against 68.06 [measured]); unranked rows below a hairline. |
| Clean generated pages flatter every model. Real scans separate them. · `#dbH` | Dumbbell per row of `parts.reading_generated` and `parts.reading_real`, sorted by real; "12% character error = 0" at zero; a missing part labelled. |
| Every model writes into gaps it should leave empty. · `#ledH` | Per model at the selected effort: four bars, gap, cut-off, spelling, label, each "f of n" summed over three runs; the worked example labelled "illustration"; "measured excerpt: not measured yet". |
| Three things every model does well · `#stH` | Translation, tags and form order as numbers per model at the selected effort; each missing part labelled on its own. |
| Translation into English, language by language · `#trH` | Model × language grid of mean fact-pass rates at the selected effort; every cell marked "controls only"; a column "real pages: not measured yet". |
| What a good reading costs, in money and in minutes · `#costH` | The money chart frame (index against dollars per page, both axes from zero) with "dollars per page: not measured yet" in place of points; index against median minutes per page (linear, from zero); a table with two separate columns: "list price per run" with its `price_source` beside it, and "cost the tool reported per run" labelled as tool-reported, never as a list price. |
| The hall of invented words · `#hallH` | The mockup's six cards, each labelled "illustration"; "measured excerpts: not measured yet". |
| Every number · `#tbH` | Every project row: model, effort, runs (complete of total), index, 95% range, reading real, reading generated, faithfulness, translation, tags, form order, run spread, minutes per page; columns "price per page", "run date", "returned model id", "producing commit" and "raw files" read "not measured yet". Sorted by `sort` and `dir`. |
| Run it yourself · `#runH` | Three lines on repeated runs and the command `uapbench run --adapter … --model … --effort high --runs 3`; "Release pending: the public command and the contribution link are not published yet." No dead link (R102). |
| What this cannot tell you · `#cantH` | Six lines from benchmark design §9 (shared errors, small cells, adapters, exposure, generated translations, drift), the Blue Book line (public transcriptions may have entered training, design §2), and "truth error rate: not measured yet". |

- **Controls (GET forms, no script).** `model` = a model id in the data, default none (all pairs); `effort` = `best` or an effort present in the data (today `low`, `medium`, `high`), default `best`, for `#ledH`, `#stH` and `#trH`; `sort` = one of `model`, `effort`, `runs`, `index`, `real`, `generated`, `faithfulness`, `translation`, `tags`, `form_order`, `spread`, `minutes`, default `index`, missing values last in either direction; `dir` = `desc` or `asc`, default `desc`. Each form has `action="/benchmark#<section id>"` and keeps the other parameters as hidden fields. Column headers are links with `sort`, `dir` and the other parameters.
- **Copy rules.** "official" never appears (decision 207). No easter egg in any chart, download, caption or figure (invariant 8); class names in `src/design/` only may carry them (invariant 11), and this page's classes live in `benchmark.css` and `src/benchmark/`, so they stay plain.

### D-7. Charts and "Save as image"

- Ten chart definitions: `pairs`, `pair-matrix`, `pair-heatmap-high`, `index-best`, `index-all`, `real-generated`, `traps`, `translation`, `index-cost` (the money frame with its "not measured yet" label, decision 161 asks for a save action on every chart), `index-time`. Each turns `(data, selection)` into one list of marks and values. The seven plotted charts render it on the page as inline SVG (`role="img"`, `aria-labelledby` title and description) followed by an HTML table of the same values; the three grids (`pair-matrix`, `pair-heatmap-high`, `translation`) render it on the page as one HTML table, which is both the chart and its values. The pairs scatter's table is the frontier and labelled pairs by default and the selected model's pairs with `model` (D-6); its dots carry no `<title>`.
- Heat cells use six classes, `heat-0` to `heat-5`, each `color-mix(in srgb, var(--heat-hi) N%, var(--heat-lo))` for N = 5, 20, 35, 45, 67, 85, binned on equal steps between the grid's lowest and highest value; text on `heat-4` and `heat-5` uses `--heat-ink-2`, otherwise `--heat-ink`. Amended after the build review of pull request 35: the first split (ink switch from `heat-3`, N = 50) gave 3.41:1 in light and 3.85:1 in dark on `heat-3`; with `heat-3` at 45% on `--heat-ink` every bin reaches 4.5:1 in both themes (lowest: `heat-3` dark, 4.90:1), and the colours test checks each bin.
- Each chart has a link "Save as image" to `/benchmark/chart/<id>.svg` with the page's current `model` and `effort`, and `download`.
- The handler renders the same chart definition with the same parsed selection as SVG (grids as SVG cells), in a standalone frame: the logo, the imported `bench` value with "· preliminary" (the page's labels and the file name `<bench slug>-<id>.svg`, today `uap-bench-v1-<id>.svg`, come from `bench` too, never a literal "v1"), the title, units, the chart's own run basis from the data ("3 complete runs per row", "first runs · 9,263 word positions, 18 documents", "mean over 9 run pairs"), and "stillalone.org/benchmark". It sets `data-theme` on the root `<svg>` (the cookie theme) and inlines a `<style>` built from the `/assets/v2/tokens.css` declarations of a fixed list of plain token names the chart rules use (`--page`, `--surface`, `--band`, `--text`, `--text-2`, the two font stacks `--font` and `--mono`, and the tokens v2 adds, D-8) and the chart rules of `/assets/v1/benchmark.css`, both read through the `ASSETS` binding. No easter-egg name reaches a download (invariant 8): `benchmark.css` refers only to plain token names, and v2 adds `--chart-rule` with the hairline value so charts never name `--angel-hair`. Response: `Content-Type: image/svg+xml; charset=utf-8`, `Content-Disposition: attachment; filename="uap-bench-v1-<id>.svg"`, `X-Content-Type-Options: nosniff`.
- `wrangler.jsonc` gains `"binding": "ASSETS"` on the existing `assets` block (one line, both environments share it; Open Question 6).
- Fonts are not embedded; a downloaded image opened offline falls back to the font stacks' system faces (accepted).
- Rejected: colour literals in TypeScript for the download (breaks invariant 10's single source); fetching the stylesheet over HTTP from the Worker (staging is behind Access, P27); PNG on the server (no image library in the Worker; Open Question 2).

### D-8. Tokens v2 and the page stylesheet

- `public/assets/v2/tokens.css` = v1 byte for byte, plus, in the light `:root` and `:root[data-theme="dark"]` blocks, the mockup's palette from `benchmark.html` lines 199 to 208 and its heat scale (lines 598 to 599) under plain names: `--provider-anthropic`, `--provider-openai`, `--provider-google`, `--provider-xai`, `--provider-meta` (marks) and the same with `-text` (labels), `--red-mark`, `--heat-lo`, `--heat-hi`, `--heat-ink`, `--heat-ink-2`, and `--chart-rule` (the hairline value, so chart rules never name an easter-egg token, D-7). Every new token holds a literal value in each theme, so a download's `<style>` resolves without the v1 names.
- Provider colour is a 4 px cap and the label's colour, never the only carrier of meaning: every row also prints the provider's name. Text colours pass 4.5:1 (Context); the light Meta mark colour is below 3:1 and only decorates.
- `public/assets/v1/benchmark.css`: page and chart rules, colours only through `var(--…)`. `public/assets/v1/tokens.css` stays as it is, so pages cached against it keep working.
- `src/design/shell.tsx`: `href="/assets/v1/tokens.css"` becomes `/assets/v2/tokens.css`. `test/design.test.ts`: `tokensPath` and the `checkResources` URL become v2; the raw-colour loop skips exactly `../public/assets/v1/tokens.css` and `../public/assets/v2/tokens.css`; `checkFiles()` also requires both token files.

### D-9. Performance (P21, D-16 of row 02)

| Resource | Bytes added | Basis |
| --- | --- | --- |
| HTML of `/benchmark`, default selection | about 155 KB raw, about 17 KB gzip, 3,000 to 4,000 elements | [estimated: a markup model of the charts and tables over today's 30 rows and 405 pairs measured 210 KB raw / 18.5 KB gzip with a 405-row pair table and per-dot titles; minus those two (about 75 KB), plus 12 KB of prose and the 6,654-byte shell page measured on local dev] |
| `benchmark.css` | at most the mockup's page rules, 36,907 raw / 8,136 gzip; ceiling 8,136 bytes gzip, measured in task 6.3 | [estimated: the mockup's benchmark-specific style block, measured] |
| `v2/tokens.css` | about 1 KB over v1's 1,543 bytes | [estimated: about 30 declarations of 25 to 35 bytes] |
| Page JavaScript | 0 | the shell's inline script only (≤ 1,024 bytes, unchanged) |
| Data file | 0 to the browser | bundled in the Worker |

- First render: HTML, `tokens.css`, `site.css`, `benchmark.css` and the preloaded Inter face, all same-origin; other font files as the existing `@font-face` rules load them. One preload, unchanged.
- The build measures the real HTML (raw and gzip), its element count, cold requests and transferred bytes by resource on staging, and runs throttled mobile Lighthouse: score ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1 (`comum-executoras.md`). INP has no lab figure; field INP is reported separately once the page has visitors.
- The build measures the default view and the largest selected view (`?model=` with the most pairs). If any budget figure misses (score, LCP or CLS), the staging task stays open; the build first removes repeated geometry or markup that carries no value, keeps every HTML value, measures again, and reports the numbers in the pull request for Fred to decide on what remains (`comum-executoras.md`).
- Signed-in responses stay `private, no-store` (session middleware). The SVG route sets no cache header beyond that.
- The HTML is not cached at the edge: the theme cookie and the signed-in header change it.

### D-10. Knowledge layer and decisions log

`README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": the route block, `src/benchmark/`, the import command, `v2/tokens.css`, `v1/benchmark.css`; "State": the Worker serves the benchmark page). `docs/decisions.md` gains one row per accepted decision and one for Fred's answers, appended after the last row on the branch at build time.

## Risks / Trade-offs

- **The page shows preliminary figures from an unaudited answer key.** It says so in the sub-header, the captions and `#cantH`; decision 162 asks for real results labelled preliminary.
- **The SVG download fails on staging behind Access when opened outside the session.** It is a file, not a link; it opens offline (fonts fall back).
- **Many social platforms do not take SVG uploads** [unverified: not checked on 2026-12-02]. Fred's own share images are made in the benchmark session (review note round 2); Open Question 2 asks again.
- **Row 25 edits `shell.tsx`.** Different lines (`Footer` against the head's tokens link); the second to merge rebases and runs both rows' tests.
- **A refresh can change ranks and the suggestion state without code review of the page.** The import validates structure, not meaning; Fred merges every refresh.
- **Comparable runs rest on the harness.** `rows.json` carries no prompt hash or test-set version per run, so the import checks the same `bench` label, distinct run numbers and full coverage, not the prompt; the benchmark design ties prompts to the version ("Versions", design §3). New fields are the benchmark session's.
- **The "unstable" flag marks 28 of 30 rows.** It follows the approved 1.5-point rule; a better threshold is the benchmark session's.
- **`agents.txt` promises the page "will show which models score best"** while the page recommends none. The page shows scores; P72 gave the wording to row 08 and it is not reopened here.

## Rollback

Revert a bad refresh by reverting its one-file commit. Revert row 26 as a whole to restore the 404 and the v1 tokens link: the v1 file is untouched, `v2/tokens.css` and `benchmark.css` become unreferenced, and the `ASSETS` binding is harmless. Row 25's footer and row 08's agent link are not touched by either revert.

## Open Questions for Fred

Answer as "1a, 2b"; option a is the default, and the build uses it unless Fred says otherwise. Questions 1 to 3 are the prompt's, word for word; questions 4 to 6 are where the sources are silent or the prompt's file boundary is too narrow.

1. When should figures appear? (a) Ship the copied, hashed scoreboard as preliminary now. Call results official only when the published benchmark code at a named commit produced them. (b) Wait for the published repository before showing any figure. **Proposed: a.**
2. Which image format? (a) The chart's own server-rendered SVG from the site. (b) PNG files generated in the benchmark repository. **Proposed: a.**
3. Which empty suggestion? (a) "No measured model is free of invented text yet." (b) "Every measured model has invented text. None qualifies for a recommendation yet." **Proposed: a.**
4. What does the suggestion line say once a ranked model has no red mark? (a) The page still names no model and says "A measured model has no red mark. The project has not chosen how to suggest readers yet."; a later change writes the rule. (b) When two unmarked models from different providers exist, the page names their pair with the fewest identical wrong words on the first-run frontier; otherwise it shows (a). **Proposed: a.** Why: no source defines the rule, the mark's threshold (two pages, two of three runs) does not prove a model never invents text, and decision 212 asks for a suggestion only for models the benchmark "measures as best", which the benchmark has not defined.
5. Which rows share a rank when ranges overlap in a chain (A overlaps B, B overlaps C, A does not overlap C)? (a) A row joins a bracket while its range reaches the range of the bracket's first row; today: ranks 1–12, 13–25, 26–27, 28–30. (b) Any chain of overlaps is one bracket; today all 30 rows share rank 1–30. **Proposed: a.** Why: the sources say only "overlapping ranges share a rank"; (b) is the strict reading but tells nothing today, and (a) reproduces the approved mockup's brackets; the ladder's caption says that ranges can overlap across brackets.
6. May row 26 add one line to `wrangler.jsonc` (`"binding": "ASSETS"`), outside the prompt's file boundary? (a) Yes: the SVG download reads the token and chart stylesheets through it, so a saved image has the site's colours from the one tokens file. (b) No: downloads use only the current text colour (`currentColor`), with no provider, red-mark or heat colours. **Proposed: a.** Why: (b) loses the red mark's colour and the heat scale in every saved image; colour literals in code would break invariant 10.

## Answers

Fred approved the proposal on pull request 31 at 92985f1 and accepted every default, "142a" (decision P78, chat S-030, 2026-12-02 about 09:45). The build follows option a of each question.

| # | Answer |
| --- | --- |
| 1 | a: the copied, hashed scoreboard ships now, labelled preliminary; results are called official only when the published benchmark code at a named commit produced them. |
| 2 | a: chart images are the site's own server-rendered SVG. |
| 3 | a: the empty suggestion reads "No measured model is free of invented text yet." |
| 4 | a: once a ranked model has no red mark, the page still names no model; a later change writes the rule. |
| 5 | a: a row joins a bracket while its range reaches the range of the bracket's first row (leader rule). |
| 6 | a: `wrangler.jsonc` gains `"binding": "ASSETS"` on its `assets` block. |

## Cross-review

One round, 2026-12-02, read-only, on a copy of this folder and the files reviewers needed (prompt, decisions, screen spec, benchmark design and status, a harness excerpt, a draft data excerpt, the shell, session, index, design and agent-instruction tests, `wrangler.jsonc`). Astra high (Codex account C, `gpt-6.2-astra`): "reject", 18 findings. Gemini Neon high (`agy-run`, `gemini-4-neon-high`): "reject", 17 findings. No second round (P14, P75). A = Astra, N = Neon.

| # | Finding | Decision | Reason or change |
| --- | --- | --- | --- |
| A1, N3 | Validating pair ends against copied rows rejects the 93 real smoke pairs | Accepted | D-2 and spec: pair ends are checked against every row of `rows.json` before copying; the import test holds a valid smoke pair and a dangling one. |
| A2, N1 | The tie scenario's ranges (50–69) contradict the leader rule | Accepted | Range changed to 50–71, so the leader rule gives "1–3" and "4" and chaining differs. |
| N4, A2 | The leader rule is chosen where the sources are silent | Accepted | Open Question 5, default a, with both outcomes on today's data; the caption says ranges can overlap across brackets. |
| A3 | A two-run `true` earns a solid red mark | Accepted | D-5: coverage first; fewer than three complete runs is always "not yet testable"; fixture in the red-mark scenario. |
| A4 | The reading/faithfulness split bar does not add up to the index (Fable high 69.14 against 68.06) | Accepted | Checked [measured]; the split bar is cut, both medians are printed as numbers (D-6, spec). |
| A5 | Distinct runs and comparable prompts are not checked | Accepted in part | Import refuses duplicate run numbers and a count unlike `runs`. The prompt hash is not in `rows.json`: recorded as a risk, new fields are the benchmark session's. |
| A6 | A null run or null median could be drawn at zero | Accepted | D-4 and spec: no tick for a run without a score ("run n: no score"); a null median reads "index not measured yet". |
| A7, N5 | `ASSETS` is outside the boundary and unverified in the Workers pool | Accepted | Open Question 6 (default a); proposal wording fixed to one file; task 5.2 checks the pool and stops if it fails. Nothing within the allowed files can colour a standalone SVG without literals in code. |
| A8 | Decision 161 wants "save as image" on every chart; the money frame had none | Accepted | `index-cost` added: ten downloads. |
| A8, N9 | "runs as shown in the table" is wrong in a standalone image | Accepted | Each download prints its own run basis from the data. |
| A9 | The scatter's values are not all reachable as HTML | Accepted in part | Ten plain links "List the pairs of <model>" reach every pair in one click without script; a 405-row table on the default view is rejected for the DOM budget (N6). |
| A10, N15 | "Three partners" and the callouts are ambiguous | Accepted | D-4 defines three distinct partner models; D-6 defines each callout as a measured extreme with tie rules. |
| A11 | Version labels and file names are literal `v1`; thresholds tested on one side | Accepted | Labels and file names come from `bench`; the pair scenario tests 3,000 positions and 10 documents on both sides. |
| A12, N8a | "Fourteen headings" against thirteen ids; nesting of `#mxH` unchecked | Accepted | "Thirteen ids"; `#mxH` sits in the `#q` section (the prompt's "inside the opening section") and the scenario checks it. |
| A12, N7 | Returned model id and producing commit have no place on the page | Accepted | Both are `#tbH` columns reading "not measured yet", asserted in the missing-values scenario. |
| A13 | The performance fallback removes values and reacts only to the score | Accepted | D-9: any missing budget figure keeps the staging task open; values are never cut; the largest `?model=` view is measured too. |
| A14 | Provenance: a tool-reported cost sits beside a list-price source | Accepted in part | List price is shown with its `price_source`; tool-reported cost is its own column. Rejected: printing "[measured]" tags in visitor copy; every figure on the page is the harness's measurement and the sub-header says preliminary. |
| A15 | Open Question 4's wording overstates what an unmarked row proves; option b may need two unmarked models | Accepted | Wording now "has no red mark"; option b falls back to a when two unmarked models of different providers do not exist. |
| A16 | The brief's test title was renamed | Accepted | Title restored ("both hashes"); the test checks all three sources' hashes against digests written in the test. |
| A17, N10 | Importing helpers from `design.test.ts` re-runs its tests | Accepted | `test/benchmark.test.ts` keeps a small local `HTMLRewriter` helper. |
| A18 | The review gate drops Fable (P14) | Rejected | This row's dispatch names Astra and Gemini Neon high; P75 allows Neon for OpenSpec reviews and records Fable's weekly quota at 89%. The integrator may add Fable. |
| N2 | Inlining `tokens.css` puts easter-egg token names in a figure (invariant 8) | Accepted | Downloads inline only a fixed list of plain token declarations and the chart rules; `--chart-rule` replaces the hairline's egg name; the save scenario checks the design test's egg pattern. |
| N6 | DOM size: grids drawn twice, per-dot titles | Accepted | Grids render as one HTML table on the page; scatter dots carry no `<title>`; estimate revised to 3,000 to 4,000 elements. |
| N8b | "Every ranked row" cannot appear in one-effort views | Accepted | The scenario checks every row shown, across each `effort` value and the downloads. |
| N11 | D-6 and D-7 disagreed about the scatter's table | Accepted | Aligned: frontier and labels by default, the selected model's pairs with `model`. |
| N12 | Importing the CLI module in the Workers pool may fail | Accepted | No static `node:` import, no unguarded `process`; dynamic `node:fs/promises` only when run directly; task 3.2 confirms. |
| N13 | Heat interpolation and ink switch unspecified | Accepted | Six `color-mix` steps over two tokens and an ink switch from step 3 (D-7). |
| N14 | Assertions missing: "not yet testable", documents threshold, dark download and `nosniff`, R2 and fetch | Accepted | Added to the red-mark, pair, save and anonymous-render scenarios. |
| N15 | Effort values hard-coded; sort keys and nulls; status parsing; null language means | Accepted | Efforts come from the data; sort keys listed, missing values last; `X = Y > 0` rule; language means over runs with a value. |
| N16 | Same-model pairs imported but never shown; size measured on a partial draft | Accepted | Dropped at import; re-measured with `complete` and three sources: about 295 KB, 18 KB gzip [measured]. |
| N17 | `#mxH` placement, sticky offset under the signed-in subnav, form anchor | Accepted in part | Nesting and `action="/benchmark#<id>"` accepted; the sticky offset is a layout detail checked at 390 px in staging task 8.4. |

### Second review

2026-12-02, on pull request 31 at 5b132c1: "fix first", seven findings, all applied. No Open Question or decision changed.

| # | Finding | Fix | Where |
| --- | --- | --- | --- |
| 1 | The egg-pattern check in `test/benchmark.test.ts` would spell egg names outside the paths invariant 11's test allows | The save test checks that each download's `<style>` declares exactly D-7's fixed list of plain token names; no egg pattern in that file (the option with no fourth edit to `design.test.ts`). The N2 row's check is replaced by this one | spec save scenario, D-7 list named, tasks preface |
| 2 | Phase 4 cannot be green with download assertions that need the 5.2 route | Download halves of the red-mark and smoke-row scenarios move to 5.1.2 and 5.1.3; the smoke-row page half is 4.1.12 | tasks 3.1.3, 4.1.7, 4.1.12, 5.1 |
| 3 | Frontier, nulls-last sorting and `price_source` had no assertion | One THEN line each | spec pair, controls and missing-values scenarios |
| 4 | Strict chaining also gives "1–3" and "4" on the tie fixture | Row 4's range is 30–52 | spec tie scenario |
| 5 | "past 3,000" against "at least 3,000" | "from 3,000" | `proposal.md` |
| 6 | Edge caching cut without reason; no CSS gzip ceiling | Reason line; ceiling 8,136 bytes gzip, measured in 6.3 | D-9, task 6.3 |
| 7 | The pilot's pair is not a measured extreme | "four measured extremes and the pilot's pair" | D-6 |
