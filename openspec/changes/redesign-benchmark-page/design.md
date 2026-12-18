## Context

This change rebuilds `/benchmark` to the drawing Fred approved on 17 December 2026 (BM2a, Option A). The page keeps its data file and its download route. The facts below were read on `main` at a472c7f and in the drawing's folder on 17 December 2026. This revision answers the two reviews of the proposal at 7fe441b.

| Fact | Where | Consequence |
| --- | --- | --- |
| `page.tsx` (720 lines) draws eight charts in ten sections. It has three GET selects, thirteen pair links and a "Chart values" table under each chart. | `src/benchmark/page.tsx` | It is replaced chart by chart (D-1, D-7). |
| The drawing is made by `generator/gen.py`, which computes every figure and title from `data.json`, the cost file and the bench-v2 page and score files. `chart.js` draws each chart at the container's width. `interact.js` adds highlighting. The no-JS view is each chart drawn once at 1440 px and once at 390 px. | the drawing's `generator/`, `README.txt` | Title rules (D-2) and drawings (D-3) are ported from `gen.py` and `chart.js`. The server renders what the drawing's no-JS view shows. |
| `gen.py` asserts that every one of the 64 rows of `data.json` reproduces, to 0.01, from `readers.jsonl` through `export.py`'s alias mapping and index formula. It then pools each row's runs by language of the page. | `gen.py`, lines 200–216 | The language figures can come from the same export that wrote the committed rows (D-6). |
| The scored pages: English 41 pages from 21 documents, Portuguese 14 from 7, Spanish 12 from 3, and Danish 1 from 1. | `bench-v2/pages.tsv` with `scores/readers.jsonl` [measured] | A figure for one language over one page is a per-page figure. The import sets a floor, and a language under it appears nowhere in `data.json` or on the page (D-6, invariant 5). |
| The drawing as delivered embedded a Danish index (`da`) on all 64 rows (`D.rows[].lang`), with its name and page count. | `docs/mockups/benchmark-round3.html` at 7fe441b | Stripped from the committed drawing in this revision. The drawing's script draws only `D.langs` (`en`, `pt`, `es`), so no chart changes; its languages subtitle now ends "languages under 10 pages left out." |
| The cost file has 64 rows keyed by model and effort. Its top level has `bench`, `written`, `source` (a local path), `method`, `prices` (per model, with URLs) and `rows`. Each row has token counts per run, `usd_api_equiv_per_page_mean`, `usd_api_equiv_per_run_mean`, `min`, `max`, `usd_per_run_each`, `reported_usd_per_run`, `sanity`, `coverage`, `prices_per_mtok`, `price_source_url`, `reasoning_inside_tokens_out` and `minutes_per_page_median`, which equals the committed row's. Every API cost is above 0 ($0.0009 to $2.43 a page). | `20261217-benchmark-api-cost.json` and `.md` | The import checks the file against its own key list and copies three fields (D-6). The path, tokens and prices never reach the repository. |
| 41 of the 64 rows have no tool-reported cost. Some ran on a subscription, some on a free tier. | `data.json` | The table shows "—" for these, with the note "— means no cost was reported" (D-8). |
| Fable 5.2's best setting (xhigh) has runs 85.19, 85.34 and 85.45. Every other model's best-effort highest run is at most 84.98. Opus 5.5 at medium has a run at 85.23. | `data.json` | The headline claim holds against best efforts only, so it ends "at its best effort" (D-2). |
| `chart.js` draws each chart at the container's width, with two exceptions. `barsA` hands over to `barsB`, horizontal bars, below 560 px, so the 390 px view of the index chart is horizontal bars. The pairs chart sits in a grid beside its 400 px list, so its 1440 px drawing is 610 px wide. | `chart.js` `barsA`, `page.css` `.pairs-grid`, the drawing's `pre-d` and `pre-m` SVGs | D-1 and D-3 keep both. |
| Tab stops per drawing: the 13 bars; in the cost and time charts, the 13 best-effort labels, which are buttons, while all 64 dots have `tabindex="-1"` and are reached only by the script's arrow keys; in the pairs chart, the 8 Pareto pairs, while the other 51 have `tabindex="-1"`. The list beside the pairs chart shows ten pairs. Every setting's figures are in the results table, and the effort and language charts print their numbers. | the drawing's prerendered SVGs [counted] | Without scripts, 51 pairs' figures were reachable by no key and in no text. "All results" gains an "All pairs" table (D-3, D-8). |
| `interact.js` walks every `.dot` of a chart for the arrow keys, including the hidden drawing's, and calls `getBBox()` on them. | the drawing, line 1124 | The page's script looks only inside the focused mark's own SVG (D-5). |
| The drawing's colours use `--p-*`, `--l-*`, `--quad`, `--pareto`, `--plot-bg`, `--grid`, `--faint`, `--bar-ink`, `--heat0` and `--heat1`, and two easter-egg tokens (`--venus` for the logo light, `--angel-hair`). | `generator/page.css`, `chart.js` | Existing roles reuse site tokens. New roles get plain names in `v6/tokens.css` (D-9). |
| The shell allows one inline script of at most 1,024 bytes. A page that needs a script states its size in its proposal. Work, Roadmap and Document load deferred, same-origin, versioned scripts. | `openspec/specs/site-shell/spec.md`, `src/home/work.tsx:259` | The highlighting ships as `/assets/benchmark/v1/benchmark.js` (D-5). |

