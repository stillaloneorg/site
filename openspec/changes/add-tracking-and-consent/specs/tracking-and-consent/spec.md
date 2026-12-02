## ADDED Requirements

### Requirement: Only allowlisted pages can carry measurement
The Worker SHALL add the consent notice or the measurement loader only to a response to a GET request whose path is exactly one of `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark` or `/agent-setup`, whose status is 200 and whose content type is HTML, and only when `GA4_MEASUREMENT_ID` is a non-empty string. Signed-in and signed-out requests SHALL be treated alike. `/terms`, where the choice is read and changed, SHALL never carry the notice or the loader. Every other response SHALL pass unchanged. Every eligible response, whatever the cookie, SHALL carry `Cache-Control` containing `private`, and SHALL keep any `no-store` already set.

#### Scenario: Excluded paths and responses get nothing
- **GIVEN** `GA4_MEASUREMENT_ID` is a test value and the request carries `__Host-sa_consent=granted`
- **WHEN** `/l/abc`, `/pair`, `/pair/approve`, `/agents`, `/agents/me`, `/desk`, `/desk/jobs`, `/sign-in`, `/sign-up`, `/auth/github/callback`, `/terms`, `/_gallery`, `/benchmark/chart/pairs.svg`, `/health`, `/agents.txt` and `/no-such-page` are requested on staging, and a POST is sent to `/sign-up`
- **THEN** no response contains `measure.js`, an `aside.consent` element or the test value

#### Scenario: An error on an eligible path gets nothing
- **GIVEN** the test value, `__Host-sa_consent=granted`, a session cookie, and a database whose reads throw, so that the session lookup throws
- **WHEN** `/status` is requested and answers 500
- **THEN** the response contains no `measure.js` and no `aside.consent`

#### Scenario: A signed-in page is eligible and private
- **GIVEN** the test value, a valid session, and `__Host-sa_consent=granted`
- **WHEN** `/agent-setup` and `/roadmap` are requested
- **THEN** each response contains one `<script defer src="/assets/tracking/v1/measure.js"` with `data-route` equal to its path, and `Cache-Control` containing `private, no-store`

#### Scenario: No ID, no measurement
- **GIVEN** `GA4_MEASUREMENT_ID` is empty
- **WHEN** `/roadmap` and `/benchmark` are requested with no cookie and again with `__Host-sa_consent=granted`
- **THEN** no response contains the notice, `consent.css` or `measure.js`

### Requirement: Nothing third-party before consent
Before the visitor has allowed visit measurement, an eligible page SHALL start no request to another origin: no element with a `src` naming another origin, and no stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin. Ordinary links to other sites, which the visitor must click, are allowed. A visitor with no valid choice SHALL see the notice. A visitor who declined SHALL see neither the notice nor the loader. With `granted`, the page SHALL carry exactly one deferred same-origin loader, `/assets/tracking/v1/measure.js`, holding the ID and the path, and SHALL NOT itself reference `googletagmanager.com`. A missing or unknown cookie value SHALL count as no choice. An expired cookie is not sent by the browser and so also counts as no choice.

#### Scenario: A first visit shows the notice and nothing else
- **GIVEN** the test value
- **WHEN** `/about` is requested with no cookie, and again with `__Host-sa_consent=maybe`
- **THEN** each response has one `aside.consent` after `main`, a form posting to `/terms` with buttons `granted` and `denied` and a hidden `back` of `/about`, and a stylesheet link to `/assets/tracking/v1/consent.css`
- **AND** no `src` attribute and no stylesheet, preload, preconnect or DNS-prefetch `link` names another origin, and there is no `measure.js`

#### Scenario: A declined visitor gets nothing
- **GIVEN** the test value
- **WHEN** `/about` is requested with `__Host-sa_consent=denied`
- **THEN** the response has no notice, no `consent.css` and no `measure.js`, and `Cache-Control` contains `private`

#### Scenario: A consenting visitor gets one loader and no automatic third-party request
- **GIVEN** the test value
- **WHEN** `/benchmark?model=x` is requested with `__Host-sa_consent=granted`
- **THEN** the response has one `measure.js` script with `defer`, `data-id` equal to the test value and `data-route="/benchmark"`, no notice, and no `src` or stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin
- **AND** on `/roadmap` with the same cookie the film still shows its local poster and no `youtube` URL in any `src`

