# sign-in Specification

## Purpose
Sign-in by email link and GitHub, sessions and signing out, the sign-in email, and its measured cost.
## Requirements
### Requirement: Email link
A person SHALL be able to enter an email address and receive a link that signs them in. The link SHALL be the site's origin followed by `/l/` and a token of 16 random bytes in base64url (22 characters). `GET /sign-in/link` SHALL NOT be served. The link SHALL work once, expire 15 minutes after it is sent, and sign in whichever device opens it. If no account has that address, opening the link SHALL start sign-up. The database SHALL store only a hash of the link's token. Opening the link SHALL NOT use the token: the site SHALL move the token out of the address bar by a redirect and use it only when the person presses "Continue". A second request for the same address within 60 seconds SHALL send nothing and SHALL say how many seconds remain. The sign-in page SHALL cover the states link sent, resend, wrong address, expired link and used link.

#### Scenario: A new address gets a link and reaches sign-up
- **GIVEN** no account has the address `new@example.org`
- **WHEN** the address is entered on the sign-in page, the emailed link is opened and "Continue" is pressed
- **THEN** one message to `new@example.org` was sent, containing the link
- **AND** the link's path is `/l/` followed by a 22-character token
- **AND** opening the link returns `Referrer-Policy: no-referrer`
- **AND** opening the link redirects to a page whose address does not contain the token
- **AND** opening the link a second time before "Continue" still reaches the confirm page, so a mail scanner that opens it first does not use it up
- **AND** the person reaches the sign-up page
- **AND** the database holds the token's hash and not the token

#### Scenario: A used link shows that it was used and offers a new one
- **GIVEN** a link that has already signed someone in
- **WHEN** it is opened again
- **THEN** the sign-in page shows "This link was already used. Send a new one below."
- **AND** the page offers the form to send a new link
- **AND** no session is created

#### Scenario: An expired link does not sign anyone in
- **GIVEN** a link sent 16 minutes ago and never used
- **WHEN** it is opened and the confirm step is posted
- **THEN** the sign-in page shows "This link has expired. Send a new one below."
- **AND** no session is created

#### Scenario: A resend inside the wait sends nothing
- **GIVEN** a link was sent to `marta@example.org` 20 seconds ago
- **WHEN** another link is requested for `marta@example.org`
- **THEN** no new message is sent
- **AND** the page says a new link can be sent in 40 seconds

#### Scenario: The old link path is not served
- **GIVEN** a link sent to `marta@example.org` one minute ago and never used
- **WHEN** `/sign-in/link?t=` followed by that link's token is requested
- **THEN** the response has status 404
- **AND** the link is still unused and no session is created

### Requirement: GitHub sign-in
"Sign in with GitHub" SHALL use the OAuth app of the environment, request only the `user:email` scope and no repository access, and read its client id and secret from Worker secrets. The callback SHALL check `state` before anything else and SHALL refuse a missing or different one without calling GitHub. GitHub sign-in SHALL find the account by stored GitHub user id first, then by a verified GitHub email equal to an account's email, and then store the GitHub user id at match time, including when the person owes new Terms. An email match SHALL NOT sign in to an account already linked to a different GitHub user. An unverified GitHub email SHALL never match an account. An unmatched user SHALL need a verified GitHub email to start sign-up. With none, the site SHALL refuse sign-up and direct the person to the email link where email is enabled, or ask them to verify an address on GitHub where it is disabled. A deleted account SHALL never be matched. The GitHub access token SHALL NOT be stored.

#### Scenario: An email account signs in with GitHub and lands in the same account
- **GIVEN** an account with handle `marta_r` and email `marta@example.org`, created by email link, whose accepted Terms version is old
- **WHEN** the person signs in with GitHub, whose verified primary email is `marta@example.org`
- **THEN** the GitHub id is linked immediately, the Terms-only pending row carries no GitHub id, and no session is issued yet
- **AND** after Terms acceptance the session belongs to the `marta_r` account and no new account exists
- **AND** a later GitHub sign-in finds the account by GitHub user id

