## Why

Fred wants the record that row 14 stamps on Bitcoin every night stamped on Algorand as well, once a day at first, from a post-quantum account he funds, with the frequency rising as ALGO donations arrive (P146, P147). The Roadmap already promises it in his approved words: "Every night, the fingerprint of everything added to the record is written to Algorand" (`strengthen-algorand-roadmap`, P147). An Algorand engineer advised a GitHub Actions schedule for a regular frequency, the way their own nightly data job publishes on Algorand, and a small server only for a stamp per event (P161). Fred asked for the research from Algorand's own pages first (P162); it is in `08-brainstorm/algorand-stamp-research.md`, and its facts are cited below by section (R1 to R7).

What the research settled [verified, research R1, R2]:

- **A post-quantum account is now native on MainNet.** Consensus v42 (go-algorand 5.0.0) added Falcon-1024 transaction signatures (`pqsig`, scheme `f1`). MainNet's first v42 block was round 64,318,659 on 2026-08-22 [measured, research section 0]. No logic signature, no group of transactions and no opcode budget are needed any more.
- **One stamp costs 0.003 ALGO.** That is the 1,000 µAlgo base fee plus 2,000 µAlgo for the Falcon signature. The account must keep 0.1 ALGO as its minimum balance.
- **The smallest stamp is a zero-ALGO payment to the account itself with the digest in its note.** A note of up to 1,024 bytes is free. Anyone can read the note through a public archival indexer or explorer, with no account.

## What Changes

- **One more step in row 14's nightly archive workflow** (`stamp.yml`). After `ots stamp`, each of row 14's manifests that has no Algorand stamp yet gets one. The step sends a zero-ALGO payment from the project's post-quantum account to itself. Its note names the archive repository, the manifest's path and the manifest's SHA-256, which is the same digest the Bitcoin proof commits to. The step records the transaction in `proofs/<date>/algorand.json`, with the signed transaction's bytes, and that file goes into the same nightly pull request that Fred merges. It needs no new digest, no new table and no change to the desk.
- **Staging stamps on TestNet only, production on MainNet only.** The step checks the node's network before it signs. With no key set, the step stamps nothing and the run goes on.
- **The key** is a 25-word phrase made by Fred with Algorand's own `algokey pq generate` on his Mac. It lives only in one GitHub Actions secret per archive repository, and only the stamping step reads it. Signing uses Algorand's Python SDK and the Algorand Foundation's Falcon package, pinned with hashes beside row 14's client.
- **A failure never blocks the Bitcoin stamp.** The night's other proofs are committed, the run then fails so GitHub sends its failed-run notice, and the next run tries every manifest still without a stamp. Before sending, the step looks for the same note from the same account, so a retry after a lost commit does not pay twice.
- **One recipe for a newcomer** in the archive's README: hash the manifest, look the transaction up on a public indexer with one `curl` command, and compare the two.
- **The frequency is one setting**, the schedule line of `stamp.yml` that the Bitcoin stamp also uses. At one a day it costs 1.095 ALGO a year [computed: 365 × 0.003].

Not built here:

- More than one stamp a day. Row 14 writes one manifest per UTC date, so a faster schedule would find nothing new to stamp. The next rung of the ladder is its own change, with its cost put to Fred then (`design.md` → The ladder).
- The desk mirroring the Algorand stamp, and any page showing it (Question 5).
- A public donation address, which belongs to row 28 (P146).
- Any Algorand stamp on MainNet before launch.

## What Fred should know

- **The cost, for your approval before the build (P155):**
  - 0.003 ALGO a stamp; 1.095 ALGO a year at one a day [computed].
  - 0.1 ALGO held as the account's minimum balance, which comes back if the account is closed.
  - A float you choose (Question 3).
  - 26.28 ALGO a year hourly and 1,576.8 ALGO a year every minute, for the later rungs [computed].
  - Staging uses free TestNet ALGO.
  - GitHub minutes: about one more minute a night in `archive-staging`, inside the free plan's 2,000 [estimated: research R5]; nothing at launch, when the archive is public.
  - The Roadmap's "1 ALGO pays for hundreds of stamps" holds: 333 [computed].
- **Your hands, step by step, are in `design.md` → Owner's steps.** You install Algorand's node software, which only provides the `algokey` tool and runs no node. You make one key for TestNet and, at launch, one for MainNet, and set each phrase as a GitHub secret yourself. You fund the TestNet account from Algorand's free dispenser and, at launch, the MainNet account from your own wallet. The phrase never goes in chat. No volunteer does anything.
- **A leaked key can cost the account's balance and nothing else.** So the account holds only a small float, and donations should go to a separate account you hold (Question 4).
- **Five questions** (`design.md` → Questions put to Fred). Each has its options, a full picture and a suggestion: where the stamp runs, where on the chain it goes, the float, where donations go, and what visitors see.
- **Three questions for the Algorand engineer**, which the pages do not answer (research R7). None blocks the proposal: E1 is about checks decades from now, and E2 and E3 are confirmed on TestNet at build.
- **It builds only after row 14** (`add-nightly-stamp`) is built and merged, because it adds a step to row 14's workflow.

## Capabilities

### New Capabilities

- `algorand-stamp`: the Algorand stamp of each nightly manifest from a post-quantum account, its record in the archive, the network rule, and the stranger's check.

### Modified Capabilities

None in `openspec/specs/`. Row 14's `nightly-stamp` requirements stay as they are. Its workflow gains one step and one secret, and its commit gains one named file per night (`design.md` → What this changes in row 14).

## Impact

- **Archive repository `archive-staging`** (Fred merges; `archive` at launch with row 14 task 7.4):
  - Row 14's `.github/workflows/stamp.yml`: one step with one secret, and a final failure when the Algorand step failed.
  - Row 14's `scripts/stamp-requirements.txt`: two packages and their dependencies, with hashes.
  - New: `scripts/algorand-stamp.py`, `scripts/test_algorand_stamp.py`, and `test/fixtures/algorand/` with recorded TestNet replies, scrubbed.
  - `README.md` (the recipe), `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.
- **Site repository:** this change's folder and one line in `docs/decisions.md`. No code, no migration, no page, no binding, no secret. 0 bytes are added to any page [measured: the file boundary of this change].
- **Secrets:** `ALGORAND_STAMP_MNEMONIC` in `archive-staging` (TestNet) and, at launch, in `archive` (MainNet). Fred sets both.
- **Depends on:** row 14 built and merged, which depends on row 13.
