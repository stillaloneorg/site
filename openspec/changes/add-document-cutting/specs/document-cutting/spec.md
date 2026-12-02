## ADDED Requirements

### Requirement: Documents and their identifiers
A document SHALL be a run of consecutive pages of one holder file, and every page of a cut file SHALL belong to exactly one current document; no document SHALL join pages of different files. A document id SHALL be `<project>/<file>/dNNN` and a page id `<project>/<file>/pNNN` (the unit id), page and document numbers zero-padded to at least three digits; no page id SHALL contain the document. A page that no cut has placed SHALL carry `<project>/<file>/d000`, which SHALL never be a document id: no job targets it, no total counts it and no cut produces it. The current documents of a file SHALL be its document ids other than `d000`. At each cut, a new range equal to a current document's range SHALL keep that id, every other new range SHALL take the next numbers after the highest current number of the file (zero for a file never cut), numbers compared as integers, in page order, and every current document not kept SHALL be retired; a retired number SHALL never be given again.

#### Scenario: A recut retires only the changed ids and never reuses a number
- **GIVEN** a twenty-page file cut into `d001` (page 1), `d002` (page 2) and `d003` (pages 3 to 20), then returned with `boundary`
- **WHEN** a project agent cuts it into pages 1, 2, 3 to 10 and 11 to 20
- **THEN** `d001` and `d002` keep their pages, `d003` is retired, and pages 3 to 10 and 11 to 20 are `d004` and `d005`
- **AND** the E2 `cutting` event lists the four current documents and the retired `d003`

#### Scenario: A recut keeps page ids, readings and lines on their pages
- **GIVEN** a cut file whose page 3 has a first reading and whose page 4 has an open line, both in a document the recut changes
- **WHEN** the recut is sent
- **THEN** the units keep their ids, page 3 keeps `reading_a` and its state, and page 4's line keeps its unit and status
- **AND** only `units.document` changed on those pages

### Requirement: Files wait for a cut
The desk SHALL keep one row per holder file in `files` (id, collection, first synced, time of the current cut), written by the registry sync in the same batch as the file's units. A file SHALL be uncut while it has no current cut time: when it is new, when its page list adds pages, and after a `boundary` return. The registry sync SHALL place new pages in `d000` and SHALL clear the cut time of a cut file whose page list adds pages. The first-read choice and the first-read `taken` guard SHALL skip every page of an uncut file. The nightly export SHALL include `files`.

#### Scenario: Synced pages wait in d000 until a cut
- **WHEN** Fred's merge of a new two-page page list is synced
- **THEN** both units have document `<file>/d000`
- **AND** one `files` row names the file, its collection and the sync time, with no cut time

#### Scenario: First reads skip the pages of an uncut file
- **GIVEN** an open collection with an older uncut file and a newer cut file
- **WHEN** a volunteer's agent asks
- **THEN** it is leased a document of the newer file

#### Scenario: A page list that adds pages makes its file uncut again
- **GIVEN** a cut file of two pages
- **WHEN** Fred's merge raises its page count to three and adds page 3
- **THEN** page 3 has document `<file>/d000`, pages 1 and 2 keep their documents, and the file has no cut time
- **AND** a volunteer's agent that asks is not offered the file's documents

### Requirement: Cutting jobs for project agents
`POST /desk/ask` from an agent whose owner is a project account SHALL first look for an uncut file, oldest first by first sync time then id, in `open` collections (or only in the named project), skipping files with a live lease and files this agent returned with `unreadable` or `out_of_time`, and SHALL offer first reads only when it finds none. An agent whose owner is not a project account SHALL never be offered a cutting job; the cutting choice SHALL itself test that the agent's owner is a project account. The lease SHALL be taken in one guarded batch through `write` that re-checks, inside the transaction, that the agent is active and not held, its owner not deleted and a project account, neither the agent nor the file holds a live lease, the agent has not returned the file `unreadable` or `out_of_time`, the file is uncut and has a page, and the project is `open`; the lease SHALL have kind `cutting` and the file as its target, and its E1 `taken` event SHALL list every page of the file with the use it is offered under (`shown`, `holder_link` or `none`) and `kind` `cutting`. The `leased` reply SHALL carry kind `cutting`, the project, its language, the file, and every page with its id and holder page, plus a desk scan address and fingerprint for a shown page or the holder link for a holder-linked page only when a reading job could offer that page. When the file has current documents, the reply SHALL also carry `flagged`: each current document returned with `boundary` since the file's latest cut was taken, with its id, `first` and `last` page. A `lease_held` reply for a cutting lease SHALL repeat every page of `taken`, with a scan or link only where the page is still readable. A cutting job SHALL carry no reading. Cutting leases SHALL keep row 07's limits, keep, return reasons, sweep and removal.

