TDD: the executor writes the tests first, and the green suite ends each phase. Each automated scenario has one Vitest test named after it. There is also a shared Field rendering test. Section 7 records three manual scenarios: "A link reaches each test inbox", "The three slice accounts exist on staging" and "Costs are recorded". Tests use minimal invented data, `app.request(req, undefined, env)` with a fake `EMAIL` and fake GitHub responses (`design.md` D-13), and run in isolation in seconds. The architect runs the existing suite once, at the end. There is no end-to-end browser test.

Writer: Astra high through `codex-run` (decision P7). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

Before section 3, check assumptions A1 to A8 in `design.md` against the accumulator, which must have rows 02 and 03 merged. Record any difference on the task where it bites.

## 1. Proposal

- [x] 1.1 Read the repository (staging binds `EMAIL`, `DB`, `SCANS`; production has no `EMAIL`; no row 04 block in `src/index.tsx`), the approved designs of rows 02 and 03, the planning files and decisions P9, P18, P19, P21, P22, P25 and P27. Recorded in `design.md` → Context and Assumptions
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-16, Open Questions 1 to 9) and the deltas for `sign-in` and `accounts`
- [x] 1.3 `openspec validate add-accounts-and-sign-in --strict` green (2026-12-01)
- [x] 1.4 One cross-review by Astra high (Codex account C), in two passes because the first sandbox could not read the planning files. The verdict, before the edits, was "rejected". Of 25 findings, 17 were accepted, 5 accepted in part, 2 rejected and 1 withdrawn. The matrix is in `review-20261201-astra.md`; validation was green again after the edits. Grok was skipped (no quota until 2026-12-03). The final review against merged rows 02 and 03 is in `review-20261201-fable.md`
- [x] 1.5 Pull request `feat/add-accounts-and-sign-in--proposal` → `feat/add-accounts-and-sign-in`; board updated
  - **Done:** PR #7, merged as deb4274.

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approved the proposal and confirmed or revised the defaults for Questions 1–5, 7 and 9. Record the answers in `design.md`. Fred supplies the company name (6) before production and the four inboxes (8) before the delivery test
  - **Done:** P36 (defaults stand; the company name is held for the launch Terms) and P37 (two inboxes, Gmail and Outlook), recorded in `design.md` → Open Questions.
- [x] 2.2 Proposal merged into the accumulator, and `main` merged in with rows 02 and 03 built. Implementation starts after this
  - **Done:** Base 77d6870, "Merge main into feat/add-accounts-and-sign-in".

## 3. Schema, email link, sign-up and Terms

- **Scenarios:**
  - `sign-in` "Email link" (four) and "Email sign-in can be switched off";
  - `accounts` "Handle" (five) and "Terms at sign-up" (four).
- **Files:**
  - `migrations/0003_accounts_and_sign_in.sql` (A7);
  - `src/accounts/routes.tsx`, `src/accounts/handle.ts`, `src/accounts/terms.tsx`, `src/accounts/session.ts`;
  - `test/sign-in.test.ts`, `test/accounts.test.ts`, `test/helpers/sign-in.ts` (`fakeMail`).
- **`src/index.tsx`:** the new block `// row 04: accounts and sign-in` … `// end row 04`, placed directly after the `X-Robots-Tag` middleware (`proposal.md` → Impact). The app declaration stays as built.
- **Row 02 field:** one edit to `Field` in `src/design/components.tsx` and its rendering test in `test/design.test.ts` (D-1).

- [x] 3.1 Write the tests for these 14 scenarios and the shared Field test (email type, handle attributes and visible prefix, default text input and existing label/error associations). Seed pending rows to exercise the email and GitHub id constraint failures through the sign-up POST without a GitHub callback. For success, check the committed session and response cookie directly. Run the tests and see them fail. Record the command and the summary on this line
  - **Done:** Written for all 31 automated scenarios plus the Field test in one run (Astra high), commit de6d6a1. `npx vitest run test/sign-in.test.ts test/accounts.test.ts test/design.test.ts` → 32 failed, 4 passed, 1.33 s [measured]. Terms versions are not mocked: a stored or posted `0` against the current `1` stands in for "1 against 2".
