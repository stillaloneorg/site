## Context

Row 33 adds visit measurement and the choice that gates it. It reads rows 02, 04, 25 and 26 and changes none of their pages' content. The facts below were read on `main` at `0a7a5d6`. P91 and P95 start this proposal ahead of the first slice run. No page view data exists or is needed to design it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| Every staging page measured on 2026-12-02 (`/roadmap`, `/docs`, `/about`, `/terms`, `/status`, two `/benchmark` views) requests `static.cloudflareinsights.com/beacon.min.js` on first render. Production was not measured. Cloudflare's Web Analytics automatic setup injects it. The Worker does not emit it. | `14-panel/research/20261202-staging-rows-25-26/README.md`, finding 1 [measured, 2026-12-02] | Only the dashboard can remove it (D-8). |
| `public/_headers` sets `noindex` and immutable caching on `/assets/*` and has no Content-Security-Policy. | `public/_headers` | No CSP is added here (out of scope). New assets are cached immutable under a new folder. |
| `Shell` renders the header, `main`, the footer and one inline script of at most 1,024 bytes. The footer's Contact column is the address, Removal requests, Terms and Privacy (`/terms#privacy`). The signed-in header shows the handle and points. | `src/design/shell.tsx`, `add-design-system/specs/site-shell/spec.md`, `add-static-pages/specs/site-shell/spec.md` | The footer gains one link (D-4). The inline script is untouched. |
| Pages render through `staticPage` (`src/pages/page.tsx`), the benchmark's `c.render(<Shell …>)`, and the accounts' `page()` (sign-in, sign-up, Agent setup). Errors answer 404 or 500. | `src/pages/page.tsx`, `src/benchmark/page.tsx`, `src/accounts/session.ts`, `src/agents/routes.tsx`, `src/pages/routes.tsx` | One response-rewriting middleware covers all of them without editing any renderer (D-2). |
| `app.use` middleware in Hono wraps only the handlers registered after it. Row 04's session middleware returns early without a session cookie. It clears a stale cookie and continues as signed out. Signed-out `/agent-setup` answers 200 with a sign-in prompt. Signed-out `/` and `/benchmark` set no `Cache-Control`. | `src/index.tsx`, `src/accounts/session.ts`, `src/agents/routes.tsx`, `src/benchmark/page.tsx` | The row 33 block sits before row 04 (D-2). A rewritten response is made `private` (D-2). |
| Row 25 and 26 tests require the page stylesheet as the first child of `main` and count scripts. Their specs limit page scripts (static pages: at most one deferred script; Benchmark: no `<script src>`). | `test/static-pages.test.ts`, `test/benchmark.test.ts`, their spec deltas | The notice and loader go at the end of `body`, outside `main`. With no ID, as in those tests, nothing is added. The static-pages and benchmark-page requirements gain one narrow exception for a consenting visitor's loader. |
| `/terms` is served by GET only. Its `section#privacy` holds the email and handle paragraphs, "Cookies" ("Each cookie is set by this site." and six cookies) and "Films". The accepted `<Terms />` text comes before it and is not changed here. | `src/pages/terms.tsx`, `src/accounts/terms.tsx` | The privacy additions go in `section#privacy` (D-6). `POST /terms` records the choice (D-3). |
| `postGuards` (no-store and the same-origin check) protect account POSTs. `writeCookie` always sets HttpOnly. | `src/accounts/routes.tsx`, `src/accounts/session.ts` | The choice reuses `postGuards`. It sets its own readable `__Host-` cookie with Hono's `setCookie`, and `session.ts` is not edited (D-3). |
| `Film` shows a local poster. A watch link and the page script insert the `youtube-nocookie.com` embed only on Play. | `src/design/film.tsx`, `public/assets/static-pages/v1/pages.js` | Films keep their own gate. Measurement consent neither replaces nor triggers it (D-6). |
| `wrangler.jsonc` has separate `staging` and `production` environments whose `vars` hold only `ENVIRONMENT`. | `wrangler.jsonc` | One new var per environment (D-7). |

