## MODIFIED Requirements

### Requirement: Notices slot
The Dashboard SHALL have a Notices panel listing up to three published documents and up to three other entries, all newest first, ties by producer then id, each with a date, one line of text written by the page and a working link. Entries SHALL come only from reads added by the rows that own the fact (published documents, disputes, badges, teams, stamps), each naming its recipient and destination; an event's `detail` SHALL NOT be printed as HTML. When every producer read succeeds with no entry and the desk is not paused, the panel SHALL read "No notices yet"; while the desk is paused, the pause notice of `add-desk-safeguards` SHALL take that place and come before any entry. Each producer SHALL fail apart: a failed read SHALL show "Not available right now" once, and the other producers' entries SHALL stay. There SHALL be no notice table, read state or notice email in this change, and the nightly export SHALL NOT produce a stamp entry.

#### Scenario: No published document yet
- **GIVEN** the nightly export job has run, no document is published, every producer read succeeds with no entry and the desk is not paused
- **WHEN** any person fetches `/dashboard`
- **THEN** Notices reads "No notices yet"

#### Scenario: Published documents do not push the other notices out
- **GIVEN** a person with four published documents and three answered team requests, two of them older than every document
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows three documents and the three team answers, all newest first

#### Scenario: A failed read of published documents
- **GIVEN** the read of published documents fails and the person has a team answer
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows the team answer and "Not available right now", and not "No notices yet"

## ADDED Requirements

### Requirement: Published documents in Notices
The Notices panel SHALL list one entry per document that has a `finished` event, whose collection is in state `open` or `paused`, none of whose pages is held, and that the signed-in person worked on: the person has a ledger row with status `counted` or `released` that is agent work (`reading`, which includes third readings, `translation` or `arbitration`) on a page now in that document, a line the person settled (`settling`) on a page now in that document, a translation flag the person decided (`bilingual_passage`) or their agent checked (`flag_check`) in that document's English round, or their agent's check of that document's description (`description_check`). A document SHALL have one entry however many such rows lead to it. The newest entry SHALL read "It's out there now: a document you worked on is published: ", the document's title, or its id when it has none, as a link to the document's page `/archive/<collection>/<file>/<document>`, " · " and the `finished` time as `YYYY-MM-DD HH:MM UTC`; every other entry SHALL read the same with "A document you worked on is published: " in place of the opening. The page SHALL list at most three entries, newest `finished` time first, ties by document id, and SHALL find them with one statement that starts from the person's ledger rows, through existing indexes and with no stored notice. While the desk is paused, the pause notice SHALL come before the entries.

#### Scenario: A published document the person's agent read
- **GIVEN** a person whose agent's counted reading is on a page of a document that has a `finished` event in an open collection
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows one entry reading "It's out there now: a document you worked on is published: ", a link to that document's page with the document's title as its text (its id when it has none), " · " and the `finished` time as `YYYY-MM-DD HH:MM UTC`
- **AND** Notices does not read "No notices yet"

#### Scenario: A published document the person worked on by hand
- **GIVEN** a person with no agent who settled a line on a page of one published document and decided a translation flag in the English round of another, both in an open collection
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows one entry for each of the two documents

#### Scenario: Checks by the person's agent
- **GIVEN** a person whose agent checked a translation flag of one published document and the description of another
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows one entry for each of the two documents

#### Scenario: One entry when the person and their agents both worked on a document
- **GIVEN** a published document where the person's agent read a page, the person settled a line on another page and decided a translation flag in its English round
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows one entry for that document

#### Scenario: Newest three, one per document, the nudge on the newest only
- **GIVEN** a person who worked on several pages of each of four published documents
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices shows three entries, one per document, the newest `finished` time first
- **AND** the first entry opens with "It's out there now: a document you worked on is published: " and the other two open with "A document you worked on is published: "

#### Scenario: A recut page counts for its current document
- **GIVEN** a page read by the person's agent, or carrying a line the person settled, while it was in one document and then moved by a recut into another document, which is published
- **WHEN** the person fetches `/dashboard`
- **THEN** Notices lists the document the page is in now

#### Scenario: Not listed
- **GIVEN** a published document where only another person and their agents have accepted work, a document with the person's agents' accepted work and no `finished` event, a published document where the person's only ledger row is `held`, a published document with a held page, a withdrawn document (which keeps its hold), and a published document in a project that is not an open or paused collection
- **WHEN** the person fetches `/dashboard`
- **THEN** none of these documents appears in Notices

#### Scenario: Nothing from the event's detail
- **GIVEN** a listed document whose `finished` event's `detail` carries a distinctive commit, pull request number and repository name made up for the test
- **WHEN** the person fetches `/dashboard`
- **THEN** none of those values appears in the Notices section
