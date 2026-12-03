## Context

This change stamps row 14's nightly manifest on Algorand once a day, from a post-quantum account. Row 14 (`add-nightly-stamp`, approved with (a) on its five questions, P126, not built) writes `proofs/<date>/manifest.txt` in the archive with a nightly GitHub workflow, stamps it on Bitcoin with the OpenTimestamps client and opens one pull request that Fred merges. This change adds steps to that workflow. Facts come from:

- `08-brainstorm/algorand-stamp-research.md`, read 2026-12-03 from primary pages only and cited as R1 to R7;
- row 14's design on `feat/add-nightly-stamp` (`16f83b5`);
- `main` at `a360505`.

| Fact | Where | Consequence here |
| --- | --- | --- |
| Native Falcon-1024 accounts (`pqsig`, scheme `f1`) have been on MainNet since consensus v42, round 64,318,659, 2026-08-22. The logic-signature route and its 4-transaction group are superseded | R1, research section 0 [verified; measured] | One ordinary transaction per stamp, signed with Falcon-1024 (D-3) |
| A Falcon-signed transaction's minimum fee is 3,000 µAlgo. The minimum balance is 100,000 µAlgo. A note of up to 1,024 bytes adds nothing. Under congestion, the node's threshold is the fee per byte times the whole signed transaction's length | R2 [verified] | 0.003 ALGO a stamp at a flat fee; a congested night is refused and retried (D-5, Risks) |
| The Python SDK sets the fee per byte unless `flat_fee` is set; its own Falcon example sets `flat_fee = True` and `fee = 3000` | `py-algorand-sdk` v2.12.0 `transaction.py` and `examples/falcon.py` [verified by the Grok review; same example as R1 1.17] | `flat_fee=True`, fee 3,000, suggested fee ignored (D-5) |
| A zero-ALGO payment to oneself with the digest in its note is the smallest stamp; a box needs an application and costs minimum balance per byte | R3 [verified; computed] | The note (D-2, Question 2) |
| The Python SDK 2.12 signs with `Falcon1024AlgorandSigner`; the key comes from `mnemonic.to_pq_seed(words, b"f1")` and `algorand_falcon.falcon1024.Signer.generate(seed)`; 25 words for 32 random bytes come from `mnemonic.from_master_derivation_key` | R1 1.17, 1.18 [verified] | The key is made and used by the same Python code; no algokey, no node software on Fred's Mac (D-3) |
| An algod node gives a transaction's Merkle proof in its block (`GET /v2/blocks/{round}/transactions/{txid}/proof`: `idx`, `proof`, `stibhash`, `treedepth`, `hashtype` `sha512_256`); a leaf is SHA512-256("TL" ‖ txid ‖ stibhash) | R3 3.11 [verified]; free MainNet endpoint answered today [measured]; go-algorand `data/bookkeeping/txn_merkle.go`, `protocol/hash.go` [verified] | Git keeps the proof and the block header, so the stamp can be checked against the block without an indexer (D-6, D-7) |
| Nodely's free algod and indexer endpoints are archival, need no token and have no SLA. From 2027-01-01 they allow 128,000 requests a day and 5 a second for scripts. The indexer's `note-prefix` takes standard base64 and is a prefix match; results come in pages (`next`) | R3 3.6, 3.9, R4 [verified]; base64 required, by a live call [verified by the Grok review] | Strict match, all pages read (D-5) |
| GitHub schedules can be delayed or dropped at busy times; the shortest interval is 5 minutes; secrets are redacted in logs, "not guaranteed" | R5 [verified] | Row 14's 02:30 run is off the hour; the key is read by one step, which runs code from the default branch (D-5) |
| An Algorand engineer advised a GitHub Actions schedule for a regular frequency, and a small server only for a stamp per event | P161 | GitHub Actions now (Question 1) |
| Row 14 writes one manifest per UTC date, once. It upgrades every pending proof each night and commits only named files under `proofs/` on `stamp/nightly`; one pull request carries every unmerged night. With no open pull request it restarts `stamp/nightly` from `main`. It has no secret. The desk mirrors a night's `manifest.txt`, `manifest.txt.ots` and `status.json` until the night is confirmed, and reads nothing else | row 14 `design.md` D-1 to D-6 | `algorand.json` sits beside them; the desk is unchanged (What this changes in row 14) |
| The Roadmap promises "Every night, the fingerprint of everything added to the record is written to Algorand" and "1 ALGO pays for hundreds of stamps" | `src/pages/roadmap.tsx`, `strengthen-algorand-roadmap` (P147) | Built as promised; 1 / 0.003 = 333 stamps per ALGO [computed] |

