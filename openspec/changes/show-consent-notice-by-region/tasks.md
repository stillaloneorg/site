TDD: the executor writes the tests first and records the red run; the green suite ends the build. Each new or changed scenario in `specs/tracking-and-consent/spec.md` gets one test in `test/tracking.test.ts`, reusing row 33's helpers (`trackingEnv()`, `get()`, `consentNotices()`, `expectLoader()`, the fake `document` and `window` of the loader tests). Country requests pass `new Request(url, { headers, cf: { country } })` to `app.request(request, undefined, env)` (D-7). Every heavy step runs through the machine lock wrapper. The full suite runs once at the end.

Writer: the executor the integrator names at build time. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `origin/main` at `3a87998`: `src/tracking/consent.tsx`, `public/assets/tracking/v2/measure.js`, `src/pages/terms.tsx`, `test/tracking.test.ts`, the `add-tracking-and-consent`, `widen-measured-pages` and `fix-roadmap-film` changes
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-7), the `tracking-and-consent` and `static-pages` deltas
- [x] 1.3 `openspec validate show-consent-notice-by-region --strict` green
- [x] 1.4 One read-only review by Codex Astra; fixes in scope; verdict in the pull request body
- [x] 1.5 Pull request `feat/show-consent-notice-by-region--proposal` → `main`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves the proposal and approves the exact `/terms` text in `proposal.md`; the answer is recorded in `design.md`
- [x] 2.2 Carry the approved artifacts onto `feat/show-consent-notice-by-region`

## 3. Tests first

- **Files:** `test/tracking.test.ts`, `test/dispute-pages.test.ts`, `test/science-project.test.ts` (path `v2` → `v3` only).

- [x] 3.1 Write the scenario tests of the added requirement (outside the consent regions; consent regions and unknown countries; a saved choice in every country; error pages outside; the privacy page by country; no IDs) and of the two new loader scenarios (default start unless declined; no reload loop); point `measureSrc` and the loader import at `v3`; record the red run
- [x] 3.2 Existing tests keep their meaning with no `cf` (a consent region); none is deleted

## 4. Build

- **Files:** `src/tracking/consent.tsx`, `public/assets/tracking/v3/measure.js` (new; `v1` and `v2` untouched), `src/pages/terms.tsx` (four sentences, D-5).

- [x] 4.1 Add the country constant and `consentRegion()` (D-1); the *on* rule in the middleware's loop; `data-default="on"` on both loader tags outside the consent regions; the tag points to `v3` (D-2)
- [x] 4.2 Write `v3/measure.js` as `v2` plus `on()` used by `beginGa`, `beginClarity` and `withdraw` (D-3); record its raw and gzip bytes against `v2` (measured 2026-12-06: `v2` 3,318 raw / 1,311 gzip -9; `v3` 3,633 / 1,451, +140 bytes gzipped, after the frame guard from review)
- [x] 4.3 `CookieChoices`: the region paragraph (only when a tool is configured) and the "on until you decline" state line; `terms.tsx`: the four sentences, exactly as approved
- [ ] 4.4 `npm run typecheck`, `npm test` (through the lock wrapper), `openspec validate show-consent-notice-by-region --strict`

## 5. Knowledge layer and checks

- [x] 5.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("State": the notice only in consent regions; "Where things live": the country constant in `src/tracking/consent.tsx`), `docs/decisions.md` (510a)
- [ ] 5.2 Self-review of the diff against `main`; pull request with the check results

## 6. After merge (staging, owed with row 33's tasks)

- [ ] 6.1 Staging holds no ID, so its pages are unchanged: no notice and no `measure.js` on `/`, `/about` and `/terms`
- [ ] 6.2 Before any ID is set (row 33 task 6.4): a local run with test IDs, once with `cf.country` outside and once inside the consent regions (Wrangler's local `cf` object), confirms the notice and the loader per country, and the speed budget for a counted visitor is measured
