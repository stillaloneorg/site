## ADDED Requirements

### Requirement: Both publications use the same running collection counts

The database SHALL keep page and document sums by collection from the running document counts, in the transaction that changes the pages. The minute totals and fifth-minute collection figures SHALL use those sums without scanning all documents. They SHALL keep their own publication times and select projects at publication. Held pages SHALL contribute only to the held count. A document with any held page or a `/d000` suffix SHALL contribute neither a known nor a finished document nor any finished pages. A known document SHALL contribute one finished document and its full page count to finished pages only when every page is finished.

#### Scenario: A hold affects a whole document and only one page of the inventory
- **GIVEN** a finished two-page document in an open collection
- **WHEN** one page is held and both jobs run
- **THEN** both count one known page and neither counts the document as known or finished
- **AND** the collection counts no finished pages
- **WHEN** the hold is released and both jobs run again
- **THEN** both count two known pages and one known and finished document, and the collection counts two finished pages

#### Scenario: A recut moves the last page
- **WHEN** a cut from `d000`, a recut or a correction moves the last page out of a document
- **THEN** the old document contributes nothing and every affected collection equals a fresh grouping of its current pages
- **AND** a failed batch changes neither level of counts

#### Scenario: Visibility changes without a page write
- **GIVEN** an approved collection with one unread page with a shown scan
- **WHEN** the project becomes open and later paused without a page write
- **THEN** the minute counts the page as known in both states and as unread only while open
- **AND** the fifth-minute row exists in both states and offers no work while paused
- **AND** neither publication includes the collection while draft or approved

#### Scenario: A measured zero and a failed read
- **GIVEN** an empty open collection and one with documents
- **WHEN** the jobs succeed
- **THEN** the empty collection has measured zero counts
- **WHEN** a required sum is missing for existing documents or its query fails
- **THEN** the affected publication fails without replacing the last successful snapshot
- **AND** a failed read of a published snapshot yields a gap

### Requirement: Collection figures visit first reads in document order

The database SHALL keep the count of readable `not_started` pages and the independent minima of opening time and page id by document as pages change. The fifth-minute publication SHALL take at most three eligible first-read documents per open collection in that order before merging with second reads for the oldest three. It SHALL retain the cut, readability, live lease, first-read backlog and second-read precedence rules. Family counts SHALL cover all eligible second reads.

#### Scenario: The earliest page and smallest id differ
- **GIVEN** a document with readable first pages `z` opened at 1 and `a` at 2, and another with page `b` opened at 1
- **WHEN** the collection figures run
- **THEN** the first document sorts first with two pages
- **AND** after page `a` loses its only holder link and becomes unreadable, the other document sorts first

#### Scenario: An expired lease makes work visible without a write
- **GIVEN** four otherwise eligible first reads in order and a live lease on the first
- **WHEN** the figures run before expiry and again at expiry
- **THEN** the three documents change from the second through fourth to the first through third

#### Scenario: Second reads take precedence
- **GIVEN** a cut document with one readable page awaiting a first read and one awaiting a second read
- **WHEN** the figures run with no live lease and no other waiting work
- **THEN** the document appears once as a second read with one page and its first reader's family barred

#### Scenario: Adding later documents leaves the reads bounded
- **GIVEN** an open collection with three eligible first reads, no second reads, English rounds, lines or leases and a published totals row
- **WHEN** another 10,000 later one-page first reads are added to that collection
- **THEN** the ordinary minute and fifth-minute statements return the new counts with no increase in source rows visited for document sums or first-read selection
- **AND** the hourly mean still recounts the pages

### Requirement: Translation counts follow the newest English round

The fifth-minute publication SHALL count non-held pages of current documents whose newest English round is ready, visiting English rounds and matching documents without probing every document for a round.

#### Scenario: A new round supersedes a ready round
- **GIVEN** two rounds with the same opening time, the lower id ready and the higher id pending
- **WHEN** the collection figures run
- **THEN** the document contributes no translated pages
- **AND** after the higher id is ready it contributes its non-held pages once

### Requirement: Running counts can be checked and rebuilt

Operators SHALL be able to compare both levels against fresh counts from units in both directions and rebuild them in one atomic batch. The nightly export SHALL omit the derived counts. Restoring units SHALL reproduce them.

#### Scenario: Extra and missing rows are detectable
- **GIVEN** an extra all-zero row and a missing row
- **WHEN** the operator compares both directions
- **THEN** each difference is reported
- **AND** after an atomic rebuild both directions at both levels return no rows
