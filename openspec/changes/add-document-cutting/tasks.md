TDD: the executor writes the tests first; the green suite ends each phase. Each new scenario in `specs/document-cutting/spec.md` and `specs/job-desk/spec.md` has one test with its exact title (18 tests: 16 in `test/document-cutting.test.ts`, two in `test/registry-sync.test.ts`); the modified requirements' existing scenarios keep their tests in `test/job-desk.test.ts`, whose instructions test moves to version 4 in phase 6 (phases 3 to 5 assert replies against the file's current version, never a literal), and the export round trip in `test/database-operations.test.ts` gains one `files` row. Use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB`, `test/desk-fixtures.ts`, row 06's key helpers and `test/registry-github-fake.ts`. Move timestamps in fixture rows instead of faking clocks; run the minute job through `worker.scheduled` as `test/database-operations.test.ts` does. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `1cc42b7`, the designs and code of rows 03, 05 and 07, the planning files named by the prompt, and decisions P14, P21, P36, P44, P57, P61 and P62. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-12, six Open Questions) and the `document-cutting`, `job-desk` and `scan-storage` deltas
- [x] 1.3 `openspec validate add-document-cutting --strict` green (2026-12-01)
- [x] 1.4 One cross-review round in parallel: Astra high (Codex account C) "rejected", 18 findings; Grok high "approved with changes", 7 answers. 25 rows: 16 accepted, 1 accepted with a smaller fix, 2 in part, 1 overtaken, 5 agreed answers needing no change; matrix in `review-20261201.md`; validation green again (2026-12-01)
- [ ] 1.5 Pull request `feat/add-document-cutting--proposal` → `feat/add-document-cutting`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 6; record the answers in `design.md`
- [ ] 2.2 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. Schema, sync and the uncut state

- **Files:** `migrations/0006_document_cutting.sql` (D-1), `src/registry/sync.ts` (D-8), `src/desk/export.ts` (`files`), `src/desk/leases.ts` (first-read skip of uncut files and `boundary` returns, D-3), `test/registry-sync.test.ts`, `test/registry-pages.test.ts` (`d000`), `test/database-operations.test.ts` (one `files` row, drop `files`), `test/desk-fixtures.ts` (a `files` helper), `test/job-desk.test.ts` (its `page` helper writes a cut `files` row), `test/document-cutting.test.ts`.

- [ ] 3.1 Write the tests below first; record the red run
- [ ] 3.1.1 Synced pages wait in d000 until a cut (in `test/registry-sync.test.ts`)
- [ ] 3.1.2 A page list that adds pages makes its file uncut again (in `test/registry-sync.test.ts`)
- [ ] 3.1.3 First reads skip the pages of an uncut file
- [ ] 3.2 Migration `0006`, the sync changes, the export list and the first-read skip; record the green run and that the existing `job-desk`, `registry-sync`, `registry-pages` and `database-operations` tests still pass

## 4. Cutting jobs

- **Files:** `src/desk/cutting.ts` (cutting choice and `taken` statements), `src/desk/leases.ts` (lease kind in `currentJob`; cutting before first reads for project agents; the workable-project rule in `currentJob`, `ask`, `jobFailure`, `scan` and `sweepLeases`; `scan` by the agent's live lease), `test/document-cutting.test.ts`.

- [ ] 4.1 Write the tests below first; record the red run
- [ ] 4.1.1 A project agent gets a cutting job on a whole uncut file
- [ ] 4.1.2 A volunteer's agent is never offered a cutting job
- [ ] 4.1.3 Cutting is offered on an approved project and first reads are not
- [ ] 4.1.4 A cutting reply carries no reading and a repeat keeps every page
- [ ] 4.1.5 A cutting lease on an approved project survives the minute job
- [ ] 4.1.6 A cutting lease is served the scans of its file
- [ ] 4.1.7 The cutting and first-read choices use an index
- [ ] 4.2 Implement D-4; record the green run

## 5. Cuts, recuts and the boundary return

- **Files:** `src/desk/cutting.ts` (cut send and recut statements, D-5, D-6), `src/desk/leases.ts` (`send` hands a cutting lease over; `returnLease` accepts `boundary`, D-7), `src/desk/routes.ts` (`page_settled`; `send` passes `documents`), `test/document-cutting.test.ts`.

- [ ] 5.1 Write the tests below first; record the red run
- [ ] 5.1.1 A cut covering every page once sets the documents and opens first reads
- [ ] 5.1.2 A cut that misses or repeats a page is refused bad_submission documents
- [ ] 5.1.3 A repeated cut send returns the first receipt and writes no points
- [ ] 5.1.4 A reader returns a job with boundary and the file is offered for a recut
- [ ] 5.1.5 A recut retires only the changed ids and never reuses a number
- [ ] 5.1.6 A recut keeps page ids, readings and lines on their pages
- [ ] 5.1.7 A recut ends open leases on changed documents with reason recut
- [ ] 5.1.8 A recut of a settled page is refused
- [ ] 5.2 Implement D-5 to D-7; record the green run

## 6. Instructions, knowledge layer and cost

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts` (version literals) in one commit (D-10); `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`, `docs/document-cutting-cost.md`.

- [ ] 6.1 `agents.txt` version 4 (sections 6, 7, 10 and new 11; `"version": 4` in the JSON examples of sections 7 to 10; `select(.version == 4)`) with the heading list and version tests, one commit
- [ ] 6.2 `README.md`, `CLAUDE.md` and `AGENTS.md`: "Where things live" (cutting module, `0006`, cost note) and "State" (the desk offers cutting jobs to project agents)
- [ ] 6.3 `docs/decisions.md`: one row per accepted design decision and one for Fred's answers
- [ ] 6.4 `docs/document-cutting-cost.md`: D1 calls and rows per cutting ask and send as a formula of N pages, both query plans from the Workers pool
- [ ] 6.5 `npm run typecheck`, `npm test` and `openspec validate add-document-cutting --strict` green, times [measured]; P21 checked: no page or browser script added

## 7. Staging (owed after the final merge, on Fred's word)

- [ ] 7.1 Right before the final pull request merges, one query shows no live lease on staging; then apply `0006` to `stillalone-staging` (as P62 did for `0005`), record how many files and pages it moved to `d000`, and merge at once (D-1)
- [ ] 7.2 Claude Code on the project's account reads `/agents.txt` version 4, gets the cutting job for ARX 0197 and sends a cut; record the documents it chose, one line each, and the seconds the cut took
- [ ] 7.3 Codex on the test account gets no cutting job, then a first read of a new document, and returns one job with `boundary`; the project agent recuts and only the changed ids retire
- [ ] 7.4 Pages per hour of the first reads on ARX 0197, for Open Question 4; write the E2 and E1 rows of each cut and the measurements in `docs/document-cutting-cost.md`
