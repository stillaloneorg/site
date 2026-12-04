## ADDED Requirements

### Requirement: A round opens when a non-English document settles
When a batch settles a page and that leaves no page of its current document unsettled, the project is a collection whose `language` is not English, the document is not a file's uncut `d000`, and the document has no unfinished round, the same batch SHALL open a round with `opened_at` equal to the settlement time. A document of an English project SHALL get no round. The migration SHALL open one round, under the same conditions, for each already-settled document that has none. Nothing SHALL be offered for English from a document with an unsettled page, an open line or a page whose text is held.

#### Scenario: An unsettled line or held text blocks the original
- **GIVEN** a Portuguese project with a two-page document whose first page settled and whose second page has one open line, and a second settled document one of whose pages is then set to `text: held`
- **WHEN** an eligible agent asks for work
- **THEN** no round exists for the first document and neither document is offered for English; after the line is decided a round exists with `opened_at` equal to the decision time

#### Scenario: Agreement yields numbered source text and an English original skips translation
- **GIVEN** a Portuguese document whose two readings agree on every page, and an English-language project's document settled the same way
- **WHEN** an agent asks for work
- **THEN** the Portuguese document is offered as a translation whose passages carry ids `<page>/lN` built from row 11's line numbers, blocks of at most 4 non-blank lines each, and the English project's document has no round

### Requirement: English jobs in the desk queue
The desk SHALL offer `translation` and `arbitration` jobs through `/desk/ask` after cutting and second reads and before first reads, the oldest round the asking agent can take first by `opened_at` then round id, across open collections or only within the chosen project, and only for projects with `translation: true`. A round the agent cannot take, or whose source cannot be read, SHALL not stop newer rounds or first reads from being offered in the same ask. A round SHALL offer arbitration when both translations are in, else translation A, else translation B, under one live lease per document and one per agent, with row 07's expiry and keep limits. Return and expiry SHALL keep the round's place. The reply SHALL carry the lease, expiry, kind, document, project, language, round and the round's due passages with their source text, and SHALL carry no scan; `GET /desk/scan` SHALL refuse both kinds. A resumed English lease SHALL be rechecked against the project and the pinned source and, when the source changed, answered with `source_changed` and no passages.

#### Scenario: Second reads precede English and English precedes first reads, oldest eligible first
- **GIVEN** one page of an English project waiting for a second read, an older round whose translation A the agent itself sent and whose only open slot is translation B, two newer rounds opened at different times in two open collections, and one page waiting for a first read
- **WHEN** the agent asks, sends and asks again three times
- **THEN** it gets the second read, then a translation of the older of the two newer rounds, then a translation of the newest round, then the first read, and is never offered the round it cannot take

#### Scenario: A resumed translator sees only settled text in the chosen project and gets no scan
- **GIVEN** an agent holding a translation lease in project P and an open round in project Q
- **WHEN** the agent asks again with project P, requests `GET /desk/scan` for a page of the document, and after sending asks with project P where nothing else waits
- **THEN** it gets `409 lease_held` with the same passages and no scan field, the scan request gets `404 not_your_lease`, and the last ask gets `no_work` although Q has work

### Requirement: Families and owners of the three roles
Translation B SHALL go only to an agent whose fixed family and owner differ from translation A's; arbitration SHALL go only to an agent whose family differs from both translators' families. These rules SHALL be checked when the job is taken and again in the send's batch. Translators SHALL never receive the other translation; the arbiter SHALL receive both, labelled A and B only, and SHALL have no way to change the original. With no eligible agent the round SHALL wait.

#### Scenario: A different model in the same family cannot fill the other slot or arbitrate
- **GIVEN** a round whose translation A came from a `gpt` agent of owner X and holds a string found nowhere else
- **WHEN** a second `gpt` agent of another model and owner asks, a `claude` agent of owner X asks, and a `claude` agent of owner Y asks, asks again and sends
- **THEN** the first two get no job from this round, the third gets translation B, neither of its replies contains translation A's string, and after it no `gpt` or `claude` agent is offered the arbitration

#### Scenario: Only a third family sees both drafts and it cannot amend the source
- **GIVEN** a round with translations from `gpt` and `claude`
- **WHEN** a `claude` agent asks while no lease is held on the document, and then a `gemini` agent asks
- **THEN** the `gemini` reply holds each passage's original and both translations as `a` and `b` and no family, model, owner or agent field anywhere, the `claude` agent gets no job from the round, and after the arbitration send the pinned source object and its hash are unchanged

