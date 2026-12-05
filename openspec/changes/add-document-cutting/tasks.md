TDD: the executor writes the tests first; the green suite ends each phase. Each new scenario in `specs/document-cutting/spec.md` and `specs/job-desk/spec.md` has one test with its exact title (17 tests: 15 in `test/document-cutting.test.ts`, two in `test/registry-sync.test.ts`); the modified requirements' existing scenarios keep their tests in `test/job-desk.test.ts`, whose instructions test moves to version 4 in phase 6 (phases 3 to 5 assert replies against the file's current version, never a literal), and the export round trip in `test/database-operations.test.ts` gains one `files` row. Use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB`, `test/desk-fixtures.ts`, row 06's key helpers and `test/registry-github-fake.ts`. Move timestamps in fixture rows instead of faking clocks; run the minute job through `worker.scheduled` as `test/database-operations.test.ts` does. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `1cc42b7`, the designs and code of rows 03, 05 and 07, the planning files named by the prompt, and decisions P14, P21, P36, P44, P57, P61 and P62. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-12, six Open Questions) and the `document-cutting`, `job-desk` and `scan-storage` deltas
- [x] 1.3 `openspec validate add-document-cutting --strict` green (2026-12-01)
- [x] 1.4 One cross-review round in parallel: Astra high (Codex account C) "rejected", 18 findings; Grok high "approved with changes", 7 answers. 25 rows: 16 accepted, 1 accepted with a smaller fix, 2 in part, 1 overtaken, 5 agreed answers needing no change; matrix in `review-20261201.md`; validation green again (2026-12-01)
- [x] 1.5 Second review: Fable (read-only), "approve with fixes", 14 findings, all accepted (finding 2 with a reset or the integrator's word instead of a stop; finding 5 as Open Question 5); matrix in `review-20261201.md`, section "Fable review, 2026-12-01"; validation green again (2026-12-01)
- [x] 1.6 Pull request `feat/add-document-cutting--proposal` → `feat/add-document-cutting`; board updated

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 5; record the answers in `design.md` (1a to 5a, P66 and P67; `design.md` → Answers)
- [x] 2.2 Proposal merged into the accumulator; `main` merged in. Implementation starts after this (PR 25; base 2dda293 holds `main` at 3482478)

## 3. Schema, sync and the uncut state

- **Files:** `migrations/0006_document_cutting.sql` (D-1), `src/registry/sync.ts` (D-8), `src/desk/export.ts` (`files`), `src/desk/leases.ts` (first-read skip of uncut files and `boundary` returns, D-3), `test/registry-sync.test.ts`, `test/registry-pages.test.ts` (`d000`), `test/database-operations.test.ts` (one `files` row, drop `files`), `test/desk-fixtures.ts` (a `files` helper), `test/job-desk.test.ts` (its `page` helper writes a cut `files` row), `test/document-cutting.test.ts`.

- [x] 3.1 Write the tests below first; record the red run (red 2026-12-01: 44 failing in the five affected files, 64.8 s [measured]; written by Astra high on Codex)
- [x] 3.1.1 Synced pages wait in d000 until a cut (in `test/registry-sync.test.ts`)
- [x] 3.1.2 A page list that adds pages makes its file uncut again (in `test/registry-sync.test.ts`)
- [x] 3.1.3 First reads skip the pages of an uncut file
- [x] 3.2 Migration `0006`, the sync changes, the export list and the first-read skip; record the green run and that the existing `job-desk`, `registry-sync`, `registry-pages` and `database-operations` tests still pass (green 2026-12-01: full suite 192/192 in 6.4 s [measured], typecheck clean; the existing job-desk, registry-sync, registry-pages and database-operations tests pass)

## 4. Cutting jobs

- **Files:** `src/desk/cutting.ts` (cutting choice and `taken` statements), `src/desk/leases.ts` (lease kind in `currentJob`; the cutting choice on every ask, before first reads; `flagged` in the cutting reply; `scan` by the agent's live lease), `test/document-cutting.test.ts`.

- [x] 4.1 Write the tests below first; record the red run (red in the same run as 3.1)
- [x] 4.1.1 A project agent gets a cutting job on a whole uncut file
- [x] 4.1.2 A volunteer's agent is never offered a cutting job
- [x] 4.1.3 A cutting reply carries no reading and a repeat keeps every page
- [x] 4.1.4 A cutting lease is served the scans of its file
- [x] 4.1.5 The cutting and first-read choices use an index
- [x] 4.2 Implement D-4; record the green run (green in the same run as 3.2; the index test checks both plans)

## 5. Cuts, recuts and the boundary return

- **Files:** `src/desk/cutting.ts` (cut send and recut statements, D-5, D-6), `src/desk/leases.ts` (`send` hands a cutting lease over; `returnLease` accepts `boundary` on reading leases and refuses it on cutting leases, D-7), `src/desk/routes.ts` (`page_settled`; `send` passes `documents`), `test/document-cutting.test.ts`.

- [x] 5.1 Write the tests below first; record the red run (red in the same run as 3.1)
- [x] 5.1.1 A cut covering every page once sets the documents and opens first reads
- [x] 5.1.2 A cut that misses or repeats a page is refused bad_submission documents
- [x] 5.1.3 A repeated cut send returns the first receipt and writes no points
- [x] 5.1.4 A cut sent after the lease expired or after the file grew is refused and writes nothing
- [x] 5.1.5 A reader returns a job with boundary and the file is offered for a recut
- [x] 5.1.6 A recut retires only the changed ids and never reuses a number (the test also recuts a file whose documents are `d998` and `d999`, so new numbers pass `d1000` and are compared as integers)
- [x] 5.1.7 A recut keeps page ids, readings and lines on their pages
- [x] 5.1.8 A recut ends open leases on changed documents with reason recut
- [x] 5.1.9 A recut of a settled page is refused
- [x] 5.2 Implement D-5 to D-7; record the green run (green in the same run as 3.2; the retry-loop fix green 2026-12-02: full suite 193/193 in 5.9 s [measured], typecheck clean. As in row 07, `returnLease` and `sendCut` make one write attempt and one outcome read, then throw "Refused desk write without a named reason" if the read names no result. Mutation: removing the uncut-file test from `queueChoiceSql` turns 3.1.3 red)

## 6. Instructions, knowledge layer and cost

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts` (version literals) in one commit (D-10); `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`, `docs/document-cutting-cost.md`.

