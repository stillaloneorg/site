## ADDED Requirements

### Requirement: Analytics page in the shell
The Worker SHALL serve `GET /analytics` as HTML rendered with the shared shell through the static-page helper. The page SHALL carry the cookie theme, the menu label Analytics marked current, and the signed-in person's handle and points. `Cache-Control` SHALL contain `private`. It SHALL have one `h1`, "Mission control", and a `nav` labelled "Analytics views" with the two views "The archive and the sky" (`/analytics`) and "The work" (`/analytics?view=work`). The view not shown SHALL be a link. The view shown SHALL NOT be a link and SHALL carry `aria-current="true"`. The query `view=work` SHALL select "The work"; any other value or none SHALL select "The archive and the sky". The page SHALL add no script beyond the shell's inline script, SHALL load its own styles only from `/assets/analytics/v1/`, SHALL request nothing from another origin, and SHALL keep the performance budget of the site-shell capability.

#### Scenario: Both views render without JavaScript and mark the current view
- **WHEN** `/analytics` and `/analytics?view=work` are requested signed out with the cookie `theme=dark`
- **THEN** both replies are 200 HTML with one `h1` "Mission control", `data-theme="dark"` and `Cache-Control` containing `private`
- **AND** both copies of the main-menu Analytics link carry `aria-current="page"` and no other link carries `aria-current`
- **AND** on `/analytics` "The work" is a link to `/analytics?view=work` and "The archive and the sky" is a non-link with `aria-current="true"`, and on `/analytics?view=work` the reverse holds
- **AND** neither page has a `<script src` or a second inline script, and every stylesheet, image and preload URL resolves to the page's origin

#### Scenario: A signed-in visitor sees the account header
- **GIVEN** a valid session for `marta_r` holding 48,210 points this month
- **WHEN** `/analytics` is requested
- **THEN** the reply is 200 with "@marta_r" and "48,210 pts" in the header and `Cache-Control` containing `private`

#### Scenario: An unknown view falls back to the archive view
- **WHEN** `/analytics?view=nonsense` is requested
- **THEN** the reply is 200, "The archive and the sky" is the non-link view, and the page contains "What exists" and not "From scans to checked text"

### Requirement: Analytics figures come from the published totals
The page SHALL read the shared totals once per request through the same function as Status, and SHALL show only these totals: `pages_known` as "Measured pages" on both views, and on "The work" also `pages_read_once` as "Read once", `pages_read_twice` as "Read twice", `lines_waiting` as "Lines waiting for a person" and `documents_finished` as "Finished documents", each with its unit and with comma thousands separators. A published `0` SHALL print `0`. A total that is missing or malformed in a readable publication SHALL print an empty value with "Not published" and SHALL never print `0`. When no publication can be read (no row, unreadable JSON or a failed read), the page SHALL say "No totals available" and, as Status does, SHALL draw no readout and no unread line. The work view SHALL state that read once and read twice count pages whose readings passed their automatic checks, and that pages read twice are also counted as read once. It SHALL NOT call them accepted. From the same publication it SHALL show "N of M measured pages are not yet read." with M = `pages_known` and N = `pages_known − pages_read_once` when both are numbers and M is above 0. It SHALL show "No pages measured yet." when `pages_known` is 0, and "Unread pages: not published." when either value is missing.

#### Scenario: An empty desk prints zeros
- **GIVEN** a published totals row whose five shown values are all `0`
- **WHEN** `/analytics?view=work` is requested
- **THEN** each of the five readouts shows `0` and "No pages measured yet." appears
- **AND** the page does not contain "accepted"

#### Scenario: A missing or malformed total is a gap, not zero
- **GIVEN** a published totals row with `pages_known` 40, `pages_read_once` 10, `pages_read_twice` "x" and no `lines_waiting`
- **WHEN** `/analytics?view=work` is requested
- **THEN** the "Read twice" and "Lines waiting for a person" readouts have an empty value and "Not published"
- **AND** "30 of 40 measured pages are not yet read." appears

#### Scenario: A missing pages_read_once leaves the unread line a gap
- **GIVEN** a published totals row with `pages_known` 40 and no `pages_read_once`
- **WHEN** `/analytics?view=work` is requested
- **THEN** "Unread pages: not published." appears and no "of 40 measured pages" sentence does

