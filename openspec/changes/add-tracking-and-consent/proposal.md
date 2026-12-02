## Why

Decision 171 says the site is measured with Google Analytics 4 and likely Microsoft Clarity, and is registered with Google Search Console and Bing Webmaster Tools. Decision 181 says every page is tracked, with Clarity masking all text and inputs on signed-in pages. No consent notice and no way to change the choice exist yet (walkthrough R103). The privacy text at `/terms#privacy` (row 25, P78) lists only the site's own cookies.

There is also a breach today. Every staging page measured on 2026-12-02 requests `https://static.cloudflareinsights.com/beacon.min.js` on first render, before any consent [measured: `14-panel/research/20261202-staging-rows-25-26/README.md`, finding 1, 2026-12-02]. Cloudflare injects it at the edge, through Web Analytics automatic setup on the zone. The Worker does not emit it. As it stands it breaks P21, which allows no third-party request on first render, and it runs before any choice.

## What Changes

- **Nothing third-party before a choice.** No page's HTML references another origin, and none sends a ping, pixel, preconnect or DNS hint. The beacon goes: Fred turns off Cloudflare's automatic injection, and the site does not use it (Open Question 5 a).
- **One notice, one cookie, one footer link.** On an eligible page, a visitor with no valid choice sees a server-rendered notice with two equal buttons, "Allow" and "Decline". The notice is a fixed overlay, so nothing shifts. The choice is a plain form `POST /terms` with the account handlers' origin check. It is stored in one host-only cookie, `__Host-sa_consent` (`granted` or `denied`, 180 days, Open Question 3), which the loader may read but no other script needs. The footer gains "Cookie choices", which leads to `/terms#cookie-choices`. There the choice can be read and changed without JavaScript.
- **GA4 only, after consent and after paint (Open Question 1 a).** With a valid `granted` cookie, on an eligible page, in an environment with a measurement ID, the page gets one deferred same-origin script, `/assets/tracking/v1/measure.js`. After the page has painted, it rechecks the cookie and the path, then loads Google's `gtag.js` and sends one page view. The view carries a fixed route label (`/benchmark`, never a query, fragment, handle or referrer), with Google signals and ad personalisation off and host-only cookies of 180 days.
- **Which pages.** An exact allowlist of GET routes that answer 200 HTML: `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark` and `/agent-setup`. Home (`/`, row 23) and `/analytics` (row 24) are not on `main` yet; each row adds its path. Signed-in pages are included, as decision 181 says. `/terms`, where the choice is changed, is never measured. Every other path, including `/l/…`, `/pair…`, `/agents/*`, `/desk/*`, sign-in, sign-up, OAuth, the gallery, chart files, errors and redirects, gets nothing. A later row adds its page with one line.
- **How.** One middleware, registered in a `// row 33` block before every route so that it wraps them all, rewrites eligible responses with the Workers `HTMLRewriter`. It appends the notice or the loader to `body` and the notice stylesheet to `head`, and marks every eligible response `private`. No page renderer changes.
- **Withdrawal.** "Decline" sets `denied` and expires GA4's own cookies (`_ga`, `_ga_<id>`). Later pages load nothing, and a page already waiting in another tab stops at its recheck.
- **Privacy text.** `/terms#privacy` gains the consent cookie, Google Analytics's cookies, a "Visit measurement" section and a "Your choice" section with the form (`id="cookie-choices"`). The text is drafted here, and Fred and the lawyer confirm it before production collects anything (Open Question 8). "Films" stays: the poster is local, and Play loads YouTube whatever the measurement choice.
- **IDs.** One Worker var, `GA4_MEASUREMENT_ID`, empty in both environments until Fred creates the property. Empty means off: no notice and no loader, while the privacy page and its form keep working. Staging stays empty (Open Question 6 a).
- **Search consoles.** DNS verification (Open Question 7 a), so the site serves nothing new.

Not built: Microsoft Clarity and its masking (Open Question 1 b would add them), per-purpose controls (with one tool there is one purpose), location lookup, a Content-Security-Policy, a tag manager or a consent platform.

