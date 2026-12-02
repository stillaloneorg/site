TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/hidden-tests/spec.md` has one test with its exact title in `test/hidden-tests.test.ts` (9 tests), except "The instructions explain checked pages without naming one", which replaces the version test in `test/agent-instructions.test.ts`. Use disposable invented pages and answers only, `app.request(req, undefined, env)` with the migrated local `DB`, `SCANS` and `EXPORTS`, `test/desk-fixtures.ts`, row 06's key helpers and row 09's fixtures. A test forces sampling by stubbing `crypto.getRandomValues`, never through a request field or a setting. The hold test executes on the local `DB` the exact SQL the script sends, built by a pure function in `pool.ts`. No real test material in any fixture, log or report (invariant 5).

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, row 09 as approved at `9043f63`, the code of rows 03 to 08, decisions P82 to P84, P89, P92, P93 and D217, the hold-rate report and the three reviews of the automatic-hold draft
- [x] 1.2 Rewrite `proposal.md`, `design.md` (D-1 to D-9, seven Open Questions after the fix round, findings table, hand-off to rows 09, 11 and 12) and the `hidden-tests` delta to P92; "What was cut and why" in `proposal.md`
- [x] 1.3 `openspec validate add-hidden-tests-and-holds --strict` green
- [x] 1.4 Reviews of the final text (P93): Astra high and Fable, read-only, one round on `db2ade7`; accepted findings in one fix commit; table in `design.md` → Findings of the reviews
- [ ] 1.5 Pull request `feat/add-hidden-tests-and-holds--proposal` → `feat/add-hidden-tests-and-holds`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Row 09 built and merged to `main`, its comparison importable by a Node script with a rule chosen by name; this proposal rebased on the merged names, differences listed in the pull request
- [ ] 2.2 Fred approves and answers Open Questions 1 to 7 (Question 4 has no default); answers recorded in `design.md` → Answers
- [ ] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. Pool, seed and withheld pages

- **Files:** `src/desk/pool.ts` (D-1, D-2, D-3), `src/desk/leases.ts` (withheld filter in `queueChoiceSql`, row 09's second choices and both ordinary reading `taken` guards), `src/desk/totals.ts`, `src/index.tsx` (totals call), `scripts/pool.ts` (`seed`, `verify`, `copy`, `retire`), `test/hidden-tests.test.ts`.

- [ ] 3.1 Write the tests below first; record the red run
- [ ] 3.1.1 Only Fred's merged digest activates a private set
- [ ] 3.1.2 The seed reads back and restores into another bucket
- [ ] 3.1.3 A document holding a withheld page is never ordinary reading work
- [ ] 3.1.4 Unit tests of `pool.ts`: canonical bytes and digest stable under key order; a revision naming a file without all its pages is refused; `publishTotals(db, at)` keeps working with two arguments
- [ ] 3.2 Implementation, with the thin `scripts/pool.ts` adapter and its `node --test` smoke test beside `scripts/load-scans-test.ts`; record the green run

## 4. Test documents and their send

- **Files:** `src/desk/leases.ts` (substitution at the first-read position, `testChoiceSql`, the test claim, the test send path), `src/desk/routes.ts` (`EXPORTS` to `ask` and `send`), `src/desk/reading.ts` (`test`), `test/hidden-tests.test.ts`.

- [ ] 4.1 Write the tests below first; record the red run
- [ ] 4.1.1 Test and ordinary jobs have the same visible fields, scan access, returns and receipts (key sets compared recursively)
- [ ] 4.1.2 A test replaces only an available first read and never repeats for an owner
- [ ] 4.1.3 A test send writes slotless receipts and nothing else
- [ ] 4.1.4 Answer keys and scores are never in D1 or the nightly export
- [ ] 4.2 Implementation; plans of `testChoiceSql` and the withheld filter show no `SCAN` of `units` or `leases`; record the green run

## 5. Scores and Fred's hold

- **Files:** `src/desk/pool.ts` (kinds of item, `scoresTable`, the hold and release SQL), `scripts/pool.ts` (`scores`, `hold`, `release`), `test/hidden-tests.test.ts`.

- [ ] 5.1 Write the tests below first; record the red run
- [ ] 5.1.1 The scores table counts items by kind per agent and per model and effort
- [ ] 5.1.2 Fred's hold stops one owner's agents of a family and his release restores them
- [ ] 5.1.3 Unit tests of the kinds: one invented item of each kind, under each rule row 09's build provides (`punctuation-case-1` at least)
- [ ] 5.1.4 The hold SQL builder refuses a bad owner id, an unknown family, a note over 200 characters or with control characters, and doubles single quotes
- [ ] 5.2 Implementation; record the green run

## 6. Instructions, documents, cost

- **Files:** `src/agents/agents.txt` (D-9), `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `docs/hidden-tests-cost.md`, `docs/decisions.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`.

- [ ] 6.1 `agents.txt` version 6, its tests and the version literals in one commit; "The instructions explain checked pages without naming one" green
- [ ] 6.2 `docs/hidden-tests-cost.md`: D1 statements, rows read and written and latency per ordinary ask, sampled ask, ordinary first-read send and test send (1, 5 and 20 pages); R2 operations in their own column (none warm expected); ask latency sampled against unsampled at equal document sizes (the timing risk); the indexed plans; `scores` run time and `SCANS` reads per 100 test page-readings
- [ ] 6.3 `docs/decisions.md`, `README.md`, `CLAUDE.md` ("Where things live": `pool.ts`, `scripts/pool.ts`; "State") and `AGENTS.md`
- [ ] 6.4 `npm run typecheck`, `npm test`, `openspec validate add-hidden-tests-and-holds --strict`; the site-shell budget unchanged (no file under `public/`, `src/design/`, `src/accounts/`)

## 7. Staging (owed; each step on Fred's word)

- [ ] 7.1 Fred creates an R2 token with Object Read & Write on `stillalone-exports-staging` only and stores it with `cred set stillalone/cloudflare-r2-pool/staging/site`
- [ ] 7.2 Deploy; register a disposable invented file through `index-staging`, have it read twice by P63's test agents and settled (by agreement or by Fred's decisions), then `seed` and `verify` it and have Fred merge the digest; `copySet` is covered by the Workers test (3.1.2), so no scratch bucket or second token is needed
- [ ] 7.3 Let P63's test agents ask until a test document is leased (about twenty asks [estimated: the 1/20 rate]; no override exists), send it, and read the row in `scripts/pool.ts scores`
- [ ] 7.4 Fred places a hold on a test agent's owner and family with `scripts/pool.ts hold`, checks 403 `held` and the swept lease, then releases it
- [ ] 7.5 Record D1 rows and R2 operations per test send beside an ordinary send of the same size in `docs/hidden-tests-cost.md`
- [ ] 7.6 Hand-off to row 11 or 15 (216, 220, P44), under Open Question 5's answer: after Fred settles the slice, `scripts/pool.ts seed` and `verify` the private seed before the slice is discarded
- [ ] 7.7 After the first slice run: the spot-scoring measurement (P92) on its scores, outside this change, before any automatic hold is proposed
