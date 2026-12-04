## MODIFIED Requirements

### Requirement: Proofs live in the archive and are upgraded until confirmed
The workflow SHALL run one at a time per repository, only in `archive-staging` until launch, SHALL stamp each new manifest with the pinned reference client, keep the proof beside it as `manifest.txt.ots` and record its submission time and the calendars that answered in `proofs/<date>/status.json`, SHALL try to upgrade every pending proof each night, each on its own, and SHALL mark a proof confirmed only when the Merkle root it commits to at the named height equals that block header's root from the recorded source, recording height, block time and source. It SHALL commit only the named files, SHALL make no commit when nothing changed, and SHALL put its commits in one pull request touching only `proofs/`, pushed against the branch tip it read. It SHALL never push to `main`; the workflow SHALL change `main` only by merging that pull request.

#### Scenario: Status is read from the client's own output
- **GIVEN** recorded outputs of the pinned client for a pending proof with two calendars, for an upgrade that is still pending, and for an upgraded proof with a Bitcoin attestation whose root matches the recorded header
- **WHEN** `scripts/stamp-status.ts` reads them
- **THEN** it keeps `pending` for the first two without failing the run, and writes `confirmed` with the recorded height for the third

## ADDED Requirements

### Requirement: The stamp workflow merges only its own proofs pull request, unless paused
At the end of a run whose earlier steps that do not continue on error all succeeded, and only while the repository variable `STAMP_MERGE_PAUSED` is empty or unset, the workflow SHALL merge the one open pull request from this repository's `stamp/nightly` into `main` with a merge commit, the operator's `Signed-off-by:` line in its body and its head pinned, only when that pull request was opened by GitHub Actions, its head is the commit the run pushed or read, and the changes it brings against `main` are not empty and are only additions or changes of regular files named `manifest.txt`, `manifest.txt.ots`, `status.json` or `algorand.json` directly under `proofs/<YYYY-MM-DD>/`. It SHALL check those changes with `main`'s copy of `scripts/stamp-status.ts`. It SHALL make at most one merge call a run. While paused, or when no such pull request is open, it SHALL merge nothing and SHALL NOT fail the run. When any other condition fails, or GitHub refuses the merge, it SHALL leave the pull request open, merge nothing and fail the run with a fixed line that names no file or value. It SHALL NOT wait for or approve "Verify archive" on that pull request.

#### Scenario: A green night merges its own pull request
- **GIVEN** a night that writes a manifest, its proof and `status.json`, with no open pull request, and a document merged to `main` by the site during the run
- **WHEN** the run reaches the merge step
- **THEN** the pull request it opened is merged with a merge commit titled "Stamp proofs (#n)" at the head the run pushed, and the next run, finding no open pull request, starts `stamp/nightly` again from `main`

#### Scenario: Anything but proof files is never merged
- **GIVEN** an open stamp pull request to which a commit changing `scripts/verify.ts`, deleting a `status.json` that is on `main`, or adding a symbolic link named `status.json`, was added
- **WHEN** a green run reaches the merge step
- **THEN** `proofs-only` refuses, the run fails with `stamp merge: not proofs only`, and the pull request stays open

#### Scenario: A moved head or a pull request opened by a person is never merged
- **GIVEN** a stamp pull request whose head is not the commit the run pushed or read, one whose head moves after that check, or one opened by a person from `stamp/nightly`
- **WHEN** the run reaches the merge step
- **THEN** nothing is merged, the run fails with `stamp merge: head moved`, `stamp merge: refused` or `stamp merge: pull request`, and the pull request stays open

#### Scenario: A paused night opens but does not merge, and the first unpaused run merges
- **GIVEN** `STAMP_MERGE_PAUSED` set to `on` on a night with a new manifest
- **WHEN** that run ends, the variable is deleted, and a run with nothing new starts
- **THEN** the first run opens the pull request, skips the merge and does not fail for it, and the second run merges it at the tip it read

#### Scenario: A failed Bitcoin stamp is not merged that night
- **GIVEN** a night whose Bitcoin stamp gets too few calendar answers, so the commit step commits the upgrades and exits with failure
- **WHEN** the run ends, and the next night's run is green
- **THEN** the merge step does not run that night, and the next night merges both nights' commits

#### Scenario: An Algorand failure does not hold the Bitcoin proofs
- **GIVEN** a night whose Algorand stamp step fails while the Bitcoin stamp and the commit step succeed
- **WHEN** the run ends
- **THEN** the pull request is merged, and the last step then fails the run
