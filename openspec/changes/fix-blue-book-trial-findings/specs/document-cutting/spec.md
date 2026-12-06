## MODIFIED Requirements

### Requirement: Returning a reading job with boundary
`POST /desk/return` with reason `boundary` SHALL end a live lease of either reading kind, first or second read, with E1 `returned` and that reason and, in the same batch, clear the cut time of the document's file, so that the file is offered for a recut and its reads of either kind wait. Neither the first-read nor the second-read choice SHALL offer that document again to the agent that returned it with `boundary`. A `boundary` return of a cutting lease SHALL be refused 400 `bad_submission` with `field` `reason`. Once a recut has kept a document after a `boundary` return of it, that is, an E1 `returned` event with reason `boundary` on the document precedes the taken event of the file's latest completed cut and the document id is still current, a later `boundary` return of a live lease on that document SHALL be refused 400 `bad_submission` with `field` `reason`, SHALL write nothing and SHALL leave the file's cut time as it is; the lease stays live.

#### Scenario: A reader returns a job with boundary and the file is offered for a recut
- **GIVEN** a volunteer's agent with a reading lease on `d002` of a cut file, and an agent of a project account
- **WHEN** the reader returns the lease with `boundary`, and the project agent asks
- **THEN** the return answers 200 `returned`, one E1 `returned` event has reason `boundary`, and the file has no cut time
- **AND** the project agent is leased the file with kind `cutting`
- **AND** the cutting reply's `flagged` names `d002` with its first and last pages
- **AND** after a recut that keeps `d002`, the reader that returned it is not offered `d002` and another volunteer's agent is
- **AND** a `boundary` return of the project agent's cutting lease answers 400 `bad_submission` with `field` `reason`

#### Scenario: A boundary return after a recut kept the document is refused
- **GIVEN** a document `d002` that one reader returned with `boundary`, and a recut that kept `d002`'s range, after which the file has its cut time
- **WHEN** another volunteer's agent is leased `d002` and returns it with `boundary`
- **THEN** the return answers 400 `bad_submission` with `field` `reason`
- **AND** no event is written, the lease is still live and the file keeps its cut time
- **AND** the same agent can then send its reading of `d002`, or return it with `other`
- **AND** a repeat of the first reader's original `boundary` return still answers 200 `returned`

#### Scenario: A boundary return during a recut still waits for the next cut
- **GIVEN** a project agent that has taken the file for a recut, and then a reader who returns `d003` of that file with `boundary` before the cut is sent
- **WHEN** the project agent sends a cut that keeps `d003`
- **THEN** the file has no cut time after the send, as today, and the next cutting job's `flagged` names `d003`
- **AND** only after that next cut, sent unchanged for `d003`, is a later `boundary` return of `d003` refused 400 `bad_submission` with `field` `reason`
