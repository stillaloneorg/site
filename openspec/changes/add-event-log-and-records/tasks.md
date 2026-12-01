TDD: executor writes the tests first; the green suite ends each phase. One Vitest test per `#### Scenario:`, named after it, with minimal invented data, run in isolation in seconds; the existing suite runs once at the end, by the architect. No end-to-end browser test.

Writer: Astra high through `codex-run` (decision P7); the Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read the repository (bindings `DB` and `SCANS`, `npm test` = `vitest run` in the Workers runtime, database ids still zeros) and the planning files; recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-13, four Open Questions with defaults) and the four spec deltas
- [x] 1.3 `openspec validate add-event-log-and-records --strict` green (2026-12-01, before and after the review edits)
- [x] 1.4 One cross-review by Astra high (Codex account C): verdict rework, 14 findings, 5 accepted, 9 accepted in part, 0 rejected outright; matrix in `review-20261201-astra.md`. Grok skipped, no quota until 2026-12-03
- [ ] 1.5 Pull request `feat/add-event-log-and-records--proposal` → `feat/add-event-log-and-records`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approved the proposal and answered Open Questions 1 to 4; answers recorded in `design.md` and not re-argued
- [ ] 2.2 Proposal merged into the accumulator; implementation starts after this

## 3. Event log and writes

Scenarios: event-log (all six). Files: `migrations/0001_*.sql`, `src/desk/write.ts`, `src/desk/people.ts`, `test/event-log.test.ts`, `vitest.config.ts` (D1 migrations for tests, one line outside a marked block: check the accumulator first).

- [ ] 3.1 Tests for the six event-log scenarios, red; command and summary on this line
- [ ] 3.2 Migration: `events` with the kind check, `UNIQUE (kind, idem_key)` and the two refusing triggers; `units`, `lines`, `people`, `agents`, `teams`, `ledger`, `job_runs`, `totals` with the columns and indexes of D-5
- [ ] 3.3 Write function (D-3) and account deletion (D-4)
- [ ] 3.4 Green; time [measured]

## 4. Acceptance and points ledger

Scenarios: points-ledger (all nine). Files: `src/desk/accept.ts`, `src/desk/rates.ts`, `src/desk/reading.ts` (record a reading, record a line decision, settle a page), `src/desk/holds.ts`, `test/points-ledger.test.ts`.

- [ ] 4.1 Tests for the nine points-ledger scenarios, red
- [ ] 4.2 Rate table and acceptance rules (D-6); effective team (D-7); reading and line-decision writes that open lines, settle pages and write ledger rows in the same batch, with the owner checks of rules 1 and 3 and the one-decision-per-line index; hold and release naming attempts or decisions; no ledger row for project agents' work
- [ ] 4.3 Green; time [measured]

## 5. Totals and jobs

Scenarios: shared-totals (all five). Files: `src/desk/totals.ts`, `src/desk/jobs.ts`, `src/index.tsx` (row 03 block, plus `export default` becomes `{ fetch, scheduled }`), `wrangler.jsonc` (row 03 block: crons), `test/shared-totals.test.ts`.

- [ ] 5.1 Tests for the five shared-totals scenarios, red
- [ ] 5.2 Minute job (D-8): one batch of counts, C1 replaced with one `as_of`; reader returning `null` gaps; R8 row per run (D-9)
- [ ] 5.3 Cron triggers; `wrangler deploy --dry-run --env staging` and `--env production` both show the two crons
- [ ] 5.4 Green; time [measured]

## 6. Export, reset and measurement

Scenarios: database-operations (all four). Files: `src/desk/export.ts`, `scripts/reset-db.sh`, the measurement script (D-12), `test/database-operations.test.ts`, `wrangler.jsonc` (export binding, per Open Question 2), `docs/d1-size-and-cost.md`.

- [ ] 6.1 Tests for "export read back" and "reset leaves zero" (local database), red
- [ ] 6.2 Nightly export (D-10) with manifest and retention of 30; staging reset script (D-11)
- [ ] 6.3 Green; time [measured]
- [ ] 6.4 `scripts/reset-db.sh production` with recording stubs for `wrangler` and `npx` first on `PATH`: exits non-zero and the stub record is empty; output on this line (D-11)
- [ ] 6.5 Measurement in two series (pages without lines; fixed pages with varying lines) plus one staging point (D-12), including the minute job and the export's query count, memory and time; `docs/d1-size-and-cost.md` with every figure marked measured or estimated, and the fallback risk if the projection passes 10 GB

## 7. Staging verification and knowledge layer

Needs: row 01's staging database id in `wrangler.jsonc`; the integrator's go for the staging deploy and, under Open Question 2 (b), for creating the export bucket.

- [ ] 7.1 `wrangler d1 migrations apply DB --env staging --remote` runs; output on this line
- [ ] 7.2 Deploy to staging; scripted run (D-13): a first reading submitted twice, a second reading from another owner and another family, the one line in disagreement settled. One event per action; no R6 row for either reading before the line is settled, the expected R6 rows after; C1 updated within one minute. Every figure is confirmed with `wrangler d1 execute DB --env staging --remote` (D-13)
- [ ] 7.3 R8 shows a recent success for the minute job and, after 02:00 UTC, for the export; one export listed in the staging bucket
- [ ] 7.4 Staging reset run; totals read zero after the next minute; staging left empty
- [ ] 7.5 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": migrations, `src/desk/`, jobs, reset; invariants: events are append-only, points only for accepted work) and `docs/decisions.md` (D-2, D-3, D-8 and the answered Open Questions)

## 8. Close

- [ ] 8.1 Whole suite once, by the architect; `npm run typecheck`; `openspec validate add-event-log-and-records --strict`; times [measured]
- [ ] 8.2 Internal pull requests merged into the accumulator; `openspec archive add-event-log-and-records` on it; merge of `main`; affected suite green
- [ ] 8.3 Final pull request `feat/add-event-log-and-records` → `main`; Fred merges
