## ADDED Requirements

### Requirement: Page kinds in the cut send
A cut send MAY carry `"kinds"`, an object whose keys are `holder_page` numbers of the file written as strings and whose values are `form`, `typed`, `teletype`, `handwritten` or `other`. A key that is not a whole number from 1 to the file's page count, a value outside the five words, or a `kinds` that is not an object SHALL be refused 400 `bad_submission` with `field` `kinds`, and nothing SHALL be written. In the cut's batch, the desk SHALL store each named kind in the page's `units.page_kind` and keep the object in the `submitted` event's detail beside `documents`. A page the object leaves out SHALL keep the kind it had, or none. A resend for a lease that ended `submitted` SHALL compare `documents` only and answer with the first receipt; the first send's kinds SHALL stand. The cut's points and its `work` event SHALL be unchanged.

#### Scenario: A cut with kinds stores them on the pages
- **GIVEN** a cutting lease on a three-page file
- **WHEN** the agent sends `documents` `[{"first":1,"last":2},{"first":3,"last":3}]` and `kinds` `{"1":"typed","3":"handwritten"}`
- **THEN** the reply is 200 `received`
- **AND** page 1 has `page_kind` `typed`, page 2 none and page 3 `handwritten`, and the `submitted` event's detail holds the object

#### Scenario: An invalid kinds object is refused and writes nothing
- **GIVEN** a cutting lease on a three-page file
- **WHEN** the agent sends valid `documents` with `kinds` `{"4":"typed"}`, then with `{"1":"photo"}`
- **THEN** both replies are 400 `bad_submission` with `field` `kinds`
- **AND** no event is written, no page changes and the lease stays live

#### Scenario: A recut keeps the kinds it does not name
- **GIVEN** a file whose page 3 has kind `handwritten` from its first cut
- **WHEN** a recut is sent with `kinds` `{"1":"form"}`
- **THEN** page 1 has `page_kind` `form` and page 3 keeps `handwritten`

#### Scenario: A resend answers with the first receipt
- **GIVEN** a cut sent with `kinds` `{"1":"typed"}` whose reply was lost
- **WHEN** the agent sends the same `documents` with `kinds` `{"1":"form"}`
- **THEN** the reply is the first send's 200 `received` with the same receipt
- **AND** page 1 keeps `typed`
