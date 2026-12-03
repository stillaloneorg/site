TDD: the executor writes the tests first, and the green suite ends each phase. Each scenario in `specs/algorand-stamp/spec.md` has one test with its exact title in the archive's `scripts/test_algorand_stamp.py` (Python `unittest`, the node and indexer faked from recorded, scrubbed TestNet replies in `test/fixtures/algorand/`), except "The recipe confirms a staging stamp", which is the staging check of task 5.4. No real key is used in a test: the tests use a key made from public test words, never the secret.

Writer: the executor the integrator names at build time. Under P118 this is Sol or Sonnet, since the piece is scoped here. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read Algorand's own pages, the engineer's public job, GitHub's, Cloudflare's and Nodely's limits; write `08-brainstorm/algorand-stamp-research.md`
- [x] 1.2 Read row 14's approved design (`feat/add-nightly-stamp`, `16f83b5`), `main` at `a360505`, the decisions through P162
- [x] 1.3 Write `proposal.md`, `design.md`, `tasks.md` and the `algorand-stamp` delta
- [x] 1.4 `openspec validate --all --strict` is green
- [ ] 1.5 Get draft reviews from Astra high (read-only), Gemini Neon high and Grok high. Accept or refuse each finding with a reason, in one fix round; Fable only if they disagree on a blocker (P126, P127)
- [ ] 1.6 Open the pull request `feat/add-algorand-stamp--proposal` → `feat/add-algorand-stamp`

## 2. Gate: Fred approves the proposal and its cost

- [ ] 2.1 Fred answers Questions 1 to 5; record the answers under "Answers" in `design.md` and fit the text to them in one commit
- [ ] 2.2 Fred approves the cost in writing (P155): 0.003 ALGO a stamp, 1.095 ALGO a year at one a day, 0.1 ALGO minimum balance, the float of Question 3
- [ ] 2.3 Row 14 (`add-nightly-stamp`) built and merged: its workflow and scripts in `archive-staging`, its desk part on `main`. Rebase this proposal on row 14's merged names and list the differences in the pull request. Implementation starts after this
- [ ] 2.4 Relay engineer questions E1 to E3 (research R7) to Fred; record any answer in `design.md`. None blocks the build

## 3. Tests first (a pull request in `archive-staging`; Fred merges)

- **Files (archive):** `scripts/test_algorand_stamp.py`, `test/fixtures/algorand/` (recorded TestNet replies for params, search, send, pending and block header; a 400 reply; a reply naming `mainnet-v1.0`), and the note fixture.

- [ ] 3.1 Record the fixtures from TestNet with a throwaway key made from public test words; scrub nothing secret, since none is used
- [ ] 3.2 The six titled tests of the spec, plus untitled tests for an unknown repository, an indexer that fails (no send), a pending transaction never confirmed (`algorand: not confirmed`), dates taken oldest first, and the note's exact bytes; record the red run

## 4. The script and the workflow step (same pull request)

- **Files (archive):** `scripts/algorand-stamp.py`; `scripts/stamp-requirements.txt` (row 14's); `.github/workflows/stamp.yml` (row 14's); `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.

- [ ] 4.1 Pin `py-algorand-sdk` 2.12.x and `algorand-falcon` 0.1.0 with every dependency's hash in `scripts/stamp-requirements.txt`; record the versions and the indexer and node fields the script reads in `docs/decisions.md`
- [ ] 4.2 `scripts/algorand-stamp.py` (design D-1 to D-6): the fixed messages only, the key derived in memory and written nowhere; green run; `python -m unittest` added to `stamp.yml` beside `node --test scripts/`
- [ ] 4.3 `stamp.yml`: the step after row 14's stamp and before its commit, `ALGORAND_STAMP_MNEMONIC` in that step's `env` alone, continue on error, `algorand.json` among the named files committed, and a last step that fails the run when the Algorand step failed (design → What this changes in row 14)
- [ ] 4.4 `README.md`: the recipe of D-7 and the project's address for each network (filled after task 5.2 and at launch); `CLAUDE.md`, `AGENTS.md` ("Where things live", "Run and verify", "State"); `docs/decisions.md`
- [ ] 4.5 Names of internal functions, classes and fixtures may come from the easter-egg list where the meaning fits; the note, `algorand.json`'s fields, the secret's name and every message stay plain (invariant 11)

## 5. Staging run on TestNet (after Fred's merge in `archive-staging`)

- [ ] 5.1 **Fred:** the one-time install and the four TestNet steps of design → Owner's steps
- [ ] 5.2 Before the first run, check the key: the address the Python SDK derives from the secret's words equals the address `algokey pq generate` printed (Fred compares the two; the workflow prints its derived address, never the words). If they differ, stop and ask Fred (engineer question E2)
- [ ] 5.3 One real night on `archive-staging`: record the date, the manifest's SHA-256, the transaction id, round, block time, fee paid, time from send to confirmation, the step's minutes and node requests [measured: staging run record]; then a manual run the same date, which must send nothing new
- [ ] 5.4 Someone other than the builder follows the README recipe on a clone of `archive-staging` with the TestNet indexer: digest, sender and round match (spec "The recipe confirms a staging stamp"); commands and output kept, with no secret

## 6. Launch (owed, on Fred's word, with row 14 task 7.4)

- [ ] 6.1 **Fred:** the three MainNet steps of design → Owner's steps, with the float he chose in Question 3
- [ ] 6.2 The first MainNet night: record its transaction id, round, fee and the account's balance after it; the README's MainNet address filled in

## 7. Knowledge layer (site)

- [ ] 7.1 `docs/decisions.md` in the site: the decision row for this change
- [ ] 7.2 Report to the integrator that the fact line of `strengthen-algorand-roadmap` ("about a thousand stamps per ALGO") is out of date at 0.003 ALGO a stamp (333 per ALGO); the Roadmap's own words stand
