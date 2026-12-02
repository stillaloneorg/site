## Context

Row 33 adds visit measurement with two tools, GA4 and Microsoft Clarity, and the two choices that gate them. It reads rows 02, 04, 25 and 26 and changes none of their pages' content. The facts below were read on `main` at `0a7a5d6`. P91 and P95 start this proposal ahead of the first slice run. No page view data exists or is needed to design it. Fred answered seven of the eight Open Questions on 2026-12-02 (P100); his answers are under "Answers" and are applied throughout.

| Fact | Where | Consequence here |
| --- | --- | --- |
| Every staging page measured on 2026-12-02 (`/roadmap`, `/docs`, `/about`, `/terms`, `/status`, two `/benchmark` views) requests `static.cloudflareinsights.com/beacon.min.js` on first render. Production was not measured. Cloudflare's Web Analytics automatic setup injects it. The Worker does not emit it. | `14-panel/research/20261202-staging-rows-25-26/README.md`, finding 1 [measured, 2026-12-02] | Only the dashboard can remove it (D-8). |
| `public/_headers` sets `noindex` and immutable caching on `/assets/*` and has no Content-Security-Policy. | `public/_headers` | No CSP is added here (out of scope). New assets are cached immutable under a new folder. |
| `Shell` renders the header, `main`, the footer and one inline script of at most 1,024 bytes. The footer's Contact column is the address, Removal requests, Terms and Privacy (`/terms#privacy`). The signed-in header shows the handle and points. | `src/design/shell.tsx`, `add-design-system/specs/site-shell/spec.md`, `add-static-pages/specs/site-shell/spec.md` | The footer gains one link (D-4). The inline script is untouched. |
| Pages render through `staticPage` (`src/pages/page.tsx`), the benchmark's `c.render(<Shell …>)`, and the accounts' `page()` (sign-in, sign-up, Agent setup). Errors answer 404 or 500. | `src/pages/page.tsx`, `src/benchmark/page.tsx`, `src/accounts/session.ts`, `src/agents/routes.tsx`, `src/pages/routes.tsx` | One response-rewriting middleware covers all of them without editing any renderer (D-2). |
| `app.use` middleware in Hono wraps only the handlers registered after it. Row 04's session middleware returns early without a session cookie. It clears a stale cookie and continues as signed out. Signed-out `/agent-setup` answers 200 with a sign-in prompt. Signed-out `/` and `/benchmark` set no `Cache-Control`. | `src/index.tsx`, `src/accounts/session.ts`, `src/agents/routes.tsx`, `src/benchmark/page.tsx` | The row 33 block sits before row 04 (D-2). A rewritten response is made `private` (D-2). |
| Row 25 and 26 tests require the page stylesheet as the first child of `main` and count scripts. Their specs limit page scripts (static pages: at most one deferred script; Benchmark: no `<script src>`). | `test/static-pages.test.ts`, `test/benchmark.test.ts`, their spec deltas | The notice and loader go at the end of `body`, outside `main`. With no ID, as in those tests, nothing is added. The static-pages and benchmark-page requirements gain one narrow exception for a consenting visitor's loader. |
| `/terms` is served by GET only. Its `section#privacy` holds the email and handle paragraphs, "Cookies" ("Each cookie is set by this site." and six cookies) and "Films". The accepted `<Terms />` text comes before it and is not changed here. | `src/pages/terms.tsx`, `src/accounts/terms.tsx` | The privacy additions go in `section#privacy` (D-6). `POST /terms` records the choices (D-3). |
| `postGuards` (no-store and the same-origin check) protect account POSTs. `writeCookie` always sets HttpOnly. | `src/accounts/routes.tsx`, `src/accounts/session.ts` | The choice reuses `postGuards`. It sets its own readable `__Host-` cookies with Hono's `setCookie`, and `session.ts` is not edited (D-3). |
| Pages that carry a token (`/l/…`, `GET /pair`) and the static pages' 404 and 500 send `Referrer-Policy: no-referrer`; their 200 pages send none. `/sign-in/confirm` and `/pair/approve` send `same-origin`, because a page sending `no-referrer` posts its forms with `Origin: null`, which `postGuards` refuse. `next` on sign-in is an allowlisted site path. `test/agent-pairing.test.ts` checks that every route behind `postGuards` is reached by a form on a page that does not send `no-referrer`. | `src/accounts/routes.tsx`, `src/accounts/session.ts`, `src/agents/routes.tsx`, `src/pages/page.tsx`, `test/agent-pairing.test.ts` | Eligible pages and `/terms` must not send `no-referrer`, or the choice forms fail with 403. `POST /terms` joins that test's set, so the test visits `GET /terms`. No referrer header is added. |
| `Film` shows a local poster. A watch link and the page script insert the `youtube-nocookie.com` embed only on Play. | `src/design/film.tsx`, `public/assets/static-pages/v1/pages.js` | Films keep their own gate. Measurement consent neither replaces nor triggers it (D-6). |
| `wrangler.jsonc` has separate `staging` and `production` environments whose `vars` hold only `ENVIRONMENT`. | `wrangler.jsonc` | Two new vars per environment (D-7). |

