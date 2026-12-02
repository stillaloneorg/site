## Context

Row 33 adds visit measurement and the choice that gates it. It reads rows 02, 04, 25 and 26 and changes none of their pages' content. The facts below were read on `main` at `0a7a5d6`. P91 and P95 start this proposal ahead of the first slice run. No page view data exists or is needed to design it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| Every staging page requests `static.cloudflareinsights.com/beacon.min.js` on first render. Cloudflare's Web Analytics automatic setup injects it. The Worker does not emit it. | `14-panel/research/20261202-staging-rows-25-26/README.md`, finding 1 [measured, 2026-12-02] | Only the dashboard can remove it (D-8). |
| `public/_headers` sets `noindex` and immutable caching on `/assets/*` and has no Content-Security-Policy. | `public/_headers` | No CSP is added here (out of scope). New assets are cached immutable under a new folder. |
| `Shell` renders the header, `main`, the footer and one inline script of at most 1,024 bytes. The footer's Contact column is the address, Removal requests, Terms and Privacy (`/terms#privacy`). The signed-in header shows the handle and points. | `src/design/shell.tsx`, `add-design-system/specs/site-shell/spec.md`, `add-static-pages/specs/site-shell/spec.md` | The footer gains one link (D-4). The inline script is untouched. |
| Pages render through `staticPage` (`src/pages/page.tsx`), the benchmark's `c.render(<Shell …>)`, and the accounts' `page()` (sign-in, sign-up, Agent setup). Errors answer 404 or 500. | `src/pages/page.tsx`, `src/benchmark/page.tsx`, `src/accounts/session.ts`, `src/agents/routes.tsx`, `src/pages/routes.tsx` | One response-rewriting middleware covers all of them without editing any renderer (D-2). |
| Row 25 and 26 tests require the page stylesheet as the first child of `main` and count scripts on their pages. | `test/static-pages.test.ts`, `test/benchmark.test.ts` | The notice and loader go at the end of `body`, outside `main`. With no measurement ID, as in those tests, nothing is added. |
| `/terms` is served by GET only. Its `section#privacy` holds the email and handle paragraphs, "Cookies" ("Each cookie is set by this site." and six cookies) and "Films". The accepted `<Terms />` text comes before it and is not changed here. | `src/pages/terms.tsx`, `src/accounts/terms.tsx` | The privacy additions go in `section#privacy` (D-6). `POST /terms` records the choice (D-3). |
| `postGuards` (no-store and the same-origin check) protect account POSTs. `readCookie` and `writeCookie` handle `__Host-` cookies (HttpOnly, Secure, SameSite=Lax, Path=/) from a `lifetimes` map. | `src/accounts/routes.tsx`, `src/accounts/session.ts` | The choice reuses both (D-3). |
| `Film` shows a local poster. A watch link and the page script insert the `youtube-nocookie.com` embed only on Play. | `src/design/film.tsx`, `public/assets/static-pages/v1/pages.js` | Films keep their own gate. Measurement consent neither replaces nor triggers it (D-6). |
| `wrangler.jsonc` has separate `staging` and `production` environments whose `vars` hold only `ENVIRONMENT`. | `wrangler.jsonc` | One new var per environment (D-7). |

Planning sources read: `12-plan/33-prompt-add-tracking-and-consent.md`; `12-plan/{00-brief,plan-final}.md`; `12-plan/walkthrough/results.md` (R103); `12-plan/data-inventory/gaps.md` (question 8); `08-brainstorm/decisions-2026-11-28.md` (171, 181, 208, 209); `08-brainstorm/easter-eggs/list.md`; `14-panel/decisoes.md` (P21, P27, P36, P47, P78, P80, P91, P95); `14-panel/comum-executoras.md` (Performance); `14-panel/INTEGRACAO.md` (films); `14-panel/research/20261202-staging-rows-25-26/README.md`.

## Goals / Non-Goals

Goals: no third-party request before a choice or before paint. A choice that is easy to make, read and change, with or without JavaScript. GA4 page views that carry nothing personal from the page. Staging never feeds production. The edge beacon is gone.

