TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/hidden-tests/spec.md` has one test with its exact title in `test/hidden-tests.test.ts` (4 tests). Use disposable invented pages and texts only, the migrated local `DB`, `SCANS` and `EXPORTS`, `test/desk-fixtures.ts`, row 06's key helpers and row 09's fixtures. The hold test executes on the local `DB` the exact SQL the script sends, built by a pure function in `pool.ts`. No real seed material in any fixture, log or report (invariant 5).

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, row 09 as approved at `9043f63`, the code of rows 03 to 08, decisions P82 to P84, P89, P92, P93, P96, P97 and D217, the hold-rate report and the reviews of the earlier drafts
- [x] 1.2 Cut `proposal.md`, `design.md` and the `hidden-tests` delta to P96 (hold and seed export); "What was cut and why" in `proposal.md`
- [x] 1.3 `openspec validate add-hidden-tests-and-holds --strict` green
- [x] 1.4 Reviews of the cut text: Astra high and Fable, read-only, one round on `da671e5`; accepted findings in one fix commit; table in `design.md` → Findings of the reviews
- [x] 1.5 Pull request `feat/add-hidden-tests-and-holds--proposal` → `feat/add-hidden-tests-and-holds` [PR 36, merged as `e9f9caf` (P98)]

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Row 09 built and merged to `main`, with `compare`, `normalize` and its step 7.1 exclusion test importable by a Node script; this proposal rebased on the merged names, differences listed in the pull request [open: row 09's build is merged into `feat/add-reading-pipeline` (`6f7435a`, P100), not `main`; this build uses its names, differences in the build's pull request]
- [x] 2.2 Fred approves (P96 gave the scope and answers 164.1 to 164.7; 164.5 deferred by P97) [P98 "167a merge"; the answers of P96 and P97 are in `design.md` → Answers; P100 holds no answer for row 10]
- [x] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this [`e9f9caf`; `main` came in through row 09's branch, `6c63e5c` (P101 "179")]

## 3. Seed export

- **Files:** `src/desk/pool.ts` (`seedSet`, `verifySet`), `scripts/pool.ts` (`seed`, `verify`), `test/hidden-tests.test.ts`.

- [x] 3.1 Write the tests below first; record the red run [`0df7ff6`; red 20:10: the file fails with "Cannot find module '../src/desk/pool'"]
- [x] 3.1.1 The seed keeps both readings and every decision of a settled page
- [x] 3.1.2 The seed reads back and a changed byte fails
- [x] 3.1.3 Nothing of the seed is in D1 or the nightly export
- [x] 3.1.4 Unit tests of `pool.ts`: canonical bytes and digest stable under key order; kind `same` for byte-equal spans of an invented line-pair fallback; `effort` and `scan_sha256` null when absent
- [x] 3.2 Implementation (export row 09's step 7.1 exclusion test from `compare.ts` if its build did not), with the thin `scripts/pool.ts` adapter and its `node --test` smoke test beside `scripts/load-scans-test.ts`; record the green run [`c7c92fe`: `compare.ts` exports `clause`; green 20:49: `test/hidden-tests.test.ts` 6 passed, `node --test scripts/pool-test.ts` 2 passed]

## 4. Fred's hold

- **Files:** `src/desk/pool.ts` (the hold and release SQL), `scripts/pool.ts` (`hold`, `release`), `test/hidden-tests.test.ts`.

- [x] 4.1 Write the tests below first; record the red run [`c9fe099`; red 21:07: 2 failed with "holdStatements is not a function", 6 passed]
- [x] 4.1.1 Fred's hold stops one owner's agents of a family and his release restores them
- [x] 4.1.2 The hold SQL builder refuses a bad owner id, an unknown family, a note over 200 characters or with control characters, and doubles single quotes
- [x] 4.2 Implementation; record the green run [`af27988`; green 21:25: 8 passed; mutation without the command-key check: 1 failed]

## 5. Documents and checks

- **Files:** `docs/decisions.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`.

- [x] 5.1 `docs/decisions.md`, `README.md`, `CLAUDE.md` ("Where things live": `pool.ts`, `scripts/pool.ts`; "State") and `AGENTS.md` [`0609234`: decisions 96 to 100 and a row 10 section; README commands; the two instruction files identical]
- [ ] 5.2 Record size per page record, `seed` run time and R2 operations of the staging run (6.2) in `docs/decisions.md` [owed with 6.2; `docs/decisions.md` names it as owed]
- [x] 5.3 `npm run typecheck`, `npm test`, `openspec validate add-hidden-tests-and-holds --strict`; the site-shell budget unchanged (no file under `public/`, `src/design/`, `src/accounts/`) [21:35: tsc clean; 20 files, 309 tests passed in 8.6 s; `node --test` pool and load-scans 9 passed; valid; `git diff 76e45f0 -- public src/design src/accounts` empty, 0 bytes per page]

## 6. Staging (owed; each step on Fred's word)

- [ ] 6.1 Fred creates an R2 token with Object Read on `stillalone-scans-staging` and Object Read & Write on `stillalone-exports-staging` only, and stores it with `cred set stillalone/cloudflare-r2-pool/staging/site`
- [ ] 6.2 Deploy; register a disposable invented file through `index-staging`, have it read twice by P63's test agents and settled (by agreement or by Fred's decisions), then `seed` and `verify` it
- [ ] 6.3 Fred places a hold on a test agent's owner and family with `scripts/pool.ts hold`, checks 403 `held` and the swept lease, then releases it
- [ ] 6.4 Hand-off to row 11 or 15 (216, 217, 220, P44, P97): before the slice run, check whether discarding the staging copies deletes the archive repository or only empties it (P97); after Fred settles the slice, `scripts/pool.ts seed` and `verify` the private seed before the copies are discarded

## 7. Build review fixes (review of pull request 55)

- **Files:** `test/hidden-tests.test.ts`, `src/desk/pool.ts`, `scripts/pool.ts`, `README.md`, `docs/decisions.md`, `design.md` (cost line).

- [x] 7.1 Hold test can fail (rows 1 to 3): a settled page of the owner before the hold, its ledger rows unchanged after hold and release; `owner-nils` has a `claude` agent that stays unheld; that owner's only `gemini` agent is removed, held by a hold and still removed after release [vacuity probe `expect(ledgerBefore).toEqual([])` red; hold `UPDATE` without the owner filter red; agent-row check skipping removed agents red; release setting `state = 'active'` red]
- [x] 7.2 Seed reads only the lines of the page's current comparison (row 5) [new test "lines of an older comparison stay out of the record"; red without `AND l.comparison = ?`]
- [x] 7.3 `inline` moved into `src/desk/pool.ts` and used by the vitest query adapter (row 6) [binding the wrong numbered argument: 5 seed tests red]
- [x] 7.4 `hold` and `release` exit 1 when no agent of that owner and family exists and print `command_event=` (row 4); usage and README say `--owner=<person id>` (row 11) [not covered by a test; first run at 6.3]
- [x] 7.5 Verify refuses a swapped record (row 9) [red without the `record.page` check]; `bytes` counts all records and the revision (row 12) [old count red on the rerun check]; "reading text" wording (row 13); D1 snapshot compares rows (row 14); README refusal clause and the revision object in the decisions log (row 7); the seed's query count in the cost table (row 8)
- [x] 7.6 Fixture variable `damaged` renamed `mj12` (P109 to P112)
- [x] 7.7 `npm run typecheck`, `npm test`, `openspec validate add-hidden-tests-and-holds --strict`, `node --test scripts/pool-test.ts scripts/load-scans-test.ts` [23:22: tsc clean; 20 files, 310 tests passed; node 9 passed]
- [x] 7.8 Second fix layer (review `reva-add-hidden-tests-and-holds`): wrangler's disk log off in both calls (row 1); a malformed credential refused with a fixed message before any fetch (row 2); `verify` hashes the stored bytes (row 3); a hold under a fresh command id while held and after a release (row 4); `verify` checks order, duplicates, references and fields and names refusals by index (rows 5, 9); both reading ids matched (row 7); README lines of rows 6, 11 and 15 [checked by Opus and Fable, `revf2-add-hidden-tests-and-holds`: approve, five optional nits]

After the first slice run, outside this change: the spot-scoring measurement (P92, P96) on the seed's records, required before the tests change is proposed.