## Goals / Non-Goals

Goals:

- Every recent manifest row 14 writes gets one Algorand transaction from the project's post-quantum account, with the manifest's SHA-256 in its note.
- Git keeps everything needed to check that the note was in a block at a given time: the transaction, its Merkle proof and the block header.
- Staging uses TestNet only and production MainNet only.
- The key appears in no file, log or page.
- A newcomer checks a stamp with one command.

Non-goals:

- More than one stamp a day, or a stamp per event (research R6).
- The desk knowing about the stamp, or any page showing it (Question 5).
- A donation address (row 28).
- A logic signature or an application.
- MainNet before launch.

## Decisions

### D-1. What is stamped

The SHA-256 of each `proofs/<date>/manifest.txt`, which is the digest row 14's Bitcoin proof commits to and its `status.json` records as `manifest_sha256`. There is no new digest. Each manifest gets one Algorand stamp. A date without a manifest gets none, and a manifest more than 7 days old when first seen gets none (D-5 step 4).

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

The lease makes the network refuse a second transaction with the same sender and lease until the window ends [verified: R3, transactions reference "Lease"]. The short window makes "not confirmed" final within a minute.

### D-3. The account and the key

- **The account.** A new native Falcon-1024 account (`f1`), used for nothing but stamps.
- **Made by the same code that signs.** `scripts/algorand-stamp.py new-key` draws 32 random bytes and prints their 25 words (`mnemonic.from_master_derivation_key`) and the address (`to_pq_seed(words, b"f1")`, `Signer.generate`, `Falcon1024AlgorandSigner`), and writes nothing. `scripts/algorand-stamp.py address` reads the words at a hidden prompt and prints the address, so Fred can check a paper copy. Making the key with the code that signs removes any doubt about two tools deriving the same address (research 1.21) and spares Fred Algorand's node software.
- **Where the key lives.** The words are the GitHub Actions secret `ALGORAND_STAMP_MNEMONIC`. The address is a repository variable, `ALGORAND_STAMP_ADDRESS`, which is not secret. `archive-staging` holds the TestNet pair; `archive` holds the MainNet pair at launch. The step derives the key in memory and writes it nowhere.
- **Why the words, not a key file.** algokey's key-file format is not documented (R1) [not found].
- **Packages.** `py-algorand-sdk` 2.12.x and `algorand-falcon` 0.1.0 go in their own file, `scripts/algorand-requirements.txt`, with every dependency's hash. They are installed in their own virtual environment, `.algorand`, so neither the OpenTimestamps client's packages nor a failed install touch the other (D-5).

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

Three steps go after row 14's stamp (its D-4 step 3) and before its commit (step 5), each marked to continue on error:

1. **Setup**, with no secret. It checks out the default branch into `.main/`, so the script and its requirements come from `main` and never from `stamp/nightly`, which is only data here. Then it creates `.algorand` from `.main/scripts/algorand-requirements.txt` with `--require-hashes`.
2. **Tests**, with no secret: `python -m unittest` in `.main/scripts/`.
3. **Stamp**, the only step given `ALGORAND_STAMP_MNEMONIC`: `.algorand/bin/python .main/scripts/algorand-stamp.py stamp proofs`, run in the proof branch's working tree.

After row 14's push and pull request, a last step fails the run when any of the three failed, and GitHub sends Fred its failed-run notice. Row 14's commit names `algorand.json` too, so a night whose only change is a new `algorand.json` is still committed.

`stamp` does this:

1. **Setup state.**
   - Neither the address variable nor the key is set: it prints `algorand: not set up, skipped` and ends well. This is the state before Fred sets up a network, so building this change first is safe.
   - The address is set and the key is not: `algorand: key missing`. Deleting the secret by mistake cannot leave a set-up repository silently unstamped.
   - The key is set and the address is not: `algorand: address missing`.
