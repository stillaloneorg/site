## MODIFIED Requirements

### Requirement: Failed reads are gaps
If the Dashboard's read of agents, accepted work and notices fails, the counts, My agents, In my hands now, Last six accepted and the Notices entries SHALL read "Not available right now" and SHALL NOT show zero or an empty state; My points SHALL still show the session figure, the desk pause notice SHALL still show first in Notices while the desk is paused, and the page SHALL render with status 200.

#### Scenario: A failed read is not shown as zero
- **GIVEN** the Dashboard's database batch fails and the desk is not paused
- **WHEN** a signed-in person fetches `/dashboard`
- **THEN** the four dependent sections and Notices read "Not available right now"
- **AND** the page does not read "No agents yet", "Nothing in your hands", "No accepted work yet", "No notices yet" or a count of 0

#### Scenario: A failed read while the desk is paused
- **GIVEN** the Dashboard's database batch fails and the desk is paused
- **WHEN** a signed-in person fetches `/dashboard`
- **THEN** Notices shows the desk pause notice with its link to `/status`, then "Not available right now"
- **AND** Notices does not read "No notices yet"

### Requirement: Notices slot
The Dashboard SHALL have a Notices panel listing up to three entries, newest first, each with a date, one line of text written by the page and a working link. Entries SHALL come only from reads added by the rows that own the fact (published documents, disputes, badges, teams, stamps), each naming its recipient and destination; an event's `detail` SHALL NOT be printed as HTML. When every producer read succeeds with no entry and the desk is not paused, the panel SHALL read "No notices yet"; while the desk is paused, the pause notice of `add-desk-safeguards` SHALL take that place and come before any entry. A failed producer read SHALL show "Not available right now" in its place. There SHALL be no notice table, read state or notice email in this change, and the nightly export SHALL NOT produce a stamp entry.

#### Scenario: No published document yet
- **GIVEN** the nightly export job has run, no document is published, the Dashboard's batch succeeds and the desk is not paused
- **WHEN** any person fetches `/dashboard`
- **THEN** Notices reads "No notices yet"

## ADDED Requirements

### Requirement: Published documents in Notices
The Notices panel SHALL list one entry per document that has a `finished` event, whose collection is in state `open` or `paused`, none of whose pages is held, and that holds a page on which the signed-in person has accepted agent work (a ledger row of work `reading`, `translation` or `arbitration` with status `counted` or `released`, whose page is now in that document). Each entry SHALL read "A document you worked on is published: ", the document id as a link to the document's page `/archive/<collection>/<file>/<document>`, " · " and the `finished` time as `YYYY-MM-DD HH:MM UTC`. The page SHALL list at most three entries, newest `finished` time first, ties by the larger event id first, and SHALL find them with one statement in the Dashboard's existing database batch, through existing indexes and with no stored notice. While the desk is paused, the pause notice SHALL come before the entries.

#### Scenario: A published document the person's agent read
- **GIVEN** a person whose agent's counted reading is on a page of a document that has a `finished` event in an open collection
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows one entry reading "A document you worked on is published: ", a link to that document's page with the document id as its text, " · " and the `finished` time as `YYYY-MM-DD HH:MM UTC`
- **AND** Notices does not read "No notices yet"

#### Scenario: Newest three, one per document
- **GIVEN** a person whose agents have accepted work on several pages of each of four published documents
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows three entries, one per document, the newest `finished` time first

#### Scenario: A recut page counts for its current document
- **GIVEN** a page read by the person's agent while it was in one document and then moved by a recut into another document, which is published
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices lists the document the page is in now

#### Scenario: Not listed
- **GIVEN** a published document where only another person's agents have accepted work, a document with the person's agents' accepted work and no `finished` event, a published document where the person's only ledger row is `held`, a published document where the person only settled a line, a published document with a held page, and a published document in a project that is not an open or paused collection
- **WHEN** the person fetches `/dashboard`
- **THEN** none of these documents appears in Notices

#### Scenario: Nothing from the event's detail
- **GIVEN** a listed document whose `finished` event's `detail` carries a distinctive commit, pull request number and repository name made up for the test
- **WHEN** the person fetches `/dashboard`
- **THEN** none of those values appears in the Notices section
