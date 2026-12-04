## Why

Fred wants the record that row 14 stamps on Bitcoin every night to be stamped on Algorand too, from a post-quantum account he funds (P146, P147). The Roadmap already promises this in his approved words: "Every night, the fingerprint of everything added to the record is written to Algorand" (`strengthen-algorand-roadmap`, P147).

At launch there is one stamp a night (P191, "296"). The end goal is one record per document and per science result, reached through hourly stamps as traction and donations allow (P191). This change builds only the nightly stamp (`design.md` → The end goal).

An Algorand engineer first advised a GitHub Actions schedule for a regular frequency (P161). In his reply to Fred's note (P191) he set where the stamp runs: a GitHub Actions job in the archive repository, with the key as that repository's secret. His caveat holds for every word about the stamp: the signature on the chain is post-quantum, and the key's custody is only as strong as GitHub's ("you are PQ as long as the full GitHub infra is PQ"). Fred asked for the research to come from Algorand's own pages first (P162). It is in `08-brainstorm/algorand-stamp-research.md`, and its facts are cited below by section (R1 to R7).

What the research settled [verified: research R1, R2]:

- **A post-quantum account is now native on MainNet.** Consensus v42 (go-algorand 5.0.0) added Falcon-1024 transaction signatures (`pqsig`, scheme `f1`). MainNet's first v42 block was round 64,318,659 on 2026-08-22 [measured: research section 0]. No logic signature, no group of transactions and no opcode budget are needed any more.
- **One stamp should cost 0.003 ALGO**: three times the 1,000 µAlgo minimum fee, because of the Falcon signature [estimated: R2; measured by the TestNet run, task 5.2]. The account must keep 0.1 ALGO as its minimum balance.
- **The smallest stamp is a zero-ALGO payment to the account itself, with the digest in its note.** A note of up to 1,024 bytes costs nothing more. Anyone can read the note through a public archival node or explorer, with no account.

## What Changes

