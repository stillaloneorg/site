# database-operations Specification

## Purpose
Operating the database: the nightly export of the desk tables, a staging reset that refuses production, and size and cost measured before launch.
## Requirements
### Requirement: Nightly export of the desk tables
A job running at 02:00 UTC SHALL export every desk table as compressed NDJSON to R2 storage of its own environment, under a prefix named by the date, and SHALL record the run in its job-run row. It SHALL write a manifest of tables and row counts last, so that a date without a manifest is an incomplete export. An R2 lifecycle rule SHALL expire objects under the export prefix after 30 days. D1 Time Travel SHALL remain the first recovery path.

#### Scenario: The export can be read back into an empty database
- **GIVEN** a database with rows in every desk table
- **WHEN** the nightly export runs
- **THEN** a dated manifest and its export files exist in the environment's export storage
- **AND** loading the files into an empty database with the same migrations gives the same rows in every table

### Requirement: Staging reset that refuses production
A reset command SHALL return the staging database to zero: every table dropped and every migration applied again. It SHALL exit with an error before touching any database unless its target is exactly `staging`. It exists to discard the first slice and SHALL NOT be used as the rollback of a single change.

#### Scenario: The minute job on an empty migrated database gives 0 and null
- **GIVEN** an empty database with the desk migrations applied
- **WHEN** the minute job runs
- **THEN** every desk table is empty except the totals row and the job-run row the minute job just wrote
- **AND** every count total reads `0` and "since launch" reads `null`

#### Scenario: The reset aimed at production refuses
- **WHEN** the reset command is run with target `production`
- **THEN** it exits with an error
- **AND** it calls no database command

### Requirement: Size and cost are measured before launch
The change SHALL measure and record in `docs/`, each figure marked measured or estimated: bytes per accepted page and per settled line with indexes included; rows read and written per accepted page and per settled line; rows read per run of the minute totals job; their projection to 200,000 pages at 8.7 decisions per page against the 10 GB cap; and the monthly cost at D1's listed prices. If the projection passes 10 GB, the record SHALL name the fallback of moving closed months to monthly files in R2 as a risk, without building it.

#### Scenario: The measurement is recorded with its projection
- **WHEN** two local loads run with the same number of pages and one E4 per comparison, the first with no disagreements and the second with a known number of settled lines
- **THEN** `docs/` holds the measured bytes, rows read and rows written per page from the first load and per additional settled line from the difference, the projection to 200,000 pages and the monthly cost
- **AND** the projection says whether it fits under 10 GB

