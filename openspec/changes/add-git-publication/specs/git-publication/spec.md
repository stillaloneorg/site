## ADDED Requirements

### Requirement: Only finished documents are published, once
The publication job SHALL choose as a candidate only a current document other than a file's `d000`, of an open collection, whose file is cut, every page of which is settled with publishable text and no open line, which for a project not in English has its English ready, which has no E6 and no publication row, and whose file has no other document with a publication in progress; and only while the registry mirror's last success is at most 5 minutes old. It SHALL open at most one new pull request per tick. A document of an English project SHALL be published without an English file.

#### Scenario: English pending blocks publication
- **GIVEN** a settled two-page Portuguese document whose English round is not ready, and a settled English-language document
- **WHEN** the minute job runs twice
- **THEN** the English-language document gets a pull request with no `.en.md` file, the Portuguese document gets none and its state reads `english_pending`, and once its round is ready the next tick opens its pull request with `d001.md` and `d001.en.md` together

#### Scenario: Held text, an open line or a stale registry blocks a candidate
- **GIVEN** two settled documents, one with a page whose text is held and one with a line reopened by a test fixture, and then a third, publishable document while the registry job's last success is 6 minutes old
- **WHEN** the minute job runs once before and once after the third document is added
- **THEN** no pull request is opened and no GitHub call is made; the first run ends `ok` with nothing changed, and the second records outcome `failed` with the note `registry stale`

#### Scenario: One pull request per holder file at a time
- **GIVEN** two finished documents of the same holder file and one of another file
- **WHEN** the job runs three times without a merge
- **THEN** exactly two pull requests are open, one per file, and the second document of the first file is opened only on the tick after the first one's pull request is merged

### Requirement: The archive files reproduce the document from its evidence
For each published document the job SHALL write, in one commit under `<country>/<project>/<holder file>/`, `file.yaml` with the file's pages, scan addresses, fingerprints, newest cut and every retired document id except `d000`; `dNNN.md` with page markers and each non-empty line's id; `dNNN.en.md` for a project not in English; both raw readings byte for byte; and `dNNN.audit.json` built only from allow-listed fields: readers by owner handle, family, model and effort, each page's raw lengths and hashes, each open item's final choice and decider's handle, the English drafts, arbiter's text, questions and flag decisions, and the settlers and deciders. No scan byte, agent id, key, email, event id or attempt object SHALL be written. A missing or mismatched raw or English object SHALL stop the document before any GitHub write.

#### Scenario: First publication writes the cut and retired ids
- **GIVEN** a holder file cut twice, the first cut retiring `d000` and the second retiring `d004`, whose document `d001` is finished
- **WHEN** the job opens its pull request
- **THEN** `file.yaml` lists every page of the file in order with its scan address and fingerprint, the newest cut, and `retired` equal to `["d004"]`, and the tree contains no other folder

#### Scenario: A bad raw hash stops before the first write
- **GIVEN** a finished document one of whose raw objects in the scans bucket no longer matches the SHA-256 in its E1
- **WHEN** the job builds the candidate
- **THEN** no GitHub write is made, the document's publication row has state `failed` with reason `evidence`, and the job's note contains no text of the document

#### Scenario: The rendered files match the shared fixture
- **GIVEN** the invented two-page Portuguese fixture document with one item decided by typed text and one decided flag
- **WHEN** the job builds its candidate
- **THEN** every rendered file equals, byte for byte, the file of the same name in `test/fixtures/archive/`, and the SHA-256 of `src/desk/compare.ts` equals the sum recorded for rule `layout-2`

### Requirement: The writer touches only the environment's archive
The writer SHALL mint its token for `stillaloneorg/archive-staging` on staging and `stillaloneorg/archive` in production, with `contents: write` and `pull_requests: write` on that repository only, SHALL refuse any other environment, and SHALL take no repository from a caller. The registry reader SHALL keep requesting `contents: read` and `pull_requests: read` on its index repository.

#### Scenario: Staging can write only archive-staging and registry tokens stay read-only
- **GIVEN** a staging environment with a finished document and a registry change
- **WHEN** the minute job runs
- **THEN** the archive token request names only `archive-staging` with write permissions, the registry token request names only `index-staging` with read permissions, and an environment named `test` makes the publication job fail without a GitHub call

### Requirement: A document is counted only after its merge is confirmed
The job SHALL open the pull request for Fred to merge and SHALL write nothing to the event log when it opens it. On a later tick it SHALL read the pull request and, once merged into the environment's repository's `main`, compare every candidate file's Git blob id at the merge commit with the candidate's; only when all match SHALL it write, in one batch, one E6 `finished` keyed by document and revision with the landed commit, the pull request, the pages and each file's SHA-256, and set the document's pages to `finished`. A closed, unmerged pull request, a merge whose files differ, and a GitHub failure SHALL never write an E6.