## What Fred should know

- **Now, in the Cloudflare dashboard:** turn off Web Analytics automatic setup for the zone (staging and production hostnames). Until then every page breaks P21, whatever this change does. A Worker test cannot see an edge injection, so this row's staging check confirms it.
- **Before production collects anything:** create the GA4 property; turn off enhanced measurement and Google signals in it, because the site sends only page views; set data retention (Open Question 8); give the measurement ID, which is public and goes in `wrangler.jsonc`; add the DNS records for Search Console and Bing. Nothing is registered or sent by this change.
- **Legal:** the consent model (opt-in everywhere), the cookie lifetime and the privacy wording need your word and the lawyer's (Open Questions 2, 3 and 8). Collection stays off in production until then.
- Decision 181 is carried: signed-in pages are measured too. GA4 sends only a route label, so no handle or page text reaches Google. Clarity's masking applies only if you choose Clarity (Open Questions 1 and 4).
- Not every page is measured, although decision 181 says every page. `/terms` (where the choice is withdrawn), sign-in, sign-up, OAuth, pairing, the desk, errors and redirects send nothing, so no link, key or withdrawal visit reaches Google. Home and `/analytics` join when rows 23 and 24 add their paths.

## Capabilities

### New Capabilities

- `tracking-and-consent`: eligible pages, the notice, the consent cookie and form, the measurement loader, the environment switch and the privacy additions.

### Modified Capabilities

- `site-shell` (row 02, as modified by row 25): the footer gains "Cookie choices".
- `design-system` (row 02, as modified by row 25): an eligible page may load the measurement loader besides its own deferred script, only after consent.
- `static-pages` (row 25) and `benchmark-page` (row 26): their page-script limits do not count a consenting visitor's loader.
- `static-pages` Privacy (row 25): the cookie list gains `__Host-sa_consent`, a separate list of Google's cookies, and the choice.

## Impact

- **New files:** `src/tracking/consent.tsx` (allowlist, middleware, notice, `POST /terms` handler), `public/assets/tracking/v1/{consent.css,measure.js}`, `test/tracking.test.ts`.
- **Edits outside the new files:**
  - `src/index.tsx`: one `// row 33` block, directly after the `X-Robots-Tag` middleware and before row 04, that imports the middleware and the handler and registers `app.use("*", measurement)` and `app.post("/terms", ...postGuards, chooseMeasurement)`.
  - `src/design/shell.tsx`: the Contact column gains "Cookie choices" and `paths` gains `["Cookie choices", "/terms#cookie-choices"]`.
  - `src/pages/terms.tsx`: the privacy additions and the choice form, which reads the cookie.
  - `src/design/gallery.tsx`: one row 33 section with the notice, inert (`action` and `back` point at the gallery).
  - `test/design.test.ts`: the footer link list gains "Cookie choices".
  - `wrangler.jsonc`: `"GA4_MEASUREMENT_ID": ""` in the `vars` of staging and production.
- **Not touched:** `src/accounts/session.ts`, route handlers and renderers (`src/pages/page.tsx`, `src/benchmark/`, `src/agents/`, `src/analytics/`), `src/accounts/terms.tsx` (accepted wording and version), `src/design/film.tsx`, the shell's inline script, `public/_headers`, `public/assets/v2/` and `static-pages/`, `migrations/`, `src/desk/`.
- **Database:** none. The middleware reads only the request path, the method, the response status and type, one cookie and one var.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": `src/tracking/`, the allowlist, the var; "State"), `docs/decisions.md`.
- **Depends on:** row 25 (`/terms#privacy`, footer), on `main`.
- **Parallel rows (P91):** 19, 22, 24 and 28 add their own `// row NN` blocks. A row that adds a public page adds its path to the allowlist (one line, D-2).
- **Outside the repository (Fred):** the dashboard steps above, the Open Questions in `design.md`, and the edge check in tasks section 6.
