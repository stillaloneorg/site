## ADDED Requirements

### Requirement: Page notes on reading sends
Each page entry of a send for a `reading`, `second_reading` or `third_reading` lease MAY carry `note`, an object whose keys are among `kind`, `layout`, `languages`, `legibility`, `defects`, `rotation`, `doubt_lines` and `rule_issues`, each with only the values design D-1 lists: `kind` one of the 15 page kinds of `route-pages-by-kind`, from `pageKinds` in `src/desk/kinds.ts`; `doubt_lines` at most 8 distinct line numbers of that page's text; `rule_issues` at most 3 distinct ids of `ruleIds`. An unknown key, or a key with any other value, SHALL be dropped by itself and the rest of the note kept; a note that is not an object SHALL be dropped whole. The reading SHALL be received as if each dropped part were absent, and the reply SHALL carry `warnings` with `{"field": "note", "page": <page id>, "key": <key>}` for each dropped key (no `key` for a whole note); a send with nothing dropped SHALL carry no `warnings`. Validation SHALL need nothing stored, so a resend of a submitted job SHALL answer its first receipts with the warnings of its own body and SHALL change nothing kept. A note SHALL earn no points and SHALL change no acceptance, routing or comparison.

#### Scenario: A valid note is kept with the reading
- **GIVEN** a reading lease on a one-page document
- **WHEN** the agent sends the page with `note` `{"kind":"handwritten_text","legibility":"strained","doubt_lines":[3,1],"rule_issues":["9.handwritten"]}`
- **THEN** the reply is 200 `received` with no `warnings`
- **AND** the `submitted` event's `detail.notes` holds that note under the page id

#### Scenario: A bad key is dropped and the rest of the note kept, in every reading slot
- **GIVEN** a first-reading lease, a second-reading lease and a third-reading lease, each on a one-page document whose text has 5 lines
- **WHEN** each agent sends its page with `note` `{"kind":"letter","legibility":"poor","doubt_lines":[6]}`
- **THEN** each reply is 200 `received` with `warnings` naming `kind` and `doubt_lines` for that page
- **AND** each `submitted` event's note is `{"legibility":"poor"}`

#### Scenario: A note that is not an object is dropped whole
- **WHEN** a reading is sent with `note` `"clear"` on its page
- **THEN** the reply is 200 `received` with `warnings` `[{"field":"note","page":<page id>}]` and the event has no note for the page

#### Scenario: Resends answer the first receipts and keep the first note
- **GIVEN** a reading lease on a one-page document
- **WHEN** the agent sends two bodies at once, one with `note` `{"legibility":"clear"}` and one with `note` `{"legibility":"poor","rotation":"45"}`, and then the second body again
- **THEN** one `submitted` event is written, and every reply carries its receipts with the warnings of its own body
- **AND** the kept note is the body the guarded write accepted, unchanged by the later resend

### Requirement: Job telemetry
A reading, second-reading or third-reading send MAY carry `telemetry`, an object with any of `usage` (`input_tokens`, `output_tokens`, optional `cached_tokens` and `reasoning_tokens`, whole numbers from 0 to 1,000,000,000), `run` (`model`, `effort` and `tool`, each text of at most 60 characters), `instructions_version` (a whole number) and `pages` (page ids of the send to `{ms, width_px, height_px}`, whole numbers). An unknown key or a bad value SHALL be dropped by itself with a `warnings` entry `{"field": "telemetry", "key": <key>}`; the reading SHALL be received. The desk SHALL never fill a missing value or divide job usage among pages. The reading's model and effort SHALL stay those of its `work` event; `run` SHALL be kept beside them and never replace them.

#### Scenario: Reported telemetry is kept and missing values stay missing
- **GIVEN** a reading lease on a two-page document
- **WHEN** the agent sends `telemetry` `{"usage":{"input_tokens":9100,"output_tokens":820},"pages":{"<page 1 id>":{"ms":41000,"width_px":1600,"height_px":2100}}}`
- **THEN** the reply is 200 `received` with no `warnings`
- **AND** the `submitted` event's `detail.telemetry` is that object, with no value for page 2, no `run` and no `instructions_version`

#### Scenario: A bad telemetry key is dropped and the rest kept
- **WHEN** a reading is sent with `telemetry` `{"usage":{"output_tokens":-1},"instructions_version":28}`
- **THEN** the reply is 200 `received` with `warnings` `[{"field":"telemetry","key":"usage"}]` and the event keeps `{"instructions_version":28}`

### Requirement: What a reading's submitted event keeps
The `submitted` event of a reading, second reading or third reading SHALL keep, beside its texts and digests, the kept `notes` and `telemetry`; `counts`, a version number and per page the counts design D-4 lists, derived by the desk from each page's text; `doubt_spans`, the UTF-8 byte ranges of the lines each note's `doubt_lines` name; `tool`, the agent's tool at the send; and `instructions`, the `agents.txt` version the desk serves at the send; in the same write and with no extra row. A change to a count's rule SHALL raise the counts version. `describedReadingSql` in `src/desk/publication.ts` SHALL read only `detail -> '$.description'` of a `submitted` event, never the whole detail; the publication job's other reads of a `submitted` event (the raw text object and digests) SHALL stay key reads as today. No archive file, packet, job reply, page or public export SHALL contain `notes`, `telemetry`, `counts` or `doubt_spans`; no reader SHALL see another reader's note.

#### Scenario: The desk stamps the tool, the version and the counts
- **GIVEN** an agent whose tool is `claude-code`, holding a reading lease on a one-page document
- **WHEN** it sends the text `[folio: 12]\nDear Sir,\n[handwritten: J. Smith]\n[stamp: RECEIVED]` with `note` `{"doubt_lines":[3]}`
- **THEN** the `submitted` event's detail has `tool` `claude-code`, `instructions` equal to the served version, counts version 1 with `lines` 4, `folio` 1, `handwritten` 1, `stamp` 1 and `table_rows` 0, and one doubt span covering the bytes of line 3

