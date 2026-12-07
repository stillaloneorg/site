## ADDED Requirements

### Requirement: The notice is asked only in consent regions
The Worker SHALL decide on the server, from Cloudflare's `request.cf.country`, whether a request comes from a *consent region*. One constant in `src/tracking/consent.tsx` SHALL hold the consent regions as ISO 3166-1 alpha-2 codes:

- the European Union: AT, BE, BG, CY, CZ, DE, DK, EE, ES, FI, FR, GR, HR, HU, IE, IT, LT, LU, LV, MT, NL, PL, PT, RO, SE, SI, SK;
- EU regions with a code of their own: AX, GF, GP, MF, MQ, RE, YT;
- the rest of the EEA: IS, LI, NO;
- the United Kingdom: GB;
- Switzerland: CH;
- Svalbard and Jan Mayen: SJ, because Jan Mayen is in the EEA and the code cannot tell the two apart.

A request SHALL count as from a consent region when its country is in that constant, and also when the country is missing, is not two capital letters, or is `XX`; so `T1` (Tor) and a request without `cf` are consent regions. No other location source (an IP lookup, `Accept-Language`, a time zone) SHALL be used. In this capability's scenarios a request that names no country carries no `cf`, and so comes from a consent region.

A configured tool SHALL be *on* for a request when its own cookie reads `granted`, or when the request is not from a consent region and the cookie holds no choice (absent or an unknown value). A `denied` cookie SHALL keep the tool off everywhere. Outside the consent regions the notice SHALL NOT be shown. There, the loader SHALL carry `data-default="on"`; in a consent region it SHALL NOT. Where another capability allows the measurement loader "for a visitor who allowed at least one measurement tool", a tool that is on under this requirement SHALL count as allowed.

The HTML differs by country, so caching SHALL stay per visitor:
- every eligible page keeps `Cache-Control` containing `private`, so no shared cache stores it;
- the Worker SHALL NOT put an eligible page in the Cache API;
- no `Vary` header is added for the country.

A page restored from the browser's back/forward cache keeps the decision of the request that loaded it; every new request is decided afresh.

With both IDs empty, the country SHALL change nothing.

#### Scenario: Outside the consent regions both tools start without a notice
- **GIVEN** both vars hold test values
- **WHEN** `/about` is requested with no choice cookie and `cf.country` set in turn to `BR`, `US` and `IN`
- **THEN** each response has no `aside.consent` and one `<script defer src="/assets/tracking/v4/measure.js"` with `data-route="/about"`, `data-ga`, `data-clarity` and `data-default="on"`
- **AND** each carries `Cache-Control: private, no-cache` and no `Vary` naming a country header

#### Scenario: Consent regions and unknown countries are asked first
- **GIVEN** both vars hold test values
- **WHEN** `/about` is requested with no choice cookie and `cf.country` set in turn to `DE`, `FR`, `GB`, `CH`, `NO`, `RE`, `SJ`, `XX` and `T1`, and once with no `cf`
- **THEN** each response carries one `aside.consent` offering both tools and no loader
- **AND** with both cookies `granted`, each carries one `v3` loader with `data-ga` and `data-clarity` and without `data-default`

#### Scenario: A saved choice holds in every country
- **GIVEN** both vars hold test values and `cf.country` is `BR`
- **WHEN** `/about` is requested with `__Host-sa_analytics=denied` and no recordings cookie, again with both cookies `denied`, and again with `__Host-sa_analytics=maybe` and `__Host-sa_recordings=granted`
- **THEN** the first has no notice and a loader with `data-clarity`, `data-default="on"` and no `data-ga`; the second has neither notice nor loader; the third has no notice and a loader with `data-ga`, `data-clarity` and `data-default="on"`

#### Scenario: Error pages outside the consent regions
- **GIVEN** both vars hold test values and `cf.country` is `BR`
- **WHEN** `/no-such-page` (404) is requested with no choice cookie, and again with `__Host-sa_analytics=denied`
- **THEN** the first carries one `v3` loader with `data-label="/404"`, `data-ga` and `data-default="on"`, no `data-route`, no `data-clarity` and no notice
- **AND** the second carries no loader