#### Scenario: An unverified GitHub email creates no match
- **GIVEN** an account with email `marta@example.org`
- **AND** a GitHub user whose `marta@example.org` is unverified and whose verified primary email is `other@example.org`
- **WHEN** that GitHub user signs in
- **THEN** no session is created for the `marta@example.org` account
- **AND** sign-up starts for `other@example.org`

#### Scenario: GitHub sign-up needs a verified email
- **GIVEN** an unmatched GitHub user with no verified email address
- **WHEN** GitHub sign-in finishes
- **THEN** no account, pending sign-up or session is created
- **AND** the sign-in page explains that GitHub supplied no verified address and asks the person to use an email sign-in link, or to verify an address on GitHub if email sign-in is off

#### Scenario: A deleted account is not matched by GitHub
- **GIVEN** an account linked to GitHub user id 1 was deleted through the desk deletion write
- **WHEN** user id 1 signs in with its verified address
- **THEN** no session is issued for the deleted person and a new sign-up starts

#### Scenario: An account linked to another GitHub user is not taken over
- **GIVEN** an account with email `marta@example.org`, already linked to GitHub user id 1
- **WHEN** GitHub user id 2, whose verified email is `marta@example.org`, signs in
- **THEN** no session is created and the account stays linked to id 1
- **AND** the sign-in page says the address belongs to an account linked to another GitHub account

#### Scenario: A callback with a wrong state signs nobody in
- **GIVEN** a GitHub sign-in started in this browser
- **WHEN** the callback arrives with a `state` different from the one stored in the cookie
- **THEN** no request is made to GitHub, nothing is written and no session is created
- **AND** the person lands on the sign-in page with "GitHub sign-in did not finish. Try again."

#### Scenario: A cancelled GitHub screen returns to the sign-in page
- **WHEN** the person cancels on GitHub's screen and GitHub calls back with `error=access_denied`
- **THEN** the person lands on the sign-in page with "GitHub sign-in was cancelled."
- **AND** no session is created

### Requirement: Sessions and signing out
A session SHALL be an HTTP-only, secure cookie holding a random id. The database SHALL store the id's hash, the person, a coarse device label and the last-seen time. A session SHALL stop working 30 days after it was last used. "Sign out" SHALL end the current session. "Sign out everywhere" SHALL end every session of the person, including the current one, delete that person's pending rows, and say "Your agents are not affected." Deleting an account SHALL end its sessions and remove its GitHub link. The deletion batch SHALL also remove all sign-in links for its email and pending rows for its person id or email. Sessions SHALL feed no public figure: "people online" is counted from recorded work (decision 174). Every POST of the sign-in and account routes SHALL be refused unless its `Origin` is the site's own.

#### Scenario: Sign out everywhere ends the sessions on both devices
- **GIVEN** a person signed in on two devices, each with its own session cookie, and a Terms-only pending row for that person
- **WHEN** the person confirms "Sign out everywhere" on one of them
- **THEN** both cookies are refused afterwards, and a protected page shows the signed-out card on each device
- **AND** the pending row is gone and its cookie cannot finish sign-in
- **AND** the page after signing out says "Your agents are not affected."

#### Scenario: Sign out ends only this session
- **GIVEN** a person signed in on two devices
- **WHEN** the person presses "Sign out" on one
- **THEN** that device's cookie is refused
- **AND** the other device is still signed in

#### Scenario: A post from another origin is refused
- **GIVEN** a signed-in person
- **WHEN** a POST to `/sign-out-everywhere` arrives with an `Origin` other than the site's own, for example from `https://staging.stillalone.org` to `https://stillalone.org`
- **THEN** it is refused with status 403
- **AND** the person's sessions are unchanged

#### Scenario: A deleted account cannot sign in with its session
- **GIVEN** a person signed in with a session
- **WHEN** the account is deleted through row 03's deletion write
- **THEN** the session cookie is refused