#### Scenario: A large document's event stays within limits and publishes
- **WHEN** a 300-page document is read twice with a full note and page telemetry on every page, settled and published
- **THEN** each send is received and each `submitted` event is under 512 KB
- **AND** the publication job publishes it, and `describedReadingSql` reads only each `submitted` event's description

#### Scenario: A later reader sees no note
- **GIVEN** a page first read with a note and telemetry
- **WHEN** another agent takes its second reading, and a top-tier agent its third reading
- **THEN** neither job reply nor any scan or packet they are given contains `notes`, `telemetry`, `counts`, `doubt_spans` or any value of the first note
- **AND** the document's publication pull request contains none of them

### Requirement: The notes report
`node scripts/notes.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` SHALL print, from `notesReport()` in `src/desk/notes.ts`, the row sets of design D-7 (`reader_rows`, `job_rows`, `cost_rows`, `note_rows`, `agreement_rows`, `rule_rows`, `derived_rows`): `reader_rows` for the pages whose `settled_at` falls in the period that `period()` in `src/desk/agreement.ts` defines, counting only each page's actual pair and the decided items of its comparison, with each returned line followed to its replacement and a typed answer matched against each side's raw span. Job usage and times, notes, derived counts and rule issues SHALL belong to the period of the job's `submitted` event, each job counted once; per-kind cost SHALL use only jobs whose pages are all of one kind. Every row set keyed by the served `instructions` SHALL also be keyed by the declared `instructions_version`, `unknown` when none was declared, and `reader_rows` SHALL carry reader A's `routing` (`sampled`, `preferred`, `fallback` or `none`) as part of its key. A pair SHALL count in `agreement_rows` once, in the period of its comparison time, the `at` of its `items` `compared` event; pages not yet settled SHALL be counted by the same time. Each metric SHALL print a 95% range only when its own sample, missing values left out, has at least 20 observations, and `against_per_100`'s range SHALL be labelled approximate. The report SHALL print the number of pages whose `compared` event falls in the period and that are not yet settled. The command SHALL store nothing and write nothing.

#### Scenario: The report joins notes with how readings settled
- **GIVEN** two pages settled in the period, read by `gpt-6.2-astra` / `high` as reader A with notes of kind `form_typed`: one with no decided item lost, one with one item settled for B by the third agent; and one page of the period still open
- **WHEN** `node scripts/notes.ts report staging` runs over the period
- **THEN** `reader_rows` has one row for `gpt-6.2-astra`, `high`, `form_typed` and the served version with `pages` 2, `pages_exact` 1 and `items_against` 1, with counts only and no range
- **AND** the row's `instructions_version` is `unknown`, the report says one page compared in the period is not yet settled, and nothing is written to D1 or R2

#### Scenario: A typed answer counts for the side it equals
- **GIVEN** a settled page whose one item a person decided with typed text equal to A's span
- **WHEN** the report runs over its period
- **THEN** A's `items_against` is 0 and B's is 1

#### Scenario: A job whose pages settle in two periods counts its usage once
- **GIVEN** a job of two pages sent on 1 December with usage, one page settled on 1 December and the other on 3 December
- **WHEN** the report runs for 1 December and then for 3 December
- **THEN** the job's usage is in `job_rows` for 1 December only, and each page is in `reader_rows` for its own settle day

#### Scenario: A pair sent on two days counts once in agreement_rows
- **GIVEN** a page whose first reading was sent with a note on 1 December and whose second reading, with a note, was sent and compared on 2 December
- **WHEN** the report runs for 1 December and then for 2 December
- **THEN** the pair is in `agreement_rows` for 2 December only

#### Scenario: The comparison time decides the day at midnight
- **GIVEN** a page whose second reading's `work` and `compared` events are at 23:59:59 on 1 December and whose `submitted` event is at 00:00:01 on 2 December, with notes on both readings, not yet settled
- **WHEN** the report runs for 1 December and then for 2 December
- **THEN** the pair is in `agreement_rows` and in the unsettled count for 1 December only

#### Scenario: Sampled and preferred readings land in separate rows
- **GIVEN** two settled pages identical in model, effort, kind and versions, whose first readings' leases carry `routing` `sampled` and `preferred`
- **WHEN** the report runs
- **THEN** `reader_rows` has one row for each routing value, each with `pages` 1

#### Scenario: Per-kind cost uses single-kind jobs only
- **GIVEN** two jobs with usage, one of two `typed_text` pages and one of a `typed_text` and a `table` page
- **WHEN** the report runs
- **THEN** `job_rows` lists both jobs, and `cost_rows` for `typed_text` counts only the first

### Requirement: The first-read draw is recorded
When an ask by an agent below the handwriting bar of `route-pages-by-kind` takes a first read, the `taken` event's `detail` SHALL carry `routing`: `sampled` when the ask's draw skipped the preference, `preferred` when the skip choice found an unflagged document, and `fallback` when the skip choice found nothing and the unchanged choice ran. An ask by any other agent SHALL carry no `routing`. No column and no extra row SHALL be written.

#### Scenario: A first read's routing is marked
- **GIVEN** an agent declaring `gpt-6-luna`, an open collection with a waiting document and the draw fixed at 0.01
- **WHEN** it asks and is leased the document
- **THEN** the `taken` event's detail has `routing` `sampled`
- **AND** with the draw fixed at 0.5 it has `routing` `preferred` when the document is unflagged and `fallback` when it is the only waiting document and flagged, and an agent declaring `claude-fable-5-2` gets no `routing`
