TDD: the executor writes the tests first and records the red run. The green suite ends each phase. Each scenario in `specs/analytics-page/spec.md` gets one test in `test/analytics.test.ts` (14 tests). As `test/static-pages.test.ts` does, call `app.request(req, undefined, env)` with `testEnv()` from `test/helpers/sign-in.ts`. Insert fixture rows into that environment's `totals`, `job_runs` and `projects`, with times set relative to `now()` rather than a faked clock. For the failure scenarios, pass an environment whose `DB.prepare` throws for the named table. Use `signedInPerson` for the signed-in scenario. The existing Status tests in `test/static-pages.test.ts` must stay green unchanged, which shows that D-4 changes no Status output. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, the code of rows 03, 05, 25 and 26, and the planning files named in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-9, six Open Questions) and the `analytics-page` delta
- [x] 1.3 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate add-analytics-page --strict` green
- [x] 1.4 Draft reviews: Astra high (read-only) and Gemini Neon high. Each finding accepted or refused with a reason, applied in one round
- [x] 1.5 Final-text review: Fable (read-only), 1 blocker, 4 should-fix, 5 nits; the blocker and the should-fix items fixed in one commit
- [x] 1.6 Pull request `feat/add-analytics-page--proposal` → `feat/add-analytics-page` (#44, merged at 51365bd)

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 6; answers recorded in `design.md` (P100, "174a", 2026-12-02: option (a) on all, (a) and (a) on question 5)
- [x] 2.2 Proposal merged into `feat/add-analytics-page`; `main` merged in if it moved (#44 merged at 51365bd; `main` merged in at b888300)

## 3. Shared read (D-4)

- **Files:** `src/pages/status.tsx`.

- [x] 3.1 Export `utc` and `readPublication(db, requested)`; `status()` calls it. Record that `test/static-pages.test.ts` stays green unchanged (f42289e: 13 of 13 green, file unchanged)

## 4. The page (D-1, D-2, D-5, D-6)

- **Files:** `src/analytics/page.tsx`, `public/assets/analytics/v1/analytics.css`, `src/index.tsx` (row 24 block), `test/analytics.test.ts`.

- [x] 4.1 Write the 14 scenario tests first; record the red run (2026-12-02 20:25: `npx vitest run test/analytics.test.ts` 14 of 14 failed, each with 404 for `/analytics`)
- [x] 4.2 Implement the route, the view switch, both views, the readouts, the unread line, the project list and the closing sentence; record the green run (2026-12-02 20:34: `npm run typecheck` clean; `test/analytics.test.ts`, `test/static-pages.test.ts` and `test/design.test.ts` 35 of 35 green)
- [x] 4.3 Show that two mutations are caught: printing `0` for a `null` total, and listing a draft project (`fmt(value ?? 0)` fails "A missing or malformed total is a gap, not zero"; `state IN ('open', 'paused', 'draft')` fails "Open and paused projects are listed, drafts are not"; 13 of 14 pass in each, page restored)
- [x] 4.4 `npm run typecheck` and the full suite green; `test/design.test.ts` passes with `analytics.css` (colour literals only in tokens), and every `var()` in `analytics.css` names a token defined in `public/assets/v2/tokens.css` (2026-12-03 09:34, after `main` was merged in and the review fixes: typecheck clean; `npm test` 315 of 315 in 20 files, 10.61 s; `analytics.css` has no colour literal and its 14 `var()` names are all defined in `tokens.css`, 0 missing; 2026-12-03 11:02, after `main` at `54ac3dd` was merged in: typecheck clean; `npm test` 328 of 328 in 21 files, 8.80 s)

## 5. Screenshots and knowledge layer

- [x] 5.1 `scripts/gallery-screenshots.sh`: add `["analytics", "/analytics"]` and `["analytics-work", "/analytics?view=work"]` to its paths, each with its own slug (both entries after `status` in `paths`)
- [x] 5.2 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": the Analytics page, `readPublication`, `public/assets/analytics/v1/`; "State"), `docs/decisions.md` (Fred's answers) (four rows in each "Where things live" table, one State sentence in each file, decision rows 101 to 110, renumbered from 80 to 89 when main was merged in)

## 6. Staging run (owed, after merge to `main` deploys staging)

Requests to staging carry the Access service token only to the staging origin (P27). The screenshot script cannot send Access headers (staging check of 2026-12-02, finding 5), so screenshots come from an Access-authenticated browser.

- [ ] 6.1 Both views at 1440, 1024 and 390 px in both themes, signed out and signed in; keyboard and visible focus on the view switch; JavaScript off; reduced motion on; at 1440 px the label "Lines waiting for a person" is not cut
- [ ] 6.2 Mobile Lighthouse, throttled, on both views: score at least 95, LCP at most 2.5 s (aim 1.5 s), CLS at most 0.1; record requests and bytes, cold and warm, beside `/status` measured the same day. Name any third-party request; the injected Cloudflare beacon is row 33's and is recorded, not counted against this row. Field p75 INP waits for traffic
- [ ] 6.3 With `wrangler d1 execute` on the staging database: `EXPLAIN QUERY PLAN` and rows read for the three reads of D-7, and the uncached response time of each view
- [ ] 6.4 `X-Robots-Tag: noindex, nofollow` on both views
- [ ] 6.5 Request `/status`, `/analytics` and `/analytics?view=work` within the same minute and confirm they show the same publication time; a publication landing between requests is a retry, not a failure
- [ ] 6.6 Failure states are covered by the isolated tests of section 4. Nothing is broken on staging to test them
