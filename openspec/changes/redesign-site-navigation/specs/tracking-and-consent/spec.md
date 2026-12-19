## MODIFIED Requirements

### Requirement: Every page a person browses can carry measurement, except the secret-link pages
A path SHALL be *eligible* unless it is `/l` or `/pair` or starts with either followed by `/`, or is exactly `/sign-in/confirm`, or is left out by another capability's requirement (the left-out lists of `eligiblePath()` in `src/tracking/consent.tsx`), in every country. The Worker SHALL add the consent notice or the measurement loader only to a response to a GET request on an eligible path whose content type is HTML and whose status is 200, 404 or 500, and only when `GA4_MEASUREMENT_ID` or `CLARITY_PROJECT_ID` is a non-empty string; such a response is an *eligible page*. Every other response SHALL pass unchanged. Signed-in and signed-out requests SHALL be treated alike. The notice SHALL appear only on an eligible page with status 200, requested from a consent region (requirement "The notice is asked only in consent regions"), that is not `/terms` and does not send `Referrer-Policy: no-referrer`; every other eligible page SHALL carry at most the loader. The notice's hidden `back` SHALL be the request path with its query. On a 200 page the loader's `data-route` SHALL be the request path. On a 404 or 500 page the loader SHALL be added only when GA4 is on, with `data-label` equal to `/404` or `/500`, `data-ga`, `data-default="on"` only outside the consent regions, and no `data-route` or `data-clarity`, and the response SHALL hold the requested path or query nowhere. Every eligible page, whatever the cookies and the country, SHALL carry `Cache-Control` containing `private`, and SHALL keep any `no-store` already set. Every route registered for GET or for all methods whose path has a parameter or a wildcard SHALL either be left out by name or be named, with its reason, in the test suite's reviewed list, so that a route carrying a secret in its address cannot be measured by default.

#### Scenario: Pages a person browses carry measurement
- **GIVEN** both vars hold test values
- **WHEN** `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/benchmark`, `/progress`, `/take-part`, `/sign-in`, `/dashboard` and `/agent-setup` are requested signed out with `__Host-sa_analytics=granted` and `__Host-sa_recordings=granted`, `/sign-up` with a pending sign-up and the same cookies, and `/sign-out-everywhere` signed in with the same cookies
- **THEN** each response is 200 with one `<script defer src="/assets/tracking/v4/measure.js"` whose `data-route` is the request path, with `data-ga` and `data-clarity`, no `data-label` and no notice
- **AND** the same requests with no choice cookie each carry one `aside.consent` whose hidden `back` is the request path, except `/terms`, which carries no notice
- **AND** `/sign-in?next=%2Fpair%2Fapprove` with no choice cookie carries a notice whose hidden `back` is `/sign-in?next=%2Fpair%2Fapprove`
- **AND** none of these responses sends `Referrer-Policy: no-referrer`

#### Scenario: Secret-link pages and things that are not pages get nothing
- **GIVEN** both vars hold test values and both choice cookies are `granted`
- **WHEN** `/l/abc`, `/l/`, `/pair?t=abc`, `/pair/approve`, `/pair/approve?link=expired`, `/agents/me`, `/desk/scan`, `/benchmark/chart/pairs.svg`, `/health`, `/agents.txt` and `/auth/github/callback` are requested, `/sign-in/confirm` is requested with a valid sign-in link cookie and answers 200 HTML, and POSTs are sent to `/sign-in`, `/sign-up` and `/agent-setup`
- **THEN** no response contains `measure.js`, an `aside.consent` element or either test value
- **AND** the same holds with no choice cookie, and with `cf.country` `BR` and no choice cookie
- **AND** `/account`, which another capability leaves out, requested signed in with `cf.country` `BR` and no choice cookie, contains no `measure.js` and no `aside.consent`

#### Scenario: Error pages are counted under a fixed label, without the path or a notice
- **GIVEN** both vars hold test values
- **WHEN** `/no-such-page/zq7mail@example.org?t=zq7token` (404) and, with a session cookie and a database whose reads throw, `/status?x=zq7mail` (500) are requested with both choice cookies `granted`
- **THEN** each response carries one `v4` loader with `data-label` equal to `/404` or `/500` respectively and `data-ga`, no `data-route`, no `data-clarity` and no `aside.consent`
- **AND** neither response contains `no-such-page`, `zq7mail` or `zq7token`
- **AND** with only `__Host-sa_recordings=granted`, neither response carries the loader
- **AND** each keeps `Referrer-Policy: no-referrer` and carries `Cache-Control: private, no-store`
- **AND** with no choice cookie neither response carries the notice or the loader

#### Scenario: A page that sends no-referrer never gets the notice
- **GIVEN** both vars hold test values and an app that mounts the measurement middleware before a GET route answering 200 HTML with `Referrer-Policy: no-referrer`
- **WHEN** that route is requested with no choice cookie, and again with both cookies `granted`
- **THEN** the first response has no `aside.consent` and no loader, and the second has the loader and no `aside.consent`

#### Scenario: Signed-in pages are eligible and private
- **GIVEN** both test values, a valid session, and both cookies `granted`
- **WHEN** `/dashboard`, `/agent-setup` and `/roadmap` are requested
- **THEN** each response contains one `v4` loader with `data-route` equal to its path and `data-ga` and `data-clarity` equal to the test values, and `Cache-Control` containing `private, no-store`

#### Scenario: Personal figures are masked from recordings
- **GIVEN** both test values, a signed-in person with agents, lines Review can offer and points this month, and both cookies `granted`
- **WHEN** `/take-part` and `/roadmap` are requested
- **THEN** Take part's pill and status line, and on both pages the avatar menu with its head and the compact panel's handle line, carry `data-private`
- **AND** `/roadmap` has no pill
- **AND** with every `data-private` element removed, neither header holds the handle, the points figure or the count of lines, and Take part holds no status line

#### Scenario: Pages without a cache header become private
- **GIVEN** both test values
- **WHEN** `/` and `/benchmark` are requested signed out with no cookie, and again with both cookies `denied`
- **THEN** each response carries `Cache-Control: private, no-cache`
- **AND** `/sign-in` carries `Cache-Control: private, no-store`

#### Scenario: No IDs, no measurement
- **GIVEN** both vars are empty
- **WHEN** `/`, `/roadmap`, `/benchmark`, `/sign-in` and `/no-such-page` are requested with no cookie and again with both cookies `granted`
- **THEN** no response contains the notice or `measure.js`
- **AND** `/` carries the `Cache-Control` its own route sets (`private, no-cache`), unchanged by this capability

#### Scenario: A route with a parameter must be left out or reviewed
- **GIVEN** the routes registered on the app for GET or for all methods
- **WHEN** the route check runs
- **THEN** every route whose path has `:` or `*` is either left out by name (`/l/:token`) or in the reviewed list of `test/tracking.test.ts`, each with its reason
- **AND** the same check, given the registered routes plus a GET route `/x/:token`, fails and names `/x/:token`
