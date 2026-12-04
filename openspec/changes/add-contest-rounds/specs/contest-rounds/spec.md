## ADDED Requirements

### Requirement: Contest page shows one contest's round, entries and results
`GET /contests/:project` SHALL render, for a registry project of kind `contest` in state `approved`, `open` or `paused`, the approved layout A: breadcrumb, header, round strip, Standings when the current round is scored, Entries, Your entries, Candidates for checking, Past rounds, How to enter, and Kit and rules. Every other project id SHALL get the shared 404. The page SHALL work without scripts and SHALL load no script of its own.

#### Scenario: A draft or unknown project
- **GIVEN** a registry project `radio-pulses` in state `draft` and no project `nowhere`
- **WHEN** a visitor opens `/contests/radio-pulses` and `/contests/nowhere`
- **THEN** both return the shared 404 and neither response contains the draft's title

#### Scenario: Before the first round
- **GIVEN** a contest project in state `approved` with no round file
- **WHEN** a visitor opens its page
- **THEN** the strip shows "Not open yet", "Opening date pending." and "This contest is waiting to open." with "Read the rules", "Entries received" is 0, the Entries section is absent, and Standings and Past rounds say "No official rounds yet."

#### Scenario: Without scripts
- **GIVEN** an open round with three entries and a scored previous round
- **WHEN** the page is loaded with scripts disabled
- **THEN** each entry opens with its summary, every link works, the chart is visible, and the hand-off line can be selected

### Requirement: Receipts come only from GitHub pull request data
The contest job SHALL record an entry revision only from the contest repository's pull request data: the head commit, the author's numeric user id and current login, the receipt time taken from the pull request's `updated_at` on the first read that shows that head, and the pull request's `closed_at` and `merged`. A revision SHALL be recorded only when its only changed file is `entries/<kit>/detect.py` for the kit of an open contest project's latest round file. Commit times, typed handles and pull request file contents SHALL NOT decide a receipt or an author.

#### Scenario: A revision pushed before the close
- **GIVEN** a round closing at 23:59:00 UTC and a pull request whose new head is first read at 00:00:30 UTC with `updated_at` 23:58:40 UTC
- **WHEN** the job records it
- **THEN** its receipt time is 23:58:40 UTC and it belongs to that round

#### Scenario: Extra files
- **GIVEN** a pull request whose head changes `entries/radio-pulses-v1/detect.py` and `README.md`
- **WHEN** the job reads it
- **THEN** no revision is recorded

#### Scenario: Idle minute
- **GIVEN** no registry project of kind `contest` is open
- **WHEN** the minute job runs
- **THEN** it makes no GitHub request

#### Scenario: Renamed and deleted authors
- **GIVEN** an entry whose author renames their GitHub account, and another whose author account is deleted
- **WHEN** the page is rendered after the next read
- **THEN** the first shows the new login on all its entries and the second shows "Deleted GitHub account"

### Requirement: The frozen revision is the last one received before the close
At a round's freeze, each pull request in the round's window SHALL enter with its last revision received strictly before the close, only if the pull request was not closed unmerged before the close, that revision was not frozen in an earlier round, its review is `approved` for its exact bytes, and its commit carries a `Signed-off-by:` line when Fred approves Departure 2. A revision received after the close SHALL wait for a later round. A withdrawal at or after the close SHALL leave the frozen revision entered. A round with no admitted entry SHALL be recorded as empty, with no set drawn.

#### Scenario: Change after the close
- **GIVEN** pull request 14 with revision A received before the close and revision B received after it
- **WHEN** the round is frozen and the page is rendered
- **THEN** A is entered in the round, B shows "Received after close" and "This revision can enter a later open round.", and the practice column shows "Revision changed"

#### Scenario: Withdrawal before the close
- **GIVEN** a pull request closed unmerged by its author one hour before the close
- **WHEN** the round is frozen
- **THEN** it is not admitted and its row shows "Withdrawn before close"

#### Scenario: Nothing qualified
- **GIVEN** a window with two received pull requests, one withdrawn and one refused
- **WHEN** the round is frozen
- **THEN** the round file has phase `empty`, the strip shows "No entries qualified for this round.", no E2 is written and no champion changes

### Requirement: The round closes on time
The page SHALL show a round as closed to entries from the clock once its close has passed, whatever phase its file holds, and SHALL hide the entry action. A registry pause SHALL stop intake and show "Intake paused"; a round file phase `paused` SHALL show "Scoring paused"; both SHALL keep the close and the kit links.

#### Scenario: Fred away at the close
- **GIVEN** a round file with phase `open` and a close one minute in the past
- **WHEN** a visitor opens the page
- **THEN** the strip shows "Closed to entries" and "Preparing the round" with no "Enter on GitHub" link

### Requirement: Practice results are separate from weekly results
Each entry row SHALL show its practice and weekly round outcomes in two labelled places, each with its own status, score and reason, keyed to the revision that produced it. A zero or negative score SHALL be shown as a signed number; a failed run SHALL show its status and "No score", never 0. A refused review SHALL show only its fixed reason phrase.

#### Scenario: Practice scored, official failed
- **GIVEN** an entry with practice score −1.0 and an official status `invalid`
- **WHEN** the scored round is rendered
- **THEN** its practice place shows "Practice score −1.0" and its weekly place shows "Invalid output" and "No score"

