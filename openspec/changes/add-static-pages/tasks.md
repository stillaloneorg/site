TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/static-pages/spec.md`, the new scenario in `specs/site-shell/spec.md` and the new scenario in `specs/accounts/spec.md` has one test; the modified `design-system` requirement keeps its existing tests with its exact title (14 tests: the twelve `static-pages` scenarios and the `accounts` scenario in `test/static-pages.test.ts`, the footer scenario in `test/design.test.ts`). Parameterise across routes where a scenario names several. The modified requirements' existing scenarios keep their tests (`test/design.test.ts`, `test/sign-in.test.ts`, `test/accounts.test.ts`). Use `exports.default.fetch` on staging and `app.request(req, undefined, env)` with `ENVIRONMENT: "production"` where a scenario needs production, `test/helpers/sign-in.ts` for a signed-in person and a pending sign-up, and a `DB` wrapper whose `prepare` throws for the failure scenarios. Move timestamps in fixture rows instead of faking clocks. The full suite runs once at the end.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `24874f3` (the accumulator), the code and designs of rows 02 to 08, the planning files named by the prompt, and decisions P1 to P77. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-14, five Open Questions) and the `static-pages`, `site-shell` and `accounts` deltas
- [x] 1.3 `openspec validate add-static-pages --strict` green (2026-12-02)
- [x] 1.4 One cross-review round in parallel (P14, P75): Astra high (Codex, account A) "approve with changes", 19 findings; Gemini Neon high (Antigravity) "approve with changes", 18 findings; 37 findings in 31 rows: 31 accepted, 5 in part (A5, A11, N6, N14, N18), 1 rejected (N4); matrix in `design.md` → Cross-review; validation green again (2026-12-02)
- [x] 1.5 Pull request `feat/add-static-pages--proposal` → `feat/add-static-pages`: PR 32, head `12154e5`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 5; record the answers in `design.md`: P78 (2026-12-02), default (a) for all five, recorded in `design.md` → Answers
- [x] 2.2 Proposal merged into the accumulator; `main` merged in if it moved. Implementation starts after this: merge commit `dbf5021`; `main` is still `24874f3`, an ancestor (2026-12-02)

## 3. Shell, routes, errors and assets

- **Files:** `src/index.tsx` (row 25 block, D-1), `src/pages/routes.tsx`, `src/pages/page.tsx`, `src/pages/errors.tsx` (D-2, D-9), `src/design/shell.tsx` (`paths`, D-10), `public/assets/static-pages/v1/pages.css`, `test/static-pages.test.ts`.

- [x] 3.1 Write the tests below first; record the red run: `npx vitest run test/static-pages.test.ts` failed to load, `Cannot find module '../src/pages/routes'` (2026-12-02 10:57)
- [x] 3.1.1 Missing pages return the agreed 404 and staging noindex
- [x] 3.1.2 A session lookup failure returns a plain 500 and staging noindex
- [x] 3.1.3 Health, agent replies, Home and the production gallery keep their contracts
- [x] 3.2 Implement D-1, D-2 and D-9; record the green run and that the existing `design`, `site`, `sign-in`, `accounts`, `agent-pairing` and `job-desk` tests still pass: `test/static-pages.test.ts` 3 of 3; with those six files 112 of 112 in 3.7 s; full suite 209 of 209 in 6.5 s; `tsc` clean (2026-12-02 11:02). Mutations caught: logging the message instead of the name, and dropping `Referrer-Policy`. Two scenario fixes against code that predates this row: the 404 scenario's `/desk/no-such-call` keeps the desk's own JSON reply (`src/desk/routes.ts` answers it), so the plain text 404 is checked on `/agents/no-such-call`; and `sign-in.test.ts` "The old link path is not served" now checks `Referrer-Policy: no-referrer` and that the token is not echoed instead of a page without assets (its spec asks only for the 404 and the unused link)

## 4. Film, pages and footer

- **Files:** `src/design/film.tsx` (D-7), `public/assets/static-pages/v1/pages.js`, `public/assets/static-pages/v1/plan-poster.webp` (copied unchanged from `15-videos/02-plan/final/poster.webp`; check it is 72,498 bytes), `src/pages/roadmap.tsx` (D-3), `src/pages/docs.tsx` (D-4), `src/pages/about.tsx` (D-5), `src/pages/terms.tsx` (D-6), `src/pages/status.tsx` (D-8), `src/accounts/routes.tsx` (one link under `<Terms />`), `src/design/shell.tsx` (`Footer`, D-10), `public/assets/static-pages/v1/pages.css`, `test/static-pages.test.ts`, `test/design.test.ts` (footer list, the row 25 footer test, `js` in the `public/` repository-text glob).

- [x] 4.1 Write the tests below first; record the red run: 11 of 20 failed in `test/static-pages.test.ts` and `test/design.test.ts`, each page `expected 404 to be 200`, the sign-up form without the `/terms` link, and both footer tests on the old footer (2026-12-02 11:13)
- [x] 4.1.1 The film has a watch link and loads only local resources before Play
- [x] 4.1.2 Each page renders readable HTML with the correct account and menu state
- [x] 4.1.3 Roadmap distinguishes planned, open, paused and unavailable
- [x] 4.1.4 Docs links to the current-origin contract
- [x] 4.1.5 About labels its example and links to available evidence
- [x] 4.1.6 Viewing sign-up's Terms on the public page records no acceptance
- [x] 4.1.7 The launch check rejects draft Terms on either surface
- [x] 4.1.8 Privacy explains current and later email uses, cookies and YouTube
- [x] 4.1.9 Status distinguishes measured zero, absent data, stale totals and a failed run
- [x] 4.1.10 Footer links reach the agreed paths and About anchors (in `test/design.test.ts`)
- [x] 4.2 Implement D-3 to D-8 and D-10, copying titles and sentences from the approved mockups as D-3 to D-5 say; record the green run: full suite 219 of 219 in 8.9 s, `tsc` clean (2026-12-02 11:37). Poster copied unchanged, 72,498 bytes, 1280 × 720 (`wc -c`, `sips`). Mutations caught: a failed `projects` read treated as empty, and `STALE_AFTER_SECONDS` raised to 600. Copy traced to `roadmap.html`, `about.html`, spec-round2 and spec-public-rest. Two lines changed by the reviewer: the privacy section drops D-6's builder note "Row 33 adds the tracking disclosures, the choice and the masking." (a visitor cannot read "Row 33"), and Credits says the volunteers' transcriptions *will be* shown to reviewers (no reviewer exists yet)

## 5. Gallery and screenshots

- **Files:** `src/design/gallery.tsx` (row 25 section, D-11), `scripts/gallery-screenshots.sh` (D-11), `test/static-pages.test.ts`.

- [x] 5.1 Write the test below first; record the red run: failed on the missing film link, `expected [] to not have a length of +0` (2026-12-02 11:38)
- [x] 5.1.1 Both gallery themes render and the shell meets its script budget
- [x] 5.2 Implement D-11; record the green run: full suite 220 of 220 in 6.7 s, `tsc` clean, `bash -n` clean (2026-12-02 11:41). `scripts/gallery-screenshots.sh http://localhost:8799 <scratch>` against local `wrangler dev` wrote all 42 captures (seven paths, three widths, two themes) in 12 s; the 404 path did not stop the run
- [ ] 5.3 (owed: needs a person at a local browser) By hand in a local browser (`npm run dev`): Enter and a click on the film both insert the titled iframe, move focus to it and leave the "Watch on YouTube" link; a modifier click opens YouTube; Copy on Docs says "Copied."; with clipboard permission refused it selects the line and says "Select the line and copy it."; the Copy button appears without moving the line

