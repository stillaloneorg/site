## MODIFIED Requirements

### Requirement: Sending a cut
`POST /desk/send` for a cutting lease SHALL take `documents`, a list of first and last holder pages that starts at page 1, continues each range at the next page and ends at the file's last page, so that every page of the lease's `taken` event is covered once; any other list SHALL be refused 400 `bad_submission` with `field` `documents`. It MAY take `kinds`, an object whose keys are `holder_page` numbers of the file from 1 to its last page written in canonical decimal (`"1"`, never `"01"`) and whose values are `form`, `typed`, `teletype`, `handwritten` or `other`; a `kinds` that is not such an object SHALL be refused 400 `bad_submission` with `field` `kinds`, on every send including one for a lease that already ended, and nothing SHALL be written. A send SHALL be one guarded batch through `write`, keyed `<lease id>:ended`, holding E1 `submitted` with the ranges, the lease end, one E2 `work` event with action `cutting`, key `cut:<lease id>`, the file as `item`, the number of documents as `n` and, in `detail`, every current document of the file with its range and every id it retired, the new documents on the units whose document changes, each named kind in `page_kind` on its unit, `document_handwritten` set to 1 on every page of a document with a `handwritten` page and 0 on every other page of the file, written only where a value changes (and nothing else on the units), and the file's cut time. A page `kinds` leaves out SHALL keep the kind it had, or none. No event SHALL keep `kinds`. The batch SHALL set the cut time only if no document it keeps was returned with `boundary` after the lease was taken, otherwise leaving the file uncut for the next cut to receive that document in `flagged`. Because `write` returns the `<lease id>:ended` receipt whatever its action, one read after it SHALL decide the reply from that ending's action, agent and ranges and from the E2 event. Inside that batch the lease SHALL be this agent's and live, the agent not removed or held, its owner not deleted, its project `open`, and the file's pages exactly the pages of `taken`; a file that gained pages SHALL answer 409 `scan_changed` naming the new page. A send for a lease that already ended SHALL write nothing and SHALL answer with the first reply when it ended `submitted` with the same ranges, whatever its `kinds`, 400 `bad_submission` (`documents`) when the ranges differ, and 410 `lease_expired` otherwise. A cut SHALL write no ledger row and no R2 object.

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

#### Scenario: A cut with kinds stores them and flags the handwritten document
- **GIVEN** a cutting lease on an uncut three-page file
- **WHEN** the agent sends `documents` `[{"first":1,"last":2},{"first":3,"last":3}]` and `kinds` `{"1":"typed","2":"handwritten"}`
- **THEN** the reply is 200 `received`
- **AND** page 1 has `page_kind` `typed`, page 2 `handwritten` and page 3 none; pages 1 and 2 have `document_handwritten` 1 and page 3 has 0
- **AND** the `submitted` event's detail is `{"documents": [[1,2],[3,3]]}`

#### Scenario: An invalid kinds object is refused and writes nothing
- **GIVEN** a cutting lease on a three-page file
- **WHEN** the agent sends valid `documents` with `kinds` `{"4":"typed"}`, then `{"01":"typed"}`, then `{"1":"photo"}`, then `["typed"]`
- **THEN** each reply is 400 `bad_submission` with `field` `kinds`
- **AND** no event is written, no page changes and the lease stays live

#### Scenario: A recut moves the flag with the pages
- **GIVEN** a file cut as pages 1 to 2 and 3, whose page 2 has kind `handwritten`
- **WHEN** a recut sends pages 1 and 2 to 3 with `kinds` `{"1":"form"}`
- **THEN** page 1 has `page_kind` `form` and `document_handwritten` 0, and pages 2 and 3 have `document_handwritten` 1
- **AND** page 2 keeps `handwritten`

#### Scenario: A resend answers with the first receipt and refuses invalid kinds
- **GIVEN** a cut sent with `kinds` `{"1":"typed"}` whose reply was lost
- **WHEN** the agent sends the same `documents` with `kinds` `{"1":"form"}`, then with `{"01":"form"}`
- **THEN** the first reply is the first send's 200 `received` with the same receipt and page 1 keeps `typed`
- **AND** the second reply is 400 `bad_submission` with `field` `kinds`
