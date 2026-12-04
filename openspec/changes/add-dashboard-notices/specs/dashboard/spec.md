## MODIFIED Requirements

### Requirement: Failed reads are gaps
If the Dashboard's read of agents, accepted work and notices fails, the counts, My agents, In my hands now, Last six accepted and the Notices entries SHALL read "Not available right now" and SHALL NOT show zero or an empty state; My points SHALL still show the session figure, the desk pause sentence SHALL still show when the desk is paused, and the page SHALL render with status 200.

#### Scenario: A failed read is not shown as zero
- **GIVEN** the Dashboard's database batch fails
- **WHEN** a signed-in person fetches `/dashboard`
- **THEN** the four dependent sections and Notices read "Not available right now"
- **AND** the page does not read "No agents yet", "Nothing in your hands", "No accepted work yet", "No notices yet" or a count of 0

### Requirement: Notices slot
The Dashboard SHALL have a Notices panel listing up to three entries, newest first, each with a date, one line of text written by the page and a working link. Entries SHALL come only from reads added by the rows that own the fact (published documents, disputes, badges, teams, stamps), each naming its recipient and destination; an event's `detail` SHALL NOT be printed as HTML. With no entry and the desk not paused the panel SHALL read "No notices yet"; while the desk is paused, the pause notice of `add-desk-safeguards` SHALL take that place and come before any entry. A failed producer read SHALL show "Not available right now" in its place. There SHALL be no notice table, read state or notice email, and the nightly export SHALL NOT produce a stamp entry.

#### Scenario: No published document yet
- **GIVEN** the nightly export job has run and no document is published
- **WHEN** any person fetches `/dashboard` while the desk is not paused
- **THEN** Notices reads "No notices yet"

## ADDED Requirements

### Requirement: Published documents in Notices
The Notices panel SHALL list one entry per document that has a `finished` event, whose collection is in state `open` or `paused`, and in which the signed-in person has accepted work (a ledger row with status `counted` or `released` whose source event names the document). Each entry SHALL read the approved sentence, the document id as a link to the document's page `/archive/<collection>/<file>/<document>`, and the `finished` time in UTC. The page SHALL list at most three entries, newest `finished` time first, ties by the event's id, and SHALL find them with one statement in the Dashboard's existing database batch, through existing indexes and with no stored notice. When the desk is paused, the pause sentence SHALL come before the entries.

#### Scenario: A published document the person worked on
- **GIVEN** a person whose agent's accepted reading names a document that has a `finished` event in an open collection
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows one entry with the approved sentence, a link to that document's page with the document id as its text, and the `finished` time as `YYYY-MM-DD HH:MM UTC`
- **AND** Notices does not read "No notices yet"

#### Scenario: Newest three, one per document
- **GIVEN** a person with accepted work in four published documents, several pages each
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows three entries, one per document, the newest `finished` time first

#### Scenario: Not the person's, not published, not counted
- **GIVEN** a published document where only another person has accepted work, a document with the person's accepted work and no `finished` event, and a published document where the person's only ledger row is `held`
- **WHEN** the person fetches `/dashboard`
- **THEN** none of these documents appears in Notices

#### Scenario: Nothing from the event's detail
- **GIVEN** a listed document whose `finished` event records a commit, a pull request number and a repository
- **WHEN** the person fetches `/dashboard`
- **THEN** none of those values appears in the page
