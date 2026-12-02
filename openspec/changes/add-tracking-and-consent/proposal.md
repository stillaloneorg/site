## Why

Decision 171 says the site is measured with Google Analytics 4 and likely Microsoft Clarity, and is registered with Google Search Console and Bing Webmaster Tools. Decision 181 says every page is tracked, with Clarity masking all text and inputs on signed-in pages. Fred confirmed both tools at launch, each with its own choice (P100, "176.1b"). No consent notice and no way to change the choice exist yet (walkthrough R103). The privacy text at `/terms#privacy` (row 25, P78) lists only the site's own cookies.

There is also a breach today. Every staging page measured on 2026-12-02 requests `https://static.cloudflareinsights.com/beacon.min.js` on first render, before any consent [measured: `14-panel/research/20261202-staging-rows-25-26/README.md`, finding 1, 2026-12-02]. Cloudflare injects it at the edge, through Web Analytics automatic setup on the zone. The Worker does not emit it. As it stands it breaks P21, which allows no third-party request on first render, and it runs before any choice.

## What Changes

- **Nothing third-party before a choice.** No page's HTML references another origin, and none sends a ping, pixel, preconnect or DNS hint. The beacon goes: Fred turns off Cloudflare's automatic injection, and the site uses no beacon ("176.5a").
- **Two tools, two choices.** GA4 counts page views ("analytics"). Clarity records visits with all text and inputs masked on every page ("recordings", "176.4a"). Each has its own Worker var, its own cookie and its own checkbox. Nothing is sent by either tool until its own box is ticked ("176.2a", opt-in for everyone).
- **One notice, two cookies, one footer link.** On an eligible page, a visitor who has not chosen for a configured tool sees a server-rendered notice: one unticked checkbox per configured tool not yet decided, and two equal buttons, "Save choices" and "Decline". The notice is a fixed overlay with its own inline style, so nothing shifts and no extra request is made. The form posts to `/terms` with the account handlers' origin check. It sets `__Host-sa_analytics` and `__Host-sa_recordings` (`granted` or `denied`, 180 days, "176.3a"), only for the tools the form offered. The footer gains "Cookie choices", which leads to `/terms#cookie-choices`, where both choices can be read and changed without JavaScript.
- **One loader, after consent and after paint.** If at least one configured tool is granted, the page gets one deferred same-origin script, `/assets/tracking/v1/measure.js`, carrying the ID of each granted tool only. After the page has painted, it rechecks each tool's own cookie and the path, then starts each tool once. GA4 gets a fixed route label (`/benchmark`, never a query, fragment, handle or referrer). Clarity is masked before it starts and does not start on a URL with a query, or with a fragment that is not an anchor of the page.
- **Which pages.** An exact allowlist of GET routes that answer 200 HTML: `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark` and `/agent-setup`. Home (`/`, row 23) and `/analytics` (row 24) join when their rows add their paths. Signed-in pages are included, as decision 181 says. `/terms`, where the choice is changed, is never measured. Every other path, including `/l/…`, `/pair…`, `/agents/*`, `/desk/*`, sign-in, sign-up, OAuth, the gallery, chart files, errors and redirects, gets nothing.
- **How.** One middleware, registered in a `// row 33` block before every route, rewrites eligible responses with the Workers `HTMLRewriter`. It appends the notice or the loader to `body`, and marks every eligible response `private`. No page renderer changes.
- **Withdrawal.** Declining a tool sets its cookie to `denied` and expires that tool's own first-party cookies. Later pages do not start it. An open or restored tab running Clarity clears Clarity's cookies and reloads when it is shown again; the reloaded page does not start it.
- **Privacy text.** `/terms#privacy` gains both choice cookies, each tool's cookies, "Visit measurement", "Session recordings" and "Your choice" with the form (`id="cookie-choices"`). The text is drafted here; Fred and the lawyer confirm it, the responsible party, transfers and retention before production collects anything (Open Question 8, the one still open). "Films" stays: the poster is local, and Play loads YouTube whatever the measurement choices.
- **IDs.** Two Worker vars, `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID`, empty in both environments. An empty var turns that tool off: it is neither offered nor loaded. Staging stays empty ("176.6a").
- **Search consoles.** DNS TXT verification ("176.7a"), so the site serves nothing new.

Not built: a Cloudflare beacon, location lookup, a Content-Security-Policy, a tag manager or a consent platform, events beyond GA4's page view, and Clarity's custom tags or identify calls.

## What Fred should know

