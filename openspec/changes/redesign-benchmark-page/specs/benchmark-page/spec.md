## MODIFIED Requirements

### Requirement: Benchmark page route
The Worker SHALL answer `GET /benchmark` with status 200 and an HTML page rendered on the server inside the shared shell, with `current="Benchmark"`, the cookie theme and, for a signed-in person, the signed-in header. The page SHALL read its figures only from the committed `src/benchmark/data.json`. Rendering it for an anonymous visitor SHALL make no D1 query, no R2 read and no fetch.

The page SHALL load one script of its own, `/assets/benchmark/v1/benchmark.js` with `defer`, of at most 3,072 uncompressed bytes. The only other script it may load is the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed at least one measurement tool; that loader starts no request before the page has painted. The page SHALL load no resource from another origin on first render. It SHALL link `/assets/benchmark/v1/benchmark.css` as the first element of its content, and SHALL keep the shell's single inline script and single font preload. Every heading, figure, chart drawing and list SHALL be in the HTML, so the page is complete with scripts disabled.

A signed-in response SHALL carry `Cache-Control: private, no-store`. On staging every response, a missing chart included, SHALL carry `X-Robots-Tag: noindex, nofollow`.

#### Scenario: The served agent link opens /benchmark as HTML with status 200
- **GIVEN** the benchmark address written in section 5 of the served `/agents.txt`
- **WHEN** that address is requested
- **THEN** the response is 200 with `Content-Type` `text/html`
- **AND** the page's `<h1>` is the headline computed from the committed data and begins "Fable 5.2 reads UAP files best"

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
- **AND** without running any script, the HTML holds the seven chart titles, a wide and a narrow SVG drawing for each chart, the ten-pair list and the 64 table rows
- **AND** the HTML contains none of the data file's source keys such as `per_run` or `range_over_run_pairs`

### Requirement: Scoreboard import
`scripts/import-benchmark.ts` SHALL build `src/benchmark/data.json` from two files: `scoreboard.json`, written by the UAP-Bench v2 harness, and the API-cost file. It SHALL record each file's name and the SHA-256 of its original bytes.

Before copying anything it SHALL check both inputs whole:
- both name the same `bench` value;
- every row has its model, effort and runs, and as many distinct run numbers as runs;
- every pair names two rows present in the file whose models are of different families;
- the cost file has exactly one row for each scoreboard row (by model and effort) and no other;
- each cost row's `minutes_per_page_median` equals the scoreboard row's;
- every cost figure is a non-negative number;
- every other figure is a number or null;
- a row carries a language's index only when `language_pages` gives that language at least 10 pages from at least 3 documents;
- no key outside the page fields is present.

From the cost file it SHALL copy only each row's mean API-equivalent dollars per page, whether the row's tokens are partly estimated, and the date the prices were read. On any failure it SHALL write nothing and leave the existing data file unchanged. The same inputs SHALL give byte-identical output. No page id, page text, per-page figure, local path or price source SHALL reach the data file.

#### Scenario: Imports reproduce the hashes and failed refreshes preserve the copy
- **GIVEN** a small `scoreboard.json` and a small cost file held in memory, whose SHA-256 values are written in the test
- **WHEN** they are imported twice
- **THEN** both outputs are byte-identical and record both file names with the expected SHA-256 values
- **AND** the output holds `usd_api_per_page` and `tokens_estimated` on each row and `cost_prices_read`, and holds no `source`, token count or price URL from the cost file
- **WHEN** a refresh is run with a pair naming a row absent from the file, again with a pair of two Anthropic models, again with a row listing run 1 twice, again with a row carrying a `pages` key, again with a cost file missing one row, again with a cost row for a setting not in the scoreboard, again with a cost row whose minutes per page differ, and again with a row carrying a Danish index while `language_pages` gives Danish 1 page
- **THEN** each refresh fails and the stored data file is the previous one, byte for byte