Planning sources read: `12-plan/33-prompt-add-tracking-and-consent.md`; `12-plan/{00-brief,plan-final}.md`; `12-plan/walkthrough/results.md` (R103); `12-plan/data-inventory/gaps.md` (question 8); `08-brainstorm/decisions-2026-11-28.md` (171, 181, 208, 209); `08-brainstorm/easter-eggs/list.md`; `14-panel/decisoes.md` (P21, P27, P36, P47, P78, P80, P91, P95, P100); `14-panel/comum-executoras.md` (Performance); `14-panel/INTEGRACAO.md` (films); `14-panel/research/20261202-staging-rows-25-26/README.md`.

## Goals / Non-Goals

Goals: no third-party request before a choice or before paint. Two choices, one per tool, each easy to make, read and change, with or without JavaScript, and each independent of the other. GA4 page views that carry nothing personal from the page. Clarity recordings with all text and inputs masked. Staging never feeds production. The edge beacon is gone.

Non-goals: a Cloudflare beacon, location-based rules, a CSP, a tag manager or consent platform, events beyond GA4's page view, Clarity custom tags or identify calls, and search optimisation (its own change).

## Decisions

### D-1. Two tools, each with its own switch and its own choice

| Tool | Purpose (field and cookie) | Var | Starts only when |
| --- | --- | --- | --- |
| GA4 | `analytics`, `__Host-sa_analytics` | `GA4_MEASUREMENT_ID` | its var is set and its cookie is `granted` |
| Clarity | `recordings`, `__Host-sa_recordings` | `CLARITY_PROJECT_ID` | its var is set, its cookie is `granted`, and the URL is clean (D-5) |

The tools share the allowlist, the notice, the form, the loader file and the privacy page. They share no state: each reads only its own var and its own cookie, so granting, declining or expiring one never changes the other. A tool whose var is empty is off: it is not offered, not loaded, and its stored choice is kept for when it comes back.

Clarity carries the conditions this design set for it before "176.1b", now binding:

- Strict masking of all text and inputs on every page ("176.4a"): Fred sets the project to Strict, and the loader marks the whole document masked before Clarity's script is added (D-5).
- No recording on a URL with a query, or with a fragment that is not an `id` on the page (D-5).
- A synthetic-marker run in an authorised browser over text, inputs, hidden fields, link targets, attributes, URL and referrer on a signed-in page, with nothing marked leaving the page, before its ID is committed (task 6.4).
- Withdrawal that stops it in an open or restored tab (D-5).
- A "Session recordings" paragraph in the privacy text (D-6).

### D-2. Eligible pages: an exact allowlist, applied to the response

`src/tracking/consent.tsx` holds `const eligible = new Set(["/roadmap", "/docs", "/about", "/status", "/benchmark", "/agent-setup"])`. A `// row 33` block in `src/index.tsx` registers `app.use("*", measurement)` directly after the `X-Robots-Tag` middleware and before row 04. Hono runs `app.use` middleware only around handlers registered after it, so this placement is what makes it wrap every page. The middleware calls `await next()` and then acts only when all of the following hold:

- the method is GET;
- `c.req.path` is in the set;
- the response is 200 with `text/html`;
- at least one of the two vars is a non-empty string.

