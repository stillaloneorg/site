## ADDED Requirements

### Requirement: Benchmark page route
The Worker SHALL answer `GET /benchmark` with status 200 and an HTML page rendered on the server inside the shared shell, with `current="Benchmark"`, the cookie theme and, for a signed-in person, the signed-in header. The page SHALL read its figures only from the committed `src/benchmark/data.json`; rendering it for an anonymous visitor SHALL make no D1 query, no R2 read and no fetch. The page SHALL load no script of its own and no resource from another origin, SHALL link `/assets/v1/benchmark.css` as the first element of its content, and SHALL keep the shell's single inline script and single font preload. A signed-in response SHALL carry `Cache-Control: private, no-store`. On staging every response, a missing chart included, SHALL carry `X-Robots-Tag: noindex, nofollow`.

#### Scenario: The served agent link opens /benchmark as HTML with status 200
- **GIVEN** the benchmark address written in section 5 of the served `/agents.txt`
- **WHEN** that address is requested
- **THEN** the response is 200 with `Content-Type` `text/html`
- **AND** the page's `<h1>` reads "Which two models should read together?"

#### Scenario: Both themes mark Benchmark current and staging sends noindex
- **WHEN** `/benchmark` is requested on staging with no theme cookie, with `theme=dark`, and with a signed-in session
- **THEN** the root carries `data-theme="light"`, then `data-theme="dark"`, and in each the Benchmark links of the main and compact menus carry `aria-current="page"`
- **AND** the signed-in response shows the handle and carries `Cache-Control: private, no-store`
- **AND** every response, and `GET /benchmark/chart/unknown.svg` (404), carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: Anonymous rendering needs no D1 and stays within D-16
- **GIVEN** an environment whose `DB`, `SCANS` and `EXPORTS` bindings and global `fetch` throw on any use
- **WHEN** `/benchmark` is requested without a session cookie
- **THEN** the response is 200
- **AND** the HTML passes the shell resource check (one inline script of at most 1,024 bytes, at most one font preload, every resource on the page's origin) and links `/assets/v1/benchmark.css` before any other element of the content
- **AND** the HTML contains no `<script src>`, no inline script other than the shell's, and none of the data file's source keys such as `per_run` or `range_over_run_pairs`

### Requirement: Scoreboard import
`scripts/import-benchmark.ts` SHALL build `src/benchmark/data.json` from three upstream files, `rows.json`, `pairs.json` and `status.md`, and SHALL record for each its file name and the SHA-256 of its original bytes. Before copying anything it SHALL check the whole input: every row and both JSON files carry the same `bench` value; every pair names two rows present in `rows.json`; every `project/` row has its model, effort and runs, and as many distinct run numbers as runs; `status.md` parses as the run table. On any failure it SHALL write nothing and leave the existing data file unchanged. It SHALL then copy only the page fields of rows whose id starts with `project/`, and of pairs whose two ends are copied rows of different models. A run SHALL be stored as complete only when `status.md` lists it with every document transcribed and translated and none empty, and its `missing_parts` is empty and its `combined` is a number. The same inputs SHALL give byte-identical output.

#### Scenario: Imports reproduce both hashes and failed refreshes preserve the copy
- **GIVEN** small `rows.json`, `pairs.json` and `status.md` inputs held in memory, including one smoke row and one pair between it and a project row, whose SHA-256 values are written in the test
- **WHEN** they are imported twice
- **THEN** both outputs are byte-identical and record the three file names with the expected SHA-256 values
- **WHEN** a refresh is run with a pair naming a row absent from `rows.json`, again with a row whose `bench` differs, and again with a row listing run 1 twice
- **THEN** each refresh fails and the stored data file is the previous one, byte for byte

#### Scenario: Smoke rows contribute to no figure
- **GIVEN** inputs with a `smoke/…` row and pairs between it and a project row
- **WHEN** they are imported and the page and every chart download are rendered from the result
- **THEN** the data file has no smoke row, no pair naming one and no pair of two efforts of one model
- **AND** no page text, table cell, chart or download names the smoke row or counts it

### Requirement: Approved order and labels
The page SHALL present, in this HTML order: a sticky sub-header; "Which two models should read together?" (`#q`), whose section also holds "Every pair, two numbers" (`#mxH`); "The board today" (`#nowBandH`); "And one model at a time" (`#ladH`); "Clean generated pages flatter every model. Real scans separate them." (`#dbH`); "Every model writes into gaps it should leave empty." (`#ledH`); "Three things every model does well" (`#stH`); "Translation into English, language by language" (`#trH`); "What a good reading costs, in money and in minutes" (`#costH`); "The hall of invented words" (`#hallH`); "Every number" (`#tbH`); "Run it yourself" (`#runH`); "What this cannot tell you" (`#cantH`). The sub-header SHALL read the imported `bench` value with "· preliminary" and the efforts present in the data, and SHALL label the human-checked page count and the run date "not measured yet". Captions and version labels SHALL be built from the data. The word "official" SHALL not appear. Drawn examples SHALL be labelled "illustration". "Run it yourself" SHALL say the release is pending and SHALL hold no link to an unpublished repository or file. Every numeric axis SHALL start at zero, and the reading axis SHALL print "12% character error = 0" at zero.

#### Scenario: Sections follow the approved order under the preliminary label
- **WHEN** `/benchmark` is rendered
- **THEN** the thirteen ids appear once each in the order above, with their headings, after a sub-header containing "UAP-Bench v1 · preliminary", and `#mxH` is inside the section that holds `#q`
- **AND** the sub-header contains "not measured yet" for the human-checked count and the run date
- **AND** the page does not contain "official", every hall card and the worked example carry "illustration", and "Run it yourself" contains "pending"
- **AND** every axis in the page's SVG starts at 0 and the reading chart contains "12% character error = 0"

### Requirement: Ranks, ties and run coverage
A row SHALL be ranked only with at least three complete runs and a numeric median and range. Ranked rows SHALL be sorted by median index, and each SHALL join the open bracket while the upper bound of its 95% range is at or above the lower bound of that bracket's first row, and otherwise open a new bracket. Rows of one bracket SHALL share one rank written as a range of positions. Each row SHALL show one tick per run with a numeric index, solid for a complete run and dashed for an incomplete one; a run without a score SHALL draw nothing on the axis and SHALL be named as having no score. A row whose highest and lowest run differ by more than 1.5 points SHALL show "unstable". Rows that are not ranked SHALL stay visible below the ranked rows with their count of complete runs; a null median SHALL read "index not measured yet". The index chart SHALL show the reading and faithfulness medians as numbers, not as parts of the index bar.

#### Scenario: Overlaps tie and run ticks show actual coverage
- **GIVEN** data with four ranked rows whose medians are 80, 75, 60 and 40, whose ranges are 70–90, 68–82, 50–71 and 30–52, and whose runs span 2, 1, 2 and 0.5 points
- **WHEN** the all-efforts ladder is rendered
- **THEN** the first three rows share rank "1–3" and the fourth is "4"
- **AND** each row has three run ticks at its runs' values, and the first and third rows show "unstable"

#### Scenario: Incomplete rows stay unranked
- **GIVEN** data with one row of two complete runs, one row of three runs of which one is incomplete, and one row of three runs whose third run has a null index and whose median is null
- **WHEN** the page is rendered
- **THEN** none of the three has a rank, and all appear below the ranked rows with "2 of 3 complete runs, not ranked yet"
- **AND** the incomplete run's tick is dashed, the null run draws no tick and is named "run 3: no score", and the null median reads "index not measured yet" with no dot or range

### Requirement: Red mark and no recommendation
Every chart and download that names a row SHALL show a dashed circle with "not yet testable" for a row with fewer than three complete runs, whatever its imported `invents_text`; for a row with three complete runs, the red open circle when `invents_text` is true, nothing when false, and "not yet testable" when null. The page SHALL not recompute the mark. While every ranked row carries the mark, the suggestion line above the pairs chart SHALL read "No measured model is free of invented text yet." The page SHALL recommend no model or pair as a reader; ranks and the pair tables SHALL stay visible.

#### Scenario: Every current reader is marked and none is recommended
- **WHEN** `/benchmark` is rendered from the committed data with each `effort` value, and every chart is downloaded
- **THEN** every row shown in the ladders, the dumbbell, the traps, the translation grid, the time chart and the table, and every pair end in the scatter's labels, carries the red mark
- **AND** a fixture row with two complete runs and `invents_text: true` shows the dashed circle and "not yet testable", not the red mark
- **AND** the suggestion line reads "No measured model is free of invented text yet."
- **AND** the page contains no "recommended", "we recommend" or "best model"

### Requirement: Pair figures and their labels
The pairs chart SHALL plot one dot per pair of distinct models from first runs: words in 1,000 the two disagree on against words in 1,000 both got wrong the same way, and SHALL draw the pairs no other pair beats on both counts. A pair SHALL be shown only with at least 3,000 word positions over at least ten documents. First-run figures SHALL be labelled "first runs", cross-run figures "mean over n run pairs" and their spread "observed range over n run pairs", with the positions and documents behind them. The missing document-resampled pair interval SHALL read "not measured yet". The values of every plotted pair SHALL be reachable without scripts, by one link per model that lists all of that model's pairs.

#### Scenario: Pair labels distinguish first runs, cross-run means and ranges
- **WHEN** `/benchmark` is rendered
- **THEN** the pairs chart and its table say "first runs" with the word positions and documents of the data ("9,263 word positions", "18 documents" today)
- **AND** the high-effort heatmap says "mean over 9 run pairs", its cells give the observed range over run pairs, and the section contains "document-resampled interval: not measured yet"
- **AND** fixture pairs with 3,000 positions over 10 documents are shown, while pairs with 2,999 positions or with 9 documents show "too few words yet"
- **AND** with fixture pairs whose frontier is known, the stepped line passes through exactly the pairs no other pair beats on both counts
- **AND** following "List the pairs of" one model shows a pair that is neither on the frontier nor labelled, with both efforts, both rates, positions and documents

### Requirement: Missing values and generated controls
A value absent or null in the data SHALL be shown as "not measured yet" and a measured 0 SHALL be shown as 0, in the page, its tables and the downloads. Dollars per page, human-checked count, truth error, run date, returned model id, producing commit, raw file links, measured excerpts and real-page translation SHALL read "not measured yet". A list price SHALL be shown with its price source; a cost the tool reported SHALL be labelled as tool-reported and never as a list price. Every translation cell from generated pages SHALL be marked "controls only".

#### Scenario: Missing values differ from measured zero
- **GIVEN** data with one row whose `parts.form_order` is 0 and `trap_failures_by_kind.label` is `[0, 174]`, and another whose `parts.tags` is null, `usd_list_price_per_run` is null and `usd_reported_per_run` is 6.16
- **WHEN** the page is rendered
- **THEN** the first row shows "0" for form order and "0 of 174" for labels
- **AND** the second shows "not measured yet" for tags and list price, never 0, and 6.16 under the tool-reported column only
- **AND** the full table's price per page, run date, returned model id, producing commit and raw files columns read "not measured yet"
- **AND** a fixture row with a list price shows its `price_source` beside the list price

#### Scenario: Generated language cells say controls only
- **WHEN** the translation grid is rendered
- **THEN** each of its language cells carries "controls only" and the real-pages column reads "not measured yet"

### Requirement: Controls without JavaScript
The page SHALL offer its approved selections as GET forms and links: `model` on the pairs chart, `effort` (`best` or an effort present in the data) on the traps, three-numbers and translation sections, and `sort` with `dir` on the full table, missing values sorted last. Unknown or malformed values SHALL fall back to the defaults (no model, `best`, `index`, `desc`) without an error. Each form and link SHALL keep the other selections.

#### Scenario: Sorting and effort selection work without JavaScript
- **WHEN** `/benchmark?sort=minutes&dir=asc&effort=low&model=claude-opus-5-5` is requested
- **THEN** the full table is ordered by minutes per page, lowest first, the translation grid shows low-effort rows, and the pairs section names Opus 5.5's three distinct partner models with the fewest identical wrong words and lists all its pairs
- **AND** the forms are `method="get"` with an action of `/benchmark` plus a section anchor and the other selections as hidden fields, and the column links carry the current `effort` and `model`
- **AND** with fixture rows whose minutes per page is null, those rows come last with `dir=asc` and with `dir=desc`
- **AND** `/benchmark?sort=bogus&effort=max` renders the defaults with status 200

### Requirement: Save each chart as an image
Each of the ten charts, the money chart's empty frame included, SHALL have a same-origin "Save as image" link to `/benchmark/chart/<id>.svg` carrying the page's current selections. The response SHALL be `image/svg+xml` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, rendered by the same chart definition and selection as the page in the cookie theme, with the colour values of that theme inlined from the tokens stylesheet, and SHALL carry the imported `bench` value, the preliminary label, the chart's units, the chart's own run basis from the data and the logo. No download SHALL contain an easter-egg name. An unknown chart id SHALL answer 404.

#### Scenario: Each save link returns its own labelled SVG
- **WHEN** every "Save as image" link on `/benchmark?model=gpt-6.2-astra` is followed, with no theme cookie and with `theme=dark`
- **THEN** there are ten distinct links, each answers 200 `image/svg+xml` with `nosniff` and an attachment file name `uap-bench-v1-<id>.svg`, and each body is a standalone SVG containing "UAP-Bench v1", "preliminary", its units, its own run basis and the logo, with `data-theme` matching the cookie
- **AND** the plotted marks of each download equal those of the same chart in the page, including the dimming for the selected model
- **AND** each download holds a `<style>` that declares exactly the fixed list of plain token names (`--page`, `--surface`, `--band`, `--text`, `--text-2`, `--font`, `--mono` and the tokens v2 adds), and no colour literal outside that style

### Requirement: Benchmark colours come from tokens
The site SHALL link `/assets/v2/tokens.css`, which SHALL hold every v1 token with its v1 value and add provider mark and label colours for Anthropic, OpenAI, Google, xAI and Meta, the red-mark colour, the heat scale and a chart hairline, each in both themes. `/assets/v1/tokens.css` SHALL stay unchanged. `public/assets/v1/benchmark.css` SHALL hold no colour literal and SHALL refer to no easter-egg token name. Provider label colours SHALL reach 4.5:1 on the page, surface and band colours in both themes, and no provider colour SHALL be the only carrier of a meaning.

#### Scenario: Benchmark colours come from the v2 tokens
- **WHEN** the stylesheets under `public/assets/` are read
- **THEN** `v2/tokens.css` declares every v1 token with the same value and the new tokens in both theme blocks, `v1/tokens.css` is unchanged, and the raw-colour check passes for every file other than the two token files
- **AND** `benchmark.css` names no easter-egg token
- **AND** each provider label colour reaches 4.5:1 on `--page`, `--surface` and `--band` in both themes