#### Scenario: The committed refresh only adds keys
- **WHEN** the committed `data.json` is compared with the one at `main` a472c7f
- **THEN** every key and value present at a472c7f is unchanged, and the only new keys are `languages` and the cost fields on rows, `language_pages` and `cost_prices_read` at the top, and the second source

### Requirement: Approved order and labels
The page SHALL follow the drawing approved as BM2a (`docs/mockups/benchmark-round3.html`, Option A), in this HTML order:
1. An opening with the imported `bench` value as kicker, the computed `h1`, one lede sentence and the run line.
2. Seven chart cards with the ids `index`, `cost`, `time`, `effort`, `pairs`, `kinds` and `languages`. Each card holds an `h2` title, a subtitle, the drawing, a caption where drawn and a "Download SVG" link.
3. "All results" (`#results`), a closed `<details>` with the results table.
4. "How it is measured" (`#method`), with five items and a link to `/about#method`.

The run line and every chart's source line SHALL be built from the data. The index chart's value axis SHALL start at zero. The cost and time charts SHALL use logarithmic x axes labelled "(log scale)". Every other axis SHALL label its ticks.

The words "preliminary", "official", "recommended", "we recommend" and "best model" SHALL not appear. Visible words in `<main>`, outside the results table and outside the chart SVGs, SHALL number fewer than 600.

#### Scenario: Sections follow the approved order
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the opening, the seven card ids in the order above, `#results` and `#method` appear once each and in that order, and the kicker reads "UAP-Bench v2"
- **AND** the page contains none of the ids `q`, `mxH`, `nowBandH`, `ladH`, `dbH`, `ledH`, `costH`, `tbH`, `runH` or `cantH`, and none of the words listed above
- **AND** the run line reads "13 Dec 2026 · 68 pages · 32 documents · 13 models · 3 runs each"

#### Scenario: Axes and word budget
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the index chart's lowest axis value is 0, and the cost and time axis titles contain "log scale"
- **AND** the visible words in `<main>` outside the results table and the chart SVGs number fewer than 600

### Requirement: Pair figures and their labels
The pairs chart SHALL plot one dot per pair of best-effort rows of different families, where a model's best-effort row is the one with the highest median index. Each dot SHALL sit at the mean over run pairs of lines left to a person per 100 lines (x) and wrong lines published per 100 lines (y), after the third reader the site's rule picks has settled what it can.

The chart SHALL draw the Pareto line through the pairs no other pair beats on both counts. It SHALL draw those pairs in their two providers' colours and label them. Beside the chart, an HTML list SHALL give the ten pairs with the fewest wrong lines published, with both figures, and mark those on the Pareto line. The note SHALL name the number of run pairs from the data.

A pair SHALL be shown only with at least 50 pages over at least 10 documents in its first run.

#### Scenario: Pair labels name the measure, the runs and the best pairs
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the pairs chart's axes say "Lines left to a person per 100" and "Wrong lines published per 100", and the note says "mean of 9 run pairs"
- **AND** the list holds ten pairs in ascending wrong lines published, the first being "GPT-6.3 Astra + Grok" at 8.4 and 10.7, and the pairs on the Pareto line are marked
- **AND** fixture pairs with 50 pages over 10 documents are plotted, while pairs with 49 pages or with 9 documents are not
- **AND** with fixture pairs whose frontier is known, the Pareto line passes through exactly the pairs no other pair beats on both counts

### Requirement: Missing values and generated controls
A null tool-reported cost SHALL read "—" in the results table, explained by the table's note. Any other value absent or null in the data SHALL read "not measured yet" in the page, its table and the downloads. A measured 0 SHALL read 0.

A chart SHALL leave out a row or pair whose figure on either axis is null, and SHALL never draw a null as 0. The API-equivalent cost SHALL be labelled as priced at API list price with the date the prices were read. A cost the tool reported SHALL be labelled as reported. Neither SHALL be shown as the other.

