TDD: the executor writes the tests first and records the red run. The green suite ends each phase. Each scenario in `specs/tracking-and-consent/spec.md` and the new `design-system` scenario gets one test in `test/tracking.test.ts`, 12 tests in all. The modified `site-shell` footer scenarios keep their tests in `test/design.test.ts`, with "Cookie choices" added to the expected list. Call `app.request(req, undefined, env)` with `testEnv()` from `test/helpers/sign-in.ts`, and set `GA4_MEASUREMENT_ID` in that environment. Use `signedInPerson` for the signed-in scenario. The loader scenario runs `measure.js` against a minimal fake `document` and `window` in the Workers pool, with no browser and no new dependency. The row 25 and 26 suites must stay green unchanged, which shows that no ID means no change. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, the code of rows 02, 04, 25 and 26, and the planning files named in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-11, eight Open Questions), the `tracking-and-consent`, `site-shell` and `design-system` deltas
- [x] 1.3 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate add-tracking-and-consent --strict` green
- [ ] 1.4 Draft reviews: Astra high (read-only) and Gemini Neon high; each finding accepted or refused with a reason, applied in one round
- [ ] 1.5 Final-text review: Fable (read-only); blockers fixed in one commit
- [ ] 1.6 Pull request `feat/add-tracking-and-consent--proposal` → `feat/add-tracking-and-consent`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 8; answers recorded in `design.md`
- [ ] 2.2 Proposal merged into `feat/add-tracking-and-consent`; `main` merged in if it moved

## 3. Choice and cookie (D-3, D-4)

- **Files:** `src/tracking/consent.tsx`, `src/accounts/session.ts` (`lifetimes`), `src/index.tsx` (row 33 block), `src/pages/terms.tsx`, `test/tracking.test.ts`.

- [ ] 3.1 Write the tests for the POST, privacy-page and footer scenarios first; record the red run
- [ ] 3.2 Implement `POST /terms`, the cookie, the `_ga` expiry and the "Your choice" section with the privacy additions of D-6; record the green run

## 4. Middleware, notice and loader (D-2, D-5)

- **Files:** `src/tracking/consent.tsx`, `public/assets/tracking/v1/consent.css`, `public/assets/tracking/v1/measure.js`, `src/index.tsx`, `wrangler.jsonc` (`GA4_MEASUREMENT_ID: ""` in both environments), `test/tracking.test.ts`.

- [ ] 4.1 Write the allowlist, notice, loader and `design-system` scenario tests first; record the red run
- [ ] 4.2 Implement the middleware with `HTMLRewriter` and the two assets; run `npm run cf-typegen`; record the green run and the raw and gzip bytes of both assets and of the notice markup
- [ ] 4.3 Show that two mutations are caught: dropping the 200 check (a 404 gets the notice), and sending `location.href` as `page_location`

## 5. Shell, gallery and knowledge layer

- **Files:** `src/design/shell.tsx` (footer and `paths`), `src/design/gallery.tsx` (row 33 section, inert, every input `id` paired with a `label`), `test/design.test.ts` (footer list).

- [ ] 5.1 Footer link and gallery section; `npm run typecheck` and the full suite green
- [ ] 5.2 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": `src/tracking/`, the allowlist, `GA4_MEASUREMENT_ID`; "State"), `docs/decisions.md` (Fred's answers)

## 6. Edge and staging checks (owed, after merge to `main` deploys staging)

Requests to staging carry the Access service token only to the staging origin (P27).

- [ ] 6.1 Fred has turned off Cloudflare Web Analytics automatic setup. A cold load of `/roadmap` and `/about` on staging, traced with headless Chrome or Lighthouse, shows no request to `static.cloudflareinsights.com` or to any origin other than the site
- [ ] 6.2 Staging has no ID: every allowlisted page is byte-for-byte the row 25 and 26 output, apart from the new footer link. Mobile Lighthouse on `/roadmap` scores at least 95 with CLS at most 0.1. The notice is seen in the gallery screenshots at 1440 and 390 px in both themes, with keyboard focus on both buttons
- [ ] 6.3 At the first run with a real ID (production after Open Question 8, or a staging property under Open Question 6 b): one fresh visit (notice, no third-party request) and one consenting visit. Record when `gtag.js` starts relative to first contentful paint, its transferred bytes, the Lighthouse score, LCP, CLS and TBT, and the page-view payload (path only, no query, referrer or handle). Report a missed budget to Fred
- [ ] 6.4 Fred's GA4 property settings, recorded as done: enhanced measurement off, Google signals off, data retention per Open Question 8
- [ ] 6.5 At launch (row 34): Fred confirms both search console verifications and repeats 6.1 on production
