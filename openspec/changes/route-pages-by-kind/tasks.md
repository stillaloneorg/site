Every commit carries `Signed-off-by:`. The build starts after the soft launch (target Wednesday 16 December 2026).

## 1. Before the build

- [ ] 1.1 Fred's answers to the design's two questions (the bar, pages already cut) are recorded in `design.md`.
- [ ] 1.2 Names for new functions and fixtures follow the easter-egg list where the meaning fits; `page_kind`, `document_handwritten`, `kinds`, `handwrittenBar` and every stored or exchanged word stay plain (invariant 11).

## 2. Schema and the cut send

- [ ] 2.1 `migrations/0025_page_kinds.sql` (the next free number): `units.page_kind` and `units.document_handwritten` with their checks (design D-2). Apply to staging before the merge.
- [ ] 2.2 `src/desk/routes.ts` and `send` in `src/desk/leases.ts` pass the body's `kinds` to `sendCut`.
- [ ] 2.3 `src/desk/cutting.ts`: validate `kinds` with `documents` on every send, a resend included (400 `bad_submission`, `field` `kinds`, canonical decimal keys); the existing read of the file's documents also returns their `handwritten` pages; one `UPDATE units` from `json_each` in the cut's batch for the pages whose kind or flag changes; `submitted` detail unchanged; a resend compares `documents` only (design D-1, D-2).

## 3. Routing

- [ ] 3.1 `src/benchmark/recommend.ts`: `handwrittenBar` and the per-model lookup (mean over all of a model's rows; no rows, never below).
- [ ] 3.2 `src/desk/leases.ts`: the skip choice built from the same template as `queueChoiceSql`, which stays byte for byte; in `ask`, a caller below the bar runs the skip choice, then `queueChoiceSql` if it found nothing; nothing extra for anyone else (design D-4).

## 4. Checks and staging

- [ ] 4.1 Tests: the spec's scenarios for the three requirements; a model at or above the bar with no rows for its effort; a mixed `typed` and `handwritten` document; the skip choice's plan, asserting no `SCAN` of `units`, `lines` or `events` only, as `test/reading-pipeline.test.ts` does (`json_each` and `projects` may scan). `agents.txt` version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`.
- [ ] 4.2 On staging: a cut with `kinds` of a large mixed file (at least 200 pages, handwritten documents ahead of typed ones), a skipped backlog of at least 1,000 not-started pages, a collection at its first-read limit, then asks by an agent below the bar and one above. Record the rows read and written of each ask and of the cut send in `docs/job-desk-cost.md` against design D-5, with the rows read per skipped page.
- [ ] 4.3 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `openspec validate route-pages-by-kind --strict` and `scripts/check-signoff.sh` on both SHAs.

## 5. Words

- [ ] 5.1 `src/agents/agents.txt`: section 11, section 6's `bad_submission` line, and the version raise from 27 to 28 (the header, the pairing command's check, every versioned JSON example).
- [ ] 5.2 `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `handwrittenBar` and the migration), README if it describes the cut send, one row in `docs/decisions.md`.

## 6. Review

- [ ] 6.1 An independent review of the diff against the base.
- [ ] 6.2 Fred merges the pull request.
