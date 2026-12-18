## REMOVED Requirements

### Requirement: Analytics page in the shell
**Reason**: Analytics and Rankings merge into Progress, one scroll with no views and no "Mission control".
**Migration**: "Progress in the shell" and "Old address of Analytics" below.

### Requirement: Open projects from the registry
**Reason**: "What exists" gives way to the rivers of "Collection by collection" and the sky grids. Both list every open and paused collection and every planned project.
**Migration**: "The record from the collection figures" and "The sky from the planned projects" below.

### Requirement: Sections without a source are not drawn
**Reason**: Fred's coming-soon rule replaces "More sections open as the work they measure starts". Planned work is drawn with its stamp and denominator.
**Migration**: "The sky from the planned projects" below, and `home-and-work`'s "Coming soon is a first-class state".

## MODIFIED Requirements

### Requirement: Analytics figures come from the published totals
Progress SHALL read the shared totals once per request through the same function as Status, and its totals row SHALL show:
- `documents_finished` "of" `documents_known` as "Documents finished";
- `pages_read_twice` "of" `pages_known` as "Pages read twice";
- `lines_waiting` as "Lines waiting for a person";
- `agents_24h` as "Agents in the last 24 h";
- `volunteers` as "People with accepted work".

Each is shown with its unit and comma thousands separators. A published `0` SHALL print `0`, with its denominator where it has one. A total that is missing or malformed in a readable row SHALL leave that readout's value empty and show "Not published". A missing row, bad JSON or a failed read SHALL show "No totals available" and no readout value. The wall, rivers and activity charts SHALL take no figure from any other source for these five totals.

#### Scenario: An empty desk prints zeros with their denominators
- **GIVEN** a published totals row with `documents_finished` 0, `documents_known` 63,703, `pages_read_twice` 0, `pages_known` 154,912, `lines_waiting` 0, `agents_24h` 0 and `volunteers` 0
- **WHEN** `/progress` is requested
- **THEN** the totals row shows "0 of 63,703", "0 of 154,912", "0 lines", "0 agents" and "0 people"

#### Scenario: A missing or malformed total is a gap, not zero
- **GIVEN** a published totals row with `pages_known` 40 and `pages_read_twice` "x" and no `lines_waiting`
- **WHEN** `/progress` is requested
- **THEN** "Pages read twice" and "Lines waiting for a person" have an empty value and "Not published"

#### Scenario: A missing row, bad JSON or a failed read leaves every total a gap
- **GIVEN** in turn no totals row, a totals row whose `data` is not JSON, and a database whose read of `totals` throws
- **WHEN** `/progress` is requested
- **THEN** each reply is 200 and says "No totals available", and the totals row has no value

### Requirement: Analytics freshness follows Status
Progress SHALL show "as of" with the publication time in Status's `HH:MM UTC` form, and Status's full `YYYY-MM-DD HH:MM UTC` in its `title`, with the live dot while the totals are at most `STALE_AFTER_SECONDS` old. Once they are older, it SHALL drop the dot and show "These totals are more than five minutes old." It SHALL show a failed last totals run with that run's time beside any earlier publication, and "Last run: not available" when the run cannot be read. It SHALL use the same stale rule, job-run read and time format as Status.

#### Scenario: Progress and Status agree at and after the stale threshold
- **GIVEN** totals published 299 seconds ago, then in a second case 301 seconds ago
- **WHEN** `/progress` and `/status` are requested in each case
- **THEN** at 299 seconds both show the live dot and no stale notice, and at 301 seconds neither shows the live dot and both show the stale notice

#### Scenario: A failed run shows its own time on both pages
- **GIVEN** totals published at 2026-12-01 10:00 UTC and a `totals` job run with outcome `failed`, last attempt 2026-12-01 10:07 UTC and a note "secret-marker"
- **WHEN** `/progress` and `/status` are requested
- **THEN** both show "The last totals run failed at 2026-12-01 10:07 UTC."
- **AND** neither contains "secret-marker"

## ADDED Requirements

### Requirement: Progress in the shell
`GET /progress` SHALL reproduce option A ("Every page, once") of `docs/mockups/nav-progress.html`, server-rendered in the shell (Progress marked current once the shell part lands, `site-shell`'s "Current page marking"), as one scroll with no tabs and no views. It SHALL contain, in this order:
- the title "Progress" with "as of";
- the totals row;
- the anchor row The record (`#record`), The sky (`#sky`), The people (`#people`), Benchmark (`#benchmark`) and Points (`#points`), as links;
- "Every page, once" and "Collection by collection";
- the sky;
- "Activity" and "The boards";
- "Which AI model reads best";
- "How points work".

The page SHALL NOT contain "Mission control". It SHALL load no executable page script apart from the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed at least one measurement tool. It SHALL draw no per-page DOM node. It SHALL carry a description, its canonical address and `WebPage` structured data, and SHALL be indexed. A visitor's response SHALL carry `Cache-Control: private, no-cache` and a signed-in person's `private, no-store`.

#### Scenario: One scroll without scripts
- **WHEN** `/progress` is requested with JavaScript disabled
- **THEN** the response is 200, the five anchors link to sections present on the page in that order, and no tab or view switch is present
- **AND** with no measurement ID configured, the HTML has no executable `script` element other than the shell's inline script; its `WebPage` structured data is a `script` of type `application/ld+json`

### Requirement: The record from the collection figures
"Every page, once" SHALL be one server-made SVG. It SHALL draw each open or paused collection as a block of cells, one per measured page (`pages_known`), grouped by country, with cells filled by count in five disjoint stages derived from the cumulative figures:
- published: `pages_finished`;
- settled: `pages_settled` − `pages_finished`;
- read twice: `pages_read_twice` − `pages_settled`;
- read once: `pages_read_once` − `pages_read_twice`;
- not started: `pages_known` − `pages_read_once`.

The five stages SHALL sum to `pages_known`. A row where any stage would be negative SHALL be drawn as a gap, never clamped. The three smallest collections SHALL also be drawn enlarged 8×. Its caption SHALL say that cells are coloured by count, not by which page is in which state.

"Collection by collection" SHALL draw one river per open or paused collection, through Measured, Read once, Read twice, Settled and Published, from the same `collection_totals` rows and stages, with channel height drawn to the square root of pages. After them come the four largest catalogued collections not open that have a page figure, outlined at that figure's `value`, labelled with its figure as written and its tier (`home-and-work`'s "Catalogued sizes follow their tier"), with the stamp "Catalogued" and their opener.