It then sets `Cache-Control: private, no-cache` on every such response, whatever the cookies, unless the response already says `no-store`, and rewrites it with `HTMLRewriter` when there is something to add (D-5). Signed-out `/benchmark` sets no cache header today, and a page that differs by cookie must not be shared by a cache.

Everything else passes untouched: `/terms`, `/l/…`, `/pair…`, `/agents/*`, `/desk/*`, `/sign-in…`, `/sign-up…`, `/auth/…`, `/_gallery`, `/benchmark/chart/*`, `/health`, `/agents.txt`, every 404 and 500, and every redirect.

`/terms` is left out on purpose. It is where a visitor goes to withdraw, so it never starts a tool and never shows the notice; its own form does the job (D-4).

Signed-in requests are eligible, as decision 181 says: `/agent-setup` and, later, Dashboard, Review and Profile and team. The session state is not consulted. A thrown session lookup ends in a 500, which is never eligible. A stale session is cleared and the request continues as signed out. A signed-out `/agent-setup` is a 200 sign-in prompt and is counted as a view of `/agent-setup`.

Rejected: passing eligibility from each renderer to an optional `Shell` prop (three renderers to edit, and a missed one fails silently); a denylist (a new route would be tracked by inheritance). A later row that adds a page reviews its response and adds the path to the set in its own change.

### D-3. The choice: one form, two cookies, a redirect to an allowlisted path

`POST /terms` (row 33 block, `...postGuards`) accepts:

- `offer`, repeated, each `analytics` or `recordings`: the tools this form asked about;
- `analytics` and `recordings`: checkboxes whose only value is `granted`;
- `decline`: present only when "Decline" was pressed;
- `back`.

For each offered tool it sets that tool's cookie: `granted` when its box was ticked and `decline` is absent, `denied` otherwise. A tool that was not offered keeps its cookie. An `offer` other than the two names, no `offer`, or a box value other than `granted` answers 400 and sets nothing. It works whether or not the vars are set, so a choice can always be read and withdrawn.

Each cookie is set with Hono's `setCookie` (prefix `host`, Secure, SameSite=Lax, Path=/, 180 days, "176.3a"). They are not HttpOnly, so that `measure.js` can recheck them just before it starts each tool (D-5). They hold only `granted` or `denied`.

When a tool is set to `denied`, its own first-party cookies are expired, and no others:

- GA4: `_ga` and every request cookie whose name starts with `_ga_`, host-only (`Max-Age=0; Path=/; Secure`). GA4 sets them host-only because the loader passes `cookie_domain: 'none'`. The names need no ID, so cleanup still works after the ID is emptied or changed.
- Clarity: `_clck` and `_clsk`, both host-only and with `Domain` set to the request's host, because Clarity chooses the cookie domain itself.

The names and domains are the vendors' documented ones [to check against the real cookies in task 6.4].

It answers 303 to `back` when `back` is a path in the eligible set, without query or fragment, and to `/terms#cookie-choices` otherwise. A missing or unknown cookie value grants nothing. The choices are never inferred from Play, sign-in, sign-up or the acceptance of the Terms, and the post writes no Terms acceptance.

### D-4. Where a visitor sees and changes the choices

- **Notice.** It shows on an eligible page when at least one configured tool has no valid cookie, and it offers only those tools. A tool already decided is not asked again and cannot be changed by the notice; that is the Terms page's job. With both tools undecided:

  ```html
  <aside class="consent" aria-label="Visit measurement">
   <p>May this site measure your visit? Nothing is sent unless you tick a box. <a href="/terms#cookie-choices">Details</a></p>
   <form method="post" action="/terms">
    <input type="hidden" name="offer" value="analytics"><label><input type="checkbox" name="analytics" value="granted"> Count page views (Google Analytics)</label>
    <input type="hidden" name="offer" value="recordings"><label><input type="checkbox" name="recordings" value="granted"> Record clicks and scrolls with all text hidden (Microsoft Clarity)</label>
    <input type="hidden" name="back" value="/about">
    <button>Save choices</button> <button name="decline" value="all">Decline</button>
   </form>
   <style>/* consent styles, tokens only */</style>
  </aside>
  ```

  A tool that is decided or whose var is empty has no line. The boxes always start unticked. Both buttons have the same style. The notice carries its own small `<style>` (tokens only), so a first visit makes no extra request and no stylesheet blocks render. The style also gives `body` a bottom padding of the notice's height, so the end of the page, the footer's Contact column included, can be scrolled clear of it. The markup is about 1.5 KB with both tools [estimated: the text above and about 600 bytes of style].
