TDD: the executor writes the tests first and records the red run. The green suite ends each phase. Each scenario in `specs/tracking-and-consent/spec.md` and the new `design-system` scenario gets one test in `test/tracking.test.ts`, 16 tests in all; the combination scenario is one table-driven test over its 16 raw cookie pairs. The modified `static-pages` and `benchmark-page` scenarios keep their tests unchanged, which run with no ID, except the static-pages Privacy test, which gains both choice cookies, the separate `_ga` and `_clck` lists and `id="cookie-choices"`. The modified `site-shell` footer scenarios keep their tests in `test/design.test.ts`, with "Cookie choices" added to the expected list. Call `app.request(req, undefined, env)` with `testEnv()` from `test/helpers/sign-in.ts`, and set `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID` in that environment as each scenario says. Use `signedInPerson` for the signed-in scenario. The loader scenarios run `measure.js` against a minimal fake `document` and `window` in the Workers pool, with no browser and no new dependency. Apart from that Privacy test, the row 25 and 26 suites must stay green unchanged, which shows that no ID means no change. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, the code of rows 02, 04, 25 and 26, and the planning files named in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-11, eight Open Questions), the `tracking-and-consent`, `site-shell` and `design-system` deltas
- [x] 1.3 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate add-tracking-and-consent --strict` green
- [x] 1.4 Draft review: Astra high (read-only), 19 findings, applied in one round with refusals in `design.md`. Gemini Neon high could not run (quota exhausted)
- [x] 1.5 Final-text review: Fable (read-only), 2 blockers and 7 should-fix; fixed in one commit, refusals in `design.md`
- [x] 1.6 Pull request `feat/add-tracking-and-consent--proposal` → `feat/add-tracking-and-consent` (PR 48)
- [x] 1.7 Rework to Fred's answers to Questions 1 to 7 (P100): GA4 and Clarity, each with its own var, cookie and checkbox; answers recorded in `design.md`; Question 8 rewritten to cover Clarity
- [x] 1.8 Final-text review of the rework, one round: Astra high and Fable (both read-only), each "ready after fixes"; fixes in one commit, refusals in `design.md`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves (all eight Open Questions are answered and recorded in `design.md`, P100 and P101) → checked against the decision log: the Answers table matches P100 ("176.1b" to "176.7a") and P101 ("176.8"); build ordered by P107 ("186a")
- [x] 2.2 Proposal merged into `feat/add-tracking-and-consent`; `main` merged in if it moved → PR 48 merged as `3331bb9`; `origin/main` merged into the build branch as `e26182c`, no conflict

## 3. Choice and cookie (D-3, D-4)

- **Files:** `src/tracking/consent.tsx`, `src/index.tsx` (row 33 block, before row 04), `src/pages/terms.tsx`, `test/tracking.test.ts`, `test/agent-pairing.test.ts` (the guarded-form test visits `GET /terms`).

- [x] 3.1 Write the tests for the POST, privacy-page and footer scenarios first; record the red run → red: 6 of 44 failed in `tracking`, `static-pages` and `agent-pairing` (the footer test moves with its code to 5.1)
- [x] 3.2 Implement `POST /terms`, the two cookies, the expiry of `_ga`, `_ga_*`, `_clck` and `_clsk` and the "Your choice" section with the privacy additions of D-6; record the green run → green: 52 of 52 in those three files and `design`; `npm run typecheck` clean. The two vars entered `wrangler.jsonc` here, because `/terms` reads them

## 4. Middleware, notice and loader (D-2, D-5)

- **Files:** `src/tracking/consent.tsx`, `public/assets/tracking/v1/measure.js`, `src/index.tsx`, `wrangler.jsonc` (`GA4_MEASUREMENT_ID: ""` and `CLARITY_PROJECT_ID: ""` in both environments), `test/tracking.test.ts`.

- [x] 4.1 Write the allowlist, combination, configured-tools, loader and `design-system` scenario tests first; record the red run → red: 5 of 13 failed (middleware), then 8 of 16 with the loader tests; 16 tests in all
- [x] 4.2 Implement the middleware with `HTMLRewriter`, the notice with its inline style, and `measure.js`; run `npm run cf-typegen`; record the green run and the raw and gzip bytes of `measure.js` and of the notice markup with its style → green: 16 of 16 in `tracking`; one mutation (GA4 without its cookie recheck) fails its test. `measure.js` 2,929 bytes raw, 1,204 gzip (estimate was 1.3 KB raw). Notice with both tools adds 1,555 to 1,559 bytes raw and 578 to 605 gzip to `/about`, `/roadmap` and `/benchmark`; GA4 only 1,277 to 1,281 raw. A consenting visitor's loader tag adds 128 to 132 raw
- [ ] 4.3 (owed: not run in this build; Lighthouse runs are listed as owed) Local lab run with `wrangler dev` and test IDs for both tools: Lighthouse mobile on `/roadmap` and `/benchmark`, fresh (notice) and with both cookies `granted` with `googletagmanager.com` and `clarity.ms` blocked. Record score, LCP, CLS, requests and raw, gzip and transferred bytes; keyboard focus reaches both notice buttons, the notice covers no focused control at 390 px, and the last footer link can be scrolled clear of the notice

## 5. Shell, gallery and knowledge layer

- **Files:** `src/design/shell.tsx` (footer and `paths`), `src/design/gallery.tsx` (row 33 section, inert, every input `id` paired with a `label`), `test/design.test.ts` (footer list).

- [x] 5.1 Footer link and gallery section; `npm run typecheck` and the full suite green → full suite 317 of 317 in 20 files (7.0 s); typecheck clean; `openspec validate --strict` valid. The footer test gained "Cookie choices" here, with its code
- [x] 5.2 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": `src/tracking/`, the allowlist, `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID`; "State"), `docs/decisions.md` (Fred's answers) → four rows in each "Where things live" table, one sentence in both "State" paragraphs, `POST /terms` in the README route table, decisions 96 to 101 (renumbered 132 to 137 in the review fixes)

## 6. Edge and staging checks (owed, after merge to `main` deploys staging)

Requests to staging carry the Access service token only to the staging origin (P27).

- [ ] 6.1 Fred has turned off Cloudflare Web Analytics automatic setup. A cold load of every allowlisted page and of `/sign-in` on staging, traced with headless Chrome or Lighthouse, shows no request to `static.cloudflareinsights.com` or to any origin other than the site, and the delivered HTML matches the Worker's apart from Cloudflare's headers
- [ ] 6.2 Staging has no IDs: allowlisted pages carry no notice or `measure.js`, and differ from the row 25 and 26 output only by the footer link and, on `/terms`, the privacy additions. Mobile Lighthouse on `/roadmap` scores at least 95 with CLS at most 0.1. The notice is seen in the gallery screenshots at 1440 and 390 px in both themes, with keyboard focus on both buttons
- [x] 6.3 Fred's vendor settings, recorded as done before any ID is committed. GA4: enhanced measurement off, Google signals off, data retention 2 months (P101). Clarity: masking Strict, Google Analytics integration off, and its retention and cookie lifetimes as its settings state them, copied into the privacy text Superseded 2026-12-07 by Fred's P340 and 538a (decision 361): the settings as they stand are recorded in `widen-measured-pages` task 5.4
- [ ] 6.4 Before the commit that sets a real ID in any environment: a local run, `npx wrangler dev --env staging --var GA4_MEASUREMENT_ID:{the property's ID} --var CLARITY_PROJECT_ID:{the project's ID}`. One fresh visit (notice, no third-party request), then visits with GA4 only, Clarity only and both granted. For each, record when each vendor script starts relative to first contentful paint, its transferred bytes, and the Lighthouse score, LCP, CLS and TBT. Record every request to Google and Microsoft with its headers and body (decompressing Clarity's uploads). Use one visit with markers in the query, fragment and referrer, and one signed-in `/agent-setup` with markers in text, an input, a hidden field, a link target and an attribute. Pass means: no marker and no handle in any request; GA4 receives only the path; Clarity's recording shows only masked text; the real cookie names and lifetimes match D-3 and D-6 (Clarity's cookie domain can be confirmed only on the repeat at the real host). Withdraw in a second tab and check that a first tab running Clarity clears `_clck` and `_clsk` and reloads when shown again and when restored with Back. Name in the privacy text what the capture shows each vendor receives, and check the retention sentence against the settings of 6.3. A tool's ID commit waits until its part passes; a missed budget goes to Fred. Repeat the capture once on the environment that receives the IDs Run 2026-12-07 with the wider page list as `widen-measured-pages` task 5.5: not passed on the first run, passed on the rerun under the loosened rules of decision 362; results there
- [ ] 6.5 Before either ID is committed to production, and again at launch (row 34): Fred confirms both search console verifications and 6.1 passes on production; mobile Lighthouse on `/roadmap` without cookies (the notice state) scores at least 95 with CLS at most 0.1

## Build review fixes (review of pull request 57)

Review: `14-panel/prompts/review-fixes/revg-add-tracking-and-consent.out.md`, "approve-with-fixes", 6 should-fix and 11 nits. Fixed here: should-fix 1 to 5 and nits 7, 8, 11 to 15 and 17. Writer: Grok (four runs), tests first, then fixes; the Claude session reviewed each diff, ran the checks and mutations under the machine lock, and wrote the spec, design and docs text. Row 6 (task 4.3) is not run here and stays owed before any ID is committed; nits 9, 10 and 16 are accepted as they are.

- [x] R.1 (should-fix 1) "Signed-out /benchmark with test IDs is private": no cookie and both `denied` carry `Cache-Control: private`. Proof: deleting the middleware's `private, no-cache` line (M1) turns it red
- [x] R.2 (should-fix 2) Privacy text: "No recording starts on an address with “?”, or with “#” unless it points to a section of the page." D-6's draft follows
- [x] R.3 (should-fix 3) The gallery sample renders as `div.consent.consent-sample`; the live notice stays `aside.consent`. The excluded-paths, `POST /sign-up` and 500 tests assert `consentNotices()` is empty. Proof: red on `/_gallery` before the fix, green after
- [x] R.4 (should-fix 4) Privacy text: "Declining stops that tool from your next page; recordings also stop when you return to an open tab." D-6's draft follows
- [x] R.5 (should-fix 5) `gtag('js', new Date())` kept (integrator's decision). The loader requirement now reads "apart from gtag's `js` start command, which carries only the time"; D-5 gains one line. Task 6.4 confirms on real requests
- [x] R.7 (nit 7) The invalid `box-shadow:var(--shadow)` declaration is removed from the notice style
- [x] R.8 (nit 8) "A prerendered page starts only after it is shown". Proof: ignoring `document.prerendering` (M16) turns it red
- [x] R.11 (nit 11) Decision 136 is worded as decisions: turn off the beacon, verify by DNS TXT
- [x] R.12 (nit 12) "Measurement IDs (public, empty in staging and production)" in `README.md`, `CLAUDE.md` and `AGENTS.md`
- [x] R.13 (nit 13) A whitespace-only ID counts as not configured (`id.trim() !== ""`)
- [x] R.14 (nit 14) `measure.js` starts GA4 and Clarity in separate functions, each in its own `try`. Edited in place under `v1/`: the file has never been deployed (both IDs empty, branch not merged). 3,087 bytes raw, 1,220 gzip
- [x] R.15 (nit 15) The privacy test finds the site's cookie list by `__Host-sa_session`; choice cookies and the `_ga` expiry lines assert no `Domain=`. Proof: a `Domain` on the `_ga` expiry turns "Declining clears only the tools' own cookies" red. A `domain` on the choice cookie cannot fail: Hono's `host` prefix drops it
- [x] R.17 (nit 17) This change's decision rows renumbered 96–101 → 132–137 (96 to 131 go to four other changes)
- [x] R.18 Green: `npm run typecheck` clean; `npm test` 319 of 319 in 20 files, 8.6 s (394 of 394 in 24 files after merging `main`); `openspec validate add-tracking-and-consent --strict` valid