## Goals / Non-Goals

Goals:
- Build the approved page: the same sections, charts, titles and copy, with the same figures.
- Every figure and title comes from `src/benchmark/data.json`, made by `scripts/import-benchmark.ts`.
- Every chart is complete without JavaScript, and each one downloads as a labelled SVG.
- The page stays within the performance budget and under 600 words outside the results table and the drawings.

Non-goals:
- New runs, models or measures.
- PNG downloads.
- A third drawing width.
- Changes to Agent setup's `recommend`, Work or Home.

## Decisions

### D-1. Charts, in order

Each chart is one `<figure class="card">` in this order. Each has an `h2` title (D-2), a subtitle, the drawing (D-3), a caption where the drawing has one, and a "Download SVG" link (D-4). The chart id is also the card's `id` and the download's id.

| id | Plots | Rows | Drawn from |
| --- | --- | --- | --- |
| `index` | Vertical bars, one per model, sorted high to low, on a 0–100 axis. Each bar is in its provider's colour with the rounded index printed on it, a tick over the top for the run range, the provider mark under the bar, and "Model (effort)" rotated 45°. | Each model's best-effort row: the highest median, with ties broken by row id. | `barsA` (wide); `barsB` (narrow), as `barsA` hands over below 560 px |
| `cost` | Index against API-equivalent dollars per page, on a log axis ($0.0006 to $4). It has one faint line per model through its efforts in effort order and the Pareto line. A quadrant below the median cost and above the median index is shaded. Best-effort dots are larger and labelled, and hollow dots mark partly estimated tokens. | All 64 rows | `scatter("cost")` |
| `time` | Index against median minutes per page, on a log axis (0.09 to 18), in the same form. | All 64 rows | `scatter("time")` |
| `effort` | One dumbbell per model with three or more efforts: hollow at the lowest named effort, filled at the highest, small dots for the efforts between, and the change with "low → xhigh". Models are sorted by change. | Rows grouped by model; `default` is not a named effort. | `effort` |
| `pairs` | Pairs of best-effort rows from different families, at the mean over run pairs. Lines left to a person per 100 is on x and wrong lines published per 100 on y. The chart shows the Pareto line and the quadrant below both medians. Pairs on the line are drawn in their two provider colours and labelled. Beside the chart is an HTML list of the ten pairs with the fewest wrong lines published, with both figures and a mark for those on the line. | Pairs with `run1.pages` ≥ 50 and `run1.documents` ≥ 10 | `pairs`, wide at 610 px beside the 400 px list |
| `kinds` | A heatmap of models by kind of page, with the columns in descending mean index. The stronger the shade, the more lines wrong. The index is shown beside each model, with a stepped key. | Best-effort rows | `kinds` |
| `languages` | A dot plot of the index on English, Portuguese and Spanish pages, one row per model, with number columns. No other language is drawn or named. | Best-effort rows; the languages in `language_pages`, which holds only those that pass D-6's floor | `lang` |

