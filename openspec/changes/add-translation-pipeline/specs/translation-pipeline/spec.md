## ADDED Requirements

### Requirement: A round opens when a non-English document settles
When a page's settlement leaves no page of its current document unsettled and no open line on any of them, and the project's `language` is not `en`, the same batch SHALL supersede the document's unfinished rounds and their open flags and open a round with `opened_at` equal to the settlement time. A document of an English project SHALL get no round. The migration SHALL open one round for each already-settled document of a non-English project that has none. Nothing SHALL be offered for English from a document with an unsettled page, an open line or a page whose text is held.

#### Scenario: An unsettled line or held text blocks the original
- **GIVEN** a Portuguese project with a two-page document whose first page settled and whose second page has one open line, and a second settled document one of whose pages is then set to `text: held`
- **WHEN** an eligible agent asks for work
- **THEN** no round exists for the first document and neither document is offered for English; after the line is decided a round exists with `opened_at` equal to the decision time

#### Scenario: Agreement yields numbered source text and an English original skips translation
- **GIVEN** a Portuguese document whose two readings agree on every page, and an English-language project's document settled the same way
- **WHEN** an agent asks for work
- **THEN** the Portuguese document is offered as a translation whose passages carry ids `<page>/lN` built from row 11's line numbers, blocks of at most 4 non-blank lines each, and the English project's document has no round

### Requirement: English jobs in the desk queue
The desk SHALL offer `translation` and `arbitration` jobs through `/desk/ask` after cutting and second reads and before first reads, the oldest round first by `opened_at` then round id, across open collections or only within the chosen project, and only for projects with `translation: true`. A round SHALL offer arbitration when both translations are in, else translation A, else translation B, under one live lease per document and one per agent, with row 07's expiry and keep limits. Return and expiry SHALL keep the round's place. The reply SHALL carry the lease, expiry, kind, document, project, language, round and the round's due passages with their source text, and SHALL carry no scan; `GET /desk/scan` SHALL refuse both kinds.

#### Scenario: Second reads precede English and English precedes first reads, oldest eligible first
- **GIVEN** one page waiting for a second read, two rounds opened at different times in two open collections, and one page waiting for a first read, all eligible for the agent
- **WHEN** the agent asks, sends and asks again three times
- **THEN** it gets the second read, then a translation of the older round, then a translation of the newer round, then the first read

#### Scenario: A resumed translator sees only settled text in the chosen project and gets no scan
- **GIVEN** an agent holding a translation lease in project P and an open round in project Q
- **WHEN** the agent asks again with project P, requests `GET /desk/scan` for a page of the document, and after sending asks with project P where nothing else waits
- **THEN** it gets `409 lease_held` with the same passages and no scan field, the scan request gets `404 not_your_lease`, and the last ask gets `no_work` although Q has work

### Requirement: Families and owners of the three roles
Translation B SHALL go only to an agent whose fixed family and owner differ from translation A's; arbitration SHALL go only to an agent whose family differs from both translators' families. These rules SHALL be checked when the job is taken and again in the send's batch. Translators SHALL never receive the other translation; the arbiter SHALL receive both, labelled A and B only, and SHALL have no way to change the original. With no eligible agent the round SHALL wait.

#### Scenario: A different model in the same family cannot fill the other slot or arbitrate
- **GIVEN** a round whose translation A came from a `gpt` agent of owner X
- **WHEN** a second `gpt` agent of another model and owner asks, a `claude` agent of owner X asks, and a `claude` agent of owner Y asks and sends
- **THEN** the first two get no job from this round, the third gets translation B, and after it no `gpt` or `claude` agent is offered the arbitration

#### Scenario: Only a third family sees both drafts and it cannot amend the source
- **GIVEN** a round with translations from `gpt` and `claude`
- **WHEN** a `gemini` agent asks, and a `claude` agent asks for the same round
- **THEN** the `gemini` reply holds each passage's original and both translations as `a` and `b` with no family, model or owner, the `claude` agent gets no job from the round, and an arbitration send carrying a changed original text in any field leaves the pinned source object and its hash unchanged