Planning sources read: `12-plan/33-prompt-add-tracking-and-consent.md`; `12-plan/{00-brief,plan-final}.md`; `12-plan/walkthrough/results.md` (R103); `12-plan/data-inventory/gaps.md` (question 8); `08-brainstorm/decisions-2026-11-28.md` (171, 181, 208, 209); `08-brainstorm/easter-eggs/list.md`; `14-panel/decisoes.md` (P21, P27, P36, P47, P78, P80, P91, P95); `14-panel/comum-executoras.md` (Performance); `14-panel/INTEGRACAO.md` (films); `14-panel/research/20261202-staging-rows-25-26/README.md`.

## Goals / Non-Goals

Goals: no third-party request before a choice or before paint. A choice that is easy to make, read and change, with or without JavaScript. GA4 page views that carry nothing personal from the page. Staging never feeds production. The edge beacon is gone.

Non-goals: Clarity (unless Fred chooses it), more than one purpose, location-based rules, a CSP, a tag manager or consent platform, events beyond page views, and search optimisation (its own change).

## Decisions

### D-1. One tool at launch: GA4

Open Question 1 suggests GA4 only. With one tool there is one purpose, so the notice has one Allow and one Decline, and no per-purpose controls. If Fred chooses Clarity as well (Open Question 1 b), these conditions are binding on the same change, and none of this is built by default:

- its own var and its own choice (`recordings`), separate from GA4;
- Clarity's strict masking, set before the script starts, which masks all text and inputs on every page and so covers decision 181 and Open Question 4 a;
- no replay on a page whose URL carries a query or fragment, or whose referrer is another page of the site with a query;
- a synthetic-marker run in an authorised browser over text, inputs, hidden fields, link targets, attributes, URL and referrer on a signed-in page, with nothing marked leaving the page;
- withdrawal that stops replay at the next load and on a page restored from the back-forward cache (the loader rechecks on `pageshow`);
- a "Session recordings" paragraph in the privacy text.

### D-2. Eligible pages: an exact allowlist, applied to the response

`src/tracking/consent.tsx` holds `const eligible = new Set(["/roadmap", "/docs", "/about", "/status", "/benchmark", "/agent-setup"])`. A `// row 33` block in `src/index.tsx` registers `app.use("*", measurement)` directly after the `X-Robots-Tag` middleware and before row 04. Hono runs `app.use` middleware only around handlers registered after it, so this placement is what makes it wrap every page. The middleware calls `await next()` and then acts only when all of the following hold:

- the method is GET;
- `c.req.path` is in the set;
- the response is 200 with `text/html`;
- `GA4_MEASUREMENT_ID` is a non-empty string.

It then sets `Cache-Control: private, no-cache` on every such response, whatever the cookie, unless the response already says `no-store`, and rewrites it with `HTMLRewriter` when there is something to add (D-5). Signed-out `/benchmark` sets no cache header today, and a page that differs by cookie must not be shared by a cache, including the declined variant.

Everything else passes untouched: `/terms`, `/l/…`, `/pair…`, `/agents/*`, `/desk/*`, `/sign-in…`, `/sign-up…`, `/auth/…`, `/_gallery`, `/benchmark/chart/*`, `/health`, `/agents.txt`, every 404 and 500, and every redirect.

`/terms` is left out on purpose. It is where a visitor goes to withdraw, so it never starts GA4 and never shows the notice; its own form does the job (D-4).

Signed-in requests are eligible, as decision 181 says: `/agent-setup` and, later, Dashboard, Review and Profile and team. The session state is not consulted. A thrown session lookup ends in a 500, which is never eligible. A stale session is cleared and the request continues as signed out, which is an ordinary eligible visit. A signed-out `/agent-setup` is a 200 sign-in prompt and is counted as a view of `/agent-setup`. GA4 receives only that path, so nothing about the visitor's state leaves the page.