- **Three steps in row 14's nightly archive workflow** (`stamp.yml`): setup and tests before row 14's stamping, and the stamp after the Bitcoin stamp:
  - Row 14's one stamping step is split in two, after the Bitcoin stamp and before its commit, so that only the Algorand step between the two halves reads the key.
  - Each of row 14's manifests from the last 7 days with no Algorand stamp yet gets one, at most 7 a run.
  - The stamp is a zero-ALGO payment from the project's post-quantum account to itself. Its note names the archive repository, the manifest's path and the manifest's SHA-256, the same digest the Bitcoin proof commits to. The manifest lists every changed archive file with its own hash, so each document is provable on its own from the first night. Git's commit hash alone is not stamped, because it is SHA-1 [estimated: GitHub's default, row 14 D-3].
  - The steps record in `proofs/<date>/algorand.json` the transaction, its Merkle proof and the block header, and that file goes into the same nightly pull request Fred merges.
  - There is no new digest, no new table and no change to the desk.
- **Staging stamps on TestNet only, production on MainNet only.** The script pins each network's genesis hash and checks the node against it before signing. It also checks the key's address against the repository's.
- **The key** is 25 words made by Fred on his Mac with the archive's own script (`algorand-stamp.py new-key`), which uses the same Python code that signs.
  - The words live only in one GitHub Actions secret per archive repository, and only the stamping step reads them (P191).
  - That step runs the copy of `main`'s scripts that row 14's run already makes, never the proof branch's.
  - Algorand's Python SDK and the Algorand Foundation's Falcon package are pinned with hashes, in their own environment, apart from the Bitcoin client.
  - That this package pair signs correctly from a native Falcon account in an unattended job is an assumption. The engineer did not answer that question, so the TestNet run proves it before MainNet (task 5.5).
- **No double payment, and a failure never blocks the Bitcoin stamp.**
  - Before sending, the script looks for the same note from the same account.
  - Each transaction has a 20-round window and a lease, so a retry cannot pay twice while the first may still land.
  - On any failure, the night's other proofs are still committed; then the run fails, so GitHub sends its failed-run notice.
- **One check for a newcomer**: `python3 scripts/algorand-check.py proofs/<date>`, with nothing to install.
  - Offline, it checks the manifest's digest, the transaction and its Merkle proof against the stored header.
  - Online, it compares that header with any archival node and confirms the post-quantum signature.
- **One stamp a night**, on row 14's schedule. At 0.003 ALGO a stamp that is 1.095 ALGO a year [computed: 365 × 0.003, from the estimated fee].

Not built here:

- More than one stamp a night, and anything for the end goal: no flag, setting or queue.
- The desk mirroring the Algorand stamp, and any page showing it. The icon on each Document page that opens the stamp's transaction belongs to row 16 (P170 "275.5a", P179 "283.5a").
- A public donation address, which belongs to row 28 (P146).
- Any Algorand stamp on MainNet before launch.

## What Fred should know

- **The cost, for your approval before the build (P155):**
  - 0.003 ALGO a stamp [estimated until the TestNet run]; 1.095 ALGO a year at one a night [computed]. At most 0.021 ALGO in one night, after a backlog [computed: 7 × 0.003].
  - 0.1 ALGO is held as the account's minimum balance. It comes back, less a 0.003 ALGO closing fee, if the account is closed [verified: R2 2.8, 2.1].
  - The 10 ALGO you fund the MainNet account with at the start (P170 "275.3"): about nine years of nightly stamps [computed: (10 − 0.1) / 0.003 = 3,300 stamps]. It is also the most a leaked key can take.
  - Staging uses free TestNet ALGO [verified: R5].
  - GitHub minutes: about one more minute a night in private `archive-staging`, about 30 a month. That is $0 within the free plan's included compute, or $0.18 a month if billed [estimated: research R5]. Nothing once the archive is public.
  - The Roadmap's "1 ALGO pays for hundreds of stamps" holds: 333 [computed].
- **Your steps are in `design.md` → Owner's steps.**
  - A once-only setup on your Mac: a clone and a Python environment. No Algorand node software.
  - Then, per network: make a key with one command, set it as a GitHub secret and its address as a GitHub variable, and fund the address. TestNet funding comes from Algorand's free faucet; at launch, MainNet funding comes from your own wallet.
  - For MainNet you also check your paper copy of the words before funding.
  - The words never go in chat. No volunteer does anything.
- **A leaked key can spend the account's balance, sign notes from its address and rekey it.** It reaches nothing else. So:
  - The account holds only what you fund it with.
  - Only stamps recorded in the archive's Git count.
  - Donations go to a separate account you hold (P170 "275.4a").
- **Your answers** are recorded in `design.md` → Answers (P170, P172, P191).
- **The signing-library question to the Algorand engineer** (is `algorand-falcon` 0.1.0 with the Python SDK the right path) has no answer yet. It stays an assumption that the TestNet run proves before MainNet (task 5.5).
- **It builds only after row 14's archive half is in `archive-staging`.** Row 14's site half is on `main` (`a5e41b3`). Its archive half is four patches that go into the recreated `archive-staging` (row 14 task 7.1). This change adds steps to that workflow.

## Capabilities

### New Capabilities

- `algorand-stamp`: the Algorand stamp of each recent nightly manifest from a post-quantum account; its record and proof in the archive; the network and key rules; and the stranger's check.

### Modified Capabilities

None in `openspec/specs/`. Row 14's `nightly-stamp` is on `main` as the unarchived change `add-nightly-stamp`, and nothing is archived yet (P61). Once it is archived into `openspec/specs/`, its "only the named files" rule gains `algorand.json` as a MODIFIED delta (task 2.6; `design.md` → What this changes in row 14).

## Impact

- **Archive repository `archive-staging`** (Fred merges; `archive` at launch, with row 14 task 7.4):
  - Row 14's `.github/workflows/stamp.yml` gains:
    - three steps, and its one stamping step split in two;
    - one secret, read by one step;
    - one variable;
    - a final failure when an Algorand step failed.
  - New:
    - `scripts/algorand-stamp.py`;
    - `scripts/algorand-check.py`;
    - `scripts/algorand-requirements.txt`;
    - `scripts/test_algorand_stamp.py`;
    - `test/fixtures/algorand/`, with recorded TestNet replies that hold no secret.
  - Updated: `README.md` (the check), `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.
- **Site repository:** this change's folder and one line in `docs/decisions.md`. Nothing else changes in the site: no code, migration, page, binding or secret. 0 bytes are added to any page [measured: the file boundary of this change].
- **Secrets and variables**, set by Fred:
  - `ALGORAND_STAMP_MNEMONIC` and `ALGORAND_STAMP_ADDRESS` in `archive-staging` (TestNet);
  - the same pair at launch in `archive` (MainNet).
- **Depends on:** row 14's archive patches merged in the recreated `archive-staging` (row 14 task 7.1), which follows row 13's staging run.