#### Scenario: A missing row, bad JSON or a failed read leaves every total a gap
- **GIVEN** in turn no totals row, a totals row whose `data` is not JSON, and a database whose read of `totals` throws
- **WHEN** `/analytics` and `/analytics?view=work` are requested
- **THEN** each reply is 200, says "No totals available", and has no `.ro-v` element and no "measured pages are not yet read" or "Unread pages" line inside `main`

#### Scenario: Both views agree on a shared figure
- **GIVEN** a published totals row with `pages_known` 1234
- **WHEN** `/analytics` and `/analytics?view=work` are requested
- **THEN** both show "Measured pages" with `1,234` and the same "Totals last published" time

### Requirement: Analytics freshness follows Status
The page SHALL show "Totals last published:" with the publication time in Status's `YYYY-MM-DD HH:MM UTC` format, with the live dot while the totals are at most `STALE_AFTER_SECONDS` old. Once they are older, it SHALL drop the dot and show "These totals are more than five minutes old." It SHALL show a failed last totals run with that run's time beside any earlier publication, and "Last run: not available" when the run cannot be read. It SHALL use the same stale rule, job-run read and time format as Status. It SHALL NOT read or show the job's note.

#### Scenario: Analytics and Status agree at and after the stale threshold
- **GIVEN** totals published 299 seconds ago, then in a second case 301 seconds ago
- **WHEN** `/analytics` and `/status` are requested in each case
- **THEN** at 299 seconds both show the live dot and no stale notice, and at 301 seconds neither shows the live dot and both show the stale notice

#### Scenario: A failed run shows its own time on both pages
- **GIVEN** totals published at 2026-12-01 10:00 UTC and a `totals` job run with outcome `failed`, last attempt 2026-12-01 10:07 UTC and a note "secret-marker"
- **WHEN** `/analytics` and `/status` are requested
- **THEN** both show "2026-12-01 10:00 UTC" as the publication time and "The last totals run failed at 2026-12-01 10:07 UTC."
- **AND** neither contains "secret-marker"

#### Scenario: An unreadable job run does not hide valid totals
- **GIVEN** a published totals row and a database whose read of `job_runs` throws
- **WHEN** `/analytics?view=work` is requested
- **THEN** the readouts show their values and the page says "Last run: not available"

### Requirement: Open projects from the registry
The archive view SHALL list the registry projects whose state is `open` or `paused`, under the headings Collections, Checking projects and Detector contests, a heading shown only when it has a project. Each title SHALL be labelled "Open" or "Paused", or listed by its id when its card cannot be read. It SHALL NOT list draft or approved projects, and SHALL NOT print a count of projects. With no such project it SHALL say "No project is open yet."; when the read fails it SHALL say "Project list not available." and still show the totals.

#### Scenario: Open and paused projects are listed, drafts are not
- **GIVEN** `projects` rows `br-an` (collection, open), `solar` (checking, paused) and `es-mde` (collection, draft)
- **WHEN** `/analytics` is requested
- **THEN** the page lists `br-an`'s title labelled "Open" under Collections and `solar`'s title labelled "Paused" under Checking projects
- **AND** `es-mde`'s title and the heading Detector contests do not appear

#### Scenario: A failed project read is not shown as an empty registry
- **GIVEN** a database whose read of `projects` throws and a published totals row with `pages_known` 5
- **WHEN** `/analytics` is requested
- **THEN** the page says "Project list not available.", does not say "No project is open yet.", and shows "Measured pages" with `5`

### Requirement: Sections without a source are not drawn
The page SHALL NOT render a mockup section or headline tile whose producer has not merged: no tile for pages read today, lines settled today, sky checks today, agents working, people who settled a line in the last hour or unexplained, no night stamp, no chart over time and no sparkline. Each view SHALL end with the sentence "More sections open as the work they measure starts." exactly once.

#### Scenario: Deferred tiles and charts are absent
- **WHEN** `/analytics` and `/analytics?view=work` are requested
- **THEN** neither contains "Pages read today", "Lines settled today", "Sky checks today", "Agents working", "settled a line in the last hour", "Unexplained", "People online" or "Night stamp"
- **AND** neither has an `svg` or `canvas` element inside `main`
- **AND** each contains "More sections open as the work they measure starts." exactly once