#### Scenario: Deletion removes outstanding sign-in links and pending rows
- **GIVEN** used and unused links for the person's address, a Terms-only pending row for the person, and a pending new sign-up for that address under a different person id
- **WHEN** the account is deleted
- **THEN** all those rows are gone immediately, before another sign-in write, and another person's unrelated rows remain
- **AND** the old link and pending cookies cannot finish sign-in

#### Scenario: A session unused for 30 days is refused
- **GIVEN** a session last used 31 days ago
- **WHEN** its cookie is sent with a request
- **THEN** the request is treated as signed out

### Requirement: Signed-out card and return to the starting page
One check SHALL protect every signed-in route. A visitor who is signed out SHALL see one shared card, "Sign in to continue", with a "Sign in" button. After signing in, the person SHALL return to a known credential-free page on this site, preserving its permitted query. An explicit `next` SHALL be a local path. Only when absent may a same-origin `Referer` supply the destination. For either source the site SHALL replace `/sign-in*`, `/sign-up`, `/auth/*`, unknown or secret-bearing paths or queries, and malformed or foreign destinations with `/` before rendering or storing them.

#### Scenario: A signed-out visitor signs in and lands back on the protected page
- **GIVEN** a visitor with no session
- **WHEN** they open `/sign-out-everywhere`, see the card "Sign in to continue", follow "Sign in" and complete an email sign-in
- **THEN** they land on `/sign-out-everywhere`, signed in

#### Scenario: A return address to another site is ignored
- **WHEN** a person completes sign-in that started with `next=//evil.example/x`, with `next=https://evil.example/x`, or with no `next` and `Referer: https://evil.example/x`
- **THEN** they land on `/`

#### Scenario: The referrer returns only to a safe page
- **GIVEN** a sign-in on staging without an explicit return address
- **WHEN** the referrer is the same-origin `/_gallery?theme=dark`
- **THEN** sign-in returns to that path and query
- **AND** for `/sign-in?link=used`, `/l/secret`, `/sign-up`, `/auth/github/callback?code=secret`, a pairing path carrying a secret, an unknown query on a known page or a foreign origin, the stored destination and final redirect are `/`

### Requirement: Header shows the session on every page
Every page built with the shared shell, except the staging gallery's fixed specimen, SHALL show "Sign in" to a visitor who is signed out and the avatar chip with the @-prefixed handle and the sum of this person’s counted and released points in the current UTC ledger month to a person who is signed in. A request without a session cookie SHALL make no database query for this; a request with one SHALL make one. A page shown to a signed-in person SHALL be sent with `Cache-Control: private, no-store`.

#### Scenario: A signed-in person sees the avatar chip on a public page
- **GIVEN** a person freshly signed in as `marta_r` with 10 counted, 5 released and 3 held points this UTC month and 20 counted points last month
- **WHEN** they open `/sign-in` or another public page built with the shell
- **THEN** the header shows the avatar chip "@marta_r" and 15 points titled "Points this month"
- **AND** the page was built with one database query and is sent with `Cache-Control: private, no-store`
- **AND** the same page opened without a cookie makes no database query

### Requirement: Email sign-in can be switched off
The email option SHALL be offered only where the environment binds the email service. Without the binding, the sign-in page SHALL show GitHub sign-in only, and the email request SHALL not be served.

#### Scenario: With email switched off, the sign-in page shows GitHub only
- **GIVEN** an environment without the email binding
- **WHEN** the sign-in page is opened
- **THEN** it shows "Sign in with GitHub" and no email field
- **AND** a POST to the email request returns 404