#### Scenario: The privacy page states the default where the visitor is
- **GIVEN** both vars hold test values
- **WHEN** `/terms` is requested with no choice cookie, once with `cf.country` `BR` and once with `DE`
- **THEN** the `BR` page says "Counting page views: on until you decline." and "Recording visits: on until you decline.", carries one loader with `data-default="on"` and no notice
- **AND** the `DE` page says "you have not chosen" for both tools and carries no loader and no notice
- **AND** both pages contain the same paragraph naming the European Union, Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland

#### Scenario: No IDs, no country effect
- **GIVEN** both vars are empty
- **WHEN** `/` and `/about` are requested with `cf.country` `BR` and with `DE`
- **THEN** no response contains the notice or `measure.js`, and `/` carries the same `Cache-Control` in both countries as with no `cf`

## MODIFIED Requirements

### Requirement: Every page a person browses can carry measurement, except the secret-link pages
A path SHALL be *eligible* unless it is `/l` or `/pair` or starts with either followed by `/`, or is exactly `/sign-in/confirm`, or is left out by another capability's requirement (the left-out lists of `eligiblePath()` in `src/tracking/consent.tsx`), in every country. The Worker SHALL add the consent notice or the measurement loader only to a response to a GET request on an eligible path whose content type is HTML and whose status is 200, 404 or 500, and only when `GA4_MEASUREMENT_ID` or `CLARITY_PROJECT_ID` is a non-empty string; such a response is an *eligible page*. Every other response SHALL pass unchanged. Signed-in and signed-out requests SHALL be treated alike. The notice SHALL appear only on an eligible page with status 200, requested from a consent region (requirement "The notice is asked only in consent regions"), that is not `/terms` and does not send `Referrer-Policy: no-referrer`; every other eligible page SHALL carry at most the loader. The notice's hidden `back` SHALL be the request path with its query. On a 200 page the loader's `data-route` SHALL be the request path. On a 404 or 500 page the loader SHALL be added only when GA4 is on, with `data-label` equal to `/404` or `/500`, `data-ga`, `data-default="on"` only outside the consent regions, and no `data-route` or `data-clarity`, and the response SHALL hold the requested path or query nowhere. Every eligible page, whatever the cookies and the country, SHALL carry `Cache-Control` containing `private`, and SHALL keep any `no-store` already set. Every route registered for GET or for all methods whose path has a parameter or a wildcard SHALL either be left out by name or be named, with its reason, in the test suite's reviewed list, so that a route carrying a secret in its address cannot be measured by default.

#### Scenario: Pages a person browses carry measurement
- **GIVEN** both vars hold test values
- **WHEN** `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/benchmark`, `/analytics`, `/rankings`, `/sign-in`, `/dashboard` and `/agent-setup` are requested signed out with `__Host-sa_analytics=granted` and `__Host-sa_recordings=granted`, `/sign-up` with a pending sign-up and the same cookies, and `/sign-out-everywhere` signed in with the same cookies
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
- **THEN** each response carries one `v3` loader with `data-label` equal to `/404` or `/500` respectively and `data-ga`, no `data-route`, no `data-clarity` and no `aside.consent`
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
- **THEN** each response contains one `v3` loader with `data-route` equal to its path and `data-ga` and `data-clarity` equal to the test values, and `Cache-Control` containing `private, no-store`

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

### Requirement: Each tool follows only its own choice
Each tool SHALL be offered and loaded only when its own var is set, and SHALL be loaded only when it is on (requirement "The notice is asked only in consent regions"), which in a consent region means only when its own cookie reads `granted`: GA4 with `GA4_MEASUREMENT_ID` and `__Host-sa_analytics`, Clarity with `CLARITY_PROJECT_ID` and `__Host-sa_recordings`. A missing or unknown cookie value SHALL count as no choice. On an eligible page where the notice may appear, requested from a consent region, the notice SHALL show when at least one configured tool has no choice, and SHALL offer only the configured tools that have no choice. On a 200 page the loader SHALL be added once when at least one configured tool is on, with `data-ga` only when GA4 is on and `data-clarity` only when Clarity is on; a 404 or 500 page follows the page rule (GA4 only). One tool's var or cookie SHALL NOT change what the other tool gets. The HTML of an eligible page SHALL reference no other origin: no element with a `src` naming another origin, and no stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin, and no vendor's address. Ordinary links to other sites, which the visitor must click, are allowed. No request to a tool's vendor SHALL start unless that tool is on.

