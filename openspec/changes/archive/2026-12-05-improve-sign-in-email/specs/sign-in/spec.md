## ADDED Requirements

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

## MODIFIED Requirements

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
