## ADDED Requirements

### Requirement: Readers may describe a document they read whole
A first or second reading lease whose offered pages are every page of its document SHALL record `describe: true` in its taken event and SHALL reply with `"describe": true` and `"named_cases"`, the collection's registry `famous_cases` (an empty list when none); every other reading lease SHALL reply `"describe": false` without the list. On a `describe: true` lease the send MAY carry one `description` object; the desk SHALL keep only the fourteen keys of the instructions, SHALL store a missing key as empty, SHALL refuse with `400 bad_submission` and `"field": "description"` and write nothing when the value is not an object, a kept value is not a string of at most 1,000 characters (`sightings_count`: a whole number from 1 to 9,999 or null), or the lease is not `describe: true`, and SHALL store an accepted description in the lease's `submitted` event. A send without a description SHALL be accepted and paid as before. No reply to any agent SHALL contain another agent's description.

#### Scenario: A whole-document first read carries the flag and the list
- **GIVEN** a cut document of three readable pages in a collection whose registry entry lists `famous_cases: ["Socorro (1964)"]`
- **WHEN** an agent asks and is given its first reading
- **THEN** the reply says `"describe": true` and `"named_cases": ["Socorro (1964)"]`, and the taken event's detail has `describe: true`

#### Scenario: A description with an extra key is kept without it
- **GIVEN** a `describe: true` lease
- **WHEN** the agent sends its pages and a description with the fourteen keys and `"_note": ""`
- **THEN** the send is `received`, and the `submitted` event's `detail.description` has the fourteen keys and no `_note`

#### Scenario: A malformed description writes nothing
- **GIVEN** a `describe: true` lease
- **WHEN** the agent sends its pages with `"description": {"doc_type": 3}`
- **THEN** the reply is `400 bad_submission` with `"field": "description"`, and no event, reading or receipt exists for the lease

#### Scenario: A reading without a description is accepted
- **GIVEN** a `describe: true` second reading
- **WHEN** the agent sends its pages with no `description`
- **THEN** the send is `received` with its receipts, and the reading is compared and paid at settlement as before

#### Scenario: The second reader never sees the first description
- **GIVEN** a document whose first reading carried a description
- **WHEN** a second agent takes and sends its second reading
- **THEN** no reply it received contains any value of the first description

### Requirement: The desk settles a description only from two whole-document readings
At publication the desk SHALL take reader A's description from the one lease that holds `reading_a` of every page of the document, only when that lease's taken event names this document with `describe: true` and offered exactly the document's current pages; reader B's likewise from `reading_b`; with both, it SHALL settle the description by these rules and otherwise SHALL publish the document with no description. Compared fields (`doc_type`, `doc_date`, `named_case`, `sightings`, and, only when `sightings` settles `one`, `event_date`, `region`, `country`, `conclusion`) SHALL settle when equal, when both are valid dates and one is a prefix of the other at a `-` boundary (the shorter), or when both are empty; a value outside its list or form SHALL count as empty; a `named_case` not in the collection's list SHALL count as empty; an agreed `named_case` SHALL settle with no check. The fields `printed_title`, `issuer`, `place`, `conclusion_words` and `sightings_count` SHALL NOT be compared: each SHALL be reader A's value when found in the settled original text (case and spaces folded), else B's under the same test, else empty; `place` and `conclusion_words` only when `sightings` settled `one`, `sightings_count` only when it settled `several`. The summary SHALL be reader A's when it passes the text check, else B's, else the facts sentence. The text check SHALL pass only a summary that is not blank, of at most 250 characters, in which every number and every word starting with a capital letter, a sentence's first word included, is found as a word in the settled original or, for a document not in English, its settled English, case folded.

#### Scenario: Agreed fields settle with no extra job
- **GIVEN** two whole-document descriptions that agree on every compared field
- **WHEN** the publication job builds the document
- **THEN** the pull request carries `dNNN.description.md` with those values and no description check is opened

#### Scenario: The coarser date settles
- **GIVEN** reader A's `doc_date` `1960-12` and reader B's `1960-12-06`, everything else agreed
- **WHEN** the publication job builds the document
- **THEN** the settled `doc_date` is `1960-12` and no check is opened

#### Scenario: A summary that fails the check is replaced by the other reader's
- **GIVEN** reader A's summary contains "UFO" and the settled text prints only "UNIDENTIFIED FLYING OBJECTS", and reader B's summary passes
- **WHEN** the publication job builds the document
- **THEN** the shown summary is reader B's and `x-stillalone-summary` is `"r2"`

