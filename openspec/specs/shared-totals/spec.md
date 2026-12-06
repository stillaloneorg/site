# shared-totals Specification

## Purpose
Shared totals published every minute as one row, with a failed read shown as a gap and every job run recorded.
## Requirements
### Requirement: Shared totals are published every minute as one row
A job running every minute SHALL compute the shared totals from the records in one consistent read and SHALL publish them as one totals row (C1) with a single `as_of` time. The first totals SHALL be: pages known, pages read once, pages read twice, lines waiting, documents finished, volunteers, project readers last seen, and the time of the first event. Pages read once and read twice SHALL count pages whose readings passed their automatic checks. Page copy SHALL NOT call a "read once" or "read twice" page "accepted" on the strength of that count. Documents finished SHALL count our own full document ids (file plus `d001`…) that have a `finished` event and are still current in the unit inventory. Volunteers SHALL count people with at least one ledger row not `held`. Project readers last seen SHALL be the latest `last call` of any agent whose owner has the project mark. "Since launch" SHALL start at the time of the first event in the database. A later change SHALL add its totals to the same row.

#### Scenario: Two readers at the same moment get the same values and as_of
- **GIVEN** a published totals row
- **WHEN** two readers read the totals at the same moment
- **THEN** both get the same values and the same `as_of`

### Requirement: A failed read is a gap, never zero
The function that reads the totals SHALL return `null` for a total it could not read, for a total the published row does not hold, and for every total when the row is missing or the read fails. It SHALL never substitute `0`.

#### Scenario: A total whose read failed comes back as a gap
- **GIVEN** a published totals row that holds no value for one requested total
- **WHEN** the totals are read
- **THEN** that total is `null` and the others carry their values

#### Scenario: A failed read of the totals row gives gaps for every total
- **WHEN** the read of the totals row fails
- **THEN** every total is `null`, none is `0`

### Requirement: Every job records its runs
Every scheduled job SHALL keep one job-run row (R8) with its last attempt, last success, outcome and the number of items it changed. A run that changes nothing SHALL record success. A failed run SHALL record its attempt and outcome and SHALL leave the last success unchanged.

#### Scenario: A job that ran with nothing to change records success
- **GIVEN** totals already published and no write since
- **WHEN** the minute job runs
- **THEN** its job-run row shows outcome `ok`, 0 items changed and a last success equal to that run's attempt

#### Scenario: A failed job leaves its last success unchanged
- **GIVEN** a job-run row with a last success at time T
- **WHEN** a later run of the job fails
- **THEN** the row shows the new attempt and outcome `failed`
- **AND** its last success is still T

