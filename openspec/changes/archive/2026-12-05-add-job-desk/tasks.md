TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/job-desk/spec.md` has one test with its exact title (23 tests: 22 in `test/job-desk.test.ts`, one in `test/registry-sync.test.ts`); the existing test "The export can be read back into an empty database" gains one lease row. Use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB`, `test/desk-fixtures.ts` and row 06's key helpers. Move timestamps in fixture rows instead of faking clocks; run the minute job through `worker.scheduled` as `test/database-operations.test.ts` does. The full suite runs once at the end.

Tests of the brief that differ here or are absent: the `same_owner` test moves to row 09 (Open Question 6); per-page attempt-id tests are absent, since the lease key makes a send repeat-safe (D-5); a held agent's lease ends at the next minute job, not on its next call (D-6, no question); a one-page-per-job test is absent (Open Question 1).

Writer: the executor the integrator names at build time (decision P7; P52 until the Codex reset). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `1246796`, the designs of rows 03, 05 and 06, the planning files named by the prompt and decisions P14, P21, P24, P27, P47 and P52. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-12, nine Open Questions) and the `job-desk` delta
- [x] 1.3 `openspec validate add-job-desk --strict` green (2026-12-01)
- [x] 1.4 One cross-review round in parallel: Astra high (Codex account C) "rejected", 19 findings; Grok high "approved with changes", 7 answers. 21 rows: 13 accepted, 7 in part, 1 rejected; matrix in `review-20261201.md`; validation green again (2026-12-01)
- [x] 1.5 Pull request `feat/add-job-desk--proposal` → `feat/add-job-desk` (PR #19); board updated
- [x] 1.6 The integrator's Fable review applied: send is one guarded batch, the queue skips documents an agent returned, the Open Questions are lettered for Fred; matrix in `review-20261201-fable.md`; validation green (2026-12-01)

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 8; record the answers in `design.md`. Answered 2026-12-01, P57: all eight defaults; recorded in design.md
- [x] 2.2 Proposal merged into the accumulator; `main` merged in. Implementation starts after this. Proposal PR #19 merged into `feat/add-job-desk` (e5e6e7f), which contains `main` at 1246796

## 3. Schema, leases and the queue

- **Files:** `migrations/0005_job_desk.sql` (D-1; renumber if row 08 took it), `src/desk/leases.ts`, `src/desk/routes.ts`, `src/desk/jobs.ts` (job name), `src/desk/export.ts` (add `leases`), `src/index.tsx` (row 07 block and the marked sweep line in the minute case), `src/registry/sync.ts` (`holder_url` in the insert, the update and its change test, D-1), `test/job-desk.test.ts`, `test/registry-sync.test.ts` (one test), `test/database-operations.test.ts` (one lease row in the export test, drop `leases`, three job rows).

- [x] 3.1 Write the tests below first; record the red run — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.1 An agent asks and gets a lease with pages, fingerprints and a scan address — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.2 A holder-link page comes with the holder's link and no desk scan — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.3 A held page is never offered — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.4 The registry sync stores the holder link (in `test/registry-sync.test.ts`) — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.5 An agent with a lease is refused a second one and gets its job again — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.6 A heartbeat moves the expiry and writes no event — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.7 An expired lease is ended by the minute job and its job is offered again first — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.8 A scan is served only to the agent holding its lease — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.9 A chosen project with nothing for this agent answers no_work — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.10 The queue offers the oldest page first across open collections — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.1.11 The queue's choice uses an index, never a scan of units — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 3.2 Migration `0005`: `leases`, `leases_open_agent`, `leases_document`, `units.holder_url`, `units_first_read`. Add `leases` to the export list; in `test/database-operations.test.ts`, one lease row in "The export can be read back into an empty database" and `leases` in its table and drop lists; the empty-minute test counts three job rows — built; reviewed by the conducting session
- [x] 3.3 Ask (D-4) with every eligibility rule inside its batch, keep (D-3), scans with the loader's object name (D-6), the queue's choice with the skip of documents this agent returned (D-8), the set-based sweep with `runJob(db, "leases", …)` and its marked line in the minute case. Replies and refusals as in D-7 — built; reviewed by the conducting session
- [x] 3.4 Store `holder_url` in the sync's unit insert, update and change test (D-1) — built; reviewed by the conducting session
- [x] 3.5 Tests 3.1.1 to 3.1.11 green — green 2026-12-01: 7 affected files, 91 passed, only the three version-3 instruction tests red until section 5 (14.8 s)

## 4. Send, return, pause and removal

- **Files:** `src/desk/leases.ts`, `src/desk/routes.ts`, `src/desk/reading.ts` (export the statement builder only), `src/agents/routes.tsx` (two statements in the Remove act's batch), `test/job-desk.test.ts`.

- [x] 4.1 Write the tests below first; record the red run — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.1 A submission writes the reading once and a retry gets the same receipt — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.2 A submission after the lease expired is refused and writes nothing — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.3 A submission with a changed scan fingerprint is refused scan_changed — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.4 A returned job is not offered to the agent that returned it — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.5 A returned job is offered again first — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.6 A return after the lease was submitted answers lease_expired — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.7 A paused agent finishes its lease and is refused new work — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.8 Removing an agent returns its lease at once — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.9 A paused project ends its leases and answers project_paused — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.1.10 A refused write never surfaces as a database error — red run 2026-12-01 at 18b1b1f: 4 files failed for missing leases module, table, column and v2 headings (5.0 s)
- [x] 4.2 Send (D-5): one read of the lease and its endings (ownership, a finished send's receipts or `bad_submission` `text`, `lease_expired`), format checks, the texts to one R2 object, then one guarded batch through `write` keyed `<lease id>:ended` with E1 `submitted`, the lease end and each page's statements from `reading.ts`'s exported builder under `<lease id>:<page>` — built; reviewed by the conducting session
- [x] 4.3 Return answered from the written ending's agent and action (D-6), and the Remove act's return of a live lease — built; reviewed by the conducting session
- [x] 4.4 Tests 4.1.1 to 4.1.10 green — green 2026-12-01: 7 affected files, 91 passed, only the three version-3 instruction tests red until section 5 (14.8 s)

## 5. Instructions version 3

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts` (the two section 1 sentences and the heading list), `test/job-desk.test.ts`.

- [x] 5.1 Write the tests first: "Every desk reply carries the version in agents.txt" and "The file describes getting, keeping, sending and giving back a job"; record the red run. red run 2026-12-01 at 18b1b1f (both tests failed on version 2).
- [x] 5.2 Sections 7 to 10, section 6 rows and the scan-bytes line (D-7, D-10); both section 1 sentences; `Version: 3` and `select(.version == 3)` in the same commit; update `test/agent-instructions.test.ts`. done at 40e9990.
- [x] 5.3 Both tests green; `npm run typecheck` and `npm test` green once [measured]. green 2026-12-01: typecheck and 172 tests in 15 files, 9.6 s (vitest 8.1 s) [measured] after merging main at 0a71520.

## 6. Knowledge layer and cost

- [x] 6.1 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": desk routes and leases in `src/desk/`, migration `0005`; invariant 6 names `/desk/*`); `docs/decisions.md` (D-1, D-5, D-7, D-8 and Fred's answers). done at 40e9990.
- [x] 6.2 `docs/job-desk-cost.md`: per ask, keep, send, return and scan, the D1 binding calls, statements, rows read and written (from each result's `meta`) and R2 operations; the `EXPLAIN QUERY PLAN` of the queue's choice with the oldest documents leased. `docs/job-desk-cost.md`, measured 2026-12-01 in the local Workers pool.

## 7. Staging run (owed; needs Fred)

- [x] 7.1 Before the final pull request merges to `main` (the push deploys staging): the integrator applies `0005` to `stillalone-staging` and confirms with one query that no holder-link unit exists. Fred adds the Cloudflare Access bypass for `/desk/*` (Open Question 8). Confirm the staging dossier's scans are in R2. Done 2026-12-01: migration `0005` was applied. Readback confirmed the `leases` table, three indexes and `units.holder_url`. No holder-link unit was present. The Access bypass covers `/desk/*`. An anonymous `POST /desk/ask` returned 401 `unknown_key` with version 3. The dossier's scans are in R2.
- [ ] 7.2 Under decision 216, one agent at a time on the single staging dossier: Claude Code on the project's account reads `/agents.txt` version 3 and leases ARX 0197; its second ask gets `lease_held`; Codex on a test account then asks and gets `no_work`. The lease is left to expire and is offered again first; one job is given back; first reads are sent, and a repeated send returns the same receipts. 2026-12-01: the staging run proved the lease, `lease_held` on a second ask, expiry with 410 `lease_expired` on a keep, the re-offer to the same agent, a 20-page send with receipts, an identical reply to a repeated send and `no_work` after it; owed: a keep on a live lease, one job given back, and Codex under the test account getting `no_work`. Later runs on the same routes: on 2026-12-02 three keeps on a live cutting lease returned 200 `kept` (row 08); on 2026-12-03 Codex under the test account returned a second read with `boundary` (200 `returned`) and, after its sends, got 200 `no_work` (row 09). Still owed on Fred's word: a first-read job given back, and Codex's `no_work` while the project agent holds the only lease.
- [ ] 7.3 Record in `docs/job-desk-cost.md`: the E1 rows of each lease, seconds per call on staging, D1 rows per call, and `project_readers_last_seen` before and after. 2026-12-01: the staging run recorded seconds per call and the lease sequence; owed: the E1 rows of each lease, D1 rows read and written per call, `project_readers_last_seen` before and after, and the seconds of a live keep and of a return. The seconds of a live keep (about 0.55, 2026-12-02) and of a return (1.01, 2026-12-03) are now in `docs/job-desk-cost.md`.

## 8. Build review fixes (review of pull request 22)

- [x] Fix 1. Cover competing asks in "Two agents asking at once take the only document once" and "Two concurrent asks from one agent return the same lease".
- [x] Fix 2. Identify a missing page whose offer changed in "A submission missing a page that is now held names it in scan_changed".
- [x] Fix 5. Log the error message before the desk answers 500.
- [x] Fix 6. Record the `agents.txt` change from "Every address below starts with {origin}. Use them exactly as written." to "Use {origin} for every request to Still Alone." because holder links in a job point outside {origin}.
- [x] Fix 8. Reject a named non-collection in "A chosen project with nothing for this agent answers no_work".
- [x] Fix 9. Cover refusals in "Send, scan and return enforce lease expiry, return and document ownership".
- [ ] Fix 4 (sent texts object per hash) not applied: spec requirement names `attempts/<lease id>.json`; needs Fred
- [ ] Finding 3 waits for Fred: Open Question 9

checks: see pull request 22
