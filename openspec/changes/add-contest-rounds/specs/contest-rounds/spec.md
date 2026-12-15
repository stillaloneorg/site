## ADDED Requirements

### Requirement: Contest page shows one contest's round, entries and results
`GET /contests/:project` SHALL render, for a registry project of kind `contest` in state `approved`, `open` or `paused`, the approved layout A: breadcrumb, header, round strip, Standings when the current round is scored, Entries once round 1 is announced or a round has opened, Your entries, Candidates for checking, Past rounds, How to enter, and Kit and rules once a round file pins a kit. Every other project id SHALL get the shared 404. The page SHALL work without scripts and SHALL load no script of its own.

#### Scenario: A draft or unknown project
- **GIVEN** a registry project `radio-pulses` in state `draft` and no project `nowhere`
- **WHEN** a visitor opens `/contests/radio-pulses` and `/contests/nowhere`
- **THEN** both return the shared 404 and neither response contains the draft's title

#### Scenario: Before the first round
- **GIVEN** a contest project in state `approved` with no round file
- **WHEN** a visitor opens its page
- **THEN** the strip shows "Not open yet", "Opening date pending." and "This contest is waiting to open." with no action or rules link, "Entries received" is 0, the Entries, Standings and Kit and rules sections are absent, and Past rounds says "No official rounds yet."

#### Scenario: Round 1 announced before it opens
- **GIVEN** an `open` contest project whose round 1 file is merged with phase `announced` and `close` null, and two eligible pull requests observed
- **WHEN** a visitor opens its page
- **THEN** the strip shows "Practice open", "Round 1", "Coming in a few days", "Entries made now get a practice score and can enter round 1 when it opens." and "Enter on GitHub", "Entries received" is 2, the Entries section and Kit and rules are shown, and no date or time of a close appears anywhere on the page

#### Scenario: Nothing opens by a timer
- **GIVEN** round 1 `announced` for 30 days with no new round file merged
- **WHEN** the minute job runs and a visitor opens the page
- **THEN** the strip still shows "Coming in a few days", no E8 `opened` is written, and round 1 becomes open only when a merged round file sets its phase to `open` with a close

#### Scenario: Without scripts
- **GIVEN** a scored current round with three entries and a scored previous round
- **WHEN** the page is loaded with scripts disabled
- **THEN** each entry opens with its summary, every link works, the chart is visible, and the hand-off line can be selected

### Requirement: Receipts are the site's own observations of pull requests
The contest job SHALL read the contest repository's pull requests only while a registry project of kind `contest` is `open` and has a mirrored round file, and only after importing records in the same run. It SHALL append an observation (pull request, head commit, state, GitHub's `closed_at`, eligibility, observation time) whenever a pull request's head, base or state differs from its last observation. A revision's receipt time SHALL be the job's own clock read after the pulls response that first shows its head, never the tick's scheduled time. A head SHALL be eligible only when the pull request's base is `main` and the compare of the list item's base and head commits changes exactly `entries/<kit>/detect.py` for the kit of an open project's current round file; the observation SHALL record that project and kit. GitHub's `updated_at`, commit times, typed handles and file contents SHALL NOT decide a receipt or an author; the author SHALL be the pull request's numeric user id with its current login.

#### Scenario: A comment does not make a late push early
- **GIVEN** a round closing at 23:59:00 UTC, a comment on pull request 9 at 23:58:00 UTC, and a new head pushed at 23:59:30 UTC and first observed at 23:59:50 UTC
- **WHEN** the job records it
- **THEN** the head's receipt time is 23:59:50 UTC and it belongs to the next round

#### Scenario: A delayed tick
- **GIVEN** a tick scheduled at 23:58:00 UTC whose pulls response arrives at 23:59:10 UTC with a head pushed at 23:59:05 UTC, and a close at 23:59:00 UTC
- **WHEN** the job records the head
- **THEN** its receipt time is 23:59:10 UTC and it belongs to the next round

#### Scenario: Extra files
- **GIVEN** a pull request whose head changes `entries/radio-pulses-v1/detect.py` and `README.md`
- **WHEN** the job reads it
- **THEN** the head is observed as not eligible and never admitted