#### Scenario: Unknown reason code
- **GIVEN** an entry file whose practice reason is a code the site does not know
- **WHEN** the page is rendered
- **THEN** the practice place shows "Result unavailable." and no code or text from the file

### Requirement: Standings follow the published scores and the champion rule
Standings SHALL be read only from the round file's `standings`, computed from its official results: volunteer entries with status `scored` ordered by published score descending; equal published scores sharing a place and the next place skipping; project entries and the kit baseline unranked and never champion; a challenger replacing the champion only when its bootstrap conclusion against the round's incumbent is `replaces` and its score is the highest unique score among such challengers. An empty or failed round SHALL name no champion and SHALL keep the previous one.

#### Scenario: Tie at the top
- **GIVEN** two volunteer entries both at +44.5 with conclusion `replaces`
- **WHEN** the standings are computed and shown
- **THEN** both show place 1 with "Shared place 1", the next entry shows place 3, and the champion line shows "Champion retained" and "Qualifying challengers tied."

#### Scenario: Project entries only
- **GIVEN** a scored round whose only scored entry is a project entry
- **WHEN** the standings are shown
- **THEN** there are 0 ranked entries, "Only project entries scored this round." is shown, and the project entry appears as "Project entry · unranked"

#### Scenario: Past round under another kit
- **GIVEN** round 1 scored with kit `2a9f51c8e113…` and round 2 with kit `7c1e9a40b04d…`
- **WHEN** a visitor opens Past rounds
- **THEN** each round sits under "Scored with kit {its fingerprint}. Scores compare only within one kit."

### Requirement: Only the public subset of a result leaves private storage
Round, entry and delivery files SHALL hold only the fields their schemas name; an official result SHALL hold exactly row 31's D-13 subset. The tools SHALL refuse to write, and the site SHALL refuse to import, any record with an unknown field at any depth. No page, record, repository or log SHALL hold a seed, key, plant list, per-unit candidate, `candidates_sha256`, date map, overlay of a hidden set, raw output or review note.

#### Scenario: A nested unknown field
- **GIVEN** a merged round file whose result's `bins` holds an extra field
- **WHEN** the contest job imports it
- **THEN** the file is refused, the previous valid round is still shown, and the log names only the refusal code

### Requirement: Imports come only from commits Fred merged
The contest job SHALL import round, entry and delivery files only from first-parent commits of `contests` `main` that came from a pull request Fred merged, as the registry sync does, and SHALL check a round file's project and kit fingerprint against the registry. Staging SHALL read no contest repository.

#### Scenario: A direct push
- **GIVEN** a commit on `contests` `main` that no merged pull request carries
- **WHEN** the job reads the chain
- **THEN** none of its records is imported

#### Scenario: Kit mismatch
- **GIVEN** an open project whose registry `kit.sha256` differs from its round file's `kit_sha256`
- **WHEN** a visitor opens the page
- **THEN** the strip shows "The published kit does not match the approved kit." and the entry action is disabled

### Requirement: Contest events earn nothing
On import the job SHALL append one E2 `work`/`contest` per admitted entry with its entry digest as `programHash`, accepted at rate 0 with no ledger row, and E8 `round` events for opened, frozen, published and corrected, each idempotent by its key. A repeated import SHALL append nothing.

#### Scenario: Import twice
- **GIVEN** a frozen round file with three admitted entries
- **WHEN** it is imported, then imported again after a failed tick
- **THEN** there are exactly three E2 `contest` events and one E8 `frozen`, and no ledger row

### Requirement: Your entries match privately
A signed-in person whose `github_id` equals an entry's author id SHALL see those entries under "Your entries"; the match SHALL never be shown, stored in a record or sent. `?author=<id>` SHALL show that author's public entries in this contest under "Entries by @{login}" and SHALL be ignored for an id with none. Responses SHALL set `Cache-Control: private, no-cache` signed out and `private, no-store` signed in, and a person's own entries SHALL be marked `data-private`.

#### Scenario: Email-only account
- **GIVEN** a signed-in person with no `github_id`
- **WHEN** they open a contest page
- **THEN** Your entries shows "This account has no verified match to a GitHub author." and "You can still find your entry through its pull request."

### Requirement: Candidates for checking show the hand-off, not checks
The Candidates for checking section SHALL show the delivery file's program, public source and counts and the hand-off state, and SHALL never show a hidden-set figure, a check result or a lead. Before row 30's intake exists, waiting candidates SHALL show "Waiting for the checking queue.".

#### Scenario: A batch waiting
- **GIVEN** a delivery file with 12 candidates and 0 sent
- **WHEN** the page is rendered
- **THEN** the section shows "Waiting for the checking queue.", "Awaiting delivery" 12 and "Sent for checking" as "—"

### Requirement: Contest pages are not measured
`eligiblePath` SHALL leave out `/contests` and every path under it.

#### Scenario: Measurement IDs set
- **GIVEN** both measurement IDs configured
- **WHEN** a visitor opens a contest page
- **THEN** no consent notice or measurement loader is served

### Requirement: Docs and agent instructions describe entering
The Docs "Detector contests" item SHALL show one of four states (planned, available, no intake, read failed) from the registry and the mirror. `src/agents/agents.txt` SHALL carry a dry contest-entry section and a raised `Version:`.

#### Scenario: First contest opens
- **GIVEN** one open contest project with an open round
- **WHEN** a visitor opens `/docs`
- **THEN** the item shows "Submit a detector program by pull request." with "Find a contest on Work"
