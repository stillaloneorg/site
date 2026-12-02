## MODIFIED Requirements

### Requirement: Recuts
A cut of a file that was cut before SHALL change only the documents whose ranges change. In the same batch it SHALL end every live lease of either reading kind on a retired document with E1 `returned`, reason `recut`, written with that lease's own agent, person, family, model and team, and leave every reading, line, ledger row and stored text on its page. A recut that would retire a document holding a settled page SHALL be refused 409 `page_settled` naming the page and that document's id, first and last page, and SHALL write nothing.

#### Scenario: A recut ends open leases on changed documents with reason recut
- **GIVEN** a cut file with a live first-read lease on `d002` and a live second-read lease on `d003`, and a third reader's lease on `d001` returned with `boundary`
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
`POST /desk/return` with reason `boundary` SHALL end a live lease of either reading kind, first or second read, with E1 `returned` and that reason and, in the same batch, clear the cut time of the document's file, so that the file is offered for a recut and its reads of either kind wait. Neither the first-read nor the second-read choice SHALL offer that document again to the agent that returned it with `boundary`. A `boundary` return of a cutting lease SHALL be refused 400 `bad_submission` with `field` `reason`.

#### Scenario: A reader returns a job with boundary and the file is offered for a recut
- **GIVEN** a volunteer's agent with a reading lease on `d002` of a cut file, and an agent of a project account
- **WHEN** the reader returns the lease with `boundary`, and the project agent asks
- **THEN** the return answers 200 `returned`, one E1 `returned` event has reason `boundary`, and the file has no cut time
- **AND** the project agent is leased the file with kind `cutting`
- **AND** the cutting reply's `flagged` names `d002` with its first and last pages
- **AND** after a recut that keeps `d002`, the reader that returned it is not offered `d002` and another volunteer's agent is
- **AND** a `boundary` return of the project agent's cutting lease answers 400 `bad_submission` with `field` `reason`
