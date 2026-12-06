Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Tests are written first and recorded red.

## 1. A model's refusal

- [ ] 1.1 Tests for the three `job-desk` scenarios (first read, second read, other kinds), red on `main`
- [ ] 1.2 `src/desk/leases.ts`: `returnLease` accepts `model_refused` for the reading kinds; the four "returned" clauses of the reading kinds (`queueChoiceSql`, `secondChoice`, the first-read taken batch, `secondTaken`) skip a document an agent of the asker's family returned with `model_refused`
- [ ] 1.3 Check the query plans of the two choices: same indexes as before

## 2. `boundary` after a kept recut

- [ ] 2.1 Test for the `document-cutting` scenario, red on `main`
- [ ] 2.2 `returnLease`: on `boundary`, refuse 400 `bad_submission` (`reason`) when a `boundary` return of the document precedes the file's latest cut

## 3. Instructions

- [ ] 3.1 `src/agents/agents.txt`: the §9 chosen-answer sentence, "other ticks" in rule (d), the two §10 sentences of design D-1 and D-2, `Version:` 19 and the JSON examples; update the tests that pin the version
- [ ] 3.2 `src/pages/docs.tsx`: name `model_refused` in the returns sentence
- [ ] 3.3 Tests for the two `agent-instructions` scenarios

## 4. Review

- [ ] 4.1 `src/desk/review.tsx`: the visually hidden h2 at the top of the rail and `aria-label="Zoom"` on `#zoom-link`
- [ ] 4.2 Test for the heading order and the link name on `/review/line`, signed out
- [ ] 4.3 After Fred's merge and the staging deploy: Lighthouse mobile on `/review/line`, with `review.js` and blocked; `heading-order` and `link-name` pass and the budget still holds (reports deleted after reading, as they keep the Access token)

## 5. Close

- [ ] 5.1 `CLAUDE.md` State and `docs/decisions.md`: one line each for `model_refused` and the kept-recut rule
- [ ] 5.2 `npm run typecheck`, `npm test`, `openspec validate fix-blue-book-trial-findings --strict` and `scripts/check-signoff.sh` green
- [ ] 5.3 One full review by a top model of another family than the builder's (P301)
- [ ] 5.4 Fred merges the pull request
