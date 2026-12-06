TDD: the executor writes the tests first, and the green suite ends the build. Each automated scenario in the `sign-in` delta has one Vitest test named after it, in `test/sign-in.test.ts`, using the existing fake mail (`test/helpers/sign-in.ts`) and minimal invented data. "A link reaches each test inbox" is the manual staging scenario of section 5. The architect runs the whole suite once, at the end.

Writer: whoever the board's rule names at build time (decision P7, or P52 while Codex is short). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read row 04's design (D-2, D-3, D-15), its `sign-in` spec, `src/accounts/routes.tsx`, `src/accounts/session.ts`, `test/sign-in.test.ts`, `docs/sign-in-delivery.md` and the generated `SendEmail` types (Wrangler 4.169.1). Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-8, Open Questions 1 and 2) and the `sign-in` delta. P55 (delivery rule) and P56 (layout) came from Fred during the proposal and are written in as decided
- [x] 1.3 `openspec validate improve-sign-in-email --strict` green (2026-12-01)
- [x] 1.4 One review by Grok high: "approve with fixes", 6 findings, 5 accepted and 1 rejected. Matrix in `review-20261201-grok.md`. Astra was skipped (P52). The D-8 layout was added after the review, on Fred's P56, and was not reviewed by Grok; the integrator reviews it
- [x] 1.5 Pull request `feat/improve-sign-in-email--proposal` → `feat/improve-sign-in-email`: PR #20

## 2. Gate: Fred approves

- [x] 2.1 Fred approves the copy (Open Question 2) and the link length (Open Question 1). Record the answers in `design.md`, and adjust D-2, D-3 and the delta if an answer differs from its default. Done 2026-12-01: link length (a) as default (P58); copy changed by P60 (greeting, warmer first line, closing line), written into D-2, the proposal and the delta
- [x] 2.2 Proposal merged into `feat/improve-sign-in-email`. Build starts after this. Merged as 20090b3 on 2026-12-01

## 3. Build

- **Scenarios** (`sign-in`):
  - "The sign-in mail has two parts with the same link";
  - "The HTML part loads nothing and holds no colour";
  - "Check your email names the spam folder";
  - "A new address gets a link and reaches sign-up" (path and length);
  - "The old link path is not served";
  - "The referrer returns only to a safe page" (the `/l/secret` example);
  - "Pages built with page() use the form column".
- **Files:**
  - `src/accounts/routes.tsx`, `src/accounts/session.ts`, `src/design/shell.tsx`;
  - `public/assets/v1/site.css` → `public/assets/v2/site.css` (`git mv`, then the D-8 rules);
  - `test/sign-in.test.ts`, `test/helpers/sign-in.ts`, `test/design.test.ts`.

- [x] 3.1 Tests first, from the scenarios above. The fake mail keeps `html` beside `text`. Red before 3.2: 7 of 36 failed in `test/sign-in.test.ts` and `test/design.test.ts` before the code changed; the referrer test already passed, since `/l/secret` was never an allowed return path
- [x] 3.2 `routes.tsx`: the existing `mail.send` carries the subject, text and HTML of D-2 word for word; token `randomId(16)`; route `GET /l/:token` replaces `GET /sign-in/link`; the `headers` middleware's Referrer-Policy check matches paths starting with `/l/`; the D-5 sentence on "Check your email"
- [x] 3.3 Layout (D-8): `page()` adds `form-page` and puts the alert inside the column; "Check your email" uses `.button-row`; the help sentence uses `.note`; `site.css` moves to `v2` with the `.form-page` rules; `shell.tsx` and `test/design.test.ts` point to `v2`. Two adjustments after the screenshots: the side-by-side rule skips `.button-row`, which has its own gap (a wrapped second button was indented at 390 px), and the sign-up checkbox label sits in a `<p>` (it shared a line with "Create account"). The resend form holds only the hidden fields; its button sits in the row through `form="resend"`
- [x] 3.4 `npm run typecheck` and `npm test` green [measured time]; `openspec validate improve-sign-in-email --strict` green. 2026-12-01: `npm ci && npm run cf-typegen && npm run typecheck && npm test` 31 s [measured, load average 38], 145 of 145 tests in 14 files; validate valid. Mutation: the `/l/` Referrer-Policy check changed to `/x/` failed "A new address gets a link and reaches sign-up", then restored
- [x] 3.5 Before and after screenshots on the local dev server of `/sign-in`, "Check your email", `/sign-in/confirm`, `/sign-up`, `/pair/approve` and `/agent-setup`, at 390 px and desktop width, light and dark, attached to the pull request (not committed). Lighthouse mobile on `/sign-in`: performance 95 or more (P21). Screenshots done 2026-12-01 on the local dev server (24 before, 24 after; `/pair/approve` shows its no-pairing notice, since no agent was paired). Lighthouse is owed: it is not installed here, and the build did not download it. The stylesheet grew from 19,850 to 20,254 bytes (4,358 to 4,473 gzip) [measured], still one file, with no new request. Done 2026-12-01: at 18:56 Brasília time, Lighthouse mobile on staging `/sign-in` measured performance 97, LCP 2.2 s, CLS 0 and TBT 0 ms.

## 4. Knowledge layer

- [x] 4.1 `README.md`: the route table names `/l/:token`; the stylesheet row names `public/assets/v2/site.css`
- [x] 4.2 `CLAUDE.md` and `AGENTS.md`, kept identical: invariant 6 excludes `/l/` in place of `/sign-in/link`; the stylesheet row names `public/assets/v2/site.css`
- [x] 4.3 `docs/decisions.md`: a new row for P55 (the delivery rule; row 19's condition now reads "only if the delivery test passes under the P55 rule"), the HTML mail, the link length as Fred answered, and P56 (the page column)
- [x] 4.4 `docs/sign-in-delivery.md`: the P55 pass rule; the table gains SPF, DKIM and DMARC columns; the 2026-12-01 Hotmail result (spam, old plain-text mail) stays as its own row

## 5. Staging run (after the deploy; manual)

- [ ] 5.1 One mail to the Gmail inbox and one to the Outlook inbox (P37, P53). Nobody opens the link. Record per provider: inbox or spam, seconds from request to arrival, SPF, DKIM and DMARC as shown, in `docs/sign-in-delivery.md`, with pass or fail against P55. 2026-12-01: the 19:08 Brasília time request reached the Gmail inbox in 7 seconds with SPF, DKIM and DMARC passing. Outlook delivered to spam within seconds by the owner's report. Both passed P55; owed: exact seconds and SPF, DKIM and DMARC results for Outlook.
- [ ] 5.2 From Gmail's "Show original", record whether the message is `multipart/alternative` with a text and an HTML part (D-1). If it is not, stop and tell the integrator. 2026-12-01: Gmail message structure was not checked in this run; owed: confirmation from "Show original" of the MIME type and both parts.

## 6. Close

- [ ] 6.1 Pull request `feat/improve-sign-in-email` → `main`. Row 04's change is archived later, with rows 02 to 06, in one housekeeping change (integrator, 2026-12-01; `docs/decisions.md` row 38). Until then this delta stays written against row 04's unarchived `sign-in` spec, and `openspec archive improve-sign-in-email` runs after that housekeeping change
