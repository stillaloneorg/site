## MODIFIED Requirements

### Requirement: Benchmark page route
The Worker SHALL answer `GET /benchmark` with status 200 and an HTML page rendered on the server inside the shared shell, with `current="Benchmark"`, the cookie theme and, for a signed-in person, the signed-in header. The page SHALL read its figures only from the committed `src/benchmark/data.json`. Rendering it for an anonymous visitor SHALL make no D1 query, no R2 read and no fetch.

The page SHALL load one script of its own, `/assets/benchmark/v1/benchmark.js` with `defer`, of at most 3,072 uncompressed bytes. The only other script it may load is the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed at least one measurement tool; that loader starts no request before the page has painted. The page SHALL load no resource from another origin on first render. It SHALL link `/assets/benchmark/v1/benchmark.css` as the first element of its content, and SHALL keep the shell's single inline script and single font preload. Every heading, figure, chart drawing and list SHALL be in the HTML, so the page is complete with scripts disabled. The page's structured data SHALL be a `Dataset` whose `name` is the page's computed `h1`.

A signed-in response SHALL carry `Cache-Control: private, no-store`. On staging every response, a missing chart included, SHALL carry `X-Robots-Tag: noindex, nofollow`.

#### Scenario: The served agent link opens /benchmark as HTML with status 200
- **GIVEN** the benchmark address written in section 5 of the served `/agents.txt`
- **WHEN** that address is requested
- **THEN** the response is 200 with `Content-Type` `text/html`
- **AND** the page's `<h1>` text is exactly "Fable 5.2 has the highest index; its run range overlaps Opus 5.6's"
- **AND** the page's `Dataset` structured data has that same sentence as its `name`

