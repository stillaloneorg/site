TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/settle-queue/spec.md` has one test with its exact title in `test/settle-queue.test.ts` (16 tests). Use invented pages, texts and scans only, the migrated local `DB` and `SCANS`, the normal session routes, `test/desk-fixtures.ts` and `test/helpers/sign-in.ts`. The Undo and closing-the-tab test drives `review.js` against a fetch spy in the Workers test pool, or, if the pool cannot load the script, in a `node --test` file beside it.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, row 09's design (`9043f63`) and build (pull request 40, `0d666e0`), row 10's proposal (`e9f9caf`), decisions through P99, the mockup and the replay report
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `settle-queue` delta
- [x] 1.3 `openspec validate add-settle-queue --strict` green
- [ ] 1.4 Reviews of the draft (Astra high and Gemini Neon high, read-only) and of the final text (Fable), each finding accepted or refused with a reason, one fix round each
- [ ] 1.5 Pull request `feat/add-settle-queue--proposal` → `feat/add-settle-queue`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Row 09 built and merged to `main` with `agreedText` and `excluded` exported from `compare.ts`; this proposal rebased on the merged names, differences listed in the pull request
- [ ] 2.2 Fred answers the Open Questions (defaults apply where he does not)
- [ ] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. The decision write

- **Files:** `src/desk/reading.ts`, `src/desk/compare.ts`, `test/settle-queue.test.ts`.

- [ ] 3.1 Tests first: "Two eligible people post for the same line…", "A POST after the pair or rights change writes nothing", "A corrected text reaches the original and a bare Neither keeps its replacement open", "A repeated decision returns its receipt and a different answer cannot reuse it", "Concurrent final lines settle the page and pay each eligible reading once"; unit tests of the `{span, text}` splice (separators kept at both edges, a span of separators only, a page edge); record the red run
- [ ] 3.2 `decideLine`'s optional `text` and `review`, the named refusals, the receipt check; `Choice` `{span, text}` in `agreedText`; existing callers (`test/desk-fixtures.ts`, `scripts/staging-run.ts`) unchanged and green; record the green run

## 4. Choice, eligibility, scan and the page

- **Files:** `migrations/0008_settle_queue.sql`, `src/desk/settle.ts`, `src/desk/review.tsx`, `src/index.tsx` (row 11 block), `src/accounts/session.ts`, `public/assets/review/v1/review.css`, `public/assets/review/v1/review.js`, `test/settle-queue.test.ts`, `test/sign-in.test.ts`.

- [ ] 4.1 Tests first: the sign-in, nearest-first, tie and recut, own-work, scan, anonymous pair, second-person, Skip and Undo, no-script, and both timing scenarios; record the red run
- [ ] 4.2 `0008`; the choice query, the eligibility guard shared by offer, scan and POST; the routes and states of D-2; the scan route; `safeNext` gains `/review`; record the green run
- [ ] 4.3 Stylesheet and script under the new versioned path; colours only through tokens; the design test still green (invariants 10 and 11)

## 5. Settled original

- **Files:** `src/desk/settle.ts`, `test/settle-queue.test.ts`.

- [ ] 5.1 Test first: "An open line blocks English and a settled page yields ordered source passage ids"; record the red run
- [ ] 5.2 `settledPage` and `settledDocument` (D-10); record the green run

## 6. Measurements (`docs/settle-queue-cost.md`)

- [ ] 6.1 Query plans and D1 rows read and written for `GET /review/line`, `POST /review/line` and the scan route on the test database
- [ ] 6.2 The choice query at 1,000 and 10,000 open lines over several collections (D-3), with its D1 time
- [ ] 6.3 Bytes of `review.js` and `review.css`, uncompressed and compressed
- [ ] 6.4 Authenticated mobile Lighthouse on staging (performance, LCP, CLS) on the largest ARX 0197 page; the D-6 fallback applied and both runs recorded if LCP misses 2.5 s

## 7. Checks and knowledge layer

- [ ] 7.1 `npm run typecheck`, `npm test`, `openspec validate add-settle-queue --strict`
- [ ] 7.2 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": Review routes, `settle.ts`, `0008`, review assets; "State"), `docs/decisions.md`
- [ ] 7.3 Pull request into `feat/add-settle-queue` with the results; the callers of `decideLine` and `agreedText` listed

## 8. Staging run (owed, on Fred's word)

- [ ] 8.1 Apply `0008` to `stillalone-staging`; deploy the accumulator's Worker to staging
- [ ] 8.2 With the actual cut of ARX 0197 (20 pages [measured: `docs/decisions.md`, staging dossier checks]) and its open lines, verify both receipts, owners and permissions per page under 216, 220 and P44
- [ ] 8.3 With a line still open, sign in as the test account and check that the queue and a direct POST refuse its own reader's line and wrote nothing
- [ ] 8.4 Fred settles the ARX 0197 lines through Review as himself
- [ ] 8.5 `settledDocument` for each document; check the handoff to English (passages in order, no open line)
- [ ] 8.6 Cost note: seconds per line (median, quartiles, sample size), lines per page including pages with zero lines, queue order, credit, query costs; comparison with 8.7 decisions per page [measured: `followup-results.md` section A]; whether positions are needed (201); how often two people met one line
- [ ] 8.7 Row 10's `scripts/pool.ts seed` and `verify` on Fred's settled pages (217), with typed-text answers in the records; no names, scans or seed answers in any report; publication follows P97 (publish on the private staging copies, export the seed, discard the copies)
