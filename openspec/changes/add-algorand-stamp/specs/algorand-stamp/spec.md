## ADDED Requirements

### Requirement: Each recent nightly manifest is stamped once on Algorand from a post-quantum account
After the Bitcoin stamp and before its commit, the archive's nightly workflow SHALL stamp each `proofs/<date>/manifest.txt` on its branch that has no `algorand.json`, under these rules:

- **When.** Only inside row 14's nightly run: one stamping run a night at launch, with no schedule of its own.
- **Which dates.** Only dates within the last 7 UTC days, oldest first, and at most 7 in one run.
- **The digest.** The stamp SHALL carry the SHA-256 of the manifest's bytes, never a Git commit hash alone, and that SHA-256 SHALL equal the `manifest_sha256` of that date's `status.json`.
- **The transaction.** One payment of zero from the project's Falcon-1024 account to itself, with:
  - a flat fee of 3,000 µAlgo;
  - a validity window of 20 rounds;
  - a lease equal to the SHA-256 of the note;
  - no close-to and no rekey;
  - a note naming the repository, the manifest's path and that SHA-256.
- **Before sending.**
  - It SHALL search the indexer for that account's payments with the note's base64 prefix, reading every page.
  - If one has exactly that note, that sender and receiver, amount zero and a `pqsig` signature, it SHALL record that payment instead of sending.
  - It SHALL NOT send when any reply of the search is not a success.
  - It SHALL NOT send when the balance is below the minimum balance plus one fee.
- **After sending.** It SHALL wait until the transaction is confirmed or its last valid round has passed.
- **The record.** It SHALL write `proofs/<date>/algorand.json` once and never overwrite it, and SHALL commit it with the night's other proofs in row 14's pull request. The file holds:
  - the network and its genesis hash;
  - the address and the transaction id;
  - the confirmed round and the round's time;
  - the digest and the note;
  - the transaction's unsigned canonical bytes;
  - the transaction's Merkle proof and the block header.
- **The proof check.** It SHALL check that the Merkle proof leads to the header's transaction commitment before it writes the file.

#### Scenario: A new manifest gets one Algorand stamp
- **GIVEN** a branch with `proofs/2026-12-04/manifest.txt`, its `status.json` and no `algorand.json`; a key and address for a test account; and a fake TestNet node and indexer that know no such note
- **WHEN** `scripts/algorand-stamp.py stamp proofs` runs for `stillaloneorg/archive-staging`
- **THEN** it submits one payment of zero from the account to itself. The payment has fee 3,000 with a flat fee, a 20-round window, the note's SHA-256 as lease, a `pqsig` signature of scheme `f1` and the fixture's note bytes
- **AND** it writes `algorand.json` with the fake node's transaction id, round, proof and header

#### Scenario: A stamp already on the chain is recorded, not paid twice
- **GIVEN** the same branch and a fake indexer whose second page returns a confirmed payment from the account with that exact note, while its first page holds a payment to the account from another sender with the same note
- **WHEN** the script runs
- **THEN** it submits nothing and writes `algorand.json` from the found transaction, with that transaction's id, round, proof and header

#### Scenario: A failed search sends nothing
- **GIVEN** a manifest without `algorand.json` and a fake indexer that answers 500
- **WHEN** the script runs
- **THEN** it signs nothing, submits nothing, writes nothing and stops with `algorand: indexer unavailable`

#### Scenario: A recorded stamp is never sent or rewritten
- **GIVEN** a date whose `algorand.json` exists, and a date whose manifest's SHA-256 differs from its `status.json`
- **WHEN** the script runs
- **THEN** it makes no request for the first date and leaves its file byte for byte
- **AND** it stops at the second with `algorand: manifest digest`, without signing

#### Scenario: Old dates are left to Bitcoin
- **GIVEN** nine dates without `algorand.json`, two of them older than 7 days
- **WHEN** the script runs with a fake node that confirms every send
- **THEN** it stamps only the seven recent dates, oldest first, and prints that 2 older dates were left

### Requirement: Staging stamps on TestNet and production on MainNet only, with the repository's own key
The script SHALL choose the network from the repository alone: TestNet for `stillaloneorg/archive-staging` and MainNet for `stillaloneorg/archive`. It SHALL stop before signing when:

- the repository is any other;
- the node's genesis id or genesis hash is not that network's pinned value;
- the address derived from the key is not the repository's `ALGORAND_STAMP_ADDRESS`.

