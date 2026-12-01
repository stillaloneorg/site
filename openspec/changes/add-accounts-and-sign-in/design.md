## Context

Checked against the merged rows 02 and 03 in the 2026-12-01 main snapshot:

- **Worker.** Hono 4.13.23 renders JSX on Workers. In `src/index.tsx`, the new row 04 block goes immediately after the global `X-Robots-Tag` middleware and before the `/` and `/health` routes. Below those routes are row 02's staging gallery block, row 03's scheduled jobs block, `export { app }` and `export default { fetch: app.fetch, scheduled }`.
- **Bindings.** Staging binds `EMAIL`, `DB`, `SCANS` and `EXPORTS` on `staging.stillalone.org`. Production binds its own `DB`, `SCANS` and `EXPORTS`, with no email binding or route and a placeholder database id. The Cloudflare account belongs to Fred (decision 209).
- **Dependencies.** The row 02 design system and row 03 desk code are on main. The assumptions below cite the implementation.

Premises of the prompt checked against the disk and the board:

| Premise | What was found |
| --- | --- |
| `send_email` binding on staging | Present (`EMAIL`, staging only). |
| Sending domain onboarded | Yes: `stillalone.org` itself, decision P9. Not re-checked from here: the delivery test (D-15) is the proof. |
| Two GitHub OAuth apps | Registered. Staging client id `Ov23lixKywopNrcUmmvo` (P22) and production `Ov23liF4wMoGKwC9x4pA` (P25). Both callbacks are `https://<host>/auth/github/callback` (owner steps S-004, E1). The secrets are in the Keychain as `stillalone/github-oauth/staging/site` and `…/prod/site` (P18). Whether the staging secret is already a Worker secret is **not verified**; task 7.2 checks it with `wrangler secret list`. |
| Row 02 has the header with "Sign in" and the avatar chip, buttons, a text field and a card | Yes, so there is no Open Question. See `site-shell` "Signed-in header" and design D-9, D-10 and D-11 (the card is "Row 04's 'Sign in to continue'"). |
| Row 03 has `events`, the R5 person record and one write function | Yes. See `migrations/0001_desk.sql` and `src/desk/write.ts`. Row 04 adds sessions by migration (task 3.2). |
| Staging sign-up limited to a list of addresses | Since P27, staging sits behind Cloudflare Access for Fred's four addresses. Nobody else reaches the sign-in page. See Open Question 9. |
| Planning files give no company name, handle length, link or session lifetime | Confirmed. The proposed durations and length await Fred's confirmation. Fred supplies the company name (Question 6). |

## Assumptions on rows 02 and 03

| # | Merged contract | Use in row 04 |
|---|---|---|
| A1 | `src/design/shell.tsx`: `Shell` forwards the optional `user` prop to `Header`. The chip is titled "Points this month". | Pass `user={{ handle: "@" + person.handle, points: person.points }}` when signed in, otherwise omit it. |
| A2 | `src/design/components.tsx`: the input branch of `Field` renders text with `name = id` and no prefix. It associates the label, hint and error with the control. `Notice` accepts no role. | One shared component edit adds the optional input props in D-1. Wrap the error notice on the page. Reuse `Card` and the button classes. |
| A3 | `src/design/shell.tsx`: "Sign in" links to `/sign-in` and the sign-out form posts to `/sign-out`. | Serve those routes. |
| A4 | `0001_desk.sql` defines the person record. `deleteAccount` in `src/desk/people.ts` nulls the handle, email and display name and keeps the row. | Extend the same deletion batch (D-12). |
| A5 | `src/desk/write.ts`: `write(db, kind, key, statements)` looks up the receipt, batches the caller's prepared statements and returns the first receipt on retry. | Prepare the event insert first with `RETURNING id, at`, then the related writes (D-5). |
| A6 | The named `app` export accepts `app.request(req, undefined, env)`. Vitest loads the migrations with `readD1Migrations` and its setup file applies them. That request supplies no execution context and reading `c.executionCtx` throws. | Pass test bindings through `env` and await the hourly session update (D-9). |
| A7 | `migrations/0001_desk.sql` is the only merged migration. | Use `0003_accounts_and_sign_in.sql`. If row 05 also takes 0002, whichever merges second renumbers before merging. |
| A8 | `ledger.month` is text in `0001_desk.sql`. Desk writes use the UTC year and month (`YYYY-MM`). | Sum this person's points where `ledger.month` equals the current UTC month and status is `counted` or `released`. An empty sum is zero. |

## Goals / Non-Goals

**Goals**
- A person signs in by email link or with GitHub, lands in one account, chooses a handle and accepts the Terms once per version.
- Every signed-in route has one guard, one signed-out card and a safe return to the starting page.
- Row 06 can call the guard and the test helpers as they are.