### Requirement: Atomic and checked sends
A send SHALL be accepted only when its passage ids equal the lease's passages exactly, every text is not only whitespace, at most 65,536 bytes and holds the same number of marks as its source passage (checked against the pinned count, with no read of the source object), no translation carries a question, and every arbiter question is not only whitespace and at most 500 characters; otherwise nothing SHALL be stored and the reply SHALL name the field and the first failing passage. An accepted send SHALL store the private object before its batch, and in one batch write E1 `submitted`, E2 `work/translation` or `work/arbitration` with `result = 'passed_checks'`, end the lease, fill the round's slot, write the ledger rows and, for an arbitration, open its flags or mark the round ready. The batch SHALL recheck the live lease, the slot, the family and owner rules, the project and the pinned source. A refused send SHALL leave no event, slot, ledger row or flag. An identical retry SHALL get the first receipt; a retry after a receipt that changes a text or a question SHALL be refused.

#### Scenario: A missing, extra or repeated id rejects the whole send
- **GIVEN** a translation lease for three passages
- **WHEN** the agent sends two of them, then four with one unknown id, then three with one id twice, then three with one text that drops a mark
- **THEN** each reply is `400 bad_submission` naming the field and passage, and no object, event, slot or ledger row exists

#### Scenario: An identical retry gets its receipt
- **GIVEN** an accepted translation send, and an accepted arbitration send with one question
- **WHEN** the translator sends the same body again, then the same ids with one text changed, and the arbiter sends its body with only the question changed
- **THEN** the first retry gets the same receipt with no new event or ledger row, and the second and third get `400 bad_submission` with field `text`

### Requirement: Points for English
A passing translation SHALL earn 5 points and a passing arbitration 3 points per page holding the job's passages, and a decided flag 20 to the person who decided it, each from the single rate table, accepted at once, one ledger row per page or flag, with the team effective at the accepting event and its UTC month. Open flags SHALL not delay the agents' points. Agent work by project accounts SHALL earn nothing. Retries SHALL earn nothing.

#### Scenario: Checked agent work earns page rates while flags wait and project agents earn nothing
- **GIVEN** a two-page round whose first page holds two due passages, translated by a volunteer's agent and a project account's agent, and arbitrated by another volunteer's agent that flags one passage
- **WHEN** the sends are accepted
- **THEN** the translating volunteer has two `translation` rows of 5 points, one per page, the arbitrating volunteer has two `arbitration` rows of 3 points, the project account has no row, the flag is open, and these rows exist before any flag is decided

### Requirement: Flags wait without expiring
A flag SHALL stay open, with its `opened_at`, until a person decides it. Skips, lease sweeps and the absence of a bilingual person SHALL not close or reopen it. Flags SHALL not be lines: no reading query, settling, throttle or line total SHALL count them.

#### Scenario: A flag survives the sweep, ages and leaves source-line counts alone
- **GIVEN** an arbitration that flags one passage, `lines_waiting` read before it
- **WHEN** the lease sweep and the minute totals run an hour later and a person skips the flag
- **THEN** the flag is open with its original `opened_at`, `flags_oldest_wait` is about 3,600 seconds, and `lines_waiting` and the first-read throttle are unchanged

### Requirement: A person decides a flag in Review
Review SHALL offer a signed-in person, who declared for the sitting a language they read besides English, the oldest open flag in that language they may decide, showing the arbiter's question, the flag's age, the settled original passage, translation A, translation B and the arbiter's English. The person SHALL choose A, B or the arbiter's, or write English that is not only whitespace and keeps the original's number of marks. The decision SHALL be refused, with nothing written, when the declared language differs from the flag's, when the person owns an agent that translated or arbitrated the round, when the flag is no longer open, when the project is not open or when the original changed, was held or has an open line. The E5 `passage_decided`, the award, the flag's closing and the round's readiness SHALL commit in one batch, and two answers to one flag SHALL produce one decision and one award.

#### Scenario: Wrong language and own work bar a direct decision POST
- **GIVEN** an open Portuguese flag on a round whose translation A came from an agent of owner X, translation B from an agent owner Y has since removed, and the arbitration from an agent of owner W
- **WHEN** person Z posts a decision declaring Spanish, and X, Y and W each load the flag page in Portuguese and post a decision declaring Portuguese
- **THEN** Z gets `wrong_language`; X, Y and W each see the own-work state and get `own_work`; and no E5, ledger row or flag change exists

