## ADDED Requirements

### Requirement: The opening check sends its HEADs eight pages at a time
The opening check SHALL check up to eight shown pages at once, each page's HEADs one after another, so that no more than eight bucket requests are in flight. It SHALL print the same lines in the same order and end with the same exit code as a check of one page at a time against the same bucket. A HEAD that errors SHALL stop the run with the message of the first such error in page order, SHALL print no `opening check:` line, and no new HEAD SHALL start after it.

#### Scenario: Eight in flight, never more
- **WHEN** the opening check runs on twenty shown pages whose HEADs are slow to answer
- **THEN** eight HEADs are in flight at once and never more than eight

#### Scenario: Answers out of order
- **WHEN** later pages' HEADs answer before earlier ones and several pages fail
- **THEN** the `fail` lines are printed in page order, as a check of one page at a time prints them

#### Scenario: A failed HEAD stops the run
- **WHEN** one page's HEAD answers HTTP 503 while other HEADs are in flight
- **THEN** the run prints that error, no `opening check:` line, and exits non-zero
