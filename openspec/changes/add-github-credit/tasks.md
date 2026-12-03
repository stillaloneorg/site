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

- [x] 2.1 Fred answered Questions 1 to 4 (P134 to P136: 1 (a), 2 (a), 3 (b), 4 (a)); recorded under "Answers" in `design.md`, and the design, specs and tasks rewritten to the answers
- [x] 2.1a Fred chose the words for each place in P139 and P140 from the versions shown to him; they are in `design.md` "Copy", and tasks 3.6, 3.6a and 3.7 ship only those words
- [ ] 2.2 Proposal merged into `feat/add-github-credit`; `main` merged in. Implementation starts after this

## 3. The switch (does not wait for row 13)

- [ ] 3.1 Migration `migrations/<next free number>_github_credit.sql`: `ALTER TABLE people ADD COLUMN github_credit TEXT;` and `ALTER TABLE pending_sign_ups ADD COLUMN github_credit TEXT;`
- [ ] 3.2 Tests first: the eighteen `accounts` scenarios (nine for the switch, five for the sign-up box, four for the places); untitled tests for `creditAddress` and `CREDIT_ADDRESS` (a valid login, legacy `a--b` and `a-`, managed `a_b`, one of 40 characters, a login with a space or `<`, id 0, a stored value with a line break or `>`), `on` values other than 0 and 1 (400), a sign-in callback that never reaches the credit branch, and a GitHub sign-up whose login fails `CREDIT_ADDRESS` (or a pending row with null `github_credit`) showing no box and storing null for a posted `github_credit=on`
- [ ] 3.3 `src/accounts/github.ts`: `identity()` also returns `login`; `matchGitHub` returns `credit` when it starts a new sign-up; `CREDIT_ADDRESS` and `creditAddress(id, login)`; the sign-in tests stay green
- [ ] 3.4 `src/accounts/session.ts`: the session lookup reads `github_id`, `github_credit` and `project`
- [ ] 3.4a `src/desk/people.ts`: `deleteAccount` clears `github_credit` with `github_id`
- [ ] 3.5 `src/accounts/routes.tsx`: `POST /account/github-credit` (D-2) and the callback's credit branch (D-3)
- [ ] 3.5a `src/accounts/routes.tsx`: the sign-up box (D-11): `finishSignIn` stores the address in `pending_sign_ups`, `signupPage` shows the unticked box for a new GitHub sign-up only, `pendingSignup` and `Pending` read `github_credit`, `signupPage` takes the submitted tick, `POST /sign-up` puts the address in the INSERT only when ticked; the sign-up tests stay green
- [ ] 3.6 `src/dashboard/page.tsx`: the "GitHub credit" section (D-1) with the fork line (answer 4 (a)), in the words Fred chose (2.1a); row 22's Dashboard tests stay green
- [ ] 3.6a `src/pages/docs.tsx`: the "Credit on GitHub" section and its contents entry; `src/agents/routes.tsx`: the paragraph at the end of "Three steps" (D-12); their tests stay green
- [ ] 3.7 `src/accounts/terms.tsx`: the sentence and the deletion line (D-9); `TERMS_VERSION` `"2"`; `src/pages/terms.tsx`: the Privacy deletion sentence; the sign-in and static-page tests that name the version or the text follow it
- [ ] 3.8 `npm run typecheck`, `npm test` (through the lock wrapper), Dashboard Lighthouse on staging within the budget

## 4. The commit step (after row 13's build is on `main`)

- [ ] 4.1 Tests first: the three `git-publication` scenarios
- [ ] 4.2 `src/desk/publication.ts`: the trailer rule of D-6 with `CREDIT_ADDRESS`, reading `github_credit` in the read that gives the handle (A-1)

## 5. Staging and close

- [ ] 5.1 **Fred:** apply the migration to staging
- [ ] 5.2 **Fred:** on staging, signed in with GitHub, turn credit on and note whether GitHub showed a page (G3); merge one document pull request of `archive-staging`; check with `.patch` on the commit that reached `main` that the trailer carries his no-reply address; the merge method used is noted in `docs/decisions.md`. This proves the trailer only: Fred is a member of the organisation (G1)
- [ ] 5.2a After the archive is public: one GitHub account outside the organisation signs up with the box ticked, gets one credited commit before it forks, then forks the archive; note whether its profile shows that earlier commit and the later ones within a day
- [ ] 5.3 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State") and `docs/decisions.md`
- [ ] 5.4 Pull request `feat/add-github-credit` → `main` with the check results. Both halves (switch and commit step) are live in production, and 5.2 passed, before public work opens (P124)
