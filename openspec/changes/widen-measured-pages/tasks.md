TDD: the executor writes the tests first and records the red run; the green suite ends each phase. Each new or changed scenario in `specs/tracking-and-consent/spec.md` gets one test in `test/tracking.test.ts`, reusing row 33's helpers (`trackingEnv()`, `get()`, `consentNotices()`, `expectLoader()`, `signedInPerson`, the fake `document` and `window` of the loader tests). Tests that row 33 wrote for the six-page list are rewritten, not kept beside the new ones: "Excluded paths and responses get nothing", "An error on an eligible path gets nothing", "A signed-in page is eligible and private", "Signed-out /benchmark with test IDs is private", "No IDs, no measurement" and the privacy-page test. `measureSrc` and the loader import point to `v2`. The row 25 and 26 suites stay green unchanged (no ID in them). Every heavy step runs through the machine lock wrapper. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `73a36c2`, row 33's change, code and tests, the routes of rows 04, 06, 19, 22, 24, 25 and 26, and the planning files named in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-13, Open Questions), the `tracking-and-consent`, `static-pages`, `rankings`, `analytics-page` and `dashboard` deltas
- [x] 1.3 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate widen-measured-pages --strict` green
- [x] 1.4 Draft review: Astra high, Gemini Neon high and Grok, each read-only, each "ready after fixes"; one round of fixes, refusals in `design.md`
- [x] 1.5 Final-text review: Fable (read-only); blockers fixed in one commit
- [x] 1.6 Pull request `feat/widen-measured-pages--proposal` → `feat/widen-measured-pages`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approved with (a) on Open Questions 1 to 4 ("226a", P142); answers recorded in `design.md` → Answers; the spec was already written at (a)
- [x] 2.2 Proposal merged into `feat/widen-measured-pages`; `main` merged in if it moved (pull request 81 merged as fe6b83a; `main` b70a924 merged into `feat/widen-measured-pages--impl` as 1a8934b, no conflict)

## 3. Tests first

- **Files:** `test/tracking.test.ts`, `test/agent-pairing.test.ts`.

- [x] 3.1 Write the scenario tests of the renamed requirement (pages a person browses; secret-link pages and non-pages; error pages under a label; signed-in pages including `/dashboard`; pages without a cache header; no IDs; `back`; the route check) and of the changed requirements (privacy page; the error-page loader scenario). The route check reads `app.routes` from `src/index.tsx`, keeps routes registered for GET or for all methods whose path has `:` or `*`, and expects each to fail `eligiblePath` or be in the reviewed list `["/*", "/agents/*", "/desk/*", "/benchmark/chart/:file"]`, each with its reason; it is a function of the route list, so the test also feeds it the real list plus `/x/:token` and expects that name back. Also: the no-referrer scenario mounts `measurement` on a small Hono app; Home has no `main`, so the notice and loader helpers' `</main>` check is skipped for `/` until row 23; `test/agent-pairing.test.ts` "No page holding a guarded form sends no-referrer" visits every page of the first scenario with test IDs. Record the red run (2026-12-03: 21 of 55 tests in the two files fail against the old code, for the missing `v2` loader, the missing `eligiblePath`, the old `back`, cache headers and privacy sentence)
- [x] 3.2 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule (none fitted: the new symbols are named by the design or are plain test helpers)

## 4. Build

- **Files:** `src/tracking/consent.tsx`, `public/assets/tracking/v2/measure.js` (new; `v1` untouched), `src/pages/terms.tsx` (one sentence, D-11).

- [x] 4.1 Replace `eligible` with the left-out lists and `eligiblePath()` (D-1); widen the middleware to status 200, 404 and 500; no notice on `/terms` or on a response that sends `no-referrer`; on 404 and 500 the loader only for GA4, with `data-label` and without `data-route` or `data-clarity` (D-3); the notice's `back` with its query and `destination()` per D-10; the loader tag points to `v2`
- [x] 4.2 Write `v2/measure.js` as `v1` plus `data-label` and the referrer check (D-9); record its raw and gzip bytes (3,318 raw and 1,311 gzip at level 9, against `v1`'s 3,115 and 1,235 measured the same way)
- [x] 4.3 Change the privacy sentence (D-11); `TERMS_VERSION` stays "1" (Answer 3)
- [x] 4.4 Green: `npm run typecheck`, the full suite, `openspec validate widen-measured-pages --strict`; one mutation each for the left-out list (drop `/sign-in/confirm`), the label (send `data-route` on a 404), `back` (accept `//`; drop the query) and the referrer check, each turning its test red (all red, with four more for the `no-referrer` rule, `/terms`, `/pair` and a notice on error pages; suite 405 passed)
- [x] 4.5 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": the left-out list in `src/tracking/consent.tsx`, `v2` loader; "State": every page a person browses can be measured after consent, except the sign-in link's and pairing pages), `docs/decisions.md` (Fred's answers)

