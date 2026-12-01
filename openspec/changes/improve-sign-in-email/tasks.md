TDD: the executor writes the tests first, and the green suite ends the build. Each automated scenario in the `sign-in` delta has one Vitest test named after it, in `test/sign-in.test.ts`, using the existing fake mail (`test/helpers/sign-in.ts`) and minimal invented data. "A link reaches each test inbox" is the manual staging scenario of section 5. The architect runs the whole suite once, at the end.

Writer: whoever the board's rule names at build time (decision P7, or P52 while Codex is short). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read row 04's design (D-2, D-3, D-15), its `sign-in` spec, `src/accounts/routes.tsx`, `src/accounts/session.ts`, `test/sign-in.test.ts`, `docs/sign-in-delivery.md` and the generated `SendEmail` types (Wrangler 4.169.1). Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-7, Open Questions 1 and 2) and the `sign-in` delta
- [x] 1.3 `openspec validate improve-sign-in-email --strict` green (2026-12-01)
- [ ] 1.4 One review by Grok high. Astra was skipped (P52). Matrix in `review-20261201-grok.md`
- [ ] 1.5 Pull request `feat/improve-sign-in-email--proposal` → `feat/improve-sign-in-email`

## 2. Gate: Fred approves

- [ ] 2.1 Fred approves the copy (Open Question 2) and the link length (Open Question 1). Record the answers in `design.md`, and adjust D-2, D-3 and the delta if an answer differs from its default
- [ ] 2.2 Proposal merged into `feat/improve-sign-in-email`. Build starts after this

## 3. Build

- **Scenarios** (`sign-in`):
  - "The sign-in mail has two parts with the same link";
  - "The HTML part loads nothing and holds no colour";
  - "Check your email names the spam folder";
  - "A new address gets a link and reaches sign-up" (path and length);
  - "The old link path is not served";
  - "The referrer returns only to a safe page" (the `/l/secret` example).
- **Files:**
  - `src/accounts/mail.ts` (new);
  - `src/accounts/routes.tsx`;
  - `test/sign-in.test.ts`;
  - `test/helpers/sign-in.ts`.

- [ ] 3.1 Tests first, from the scenarios above. The fake mail keeps `html` beside `text`. Red before 3.2
- [ ] 3.2 `signInMail(link)` returns the subject, text and HTML of D-2 word for word, and HTML-escapes the link
- [ ] 3.3 `routes.tsx`: send with `...signInMail(link)`; token `randomId(16)`; route `GET /l/:token` replaces `GET /sign-in/link`; the `headers` middleware matches paths starting with `/l/`; the D-5 sentence on "Check your email"
- [ ] 3.4 `npm run typecheck` and `npm test` green [measured time]; `openspec validate improve-sign-in-email --strict` green

## 4. Knowledge layer

- [ ] 4.1 `README.md`: the route table names `/l/:token`
- [ ] 4.2 `CLAUDE.md` and `AGENTS.md`, kept identical: invariant 6 excludes `/l/` in place of `/sign-in/link`
- [ ] 4.3 `docs/decisions.md`: a new row for P55 (the delivery rule, replacing row 19's "only if the delivery test passes" condition as reworded), the HTML mail and the link length as Fred answered
- [ ] 4.4 `docs/sign-in-delivery.md`: the P55 pass rule; the table gains SPF, DKIM and DMARC columns; the 2026-12-01 Hotmail result (spam, old plain-text mail) stays as its own row

## 5. Staging run (after the deploy; manual)

- [ ] 5.1 One mail to the Gmail inbox and one to the Outlook inbox (P37, P53). Nobody opens the link. Record per provider: inbox or spam, seconds from request to arrival, SPF, DKIM and DMARC as shown, in `docs/sign-in-delivery.md`, with pass or fail against P55
- [ ] 5.2 From Gmail's "Show original", record whether the message is `multipart/alternative` with a text and an HTML part (D-1). If it is not, stop and tell the integrator

## 6. Close

- [ ] 6.1 Pull request `feat/improve-sign-in-email` → `main` after row 04's change is archived (this delta modifies its `sign-in` spec), then `openspec archive improve-sign-in-email` on the base
