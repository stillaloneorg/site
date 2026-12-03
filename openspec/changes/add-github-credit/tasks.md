TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/accounts/spec.md` has one test with its exact title in `test/github-credit.test.ts`; each scenario in `specs/git-publication/spec.md` has one in row 13's `test/git-publication.test.ts`. GitHub is a fake `fetch` built like the sign-in tests' (`test/helpers/sign-in.ts`); invented ids, logins and handles only.

Writer: the executor the integrator names at build time (P118: Sol or Sonnet; this design scopes every piece). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `a763e22`, row 13's approved design (merged into this branch), row 22's Dashboard, the account mockup, GitHub Docs (G1 to G4), decisions through P126
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md`, the `accounts` and `git-publication` deltas
- [x] 1.3 `openspec validate add-github-credit --strict` green
- [x] 1.4 Reviews of the draft (Astra high, Gemini Neon high, Grok, each read-only), each finding accepted or refused with a reason, one fix round
- [x] 1.4a Their verdicts differed (Grok: not ready), so Fable reviewed the final text (P126); its findings applied in one commit
- [ ] 1.5 Pull request `feat/add-github-credit--proposal` → `feat/add-github-credit`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred answers Questions 1 to 3; the answers are recorded under "Answers" in `design.md`
- [ ] 2.2 Proposal merged into `feat/add-github-credit`; `main` merged in. Implementation starts after this

## 3. The switch (does not wait for row 13)

- [ ] 3.1 Migration `migrations/<next free number>_github_credit.sql`: `ALTER TABLE people ADD COLUMN github_credit TEXT;`
- [ ] 3.2 Tests first: the nine `accounts` scenarios; untitled tests for `creditAddress` and `CREDIT_ADDRESS` (a valid login, legacy `a--b` and `a-`, managed `a_b`, one of 40 characters, a login with a space or `<`, id 0, a stored value with a line break or `>`), `on` values other than 0 and 1 (400), and a sign-in callback that never reaches the credit branch
- [ ] 3.3 `src/accounts/github.ts`: `identity()` also returns `login`; `CREDIT_ADDRESS` and `creditAddress(id, login)`; the sign-in tests stay green
- [ ] 3.4 `src/accounts/session.ts`: the session lookup reads `github_id`, `github_credit` and `project`
- [ ] 3.4a `src/desk/people.ts`: `deleteAccount` clears `github_credit` with `github_id`
- [ ] 3.5 `src/accounts/routes.tsx`: `POST /account/github-credit` (D-2) and the callback's credit branch (D-3)
- [ ] 3.6 `src/dashboard/page.tsx`: the "GitHub credit" section (D-1), with the fork line per Question 4; row 22's Dashboard tests stay green
- [ ] 3.7 `src/accounts/terms.tsx`: the sentence and the deletion line (D-9); `TERMS_VERSION` per Question 2; the sign-in tests that name the version follow it
- [ ] 3.8 `npm run typecheck`, `npm test` (through the lock wrapper), Dashboard Lighthouse on staging within the budget

## 4. The commit step (after row 13's build is on `main`)

- [ ] 4.1 Tests first: the three `git-publication` scenarios
- [ ] 4.2 `src/desk/publication.ts`: the trailer rule of D-6 with `CREDIT_ADDRESS`, reading `github_credit` in the read that gives the handle (A-1)

## 5. Staging and close

- [ ] 5.1 **Fred:** apply the migration to staging
- [ ] 5.2 **Fred:** on staging, signed in with GitHub, turn credit on and note whether GitHub showed a page (G3); merge one document pull request of `archive-staging`; check with `.patch` on the commit that reached `main` that the trailer carries his no-reply address; the merge method used is noted in `docs/decisions.md`. This proves the trailer only: Fred is a member of the organisation (G1)
- [ ] 5.2a After the archive is public: one GitHub account outside the organisation turns credit on, forks the archive, and its profile shows the commit within a day
- [ ] 5.3 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State") and `docs/decisions.md`
- [ ] 5.4 Pull request `feat/add-github-credit` → `main` with the check results. Both halves (switch and commit step) are live in production, and 5.2 passed, before public work opens (P124)