**Non-Goals**
- **Out of scope by the prompt:**
  - deletion and export (27);
  - the profile, display name, email change, session list and Account tab (21);
  - teams (20) and the Dashboard and Agent setup pages (22);
  - pairing (06) and the full Terms page (25);
  - rate limits beyond the resend wait (17), tracking (33) and commit addresses (13).
- **Also cut here:**
  - **Passwords and PKCE.** GitHub's OAuth app with a client secret and a `state` value covers the threat of a forged callback.
  - **An admin screen.** One operator command marks the project's account (D-15).
  - **A cleanup job.** Expired rows are deleted by the writes that create new ones (D-12).

## Decisions

### D-1. Routes and pages

All routes live in `src/accounts/routes.tsx` as one Hono sub-app, mounted from the row 04 block. Every page uses the row 02 shell and adds no script.

| Route | Does |
|---|---|
| `GET /sign-in` | Email field and "Send link", then "Sign in with GitHub". Shows the notice named by `?link=`, `?github=`, `?signup=` or `?signed_out=`. Reads `next`, or, when `next` is absent, a safe page from the same-origin `Referer` (D-11). Without `EMAIL`, it shows GitHub only (D-3). |
| `POST /sign-in` | Sends a link, or refuses inside the resend wait. Renders "Check your email" with "Send a new link" and "Use another address". Returns 404 without `EMAIL`. |
| `GET /sign-in/link?t=…` | Checks the token without using it. Valid: sets the link cookie and redirects (303) to `/sign-in/confirm`. Used: redirects to `/sign-in?link=used`. Expired or unknown: redirects to `/sign-in?link=expired`. |
| `GET /sign-in/confirm` | "Continue" button for the device that opened the link. Without a valid link cookie, redirects to `/sign-in?link=expired`. |
| `POST /sign-in/confirm` | Uses the token (D-2). It then signs the person in, goes to the Terms (new version) or starts sign-up. |
| `GET /auth/github` | Sets the OAuth cookie (`state` and `next`) and redirects to GitHub (D-4). |
| `GET /auth/github/callback` | Checks `state` first, before reading `error` or `code`. It then exchanges the code and matches the account. Then it signs in, goes to the Terms, starts sign-up with a verified email or shows the D-4 refusal notice. |
| `GET /sign-up`, `POST /sign-up` | Handle and Terms for a new person, or Terms only for a person whose accepted version is old (D-5). |
| `POST /sign-out` | Ends this session and redirects (303) to `/`. |
| `GET /sign-out-everywhere`, `POST /sign-out-everywhere` | A protected page with the confirm text. The POST deletes the person's pending rows, ends all their sessions and redirects to `/sign-in?signed_out=everywhere`. Row 21 links its Account-tab button here. |

Signed-out responses from these routes carry `Cache-Control: no-store`. Signed-in pages carry `Cache-Control: private, no-store` (D-14). Only `/sign-in/link`, whose URL carries the token, sends `Referrer-Policy: no-referrer`. The token-free `/sign-in/confirm` sends `Referrer-Policy: same-origin` so the browser includes the site's origin on the Continue POST. Every POST in the sub-app passes through the `sameOrigin` guard, which requires an `Origin` equal to the request URL's origin. `SameSite=Lax` alone would still let a sibling host such as `staging.stillalone.org` post to `stillalone.org`, because the two are the same site.

**Shared field edit.** Extend only `Field` in `src/design/components.tsx` with optional `type` (text or email, default text), `pattern`, `minlength`, `maxlength`, `autocapitalize` and `prefix`. Use `id="email"` and `type="email"` for the address. For `id="handle"`, render the prefix beside the input, outside its submitted value. Keep `name = id`, the select branch and the hint/error associations. A rendering test in `test/design.test.ts` covers both account fields and the existing default used by the gallery.

Copy (my decision, R001 states; dry and exact):

