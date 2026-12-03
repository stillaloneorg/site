## ADDED Requirements

### Requirement: One manifest per date lists every changed archive file
The archive's nightly workflow SHALL list every path changed on `main` between the head covered by the previous manifest (none for the first) and `main`'s head at the run's start, read as NUL-separated path bytes and leaving out every path under `proofs/`, one line per path sorted by its bytes: the SHA-256 of the blob's bytes at the head and `A` for an added or changed path, or the SHA-256 of its bytes at the base and `D` for a removed one, after a header naming the format, repository, date, base and head, with LF line ends and a final newline. It SHALL stop when the base is not an ancestor of the head. It SHALL write at most one manifest per UTC date and SHALL never overwrite one. A run with no changed path SHALL write no manifest and SHALL still upgrade pending proofs. A failed run SHALL write nothing, and the next run SHALL cover its changes.

#### Scenario: The manifest bytes match the fixture
- **GIVEN** a fixture repository whose base commit has `a.md` and `b.md` and whose head changes `b.md`, removes `a.md`, adds `c/ação.md` and adds `proofs/2026-12-03/manifest.txt`
- **WHEN** `scripts/manifest.ts` runs for the date 2026-12-04
- **THEN** its output equals the fixture manifest byte for byte: the header, then `D` for `a.md` with the base bytes' hash, `A` for `b.md` and for `c/ação.md` written as its UTF-8 bytes, and nothing under `proofs/`

#### Scenario: A day without change writes no stamp and proof-only commits cannot start another
- **GIVEN** a repository whose only commit since the last manifest's head adds an upgraded proof under `proofs/`
- **WHEN** `scripts/manifest.ts` runs
- **THEN** it reports no change and writes no file

#### Scenario: A missed night is covered by the next and a date is stamped once
- **GIVEN** a last manifest covering head H1, a failed run on the next night, two merges since H1, and then a second run on the same date after a third merge
- **WHEN** the following night's run builds its manifest, and the second run that date starts
- **THEN** the following night's manifest has base H1 and lists the paths of both merges, and the second run that date writes no manifest and leaves it unchanged

### Requirement: Proofs live in the archive and are upgraded until confirmed
The workflow SHALL run one at a time per repository, only in `archive-staging` until launch, SHALL stamp each new manifest with the pinned reference client, keep the proof beside it as `manifest.txt.ots` and record its submission time and the calendars that answered in `proofs/<date>/status.json`, SHALL try to upgrade every pending proof each night, each on its own, and SHALL mark a proof confirmed only when the Merkle root it commits to at the named height equals that block header's root from the recorded source, recording height, block time and source. It SHALL commit only the named files, SHALL make no commit when nothing changed, and SHALL put its commits in one pull request touching only `proofs/`, pushed against the branch tip it read. It SHALL never write to `main` directly.

#### Scenario: Status is read from the client's own output
- **GIVEN** recorded outputs of the pinned client for a pending proof with two calendars, for an upgrade that is still pending, and for an upgraded proof with a Bitcoin attestation whose root matches the recorded header
- **WHEN** `scripts/stamp-status.ts` reads them
- **THEN** it keeps `pending` for the first two without failing the run, and writes `confirmed` with the recorded height for the third

### Requirement: The desk mirrors written and confirmed stamps once each
The desk SHALL read the archive's `proofs/` tree at a pinned `main` head once an hour through a read-only token for the environment's archive repository, treating an absent `proofs/` as nothing to mirror, and SHALL, night by night, append through one guarded batch each an E9 `written` keyed `<night>/written` together with the manifest's `A` lines in `stamp_files` when the night's manifest, proof and status are all present and the manifest's SHA-256 matches its status, and an E9 `confirmed` keyed `<night>/confirmed` with height, block time and source when that night's status is confirmed, in the same run as `written` when a night first reaches `main` already confirmed. A manifest naming another repository SHALL be refused. A GitHub failure on a night SHALL write no E9 for that night and SHALL record a failed run. The run SHALL fail with `stamp overdue` while a recently published file has stayed in no manifest for over 60 hours, and with `proof overdue` while a written night has stayed unconfirmed for over 72 hours.