It SHALL sign with the pinned genesis hash. When the address and the key are both unset, it SHALL stamp nothing and end well. When only one of them is set, it SHALL fail with a fixed message.

#### Scenario: Each archive talks only to its own network
- **GIVEN** the repository `stillaloneorg/archive-staging`, its key and address, and a fake node that reports `genesis-id` `testnet-v1.0` with MainNet's genesis hash
- **WHEN** the script runs
- **THEN** it signs nothing, submits nothing, writes nothing and stops with `algorand: wrong network`

#### Scenario: A key from another account is refused
- **GIVEN** the repository `stillaloneorg/archive-staging`, an address variable, and a key whose derived address is different
- **WHEN** the script runs
- **THEN** it makes no request and stops with `algorand: wrong key`

#### Scenario: Not set up, no stamp, no failure
- **GIVEN** a manifest without `algorand.json`, and neither `ALGORAND_STAMP_MNEMONIC` nor `ALGORAND_STAMP_ADDRESS` set
- **WHEN** the script runs
- **THEN** it prints `algorand: not set up, skipped`, makes no request, writes nothing and exits 0

#### Scenario: A deleted key is reported
- **GIVEN** `ALGORAND_STAMP_ADDRESS` set and `ALGORAND_STAMP_MNEMONIC` empty
- **WHEN** the script runs
- **THEN** it makes no request, writes nothing and exits non-zero with `algorand: key missing`

### Requirement: A failed Algorand stamp keeps the Bitcoin proof, is reported and leaks nothing
The script SHALL stop at its first failure with one fixed message and a non-zero exit, and keep the `algorand.json` of dates already finished. The workflow SHALL still commit, push and open row 14's pull request, and SHALL then fail the run.

No output of the script SHALL contain:

- any word of the key;
- a reply body from a node or an indexer;
- a traceback;
- the account's balance.

The key SHALL be given only to the step that stamps, and that step SHALL run only after the Algorand tests passed in the same run. It SHALL run the script, its interpreter and its packages from outside the working tree, the script copied from the default branch, never from the proof branch, and SHALL write the key to no file.

#### Scenario: A refused send fails the run after the commit and says nothing secret
- **GIVEN** two dates without `algorand.json`, and a fake node that confirms the first send and answers the second with 400 and a body
- **WHEN** the script runs
- **THEN** the first date's `algorand.json` exists and the second's does not
- **AND** the script exits non-zero with exactly `algorand: send refused`
- **AND** neither the 25 words nor the reply body appear in its output

#### Scenario: A send that never lands is final
- **GIVEN** a manifest without `algorand.json` and a fake node that accepts the send but never confirms it, while its round passes the transaction's last valid round
- **WHEN** the script runs
- **THEN** it writes nothing and stops with `algorand: not confirmed`

### Requirement: A stranger checks a stamp with one command
The archive SHALL hold `scripts/algorand-check.py`, which uses Python's standard library only. Given a date's directory, it SHALL check offline that:

- the manifest's SHA-256 equals the record's digest and the note's `sha256` line;
- the note names this repository and this manifest;
- the stored transaction hashes to the transaction id and contains the note;
- the Merkle proof leads from that transaction to the stored header's transaction commitment.

Online, it SHALL then check:

- that one archival node's header for that round equals the stored header;
- that one archival indexer shows the transaction signed by the recorded address with `pqsig` scheme `f1`.

The network SHALL come from the record. The default hosts SHALL be replaceable with `--node` and `--indexer`. It SHALL exit 0 only when every check passes, and 3 when the offline checks pass and no node answers.

The archive's README SHALL say that the signature on the chain is post-quantum and that the key's custody is only as strong as GitHub's, and no text of this change SHALL claim more.

#### Scenario: The check confirms a staging stamp
- **GIVEN** a clone of `archive-staging` holding a night stamped on TestNet
- **WHEN** someone other than the builder runs `python3 scripts/algorand-check.py proofs/<that date>`
- **THEN** every check prints as passed, the round's time is printed in UTC, and it exits 0

#### Scenario: A changed manifest fails the check offline
- **GIVEN** a recorded night whose `manifest.txt` has one byte changed, and no network
- **WHEN** the check runs
- **THEN** it reports the manifest's digest as different and exits 1 without asking any node