| State | Text |
|---|---|
| Sign-in page | Heading "Sign in". Field "Email". Button "Send link". Line "We email you a link that signs you in. There is no password." Button "Sign in with GitHub". |
| Link sent | Heading "Check your email". "We sent a link to **{email}**. It works once, on any device, for 15 minutes." Button "Send a new link". Link "Use another address". |
| Resend inside the wait | Notice: "A new link can be sent in {n} seconds." |
| Confirm | Heading "Sign in as {email}". "This device will be signed in." Button "Continue". The address comes from the link row, so a person who opens a forwarded link sees whose account it is. The token is never in the page. |
| `link=used` | Error notice: "This link was already used. Send a new one below." |
| `link=expired` | Error notice: "This link has expired. Send a new one below." |
| `github=cancelled` | Notice: "GitHub sign-in was cancelled." |
| `github=failed` | Error notice: "GitHub sign-in did not finish. Try again." |
| `github=no_email` | "GitHub did not provide a verified email address. Use an email sign-in link." Without `EMAIL`, offer "Verify an email address on GitHub and try again." instead. |
| `github=linked_elsewhere` | Error notice: "This email address belongs to an account linked to another GitHub account." It adds "Sign in by email." only where email is on (D-3). |
| `signup=expired` | Error notice: "Sign-up could not finish. Sign in again to continue." |
| `signed_out=everywhere` | Notice: "You are signed out everywhere. Your agents are not affected." |
| Sign-up | Heading "Choose your handle". The field "Handle" has a `@` prefix and the hint "3 to 20 characters: lowercase letters, digits and underscore. It is public and cannot be changed." Below it: the Terms (D-8), the box "I accept these Terms." and the button "Create account". |
| Handle with bad characters or length | Field error: "Use 3 to 20 characters: lowercase letters, digits and underscore." |
| Handle taken, reserved or once used | Field error: "That handle is not available." |
| Box not ticked | Error notice: "Accept the Terms to create your account." |
| New Terms version | Heading "The Terms have changed". The Terms follow, then the box "I accept these Terms." and the button "Accept and continue". |
| Signed-out card | Heading "Sign in to continue". Line "This page needs an account." Button "Sign in". |
| Sign out everywhere | Heading "Sign out everywhere". "This ends every session, including this one. Your agents are not affected. You will need to sign in again." Button "Sign out everywhere", and a "Cancel" link to `/`. |

The mockup's "You will need a new email link to come back" becomes "sign in again", because GitHub also works (prompt R5).

**Error notices are announced (row 02 D-9 left this to row 04).** A page that renders an error notice prefixes its `<title>` with "Error: ", and the first element of `main` is a `<div role="alert">` wrapping `<Notice kind="error">`. Field errors use `Field`'s error state. Without a script, focus cannot be moved, and the title prefix is what a screen-reader user hears first on page load.

### D-2. Email link: one use, hashed, scanner-safe

- **Token.** 32 random bytes from `crypto.getRandomValues`, base64url. `sign_in_links` stores its SHA-256 hash with the email address (lowercased and trimmed), `next`, `created_at` and `used_at`. A token this long needs no salt, and the lookup is by hash.
- **Lifetime.** 15 minutes from `created_at` (Open Question 1). An unknown token reads as expired, because rows older than a day are deleted (D-12).
- **Scanners.** Mail filters at Outlook and elsewhere open links to inspect them. If the GET used the token, the person would find it already used. So the GET only checks it, moves it into the link cookie (D-10) and redirects. The token leaves the address bar before the page renders. The POST from the "Continue" button uses the token. The token is used with `UPDATE sign_in_links SET used_at = :now WHERE token_hash = :h AND used_at IS NULL AND created_at > :now - 900`. Exactly one caller wins, whatever the race.
- **Another device.** The token is not tied to the browser that asked for it. Whichever device opens the link and presses Continue gets the session (R001).
- **Resend wait.** `POST /sign-in` refuses, and sends nothing, when a link for the same address was created less than 60 seconds ago (Open Question 2). The page shows the seconds left. An earlier, unused link stays valid until it expires.
- **No account enumeration.** Every well-formed address gets the same "Check your email" page. A new address gets a link that leads to sign-up, so there is nothing to hide.
- **No token in a page or a log** (invariant 6, decision 181). The token is in the email and, briefly, in one GET URL that redirects at once. It is never rendered, logged or stored raw. Workers Logs are off in `wrangler.jsonc`. If a later change turns them on, it must exclude `/sign-in/link` (Risks).

### D-3. Sending the email, and the switch

- The Worker sends through the `EMAIL` binding, from `Still Alone <sign-in@stillalone.org>` (decision P9), in plain text only:

  > Subject: Your Still Alone sign-in link
  >
  > Open this link to sign in to Still Alone:
  > {origin}/sign-in/link?t={token}
  >
  > It works once, on any device, for 15 minutes. If you did not ask for it, ignore this email.