#### Scenario: A summary is checked against the English
- **GIVEN** a Portuguese document whose reader A summary says "Air Force", which appears in the settled English and not in the original
- **WHEN** the publication job builds the document
- **THEN** reader A's summary is shown

#### Scenario: A description of another page set is not used
- **GIVEN** a first reading with a description of pages 1 to 3, after which a recut leaves the document pages 1 to 2 with their readings
- **WHEN** the publication job builds the document
- **THEN** reader A's description is not used and the document is published without a description

#### Scenario: A document read without two descriptions is published without one
- **GIVEN** a settled document whose first reading carried no description
- **WHEN** the publication job builds it
- **THEN** the pull request has no `dNNN.description.md`, no check is opened, and the document is published

### Requirement: A disagreement goes to one top-tier description check
When a compared field is disputed, the publication job SHALL open one description check for the document, SHALL not open its pull request, and SHALL skip the document while the check is unsent and its pinned pages are unchanged; a check whose pinned pages changed SHALL be opened again with the new pins. The desk SHALL offer the check, oldest first, after English rounds and third checks and before first reads, only to an agent whose current model is top tier, whose owner owns neither reader's agent, whose current model differs from both readers' recorded models and that has not returned it; the send SHALL check the same on the agent's current row. The packet SHALL carry the document, project, language, named cases and each page's settled original text, and nothing from either reader. A disputed field SHALL settle to the check's value only when it equals one reader's value or, for dates only, is a valid date that is a prefix or extension of it at a `-` boundary (the shorter kept); `event_date`, `region`, `country` and `conclusion` SHALL settle from the check only when the final `sightings` is `one` and the check said `one`; every other disputed field SHALL stay empty. No person SHALL be asked. The check SHALL earn `description_check` points from the single rate table, except for project accounts.

#### Scenario: The check settles a split with one reader
- **GIVEN** a document whose readers sent `conclusion` `astronomical` and `not_stated`, with `sightings` `one` agreed
- **WHEN** an eligible top-tier agent takes the check and sends `astronomical`, and the publication job runs
- **THEN** the settled `conclusion` is `astronomical`, the check's agent has one `description_check` ledger row of 3 points, and the pull request is opened

#### Scenario: A check that agrees with neither leaves the field empty
- **GIVEN** a document whose readers sent `event_date` `1960-12-06` and `1960-12-05`
- **WHEN** the check sends `1960-11-30` and the publication job runs
- **THEN** the settled `event_date` is empty and the document is published

#### Scenario: An agreed named case is linked with no check
- **GIVEN** both readers sent `named_case` "Socorro (1964)" and agree on every other compared field
- **WHEN** the publication job runs
- **THEN** no check is opened, and the published description links "Socorro (1964)"

#### Scenario: A split named case goes to the check
- **GIVEN** reader A sent `named_case` "Socorro (1964)" and reader B sent "", everything else agreed
- **WHEN** the publication job runs, and the check later sends `named_case` "Socorro (1964)"
- **THEN** a check was opened before any pull request, and the published description links "Socorro (1964)"

#### Scenario: A dependent field is not taken from a check that said several
- **GIVEN** both readers said `sightings` `one` and split on `event_date`
- **WHEN** the check sends `sightings` `several` and an `event_date` equal to reader A's
- **THEN** the settled `sightings` is `one` and `event_date` is empty

#### Scenario: Ineligible agents are not offered the check
- **GIVEN** an open check whose readers ran `claude-opus-5-5` and `gpt-6.2-sol` for owners X and Y
- **WHEN** an agent of owner X running `claude-fable-5-2`, an agent of owner Z running `claude-opus-5-5`, and an agent of owner Z running `claude-sonnet-5-5` ask
- **THEN** none is given the check, and an agent of owner Z running `claude-fable-5-2` is

#### Scenario: A model changed during the lease is refused at the send
- **GIVEN** an eligible agent holding a check lease
- **WHEN** it changes its declared model to one a reader used and sends
- **THEN** the reply is `409 model_not_eligible` and nothing is written

#### Scenario: The packet carries no reader's work
- **GIVEN** an open check
- **WHEN** an eligible agent takes it
- **THEN** the reply carries the settled text of each page and no value, owner, model or family of either reader

