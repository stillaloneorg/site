## MODIFIED Requirements

### Requirement: Only allowlisted pages can carry measurement
The Worker SHALL add the consent notice or the measurement loader only to a response to a GET request whose path is exactly one of `/`, `/work`, `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark` or `/agent-setup`, whose status is 200 and whose content type is HTML, and only when `GA4_MEASUREMENT_ID` or `CLARITY_PROJECT_ID` is a non-empty string. Signed-in and signed-out requests SHALL be treated alike. `/terms`, where the choices are read and changed, and `/work/practice`, whose address holds the exercise, SHALL never carry the notice or the loader. Every other response SHALL pass unchanged. Every eligible response, whatever the cookies, SHALL carry `Cache-Control` containing `private`, and SHALL keep any `no-store` already set.

#### Scenario: Excluded paths and responses get nothing
- **GIVEN** both vars hold test values and the request carries `__Host-sa_analytics=granted` and `__Host-sa_recordings=granted`
- **WHEN** `/l/abc`, `/pair`, `/pair/approve`, `/agents`, `/agents/me`, `/desk`, `/desk/jobs`, `/sign-in`, `/sign-up`, `/auth/github/callback`, `/terms`, `/work/practice`, `/_gallery`, `/benchmark/chart/pairs.svg`, `/health`, `/agents.txt` and `/no-such-page` are requested on staging, and a POST is sent to `/sign-up`
- **THEN** no response contains `measure.js`, an `aside.consent` element or either test value

#### Scenario: An error on an eligible path gets nothing
- **GIVEN** both test values, both cookies `granted`, a session cookie, and a database whose reads throw, so that the session lookup throws
- **WHEN** `/status` is requested and answers 500
- **THEN** the response contains no `measure.js` and no `aside.consent`

#### Scenario: A signed-in page is eligible and private
- **GIVEN** both test values, a valid session, and both cookies `granted`
- **WHEN** `/agent-setup`, `/roadmap`, `/` and `/work` are requested
- **THEN** each response contains one `<script defer src="/assets/tracking/v1/measure.js"` with `data-route` equal to its path, and `Cache-Control` containing `private, no-store`

#### Scenario: No IDs, no measurement
- **GIVEN** both vars are empty
- **WHEN** `/roadmap` and `/benchmark` are requested with no cookie and again with both cookies `granted`
- **THEN** no response contains the notice or `measure.js`
