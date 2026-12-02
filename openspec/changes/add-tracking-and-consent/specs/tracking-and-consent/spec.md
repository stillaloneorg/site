## ADDED Requirements

### Requirement: Only allowlisted pages can carry measurement
The Worker SHALL add the consent notice or the measurement loader only to a response to a GET request whose path is exactly one of `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark` or `/agent-setup`, whose status is 200 and whose content type is HTML, and only when `GA4_MEASUREMENT_ID` or `CLARITY_PROJECT_ID` is a non-empty string. Signed-in and signed-out requests SHALL be treated alike. `/terms`, where the choices are read and changed, SHALL never carry the notice or the loader. Every other response SHALL pass unchanged. Every eligible response, whatever the cookies, SHALL carry `Cache-Control` containing `private`, and SHALL keep any `no-store` already set.

#### Scenario: Excluded paths and responses get nothing
- **GIVEN** both vars hold test values and the request carries `__Host-sa_analytics=granted` and `__Host-sa_recordings=granted`
- **WHEN** `/l/abc`, `/pair`, `/pair/approve`, `/agents`, `/agents/me`, `/desk`, `/desk/jobs`, `/sign-in`, `/sign-up`, `/auth/github/callback`, `/terms`, `/_gallery`, `/benchmark/chart/pairs.svg`, `/health`, `/agents.txt` and `/no-such-page` are requested on staging, and a POST is sent to `/sign-up`
- **THEN** no response contains `measure.js`, an `aside.consent` element or either test value

#### Scenario: An error on an eligible path gets nothing
- **GIVEN** both test values, both cookies `granted`, a session cookie, and a database whose reads throw, so that the session lookup throws
- **WHEN** `/status` is requested and answers 500
- **THEN** the response contains no `measure.js` and no `aside.consent`

#### Scenario: A signed-in page is eligible and private
- **GIVEN** both test values, a valid session, and both cookies `granted`
- **WHEN** `/agent-setup` and `/roadmap` are requested
- **THEN** each response contains one `<script defer src="/assets/tracking/v1/measure.js"` with `data-route` equal to its path, and `Cache-Control` containing `private, no-store`

#### Scenario: No IDs, no measurement
- **GIVEN** both vars are empty
- **WHEN** `/roadmap` and `/benchmark` are requested with no cookie and again with both cookies `granted`
- **THEN** no response contains the notice, `consent.css` or `measure.js`

### Requirement: Each tool follows only its own choice
Each tool SHALL be offered and loaded only when its own var is set, and SHALL be loaded only when its own cookie reads `granted`: GA4 with `GA4_MEASUREMENT_ID` and `__Host-sa_analytics`, Clarity with `CLARITY_PROJECT_ID` and `__Host-sa_recordings`. A missing or unknown cookie value SHALL count as no choice. The notice SHALL show when at least one configured tool has no choice, and SHALL offer every configured tool and no other. The loader SHALL be added once when at least one configured tool is granted, with `data-ga` only when GA4 is granted and `data-clarity` only when Clarity is granted. One tool's var or cookie SHALL NOT change what the other tool gets. Before a tool is granted, an eligible page SHALL start no request to another origin: no element with a `src` naming another origin, and no stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin. Ordinary links to other sites, which the visitor must click, are allowed. The page SHALL NOT itself reference a vendor's address.

#### Scenario: Every combination of the two choices
- **GIVEN** both test values
- **WHEN** `/about` is requested with each combination of `__Host-sa_analytics` and `__Host-sa_recordings`, each absent, `granted`, `denied` or `maybe`
- **THEN** the response has the notice exactly when either cookie is absent or `maybe`, and has `measure.js` exactly when either is `granted`, as in this table (absent and `maybe` behave alike):

  | analytics | recordings | notice | loader | `data-ga` | `data-clarity` |
  | --- | --- | --- | --- | --- | --- |
  | absent | absent | yes | no | no | no |
  | absent | granted | yes | yes | no | yes |
  | absent | denied | yes | no | no | no |
  | granted | absent | yes | yes | yes | no |
  | granted | granted | no | yes | yes | yes |
  | granted | denied | no | yes | yes | no |
  | denied | absent | yes | no | no | no |
  | denied | granted | no | yes | no | yes |
  | denied | denied | no | no | no | no |