The order of efforts is `minimal, low, medium, high, xhigh, default, ultra, max`, as in `gen.py`. Muse Ember's `default` falls between `xhigh` and `max` by its minutes per page. This replaces `effortOrder` in `page.tsx`.

The index axis starts at zero. The cost and time axes are logarithmic and say "(log scale)". The effort, pairs and languages axes start near the data, as drawn, with every tick labelled. This replaces the rule that every axis starts at zero (row 26, decision 161), as approved in BM2a.

### D-2. Titles computed from the data

Every title, the `h1`, the run line, the captions and the source line are built in `page.tsx` from `data.json`. No figure or model name is typed into the code. The `h1` wording below is settled: the spec holds the full sentence the committed data gives, word for word.
- Each rule has a premise. When the premise does not hold, the title falls back to a neutral name that makes no claim. The neutral names are "Index at each model's best effort", "Index against cost per page", "Index against time per page", "Index at lowest and highest effort", "Reading pairs", "Index by kind of page" and "Index by language of the page".
- The best row and the ranking are as in D-1. `top` is the first-ranked model. `clear` means `top`'s lowest run is above every other model's highest run at its best effort.

| Where | Rule | Committed data gives |
| --- | --- | --- |
| `h1` | If `clear`: "{top} reads UAP files best; all {n} of its runs beat every other model at its best effort". Otherwise: "{top} has the highest index; its run range overlaps {second}'s". `{n}` is written as a word up to ten. `{second}` is the highest-ranked other model whose highest run at its best effort is at or above `top`'s lowest run, that is, whose run range overlaps `top`'s. Where `top`'s median lies does not enter the rule. | "Fable 5.2 reads UAP files best; all three of its runs beat every other model at its best effort" |
| `index` | If `clear`: "{top} reads UAP files best". Otherwise, the `h1`'s second form. | "Fable 5.2 reads UAP files best" |
| `cost` | Over the cost frontier (no other row is cheaper or equal with a higher index), find the cheapest row within 0.5 points of the top index. It gives "{model} at {effort} effort comes within {gap} points of the top for {$} a page". With a gap of 0.0 it gives "{model} at {effort} effort has the top index for {$} a page". Dollars have two decimals, or two significant digits below $0.01. | "Fable 5.2 at low effort comes within 0.3 points of the top for $0.26 a page" |
| `time` | Find the run of the time frontier held by one model at its slow end, and its first point's seconds per page. It gives "From {s} seconds a page up, {model} is the best reader at any speed". | "From 11 seconds a page up, Fable 5.2 is the best reader at any speed" |
| `effort` | Count the models whose absolute change from the lowest to the highest effort is under one point, so a fall of 1.2 counts as a point or more. If that is at least half: "Thinking harder moves {k} of {n} models by less than a point". Otherwise: "Thinking harder moves {n−k} of {n} models by a point or more". | "Thinking harder moves 9 of 13 models by less than a point" |
| `pairs` | Take the model in the most Pareto pairs; a tie goes to the higher rank. "{model} is in {k} of the {m} best reading pairs". | "Fable 5.2 is in 6 of the 8 best reading pairs" |
| `kinds` | The hardest kind has the lowest mean index over best rows. Count the models whose lowest kind it is. Handwritten pages give "Handwriting is the hardest page for {all }{k} models", any other kind "{Kind} pages are the hardest for {k} models". | "Handwriting is the hardest page for all 13 models" |
| `languages` | Take each language's mean gap below English over best rows. If both gaps are positive and differ by under one point: "{A} and {B} pages score {gA} and {gB} points below English". If both are positive otherwise: "{A} pages are the hardest, {gA} points below English". | "Spanish and Portuguese pages score 6.0 and 5.4 points below English" |

