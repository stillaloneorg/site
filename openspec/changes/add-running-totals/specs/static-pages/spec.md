## MODIFIED Requirements

### Requirement: Status
`/status` SHALL link to `/health` for the Worker's environment. It SHALL read the shared totals only through `readTotals` and the totals job's row in `job_runs` by primary key, never its note. When totals are published it SHALL show "Totals last published" with `as_of` in UTC and "Finished documents", a published zero as `0` and a missing value as blank; without a publication it SHALL show "No totals available" and no values. It SHALL mark the totals stale when `as_of` is older than one constant, five minutes by default, and SHALL report a failed last run even when an older publication is shown. When the published `ledger_rows` is 50,000 or more it SHALL show "The points ledger has passed 50,000 rows." It SHALL show no uptime figure.

#### Scenario: Status distinguishes measured zero, absent data, stale totals and a failed run
- **GIVEN** no totals row
- **WHEN** `/status` is requested
- **THEN** it shows "No totals available" and no total, and links to `/health`
- **AND GIVEN** a totals row published 60 seconds ago with `documents_finished` 0, and a totals run with outcome `ok`
- **THEN** it shows "Totals last published" with that time in UTC and the live dot, "Finished documents" with the value `0`, and no stale or failure notice
- **AND GIVEN** a totals row without `documents_finished`
- **THEN** "Finished documents" has a blank value and not `0`
- **AND GIVEN** the same row published 301 seconds ago
- **THEN** it shows "These totals are more than five minutes old." and no live dot
- **AND GIVEN** a totals run with outcome `failed` and a note `secret detail`
- **THEN** it shows "The last totals run failed at" with the attempt time in UTC, still shows the older publication, and does not contain `secret detail`
- **AND GIVEN** a `job_runs` read that throws
- **THEN** the page is 200 and says "Last run: not available"

#### Scenario: The ledger passes 50,000 rows
- **GIVEN** a totals row with `ledger_rows` 49,999
- **WHEN** `/status` is requested
- **THEN** it shows no notice about the ledger
- **AND GIVEN** the same row with `ledger_rows` 50,000
- **THEN** it shows "The points ledger has passed 50,000 rows."
- **AND GIVEN** a totals row without `ledger_rows`
- **THEN** it shows no notice about the ledger

## ADDED Requirements

### Requirement: A daily check reads Status
A scheduled workflow of the repository SHALL request `https://stillalone.org/status` once a day, with no secret, and SHALL fail when the page shows the ledger notice, stale totals or a failed totals run, shows no publication, or does not answer with status 200. Only until the public switch SHALL a 404 or a 302 pass, because until then the address answers 404, or 302 from Cloudflare Access once the apex serves the soft launch (decision 409).

#### Scenario: The daily check fails on what Fred must see
- **GIVEN** Status with totals published 60 seconds ago, a totals run with outcome `ok` and no ledger notice
- **WHEN** the check runs
- **THEN** it passes
- **AND GIVEN** the ledger notice, totals more than five minutes old, "No totals available" or an answer 500
- **THEN** it fails
- **AND GIVEN** an answer 404 before the public switch
- **THEN** it passes and says that the site is not public yet
- **AND GIVEN** an answer 404 after the public switch
- **THEN** it fails
