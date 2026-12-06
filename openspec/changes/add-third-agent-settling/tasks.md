## 1. Before the build

- [x] 1.1 Fred's yes to Departures 1 to 21 is recorded in `design.md` before code that depends on them. Questions 1 to 3 are answered (P259, design "Answers").
- [x] 1.2 `src/science/rule.ts`: import `topTier` and the list of three ids if rows 18 or 30 built it; otherwise write it exactly as row 30's D-4 states, with the list exported, and add the `model_not_eligible` reply (409, "Return the job and ask again.") (D-1).
- [x] 1.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule. Stored and exchanged names stay plain (invariant 11).
- [x] 1.4 If row 18 or 30 is already built, make design D-11's edits to it in this change.

## 2. Schema

- [ ] 2.1 `migrations/0022_third_agent.sql` (the next free number): `units.reading_c`, `lines.third`, `flags.third`, `lines_third_waiting`, `flags_third_waiting` (Migration Plan). Apply to staging before the merge.

## 3. Third reading (D-2, D-4)

- [x] 3.1 The choice and the take in `src/desk/leases.ts`: only for a top-tier current model; pages with valid pair evidence, eligible by owner and recorded model against both readers; oldest waiting first among third readings and flag checks; after English, before first reads; the take pins pages, A and B events, comparison, texts objects and hashes.
- [x] 3.2 `currentJob` serves a `third_reading` lease as a reading lease; `return` refuses `boundary` for it; returned documents are not offered again.
- [x] 3.3 The send: its own guarded batch (not `readingStatements`): reading checks, both earlier texts verified against the pins, `compare(A, C)`, `compare(B, C)` and the two alignments of D-2, the reading event with the guard, `reading_c`, `third_compared`, lines, the page's settlement paying A, B and C, the lease's end last; `same_owner` and `model_not_eligible` refusals; an identical retry gets the first receipt.
- [x] 3.4 `decideLine` (every caller) refuses a line with `third IS NULL`; "Neither" copies `third` to the new line; `eligible` bars the third reader's owner. Update `scripts/staging-run.ts` and `test/desk-fixtures.ts` to settle through a third reading or to set up lines that reached people.
- [x] 3.5 `settledPage` and `src/desk/pool.ts` take each decided line's one final choice from `third_compared`'s `settled` or a person's decision; a third-settled line contributes its `third_compared` id to `revision`; the evidence gains the third raw reading and each choice's `by` or `reader`. A case in `scripts/pool-test.ts`.

## 4. Flag check (D-3) and what people see (D-5)

- [x] 4.1 The flag check choice, take (pinning round, source, arbitration event and flag ids), packet and send in `src/desk/leases.ts` and `src/desk/translation.ts`: one answer per pinned flag, the guards, the `work`/`flag_check` event and ledger row; `englishDocument`, `DecisionEvidence` and publication's English audit accept a `flag_check` event as a flag's decision; `accept.ts` gains the `flag_check` rate, 3 a flag (P259), and its acceptance ("now" on a passing `work`/`flag_check`).
- [x] 4.2 `decideFlag` refuses a flag with `third IS NULL`; `flagEligible` bars the flag checker's owner; the flag queue, its count and its states use flags with `third` set.
- [x] 4.3 Review: `nextLine`, `ownLines`, `publicLine`, the scan routes, the document progress and counts use lines with `third` set; Departures 1 to 6 and 8 words. The line card and the flag card show no third answer (P259 "364.2a").
- [x] 4.4 Totals: `lines_waiting`, `lines_waiting:<collection>`, `flags_waiting`, `flags_oldest_wait` redefined; `lines_third_check` and `lines_third_check:<collection>` added; `collection_totals` gains `lines_waiting` for Home and Work (Departure 7). Re-measure `docs/settle-queue-cost.md`'s rows read for the offer at 1,000 and 10,000 open lines with half of them waiting for a third check; add a partial index only if the plan needs one.
- [x] 4.5 Home (Departures 7, 9, 13, 16), Work's "You hold" count, Benchmark (10, 21), Rankings `flag_check` kind (15), Dashboard words (14), Docs, About and Roadmap (17 to 20).

## 5. Recommendation and instructions (D-6, D-7)

- [x] 5.1 `src/benchmark/recommend.ts` with `recommend(provider, kind)`; a test that today's data gives D-6's table.
- [x] 5.2 Agent setup section "Which model to run" and the Work line (Departures 11, 12); `secondReadWords` uses `recommend` with its words unchanged.
- [x] 5.3 `agents.txt`: sections 5, 6, 7, 10 and the two new sections; `Version:` the next number.

## 6. Publication

- [x] 6.1 `src/desk/publication.ts`: a document with any third reading gets `<n>.raw-3.md` with sections for the checked pages only, and those pages a third entry in `raw`; a third-settled choice carries `reader`; a flag decided by a check carries `reader` and its answer, and a person's flag decision after `cannot_tell` carries `check`. Readers are keyed by agent and model, not agent alone, so Git shows the model each reading and check ran (design Risks); a test with one agent working under two models in one document.
- [x] 6.2 Read the archives' verifier; if it refuses 6.1's files or fields, write the archive patch (as row 14 shipped its patches) for the integrator to apply to `archive-staging` before this build is merged, and to `archive` before production.

## 7. Checks and staging

- [x] 7.1 Tests: a third reading that agrees with A, with B, with neither, with both, at different places (the regression of D-2), and `[illegible]`; a mixed page (third-settled and person-settled lines, a "Neither") through settlement, English preparation, publication and the seed export; a check-decided flag through English preparation and publication; a page whose script is null; stale forms refused by both decision guards; owner, model and tier guards at offer and send, including a model changed during the lease; the oldest-first order; a person never offered a line waiting for a third check nor one their agent third-read; a direct post refused for a line the person's agent third-read and for a flag the person's agent answered `cannot_tell`; a flag check with each answer and a missing reason; `cannot_tell` reaching a person; totals as gaps on failure; the recommendation table.
- [ ] 7.2 On staging after the slice run: third readings and flag checks done, share of open lines and flags reaching a person, agreement by model, waits, and the D1 reads, writes and R2 operations of a multi-page third send and a multi-flag check, and the rows read by a no-work top-tier ask against a backlog; recorded in `docs/third-agent-cost.md` against D-8's estimates.
- [x] 7.3 `npm run typecheck`, `npm test`, `openspec validate add-third-agent-settling --strict`; Lighthouse on Agent setup and Review against the budget. (Local, Lighthouse 13.7.0 mobile, two runs: performance 100 on Agent setup, Review and Work.)

## 8. Words

- [x] 8.1 `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `src/benchmark/recommend.ts`, the migration and `docs/third-agent-cost.md`), README, one row in `docs/decisions.md`.