| Response | Notice or loader |
| --- | --- |
| GET of an allowlisted path, 200 HTML, ID set, signed out or in | yes |
| `/` (row 02's placeholder) and `/analytics` (not on `main`) | no, until rows 23 and 24 add their paths |
| `/terms`, any 3xx, 4xx or 5xx, non-HTML, POST, any other path | no |

Rejected:

- Passing eligibility from each renderer to an optional `Shell` prop. It edits three renderers, and a missed renderer fails silently.
- A denylist. A new route would be tracked by inheritance.

A later row that adds a page reviews its response and adds the path to the set in its own change.

### D-3. The choice: a form, one cookie, a redirect to an allowlisted path

`POST /terms` (row 33 block, `...postGuards`) accepts `choice` = `granted` or `denied` and `back`. It works whether or not an ID is configured, so an earlier grant can always be withdrawn. Anything else answers 400.

It sets `__Host-sa_consent` with Hono's `setCookie` (prefix `host`, Secure, SameSite=Lax, Path=/, 180 days, Open Question 3). The cookie is not HttpOnly, so that `measure.js` can recheck it just before it starts (D-5). It holds only `granted` or `denied`.

On `denied` it also expires `_ga` and `_ga_` followed by the configured ID without its `G-` prefix, as host-only (`Max-Age=0; Path=/; Secure`). That is the GA4 cookie naming [to check against the real cookies in task 6.4]. No other cookie is touched.

It answers 303 to `back` when `back` is a path in the eligible set, without query or fragment, and to `/terms#cookie-choices` otherwise. A missing or unknown cookie value grants nothing. An expired cookie is not sent. The choice is never inferred from Play, sign-in, sign-up or the acceptance of the Terms, and it writes no Terms acceptance.

### D-4. Where a visitor sees and changes the choice

- **Notice.** It shows on an eligible page with an ID configured and no valid cookie. The text: "May we count visits to this page with Google Analytics? Nothing is sent unless you allow it." There is a "Details" link to `/terms#cookie-choices`. A form posts to `/terms` with two buttons of equal style, "Allow" (`granted`) and "Decline" (`denied`), and a hidden `back` set to the request path. The markup is `<aside class="consent" aria-label="Visit measurement">`, about 700 bytes [estimated: two sentences, a link, a form with three controls].
- **Footer.** The Contact column gains "Cookie choices" after Privacy, linking to `/terms#cookie-choices` (site-shell delta).
- **Terms page.** `section#privacy` gains `<h3 id="cookie-choices">Your choice</h3>`. It states the saved choice ("Visit measurement is allowed." / "Visit measurement is declined." / "You have not chosen.") and holds the same two-button form. With no `back`, the post returns to `/terms#cookie-choices`. It works without JavaScript and is shown even when no ID is configured. The anchor sits inside `section#privacy`, so P78's `/terms#privacy` stays the privacy address and "Cookie choices" goes straight to the controls.

### D-5. Loading order

1. The Worker renders the page as today. First render references only the site's origin.
2. With no valid choice, the middleware appends the notice to `body` and `<link rel="stylesheet" href="/assets/tracking/v1/consent.css">` to `head`. With `denied`, it appends nothing.
3. With `granted`, it appends `<script defer src="/assets/tracking/v1/measure.js" data-id="{GA4_MEASUREMENT_ID}" data-route="{path}"></script>` to `body`. The HTML has no `googletagmanager.com` URL, no preconnect and no DNS hint.
4. `measure.js`, about 750 bytes [estimated: the steps below], waits for the `load` event and then two animation frames. Animation frames do not run in a hidden tab, so it runs only after a visible paint. Just before starting it rechecks two things, and stops if either fails:
   - `document.cookie` still holds `__Host-sa_consent=granted`, so a decline in another tab wins;
   - `location.pathname` equals the route.

   It runs at most once per page. It then:
   - defines `dataLayer` and `gtag`;
   - calls `gtag('config', id, { page_location: location.origin + route, page_title: route, page_referrer: '', cookie_domain: 'none', cookie_expires: 15552000, allow_google_signals: false, allow_ad_personalization_signals: false })`;
   - appends `https://www.googletagmanager.com/gtag/js?id=…` with `async`.

   The site passes only the allowlisted path, with no query, fragment, handle or referrer. What Google's own script then sends (request headers, any default events) is checked on real requests in task 6.4, with markers in the query, fragment and referrer, before production collection is switched on. If either script fails, nothing else on the page depends on it.
5. Google's enhanced measurement (scrolls, clicks, site search, history changes) is a property setting. Fred turns it off when he creates the property, so only the page view is sent.

### D-6. Privacy text additions (draft for Fred and the lawyer)

In `src/pages/terms.tsx`, inside `section#privacy`:

- **Cookies.** The list stays under "Each cookie is set by this site." and gains `__Host-sa_consent`: it remembers your choice about visit measurement for 180 days, and the site's measurement script reads it to check your choice before it starts. A second list follows, "Set by Google Analytics, only if you allow visit measurement": `_ga` and `_ga_…`, for 180 days. `_ga` holds a random identifier that lets Google tell one browser's visits apart.
- **New "Visit measurement".** "If you allow it, this site counts page views with Google Analytics 4 (Google). For each view the site gives Google the page's path without anything after "?" or "#", the same path as the title, and no referring page. Google also receives the random identifier in its `_ga` cookie and what any web request carries, such as your IP address and browser. The site sends no handle, email, page text or form content. Sign-in, agent pairing, the desk, this page and error pages send nothing. Google keeps this data for {retention}. Declining stops measurement from your next page; it does not recall views already sent. The founder's company in Brazil is responsible for this data (decision 208, to be confirmed by the lawyer); requests go to firstcontact@stillalone.org." The retention comes from Open Question 8. The company's legal name stays out of the repository until the launch Terms (P36). Until both are set, collection stays off in production. The sentence on what Google receives is checked against the capture of task 6.4 and corrected there if the capture shows more.
- **New "Your choice"** (D-4).
- **Films** is unchanged. A local poster needs no consent, and Play loads YouTube (Google) whether visit measurement is allowed or declined.

The accepted `<Terms />` wording and `TERMS_VERSION` are not changed. Whether the company can be the responsible party while hosting is on a personal account (decision 209), and whether data is transferred abroad, are for the lawyer. The draft label of row 25 stays on staging, and P78's block on production promotion until reviewed Terms replace the draft is unchanged.

### D-7. Environments and IDs

`wrangler.jsonc` gains `"GA4_MEASUREMENT_ID": ""` in the `vars` of `staging` and `production`, and `npm run cf-typegen` regenerates the binding type. A measurement ID is public, so it is not a secret. An empty or missing value turns the middleware off: no notice and no loader. The privacy page and `POST /terms` keep working, so a saved choice can still be read and changed. `npm run dev` is `wrangler dev --local --env staging`, so it sees the empty staging value; a local run with an ID passes `--var GA4_MEASUREMENT_ID:{id}` (tasks 4.4 and 6.4). Staging stays empty (Open Question 6 a), so it can never send to the production property. Fred fills in the production value in a signed commit once the property exists and Open Question 8 is answered. No ID, token, DNS record or vendor address is invented here. Staging keeps Cloudflare Access and `X-Robots-Tag`.

### D-8. The Cloudflare beacon

The edge injection cannot be removed by the Worker. Under either option, Fred turns off Web Analytics automatic setup for the zone. With option a (suggested, Open Question 5), the site then uses no Cloudflare beacon at all, because GA4 is the chosen measurement and two tools would double the disclosure and the consent purposes. Option b would start the beacon from `measure.js` after consent and paint. It would need its own route, timing and payload checks, as GA4 has in task 6.4. Task 6.1 compares the Worker's HTML with what the edge delivers on every allowlisted page and on `/sign-in`, and confirms that no injected script remains.

### D-9. Search consoles

DNS verification for Google Search Console and Bing Webmaster Tools (Open Question 7 a). For each console Fred adds the production site, installs the record it gives him [to check: each console states its own method], requests verification and confirms ownership. The site serves nothing new and needs no consent. With option b, production `/` would serve the exact tag in its `head` from its own var, independent of measurement and consent, with a test that it appears on production `/` only. Row 23 would keep it when it replaces Home.

### D-10. Performance (P21)

- Targets (P21): mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, and throttled mobile Lighthouse at least 95 on every page. Field INP waits for traffic.
- First render: unchanged, except for the notice on a first visit. That adds about 700 bytes of HTML and one same-origin stylesheet of about 500 bytes [estimated: a fixed box, wrapping, focus, tokens only]. The notice is `position: fixed` at the bottom and takes no space in the flow, so CLS stays 0. `consent.css` also sets `scroll-padding-bottom` on `html` to the notice's height at 390 px [estimated: measured in task 4.4], so a control that takes focus scrolls into view above the notice; task 4.4 checks it.
- JavaScript added by this change: 0 bytes until consent. The shell's inline script and the pages' own scripts are unchanged. After consent, `measure.js` adds about 750 bytes [estimated], plus Google's `gtag.js`, which loads after paint and is not measured yet. Its size and effect on a consenting page's Lighthouse score are recorded at the first run with a real ID (task 6.4).
- Lab check: staging has no ID, so the notice and granted states are measured on a local `wrangler dev` run with a test ID. Lighthouse runs there on `/roadmap` and `/benchmark`, once fresh (notice) and once with a saved `granted` cookie with Google's host blocked. The run records score, LCP, CLS, requests and raw, gzip and transferred bytes (task 4.4).
- No database read. The middleware reads the path, the status, the content type, one cookie and one var.
- Every rewritten response is `private` (D-2). No shared cache holds a consent-specific response.

### D-11. Invariants

- 6 and 7: measurement never runs on `/l/`, `/pair`, `/agents/*` or `/desk/*`. The site gives Google no key, link token, handle or query, and task 6.4 checks the real requests. The ID is public and the only new config. Workers Logs stay as they are. This change logs nothing new.
- 8 and 11: no easter egg in the notice, the cookie name, the controls or the privacy text.
- 10: `consent.css` uses tokens only.
- 2 and 13: no total or points are shown or changed.
- P80: no local path or user name in any file.

## Risks

- `gtag.js` weight after consent is unknown until a real ID runs (task 6.4). If a consenting page drops below Lighthouse 95, Fred decides (P21).
- Google can change what `gtag.js` collects by default. The property settings (enhanced measurement and signals off) are Fred's, and they are listed in tasks section 6.
- A visitor who declines in one tab may already have sent one page view from another open tab. Nothing more is sent after the next page load.
- New public pages are not measured until their row adds the path. This is chosen, because a denylist would leak by default.
- `back` returns to the path without its query, so a visitor on `/benchmark?model=x` lands on `/benchmark` after choosing. Accepted: keeping the query would mean validating it, and the loader never sends it anyway.
- A preview deployment made with the production environment would carry the production ID. Previews are not used today. If they are, a host check is one line.

## Rollback

Set `GA4_MEASUREMENT_ID` to empty first: everything stops at the next deploy. Then remove the row 33 block, `src/tracking/`, the footer link, the privacy additions and the gallery section together. Keep the `public/assets/tracking/v1/` bytes for cached pages. Keep a privacy note for data already collected until its retention ends. DNS verification is independent of collection.

## Open Questions for Fred

1. **Launch tools (product).** (a) GA4 only. (b) GA4 and Clarity, with separate choices and the conditions of D-1. Suggested: (a). One purpose, one notice, no recordings to mask or prove. Clarity can follow as its own change.
2. **Consent model (legal).** (a) Opt-in everywhere: nothing is sent until "Allow". (b) Rules by region from the lawyer, with opt-in where the location is unknown. Suggested: (a). It needs no location lookup and one rule for everyone. Whether it is enough is for Fred and the lawyer, who approve the model and the wording.
3. **Cookie lifetime (legal).** (a) 180 days, for both the choice and Google's cookies. (b) 12 months. (c) Session only, so the notice shows on every visit. Suggested: (a). A declined visitor is asked again twice a year [estimated: no source fixes it]. When a purpose changes, the notice asks again, whatever the lifetime.
4. **Masking on public pages (only if Clarity is chosen).** (a) Mask all text and inputs everywhere. (b) Mask inputs only on signed-out public pages. Decision 181 already fixes full masking on signed-in pages. Suggested: (a), because the strict mode is one setting and has no exceptions to prove.
5. **Cloudflare beacon (operations).** (a) Turn off the automatic injection and use no beacon. (b) Turn it off and let `measure.js` start the beacon after consent and paint. Suggested: (a). GA4 already answers the question, and a second tool means a second disclosure. Either way Fred turns the injection off now, because it breaks P21 on every page today.
6. **Staging (operations).** (a) No ID on staging; the notice and loader are tested in Vitest and shown in the gallery. (b) A staging-only GA4 property, so the real `gtag.js` cost can be measured before launch. Suggested: (a), with the cost measured on the local run with the real ID (task 6.4).
7. **Search console verification (operations).** (a) DNS TXT records for both consoles. (b) A meta tag on production `/`. Suggested: (a). No site change, and it survives row 23 replacing Home.
8. **Disclosures and retention (legal).** (a) Production collection stays off (empty ID) until Fred and the lawyer confirm the responsible party, the privacy text, transfers and retention, with GA4 retention set to 2 months, the shortest Google offers [to check in the property settings when Fred creates it]. (b) The same, with 14 months. Suggested: (a). Page views need no long history, and a short retention is easier to disclose.

## Cross-review of the draft

Astra high (Codex, read-only) said "reject", with 19 findings, on the draft `2d74407`. Gemini Neon high could not run: its five-hour quota was exhausted (agy-run exit 4, nothing spent). Following the orchestration rule, the round went ahead with Astra's findings alone. Applied in one round:

- `/terms` is no longer eligible, so the withdrawal page starts nothing.
- The middleware is placed before row 04, so it wraps every handler.
- The loader rechecks the cookie and the path just before it starts, and the cookie is readable for that.
- Rewritten responses are `private`.
- Ordinary outbound links are allowed; the rules cover automatic requests only.
- The static-pages and benchmark-page script limits gain one narrow exception.
- Binding conditions apply if Clarity is chosen.
- Only GA4's own cookies are expired.
- The privacy draft carries decision 208, the contact address, the effect of withdrawal and P78.
- The lab check runs locally with a test ID.
- Wording and tests are fixed.

Refused, with reasons:

- Passing eligibility through each renderer (finding 8): one allowlisted middleware cannot miss a renderer, and the placement fix answers the wrapping problem.
- Removing `back` (finding 9): sending every visitor to the Terms page after the notice is worse, and `back` is limited to allowlisted paths. "Cookie choices" links to `#cookie-choices`, which sits inside `#privacy`.
- An environment-and-host check (finding 10): only production will hold an ID. The preview case is recorded as a risk.
- Treating a signed-out `/agent-setup` prompt or a stale session as ineligible (finding 3): GA4 receives only the path, so it gains nothing. The wrong claim about failed lookups is corrected.

## Final-text review

Fable (read-only, told to attack) read the text after the draft round. It found two blockers and seven should-fix items. Fixed in one commit:

- Blocker: the 500 scenario could not fail as written, because `/status` catches its own read errors and answers 200. The scenario and the mutation in task 4.3 now carry a session cookie, so the session lookup throws, as `test/static-pages.test.ts` already does.
- Blocker: the real-payload check came after production held the ID. Task 6.4 now runs locally with the real ID (`--var`) before any ID is committed, and is repeated once where the ID lands. The property settings (task 6.3) come first.
- `/` and `/analytics` leave the allowlist: the placeholder has no shell and `/analytics` is not on `main`. Rows 23 and 24 add them.
- Every eligible response is `private`, including the declined variant.
- "What Fred should know" states which pages are not measured, despite decision 181.
- The "no other event" rule covers only `measure.js`; Google's own requests are what task 6.4 captures.
- The privacy text names `_ga`'s identifier, splits the site's cookies from Google's, and its "what Google receives" sentence is checked against the capture.
- A `static-pages` MODIFIED delta for the Privacy requirement adds the consent cookie, Google's cookies and the choice.
- Nits: D-7 names `--var`, `consent.css` sets `scroll-padding-bottom`, and Risks notes that `back` drops the query.

Refused, with reasons:

- `Referrer-Policy: strict-origin` on granted responses: browsers already default to `strict-origin-when-cross-origin`, which sends only the origin to Google, and task 6.4 captures the real `Referer`. A header is added only if the capture shows more than the origin.