- [x] 6.1 `agents.txt` version 4 (sections 6, 7, 10 and new 11; `"version": 4` in the JSON examples of sections 7 to 10; `select(.version == 4)`) with the heading list and version tests, one commit (2026-12-02; every example checked against `routes.ts`, `leases.ts` and `cutting.ts`; desk examples use `-H` and `--data-binary` instead of `--json`, the send body is built with `jq --rawfile` into a private file; full suite 193/193 in 6.1 s [measured])
- [x] 6.2 `README.md`, `CLAUDE.md` and `AGENTS.md`: "Where things live" (cutting module, `0006`, cost note) and "State" (the desk offers cutting jobs to project agents) (2026-12-02; README.md, CLAUDE.md and AGENTS.md list the cutting files and describe recuts. CLAUDE.md and AGENTS.md are identical)
- [x] 6.3 `docs/decisions.md`: one row per accepted design decision and one for Fred's answers (2026-12-02; rows 45 to 54 record D-1 to D-10 and row 55 records Fred’s answers)
- [x] 6.4 `docs/document-cutting-cost.md`: D1 calls and rows per cutting ask and send as a formula of N pages, both query plans from the Workers pool (2026-12-02; calls and rows at N = 2, 20 and 60 and both plans [measured] from the reviewer’s throwaway test in the Workers pool, not committed)
- [x] 6.5 `npm run typecheck`, `npm test` and `openspec validate add-document-cutting --strict` green, times [measured]; P21 checked: no page or browser script added (2026-12-02, load average 2.04: typecheck 0.6 s, full suite 193/193 in 6.4 s, validate 1.1 s [measured]; no file under `public/`, `src/design/`, `src/accounts/` or `src/index.tsx` changed since `main`)

## 7. Staging (owed after the final merge, on Fred's word)

`br-an` must be `open` (Open Question 5, default a). If row 07's owed staging run has not happened yet, its first-read send happens after the cut, as part of 7.3, on a cut document.

