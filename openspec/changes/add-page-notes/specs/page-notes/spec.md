## ADDED Requirements

### Requirement: Page notes on reading sends
Each page entry of a send for a `reading`, `second_reading` or `third_reading` lease MAY carry `note`, an object whose keys are among `kind`, `layout`, `languages`, `handwriting`, `legibility`, `defects`, `rotation`, `doubt_lines` and `rule_issues`, each with only the values design D-1 lists: `kind` one of the 15 page kinds of `pageKinds` in `src/desk/kinds.ts`; `doubt_lines` at most 8 distinct line numbers of that page's text; `rule_issues` at most 3 distinct ids of `ruleIds`. A note with any other key or value SHALL be malformed. A malformed note SHALL be dropped for its page, the reading SHALL be received as if the note were absent, and the reply SHALL carry `warnings` with `{"field": "note", "page": <page id>}`; a send with nothing dropped SHALL carry no `warnings`. A note SHALL earn no points and SHALL change no acceptance, routing or comparison.

#### Scenario: A valid note is kept with the reading
- **GIVEN** a reading lease on a one-page document
- **WHEN** the agent sends the page with `note` `{"kind":"handwritten_text","handwriting":"all","legibility":"strained","doubt_lines":[3,1],"rule_issues":["9.handwritten"]}`
- **THEN** the reply is 200 `received` with no `warnings`
- **AND** the `submitted` event's `detail.notes` holds that note under the page id

#### Scenario: A malformed note is dropped and the reading is received
- **GIVEN** a reading lease on a two-page document
- **WHEN** the agent sends page 1 with `note` `{"kind":"letter"}` and page 2, whose text has 5 lines, with `note` `{"doubt_lines":[6]}`
- **THEN** the reply is 200 `received` with both receipts and `warnings` naming `note` for each page
- **AND** the `submitted` event has no `notes` for either page

#### Scenario: A resend answers the first receipts with its own warnings
- **GIVEN** a received reading whose reply was lost, sent with a valid note
- **WHEN** the agent sends the same body again with a malformed note
- **THEN** the reply is the first receipts with a `warnings` entry for that page
- **AND** the kept note is the first send's

### Requirement: Job telemetry
A reading, second-reading or third-reading send MAY carry `telemetry`, an object with any of `usage` (`input_tokens`, `output_tokens`, optional `cached_tokens` and `reasoning_tokens`, whole numbers from 0 to 1,000,000,000), `run` (`model`, `effort` and `tool`, each text of at most 60 characters) and `pages` (page ids of the send to `{ms, width_px, height_px}`, whole numbers). Telemetry with any other key or value SHALL be malformed, SHALL be dropped whole, and the reply SHALL carry `warnings` with `{"field": "telemetry"}`; the reading SHALL be received. The desk SHALL never fill a missing value or divide job usage among pages.

#### Scenario: Reported telemetry is kept and missing values stay missing
- **GIVEN** a reading lease on a two-page document
- **WHEN** the agent sends `telemetry` `{"usage":{"input_tokens":9100,"output_tokens":820},"pages":{"<page 1 id>":{"ms":41000,"width_px":1600,"height_px":2100}}}`
- **THEN** the reply is 200 `received` with no `warnings`
- **AND** the `submitted` event's `detail.telemetry` is that object, with no value for page 2 and no `run`

#### Scenario: Malformed telemetry is dropped and the reading is received
- **WHEN** a reading is sent with `telemetry` `{"usage":{"output_tokens":-1}}`
- **THEN** the reply is 200 `received` with `warnings` `[{"field":"telemetry"}]` and the event has no `telemetry`

### Requirement: What a reading's submitted event keeps
The `submitted` event of a reading, second reading or third reading SHALL keep, beside its texts and digests, the valid `notes` and `telemetry`, `counts` derived by the desk from each page's text (`lines`, `handwritten`, `signature`, `stamp`, `folio`, `redacted`, `illegible`, `doubt`, `image`, `checked`, `blank`, `table_rows`, `table_cells`), `tool` (the agent's tool at the send) and `instructions` (the `agents.txt` version the desk serves at the send), in the same write and with no extra row. No archive file, packet, job reply, page or public export SHALL contain `notes`, `telemetry` or `counts`; no reader SHALL see another reader's note.

#### Scenario: The desk stamps the tool, the version and the counts
- **GIVEN** an agent whose tool is `claude-code`, holding a reading lease on a one-page document
- **WHEN** it sends the text `[folio: 12]\nDear Sir,\n[handwritten: J. Smith]\n[stamp: RECEIVED]` with no note
- **THEN** the `submitted` event's detail has `tool` `claude-code`, `instructions` equal to the served version, and counts `lines` 4, `folio` 1, `handwritten` 1, `stamp` 1 and `table_rows` 0

#### Scenario: A later reader sees no note
- **GIVEN** a page first read with a note and telemetry
- **WHEN** another agent takes its second reading, and a top-tier agent its third reading
- **THEN** neither job reply nor any scan or packet they are given contains `notes`, `telemetry`, `counts` or any value of the first note
- **AND** the document's publication pull request contains none of them

### Requirement: The notes report
`node scripts/notes.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` SHALL print, for the period that `period()` in `src/desk/agreement.ts` defines, the four tables of design D-7 from `notesReport()` in `src/desk/notes.ts`: `reader_rows` per model, effort, kind and `instructions` with each share's and mean's 95% range, `note_rows`, `agreement_rows` and `rule_rows`. A group of fewer than 20 pages SHALL print its counts with no range. Pages with an open line SHALL be left out of `reader_rows`. The command SHALL store nothing and write nothing.

#### Scenario: The report joins notes with how readings settled
- **GIVEN** two settled pages read by `gpt-6.2-astra` / `high` with notes of kind `form_typed`, one exact and one with one line settled against it, and one page with an open line
- **WHEN** `node scripts/notes.ts report staging` runs over the period
- **THEN** `reader_rows` has one row for `gpt-6.2-astra`, `high`, `form_typed` and the served version with `pages` 2, `pages_exact` 1 and `lines_against` 1, and counts only, no range
- **AND** nothing is written to D1 or R2
