## ADDED Requirements

### Requirement: One definition of accepted work
One module SHALL define when each kind of work is accepted, and every write path that pays points SHALL use it:
- **Reading**: accepted when its page is settled, meaning the two readings agree or a person has decided every line in disagreement. Until then the attempt is recorded and earns nothing. An attempt that fails its automatic checks or a hidden test page SHALL never be accepted.
- **Settling**: an E5 decision, written when the 5-second Undo closes. A skip SHALL write nothing.
- **Translation**: an E2 translation or arbitration attempt that passes its checks. A bilingual passage counts when its E5 is written.
- **Dispute review**: an E7 vote is recorded. The filer is paid when E7 closes with "accept", once per page per filer.
- **Checking**: an E2 candidate check that passes its checks, or a person's E5 in science work.
- **Contest**: an E2 entry with its program hash recorded; it SHALL earn no site points.

A failed or rejected attempt SHALL keep its E2 row and its result. Accepted SHALL be separate from finished: E6 "document finished" is written only after the merge, and for a document in another language only with its English translation.

#### Scenario: A Portuguese page reading is paid once its page settles
- **GIVEN** a page of a Portuguese document with a first reading recorded, and no English translation of the document
- **WHEN** a second reading from another owner is recorded and agrees with the first
- **THEN** the page is settled and each of the two readings has one ledger row of 10 points for that page
- **AND** no `finished` event exists for the document

#### Scenario: A reading whose page has lines waiting for a person has earned nothing
- **GIVEN** a page whose second reading disagrees with the first on one line
- **WHEN** the second reading is recorded
- **THEN** the line is open in the line queue and the page is waiting
- **AND** no ledger row pays either reading
- **WHEN** a person's decision on that line is recorded
- **THEN** the person has one ledger row of 10 points and each reading has one ledger row of 10 points for that page

#### Scenario: An attempt that fails a hidden test is logged with no points
- **WHEN** a reading attempt whose result is a failed hidden test is recorded
- **THEN** its `work` event exists with that result
- **AND** the page's state is unchanged and no ledger row refers to the attempt

#### Scenario: A skipped line writes nothing
- **GIVEN** an open line
- **WHEN** a person skips it
- **THEN** no event and no ledger row is written and the line stays open

### Requirement: Ledger rows are written with the accepting event
Each award SHALL be one R6 row written in the same batch as the event that accepts the work. It SHALL carry the person, the team effective at that moment, the kind of work, the collection, the unit, the points from the single rate table, the month (UTC) of acceptance and a status (`counted`, `held` or `released`). Points SHALL never be negative. The rate table SHALL live in one module: reading 10 per page; settling 10 per line; translating 5 per page; arbitrating 3 per page; a bilingual passage 20; an accepted dispute 10 to the filer; a dispute review 10; a side-track check 5; a science decision by a person 10. A first team join SHALL take effect at once; a booked switch SHALL take effect at 00:00 UTC on the first of the next month.

#### Scenario: Points earned after booking a switch stay with the old team
- **GIVEN** a person in team `old` who on 20 November booked a switch to team `new`
- **WHEN** the person's work is accepted on 25 November
- **THEN** the ledger row carries team `old` and month `YYYY-11`

### Requirement: Holds and releases keep the month of acceptance
A hold SHALL write an E3 event and set the ledger rows it names to `held`. A release SHALL write an E3 event and set them to `released`. Neither SHALL change a row's points or month, so released work counts in the month it was first accepted.

#### Scenario: Work held in January and released in February counts in January
- **GIVEN** a ledger row for work accepted on 31 January
- **WHEN** it is held, then released on 3 February
- **THEN** the row's status is `released`, its points are unchanged and its month is January

### Requirement: Project agents earn nothing
Work credited to a person whose record carries the project mark, including work by any agent that person owns, SHALL write no ledger row. The mark SHALL be one field on the person record; an agent SHALL carry no mark of its own.

#### Scenario: A project agent's reading gives no ledger row and adds no volunteer
- **GIVEN** a page read by a project agent and by a volunteer's agent
- **WHEN** the page settles and the totals job runs
- **THEN** the volunteer's reading has a ledger row and the project agent's reading has none
- **AND** `volunteers` counts the volunteer and not the project's account