#### Scenario: Missing values differ from measured zero
- **GIVEN** data with one row whose `errors.added` is 0, whose `kinds.other` is null and whose `usd_reported_per_run` is null, and another whose `usd_reported_per_run` is 6.16 and whose `minutes_per_page_median` is null
- **WHEN** the page is rendered
- **THEN** the first row shows "0" for added lines, "not measured yet" for other pages and "—" under "$ / run reported"
- **AND** 6.16 appears only under "$ / run reported", and the second row has no dot in the time chart and no 0 in its place

### Requirement: Controls without JavaScript
The results table's column headers SHALL be GET links with `sort` and `dir` to `/benchmark#results`, each keeping the other selection. A request with a valid `sort` SHALL render "All results" open, sorted with missing values last. Unknown or malformed values SHALL fall back to index, descending, without an error. The page SHALL read no other query parameter.

#### Scenario: Sorting works without JavaScript
- **WHEN** `/benchmark?sort=minutes&dir=asc` is requested
- **THEN** "All results" is open and its rows are ordered by minutes per page, lowest first
- **AND** each column header links to `/benchmark?sort=<key>&dir=<dir>#results`
- **AND** `/benchmark?sort=bogus&dir=up&model=grok&effort=low` answers 200 with "All results" closed and its rows in index order, highest first, and with the same charts as `/benchmark`