#### Scenario: Both themes mark Benchmark current and staging sends noindex
- **WHEN** `/benchmark` is requested on staging with no theme cookie, with `theme=dark`, and with a signed-in session
- **THEN** the root carries `data-theme="light"`, then `data-theme="dark"`, and in each the Benchmark links of the main and compact menus carry `aria-current="page"`
- **AND** the signed-in response shows the handle and carries `Cache-Control: private, no-store`
- **AND** every response, and `GET /benchmark/chart/unknown.svg` (404), carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: Anonymous rendering needs no D1, loads one deferred script and is complete without it
- **GIVEN** an environment whose `DB`, `SCANS` and `EXPORTS` bindings and global `fetch` throw on any use
- **WHEN** `/benchmark` is requested without a session cookie
- **THEN** the response is 200
- **AND** the HTML passes the shell resource check (one inline script of at most 1,024 bytes, at most one font preload, every resource on the page's origin) and links `/assets/benchmark/v1/benchmark.css` before any other element of the content
- **AND** with no measurement ID configured for either tool, the only `<script src>` is `/assets/benchmark/v1/benchmark.js` with `defer`, the served file is at most 3,072 bytes, and the HTML contains no inline script other than the shell's
- **AND** without running any script, the HTML holds the seven chart titles, a wide and a narrow SVG drawing for each chart, the ten-pair list, the 74 rows of the results table and the 77 rows of "All pairs"
- **AND** the HTML contains none of the data file's source keys such as `per_run` or `range_over_run_pairs`

### Requirement: Scoreboard import
`scripts/import-benchmark.ts` SHALL build `src/benchmark/data.json` from two files: `scoreboard.json`, written by the UAP-Bench v2 harness, and the API-cost file. It SHALL record each file's name and the SHA-256 of its original bytes.

Each input SHALL have its own list of accepted keys:
- `scoreboard.json`: the page fields of the previous import, plus `languages` on rows and `language_pages` at the top (`pages`, `documents` and `collection` per language);
- the cost file: at the top `bench`, `written`, `source`, `method`, `prices` and `rows`; on each row the keys the approved file of 17 December 2026 carries (token counts, `usd_api_equiv_per_page_mean`, `usd_api_equiv_per_run_mean`, `min`, `max`, `usd_per_run_each`, `reported_usd_per_run`, `sanity`, `coverage`, `prices_per_mtok`, `price_source_url`, `reasoning_inside_tokens_out`, `minutes_per_page_median`, `model` and `effort`).

The output SHALL be written from a fixed list of output fields, never by copying an input object.

Before writing anything it SHALL check both inputs whole:
- both name the same `bench` value;
- every row has its model, effort and runs, and as many distinct run numbers as runs;
- every pair names two rows present in the file whose models are of different families;
- the cost file has exactly one row for each scoreboard row (by model and effort) and no other;
- each cost row's `minutes_per_page_median` equals the scoreboard row's;
- every API cost is a number above 0;
- every other figure is a number or null;
- a row carries a language's index only when `language_pages` gives that language at least 10 pages from at least 3 documents;
- no key outside the file's own list is present.

From the cost file it SHALL write only each row's mean API-equivalent dollars per page (`usd_api_per_page`), whether the row's tokens are partly estimated (`tokens_estimated`), and the date the prices were read (`cost_prices_read`). It SHALL write `language_pages` only for languages at or over the floor, so a language under it appears nowhere in the data file. On any failure it SHALL write nothing and leave the existing data file unchanged. The same inputs SHALL give byte-identical output. No page id, page text, per-page figure, token count, price, local path or price source SHALL reach the data file.

#### Scenario: Imports reproduce the hashes and failed refreshes preserve the copy
- **GIVEN** a small `scoreboard.json` and a small cost file held in memory, whose SHA-256 values are written in the test
- **WHEN** they are imported twice
- **THEN** both outputs are byte-identical and record both file names with the expected SHA-256 values
- **AND** the output holds `usd_api_per_page` and `tokens_estimated` on each row and `cost_prices_read`, and holds no `source`, `method`, token count, price or price URL from the cost file, although the cost file carries all of them
- **AND** with a `language_pages` entry of 1 page from 1 document for a language no row carries, the output's `language_pages` omits that language
- **WHEN** a refresh is run with a pair naming a row absent from the file, again with a pair of two Anthropic models, again with a row listing run 1 twice, again with a scoreboard row carrying a `pages` key, again with a cost row carrying a `page_id` key, again with a cost file missing one row, again with a cost row for a setting not in the scoreboard, again with a cost row whose minutes per page differ, again with a cost row whose API cost is 0, and again with a row carrying a `da` index while `language_pages` gives `da` 1 page
- **THEN** each refresh fails and the stored data file is the previous one, byte for byte

#### Scenario: The committed refresh only adds keys
- **WHEN** the committed `data.json` is compared with the one at `main` a472c7f
- **THEN** every key and value present at a472c7f is unchanged except `sources[0].sha256`, the scoreboard's digest, which changes because the harness now writes the language fields
- **AND** `sources[0].name` is still `scoreboard.json`, and the new digest is 64 lowercase hex characters equal to the one recorded in the pull request from `shasum -a 256` on the imported file
- **AND** the only new keys are `languages` and the cost fields on rows, `language_pages` and `cost_prices_read` at the top, and the second source
- **AND** every row's `languages` and the top's `language_pages` hold exactly the keys `en`, `pt` and `es`, and the string `"da"` appears nowhere in the file

### Requirement: Approved order and labels
The page SHALL follow the drawing approved as BM2a (`docs/mockups/benchmark-round3.html`, Option A), in this HTML order:
1. An opening with the imported `bench` value as kicker, the computed `h1`, one lede sentence and the run line.
2. Seven chart cards with the ids `index`, `cost`, `time`, `effort`, `pairs`, `kinds` and `languages`. Each card holds an `h2` title, a subtitle, a wide and a narrow drawing, a caption where drawn and a "Download SVG" link. The wide drawing SHALL be 1038 px wide, except the pairs chart's, which SHALL be 610 px beside its list. The narrow drawing SHALL be 332 px wide, and the narrow index chart SHALL be horizontal bars, as the approved drawing draws it below 560 px. The index chart SHALL group a model's efforts, lowest first, with its best effort in the full provider colour, the others lighter, and only the best effort's score printed (decision 439).
3. "All results" (`#results`), a closed `<details>` with the results table and, under it, the "All pairs" table.
4. "How it is measured" (`#method`), with five items and a link to `/about#method`.

The run line and every chart's source line SHALL be built from the data. The index chart's value axis SHALL start at zero. The cost and time charts SHALL use logarithmic x axes labelled "(log scale)". Every other axis SHALL label its ticks.

The languages chart SHALL draw and name only the languages in `language_pages`.

The words "preliminary", "official", "recommended", "we recommend" and "best model" SHALL not appear. Visible words in `<main>`, outside the "All results" `<details>` and outside the chart SVGs, SHALL number fewer than 600.

#### Scenario: Sections follow the approved order
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the opening, the seven card ids in the order above, `#results` and `#method` appear once each and in that order, and the kicker reads "UAP-Bench v2"
- **AND** the page contains none of the ids `q`, `mxH`, `nowBandH`, `ladH`, `dbH`, `ledH`, `costH`, `tbH`, `runH` or `cantH`, and none of the words listed above
- **AND** the run line reads "21 Dec 2026 · 68 pages · 32 documents · 15 models · 3 runs each"
- **AND** each card holds two SVG drawings, `viewBox` widths 1038 and 332, except `pairs`, whose are 610 and 332
- **AND** the index card's wide drawing has vertical bars and its narrow drawing horizontal bars, one group per model in the same order and one bar per effort in a group
- **AND** the languages chart names English, Portuguese and Spanish, its subtitle ends "languages under 10 pages left out.", and the HTML does not contain "Danish"

#### Scenario: Axes and word budget
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the index chart's lowest axis value is 0, and the cost and time axis titles contain "log scale"
- **AND** the visible words in `<main>` outside the "All results" `<details>` and the chart SVGs number fewer than 600

### Requirement: Pair figures and their labels
The pairs chart SHALL plot one dot per pair of best-effort rows of different families, where a model's best-effort row is the one with the highest median index. Each dot SHALL sit at the mean over run pairs of lines left to a person per 100 lines (x) and wrong lines published per 100 lines (y), after the third reader the site's rule picks has settled what it can.

The chart SHALL draw the Pareto line through the pairs no other pair beats on both counts. It SHALL draw those pairs in their two providers' colours and label them. Beside the chart, an HTML list SHALL give the ten pairs with the fewest wrong lines published, with both figures, and mark those on the Pareto line. The note SHALL name the number of run pairs from the data. The "All pairs" table in "All results" SHALL give every plotted pair with both figures and whether it is on the Pareto line, in ascending wrong lines published.

A pair SHALL be shown only with at least 50 pages over at least 10 documents in its first run.

#### Scenario: Pair labels name the measure, the runs and the best pairs
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the pairs chart's axes say "Lines left to a person per 100" and "Wrong lines published per 100", and the note says "mean of 9 run pairs"
- **AND** the list holds ten pairs in ascending wrong lines published, the first being "GPT-6.3 Astra + Grok 4.7" at 8.4 and 10.7, and the pairs on the Pareto line are marked
- **AND** the "All pairs" table has one row for each dot in the pairs chart's wide drawing, 77 for the committed data, each with the same two figures as that dot's `aria-label`
- **AND** fixture pairs with 50 pages over 10 documents are plotted, while pairs with 49 pages or with 9 documents are not
- **AND** with fixture pairs whose frontier is known, the Pareto line passes through exactly the pairs no other pair beats on both counts

### Requirement: Missing values and generated controls
A null tool-reported cost SHALL read "—" in the results table. The table's note SHALL say "— means no cost was reported" and SHALL not say why. Any other value absent or null in the data SHALL read "not measured yet" in the page, its table and the downloads. A measured 0 SHALL read 0.

A chart SHALL leave out a row or pair whose figure on either axis is null, and SHALL never draw a null as 0. A logarithmic axis SHALL leave out a row whose figure on it is a measured 0, and the chart's note SHALL count those rows; the table SHALL still show 0. The API-equivalent cost SHALL be labelled as priced at API list price with the date the prices were read. A cost the tool reported SHALL be labelled as reported. Neither SHALL be shown as the other.

#### Scenario: Missing values differ from measured zero
- **GIVEN** data with one row whose `errors.added` is 0, whose `kinds.other` is null and whose `usd_reported_per_run` is null, and another whose `usd_reported_per_run` is 6.16 and whose `minutes_per_page_median` is null
- **WHEN** the page is rendered
- **THEN** the first row shows "0" for added lines, "not measured yet" for other pages and "—" under "$ / run reported"
- **AND** 6.16 appears only under "$ / run reported", and the second row has no dot in the time chart and no 0 in its place
- **AND** the table's note says "— means no cost was reported" and the page does not contain "subscription"
- **GIVEN** data with one row whose `minutes_per_page_median` is 0
- **WHEN** the page is rendered
- **THEN** that row shows 0 under "Min / page", has no dot in the time chart, and the time chart's note says "1 at 0 minutes not drawn on the log scale"

### Requirement: Controls without JavaScript
The results table's column headers SHALL be GET links with `sort` and `dir` to `/benchmark#results`, each keeping the other selection. A request with a valid `sort` SHALL render "All results" open, sorted with missing values last. Unknown or malformed values SHALL fall back to index, descending, without an error. The page SHALL read no other query parameter.

With scripts disabled, every figure a chart plots SHALL be in text that the keyboard reaches: a setting's in the results table, a pair's in the "All pairs" table, and the effort and language figures printed in their charts. Tab stops in the drawings SHALL be the bars, the best-effort label buttons of the cost and time charts and the Pareto pairs. The drawing a media query hides SHALL be `display: none`.

#### Scenario: Sorting works without JavaScript
- **WHEN** `/benchmark?sort=minutes&dir=asc` is requested
- **THEN** "All results" is open and its rows are ordered by minutes per page, lowest first
- **AND** each column header links to `/benchmark?sort=<key>&dir=<dir>#results`
- **AND** `/benchmark?sort=bogus&dir=up&model=grok&effort=low` answers 200 with "All results" closed and its rows in index order, highest first, and with the same charts as `/benchmark`

#### Scenario: Every plotted figure is reachable without scripts
- **GIVEN** `/benchmark` rendered from the committed data and opened in headless Chrome at 1440 px and at 390 px with JavaScript disabled
- **WHEN** Tab is pressed until focus leaves `<main>`
- **THEN** focus reaches each bar, each best-effort label of the cost and time charts, each Pareto pair and the "All results" summary, and never an element of the hidden drawing
- **WHEN** Enter is pressed on the "All results" summary and Tab is pressed again until focus leaves `<main>`
- **THEN** focus reaches each sort link
- **AND** every setting's index, cost and minutes and every plotted pair's two figures can be read in its tables
- **AND** no element in the hidden drawing is in the accessibility tree

### Requirement: Save each chart as an image
Each of the seven charts SHALL have a same-origin "Download SVG" link to `/benchmark/chart/<id>.svg`. The response SHALL be `image/svg+xml` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. It SHALL be a 1600×900 frame that holds:
- the chart's computed title and subtitle;
- the chart, drawn by the same chart definition as the page at the frame's width, in the cookie theme, with the colour values of that theme inlined from the tokens stylesheet;
- the source line with the imported `bench` value;
- the chart's units;
- the logo, whose whole name SHALL stay visible whatever font draws it.

No download SHALL contain an easter-egg name. The ids `pairs` and `kinds` SHALL keep answering, with the new charts. An unknown chart id, including the retired ids `pair-matrix`, `pair-heatmap-high`, `index-best`, `index-all`, `errors` and `index-time`, SHALL answer 404.

#### Scenario: Each download link returns its own labelled SVG
- **WHEN** every "Download SVG" link on `/benchmark` is followed, with no theme cookie and with `theme=dark`
- **THEN** there are seven distinct links, and each answers 200 `image/svg+xml` with `nosniff` and an attachment file name `uap-bench-v2-<id>.svg`
- **AND** each body is a standalone 1600×900 SVG containing its chart's title as on the page, "UAP-Bench v2", its units, the source line and the logo, with `data-theme` matching the cookie
- **AND** the marks of each download equal those of the same chart in the page's wide drawing, apart from position and scale
- **AND** each download holds a `<style>` that declares exactly the fixed list of plain token names, and no colour literal outside that style
- **AND** `/benchmark/chart/pair-matrix.svg`, `pair-heatmap-high.svg`, `index-best.svg`, `index-all.svg`, `errors.svg` and `index-time.svg` answer 404, while `pairs.svg` and `kinds.svg` answer 200

#### Scenario: The whole logo name shows in a chart download with any fallback font
- **GIVEN** the name is drawn by whatever serif the viewer has, Georgia or another font wider than Fraunces, with web fonts blocked
- **WHEN** `/benchmark/chart/index.svg` and `/benchmark/chart/pairs.svg` are opened offline, with no theme cookie and with `theme=dark`
- **THEN** the logo shows "Still Alone" whole, with no letter cut by the logo's frame
- **AND** the frames that hold the logo in the download are drawn with `overflow: visible`

### Requirement: Benchmark colours come from tokens
The site SHALL link `/assets/v6/tokens.css`. It SHALL hold every v5 token with its v5 value, and add, in both themes, `--lang-en`, `--lang-pt`, `--lang-es`, `--chart-quad`, `--chart-quad-line`, `--chart-plot`, `--chart-faint` and `--chart-bar-ink`. `/assets/v5/tokens.css` SHALL stay unchanged.

`public/assets/benchmark/v1/benchmark.css` SHALL hold no colour literal and SHALL refer to no easter-egg token name. Providers SHALL use the site's `--provider-*` tokens for dots and lines, and `--provider-*-text` for bar fills. Meta SHALL keep the site's gold `--provider-meta` and `--provider-meta-text`; no benchmark stylesheet or download SHALL give Meta another colour. Provider and language label colours SHALL reach 4.5:1 on the page and surface colours in both themes. The score printed on a bar SHALL reach 4.5:1 on the bar's fill. No colour SHALL be the only carrier of a meaning: every provider and language is also named in text.

#### Scenario: Benchmark colours come from the v6 tokens
- **WHEN** the stylesheets under `public/assets/` are read
- **THEN** `v6/tokens.css` declares every v5 token with the same value and the new tokens in both theme blocks, `v5/tokens.css` is unchanged, and the raw-colour check passes for every file other than the token files
- **AND** `benchmark/v1/benchmark.css` names no easter-egg token
- **AND** `v6/tokens.css` gives `--provider-meta` and `--provider-meta-text` their v5 values, and Muse models' marks on `/benchmark` and in each download use those tokens
- **AND** each provider and language label colour reaches 4.5:1 on `--page` and `--surface`, and `--chart-bar-ink` reaches 4.5:1 on each `--provider-*-text`, in both themes

## ADDED Requirements

### Requirement: Titles computed from the data
The `h1` and every chart title SHALL be computed from `src/benchmark/data.json` by the rules of the change's design D-2. No model name or figure in a title SHALL be written in the code. When a rule's premise does not hold for the data, the title SHALL be the chart's neutral name, which makes no claim.

The `h1` SHALL take one of two forms:
- when the leader's lowest run at its best effort is above every other model's highest run at its best effort: "{leader} reads UAP files best; all {n} of its runs beat every other model at its best effort";
- otherwise: "{leader} has the highest index; its run range overlaps {other}'s", where {other} is the highest-ranked model whose highest run at its best effort reaches the leader's lowest run. Where either model's median lies SHALL not change the form.

The effort title SHALL count a model's change between its lowest and highest effort by its absolute size.

#### Scenario: The committed data gives the approved titles
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the `h1` reads "Fable 5.2 has the highest index; its run range overlaps Opus 5.6's"
- **AND** the chart titles read, in order:
  - "Fable 5.2 has the highest index; its run range overlaps Opus 5.6's"
  - "Fable 5.2 at low effort comes within 0.3 points of the top for $0.26 a page"
  - "From 11 seconds a page up, Fable 5.2 is the best reader at any speed"
  - "Thinking harder moves 9 of 15 models by less than a point"
  - "Fable 5.2 is in 6 of the 10 best reading pairs"
  - "Handwriting is the hardest page for all 15 models"
  - "Spanish and Portuguese pages score 5.8 and 5.8 points below English"
- **AND** each download's title equals its card's title

#### Scenario: Titles follow other data
- **GIVEN** fixture data in which Opus 5.5's best row leads, with all its runs above every other model's best-effort runs
- **WHEN** the page is rendered
- **THEN** the `h1` and the index title name Opus 5.5 and no title names Fable 5.2 as the leader

#### Scenario: Overlapping run ranges give the cautious headline whatever the medians
- **GIVEN** fixture data in which the leader's runs are 80.0, 81.0 and 82.0 and the second model's best-effort runs are 79.0, 79.5 and 80.5, so the ranges overlap while the leader's median lies above the second's range
- **WHEN** the page is rendered
- **THEN** the `h1` reads "{leader} has the highest index; its run range overlaps {second}'s"
- **GIVEN** fixture data in which the leader's runs are 80.0, 80.4 and 82.0 and the second model's are 79.0, 80.3 and 81.0, so the leader's median lies inside the second's range
- **WHEN** the page is rendered
- **THEN** the `h1` has the same form, naming the same two models
- **AND** no title contains "run range of"

#### Scenario: Each chart's title follows changed data
- **GIVEN** a fixture for each chart, built from the committed data with one change:
  - cost: the cheapest row within 0.5 points of the top index is another model's, at another effort and price;
  - time: another model holds the slow end of the time frontier, from another speed;
  - effort: four of thirteen models move by under a point, and one model falls by 1.2 points from its lowest to its highest effort;
  - pairs: another model is in the most Pareto pairs;
  - kinds: typed pages have the lowest mean index, and they are the lowest kind for 7 models;
  - languages: Portuguese scores above English;
- **WHEN** the page is rendered from each fixture
- **THEN** the cost title names that model, effort and price; the time title that model and speed; the effort title reads "Thinking harder moves 9 of 15 models by a point or more", counting the fall of 1.2 as a point or more; the pairs title that model and its count; the kinds title "Typed pages are the hardest for 7 models"; and the languages title is "Index by language of the page"
- **AND** in each fixture, every title whose D-2 rule reads none of the changed figures equals the committed data's, while a title whose rule reads a changed figure may change with it (the time fixture's new slow end is the top index, so the `h1` and the index title name that model too), and each download's title equals its card's

