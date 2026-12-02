## ADDED Requirements

### Requirement: Analytics page in the shell
The Worker SHALL serve `GET /analytics` as HTML rendered with the shared shell through the static-page helper. The page SHALL carry the cookie theme, the menu label Analytics marked current, the signed-in person's handle and points, and `Cache-Control` containing `private`. It SHALL have one `h1`, "Mission control", and a `.subnav` with two links: "The archive and the sky" to `/analytics` and "The work" to `/analytics?view=work`. The link of the view shown SHALL carry `aria-current="page"`. The query `view=work` SHALL select "The work"; any other value or none SHALL select "The archive and the sky". The page SHALL add no script beyond the shell's inline script, SHALL request nothing from another origin on first render, and SHALL keep the performance budget of the site-shell capability.

#### Scenario: Both views render without JavaScript and mark the current view
- **WHEN** `/analytics` and `/analytics?view=work` are requested signed out with the cookie `theme=dark`
- **THEN** both replies are 200 HTML with one `h1` "Mission control", `data-theme="dark"`, `Cache-Control` containing `private`, and the main-menu Analytics link marked `aria-current="page"`
- **AND** on `/analytics` the link "The archive and the sky" carries `aria-current="page"`, and on `/analytics?view=work` the link "The work" does
- **AND** neither page has a `<script src` or a second inline script, and every stylesheet, image and preload URL resolves to the page's origin

#### Scenario: An unknown view falls back to the archive view
- **WHEN** `/analytics?view=nonsense` is requested
- **THEN** the reply is 200 and shows the archive view

### Requirement: Analytics figures come from the published totals
The page SHALL read the shared totals once per request through the same function as Status, and SHALL show only these totals: `pages_known` as "Measured pages" on both views, and on "The work" also `pages_read_once` as "Read once", `pages_read_twice` as "Read twice", `lines_waiting` as "Lines waiting for a person" and `documents_finished` as "Finished documents". A published `0` SHALL print `0`. A total that is missing, malformed or unreadable SHALL print an empty value with "Not published" and SHALL never print `0`. The work view SHALL state that read once and read twice count pages whose readings passed their automatic checks and SHALL NOT call them accepted. When `pages_known` is above 0 and both it and `pages_read_once` are numbers, it SHALL show "N of M measured pages are not yet read." with M = `pages_known` and N = `pages_known − pages_read_once`; when `pages_known` is 0 it SHALL show "No pages measured yet."

#### Scenario: An empty desk prints zeros
- **GIVEN** a published totals row whose five shown values are all `0`
- **WHEN** `/analytics?view=work` is requested
- **THEN** each of the five readouts shows `0` and "No pages measured yet." appears
- **AND** the page does not contain "accepted"

#### Scenario: A missing total is a gap, not zero
- **GIVEN** a published totals row that holds `pages_known` 40 and `pages_read_once` 10 and no `lines_waiting`
- **WHEN** `/analytics?view=work` is requested
- **THEN** the "Lines waiting for a person" readout has an empty value and "Not published"
- **AND** "30 of 40 measured pages are not yet read." appears

#### Scenario: Failed totals read leaves every figure a gap
- **GIVEN** a database whose read of `totals` throws
- **WHEN** `/analytics?view=work` is requested
- **THEN** the reply is 200, the page says "No totals available", and no readout shows `0`

### Requirement: Analytics freshness follows Status
The page SHALL show when the totals were last published in UTC with the live dot while they are at most `STALE_AFTER_SECONDS` old. Once they are older, it SHALL drop the dot and show "These totals are more than five minutes old." It SHALL show a failed last totals run with that run's time beside any earlier publication, and "Last run: not available" when the run cannot be read. It SHALL use the same stale rule and the same job-run read as Status.

#### Scenario: Analytics and Status agree on staleness and a failed run
- **GIVEN** totals published 301 seconds ago and a `totals` job run whose outcome is `failed`
- **WHEN** `/analytics` and `/status` are requested
- **THEN** both show the stale notice, neither shows the live dot, and both show "The last totals run failed at" with the same UTC time

### Requirement: Open projects from the registry
The archive view SHALL list the registry projects whose state is `open` or `paused`, grouped as collections, checking projects and detector contests, by title, with "Paused" after a paused title, and SHALL state the count of each group from the same read, with the singular noun for 1. It SHALL NOT list draft or approved projects. With no such project it SHALL say "No project is open yet."; when the read fails it SHALL say "Project list not available." and show no count.

#### Scenario: Open and paused projects are listed, drafts are not
- **GIVEN** `projects` rows `br-an` (collection, open), `solar` (checking, paused) and `es-mde` (collection, draft)
- **WHEN** `/analytics` is requested
- **THEN** the page says "1 collection, 1 checking project and 0 detector contests are open." and lists `br-an`'s title and `solar`'s title marked "Paused"
- **AND** `es-mde`'s title does not appear

#### Scenario: A failed project read is not shown as zero
- **GIVEN** a database whose read of `projects` throws and whose totals read succeeds
- **WHEN** `/analytics` is requested
- **THEN** the page says "Project list not available." and contains no "0 collections"

### Requirement: Sections without a source are not drawn
The page SHALL NOT render a mockup section or headline tile whose producer has not merged: no tile for pages read today, lines settled today, sky checks today, agents working, people who settled a line in the last hour or unexplained, no night stamp, no chart over time and no sparkline. Each view SHALL end with the sentence "More sections open as the work they measure starts." exactly once.

#### Scenario: Deferred tiles are absent
- **WHEN** `/analytics` and `/analytics?view=work` are requested
- **THEN** neither contains "Pages read today", "Lines settled today", "Sky checks today", "Agents working", "Unexplained", "People online" or "Night stamp"
- **AND** each contains "More sections open as the work they measure starts." exactly once
