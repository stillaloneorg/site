## Context

This change stamps row 14's nightly manifest on Algorand once a night, from a post-quantum account. Row 14 (`add-nightly-stamp`, approved with (a) on its five questions, P126) writes `proofs/<date>/manifest.txt` in the archive with a nightly GitHub workflow, stamps it on Bitcoin with the OpenTimestamps client and opens one pull request that Fred merges. Its site half is on `main` (`a5e41b3`). Its archive half is four patches, not yet applied, for the recreated `archive-staging` (row 14 task 7.1; `14-panel/prompts/review-fixes/build-add-nightly-stamp-archive/`). This change adds steps to that workflow. Facts come from:

- `08-brainstorm/algorand-stamp-research.md`, read 2026-12-03 from primary pages only and cited as R1 to R7;
- row 14's design at first on `feat/add-nightly-stamp` (`16f83b5`); this text was checked on 2026-12-04 against row 14 as merged: `main` at `a5e41b3` (`openspec/changes/add-nightly-stamp/`, `docs/nightly-stamp-cost.md`, decisions 185 to 188) and the four archive patches, whose `stamp.yml` is the one patch `0004` leaves (Row 14 as merged, below);
- `main` at `a360505`;
- the Algorand engineer's reply, pasted by Fred (P191).

| Fact | Where | Consequence here |
| --- | --- | --- |
| Native Falcon-1024 accounts (`pqsig`, scheme `f1`) have been on MainNet since consensus v42, round 64,318,659, 2026-08-22. The logic-signature route and its 4-transaction group are superseded | R1, research section 0 [verified; measured] | One ordinary transaction per stamp, signed with Falcon-1024 (D-3) |
| A Falcon-signed transaction's minimum fee is 3,000 µAlgo. The minimum balance is 100,000 µAlgo. A note of up to 1,024 bytes adds nothing. Under congestion, the node's threshold is the fee per byte times the whole signed transaction's length | R2 [verified] | 0.003 ALGO a stamp at a flat fee [estimated until the TestNet run measures the fee paid, task 5.2]; a congested night is refused and retried (D-5, Risks) |
| The Python SDK sets the fee per byte unless `flat_fee` is set; its own Falcon example sets `flat_fee = True` and `fee = 3000` | `py-algorand-sdk` v2.12.0 `transaction.py` and `examples/falcon.py` [verified by the Grok review; same example as R1 1.17] | `flat_fee=True`, fee 3,000, suggested fee ignored (D-5) |
| A zero-ALGO payment to oneself with the digest in its note is the smallest stamp; a box needs an application and costs minimum balance per byte | R3 [verified; computed] | The note (D-2, Question 2) |
| The Python SDK 2.12 signs with `Falcon1024AlgorandSigner`; the key comes from `mnemonic.to_pq_seed(words, b"f1")` and `algorand_falcon.falcon1024.Signer.generate(seed)`; 25 words for 32 random bytes come from `mnemonic.from_master_derivation_key` | R1 1.17, 1.18 [verified] | The key is made and used by the same Python code; no algokey, no node software on Fred's Mac (D-3) |
| An algod node gives a transaction's Merkle proof in its block (`GET /v2/blocks/{round}/transactions/{txid}/proof`: `idx`, `proof`, `stibhash`, `treedepth`, `hashtype` `sha512_256`); a leaf is SHA512-256("TL" ‖ txid ‖ stibhash) | R3 3.11 [verified]; free MainNet endpoint answered today [measured]; go-algorand `data/bookkeeping/txn_merkle.go`, `protocol/hash.go` [verified] | Git keeps the proof and the block header, so the stamp can be checked against the block without an indexer (D-6, D-7) |
| Nodely's free algod and indexer endpoints are archival, need no token and have no SLA. From 2027-01-01 they allow 128,000 requests a day and 5 a second for scripts. The indexer's `note-prefix` takes standard base64 and is a prefix match; results come in pages (`next`) | R3 3.6, 3.9, R4 [verified]; base64 required, by a live call [verified by the Grok review] | Strict match, all pages read (D-5) |
| GitHub schedules can be delayed or dropped at busy times; the shortest interval is 5 minutes; secrets are redacted in logs, "not guaranteed" | R5 [verified] | Row 14's 02:30 run is off the hour; the key is read by one step, which runs code from the default branch (D-5) |
| An Algorand engineer advised a GitHub Actions schedule for a regular frequency, and a small server only for a stamp per event | P161 | GitHub Actions (Question 1, answered) |
| The engineer's reply: the archive is a Git repository; a GitHub Actions job in it stamps on chain; the key is kept in GitHub's secrets and signs there; "you are PQ as long as the full GitHub infra is PQ". He suggested stamping the commit hash that lands on `main`, on each merge | P191 (pasted by Fred) | Where it runs and where the key lives is settled as this design's default (Question 1). His caveat is stated wherever the stamp is described (D-3, Risks, task 4.5). The manifest's SHA-256 is stamped, not the commit hash (D-1); one stamp a night at launch (The end goal) |
| The engineer did not answer whether `algorand-falcon` 0.1.0 with the Python SDK is the right way to sign from a native Falcon account in an unattended job | P171, P191 | An assumption, proven on TestNet before MainNet (task 5.5) |
| Row 14 writes one manifest per UTC date, once. It upgrades every pending proof each night and commits only named files under `proofs/` on `stamp/nightly`; one pull request carries every unmerged night. With no open pull request it restarts `stamp/nightly` from `main`. It has no secret. The desk mirrors a night's `manifest.txt`, `manifest.txt.ots` and `status.json` until the night is confirmed, and reads nothing else | row 14 `design.md` D-1 to D-6 | `algorand.json` sits beside them; the desk is unchanged (What this changes in row 14) |
| Row 14's workflow as merged does its D-4 steps 1 to 6 in ONE shell step ("Upgrade and submit nightly proofs"), after a checkout of `main` with `persist-credentials: false`, a `.ots` virtual environment and `node --test` of three named test files. That step first copies `main`'s `scripts/` to `$RUNNER_TEMP/scripts` and runs only that copy. When the Bitcoin stamp fails, it deletes that date's `manifest.txt` and `.ots` before committing. The job runs only when `github.repository == 'stillaloneorg/archive-staging'`, on `ubuntu-24.04` | archive patches `0002`, `0004` | The Algorand steps go between two halves of that step (D-5). A night without a Bitcoin stamp has no manifest, so it gets no Algorand stamp either |
| The Roadmap promises "Every night, the fingerprint of everything added to the record is written to Algorand" and "1 ALGO pays for hundreds of stamps" | `src/pages/roadmap.tsx`, `strengthen-algorand-roadmap` (P147) | Built as promised; 1 / 0.003 = 333 stamps per ALGO [computed] |

## Goals / Non-Goals

Goals:

- Every recent manifest row 14 writes gets one Algorand transaction from the project's post-quantum account, with the manifest's SHA-256 in its note.
- Git keeps everything needed to check that the note was in a block at a given time: the transaction, its Merkle proof and the block header.
- Staging uses TestNet only and production MainNet only.
- The key appears in no file, log or page.
- A newcomer checks a stamp with one command.

Non-goals:

- More than one stamp a night, or a stamp per document or per event (The end goal).
- The desk knowing about the stamp, or any page showing it (Question 5; the Document page's icon is row 16's).
- A donation address (row 28).
- A logic signature or an application.
- MainNet before launch.

## Decisions

### D-1. What is stamped

The SHA-256 of each `proofs/<date>/manifest.txt`, which is the digest row 14's Bitcoin proof commits to and its `status.json` records as `manifest_sha256`. There is no new digest. Each manifest gets one Algorand stamp. A date without a manifest gets none, and a manifest more than 7 days old when first seen gets none (D-5 step 4).