- `{origin}` is the request's origin, so staging links point to staging.
- The binding's exact call (Email Service `send({ from, to, subject, text })`, or `EmailMessage` with raw MIME from `cloudflare:email`) is confirmed at build against the pinned Wrangler types. If the send fails, the page shows the error notice "The email could not be sent. Try again, or sign in with GitHub." and the link row is deleted in the same request.
- **The switch is the binding.** The email option is rendered, and `POST /sign-in` answers, only when `c.env.EMAIL` exists. Production has no `EMAIL` binding today. It is added at launch only if the delivery test passes (D-15, decision 213). There is no flag and no variable: one place decides.
- **Rejected:**
  - **An `EMAIL_ENABLED` variable.** It is a second switch that can disagree with the binding.
  - **HTML email.** It is larger and more likely to be filtered as spam, for no gain to a one-line message.

### D-4. GitHub sign-in: OAuth app per environment, one account per person

- **Start.** `GET /auth/github` stores 16 random bytes of `state` and `next` in the OAuth cookie (10 minutes) and redirects to `https://github.com/login/oauth/authorize`. It sends `client_id`, `redirect_uri` = `{origin}/auth/github/callback`, `scope=user:email` and `state`.
  - `user:email` is the only scope. It reads the verified addresses, including a private primary one.
  - Nothing grants repository access.
- **Callback.**
  - A missing or unequal `state` → `/sign-in?github=failed`, with no call to GitHub and nothing written. This check comes first.
  - `error=access_denied` → `/sign-in?github=cancelled` (prompt R2).
  - A failed exchange or API call → `/sign-in?github=failed`.
  - Otherwise, POST the code to `https://github.com/login/oauth/access_token` with the client secret. Then read `GET /user` (`id`) and `GET /user/emails`, sending `User-Agent: stillalone-site` as GitHub requires.
  - The access token is used for those two calls and then dropped. It is never stored.
- **Matching, in order** (prompt R2):
  1. `people.github_id = id` → that account. Every match, here and in step 2, requires `deleted_at IS NULL`.
  2. Else, the verified GitHub emails (lowercased), primary first, compared with `people.email` → the first match. If that account has no `github_id`, it is set at match time, before issuing a session or creating a Terms-only pending row (`UPDATE … WHERE github_id IS NULL`, with one changed row required), so the next GitHub sign-in matches by id. If the account is already linked to another GitHub user, no session is created → `/sign-in?github=linked_elsewhere`. Without this check, a second GitHub identity holding the same verified address could take over an account.
  3. Else, sign-up starts with the primary email if it is verified, else the first verified one. With no verified email, refuse sign-up and redirect to `/sign-in?github=no_email` (D-1). Create no pending row, account or session.

  An unverified GitHub email is never compared.
- **Rejected: the user sign-in of the GitHub App 6007780 (P19).** That App holds write access to the archive and index repositories. Using it for sign-in would mix the credential that publishes with the one that identifies people. A leaked sign-in secret would then sit next to publishing rights.
- **Rejected:**
  - **Storing the GitHub login.** The profile's GitHub link belongs to row 21.
  - **Keeping the token for later calls.** Nothing in this change needs one.

### D-5. Sign-up and Terms through one pending row

A sign-in that cannot finish at once creates a `pending_sign_ups` row and redirects to `/sign-up`. Two cases cannot finish at once:
- a verified address with no account, optionally accompanied by a GitHub id;
- a person whose `terms_version` is not the current one.

The pending row holds:
- its id hash;
- `person`: the existing person's id in the Terms-only case, or, for a new person, an opaque id generated once when the row is created (16 random bytes, base64url). Whether a `people` row with that id exists tells the two cases apart;
- the verified `email`; only a new GitHub sign-up also stores `github_id`. A Terms-only row leaves that column NULL, including when D-4 just linked a GitHub id;
- `next` and `created_at`.

The browser holds the id in the sign-up cookie (D-10). The row lives 30 minutes. Missing or expired → `/sign-in?signup=expired`.

- **New person.** `POST /sign-up` checks the handle (D-6) and the box. It prepares `INSERT INTO events (at, kind, action, idem_key, person, detail) … RETURNING id, at` as the first statement for `write(db, "account", key, statements)`, with:
  - kind `account`, action `joined`, key `joined:<person id>`;
  - `person` set to the pending row's `person` value, the same opaque id used for the new account and session. A repeated POST for the same pending row therefore uses the same key, and row 03's lookup returns the first receipt;
  - `detail` `{"terms_version":"<v>"}`.

  The same batch:
  - inserts the `people` row (`id` = that same id, `handle`, `email`, `github_id`, `joined_at`, `terms_version`, `terms_accepted_at`);
  - inserts the `handles` row;
  - deletes the pending row;
  - inserts the session.

  On failure the batch rolls back. Branch on the constraint reported by D1:
  - `handles.handle`: show the field error "That handle is not available." The person can choose another.
  - `people.email`: show "Sign-up could not finish. Sign in again to continue." Clear the sign-up cookie and redirect to `/sign-in?signup=expired`, just as for a stale sign-up, with the usual sign-in options. Neither the notice nor the redirect identifies the address or says it has an account.
  - `people.github_id`: show "GitHub sign-up could not finish. Sign in with GitHub again." Restart matching from a fresh callback.
  - Other failures use the ordinary error response. Issue a session cookie only for a committed session.