- [x] 3.2 Write the migration (D-12): the three `people` columns, the two partial unique indexes, `handles`, `sessions`, `sign_in_links` and `pending_sign_ups`
  - **Done:** `migrations/0003_accounts_and_sign_in.sql` (a593366); applied locally with `wrangler d1 migrations apply DB --env staging --local`.
- [x] 3.3 Build the email link (D-2, D-3), with GET only checking the token, the link cookie, Continue using the token, the resend wait and the switch on `c.env.EMAIL`. Then build sign-up through the pending row (D-5), with the Terms version carried in the form, the handle rules and reserved list (D-6), the Terms file (D-8) and the caller-prepared E10 `INSERT INTO events … RETURNING id, at` first in row 03's `write(db, kind, key, statements)` batch. Distinguish handle, email and GitHub id conflicts as in D-5. Build session creation here for existing email sign-in, sign-up and Terms acceptance: generate the id, insert its hash, person, device label and timestamps (in the sign-up or acceptance batch where applicable), and set the D-9 cookie after success. Use the D-1 copy and wrap error notices in `<div role="alert">`. Add the optional `Field` props in D-1 for the email and handle fields. Apply the `sameOrigin` guard to every account POST (D-1)
  - **Done:** a593366. Copy for a malformed address (my decision): "Enter a valid email address."
- [x] 3.4 Green; time [measured]
  - **Done:** Sections 3 to 5 were built in one run. Whole suite 66/66 green, 3.8 to 9.0 s [measured].

## 4. Sessions, guard, return and header

- **Scenarios:** `sign-in` "Sessions and signing out" (six, including the session half of account deletion and the link/pending cleanup), "Signed-out card and return to the starting page" (three) and "Header shows the session on every page" (one).
- **Files:** `src/accounts/session.ts`, `src/accounts/routes.tsx`, `test/sign-in.test.ts`, `test/helpers/sign-in.ts` (`signedInPerson`). Outside this change's files: extend the existing update and add three deletes in `deleteAccount` in `src/desk/people.ts` (D-12).

- [x] 4.1 Write the tests for these ten scenarios and see them fail. The header test renders a shell page signed in, finds "@marta_r", the sum for the current UTC ledger month (excluding held and prior-month points), and `Cache-Control: private, no-store`, and counts D1 calls on a wrapped binding: one with a fresh cookie, none without. Record the command and the summary on this line
  - **Done:** With 3.1 (de6d6a1).
- [x] 4.2 Read and expire sessions after 30 days of inactivity (D-9). Await the hourly `last_seen` update before re-sending the cookie. Build `POST /sign-out` and `GET`/`POST /sign-out-everywhere`. The latter POST deletes all sessions and pending rows for the person in one batch. Check the D-1 Origin rule on sign-out
  - **Done:** a593366.
- [x] 4.3 Session middleware and `requirePerson` (D-11): one query when the cookie is present, none without it; the shared card; the credential-free return rule for explicit `next` and same-origin `Referer`, including the rejected paths and queries in D-11; `private, no-store` for signed-in responses; type optional `c.var.person` via Hono’s `ContextVariableMap` in `src/accounts/`; pass `user` with the @-prefixed handle and monthly points to the shell, except on `/_gallery`; `deleted_at IS NULL` in the session read; the three deletion statements (D-12)
  - **Done:** a593366 added the row 04 tables to the export round-trip test's migration reset. The test now restores `handles` from the nightly export.
- [x] 4.4 Green; time [measured]
  - **Done:** See 3.4.

## 5. GitHub sign-in