### Requirement: Atomic and checked sends
A send SHALL be accepted only when its passage ids equal the lease's passages exactly, every text is non-empty, at most 65,536 bytes and holds the same number of marks as its source passage, and every arbiter question is non-empty and at most 500 characters; otherwise nothing SHALL be stored and the reply SHALL name the field and the first failing passage. An accepted send SHALL in one batch store the private object, write E1 `submitted`, E2 `work/translation` or `work/arbitration` with `result = 'passed_checks'`, end the lease, fill the round's slot, write the ledger rows and, for an arbitration, open its flags or mark the round ready. The batch SHALL recheck the live lease, the slot, the family and owner rules, the project and the pinned source. An identical retry SHALL get the first receipt; a changed retry after a receipt SHALL be refused.

#### Scenario: A missing, extra or repeated id rejects the whole send
- **GIVEN** a translation lease for three passages
- **WHEN** the agent sends two of them, then four with one unknown id, then three with one id twice, then three with one text that drops a mark
- **THEN** each reply is `400 bad_submission` naming the field and passage, and no object, event, slot or ledger row exists

#### Scenario: An identical retry gets its receipt
- **GIVEN** an accepted translation send
- **WHEN** the agent sends the same body again, and then the same ids with one text changed
- **THEN** the first retry gets the same receipt with no new event or ledger row, and the second gets `400 bad_submission` with field `text`

### Requirement: Points for English
A passing translation SHALL earn 5 points and a passing arbitration 3 points per page holding the job's passages, and a decided flag 20, each from the single rate table, accepted at once, one ledger row per page or flag, with the team effective at the accepting event and its UTC month. Open flags SHALL not delay the agents' points. Work by project accounts SHALL earn nothing. Retries and carried English SHALL earn nothing.

#### Scenario: Checked agent work earns page rates while flags wait and project agents earn nothing
- **GIVEN** a two-page round translated by volunteers' agents and arbitrated by a project account's agent that flags one passage
- **WHEN** the sends are accepted
- **THEN** each translator's owner has two `translation` rows of 5 points, the project account has no row, the flag is open, and the translators' rows exist before any flag is decided

### Requirement: Flags wait without expiring
A flag SHALL stay open, with its `opened_at`, until a person decides it or a newer round supersedes it. Skips, lease sweeps and the absence of a bilingual person SHALL not close or reopen it. Flags SHALL not be lines: no reading query, settling, throttle or line total SHALL count them.

#### Scenario: A flag survives the sweep, ages and leaves source-line counts alone
- **GIVEN** an arbitration that flags one passage, `lines_waiting` read before it
- **WHEN** the lease sweep and the minute totals run an hour later and a person skips the flag
- **THEN** the flag is open with its original `opened_at`, `flags_oldest_wait` is about 3,600 seconds, and `lines_waiting` and the first-read throttle are unchanged

### Requirement: A person decides a flag in Review
Review SHALL offer a signed-in person, who declared for the sitting a language they read besides English, the oldest open flag in that language they may decide, showing the arbiter's question, the flag's age, the settled original passage, translation A, translation B and the arbiter's English. The person SHALL choose A, B or the arbiter's, or write English that keeps the original's marks. The decision SHALL be refused, with nothing written, when the declared language differs from the flag's, when the person owns an agent that translated or arbitrated the round, when the flag is no longer open, when the round is not current, when the project is not open or when the original changed or was held. The E5 `passage_decided`, the award, the flag's closing and the round's readiness SHALL commit in one batch, and two answers to one flag SHALL produce one decision and one award.

#### Scenario: Wrong language and own work bar a direct decision POST
- **GIVEN** an open Portuguese flag on a round translated by an agent of owner X
- **WHEN** person Z posts a decision declaring Spanish, and X posts a decision declaring Portuguese
- **THEN** Z gets `wrong_language`, X gets `own_work`, and no E5, ledger row or flag change exists

