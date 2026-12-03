TDD: the executor writes the tests first, and the green suite ends each phase.

Each scenario in `specs/algorand-stamp/spec.md` has one test with its exact title, in the archive's `scripts/test_algorand_stamp.py` (Python `unittest`). The node and indexer are faked from recorded TestNet replies in `test/fixtures/algorand/`. The exception is "The check confirms a staging stamp", which is the staging check of task 5.4. The tests run without the secret and never use a real key: they use a key made from public test words.

Writer: the executor the integrator names at build time. Under P118 this is Sol or Sonnet, since the piece is scoped here. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read Algorand's own pages, the engineer's public job, and GitHub's, Cloudflare's and Nodely's limits; write `08-brainstorm/algorand-stamp-research.md`
- [x] 1.2 Read:
  - row 14's approved design (`feat/add-nightly-stamp`, `16f83b5`);
  - `main` at `a360505`;
  - the decisions through P162.
- [x] 1.3 Write `proposal.md`, `design.md`, `tasks.md` and the `algorand-stamp` delta
- [x] 1.4 `openspec validate --all --strict` is green
- [x] 1.5 Draft reviews by Astra high (read-only), Gemini Neon high and Grok high:
  - each finding accepted or refused with a reason, in one fix round (`design.md` → Review notes);
  - no Fable review, since the three agreed on the blockers (P126, P127).
- [ ] 1.6 Open the pull request `feat/add-algorand-stamp--proposal` → `feat/add-algorand-stamp`

## 2. Gate: Fred approves the proposal and its cost

- [ ] 2.1 Fred answers Questions 1 to 5. Record the answers under "Answers" in `design.md` and fit the text to them in one commit
- [ ] 2.2 Fred approves the cost in writing (P155):
  - 0.003 ALGO a stamp;
  - 1.095 ALGO a year at one a day;
  - at most 0.021 ALGO a night;
  - 0.1 ALGO minimum balance;
  - the float of Question 3.
- [ ] 2.3 Row 14 (`add-nightly-stamp`) is built and merged: its workflow and scripts in `archive-staging`, its desk part on `main`.
  - Rebase this proposal on row 14's merged names.
  - Add the MODIFIED `nightly-stamp` delta for `algorand.json` among the named files.
  - List the differences in the pull request.
  - Implementation starts after this.
- [ ] 2.4 Relay engineer question E1 (research R7) to Fred, and record any answer in `design.md`. It does not block the build

## 3. Tests first (a pull request in `archive-staging`; Fred merges)

- **Files (archive):** `scripts/test_algorand_stamp.py`; `test/fixtures/algorand/`.

- [ ] 3.1 Record the read-only fixtures from public TestNet with no key and no send:
  - params, with the genesis id and hash;
  - an indexer search with two pages;
  - an account reply;
  - a block header;
  - a transaction proof;
  - a `pqsig` transaction, as found on the indexer.

  Build the error replies (400, 500, never confirmed) by hand. Before 3.2, check the inner-node rule of the Merkle proof against a recorded proof and header (design D-7, step 3)
- [ ] 3.2 Write the titled tests of the spec, plus untitled tests for:
  - an unknown repository;
  - an address set with no key;
  - a low balance;
  - dates oldest first;
  - the note's exact bytes;
  - the lease;
  - a lost submit reply that later confirms.

  The "sent" fixtures are signed locally with the public test key, and the fake node returns them. Record the red run

## 4. The scripts and the workflow steps (same pull request)

- **Files (archive):**
  - new: `scripts/algorand-stamp.py`, `scripts/algorand-check.py`, `scripts/algorand-requirements.txt`;
  - row 14's: `.github/workflows/stamp.yml`;
  - updated: `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.

- [ ] 4.1 Pin `py-algorand-sdk` 2.12.x and `algorand-falcon` 0.1.0, with every dependency's hash, in `scripts/algorand-requirements.txt`. In `docs/decisions.md`, record:
  - the versions;
  - the pinned genesis hashes;
  - the node and indexer fields the scripts read.
- [ ] 4.2 `scripts/algorand-stamp.py` (design D-1 to D-6), in three modes:
  - `stamp`, with the fixed messages only and the key derived in memory and written nowhere;
  - `new-key`;
  - `address`, which reads the words at a hidden prompt.

  End with a green run
- [ ] 4.3 `stamp.yml` (design D-5 and What this changes in row 14):
  - setup from a `main` checkout into `.algorand`;
  - tests with no secret;
  - the stamp step, with `ALGORAND_STAMP_MNEMONIC` in its `env` alone and `vars.ALGORAND_STAMP_ADDRESS`;
  - each step continues on error;
  - `algorand.json` among the named files committed;
  - a last step that fails the run when any Algorand step failed.
- [ ] 4.4 `scripts/algorand-check.py` (design D-7), standard library only. Test it on macOS's and Linux's Python 3, including a build without SHA512-256
- [ ] 4.5 Documentation:
  - `README.md`: the one-command check, which address is the project's for each network and from which round (filled after task 5.3 and at launch), and the key-rotation note;
  - `CLAUDE.md` and `AGENTS.md`: "Where things live", "Run and verify" and "State";
  - `docs/decisions.md`.

## 5. Staging run on TestNet (after Fred's merge in `archive-staging`)

- [ ] 5.1 **Fred:** the once-only setup and the four TestNet steps of design → Owner's steps
- [ ] 5.2 One real night on `archive-staging`. Record [measured: staging run record]:
  - the date and the manifest's SHA-256;
  - the transaction id, round and block time;
  - the fee paid;
  - the time from send to confirmation;
  - the steps' minutes and the node requests.
- [ ] 5.3 A manual run on the same date must send nothing new. Add a recorded "sent" night to the fixtures, holding no secret. Fill the README's TestNet address
- [ ] 5.4 Someone other than the builder runs the check on a clone of `archive-staging` (spec "The check confirms a staging stamp"). Keep the commands and output, with no secret in them

## 6. Launch (owed, on Fred's word, with row 14 task 7.4)

- [ ] 6.1 **Fred:** the four MainNet steps of design → Owner's steps, including the paper check, with the float he chose in Question 3
- [ ] 6.2 The first MainNet night. Record its transaction id, round and fee, and whether the balance is above 0.103 ALGO; do not record the balance itself. Fill in the README's MainNet address

## 7. Knowledge layer (site)

- [ ] 7.1 `docs/decisions.md` in the site: the decision row for this change
- [ ] 7.2 Report to the integrator that the fact line of `strengthen-algorand-roadmap` ("about a thousand stamps per ALGO") is out of date. At 0.003 ALGO a stamp it is 333 per ALGO; the Roadmap's own words stand
