## MODIFIED Requirements

### Requirement: Scoreboard import
`scripts/import-benchmark.ts` SHALL build `src/benchmark/data.json` from one file, `scoreboard.json`, written by the UAP-Bench v2 harness, and SHALL record its file name and the SHA-256 of its original bytes. Before copying anything it SHALL check the whole input: one `bench` value; every row has its model, effort and runs, and as many distinct run numbers as runs; every pair names two rows present in the file whose models are of different families; every figure is a number or null; and no key outside the page fields is present. On any failure it SHALL write nothing and leave the existing data file unchanged. The same input SHALL give byte-identical output. No page id, page text or per-page figure SHALL reach the data file.

#### Scenario: Imports reproduce the hash and failed refreshes preserve the copy
- **GIVEN** a small `scoreboard.json` held in memory whose SHA-256 is written in the test
- **WHEN** it is imported twice
- **THEN** both outputs are byte-identical and record the file name with the expected SHA-256
- **WHEN** a refresh is run with a pair naming a row absent from the file, again with a pair of two Anthropic models, again with a row listing run 1 twice, and again with a row carrying a `pages` key
- **THEN** each refresh fails and the stored data file is the previous one, byte for byte

### Requirement: Approved order and labels
The page SHALL present, in this HTML order: a sticky sub-header; "Which two models should read together?" (`#q`), whose section also holds "Every pair, two numbers" (`#mxH`); "The board today" (`#nowBandH`); "And one model at a time" (`#ladH`); "By kind of page" (`#dbH`); "What goes wrong" (`#ledH`); "What a good reading costs, in minutes" (`#costH`); "Every number" (`#tbH`); "Run it yourself" (`#runH`); "What this cannot tell you" (`#cantH`). The sub-header SHALL read the imported `bench` value with "· preliminary", the efforts and the runs present in the data. Captions and version labels SHALL be built from the data; the index caption SHALL say it is 100 minus lines wrong per 100 lines against the checked answer key, with a 95% range from resampled documents. The word "official" SHALL not appear. "Run it yourself" SHALL say the release is pending and SHALL hold no link to an unpublished repository or file. Every numeric axis SHALL start at zero.

#### Scenario: Sections follow the approved order under the preliminary label
- **WHEN** `/benchmark` is rendered
- **THEN** the ten ids appear once each in the order above, with their headings, after a sub-header containing "UAP-Bench v2 · preliminary", and `#mxH` is inside the section that holds `#q`
- **AND** the page contains none of `#stH`, `#trH`, `#hallH`, "controls only" or "invented words"
- **AND** the page does not contain "official", "Run it yourself" contains "pending", and every axis in the page's SVG starts at 0

### Requirement: Ranks, ties and run coverage
A row SHALL be ranked with at least one complete run and a numeric median and range. Ranked rows SHALL be sorted by median index, and each SHALL join the open bracket while the upper bound of its 95% range is at or above the lower bound of that bracket's first row, and otherwise open a new bracket. Rows of one bracket SHALL share one rank written as a range of positions. Each row SHALL show one tick per run with a numeric index, solid for a complete run and dashed for an incomplete one; a run without a score SHALL draw nothing on the axis and SHALL be named as having no score. A row with two or more runs whose highest and lowest differ by more than 1.5 points SHALL show "unstable". Rows that are not ranked SHALL stay visible below the ranked rows; a null median SHALL read "index not measured yet".

#### Scenario: Overlaps tie and run ticks show actual coverage
- **GIVEN** data with four ranked rows whose medians are 82, 80, 75 and 60, whose ranges are 78–86, 76–84, 71–79 and 55–65, and whose runs number 3, 3, 1 and 1, the first spreading 2 points
- **WHEN** the all-efforts ladder is rendered
- **THEN** the first three rows share rank "1–3" and the fourth is "4"
- **AND** the first two rows have three ticks, the others one, and only the first shows "unstable"

#### Scenario: Rows without a complete run stay unranked
- **GIVEN** data with one row whose only run is incomplete and one row whose run has a null index and whose median is null
- **WHEN** the page is rendered
- **THEN** neither has a rank and both appear below the ranked rows
- **AND** the incomplete run's tick is dashed, the null run draws no tick and is named "run 1: no score", and the null median reads "index not measured yet" with no dot or range

### Requirement: Pair figures and their labels
The pairs chart SHALL plot one dot per pair of models of different families from first runs: lines left to a person per 100 lines against wrong lines published per 100 lines, after the third reader the site's rule picks has settled what it can, and SHALL draw the pairs no other pair beats on both counts. A pair SHALL be shown only with at least 50 pages over at least 10 documents. First-run figures SHALL be labelled "first runs", cross-run figures "mean over n run pairs" and their spread "observed range over n run pairs", with the pages and documents behind them and the third reader named. The values of every plotted pair SHALL be reachable without scripts, by one link per model that lists all of that model's pairs.

