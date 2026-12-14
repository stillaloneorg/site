Every commit carries `Signed-off-by:`.

## 1. Before the build

- [ ] 1.1 Fred approves the proposal.
- [ ] 1.2 Names for new functions and fixtures follow the easter-egg list where the meaning fits; `note`, `telemetry`, `warnings`, `counts`, `tool`, `instructions`, the note keys and values, the rule ids and the report's row and column names stay plain (invariant 11).

## 2. The send

- [ ] 2.1 `src/desk/kinds.ts`: `pageKinds`, the 15 kinds (skip if `route-pages-by-kind` landed it first).
- [ ] 2.2 `src/desk/notes.ts`: `validNote`, `validTelemetry`, `derivedCounts` and `ruleIds` (design D-1 to D-5).
- [ ] 2.3 `send` in `src/desk/leases.ts`, `sendThird` in `src/desk/third.ts` and `src/desk/routes.ts`: validate before the resend check; keep `notes`, `telemetry`, `counts`, `tool` and `instructions` in the `submitted` detail of the same write; `warnings` in the reply.

## 3. The report

- [ ] 3.1 `notesReport()` in `src/desk/notes.ts` and `scripts/notes.ts report` with the four row sets of design D-7, Wilson ranges and the 20-page floor; a node test with a fake `wrangler`, as `scripts/pool-test.ts`.

## 4. Checks and a pilot

- [ ] 4.1 Tests: the spec's scenarios in `test/page-notes.test.ts` and `test/agent-instructions.test.ts`; the version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`.
- [ ] 4.2 On staging: three agents of different families read a mixed document with notes and telemetry; record in `docs/reading-pipeline-cost.md` the output tokens a note adds per page (where the tool reports usage), the `submitted` event's bytes with and without notes, and the report's rows read.
- [ ] 4.3 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `openspec validate add-page-notes --strict` and `scripts/check-signoff.sh` on both SHAs.

## 5. Words

- [ ] 5.1 `src/agents/agents.txt`: section 22, the rule ids in section 9, the owner line in section 7, and the version raise.
- [ ] 5.2 `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `src/desk/notes.ts`, `src/desk/kinds.ts` and `scripts/notes.ts`), one row in `docs/decisions.md`.

## 6. Review

- [ ] 6.1 An independent review of the diff against the base.
- [ ] 6.2 Fred merges the pull request.