#### Scenario: Idle and paused
- **GIVEN** no registry project of kind `contest` is `approved`, `open` or `paused`, and later one contest project that is `paused`
- **WHEN** the minute job runs in each case
- **THEN** the first makes no GitHub request, and the second imports records but reads no pull request

#### Scenario: The round file lands
- **GIVEN** an open contest project and a merged round file not yet mirrored, and a pull request already open
- **WHEN** the minute job runs once
- **THEN** the round file is imported first and the pull request is observed in the same run

#### Scenario: Renamed and deleted authors
- **GIVEN** an entry whose author renames their GitHub account, and another whose author account is deleted
- **WHEN** the page is rendered after the next read of any pull request by each author
- **THEN** the first shows the new login on all its entries and the second shows "Deleted GitHub account"

### Requirement: The frozen revision is the last one observed before the close
Round n's window SHALL be the half-open interval from the close of round n−1 to its own close; round 1's window SHALL have no start, so a revision received while round 1 was announced can enter it with no new commit. Each revision SHALL be judged only in the round whose window holds its receipt. At the freeze, each pull request whose last observed head strictly before the close was received in the window SHALL be recorded in the round file's `received` with its outcome, and SHALL be admitted only with that head, and only if it is not withdrawn, that observation is eligible for the round's project and kit, and the revision's review is `approved` with `entry_sha256` equal to the SHA-256 of the bytes fetched at the freeze. A program's bytes SHALL belong to the author whose entry with them was admitted first in the contest, else to the author who sent them first in the round (by receipt time, then pull request number); another author's revision with those bytes SHALL be recorded `duplicate` and not admitted, and the owner's own unchanged program with a new commit SHALL NOT count as a copy. A revision whose head commit has no `Signed-off-by:` line SHALL be recorded `no_signoff` and not admitted, if task 1.1 finds that the web sign-off setting reaches a browser commit in the entrant's fork. A pull request SHALL be withdrawn when an observation shows it closed unmerged with GitHub's `closed_at` strictly before the close and no later observation before the close shows it open. A revision received at or after the close SHALL wait for a later round. A withdrawal at or after the close SHALL leave the frozen revision entered. The freeze SHALL refuse unless a complete pulls read started at or after the close. A round with no admitted entry SHALL be recorded as `empty`, with no set drawn.

#### Scenario: Change after the close
- **GIVEN** pull request 14 with revision A received before the close and revision B received after it
- **WHEN** the round is frozen and the page is rendered
- **THEN** A is entered in the round, B shows inside the same row "Received after close" and "This revision can enter a later open round.", and the practice column shows "Revision changed"

#### Scenario: Withdrawal and reopen
- **GIVEN** pull request 20 closed unmerged by its author at 23:58:40 UTC and first observed closed at 23:59:20 UTC with a close at 23:59:00 UTC, and pull request 21 closed and reopened before the close
- **WHEN** the round is frozen
- **THEN** 20 is recorded `withdrawn` and its row shows "Withdrawn before close", and 21 is admitted

#### Scenario: Reviewed bytes only
- **GIVEN** a revision whose review's `entry_sha256` differs from the SHA-256 of the bytes the freeze fetches at its commit
- **WHEN** the round is frozen
- **THEN** it is recorded `changed_after_review` and not admitted

#### Scenario: A copy of another author's program
- **GIVEN** pull request 30 by author X admitted in round 2, and in round 3 pull request 41 by author Y whose revision has the same bytes, and pull request 30's author re-entering the same bytes with a new commit
- **WHEN** round 3 is frozen
- **THEN** 41 is recorded `duplicate` and its row shows "Same program as an earlier entry.", and X's new commit is admitted

#### Scenario: Entered while announced
- **GIVEN** pull request 7 received while round 1 was announced and not changed since, and round 1 opened later
- **WHEN** round 1 is frozen
- **THEN** pull request 7's revision is in `received` and admitted if its review is approved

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
- **THEN** its practice place shows "Practice score −1.0" and its weekly place shows "Invalid output", "No score" and "The program did not produce a valid result. Check the output rules."

