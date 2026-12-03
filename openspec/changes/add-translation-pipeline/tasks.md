TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/translation-pipeline/spec.md` has one test with its exact title in `test/translation-pipeline.test.ts` (17 tests; the brief's "Retired ids and stale flags cannot finish the new revision" goes to the row that builds corrections, Question 7). Use invented documents, texts and translations only; where a phase's test needs a filled slot or a flag before the code of a later phase exists, the fixture writes the round's columns and events directly. Use the migrated local `DB` and `SCANS`, the normal desk and session routes, `test/desk-fixtures.ts` and `test/helpers/sign-in.ts`.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `7af235f` (row 09 built), row 11's approved design with its Answers (`a8e688c`), row 10's design, decisions through P101, the pilot's section C, the mockup's flags tab
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `translation-pipeline` delta
- [x] 1.3 `openspec validate add-translation-pipeline --strict` green
- [x] 1.4 Reviews of the draft (Gemini Neon high; Grok, read-only; an independent Opus reviewer), each finding accepted or refused with a reason, one fix round. Astra's review of the final text followed after the Codex reset (P105, P106)
- [x] 1.5 Review of the final text by Fable; its findings fixed in one commit
- [x] 1.6 Astra's review of the final text (approve-with-fixes); its should-fix rows and one-line nits fixed in one commit; Fable checked the fix (P107) and its findings were fixed in a second
- [x] 1.7 Pull request `feat/add-translation-pipeline--proposal` → `feat/add-translation-pipeline`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred answers the Open Questions; the answers are recorded under "Answers" in `design.md`
- [x] 2.2 Row 11 built and merged to `main` (`settledDocument`, Review, migration `0008`); row 10 built; this proposal rebased on the merged names, differences listed in the pull request
- [x] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. Migration and the round

- **Files:** `migrations/0009_translation_pipeline.sql`, `src/desk/reading.ts`, `test/translation-pipeline.test.ts`, `test/database-operations.test.ts` (teardown only).

- [x] 3.1 Tests first: "An unsettled line or held text blocks the original", "The document wait starts before the first ask and failed totals show a gap" (round half); a backfill test on a database with settled documents from before `0009`; record the red run
- [x] 3.2 `0009` (tables, indexes, the ledger index, the repeatable backfill); the round opener in `settlePage`; drop `flags` and `english` in the restore test's teardown, so the reapplied migrations recreate them; existing reading and settling tests green; record the green run

## 4. Passages, pin and offers

- **Files:** `src/desk/translation.ts`, `src/desk/leases.ts`, `src/desk/routes.ts`, `test/translation-pipeline.test.ts`.

- [x] 4.1 Tests first: "Agreement yields numbered source text and an English original skips translation", "Second reads precede English and English precedes first reads, oldest eligible first", "A resumed translator sees only settled text in the chosen project and gets no scan", "A different model in the same family cannot fill the other slot or arbitrate", "Only a third family sees both drafts and it cannot amend the source" (their sends are fixture writes until 5.2); unit tests of the block cut (blank lines, a 9-line run cut 4 + 4 + 1, a mark-only line, the last line of a page); tests without a scenario title for: a missing source object, and for an arbitration a missing or changed translation object, skipped before any lease with newer rounds and first reads still offered, also with four broken rounds older than a healthy one; a resumed lease whose page was held answered `source_changed` with no passages; the per-round return bar; `boundary` refused on English; a document with no text marked ready; a `translation: false` project's round waiting; record the red run
- [x] 4.2 The block cut and due set; `englishChoiceSql` and its place in `ask`, with the skip list for a broken round and the drafts checked before an arbitration's `taken`; the fourth `taken` arm with the pin (and the plain update for a document with no text); the bucket parameter of `ask` and `currentJob` and its callers; `currentJob`'s English reply and its resume rechecks; `source_changed` in `routes.ts`; `returnLease` refusing `boundary` on English kinds; record the green run

## 5. Sends and points

- **Files:** `src/desk/translation.ts`, `src/desk/leases.ts`, `src/desk/routes.ts`, `test/translation-pipeline.test.ts`.

- [x] 5.1 Tests first: "A missing, extra or repeated id rejects the whole send", "An identical retry gets its receipt", "Checked agent work earns page rates while flags wait and project agents earn nothing"; untitled: an arbitration's flag stays open with its `opened_at` after the lease sweep, and a send on a held page gets `source_changed` with nothing written; record the red run
- [x] 5.2 The checks of D-6; `send`'s English branch and its `passages` parameter, passed by `routes.ts`; the send batch with its guards and named refusals; record the green run

## 6. Flags in Review

- **Files:** `src/desk/flags.tsx`, row 11's `src/desk/review.tsx` (start state), `src/index.tsx`, `public/assets/review/v2/review.css` only if needed, `test/translation-pipeline.test.ts`.

- [x] 6.1 Tests first: "Wrong language and own work bar a direct decision POST", "Two answers produce one bilingual decision and award"; untitled: the last decision of a round sets `ready_at`; a decision on a held page gets `changed`; a whitespace-only written answer gets `bad_answer`; a flag whose object is missing is skipped; record the red run
- [x] 6.2 The declare, flag, own-work-only and empty states; `decideFlag` with its guards, refusals and the receipt check; every control without scripts; record the green run

## 7. Corrections, the pair, totals and export

- **Files:** `src/desk/translation.ts`, `src/desk/totals.ts`, `src/desk/export.ts`, `test/translation-pipeline.test.ts`, `test/shared-totals.test.ts`, `test/database-operations.test.ts`.

- [x] 7.1 Tests first: "Only changed passages get new work and carried English keeps its source revision" (`dueBlocks`, with a second unit case where two earlier ready rounds exist and a carried block names the later), "The document wait starts before the first ask and failed totals show a gap" (totals half), "A flag survives the sweep, ages and leaves source-line counts alone", "Changed rights or a reopened original block send, decision and readiness" and "The last flag makes English ready without E6 or a finished count" (they need Review's Skip, the totals and `englishDocument`); `englishDocument` refusing a changed object; export and restore of `english` and `flags`; record the red run
- [x] 7.2 `dueBlocks`; `englishDocument`; the four totals; `english` and `flags` in the export, in foreign-key order (`events`, then `english`, then `flags` on restore); record the green run

## 8. Agent instructions

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, the version literals of the desk tests.

- [x] 8.1 Test first: "Marks, dates, passage numbers and instruction versions match the contract"; extend the JSON example checker of `test/job-desk.test.ts` to the `translation` and `arbitration` examples; record the red run
- [x] 8.2 Version 6 (D-12), built as Version 7 since `add-archive-mark-rules` took 6, and Version 8 at the merge with `main` since `add-desk-safeguards` took 7 (decision 173), in one commit with its tests; record the green run

## 9. Checks, cost and documents

- [x] 9.1 `npm run typecheck`, `npm test`, `openspec validate add-translation-pipeline --strict`; local Lighthouse mobile on the flag state behind sign-in (performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1), and Review's sheet size
- [x] 9.2 `docs/translation-pipeline-cost.md`: query plans of the English choice (with 1,000 and 10,000 rounds waiting), the round opener, the flag choice and the totals; D1 rows read and written and R2 requests and bytes per call (design table), and D1 rows written per page of an unflagged round; local timings; the integrator's wait query (D-10)
- [x] 9.3 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`
- [x] 9.4 Pull request to `feat/add-translation-pipeline` with the results

## 10. Staging run (owed, on Fred's word)

- [ ] 10.1 Apply `0009` to `stillalone-staging`; confirm the backfill opened rounds for the settled documents of the first-slice dossier
- [ ] 10.2 The 20 pages of the Portuguese dossier ARX 0197 [measured: `docs/decisions.md`] on row 11's settled revisions: two families translate each document and a third arbitrates through the desk; Fred decides the flags as himself, owning none of those rounds' agents. P97 binds the later publication and seed run (row 13), not this run
- [ ] 10.3 Report receipts, pages, flags per page including zeros and by arbiter family (compare with 0.6 a page [measured: `followup-results.md` section C]), each document's wait from settlement to English ready, the age of unresolved flags, one flag held across a sweep (a labelled fixture, excluded from the rate, if no real flag occurs)
- [ ] 10.4 Record cost and timings in `docs/translation-pipeline-cost.md`; keep names, texts and seed answers out of reports