#### Scenario: A night is written once and confirmed later
- **GIVEN** a fake archive whose `main` holds one night's manifest of 60 lines, pending proof and pending status
- **WHEN** the mirror runs twice, the fake proof and status change to confirmed with a height, and the mirror runs again; and, separately, a night that first appears already confirmed
- **THEN** one E9 `written` with `n` = 60 and its 60 `stamp_files` rows exist after the first run and nothing more after the second, and one E9 `confirmed` with the height exists after the third; the second night gets `written` and `confirmed` in one run

#### Scenario: Overlapping mirror runs leave one event per key
- **GIVEN** a night ready to be mirrored
- **WHEN** two mirror runs execute at the same time
- **THEN** exactly one E9 `written` exists and `stamp_files` holds each line once

#### Scenario: Staging reads only archive-staging and a failure shows in R8
- **GIVEN** the staging environment, a fake archive with no `proofs/` folder, and then a fake GitHub that answers 502 to the second of two nights' trees
- **WHEN** the mirror runs on each
- **THEN** every token request names only `archive-staging` with read permission; the first run ends `ok` with nothing written; the second writes the first night's E9 only and records outcome `failed` with a note naming only the status

#### Scenario: A manifest naming another repository is refused
- **GIVEN** a staging archive whose night's manifest says `repository stillaloneorg/archive`
- **WHEN** the mirror runs
- **THEN** no E9 is written and the run records outcome `failed` with the note `stamp manifest`

#### Scenario: A dead stamp is a failure, not idle
- **GIVEN** an E6 written 64 hours ago whose files are in no manifest, while an older night was just written for other files
- **WHEN** the mirror runs and finds no new night
- **THEN** the `stamps` run records outcome `failed` with the note `stamp overdue`

### Requirement: A document is stamped only when every file of its revision is
`stampState` SHALL find the document's latest E6 by its key and return "stamped" only when every file in it matches an `A` line in a confirmed night, each file by its lowest confirmed height, with the highest of those heights and the later night on a tie; `file.yaml` SHALL also match any `A` listing of its path in the night of the document's own files or a later one; `D` lines SHALL never match. Otherwise it SHALL return "pending" with reason `nightly` while a file is unmatched or `bitcoin` while a matching night is only written, each with its start time; and nothing for an unpublished document. A failed read SHALL raise.

#### Scenario: A revision stays pending until every file matches, then shows the latest block across nights
- **GIVEN** a published document whose five own files are in a night first written and then confirmed at height 105, whose `file.yaml` was superseded the same night by a sibling's publication and is listed there only with the sibling's bytes, and an older night confirmed at height 100 listing other files
- **WHEN** `stampState` reads it after each step
- **THEN** it returns pending with reason `bitcoin`, then stamped at height 105

#### Scenario: The lowest confirmed height of each file decides, and a removal never matches
- **GIVEN** a document's file listed in a night confirmed at height 200 and again with the same bytes in a later night still written, another file listed only as `D`, and two nights confirmed at the same height
- **WHEN** `stampState` reads it before and after that file gets an `A` line in a night confirmed at height 200
- **THEN** it returns pending with reason `nightly`, then stamped at height 200 with the later of the two nights

### Requirement: A stranger checks the stamp from a clean checkout
Row 13's verifier SHALL, with `--stamp` and the pinned client installed, find for each of the document's files a manifest with an `A` line of its exact path and SHA-256, preferring a confirmed one, check with `ots info` that the manifest's proof commits to the manifest's SHA-256, that the status names the same SHA-256 and that it is confirmed, and print the `ots verify` command to run; it SHALL exit 2 on a usage error or missing file, else 1 when a hash or digest differs, else 3 when the stamp is pending, else 0.

#### Scenario: The verifier fails on a changed digest and reports pending with its own code
- **GIVEN** the valid fixture document with a confirmed night listing its files, a copy where one byte of the manifest line for `d001.md` differs, a copy whose proof belongs to another manifest, and a copy whose night is still pending
- **WHEN** `verify.ts --stamp` runs on each
- **THEN** it exits 0, 1 (the changed manifest no longer matches its proof), 1 and 3, and prints the pending reason for the last
