TDD: the executor writes the tests first, and the green suite ends each phase.

Each scenario in `specs/algorand-stamp/spec.md` has one test with its exact title, in the archive's `scripts/test_algorand_stamp.py` (Python `unittest`). The node and indexer are faked from recorded TestNet replies in `test/fixtures/algorand/`. The exception is "The check confirms a staging stamp", which is the staging check of task 5.4. The tests run without the secret and never use a real key: they use a key made from public test words.

Writer: the executor the integrator names at build time. Under P118 this is Sol or Sonnet, since the piece is scoped here. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read Algorand's own pages, the engineer's public job, and GitHub's, Cloudflare's and Nodely's limits; write `08-brainstorm/algorand-stamp-research.md`
- [x] 1.2 Read:
  - row 14's approved design (`feat/add-nightly-stamp`, `16f83b5`);
  - `main` at `a360505`;
  - the decisions through P162;
  - on 2026-12-04, row 14 as merged (`main` at `a5e41b3` and its four archive patches), with each correction listed in `design.md` → Row 14 as merged.
- [x] 1.3 Write `proposal.md`, `design.md`, `tasks.md` and the `algorand-stamp` delta
- [x] 1.4 `openspec validate --all --strict` is green
- [x] 1.5 Draft reviews by Astra high (read-only), Gemini Neon high and Grok high:
  - each finding accepted or refused with a reason, in one fix round (`design.md` → Review notes);
  - no Fable review, since the three agreed on the blockers (P126, P127).
- [x] 1.6 Open the pull request `feat/add-algorand-stamp--proposal` → `feat/add-algorand-stamp` (pull request 98)

## 2. Gate: Fred approves the proposal and its cost

- [x] 2.1 Fred answers Questions 1 to 5 (P170, P172, P191). Record the answers under "Answers" in `design.md` and fit the text to them in one commit
- [x] 2.2 Fred approves the proposal and its cost in writing (P155):
  - 0.003 ALGO a stamp [estimated: R2, until task 5.2];
  - 1.095 ALGO a year at one a night [computed];
  - at most 0.021 ALGO a night [computed: 7 × 0.003];
  - 0.1 ALGO minimum balance [verified: R2 2.8];
  - the 10 ALGO he funds the MainNet account with (P170).
- [x] 2.3 Row 14 (`add-nightly-stamp`) site half merged on `main` (`a5e41b3`). This proposal is checked against row 14 as merged, and each correction is listed in `design.md` → Row 14 as merged and in the pull request.
- [x] 2.4 The signing-library question goes to the engineer in Fred's reply (drafted for him to send: `ai/claude/20261204-algorand-stamp-reply.md`, P191). Record any answer in `design.md`. Until then it is an assumption that task 5.5 proves; it does not block the build. Engineer question E1 was dropped (P171)
- [ ] 2.5 Row 14's four archive patches are merged in the recreated `archive-staging` (row 14 task 7.1). Implementation of the archive part starts after this
- [ ] 2.6 Once row 14's change is archived into `openspec/specs/`, add the MODIFIED `nightly-stamp` delta for `algorand.json` among the named files (design → What this changes in row 14)

## 3. Tests first (a pull request in `archive-staging`; Fred merges)

- **Files (archive):** `scripts/test_algorand_stamp.py`; `test/fixtures/algorand/`.

- [x] 3.1 Record the read-only fixtures from public TestNet with no key and no send:
  - params, with the genesis id and hash;
  - an indexer search with two pages;
  - an account reply;
  - a block header;
  - a transaction proof;
  - a `pqsig` transaction, as found on the indexer.

  Build the error replies (400, 500, never confirmed) by hand. Before 3.2, check the inner-node rule of the Merkle proof against a recorded proof and header (design D-7, step 3)
- [x] 3.2 Write the titled tests of the spec, plus untitled tests for:
  - an unknown repository;
  - an address set with no key;
  - a low balance;
  - dates oldest first;
  - the note's exact bytes;
  - the lease;
  - a lost submit reply that later confirms;
  - words that do not parse, printed only as `algorand: wrong key`;
  - a write stopped before its rename, which leaves no `algorand.json`.

  The "sent" fixtures are signed locally with the public test key, and the fake node returns them. Record the red run

## 4. The scripts and the workflow steps (same pull request)