A `collection_totals` row older than 900 seconds, or missing, SHALL draw its collection as a gap, never as zeros. The minute job SHALL add `pages_finished` to each `collection_totals` row, from the same query, with the predicate `documents_finished` uses: the pages of documents whose pages are all finished and none held.

#### Scenario: The wall carries no per-page nodes
- **GIVEN** two open collections with 128,730 and 1,616 measured pages, the first with 40 pages read twice
- **WHEN** `/progress` is requested
- **THEN** "Every page, once" is one `svg` element with fewer than 200 descendant elements, and its accessible text names both collections with their measured pages and the 40 read twice

#### Scenario: Stages are disjoint and sum to the measured pages
- **GIVEN** a collection row with `pages_known` 100, `pages_read_once` 60, `pages_read_twice` 40, `pages_settled` 30 and `pages_finished` 10, and a second row with `pages_settled` 30 and `pages_finished` 35
- **WHEN** `/progress` is requested
- **THEN** the first collection's stages are 10 published, 20 settled, 10 read twice, 20 read once and 40 not started, summing to 100
- **AND** the second collection is drawn as a gap

#### Scenario: Finished pages leave out documents with a held page
- **GIVEN** a finished document of 3 pages and a document of 2 finished pages and 1 held page
- **WHEN** the fifth-minute job writes `collection_totals`
- **THEN** the collection's `pages_finished` is 3

#### Scenario: A stale collection is a gap
- **GIVEN** a collection whose `collection_totals` row is 901 seconds old
- **WHEN** `/progress` is requested
- **THEN** its block and river read "Not available right now" and draw no stage

### Requirement: The sky from the planned projects
The sky section SHALL draw each of the 17 planned projects of `src/home/coming.ts`, checking projects first, as one SVG grid of cells at its recorded scale, drawn as a pattern with fewer than 200 descendant elements. Each grid shows "0 of <denominator> <unit>", the scale, its stamp and its opener. A project without a sourced denominator SHALL show its drawing, stamp and opener and no grid or number. The sky SHALL take no figure from the registry or the totals.

#### Scenario: The Sun before it opens
- **GIVEN** `src/home/coming.ts` records Solar images at 10,912 days with its source, one cell per day
- **WHEN** `/progress` is requested
- **THEN** the sky section shows "0 of 10,912 days", "In preparation" and its opener, drawn as one SVG with fewer than 200 descendant elements

### Requirement: Activity from the hourly record
"Activity" SHALL draw two charts from the `hours` rows Home already reads:
- pages read and lines settled per UTC day over the last 30 days;
- `agents_24h` at each of the last 24 hours, labelled "Agents in the 24 hours before each hour".

An hour with no row SHALL be drawn as a gap, not as zero. When the rows of the 30 days exist and hold no accepted work, the first chart SHALL say "No accepted work in the last 30 days." and draw no bars. A failed read SHALL show "Not available right now".

#### Scenario: An empty month
- **GIVEN** a row for every hour of the last 30 days, each with 0 pages and 0 decisions
- **WHEN** `/progress` is requested
- **THEN** "Activity" says "No accepted work in the last 30 days." and draws no bar

#### Scenario: Missing hours are gaps
- **GIVEN** rows for the last 10 days only, some with accepted work
- **WHEN** `/progress` is requested
- **THEN** the first 20 days are drawn as gaps and the chart does not say "No accepted work in the last 30 days."

### Requirement: The Benchmark section reuses the first chart
"Which AI model reads best" SHALL show the index chart that opens `/benchmark`, rendered by the same `Card` from the same `src/benchmark/data.json`, in both its wide and its narrow variant, with the `benchmark-logo` symbol both variants reference defined once on the page, its headline, "Download SVG" linking `/benchmark/chart/index.svg` and "Full agent benchmark" linking `/benchmark`. The repository SHALL hold no second copy of benchmark data.

#### Scenario: Progress and Benchmark draw the same chart
- **WHEN** `/progress` and `/benchmark` are requested
- **THEN** the markup of Progress's Benchmark chart, wide and narrow, equals the `index` chart of `/benchmark`, and its headline equals `/benchmark`'s chart heading
- **AND** Progress defines `#benchmark-logo` once, and every `use` of it resolves
- **AND** the section links `/benchmark` and `/benchmark/chart/index.svg`

### Requirement: Old address of Analytics
`GET /analytics`, with any query, SHALL answer 301 to `/progress`. Its handler SHALL be registered before the session middleware and SHALL read and write nothing.

#### Scenario: An old bookmark
- **WHEN** `/analytics?view=work` is requested, with no cookie and with a session cookie due for refresh
- **THEN** both responses are 301 with `Location` `/progress`, no D1 statement ran and no `Set-Cookie` is sent
