## Context

This change stamps row 14's nightly manifest on Algorand, once a day, from a post-quantum account. Row 14 (`add-nightly-stamp`, approved with (a) on its five questions, P126, not built) writes `proofs/<date>/manifest.txt` in the archive with a nightly GitHub workflow, stamps it on Bitcoin with the OpenTimestamps client and opens one pull request that Fred merges. This change adds one step to that workflow. Facts come from `08-brainstorm/algorand-stamp-research.md` (read 2026-12-03, primary pages only; cited as R1 to R7), from row 14's design on `feat/add-nightly-stamp` (`16f83b5`), and from `main` at `a360505`.

| Fact | Where | Consequence here |
| --- | --- | --- |
| Native Falcon-1024 accounts (`pqsig`, scheme `f1`) have been on MainNet since consensus v42, round 64,318,659, 2026-08-22. The logic-signature route and its 4-transaction group are superseded | R1, research section 0 [verified; measured] | One ordinary transaction per stamp, signed with Falcon-1024 (D-3) |
| A Falcon-signed transaction's minimum fee is 3,000 µAlgo; the minimum balance is 100,000 µAlgo; a note of up to 1,024 bytes adds nothing | R2 [verified] | 0.003 ALGO a stamp, 0.1 ALGO held (Expected cost) |
| A zero-ALGO payment to oneself with the digest in its note is the smallest stamp; a box needs an application and costs minimum balance per byte | R3 [verified; computed] | The note (D-2, Question 2) |
| `algokey pq generate` makes the key and prints its 25 words once; `algokey pq import` recreates it; the Python SDK 2.12 signs with `Falcon1024AlgorandSigner` and the Foundation's `algorand-falcon` package | R1 1.13 to 1.18 [verified] | Fred makes the key with algokey; the workflow signs with Python (D-3); the two must agree, checked on TestNet (E2, task 5.2) |
| Nodely's free algod and indexer endpoints are archival, need no token, have no SLA; from 2027-01-01, 128,000 requests a day and 5 a second for scripts | R3 3.9, R4 [verified] | About ten requests a night (Expected cost) |
| GitHub schedules can be delayed or dropped at busy times; the shortest interval is 5 minutes; secrets are redacted in logs, "not guaranteed" | R5 [verified] | Row 14's 02:30 run is off the hour; the next run covers a dropped one; the key is read by one step only (D-5) |
| An Algorand engineer advised a GitHub Actions schedule for a regular frequency, and a small server only for a stamp per event | P161 | GitHub Actions now (Question 1); the per-event rung uses the site's minute job, not a new server (The ladder) |
| Row 14: one manifest per UTC date, written once; the run upgrades every pending proof each night; it commits only named files under `proofs/` on `stamp/nightly`; one pull request carries every unmerged night; no secret; the desk mirrors `manifest.txt`, `manifest.txt.ots` and `status.json` and reads nothing else | row 14 `design.md` D-1 to D-6 | `algorand.json` sits beside them; the desk is unchanged (What this changes in row 14) |
| The Roadmap promises "Every night, the fingerprint of everything added to the record is written to Algorand" and "1 ALGO pays for hundreds of stamps" | `src/pages/roadmap.tsx`, `strengthen-algorand-roadmap` (P147) | Built as promised; 1 / 0.003 = 333 stamps per ALGO [computed] |

## Goals / Non-Goals

Goals:

- Every manifest row 14 writes gets one Algorand transaction from the project's post-quantum account, with the manifest's SHA-256 in its note.
- The transaction and its signed bytes are kept in the archive's Git beside the Bitcoin proof.
- Staging uses TestNet only and production MainNet only.
- The key appears in no file, log or page.
- A newcomer can check a stamp with `sha256sum` and one `curl` command.

Non-goals:

- More than one stamp a day.
- A stamp per event.
- The desk knowing about the stamp, or any page showing it (Question 5).
- A donation address (row 28).
- Rekeying any existing account.
- A logic signature or an application.
- MainNet before launch.

## Decisions

### D-1. What is stamped

The SHA-256 of each `proofs/<date>/manifest.txt`, which is the digest row 14's Bitcoin proof commits to and its `status.json` records as `manifest_sha256`. There is no new digest. A manifest's Algorand stamp is made once; a date without a manifest gets none.

### D-2. The transaction

One payment from the project's address to itself, amount 0, a flat fee of 3,000 µAlgo, and this note. The note is UTF-8 with LF line ends and a final newline:

```
stillalone-stamp 1
repository stillaloneorg/archive
manifest proofs/2026-12-04/manifest.txt
sha256 <64 lowercase hex>
```

About 120 bytes, under the 1,024 that add no fee [verified: R3 3.1]. The words are plain, as everything stored or exchanged must be (invariant 11). Explorers show the note as text, and the indexer's `note-prefix` search finds it by its exact bytes [verified: R3 3.6]. The fee is set by hand, not suggested: a congested network that asks for more refuses the transaction, and the next run tries again (Risks).

### D-3. The account and the key

- **The account.** A new native Falcon-1024 account (`f1`, canonical salt), used for nothing but stamps. Fred makes it with `algokey pq generate` (Owner's steps), which prints its 25 words and address.
- **The key.** The 25 words are the GitHub Actions secret `ALGORAND_STAMP_MNEMONIC`: the TestNet account's in `archive-staging`, the MainNet account's in `archive` at launch. The step derives the key in memory with the Python SDK (`mnemonic.to_pq_seed(words, "f1")`, then `algorand_falcon.falcon1024.Signer.generate(seed)` and `algosdk.signer.Falcon1024AlgorandSigner`), as the SDK's own example does [verified: R1 1.17]. It writes the key nowhere.
- **The secret holds the words, not algokey's key file.** The key file's format is not documented (R1) [not found]. The words are a master secret for future post-quantum schemes too, which does not matter for an account that only stamps.
- **The two tools must give the same address from the same words** (E2) [not found]. Task 5.2 checks this on TestNet before anything touches MainNet. If they differ, the build stops and asks Fred.
- **Packages.** `py-algorand-sdk` 2.12.x and `algorand-falcon` 0.1.0 (wheels for Linux x86_64 [verified: R1 1.18]) go into row 14's `scripts/stamp-requirements.txt` with every dependency's hash, in the same virtual environment as the OpenTimestamps client.

### D-4. Networks: TestNet for staging, MainNet for production only

| Repository | Network | Expected `genesis-id` | algod | indexer |
| --- | --- | --- | --- | --- |
| `stillaloneorg/archive-staging` | TestNet | `testnet-v1.0` | `https://testnet-api.4160.nodely.dev` | `https://testnet-idx.4160.nodely.dev` |
| `stillaloneorg/archive` | MainNet | `mainnet-v1.0` | `https://mainnet-api.4160.nodely.dev` | `https://mainnet-idx.4160.nodely.dev` |

The script chooses the network from `GITHUB_REPOSITORY` and nothing else. It reads `GET /v2/transactions/params` first and stops before signing if `genesis-id` is not the one expected. Any other repository stops it.

**Why TestNet for staging, not nothing and not MainNet:**

- Staging must exercise the whole path before real ALGO is spent: the key, the Falcon signature, the fee, the note, the lookup and the record. TestNet ALGO is free from Algorand's dispenser [verified: R5].
- Stamping staging's invented documents on MainNet would spend Fred's ALGO on a record that is not the project's.
- Staging and production never share an account or a key, as they never share a database, a bucket or a repository (invariant 9).

### D-5. The step in row 14's run

`scripts/algorand-stamp.py proofs` runs after row 14's stamp (its D-4 step 3) and before its commit (step 5). The secret is given in the `env` of this step alone; no other step can read it. The step runs as follows:

1. **No key.** With `ALGORAND_STAMP_MNEMONIC` empty, the step prints `algorand: no key, skipped` and ends well. This is the state of a repository Fred has not set up, so building this change before he funds an account is safe.
2. **The network.** As D-4. On a mismatch the step stops with `algorand: wrong network`.
3. **Each date in order.** For each `proofs/<date>/manifest.txt` on the branch with no `algorand.json` beside it, oldest date first:
   1. **Digest.** The SHA-256 of the manifest's bytes must equal `status.json`'s `manifest_sha256`; otherwise the step stops with `algorand: manifest digest`.
   2. **Look before sending.** One indexer search: the sender is the project's address, type `pay`, and `note-prefix` is the whole note. A confirmed match is recorded, not sent again. A failed search stops the step: it never sends blind.
   3. **Send.** Otherwise the step builds and signs the payment (D-2) and submits it with `POST /v2/transactions`. It polls `GET /v2/transactions/pending/<txid>` for up to 20 rounds, about a minute [estimated: about 2.9 s a round, consensus.go comment].
   4. **Round time.** It reads the confirmed round's time from `GET /v2/blocks/<round>?header-only=true` (`ts`).
   5. **Record.** It writes `algorand.json` (D-6). The step never overwrites an existing `algorand.json`.
4. **Failure.** The step stops at the first failure with one fixed message: `algorand: send refused`, `algorand: not confirmed`, `algorand: node unavailable`, `algorand: indexer unavailable`, `algorand: wrong network`, `algorand: manifest digest` or `algorand: unknown repository`. Dates it finished keep their `algorand.json`. No message holds a reply body, a note, the address's balance or any word of the key.
5. **In the workflow.** The step is marked to continue on error, so row 14's commit, push and pull request still happen. A last step then fails the run when this step failed, and GitHub sends its failed-run notice to Fred. The next run tries every date that still has no `algorand.json`.

**Retries.** A run that sent a transaction and then lost its commit leaves a stamp on the chain with no file. The next run finds it in step 3.2 and records it without paying again. An empty account fails the run every night until it is topped up, while Bitcoin goes on.

### D-6. `proofs/<date>/algorand.json`

It is written once and never changed, in the same commit as the night's other proofs:

```json
{
  "network": "mainnet-v1.0",
  "address": "<58 characters>",
  "txid": "<52 characters>",
  "round": 67600000,
  "round_time": "2026-12-04T02:32:10Z",
  "manifest_sha256": "<64 hex>",
  "note": "stillalone-stamp 1\nrepository stillaloneorg/archive\nmanifest proofs/2026-12-04/manifest.txt\nsha256 <64 hex>\n",
  "fee": 3000,
  "signed_transaction": "<base64 of the signed transaction as sent>",
  "found_on_chain": false
}
```

- `round_time` is the block header's own time, read from the endpoint in D-4.
- `found_on_chain` is `true` when step 3.2 recorded an earlier transaction. In that case `signed_transaction` is `null`, and the transaction's id and round point to it on the chain. This happens only after a lost commit.
- The signed bytes let anyone recompute the transaction id and check the Falcon signature offline. They are about 3.2 KB, so the file is about 4.6 KB in base64 [estimated: R2 2.4]. That is about 1.7 MB a year at one a day [computed: 4.6 KB × 365].
- This file in Git is the proof (invariant 1). The chain is where a stranger confirms it, and no database holds it.

### D-7. The stranger's check

The archive's README gets this recipe, beside row 14's:

```
git clone https://github.com/stillaloneorg/archive && cd archive
sha256sum proofs/2026-12-04/manifest.txt
cat proofs/2026-12-04/algorand.json
curl -s https://mainnet-idx.4160.nodely.dev/v2/transactions/<txid> | python3 -c 'import sys, json, base64; t = json.load(sys.stdin)["transaction"]; print(t["confirmed-round"], t["sender"]); print(base64.b64decode(t["note"]).decode())'
```

1. The `sha256` line of the printed note must equal the `sha256sum` output.
2. The sender must be the address the README names as the project's.
3. The round must be the one in `algorand.json`.

The check needs no account, no wallet and no install beyond Git, `curl` and Python 3. The same transaction id can be pasted into any public Algorand explorer, such as Lora [verified: R3 3.8]. What the stamp shows: the manifest's bytes existed before that round's time, and a Falcon-1024 key that is the project's signed them.

**Ten years on.** A stranger needs a source that kept MainNet's history: an archival node they run (about 2 TB in 2023 [verified: R3 3.10]), any public archival indexer, or an explorer. Which source the Foundation expects to last is engineer question E1. Everything else the check needs is in Git.

## What this changes in row 14

The build edits row 14's archive files after row 14 is merged. Row 14's approved text changes only in these places:

- **D-1.** The workflow has one secret, `ALGORAND_STAMP_MNEMONIC`, given to the Algorand step alone. Row 14's "No secret" holds for every other step.
- **D-4.**
  - Step 3 is followed by this change's D-5.
  - Step 5's named files gain `algorand.json`.
  - "Files change only when a night is stamped, its proof is upgraded or it is confirmed" gains "or it gets its Algorand stamp".
  - After step 6, the run fails if the Algorand step failed.
- **Requirement "Proofs live in the archive and are upgraded until confirmed".** Its "only the named files" now includes `algorand.json`. This change's spec states that rule, and the build carries the sentence into row 14's capability when row 14 is archived.
- **Not changed:**
  - The manifest, its date rule and its bytes.
  - `status.json`.
  - The desk's mirror, E9, `stamp_files` and `stampState`.
  - `verify.ts --stamp`.
  - The site's Worker, D1 and pages.

## Owner's steps

Fred types every step himself. The 25 words and the key file never go in chat, in a file in a repository, or to anyone. A volunteer does nothing.

**Once, on his Mac.** Install Algorand's node software, which provides `algokey`. The `-n` flag keeps any node from starting [verified: R1 1.16].

```bash
mkdir ~/node
```
```bash
cd ~/node
```
```bash
curl https://raw.githubusercontent.com/algorand/go-algorand/rel/stable/cmd/updater/update.sh -O
```
```bash
chmod 744 update.sh
```
```bash
./update.sh -i -c stable -p ~/node -d ~/node/data -n
```

**Staging (TestNet), after the build is merged in `archive-staging`.**

1. Make the TestNet key. It prints 25 words and an address:
   ```bash
   ~/node/algokey pq generate -k ~/algorand-stamp-testnet.key
   ```
2. Set the secret: run the command below and paste the 25 words at its prompt. The same can be done on GitHub: `archive-staging` → Settings → Secrets and variables → Actions → New repository secret, named `ALGORAND_STAMP_MNEMONIC`.
   ```bash
   gh secret set ALGORAND_STAMP_MNEMONIC --repo stillaloneorg/archive-staging
   ```
3. Fund the printed address at Algorand's TestNet dispenser, https://dispenser.testnet.aws.algodev.network/ (Google sign-in and a reCAPTCHA; free) [verified: R5].
4. Remove the key file. The secret holds the words, and a TestNet key needs no backup:
   ```bash
   rm ~/algorand-stamp-testnet.key
   ```

**Launch (MainNet), on Fred's word, with row 14 task 7.4, after he approves the cost.**

1. Make the MainNet key, then write the 25 words on paper and keep them offline. They are the only backup:
   ```bash
   ~/node/algokey pq generate -k ~/algorand-stamp-mainnet.key
   ```
2. Set the secret on the production archive:
   ```bash
   gh secret set ALGORAND_STAMP_MNEMONIC --repo stillaloneorg/archive
   ```
3. From his own wallet, send the float chosen in Question 3 to the printed address.
4. Remove the key file:
   ```bash
   rm ~/algorand-stamp-mainnet.key
   ```

The address is public by nature. The first stamp's `algorand.json` records it, and the README names it.

## The ladder

The frequency is one setting, the `cron` line of `stamp.yml`, now `30 2 * * *`. It can rise only when there is something new to stamp more often:

| Rung | ALGO a year [computed: R2] | What else it needs | Scheduler |
| --- | --- | --- | --- |
| Daily (this change) | 1.095 | nothing | row 14's workflow |
| Hourly | 26.28 | row 14 writes a manifest per hour instead of per date (its D-2 rule and folder names) | the same workflow; GitHub allows every 5 minutes, with delays |
| Every minute | 1,576.8 | a digest per minute | not GitHub (5-minute minimum); the site's minute job, with the key as a Worker secret and the proof brought back to Git |
| Every event | at most the minute figure, if each minute's events share one note (32 digests fit in 1,024 bytes, or one Merkle root) | each publication's file hashes (row 13's E6) | the site's minute job; no new server, unless a stamp is wanted within seconds |

Each rung beyond daily is its own change, with its cost put to Fred then. It is not built here, and nothing here is shaped for it beyond the one setting.

## Expected cost (P21, P155)

| Item | Daily | Source |
| --- | --- | --- |
| Fees | 0.003 ALGO a stamp; 1.095 ALGO a year | [computed: R2 2.6] |
| Minimum balance | 0.1 ALGO held, returned if the account is closed | [verified: R2 2.8] |
| Float | Question 3 | — |
| Staging | 0 (TestNet) | [verified: R5] |
| GitHub minutes | about 1 more minute a night (two wheels, one send, up to a minute's wait) in private `archive-staging`, about 30 a month within the free plan's 2,000; 0 when the archive is public | [estimated: R5; measured at the staging run, task 5.3] |
| Node requests | about 10 a night (params, search, send, up to 20 polls on a slow night, one block header) against 128,000 a day from 2027 | [estimated: count of D-5's calls; R4] |
| Archive size | about 4.6 KB a night, 1.7 MB a year | [estimated: D-6] |
| Pages, scripts, styles of the site | 0 bytes added; nothing runs on a page request | [measured: file boundary of this change] |

## Risks

- **Congestion.** At a flat 3,000 µAlgo the transaction may be refused while the network is congested, and the next night tries again. Whether a Falcon transaction's ~3.2 KB counts under the fee-per-byte rule is engineer question E3 [not found].
- **The free endpoint.** Nodely's free tier has no SLA and changes its limits on 2027-01-01. A failed night is retried. Its backup hostnames exist [verified: R4] and are not used, to keep one path.
- **Two new packages in a job that holds the key.** They are pinned with hashes. `algorand-falcon` has had one release, 0.1.0 [verified: PyPI]. The most a hostile package could take is the float (Question 3).
- **Who can read the secret.** Anyone who can merge a workflow change to the archive's default branch can read it; today that is Fred.
- **The tools disagree on the key** (E2). This is caught on TestNet by task 5.2, before MainNet.
- **GitHub drops or delays a scheduled run.** The next run covers it, as for row 14. In a public repository with no activity for 60 days the schedule is disabled [verified: R5]. With no merges there are no new manifests to stamp, but row 14's upgrades also stop; that is row 14's to handle at launch.
- **Checking decades from now** needs an archival source outside Git (E1).
- **The chain's consensus is not yet post-quantum.** The account's signature is, and the chain's history is sealed by Falcon-signed state proofs; block agreement still uses Ed25519 [verified: R1 1.9, 1.12].

## Rollback

Delete the secret: the step then skips, and Bitcoin is untouched. Or merge a pull request that removes the step. Keep every `algorand.json`. There is nothing to roll back in the site.

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Native Falcon accounts exist or not | `platform-facts.md` section 9: the May 2026 post against the technology page | Both right at their dates; native since v42, 2026-08-22 [measured] (research section 0) |
| Stamps per ALGO | `strengthen-algorand-roadmap`'s fact line: "the minimum fee of 0.001 ALGO gives about a thousand stamps per ALGO" | A Falcon-signed transaction costs 0.003, so 333 per ALGO. The Roadmap's own words ("hundreds") still hold; the fact line is out of date and is reported to the integrator, not changed here |
| The workflow holds no secret | row 14 D-1 | One secret, read by one step (What this changes in row 14) |
| A private repository to cooperate in | the engineer's advice (P161) | Question 1 (c), not suggested: a second credential that writes to the archive |
| A small server per event | the engineer's advice (P161) | The site's existing minute job covers it (The ladder) |
| The frequency as one setting | the job brief | One setting, the cron line; above daily it needs a row 14 change, which is the next rung |

## Questions put to Fred

1. **Where does the stamp run?**
   - (a) **A step in row 14's nightly workflow in the archive (GitHub Actions).**
     - What you do: set one secret per archive repository, TestNet now and MainNet at launch (Owner's steps).
     - Cost: about one more Actions minute a night in private `archive-staging` (free plan: 2,000 a month), nothing when the archive is public.
     - What can go wrong: GitHub delays or drops a scheduled run at busy times; row 14 runs at 02:30, off the hour, and the next run covers a dropped one. Anyone who can merge a workflow change to the archive can read the secret; today that is you.
     - What a visitor sees: nothing new on the site; `algorand.json` appears in `proofs/` beside the Bitcoin proof.
     - How far it goes: every 5 minutes at most.
   - (b) **The site's minute job (Cloudflare Worker).**
     - What you do: `npx wrangler secret put ALGORAND_STAMP_MNEMONIC --env staging`, and with `--env production` at launch.
     - Cost: no Actions minutes; Worker CPU within the paid plan [estimated: R5]; the Worker grows by the SDK and the Falcon WebAssembly (385 KB unpacked [verified: R1 1.19]), on the server only, so no page grows.
     - What can go wrong: the Worker does not hold the manifest. It would mirror it hourly, then write `algorand.json` into the archive through row 13's Publisher App, a second writer path. Keeping the proof only in D1 instead would break invariant 1. Anyone who can deploy the site can read the secret.
     - What a visitor sees: nothing new.
     - How far it goes: every minute.
   - (c) **A separate workflow in its own private repository**, as the engineer suggested for working together.
     - What you do: create the repository, set the secret there, and give its workflow a credential that can write to the archive's `proofs/` (a fine-grained token or an app installation).
     - Cost: the same minutes as (a).
     - What can go wrong: one more repository and one more credential that can write to the archive. The proof reaches the archive through a second pull request a night.
     - What it gains: an outside engineer can be invited without access to the archive.
     - What a visitor sees: nothing new.

   **Suggested: (a).** It is one step next to the Bitcoin stamp, the proof lands in the same pull request, the only new credential is the stamping key, and it is the engineer's own pattern. (b) is for the minute rung.

2. **Where on the chain does the stamp go?**
   - (a) **The note of a zero-ALGO payment to the account itself.**
     - Cost: 0.003 ALGO a stamp and no minimum balance beyond the base 0.1 ALGO.
     - Who can check it: anyone, by transaction id or note, on any archival indexer or explorer.
     - What can go wrong: a non-archival node keeps only the last 1,000 blocks, about 50 minutes [computed: 1,000 × 2.9 s], so the check needs an archival source (D-7).
   - (b) **A box of an application.**
     - Cost: creating the application adds 0.1 ALGO to the creator's minimum balance. Each stamp locks 0.0281 ALGO in its box for as long as the box exists [computed: 2,500 + 400 × (32-byte name + 32-byte value) µAlgo], and each write is still a transaction with its fee.
     - What can go wrong: a program to write and have checked; an application's own address is on the Ed25519 curve about half the time [verified: R3 3.4]; a box shows its current value, and older values need history reads, which Nodely charges for on MainNet [verified: R3 3.13].
     - What it gains: the program could enforce rules, such as one stamp a date.

   **Suggested: (a)**, the smallest and the easiest for a stranger to check.

3. **How much does the MainNet account hold (the float)?** Whatever it holds is the most a leaked key can cost.
   - (a) **1.2 ALGO**: 0.1 minimum balance and 366 stamps, about a year. You top it up once a year.
   - (b) **2 ALGO**: 633 stamps, about 1.7 years [computed: (2 − 0.1) / 0.003].
   - (c) **5 ALGO**: 1,633 stamps, about 4.5 years.

   When it runs out, the run fails each night and GitHub tells you; Bitcoin goes on. **Suggested: (b)**, the fewest top-ups for a loss that stays small.

4. **Where do ALGO donations go?** This is the principle only; the address itself belongs to row 28, which is parked.
   - (a) **To a separate account you hold offline**, ideally post-quantum (for example a Quantum Account in Pera [verified: R1 1.20]). You move the float to the stamping account by hand when GitHub reports it empty.
     - A leaked stamping key costs at most the float.
     - The public sees the donation address that row 28 shows.
   - (b) **Straight to the stamping address.**
     - Simplest for donors and for you: no top-ups.
     - A leaked stamping key costs everything donated.

   **Suggested: (a).**

5. **What do visitors see of the Algorand stamp now?**
   - (a) **Nothing new on the site.**
     - The approved Roadmap entries stay as they are.
     - The proof is in the archive's `proofs/`, with the README recipe.
     - Row 16 decides later what the Document page shows.
     - Cost: nothing.
   - (b) **One line on Status**, with these words for your approval: "Algorand stamp: last on 4 December 2026, round 67,600,000."
     - Needs: the desk's hourly mirror to read `algorand.json` (one more blob read a night and one new event or field), and a change to row 25's Status page.
     - A failed read shows "—", never an old value (invariant 2).
     - Cost: about 70 bytes on `/status` [estimated: the quoted line], and a few GitHub reads an hour.
   - (c) **On each Document page (row 16)**, beside the Bitcoin block, with these words for your approval: "Also stamped on Algorand, round 67,600,000", linking to the transaction on a public explorer.
     - Needs: the same mirror, row 16's page, and a link to a third-party explorer.

   **Suggested: (a).** The stamp is checkable from the archive alone, and both (b) and (c) add a desk mirror that the daily rung does not need.

## Answers

Not answered yet.

## Ease of use first, efficiency second (P123)

- **Volunteers** install, run and read nothing. Agents' instructions and every page are unchanged.
- **Fred** does a one-time install of Algorand's tool and four short steps per network, then tops up a float about once a year or two.
- **A stranger** checks a stamp with `sha256sum` and one `curl`.
- **Efficiency.** One transaction a day of about 3.2 KB, one more minute of a run that already exists, no new server, table, cron or page byte, and no code in the site.

## Review notes

To be filled after the draft's reviews (Astra, Gemini Neon, Grok; P126, P127).
