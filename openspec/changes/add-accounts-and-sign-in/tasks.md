TDD: the executor writes the tests first, and the green suite ends each phase. There is one Vitest test per `#### Scenario:`, named after it, with three exceptions, recorded by hand in section 7: "A link reaches each test inbox", "The three slice accounts exist on staging" and "Costs are recorded". Tests use minimal invented data, `app.request(req, undefined, env)` with a fake `EMAIL` and fake GitHub responses (`design.md` D-13), and run in isolation in seconds. The architect runs the existing suite once, at the end. There is no end-to-end browser test.

Writer: Astra high through `codex-run` (decision P7). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

Before section 3, check assumptions A1 to A8 in `design.md` against the accumulator, which must have rows 02 and 03 merged. Record any difference on the task where it bites.

## 1. Proposal

- [x] 1.1 Read the repository (staging binds `EMAIL`, `DB`, `SCANS`; production has no `EMAIL`; no row 04 block in `src/index.tsx`), the approved designs of rows 02 and 03, the planning files and decisions P9, P18, P19, P21, P22, P25 and P27. Recorded in `design.md` → Context and Assumptions
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-16, Open Questions 1 to 9 with defaults) and the deltas for `sign-in` and `accounts`
- [x] 1.3 `openspec validate add-accounts-and-sign-in --strict` green (2026-12-01)
- [x] 1.4 One cross-review by Astra high (Codex account C), in two passes because the first sandbox could not read the planning files. The verdict, before the edits, was "rejected". Of 25 findings, 17 were accepted, 5 accepted in part, 2 rejected and 1 withdrawn. The matrix is in `review-20261201-astra.md`; validation was green again after the edits. Grok was skipped (no quota until 2026-12-03)
- [ ] 1.5 Pull request `feat/add-accounts-and-sign-in--proposal` → `feat/add-accounts-and-sign-in`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approved the proposal and answered Open Questions 1 to 9. Answers are recorded in `design.md` and not re-argued
- [ ] 2.2 Proposal merged into the accumulator, and `main` merged in with rows 02 and 03 built. Implementation starts after this

## 3. Schema, email link, sign-up and Terms

- **Scenarios:**
  - `sign-in` "Email link" (four) and "Email sign-in can be switched off";
  - `accounts` "Handle" (four) and "Terms at sign-up" (four).
- **Files:**
  - `migrations/<next>_accounts_and_sign_in.sql`;
  - `src/accounts/routes.tsx`, `src/accounts/handle.ts`, `src/accounts/terms.tsx`, `src/accounts/session.ts`;
  - `test/sign-in.test.ts`, `test/accounts.test.ts`, `test/helpers/sign-in.ts` (`fakeMail`).
- **`src/index.tsx`:** the new block `// row 04: accounts and sign-in` … `// end row 04`, placed directly after the `X-Robots-Tag` middleware (`proposal.md` → Impact). This is the only edit outside `src/accounts/`, `migrations/`, `test/` and `docs/`.

- [ ] 3.1 Write the tests for these 13 scenarios and see them fail. Record the command and the summary on this line
- [ ] 3.2 Write the migration (D-12): the three `people` columns, the two partial unique indexes, `handles`, `sessions`, `sign_in_links` and `pending_sign_ups`
- [ ] 3.3 Build the email link (D-2, D-3), with GET only checking the token, the link cookie, Continue using the token, the resend wait and the switch on `c.env.EMAIL`. Then build sign-up through the pending row (D-5), with the Terms version carried in the form, the handle rules and reserved list (D-6), the Terms file (D-8) and the E10 `joined` write through row 03's write function in one batch. Use the D-1 copy and announce error notices as D-1 says. Apply Hono's `csrf()` to the sub-app (D-1)
- [ ] 3.4 Green; time [measured]

## 4. Sessions, guard, return and header

- **Scenarios:** `sign-in` "Sessions and signing out" (five), "Signed-out card and return to the starting page" (two) and "Header shows the session on every page" (one).
- **Files:** `src/accounts/session.ts`, `src/accounts/routes.tsx`, `test/sign-in.test.ts`, `test/helpers/sign-in.ts` (`signedInPerson`). Outside this change's files: three statements in row 03's deletion batch in `src/desk/people.ts` (D-12).

- [ ] 4.1 Write the tests for these eight scenarios and see them fail. The header test renders a shell page signed in, finds "@marta_r" and `Cache-Control: private, no-store`, and counts D1 calls on a wrapped binding: one with the cookie, none without. Record the command and the summary on this line
- [ ] 4.2 Session cookie and row (D-9): device label, the 30-day lifetime, the hourly `last_seen` update in `waitUntil` with the cookie re-sent, `POST /sign-out`, and `GET`/`POST /sign-out-everywhere`
- [ ] 4.3 Session middleware and `requirePerson` (D-11): one query when the cookie is present, none without it; the shared card; the `next` rule and the same-origin `Referer` fallback (path and query); the `requirePerson({ next })` option; `private, no-store` for signed-in responses; `c.var.person` passed to the shell, except on `/_gallery`; `deleted_at IS NULL` in the session read; the three deletion statements (D-12)
- [ ] 4.4 Green; time [measured]

## 5. GitHub sign-in