#### Scenario: Pair labels name the measure, the runs and the third reader
- **WHEN** `/benchmark` is rendered
- **THEN** the pairs chart says "lines left to a person per 100 lines", "wrong lines published per 100 lines" and "first runs", with the pages and documents of the data
- **AND** following "List the pairs of" one model shows each pair with both efforts, both figures, the third reader, pages and documents
- **AND** fixture pairs with 50 pages over 10 documents are shown, while pairs with 49 pages or with 9 documents show "too few pages yet"
- **AND** with fixture pairs whose frontier is known, the stepped line passes through exactly the pairs no other pair beats on both counts

### Requirement: Missing values and generated controls
A value absent or null in the data SHALL be shown as "not measured yet" and a measured 0 SHALL be shown as 0, in the page, its tables and the downloads. Dollars per page, run date, returned model id, producing commit and raw file links SHALL read "not measured yet". A cost the tool reported SHALL be labelled as tool-reported and never as a list price. A kind of page with no page in a row's runs SHALL read "not measured yet" in the kinds grid.

#### Scenario: Missing values differ from measured zero
- **GIVEN** data with one row whose `errors.added` is 0 and whose `kinds.other` is null, and another whose `usd_reported_per_run` is 6.16
- **WHEN** the page is rendered
- **THEN** the first row shows "0" for lines added and "not measured yet" for other pages, never 0
- **AND** 6.16 appears under the tool-reported column only, and the price per page, run date, returned model id, producing commit and raw files columns read "not measured yet"

### Requirement: Controls without JavaScript
The page SHALL offer its selections as GET forms and links: `model` on the pairs chart, `effort` (`best` or an effort present in the data) on the kinds and errors sections, and `sort` with `dir` on the full table, missing values sorted last. Unknown or malformed values SHALL fall back to the defaults (no model, `best`, `index`, `desc`) without an error. Each form and link SHALL keep the other selections.

#### Scenario: Sorting and effort selection work without JavaScript
- **WHEN** `/benchmark?sort=minutes&dir=asc&effort=low&model=claude-opus-5-5` is requested
- **THEN** the full table is ordered by minutes per page, lowest first, the kinds grid shows low-effort rows, and the pairs section lists all of Opus 5.5's pairs
- **AND** the forms are `method="get"` with an action of `/benchmark` plus a section anchor and the other selections as hidden fields
- **AND** `/benchmark?sort=bogus&effort=max` renders the defaults with status 200

### Requirement: Save each chart as an image
Each of the eight charts SHALL have a same-origin "Save as image" link to `/benchmark/chart/<id>.svg` carrying the page's current selections. The response SHALL be `image/svg+xml` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, rendered by the same chart definition and selection as the page in the cookie theme, with the colour values of that theme inlined from the tokens stylesheet, and SHALL carry the imported `bench` value, the preliminary label, the chart's units, the chart's own run basis from the data and the logo, whose whole name SHALL stay visible whatever font draws it. No download SHALL contain an easter-egg name. An unknown chart id SHALL answer 404.

#### Scenario: Each save link returns its own labelled SVG
- **WHEN** every "Save as image" link on `/benchmark?model=gpt-6.2-astra` is followed, with no theme cookie and with `theme=dark`
- **THEN** there are eight distinct links, each answers 200 `image/svg+xml` with `nosniff` and an attachment file name `uap-bench-v2-<id>.svg`, and each body is a standalone SVG containing "UAP-Bench v2", "preliminary", its units, its own run basis and the logo, with `data-theme` matching the cookie
- **AND** the plotted marks of each download equal those of the same chart in the page, including the dimming for the selected model
- **AND** each download holds a `<style>` that declares exactly the fixed list of plain token names, and no colour literal outside that style

#### Scenario: The whole logo name shows in a chart download with any fallback font
- **GIVEN** the name is drawn by whatever serif the viewer has, Georgia or another font wider than Fraunces, with web fonts blocked
- **WHEN** `/benchmark/chart/pairs.svg` and `/benchmark/chart/index-best.svg` are opened offline, with no theme cookie and with `theme=dark`
- **THEN** the logo shows "Still Alone" whole, with no letter cut by the logo's frame
- **AND** the frames that hold the logo in the download are drawn with `overflow: visible`

## REMOVED Requirements

### Requirement: Red mark and no recommendation
**Reason**: UAP-Bench v2 has no faithfulness or trap measure, so no row can carry the invented-text mark, and Agent setup already suggests a model per kind of work from the same data.
**Migration**: The suggestion line requirement below replaces the mark's suggestion text; lines added that are not on the page are shown in "What goes wrong".

## ADDED Requirements

### Requirement: Suggestion line
The page SHALL show one line above the pairs chart that points to Agent setup's suggestions: "Agent setup suggests a model for each kind of work." with a link to Agent setup. The page SHALL name no model as "recommended" or "best model"; ranks and pair tables stay visible.

#### Scenario: The page points to Agent setup and recommends nothing itself
- **WHEN** `/benchmark` is rendered from the committed data
- **THEN** the line above the pairs chart reads "Agent setup suggests a model for each kind of work." and links to Agent setup
- **AND** the page contains no "recommended", "we recommend" or "best model"