- **Files (archive):**
  - new: `scripts/algorand-stamp.py`, `scripts/algorand-check.py`, `scripts/algorand-requirements.txt`;
  - row 14's: `.github/workflows/stamp.yml`;
  - updated: `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.

- [x] 4.1 Pin `py-algorand-sdk` 2.12.x and `algorand-falcon` 0.1.0, with every dependency's hash, in `scripts/algorand-requirements.txt`. In `docs/decisions.md`, record:
  - the versions;
  - the pinned genesis hashes;
  - the node and indexer fields the scripts read.
- [x] 4.2 `scripts/algorand-stamp.py` (design D-1 to D-6), in three modes:
  - `stamp`, with the fixed messages only and the key derived in memory and written nowhere;
  - `new-key`;
  - `address`, which reads the words at a hidden prompt.

  End with a green run
- [x] 4.3 `stamp.yml` (design D-5 and What this changes in row 14):
  - row 14's step "Upgrade and submit nightly proofs" split in two after the Bitcoin stamp and its removal of a failed date's files, with `OPEN`, `LEASE` and `STAMP_FAILED` passed through `$GITHUB_ENV`. Both halves keep `shell: bash`, `set -euo pipefail`, `GH_TOKEN` and `REPOSITORY`; the second defines `auth_git` again. A handled Bitcoin failure lets the first half end well, and row 14's `exit 1` stays the second half's last line;
  - setup into `$RUNNER_TEMP/algorand` from the `main` checkout, after row 14's `.ots` install;
  - tests with no secret, after row 14's `node --test`;
  - the stamp step between the halves, only when the tests step's outcome is `success`, running `$RUNNER_TEMP/algorand/bin/python` and `$RUNNER_TEMP/scripts/algorand-stamp.py`, with `ALGORAND_STAMP_MNEMONIC` in its `env` alone and `vars.ALGORAND_STAMP_ADDRESS`;
  - each Algorand step continues on error, with `timeout-minutes` of 3, 2 and 5;
  - `algorand.json` in row 14's `find` of named files;
  - a last step that fails the run when any Algorand step's `outcome` is `failure`.
- [x] 4.4 `scripts/algorand-check.py` (design D-7), standard library only. Test it on macOS's and Linux's Python 3, including a build without SHA512-256. Built: macOS's own Python 3.9.6 and Homebrew's 3.14 here; Linux's is the workflow's test step on `ubuntu-24.04`, first run at task 5.2 (no Linux here)
- [x] 4.5 Documentation:
  - `README.md`: the one-command check, which address is the project's for each network and from which round (filled after task 5.3 and at launch), and the key-rotation note. It says that the signature on the chain is post-quantum and that the key's custody is only as strong as GitHub's ("you are PQ as long as the full GitHub infra is PQ", P191), and claims no more;
  - `CLAUDE.md` and `AGENTS.md`: "Where things live", "Run and verify" and "State";
  - `docs/decisions.md`.

## 5. Staging run on TestNet (after Fred's merge in `archive-staging`)

- [ ] 5.1 **Fred:** the once-only setup and the four TestNet steps of design → Owner's steps
- [ ] 5.2 One real night on `archive-staging`. Record [measured: staging run record]:
  - the date and the manifest's SHA-256;
  - the transaction id, round and block time;
  - the fee paid, which replaces the estimated 0.003 ALGO in `design.md` and `proposal.md`;
  - the time from send to confirmation;
  - the steps' minutes and the node requests.
- [ ] 5.3 A manual run on the same date must send nothing new. Add a recorded "sent" night to the fixtures, holding no secret. Fill the README's TestNet address
- [ ] 5.4 Someone other than the builder runs the check on a clone of `archive-staging` (spec "The check confirms a staging stamp"). Keep the commands and output, with no secret in them
- [ ] 5.5 The signing-library assumption is proven before any MainNet step: the night of task 5.2 is signed by `algorand-falcon` 0.1.0 with `py-algorand-sdk` 2.12.x inside the unattended job, the network confirms it, and the indexer shows `pqsig` scheme `f1` from the recorded address. If it fails, MainNet waits and the question goes back to Fred

## 6. Launch (owed, on Fred's word, with row 14 task 7.4, after task 5.5)

- [ ] 6.1 **Fred:** the four MainNet steps of design → Owner's steps, including the paper check, funding the account with 10 ALGO (P170)
- [ ] 6.2 The first MainNet night. Record its transaction id, round and fee, and whether the balance is above 0.103 ALGO [computed: minimum balance plus one fee]; do not record the balance itself. Fill in the README's MainNet address

## 7. Knowledge layer (site)

- [x] 7.1 `docs/decisions.md` in the site: the decision row for this change
- [x] 7.2 Report to the integrator that the fact line of `strengthen-algorand-roadmap` ("about a thousand stamps per ALGO") is out of date. At 0.003 ALGO a stamp [estimated, task 5.2] it is 333 per ALGO [computed]; the Roadmap's own words stand
