TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/settle-queue/spec.md` has one test with its exact title in `test/settle-queue.test.ts` (17 tests). Use invented pages, texts and scans only, the migrated local `DB` and `SCANS`, the normal session routes, `test/desk-fixtures.ts` and `test/helpers/sign-in.ts`. The Undo half of the Skip and Undo test lives in `test/review-script.node-test.ts`, run by `node --test test/review-script.node-test.ts` with a fake clock and a minimal fake form (submit counted, `pagehide` fired), including the positive control that a choice is submitted once after five seconds; the build adds that command to `npm test` so CI runs it; the Skip half runs in the Workers pool. Real browser behaviour (native form post, tab close) is checked by hand on staging in task 8.3.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, row 09's design (`9043f63`) and build (pull request 40, `0d666e0`), row 10's proposal (`e9f9caf`), decisions through P99, the mockup and the replay report
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `settle-queue` delta
- [x] 1.3 `openspec validate add-settle-queue --strict` green
- [x] 1.4 Reviews of the draft (Astra high, read-only; Gemini Neon high not run: quota) and of the final text (Fable), each finding accepted or refused with a reason, one fix round each
- [ ] 1.5 Pull request `feat/add-settle-queue--proposal` → `feat/add-settle-queue`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Row 09 built and merged to `main` with `agreedText` and `excluded` exported from `compare.ts`, and row 10 built and merged; this proposal rebased on the merged names, differences listed in the pull request
- [x] 2.2 Fred answers the Open Questions: option (a) on all (P100, "172a", 2026-12-02; `design.md` → Answers)
- [ ] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. The decision write

- **Files:** `src/desk/reading.ts`, `src/desk/compare.ts`, `test/settle-queue.test.ts`.

- [x] 3.1 Tests first: "Two eligible people post for the same line…", "A POST after the pair or rights change writes nothing", "A corrected text reaches the original and a bare Neither keeps its replacement open", "A repeated decision returns its receipt and a different answer cannot reuse it", "Concurrent final lines settle the page and pay each eligible reading once"; unit tests of the `{span, text}` splice (separators kept at both edges, a span of separators only, a page edge); record the red run [measured: `e06bbc2`; red 2026-12-03, all 20 new tests failing on missing behaviour, 404s and the old splice]
- [x] 3.2 `decideLine`'s optional `text` and `review`, the named refusals (Review only; existing callers still throw), the receipt check on both receipt paths, the answer allow-list; `Choice` `{span, text}` in `agreedText`; existing callers (`test/desk-fixtures.ts`, `scripts/staging-run.ts`) unchanged and green; record the green run [measured: `9dd951c`; green with the section 4 build, `npm test` 336 Workers tests and 4 Node tests]
- [x] 3.3 Row 10's `pool.ts`: the seed builds each page's text with `settledText` on the texts and decisions it read and records `text` and `control` per line; a test compares a seeded page with a typed answer to an expected invented record before `verify` [measured: test `04825a0`, build `2add7da`; `test/hidden-tests.test.ts` green, `node --test scripts/pool-test.ts` 3/3]

## 4. Choice, eligibility, scan and the page

- **Files:** `migrations/0008_settle_queue.sql`, `src/desk/settle.ts`, `src/desk/review.tsx`, `src/index.tsx` (row 11 block), `src/accounts/session.ts`, `public/assets/review/v1/review.css`, `public/assets/review/v1/review.js`, `test/settle-queue.test.ts`, `test/review-script.node-test.ts`, `package.json` (the `npm test` line), `test/sign-in.test.ts`.

- [x] 4.1 Tests first: the sign-in, nearest-first, tie and recut, own-work, scan, anonymous pair, second-person, Skip and Undo, no-script, and both timing scenarios; record the red run [measured: `e06bbc2`; red 2026-12-03, Workers tests failing on 404 and `safeNext`, `node --test test/review-script.node-test.ts` 4/4 failing on the missing script]
- [x] 4.2 `0008`; the choice query, the eligibility guard shared by offer, scan and POST; the routes and states of D-2; the scan route; `safeNext` gains `/review`; record the green run [measured: `9dd951c`, `5e4c157`; `npm test` 334 + 4 green at `5e4c157` (336 from `2add7da`); one mutation per guard (offer owner, scan owner, scan, open, receipt, order, timing filter, readable) turned the suite red]
- [x] 4.3 Stylesheet and script under the new versioned path; colours only through tokens; the design test still green (invariants 10 and 11) [measured: `5e4c157`, `public/assets/review/v1/`; `test/design.test.ts` green]
  Cut, then built: the two insert buttons did not fit the 2,048 B script budget (the required script measured 2,041 B). On the owner's word (P149, 243a) the budget rose to 2,400 B and the buttons were built [measured: `review.js` 2,356 B, gzip -9 925 B, Brotli 770 B after the last fix round (2,397 B when built); Node tests for insert at the cursor, wrap, no selection and a held answer, one mutation each red]; without the script the hint reads "Gap marks: `[illegible]` `[?word?]`".

## 5. Settled original

- **Files:** `src/desk/settle.ts`, `test/settle-queue.test.ts`.

- [x] 5.1 Test first: "An open line blocks English and a settled page yields ordered source passage ids"; record the red run [measured: `04825a0`; red 2026-12-03, 3 of 30 tests in the two files failing on the missing functions and typed answers]
- [x] 5.2 `settledText`, `settledPage` and `settledDocument` (D-10); record the green run [measured: `2add7da`; `npm test` 336 + 4 green; `settledText` lives in `compare.ts` so the Node seed can import it]

## 6. Measurements (`docs/settle-queue-cost.md`)

- [x] 6.1 Query plans and D1 rows read and written for `GET /review/line`, `POST /review/line` and the scan route on the test database [measured: `docs/settle-queue-cost.md`, Requests; only the ranking query was planned, the other statements' indexes are read from the code]
- [x] 6.2 The choice query at 1,000 and 10,000 open lines over several collections (D-3), with its D1 time [measured: `docs/settle-queue-cost.md`, local pool, 34 ms median at 10,000; staging time owed]
- [x] 6.3 Bytes of `review.js` and `review.css`, uncompressed and compressed [measured: `docs/settle-queue-cost.md`, 1,660 B and 3,718 B uncompressed]
- [ ] 6.4 Authenticated mobile Lighthouse on staging (performance, LCP, CLS) on the largest staging page image; the scan's bytes and transfer time recorded separately, cold and for a second line of the same page; the D-6 fallback applied, zoom and the readings checked with scripts off, and both runs recorded if LCP misses 2.5 s

## 7. Checks and knowledge layer

- [x] 7.1 `npm run typecheck`, `npm test`, `openspec validate add-settle-queue --strict` [measured: 2026-12-03, typecheck clean; 21 files, 336 Workers tests in 11.8 s and 4 Node tests; the change is valid]
- [x] 7.2 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": Review routes, `settle.ts`, `0008`, review assets; "State"), `docs/decisions.md` [rows 149 to 156; 101 to 148 are reserved for rows 24, 22, 19, 33, `widen-easter-eggs`, `strengthen-algorand-roadmap`, `add-archive-mark-rules`, `widen-measured-pages` and `fix-nested-marks`]
- [ ] 7.3 Pull request into `feat/add-settle-queue` with the results; the callers of `decideLine` and `agreedText` listed
- [x] 7.4 MODIFIED deltas `specs/dashboard/spec.md` and `specs/agent-keys/spec.md`: row 22's unarchived scenarios and requirement sentences that required "Settling is not open yet." now require the cards' links to `/review`, as the code and `test/dashboard.test.ts` already do; row 22's own files are left as approved (OpenSpec amends through deltas) [measured: `openspec validate --all --strict`]

## 8. Staging run (owed, on Fred's word)

- [ ] 8.1 Apply `0008` to `stillalone-staging`; deploy the accumulator's Worker to staging
- [ ] 8.2 Before the run, P97's check: whether discarding the staging archive repository deletes it or only empties it (its history would keep the pages); the answer recorded privately for Fred
- [ ] 8.3 With the staging dossier's actual cut and its open lines, verify both receipts, owners and permissions per page under 216, 220 and P44; with a line still open, sign in as the test account and check that the queue and a direct POST refuse its own reader's line and wrote nothing; check Undo, closing the tab and the no-script post in a real browser
- [ ] 8.4 Fred settles the dossier's lines through Review as himself
- [ ] 8.5 `settledDocument` for each document; check the handoff to English (passages in order, no open line)
- [ ] 8.6 Cost note, aggregates only (no page id of the dossier, invariant 5): seconds per line (median, quartiles, sample size), lines per page including pages with zero lines, queue order, credit, query costs; comparison with 8.7 decisions per page [measured: `followup-results.md` section A]; whether positions are needed (201); how often two people met one line
- [ ] 8.7 Row 10's private export and its verification on Fred's settled pages, typed answers included, run and recorded outside the repository; no dossier, page, name, scan or answer of it in any repository file or report (invariant 5); publication follows P97 (publish on the private staging copies, export privately, discard the copies)