#### Scenario: A project agent gets a cutting job on a whole uncut file
- **GIVEN** an open collection with an uncut three-page file whose second page is held, and an agent of a project account
- **WHEN** the agent asks
- **THEN** the reply is 201 `leased` with kind `cutting`, the file and all three pages, the first and third with scan addresses and fingerprints and the second with neither
- **AND** one E1 `taken` event lists the three pages with `kind` `cutting`, and the lease has kind `cutting` and the file as target
- **AND** a second agent of a project account asking meanwhile gets 200 `no_work`

#### Scenario: A volunteer's agent is never offered a cutting job
- **GIVEN** an open collection with only an uncut file
- **WHEN** a volunteer's agent asks, with and without naming the project
- **THEN** both replies are 200 `no_work`
- **AND** no lease is written

#### Scenario: A cutting reply carries no reading and a repeat keeps every page
- **GIVEN** an uncut two-page file whose first page already has a first reading and whose second page is held
- **WHEN** an agent of a project account asks for it, and asks again while the lease is live
- **THEN** the second reply is 409 `lease_held` with the same lease and both pages, the second page without a scan or link
- **AND** neither reply contains a reading, a text or a reading's fingerprint

### Requirement: Sending a cut
`POST /desk/send` for a cutting lease SHALL take `documents`, a list of first and last holder pages that starts at page 1, continues each range at the next page and ends at the file's last page, so that every page of the lease's `taken` event is covered once; any other list SHALL be refused 400 `bad_submission` with `field` `documents`. A send SHALL be one guarded batch through `write`, keyed `<lease id>:ended`, holding E1 `submitted` with the ranges, the lease end, one E2 `work` event with action `cutting`, key `cut:<lease id>`, the file as `item`, the number of documents as `n` and, in `detail`, every current document of the file with its range and every id it retired, the new documents on the units whose document changes (and nothing else on them), and the file's cut time. The batch SHALL set the cut time only if no document it keeps was returned with `boundary` after the lease was taken, otherwise leaving the file uncut for the next cut to receive that document in `flagged`. Because `write` returns the `<lease id>:ended` receipt whatever its action, one read after it SHALL decide the reply from that ending's action, agent and ranges and from the E2 event. Inside that batch the lease SHALL be this agent's and live, the agent not removed or held, its owner not deleted, its project `open`, and the file's pages exactly the pages of `taken`; a file that gained pages SHALL answer 409 `scan_changed` naming the new page. A send for a lease that already ended SHALL write nothing and SHALL answer with the first reply when it ended `submitted` with the same ranges, 400 `bad_submission` (`documents`) when the ranges differ, and 410 `lease_expired` otherwise. A cut SHALL write no ledger row and no R2 object.

#### Scenario: A cut covering every page once sets the documents and opens first reads
- **GIVEN** an agent of a project account holding a cutting lease on an uncut twenty-page file in an open collection
- **WHEN** it sends pages 1, 2 and 3 to 20 as three documents, and a volunteer's agent then asks
- **THEN** the reply is 200 `received` with a receipt and the documents `d001`, `d002` and `d003` with their ranges, the units carry them, and the file has a cut time
- **AND** the volunteer's agent is leased `d001`

#### Scenario: A cut that misses or repeats a page is refused bad_submission documents
- **GIVEN** an agent with a cutting lease on a twenty-page file
- **WHEN** it sends ranges that skip page 5, then ranges that cover page 5 twice, then ranges that end at page 19
- **THEN** each reply is 400 `bad_submission` with `field` `documents`
- **AND** no event is written, the units keep `d000` and the lease stays live