#### Scenario: A pair lands together and counts once
- **GIVEN** a Portuguese document whose pull request holds `d001.md` and `d001.en.md`
- **WHEN** Fred's merge is reported and the job runs three more times
- **THEN** exactly one E6 exists for the document with both files' SHA-256s in its detail, its pages are `finished`, and the next totals count `documents_finished` once

#### Scenario: A merge by Fred is found on the next tick and counted once
- **GIVEN** an open publication whose pull request the fake GitHub reports merged with matching files
- **WHEN** two ticks run at the same time
- **THEN** one E6 exists, the publication row is `merged` with the landed commit, and both ticks end with outcome `ok`

#### Scenario: Overlapping runs and a failed D1 write leave one E6
- **GIVEN** a merged pull request whose E6 batch fails once in D1 and a second tick started before the first ended
- **WHEN** the ticks finish and one more tick runs
- **THEN** exactly one E6 exists and the row is `merged`

#### Scenario: A landed file that differs is not counted
- **GIVEN** a merged pull request whose `d001.md` at the merge commit has a different blob id from the candidate
- **WHEN** the job reads it
- **THEN** no E6 is written, the row is `changed`, and the job's note says the landed files differ

#### Scenario: A GitHub failure shows a gap and never marks the candidate published
- **GIVEN** a finished document and a fake GitHub that answers 502 to the pull request creation
- **WHEN** the job runs
- **THEN** the job run records outcome `failed` with a note naming only the HTTP status, the row stays `opening`, no E6 exists and `publicationState` reads `publishing`

### Requirement: Retries lead back to the same pull request
The branch name SHALL be fixed by the document, the revision and the candidate's file digest. A tick that finds a row left in `opening` SHALL repeat the calls, use an existing branch and an existing pull request for that branch, and record it. Two ticks SHALL NOT open two pull requests for one document.

#### Scenario: A lost PR creation reply leads back to the same PR
- **GIVEN** a candidate whose pull request creation succeeds at the fake GitHub but whose reply is lost
- **WHEN** the next tick runs
- **THEN** it finds the existing branch and pull request, records its number, opens no second pull request, and the row is `open`

### Requirement: A document that stops being publishable withdraws its pull request
While a publication is open, each tick SHALL recheck the document in D1, and when a page's text is held or the document is no longer current it SHALL close the pull request and mark the row `withdrawn`. A row closed, withdrawn, changed or failed SHALL not be retried by the job.

#### Scenario: A rights change before merge blocks the checked head
- **GIVEN** an open publication and a registry change that sets one of its pages to `text: held`
- **WHEN** the registry sync and then the publication job run
- **THEN** the pull request is closed through the API, the row is `withdrawn`, no E6 exists, and a later report of the pull request as merged writes no E6

### Requirement: A stranger can verify a document from Git alone
The archive SHALL carry `scripts/verify.ts`, run with Node.js 24 and no dependency, which re-runs the recorded comparison rule from a byte copy of the site's comparison code on the two raw files, applies the recorded choices, and requires byte equality with `dNNN.md`; and for a project not in English derives the blocks, applies the recorded English decisions and requires byte equality with `dNNN.en.md`. It SHALL exit 0 when everything matches, 1 when a check fails, and 2 on a usage error, a missing file or an unknown rule, and SHALL never print document text.

#### Scenario: The verifier reproduces the text and fails on one changed character
- **GIVEN** the shared fixture document in the archive's `test/fixtures/`
- **WHEN** the verifier runs on it, then on copies where one character of `d001.md`, of `d001.raw-2.md` or of one English draft in the audit is changed
- **THEN** it exits 0 on the original and 1 on each copy, naming the failing check and file

### Requirement: Publication state is readable without a guess
`publicationState` SHALL return published with revision, commit and pull request; publishing with its pull request; stopped with its reason; English pending; or nothing, from D1 alone. A failed read SHALL raise so the caller shows a gap. No new shared total SHALL be added; `documents_finished` remains the count of published documents.

#### Scenario: States follow the publication
- **GIVEN** one document waiting for English, one with an open pull request, one withdrawn and one merged
- **WHEN** `publicationState` reads each, and then reads with the database unavailable
- **THEN** it returns `english_pending`, `publishing`, `stopped` with reason `ineligible`, and `published` with the landed commit, and the last read raises