- **Subtitles and captions.** These follow the drawing, with numbers filled in from the data:
  - the cost and time captions name the frontier ("On the Pareto line: …");
  - the cost note names the partly estimated rows and is left out when there are none;
  - the languages subtitle ends "languages under 10 pages left out." and names no language, since `data.json` holds none under the floor;
  - the languages caption counts the models that read English best and names each smaller set's documents or main collection.
- **The run line and source line.** The run line is "{date} · {pages} pages · {documents} documents · {models} models · {runs} runs each". When rows differ in runs, it says "1 to 3 runs". The source line is "{bench} · {pages} pages, {documents} documents · {runs} runs each · stillalone.org/benchmark".

Rejected: titles written by hand at each refresh. A refresh that changes the leader would leave a false sentence on the page.

### D-3. Server-rendered SVG, two widths

Each chart is a function `(board, width, mode) → { svg, height }`, ported from the matching function in `chart.js`. Hono JSX renders it on the server.
- **Two widths.** The page draws each chart twice, as the drawing's no-JS view does: a wide drawing and a narrow one at 332 px (the card's inner width at 390). The wide drawing is 1038 px (the card's inner width at 1440), except the pairs chart's, which is 610 px because the list takes the rest of the row. The narrow index chart is the horizontal bars `barsA` hands over to below 560 px; only Option B's wide panel and the A/B switch are dropped.
- **The CSS switch.** A media query shows one drawing at a time, and each scales to the card's width. The drawing switches at 615 px. The build moves the switch to the viewport width at which a 1038 px drawing's 13 px text would draw under 11 px. Below that width the narrow drawing shows, at no more than 480 px wide. That switch is at 878 px of chart space (1038 × 11 ÷ 13), where the pairs chart beside its 400 px list and 28 px gap would have only 450 px. So the pairs list stacks earlier, wherever the pairs chart's column beside it would fall under 516 px (610 × 11 ÷ 13), that is, below 944 px of card width; the drawing stacks it at 820 px of viewport. The pairs chart's 13 px text then never draws under 11 px beside the list.
- **Label placement.** `chart.js` places labels with canvas text measurement, which the server does not have. `src/benchmark/text.ts` holds advance widths for the characters the labels use, measured once from the self-hosted Inter (weights 400, 500 and 600) and JetBrains Mono. Any other character counts as the widest Latin advance, so an estimate can only overstate. `place()` is ported as it is: a label may cover a dot, never another label. A label with no room is dropped, as in the drawing.
- **What the label tests check.** Server widths differ from a browser's, so the build does not require the same kept labels as the drawing. It checks, at each drawing's width, that no two kept labels overlap by their computed boxes, and that the required labels are kept: every bar's model and effort and every axis title; in the cost and time charts each Pareto point's label; in the pairs chart each Pareto pair's label. One exception is the drawing's: the 332 px cost and time drawings carry no effort label for a Pareto point that is not its model's best effort (`benchmark-round3.html:792`; 14 in the cost chart and four in the time chart today), so at 332 px only their best-effort labels are required. Those points keep their names and their figures in "All results".
- **Markup.** Marks use classes from `benchmark.css` rather than the drawing's inline `style` and `font-family` attributes. In the drawing those attributes are 65% of the chart markup [measured: 447,555 bytes for both widths of the seven charts, 156,254 without them].
- **Mark names.** A dot or bar carries one `aria-label` with its tooltip's text, which the script reads (D-5), and no `data-tip` copy. A model's label button in the cost and time charts keeps the drawing's short `aria-label` ("Fable 5.2, highlight its efforts") and carries the tooltip text in `data-tip`, since there the two differ.
- **Keyboard and screen reader without scripts.** The Tab stops are the drawing's: the bars, the best-effort label buttons of the cost and time charts, and the Pareto pairs. The hidden drawing is `display: none`, so it takes no focus and is not in the accessibility tree. The other dots keep `tabindex="-1"` and their names. Every figure a chart plots is also in text that a keyboard reaches without scripts: each setting's in "All results", and each plotted pair's in the "All pairs" table of "All results" (D-8).
- **Hooks.** The drawing's `data-m` hooks (one model's line, dots and labels) and `.dot` stops are kept.