- **Footer.** The Contact column gains "Cookie choices" after Privacy, linking to `/terms#cookie-choices` (site-shell delta).
- **Terms page.** `section#privacy` gains `<h3 id="cookie-choices">Your choice</h3>`. For each configured tool it states the saved choice on its own line, for example "Counting page views: allowed." and "Recording visits: you have not chosen." (allowed, declined or not chosen). Each line has its own small form, offering that tool alone, with two buttons, "Allow" (`name` the tool, value `granted`) and "Decline" (`decline`), and no `back`, so the post returns to `/terms#cookie-choices`. A form left open in an old tab can therefore change only its own tool, never restore a choice withdrawn elsewhere. It works without JavaScript. With both vars empty it says "This site measures no visits now." and holds no form; nothing can load then, whatever was saved. The anchor sits inside `section#privacy`, so P78's `/terms#privacy` stays the privacy address.

### D-5. Loading order

1. The Worker renders the page as today. First render references only the site's origin.
2. When some configured tool has no valid choice, the middleware appends the notice, with its inline style, to `body`.
3. When at least one configured tool is `granted`, it appends one loader to `body`. The loader carries `data-route` (the path) and one data attribute per granted tool: `data-ga` (the GA4 ID) and `data-clarity` (the Clarity ID). A tool that is not granted has no attribute.

   ```html
   <script defer src="/assets/tracking/v1/measure.js" data-route="/about" data-ga="G-…" data-clarity="…"></script>
   ```

   The HTML has no vendor URL, no preconnect and no DNS hint. Steps 2 and 3 can both apply, for example when GA4 was granted before Clarity was configured.
4. `measure.js`, about 1.3 KB raw [estimated: the steps below], waits for the `load` event, then until `document.prerendering` is false (a page the browser prerenders ahead of a click), then two animation frames. Animation frames do not run in a hidden or prerendering document, so it starts only after a visible paint; task 6.4 records each vendor's start against first contentful paint. It runs once per page and stops if `location.pathname` differs from `data-route`. Then, for each tool with an attribute, it rechecks that tool's own cookie in `document.cookie` just before starting it, so a decline in another tab wins:
   - **GA4**, if `__Host-sa_analytics=granted`. It defines `dataLayer` and `gtag`, then calls `gtag('config', id, …)` with:
     - `page_location: location.origin + route`, `page_title: route`, `page_referrer: ''`;
     - `cookie_domain: 'none'`, `cookie_expires: 15552000`;
     - `allow_google_signals: false`, `allow_ad_personalization_signals: false`.

     Then it appends `https://www.googletagmanager.com/gtag/js?id=…` with `async`.
   - **Clarity**, if `__Host-sa_recordings=granted`, `location.search` is empty, and `location.hash` is empty or names an `id` on the page (the footer's `/about#method`, for example). It sets `data-clarity-mask="true"` on `document.documentElement`, which masks the whole page on top of the project's Strict setting. It defines the `clarity` queue, signals consent with Clarity's consent call (analytics storage granted, ad storage denied), and only then appends `https://www.clarity.ms/tag/{id}` with `async`. The attribute and the call are the vendor's documented ones [to check in task 6.4]. A fragment added later by an in-page link is also one of the page's own ids. The referrer is not checked: pages that carry a token send `no-referrer`, sign-in's `next` is an allowlisted path, and other sites' referrers reach the page as an origin only, by the browser's default.
5. **Withdrawal in an open or restored tab (Clarity only).** After starting Clarity, the loader listens for `pageshow` (a page restored from the back-forward cache) and `visibilitychange` (a tab shown again). If the recordings cookie no longer reads `granted`, it expires `_clck` and `_clsk` through `document.cookie`, since the running script may have rewritten them after the decline, and reloads the page. The reloaded page carries no Clarity attribute. Clarity cannot otherwise be stopped reliably, and the reload needs no vendor API. GA4 needs no listener: its one page view is already sent.

The site passes GA4 only the allowlisted path, and passes Clarity a masked page on a clean URL. What each vendor's script then sends (request headers, default events, the recording payload) is checked on real requests in task 6.4, with markers, before production collection is switched on. If any script fails, nothing else on the page depends on it.

Google's enhanced measurement is a property setting; Fred turns it off. The site configures only the page view, but GA4 still sends its own automatic events, such as the start of a session and the time a page stays open [to check in task 6.4's capture], and the privacy text names what the capture shows. Clarity's masking mode and its Google Analytics integration are project settings; Fred sets Strict and leaves the integration off.