- **Now, in the Cloudflare dashboard:** turn off Web Analytics automatic setup for the zone (staging and production hostnames). Until then every page breaks P21, whatever this change does. A Worker test cannot see an edge injection, so this row's staging check confirms it.
- **Before production collects anything:**
  - GA4: create the property, turn off enhanced measurement and Google signals, set data retention (Open Question 8).
  - Clarity: create the project, set masking to Strict, and leave its Google Analytics integration off.
  - Give both IDs. They are public and go in `wrangler.jsonc`, after the local capture with the real IDs passes (task 6.4).
  - Add the DNS records for Search Console and Bing.
  - Nothing is registered or sent by this change.
- **Still open:** Open Question 8, disclosures and retention for both tools. Production collection stays off until you and the lawyer answer it.
- Decision 181 is carried: signed-in pages are measured, and Clarity masks all text and inputs on every page. GA4 receives only a route label. Clarity receives a masked recording of the layout, clicks and scrolls of an allowlisted page.
- Not every page is measured, although decision 181 says every page. `/terms` (where the choice is withdrawn), sign-in, sign-up, OAuth, pairing, the desk, errors and redirects send nothing, so no link, key or withdrawal visit reaches either tool. Home and `/analytics` join when rows 23 and 24 add their paths.
- The speed budget is expected to hold for a visitor who has not chosen or who declined, and is measured locally and at the edge. For a consenting visitor it is not proven. Both vendor scripts start after paint, but Clarity watches the page for the whole visit. Their cost is measured in task 6.4, and a missed budget comes to you (P21).

## Capabilities

### New Capabilities

- `tracking-and-consent`: eligible pages, the notice, the two choice cookies and the form, the measurement loader, the per-tool switches and the privacy additions.

### Modified Capabilities

- `site-shell` (row 02, as modified by row 25): the footer gains "Cookie choices".
- `design-system` (row 02, as modified by row 25): an eligible page may load the measurement loader besides its own deferred script, only after consent.
- `static-pages` (row 25) and `benchmark-page` (row 26): their page-script limits do not count a consenting visitor's loader.
- `static-pages` Privacy (row 25): the cookie list gains both choice cookies, separate lists of Google's and Microsoft's cookies, and the choices.

## Impact

- **New files:** `src/tracking/consent.tsx` (allowlist, middleware, notice with its inline style, `POST /terms` handler), `public/assets/tracking/v1/measure.js`, `test/tracking.test.ts`.
- **Edits outside the new files:**
  - `src/index.tsx`: one `// row 33` block, directly after the `X-Robots-Tag` middleware and before row 04, that registers `app.use("*", measurement)` and `app.post("/terms", ...postGuards, chooseMeasurement)`.
  - `src/design/shell.tsx`: the Contact column gains "Cookie choices" and `paths` gains `["Cookie choices", "/terms#cookie-choices"]`.
  - `src/pages/terms.tsx`: the privacy additions and the choice form, which reads both cookies.
  - `src/design/gallery.tsx`: one row 33 section with the notice, inert (`action` and `back` point at the gallery).
  - `test/design.test.ts`: the footer link list gains "Cookie choices".
  - `test/agent-pairing.test.ts`: its guarded-form test also visits `GET /terms`, because `POST /terms` joins the routes behind `postGuards`. Eligible pages and `/terms` keep sending no `no-referrer`, or their forms would post `Origin: null`.
  - `wrangler.jsonc`: `"GA4_MEASUREMENT_ID": ""` and `"CLARITY_PROJECT_ID": ""` in the `vars` of staging and production.
- **Not touched:** `src/accounts/session.ts`, route handlers and renderers (`src/pages/page.tsx`, `src/benchmark/`, `src/agents/`), `src/accounts/terms.tsx` (accepted wording and version), `src/design/film.tsx`, the shell's inline script, `public/_headers`, `public/assets/v2/` and `static-pages/`, `migrations/`, `src/desk/`.
- **Database:** none. The middleware reads only the request path, the method, the response status and type, two cookies and two vars.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live": `src/tracking/`, the allowlist, the vars; "State"), `docs/decisions.md`.
- **Depends on:** row 25 (`/terms#privacy`, footer), on `main`.
- **Parallel rows (P91):** 19, 22, 24 and 28 add their own `// row NN` blocks. A row that adds a public page adds its path to the allowlist (one line, D-2).
- **Outside the repository (Fred):** the dashboard steps above, Open Question 8 in `design.md`, and the edge check in tasks section 6.