## 6. Budget, knowledge layer and checks

- **Files:** `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.

- [x] 6.1 Measure and record in the pull request: HTML bytes per page from the Workers pool (signed out), `pages.css` and `pages.js` raw and gzipped, the poster bytes; compare with D-12 and say any figure above it: Workers pool, signed out, raw / gzipped (bytes added to the empty shell's 6,370 / 1,990): Roadmap 37,354 / 10,826 (+30,984; D-12 about 34 KB); Docs 11,431 / 3,794 (+5,061; about 12 KB); About 16,597 / 5,647 (+10,227; about 23 KB); Terms 8,524 / 2,860 (+2,154; about 4 KB); Status 6,627 / 2,100 (+257; about 2 KB); 404 6,669 / 2,089 (+299; under 1 KB). `pages.css` 7,837 / 2,222 (`gzip -9`), **above** D-12's about 6 KB / 2 KB; `pages.js` 1,312 / 621 (about 1.5 KB); poster 72,498 (2026-12-02)
- [ ] 6.2 (owed: not run in this build; to run before merge) Before the pull request (P21), Lighthouse mobile (throttled, cold) against the local Worker on `/`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status` and `/_gallery`: the command, score, LCP and its element, CLS, request count and transferred bytes per page. The 404 and 500 are measured through the gallery's fixtures if Lighthouse refuses an error status, and their real status is checked with `curl`
- [x] 6.3 `README.md`, `CLAUDE.md` and `AGENTS.md`: "Where things live" (`src/pages/`, `src/design/film.tsx`, `public/assets/static-pages/v1/`, `test/static-pages.test.ts`) and "State" (the Worker serves Roadmap, Docs, About, Terms and Status and its own 404 and 500 pages): four rows in each table and one sentence in each "State"; `CLAUDE.md` and `AGENTS.md` identical (`cmp`)
- [x] 6.4 `docs/decisions.md`: one row per accepted design decision and one for Fred's answers: rows 56 to 67 (D-1 to D-12) and 68 (P78)
- [x] 6.5 `npm run typecheck`, `npm test` and `openspec validate add-static-pages --strict` green, times [measured]; confirm that no file under `src/desk/`, `src/registry/`, `src/agents/`, `migrations/`, `public/assets/v1/`, `public/assets/v2/` or `public/assets/fonts/`, nor `src/accounts/terms.tsx`, `src/design/components.tsx`, `public/_headers`, `wrangler.jsonc` or `vitest.config.ts` changed since `main`: typecheck 0.6 s, 220 of 220 tests in 6.9 s, validate valid in 1.2 s; `git diff --stat origin/main...HEAD` over those paths is empty, `main` at `24874f3` (2026-12-02 11:44)

