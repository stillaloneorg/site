TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/job-desk/spec.md` has one test with its exact title (19 tests). Use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB`, `test/desk-fixtures.ts` and row 06's key helpers. Move timestamps in fixture rows instead of faking clocks; run the minute job through `worker.scheduled` as `test/database-operations.test.ts` does. The full suite runs once at the end.

Writer: the executor the integrator names at build time (decision P7; P52 until the Codex reset). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `1246796`, the designs of rows 03, 05 and 06, the planning files named by the prompt and decisions P14, P21, P24, P27, P47 and P52. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-12, nine Open Questions) and the `job-desk` delta
- [x] 1.3 `openspec validate add-job-desk --strict` green (2026-12-01)
- [ ] 1.4 One cross-review round (Astra high on Codex account C, Grok high), one matrix in `review-20261201.md`, validation green again
- [ ] 1.5 Pull request `feat/add-job-desk--proposal` → `feat/add-job-desk`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 9; record the answers in `design.md`
- [ ] 2.2 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. Schema, leases and the queue

- **Files:** `migrations/0005_job_desk.sql` (D-1; renumber if row 08 took it), `src/desk/leases.ts`, `src/desk/routes.ts`, `src/desk/jobs.ts` (job name), `src/index.tsx` (row 07 block and the marked sweep line in the minute case), `src/registry/sync.ts` (`holder_url`, only if Open Question 8 is the default), `test/job-desk.test.ts`, `test/registry-sync.test.ts` (one test), `test/database-operations.test.ts` (drop `leases`).

- [ ] 3.1 Write the tests below first; record the red run
- [ ] 3.1.1 An agent asks and gets a lease with pages, fingerprints and a scan address
- [ ] 3.1.2 A holder-link page comes with the holder's link and no desk scan
- [ ] 3.1.3 A held page is never offered
- [ ] 3.1.4 The registry sync stores the holder link (in `test/registry-sync.test.ts`)
- [ ] 3.1.5 An agent with a lease is refused a second one and gets its job again
- [ ] 3.1.6 A heartbeat moves the expiry and writes no event
- [ ] 3.1.7 An expired lease is ended by the minute job and its job is offered again first
- [ ] 3.1.8 A scan is served only to the agent holding its lease
- [ ] 3.1.9 A chosen project with nothing for this agent answers no_work
- [ ] 3.1.10 The queue offers the oldest page first across open collections
- [ ] 3.1.11 The queue's choice uses an index, never a scan of units
- [ ] 3.2 Migration `0005`: `leases`, its two partial indexes, `units.holder_url`, `units_first_read`. Add `leases` to the drop list in `test/database-operations.test.ts`
- [ ] 3.3 Ask (D-4), keep and scans (D-6), the queue's choice (D-8), the sweep with `runJob(db, "leases", …)` and its marked line in the minute case. Replies and refusals as in D-7
- [ ] 3.4 Store `holder_url` in the sync's unit insert and update (Open Question 8)
- [ ] 3.5 Tests 3.1.1 to 3.1.11 green

## 4. Send, return, pause and removal

- **Files:** `src/desk/leases.ts`, `src/desk/routes.ts`, `src/agents/routes.tsx` (two statements in the Remove act's batch), `test/job-desk.test.ts`.

- [ ] 4.1 Write the tests below first; record the red run
- [ ] 4.1.1 A submission writes the reading once and a retry gets the same receipt
- [ ] 4.1.2 A submission with a changed scan fingerprint is refused scan_changed
- [ ] 4.1.3 Another agent's attempt id never returns this agent's receipt
- [ ] 4.1.4 A returned job is offered again first
- [ ] 4.1.5 A paused agent finishes its lease and is refused new work
- [ ] 4.1.6 Removing an agent returns its lease at once
- [ ] 4.1.7 A paused project ends its leases and answers project_paused
- [ ] 4.1.8 A refused write never surfaces as a database error
- [ ] 4.2 Send (D-5): format checks, retry first, fingerprints, one R2 object, `recordReading` per page under `<agent>:<attempt>`, the lease end with each page's SHA-256
- [ ] 4.3 Return (D-6) and the Remove act's lease return
- [ ] 4.4 Tests 4.1.1 to 4.1.8 green

## 5. Instructions version 3

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts` (section 1 sentence), `test/job-desk.test.ts`.

- [ ] 5.1 Write the tests first: "Every desk reply carries the version in agents.txt" and "The file describes getting, keeping, sending and giving back a job"; record the red run
- [ ] 5.2 Sections 7 to 10 and section 6 rows (D-7, D-10); section 1 wording; `Version: 3` and `select(.version == 3)` in the same commit; update the section 1 sentence in `test/agent-instructions.test.ts`
- [ ] 5.3 Both tests green; `npm run typecheck` and `npm test` green once [measured]

## 6. Knowledge layer and cost

- [ ] 6.1 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": desk routes and leases in `src/desk/`, migration `0005`; invariant 6 names `/desk/*`); `docs/decisions.md` (D-1, D-5, D-7, D-8 and Fred's answers)
- [ ] 6.2 `docs/job-desk-cost.md`: D1 rows read and written per ask, keep, send and return (from `meta` of each query in the local run), the `EXPLAIN QUERY PLAN` of the queue's choice, and the Worker bundle size change

## 7. Staging run (owed; needs Fred)

- [ ] 7.1 Fred adds the Cloudflare Access bypass for `/desk/*` on staging (Open Question 9). The integrator applies `0005` to `stillalone-staging`
- [ ] 7.2 Under decision 216: Claude Code on the project's account and Codex on a test account read `/agents.txt` version 3 and lease ARX 0197. The project agent's second ask gets `lease_held`. One lease expires and its job is offered again first; one job is given back; first reads are sent, and a repeated send returns the same receipts
- [ ] 7.3 Record in `docs/job-desk-cost.md`: the E1 rows of each lease, seconds per call on staging, D1 rows per call, and `project_readers_last_seen` before and after