2. **Network and key**, as D-4. It prints `algorand: address <address>`, which is public.
3. **Catch-all.** Every error from here on is caught at the top and printed as one of the fixed messages below. The script never prints a traceback.
4. **Dates.** It takes each `proofs/<date>/manifest.txt` on the branch with no `algorand.json` beside it, oldest first, keeping only dates within the last 7 UTC days and at most 7 of them. It prints the count of older dates left with their Bitcoin proof only. This caps a night's spending at 0.021 ALGO [computed: 7 × 0.003] and keeps the first run from stamping the archive's history.
5. **For each date:**
   1. **Digest.** The SHA-256 of the manifest's bytes must equal `status.json`'s `manifest_sha256`; otherwise the step stops with `algorand: manifest digest`.
   2. **Look before sending.** An indexer search with `address=<address>`, `address-role=sender`, `tx-type=pay` and `note-prefix=<base64 of the note>`, reading every page.
      - A match must have exactly the note's bytes, the project's address as sender and receiver, amount 0, no close-to, no rekey and a `pqsig` signature.
      - A found match goes to step 5.5 without sending.
      - Any reply other than 200 stops the step with `algorand: indexer unavailable`. It never sends blind.
   3. **Balance.** `GET /v2/accounts/<address>`: below 103,000 µAlgo (the minimum balance plus one fee), it stops with `algorand: low balance`, and the balance is not printed.
   4. **Send and wait.** It builds and signs the transaction of D-2 and computes its id locally, then submits it. It waits with `GET /v2/status/wait-for-block-after/<round>` and `GET /v2/transactions/pending/<txid>` until the transaction is confirmed or the node's round passes its last valid round. A lost submit reply is handled the same way, because the id is known. If the window ends unconfirmed, the transaction can never be confirmed, and the step stops with `algorand: not confirmed`. A later run may send again safely.
   5. **Record.** It reads the block header (`GET /v2/blocks/<round>?header-only=true`) and the proof (`GET /v2/blocks/<round>/transactions/<txid>/proof`). It checks the proof against the header (D-7, step 3), then writes `algorand.json` (D-6) and never overwrites one. The found and the sent paths write the same record.
6. **Fixed messages.** `algorand: wrong network`, `algorand: wrong key`, `algorand: unknown repository`, `algorand: manifest digest`, `algorand: indexer unavailable`, `algorand: node unavailable`, `algorand: low balance`, `algorand: send refused`, `algorand: not confirmed`, `algorand: proof`, `algorand: failed`. No message holds a reply body, a note, a balance or any word of the key.

**What a lost commit costs.** When a run sends and then loses its push, row 14 restarts `stamp/nightly` from `main` and its next manifest covers both nights. The orphaned stamp is on the chain, cost 0.003 ALGO, and no file names it. This is accepted: it is rare and cheap, and Bitcoin is unaffected.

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

**What it does not prove.** Check 4 trusts whoever serves the header. Today that is any archival node, the stranger's own included (about 2 TB in 2023 [verified: R3 3.10]). Which source lasts until 2040, or whether state proofs should anchor the header, is engineer question E1.

## What this changes in row 14

The build edits row 14's archive files after row 14 is merged. Row 14's approved text changes only in these places:

- **D-1.** The workflow has one secret, `ALGORAND_STAMP_MNEMONIC`, given to the Algorand stamp step alone, and one variable. Row 14's "No secret" holds for every other step.
- **D-4.**
  - Step 3 is followed by this change's three steps (D-5).
  - Step 5's named files gain `algorand.json`.
  - "Files change only when a night is stamped, its proof is upgraded or it is confirmed" gains "or it gets its Algorand stamp".
  - After step 6, the run fails if an Algorand step failed.
- **Requirement "Proofs live in the archive and are upgraded until confirmed".** "Only the named files" now includes `algorand.json`. When this proposal is rebased on row 14's merged names (task 2.3), that requirement becomes a MODIFIED delta of `nightly-stamp` in this change.
- **Not changed:**
  - The manifest, its date rule and its bytes.
  - `status.json`.
  - The desk's mirror, E9, `stamp_files` and `stampState`.
  - `verify.ts --stamp`.
  - The site's Worker, D1 and pages.

An Algorand failure never fails row 14's Bitcoin steps. The run's final failure is reported after the Bitcoin proofs are pushed.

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

**Launch (MainNet)**, on Fred's word, with row 14 task 7.4, after he approves the cost.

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
4. From his own wallet, send the float chosen in Question 3 to the address. The transfer itself costs his wallet's fee: 0.001 ALGO from an ordinary account, 0.003 from a post-quantum one [verified: R2 2.1].

**If a key leaks.** Whoever holds it can spend the float, sign notes from the project's address and rekey the account away. In that case:

1. Make a new key and set it as above.
2. Move what is left, if the account is still the project's.
3. Record in the README the old address's last round and the new address's first round.

Only stamps recorded in the archive's Git count as the project's, so a note signed by a thief and not merged by Fred is not one.

## Later rungs

The frequency is one setting, the `cron` line of `stamp.yml`, now `30 2 * * *`. It can usefully rise only once row 14 writes a manifest more often than once per UTC date. Each faster rung is its own change, with its cost put to Fred then. Research R6 gives the costs (26.28 ALGO a year hourly, 1,576.8 a minute) and the schedulers. Nothing here is built or shaped for them.

## Expected cost (P21, P155)