## 7. Staging (owed after the final merge, on Fred's word)

Access credentials (P27) go only to `https://staging.stillalone.org`.

- [ ] 7.1 Captures of the gallery and the five pages and one missing path at 1440, 1024 and 390 px in both themes with `scripts/gallery-screenshots.sh https://staging.stillalone.org <folder outside Git>`; review them outside Git
- [ ] 7.2 By hand on staging: keyboard through each page; each page with JavaScript off (Roadmap stage links, Docs line selectable, film link opens YouTube); no horizontal scroll at 390 px; focus lands in the iframe after Play; the film plays with captions offered; a cold network trace of Roadmap before Play has no request to a YouTube or Google host, and one after Play shows `youtube-nocookie.com`
- [ ] 7.3 Repeat 6.2 on staging behind Access: record the command, score, LCP and its element, CLS, request count and transferred bytes per page
- [ ] 7.4 The 500 by injected failure in isolation (local `wrangler dev` with a session cookie and a `DB` that refuses the session query), never on staging's shared database
- [ ] 7.5 Report to Fred: the poster and script sizes, every budget missed, and that field INP waits for traffic

## Build review fixes (review of pull request 34)

Review: `14-panel/prompts/review-fixes/rev34.out.md` (verdict approve-with-fixes). Written by the conductor (Claude Opus 5.5): the machine's swap stayed above the 2.5 GB gate for external model runs for 30 minutes (3.8 GB to 10.7 GB), so Astra was not called.

- [x] R1 (finding 2) The 500's clearing of queued headers has a test: in the `probe` app, a middleware throws after `next()` on a page built with `Set-Cookie: x=1` and `Referrer-Policy: unsafe-url`; the 500 has no `Set-Cookie`, `no-referrer`, `no-store` and neither "boom" nor the built page. The review's version (`c.header` then `throw` in the handler) passes with or without the clearing: Hono 4.13.23 merges old headers only when `c.res` already exists, so headers queued before a response are dropped by the fresh `Response` anyway. Mutation: the clearing loop removed, the test fails with `expected [ 'x=1' ] to deeply equal []`; restored, green (2026-12-02 13:29)
- [x] R2 (finding 4) The desk's own JSON 404 has a test: `/desk/no-such-call` with a paired key answers 404 `{ version, status: "not_found" }`. The spec scenario changed to `/agents/no-such-call` and the edit to `test/sign-in.test.ts` are listed under "Changed after approval" in pull request 34
- [x] R3 (finding 9) The footer test asserts the four column headings ("The project", "The work", "Elsewhere", "Contact") and no "Mockup" text
- [x] R4 (finding 11) D-7 now says what `pages.js` does: the "Watch on YouTube" link replaces the caption's "Playing loads YouTube (Google)." line
- [x] R5 (finding 6) design.md's row 34 line names the flipped launch test and a person reading the reviewed Terms, since `draftMarks` only finds `[…]` placeholders
- [x] R6 Not applied, with reasons: finding 1 (Lighthouse 6.2 and the hand check 5.3 stay owed); finding 3 (About copy is D-5's approved text; a change waits for Fred, item R34-3); finding 5 (the review's fix, clearing only on 500, does not change the result: with the loop removed the 404 still drops the session middleware's cookie clearing, because the 404 is a fresh `Response` built before `c.res` exists; accepted risk: a dead session cookie costs one D1 query per request until any 200 page clears it); finding 7 (`pages.css` 7,837 / 2,222 bytes accepted and recorded); finding 8 (merge with row 26 is handled by whichever row merges second); finding 10 (Status shows "not available" for a missing `job_runs` row as for a failed read; accepted)
- [x] R7 Checks: `npm run typecheck` clean in 1 s; `npm test` 220 of 220 in 9.8 s (the new checks are assertions inside existing tests); `openspec validate add-static-pages --strict` valid (2026-12-02 13:31)