- [x] 7.1 Before anything else, one query on `stillalone-staging` counts: ARX 0197 pages whose state is not `not_started`; live leases; and leases and events on the placeholder `br-an/ARX.0.0.197/d001`. Record the three counts (the leases and events are the staging-only `d001` reuse accepted in D-1). If row 07's run already recorded first reads (the first count is above zero), the cut has no first read left to send back with `boundary`: the staging run then starts from the documented staging reset (`scripts/reset-db.sh staging`, staging only; it erases every staging table, accounts and agents included), which is an owner-approved step listed as owed to Fred, or from the integrator's word to go on without it. With no live lease, apply `0006` (as P62 did for `0005`), record how many files and pages it moved to `d000`, and merge the final pull request at once (D-1) (2026-12-02, P76. Before migration, 20 pages read, 0 live leases and 2 leases on `d001` [measured]. The event count on `d001` was not recorded. Staging applied `0006_document_cutting.sql`, leaving 1 uncut file with 20 pages moved to `d000` [measured]. Final PR 29 merged to `main` as `558f289`. With the first count above zero, P76 moved the first-read part to 7.3, which waits for row 09 on staging.)
- [x] 7.2 Claude Code on the project's account reads `/agents.txt` version 4, gets the cutting job for ARX 0197 and sends a cut; record the documents it chose, one line each, the seconds the cut took, its pages per minute, and how that compares with the page count of the largest launch file under the two-hour cap (2026-12-02. The first fetch of `/agents.txt` returned version 4. The scan-only cut took 45 s from lease to send, about 27 pages per minute [measured]. At that rate, about 3,200 pages fit the two-hour cap [estimated: 27 × 120]. The largest launch file’s page count is not recorded in the repository. Receipt 35 recorded the following cut [measured].)
  - `d001`, page 1. Cover letter, Of 04/A2/C-0101.
  - `d002`, page 2. Folha de Encaminhamento 332/79.
  - `d003`, pages 3–17. Índice part 1.
  - `d004`, pages 18–20. Índice part 2.
- [ ] 7.3 Codex on the test account gets no cutting job, then a first read of a new document, and sends it (row 07's owed first-read send, now on a cut document); it then takes a first read of another document and returns it with `boundary`; the project agent's cutting reply names that document in `flagged`, it recuts, and only the changed ids retire. 2026-12-03 (row 09 staging run): Codex on the test account was offered no cutting job (its first ask returned a second read); it returned `d001` with `boundary`; the project agent's cutting reply had `flagged` [`d001`, pages 1–1]; the recut kept all four ranges (receipt 43, `retired: []`). Owed: Codex's first read of a new document and its send, and a recut that changes an id; ARX 0197 has no `not_started` page left, so both need new pages or a staging reset.
- [ ] 7.4 Pages per hour of the first reads on ARX 0197, for Open Question 3; write the E2 and E1 rows of each cut, the seconds and pages per minute of each cut, and the measurements in `docs/document-cutting-cost.md`. 2026-12-03: the recut (E1 42, E2 43, 53 s for 20 pages, about 22.6 pages per minute) is recorded there. Owed: first-read pages per hour (no first read ran on staging after the cut), the first cut's E1 row, and D1 rows per call.

## 8. Build review fixes (review of pull request 28)

- [x] Fix 1. Keep a late boundary return in "A boundary return on a kept document during a recut is offered to the next cut" (red against ab4874f: `cut_at` set, 1 failed and 17 passed in the file; green 196/196 [measured]. `sendCut` sets `cut_at` only when no current document has a `boundary` return newer than this lease's `taken` event, and `flagged()` counts returns after the `taken` event of the latest submitted cut; reverting only `flagged()` turns the test red, `flagged` is `[]`).
- [x] Fix 2. Cover in-batch refusals in "A page added during a cut send is refused scan_changed inside the batch" and "A page settled during a cut send is refused page_settled inside the batch" (mutation: removing `NOT EXISTS (changedPage)` turns the first red and removing `NOT EXISTS (settledPage)` turns the second red, each 200 instead of 409; restored [measured]).
- [x] Fix 4. Limit the export order comment to declared foreign keys.
- [x] Fix 5. Check the lease kind once before writing a boundary return.
- [x] Fix 6. End open leases on retired documents by their lease ending event.
- [ ] Findings 3, 7 and 9 not applied: accepted risks (3 and 7 in design Risks)
- [ ] Finding 8 is the integrator's

checks: 2026-12-02, load average 2.9 to 9.2: typecheck 0.7 s, full suite 196/196 in 6.4 s, `openspec validate add-document-cutting --strict` 2.8 s [measured]
