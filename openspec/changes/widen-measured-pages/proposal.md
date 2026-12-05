## Why

Row 33 (`add-tracking-and-consent`, on `main` at `73a36c2`) lets GA4 and Microsoft Clarity measure six pages only: `/roadmap`, `/docs`, `/about`, `/status`, `/benchmark` and `/agent-setup` (its requirement "Only allowlisted pages can carry measurement" and design D-2). Fred now wants both tools on every page a person can browse: Home, Analytics, Rankings, Dashboard, Terms, sign-in, sign-up, the error pages and every page a later row adds, without that row having to add itself to a list (P131). The only pages left out are the two whose address is a secret link, the sign-in link `/l/…` and the pairing pages `/pair…` (P132, "215a", invariant 6). Consent does not change: nothing is loaded and nothing is sent before the visitor says yes, per tool. No measurement ID is set anywhere today, and this change sets none.

## What Changes

- **Every page, except a short list.** The exact allowlist becomes three paths left out by name: `/l/…`, `/pair…` and `/sign-in/confirm` (the page the `/l/…` link lands on, which shows the email address; Answer 4). Every other GET request that answers HTML with status 200, 404 or 500 can carry measurement. Things that are not pages stay out as today, because they are not HTML GET responses: POSTs, redirects, `/desk/*`, `/agents/*`, `/health`, `/agents.txt`, chart files. `/_gallery` is served only on staging, which never holds an ID. Rankings, Analytics and Dashboard, whose requirements allowed no script beyond the shell's, gain row 33's after-consent exception.
- **Error pages count under a fixed label.** A 404 or 500 page carries the loader, for GA4 only, with `/404` or `/500` and nothing of the address the visitor typed. Clarity does not record error pages (Answer 1).
- **The notice never sits where its form would fail.** It is added only to a 200 page that does not send `Referrer-Policy: no-referrer` (such a page posts with `Origin: null` and is refused). Error pages send it, so they never ask; a future page that sends it is safe without anyone remembering.
- **`/terms` measures after a yes and never asks.** Its "Your choice" section stays the one place to change or withdraw a choice; it never shows the notice.
- **A check replaces the allowlist's safety.** A test lists every route registered for GET or all methods whose path has a parameter or wildcard and fails when a new one is neither left out by name nor reviewed in the test. A query or fragment never reaches either tool (GA4 gets the path only; Clarity skips an address with `?`, and a page reached from an address with `?` or `#`, Answer 2), so a secret in the path is the main way left, and this test is what catches it; attribute values stay under invariant 6 and the marker run.
- **Loader, version 2.** `/assets/tracking/v2/measure.js` reads an optional `data-label`, and Clarity does not start when the previous page's address had a query or fragment (a Rankings search for a handle; Answer 2). `v1` stays for cached pages.
- **Where the notice sends a visitor back.** After the notice's form, `back` returns to the same page with its query, checked so that it can never leave the site. Without the query, a newcomer pairing an agent from `/sign-in?next=/pair/approve` would land on Home and lose the approval screen.
- **Privacy text.** The sentence "Sign-in, agent pairing, the desk, this page and error pages send nothing to either tool" is replaced: the emailed sign-in link and its confirmation page, agent pairing and the desk send nothing; an error page gives Google only `/404` or `/500` and is not recorded.

Not built: per-page lists, a token detector at run time, labels for pages that name a person (rows 20 and 21 decide when they add them; the route check stops them until they do), any new vendor setting, any ID.

## What Fred should know

- **Ease of use (P123, first):** a newcomer sees the same one notice on whatever page they land on first, Home and sign-in included, and is asked once per tool. Nothing new to install, read or click. **Efficiency (second):** no database read, no new request, no new script before a yes; the check per response is a path comparison.
- **Pages now measured after a yes:** `/` (Home), `/analytics`, `/rankings`, `/dashboard`, `/terms`, `/sign-in`, `/sign-up`, `/sign-out-everywhere`, the 404 and 500 pages, the six of row 33, and every page later rows add.
- **Left out:** `/l/…` (it only redirects), `/sign-in/confirm` (where that link lands; it shows the email address; not in P132's words; Fred left it out of both tools, Answer 4), `/pair` and `/pair/approve` (the pairing link and its check word).
- **Signed out,** `/dashboard`, `/agent-setup` and `/sign-out-everywhere` show a "Sign in to continue" card, counted as a view of that page, as row 33 already does for `/agent-setup`.
- **Home today is row 02's placeholder,** without the site's stylesheet, so the notice would show unstyled there until row 23 replaces it. No environment that holds an ID serves the placeholder today (staging has none; production is not promoted, P78).
- **Answers:** Fred approved with (a) on all four Open Questions ("226a", P142), recorded in `design.md` → Answers: GA4 counts error pages as `/404` and `/500` and Clarity does not record them; Clarity does not record a page reached from an address with a query or fragment; the Terms keep their version; `/sign-in/confirm` stays out of both tools.

## Capabilities

### Modified Capabilities

- `tracking-and-consent` (row 33): which pages can carry measurement (renamed requirement), where the notice shows, the loader's fixed label, the privacy page's referrer rule and the sentence on unmeasured pages.
- `static-pages` (row 25): the loader's path in the page-script limit becomes `/assets/tracking/v2/measure.js`.
- `rankings` (row 19), `analytics-page` (row 24), `dashboard` (row 22): their page-script limits gain row 33's exception for a consenting visitor's loader.

## Impact

- **Code (in the build):** `src/tracking/consent.tsx` (`eligible` set → a short left-out list and `eligiblePath()`; status 404 and 500; `data-label`; no notice on `/terms` or on a `no-referrer` response; `back` with its query and `destination()`; loader `v2`), `public/assets/tracking/v2/measure.js` (new; `v1` kept), `src/pages/terms.tsx` (one sentence), `test/tracking.test.ts`, `test/agent-pairing.test.ts` (its no-`no-referrer` check visits every page that can show the notice). Callers of the exported `eligible`: only `src/tracking/consent.tsx` itself.
- **Not touched:** `src/index.tsx` (the `// row 33` block stays as it is), route handlers and renderers, `src/accounts/`, `src/agents/`, `src/design/`, `public/_headers`, `wrangler.jsonc` (both IDs stay empty), `migrations/`, `TERMS_VERSION` (stays "1", Answer 3).
- **Database:** none.
- **Knowledge layer (in the build):** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": allowlist → left-out list), `docs/decisions.md`.
- **Depends on:** row 33 on `main`. Row 33's owed tasks 4.3 and 6.1 to 6.5 are restated in `tasks.md` with the wider page list; they still run before any ID is set.
- **Later rows (20, 21, 23 and the rest):** a new page is measured with no edit here. A new route with a parameter in its path fails the route check until its author either leaves it out by name or reviews it in the test.
