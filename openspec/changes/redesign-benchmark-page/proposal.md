## Why

`/benchmark` no longer looks like what Fred asked for. On 29 November he asked for charts like the ones large benchmarks post on X (Artificial Analysis was his reference). The page was to open with one vertical bar chart of each model at its best effort, sorted, in provider colours, with the score on the bar. Charts of index against cost and against time were to follow, then a results table, and every chart was to work as a shareable image (planning decisions 91 and 161).

The 30 November design round turned the bar chart into a horizontal ladder of dots, ranges, brackets and run ticks, and put the pairs scatter first. `update-benchmark-v2` then removed the cost-in-money and translation charts. The UAP-Bench v2 refreshes (decisions 379, 381 and 382) grew the data to 64 rows and 1,381 pairs.

On 17 December the live page measured 21,490 px tall with 5,331 words. It has ten sections, eight charts, three selects and thirteen "List the pairs of" links. Fred's review that day: the charts are cluttered, and the page "talks a lot but doesn't really say anything".

Fred approved a new drawing the same day (BM2a, 17 December 2026), with headline Option A, vertical bars. It is built from the committed data and two new figures:
- cost per page at API list price, read on 17 December 2026;
- the index by language of the page.

Each chart's title states its finding as a sentence computed from the data. The drawing measures about 6,630 px at 1440 px and 8,100 px at 390 px [measured in headless Chrome without its review banner]. Leaving out the results table, the chart drawings and the source line repeated under each chart, it has about 520 words.

## What Changes

The page follows the approved drawing (`docs/mockups/benchmark-round3.html`), in this order:

1. **Opening.**
   - Kicker: "UAP-Bench v2".
   - A headline computed from the data: "Fable 5.2 reads UAP files best; all three of its runs beat every other model at its best effort".
   - One lede sentence.
   - The run line: date · pages · documents · models · runs.
2. **Index**, the headline chart. One vertical bar per model at its best effort, sorted, in provider colours, with the score on the bar and a run-range tick. The model and effort label sits under each bar. On phones the same chart is drawn as horizontal bars, as in the drawing.
3. **Cost.** Index against API-equivalent dollars per page, on a log axis, for all 64 settings:
   - one faint line per model through its efforts;
   - the Pareto line;
   - a shaded "most attractive" quadrant;
   - hollow dots where tokens are partly estimated.
4. **Time.** Index against median minutes per page, in the same form.
5. **Effort.** One dumbbell per model with three or more efforts, from its lowest effort to its highest.
6. **Pairs.** Reader pairs at each model's best effort: lines left to a person against wrong lines published, as the mean over run pairs. The chart has its Pareto line, and beside it are the ten pairs with the fewest wrong lines published.
7. **Kinds.** A heatmap of the index by kind of page, at best effort.
8. **Languages.** A dot plot of the index on English, Portuguese and Spanish pages, at best effort. No other language has enough pages to show.
9. **All results.** The 64-row table, collapsed, sortable by GET links, with every plotted pair in a second table under it.
10. **How it is measured.** Five lines and a link to the full method.

Every chart:
- is a server-rendered SVG, complete without JavaScript;
- has a "Download SVG" link to the existing `/benchmark/chart/<id>.svg` route, which gets the seven new chart ids.

A deferred, same-origin script of about 2.4 KB adds the drawing's hover, focus and tap highlighting and its tooltips. Without it, the page and every figure stay the same.

`scripts/import-benchmark.ts` reads two files: the harness's `scoreboard.json`, which now carries the per-language indices, and the approved API-cost file. `src/benchmark/data.json` stays the single committed source of every figure.

Removed from the page:
- the sticky sub-header and the pairs-first opening;
- the model and effort selects and the thirteen pair links;
- the pair matrix and the high-effort heatmap;
- "The board today";
- the two ladders, with their ranks, brackets and ticks;
- the "What goes wrong" bars (the four error columns stay in the table);
- "Run it yourself";
- "What this cannot tell you";
- the "Chart values" tables;
- the Agent setup suggestion line.

## What Fred should know

- **The axes.** The drawing uses log axes for cost and time, and starts the scatter, dumbbell and dot-plot axes near the data. This reverses row 26's "every numeric axis starts at zero". The index bars still start at zero. The spec delta says so.
- **The headline.** The drawing's "all three of its runs beat every other model" is true only against each model at its best effort: one run of Opus 5.5 at medium effort (85.23) is above Fable 5.2's lowest run (85.19). The page ends the sentence with "at its best effort", and the spec holds the full sentence.
- **Meta's colour.** The drawing draws Meta in blue. The page keeps the site's gold, as on Review and Profiles; the spec holds it.
- **Danish.** The drawing as delivered carried a Danish index on all 64 rows, from one page. That is a per-page figure, so it has been stripped from the committed drawing, and the import keeps any language under 10 pages from 3 documents out of `data.json`.
- **The CSV.** The drawing offers no CSV, so `/benchmark/scoreboard.csv` does not change.
- **Measuring before merge.** Staging deploys only from `main`. The budget is measured on the branch with `npm run dev` for the pull request, and Lighthouse is rerun on staging after the merge, before the manual production deploy.
- **Pairs.** The pairs chart moves from first runs at any effort to the mean over nine run pairs at each model's best effort, as drawn.
- **The script.** It ships as `/assets/benchmark/v1/benchmark.js` rather than inline. That keeps the shell's one-inline-script rule, caches the script for a year, and follows Work and Roadmap.

## Capabilities

### Modified Capabilities

- `benchmark-page`: changes to the route (its own deferred script and new stylesheet), the import (two sources, cost and languages), the order and labels, the pair figures, missing values, controls, downloads and tokens. Titles computed from the data and the highlighting script are added. "Ranks, ties and run coverage" and "Suggestion line" are removed. Base: `add-benchmark-page` with `add-tracking-and-consent`, `fix-benchmark-logo-clip` and `update-benchmark-v2`, all merged on `main` and not yet archived.

`model-recommendation` does not change. `ranked`, `models`, `name`, `Row` and `Data` stay exported for `recommend`, Work and Home.

## Impact

- **Code:**
  - `src/benchmark/page.tsx`: rewritten around seven chart definitions;
  - a new `src/benchmark/text.ts` with the label-width table;
  - `scripts/import-benchmark.ts`;
  - `src/benchmark/data.json`: one refresh that adds keys only;
  - the `// row 26` block of `src/index.tsx`: routes unchanged.
- **Assets:**
  - new `public/assets/benchmark/v1/benchmark.css` and `benchmark.js`;
  - new `public/assets/v6/tokens.css`;
  - `public/assets/v1/benchmark.css` and `v5/tokens.css` stay for cached pages;
  - the shell links `v6`.
- **Tests:**
  - `test/benchmark.test.ts`;
  - a new `test/benchmark-script.node-test.ts` in headless Chrome, as Roadmap's;
  - `test/design.test.ts` for the tokens;
  - the tests that name the shell's `v5/tokens.css`, moved to `v6`.
- **Outside the repository:**
  - the harness's `export.py` writes the per-language figures;
  - the approved cost file is read as it is.
- **Database, routes and agent text:** none.
- **Documents:**
  - `docs/mockups/benchmark-round3.html`, the approved drawing, with its fonts pointed at `/assets/fonts/v1/` and the Danish figures stripped;
  - `docs/decisions.md`;
  - `CLAUDE.md` and `AGENTS.md` ("Where things live": the stylesheet, the import's usage line, which still names the v1 arguments, and tokens `v6`);
  - `README.md`.
