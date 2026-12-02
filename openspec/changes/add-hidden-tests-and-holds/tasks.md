TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/hidden-tests/spec.md` has one test with its exact title in `test/hidden-tests.test.ts` (16 tests), except "The instructions explain checks and holds without naming a test page", which replaces the version test in `test/agent-instructions.test.ts`, and the January/February scenario, which extends `test/points-ledger.test.ts`. Use disposable invented pages and answers only, `app.request(req, undefined, env)` with the migrated local `DB`, `SCANS` and `EXPORTS`, `test/desk-fixtures.ts`, row 06's key helpers and row 09's fixtures. A test forces sampling by stubbing `crypto.getRandomValues`, never through a request field or a setting. Seed readings at the wanted time through `readingStatements`' `at` (events are never moved). Run the minute jobs through `worker.scheduled`. No real test material in any fixture, log or report (invariant 5).

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `24874f3`, row 09's proposal at `0aab6b9` (re-read as approved at `9043f63` for the second review), the code and designs of rows 03 to 09, the planning files the prompt names and decisions P1 to P84. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-17, nine Open Questions, "What rows 11 and 12 can rely on") and the `hidden-tests` delta
- [x] 1.3 `openspec validate add-hidden-tests-and-holds --strict` green
- [x] 1.4 One cross-review round each (P14, P75): Astra high (Codex, account C) on the first draft, Gemini Neon high (Antigravity) on the revised draft after its quota reset; matrix in `design.md` → Cross-review; accepted findings applied; validation green again. Second review (twelve findings) applied after merging row 09 as approved; table in `design.md` → Second review
- [ ] 1.5 Pull request `feat/add-hidden-tests-and-holds--proposal` → `feat/add-hidden-tests-and-holds`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Row 09 approved and merged to `main`; this proposal rebased on the merged names, differences listed in the pull request
- [ ] 2.2 Fred approves and answers or accepts the defaults of Open Questions 1 to 9; answers recorded in `design.md` → Answers
- [ ] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. Schema, private pool, activation

- **Files:** `migrations/0008_hidden_tests_and_holds.sql` (D-8), `src/desk/pool.ts` (D-1, D-2, D-4), `src/desk/export.ts` (`redo` before `events`), `src/desk/jobs.ts` and `src/index.tsx` row 03 block (job `checks`), `scripts/pool.ts` (D-3), `test/hidden-tests.test.ts`, `test/database-operations.test.ts`.

- [ ] 3.1 Write the tests below first; record the red run
- [ ] 3.1.1 Only Fred's merged digest activates a complete private set
- [ ] 3.1.2 An empty language uses agreement alone and a broken approved set records no failure
- [ ] 3.1.3 Three distinct people confirm the same revision before a page joins the pool
- [ ] 3.1.4 Answer keys and test membership are never in D1 or the nightly export (its export half; the hold half is completed in 4.1)
- [ ] 3.1.5 The export round trip includes `redo` (seed one row); the job-count assertions in `test/database-operations.test.ts` and `test/registry-sync.test.ts` include `checks`; `publishTotals(db, at)` keeps working with two arguments
- [ ] 3.1.6 Unit tests of `pool.ts`: canonical bytes and digest are stable under key order; offered = active ∩ head; withheld = active ∪ head ∪ reserved; the conditional head, subject and exposure writes retry a lost race
- [ ] 3.2 Migration (with the `lines.decision` backfill), `pool.ts` (including `seedSet`, `verifySet`, `copySet` over minimal interfaces, called with the local bindings in the test of 6.1.7), the `checks` job's set verification and marker with its `.catch` in `src/index.tsx`, `routes.ts` passing `EXPORTS` to `ask`, `send` and `return`, the thin `scripts/pool.ts` adapter (`node --test` smoke test beside `scripts/load-scans-test.ts`); record the green run

## 4. Test documents, scoring and the agent hold

- **Files:** `src/desk/leases.ts` (sampling at the first-read position, `testChoiceSql`, the test `taken`, document-level withheld filter in both reading choices and guards, the assignment lookup on every first-read send, the test send path), `src/desk/reading.ts` (`check`; `settlePage`: `ON CONFLICT DO NOTHING` and `held` rows for readings under redo), `src/desk/accept.ts` (`check` → `none`), `src/desk/holds.ts` (`holdStatements`, `setHold` kept), `test/hidden-tests.test.ts`, `test/points-ledger.test.ts`.

- [ ] 4.1 Write the tests below first; record the red run
- [ ] 4.1.1 Test and ordinary jobs have the same visible fields, scan access, returns and receipts (key sets compared recursively)
- [ ] 4.1.2 A wrong send holds the window once and a lost reply returns its original receipts
- [ ] 4.1.3 Settlement racing the hold cannot count a held unpaid slot (both orders, built as separate batches)
- [ ] 4.1.4 Complete 3.1.4 with the hold rows
- [ ] 4.1.5 `setHold`'s existing ledger test passes unchanged
- [ ] 4.2 Implementation; then measure the hold batch at 100, 1,000 and 10,000 sources (D1 rows written, duration) and record it in `docs/hidden-tests-cost.md`; plans of `testChoiceSql` and the window show no `SCAN` of `units`, `events` or `ledger`

## 5. Redo of readings and decisions

- **Files:** `src/desk/holds.ts` (slot changes, lease ending, `recordKnownLine`), `src/desk/leases.ts` (redo exclusion in both choices and both ordinary reading `taken` guards (first, second)), `src/desk/reading.ts` (`decideLine`: three guards, `lines.decision`, redo resolution), `test/hidden-tests.test.ts`.

- [ ] 5.1 Write the tests below first; record the red run
- [ ] 5.1.1 A held first or second reader gets a blind redo from an eligible different family
- [ ] 5.1.2 An unaffected partner keeps credit and a stale comparison cannot close the reopened page
- [ ] 5.1.3 A held settler's lines return for someone else and a replacement line pays once
- [ ] 5.2 Implementation; mutation checks: drop the redo exclusion from the second `taken` guard, the redo-owner guard from `decideLine`, and `lines.decision` ordering from `agreedText` (order by line id instead), and see 5.1.1, 5.1.2 and 5.1.3 fail

## 6. Recovery, release and pay

- **Files:** `src/desk/routes.ts` (middleware), `src/desk/leases.ts` (`leaseAgentFailure`, `recoveryFailure`, ordinary `taken` guards, `scan`, `sweepLeases` without `held`), `src/desk/holds.ts` (release, redo resolution in `checks`), `src/desk/compare.ts` (`agreedText`), `src/desk/totals.ts` (withheld filter), `src/index.tsx` (totals call), `test/hidden-tests.test.ts`, `test/points-ledger.test.ts`.

- [ ] 6.1 Write the tests below first; record the red run
- [ ] 6.1.1 A held agent can finish recovery through the lease sweep but cannot take ordinary work
- [ ] 6.1.2 Re-pairing cannot clear a hold and release cannot revive a removed key
- [ ] 6.1.3 The fifth passing page releases the reader and the twentieth passing line releases the settler
- [ ] 6.1.4 A recovery failure resets the streak and a retry never advances it
- [ ] 6.1.5 Release before redo and redo before release pay the same surviving sources once
- [ ] 6.1.6 January credit stays with January's team and a first February acceptance uses February's team (extends the existing January/February test)
- [ ] 6.1.7 Checks add no finished pages or points and the private seed restores after a staging reset
- [ ] 6.1.8 Unit tests of `agreedText`: row 09's worked page with answers A, B, B; a redo line beating the held line of the same item when its id sorts first
- [ ] 6.2 Implementation, including the totals call in `src/index.tsx`, which reads `withheld(env)` inside the job, passes it to `publishTotals` and gains a `.catch` like the registry job; record the green run of the whole suite

## 7. Instructions, documents, cost

- **Files:** `src/agents/agents.txt` (D-15), `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `docs/hidden-tests-cost.md`, `docs/decisions.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`.

