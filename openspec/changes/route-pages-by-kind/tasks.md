Every commit carries `Signed-off-by:`. The build starts after the soft launch (target Wednesday 16 December 2026).

## 1. Before the build

- [ ] 1.1 Fred's answers to the design's two questions (the bar, pages already cut) are recorded in `design.md`.
- [ ] 1.2 Names for new functions and fixtures follow the easter-egg list where the meaning fits; `handwritten`, `document_handwritten`, `handwrittenBar` and every stored or exchanged word stay plain (invariant 11).

## 2. Schema and the cut send

- [ ] 2.1 `migrations/0025_handwritten_pages.sql` (the next free number): `units.handwritten` and `units.document_handwritten` with their checks (design D-2). Apply to staging before the merge.
- [ ] 2.2 `src/desk/routes.ts` and `send` in `src/desk/leases.ts` pass the body's `handwritten` to `sendCut`, after `send`'s existing 410 check.
- [ ] 2.3 `src/desk/cutting.ts`: validate `handwritten` after `documents` on a live send and on a submitted resend (400 `bad_submission`, `field` `handwritten`); the existing read of the file's documents also returns their pages labelled 1; one `UPDATE units` from `json_each` in the cut's batch for the pages whose label or flag changes; `submitted` detail unchanged; a resend compares `documents` only (design D-1, D-2).

## 3. Routing

- [ ] 3.1 `src/benchmark/recommend.ts`: `handwrittenBar` and the per-model lookup (mean over all of a model's rows; no rows, never below).
- [ ] 3.2 `src/desk/leases.ts`: the skip choice built from the same template as `queueChoiceSql`, which stays byte for byte, with the flag tested before the lease and return subqueries; in `ask`, a caller below the bar runs the skip choice, then `queueChoiceSql` if it found nothing; nothing extra for anyone else (design D-4).

## 4. Checks and staging

- [ ] 4.1 Tests: the spec's scenarios for the five requirements, each assertion on its own fixture; a mixed document with one handwritten page; the skip choice's plan, asserting no `SCAN` of `units`, `lines` or `events` only, as `test/reading-pipeline.test.ts` does (`json_each` and `projects` may scan), and its `EXPLAIN` bytecode reading `document_handwritten` before the lease and return subqueries. `agents.txt` version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`.
- [ ] 4.2 On staging: a cut with `handwritten` of a large mixed file (at least 200 pages, handwritten documents ahead of typed ones). Asks by an agent below the bar and one above in four cases: an eligible collection with no flags, an eligible collection with at least 1,000 flagged not-started pages ahead of unflagged ones, and a collection at its first-read limit with no flags and with those flags. Record the rows read and written of each ask and of the cut send in `docs/job-desk-cost.md` against design D-5, with the rows read per skipped page and the cost of a failed skip.
- [ ] 4.3 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `openspec validate route-pages-by-kind --strict` and `scripts/check-signoff.sh` on both SHAs.

## 5. Words

- [ ] 5.1 `src/agents/agents.txt`: section 11, section 6's `bad_submission` line, and the version raise from 27 to 28 (the header, the pairing command's check, every versioned JSON example).
- [ ] 5.2 `CLAUDE.md` and `AGENTS.md`: "Where things live" rows for `handwrittenBar` and the migration, and in State one line: "A cutter may list a file's handwritten pages; an agent whose model's mean handwriting score is under 52 gets unflagged first reads before a handwritten document, which may wait while such work keeps coming." README if it describes the cut send; one row in `docs/decisions.md`.

## 6. Review

- [ ] 6.1 An independent review of the diff against the base.
- [ ] 6.2 Fred merges the pull request.