### D-6. Privacy text additions (draft for Fred and the lawyer)

In `src/pages/terms.tsx`, inside `section#privacy`:

- **Cookies.** The list stays under "Each cookie is set by this site." and gains `__Host-sa_analytics` and `__Host-sa_recordings`: each remembers one choice for 180 days, and the site's measurement script reads it before starting that tool. Two lists follow:
  - "Set by Google Analytics, only if you allow page counting": `_ga` and `_ga_…`, for 180 days from your last visit. `_ga` holds a random identifier that lets Google tell one browser's visits apart.
  - "Set by Microsoft Clarity, only if you allow recordings": `_clck` (a random identifier) and `_clsk` (the current session), for the lifetimes Clarity sets [to check in task 6.4; the site cannot shorten them]. Microsoft may also set cookies on its own domains [to check in task 6.4].
- **New "Visit measurement".** "If you allow page counting, this site counts page views with Google Analytics 4 (Google). For each view the site gives Google the page's path without anything after "?" or "#", the same path as the title, and no referring page. Google also receives the random identifier in its `_ga` cookie and what any web request carries, such as your IP address and browser. The site sends no handle, email, page text or form content."
- **New "Session recordings".** "If you allow recordings, Microsoft Clarity records how the page is laid out and where you click, move and scroll. Every word and every field on the page is hidden before the recording starts, so Microsoft sees grey blocks, not text. No recording starts on an address with "?" or "#". Microsoft also receives the random identifier in its `_clck` cookie and what any web request carries, such as your IP address and browser."
- **Shared paragraph.** "Sign-in, agent pairing, the desk, this page and error pages send nothing to either tool. Google and Microsoft keep this data for the periods stated here before measurement starts. Declining stops that tool from your next page, or when you return to an open tab; it does not recall what was already sent. The founder's company in Brazil is responsible for this data (decision 208, to be confirmed by the lawyer); requests go to firstcontact@stillalone.org."
- **New "Your choice"** (D-4).
- **Films** is unchanged. A local poster needs no consent, and Play loads YouTube (Google) whatever the measurement choices.

The retention periods replace that sentence, and with the responsible party and transfers to Google and Microsoft they come from Open Question 8; the commit that sets an ID carries them. The company's legal name stays out of the repository until the launch Terms (P36). Until Question 8 is answered, collection stays off in production. Each sentence on what a vendor receives is checked against the capture of task 6.4 and corrected there if the capture shows more.

The accepted `<Terms />` wording and `TERMS_VERSION` are not changed. Whether the company can be the responsible party while hosting is on a personal account (decision 209) is for the lawyer. The draft label of row 25 stays on staging, and P78's block on production promotion until reviewed Terms replace the draft is unchanged.

### D-7. Environments and IDs

`wrangler.jsonc` gains `"GA4_MEASUREMENT_ID": ""` and `"CLARITY_PROJECT_ID": ""` in the `vars` of `staging` and `production`, and `npm run cf-typegen` regenerates the binding types. Both IDs are public, so they are not secrets. An empty or missing value turns that tool off (D-1). With both empty, the middleware adds nothing; the privacy page and `POST /terms` keep working. `npm run dev` is `wrangler dev --local --env staging`, so it sees the empty staging values; a local run with IDs passes `--var GA4_MEASUREMENT_ID:{id} --var CLARITY_PROJECT_ID:{id}` (tasks 4.3 and 6.4). Staging stays empty ("176.6a"), so it can never send to production's property or project. Fred fills in each production value in a signed commit after task 6.4 passes for that tool and Open Question 8 is answered. No ID, token, DNS record or vendor address is invented here. Staging keeps Cloudflare Access and `X-Robots-Tag`.