Non-goals: Clarity (unless Fred chooses it), more than one purpose, location-based rules, a CSP, a tag manager or consent platform, events beyond page views, and search optimisation (its own change).

## Decisions

### D-1. One tool at launch: GA4

Open Question 1 suggests GA4 only. With one tool there is one purpose, so the notice has one Allow and one Decline, and no per-purpose controls. If Fred chooses Clarity as well (Open Question 1 b), the same change adds:

- a second choice, `analytics` and `recordings`;
- the Clarity script, started by the same loader;
- Clarity's strict masking, which masks all text and inputs everywhere and so covers decision 181 and Open Question 4 a;
- a synthetic-marker check that no masked text leaves the page;
- a "Session recordings" paragraph.

None of this is built by default.

### D-2. Eligible pages: an exact allowlist, applied to the response

`src/tracking/consent.tsx` holds `const eligible = new Set(["/", "/roadmap", "/docs", "/about", "/terms", "/status", "/benchmark", "/analytics", "/agent-setup"])`. A row 33 middleware, `app.use("*", measurement)`, calls `await next()` and then acts only when all of the following hold:

- the method is GET;
- `c.req.path` is in the set;
- the response is 200 with `text/html`;
- `GA4_MEASUREMENT_ID` is a non-empty string.

It then rewrites the response with `HTMLRewriter` (D-5). Everything else passes untouched. That covers `/l/…`, `/pair…`, `/agents/*`, `/desk/*`, `/sign-in…`, `/sign-up…`, `/auth/…`, `/_gallery`, `/benchmark/chart/*`, `/health`, `/agents.txt`, every 404 and 500, and every redirect. Signed-in requests are eligible, as decision 181 says: `/agent-setup` and, later, Dashboard, Review and Profile and team. The session state is not consulted. A failed session lookup ends in a 500, which is never eligible.

Rejected:

- Adding a prop to `Shell`. It would edit three renderers, and `Shell` has no request context to check the path.
- A denylist. A new route would be tracked by inheritance.

A later row that adds a public page adds its path to the set in its own change.

### D-3. The choice: a form, one cookie, a fixed redirect

`POST /terms` (row 33 block, `...postGuards`) accepts `choice` = `granted` or `denied` and `back`. Anything else answers 400. It writes `__Host-sa_consent` with `writeCookie`, using a new `lifetimes` entry `sa_consent: 180 * 86400` (Open Question 3). The cookie is HttpOnly, Secure, SameSite=Lax and Path=/. The page script never reads it, because the Worker decides what to render. On `denied` it also expires every cookie in the request whose name starts with `_ga`, as host-only (`Max-Age=0; Path=/; Secure`), so that Google Analytics's own cookies go too. It answers 303 to `back` when `back` is a path in the eligible set, and to `/terms#cookie-choices` otherwise. A query or fragment in `back` is dropped. GET `/terms` records nothing. A missing, expired or malformed cookie, or a value other than `granted`, grants nothing.

The choice is never inferred from Play, sign-in, sign-up or the acceptance of the Terms.

### D-4. Where a visitor sees and changes the choice

- **Notice.** It shows on an eligible page with an ID configured and no valid cookie. The text: "May we count visits to this page with Google Analytics? Nothing is sent unless you allow it." There is a "Details" link to `/terms#cookie-choices`. A form posts to `/terms` with two buttons of equal style, "Allow" (`granted`) and "Decline" (`denied`), and a hidden `back` set to the request path. The markup is `<aside class="consent" aria-label="Visit measurement">`, about 700 bytes [estimated: two sentences, a link, a form with three controls].
- **Footer.** The Contact column gains "Cookie choices" after Privacy, linking to `/terms#cookie-choices` (site-shell delta).
- **Terms page.** `section#privacy` gains `<h3 id="cookie-choices">Your choice</h3>`. It states the saved choice ("Visit measurement is allowed." / "Visit measurement is declined." / "You have not chosen.") and holds the same two-button form, with `back` = `/terms`. It works without JavaScript.

### D-5. Loading order

