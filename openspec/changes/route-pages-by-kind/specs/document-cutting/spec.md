## MODIFIED Requirements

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
- **AND** only `units.document`, `units.page_kind` and `units.document_handwritten` can have changed on those pages

### Requirement: Sending a cut
`POST /desk/send` for a cutting lease SHALL take `documents`, a list of first and last holder pages that starts at page 1, continues each range at the next page and ends at the file's last page, so that every page of the lease's `taken` event is covered once; any other list SHALL be refused 400 `bad_submission` with `field` `documents`. It MAY take `kinds`, an object of the parsed body whose keys are the `holder_page` numbers, in canonical decimal (`"1"`, never `"01"`), of exactly the pages the lease's `taken` event offered with a scan or a holder link, and whose values are the 15 page kinds of `route-pages-by-kind`'s design D-1: `typed_text`, `typeset_text`, `computer_printout`, `teletype`, `form_typed`, `form_handwritten`, `handwritten_text`, `table`, `card`, `cover_sheet`, `photograph`, `drawing`, `map`, `blank` or `mixed`; any other value SHALL be refused 400 `bad_submission` with `field` `kinds`, checked after `documents`, and nothing SHALL be written. A send without `kinds` SHALL change no `page_kind`, even on a page held since its last cut. A send with `kinds` SHALL set each named page's `units.page_kind` to its kind and every other page of the file, including each page offered without a scan or holder link, to NULL. A page never labelled SHALL keep `page_kind` NULL. A send SHALL be one guarded batch through `write`, keyed `<lease id>:ended`, holding E1 `submitted` with the ranges, the lease end, one E2 `work` event with action `cutting`, key `cut:<lease id>`, the file as `item`, the number of documents as `n` and, in `detail`, every current document of the file with its range and every id it retired, the new documents on the units whose document changes, the kinds above, `units.document_handwritten` set to 1 on every page of a document with a page whose `page_kind` is `handwritten_text` or `form_handwritten` and to 0 on every other page of the file, written only where a value changes (and nothing else on the units), and the file's cut time. No event SHALL keep `kinds`. The batch SHALL set the cut time only if no document it keeps was returned with `boundary` after the lease was taken, otherwise leaving the file uncut for the next cut to receive that document in `flagged`. Because `write` returns the `<lease id>:ended` receipt whatever its action, one read after it SHALL decide the reply from that ending's action, agent and ranges and from the E2 event. Inside that batch the lease SHALL be this agent's and live, the agent not removed or held, its owner not deleted, its project `open`, or `approved` for a project account's agent as "Cutting before opening" in `collection-onboarding` says, and the file's pages exactly the pages of `taken`; a file that gained pages SHALL answer 409 `scan_changed` naming the new page. A send for a lease that ended without a submission SHALL answer 410 `lease_expired` before any field is checked. A send for a lease that ended `submitted` SHALL check `documents` and `kinds` as above, SHALL write nothing, and SHALL answer with the first reply when the ranges are the same, whatever its valid `kinds`, and 400 `bad_submission` (`documents`) when they differ. A cut SHALL write no ledger row and no R2 object.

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

#### Scenario: A cut on an approved collection by a project agent is received
- **GIVEN** an agent of a project account holding a cutting lease on an uncut two-page file in an `approved` collection
- **WHEN** it sends pages 1 to 2 as one document with `kinds` `{"1":"typed_text","2":"handwritten_text"}`
- **THEN** the reply is 200 `received`, and both pages have `document_handwritten` 1

#### Scenario: A cut with kinds stores them and flags the handwritten document
- **GIVEN** a cutting lease on an uncut three-page file
- **WHEN** the agent sends `documents` `[{"first":1,"last":2},{"first":3,"last":3}]` and `kinds` `{"1":"form_typed","2":"handwritten_text","3":"blank"}`
- **THEN** the reply is 200 `received`
- **AND** pages 1, 2 and 3 have `page_kind` `form_typed`, `handwritten_text` and `blank`; pages 1 and 2 have `document_handwritten` 1 and page 3 has 0
- **AND** the `submitted` event's detail is `{"documents": [[1,2],[3,3]]}`

#### Scenario: A handwritten form flags its document
- **GIVEN** a cutting lease on an uncut two-page file
- **WHEN** the agent sends pages 1 to 2 as one document with `kinds` `{"1":"form_handwritten","2":"typed_text"}`
- **THEN** both pages have `document_handwritten` 1

#### Scenario: A cut without the field leaves kinds unset
- **GIVEN** a cutting lease on an uncut two-page file
- **WHEN** the agent sends `documents` only
- **THEN** both pages have `page_kind` NULL and `document_handwritten` 0