### D-8. The Cloudflare beacon

The edge injection cannot be removed by the Worker. Fred turns off Web Analytics automatic setup for the zone, and the site uses no Cloudflare beacon ("176.5a"). Task 6.1 compares the Worker's HTML with what the edge delivers on every allowlisted page and on `/sign-in`, and confirms that no injected script remains.

### D-9. Search consoles

DNS TXT verification for Google Search Console and Bing Webmaster Tools ("176.7a"). For each console Fred adds the production site, installs the record it gives him [to check: each console states its own method], requests verification and confirms ownership. The site serves nothing new and needs no consent.

### D-10. Performance (P21)

- Targets (P21): mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, and throttled mobile Lighthouse at least 95 on every page. Field INP waits for traffic.
- **First render, every visitor:** unchanged, except for the notice while a choice is missing. That adds about 1.5 KB of HTML, style included, and no request [estimated: a fixed box, two checkbox rows, wrapping, focus, tokens only]. The notice is in the first HTML, `position: fixed` at the bottom, and takes no space in the flow, so it should shift nothing; the body's bottom padding only adds room below the content. On a short page at 390 px its text may become the LCP element. Both are checked, not assumed (tasks 4.3 and 6.5). Its style sets `scroll-padding-bottom` on `html` to the notice's height at 390 px [estimated; measured in task 4.3], so a focused control scrolls into view above it. Every cookieless lab run in production sees this state.
- **JavaScript before consent:** 0 bytes added. The shell's inline script and the pages' own scripts are unchanged.
- **After consent:** `measure.js`, about 1.3 KB raw [estimated], plus each granted vendor script. Neither vendor script is measured yet [not measured: weight, main-thread time and requests of `gtag.js` and of Clarity's tag and recorder]. Both start after `load` and two frames, so they cannot delay first contentful paint, and LCP only if it lands after `load`. Neither adds visible elements [to check in task 6.4], so CLS should not change. They do add main-thread work, which counts in Lighthouse's TBT and in field INP. Clarity is the bigger risk, because it observes the page and its input events for the whole visit. So the budget is expected to hold for a visitor who has not chosen or who declined, measured locally in task 4.3 and at the edge in task 6.5, not here. For a consenting visitor it is an open measurement: task 6.4 records score, LCP, CLS, TBT and transferred bytes with GA4 only, Clarity only and both. A miss goes to Fred (P21).
- **Lab check of the site's own part:** staging has no IDs, so a local `wrangler dev` run with test IDs measures the notice and granted states, with both vendors' hosts blocked (task 4.3).
- No database read. Every eligible response is `private` (D-2). No shared cache holds a consent-specific response.

### D-11. Invariants

- 6 and 7: neither tool runs on `/l/`, `/pair`, `/agents/*` or `/desk/*`. The site gives GA4 no key, link token, handle or query. Clarity sees only masked text on a clean URL; task 6.4 checks the real requests of both. The IDs are public and the only new config. Workers Logs stay as they are. This change logs nothing new.
- 8 and 11: no easter egg in the notice, the cookie names, the controls or the privacy text.
- 10: the notice's style uses tokens only.
- 2 and 13: no total or points are shown or changed.
- P80: no local path or user name in any file.

## Risks

- The vendor scripts' cost is unknown until task 6.4. If a consenting page misses the budget, Fred decides (P21). Emptying one var turns that tool off at the next deploy.
- Google or Microsoft can change what their scripts collect by default. The property and project settings are Fred's and are listed in tasks section 6. A change in Clarity's masking would show in the marker run, which is repeated when Clarity's ID lands.
- A visitor who declines in one tab may already have sent views or recording from another open tab until that tab is shown again.
- Clarity records the referrer. A future page whose path or query holds a handle would show it there. Handles are public; keys and links never sit on a page that sends a referrer (`no-referrer` on `/l/…` and `GET /pair`). A row that adds such a page reviews this.
- An open tab that started Clarity keeps recording until it is shown again; it then clears Clarity's cookies and reloads. Two windows side by side, both visible, keep recording in the other window until it is hidden and shown or reloaded. If GA4 also ran there, the reload counts one more page view. Accepted: no cross-tab messaging is built for it.
- Page HTML restored from history after a var is emptied may still carry that tool's attribute and, with a `granted` cookie, start it once more.
- New public pages are not measured until their row adds the path. This is chosen, because a denylist would leak by default.
- `back` returns to the path without its query, so a visitor on `/benchmark?model=x` lands on `/benchmark` after choosing. Accepted.
- A preview deployment made with the production environment would carry the production IDs. Previews are not used today. If they are, a host check is one line.

## Rollback

Empty a var to turn its tool off at the next deploy; empty both to stop everything. Then remove the row 33 block, `src/tracking/`, the footer link, the privacy additions and the gallery section together. Keep the `public/assets/tracking/v1/` bytes for cached pages. Keep a privacy note for data already collected until its retention ends. DNS verification is independent of collection.

## Answers

Fred answered Questions 1 to 7 on 2026-12-02 (P100), in the chat of S-033, recorded in `14-panel/decisoes.md`. The record holds his labels and a summary; the labels are quoted. Each answer is applied above. Question 8 stays open below.

| # | Question | Answer, his words | Applied in |
| --- | --- | --- | --- |
| 1 | Launch tools | **(b)**: "176.1b", GA4 and Clarity at launch, "his decision 181 stands" (the record's summary). The proposal had suggested (a), GA4 only, departing from decision 181. | D-1 (two tools, two vars, two cookies, Clarity's binding conditions); D-3 and D-4 (one checkbox per tool); D-5 (per-tool start, masking, clean URL, reload on withdrawal); D-6 ("Session recordings", Microsoft's cookies); D-10 (budget with both scripts); tasks 4.3, 6.3 and 6.4; the spec's per-combination scenario. The GA4-only notice (one Allow and one Decline) and its single cookie are gone. |
| 2 | Consent model | **(a)**: "176.2a", opt-in for everyone. | D-3 and D-4: boxes start unticked, nothing is sent until a box is ticked and saved. |
| 3 | Cookie lifetime | **(a)**: "176.3a", 180 days. | D-3 (both choice cookies), D-5 (`cookie_expires` for GA4). Clarity's own cookie lifetimes are Clarity's and are disclosed (D-6). |
| 4 | Clarity masking on public pages | **(a)**: "176.4a", mask all text and inputs everywhere. | D-1 and D-5: Strict in the project, and the whole document marked masked before the script is added; task 6.4's marker run. |
| 5 | Cloudflare beacon | **(a)**: "176.5 176.6 176.7 a", the injection turned off and no beacon. | D-8. Option (b)'s beacon start is removed. |
| 6 | Staging | **(a)**: same label, no ID on staging. | D-7 (both vars empty on staging); task 6.4 runs locally with the real IDs. |
| 7 | Search console verification | **(a)**: same label, DNS TXT records. | D-9. Option (b)'s meta tag is removed. |
| 8 | Disclosures and retention | Open: "explain more" (the record's summary). | Rewritten below to cover Clarity. |

## Open Questions for Fred

8. **Disclosures and retention, for both tools (legal).** Production collection stays off (both vars empty) until this is answered. Four things are fixed before any ID is committed: the responsible party (decision 208, the founder's company in Brazil, confirmed by the lawyer); the privacy text of D-6; transfers, since Google and Microsoft process the data outside Brazil; and retention. GA4's retention is a property setting with two choices, 2 or 14 months [to check in the property settings], and applies to data tied to the `_ga` identifier, as used by explorations; standard reports are aggregates [to check: Google's documentation]. Clarity's retention is set by Microsoft and cannot be shortened by the site: recordings about 30 days, dashboards and heatmaps longer, about 13 months [to check: Microsoft's documentation, task 6.3].
   - (a) GA4 at 2 months. Clarity at Microsoft's fixed retention, with no recording kept beyond it (no favourites or labels, which Clarity keeps longer [to check]). The lawyer confirms the party, the text and the transfers.
   - (b) The same, with GA4 at 14 months.

   Suggested: (a). Page views need no long history, Clarity's recordings already expire on their own, and a short retention is easier to disclose.

## Cross-review of the draft (GA4-only design)

The two reviews below read the design before Fred's answers, when it proposed GA4 only. Their accepted fixes still stand where the text above keeps them.

Astra high (Codex, read-only) said "reject", with 19 findings, on the draft `2d74407`. Gemini Neon high could not run: its five-hour quota was exhausted (agy-run exit 4, nothing spent), and the round went ahead with Astra's findings alone. Applied in one round: `/terms` is not eligible; the middleware sits before row 04; the loader rechecks the cookie and path; rewritten responses are `private`; ordinary outbound links are allowed; the static-pages and benchmark-page script limits gain one narrow exception; binding conditions for Clarity; only each tool's own cookies are expired; the privacy draft carries decision 208, the contact address, the effect of withdrawal and P78; the lab check runs locally with a test ID.

Refused, with reasons: passing eligibility through each renderer (finding 8: one allowlisted middleware cannot miss a renderer); removing `back` (finding 9: it is limited to allowlisted paths); an environment-and-host check (finding 10: only production will hold IDs; recorded as a risk); treating a signed-out `/agent-setup` prompt or a stale session as ineligible (finding 3: the tools receive only the path or a masked page).

## Final-text review (GA4-only design)

Fable (read-only) found two blockers and seven should-fix items, fixed in one commit (`0519d7e`): the 500 scenario carries a session cookie so the lookup throws; the real-payload check runs locally before any ID is committed; `/` and `/analytics` left the allowlist; every eligible response is `private`; "What Fred should know" states which pages are not measured; the "no other event" rule covers only `measure.js`; the privacy text names the identifier and splits the site's cookies from the vendors'; a `static-pages` Privacy delta; nits.

Refused: `Referrer-Policy: strict-origin` on granted responses. GA4 is given an empty referrer, and sign-in reads `Referer`. With Clarity the referrer matters again; D-5 explains why no page can hand it a secret.

## Final-text review of the two-tool rework

Astra high (Codex, read-only) and Fable (read-only) read the reworked text at `30a082e`. Both said "ready after fixes". Astra's first run stalled with no output and was killed; the second run completed. Applied in one commit:

- The notice asks only about undecided tools, and each tool on `/terms` has its own form, so a stale form or one "Decline" click cannot change or restore the other tool's choice (both reviewers).
- The button reads "Decline" (both).
- The referrer fact is corrected: the static pages' 200s send no `Referrer-Policy`; eligible pages and `/terms` must not send `no-referrer`, and `test/agent-pairing.test.ts` visits `GET /terms` (Fable 1 and 2, Astra).
- `consent.css` is cut: the notice carries an inline style, which also pads the body so the footer can be scrolled clear (Fable 3 and 15).
- Clarity's referrer check is cut and its fragment check keeps the page's own anchors (Fable 6). It also makes Astra's referrer finding moot.
- The withdrawal reload is Clarity-only and clears Clarity's cookies first (Fable 7 and 14).
- `_ga_*` cleanup needs no ID (Astra).
- The loader waits out prerendering (Astra).
- The performance text no longer claims anything proven, and names the notice as a possible LCP element. The notice state is measured at the edge in task 6.5, which also gates the production IDs on the edge trace (Fable 8, Astra).
- The interim retention sentence (Fable 9).
- GA4's automatic events are disclosed from the capture (Astra).
- The request ban in the spec is scoped per tool (Astra).
- `/terms` offers only configured tools (Fable 13).
- `_ga` "from your last visit" (Fable 12).
- The benchmark-page wording (Fable 11).
- The 16 raw cookie pairs (Astra).
- The mutation task is cut (Astra).
- Risks gain stale history HTML and side-by-side windows (Fable 17, Astra).

Refused, with reasons:

- Requiring an observed first-contentful-paint entry before starting (Astra): animation frames after `load` in a visible, non-prerendering document already follow the first paint. Task 6.4 measures each vendor's start against first contentful paint.
- Messaging live windows on withdrawal and suppressing the extra GA4 view after a reload (Astra): both cases are rare and recoverable, so they are recorded as a risk instead.
- Describing the Clarity referrer gate in browser terms (Astra): the gate is cut.
- Fixing `tasks.md` 1.2's "eight Open Questions" (Fable 10): it is a done task's history.
