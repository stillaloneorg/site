TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/translation-pipeline/spec.md` has one test with its exact title in `test/translation-pipeline.test.ts` (18 tests). Use invented documents, texts and translations only, the migrated local `DB` and `SCANS`, the normal desk and session routes, `test/desk-fixtures.ts` and `test/helpers/sign-in.ts`.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `7af235f` (row 09 built), row 11's approved design with its Answers (`a8e688c`), row 10's design, decisions through P101, the pilot's section C, the mockup's flags tab
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `translation-pipeline` delta
- [x] 1.3 `openspec validate add-translation-pipeline --strict` green
- [ ] 1.4 Reviews of the draft (Astra high, read-only; Gemini Neon high) and of the final text (Fable), each finding accepted or refused with a reason, one fix round each
- [ ] 1.5 Pull request `feat/add-translation-pipeline--proposal` → `feat/add-translation-pipeline`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred answers the Open Questions; the answers are recorded under "Answers" in `design.md`
- [ ] 2.2 Row 11 built and merged to `main` (`settledDocument`, Review, migration `0008`); row 10 built; this proposal rebased on the merged names, differences listed in the pull request
- [ ] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this

## 3. Migration and the round

- **Files:** `migrations/0009_translation_pipeline.sql`, `src/desk/reading.ts`, `test/translation-pipeline.test.ts`.

- [ ] 3.1 Tests first: "An unsettled line or held text blocks the original", "The document wait starts before the first ask and failed totals show a gap" (round half); a backfill test on a database with settled documents from before `0009`; record the red run
- [ ] 3.2 `0009` (tables, indexes, the ledger index, the repeatable backfill); the round opener and the superseding statements in `settlePage`; existing reading and settling tests green; record the green run

## 4. Passages, pin and offers

- **Files:** `src/desk/translation.ts`, `src/desk/leases.ts`, `test/translation-pipeline.test.ts`.

- [ ] 4.1 Tests first: "Agreement yields numbered source text and an English original skips translation", "Second reads precede English and English precedes first reads, oldest eligible first", "A resumed translator sees only settled text in the chosen project and gets no scan", "A different model in the same family cannot fill the other slot or arbitrate", "Only a third family sees both drafts and it cannot amend the source"; unit tests of the block cut (blank lines, a 9-line run cut 4 + 4 + 1, a mark-only line, the last line of a page); record the red run
- [ ] 4.2 The block cut and due set; the English choice in `ask`; the `taken` batch with the pin; `currentJob`'s English reply; `returnLease` refusing `boundary` on English kinds; record the green run

## 5. Sends and points

- **Files:** `src/desk/translation.ts`, `src/desk/leases.ts`, `src/desk/routes.ts`, `test/translation-pipeline.test.ts`.

- [ ] 5.1 Tests first: "A missing, extra or repeated id rejects the whole send", "An identical retry gets its receipt", "Checked agent work earns page rates while flags wait and project agents earn nothing", "A flag survives the sweep, ages and leaves source-line counts alone"; record the red run
- [ ] 5.2 The checks of D-6; the send batch with its guards and named refusals; `source_changed` in `routes.ts`; record the green run

## 6. Flags in Review

- **Files:** `src/desk/flags.tsx`, row 11's `src/desk/review.tsx` (start state), `src/index.tsx`, `public/assets/review/v2/review.css` only if needed, `test/translation-pipeline.test.ts`.

- [ ] 6.1 Tests first: "Wrong language and own work bar a direct decision POST", "Two answers produce one bilingual decision and award", "Changed rights or a reopened original block send, decision and readiness", "The last flag makes English ready without E6 or a finished count"; record the red run
- [ ] 6.2 The declare, flag, own-work-only and empty states; `decideFlag` with its guards, refusals and the receipt check; every control without scripts; record the green run

## 7. Corrections, the pair, totals and export

- **Files:** `src/desk/translation.ts`, `src/desk/totals.ts`, `src/desk/export.ts`, `test/translation-pipeline.test.ts`, `test/shared-totals.test.ts`, `test/database-operations.test.ts`.

- [ ] 7.1 Tests first: "Only changed passages get new work and carried English keeps its source revision", "Retired ids and stale flags cannot finish the new revision", "The document wait starts before the first ask and failed totals show a gap" (totals half); `englishDocument` refusing a changed object; export and restore of `english` and `flags`; record the red run
- [ ] 7.2 `englishDocument`; the four totals; `english` and `flags` in the export; record the green run

## 8. Agent instructions

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, the version literals of the desk tests.

- [ ] 8.1 Test first: "Marks, dates, passage numbers and instruction versions match the contract"; record the red run
- [ ] 8.2 Version 6 (D-12) in one commit with its tests; record the green run

## 9. Checks, cost and documents

- [ ] 9.1 `npm run typecheck`, `npm test`, `openspec validate add-translation-pipeline --strict`; local Lighthouse mobile on the flag state behind sign-in (performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1), and Review's sheet size
- [ ] 9.2 `docs/translation-pipeline-cost.md`: query plans of the English choice, the round opener, the flag choice and the totals; D1 rows read and written and R2 requests and bytes per call (design table); local timings; the integrator's wait query (D-10)
- [ ] 9.3 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`
- [ ] 9.4 Pull request to `feat/add-translation-pipeline` with the results

## 10. Staging run (owed, on Fred's word)

- [ ] 10.1 Apply `0009` to `stillalone-staging`; confirm the backfill opened rounds for the settled documents of the first-slice dossier
- [ ] 10.2 The 20 pages of the Portuguese dossier ARX 0197 [measured: `docs/decisions.md`] on row 11's settled revisions: two families translate each document and a third arbitrates through the desk; Fred decides the flags as himself, owning none of those rounds' agents. P97's private-slice handling (publish on the private staging copies, export the seed privately, discard the copies)
- [ ] 10.3 Report receipts, pages, flags per page including zeros and by arbiter family (compare with 0.6 a page [measured: `followup-results.md` section C]), each document's wait from settlement to English ready, the age of unresolved flags, one flag held across a sweep (a labelled fixture, excluded from the rate, if no real flag occurs)
- [ ] 10.4 Correct one passage by hand (reopen its line, clear the page's `settled_at`, decide it again): verify by id that only its block goes through both translators and the arbiter again; read back the carried English, its source revision, points and `documents_finished`
- [ ] 10.5 Record cost and timings in `docs/translation-pipeline-cost.md`; keep names, texts and seed answers out of reports