#### Scenario: Every combination of the two choices
- **GIVEN** both test values
- **WHEN** `/about` is requested with each combination of `__Host-sa_analytics` and `__Host-sa_recordings`, each absent, `granted`, `denied` or `maybe`
- **THEN** the response has the notice exactly when either cookie is absent or `maybe`, offering only those tools, and has `measure.js` exactly when either is `granted`, as in this table, where absent and `maybe` behave alike; the test runs all 16 raw pairs:

  | analytics | recordings | notice offers | loader | `data-ga` | `data-clarity` |
  | --- | --- | --- | --- | --- | --- |
  | absent | absent | both | no | no | no |
  | absent | granted | analytics | yes | no | yes |
  | absent | denied | analytics | no | no | no |
  | granted | absent | recordings | yes | yes | no |
  | granted | granted | no notice | yes | yes | yes |
  | granted | denied | no notice | yes | yes | no |
  | denied | absent | recordings | no | no | no |
  | denied | granted | no notice | yes | no | yes |
  | denied | denied | no notice | no | no | no |

- **AND** a notice is one `aside.consent` after `main` with a form posting to `/terms`, an `offer` and an unticked box for each offered tool and none for the other, the buttons "Save choices" and "Decline", a hidden `back` of `/about`, and an inline `style` element; the response adds no `link` element
- **AND** no response has a `src` attribute or a stylesheet, preload, preconnect or DNS-prefetch `link` naming another origin, and none contains `googletagmanager.com` or `clarity.ms`

#### Scenario: Only configured tools are offered and loaded
- **GIVEN** `GA4_MEASUREMENT_ID` is a test value and `CLARITY_PROJECT_ID` is empty
- **WHEN** `/about` is requested with no cookie, then with `__Host-sa_analytics=denied` and no recordings cookie, then with both cookies `granted`
- **THEN** the first shows a notice offering analytics only, the second shows no notice and no loader, and the third has a loader with `data-ga` and no `data-clarity`
- **AND** with the vars swapped, the same requests give a notice offering recordings only, then a notice offering recordings only, then a loader with `data-clarity` and no `data-ga`
- **AND** `/terms` with only `GA4_MEASUREMENT_ID` set offers analytics only, and with both vars empty says "This site measures no visits now." and has no choice form

#### Scenario: A consenting visitor gets one loader with the path only
- **GIVEN** both test values and both cookies `granted`
- **WHEN** `/benchmark?model=x` is requested
- **THEN** the response has one `measure.js` script with `defer`, `data-route="/benchmark"`, `data-ga` and `data-clarity` equal to the test values, and no notice
- **AND** on `/roadmap` with the same cookies the film still shows its local poster and no `youtube` URL in any `src`

### Requirement: The choices can be read and changed on the privacy page
`/terms` SHALL contain, inside `section#privacy`, an element with `id="cookie-choices"`. Beside it the page SHALL state the saved choice of each configured tool (allowed, declined, or with no saved choice "you have not chosen" in a consent region and "on until you decline" elsewhere) and hold, for each configured tool, its own form offering that tool alone with an "Allow" and a "Decline" button, which works without JavaScript. With no tool configured it SHALL say that the site measures no visits now. `/terms`, when it answers 200, SHALL NOT send `Referrer-Policy: no-referrer`, so that its forms pass the origin check; the notice appears only on pages that do not send it. The privacy text SHALL:

- list `__Host-sa_analytics`, `__Host-sa_recordings`, Google Analytics's cookies and Microsoft Clarity's cookies, with their lifetimes and the condition that each vendor's are set only while its own tool is on;
- say, when at least one tool is configured, in one paragraph that is the same for every visitor, that in the European Union, Iceland, Liechtenstein, Norway, the United Kingdom and Switzerland, and wherever the site cannot tell the country, each tool stays off until the visitor allows it, and that elsewhere each is on until the visitor declines it;
- say what a page view sends to Google and what a recording sends to Microsoft, that all text and inputs are hidden from recordings, and what is never sent;
- say who is responsible for the data, as decision 208 records it;
- state each tool's retention and that Google and Microsoft process the data outside Brazil;
- say that declining stops that tool's future measurement but does not recall what was already sent;
- say that the page an emailed sign-in link opens, agent pairing and the desk send nothing to either tool, and that an error page gives Google `/404` or `/500` as its address, never the typed address, and is not recorded;
- name the contact address for requests.

It SHALL keep the film paragraph, which says the poster is local and Play loads YouTube whatever the measurement choices. The accepted Terms text and its version SHALL NOT change.