Rejected:
- Client-side drawing with the drawing's 80 KB data script and `chart.js`, against D-1 of the design system and the budget.
- A single width with horizontal scrolling. The current page does this, and the UX sweep of 15 December found its scatter and heat map clipped on phones.

### D-4. Downloads

`GET /benchmark/chart/<id>.svg` stays: the same route, headers, theme cookie and inlined token values.
- **Ids.** The seven ids of D-1 replace the eight current ones. `pairs` and `kinds` keep their ids and serve the new charts. The retired ids `pair-matrix`, `pair-heatmap-high`, `index-best`, `index-all`, `errors` and `index-time` answer 404.
- **Frame.** The frame is 1600×900, as the drawing's main download. It holds the title and subtitle wrapped, the chart drawn by the same function at the frame's inner width, the source line and the logo, kept whole as row 26's fix requires.
- **File name.** `uap-bench-v2-<id>.svg`, from `bench`.
- **Link.** The page's link text is "Download SVG".

Left out: the drawing's PNG downloads at 1600×900 and 1200×1200. They need rasterising in the browser or in the Worker, and the SVG serves both uses.

### D-5. The highlighting script

`public/assets/benchmark/v1/benchmark.js` is the drawing's `interact.js`, minified, with three changes:
- it reads the tooltip text from `data-tip` where a mark has one, and otherwise from `aria-label` (D-3). The drawing finds a mark with `closest("[data-m],[data-tip]")`, and bars and pairs carry neither once `data-tip` is gone. The script finds them with `closest("[data-m],[data-tip],.bar,.dot")`, and the stylesheet's pointer cursor takes the same selector;
- Left and Right look only at the `.dot` marks in the focused mark's own `<svg>`, which is the drawing on screen. The drawing's script queried every `.dot` in the chart, the hidden drawing's included, and called `getBBox()` on them;
- `window.__ix` is dropped, since nothing redraws.

Highlighting and pinning read `dataset.m`, so the server gives every mark of a model its `data-m`, the headline bars included (the drawing's bars lacked it), and each pair dot the pair's.

It loads with `defer` from the page's own origin. Its size is about 2.4 KB [the drawing's minified copy is 2,385 bytes]; the spec caps it at 3,072 bytes. It keeps the polite live region and the `preventDefault` on Space.

The hidden drawing carries no `inert`. `display: none` already takes it out of the tab order and the accessibility tree. Which drawing is hidden depends on the viewport, so a fixed `inert` would disable the one on screen at some width. Setting it from the script would add a resize listener for no gain.

What it does, as drawn:
- **Hover, focus and tap.** Pointer hover, focus or tap on a model's mark dims every other model in that chart and shows a polite live-region tooltip inside the card.
- **Pin.** Click, Enter or Space pins the model; Escape clears it.
- **Arrow keys.** Left and Right step, by position, through one model's efforts or through the pairs of the drawing on screen.
- **No-JS view.** It adds nothing to the no-JS view and fetches nothing.

External rather than inline:
- the shell's "one inline script of at most 1,024 bytes" check stays true;
- the file is cached for a year under a versioned path;
- Work, Roadmap and Document load their scripts the same way.

### D-6. Where the new figures come from