1. The Worker renders the page as today. First render references only the site's origin.
2. With no valid choice, the middleware appends the notice to `body` and `<link rel="stylesheet" href="/assets/tracking/v1/consent.css">` to `head`. With `denied`, it appends nothing.
3. With `granted`, it appends `<script defer src="/assets/tracking/v1/measure.js" data-id="{GA4_MEASUREMENT_ID}" data-route="{path}"></script>` to `body`. The HTML has no `googletagmanager.com` URL, no preconnect and no DNS hint.
4. `measure.js`, about 650 bytes [estimated: the steps below], waits for the `load` event and then two animation frames, so it runs only after a visible paint. It then:
   - defines `dataLayer` and `gtag`;
   - calls `gtag('config', id, { page_location: location.origin + route, page_title: route, page_referrer: '', cookie_domain: 'none', cookie_expires: 15552000, allow_google_signals: false, allow_ad_personalization_signals: false })`;
   - appends `https://www.googletagmanager.com/gtag/js?id=…` with `async`.

   The route is the allowlisted path, so no query, fragment, handle or referrer is sent. If the script fails, nothing else on the page depends on it.
5. Google's enhanced measurement (scrolls, clicks, site search, history changes) is a property setting. Fred turns it off when he creates the property, so only the page view is sent.

### D-6. Privacy text additions (draft for Fred and the lawyer)

In `src/pages/terms.tsx`, inside `section#privacy`:

- **Cookies.** "Each cookie is set by this site." becomes "Each cookie below is set by this site. Google Analytics adds its own only if you allow visit measurement." The list gains:
  - `__Host-sa_consent` remembers your choice about visit measurement for 180 days. The page cannot read it.
  - `_ga` and `_ga_…` are set by Google Analytics on this site, only after you allow visit measurement, for 180 days.
- **New "Visit measurement".** "If you allow it, this site counts page views with Google Analytics 4 (Google). For each view it sends the page's path without anything after "?" or "#", the same path as the title, and no referring page. Google also receives what any web request carries, such as your IP address and browser. No handle, email, page text or form content is sent. Sign-in, agent pairing, the desk and error pages send nothing. Google keeps this data for {retention}." The retention comes from Open Question 8. Until it is set, collection stays off in production.
- **New "Your choice"** (D-4).
- **Films** is unchanged. A local poster needs no consent, and Play loads YouTube (Google) whether visit measurement is allowed or declined.

The accepted `<Terms />` wording and `TERMS_VERSION` are not changed. Who the responsible party is (decisions 208 and 209) and whether data is transferred abroad are for the lawyer. The draft label of row 25 stays on staging.

### D-7. Environments and IDs

`wrangler.jsonc` gains `"GA4_MEASUREMENT_ID": ""` in the `vars` of `staging` and `production`, and `npm run cf-typegen` regenerates the binding type. A measurement ID is public, so it is not a secret. An empty or missing value turns everything off: no notice, no loader, no cookie read. Staging stays empty (Open Question 6 a), so it can never send to the production property. Fred fills in the production value in a signed commit once the property exists and Open Question 8 is answered. No ID, token, DNS record or vendor address is invented here. Staging keeps Cloudflare Access and `X-Robots-Tag`.

### D-8. The Cloudflare beacon

The edge injection cannot be removed by the Worker. Fred turns off Web Analytics automatic setup for the zone (Open Question 5 a). The site then uses no Cloudflare beacon at all, because GA4 is the chosen measurement and two tools would double the disclosure and the consent purposes. Option b would load it from `measure.js` after consent instead. The staging check (task 6.1) confirms the beacon is gone from a cold page load.

### D-9. Search consoles

DNS verification for Google Search Console and Bing Webmaster Tools (Open Question 7 a). Fred adds each TXT record that the consoles give him, so the site serves nothing new and needs no consent. With option b, the site would serve the exact meta tag on production `/` through the same middleware and one more var. Row 23 would then keep that tag when it replaces Home.

### D-10. Performance (P21)