The manifest lists every changed archive file with the SHA-256 of its bytes (row 14 D-3), so each document is provable on its own from the first night: its files' hashes are lines of a manifest whose digest is on the chain. The engineer suggested the Git commit hash alone (P191); it is not what is stamped, because Git's commit hash is SHA-1 (row 14 D-3: the archive uses SHA-1 object ids [estimated: GitHub's default object format; row 14's build did not record it]). Were it SHA-256, the manifest would still be stamped, since it carries each file's own hash. The manifest names the commit it covers on its `head` line, so that hash is inside what is stamped.

### D-2. The transaction

The transaction has these fields:

- a payment from the project's address to itself, amount 0;
- `flat_fee` with a fee of 3,000 µAlgo;
- a validity window of 20 rounds;
- the lease set to the SHA-256 of the note;
- the network's genesis hash pinned (D-4);
- no close-to and no rekey;
- the note below.

The note is UTF-8 with LF line ends and a final newline:

```
stillalone-stamp 1
repository stillaloneorg/archive-staging
manifest proofs/2026-12-04/manifest.txt
sha256 <64 lowercase hex>
```

`repository` is `GITHUB_REPOSITORY`. The note is 172 bytes for `archive-staging` and 164 for `archive` [computed], under the 1,024 that add no fee [verified: R3 3.1]. The words are plain, as everything stored or exchanged must be (invariant 11).

The fee is never taken from the node's suggestion: suggested params report a minimum of 1,000, which would underpay a Falcon transaction [verified by the Grok review]. A congested network that asks for more refuses the transaction, and a later run tries again (Risks).

The lease makes the network refuse a second transaction with the same sender and lease until the window ends [verified: R3, transactions reference "Lease"]. The short window makes "not confirmed" final within about a minute [computed: 20 rounds × about 2.9 s a round, the figure Question 2 uses; measured at task 5.2].

### D-3. The account and the key

- **The account.** A new native Falcon-1024 account (`f1`), used for nothing but stamps.
- **Made by the same code that signs.** `scripts/algorand-stamp.py new-key` draws 32 random bytes and prints their 25 words (`mnemonic.from_master_derivation_key`) and the address (`to_pq_seed(words, b"f1")`, `Signer.generate`, `Falcon1024AlgorandSigner`), and writes nothing. `scripts/algorand-stamp.py address` reads the words at a hidden prompt and prints the address, so Fred can check a paper copy. Making the key with the code that signs removes any doubt about two tools deriving the same address (research 1.21) and spares Fred Algorand's node software.
- **Where the key lives.** The words are the GitHub Actions secret `ALGORAND_STAMP_MNEMONIC`. The address is a repository variable, `ALGORAND_STAMP_ADDRESS`, which is not secret. `archive-staging` holds the TestNet pair; `archive` holds the MainNet pair at launch. The step derives the key in memory and writes it nowhere. The engineer confirmed this place (P191).
- **What is post-quantum, and what is not.** The signature on the chain is post-quantum (Falcon-1024). The key's custody is only as strong as GitHub's: in the engineer's words, "you are PQ as long as the full GitHub infra is PQ" (P191). No text of this change, in the archive or anywhere else, claims more than that.
- **The signing library is an assumption.** That `py-algorand-sdk` 2.12.x with `algorand-falcon` 0.1.0 is the right way to sign from a native Falcon account in an unattended job was asked of the engineer and not answered (P171, P191). The TestNet run proves it before any MainNet step (task 5.5).
- **Why the words, not a key file.** algokey's key-file format is not documented (R1) [not found].
- **Packages.** `py-algorand-sdk` 2.12.x and `algorand-falcon` 0.1.0 go in their own file, `scripts/algorand-requirements.txt`, with every dependency's hash. They are installed in their own virtual environment, `$RUNNER_TEMP/algorand`, outside the working tree, so neither the OpenTimestamps client's packages nor a failed install touch the other (D-5).

### D-4. Networks: TestNet for staging, MainNet for production only

| Repository | Network | `genesis-id` | `genesis-hash` [measured 2026-12-03] | algod | indexer |
| --- | --- | --- | --- | --- | --- |
| `stillaloneorg/archive-staging` | TestNet | `testnet-v1.0` | `SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=` | `https://testnet-api.4160.nodely.dev` | `https://testnet-idx.4160.nodely.dev` |
| `stillaloneorg/archive` | MainNet | `mainnet-v1.0` | `wGHE2Pwdvd7S12BL5FaOP20EGYesN73ktiC1qzkkit8=` | `https://mainnet-api.4160.nodely.dev` | `https://mainnet-idx.4160.nodely.dev` |

The script chooses the network from `GITHUB_REPOSITORY` alone. It reads `GET /v2/transactions/params` and stops before signing unless both the id and the hash match. It signs with the pinned hash, never the node's, and stops for any other repository. The key's address must equal the repository's `ALGORAND_STAMP_ADDRESS`, so MainNet words pasted into staging stop the run (`algorand: wrong key`).

**Why TestNet for staging, not nothing and not MainNet:**

- Staging must exercise the whole path before real ALGO is spent: the key, the Falcon signature, the fee, the note, the lookup, the proof and the check. TestNet ALGO is free [verified: research R5, TestNet line].
- Stamping staging's invented documents on MainNet would spend Fred's ALGO on a record that is not the project's.
- Staging and production never share an account or a key, as they never share a database, a bucket or a repository (invariant 9).

### D-5. The steps in row 14's run

Row 14's merged workflow does its D-4 steps 1 to 6 in one shell step, "Upgrade and submit nightly proofs" (Row 14 as merged). The build splits that step in two:

- **The first half** ends after the Bitcoin stamp and its removal of a failed date's files (D-4 steps 1 to 4; lines 35 to 58 of `stamp.yml` as patch `0004` leaves it). A handled Bitcoin failure only sets `STAMP_FAILED`, so the first half still ends well. Any other error fails it, and every later step is skipped, as row 14's one step stops today; the run is then red already.
- **The second half** does steps 5 and 6: staging the named files, the commit, the push, the pull request and row 14's own failure, whose `exit 1` stays its last line. It begins with the values the first half sets, passed through `$GITHUB_ENV`: `OPEN`, `LEASE` (even when empty) and `STAMP_FAILED`. `DATE` is there already.
- **Both halves** keep row 14's `shell: bash`, `set -euo pipefail` and, in their own `env`, `GH_TOKEN` and `REPOSITORY`. The second half defines `auth_git` again.

