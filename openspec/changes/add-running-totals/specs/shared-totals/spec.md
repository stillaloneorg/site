## ADDED Requirements

### Requirement: Page counts are kept by document
The database SHALL keep, for each collection and document, the number of pages held and, over the pages not held, the number of pages, pages read once, read twice, finished, settled, waiting for a reading, and with their scan shown. The write that adds a page, or changes its collection, document, state, settlement, text permission or scan use, SHALL change these counts in the same transaction. A document left with no page SHALL have no counts row. The minute totals and the collection figures SHALL take their page and document counts from them, and the minute totals SHALL NOT scan `units` except for the mean wait for a second reading, at most once an hour.

#### Scenario: A page moves through its states
- **GIVEN** a page added to an uncut file
- **WHEN** it is cut into a document, read once, read twice, settled and finished
- **THEN** after each write the counts of both documents equal a fresh count over `units`
- **AND** the uncut document, once empty, has no row

#### Scenario: A failed write changes no count
- **WHEN** a batch that changes a page's state fails
- **THEN** the page's document keeps the counts it had

#### Scenario: More pages in a document do not cost more
- **GIVEN** totals published over 10 documents of 2 pages, and then over the same 10 documents with 20 pages each, no page waiting for a second reading
- **WHEN** the rows read by the minute totals are compared on a minute that does not recount the mean wait
- **THEN** they are the same

## MODIFIED Requirements

### Requirement: Shared totals are published every minute as one row
A job running every minute SHALL compute the shared totals from the records in one consistent read and SHALL publish them as one totals row (C1) with a single `as_of` time. The first totals SHALL be: pages known, pages read once, pages read twice, lines waiting, documents finished, volunteers, project readers last seen, the time of the first event, and `ledger_rows`, the highest ledger row id. Pages read once and read twice SHALL count pages whose readings passed their automatic checks. Page copy SHALL NOT call a "read once" or "read twice" page "accepted" on the strength of that count. Documents finished SHALL count our own full document ids (file plus `d001`…) whose current pages are all `finished` and none held, the state the publication job writes in the same batch as the `finished` event. Volunteers SHALL count people with at least one ledger row not `held`. Project readers last seen SHALL be the latest `last call` of any agent whose owner has the project mark. "Since launch" SHALL start at the time of the first event in the database. A later change SHALL add its totals to the same row.

#### Scenario: Two readers at the same moment get the same values and as_of
- **GIVEN** a published totals row
- **WHEN** two readers read the totals at the same moment
- **THEN** both get the same values and the same `as_of`

#### Scenario: A finished document is counted from its pages
- **GIVEN** a document of two pages, published by the publication job
- **WHEN** the totals are published
- **THEN** `documents_finished` counts it once
- **AND** once one of its pages is held, the next totals leave it out of `documents_finished` and `documents_known`
