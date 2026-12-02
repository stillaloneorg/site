TDD: the executor writes the tests first and records the red run. The green suite ends each phase. Each scenario in `specs/analytics-page/spec.md` gets one test in `test/analytics.test.ts` (9 tests). Use `exports.default.fetch` on staging. Insert fixture rows into `totals`, `job_runs` and `projects` with times moved relative to `now()`, not a faked clock. For the failure scenarios, use a `DB` wrapper whose `prepare` throws on the named table. The existing Status tests in `test/static-pages.test.ts` must stay green unchanged, which proves D-4 changes no Status output. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `0a7a5d6`, the code of rows 03, 05, 25 and 26, and the planning files named in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-9, six Open Questions), the `analytics-page` delta
- [x] 1.3 `openspec validate add-analytics-page --strict` green
- [ ] 1.4 Draft reviews: Astra high (read-only) and Gemini Neon high; each finding accepted or refused with a reason, applied in one round
- [ ] 1.5 Final-text review: Fable (read-only); blockers fixed in one commit
- [ ] 1.6 Pull request `feat/add-analytics-page--proposal` → `feat/add-analytics-page`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 6; answers recorded in `design.md`
- [ ] 2.2 Proposal merged into `feat/add-analytics-page`; `main` merged in if it moved

## 3. Shared read (D-4)

- **Files:** `src/pages/status.tsx`, `test/analytics.test.ts`.

- [ ] 3.1 Write the freshness scenario test first (Analytics and Status agree on staleness and a failed run); record the red run
- [ ] 3.2 Move the totals and job-run read and the stale test into exported `readPublication(db, requested)`; `status()` calls it. `test/static-pages.test.ts` stays green unchanged

## 4. The page (D-1, D-2, D-5, D-6)

- **Files:** `src/analytics/page.tsx`, `src/index.tsx` (row 24 block), `test/analytics.test.ts`.

- [ ] 4.1 Write the remaining eight scenario tests first; record the red run
- [ ] 4.2 Implement the route, both views, the readouts, the unread line, the project list and the closing sentence; record the green run
- [ ] 4.3 Check by hand that a mutation is caught: printing `0` for a `null` total, and listing a draft project
- [ ] 4.4 `npm run typecheck` and the full suite green (heavy step: take `/tmp/sa-heavy.lock` per the machine rules)

## 5. Screenshots and knowledge layer

- [ ] 5.1 `scripts/gallery-screenshots.sh`: add `/analytics` and `/analytics?view=work` to its paths
- [ ] 5.2 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": the Analytics page, `readPublication`; "State"), `docs/decisions.md` (Fred's answers)

## 6. Staging run (owed, after merge to `main` deploys staging)

- [ ] 6.1 Both views at 1440, 1024 and 390 px in both themes, signed out and signed in; keyboard and focus on the view links; JavaScript off
- [ ] 6.2 Mobile Lighthouse on both views: score, LCP, CLS, requests and bytes, against `/status` measured the same day; any third-party request named (the injected beacon belongs to row 33)
- [ ] 6.3 `X-Robots-Tag: noindex, nofollow` on both views
- [ ] 6.4 Compare `/status` and `/analytics` across one minute tick: same publication time