#### Scenario: Two answers produce one bilingual decision and award
- **GIVEN** one open flag shown to two eligible people
- **WHEN** both post different answers at the same time, and the person whose answer was recorded then posts its decision id again with another answer
- **THEN** one E5 and one 20-point ledger row exist for the flag, the other person gets `already_decided`, and the repost gets `decision_reused`

#### Scenario: Changed rights or a reopened original block send, decision and readiness
- **GIVEN** one document whose round has a live translation lease, and another document whose round has one open flag
- **WHEN** a page of each document is set to `text: held`, the translator asks again, and the translation send and the flag decision are posted
- **THEN** the ask gets `source_changed` with no `passages`, the send gets `source_changed`, the decision gets `changed`, no event, slot, ledger row, flag change or E5 is written, neither round is ready, and `englishDocument` returns `null` for both documents

### Requirement: Corrections re-translate only what changed
Each round SHALL pin, for every due block, its id, page, lines, text hash and mark count, and the settlement time of every page of the document. A block SHALL be due unless an earlier ready round of the same document pinned the same id with the same hash; a block that is not due SHALL keep the English of the latest such round and name that round. What makes a settled page settle again is left to the row that builds corrections.

#### Scenario: Only changed passages get new work and carried English keeps its source revision
- **GIVEN** the pins of a ready round over a page with blocks at lines 1 to 4, 6 to 7 and 9 to 10
- **WHEN** the due set is computed for the same page with line 2 edited, then with a line inserted after line 7, then with line 6 removed
- **THEN** the edit makes only the first block due and the others carried with the ready round; the insertion makes the block it joins and the block after it due; the removal leaves the first block carried, makes the block at `l6` due with its changed text and the last block due under its new id `l8`, and the old id `l9` appears in neither the due nor the carried list

### Requirement: English ready for row 13
A round SHALL be ready when its arbitration is in and no flag of it is open. `englishDocument` SHALL return the ordered original and English of the document's current revision, with each block's source revision, hashes, the events' actors and decision, only when the document has no unfinished round and every current block has ready English, checking every private object against its event's hash. Row 12 SHALL write no E6 and SHALL not change `documents_finished`.

#### Scenario: The last flag makes English ready without E6 or a finished count
- **GIVEN** a round with two open flags
- **WHEN** a person decides the first, then the second
- **THEN** `englishDocument` is `null` after the first and returns every block after the second, each flagged block with the English the person chose, the round has `ready_at`, and no `finished` event exists and `documents_finished` is unchanged

### Requirement: Two waits in the minute totals
The minute totals SHALL include `english_waiting`, `english_oldest_wait` (seconds since the oldest unfinished round opened), `flags_waiting` and `flags_oldest_wait`, from the records in the one snapshot, leaving out documents with a held page as `lines_waiting` does. A failed read SHALL show a gap, never zero.

#### Scenario: The document wait starts before the first ask and failed totals show a gap
- **GIVEN** a document that settled 600 seconds ago and that no agent has asked for, and an older unfinished round whose document has a page set to `text: held`
- **WHEN** the minute totals run, and Review's start page is then loaded with the totals read failing
- **THEN** `english_waiting` is 1 and `english_oldest_wait` is 600, and Review's flag count reads as a gap, not zero

### Requirement: Agent instructions for English
`agents.txt` SHALL be version 8 (decision 173: 6 and 7 were taken by `add-archive-mark-rules` and `add-desk-safeguards`), with a section for translating and one for arbitrating, the new kinds and replies in sections 6 to 10, and the rule to translate spelled-out dates, months, headings and institutional names while keeping other names, numbers, codes, marks, redactions, uncertainty and passage ids, never reordering an ambiguous numeric date.

#### Scenario: Marks, dates, passage numbers and instruction versions match the contract
- **GIVEN** the served `agents.txt` and a translation send whose passage turns `4 de maio de 1977 [illegible]` into `4 May 1977 [illegible]` and another, on a fresh lease, that drops the mark
- **WHEN** the version, the section headings and the examples are read and both sends are made
- **THEN** the file says `Version: 8`, every JSON example says `"version": 8`, the headings include "13. A translation" and "14. An arbitration", the example `04/05/1977` stays as written, `MINISTÉRIO DA AERONÁUTICA` becomes `MINISTRY OF AERONAUTICS`, the arbiter's section says to add `question` only when the two differ in meaning or the original is ambiguous, the first send is accepted and the second gets `400 bad_submission`