| Item | Daily | Source |
| --- | --- | --- |
| Fees | 0.003 ALGO a stamp; 1.095 ALGO a year; at most 0.021 ALGO in one night after a backlog | [computed: R2 2.6; D-5 step 4] |
| Minimum balance | 0.1 ALGO held. Closing the account returns it minus the closing fee of 0.003 ALGO | [verified: R2 2.8; R2 2.1] |
| Float | Question 3 | — |
| Staging | 0 (TestNet) | [verified: R5] |
| GitHub minutes | About 1 more minute a night (a second virtual environment, one send, under a minute's wait) in private `archive-staging`, about 30 a month. That is $0 within the free plan's $12 of included compute, or $0.18 a month if it were billed [computed: 30 × $0.006]. 0 once the archive is public | [estimated: R5; measured at the staging run, task 5.2] |
| Node requests | About 12 a night: params, search, account, send, about 5 waits, pending, header and proof. Limit from 2027: 128,000 a day | [estimated: count of D-5's calls; R4] |
| Archive size | About 2.5 KB a night, 0.9 MB a year | [estimated: D-6] |
| Pages, scripts, styles of the site | 0 bytes added; nothing runs on a page request | [measured: file boundary of this change] |

## Risks

- **Congestion.** At a flat 3,000 µAlgo the transaction is refused when the fee per byte times its ~3.2 KB exceeds 3,000 [verified: R2 2.7], and a later run tries again within the 7-day window.
- **The free endpoint.** Nodely's free tier has no SLA and tightens its limits on 2027-01-01; a failed night is retried. Its backup hostnames exist [verified: R4] and are not used, to keep one path.
- **Two new packages in the step that holds the key.** They are pinned with hashes, in their own environment, and run from `main`. `algorand-falcon` has had one release, 0.1.0 [verified: PyPI]. A hostile package could take the float and sign notes from the address (Owner's steps, "If a key leaks").
- **Who can read the secret.** Anyone who can merge a workflow change to the archive's default branch can read it; today that is Fred.
- **The orphaned stamp of a lost commit.** It costs 0.003 ALGO (D-5) and is accepted.
- **GitHub drops or delays a scheduled run.** The next run covers it, as for row 14. In a public repository with no activity for 60 days the schedule is disabled [verified: R5]. With no merges there are no new manifests to stamp, but row 14's upgrades also stop; that is row 14's to handle at launch.
- **`hashlib` without SHA512-256.** Some Python builds lack SHA512-256. The check then says so and exits 1 [estimated: depends on the OpenSSL Python is built with; tested on macOS and Linux, task 4.4].
- **Checking decades from now** needs a trusted source of block headers (E1).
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
| Stamps per ALGO | `strengthen-algorand-roadmap`'s fact line: "the minimum fee of 0.001 ALGO gives about a thousand stamps per ALGO" | A Falcon-signed transaction costs 0.003, so 333 per ALGO. The Roadmap's own words ("hundreds") still hold; the fact line is out of date and is reported to the integrator (task 7.2), not changed here |
| The workflow holds no secret | row 14 D-1 | One secret, read by one step that runs code from `main` (What this changes in row 14) |
| A private repository to cooperate in | the engineer's advice (P161) | Question 1 (c), not suggested: a second credential that writes to the archive |
| A small server per event | the engineer's advice (P161) | The site's existing minute job covers it (research R6); not built |
| Make the key with algokey (the documented tool) | the research's first reading of R1 | The same Python code that signs makes the key: no node software on Fred's Mac, and no doubt about two tools agreeing (Neon review) |

## Questions put to Fred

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

Not answered yet.

## Ease of use first, efficiency second (P123)

- **Volunteers** install, run and read nothing. Agents' instructions and every page are unchanged.
- **Fred** does a once-only setup on his Mac (a clone and a virtual environment) and a few short steps per network, then tops up a float about every year or two.
- **A stranger** checks a stamp with one command and nothing to install.
- **Efficiency.** One transaction a day of about 3.2 KB, one more minute of a run that already exists, no new server, table, cron or page byte, and no code in the site.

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
| A `nightly-stamp` delta for the named files | Astra Other 1 | Accepted as task 2.3: row 14's spec is not on `main` yet, so the delta is written at rebase |
| Closing returns 0.1 ALGO less the closing fee | Grok Other | Accepted (Expected cost) |
| Record the signed attempt durably before broadcast | Astra 2.1 | Refused: a mid-run commit and push for a 0.003 ALGO, rare case (stated in D-5) |
| A check script that recomputes the Falcon signature offline | Astra 4.2 | Refused: the scheme is checked on the chain (D-7 step 5); a stamp proves time, not authorship |
