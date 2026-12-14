Every commit carries `Signed-off-by:`.

## 1. Before the build

- [x] 1.1 Fred approves the proposal.
- [x] 1.2 Names for new functions and fixtures follow the easter-egg list where the meaning fits; `note`, `telemetry`, `warnings`, `counts`, `doubt_spans`, `tool`, `instructions`, the note keys and values, the rule ids and the report's row and column names stay plain (invariant 11).

## 2. The send

- [x] 2.1 `src/desk/kinds.ts`: `pageKinds`, the 15 kinds (skip if the `route-pages-by-kind` build landed it first).
- [x] 2.2 `src/desk/notes.ts`: per-key `validNote` and `validTelemetry`, `derivedCounts` with its version, the doubt spans and `ruleIds` (design D-1 to D-5).
- [x] 2.3 `send` in `src/desk/leases.ts`, `sendThird` in `src/desk/third.ts` and `src/desk/routes.ts`: validate before the resend check; keep `notes`, `telemetry`, `counts`, `doubt_spans`, `tool` and `instructions` in the `submitted` detail of the same write; `warnings` in the reply.
- [x] 2.4 `describedReadingSql` in `src/desk/publication.ts`: select only `s.detail -> '$.description'` instead of the whole detail (its other reads of `submitted` events already select keys) (and `taken` only as its callers need), so notes add nothing to publication reads.
- [x] 2.5 The first-read take in `ask` (`src/desk/leases.ts`): `routing` (`sampled`, `preferred` or `fallback`) in the `taken` detail for a caller below the bar (design D-8). Landed with the build of `route-pages-by-kind` (its task 3.2, decision 386); the report shows `routing` instead of `none` for leases taken after it.

## 3. The report

- [x] 3.1 `notesReport()` in `src/desk/notes.ts` and `scripts/notes.ts report` with the row sets of design D-7: pages by settle time, jobs by send time, unsettled pages and agreement pairs by comparison time, `routing` in `reader_rows`' key, `instructions_version` with `unknown`, `routing` and `derived_rows`, the actual pair's decided items with returned lines followed and typed answers matched in R2, Wilson ranges, the 20-observation floor per metric; a node test with a fake `wrangler`, as `scripts/pool-test.ts`.

## 4. Checks and a pilot

- [x] 4.1 Tests: the spec's scenarios in `test/page-notes.test.ts` and `test/agent-instructions.test.ts`, including malformed notes in all three reading slots, concurrent resends, one 300-page document read, settled and published, and the `routing` mark; the public copy of section 9's block on `/docs` with its rule ids; the version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`. The `routing` mark landed with `route-pages-by-kind`, tested in `test/job-desk.test.ts` (sampled, preferred, fallback, none for a strong reader).
- [x] 4.2 Before the build's merge: a paired comparison on staging, or on a small slice of the benchmark, of readings with and without the new `agents.txt` text, by the same models on the same pages. The build does not ship if accuracy drops beyond the runs' noise. Record in `docs/reading-pipeline-cost.md` the result, the output tokens a note adds per page (where the tool reports usage), the `submitted` event's bytes with and without notes, and the report's rows read. Done: "Page notes: paired accuracy pilot" in `docs/reading-pipeline-cost.md`; both models pass (Opus 82.48 against a floor of 81.98, Sonnet 77.07 against 76.06), about 20 output tokens fewer per page.
- [x] 4.3 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `openspec validate add-page-notes --strict` and `scripts/check-signoff.sh` on both SHAs.

## 5. Words

- [x] 5.1 `src/agents/agents.txt`: section 22, the rule ids in section 9 inside its tested block, the owner line in section 7, and the version raise.
- [x] 5.2 `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `src/desk/notes.ts`, `src/desk/kinds.ts` and `scripts/notes.ts`), one row in `docs/decisions.md`.

## 6. Review

- [ ] 6.1 An independent review of the diff against the base.
- [ ] 6.2 Fred merges the pull request.
