## ADDED Requirements

### Requirement: The originals check sends its HEADs eight pages at a time
`--originals-check` SHALL check up to eight pages at once, each page's four copy HEADs one after another, so that no more than eight bucket requests are in flight. It SHALL print the same `404` and `fail` lines in the same order, the same final line and the same exit code as a check of one page at a time against the same buckets. A copy HEAD that errors SHALL still fail the check and name that copy.

#### Scenario: Eight in flight, never more
- **WHEN** the originals check runs on twenty fetched pages whose copy HEADs are slow to answer
- **THEN** eight HEADs are in flight at once and never more than eight

#### Scenario: Answers out of order
- **WHEN** later pages' HEADs answer before earlier ones, one page is a confirmed 404 and several pages fail
- **THEN** the `404` and `fail` lines are printed in page order, as a check of one page at a time prints them

#### Scenario: A failed HEAD fails the check
- **WHEN** one copy's HEAD answers HTTP 503
- **THEN** the check prints `fail copy` with that copy's name and ends `originals check: FAIL`
