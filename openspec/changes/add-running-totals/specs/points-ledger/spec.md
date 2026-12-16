## ADDED Requirements

### Requirement: Award totals are kept with the ledger
The database SHALL keep the number and the points of ledger rows that are not `held`, by person, team, kind of work and collection, for all time and for each ledger month. The write that adds a ledger row, or moves one into or out of `held`, SHALL change these totals in the same transaction. The totals SHALL only add up what the ledger holds: they SHALL NOT decide what is accepted or what it earns. The ledger SHALL stay the record, and the totals SHALL be rebuildable from it at any time.

#### Scenario: An award, a hold and a release
- **GIVEN** a person with one November award of 10 points for team A
- **WHEN** the award is held in December, and then released
- **THEN** their November and all-time totals for team A read 1 award and 10 points, then 0 and 0, then 1 and 10 again
- **AND** no December total is written

#### Scenario: A failed award changes no total
- **WHEN** a batch that writes an award fails
- **THEN** neither the ledger nor the totals change

#### Scenario: An export read back fills the totals
- **GIVEN** an export of a database with awards, one of them held
- **WHEN** it is loaded into an empty database with the same migrations
- **THEN** the award totals equal a fresh sum over the loaded ledger
