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

- [ ] 3.1 Write the tests below first; record the red run
- [ ] 3.1.1 The seed keeps both readings and every decision of a settled page
- [ ] 3.1.2 The seed reads back and a changed byte fails
- [ ] 3.1.3 Nothing of the seed is in D1 or the nightly export
- [ ] 3.1.4 Unit tests of `pool.ts`: canonical bytes and digest stable under key order; kind `same` for byte-equal spans of an invented line-pair fallback; `effort` and `scan_sha256` null when absent
- [ ] 3.2 Implementation (export row 09's step 7.1 exclusion test from `compare.ts` if its build did not), with the thin `scripts/pool.ts` adapter and its `node --test` smoke test beside `scripts/load-scans-test.ts`; record the green run

## 4. Fred's hold

- **Files:** `src/desk/pool.ts` (the hold and release SQL), `scripts/pool.ts` (`hold`, `release`), `test/hidden-tests.test.ts`.

- [ ] 4.1 Write the tests below first; record the red run
- [ ] 4.1.1 Fred's hold stops one owner's agents of a family and his release restores them
- [ ] 4.1.2 The hold SQL builder refuses a bad owner id, an unknown family, a note over 200 characters or with control characters, and doubles single quotes
- [ ] 4.2 Implementation; record the green run

## 5. Documents and checks

- **Files:** `docs/decisions.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`.

- [ ] 5.1 `docs/decisions.md`, `README.md`, `CLAUDE.md` ("Where things live": `pool.ts`, `scripts/pool.ts`; "State") and `AGENTS.md`
- [ ] 5.2 Record size per page record, `seed` run time and R2 operations of the staging run (6.2) in `docs/decisions.md`
- [ ] 5.3 `npm run typecheck`, `npm test`, `openspec validate add-hidden-tests-and-holds --strict`; the site-shell budget unchanged (no file under `public/`, `src/design/`, `src/accounts/`)

## 6. Staging (owed; each step on Fred's word)

- [ ] 6.1 Fred creates an R2 token with Object Read on `stillalone-scans-staging` and Object Read & Write on `stillalone-exports-staging` only, and stores it with `cred set stillalone/cloudflare-r2-pool/staging/site`
- [ ] 6.2 Deploy; register a disposable invented file through `index-staging`, have it read twice by P63's test agents and settled (by agreement or by Fred's decisions), then `seed` and `verify` it
- [ ] 6.3 Fred places a hold on a test agent's owner and family with `scripts/pool.ts hold`, checks 403 `held` and the swept lease, then releases it
- [ ] 6.4 Hand-off to row 11 or 15 (216, 217, 220, P44, P97): before the slice run, check whether discarding the staging copies deletes the archive repository or only empties it (P97); after Fred settles the slice, `scripts/pool.ts seed` and `verify` the private seed before the copies are discarded

After the first slice run, outside this change: the spot-scoring measurement (P92, P96) on the seed's records, required before the tests change is proposed.