- **AND** a notice is one `aside.consent` after `main` with a form posting to `/terms`, an `offer` and an unticked box for each tool whose cookie is not `granted`, a ticked box for each that is, the buttons "Save choices" and "Decline both", a hidden `back` of `/about`, and a stylesheet link to `/assets/tracking/v1/consent.css`
- **AND** no response has a `src` attribute or a stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin, and none contains `googletagmanager.com` or `clarity.ms`

#### Scenario: Only configured tools are offered and loaded
- **GIVEN** `GA4_MEASUREMENT_ID` is a test value and `CLARITY_PROJECT_ID` is empty
- **WHEN** `/about` is requested with no cookie, then with `__Host-sa_analytics=denied` and no recordings cookie, then with both cookies `granted`
- **THEN** the first shows a notice offering analytics only, the second shows no notice and no loader, and the third has a loader with `data-ga` and no `data-clarity`
- **AND** with the vars swapped, the same requests give a notice offering recordings only, then a notice offering recordings only, then a loader with `data-clarity` and no `data-ga`

#### Scenario: A consenting visitor gets one loader with the path only
- **GIVEN** both test values and both cookies `granted`
- **WHEN** `/benchmark?model=x` is requested
- **THEN** the response has one `measure.js` script with `defer`, `data-route="/benchmark"`, `data-ga` and `data-clarity` equal to the test values, and no notice
- **AND** on `/roadmap` with the same cookies the film still shows its local poster and no `youtube` URL in any `src`

### Requirement: The choices are a form post to the Terms address
`POST /terms` SHALL accept, with the account POST guards (same-origin check, `no-store`) and whether or not a var is set: `offer`, repeated, naming `analytics` or `recordings`; checkboxes `analytics` and `recordings` whose only value is `granted`; `decline`; and `back`. For each offered tool it SHALL set that tool's cookie to `granted` when its box was ticked and `decline` is absent, and to `denied` otherwise, and SHALL leave a tool that was not offered unchanged. Each cookie SHALL last 180 days, with Secure, SameSite=Lax and Path=/, and SHALL NOT be HttpOnly, so that the loader can recheck it. When analytics is set to `denied` it SHALL expire the request cookies `_ga` and `_ga_` followed by the GA4 ID without its `G-` prefix; when recordings is set to `denied` it SHALL expire `_clck` and `_clsk`, host-only and for the request's host; it SHALL expire no other cookie. It SHALL answer 303 to `back` when `back` is an eligible path, ignoring any query or fragment, and to `/terms#cookie-choices` otherwise. No `offer`, an unknown `offer`, or a box value other than `granted` SHALL answer 400 and set nothing. Neither a GET nor a POST of `/terms` SHALL record an acceptance of the Terms.

#### Scenario: Allowing one tool and returning
- **WHEN** a same-origin form posts `offer=analytics`, `offer=recordings`, `recordings=granted` and `back=/benchmark?model=x`
- **THEN** the reply is 303 to `/benchmark`, sets `__Host-sa_recordings=granted` and `__Host-sa_analytics=denied`, each with `Max-Age=15552000`, `Secure`, `SameSite=Lax` and `Path=/`, without `HttpOnly`
- **AND** no Terms acceptance is written

#### Scenario: A tool that was not offered keeps its choice
- **GIVEN** a request carrying `__Host-sa_recordings=granted`
- **WHEN** it posts `offer=analytics` and `analytics=granted`
- **THEN** the reply sets `__Host-sa_analytics=granted` and sets no `__Host-sa_recordings` cookie

#### Scenario: Declining both clears only the tools' own cookies
- **GIVEN** a GA4 ID `G-ABC123` and a request carrying `_ga=GA1.1.1`, `_ga_ABC123=GS1.1`, `_clck=x`, `_clsk=y` and `_gat_other=1`
- **WHEN** it posts `offer=analytics`, `offer=recordings`, `analytics=granted`, `decline=both` and `back=/l/token`
- **THEN** the reply is 303 to `/terms#cookie-choices`, sets both choice cookies to `denied`, expires `_ga`, `_ga_ABC123`, `_clck` and `_clsk` with `Max-Age=0`, and leaves `_gat_other` alone

#### Scenario: A cross-site post or a malformed form changes nothing
- **WHEN** a post with a foreign `Origin` sends `offer=analytics` and `analytics=granted`, a same-origin post sends `offer=ads`, and a same-origin post sends `offer=analytics` and `analytics=yes`
- **THEN** the first reply is 403, the others are 400, and none sets a cookie