- **Terms version seen.** The form carries the version it showed in a hidden field. If a deploy changed `TERMS_VERSION` between the GET and the POST, the POST shows the new Terms again and records nothing. This prevents recording acceptance of a text the person never saw.
- **Terms only.** `POST /sign-up` updates the active person’s `terms_version` and `terms_accepted_at`, deletes the pending row and inserts the session, in one batch. No event is written: the person record holds the version and the time, and E10's actions are fixed by `sources.md` §2a.
- **Rejected: an HMAC-signed cookie in place of the pending row.** It needs a signing secret, and the verified address would sit in the browser.
- **Rejected: carrying the link token into the sign-up form.** That would put a sign-in token in a page (invariant 6).

### D-6. Handle rules and the `handles` table

- **Pattern** `^[a-z0-9_]{3,20}$` (prompt R3, Open Question 3). The shared field uses the optional `prefix="@"`, `pattern`, `minlength`, `maxlength` and `autocapitalize="none"` as hints. The server decides.
- **Reserved words.** Public sign-up refuses the Open Question 4 list, including `stillalone`, `still_alone`, `api`, `agents`, `moderator` and `staff`. Keep that list in one array in `src/accounts/handle.ts`. Only the operator's project-mark command assigns `stillalone`, bypassing this list for the verified project account (D-15).
- **Never reused.** Row 03 blanks `people.handle` on deletion (A4), and the "former volunteer" rule removes the link from the opaque id to the handle (`freshness.md` §4). A unique index on `people.handle` therefore cannot keep a deleted handle out. The `handles` table holds every handle ever taken (`handle` primary key, nothing else) and is never deleted from. It holds no person id, so it does not undo the deletion's unlinking.
- **Rejected:**
  - **Keeping the handle on the deleted person row.** That contradicts row 03 D-4 and `freshness.md` §4.
  - **A `deleted_handles` table written at deletion.** It depends on row 27 remembering to write it.

### D-7. Secrets and configuration