### Requirement: The choice is a form post to the Terms address
`POST /terms` SHALL accept `choice` = `granted` or `denied` with the account POST guards (same-origin check, `no-store`), whether or not a measurement ID is configured. It SHALL set `__Host-sa_consent` to the choice for 180 days, Secure, SameSite=Lax and Path=/. The cookie SHALL NOT be HttpOnly, so that the loader can recheck it. On `denied` it SHALL also expire the request cookies `_ga` and `_ga_` followed by the measurement ID without its `G-` prefix, when present. It SHALL answer 303 to `back` when `back` is an eligible path, ignoring any query or fragment, and to `/terms#cookie-choices` otherwise. Any other `choice` SHALL answer 400 and set nothing. Neither a GET nor a POST of `/terms` SHALL record an acceptance of the Terms.

#### Scenario: Allowing and returning
- **WHEN** a same-origin form posts `choice=granted` and `back=/benchmark?model=x`
- **THEN** the reply is 303 to `/benchmark` and sets `__Host-sa_consent=granted` with `Max-Age=15552000`, `Secure`, `SameSite=Lax` and `Path=/`, without `HttpOnly`
- **AND** no Terms acceptance is written

#### Scenario: Declining clears Google's cookies
- **GIVEN** a measurement ID `G-ABC123` and a request carrying `_ga=GA1.1.1`, `_ga_ABC123=GS1.1` and `_gat_other=1`
- **WHEN** it posts `choice=denied` and `back=/l/token`
- **THEN** the reply is 303 to `/terms#cookie-choices`, sets `__Host-sa_consent=denied`, expires `_ga` and `_ga_ABC123` with `Max-Age=0`, and leaves `_gat_other` alone

#### Scenario: A cross-site post or an unknown choice changes nothing
- **WHEN** a post with a foreign `Origin` sends `choice=granted`, and a same-origin post sends `choice=yes`
- **THEN** the first reply is 403, the second is 400, and neither sets a cookie

### Requirement: The choice can be read and changed on the privacy page
`/terms` SHALL contain, inside `section#privacy`, an element with `id="cookie-choices"`. Beside it the page SHALL state the saved choice ("Visit measurement is allowed.", "Visit measurement is declined." or "You have not chosen.") and hold the two-button form, which works without JavaScript and is shown whether or not a measurement ID is configured. The privacy text SHALL:

- list `__Host-sa_consent` and Google Analytics's cookies, with their lifetimes and the condition that Google's are set only after consent;
- say what a page view sends and what is never sent;
- say who is responsible for the data, as decision 208 records it, pending the lawyer;
- say that declining stops future measurement but does not recall what was already sent;
- name the contact address for requests.

It SHALL keep the film paragraph, which says the poster is local and Play loads YouTube whatever the measurement choice. The accepted Terms text and its version SHALL NOT change.

#### Scenario: The privacy page shows the saved choice
- **WHEN** `/terms` is requested with `__Host-sa_consent=denied`, and again with no cookie, and again with `granted` and a measurement ID configured
- **THEN** the first says "Visit measurement is declined." and the second "You have not chosen.", and each contains `id="cookie-choices"`, a form posting to `/terms`, `__Host-sa_consent`, `_ga` and "YouTube"
- **AND** the third contains no `measure.js`

### Requirement: The loader starts GA4 after paint with a fixed page view
`measure.js` SHALL wait for the page's `load` event and two animation frames, which do not run in a hidden tab. Immediately before starting, it SHALL recheck that `document.cookie` still holds `__Host-sa_consent=granted` and that `location.pathname` equals `data-route`, and stop if either fails. It SHALL then configure GA4 once, with:

- `page_location` = origin + `data-route`;
- `page_title` = `data-route`;
- an empty `page_referrer`;
- host-only cookies of 180 days;
- Google signals and ad personalisation off.

Only after that SHALL it append Google's `gtag.js` for `data-id`. `measure.js` itself SHALL push no other command or event; what Google's script sends on its own is checked on real requests (design D-5). The page SHALL work unchanged when this script or Google's fails to load.

#### Scenario: The loader sends only the fixed route, once, and rechecks the choice
- **GIVEN** `measure.js` run against a fake `document` and `window` at `https://example.test/benchmark?model=x#top` with `data-route="/benchmark"`, a referrer, and `load` and `requestAnimationFrame` driven by the test
- **WHEN** `load` fires and two frames pass with `document.cookie` holding `__Host-sa_consent=granted`
- **THEN** `dataLayer` holds one `config` call whose `page_location` is `https://example.test/benchmark`, `page_title` is `/benchmark`, `page_referrer` is empty and `cookie_domain` is `none`, and one script whose `src` begins `https://www.googletagmanager.com/gtag/js?id=` is appended only after the second frame
- **AND** when the cookie reads `denied` by the second frame, nothing is pushed and no script is appended
