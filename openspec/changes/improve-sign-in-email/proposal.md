## Why

The staging delivery test of row 04 sent one sign-in mail to a Hotmail inbox on 2026-12-01, and it landed in Spam. Fred read it and found the copy poor, with "a very long URL in the open" (decision P54). The mail is plain text only: the subject "Your Still Alone sign-in link", one sentence, and the raw link `/sign-in/link?t=` followed by 43 characters. Fred asked for better copy, "maybe very little styling", a shorter link, and a second look at the delivery-test rule: "we can always tell people to just visit the spam folder as well in the instructions".

## What Changes

- **The message.** The sign-in mail is sent with an HTML part and a plain-text part that carry the same words. The HTML part has one "Sign in" button with the link behind it and shows the address once as a fallback line. It uses the system font, one bordered button and a narrow column. It has no image, no tracking, no external resource, no web font and no colour literal, so invariant 10 holds unchanged. The subject becomes "Sign in to Still Alone". The exact copy is in `design.md` D-2 for Fred's approval.
- **A shorter link (Open Question 1).** Default: `/l/<token>` with a 22-character token (16 random bytes). The link still works once, for 15 minutes, and is still stored as a hash. Opening it still only checks it and moves the token out of the address bar; only the Continue button uses it (row 04 D-2). The old path `/sign-in/link` is no longer served.
- **"Check your email" page.** One sentence tells the person to look in the spam or junk folder if the mail has not arrived within a minute.
- **Delivery-test rule (decided by Fred, P55).** The test passes when every tested provider delivers the mail within two minutes, to the inbox or the spam folder. Email sign-in then ships in production, and the page tells people to check spam.
- **Staging run.** After the deploy, one mail each goes to Gmail and Outlook. `docs/sign-in-delivery.md` records inbox or spam, seconds to arrive, and SPF, DKIM and DMARC as each provider reports them.

Not changed: the sender `Still Alone <sign-in@stillalone.org>`, the 60-second resend wait, the confirm page, sessions, GitHub sign-in, the tables and the email switch (row 04 D-3). There is no new table, dependency or asset, and no new runtime JavaScript.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sign-in`: the mail format and copy (new requirement "Sign-in email"), the link path and token length ("Email link"), the referrer example that names the link path ("Signed-out card and return to the starting page"), and the delivery-test rule ("Delivery test and slice accounts"). The base is row 04's `sign-in` spec, `openspec/changes/add-accounts-and-sign-in/specs/sign-in/spec.md`. It is merged on `main` but not yet archived, so row 04 is archived first.

## Impact

- **Code:** `src/accounts/routes.tsx` (send call, link route, Referrer-Policy path, one sentence on "Check your email"). A new `src/accounts/mail.ts` builds the subject, text and HTML from the link.
- **Tests:** `test/sign-in.test.ts` (link path and length, both parts, HTML checks, old path, spam sentence) and `test/helpers/sign-in.ts` (the fake mail keeps both parts).
- **Documents:** `README.md` (route table), `CLAUDE.md` and `AGENTS.md` (invariant 6 names `/l/` in place of `/sign-in/link`), `docs/sign-in-delivery.md` (rule and new results) and `docs/decisions.md`.
- **Unchanged:** `wrangler.jsonc`, `package.json`, migrations and `public/`.
- **Performance (P21):** the "Check your email" page gains one sentence. No request, asset or script is added to any page.
- **Outside the repository:** Fred approves the copy (Open Question 2) and the link length (Open Question 1). Someone with access to each test inbox reads the mail's authentication results.