### Requirement: The choices can be read and changed on the privacy page
`/terms` SHALL contain, inside `section#privacy`, an element with `id="cookie-choices"`. Beside it the page SHALL state each saved choice (allowed, declined or not chosen) and hold the form offering both tools with their boxes ticked as saved, which works without JavaScript and is shown whether or not a var is set. The privacy text SHALL:

- list `__Host-sa_analytics`, `__Host-sa_recordings`, Google Analytics's cookies and Microsoft Clarity's cookies, with their lifetimes and the condition that each vendor's are set only after its own consent;
- say what a page view sends to Google and what a recording sends to Microsoft, that all text and inputs are hidden from recordings, and what is never sent;
- say who is responsible for the data, as decision 208 records it, pending the lawyer;
- say that declining stops that tool's future measurement but does not recall what was already sent;
- name the contact address for requests.

It SHALL keep the film paragraph, which says the poster is local and Play loads YouTube whatever the measurement choices. The accepted Terms text and its version SHALL NOT change.

#### Scenario: The privacy page shows each saved choice
- **WHEN** `/terms` is requested with `__Host-sa_analytics=denied` and no recordings cookie, and again with both cookies `granted` and both vars set
- **THEN** the first states that counting is declined and recording is not chosen, the second that both are allowed with both boxes ticked
- **AND** each contains `id="cookie-choices"`, a form posting to `/terms`, both cookie names, `_ga`, `_clck` and "YouTube", and the second contains no `measure.js`

### Requirement: The loader starts each granted tool after paint
`measure.js` SHALL wait for the page's `load` event and two animation frames, which do not run in a hidden tab, and SHALL run once. It SHALL stop if `location.pathname` differs from `data-route`. For each tool with an attribute, it SHALL recheck that tool's own cookie in `document.cookie` immediately before starting it, and skip that tool unless it reads `granted`.

For GA4 it SHALL configure GA4 once and only then append Google's `gtag.js` for `data-ga`, with:

- `page_location` = origin + `data-route`, `page_title` = `data-route`, an empty `page_referrer`;
- host-only cookies of 180 days;
- Google signals and ad personalisation off.

For Clarity it SHALL skip when `location.search` or `location.hash` is not empty or `document.referrer` contains `?` or `#`. Otherwise it SHALL first set `data-clarity-mask="true"` on the root element and give Clarity's consent call, and only then append Clarity's tag for `data-clarity`.

After starting a tool it SHALL reload the page when, on `pageshow` or on the tab becoming visible, that tool's cookie no longer reads `granted`. `measure.js` itself SHALL push no other command or event; what each vendor's script sends on its own is checked on real requests (design D-5). The page SHALL work unchanged when any of these scripts fails to load.

#### Scenario: GA4 gets only the fixed route, once, and rechecks its own choice
- **GIVEN** `measure.js` run against a fake `document` and `window` at `https://example.test/benchmark?model=x#top` with `data-route="/benchmark"`, `data-ga` set, no `data-clarity`, a referrer, and `load` and `requestAnimationFrame` driven by the test
- **WHEN** `load` fires and two frames pass with `__Host-sa_analytics=granted`
- **THEN** `dataLayer` holds one `config` call whose `page_location` is `https://example.test/benchmark`, `page_title` is `/benchmark`, `page_referrer` is empty and `cookie_domain` is `none`, and one script whose `src` begins `https://www.googletagmanager.com/gtag/js?id=` is appended only after the second frame
- **AND** when the analytics cookie reads `denied` by the second frame, nothing is pushed and no script is appended, whatever the recordings cookie reads

#### Scenario: Clarity starts masked, only on a clean address
- **GIVEN** `measure.js` with `data-route="/about"`, `data-clarity` set and no `data-ga`, at `https://example.test/about` with an empty referrer and `__Host-sa_recordings=granted`
- **WHEN** `load` fires and two frames pass
- **THEN** the root element carries `data-clarity-mask="true"` and the consent call is queued before one script whose `src` begins `https://www.clarity.ms/tag/` is appended
- **AND** at `/about?x=1`, at `/about#x`, with the referrer `https://example.test/sign-in?next=/about`, or with the recordings cookie reading `denied` while the analytics cookie reads `granted`, no Clarity script is appended and the root carries no mask attribute

#### Scenario: Withdrawal stops a running tool in an open or restored tab
- **GIVEN** the loader has started Clarity
- **WHEN** the recordings cookie changes to `denied` and the test fires `visibilitychange` with the page visible, and again a `pageshow` with `persisted`
- **THEN** each time the page is reloaded
- **AND** when only the analytics cookie changes, a page that started only Clarity is not reloaded
