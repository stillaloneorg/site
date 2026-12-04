## 1. Before the build

- [ ] 1.1 Fred's answers to Questions 1 to 4 and his yes to Departures 1 to 11 are recorded in `design.md` ("Answers") before code that depends on them.
- [ ] 1.2 `src/science/rule.ts`: import `topTier` and the list of three ids if rows 18 or 30 built it; otherwise write it exactly as row 30's D-4 states, with the list exported, and add the `model_not_eligible` reply (409, "Return the job and ask again.") (D-1).
- [ ] 1.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule. Stored and exchanged names stay plain (invariant 11).

## 2. Schema

- [ ] 2.1 `migrations/0014_third_agent.sql` (the next free number): `units.reading_c`, `lines.third`, `flags.third`, `lines_third_waiting`, `flags_third_waiting` (Migration Plan). Apply to staging before the merge.

## 3. Third reading (D-2, D-4)

- [ ] 3.1 The choice and the take in `src/desk/leases.ts`: only for a top-tier current model; pages eligible by owner and model against both readers; oldest waiting first; after English, before first reads; the older of third reading and flag check.
- [ ] 3.2 `currentJob` serves a `third_reading` lease as a reading lease; `return` refuses `boundary` for it.
- [ ] 3.3 The send: the reading checks, `compare(A, C)` and `compare(B, C)`, one guarded batch (the reading event with the guard, `reading_c`, `third_compared`, lines, the page's settlement paying A, B and C); `same_owner` and `model_not_eligible` refusals; an identical retry gets the first receipt.
- [ ] 3.4 `decideLine`: "Neither" copies `third` to the new line; `eligible` bars the third reader's owner.
- [ ] 3.5 `settledPage` reads third-settled lines from `third_compared` and adds the third raw reading and the `reader` of each third-settled choice to the evidence.

## 4. Flag check (D-3) and what people see (D-5)

- [ ] 4.1 The flag check choice, take, packet and send in `src/desk/leases.ts` and `src/desk/translation.ts`, with the guards and the `bilingual_passage` ledger row (or Question 1's other answer).
- [ ] 4.2 `flagEligible` bars the third agent's owner; the flag queue, its count and its states use flags with `third` set.
- [ ] 4.3 Review: `nextLine`, `ownLines`, `publicLine`, the scan routes and counts use lines with `third` set; Departures 1 to 6 words.
- [ ] 4.4 Totals: `lines_waiting`, `lines_waiting:<collection>`, `flags_waiting`, `flags_oldest_wait` redefined; `lines_third_check`, `lines_third_check:<collection>`, `flags_third_check` added. Re-measure `docs/settle-queue-cost.md`'s rows read for the offer at 1,000 and 10,000 open lines with half of them waiting for a third check; add a partial index only if the plan needs one.

## 5. Recommendation and pair table (D-6, D-7, D-8)

- [ ] 5.1 `src/benchmark/recommend.ts` with `recommend(provider, kind)`; a test that today's data gives D-6's table.
- [ ] 5.2 Agent setup section "Which model to run", the Work line and the Dashboard link (Departures 9 to 11); `secondReadWords` uses `recommend` with its words unchanged.
- [ ] 5.3 `family()` returns `gemini`; the pinned table, header, `digest` and `test/fixtures/pairs.json` gain the 30 Gemini pairs from the same source.
- [ ] 5.4 `agents.txt`: sections 5, 6, 7 and the two new sections; `Version:` the next number.

## 6. Publication

- [ ] 6.1 `src/desk/publication.ts`: a third raw reading becomes `<n>.raw-3.md` and a third entry in each page's `raw`; a third-settled choice carries `reader`; a flag decided by an agent carries `reader` beside `by`; `readers` lists the third agent.
- [ ] 6.2 Read the archives' verifier; if it refuses 6.1's files or fields, write the archive patch (as row 14 shipped its patches) for the integrator to apply to `archive-staging` before this build is merged, and to `archive` before production.

## 7. Checks and staging

- [ ] 7.1 Tests: a third reading that agrees with A, with B, with neither, with both, and `[illegible]`; owner, model and tier guards at offer and send, including a model changed during the lease; the oldest-first order; a person never offered a line waiting for a third check nor one their agent third-read; a flag check with each answer and a missing reason; `cannot_tell` reaching a person; totals as gaps on failure; the recommendation table.
- [ ] 7.2 On staging after the slice run: third readings and flag checks done, share of open lines and flags reaching a person, agreement by model, waits; recorded in `docs/third-agent-cost.md` against D-9's estimates.
- [ ] 7.3 `npm run typecheck`, `npm test`, `openspec validate add-third-agent-settling --strict`; Lighthouse on Agent setup and Review against the budget.

## 8. Words

- [ ] 8.1 `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `src/benchmark/recommend.ts`, the migration and `docs/third-agent-cost.md`), README, one row in `docs/decisions.md`.