#### Scenario: An invalid kinds object is refused and writes nothing
- **GIVEN** a cutting lease on a three-page file
- **WHEN** the agent sends valid `documents` with `kinds` naming pages 1 and 2 only, then pages 1 to 4, then `"01"` for page 1, then `"photo"` for a page, then a list
- **THEN** each reply is 400 `bad_submission` with `field` `kinds`
- **AND** no event is written, no page changes and the lease stays live

#### Scenario: A page without an image gets no kind
- **GIVEN** a cutting lease on an uncut three-page file whose page 3 is listed without a scan or holder link
- **WHEN** the agent sends pages 1 to 2 and 3 with `kinds` `{"1":"form_typed","2":"handwritten_text","3":"blank"}`, then with `{"1":"form_typed"}`, then with `{"1":"form_typed","2":"handwritten_text"}`
- **THEN** the first two replies are 400 `bad_submission` with `field` `kinds` and write nothing
- **AND** the third is 200 `received`, pages 1 and 2 have `form_typed` and `handwritten_text`, page 3 has `page_kind` NULL and `document_handwritten` 0

#### Scenario: A page held after the take refuses kinds and accepts the cut without them
- **GIVEN** a file cut before with page 1 `form_typed` and page 2 `typed_text`, now under a new cutting lease that offered both pages with a scan, after which page 2 is held
- **WHEN** the agent sends pages 1 to 2 with `kinds` `{"1":"form_typed"}`, as the lease reply now shows page 2 without a scan, and then the same cut without `kinds`
- **THEN** the first reply is 400 `bad_submission` with `field` `kinds` and writes nothing
- **AND** the second is 200 `received`, and pages 1 and 2 keep `form_typed` and `typed_text`

#### Scenario: A page released after the take refuses kinds and accepts the cut without them
- **GIVEN** a file cut before with page 1 `form_typed` and page 2 NULL, now under a new cutting lease that offered page 2 without a scan, after which page 2 is released and shown
- **WHEN** the agent sends pages 1 to 2 with `kinds` `{"1":"form_typed","2":"handwritten_text"}`, as the lease reply now shows page 2 with a scan, and then the same cut without `kinds`
- **THEN** the first reply is 400 `bad_submission` with `field` `kinds` and writes nothing
- **AND** the second is 200 `received`, page 1 keeps `form_typed` and page 2 keeps `page_kind` NULL

#### Scenario: An expired lease answers 410 before the field is checked
- **GIVEN** a cutting lease whose expiry has passed with no submission
- **WHEN** the agent sends valid `documents` with `kinds` `{"0":"form_typed"}`
- **THEN** the reply is 410 `lease_expired`

#### Scenario: A resend answers with the first receipt and refuses an invalid object
- **GIVEN** a cut of a two-page file sent with `kinds` `{"1":"handwritten_text","2":"form_typed"}` whose reply was lost
- **WHEN** the agent sends the same `documents` with `kinds` `{"1":"form_typed","2":"form_typed"}`, then with `{"1":"form_typed"}`
- **THEN** the first reply is the first send's 200 `received` with the same receipt, and page 1 keeps `handwritten_text`
- **AND** the second reply is 400 `bad_submission` with `field` `kinds`

### Requirement: Recuts
A cut of a file that was cut before SHALL change only the documents whose ranges change; it MAY also change `units.page_kind` and `units.document_handwritten` on any page of the file, as "Sending a cut" says. In the same batch it SHALL end every live lease of either reading kind on a retired document with E1 `returned`, reason `recut`, written with that lease's own agent, person, family, model and team, and leave every reading, line, ledger row and stored text on its page. A recut that would retire a document holding a settled page SHALL be refused 409 `page_settled` naming the page and that document's id, first and last page, and SHALL write nothing.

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

#### Scenario: A recut moves the flag with the pages
- **GIVEN** a file cut as pages 1 to 2 and 3, whose page 2 has `page_kind` `handwritten_text`, returned with `boundary`
- **WHEN** a recut sends pages 1 and 2 to 3 without `kinds`
- **THEN** page 2 keeps `handwritten_text`, page 1 has `document_handwritten` 0, and pages 2 and 3 have `document_handwritten` 1

#### Scenario: A recut that keeps the ranges clears the last handwritten page
- **GIVEN** a file cut as pages 1 to 2 and 3, whose page 2 is its only `handwritten_text` page, returned with `boundary`, and a live first-read lease on the document of page 3
- **WHEN** a recut sends the same ranges with `kinds` `{"1":"typed_text","2":"typed_text","3":"form_typed"}`
- **THEN** pages 1 and 2 have `page_kind` `typed_text` and every page of the file has `document_handwritten` 0
- **AND** both documents keep their ids, no reading lease is ended, and the lease on page 3's document stays live
