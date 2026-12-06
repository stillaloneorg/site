## Why

The staging delivery test of row 04 sent one sign-in mail to a Hotmail inbox on 2026-12-01, and it landed in Spam. Fred read it and found the copy poor, with "a very long URL in the open" (decision P54). The mail is plain text only: the subject "Your Still Alone sign-in link", one sentence, and the raw link `/sign-in/link?t=` followed by 43 characters. Fred asked for better copy, "maybe very little styling", a shorter link, and a second look at the delivery-test rule: "we can always tell people to just visit the spam folder as well in the instructions".

## What Changes

- **The message.** The sign-in mail is sent with an HTML part and a plain-text part that carry the same words. The HTML part has one "Sign in" button with the link behind it and shows the address once as a fallback line. It uses the system font, one bordered button and a narrow column. It has no image, no tracking, no external resource, no web font and no colour literal, so invariant 10 holds unchanged. The subject becomes "Sign in to Still Alone". The mail opens with "Hello," and "Here is your sign-in link. Good to have you with us." and closes with "The unknown has waited decades. This link waits 15 minutes." (Fred, P60). The exact copy is in `design.md` D-2.
- **A shorter link (Open Question 1, answered by Fred, P58).** Chosen default: `/l/<token>` with a 22-character token (16 random bytes). The link still works once, for 15 minutes, and is still stored as a hash. Opening it still only checks it and moves the token out of the address bar; only the Continue button uses it (row 04 D-2). The old path `/sign-in/link` is no longer served.
- **"Check your email" page.** One sentence tells the person to look in the spam or junk folder if the mail has not arrived within a minute.
- **Delivery-test rule (decided by Fred, P55).** The test passes when every tested provider delivers the mail within two minutes, to the inbox or the spam folder. Email sign-in then ships in production, and the page tells people to check spam.
- **Layout of the sign-in pages (decision P56).** Fred found the staging sign-in pages poor: a full-width field, and the heading, field, sentences and buttons touching. Every page built with the accounts `page()` helper gets a centred column of 34rem, spacing from the existing tokens, and primary and secondary buttons side by side. This covers `/sign-in`, "Check your email", the confirm page, sign-up, sign out everywhere, the signed-out card, and row 06's `/pair/approve` and `/agent-setup`, which share the helper and the defect. `/agent-setup` keeps the full width for its table. `site.css` moves to `public/assets/v2/` (asset rule).
- **Staging run.** After the deploy, one mail each goes to Gmail and Outlook. `docs/sign-in-delivery.md` records inbox or spam, seconds to arrive, and SPF, DKIM and DMARC as each provider reports them.

Not changed: the sender `Still Alone <sign-in@stillalone.org>`, the 60-second resend wait, the Continue step, sessions, GitHub sign-in, the tables and the email switch (row 04 D-3). There is no new table, dependency, component or image, and no new runtime JavaScript. The only asset change is the versioned move of `site.css`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sign-in`: the mail format and copy (new requirement "Sign-in email"), the link path and token length ("Email link"), the referrer example that names the link path ("Signed-out card and return to the starting page"), the delivery-test rule ("Delivery test and slice accounts"), and the page column (new requirement "Sign-in pages use a narrow column"). The base is row 04's `sign-in` spec, `openspec/changes/add-accounts-and-sign-in/specs/sign-in/spec.md`. It is merged on `main` but not yet archived. Row 04's change is archived later, together with rows 02 to 06, in one housekeeping change; until then this delta stands against the unarchived change (decision pending the owner's word, see `docs/decisions.md`).

## Impact

- **Code:** `src/accounts/routes.tsx` (the send call with subject, text and HTML; the link route; the Referrer-Policy path; the spam sentence and button row on "Check your email"; the `.note` class on the help sentence), `src/accounts/session.ts` (`page()` adds `form-page` and moves the alert into the column) and `src/design/shell.tsx` (stylesheet path). Row 06's pages need no edit.
- **Tests:** `test/sign-in.test.ts` (link path and length, both parts, HTML checks, old path, spam sentence, form column), `test/helpers/sign-in.ts` (the fake mail keeps both parts) and `test/design.test.ts` (stylesheet path).
- **Assets:** `public/assets/v1/site.css` moves to `public/assets/v2/site.css` with the `.form-page` rules.
- **Documents:** `README.md` (route table and stylesheet path), `CLAUDE.md` and `AGENTS.md` (invariant 6 names `/l/` in place of `/sign-in/link`; stylesheet path), `docs/sign-in-delivery.md` (rule and new results) and `docs/decisions.md`.
- **Unchanged:** `wrangler.jsonc`, `package.json`, migrations, `tokens.css`, fonts and `src/agents/`.
- **Performance (P21):** the stylesheet gains about 400 bytes [estimated] and stays one file. No request, font or script is added, and static CSS causes no layout shift. The build attaches before and after screenshots at 390 px and desktop width, light and dark.
- **Outside the repository:** Fred approved the copy (Open Question 2, P60) and the link length (Open Question 1, P58) on 2026-12-01. Someone with access to each test inbox reads the mail's authentication results.