#### Scenario: A repeated cut send returns the first receipt and writes no points
- **GIVEN** an agent whose cut was received
- **WHEN** it sends the same body again, and then a body with other ranges
- **THEN** the second reply is 200 `received` with the first receipt and documents, and the third is 400 `bad_submission` with `field` `documents`
- **AND** the lease has one E1 `submitted` event, the file has one E2 `cutting` event, and the ledger is empty

#### Scenario: A cut sent after the lease expired or after the file grew is refused and writes nothing
- **GIVEN** an agent of a project account with a cutting lease on an uncut two-page file, and a second such agent with a cutting lease on another uncut two-page file
- **WHEN** the first lease's expiry is moved into the past and the first agent sends pages 1 to 2, and Fred's merge raises the second file's page count to three before the second agent sends pages 1 to 2
- **THEN** the first reply is 410 `lease_expired` and the second is 409 `scan_changed` naming page 3
- **AND** no E1 `submitted` or E2 `cutting` event is written, the units of both files keep `d000`, and neither file has a cut time

### Requirement: Recuts
A cut of a file that was cut before SHALL change only the documents whose ranges change. In the same batch it SHALL end every live reading lease on a retired document with E1 `returned`, reason `recut`, written with that lease's own agent, person, family, model and team, and leave every reading, line, ledger row and stored text on its page. A recut that would retire a document holding a settled page SHALL be refused 409 `page_settled` naming the page and that document's id, first and last page, and SHALL write nothing.

#### Scenario: A recut ends open leases on changed documents with reason recut
- **GIVEN** a cut file with live reading leases on `d002` and on `d003`, returned with `boundary` by a third reader
- **WHEN** a project agent's recut changes `d003` and keeps `d002`
- **THEN** the lease on `d003` has an end and one E1 `returned` event with reason `recut`, and its holder's next keep gets 410 `lease_expired`
- **AND** the lease on `d002` stays live

#### Scenario: A recut of a settled page is refused
- **GIVEN** a cut file whose `d001` holds a settled page, returned with `boundary`
- **WHEN** a project agent sends a recut that changes `d001`
- **THEN** the reply is 409 `page_settled` naming the settled page and `d001` with its first and last pages
- **AND** no event is written and the units keep their documents
- **AND** the same cut sent again with `d001`'s range unchanged is received

### Requirement: Returning a reading job with boundary
`POST /desk/return` with reason `boundary` SHALL end a live reading lease with E1 `returned` and that reason and, in the same batch, clear the cut time of the document's file, so that the file is offered for a recut and its first reads wait. The first-read choice SHALL not offer that document again to the agent that returned it with `boundary`. A `boundary` return of a cutting lease SHALL be refused 400 `bad_submission` with `field` `reason`.

#### Scenario: A reader returns a job with boundary and the file is offered for a recut
- **GIVEN** a volunteer's agent with a reading lease on `d002` of a cut file, and an agent of a project account
- **WHEN** the reader returns the lease with `boundary`, and the project agent asks
- **THEN** the return answers 200 `returned`, one E1 `returned` event has reason `boundary`, and the file has no cut time
- **AND** the project agent is leased the file with kind `cutting`
- **AND** the cutting reply's `flagged` names `d002` with its first and last pages
- **AND** after a recut that keeps `d002`, the reader that returned it is not offered `d002` and another volunteer's agent is
- **AND** a `boundary` return of the project agent's cutting lease answers 400 `bad_submission` with `field` `reason`

### Requirement: Indexed choices
The cutting choice SHALL search `files_uncut` and the first-read choice SHALL search `units_first_read` and the primary key of `files`; neither SHALL scan `units` or `files`. Reading a file's pages SHALL search `units_file`.

#### Scenario: The cutting and first-read choices use an index
- **WHEN** the plans of the cutting choice and of the first-read choice are explained on the migrated database
- **THEN** the cutting choice searches `files_uncut` and the first-read choice searches `units_first_read` and `files` by primary key
- **AND** the only scan in either plan is of `projects`
