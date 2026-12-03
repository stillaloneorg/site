## ADDED Requirements

### Requirement: Each nightly manifest is stamped once on Algorand from a post-quantum account
The archive's nightly workflow SHALL, after the Bitcoin stamp and before its commit, give every `proofs/<date>/manifest.txt` on its branch that has no `algorand.json` one Algorand transaction, oldest date first: a payment of zero from the project's Falcon-1024 account to itself, with a flat fee of 3,000 µAlgo and a note naming the repository, the manifest's path and the SHA-256 of the manifest's bytes, which SHALL equal the `manifest_sha256` of the date's `status.json`. Before sending, it SHALL search the indexer for a confirmed payment from the same account with the same note and record that one instead of sending again, and it SHALL NOT send when the search fails. It SHALL write `proofs/<date>/algorand.json` once, with the network, address, transaction id, confirmed round, the round's block time, the digest, the note, the fee and the signed transaction's bytes, SHALL never overwrite it, and SHALL commit it with the night's other proofs in row 14's pull request.

#### Scenario: A new manifest gets one Algorand stamp
- **GIVEN** a branch with `proofs/2026-12-04/manifest.txt`, its `status.json`, no `algorand.json`, a key for a test account, and a fake TestNet node and indexer that know no such note
- **WHEN** `scripts/algorand-stamp.py` runs for `stillaloneorg/archive-staging`
- **THEN** it submits one payment of zero from the account to itself with fee 3,000, a `pqsig` signature of scheme `f1` and the fixture's note bytes, and writes `algorand.json` with the fake node's transaction id, confirmed round and block time and the signed bytes it sent

#### Scenario: A stamp already on the chain is recorded, not paid twice
- **GIVEN** the same branch and a fake indexer that returns a confirmed payment from the account with that exact note
- **WHEN** the script runs
- **THEN** it submits nothing and writes `algorand.json` from the found transaction with `found_on_chain` true

#### Scenario: A recorded stamp is never sent or rewritten
- **GIVEN** a date whose `algorand.json` exists and a date whose manifest's SHA-256 differs from its `status.json`
- **WHEN** the script runs
- **THEN** it makes no request for the first date, leaves its file byte for byte, and stops at the second with `algorand: manifest digest` without signing

### Requirement: Staging stamps on TestNet and production on MainNet only
The script SHALL choose the network from the repository alone, TestNet for `stillaloneorg/archive-staging` and MainNet for `stillaloneorg/archive`, SHALL stop before signing when the node's `genesis-id` is not that network's or the repository is any other, and SHALL stamp nothing and end well when no key is set.

#### Scenario: Each archive talks only to its own network
- **GIVEN** the repository `stillaloneorg/archive-staging`, a key, and a fake node that reports `genesis-id` `mainnet-v1.0`
- **WHEN** the script runs
- **THEN** it signs nothing, submits nothing, writes nothing and stops with `algorand: wrong network`

#### Scenario: No key, no stamp, no failure
- **GIVEN** a manifest without `algorand.json` and an empty `ALGORAND_STAMP_MNEMONIC`
- **WHEN** the script runs
- **THEN** it prints `algorand: no key, skipped`, makes no request, writes nothing and exits 0

### Requirement: A failed Algorand stamp keeps the Bitcoin proof, is reported and leaks nothing
The script SHALL stop at its first failure with one fixed message and a non-zero exit, keeping the `algorand.json` of dates already finished; the workflow SHALL still commit, push and open row 14's pull request, and SHALL then fail the run. No output of the script SHALL contain any word of the key, a reply body from the node or indexer, or the account's balance. The key SHALL be given to the Algorand step alone and SHALL be written to no file.

#### Scenario: A refused send fails the run after the commit and says nothing secret
- **GIVEN** two dates without `algorand.json`, a fake node that confirms the first send and answers 400 with a body to the second
- **WHEN** the script runs
- **THEN** the first date's `algorand.json` exists, the second's does not, the script exits non-zero with exactly `algorand: send refused`, and neither the 25 words nor the reply body appear in its output

### Requirement: A stranger checks a stamp with public tools
The archive's README SHALL give a recipe that, from a clone of the archive and with only Git, `sha256sum`, `curl` and Python 3, prints a manifest's SHA-256, the transaction's confirmed round, sender and note from a public archival indexer, so that a reader can compare the note's digest with the manifest's, the sender with the project's address named in the README, and the round with `algorand.json`.

#### Scenario: The recipe confirms a staging stamp
- **GIVEN** a clone of `archive-staging` holding a night stamped on TestNet
- **WHEN** someone other than the builder follows the README recipe with the TestNet indexer
- **THEN** the printed note's `sha256` line equals the `sha256sum` output, the sender equals the README's TestNet address, and the round equals `algorand.json`'s