- **Scenarios:** `sign-in` "GitHub sign-in" (five).
- **Files:** `src/accounts/github.ts`, `src/accounts/routes.tsx`, `test/sign-in.test.ts`, `test/helpers/sign-in.ts` (`fakeGitHub`, with GitHub's documented response shapes for the token, `/user` and `/user/emails`).

- [ ] 5.1 Write the tests for these five scenarios and see them fail. In the first one, also check that the authorize redirect carries `scope=user:email` and a `state` equal to the cookie's. Record the command and the summary on this line
- [ ] 5.2 Build `GET /auth/github` and the callback (D-4): the `state` check first, the code exchange, the matching order, setting `github_id` on an email match only where it is NULL, sign-up with no email when GitHub has no verified one, the `linked_elsewhere`, `cancelled` and `failed` notices, and no stored token
- [ ] 5.3 Green; time [measured]

## 6. Whole suite and local checks

- [ ] 6.1 Run the whole suite once, plus `npm run typecheck`; times [measured]
- [ ] 6.2 Search the repository for secrets and tokens and find none: the client secret, any `gho_` or `ghu_` value, any 40-character hex string outside `package-lock.json`. Record the command on this line
- [ ] 6.3 Sign-in pages carry `Cache-Control: no-store`, and the link routes carry `Referrer-Policy: no-referrer`. Check with `curl -sI` against `npm run dev` and record the output
- [ ] 6.4 Each new page adds 0 bytes of script: its rendered `<script>` elements, contents included, equal the shell's one. Run Lighthouse mobile locally on `/sign-in` and on the signed-out card at `/sign-out-everywhere` (the sign-up page needs a pending-row cookie that Lighthouse cannot hold, and uses the same shell and field): performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1. Record the command and the three values per page for the pull request (D-14)

## 7. Staging run

**Needs:**
- the integrator's go for the staging deploy;
- Fred's answers to Open Questions 8 (inboxes) and 6 (company name, needed for production only);
- a browser that passes Cloudflare Access on staging, which is Fred's or one integrator-approved Chrome tab.

Checks by `curl` send the Access service token (P27) and never print it.

- [ ] 7.1 `npx wrangler d1 migrations apply DB --env staging --remote` runs; output on this line
- [ ] 7.2 `npx wrangler secret list --env staging` shows `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. If either is missing, it is a `block --needs-owner` with these two commands for Fred, one per block:
  - `printf %s Ov23lixKywopNrcUmmvo | npx wrangler secret put GITHUB_CLIENT_ID --env staging`
  - `cred get stillalone/github-oauth/staging/site | npx wrangler secret put GITHUB_CLIENT_SECRET --env staging`
- [ ] 7.3 Deploy to staging. The three slice accounts sign up through the normal pages, and they are the only people this run creates (D-15). First the project's account by email, as `stillalone`, then Fred with GitHub, then the test account by email. Each writes exactly one E10 `joined` event with `terms_version` in `detail`, checked with `wrangler d1 execute DB --env staging --remote`
- [ ] 7.4 Delivery test (D-15): one link to each named inbox. Write `docs/sign-in-delivery.md` with inbox or spam and seconds per provider, and the pass or fail against the rule Fred chose
- [ ] 7.5 Run the documented project-mark command (handle and address; one changed row). One query shows the three named people, three E10 `joined` events and exactly one `project = 1`. Fred signs in on two devices, and "Sign out everywhere" ends both. A protected page shows the card to a signed-out visitor and returns there after sign-in
- [ ] 7.6 Costs (D-15): emails sent [measured], D1 rows written per email sign-up, email sign-in and GitHub sign-in [measured, local run], projected monthly emails against 3,000 [estimated, assumptions stated], in `docs/sign-in-delivery.md`
- [ ] 7.7 Lighthouse mobile on staging `/sign-in` with the Access headers, if the service token is attached by then. Otherwise record it as owed (P27)

## 8. Knowledge layer

- [ ] 8.1 Update `README.md`: sign-in routes, the two Worker secrets and how to set them, the project-mark command and the delivery result
- [ ] 8.2 Update `CLAUDE.md` and `AGENTS.md`, keeping them identical:
  - "Where things live": `src/accounts/`, the migration, the test helpers and `docs/sign-in-delivery.md`.
  - Invariant 6: "Keys, pairing links and sign-in links never appear in a page, a log or a session recording; Workers Logs, if turned on, exclude `/sign-in/link`".
- [ ] 8.3 Update `docs/decisions.md`: D-2 (scanner-safe link), D-3 (the binding is the switch), D-4 (OAuth app, not the GitHub App), D-6 (`handles` table) and D-16, plus the answered Open Questions. Also the launch conditions: the company name in the Terms, the lawyer's wording, and the production `EMAIL` binding only if the delivery test passed

## 9. Close

- [ ] 9.1 Run the whole suite once (by the architect), `npm run typecheck` and `openspec validate add-accounts-and-sign-in --strict`; times [measured]
- [ ] 9.2 Renumber the migration if row 05 or another row took the same number (A7). Merge `main` into the accumulator. Affected suite green
- [ ] 9.3 Internal pull requests merged into the accumulator. Run `openspec archive add-accounts-and-sign-in` on it. Final pull request `feat/add-accounts-and-sign-in` → `main` with the Lighthouse values; Fred merges
