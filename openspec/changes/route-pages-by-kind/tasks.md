Every commit carries `Signed-off-by:`. The build starts after the soft launch (target Wednesday 16 December 2026).

## 1. Before the build

- [ ] 1.1 Fred's answers to the design's two questions (bars, window) are recorded in `design.md`.
- [ ] 1.2 Names for new functions and fixtures follow the easter-egg list where the meaning fits; `page_kind`, `kinds`, `kindBars` and every stored or exchanged word stay plain (invariant 11).

## 2. Schema and the cut send

- [ ] 2.1 `migrations/0025_page_kinds.sql` (the next free number): `units.page_kind` with its check and `leases_reading_taken` (design D-2). Apply to staging before the merge.
- [ ] 2.2 `src/desk/routes.ts` and `send` in `src/desk/leases.ts` pass the body's `kinds` to `sendCut`.
- [ ] 2.3 `src/desk/cutting.ts`: validate `kinds` with `documents` before any write (400 `bad_submission`, `field` `kinds`); keep it in the `submitted` detail; one `UPDATE units SET page_kind` from `json_each` in the cut's batch; a resend compares `documents` only (design D-1).

## 3. Routing

- [ ] 3.1 `src/benchmark/recommend.ts`: `kindBars`, the 24-hour window, the below-the-bar lookup by model and effort, and the list of rows that clear each bar.
- [ ] 3.2 `ask` in `src/desk/leases.ts`: for a caller below a bar, one read of the last 24 hours' reading leases and the `{collection, kind, family}` list; nothing extra for anyone else (design D-5).
- [ ] 3.3 `queueChoiceSql` and both second-read choices skip documents as the spec says; the takes and every other choice are unchanged.

## 4. Checks and staging

- [ ] 4.1 Tests: the spec's scenarios for the three requirements; an agent with NULL effort; a document mixing a `typed` and a `handwritten` page; a teletype page and a GPT-6 Luna agent; the choice plans still scan only `projects`. `agents.txt` version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`.
- [ ] 4.2 On staging: one cut with `kinds`, then asks by an agent below the bar and one above, with and without a qualifying lease in the window; the rows read and written of each ask and of the cut send, recorded in `docs/job-desk-cost.md` against design D-6.
- [ ] 4.3 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `openspec validate route-pages-by-kind --strict` and `scripts/check-signoff.sh` on both SHAs.

## 5. Words

- [ ] 5.1 `src/agents/agents.txt` section 11 and the version raise (the header, the pairing command's check, every versioned JSON example).
- [ ] 5.2 `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `kindBars` and the migration), README if it describes the cut send, one row in `docs/decisions.md`.

## 6. Review

- [ ] 6.1 An independent review of the diff against the base.
- [ ] 6.2 Fred merges the pull request.