### Requirement: Save each chart as an image
Each of the seven charts SHALL have a same-origin "Download SVG" link to `/benchmark/chart/<id>.svg`. The response SHALL be `image/svg+xml` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`. It SHALL be a 1600×900 frame that holds:
- the chart's computed title and subtitle;
- the chart, drawn by the same chart definition as the page at the frame's width, in the cookie theme, with the colour values of that theme inlined from the tokens stylesheet;
- the source line with the imported `bench` value;
- the chart's units;
- the logo, whose whole name SHALL stay visible whatever font draws it.

No download SHALL contain an easter-egg name. An unknown chart id, including the ids of the earlier page, SHALL answer 404.

#### Scenario: Each download link returns its own labelled SVG
- **WHEN** every "Download SVG" link on `/benchmark` is followed, with no theme cookie and with `theme=dark`
- **THEN** there are seven distinct links, and each answers 200 `image/svg+xml` with `nosniff` and an attachment file name `uap-bench-v2-<id>.svg`
- **AND** each body is a standalone 1600×900 SVG containing its chart's title as on the page, "UAP-Bench v2", its units, the source line and the logo, with `data-theme` matching the cookie
- **AND** the marks of each download equal those of the same chart in the page's wide drawing, apart from position and scale
- **AND** each download holds a `<style>` that declares exactly the fixed list of plain token names, and no colour literal outside that style
- **AND** `/benchmark/chart/pair-matrix.svg` and `/benchmark/chart/index-best.svg` answer 404

#### Scenario: The whole logo name shows in a chart download with any fallback font
- **GIVEN** the name is drawn by whatever serif the viewer has, Georgia or another font wider than Fraunces, with web fonts blocked
- **WHEN** `/benchmark/chart/index.svg` and `/benchmark/chart/pairs.svg` are opened offline, with no theme cookie and with `theme=dark`
- **THEN** the logo shows "Still Alone" whole, with no letter cut by the logo's frame
- **AND** the frames that hold the logo in the download are drawn with `overflow: visible`

### Requirement: Benchmark colours come from tokens
The site SHALL link `/assets/v6/tokens.css`. It SHALL hold every v5 token with its v5 value, and add, in both themes, `--lang-en`, `--lang-pt`, `--lang-es`, `--chart-quad`, `--chart-quad-line`, `--chart-plot`, `--chart-faint` and `--chart-bar-ink`. `/assets/v5/tokens.css` SHALL stay unchanged.

`public/assets/benchmark/v1/benchmark.css` SHALL hold no colour literal and SHALL refer to no easter-egg token name. Providers SHALL use the site's `--provider-*` tokens for dots and lines, and `--provider-*-text` for bar fills. Provider and language label colours SHALL reach 4.5:1 on the page and surface colours in both themes. The score printed on a bar SHALL reach 4.5:1 on the bar's fill. No colour SHALL be the only carrier of a meaning: every provider and language is also named in text.

#### Scenario: Benchmark colours come from the v6 tokens
- **WHEN** the stylesheets under `public/assets/` are read
- **THEN** `v6/tokens.css` declares every v5 token with the same value and the new tokens in both theme blocks, `v5/tokens.css` is unchanged, and the raw-colour check passes for every file other than the token files
- **AND** `benchmark/v1/benchmark.css` names no easter-egg token
- **AND** each provider and language label colour reaches 4.5:1 on `--page` and `--surface`, and `--chart-bar-ink` reaches 4.5:1 on each `--provider-*-text`, in both themes

## ADDED Requirements

### Requirement: Titles computed from the data
The `h1` and every chart title SHALL be computed from `src/benchmark/data.json` by the rules of the change's design D-2. No model name or figure in a title SHALL be written in the code. When a rule's premise does not hold for the data, the title SHALL be the chart's neutral name, which makes no claim.

#### Scenario: The committed data gives the approved titles
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the chart titles read, in order:
  - "Fable 5.2 reads UAP files best"
  - "Fable 5.2 at low effort comes within 0.3 points of the top for $0.26 a page"
  - "From 11 seconds a page up, Fable 5.2 is the best reader at any speed"
  - "Thinking harder moves 9 of 13 models by less than a point"
  - "Fable 5.2 is in 6 of the 8 best reading pairs"
  - "Handwriting is the hardest page for all 13 models"
  - "Spanish and Portuguese pages score 6.0 and 5.4 points below English"
- **AND** each download's title equals its card's title

#### Scenario: Titles follow other data
- **GIVEN** fixture data in which Opus 5.5's best row leads, with all its runs above every other model's best-effort runs
- **WHEN** the page is rendered
- **THEN** the `h1` and the index title name Opus 5.5 and no title names Fable 5.2 as the leader
- **GIVEN** fixture data in which the leader's lowest run is below another model's highest run at its best effort, and English is not the highest-scoring language
- **WHEN** the page is rendered
- **THEN** the `h1` reads "{leader} has the highest index, within the run range of {that model}" and the languages title is "Index by language of the page"

### Requirement: Highlighting on hover and focus
`/assets/benchmark/v1/benchmark.js` SHALL do the following:
- On pointer hover, focus or tap of a model's mark, dim every other model's marks in that chart.
- Show a polite live-region tooltip inside the card, with the text of the mark's `aria-label`.
- On click, Enter or Space, pin that model. Escape SHALL clear every pin.
- On Left and Right, move focus through one model's efforts, or through the pairs, by position.

The script SHALL make no request and change no figure. Without it, every mark SHALL keep its `aria-label`.

#### Scenario: Hover, pin and Escape in headless Chrome
- **GIVEN** `/benchmark` rendered from the committed data and opened in headless Chrome at 1440 px
- **WHEN** the pointer moves over Fable 5.2's best-effort dot in the cost chart
- **THEN** the chart carries `hl-on`, only Fable 5.2's marks carry `on`, and the card's tooltip shows that dot's `aria-label`
- **WHEN** the dot is clicked, the pointer leaves, and then Escape is pressed
- **THEN** the highlight stays after the pointer leaves and is cleared by Escape
- **AND** the page made no request after load, and with scripts disabled the same dot has the same `aria-label` and no tooltip element exists

## REMOVED Requirements

### Requirement: Ranks, ties and run coverage
**Reason**: The approved drawing (BM2a) shows each model's best effort as a sorted bar with its run range, and every row has three complete runs. It has no ladders, ranks, brackets or "unstable" label.
**Migration**: `ranked` stays in `src/benchmark/page.tsx` for `recommend` and Work (model-recommendation capability). Run ranges show as the tick on each bar and as the "Run range" column of "All results".

### Requirement: Suggestion line
**Reason**: The approved drawing has no line pointing to Agent setup, and the page now states its findings as titles computed from the data.
**Migration**: Agent setup keeps its recommended models (`recommend`). The page still never says "recommended", "we recommend" or "best model".
