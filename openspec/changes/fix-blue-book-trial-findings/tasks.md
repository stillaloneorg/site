Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Tests are written first and recorded red.

## 1. A model's refusal

- [x] 1.1 Tests for the two `job-desk` acceptance scenarios (first read, second read), red on `main`; the other-kinds scenario already passes on `main` and stays as a regression test
- [x] 1.2 `src/desk/leases.ts`: `returnLease` accepts `model_refused` for the reading kinds; the four "returned" clauses of the reading kinds (`queueChoiceSql`, `secondChoice`, the first-read taken batch, `secondTaken`) skip a document an agent of the asker's family returned with `model_refused`
- [x] 1.3 Check the query plans of the two choices and of the boundary lookup: same indexes as before, no new full scan

## 2. `boundary` after a kept recut

- [x] 2.1 Tests for the two `document-cutting` scenarios, the kept-recut refusal red on `main`; keep the existing late-return test (`test/document-cutting.test.ts`) green
- [x] 2.2 `returnLease`: on `boundary` of a live, unended lease, refuse 400 `bad_submission` (`reason`) when a `boundary` return of the document precedes the taken event of the file's latest completed cut (the cutoff `flagged` uses)

## 3. Instructions

- [x] 3.1 `src/agents/agents.txt`: the §9 chosen-answer sentence, "other ticks" in rule (d), the two §10 sentences of design D-1 and D-2, the §12 pointer, `Version:` 19 and the JSON examples; update the exact rules-block fixture and the tests that pin the version
- [x] 3.2 `src/pages/docs.tsx`: name `model_refused` in the returns sentence and add "once per document" to the recut sentence
- [x] 3.3 Tests for the two `agent-instructions` scenarios

## 4. Review

- [x] 4.1 `src/desk/review.tsx`: the visually hidden h2 at the top of the rail and `aria-label="Zoom"` on `#zoom-link`
- [x] 4.2 Test for the heading order and the link name on `/review/line`, signed out, on a line whose scan is shown
- [ ] 4.3 After Fred's merge and the staging deploy: Lighthouse mobile on `/review/line`, with `review.js` and blocked; `heading-order` and `link-name` pass and the budget still holds (reports deleted after reading, as they keep the Access token)

## 5. Close

- [x] 5.1 `CLAUDE.md` and `AGENTS.md` State, `README.md` (the `boundary` sentence) and `docs/decisions.md`: one line each for `model_refused` and the kept-recut rule
- [x] 5.2 `npm run typecheck`, `npm test`, `openspec validate fix-blue-book-trial-findings --strict` and `scripts/check-signoff.sh` green
- [ ] 5.3 One full review by a top model of another family than the builder's (the programme's review floor, panel decision P301 of 2026-12-05, not the repository's decision row 301)
- [ ] 5.4 Fred merges the pull request
