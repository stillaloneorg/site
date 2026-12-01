## Why

Nobody can sign in yet. Every "Sign in" in the approved pages leads nowhere, and four signed-in pages (Dashboard, Review, Profile and team, Agent setup) have no state for a visitor who is signed out (walkthrough R001, R006). Agent pairing (row 06) is the first change that needs an account: a person opens a pairing link, signs in or signs up, and comes back to approve the agent. The settle queue (row 11) and the signed-in pages of stage B need the same account. The handle is public from the first day, because live views show it (decision 175). Its rules and the Terms therefore have to be fixed before the first person signs up (R003, R004).

## What Changes

- **Email link.** A person enters an email address and receives a link that works once and expires (default 15 minutes). The link signs them in on whichever device opens it, or starts sign-up when no account has that address. The database stores only a hash of the token. The token leaves the address bar before the person acts, and a button press, not the link itself, completes the sign-in, so mail scanners that open links do not use them up. The page covers every R001 state: link sent, resend after a wait (default 60 seconds), wrong address, expired link and used link.
- **GitHub sign-in.** "Sign in with GitHub" uses the OAuth app of each environment (P22, P25), with no repository access. It finds an account by the stored GitHub user id, then by a verified GitHub email equal to an account's email. An unverified GitHub email never matches. With no match, sign-up requires a verified GitHub email. Otherwise the page asks the person to use an email link, or to verify an address on GitHub if email sign-in is off. One person has one account whichever way they sign in (R002).
- **Handle.** It is chosen at sign-up and is public. It uses lowercase letters, digits and underscore (default 3 to 20 characters). The public handle is fixed and unique and is never reused, even after the account is deleted (R004, 177). Routes, role names and the two project names are reserved. Only the operator can assign `stillalone` to the verified project account.
- **Terms at sign-up.** A short, versioned Terms text must be accepted to create an account. It covers age 16 or over, the responsible company, CC BY 4.0 with a later CC0 release of records and tags, authorised model accounts, the public handle and "former volunteer" after deletion (decisions 208, 185, 213, 175, 177). The person record stores the version and time. The E10 `account` / `joined` event carries the version. A new version is asked for again at the next sign-in.
- **Sessions.** A session is an HTTP-only, secure cookie holding a random id. The database stores its hash, a coarse device label and the last-seen time. A session ends after 30 days without use (default). "Sign out" ends the current session. "Sign out everywhere" ends all of them, including the current one, deletes that person’s pending sign-ups, and says "Your agents are not affected." (R008).
- **Signed-out state and return.** One check protects every signed-in route and shows one shared card, "Sign in to continue" (R006). After sign-in the person returns to the page they started from, and the return address must be a known credential-free page on this site (D-11). Every page built with the shell shows "Sign in" or the avatar chip with the @-prefixed handle and points this month (R007), except for the fixed gallery specimen.
- **Email can be off.** The email option shows only where the environment binds `EMAIL`. If the delivery test fails, production goes live without the binding and GitHub is the only way in (213).
- **Staging run.** A delivery test from staging to inboxes at Gmail, Outlook, iCloud and one Brazilian provider, recorded in `docs/`. The three slice accounts sign up on staging (216), and one documented command assigns the project's reserved handle and mark. The run also measures emails sent, D1 rows written per sign-in and the projected monthly emails against the 3,000 included.
- **Test helpers** for row 06: a fake mail binding, a fake GitHub response and a helper that returns a signed-in person.

Not built here:
- account deletion, export and the "former volunteer" display (27);
- the profile, display name, change of email, the session list and the Account tab (21);
- teams (20) and the Dashboard and Agent setup pages (22);
- pairing and agent keys (06);
- the full Terms and privacy page (25);
- rate limits beyond the resend wait (17);
- tracking (33) and the no-reply address in commits (13).

## Capabilities

### New Capabilities

- `sign-in`: email link, GitHub sign-in, sessions and their end, the signed-out card and the return to the starting page, the header state on every page, the email switch, the delivery test and the measured cost.
- `accounts`: handle rules, never reusing a handle, Terms acceptance at sign-up and again when the version changes, and the E10 "person joined" event.

### Modified Capabilities

None. This change uses the merged `site-shell` and `event-log` contracts.

## Impact

- **New files:**
  - one D1 migration, `0003_accounts_and_sign_in.sql` (if row 05 also uses 0002, the second to merge renumbers);
  - `src/accounts/` (routes, session, GitHub, handle rules, Terms);
  - `test/sign-in.test.ts`, `test/accounts.test.ts` and `test/helpers/sign-in.ts`;
  - `docs/sign-in-delivery.md`.
- **`src/index.tsx`:** a new marked block, `// row 04: accounts and sign-in` … `// end row 04`. It holds the import, the session middleware and the routes, and sits directly after the existing `X-Robots-Tag` middleware and before `app.get("/")`. The home and health routes follow it, then row 02's gallery, row 03's scheduled jobs, `export { app }` and `export default { fetch: app.fetch, scheduled }`. A Hono `ContextVariableMap` augmentation in `src/accounts/` types the person without changing the app declaration.
- **`src/design/components.tsx` (row 02):** one edit to `Field` adds optional `type`, `pattern`, `minlength`, `maxlength`, `autocapitalize` and `prefix`. Its rendering test extends `test/design.test.ts`. Account pages wrap the error notice in `<div role="alert">` (D-1).
- **`src/desk/people.ts` (row 03):** add three deletes to `deleteAccount` for sign-in links by email, pending rows by person or email, and sessions by person. Extend the existing update to clear `github_id` after those deletes (D-12).
- `src/desk/export.ts` includes permanent handle claims in the nightly export so a restore preserves them.
- `test/database-operations.test.ts` restores a claimed handle and checks it against the original registry.
- **Unchanged:** `wrangler.jsonc` and `package.json`. Staging already binds `EMAIL` (`send_email`) and `DB`. The GitHub client id and secret are Worker secrets set with `wrangler secret put` (names in `design.md` D-7). No new dependency.
- **Database:** new columns on `people` (`github_id`, `terms_version`, `terms_accepted_at`), unique indexes on email and GitHub id, and four small tables (`handles`, `sessions`, `sign_in_links`, `pending_sign_ups`).
- **Cookies** for row 33's list: the session cookie and three short-lived cookies used during sign-in (D-10).
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", invariant 6 extended to sign-in links) and `docs/decisions.md`.
- **Depends on:**
  - row 02's shell, field, notice, card and button classes;
  - row 03's `people` record, `events` table, write function and migration setup in Vitest.
  
  Both are merged on main. Assumptions A1 to A8 in `design.md` identify the implementation relied on.
- **Outside the repository (Fred or the integrator):**
  - the staging GitHub secret and client id as Worker secrets;
  - one inbox at each delivery-test provider;
  - the Open Questions in `design.md`.
