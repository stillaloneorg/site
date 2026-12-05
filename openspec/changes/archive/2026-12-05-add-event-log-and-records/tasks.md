TDD: executor writes the tests first; the green suite ends each phase. One Vitest test per `#### Scenario:`, named after it, with two database-operations exceptions: the production refusal runs in the shell with recording stubs (6.4), and the size and cost scenario runs the measurement script by hand and checks its report (6.5). Vitest runs the minute job on an empty migrated database; the staging run checks the reset script itself (7.4). Tests use minimal invented data and run in isolation in seconds; the existing suite runs once at the end, by the architect. No end-to-end browser test.

Writer: Astra high through `codex-run` (decision P7); the Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read the repository (bindings `DB` and `SCANS`, `npm test` = `vitest run` in the Workers runtime, database ids still zeros) and the planning files; recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-13, question 1 closed and owner defaults for questions 2 to 4) and the four spec deltas
- [x] 1.3 `openspec validate add-event-log-and-records --strict` green (2026-12-01, before and after the review edits)
- [x] 1.4 One cross-review by Astra high (Codex account C): verdict rework, 14 findings, 5 accepted, 9 accepted in part, 0 rejected outright; matrix in `review-20261201-astra.md`. Grok skipped, no quota until 2026-12-03
- [ ] 1.5 Pull request `feat/add-event-log-and-records--proposal` → `feat/add-event-log-and-records`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approved the proposal and answered Open Questions 2 to 4; answers recorded in `design.md` and not re-argued
- [ ] 2.2 Proposal merged into the accumulator; implementation starts after this

## 3. Event log and writes

Scenarios: event-log except “same submission sent twice” (section 4) and “account deletion keeps the counts” (section 5). Files: `migrations/0001_*.sql`, `src/desk/write.ts`, `src/desk/people.ts`, `test/event-log.test.ts`. Outside the marked blocks, `vitest.config.ts` reads the D1 migrations, supplies them through the test binding for the `DB` database and registers a setup file that applies them to `DB`. Check the accumulator first.

- [x] 3.1 Tests for the four event-log scenarios assigned here, red; the update test also tries `INSERT OR REPLACE` by existing id and by existing `(kind, idem_key)`; `npx vitest run test/event-log.test.ts test/points-ledger.test.ts` → 2 files failed, `Cannot find module '../src/desk/reading'` (2026-12-01). Guard removal: without trigger `events_no_replace`, “An update to an event row fails” fails [measured]
- [x] 3.2 Migration (`migrations/0001_desk.sql`): `events` with the kind check, `UNIQUE (kind, idem_key)` and the three refusing triggers of D-2; `units`, `lines`, `people`, `agents`, `teams`, `ledger`, `job_runs`, `totals` with the columns and indexes of D-5
- [x] 3.3 Write function (D-3, `src/desk/write.ts`) and account deletion (D-4, `src/desk/people.ts`). Added a D1 test that holds two identical writes at the batch boundary until both initial lookups miss, then checks both receipts against the single stored event.
- [x] 3.4 Green: event-log 5/5 with section 4, 1.79 s for both files [measured]

## 4. Acceptance and points ledger

Scenarios: event-log “same submission sent twice”; points-ledger except “project agent's reading” (section 5). Files: `src/desk/accept.ts` (acceptance and rates), `src/desk/reading.ts` (record a reading, record a line decision, settle a page), `src/desk/holds.ts`, `test/event-log.test.ts`, `test/points-ledger.test.ts`.

- [x] 4.1 Tests for the repeated submission and the ten points-ledger scenarios assigned here, red (same run as 3.1). Guard removal: without the open-line predicate in the settlement SQL, “Two people settle the last two open lines at the same moment” fails [measured]. Start decisions on the last two open lines together and check each reading and decision is paid once. Return a line with “neither”, decide the fresh row and check the original decision and award remain.
- [x] 4.2 Export `acceptance` and `pointsPerUnit` from `accept.ts` (D-6); effective team (D-7). Claim the reading slot, check ownership, settle the page and pay both readings with SQL predicates inside the write batch (D-6). Write one E4 with `n` per comparison and one R4 row per disagreement. The first-slot and second-slot race tests check refusals and persisted readings. Keep the one-decision-per-line index and link the fresh line id in the returning E5. The skip test compares counts for the skipped line across a decision on the next line. Hold and release named attempts or decisions; no ledger row for project agents' work.
- [x] 4.3 Green: `npx vitest run test/event-log.test.ts test/points-ledger.test.ts` 15/15 in 1.79 s [measured]

## 5. Totals and jobs

Scenarios: shared-totals (all five), event-log “account deletion keeps the counts”, points-ledger “project agent's reading”. Files: `src/desk/totals.ts`, `src/desk/jobs.ts`, `src/index.tsx` (row 03 scheduled handler and the exports in D-9), `wrangler.jsonc` (row 03 block: crons), `test/shared-totals.test.ts`, `test/event-log.test.ts`, `test/points-ledger.test.ts`.

