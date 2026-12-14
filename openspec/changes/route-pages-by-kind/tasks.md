Every commit carries `Signed-off-by:`. Fred 771a (2026-12-14): "the build happens now, before the soft launch on Wednesday 16 December"; the owner decisions are in `proposal.md` ("Owner decisions at build time") and `docs/decisions.md` rows 384 to 386.

## 1. Before the build

- [x] 1.1 Fred's answers are recorded in `design.md`: bar 52 (735a), a kind for every page (D-818).
- [x] 1.2 Names for new functions and fixtures follow the easter-egg list where the meaning fits; `page_kind`, `kinds`, the 15 kinds, `document_handwritten`, `handwrittenBar` and every stored or exchanged word stay plain (invariant 11).

## 2. Schema and the cut send

- [x] 2.1 `migrations/0025_page_kinds.sql` (the next free number): `units.page_kind` and `units.document_handwritten` with their checks (design D-2). Applied to staging on 2026-12-14 (`wrangler d1 migrations apply stillalone-staging --env staging --remote`, review round 1); production is applied at 6.2.
- [x] 2.2 `src/desk/routes.ts` and `send` in `src/desk/leases.ts` pass the body's `kinds` to `sendCut`, after `send`'s existing 410 check.
- [x] 2.3 `src/desk/cutting.ts`: validate `kinds` against the lease's `taken` pages (exactly the pages offered with a scan or a holder link, canonical keys, the 15 kinds) after `documents` on a live send and on a submitted resend (400 `bad_submission`, `field` `kinds`); the existing read of the file's documents also returns every page's stored `page_kind` and `document_handwritten`; one `UPDATE units` from `json_each` in the cut's batch for the pages whose kind or flag changes; `submitted` detail unchanged; a resend compares `documents` only (design D-1, D-2).

## 3. Routing

- [x] 3.1 `src/benchmark/recommend.ts`: `handwrittenBar` and the per-model lookup (mean over all of a model's rows; no rows, never below).
- [x] 3.2 `src/desk/leases.ts`: the skip choice built from the same template as `queueChoiceSql`, which stays byte for byte, with the flag tested before the file, lease and return subqueries; in `ask`, a caller below the bar runs the skip choice, then `queueChoiceSql` if it found nothing, except about 5% of its asks: one draw at the start of each ask, kept across its retries, injectable so tests can fix it; below 0.05 the ask runs `queueChoiceSql` only; the first-read `taken` event's detail carries `routing` (`sampled`, `preferred` or `fallback`), the mark that task 2.5 of `add-page-notes` (decision 383) lands with this build; nothing extra for anyone else (design D-4).

## 4. Checks and staging

- [x] 4.1 Tests: the spec's scenarios for the six requirements (two in `job-desk`, three in `document-cutting`, one in `agent-instructions`), each assertion on its own fixture; a mixed document with one handwritten page; the skip choice's plan, asserting no `SCAN` of `units`, `lines` or `events` only, as `test/reading-pipeline.test.ts` does (`json_each` and `projects` may scan), and its `rows_read` over 100 and 200 flagged pages. `agents.txt` version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`. The skip choice's plan and rows read are in `test/job-desk.test.ts`, beside the preference's scenarios; the draw is fixed by spying `Math.random`.
- [x] 4.2 On staging: a cut with `kinds` of a large mixed file (at least 200 pages, handwritten documents ahead of typed ones). Asks by an agent below the bar and one above over: an eligible collection with no flags; one with at least 1,000 flagged not-started pages ahead of unflagged ones; one flagged page followed by 10,000 unflagged pages of uncut files; and a collection at its first-read limit with no flags and with flags. Record the rows read and written of each ask and of the cut send in `docs/job-desk-cost.md` against design D-5 (S, T and C), with the cost of a failed skip, and the share of first-read pages flagged in each collection. Measured locally instead (review round 1): staging had 184 cut pages with no kinds and one uncut collection, so the shapes would have meant synthetic writes there; the flagged share is from staging. Recorded in `docs/job-desk-cost.md` as [measured locally].
- [ ] 4.3 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `node --test scripts/load-kinds-test.ts`, `openspec validate route-pages-by-kind --strict` and `scripts/check-signoff.sh` on both SHAs. Run on the build's head; the merge SHA is owed.

## 5. Words

- [x] 5.1 `src/agents/agents.txt`: section 11 (a pointer to section 22's list of the 15 kinds, "Name the kind of every page you were given an image or link for; never guess a page you could not see; or leave the field out.", a fully readable example, one line on page 3 without an image, and "If the send answers 400 bad_submission for kinds, send the same cut again without kinds."), section 6's `bad_submission` line, and the version raise from 28 to 29 (the header, the pairing command's check, every versioned JSON example): Version 28 already shipped with `add-page-notes`; section 22 is kept intact apart from its version marks and its list of kinds, which takes design D-1's definitions word for word (review round 1: one list only).
- [x] 5.2 `CLAUDE.md` and `AGENTS.md`: "Where things live" rows for `handwrittenBar` and the migration, and in State one line: "A cutter names the kind of every page; an agent whose model's mean handwriting score is under 52 gets first reads without a handwritten page before one with, and a handwritten document may wait while such work keeps coming." README if it describes the cut send; rows in `docs/decisions.md` (384 to 386).

## 6. Pages already cut (Fred 771a)

- [x] 6.1 `scripts/load-kinds.ts` and `scripts/load-kinds-test.ts` (`node --test`): read the pass's JSONL (`{"unit", "kind", "handwriting", "conf", "model", "res"}`), skip `unsure`, refuse a kind outside the 15, a malformed line, a unit given two kinds or one too large for its own statement before any call; `--apply` refuses while a cutting lease is live; dry run by default (pages per collection and kind, kinds kept, units not found); `--apply` writes `units.page_kind` only where it is NULL and recomputes `units.document_handwritten` on every page of each cut document named, by the cut's rule, computed once per document and written only where it differs, through `wrangler d1 execute <db> --env <env> --remote --command` in batches of statements under 90 KB. Steps in `docs/collection-opening.md`. Fred 771a: "pages already cut get kinds from a one-off Gemini pass".
- [ ] 6.2 Run the pass and the load: dry run, then `--apply`, on staging and then production, after migration 0025 is applied there. Operator's run, not the build's.

## 7. Review

- [ ] 7.1 An independent review of the diff against the base.
- [ ] 7.2 Fred merges the pull request.
