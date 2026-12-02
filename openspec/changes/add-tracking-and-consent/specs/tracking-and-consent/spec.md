## ADDED Requirements

### Requirement: Only allowlisted pages can carry measurement
The Worker SHALL add the consent notice or the measurement loader only to a response to a GET request whose path is exactly one of `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/benchmark`, `/analytics` or `/agent-setup`, whose status is 200 and whose content type is HTML, and only when `GA4_MEASUREMENT_ID` is a non-empty string. Signed-in and signed-out requests SHALL be treated alike. Every other response SHALL pass unchanged.

#### Scenario: Excluded paths and responses get nothing
- **GIVEN** `GA4_MEASUREMENT_ID` is `G-TEST000000` and the request carries `__Host-sa_consent=granted`
- **WHEN** `/l/abc`, `/pair`, `/agents/me`, `/desk/jobs`, `/sign-in`, `/_gallery`, `/benchmark/chart/pairs.svg`, `/no-such-page` and a POST to `/sign-up` are requested on staging
- **THEN** none of the responses contains `consent`, `measure.js` or `G-TEST000000`

#### Scenario: A signed-in page is eligible
- **GIVEN** `GA4_MEASUREMENT_ID` is `G-TEST000000`, a valid session, and `__Host-sa_consent=granted`
- **WHEN** `/agent-setup` and `/roadmap` are requested
- **THEN** each response contains one `<script defer src="/assets/tracking/v1/measure.js"` with `data-route` equal to its path

#### Scenario: No ID, no measurement
- **GIVEN** `GA4_MEASUREMENT_ID` is empty
- **WHEN** `/roadmap` is requested with no cookie and again with `__Host-sa_consent=granted`
- **THEN** neither response contains the notice or `measure.js`, and both equal the response without this middleware

### Requirement: Nothing third-party before consent
Before the visitor has allowed visit measurement, an eligible page SHALL contain no URL of another origin, no preconnect, no DNS prefetch and no script that starts a request to another origin. A visitor with no valid choice SHALL see the notice. A visitor who declined SHALL see neither the notice nor the loader. With `granted`, the page SHALL contain exactly one deferred same-origin loader, `/assets/tracking/v1/measure.js`, carrying the ID and the path, and SHALL NOT itself reference `googletagmanager.com`. A missing, malformed or unknown cookie value SHALL count as no choice.

#### Scenario: A first visit shows the notice and nothing else
- **GIVEN** `GA4_MEASUREMENT_ID` is `G-TEST000000`
- **WHEN** `/about` is requested with no cookie, and again with `__Host-sa_consent=maybe`
- **THEN** each response has one `aside.consent` after `main`, a form posting to `/terms` with buttons `granted` and `denied` and a hidden `back` of `/about`, and a link to `/assets/tracking/v1/consent.css`
- **AND** no `src`, `href` or `content` attribute in the page names another origin, and the page has no `measure.js`

#### Scenario: A declined visitor gets nothing
- **WHEN** `/about` is requested with `__Host-sa_consent=denied`
- **THEN** the response has no notice, no `consent.css` and no `measure.js`

#### Scenario: A consenting visitor gets one loader and no third-party URL
- **WHEN** `/benchmark?model=x#top` is requested with `__Host-sa_consent=granted`
- **THEN** the response has one `measure.js` script with `defer`, `data-id="G-TEST000000"` and `data-route="/benchmark"`, no notice, and no URL of another origin

### Requirement: The choice is a form post to the Terms address
`POST /terms` SHALL accept `choice` = `granted` or `denied` with the account POST guards (same-origin check, `no-store`). It SHALL set `__Host-sa_consent` to the choice for 180 days, HttpOnly, Secure, SameSite=Lax, Path=/. On `denied` it SHALL also expire every request cookie whose name starts with `_ga`. It SHALL answer 303 to `back` when `back` is an eligible path, ignoring any query or fragment, and to `/terms#cookie-choices` otherwise. Any other `choice` SHALL answer 400 and set nothing. A GET of `/terms` SHALL record no choice.

#### Scenario: Allowing and returning
- **WHEN** a same-origin form posts `choice=granted` and `back=/benchmark?model=x`
- **THEN** the reply is 303 to `/benchmark` and sets `__Host-sa_consent=granted` with `Max-Age=15552000`, `HttpOnly`, `Secure`, `SameSite=Lax` and `Path=/`

#### Scenario: Declining clears Google's cookies
- **GIVEN** a request carrying `_ga=GA1.1.1` and `_ga_ABC=GS1.1`
- **WHEN** it posts `choice=denied` and `back=/l/token`
- **THEN** the reply is 303 to `/terms#cookie-choices`, sets `__Host-sa_consent=denied`, and expires `_ga` and `_ga_ABC` with `Max-Age=0`

#### Scenario: A cross-site post or an unknown choice changes nothing
- **WHEN** a post with a foreign `Origin` sends `choice=granted`, and a same-origin post sends `choice=yes`
- **THEN** the first reply is 403, the second is 400, and neither sets a cookie

### Requirement: The choice can be read and changed on the privacy page
`/terms` SHALL contain, inside `section#privacy`, an element with `id="cookie-choices"`. Beside it the page SHALL state the saved choice ("Visit measurement is allowed.", "Visit measurement is declined." or "You have not chosen.") and hold the two-button form, which works without JavaScript. The privacy text SHALL list `__Host-sa_consent` and Google Analytics's `_ga` cookies with their lifetimes and the condition that Google's are set only after consent. It SHALL describe what a page view sends and what is never sent. It SHALL keep the film paragraph, which says the poster is local and Play loads YouTube whatever the measurement choice. The accepted Terms text and its version SHALL NOT change.

#### Scenario: The privacy page shows the saved choice
- **WHEN** `/terms` is requested with `__Host-sa_consent=denied`, and again with no cookie
- **THEN** the first says "Visit measurement is declined." and the second "You have not chosen.", and both contain `id="cookie-choices"`, a form posting to `/terms`, `__Host-sa_consent`, `_ga` and "YouTube"

### Requirement: The loader starts GA4 after paint with a fixed page view
`measure.js` SHALL wait for the page's `load` event and two animation frames, then configure GA4 with `page_location` = origin + `data-route`, `page_title` = `data-route`, an empty `page_referrer`, host-only cookies of 180 days, and Google signals and ad personalisation off. Only then SHALL it append Google's `gtag.js` for `data-id`. It SHALL send no other event. The page SHALL work unchanged when the script or Google's script fails to load.

#### Scenario: The loader sends only the fixed route
- **GIVEN** `measure.js` run in a test document at `https://example.test/benchmark?model=x#top` with `data-route="/benchmark"`, with a referrer, and with `requestAnimationFrame` and `load` driven by the test
- **WHEN** `load` fires and two frames pass
- **THEN** `dataLayer` holds one `config` call whose `page_location` is `https://example.test/benchmark`, `page_title` is `/benchmark`, `page_referrer` is empty and `cookie_domain` is `none`
- **AND** one script with `src` beginning `https://www.googletagmanager.com/gtag/js?id=` is appended only after the second frame