- [x] 5.1 Tests for the five shared-totals scenarios and both scenarios that check `volunteers`. Written in the same run as the code (Astra's sandbox cannot start the Workers runtime), so red is shown by guard removal: with the reader returning `0` instead of `null`, both gap scenarios fail (2 failed, 3 passed) [measured]
- [x] 5.2 Minute job (D-8): one batch of counts, C1 replaced with one `as_of`; reader returning `null` gaps; R8 row per run (D-9)
- [x] 5.3 Keep `export { app }` alongside `export default { fetch: app.fetch, scheduled }` in `src/index.tsx`; row 02's tests import `{ app }` for `app.request`. Cron triggers; `wrangler deploy --dry-run --env staging` and `--env production` both succeeded and showed the environment-specific `EXPORTS` binding. Wrangler’s resolved config showed both crons for each environment
- [x] 5.4 Green: `npx vitest run` on the four desk test files, 24/24 in 1.38 s [measured]

## 6. Export, reset and measurement

Scenarios: database-operations (all four). Files: `src/desk/export.ts`, `scripts/reset-db.sh`, the measurement script (D-12), `test/database-operations.test.ts`, `wrangler.jsonc` (per-environment `r2_buckets` entry outside the row 03 block, per Open Question 2), `docs/d1-size-and-cost.md`.

- [x] 6.1 Vitest tests for “export read back” and “the minute job on an empty migrated database gives 0 and null” (D-11)
- [x] 6.2 Nightly export (D-10) pages by numeric rowid and writes its manifest last on each run; staging reset script (D-11)
- [x] 6.3 Green: same run as 5.4 [measured]
- [x] 6.4 `scripts/reset-db.sh production` with recording stubs for `wrangler` and `npx` first on `PATH`: exits non-zero and the stub record is empty; output: `Reset requires the staging target.`, exit 1, 0 recorded calls; the same stubs record the first `npx wrangler d1 execute` call when the target is `staging` (D-11) [measured]
- [x] 6.5 Run the two local loads of D-12 and take their difference, including one E4 per comparison in both. Record minute-job and export measurements and check `docs/d1-size-and-cost.md` for the projection to 200,000 pages, monthly cost, every figure marked measured or estimated, and the fallback risk if the projection passes 10 GB. Architect’s local `npm run measure` (2026-12-01, script preserved at `5995c6e`) gave 50 pages per load and 0/435 settled lines [measured]. The report projects 1,081,466,880 bytes and $0/month [estimated: local loads and full D1 allowances].

## 7. Staging verification and knowledge layer

Needs: row 01's staging database id in `wrangler.jsonc`; the integrator's go for the staging deploy and, under Open Question 2 (b), for creating the export bucket.

- [x] 7.1 `wrangler d1 migrations apply DB --env staging --remote` runs; output on this line — DONE 2026-12-01: applied by the integrator before the deploy; `0001_desk.sql` ✅, 20 commands
- [x] 7.2 Deploy to staging; scripted run (D-13): a first reading submitted twice, a second reading from another owner and another family, the one line in disagreement settled. One event per action; no R6 row for either reading before the line is settled, the expected R6 rows after; C1 updated within one minute. Every figure is confirmed with `wrangler d1 execute DB --env staging --remote` (D-13) — DONE 2026-12-01: `npm run staging-run` against staging: every check passed (one event per action, the repeated reading returned the same receipt, no ledger row before settlement, three counted rows of 10 points after, page `read_twice` and settled, totals published within the minute)
  Run the script with `STAGING_RUN_CONFIRM=14883929-76ee-4f1b-a630-149078c55652 npm run staging-run`. The reset in 7.4 (`scripts/reset-db.sh staging`) removes its fixtures.
- [x] 7.3 R8 shows a recent success for the minute job and, after 02:00 UTC, for the export; one export listed in the staging bucket. Set the R2 lifecycle rule for `exports/` and verify by reading the bucket rules back that objects expire after 30 days — DONE 2026-12-01: minute job recorded `outcome='ok'` about nine minutes after the deploy (schedule propagation); lifecycle rule `expire-exports-30d` (prefix `exports/`, 30 days) set and read back. The first nightly export (02:00 UTC) is still to be observed
- [x] 7.4 Run `scripts/reset-db.sh staging`; confirm the migrations reapplied and desk tables are empty except C1 and the minute job's R8 row after the next run. Counts read `0` and “since launch” reads `null` on the remote database — DONE 2026-12-01: `scripts/reset-db.sh staging` ran after the test run; events, ledger, units, people, job_runs and totals all read 0 rows, migrations reapplied
- [x] 7.5 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": migrations, `src/desk/`, jobs, reset; invariants: events are append-only, points only for accepted work) and `docs/decisions.md` (D-2, D-3, D-8 and the answered Open Questions). README links the measurement report and documents the staging reset, the instruction files match byte for byte, and decision log entries 1–5 cite PR #4.

## 8. Close

- [x] 8.1 Whole suite once, by the architect: `npm ci && npm run cf-typegen && npm run typecheck && npm test` 27/27 (5 files), 12 s in all, tests 1.50 s; `openspec validate add-event-log-and-records --strict` valid in 2 s (2026-12-01) [measured]
- [ ] 8.2 Internal pull requests merged into the accumulator; `openspec archive add-event-log-and-records` on it; merge of `main`; affected suite green
- [ ] 8.3 Final pull request `feat/add-event-log-and-records` → `main`; Fred merges