- **Worker secrets.** `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, per environment, set with `wrangler secret put … --env staging`. The client id is not secret (P22, P25), but the prompt keeps both out of `wrangler.jsonc`. As secrets they need no edit outside the row 04 block. The production pair waits until a production Worker exists.
- **Types.** Their types are declared beside the code in `src/accounts/`, so `npm run cf-typegen` needs no `.dev.vars` in Git.
- **Local development.** Wrangler's local `send_email` writes each message, link included, to the terminal and a local file. No task asks anyone to use that path. The email flow is proved by the Vitest tests (fake binding) and by the staging run (real inbox). Anyone who runs `npm run dev` and asks for a link has a working `localhost` link in their terminal. It must not be recorded or pasted (invariant 6).
- **Tests.** They pass fake values through `env`.

### D-8. Terms: one versioned file

`src/accounts/terms.tsx` exports `TERMS_VERSION` (starting at `"1"`) and the Terms as JSX. A change of text raises the version in the same commit, and Git keeps every past text. The person record stores `terms_version` and `terms_accepted_at`, and E10 `joined` stores the version in `detail`. Draft text (copy is mine, the final wording is the lawyer's under decision 208, Open Question 7):

> **Terms, version 1**
> - You are 16 or over.
> - [Company legal name], a company registered in Brazil, is responsible for your personal data. Your email address is private and is used to sign you in.
> - What you contribute is licensed CC BY 4.0, on any rights the project holds in it. The project may later release records and tags under CC0.
> - You use only model accounts you are authorised to use.
> - Your handle is public from the start and cannot be changed.
> - If you delete your account, your handle stays in past Git commits with a project no-reply address, never your email, and the site shows "former volunteer".

The placeholder `[Company legal name]` stays until Fred gives the name (Open Question 6). Staging may run with it. Production may not, and task 8.3 records this in the decision log as a launch condition.

### D-9. Sessions

- **Cookie.** `__Host-sa_session`, holding 32 random bytes in base64url, set with `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`. The `__Host-` prefix forbids a `Domain` attribute, so a subdomain cannot set or read it.
- **Row.** `sessions` stores the id's SHA-256 hash, `person`, `device`, `created_at` and `last_seen`.
- **Device label.** It is coarse, "<browser> on <system>" (for example "Firefox on macOS"). It comes from a short table of `User-Agent` patterns: Edge, Chrome, Firefox and Safari; Windows, macOS, iOS, Android and Linux. Anything else is "Unknown device". The raw `User-Agent` is not stored.
- **Lifetime.** A session ends 30 days after `last_seen` (Open Question 5). Each request carrying a session cookie reads the session. When `last_seen` is more than an hour old, await the update in the request before re-sending the cookie with a fresh `Max-Age`. A person who uses the site daily therefore costs one row write an hour, not one a request.
- **Sign out.** `POST /sign-out` deletes this session's row and clears the cookie.
- **Sign out everywhere.** One batch deletes all `sessions` and `pending_sign_ups` for this `person`, including a Terms acceptance in progress on another device. Agents' keys are not sessions and are not touched (R008; row 06 proves the keys keep working).
- **CSRF.** As in D-1, the `sameOrigin` guard requires the site's own Origin on every form POST, including both sign-out actions. The OAuth callback checks `state` (D-4).
- **Rejected: a signed stateless token (JWT).** "Sign out everywhere" could not end it without a server-side list, which is what this is.

### D-10. Cookies (for row 33's list)

| Cookie | Holds | Lifetime |
|---|---|---|
| `__Host-sa_session` | session id | 30 days from last use |
| `__Host-sa_link` | the email-link token between the GET and the Continue POST | 15 minutes |
| `__Host-sa_oauth` | GitHub `state` and `next` | 10 minutes |
| `__Host-sa_signup` | pending sign-up id | 30 minutes |

All four are `HttpOnly; Secure; SameSite=Lax; Path=/`. The three short ones are cleared when used. Easter eggs never appear in cookie names (row 02 D-12).

### D-11. The guard, the return address and the header

- **Session middleware.** Register it in the row 04 block at the position in Context. Augment Hono's `ContextVariableMap` in `src/accounts/` with optional `person` so `c.var.person` is typed without changing the `new Hono` declaration in `src/index.tsx`.
  - **No cookie.** It does nothing: no query, and signed-out pages stay as cheap as before.
  - **Cookie present.** It runs one query that joins `sessions` and `people` (with `deleted_at IS NULL`) and sums counted or released points for the current UTC `ledger.month` (A8). It sets `c.var.person` to `{ id, handle, points }`, or leaves it unset for an unknown or expired session and clears the cookie.
  - **Every shell page** uses the shell’s optional `user` prop with `handle: "@" + person.handle` and `points: person.points`, so the header shows "Sign in" or the avatar chip on every page (R007, A1). The exception is row 02's staging gallery, `/_gallery`: its outer shell stays signed out and its signed-in specimen keeps its fixed figures (row 02 D-13).
- **Personal pages are not cached.** When `c.var.person` is set, the middleware adds `Cache-Control: private, no-store` to the response.
- **`requirePerson`.** One middleware renders the shared card (status 200) when signed out. Its button uses `/sign-in?next=<safe return path>`. This change protects `/sign-out-everywhere`. Row 06 owns the handoff from a pairing link.
- **Return address.** Validate a destination before putting it in the card, a cookie, a database row or a redirect. An explicit `next` must be a local absolute path with no control characters or backslashes and must not start with `//`. Only when `next` is absent, parse the absolute `Referer` and require its origin to equal the request origin exactly.
  - For either source, use only a known page with a credential-free path and query. In this slice those are `/`, `/sign-out-everywhere` and the staging gallery `/_gallery` (optionally `?theme=light` or `?theme=dark`). Preserve the permitted path and query. Reject `/sign-in*`, `/sign-up`, `/auth/*`, pairing links, unknown paths or query parameters, and malformed or foreign URLs. Use `/` for a rejected or missing destination.
  - The safe return travels in the link row, OAuth cookie or pending row and is used after sign-in.
  - **Rejected: changing row 02's shell to append `next`.** It is an edit in another change's code for the same result.

### D-12. Schema

One migration (number per A7):

- **`people`.** It gains `github_id INTEGER`, `terms_version TEXT` and `terms_accepted_at INTEGER`. The partial unique indexes `people(email) WHERE email IS NOT NULL` and `people(github_id) WHERE github_id IS NOT NULL` stop two accounts sharing either.
  - **Deletion.** In `src/desk/people.ts`, keep the event insert first in `deleteAccount`. Add three prepared deletes before the existing update, while the person's email is still available:
    1. `DELETE FROM sign_in_links WHERE email = (SELECT email FROM people WHERE id = ?)`.
    2. `DELETE FROM pending_sign_ups WHERE person = ? OR email = (SELECT email FROM people WHERE id = ?)`, including new sign-ups that have their own opaque person id.
    3. `DELETE FROM sessions WHERE person = ?`.

    Extend the existing `UPDATE people` to clear `github_id` alongside the identifying fields. All five statements run in the same deletion batch, even if there is no later write. The deletion page stays with row 27.