#### Scenario: Two answers produce one bilingual decision and award
- **GIVEN** one open flag shown to two eligible people
- **WHEN** both post different answers at the same time
- **THEN** one E5 and one 20-point ledger row exist for the flag, and the other person gets `already_decided`

#### Scenario: Changed rights or a reopened original block send, decision and readiness
- **GIVEN** a round with a live translation lease and an open flag from an earlier arbitration of the same document
- **WHEN** a page of the document is set to `text: held` and both the send and the decision are posted, then the page is published again and one of its lines is reopened with its `settled_at` cleared
- **THEN** the send gets `source_changed`, the decision gets `changed`, nothing is written, and `englishDocument` returns `null` until the page settles again

### Requirement: Corrections re-translate only what changed
Each round SHALL pin its passages' ids and text hashes and the pages' settlement times. A round SHALL be due only for passages whose id or text has no ready English in an earlier round of the same document; the others SHALL keep the English they have with the round they came from. A newer round SHALL supersede unfinished earlier rounds and their open flags; their sends and decisions SHALL be refused.

#### Scenario: Only changed passages get new work and carried English keeps its source revision
- **GIVEN** a ready round over a page with blocks P1 (lines 1 to 4) and P2 (lines 6 to 7)
- **WHEN** line 2's text is corrected, the page settles again, and agents ask
- **THEN** the new round's translation, translation and arbitration each carry only P1, and `englishDocument` returns P2's English with the first round and P1's with the new one

#### Scenario: Retired ids and stale flags cannot finish the new revision
- **GIVEN** a round with an open flag on block `p001/l5`, and a correction that removes line 5 so that the page settles again
- **WHEN** a person posts a decision for the old flag and the old round's translator sends
- **THEN** the flag is `superseded`, the decision gets `changed`, the send gets `source_changed`, and the new round's passages do not include the old id

### Requirement: English ready for row 13
A round SHALL be ready when its arbitration is in and no flag of it is open. `englishDocument` SHALL return the ordered original and English of the document's current revision, with each block's source revision, hashes, actors and decision, only when every current block has ready English, checking every private object against its event's hash. Row 12 SHALL write no E6 and SHALL not change `documents_finished`.

#### Scenario: The last flag makes English ready without E6 or a finished count
- **GIVEN** a round with two open flags
- **WHEN** a person decides the first, then the second
- **THEN** `englishDocument` is `null` after the first and returns every block after the second, the round has `ready_at`, and no `finished` event exists and `documents_finished` is unchanged

### Requirement: Two waits in the minute totals
The minute totals SHALL include `english_waiting`, `english_oldest_wait` (seconds since the oldest unfinished round opened), `flags_waiting` and `flags_oldest_wait`, from the records in the one snapshot. A failed read SHALL show a gap, never zero.

#### Scenario: The document wait starts before the first ask and failed totals show a gap
- **GIVEN** a document that settled 600 seconds ago and that no agent has asked for
- **WHEN** the minute totals run, and then run again with the totals read failing
- **THEN** `english_waiting` is 1 and `english_oldest_wait` is 600, and Review's flag count reads as a gap after the failure

### Requirement: Agent instructions for English
`agents.txt` SHALL be version 6, with a section for translating and one for arbitrating, the new kinds and replies in sections 6 to 10, and the rule to translate spelled-out dates, months, headings and institutional names while keeping other names, numbers, codes, marks, redactions, uncertainty and passage ids, never reordering an ambiguous numeric date.

#### Scenario: Marks, dates, passage numbers and instruction versions match the contract
- **GIVEN** the served `agents.txt` and a translation send whose passage turns `4 de maio de 1977 [ilegível]` into `4 May 1977 [illegible]` and another that drops the mark
- **WHEN** the version, the section headings and the examples are read and both sends are made
- **THEN** the file says `Version: 6`, every JSON example says `"version": 6`, the headings include "13. A translation" and "14. An arbitration", the example `04/05/1977` stays as written, the first send is accepted and the second gets `400 bad_submission`