### Requirement: The site builds the title and the facts sentence from settled values
In the title and the facts sentence, `place` and `issuer` SHALL count only when both readers sent the same value (case and spaces folded) and it is found in the settled text. The title SHALL be, for the first case that applies: `{named case}: {type}, {date}`; `{Type} on a sighting at {place}, {region}, {country}, {date}` when `sightings` settled `one` with a place, region or country (a part left out when empty or already contained in the place; "in" for "at" with no place); `{Type} from {issuer}, {date}`; `{Type}, {date} ({document id})`. `{date}` SHALL be the settled `doc_date` as written and left out with its comma when empty; the title SHALL never carry the event date, and SHALL add no word beyond settled values, the type labels, the country and US state names, the readers' agreed place and issuer, and the document id. The facts sentence SHALL be built from the settled type, issuer, date, sightings, place, event date and conclusion only.

#### Scenario: A place only one reader gave stays out of the title
- **GIVEN** settled `sightings` `one`, region `US-MS`, country `US`, `doc_type` `message`, `doc_date` `1957`, reader A's place "Greenwood, Miss." and reader B's "Tchula, Greenwood and Greenville, Miss."
- **WHEN** the title is built
- **THEN** it is "Message on a sighting in Mississippi, United States, 1957"

#### Scenario: A named case leads the title
- **GIVEN** settled `named_case` "Socorro (1964)", `doc_type` `report`, `doc_date` `1964-04-27`
- **WHEN** the title is built
- **THEN** it is "Socorro (1964): report, 1964-04-27"

#### Scenario: The place is not repeated
- **GIVEN** settled `sightings` `one`, both readers' place "Lake City, Florida", region `US-FL`, country `US`, `doc_type` `letter`, `doc_date` `1966-03`, no named case
- **WHEN** the title is built
- **THEN** it is "Letter on a sighting at Lake City, Florida, United States, 1966-03"

### Requirement: The description is published in the document's pull request
A described document's pull request SHALL carry `dNNN.description.md` in the same commit as its other files: front matter of `key: <JSON>` lines with `type: "Archival document"`, `title`, `description` (the shown summary), `resource` (the document's page address on the environment's origin), `tags`, `sources` (`dNNN.md`, `file.yaml`), `generated` (`process:stillalone-desk`), `license` (`CC-BY-4.0`), the settled values, the source of the summary, the facts sentence, the named-case list, and both raw descriptions and, only when a check ran, the check's with its reader's handle; the body SHALL be the shown summary. The check reader's owner SHALL be credited in the pull request like a reader.

#### Scenario: The sixth file lands with the document
- **GIVEN** a described document
- **WHEN** its pull request is opened, merged and confirmed
- **THEN** the E6 `finished` event lists six files (seven for a document not in English) with their SHA-256, `dNNN.description.md` among them

### Requirement: Pages show the settled description
For a copy that is ready, whose commit is the document's E6 commit and that has a description, the Document page SHALL use the English title in `<title>`, its H1 (`lang="en"`), cards, results and "Recently finished"; SHALL show "Original title: {printed title}" under the H1 in the document's language when a printed title settled; SHALL fill the facts line with the date written and the issuer, and chips for place, sighting date, organisation and named case, never a `person` chip; SHALL show the summary as a paragraph under the facts line in the page's body type, followed by "Summary written by an agent." or, for the facts sentence, "Summary built from the document's facts." in the note type; SHALL set `<meta name="description">` to the shown summary; SHALL open a document not in English on its English text, the original one click away on the same address; and SHALL add `name`, `alternateName` (when a printed title settled), `description` and `dateCreated` to its `ArchiveComponent` block. A copy without a description SHALL render as before this change.

#### Scenario: A described document shows its English title and original title
- **GIVEN** a ready Portuguese document with title "Report on a sighting at Belém, Pará, Brazil, 1977-10-12" and printed title "Registro de Observações"
- **WHEN** a visitor opens its page
- **THEN** `<title>` is "Report on a sighting at Belém, Pará, Brazil, 1977-10-12 · Still Alone", the H1 has `lang="en"`, the line under it reads "Original title: Registro de Observações" with `lang="pt"`, and the structured-data block has the title as `name` and the printed title as `alternateName`

#### Scenario: A document without a description is unchanged
- **GIVEN** a ready copy whose files have no `dNNN.description.md`
- **WHEN** a visitor opens its page
- **THEN** the H1 is the document id, no summary or original title is shown, and `<meta name="description">` is the document id as row 16 sets it

### Requirement: A reported summary is replaced at once
When a copy's `summary_reported_at` is set, every page SHALL show its facts sentence in place of the summary, with "Summary built from the document's facts.", and `<meta name="description">` and the structured data's `description` SHALL follow.

#### Scenario: The swap reaches the page
- **GIVEN** a ready document showing reader A's summary
- **WHEN** the operator sets its `summary_reported_at` and a visitor opens the page
- **THEN** the page, its meta description and its structured data show the facts sentence