- **`handles`:** `handle TEXT PRIMARY KEY`. It starts empty: row 03's staging run ends with an empty `people` table and production is empty until launch.
- **`sessions`:** `id_hash TEXT PRIMARY KEY`, `person TEXT NOT NULL`, `device TEXT`, `created_at INTEGER NOT NULL`, `last_seen INTEGER NOT NULL`, with an index on `(person)`.
- **`sign_in_links`:** `token_hash TEXT PRIMARY KEY`, `email TEXT NOT NULL`, `next TEXT`, `created_at INTEGER NOT NULL`, `used_at INTEGER`; the resend check scans this small table.
- **`pending_sign_ups`:** `id_hash TEXT PRIMARY KEY`, `person TEXT NOT NULL`, `email TEXT NOT NULL`, `github_id INTEGER`, `next TEXT`, `created_at INTEGER NOT NULL`.

Times are UTC seconds, as in row 03. **Cleanup without a job.** The batch that creates a link deletes links older than a day. The batch that creates a pending row deletes pending rows older than an hour. The batch that creates a session deletes this person's sessions unused for 30 days. Others' expired sessions are already refused, and the listing (row 21) filters them.

### D-13. Tests and helpers

- **One Vitest test per scenario**, named after it. The tests sit in:
  - `test/sign-in.test.ts` (the `sign-in` scenarios that run in Vitest);
  - `test/accounts.test.ts` (the `accounts` scenarios).

  They use `app.request(req, undefined, env)` with the migrated local `DB` (A6). The shared Field rendering test lives in `test/design.test.ts` (D-1).
- **Helpers in `test/helpers/sign-in.ts`**, kept for row 06:
  - `fakeMail()`: an `EMAIL` stand-in that records messages and returns the link of the last one;
  - `fakeGitHub({ id, emails })`: stubs `fetch` for the three GitHub URLs with the response shapes GitHub documents, and returns `error=access_denied` on request;
  - `signedInPerson(env, { handle?, email? })`: signs up through the real routes and returns `{ person, cookie }`.
- **Excluded from Vitest:** the delivery test, the three staging accounts and the cost measurement (D-15) are recorded by hand. There is no end-to-end browser test.

### D-14. Performance budget (P21)

- **No new script.** The sign-in, link, confirm, sign-up, card and sign-out pages add 0 bytes of JavaScript. Their rendered `<script>` elements are exactly the shell's one. Field hints are HTML attributes, and the server validates.
- **Origins.** Every resource comes from the shell's own stylesheet and fonts. "Sign in with GitHub" is a plain link, with no logo image, so nothing loads from another origin on first render.
- **Database.**
  - **Signed-out request.** No session query.
  - **Signed-in page.** One indexed query (session by primary key, person by primary key, points by the `ledger(person, status)` index). The request awaits the `last_seen` write when due, at most once an hour.
- **Caching.** Signed-in pages send `Cache-Control: private, no-store`. P21 accepts disabling the back/forward cache for these pages to keep personal responses private. Signed-out responses on account routes send `Cache-Control: no-store`. Signed-out public pages keep whatever cache policy their own row sets.
- **Check.** Lighthouse mobile on `/sign-in` and on the signed-out card (task 6.4): performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, recorded in the pull request. Run it against the local dev server until the Access service token is attached (P27), and report the staging run as owed.

### D-15. Staging run: delivery, the three accounts, the project mark, cost

- **Delivery test** (decision 213, prompt R7). Request a link from the staging sign-in page to one inbox at Gmail and one at Outlook (owner decision P37). For each, record inbox or spam and seconds from the request to arrival, in `docs/sign-in-delivery.md`.
  - **Pass rule** (Open Question 8): every provider gets the link in the inbox within two minutes.
  - **Failure:** the production `EMAIL` binding is not added at launch (D-3), and the decision log records it.
- **Three slice accounts** (216). They are the only people the staging run creates.
  - The project's account signs up by email with an ordinary unused handle, before it does any public work.
  - Fred signs up with GitHub.
  - The test account signs up by email.
- **Project mark.** One documented operator command, scoped to the environment, assigns the reserved handle and the mark together. Supply the project's opaque person id and verified email. In one D1 batch, insert `stillalone` into `handles` by selecting the active, unmarked person matching both values, then update that same person to `handle = 'stillalone', project = 1`. Require one inserted handle and one updated person. A handle conflict rolls the batch back. The initial handle stays in `handles`. This one-time assignment is the only exception to handle immutability and the public reserved list; use the same procedure in production.