#### Scenario: Unknown reason code
- **GIVEN** a merged entry file whose practice reason is a code outside the fixed list
- **WHEN** the contest job imports it
- **THEN** the file is refused, the last valid copy is still shown, and no code or text from the refused file reaches the page or the log

### Requirement: Standings follow the published scores and the champion rule
Standings SHALL be read only from the round file's `standings`, computed from its official results: volunteer entries with status `scored` ordered by published score descending; equal published scores sharing a place and the next place skipping; project entries and the kit baseline unranked and never champion. Every challenger SHALL be compared with the round's incumbent on the same set, the kit incumbent included, and with the kit incumbent instead when the incumbent does not score on the set; a challenger SHALL replace the champion only when its conclusion is `replaces` and its score is the highest among such challengers, and when two or more share that score the one whose admitted revision was received first (equal times: the lower pull request number) SHALL replace it (this amends Q4a's "tied winners leave champion unchanged"); when neither the incumbent nor the kit incumbent scores on the set, nobody SHALL be promoted and "No comparison available." SHALL be shown. An empty or failed round SHALL name no champion and SHALL keep the previous one.

#### Scenario: First round over the kit incumbent
- **GIVEN** round 1 with the kit incumbent as incumbent and one volunteer entry whose conclusion is `replaces`
- **WHEN** the standings are shown
- **THEN** the champion line shows "New champion" with "Kit baseline" as the program replaced

#### Scenario: Tie at the top
- **GIVEN** two volunteer entries both at +44.5 with conclusion `replaces`, pull request 12 received before pull request 9
- **WHEN** the standings are computed and shown
- **THEN** both show place 1 with "Shared place 1", the next entry shows place 3, and the champion line shows "New champion" with pull request 12

#### Scenario: The champion fails on the new set
- **GIVEN** a volunteer champion whose official status on the round's set is `timeout`, and a challenger whose conclusion against the kit incumbent is `replaces`
- **WHEN** the standings are computed and shown
- **THEN** the challenger becomes champion and the champion line says "The champion did not score on this set; challengers were compared with the kit baseline."

#### Scenario: Project entries only
- **GIVEN** a scored round whose only scored entry is a project entry
- **WHEN** the standings are shown
- **THEN** there are 0 ranked entries, "Only project entries scored this round." is shown, and the project entry appears as "Project entry · unranked"

#### Scenario: Past round under another kit
- **GIVEN** round 1 scored with kit `2a9f51c8e113…` and round 2 with kit `7c1e9a40b04d…`
- **WHEN** a visitor opens Past rounds
- **THEN** each round sits under "Scored with kit {its fingerprint}. Scores compare only within one kit."

### Requirement: Only the public subset of a result leaves private storage
Round, entry and delivery files SHALL hold only the fields their typed schemas name; an official result SHALL hold exactly row 31's D-13 subset with the reason as a fixed code. The tools SHALL refuse to write, and the site SHALL refuse to import, any record with an unknown field at any depth, a status outside its list, or a field its status cannot have. No page, record, repository or log SHALL hold a hidden-set seed, key, plant list, per-unit candidate, `candidates_sha256`, date map, unit name, raw output or review note. The round file's `practice_seed` is a public integer for public practice data and is allowed.

#### Scenario: A nested unknown field
- **GIVEN** a merged round file whose result's `bins` holds an extra field
- **WHEN** the contest job imports it
- **THEN** the file is refused, the previous valid round is still shown, and the log names only the refusal code

### Requirement: Imports come only from commits Fred merged and agree with each other
The contest job SHALL import round, entry and delivery files only from first-parent commits of `contests` `main` that came from a pull request Fred merged, as the registry sync does, and SHALL import them whenever a contest project is `approved`, `open` or `paused`. A round file SHALL be checked against its own kit `MANIFEST` and `kit.json` at its `kit_commit`, its project against the registry, and, for the current round of an open project, its kit fingerprint against the registry's. Its results SHALL be bound to its admitted entries, one set, one kit and one scorer; each result's `entry_sha256` SHALL equal the entry file's for that revision; its standings SHALL name only admitted, scored, non-project entries in score order and the champion that D-6's rule names from the published conclusions, scores and receipt times; and a frozen round's `received` SHALL equal the job's own observations for that window. Staging SHALL read no contest repository.

#### Scenario: A direct push
- **GIVEN** a commit on `contests` `main` that no merged pull request carries
- **WHEN** the job reads the chain
- **THEN** none of its records is imported

#### Scenario: Kit mismatch
- **GIVEN** an open project whose registry `kit.sha256` differs from its current round file's `kit_sha256`
- **WHEN** a visitor opens the page
- **THEN** the strip shows "The published kit does not match the approved kit." and the entry action is disabled

#### Scenario: A result for an entry not admitted
- **GIVEN** a merged scored round file with a result for a pull request not admitted in its `received`
- **WHEN** the contest job imports it
- **THEN** the file is refused and the last valid copy is still shown

### Requirement: Contest events earn nothing
On import the job SHALL append E8 `opened` when a round's phase is first seen `open` and, when a round leaves `open`, one E2 `work`/`contest` per admitted entry with its entry digest as `programHash`, no `person`, accepted at rate 0 with no ledger row, and E8 `round` events for frozen, published and corrected, each idempotent by its key. A repeated import SHALL append nothing.

#### Scenario: Import twice
- **GIVEN** a frozen round file with three admitted entries
- **WHEN** it is imported, then imported again after a failed tick
- **THEN** there are exactly three E2 `contest` events, each with no `person`, and one E8 `frozen`, and no ledger row

### Requirement: Your entries match privately
A signed-in person whose `github_id` equals an entry's author id SHALL see those entries under "Your entries"; the match SHALL never be shown, stored in a record or event, or sent. `?author=<id>` SHALL show that author's public entries in this contest under "Entries by @{login}" when the id has an entry in this contest, and SHALL otherwise be ignored. Responses SHALL set `Cache-Control: private, no-cache` signed out and `private, no-store` signed in, and a person's own entries SHALL be marked `data-private`.

#### Scenario: Email-only account
- **GIVEN** a signed-in person with no `github_id`
- **WHEN** they open a contest page
- **THEN** Your entries shows "This account has no verified match to a GitHub author." and "You can still find your entry through its pull request."

### Requirement: Candidates for checking show the hand-off, not checks
The Candidates for checking section SHALL show the delivery file's program, public source and counts and the hand-off state, and SHALL never show a hidden-set figure, a check result or a lead. Before row 30's intake is approved and connected, waiting candidates SHALL show "Waiting for the checking queue.".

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

### Requirement: Home and Work show contests from the round files
Once row 23 is on `main`, Home and Work SHALL show each open or paused contest in row 23's science slots with its title, phase, close and entry count from the mirror, and the expanded preview's top three from the round file's standings. A failed read SHALL show a gap in that slot, never 0, and SHALL leave the other slots unchanged.

#### Scenario: No contest project yet
- **GIVEN** no contest project exists
- **WHEN** a visitor opens Work
- **THEN** the Science column shows the science projects in preparation and "No science project is open yet.", and the open count is 0

#### Scenario: No contest open
- **GIVEN** contest projects exist and none is open
- **WHEN** a visitor opens Work
- **THEN** the Science column shows "No detector contests are open yet." and the open count is 0

#### Scenario: Tie across third place
- **GIVEN** a current round whose standings put two volunteers at place 3
- **WHEN** Work's expanded preview is shown
- **THEN** it shows places 1 and 2 and one place 3 with "More programs share this place" linked to the standings

### Requirement: Docs and agent instructions describe entering
The Docs "Detector contests" item SHALL show one of four states (planned, available, no intake, read failed) from the registry and the mirror; a contest whose round 1 is announced SHALL count as available. `src/agents/agents.txt` SHALL carry a dry contest-entry section and a raised `Version:`.

#### Scenario: First contest opens
- **GIVEN** one open contest project with an open round
- **WHEN** a visitor opens `/docs`
- **THEN** the item shows "Submit a detector program by pull request." with "Find a contest on Work"
