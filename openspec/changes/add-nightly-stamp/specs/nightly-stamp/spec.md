## ADDED Requirements

### Requirement: One manifest per night lists every changed archive file
The archive's nightly workflow SHALL list every path changed on `main` between the head covered by the previous manifest (none for the first) and `main`'s head at the run, leaving out every path under `proofs/`, one line per path sorted by its UTF-8 bytes: the SHA-256 of the file's bytes at the head and `A` for an added or changed path, or the SHA-256 of its bytes at the base and `D` for a removed one, after a header naming the format, repository, date, base and head, with LF line ends and a final newline. A run with no changed path SHALL write no manifest and SHALL still upgrade pending proofs. A failed run SHALL write nothing, and the next run SHALL cover its changes.

#### Scenario: The manifest bytes match the fixture
- **GIVEN** a fixture repository whose base commit has `a.md` and `b.md` and whose head changes `b.md`, removes `a.md`, adds `c/d.md` and adds `proofs/2026-12-03/manifest.txt`
- **WHEN** `scripts/manifest.ts` runs for the date 2026-12-04
- **THEN** its output equals the fixture manifest byte for byte: the header, then `D` for `a.md` with the base bytes' hash, `A` for `b.md` and `c/d.md`, and nothing under `proofs/`

#### Scenario: A day without change writes no stamp and proof-only commits cannot start another
- **GIVEN** a repository whose only commit since the last manifest's head adds an upgraded proof under `proofs/`
- **WHEN** `scripts/manifest.ts` runs
- **THEN** it reports no change and writes no file

#### Scenario: A missed night is covered by the next
- **GIVEN** a last manifest covering head H1, a failed run on the next night, and two merges since H1
- **WHEN** the following night's run builds its manifest
- **THEN** its base is H1 and it lists the paths of both merges

### Requirement: Proofs live in the archive and are upgraded until confirmed
The workflow SHALL stamp each new manifest with the pinned reference client, keep the proof beside it as `manifest.txt.ots`, upgrade every pending proof each night, record each night's state, calendars that answered, and for a confirmed proof the block height and the block time with its source in `proofs/<date>/status.json`, and SHALL put all of it in one pull request touching only `proofs/`. It SHALL never write to `main` directly and SHALL never change a path outside `proofs/`.

#### Scenario: Status is read from the client's own output
- **GIVEN** `ots info` outputs recorded from the pinned client for a pending proof with two calendars and for an upgraded proof with a Bitcoin attestation
- **WHEN** `scripts/stamp-status.ts` reads them
- **THEN** it writes `pending` with the two calendar URLs, and `confirmed` with the recorded height

### Requirement: The desk mirrors written and confirmed stamps once each
The desk SHALL read the archive's `proofs/` once an hour through a read-only token for the environment's archive repository, and SHALL append, through one guarded batch each, an E9 `written` keyed `<night>/written` together with the manifest's lines in `stamp_files` when a night's manifest is on `main`, and an E9 `confirmed` keyed `<night>/confirmed` with height, block time and its source when that night's status is confirmed. A manifest naming another repository SHALL be refused. A GitHub failure SHALL record a failed run and SHALL write no E9.

#### Scenario: A night is written once and confirmed later
- **GIVEN** a fake archive whose `main` holds one night's manifest, pending proof and pending status
- **WHEN** the mirror runs twice, the fake status changes to confirmed with a height, and the mirror runs again
- **THEN** one E9 `written` and its `stamp_files` rows exist after the first run and nothing more after the second, and one E9 `confirmed` with the height exists after the third

#### Scenario: Overlapping mirror runs leave one event per key
- **GIVEN** a night ready to be mirrored
- **WHEN** two mirror runs execute at the same time
- **THEN** exactly one E9 `written` exists and `stamp_files` holds each line once

#### Scenario: Staging reads only archive-staging and a failure shows in R8
- **GIVEN** the staging environment and a fake GitHub that answers 502 to the directory listing
- **WHEN** the mirror runs
- **THEN** the token request names only `archive-staging` with read permission, the `stamps` run records outcome `failed` with a note naming only the status, and no E9 is written

#### Scenario: A dead stamp is a failure, not idle
- **GIVEN** an E6 written 40 hours ago and no E9 `written` since
- **WHEN** the mirror runs and finds no new night
- **THEN** the `stamps` run records outcome `failed` with the note `stamp overdue`

### Requirement: A document is stamped only when every file of its revision is
`stampState` SHALL return "stamped" with the latest block among confirmed nights only when every file in the document's latest E6 is listed with the same path and SHA-256 in a confirmed night, except that `file.yaml` may match any listing of its path in a night at or after the E6's; otherwise "pending" with reason `nightly` while a file is unlisted or `bitcoin` while a listing night is only written; and nothing for an unpublished document. A failed read SHALL raise.

#### Scenario: A revision stays pending until every file matches, then shows the latest block across nights
- **GIVEN** a published document whose five own files are in a night confirmed at height 100 and whose `file.yaml` is listed only in a later night, first written and then confirmed at height 105
- **WHEN** `stampState` reads it after each step
- **THEN** it returns pending with reason `bitcoin`, then stamped at height 105

#### Scenario: Two nightly manifests can verify against the same Bitcoin block
- **GIVEN** two nights both confirmed at height 200 covering a document's files between them
- **WHEN** `stampState` reads it
- **THEN** it returns stamped at height 200 with the later night

### Requirement: A stranger checks the stamp from a clean checkout
Row 13's verifier SHALL, with `--stamp`, find for each of the document's files a manifest listing its exact SHA-256, check that the manifest's proof commits to the manifest's SHA-256 and that its status is confirmed, and print the `ots verify` command to run; it SHALL exit 0 when all hold, 1 when a hash or digest differs, 2 on a usage error or missing file, and 3 when the stamp is pending.

#### Scenario: The verifier fails when one byte of a listed file changes and reports pending with its own code
- **GIVEN** the fixture document with a confirmed night listing its files, a copy where one byte of `d001.md` differs, and a copy whose night is still pending
- **WHEN** `verify.ts --stamp` runs on each
- **THEN** it exits 0, 1 and 3, and prints the pending reason for the last