- [ ] 7.1 `agents.txt` version 6, its tests and the version literals in one commit; the scenario "The instructions explain checks and holds without naming a test page" green
- [ ] 7.2 `docs/hidden-tests-cost.md`: D1 statements, rows read and written and latency per ordinary send, test send (pass and fail), known line, release and `checks` run, for 1, 5 and 20 pages and 10, 1,000 and 10,000 sources; R2 operations and bytes in their own columns; the indexed plans; the integrator's D1 query (held agents and people, unresolved `redo` rows by age)
- [ ] 7.3 `docs/decisions.md`, `README.md`, `CLAUDE.md` ("Where things live": `pool.ts`, `scripts/pool.ts`, `0008`; "State") and `AGENTS.md`
- [ ] 7.4 `npm run typecheck`, `npm test`, `openspec validate add-hidden-tests-and-holds --strict`; the site-shell budget unchanged (no file under `public/`, `src/design/`, `src/accounts/`)

## 8. Staging (owed; each step on Fred's word)

- [ ] 8.1 Fred creates an R2 token with Object Read & Write on `stillalone-exports-staging` only and stores it with `cred set stillalone/cloudflare-r2-pool/staging/site`
- [ ] 8.2 Apply `0008` to `stillalone-staging`; deploy
- [ ] 8.3 Load disposable invented test pages, scans and answers through `index-staging` and `scripts/pool.ts`; `verify` (count and digest); `copy` into an empty scratch bucket and `verify` it; reset nothing else; Fred merges the digest and size into the project file; the `checks` job reports `ok`
- [ ] 8.4 Let P63's test agent pass a test document first (asking until one is leased), so it has a boundary; then give it ordinary staging work, including an unpaid first read; let it ask until a test document is leased (about twenty asks [estimated: the 1/20 rate]; no override exists), returning ordinary invented documents with `other`; send a deliberately wrong test reading; check E2, E3, slot removal, lease ending and credit; have the eligible project reader do the blind redo; through the desk, show release after five passing pages; check surviving and rejected sources after the `checks` job
- [ ] 8.5 Record D1 rows read and written per check, time and plans, beside an ordinary send of the same size, in `docs/hidden-tests-cost.md`
- [ ] 8.6 Exercise the row 11 known-line contract (`recordKnownLine`, `reserve`, `enrol`) with Workers fixtures until row 11's queue exists
- [ ] 8.7 Hand-off to rows 11 and 15 (216, 220, P44): after Fred settles the slice's dossier through row 11's settle page, `scripts/pool.ts seed` and `verify` the private seed export during row 11's staging run or row 15, before the slice is discarded; row 15 owns the Git proof (Open Question 8)