- **Scenarios:** `sign-in` "GitHub sign-in" (seven, including the GitHub half of account deletion and refusal without a verified email).
- **Files:** `src/accounts/github.ts`, `src/accounts/routes.tsx`, `test/sign-in.test.ts`, `test/helpers/sign-in.ts` (`fakeGitHub`, with GitHub's documented response shapes for the token, `/user` and `/user/emails`).

- [x] 5.1 Write the tests for these seven scenarios and see them fail. Exercise the no-verified-email notice with and without `EMAIL`. In the email-match test, also check that the id is linked before a Terms-only row is issued and absent from that row. Check that the authorize redirect carries `scope=user:email` and a `state` equal to the cookie's. Record the command and the summary on this line
  - **Done:** With 3.1 (de6d6a1).
- [x] 5.2 Build `GET /auth/github` and the callback (D-4): the `state` check first, the code exchange, the matching order, setting `github_id` on an email match only where it is NULL, refusal with the `no_email` notice when an unmatched user has no verified email, the `linked_elsewhere`, `cancelled` and `failed` notices, and no stored access token
  - **Done:** a593366. Fixed in review: `fetch` with `redirect: "error"` is rejected by workerd, so every real callback would have failed.
- [x] 5.3 Green; time [measured]
  - **Done:** See 3.4.

## 6. Whole suite and local checks

- [x] 6.1 Run the whole suite once, plus `npm run typecheck`; times [measured]
  - **Done:** `npm ci && npm run cf-typegen && npm run typecheck && npm test`: 66/66, typecheck clean, 33.5 s wall [measured].
- [x] 6.2 Search the repository for secrets and tokens and find none: the client secret, any `gho_` or `ghu_` value, any 40-character hex string outside `package-lock.json`. Record the command on this line
  - **Done:** `git grep -nE 'gh[ou]_[A-Za-z0-9]' -- . ':!package-lock.json'` and `git grep -nE '\b[0-9a-f]{40}\b' -- . ':!package-lock.json'`: no match. Both client secrets were read from the keychain into a variable and searched with `grep -rqF` over the tree: 0 found.
- [ ] 6.3 Signed-out sign-in pages carry `Cache-Control: no-store`, signed-in pages carry `Cache-Control: private, no-store`, `/sign-in/link` carries `Referrer-Policy: no-referrer`, and `/sign-in/confirm` carries `Referrer-Policy: same-origin`. Check with `curl -sI` against `npm run dev` and record the output
  - **Before this fix:** `curl -sI` against `wrangler dev`: signed out, `/sign-in` and the card at `/sign-out-everywhere` → `no-store`; `/sign-in/link?t=unknown` and `/sign-in/confirm` → 303, `no-store`, `Referrer-Policy: no-referrer`; with a seeded local session, `/sign-in` and `/sign-out-everywhere` → `private, no-store`.
  - After the fix, a local Hono request with a stubbed link row returned 303 with `no-referrer`, then 200 with `same-origin` and the Continue form. The updated headers still need the curl check.
- [x] 6.4 Each new page adds 0 bytes of script: its rendered `<script>` elements, contents included, equal the shell's one. Run Lighthouse mobile locally on `/sign-in` and on the signed-out card at `/sign-out-everywhere` (the sign-up page needs a pending-row cookie that Lighthouse cannot hold, and uses the same shell and field): performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1. Record the command and the three values per page for the pull request (D-14)
  - **Done:** `/sign-in`, `/sign-in?link=used`, `/sign-out-everywhere` and `/_gallery` each carry one `<script>` of 885 bytes, the shell's. `npx -y lighthouse@12.8.2 <url> --only-categories=performance --output=json --chrome-flags="--headless=new"` (mobile) on `wrangler dev`: `/sign-in` 98, LCP 1.2 s, CLS 0; `/sign-out-everywhere` (card) 100, LCP 1.5 s, CLS 0 [measured].

## 7. Staging run

**Needs:**
- the integrator's go for the staging deploy;
- a browser that passes Cloudflare Access on staging, which is Fred's or one integrator-approved Chrome tab.

Checks by `curl` send the Access service token (P27) and never print it.

- [ ] 7.1 `npx wrangler d1 migrations apply DB --env staging --remote` runs; output on this line
- [ ] 7.2 `npx wrangler secret list --env staging` shows `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. If either is missing, it is a `block --needs-owner` with these two commands for Fred, one per block:
  - `printf %s Ov23lixKywopNrcUmmvo | npx wrangler secret put GITHUB_CLIENT_ID --env staging`
  - `cred get stillalone/github-oauth/staging/site | npx wrangler secret put GITHUB_CLIENT_SECRET --env staging`
- [ ] 7.3 Deploy to staging. The three slice accounts sign up through the normal pages, and they are the only people this run creates (D-15). The project's account by email with an ordinary unused handle, then Fred with GitHub, then the test account by email. Each writes exactly one E10 `joined` event with `terms_version` in `detail`, checked with `wrangler d1 execute DB --env staging --remote`. Sign-ups done 2026-12-01 by a browser helper in Fred's Chrome (P53): the project's account, Fred's by GitHub and one test account; the E10 query is not recorded yet
- [x] 7.4 Delivery test (D-15): once Fred supplies the two inboxes, Gmail and Outlook (P37), one link to each. Write `docs/sign-in-delivery.md` with inbox or spam and seconds per provider, and the pass or fail against the rule Fred chose. Done 2026-12-01, 17:06 to 17:15 Brasília, old plain-text mail: Gmail inbox in 7 seconds, SPF, DKIM and DMARC pass; Outlook (Hotmail) spam, arrival time not recorded. Recorded in `docs/sign-in-delivery.md`; the rule is now P55 and the Outlook re-run is task 5.1 of `improve-sign-in-email`
- [ ] 7.5 Run the documented project-mark command for the project’s id and verified address. It claims `stillalone` in `handles` and sets that handle and mark on exactly one active account (D-15). One query shows the three named people, three E10 `joined` events and exactly one `project = 1`. Fred signs in on two devices, and "Sign out everywhere" ends both. A protected page shows the card to a signed-out visitor and returns there after sign-in
- [ ] 7.6 Costs (D-15): emails sent [measured], D1 rows written per email sign-up, email sign-in and GitHub sign-in [measured, local run], projected monthly emails against 3,000 [estimated, assumptions stated], in `docs/sign-in-delivery.md`
  - Partly done: rows written per flow (18, 8 and 3) [measured locally] and the projection [estimated] are in `docs/sign-in-delivery.md`. Emails sent are owed to the staging run.
- [ ] 7.7 Lighthouse mobile on staging `/sign-in` with the Access headers, if the service token is attached by then. Otherwise record it as owed (P27)
- [x] 7.8 Confirm the Continue button in a real browser on staging before the final merge. Done 2026-12-01 by a browser helper in Fred's Chrome (P53): Continue signed the test account in

## 8. Knowledge layer

- [x] 8.1 Update `README.md`: sign-in routes, the two Worker secrets and how to set them, the project-mark command and the delivery result
  - **Done:** Section "Sign-in". The delivery result is owed (7.4).
- [x] 8.2 Update `CLAUDE.md` and `AGENTS.md`, keeping them identical:
  - "Where things live": `src/accounts/`, the migration, the test helpers and `docs/sign-in-delivery.md`.
  - Invariant 6: "Keys, pairing links and sign-in links never appear in a page, a log or a session recording; Workers Logs, if turned on, exclude `/sign-in/link`".
  - **Done:** Identical (`diff` is empty).
- [x] 8.3 Update `docs/decisions.md`: D-2 (scanner-safe link), D-3 (the binding is the switch), D-4 (OAuth app, not the GitHub App), D-6 (permanent `handles` table, Q4 reserved list including `stillalone`, `still_alone`, `api`, `agents`, `moderator`, `staff`; only the project-mark command assigns `stillalone`) and D-16, plus the answered Open Questions. Also the launch conditions: the company name in the Terms, the lawyer's wording, and the production `EMAIL` binding only if the delivery test passed
  - **Done:** Rows 12 to 19, including P36 and P37.

## 9. Close

- [ ] 9.1 Run the whole suite once (by the architect), `npm run typecheck` and `openspec validate add-accounts-and-sign-in --strict`; times [measured]
- [ ] 9.2 Row 05 keeps `0002_registry.sql`; this change was renumbered to `0003_accounts_and_sign_in.sql` on 2026-12-01 by the integrator (A7), before either was applied on staging. Merge `main` into the accumulator. Affected suite green
- [ ] 9.3 Internal pull requests merged into the accumulator. Run `openspec archive add-accounts-and-sign-in` on it. Final pull request `feat/add-accounts-and-sign-in` → `main` with the Lighthouse values; Fred merges