#### Scenario: The privacy page shows each saved choice
- **GIVEN** both vars are set
- **WHEN** `/terms` is requested with `__Host-sa_analytics=denied` and no recordings cookie, and again with both cookies `granted`
- **THEN** the first states that counting is declined and recording is not chosen, the second that both are allowed
- **AND** each tool has its own form posting to `/terms` with one `offer` of that tool, an "Allow" and a "Decline" button
- **AND** each contains `id="cookie-choices"`, a form posting to `/terms`, both cookie names, `_ga`, `_clck` and "YouTube", and the first contains no `measure.js`
- **AND** the second contains one loader with `data-ga` and `data-clarity` and no `aside.consent`
- **AND** each contains the paragraph on where each tool stays off until allowed, and no sentence says page counting or recordings happen only "if you allow" them
- **AND** each says that the page an emailed sign-in link opens, agent pairing and the desk send nothing to either tool, and that an error page gives Google “/404” or “/500” as its address

### Requirement: The loader starts each granted tool after paint
`measure.js` SHALL wait for the page's `load` event and two animation frames, which do not run in a hidden tab, and SHALL run once. It SHALL stop if `location.pathname` differs from `data-route`. When the loader carries `data-label` and no `data-route`, it SHALL skip that check, GA4 SHALL receive the label in place of a route, and Clarity SHALL NOT start. For each tool with an attribute, it SHALL recheck that tool's own cookie in `document.cookie` immediately before starting it, and skip that tool unless it reads `granted` or, when the loader carries `data-default="on"` and the page is not inside a frame, unless it does not read `denied`.

For GA4 it SHALL configure GA4 once and only then append Google's `gtag.js` for `data-ga`, with:

- `page_location` = origin + `data-label` if present, else origin + `data-route`; `page_title` = the same label or route; an empty `page_referrer`;
- host-only cookies of 180 days;
- Google signals on and ad personalisation off (decision 538a).

On a page with `data-label` it SHALL first replace the page's address with the label (`history.replaceState`), and only then configure GA4, so that every hit Google's tag sends carries the label as the address.

Google's tag MAY also send what it sends by default for a visitor who allowed counting (decision 362, P341), whatever the configuration above asks: its automatic `page_view`, `scroll` and enhanced-measurement events with the page's real address and query, `document.title` and the referrer; Google signals and ad requests (`npa=0`, `stats.g.doubleclick.net`, `ga-audiences`); and `_ga` cookies of the lifetime Google sets.

For Clarity it SHALL skip when the address has a `?` before any fragment, when `location.hash` is not empty and names no element `id` on the page, or when `document.referrer` contains `?` or `#`. Otherwise it SHALL first set `data-clarity-mask="true"` on the root element and give Clarity's consent call, and only then append Clarity's tag for `data-clarity`. Clarity MAY send the page's title, full address and referrer, as it does by default (decision 362).

After starting Clarity it SHALL, on `pageshow` or on the tab becoming visible, give Clarity's consent call with analytics storage denied (so that Clarity does not write its cookies again as the page unloads), expire `_clck` and `_clsk` and reload the page when the recordings cookie no longer passes that same check. `measure.js` itself SHALL push no other command or event, apart from gtag's `js` start command, which carries only the time; what each vendor's script sends on its own is checked on real requests (design D-5). The page SHALL work unchanged when any of these scripts fails to load.

Whatever either vendor sends, on its own or from this configuration, SHALL carry no key, pairing token or link, sign-in link or token, session id or email address, in any field (GA4's `dl`, `dt` and `dr`, Clarity's address, title and referrer, or a request body); this rests on the secret-link pages being left out, on the `Referrer-Policy` of those pages and of error pages, on no measured page title holding a handle or an email (`/sign-in/confirm`, whose title holds the email, is left out) and on the label of error pages, and is checked on real requests (task 5.5).

#### Scenario: GA4 gets only the fixed route, once, and rechecks its own choice
- **GIVEN** `measure.js` run against a fake `document` and `window` at `https://example.test/benchmark?model=x#top` with `data-route="/benchmark"`, `data-ga` set, no `data-clarity`, a referrer, and `load` and `requestAnimationFrame` driven by the test
- **WHEN** `load` fires and two frames pass with `__Host-sa_analytics=granted`
- **THEN** `dataLayer` holds one `config` call whose `page_location` is `https://example.test/benchmark`, `page_title` is `/benchmark`, `page_referrer` is empty and `cookie_domain` is `none`, and one script whose `src` begins `https://www.googletagmanager.com/gtag/js?id=` is appended only after the second frame
- **AND** when the analytics cookie reads `denied` by the second frame, nothing is pushed and no script is appended, whatever the recordings cookie reads