`node scripts/import-benchmark.ts <scoreboard.json> <api-cost.json>` reads two files and records each name with the SHA-256 of its bytes. The usage line in `CLAUDE.md` and `AGENTS.md` still names v1's arguments and is corrected.
- **Languages: the harness writes them.** `export.py`, outside the repository, adds:
  - `languages` to each row: the index on each language's pages that passes the floor below, all runs pooled, with `gen.py`'s formula (100 − 100 × errors ÷ answer-key lines). Today that is `en`, `pt` and `es`;
  - at the top, `language_pages`: for every scored language, its pages, its documents and the collection with most pages.

  The export, not the import, reads the per-page `readers.jsonl`, so the import's input stays aggregate only (update-benchmark-v2 D-6). The export also writes `written` as the date of the last scored run (2026-12-13), not the day it runs, so the run line keeps its date.
- **Each input has its own key list.** The import checks each file against its own list before it reads a value, and refuses a key outside it:
  - `scoreboard.json`: today's top, row, run, kind, error, pair and rate keys (`scripts/import-benchmark.ts`), plus `languages` on rows (keys `en`, `pt`, `es` and any other two-letter language) and `language_pages` at the top (per language: `pages`, `documents`, `collection`).
  - The cost file: at the top `bench`, `written`, `source`, `method`, `prices` and `rows`; on each row the keys the Context lists, with `coverage` checked for `scored_calls_estimated`. `prices` is checked only for `read_date`; its per-model entries are read by nothing.

  Accepting `source`, tokens and prices as input keys does not let them through: the output is a fixed projection, below.
- **Output projection.** `data.json` is written from a fixed list of output fields, never by copying an input object:
  - from the scoreboard, today's fields, with each row's `languages` and the top's `language_pages` kept only for languages at or over the floor;
  - from the cost file, on each row `usd_api_per_page` (from `usd_api_equiv_per_page_mean`) and `tokens_estimated` (true when `coverage.scored_calls_estimated` > 0), and at the top `cost_prices_read` (from `prices.read_date`).

  No token count, price, URL, method, `source` path, per-run dollar figure or sanity figure reaches the file. A language under the floor reaches neither the rows nor `language_pages`, so Danish appears nowhere in `data.json`.
- **Checks before writing anything.** On any failure, the existing `data.json` stays byte for byte:
  - both files name the same `bench`;
  - the cost file has exactly one row for each scoreboard row and no other;
  - each cost row's `minutes_per_page_median` equals the scoreboard row's;
  - every API cost is a number above 0. A cost of 0 means a missing price, not a free run;
  - every language figure is a number or null;
  - a row carrying the index of a language with fewer than 10 pages or 3 documents in `language_pages` refuses the file (invariant 5);
  - a key outside the file's own list refuses the file.
- **Output.** It is byte-identical for the same inputs. The refresh adds keys and changes one value, the scoreboard's SHA-256 in `sources`, since `export.py` now writes more bytes. A test checks every other value against the file at a472c7f. The pull request records the new SHA-256 from `shasum -a 256` on the file, apart from the import's own printout.
- **The inputs stay outside the repository.** Both files are on Fred's Mac (`~/.config/stillalone/bench-v2/` and the drawing's folder). A reviewer cannot rebuild `data.json` from the repository alone. The pull request gives the two SHA-256 values and the command, so anyone with the files can rebuild it byte for byte. The tests use small inputs held in memory.
- **No CSV change.** The approved drawing offers no CSV, so `/benchmark/scoreboard.csv` keeps its columns and its test is unchanged. The new figures are on the page, in the downloads and in "All results".

Rejected:
- Reading `pages.tsv` and `readers.jsonl` in the import. Per-page records would pass through repository code and test fixtures.
- Folding cost into `export.py`. The approved cost is the 17 December file, which has its own method and coverage notes; copying it keeps one source.
- Adding the cost and language columns to `/benchmark/scoreboard.csv`. The drawing does not offer it, and it is not needed to build the page.

### D-7. What is dropped from the current page

