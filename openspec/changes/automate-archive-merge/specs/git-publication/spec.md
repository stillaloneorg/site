## MODIFIED Requirements

### Requirement: The writer touches only the environment's archive
The writer SHALL mint its token for `stillaloneorg/archive-staging` on staging and `stillaloneorg/archive` in production, with `contents: write`, `pull_requests: write` and `actions: read` on that repository only, SHALL refuse any other environment, and SHALL take no repository from a caller. The registry reader SHALL keep requesting `contents: read` and `pull_requests: read` on its index repository.

#### Scenario: Staging can write only archive-staging and registry tokens stay read-only
- **GIVEN** a staging environment with a finished document and a registry change
- **WHEN** the minute job runs
- **THEN** the archive token request names only `archive-staging` with `contents: write`, `pull_requests: write` and `actions: read`, the registry token request names only `index-staging` with read permissions, and `archiveFor` called with `test` throws before any call

### Requirement: A document is counted only after its merge is confirmed
The job SHALL open the pull request and SHALL write nothing to the event log when it opens it or when it merges it. On a later tick it SHALL read the pull request and, once merged into the environment's repository's `main` with the job's own commit as head, compare every candidate file's Git blob id in the landed tree with the candidate's and find no other file of the document; only when all match and the document is still publishable SHALL it write, in one batch, one E6 `finished` keyed by document and revision with the landed commit, the pull request, the pages and each file's stored SHA-256, and set the document's pages to `finished`. A merge made by the job SHALL be confirmed this way on a later tick, never on the tick that made it. A closed, unmerged pull request, a merge whose files or head differ, and a GitHub failure SHALL never write an E6.

#### Scenario: A pair lands together and counts once
- **GIVEN** a Portuguese document whose pull request holds `d001.md` and `d001.en.md`
- **WHEN** the job's merge is reported and the job runs three more times
- **THEN** exactly one E6 exists for the document with both files' SHA-256s in its detail, its pages are `finished`, and the next totals count `documents_finished` once

#### Scenario: A merge by a person is found on the next tick and counted once
- **GIVEN** an open publication whose pull request the fake GitHub reports merged with matching files
- **WHEN** two ticks run at the same time
- **THEN** one E6 exists, the publication row is `merged` with the landed commit, and both ticks end with outcome `ok`

#### Scenario: Overlapping runs and a failed D1 write leave one E6
- **GIVEN** a merged pull request whose E6 batch fails once in D1 and a second tick started before the first ended
- **WHEN** the ticks finish and one more tick runs in a fresh invocation
- **THEN** exactly one E6 exists with the SHA-256s stored at opening, and the row is `merged`

#### Scenario: A landed file that differs is not counted
- **GIVEN** a merged pull request whose `d001.md` in the landed tree has a different blob id from the candidate
- **WHEN** the job reads it
- **THEN** no E6 is written, the row is `changed`, and the run ends `ok`

#### Scenario: A GitHub failure shows a gap and never marks the candidate published
- **GIVEN** a finished document and a fake GitHub that answers 502 to the pull request creation
- **WHEN** the job runs
- **THEN** the job run records outcome `failed` with a note naming only the HTTP status, the row stays `opening`, no E6 exists and `publicationState` reads `publishing` with no pull request

## ADDED Requirements

### Requirement: The job merges only its own verified pull request, unless paused
On a tick that reads an `open` publication whose pull request is open and whose document is still publishable, the job SHALL merge that pull request through GitHub's merge endpoint with a merge commit and the row's `head` as the required head SHA, and only when all of these hold: `PUBLICATION_PAUSED` is empty or absent; no merge call made earlier in the tick is unanswered or answered other than `405` or `409`; the pull request's head is the row's `head` on the row's branch in the environment's archive, its base is that archive's `main`, and it was opened by the Publisher App's bot account; the comparison of `main` with that head lists that one commit and exactly the row's files with their stored blob ids (`file.yaml` may be absent when unchanged); and the latest run of the archive's `verify.yml` workflow for event `pull_request` on that head that lists this pull request is `completed` with conclusion `success`. It SHALL never merge any other pull request. While `PUBLICATION_PAUSED` is set, a tick SHALL neither claim, create nor recover a pull request and SHALL merge none, and SHALL still confirm, close and record `open` rows as without the pause. A failed verifier run, no finished verifier run 3,600 seconds after the claim, and any failure of the head, branch, base, opener or file checks SHALL leave the pull request open and fail the run with the fixed note `Verify archive failed`, `Verify archive missing` or `Archive head moved`, followed by ` (document <k>)`.

#### Scenario: A verified pull request is merged once and counted on the next tick
- **GIVEN** an open publication whose verifier run for its pull request on the job's head succeeded and whose comparison lists exactly the job's files
- **WHEN** the job runs, then runs again
- **THEN** the first tick sends one merge with `merge_method` `merge` and `sha` equal to the row's `head` and writes no E6, and the second tick writes the one E6 and marks the row `merged`

#### Scenario: A failed verifier run is never merged and is shown
- **GIVEN** an open publication whose latest verifier run on the job's head failed
- **WHEN** the job runs
- **THEN** no merge is sent, the row stays `open`, and the run records `Verify archive failed` with the document's key

#### Scenario: A missing verifier run is shown after an hour
- **GIVEN** an open publication claimed more than an hour ago with no finished verifier run for its pull request, its only successful run being on another commit or for another pull request
- **WHEN** the job runs
- **THEN** no merge is sent, the row stays `open`, and the run records `Verify archive missing` with the document's key

#### Scenario: A pushed, foreign or partial head is never merged
- **GIVEN** three verified open publications: one whose pull request head differs from the row's `head`, one whose comparison also lists `.github/workflows/verify.yml`, and one whose comparison lacks `d001.raw-2.md`
- **WHEN** the job runs three times
- **THEN** no merge is sent, all three rows stay `open`, and each run records `Archive head moved`

#### Scenario: A pull request a person opened from the job's branch is not merged
- **GIVEN** an `opening` publication whose lost creation reply is recovered by branch name, and the pull request found was opened by a person's account with the job's head and files
- **WHEN** the job runs twice with a successful verifier run
- **THEN** the row is `open` and no merge is sent

#### Scenario: At most one merge a tick, and a refusal does not block the others
- **GIVEN** three verified open publications of different holder files, the first of which GitHub refuses with `405` at merge time
- **WHEN** the job runs once
- **THEN** the merge of the first is refused, exactly one other is merged, the third is not called, the refused row stays `open` with no E6, and the run records `Archive GitHub HTTP 405` with the first document's key

#### Scenario: The pause stops opening and merging but not confirming
- **GIVEN** `PUBLICATION_PAUSED` set to `on`, a ready candidate, an `opening` publication with no pull request, a verified open publication and an open publication the fake GitHub reports merged by a person with matching files
- **WHEN** the job runs
- **THEN** no publication row is inserted, no pull request is searched for or created, no tree, commit, ref or merge is sent, the verified pull request stays open, and the merged one gets its E6 and is `merged`