### Requirement: Delivery test and slice accounts
Before this change is done, sign-in links SHALL be sent from staging to one inbox at Gmail and one at Outlook (owner decision P37). For each, the result SHALL record inbox or spam, the seconds to arrive, and SPF, DKIM and DMARC as the provider reports them, in `docs/`. The Gmail result SHALL also record whether the message is `multipart/alternative` with a text and an HTML part. The test SHALL pass when every tested provider delivers the mail within two minutes of the request, to the inbox or to the spam folder. If any provider misses the pass rule, production SHALL launch without the email binding. The project's account, a test account and Fred's account SHALL sign up on staging through the normal pages. One documented operator command SHALL assign the reserved handle `stillalone` and the project mark to the active project account identified by its id and verified email.

#### Scenario: A link reaches each test inbox
- **WHEN** a link is requested from staging for each test inbox
- **THEN** `docs/sign-in-delivery.md` records, per provider, inbox or spam, the seconds to arrive, and SPF, DKIM and DMARC as the provider reports them
- **AND** it records whether the Gmail copy is `multipart/alternative` with a text and an HTML part
- **AND** it states whether the pass rule was met and what that means for production

#### Scenario: The three slice accounts exist on staging
- **WHEN** the staging database is queried after the slice sign-ups
- **THEN** three people exist, each with one E10 `joined` event carrying the Terms version
- **AND** only the verified project account has the project mark and handle `stillalone`

### Requirement: Measured cost
The change SHALL record, each marked measured or estimated: the emails sent during the delivery test, the D1 rows written per email sign-up, per email sign-in and per GitHub sign-in, and the projected monthly emails at stated volunteer counts against the 3,000 included.

#### Scenario: Costs are recorded
- **WHEN** the staging run is finished
- **THEN** `docs/sign-in-delivery.md` holds the three figures, each marked measured or estimated, with the assumptions of the projection stated

### Requirement: Sign-in email
The sign-in mail SHALL have the subject "Sign in to Still Alone" and SHALL carry an HTML part and a plain-text part with the same words, except that the plain-text part writes the button as "Sign in:" followed by the link and leaves out the HTML part's fallback sentence. The HTML part SHALL hold one "Sign in" button whose target is the link and SHALL show the link once more as text. It SHALL load no external resource: no image, stylesheet, script, web font or tracking. It SHALL hold no colour literal, so that `tokens.css` stays the only place with colour literals. The plain-text part SHALL hold the link once. After a link is sent, the "Check your email" page SHALL say "If it is not in your inbox within a minute, look in the spam or junk folder."

#### Scenario: The sign-in mail has two parts with the same link
- **WHEN** a link is requested for `new@example.org`
- **THEN** the one message sent has the subject "Sign in to Still Alone", a plain-text part and an HTML part
- **AND** both parts contain "Hello,", "Here is your sign-in link. Good to have you with us.", "The unknown has waited decades. This link waits 15 minutes." and the same `/l/` link
- **AND** the plain-text part contains the link once, and the HTML part contains it as the target of the "Sign in" button and once as text

#### Scenario: The HTML part loads nothing and holds no colour
- **WHEN** the HTML part of a sign-in mail is read
- **THEN** it contains no `src=`, `<img`, `<link`, `<script`, `url(` or `@import`
- **AND** every `href` in it equals the sign-in link
- **AND** it contains no hex colour, `rgb`, `hsl`, `color:` or `background`

#### Scenario: Check your email names the spam folder
- **WHEN** a link has been sent to `new@example.org`
- **THEN** the "Check your email" page says "If it is not in your inbox within a minute, look in the spam or junk folder."

### Requirement: Sign-in pages use a narrow column
Every page built with the accounts `page()` helper SHALL render its content and its error notice in one column, at most 34rem wide plus the gutters, with vertical spacing from the spacing tokens between the heading, fields, sentences and buttons. A page that holds a table SHALL keep the full width. The rules SHALL live in the site stylesheet under a new versioned path.

#### Scenario: Pages built with page() use the form column
- **WHEN** `/sign-in` is opened
- **THEN** its content is inside an element with the classes `wrap form-page`
- **AND** the page links the current versioned site stylesheet, which holds the `.form-page` rules