- the sticky sub-header;
- the `h1` "Which two models should read together?" and its opening paragraph;
- the Agent setup suggestion line and its red rule;
- the model select, the partner sentence and the thirteen "List the pairs of" links;
- the pair matrix and the high-effort pair heatmap;
- "The board today" and its six counts;
- the two ladders, with their ranks, brackets, run ticks and "unstable";
- the effort selects;
- the "What goes wrong" bars (their four figures stay as table columns);
- the linear time chart;
- the "Chart values" tables;
- the gap columns of "Every number": price per page, run date, returned model id, producing commit and raw files;
- "Run it yourself", with its placeholder command;
- "What this cannot tell you" and its six limits;
- the `model` and `effort` query parameters.

`ranked`, `models`, `name`, `Row` and `Data` stay exported for `recommend.ts`, `work.tsx`, `home/page.tsx` and `agents/routes.tsx`.

### D-8. The results table and missing values

"All results" is a `<details>`, closed by default as drawn, with the drawing's 16 columns and group headers.
- **Sorting.** Each column header is a GET link (`sort`, `dir`) to `#results`. A request with `sort` renders the details open. Unknown values fall back to index, descending. With scripts off, the sort works the same.
- **"—".** A null tool-reported cost reads "—". The table's note says "— means no cost was reported", not the drawing's "— means it ran on a subscription": some of these 41 rows ran on a free tier, and the data does not say which.
- **Other nulls.** Any other null reads "not measured yet", and a measured 0 reads 0.
- **Charts.** A chart leaves out a row whose figure on either axis is null. It never draws a null as 0.
- **Measured 0 on a log axis.** A log axis cannot place 0. The import refuses an API cost of 0 (D-6). A measured 0 minutes per page stays in the table as 0, is left out of the time chart, and the chart's note says "{n} at 0 minutes not drawn on the log scale". No such row exists today.
- **"All pairs".** Under the results table, inside the same `<details>`, a second table lists every plotted pair: the two models, lines left to a person and wrong lines published per 100, and whether it is on the Pareto line, in ascending wrong lines published. It gives the 51 pairs the chart does not label a text home that a keyboard reaches without scripts. It is closed with "All results", so the page looks as drawn.

### D-9. Colours and stylesheets

`public/assets/v6/tokens.css` holds every v5 token with its v5 value. The shell links it, and v5 stays for cached pages. It adds plain names, in both themes, for the roles the site lacks:
- `--lang-en`, `--lang-pt`, `--lang-es`;
- `--chart-quad`, `--chart-quad-line`;
- `--chart-plot`;
- `--chart-faint`;
- `--chart-bar-ink`.

The values are the drawing's, with one exception. The drawing's light `--l-pt` (`#A87400`) gives only 3.73:1 on `--page` as the "PT" column heading, so light `--lang-pt` darkens it to `#966700` (4.55:1 on `--page`, 4.96 on white) [computed].

Existing roles reuse site tokens:
- providers: `--provider-*` and `--provider-*-text`;
- the heat scale: `--heat-lo`, `--heat-hi`;
- grid lines: `--chart-rule`;
- the Pareto line: `--text`;
- the logo light: `--band`, as today's downloads.

Anthropic, OpenAI and xAI differ from the drawing by a few units of each channel. Meta stays the site's gold `--provider-meta` where the drawing has blue, the same as on Review and Profiles; the spec holds this. The two easter-egg tokens of the drawing are not used.

**Bars.** The index bars are filled with `--provider-*-text`, not `--provider-*`, so the score printed on each bar reaches 4.5:1 [computed]:
- light theme, white ink: 5.37 to 6.18;
- dark theme, `#0E1116` ink: 7.10 to 8.72.

With `--provider-*`, white on Anthropic (`#C8552B`) gives 4.38, and on Meta's gold 3.25. Dots and lines keep `--provider-*`.