### Requirement: Highlighting on hover and focus
`/assets/benchmark/v1/benchmark.js` SHALL do the following:
- On pointer hover, focus or tap of a model's mark, dim every other model's marks in that chart. Each mark that belongs to a model, bars included, SHALL carry that model's `data-m`; a pair's dot carries the pair's `data-m`.
- Show a polite live-region tooltip inside the card, with the mark's tooltip text as the last item gives it.
- On click, Enter or Space, pin that model. Escape SHALL clear every pin.
- On Left and Right, move focus by position through one model's efforts, or through the pairs, among the marks of the focused mark's own drawing only. It SHALL never measure or focus a mark of the hidden drawing.
- Take the tooltip text from the mark's `data-tip` where it has one, and otherwise from its `aria-label`. A mark is an element of the chart that matches `[data-m]`, `[data-tip]`, `.bar` or `.dot`, so bars and pairs, which carry no `data-tip`, stay marks.

The script SHALL make no request and change no figure. Without it, every mark SHALL keep its `aria-label`.

#### Scenario: Hover, pin and Escape in headless Chrome
- **GIVEN** `/benchmark` rendered from the committed data and opened in headless Chrome at 1440 px
- **WHEN** the pointer moves over Fable 5.2's best-effort dot in the cost chart
- **THEN** the chart carries `hl-on`, only Fable 5.2's marks carry `on`, and the card's tooltip shows that dot's `aria-label`
- **AND** the pointer over a bar of the index chart or a Pareto pair shows that mark's `aria-label`, and over Fable 5.2's label button in the cost chart its `data-tip`
- **WHEN** the dot is clicked, the pointer leaves, and then Escape is pressed
- **THEN** the highlight stays after the pointer leaves and is cleared by Escape
- **WHEN** Fable 5.2's label in the cost chart is focused by Tab, and then Right and Left are pressed
- **THEN** Right moves focus to Fable 5.2's leftmost dot in the wide drawing, a second Right to its next dot to the right, and Left back to the leftmost; no exception is thrown, and focus never enters the narrow drawing
- **WHEN** a Pareto pair in the pairs chart is focused and Right is pressed
- **THEN** focus moves to the next pair to the right in the same drawing
- **WHEN** the same steps run at 390 px
- **THEN** focus stays in the narrow drawing
- **AND** the page made no request after load, and with scripts disabled the same dot has the same `aria-label` and no tooltip element exists

## REMOVED Requirements

### Requirement: Ranks, ties and run coverage
**Reason**: The approved drawing (BM2a) shows each model's best effort as a sorted bar with its run range, and every row has three complete runs. It has no ladders, ranks, brackets or "unstable" label.
**Migration**: `ranked` stays in `src/benchmark/page.tsx` for `recommend` and Work (model-recommendation capability). Run ranges show as the tick on each bar and as the "Run range" column of "All results".

### Requirement: Suggestion line
**Reason**: The approved drawing has no line pointing to Agent setup, and the page now states its findings as titles computed from the data.
**Migration**: Agent setup keeps its recommended models (`recommend`). The page still never says "recommended", "we recommend" or "best model".