- **Cost, recorded in the same document.**
  - Emails sent during the test [measured].
  - D1 rows written per email sign-up, per email sign-in and per GitHub sign-in, summed from each statement's `meta.rows_written` in one local run [measured].
  - Projected monthly emails at stated volunteer counts, against the 3,000 included and $0.35 per 1,000 above [estimated: the assumed counts are stated].

### D-16. Staging access list: cut (Open Question 9)

The prompt asked for a configured list of addresses that may sign up on staging. Since P27, staging answers only people who pass Cloudflare Access for Fred's four addresses. A sign-up list inside the Worker would guard a page that nobody else can reach, so it is cut. The guarantee is narrower than the list's: Access limits who reaches staging, not which address an account is created with. Everyone who reaches staging is Fred, so the accounts are his choice. If Access is ever removed from staging before launch, the list returns as a staging variable checked in `POST /sign-up`.

## Risks / Trade-offs

- **The quota of the email beta is unknown** (`platform-facts.md` §5: "conservative", no number). The delivery test sends about ten messages. Production volume is projected in D-15, and GitHub remains the fallback.
- **Accepted:** Terms re-acceptance overwrites the previous version and time on the person record and writes no event.
- **Accepted:** a forwarded link permits login CSRF if the recipient confirms. "Sign in as {email}" identifies the account before Continue.
- **Accepted:** a stale verified GitHub email can match an address that has since been recycled to another person.
- **Accepted:** link requests across different addresses are unlimited until row 17 (`add-desk-safeguards`) adds rate limits.
- **Workers Logs would record the link URL** if a later change turns on observability. It is recorded in `CLAUDE.md` under invariant 6.
- **A failed session query fails the page.** A D1 error during the session read returns the error page, not a signed-out page that might mislead. It is rare and recoverable.
- **The `last_seen` precision is one hour.** This is enough for "last seen" on a device list.
- **Placeholder company name in the Terms on staging.** Production waits for Fred's answer (D-8).
- **Rows 04 and 05 both add a migration.** If both choose 0002, the second to merge renumbers (A7).

## Migration Plan

1. Apply with `wrangler d1 migrations apply DB --env staging --remote` after row 03's migrations.
2. **Rollback before launch.** Once anyone has signed up on staging, the rollback is to revert the deploy only and keep the data. E10 events cannot be deleted (row 03 D-2), and dropping `handles` or the Terms columns under them would reopen handles and lose acceptances. The prompt's "delete this change's rows" is narrowed for that reason. Before the first sign-up, the schema can also be removed:
   - revert the deploy;
   - drop `handles`, `sessions`, `sign_in_links` and `pending_sign_ups`;
   - drop the three `people` columns and the two indexes;
   - delete this migration's row in `d1_migrations` on staging.

   This is not row 03's full reset, which also erases the registry. If the change is abandoned, Fred deletes the two OAuth apps and the Worker secrets.
3. Production stays untouched until launch.

## Open Questions

Answered by Fred on 2026-12-01 (P36): the defaults of 1–5, 7 and 9 stand; the company name (6) is known and is written only into the launch Terms; the delivery test (8) uses Gmail and Outlook (P37).

The proposal uses the following defaults pending Fred's confirmation (1–5, 7 and 9). Questions 6 and 8 need Fred's own answers.

1. **Link lifetime.** Default **15 minutes**.
2. **Wait before a resend.** Default **60 seconds**, per address.
3. **Handle length.** Default **3 to 20 characters**.
4. **Reserved handles.** Default: `_gallery`, `about`, `account`, `admin`, `agents`, `analytics`, `api`, `archive`, `assets`, `auth`, `benchmark`, `dashboard`, `docs`, `former_volunteer`, `health`, `moderator`, `profile`, `rankings`, `review`, `roadmap`, `staff`, `status`, `still_alone`, `stillalone`, `support`, `terms`, `work`. The project-mark command alone assigns `stillalone` (D-15).
5. **Session lifetime.** Default **30 days from last use**.
6. **Company legal name** for the Terms (208). There is no default: Fred supplies the legal name. This blocks production only; staging uses the placeholder.
7. **Final Terms wording.** Default: the D-8 draft on staging. The lawyer's wording replaces it before launch (208) and raises the version.
8. **Delivery test.** The proposed pass rule is **inbox within two minutes at every provider**. Test one inbox at Gmail and one at Outlook (owner decision P37).
9. **Staging sign-up list.** Default **(a) cut**, because Cloudflare Access already limits staging to Fred's addresses (P27). The alternative is (b): build it as the prompt asked, as a list of addresses in a staging variable.