`public/assets/benchmark/v1/benchmark.css` replaces `public/assets/v1/benchmark.css`, which stays for cached pages. It holds no colour literal and no easter-egg token. The downloads inline the theme's values of the tokens they use, as today.

### D-10. Performance budget

The page must meet the budget in `openspec/specs/site-shell/spec.md`. Staging deploys only from `main`, so the build cannot be measured there before Fred merges. The measurements run in two steps:
- **Before merge, in the pull request.** On the branch, `npm run dev` serves the Worker locally with its assets. HTML bytes (raw, and gzip by `gzip -9`), script and stylesheet sizes, request list, page heights, word count and screenshots are measured there, and Lighthouse mobile is run against it with its command. These are the merge evidence, as row 26's were (add-benchmark-page task 6.3).
- **After merge, on staging.** Lighthouse mobile on `https://staging.stillalone.org/benchmark` is rerun and recorded on the pull request. A miss there blocks the production deploy, which is manual, until a fix is merged.

| Check | Target | Basis |
| --- | --- | --- |
| Requests on first render | Same origin only. Two new requests: `benchmark/v1/benchmark.css`, and `benchmark.js` (deferred). | D-3, D-5 |
| Shell script | Unchanged: one inline script of at most 1,024 bytes | site-shell |
| Page script | At most 3,072 bytes, deferred | D-5 |
| HTML | At most 300,000 bytes uncompressed and 50,000 gzip. The drawing's chart markup for both widths comes to about 156 KB, or 23 KB gzip, without inline styles [measured]. | D-3 |
| Lighthouse mobile on `/benchmark`, locally before merge and on staging after | Performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1 | site-shell |
| Height | About 6,630 px at 1440 and 8,100 px at 390, against 21,490 px today | the drawing, measured |

Nothing about the charts loads after first paint. The SVGs have fixed `viewBox` sizes and so add no layout shift.

### D-11. Word budget

The page stays under 600 visible words in `<main>`, outside the "All results" `<details>` (both its tables) and outside the chart SVGs. A test counts them on the committed data.
- The drawing has 612 such words with Option B removed. Of these, 84 are the source line repeated under seven charts.
- The build draws the source line inside each chart's SVG, where the download needs it anyway, and links "Download SVG" in place of "Download PNG 1600×900 · 1200×1200 · SVG". That leaves about 520 words.

The live page has 5,331 words in all.

### What was left out to keep the change small

- Option B (horizontal bars) and the A/B switch.
- The PNG downloads and the 1200×1200 size.
- Redrawing at the real container width. Tablets see a scaled drawing.
- The drawing's review banner.
- A third drawing width.
- Any change to Agent setup, Work, Home or `recommend`.
- New runs or measures. Per-language columns in the results table: the language chart prints its numbers.
- New columns in `/benchmark/scoreboard.csv` (D-6): the drawing does not offer the CSV.
- An archive view of the old page, which stays in Git history.

## Risks / Trade-offs

- **Label estimates.** Server-side text widths are estimates. Overstating keeps labels apart, but a few may be dropped where the drawing kept them. The tests check that no two labels collide and that the required labels are kept (D-3); the screenshots in task 9 list any other label the drawing has and the build drops.
- **Tablet text.** Between the switch point and about 1,100 px, the wide drawing's text draws smaller than in the drawing with JS on, which redraws at the real width.
- **Titles after a refresh.** A refresh can turn a claim into its neutral name. That is the intended trade: a neutral title rather than a false one.

## Settled questions

The proposal at 7fe441b left two questions open. Both are settled by its review, and the spec holds the answers:
1. **Meta's colour.** Meta keeps the site's gold `--provider-meta`, the same on Review and Profiles. The drawing's blue is not used.
2. **The headline's last words.** The `h1` is D-2's clear form, ending "at its best effort": "Fable 5.2 reads UAP files best; all three of its runs beat every other model at its best effort". The drawing stops at "every other model", which overclaims: Opus 5.5 at medium has a run at 85.23, above Fable 5.2's lowest run of 85.19.