Three steps are added. Each is marked to continue on error and has a time limit, 3, 2 and 5 minutes [chosen: together half of row 14's 20-minute job; measured at the staging run, task 5.2], so a stalled install or node cannot use up the time the Bitcoin push needs:

1. **Setup**, with no secret, after row 14's `.ots` install and while the working tree is still the `main` checkout. It creates the virtual environment `$RUNNER_TEMP/algorand`, outside the working tree, from `scripts/algorand-requirements.txt` with `--require-hashes`.
2. **Tests**, with no secret, right after row 14's tests: `"$RUNNER_TEMP/algorand/bin/python" -m unittest discover -s scripts -p 'test_algorand_*.py'`. A failed setup fails this step too.
3. **Stamp**, between the two halves, the only step given `ALGORAND_STAMP_MNEMONIC`, and run only when the tests step's outcome is `success`, so a failed setup or test never reaches the key: `"$RUNNER_TEMP/algorand/bin/python" "$RUNNER_TEMP/scripts/algorand-stamp.py" stamp proofs`, run in the proof branch's working tree. `$RUNNER_TEMP/scripts` is the copy of `main`'s scripts that row 14's first half makes before it checks out `stamp/nightly`. The interpreter, its packages and the script all live outside the working tree, so nothing from the proof branch, which is only data here, runs with the key. Row 14's checkout keeps no token (`persist-credentials: false`), and this step is given none. A step stopped at its limit after sending is found by the next run's search (step 5.2).

After row 14's push and pull request, a last step fails the run when any of the three has the outcome `failure`, and GitHub sends Fred its failed-run notice. It reads each step's `outcome`, because a step that continues on error keeps the `conclusion` `success`. Row 14's staging of named files includes `algorand.json` too, so a night whose only change is a new `algorand.json` is still committed.

`stamp` does this:

1. **Setup state.**
   - Neither the address variable nor the key is set: it prints `algorand: not set up, skipped` and ends well. This is the state before Fred sets up a network, so building this change first is safe.
   - The address is set and the key is not: `algorand: key missing`. Deleting the secret by mistake cannot leave a set-up repository silently unstamped.
   - The key is set and the address is not: `algorand: address missing`.
2. **Network and key**, as D-4. It prints `algorand: address <address>`, which is public.
3. **Catch-all.** Every error of `stamp`, from its first line (steps 1 and 2 included), is caught at the top and printed as one of the fixed messages below. The script never prints a traceback. Words that do not parse end as `algorand: wrong key`, since the parser's own error can quote a word.
4. **Dates.** It takes each `proofs/<date>/manifest.txt` on the branch with no `algorand.json` beside it, oldest first, keeping only dates within the last 7 UTC days and at most 7 of them. It prints the count of older dates left with their Bitcoin proof only. This caps a night's spending at 0.021 ALGO [computed: 7 × 0.003] and keeps the first run from stamping the archive's history.
5. **For each date:**
   1. **Digest.** The SHA-256 of the manifest's bytes must equal `status.json`'s `manifest_sha256`; otherwise the step stops with `algorand: manifest digest`.
   2. **Look before sending.** An indexer search with `address=<address>`, `address-role=sender`, `tx-type=pay` and `note-prefix=<base64 of the note>`, reading every page.
      - A match must have exactly the note's bytes, the project's address as sender and receiver, amount 0, no close-to, no rekey and a `pqsig` signature.
      - A found match goes to step 5.5 without sending.
      - Any reply other than 200 stops the step with `algorand: indexer unavailable`. It never sends blind.
   3. **Balance.** `GET /v2/accounts/<address>`: below 103,000 µAlgo (the minimum balance plus one fee [computed: 100,000 + 3,000]), it stops with `algorand: low balance`, and the balance is not printed.
   4. **Send and wait.** It builds and signs the transaction of D-2 and computes its id locally, then submits it. It waits with `GET /v2/status/wait-for-block-after/<round>` and `GET /v2/transactions/pending/<txid>` until the transaction is confirmed or the node's round passes its last valid round. A lost submit reply is handled the same way, because the id is known. If the window ends unconfirmed, the transaction can never be confirmed, and the step stops with `algorand: not confirmed`. A later run may send again safely.
   5. **Record.** It reads the block header (`GET /v2/blocks/<round>?header-only=true`) and the proof (`GET /v2/blocks/<round>/transactions/<txid>/proof`). It checks the proof against the header (D-7, step 3), then writes `algorand.json` (D-6) to a temporary file beside it and renames it into place, so a stopped step never leaves half a record, and never overwrites one. The found and the sent paths write the same record.
6. **Fixed messages.** `algorand: wrong network`, `algorand: wrong key`, `algorand: unknown repository`, `algorand: manifest digest`, `algorand: indexer unavailable`, `algorand: node unavailable`, `algorand: low balance`, `algorand: send refused`, `algorand: not confirmed`, `algorand: proof`, `algorand: failed`. No message holds a reply body, a note, a balance or any word of the key.

**What a lost commit costs.** When a run sends and then loses its push, the next run starts from `stamp/nightly` as last pushed, or from `main` when no pull request is open. Neither holds that date's manifest, so row 14's next manifest covers both nights (row 14 D-2). The orphaned stamp is on the chain, cost 0.003 ALGO [estimated, task 5.2], and no file names it. This is accepted: it is rare and cheap, and Bitcoin is unaffected.

**A stale search.** When a transaction confirms and the step stops before writing `algorand.json`, only the next run's search prevents a second payment. An indexer that lags behind that round would let it pay again: two valid stamps of the same manifest, one recorded, 0.003 ALGO more [estimated, task 5.2]. This is accepted for the same reasons.

**Ordinary retries.** An empty account fails the run every night until it is topped up, while Bitcoin goes on. A congested night is retried the next night, within the 7-day window.

### D-6. `proofs/<date>/algorand.json`

It is written once and never changed, in the same commit as the night's other proofs:

```json
{
  "network": "testnet-v1.0",
  "genesis_hash": "SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=",
  "address": "<58 characters>",
  "txid": "<52 characters>",
  "round": 69900000,
  "round_time": "2026-12-04T02:32:10Z",
  "manifest_sha256": "<64 hex>",
  "note": "stillalone-stamp 1\nrepository stillaloneorg/archive-staging\nmanifest proofs/2026-12-04/manifest.txt\nsha256 <64 hex>\n",
  "transaction": "<base64 of the transaction's canonical bytes, unsigned>",
  "proof": {"hashtype": "sha512_256", "idx": 0, "treedepth": 3, "stibhash": "<base64>", "proof": "<base64>"},
  "header": {"rnd": 69900000, "ts": 1796344330, "gh": "<base64>", "txn": "<base64>", "prev": "<base64>"}
}
```

- **`transaction`** gives the id: SHA512-256("TX" ‖ these bytes), encoded in base32. On the found path the SDK rebuilds it from the indexer's fields, and it is kept only if its id equals the found one.
- **`proof` and `header`** are the node's replies. `header` keeps the fields the check reads and the previous block's hash, as returned.
- **`round_time`** is the header's `ts` in UTC.
- **Size.** About 2.5 KB a night and 0.9 MB a year [estimated: the fields above].
- **No signed bytes.** What a stamp proves is time, and the transaction, its proof and the header prove it. The signature's scheme is checked on the chain (D-7, step 5).
- This file in Git is the proof (invariant 1). The chain is where a stranger confirms the header, and no database holds the file.

### D-7. The stranger's check

The archive's README gets one command, beside row 14's recipe. It needs Git and Python 3 and nothing to install:

```
git clone https://github.com/stillaloneorg/archive && cd archive
python3 scripts/algorand-check.py proofs/2026-12-04
```

`scripts/algorand-check.py` uses Python's standard library only. It prints each check and exits 0 when all pass:

1. **The manifest.** The manifest's SHA-256 equals `manifest_sha256` and the note's `sha256` line, and the note's `repository` and `manifest` lines name this repository and this file.
2. **The transaction.** `transaction` hashes to `txid`, and the note's bytes are in it.
3. **The proof.** Starting from SHA512-256("TL" ‖ txid ‖ `stibhash`) and walking `proof` by `idx` gives the header's `txn` commitment [estimated: the inner-node rule ("MA" ‖ left ‖ right) is read from go-algorand at build and checked on a recorded proof, task 3.1]. Checks 1 to 3 run offline.
4. **The block (online).** It asks one archival algod for the header at `round`. The default is the network's Nodely host from `network`, and `--node <url>` uses any other node, including one's own. `gh`, `txn` and `ts` must equal the stored header. It prints the round's time in UTC.
5. **The signature (online).** It asks one archival indexer for the transaction. The sender must be `address` and the signature `pqsig` with scheme `f1`. The default is the network's Nodely indexer; `--indexer <url>` uses another.

Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | Every check passed |
| 1 | A hash, proof, header or field differs |
| 2 | A file is missing |
| 3 | Checks 1 to 3 passed and no node answered |

The README says which address is the project's for each network, from which round, and that any public explorer, such as Lora, shows the same transaction by its id [verified: R3 3.8].

**What the check proves.** The manifest's bytes existed before that round's block time, and the project's post-quantum account signed them.

**What it does not prove.** Check 4 trusts whoever serves the header. Today that is any archival node, the stranger's own included (about 2 TB in 2023 [verified: R3 3.10]). Which source lasts for decades, or whether state proofs should anchor the header, is not answered here: Fred dropped that question to the engineer (E1, P171). Nor does a stamp prove the key was never taken from GitHub: the signature is post-quantum, and the key's custody is only as strong as GitHub's (D-3).

## What this changes in row 14

The build edits row 14's archive files after row 14's archive patches are merged in the recreated `archive-staging` (row 14 task 7.1). Row 14's approved text changes only in these places:

- **D-1.** The workflow has one secret, `ALGORAND_STAMP_MNEMONIC`, given to the Algorand stamp step alone, and one variable. Row 14's "No secret" holds for every other step.
- **D-4.**
  - The one shell step that does steps 1 to 6 is split after step 3's Bitcoin stamp; this change's stamp step goes between the halves, and its setup and tests go after row 14's own (D-5).
  - Step 5's named files gain `algorand.json`: the `find` that stages `manifest.txt`, `manifest.txt.ots` and `status.json` also stages it.
  - "Files change only when a night is stamped, its proof is upgraded or it is confirmed" gains "or it gets its Algorand stamp".
  - After step 6, the run fails if an Algorand step failed.
- **Requirement "Proofs live in the archive and are upgraded until confirmed".** "Only the named files" now includes `algorand.json`. That requirement becomes a MODIFIED delta of `nightly-stamp` in this change once row 14's change is archived into `openspec/specs/` (task 2.6); today it is on `main` only as the unarchived change `add-nightly-stamp`, and a MODIFIED delta needs the archived spec.
- **Not changed:**
  - The manifest, its date rule and its bytes.
  - `status.json`.
  - The desk's mirror, E9, `stamp_files` and `stampState`.
  - `verify.ts --stamp`.
  - The site's Worker, D1 and pages.

An Algorand failure never fails row 14's Bitcoin steps. The run's final failure is reported after the Bitcoin proofs are pushed.

### Row 14 as merged: corrections of 2026-12-04

This proposal was written before row 14 landed. It was checked against `main` at `a5e41b3` and the four archive patches (`stamp.yml` as patch `0004` leaves it). Each correction below is applied in this text:

1. **Source.** Row 14's design on `feat/add-nightly-stamp` (`16f83b5`) became `main` at `a5e41b3` and the four archive patches (Context).
2. **"Built and merged".** Row 14's site half is merged. Its archive half is four patches that go into the recreated `archive-staging` (row 14 task 7.1, after row 13's staging run and decision 184's recreation). This change's archive pull request waits for that merge, not for `main` (proposal → Depends on; tasks 2.3, 2.5).
3. **Separate steps.** The text placed three workflow steps "after row 14's stamp (its D-4 step 3) and before its commit (step 5)". As merged, steps 1 to 6 are one shell step, so it is split in two, with the values the second half needs passed through `$GITHUB_ENV` (D-5).
4. **Scripts from `main`.** The text checked out `main` a second time into `.main/` and ran `.main/scripts/algorand-stamp.py`. Row 14 already runs from a `main` checkout and copies `main`'s `scripts/` to `$RUNNER_TEMP/scripts` before it switches to `stamp/nightly`. The second checkout is dropped. Setup reads `scripts/algorand-requirements.txt` from the `main` checkout, and the stamp runs `$RUNNER_TEMP/scripts/algorand-stamp.py` (D-5).
5. **Tests.** The text had `python -m unittest` in `.main/scripts/`. It is now `"$RUNNER_TEMP/algorand/bin/python" -m unittest discover -s scripts -p 'test_algorand_*.py'`, run in the `main` checkout after row 14's `node --test` of its three named test files (D-5).
6. **Named files.** Row 14 stages the named files with one `find` for `manifest.txt`, `manifest.txt.ots` and `status.json`; `algorand.json` joins that list (What this changes in row 14).
7. **A failed Bitcoin stamp.** Row 14 as merged deletes that date's `manifest.txt` and `.ots` before committing. Such a night has no manifest, so it gets no Algorand stamp either, and the next date's manifest covers it (Context table).
8. **The `nightly-stamp` delta.** The text said row 14's spec "is not on `main` yet" and that the delta would be written "at rebase". It is on `main` as the unarchived change `add-nightly-stamp`. A MODIFIED delta needs it archived into `openspec/specs/`, so the delta waits for that (proposal → Modified Capabilities; task 2.6).

Checked and unchanged: `.github/workflows/stamp.yml`, its cron `30 2 * * *`, `concurrency` group `stamp`, the branch `stamp/nightly` and the pull request "Stamp proofs", `proofs/<date>/manifest.txt`, `manifest.txt.ots` and `status.json` with `manifest_sha256`, the manifest's `repository` and `head` lines, the `.ots` virtual environment, row 14 tasks 7.1 and 7.4, and the job's `if: github.repository == 'stillaloneorg/archive-staging'`, which task 7.4 changes at launch.

## Owner's steps

Fred types every step himself, in a terminal that is not recorded or shared. The 25 words never go in chat, in a file, in a repository or to anyone. After each key is made, he clears the terminal's scrollback and does not paste the words anywhere but GitHub's prompt. A volunteer does nothing.

**Once, on his Mac**, after the build is merged in `archive-staging`:

```bash
git clone https://github.com/stillaloneorg/archive-staging ~/archive-staging
```
```bash
python3 -m venv ~/algorand-stamp-venv
```
```bash
~/algorand-stamp-venv/bin/pip install --require-hashes -r ~/archive-staging/scripts/algorand-requirements.txt
```

**Staging (TestNet).**

1. Make the key. The command prints 25 words and an address, and writes nothing. Keep the words in your password manager until this account is empty. Never send MainNet ALGO to this address.
   ```bash
   ~/algorand-stamp-venv/bin/python ~/archive-staging/scripts/algorand-stamp.py new-key
   ```
2. Set the secret. Run the command below and paste the 25 words at its prompt. The same can be done on GitHub: `archive-staging` → Settings → Secrets and variables → Actions → New repository secret.
   ```bash
   gh secret set ALGORAND_STAMP_MNEMONIC --repo stillaloneorg/archive-staging
   ```
3. Set the address. Run the command below and paste the address printed in step 1 at its prompt. On GitHub this is the Variables tab of the same screen.
   ```bash
   gh variable set ALGORAND_STAMP_ADDRESS --repo stillaloneorg/archive-staging
   ```
4. Fund the address at https://lora.algokit.io/testnet/fund, where the TestNet dispenser's old address now leads [verified: research R5, and a 301 redirect read 2026-12-03]. It is free.

**Launch (MainNet)**, on Fred's word, with row 14 task 7.4, after he approves the cost and after the TestNet run has proven the signing library (task 5.5).

1. Make the MainNet key the same way, then write the 25 words on paper and keep them offline. They are the only backup.
2. Check the paper copy: type the words from paper at the hidden prompt. The address printed must be the one from step 1.
   ```bash
   ~/algorand-stamp-venv/bin/python ~/archive-staging/scripts/algorand-stamp.py address
   ```
3. Set the secret and the address on the production archive:
   ```bash
   gh secret set ALGORAND_STAMP_MNEMONIC --repo stillaloneorg/archive
   ```
   ```bash
   gh variable set ALGORAND_STAMP_ADDRESS --repo stillaloneorg/archive
   ```
4. From his own wallet, send 10 ALGO to the address (P170 "275.3"). The transfer itself costs his wallet's fee: 0.001 ALGO from an ordinary account, 0.003 from a post-quantum one [verified: R2 2.1].

**If a key leaks.** Whoever holds it can spend what is left of the 10 ALGO, sign notes from the project's address and rekey the account away. In that case:

1. Make a new key and set it as above.
2. Move what is left, if the account is still the project's.
3. Record in the README the old address's last round and the new address's first round.

Only stamps recorded in the archive's Git count as the project's, so a note signed by a thief and not merged by Fred is not one.

## The end goal (P191)

One stamp a night at launch (P191, "296"). The end goal is one record per document and per science result, reached through hourly stamps, as traction and donations allow; in Fred's words, "lets start with nightly at launch ... thats why we decided to start with nightly and increase the frequency with the end-goal". At launch size that goal is about 345,000 transactions and 1,000 ALGO; hourly is about 26 ALGO a year [estimated: P191]. Each step is its own change, with its cost put to Fred then. Nothing here is built for it: no flag, no setting, no queue.

## Expected cost (P21, P155)

| Item | Daily | Source |
| --- | --- | --- |
| Fees | 0.003 ALGO a stamp; 1.095 ALGO a year; at most 0.021 ALGO in one night after a backlog | [estimated: R2 2.6, until the TestNet run measures the fee paid, task 5.2; computed from it: D-5 step 4] |
| Minimum balance | 0.1 ALGO held. Closing the account returns it minus the closing fee of 0.003 ALGO | [verified: R2 2.8; R2 2.1] |
| Funding | 10 ALGO from Fred at the start (P170 "275.3"): about 3,300 stamps, about nine years at one a night | [computed: (10 − 0.1) / 0.003] |
| Staging | 0 (TestNet) | [verified: R5] |
| GitHub minutes | About 1 more minute a night (a second virtual environment, one send, under a minute's wait) in private `archive-staging`, about 30 a month. That is $0 within the free plan's $12 of included compute, or $0.18 a month if it were billed [computed: 30 × $0.006]. 0 once the archive is public | [estimated: R5; measured at the staging run, task 5.2] |
| Node requests | About 12 a night: params, search, account, send, about 5 waits, pending, header and proof. Limit from 2027: 128,000 a day | [estimated: count of D-5's calls; R4] |
| Archive size | About 2.5 KB a night, 0.9 MB a year | [estimated: D-6] |
| Pages, scripts, styles of the site | 0 bytes added; nothing runs on a page request | [measured: file boundary of this change] |

## Risks

- **Congestion.** At a flat 3,000 µAlgo the transaction is refused when the fee per byte times its ~3.2 KB [estimated: R2 2.7] exceeds 3,000 [verified: R2 2.7], and a later run tries again within the 7-day window.
- **The free endpoint.** Nodely's free tier has no SLA and tightens its limits on 2027-01-01; a failed night is retried. Its backup hostnames exist [verified: R4] and are not used, to keep one path.
- **Two new packages in the step that holds the key.** They are pinned with hashes, in their own environment, and run from the copy of `main`'s scripts. `algorand-falcon` has had one release, 0.1.0 [verified: PyPI]. A hostile package could take the float and sign notes from the address (Owner's steps, "If a key leaks").
- **Who can read the secret.** Anyone with write access to the archive can read it: GitHub gives a repository's secrets to a workflow run from any of its branches, including this workflow started by hand on another branch; a fork's pull request gets none. Today that is Fred.
- **The key's custody is GitHub's.** The signature on the chain is post-quantum; the key is only as safe as GitHub's secrets and runners ("you are PQ as long as the full GitHub infra is PQ", P191). A thief of the key can take at most the 10 ALGO and sign notes that are not in the archive's Git (Owner's steps, "If a key leaks").
- **The signing library is unproven.** If `algorand-falcon` 0.1.0 with the Python SDK fails on TestNet, MainNet waits and the question goes back to Fred (task 5.5).
- **The orphaned stamp of a lost commit, and a second stamp after a stale search.** Each costs 0.003 ALGO [estimated, task 5.2] (D-5) and is accepted.
- **GitHub drops or delays a scheduled run.** The next run covers it, as for row 14. In a public repository with no activity for 60 days the schedule is disabled [verified: R5]. With no merges there are no new manifests to stamp, but row 14's upgrades also stop; that is row 14's to handle at launch.
- **`hashlib` without SHA512-256.** Some Python builds lack SHA512-256. The check then says so and exits 1 [estimated: depends on the OpenSSL Python is built with; tested on macOS and Linux, task 4.4].
- **Checking decades from now** needs a trusted source of block headers. The question (E1) was dropped by Fred (P171); today any archival node, the stranger's own included, serves the header.
- **The chain's consensus is not yet post-quantum.** The account's signature is, and the chain's history is sealed by Falcon-signed state proofs; block agreement still uses Ed25519 [verified: R1 1.9, 1.12].

## Rollback

1. Unset `ALGORAND_STAMP_ADDRESS` and delete the secret. The step then skips, and Bitcoin is untouched.
2. Before deleting the secret, Fred moves what is left with his paper words, if he wants it back.
3. Or merge a pull request that removes the steps.

Keep every `algorand.json`. There is nothing to roll back in the site.

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Native Falcon accounts exist or not | `platform-facts.md` section 9: the May 2026 post against the technology page | Both right at their dates; native since v42, 2026-08-22 [measured] (research section 0) |
| Stamps per ALGO | `strengthen-algorand-roadmap`'s fact line: "the minimum fee of 0.001 ALGO gives about a thousand stamps per ALGO" | A Falcon-signed transaction costs 0.003 [estimated, task 5.2], so 333 per ALGO [computed]. The Roadmap's own words ("hundreds") still hold; the fact line is out of date and is reported to the integrator (task 7.2), not changed here |
| The workflow holds no secret | row 14 D-1 | One secret, read by one step that runs code from `main` (What this changes in row 14) |
| A private repository to cooperate in | the engineer's advice (P161) | Not built: his reply (P191) puts the job and the key in the archive repository itself |
| A small server per event | the engineer's advice (P161) | Not built: one stamp a night at launch; per document and result is the end goal (The end goal) |
| Stamp the Git commit hash that lands on `main`, on each merge | the engineer's reply (P191) | The manifest's SHA-256, once a night: Git's commit hash is SHA-1 [estimated: row 14 D-3], and the manifest names every file's own hash and the `head` commit (D-1) |
| Make the key with algokey (the documented tool) | the research's first reading of R1 | The same Python code that signs makes the key: no node software on Fred's Mac, and no doubt about two tools agreeing (Neon review) |

## Questions put to Fred

Kept as asked, with their options. Fred answered all five (P170, P172, P191); the answers are under Answers below, and this design builds only what he chose.

1. **Where does the stamp run?**
   - (a) **Steps in row 14's nightly workflow in the archive (GitHub Actions).**
     - What you do: the once-only setup on your Mac, then a key, a secret and a variable per archive repository (Owner's steps). You keep merging the one nightly pull request row 14 already gives you.
     - Cost: about one more Actions minute a night in private `archive-staging`, $0 within the free plan; nothing once the archive is public.
     - What can go wrong:
       - GitHub delays or drops a scheduled run at busy times; the next run covers it.
       - Nodely's free endpoint can be down for a night.
       - The young `algorand-falcon` package runs where the key is.
       - Anyone who can merge a workflow change to the archive can read the secret; today that is you.
     - What a visitor sees: nothing new on the site; `algorand.json` appears in `proofs/` beside the Bitcoin proof.
     - How far it goes: every 5 minutes at most.
   - (b) **The site's minute job (Cloudflare Worker).**
     - What you do: the same key making, then `npx wrangler secret put ALGORAND_STAMP_MNEMONIC --env staging`, and with `--env production` at launch. Each command redeploys the Worker at once [verified: R5].
     - Who builds it: the executor the integrator names, as a site change. It needs:
       - an hourly read of new manifests;
       - Falcon signing in the Worker;
       - a write of `algorand.json` into the archive through row 13's Publisher App, a second writer path.
     - Cost: no Actions minutes; the Worker paid plan the site already has. The Worker grows by `algosdk` and the Falcon WebAssembly (385 KB unpacked for Falcon alone [verified: R1 1.19]), on the server only, so no page grows. Signing time in a Worker is not measured [not found: R5].
     - What can go wrong:
       - Keeping the proof only in D1 instead would break invariant 1.
       - Anyone who can deploy the site can read the secret.
       - The Worker would carry signing code next to everything else.
     - What a visitor sees: nothing new.
     - How far it goes: every minute.
   - (c) **A separate workflow in its own private repository**, as the engineer suggested for working together.
     - What you do: create the repository, then set the key, the address and a credential that can write to the archive's `proofs/` (a fine-grained token or an app installation).
     - You also merge a second pull request each night, from that repository's workflow into the archive.
     - Cost: about 30 private Actions minutes a month, for as long as it runs, because that repository stays private when the archive goes public; $0 within the free plan.
     - What can go wrong: one more repository, and one more credential that can write to the archive beyond `proofs/`.
     - What it gains: an outside engineer can be invited without access to the archive.
     - What a visitor sees: nothing new.

   **Suggested: (a).** It is the engineer's own pattern, sits next to the Bitcoin stamp, lands the proof in the same pull request, and adds no credential but the stamping key. (b) belongs to the minute rung.

2. **Where on the chain does the stamp go?**
   - (a) **The note of a zero-ALGO payment to the account itself.**
     - What you do: nothing more than Owner's steps.
     - Who builds it: the executor, in this change.
     - Cost: 0.003 ALGO a stamp, 1.095 ALGO a year, and no minimum balance beyond the base 0.1 ALGO.
     - What can go wrong: a non-archival node keeps only about the last 1,000 blocks, about 50 minutes [computed: 1,000 × 2.9 s], so the online checks need an archival node, which the free endpoints are [verified: R3 3.9].
     - What a visitor sees: nothing on the site; in any explorer, a transaction from the project's address with the note as text.
   - (b) **A box of an application, one box a stamp.**
     - What you do: the same, plus fund the application's account.
     - Who builds it: the executor would write a small contract; a reviewer would check it; you approve its deployment.
     - Cost:
       - 0.1 ALGO added to your account's minimum balance for creating the application, and 0.1 ALGO for the application's own account [verified: R3 3.3].
       - Each stamp locks 0.0281 ALGO for as long as its box exists [computed: 2,500 + 400 × (32-byte name + 32-byte value) µAlgo]: 10.2565 ALGO a year at one a day.
       - Each write is still a Falcon-signed transaction, 0.003 ALGO.
       - About 11.5 ALGO in the first year [computed: 0.2 + 10.2565 + 1.095].
     - What can go wrong:
       - a program to write and keep correct;
       - an application's own address is on the Ed25519 curve about half the time [verified: R3 3.4];
       - a box that is kept is read at its current value for free, but one overwritten or deleted needs reads of past state, which Nodely sells separately on MainNet from 2027 [verified: R3 3.13].
     - What it gains: the contract could refuse a second stamp for the same date.
     - What a visitor sees: nothing on the site; in an explorer, the application and its boxes.

   **Suggested: (a)**, ten times cheaper and the easiest for a stranger to check.

3. **How much does the MainNet account hold (the float)?** Whatever it holds is the most ALGO a leaked key can take.
   - (a) **1.2 ALGO**: 0.1 minimum balance and 366 stamps, about a year. You top it up once a year.
   - (b) **2 ALGO**: 633 stamps, about 1.7 years [computed: (2 − 0.1) / 0.003].
   - (c) **5 ALGO**: 1,633 stamps, about 4.5 years.

   For every option:
   - Each top-up is one transfer from your wallet (0.001 or 0.003 ALGO fee).
   - A stamp needs at least 0.103 ALGO in the account. Below that the run fails each night with "low balance" and GitHub tells you. Bitcoin goes on, and the nights stay without `algorand.json` until the top-up; only the last 7 days are then stamped.
   - A visitor sees nothing on the site either way.

   **Suggested: (b).** It means few top-ups for an amount at risk that stays small.

4. **Where do ALGO donations go?** This is the principle only; the address itself belongs to row 28, which is parked, so a visitor sees no donation address until row 28.
   - (a) **To a separate account you hold**, ideally post-quantum, for example a Quantum Account in Pera [verified: R1 1.20].
     - What you do: open it (0.1 ALGO minimum balance) and back it up with the wallet's own backup. Whether a Pera phrase imports elsewhere is not known [not found: R1 1.22].
     - Then move the float to the MainNet stamping address by hand when GitHub reports it low, at 0.001 to 0.003 ALGO a transfer.
     - A leaked stamping key takes at most the float.
   - (b) **Straight to the stamping address.**
     - What you do: nothing more; no top-ups while donations keep up.
     - Cost: nothing extra.
     - What can go wrong: a leaked stamping key takes everything donated and future gifts.
     - What a visitor sees: the stamping address shown as the donation address, with its balance and every stamp in one place.

   **Suggested: (a).**

5. **What do visitors see of the Algorand stamp now?**
   - (a) **Nothing new on the site.**
     - What you do: nothing.
     - Cost: nothing.
     - What a visitor sees: the approved Roadmap entries as they are; the proof is in the archive's `proofs/` with the one-command check.
     - What can go wrong: the Roadmap's "Every night … is written to Algorand" has no live sign on the site; a reader must know to look in the archive. Row 16 decides later what the Document page shows.
   - (b) **One line on Status.** The words, for your approval: "Algorand stamp: last on 4 December 2026, round 67,600,000."
     - What you do: approve the words; merge the change.
     - Who builds it: the executor, as a site change that also changes row 25's Status page.
     - It needs the desk to read each new `algorand.json`. Row 14's mirror stops reading a night once its Bitcoin proof is confirmed, so this is a read of its own: one tree read an hour and one blob read for each new file [estimated].
     - Cost: about 70 bytes on `/status` [estimated: the quoted line], and one new event or field.
     - What can go wrong: a failed read shows "—", never an old value (invariant 2).
   - (c) **On each Document page (row 16).** The words, for your approval: "Also stamped on Algorand, round 67,600,000", linking to the transaction on a public explorer.
     - What you do: approve the words; merge row 16.
     - Who builds it: row 16's executor.
     - It needs the same read as (b), and a rule: a document's files can sit in several manifests, so the line appears only when every one of them has an Algorand stamp, and shows the latest round.
     - Cost: about 80 bytes per Document page [estimated: the quoted line and link], plus the read of (b).
     - What can go wrong: the explorer's link can break or change; a page shows nothing while any manifest waits.

   **Suggested: (a).** The stamp can be checked from the archive alone, and (b) and (c) add a desk read that the daily stamp does not need.

## Answers

Fred answered Questions 2 to 5 on 2026-12-03 at about 22:20 in the chat of S-041 (P170). He sent Question 1 to the Algorand engineer (P172), whose reply he pasted on 2026-12-04 at about 10:20 in the chat of S-043 (P191). The same message settled the frequency at launch ("296"). Each is recorded in `14-panel/decisoes.md`. The answers below are the decision.

1. **Where does the stamp run?** **Chosen: (a)**, the engineer's answer (P191, 2026-12-04; 275.1, P172). Fred's words: "275.1 this should be a question to the engineer, i cant answer now what is the best setup" (P172). The engineer replied: "GitHub actions offer basically 100% of the automation you need ... Keys can be stored in GitHub secretes and manage transaction signing (note: you are PQ as long as the full GitHub infra is PQ)". The stamp runs as a GitHub Actions job in the archive repository, in row 14's nightly workflow, with the key as that repository's secret. His caveat is part of the answer: the signature on the chain is post-quantum, and the key's custody is only as strong as GitHub's. No text claims more (D-3, Risks, task 4.5).
2. **Where on the chain does the stamp go?** **Chosen: (a)** ("275.2a", P170): the note of a zero-ALGO payment from the stamping account to itself.
3. **How much does the MainNet account hold?** **Chosen: 10 ALGO**, Fred's own figure ("275.3 i will fund it myself 10 ALGO in the beginning and let it run nightly, then we increase frequency once we receive donations", P170). That is about nine years of nightly stamps at 0.003 ALGO [computed], and 10 ALGO is the most a leaked key can take (Owner's steps, Expected cost).
4. **Where do ALGO donations go?** **Chosen: (a)** ("275.4a", P170): to a separate account Fred holds; he tops up the stamping account from it. The address is row 28's.
5. **What do visitors see of the Algorand stamp now?** **Chosen: (a)** ("275.5a but ideally we'd have probably an icon in each page that takes it to explorer of that transaction proof", P170): nothing new on the site in this change. The icon on each Document page that opens the stamp's transaction in a public explorer is row 16's (`add-archive-and-document-pages`), drawn in its mockup for his approval; its reader of each document's stamp is approved at about $0 a month and is built only once this proposal is approved (P179 "283.5a"). That icon's words, and any later copy about the stamp, say no more than the engineer's caveat allows.

**Frequency at launch ("296", P191, 2026-12-04).** Fred's words: "ok so lets start with nightly at launch, prepare the answer to the engineering saying that this our objective to move to a per-document/result record, but that number depends on traction and donations, thats why we decided to start with nightly and increase the frequency with the end-goal". One stamp a night at launch. The end goal is one record per document and per science result, reached through hourly stamps as traction and donations allow (The end goal). Only the nightly stamp is built.

**What is stamped (P191, integrator's synthesis).** The SHA-256 digest of row 14's nightly manifest, which lists every changed archive file with its hash, so each document is provable on its own from the first night. Git's commit hash alone, the engineer's suggestion, is not stamped, because it is SHA-1 [estimated: row 14 D-3] (D-1).

**Still an assumption (P191).** The signing-library question (is `algorand-falcon` 0.1.0 with the Python SDK the right way to sign from a native Falcon account in an unattended job; P171) was asked and not answered. It is proven by the TestNet run before MainNet (task 5.5). The fee of 0.003 ALGO a stamp is [estimated] until that run measures it (task 5.2). Engineer question E1, which source of block headers lasts for decades, was dropped (P171).

## Ease of use first, efficiency second (P123)

- **Volunteers** install, run and read nothing. Agents' instructions and every page are unchanged.
- **Fred** does a once-only setup on his Mac (a clone and a virtual environment) and a few short steps per network, then funds the MainNet account once with 10 ALGO (P170), about nine years of stamps [computed: Expected cost].
- **A stranger** checks a stamp with one command and nothing to install.
- **Efficiency.** One transaction a night of about 3.2 KB [estimated: R2 2.7], one more minute [estimated: Expected cost] of a run that already exists, no new server, table, cron or page byte, and no code in the site.

## Build notes (2026-12-04)

The build checked this design against `main` at `922bb2d`, `archive-staging` at `5a4640f` with row 14's four patches, PyPI, the SDK's repository at `v2.12.0`, GitHub's documentation and public TestNet (read only, no key). What it found, and what it built differently:

- **The SDK does not bring the Falcon package.** The engineer advised the SDK as the only dependency, with Falcon as a transitive package (P202). `py-algorand-sdk` 2.12.0 declares only `pynacl`, `pycryptodomex`, `msgpack` and `typing_extensions`, and its own `examples/falcon.py` says: "The SDK is signature scheme agnostic and never bundles a post-quantum implementation ... It is not a dependency of the SDK" [verified]. So both packages stay top-level pins, as D-3 says, in one lock file with every dependency's hash (8 packages, none published after 2026-11-20).
- **No GitHub environment while the archive is private.** The organisation's plan is GitHub Free and both archives are private [measured]. GitHub: "Users with GitHub Free plans can only configure environments for public repositories"; environment secrets are "only available in public repositories" on GitHub Free [verified: docs.github.com, "Managing environments for deployment"]. The key stays a repository secret read by one step (D-3). The engineer's protected environment, limited to `main`, is an owner step in the archive README for the day an archive is public; an environment applies to a whole job, so the `stamp` job then gains `environment: algorand`.
- **The three GitHub Actions behaviours D-5 relies on** [verified]:
  - a failed step with `continue-on-error` has the outcome `failure` and the conclusion `success`, and `success()` "Returns `true` when all previous steps have succeeded" (docs.github.com, "Contexts reference" → `steps`; "Expressions" → `success`);
  - a step stopped by `timeout-minutes` ends as failed and then has `continue-on-error` applied (not in the documentation; `actions/runner` `src/Runner.Worker/StepsRunner.cs` at `59540b3`), so the last step sees its outcome `failure`;
  - "Any user with write access to your repository has read access to all secrets configured in your repository" (docs.github.com, "Secure use reference"), as Risks says.
- **The step limits** of 3, 2 and 5 minutes stay [chosen]; they are measured at task 5.2.
- **macOS's own Python lacks SHA512-256** [measured: `/usr/bin/python3` 3.9.6 with LibreSSL raises `unsupported hash type`]. The check would have exited 1 on a stock Mac (Risks, "`hashlib` without SHA512-256"). `scripts/algorand-check.py` instead carries a short pure-Python SHA-512/256 used only when `hashlib` lacks it, and keeps to Python 3.9.
- **The Merkle inner-node rule** (D-7 step 3) is SHA512-256("MA" ‖ left ‖ right), elements from the leaf upward, the side from `idx`'s low bit; an all-zero element is hashed as 32 zero bytes [verified on two recorded TestNet proofs, indexes 0 and 9].
- **The fee.** Other accounts' native Falcon self-payments on TestNet pay a flat 3,000 µAlgo [measured]; this project's fee is still measured at task 5.2.
- **SHA-1.** The archive's object format is SHA-1 [measured: `git rev-parse --show-object-format`], so D-1's reason no longer rests on an estimate.
- **The head commit in the note** (the engineer's first question, P202). Not added: the manifest's `head` line is inside the stamped digest, and a second copy would be one more field to parse and check.
- **Window.** "A validity window of 20 rounds" is built as last valid = first valid + 20, with first valid the node's last round.
- **Review fix round (archive patch `0004`, tree `8ac7bac`).** The wait reads the transaction once more after the node's round passes its last valid round, so a send confirmed inside its window is never reported `not confirmed`. The indexer search follows `next-token` until there is none, so an empty page that names a next page cannot hide a stamp and lead to a second payment. The stamp step runs only when both setup and tests succeeded ("a failed setup or test never reaches the key"). Six tests were added for lines no test guarded, each red when its line is undone. The README's key steps ask for Python 3.10 or later, which the SDK needs, and tell the reader of the check to compare the printed address with the project's.

## Review notes

Draft `bf5b4d8` was reviewed by Astra (Codex `gpt-6.2-astra`, high, read-only), Gemini Neon (`gemini-4-neon-high`, plan mode) and Grok (high, read-only). All three said "not ready", and they agreed on the blockers, so no Fable review was needed (P126). One fix round applied the accepted findings. Facts were checked against the source before acceptance; where a reviewer read a source this author had not, the line says so. Where several raised the same point it is listed once.

| Finding | Source | Decision |
| --- | --- | --- |
| `to_pq_seed(words, "f1")` raises; the scheme is `b"f1"` | Astra 1.1, Grok 1.1 | Accepted; checked in `mnemonic.py` and `constants.py` v2.12.0 (D-3) |
| The fee must be `flat_fee=True` at 3,000; suggested params underpay | Grok 2.1, Astra 2.5 | Accepted (D-2) |
| The indexer search matches a prefix, needs base64, has pages, and can match someone else's payment *to* the address | Neon 1.1, 2.3; Astra 1.3; Grok 1.3 | Accepted: `address-role=sender`, base64, every page, an exact match on every field (D-5 step 5.2) |
| A slow or lost submit can lead to paying twice | Neon 2.1, Astra 2.1, Grok 2.4 | Accepted: a 20-round window, the lease, a wait until the window ends, the id computed locally (D-2, D-5 step 5.4). Writing the attempt to Git before sending was refused: it would need a commit and push mid-run, and the case left (a lost commit) costs 0.003 ALGO and is stated (D-5) |
| The secret can be read by code from the proof branch; a Falcon install failure could block Bitcoin; OTS packages share the process | Astra 2.2, Neon 2.4, Grok 2.6 | Accepted: scripts from a `main` checkout, their own virtual environment and requirements file, steps that continue on error, a catch-all with fixed messages (D-3, D-5) |
| Only the genesis id is checked; MainNet words could be pasted in staging | Astra 2.3, Neon 2.5, Grok 2.5 | Accepted: both genesis hashes pinned [measured], the address variable (D-4) |
| A leak can also forge stamps and rekey the account; key hygiene; no paper check; the TestNet key deleted while its address is valid on MainNet | Neon 2.2, Astra 2.4, Grok 2.2, 2.3 | Accepted (Owner's steps, "If a key leaks") |
| No spending cap per run; a first run sweeps all history | Astra 2.5, 3.1; Neon 3.3 | Accepted: only the last 7 days, at most 7 a run (D-5 step 4) |
| Git holds no proof of inclusion; the recipe trusts one indexer; round time and signature scheme are not checked; `signed_transaction` is null on recovery, against the spec | Astra 4.1, 4.2; Neon 3.1, 4.1 to 4.3; Grok 4.1 to 4.3 | Accepted: Git keeps the transaction, its Merkle proof and the header; one stdlib script checks offline, then the header and the scheme online (D-6, D-7). Signed bytes dropped (Neon) rather than always kept (Grok 4.2, refused): a stamp proves time, and the transaction, proof and header carry it; the scheme is checked on the chain |
| `sha256sum` is missing on macOS; the recipe hardcodes MainNet | Neon 4.4, Grok 4.3 | Accepted: the script reads the network from the file and needs only Python |
| Make the key with the Python code that signs, not algokey (no node install, no two-tool doubt) | Neon 3.2 | Accepted (D-3, Owner's steps); engineer question E2 dropped |
| The dispenser address is not in research R5 and now redirects to Lora | Neon 1.2, Grok 1.2 | Accepted: research R5 cites the portal's funding page; the steps use https://lora.algokit.io/testnet/fund [verified: 301 read 2026-12-03] |
| A Falcon transaction's congestion fee counts its full signed length (answers E3) | Astra 1.2 | Accepted after reading `transactionPool.go`; E3 dropped; Risks updated |
| Note size is 164 or 172 bytes, not ~120 | Neon 1.7, Astra 1.2 | Accepted (D-2) |
| `1e6` is a fee multiplier, not µAlgo; Worker signing time was extrapolated from verification | Neon 1.5, 1.6 | Accepted in the research |
| Box option: the application account's own 0.1 ALGO; the history-read claim mixed up two cases | Neon 1.4, Grok 5.1, Astra 5.2 | Accepted (Question 2 (b)) |
| Incomplete option pictures (who builds, two pull requests, private minutes after launch, top-up fees, visitor view, row 14's mirror cut-off) | Astra 5.1 to 5.5, Neon 5.1 to 5.6, Grok 5.2, 5.3 | Accepted (Questions 1 to 5) |
| The ladder table and its figures are beyond the ask | Grok 3.1, Astra 3.1 | Accepted: one paragraph, figures left in research R6 |
| Drop the easter-egg naming task | Astra 3.2 | Accepted |
| A deleted secret leaves production green | Astra Other 2 | Accepted: `algorand: key missing` once the address variable is set (D-5 step 1) |
| Fixtures need a funded TestNet key before Fred sets one up; tests must run without the secret; an idle night's new `algorand.json` must be committed | Neon Other 1, 2; Astra Other 2 | Accepted (tasks 3, 4; D-5) |
| A `nightly-stamp` delta for the named files | Astra Other 1 | Accepted as task 2.3: row 14's spec is not on `main` yet, so the delta is written at rebase (since 2026-12-04, task 2.6: it waits for row 14's change to be archived) |
| Closing returns 0.1 ALGO less the closing fee | Grok Other | Accepted (Expected cost) |
| Record the signed attempt durably before broadcast | Astra 2.1 | Refused: a mid-run commit and push for a 0.003 ALGO, rare case (stated in D-5) |
| A check script that recomputes the Falcon signature offline | Astra 4.2 | Refused: the scheme is checked on the chain (D-7 step 5); a stamp proves time, not authorship |

### Re-read of `aa2958c` and `948f7fe` (rev98, 2026-12-04)

Astra (Codex `gpt-6.2-astra`, high, read-only) and Grok (high, read-only) re-read both layers against row 14 as merged (`main` `a5e41b3`, the four archive patches and `stamp.yml` as patch `0004` leaves it). Both said "not ready"; both found the eight corrections right. Each finding was checked against the staged sources before it was accepted.

| Finding | Source | Decision |
| --- | --- | --- |
| The second half loses `auth_git`, `GH_TOKEN`, `REPOSITORY` and `set -euo pipefail`; the first half must end well after a handled Bitcoin failure, with `LEASE` passed even when empty | Astra Q2, Grok Q2 | Accepted (D-5, task 4.3) |
| With continue-on-error, a failed setup or test still lets the stamp step run with the key | Astra Q2 | Accepted: the stamp step runs only when the tests step's outcome is `success` (D-5, task 4.3, spec) |
| The last step must read `outcome`, not `conclusion` | Astra Q2, Grok Q2 | Accepted (D-5, task 4.3) |
| A stalled install or node can use up the 20-minute job before the Bitcoin push | Astra Q2 | Accepted: step limits of 3, 2 and 5 minutes (D-5, task 4.3) |
| `.algorand` sits in the working tree that switches to the proof branch, so files from that branch could run with the key | Astra Q4 | Accepted: the environment is `$RUNNER_TEMP/algorand` (D-3, D-5, task 4.3, spec) |
| The catch-all starts after the key is parsed; a parser error can quote a word | Astra Q4 | Accepted: it wraps all of `stamp`; words that do not parse end as `algorand: wrong key` (D-5 step 3, task 3.2) |
| An interrupted write can leave half an `algorand.json`, then committed and skipped for good | Astra Q3 | Accepted: written to a temporary file and renamed (D-5 step 5.5, task 3.2) |
| A lost commit does not always restart from `main` | Astra Q3 | Accepted (D-5) |
| "Anyone who can merge to the default branch" understates who can read the secret | Astra Q4 | Accepted: anyone with write access (Risks) |
| Unmarked figures; SHA-1 stated as fact while row 14 has it as an estimate | Astra Q6, Grok Q6 | Accepted in D-1, D-2, D-5, Risks, Contradictions, Ease of use, the proposal's cost and tasks 2.2, 6.2, 7.2. The "Questions put to Fred" section is kept as asked and not re-marked |
| After the lease ends, a stale indexer search can pay a second time for a confirmed but unrecorded stamp; require proof that the search covers that round | Astra Q3 | Refused as a guard: rare, 0.003 ALGO, and both stamps are valid; stated as accepted (D-5 "A stale search", Risks) |
| Exercise the split with an Algorand failure on staging | Astra Q2 | Refused: it would add a staging night and an owner step for two lines of workflow that the review read; the first real Algorand failure on staging shows it |
| Name who may start the workflow by hand on another branch | Astra Q4 | Covered by the corrected Risks line; no environment or rule is added |