#### Scenario: Clarity starts masked, only on a clean address
- **GIVEN** `measure.js` with `data-route="/about"`, `data-clarity` set and no `data-ga`, at `https://example.test/about` with an empty referrer and `__Host-sa_recordings=granted`
- **WHEN** `load` fires and two frames pass
- **THEN** the root element carries `data-clarity-mask="true"` and the consent call is queued before one script whose `src` begins `https://www.clarity.ms/tag/` is appended
- **AND** at `/about#method`, where the page has an element with that `id`, Clarity starts the same way
- **AND** at `/about?x=1`, at `/about#x` with no such `id`, or with the recordings cookie reading `denied` while the analytics cookie reads `granted`, no Clarity script is appended and the root carries no mask attribute

#### Scenario: Withdrawal stops a running tool in an open or restored tab
- **GIVEN** the loader has started Clarity
- **WHEN** the recordings cookie changes to `denied` and the test fires `visibilitychange` with the page visible, and again a `pageshow` with `persisted`
- **THEN** each time Clarity's consent call with analytics storage denied is queued, `_clck` and `_clsk` are expired and the page is reloaded
- **AND** when only the analytics cookie changes, the page is not reloaded

#### Scenario: An error page gives GA4 only its label and starts no recording
- **GIVEN** `measure.js` at `https://example.test/no-such-page/marta@example.org` with `data-label="/404"`, no `data-route`, `data-ga` and `data-clarity` set, and both choice cookies `granted`
- **WHEN** `load` fires and two frames pass
- **THEN** `dataLayer` holds one `config` call whose `page_location` is `https://example.test/404` and `page_title` is `/404`, and no value pushed contains `no-such-page` or `marta`
- **AND** the address is replaced with `/404` before Google's tag is appended
- **AND** no Clarity script is appended and the root carries no mask attribute

#### Scenario: Clarity does not start after a page whose address had a query
- **GIVEN** `measure.js` with `data-route="/about"`, `data-clarity` and `data-ga` set, at `https://example.test/about`, both choice cookies `granted`, and `document.referrer` equal to `https://example.test/rankings?find=marta_r`
- **WHEN** `load` fires and two frames pass
- **THEN** GA4 starts as on any page, with an empty `page_referrer`, and no Clarity script is appended
- **AND** with `document.referrer` equal to `https://example.test/rankings#find`, no Clarity script is appended
- **AND** with `document.referrer` equal to `https://example.test/rankings`, Clarity starts

#### Scenario: Outside the consent regions a tool starts unless declined
- **GIVEN** `measure.js` with `data-route="/about"`, `data-ga`, `data-clarity` and `data-default="on"`, at `https://example.test/about` with an empty referrer and no choice cookie
- **WHEN** `load` fires and two frames pass
- **THEN** GA4 is configured once and one Google script and one Clarity script are appended, Clarity after the mask attribute
- **AND** with `__Host-sa_analytics=denied` by the second frame, no Google script is appended and Clarity still starts
- **AND** with both cookies `denied`, nothing is pushed or appended
- **AND** without `data-default` and with no choice cookie, nothing is pushed or appended

#### Scenario: A framed page outside the consent regions starts nothing by default
- **GIVEN** `measure.js` with `data-route="/about"`, `data-ga`, `data-clarity` and `data-default="on"`, in a window whose `top` is not itself, with no choice cookie
- **WHEN** `load` fires and two frames pass
- **THEN** nothing is pushed or appended
- **AND** with both cookies `granted`, GA4 and Clarity start as on any page

#### Scenario: An undecided tab outside the consent regions is not reloaded
- **GIVEN** the loader with `data-default="on"` has started Clarity with no recordings cookie
- **WHEN** the test fires `visibilitychange` with the page visible, and a `pageshow`
- **THEN** the page is not reloaded and no cookie is expired
- **AND** after the recordings cookie changes to `denied`, the next `visibilitychange` expires `_clck` and `_clsk` and reloads the page