## 5. Row 33's owed checks, with the wider page list

These replace row 33's tasks 4.3 and 6.1 to 6.5 where their page lists change, and run at the same points: before any ID is committed. Requests to staging carry the Access service token only to the staging origin (P27).

- [ ] 5.1 (row 33 task 4.3) Local lab run with `wrangler dev` and test IDs for both tools, Lighthouse mobile on `/`, `/roadmap`, `/benchmark`, `/rankings`, `/analytics`, `/sign-in` and `/sign-up` (pending sign-up), fresh (notice) and with both cookies `granted` with `googletagmanager.com` and `clarity.ms` blocked. Record score, LCP, CLS, requests and raw, gzip and transferred bytes; keyboard focus reaches both notice buttons; at 390 px the notice covers no focused control, including the email field and "Send link" on `/sign-in` and "Create account" on `/sign-up`; the last footer link can be scrolled clear of the notice
- [ ] 5.2 (row 33 task 6.1) Fred has turned off Cloudflare Web Analytics automatic setup. A cold load on staging of `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/benchmark`, `/analytics`, `/rankings`, `/sign-in`, signed-out `/dashboard` and `/agent-setup`, and one 404, traced with headless Chrome or Lighthouse, shows no request to `static.cloudflareinsights.com` or to any origin other than the site, and the delivered HTML matches the Worker's apart from Cloudflare's headers
- [ ] 5.3 (row 33 task 6.2) Staging has no IDs: the pages of 5.2 carry no notice or `measure.js`. Mobile Lighthouse on `/roadmap` scores at least 95 with CLS at most 0.1. Gallery screenshots unchanged from row 33
- [ ] 5.4 (row 33 task 6.3) Unchanged: Fred's GA4 and Clarity settings, recorded before any ID is committed
- [ ] 5.5 (row 33 task 6.4) Before the commit that sets a real ID in any environment, the local run with the real IDs, as row 33 wrote it, with these pages added: the marker run on signed-in `/dashboard` as well as `/agent-setup`; `/sign-in` with a marker typed into the email field and `/sign-up` with a pending sign-up whose email is a marker; a 404 at an address holding a marker and an email address; `/terms` with both tools granted, then a decline there; `/rankings?find=` with a marker handle, then a link to `/about`; a pairing trip from `/pair/approve` through the notice on `/sign-in?next=…` to the approval screen. Pass also means: GA4 receives `/404` and never the marker on the 404; Clarity does not start there; no request to either vendor carries the marker handle, the email, or `document.title` of a page in clear; the decline on `/terms` stops Clarity in that tab. Hard stop: if the `/sign-up` hidden email or a page title appears in any request, Clarity's ID is not committed until that page is left out of Clarity
- [ ] 5.6 (row 33 task 6.5) Before either ID is committed to production, and again at launch (row 34): Fred confirms both search console verifications and 5.2 passes on production; mobile Lighthouse without cookies (the notice state) on `/roadmap` and `/sign-in` scores at least 95 with CLS at most 0.1