- First render: unchanged, except for the notice on a first visit. That adds about 700 bytes of HTML and one same-origin stylesheet of about 500 bytes [estimated: a fixed box, wrapping, focus, tokens only]. The notice is `position: fixed` at the bottom and takes no space in the flow, so CLS stays 0. It does not cover the skip link, the header or focused controls, because focus scrolls them into view above it.
- JavaScript: 0 bytes until consent. After consent, `measure.js` adds about 650 bytes [estimated], plus Google's `gtag.js`, which loads after paint and is not measured yet. Its size and effect on a consenting page's Lighthouse score are recorded at the first run with a real ID (task 6.3).
- Lab check: Lighthouse runs on a fresh page, with no cookie, so it measures the notice state. A consenting run is recorded separately.
- No database read. The middleware reads the path, the status, the content type, one cookie and one var.
- Pages stay `private`. No shared cache holds a consent-specific response.

### D-11. Invariants

- 6 and 7: measurement never runs on `/l/`, `/pair`, `/agents/*` or `/desk/*`. No key, link token, handle or query reaches Google. The ID is public and the only new config.
- 8 and 11: no easter egg in the notice, the cookie name, the controls or the privacy text.
- 10: `consent.css` uses tokens only.
- 2 and 13: no total or points are shown or changed.
- P80: no local path or user name in any file.

## Risks

- `gtag.js` weight after consent is unknown until a real ID runs (task 6.3). If a consenting page drops below Lighthouse 95, Fred decides (P21).
- Google can change what `gtag.js` collects by default. The property settings (enhanced measurement and signals off) are Fred's, and they are listed in tasks section 6.
- A visitor who declines in one tab may already have sent one page view from another open tab. Nothing more is sent after the next page load.
- New public pages are not measured until their row adds the path. This is chosen, because a denylist would leak by default.

## Rollback

Set `GA4_MEASUREMENT_ID` to empty first: everything stops at the next deploy. Then remove the row 33 block, `src/tracking/`, the footer link, the privacy additions and the gallery section together. Keep the `public/assets/tracking/v1/` bytes for cached pages. Keep a privacy note for data already collected until its retention ends. DNS verification is independent of collection.

## Open Questions for Fred

1. **Launch tools (product).** (a) GA4 only. (b) GA4 and Clarity, with separate choices and Clarity's strict masking. (c) Clarity only. Suggested: (a). One purpose, one notice, no recordings to mask or prove. Clarity can follow as its own change.
2. **Consent model (legal).** (a) Opt-in everywhere: nothing is sent until "Allow". (b) Rules by region from the lawyer, with opt-in where the location is unknown. Suggested: (a). It needs no location lookup and meets the strictest rule. Fred and the lawyer approve the model and the wording.
3. **Cookie lifetime (legal).** (a) 180 days, for both the choice and Google's cookies. (b) 12 months. (c) Session only, so the notice shows on every visit. Suggested: (a). It is a common review interval, and a declined visitor is asked again twice a year [estimated: no source fixes it].
4. **Masking on public pages (only if Clarity is chosen).** (a) Mask all text and inputs everywhere. (b) Mask inputs only on signed-out public pages. Decision 181 already fixes full masking on signed-in pages. Suggested: (a), because the strict mode is one setting and has no exceptions to prove.
5. **Cloudflare beacon (operations).** (a) Turn off the automatic injection and use no beacon. (b) Turn it off and let `measure.js` start the beacon after consent and paint. Suggested: (a). GA4 already answers the question, and a second tool means a second disclosure. Either way Fred turns the injection off now, because it breaks P21 on every page today.
6. **Staging (operations).** (a) No ID on staging; the notice and loader are tested in Vitest and shown in the gallery. (b) A staging-only GA4 property, so the real `gtag.js` cost can be measured before launch. Suggested: (a), with the cost measured at the first production run (task 6.3).
7. **Search console verification (operations).** (a) DNS TXT records for both consoles. (b) A meta tag on production `/`. Suggested: (a). No site change, and it survives row 23 replacing Home.
8. **Disclosures and retention (legal).** (a) Production collection stays off (empty ID) until Fred and the lawyer confirm the responsible party, the privacy text, transfers and retention, with GA4 retention set to 2 months, the shortest Google offers [to check in the property settings when Fred creates it]. (b) The same, with 14 months. Suggested: (a). Page views need no long history, and a short retention is easier to disclose.
