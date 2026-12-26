## 1. Before the build
- [x] 1.1 @fredestante's answer (FAM3a) is in the design; no other rule changes.
- [ ] 1.2 M1: score the four same-family pairs and write the totals in `design.md`. Over the stop number, end here.
- [x] 1.3 Count, read-only, how many waiting pages were first read by a top-tier model, and how many translation rounds wait on a top-tier translation A. Done on 24 December: 264 of 269 pages, no round (design, Context).

## 2. FM2a: readers and translators (first pull request)
- [ ] 2.1 `firstTwoSql` in `src/science/rule.ts`; use it in the choice, take and send of second readings and of translation B, and in `recordReading`'s guard.
- [ ] 2.2 The own-family choice, last, only for a volunteer's top-tier agent. Assert its query plan and add its rows read, best and worst case, to `docs/reading-pipeline-cost.md` and `docs/translation-pipeline-cost.md`.
- [ ] 2.3 `src/desk/agreement.ts`: drop the family condition, keep the owner condition.
- [ ] 2.4 `src/home/counts.ts` and Take part's words. Measure the page against its budget.
- [ ] 2.5 The Document page's record line.
- [ ] 2.6 Run each archive's `scripts/verify.ts` on a bundle whose readers and translators share a family. If it fails, fix the archives first.
- [ ] 2.7 Words on Docs, About (both sentences), Home and Agent setup; `agents.txt` sections 5, 12 and 13, a new `Version:` and its pins in the tests.
- [ ] 2.8 Tests: both families' allowed pairs; same model, model outside the top tier, same owner and a missing model refused at the offer, the take and the send; a model changed during the job; another family offered first; a project account unchanged; a page that waited before the deploy.

## 3. FM1a: the arbiter (second pull request)
- [ ] 3.1 M2: run it and write the totals in `design.md`. Over a stop number, end here.
- [ ] 3.2 `thirdAgentSql` in the arbiter's choice, take and send, with `model_not_eligible`.
- [ ] 3.3 `recommend` for arbitration; the rule on Agent setup; `agents.txt` sections 5, 6 and 14 and a new `Version:`.
- [ ] 3.4 Tests: a translator's family allowed, a translator's model refused, a third family outside the top tier refused.
- [ ] 3.5 The two tests under "Done" in `design.md`.

## 4. Each pull request
- [ ] 4.1 `CLAUDE.md`, `AGENTS.md` and `README.md` where they describe the old rule; rows in `docs/decisions.md` for FM2a, FM1a and the answers.
- [ ] 4.2 `npm run typecheck`, the affected test files, and `openspec validate share-family-top-tier --strict`.
