TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/benchmark-page/spec.md` has one test with its exact title in `test/benchmark.test.ts` (15 tests). Edge cases use small data objects built in the test and passed to the page's render function; the committed `data.json` is used where a scenario says so. Use `app.request(req, undefined, env)` and `exports.default.fetch` as `test/design.test.ts` does, `test/helpers/sign-in.ts` for the signed-in person, and a small local `HTMLRewriter` helper in `test/benchmark.test.ts` (importing from `test/design.test.ts` would run its tests again). The save test checks each download's `<style>` against D-7's fixed list of plain token names, so `test/benchmark.test.ts` spells no easter-egg name (invariant 11's test allows none there). A scenario split across phases is one test that grows: its later halves join in the phases named below. No snapshot tests. The full suite runs once at the end. "The link opens the benchmark address" in `test/agent-instructions.test.ts` stays as it is.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at 24874f3, the row 26 prompt and every source it names, decisions 89 to 218 and P1 to P77 as carried, and the scoreboard files. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-10, six Open Questions) and the `benchmark-page` spec
- [x] 1.3 `openspec validate add-benchmark-page --strict` green
- [x] 1.4 One cross-review round, read-only, as dispatched: Astra high (Codex account C) "reject", 18 findings; Gemini Neon high "reject", 17 findings. Matrix in `design.md` → Cross-review; accepted findings applied; validation green again (2026-12-02)
- [x] 1.5 Pull request `feat/add-benchmark-page--proposal` → `feat/add-benchmark-page`: pull request 31, merged as 9a229ca

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 6; record the answers in `design.md`: P78, "142a", all six defaults; `design.md` → Answers
- [x] 2.2 Proposal merged into the accumulator; `main` merged in. Implementation starts after this: 9a229ca; `origin/main` 24874f3 is an ancestor

## 3. Tokens, stylesheet link and the import

- **Files:** `public/assets/v2/tokens.css`, `src/design/shell.tsx` (tokens link only), `test/design.test.ts` (`tokensPath`, `checkResources`, raw-colour exemption, `checkFiles`), `scripts/import-benchmark.ts`, `src/benchmark/data.json`, `test/benchmark.test.ts`.

- [x] 3.1 Write the tests below first; record the red run: 2026-12-02, `test/benchmark.test.ts` failed to load (missing `scripts/import-benchmark`), 3 of 7 design tests failed on the v2 tokens path
- [x] 3.1.1 Benchmark colours come from the v2 tokens
- [x] 3.1.2 Imports reproduce both hashes and failed refreshes preserve the copy (the brief's title; the test checks all three sources)
- [x] 3.1.3 Smoke rows contribute to no figure (import half; the page half joins in 4.1.12, the download half in 5.1.3)
- [x] 3.2 Implement D-2 and D-8; run the import on `11-benchmark/build/scoreboard-latest/rows.json`, `pairs.json` and `11-benchmark/status.md`; record the three SHA-256 values and that a second run gives the same bytes; confirm the Workers pool imports the module (D-2); commit `data.json` alone; record the green run and that the existing design tests still pass: `rows.json` ccf008ac…7c51d8, `pairs.json` 6bd47871…ac32c38, `status.md` 5f2c0c7b…2e0bd7; two runs (git-ignored copy and the iCloud originals) gave the same 302,330 bytes (19,823 gzip), SHA-256 4d5213d4…f63448, 30 rows, 405 pairs, 90 of 90 runs complete; the Workers pool imports the module; green: `test/benchmark.test.ts` and `test/design.test.ts` 10 of 10, typecheck clean (Node 26.10.0 locally)

## 4. The page

- **Files:** `src/benchmark/page.tsx`, `public/assets/v1/benchmark.css`, `src/index.tsx` (`// row 26` block only), `test/benchmark.test.ts`.

- [x] 4.1 Write the tests below first; record the red run: 2026-12-02, 13 of 14 in `test/benchmark.test.ts` failed (only the import test passed), typecheck failed only on the missing `src/benchmark/page.tsx`
- [x] 4.1.1 The served agent link opens /benchmark as HTML with status 200
- [x] 4.1.2 Both themes mark Benchmark current and staging sends noindex
- [x] 4.1.3 Anonymous rendering needs no D1 and stays within D-16
- [x] 4.1.4 Sections follow the approved order under the preliminary label
- [x] 4.1.5 Overlaps tie and run ticks show actual coverage
- [x] 4.1.6 Incomplete rows stay unranked
- [x] 4.1.7 Every current reader is marked and none is recommended (page half; the download half joins in 5.1.2)
- [x] 4.1.8 Pair labels distinguish first runs, cross-run means and ranges
- [x] 4.1.9 Missing values differ from measured zero
- [x] 4.1.10 Generated language cells say controls only
- [x] 4.1.11 Sorting and effort selection work without JavaScript
- [x] 4.1.12 Smoke rows contribute to no figure (page half)
- [x] 4.2 Implement D-1 and D-3 to D-6; record the green run, and one mutation each: chaining adjacent overlaps turns 4.1.5 red; printing `null` as 0 turns 4.1.9 red: green 14 of 14 in `test/benchmark.test.ts` and 7 of 7 in `test/design.test.ts`, typecheck clean; mutation "join while the upper bound reaches the previous row's lower bound" failed only 4.1.5; mutation "`fixed(null)` prints 0" failed only 4.1.9; both reverted byte for byte

## 5. Save as image

- **Files:** `src/benchmark/page.tsx` (SVG handler, standalone frame), `src/index.tsx` (`// row 26` block), `wrangler.jsonc` (`"binding": "ASSETS"`, Open Question 6), `test/benchmark.test.ts`.

- [x] 5.1 Write the tests below first; record the red run: 2026-12-02, 3 of 15 failed (the three below), 12 passed
- [x] 5.1.1 Each save link returns its own labelled SVG
- [x] 5.1.2 Every current reader is marked and none is recommended (download half)
- [x] 5.1.3 Smoke rows contribute to no figure (download half)
- [x] 5.2 Implement D-7 as Fred answered Open Question 6; with 6a, run `npm run cf-typegen` (not committed) and confirm the Workers pool serves the `ASSETS` binding, and if it does not, record it and stop for the integrator; record the green run: `cf-typegen` typed `ASSETS: Fetcher` for both environments; the pool serves it (the save test downloads all ten charts through it in both themes); green 15 of 15 in `test/benchmark.test.ts` and 7 of 7 in `test/design.test.ts`, typecheck clean

## 6. Knowledge layer and checks

- **Files:** `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.

- [x] 6.1 "Where things live" (route block, `src/benchmark/`, import command, `v2/tokens.css`, `v1/benchmark.css`) and "State" in all three files; `CLAUDE.md` and `AGENTS.md` identical: `cmp` prints nothing
- [x] 6.2 `docs/decisions.md`: one row per accepted decision D-1 to D-10 and one for Fred's answers, appended after the last row: rows 56 to 66
- [x] 6.3 Local measurements of D-9 on `npm run dev`, for the default view and for the `?model=` view with the most pairs: HTML raw and gzip, element count; `benchmark.css` (raw and gzip, against D-9's gzip ceiling) and `v2/tokens.css` bytes [measured]; compare with the estimates in D-9: 2026-12-02 [measured, `gzip -6`]: default 228,388 raw, 27,230 gzip, 4,186 elements (estimate 155 KB, 17 KB, 3,000 to 4,000: over by about 47%, 60% and 5%; 58 KB is the 405 scatter dots, each naming both rows); `?model=claude-opus-5-5` (every model has 81 pairs, so all tie for the most) 263,532 raw, 28,874 gzip, 4,930 elements; `benchmark.css` 7,919 raw, 2,163 gzip (ceiling 8,136 gzip); `v2/tokens.css` 2,381 bytes, 838 over v1 (estimate about 1 KB); shell baseline `/sign-in` 6,654 raw, 2,144 gzip; `pairs.svg` download 56,622 bytes. No figure was cut: D-9's fallback is driven by the staging Lighthouse run (8.6)
- [x] 6.4 `npm run typecheck`, `npm test` and `openspec validate add-benchmark-page --strict` green, times [measured]; confirm no file under `src/desk/`, `src/registry/`, `src/agents/`, `src/accounts/`, `migrations/`, `public/assets/v1/tokens.css`, `public/assets/v2/site.css`, `public/assets/fonts/`, `src/design/gallery.tsx` or `test/site.test.ts` changed since `main`: typecheck 0.65 s; 221 of 221 tests in 17 files, 6.2 s wall (5.6 s Vitest); "Change 'add-benchmark-page' is valid", 1.2 s; `git diff --stat origin/main` over those paths (and `test/agent-instructions.test.ts`) is empty
- [x] 6.5 If row 25 merged first: rebase, run both rows' tests, record the result. The build review (finding 7, dry `git merge-tree` with pull request 34 at 072821d) expects conflicts in `src/index.tsx` (keep both blocks, 25 then 26), `docs/decisions.md` (renumber row 26's rows 56 to 66 to 69 to 79), the "State" paragraph of `CLAUDE.md` and `AGENTS.md` and the status line of `README.md` (join both sentences)
  - Evidence: merged `main` at 93487ac (merge, not rebase, on `feat/add-benchmark-page--merge-main`); the five predicted conflicts resolved as above, row 26's decisions now 69 to 79; a missing `/benchmark/chart/<file>` now gets row 25's HTML 404 page with status 404 and `noindex`, as row 26's tests expect; `npm run typecheck` clean, `npm test` 237 of 237 in 18 files, `openspec validate --strict` valid.

## Build review fixes (review of pull request 35)

Review: `14-panel/prompts/review-fixes/rev-b26.out.md`, "approve-with-fixes", 3 should-fix and 5 nits. Writer: Astra (`gpt-6.2-astra`, high), tests first, then fixes; the Claude session reviewed, ran the checks and committed. Red run 2026-12-02 13:31: 4 of 15 failed in `test/benchmark.test.ts` on exactly the expectations below (heat-3 3.41 light and 3.86 dark; no `pre-line`; scatter `<use>` with `data-pair`; frontier `var(--action)`; no reading sentence), and the new 404s and scatter marks already passed.

- [x] R.1 (should-fix 1) Heat ink: `heat-3` joins the `--heat-ink` group at 45%; D-7 amended. Proof: the colours test now checks every bin against its ink in both themes, lowest `heat-3` dark 4.90:1 (light 6.13:1)
- [x] R.2 (should-fix 2) Grid cells keep their line break: `.benchmark td[data-pair] { white-space:pre-line }`. Proof: "Pair labels…" asserts the rule
- [x] R.3 (should-fix 3) Scatter dots carry `data-i` (index in `data.pairs`) instead of `data-pair`; tables and grid cells keep `data-pair`. Proof: "Pair labels…" maps each dot's index back to its pair (fixture reordered so the index is not the plotted order); page and download marks still match. [measured, `npm run dev`, `gzip -6`] default view 228,388 → 206,370 raw, 27,230 → 26,516 gzip, 4,186 elements (unchanged); `?model=claude-opus-5-5` 263,532 → 241,514 raw, 28,874 → 28,250 gzip, 4,930 elements; `benchmark.css` 7,967 raw, 2,161 gzip. The gzip saving is 714 bytes, under the review's 2,052 estimate. Nothing else was cut; 8.6 decides
- [x] R.4 (nit 4) Frontier: `.bench-chart .frontier` strokes `var(--text)` on the page, and `imageStyle` no longer rewrites `var(--action)`. Proof: the save test asserts the page rule and that no download `<style>` contains `var(--action)`
- [ ] R.5 (nit 5) `--font-logo` in the download: not applied. It is not a one-line change (D-7's fixed token list in `design.md`, `page.tsx` and the save test's list), and invariant 10 covers colours, not fonts
- [x] R.6 (nit 6) Ladder caption adds "Reading: weighted mean of the real and generated medians."; D-6 amended. Proof: "Sections follow…" checks both ladders' captions
- [ ] R.7 (nit 7) Merge with row 25: not applied now; row 25 has not merged. The expected conflicts and their resolution are written into 6.5
- [x] R.8 (nit 8) Test gaps: `constructor.svg`, `pairs` and `PAIRS.svg` answer 404; the scatter's SVG labels join the page's red-mark scopes. Proof: both passed before and after the fixes (coverage, no behaviour change)
- [x] R.9 Green: `npm run typecheck` 0.73 s; `npm test` 221 of 221 in 17 files, 9.0 s wall; `openspec validate add-benchmark-page --strict` valid, 1.4 s
- [x] R.10 (decision 155b, Lighthouse mobile `heading-order`, `target-size`) The first chart's title under the h1 is an `<h2>` that keeps the chart-title look (`.benchmark .bench-chart h2`: 20px, no max-width, no balance); the "Chart values" `<summary>` and "Save as image" link carry `min-height:24px; min-width:24px; line-height:24px` (the link as `inline-block`). Proof, written red first: "Heading levels descend…" on `/benchmark` and `?model=`, and "Chart value toggles…" assert the rules. [measured, `npm run dev`, `gzip -6`] default view 206,370 → 206,370 raw, 26,521 → 26,520 gzip; `benchmark.css` 7,967 → 8,211 raw, 2,155 → 2,230 gzip (ceiling 8,136)
- [x] R.11 Green: `npm run typecheck` clean; `npm test` 223 of 223 in 17 files, 6.9 s; `openspec validate add-benchmark-page --strict` valid. The staging Lighthouse rerun stays in 8.6

## 7. Build pull request

- [ ] 7.1 Pull request `feat/add-benchmark-page` → `main` with the checks of 6.3 and 6.4 and the import hashes of 3.2

## 8. Staging (owed after the final merge, on Fred's word)

- [ ] 8.1 In a browser signed in to Cloudflare Access (P27; no service token in any file), read `/agents.txt` section 5 and follow its link to `/benchmark`
- [ ] 8.2 Trace one rank and one pair from the page to `rows.json` and `pairs.json` by hash; check the suggestion line above the ranking
- [ ] 8.3 Download one chart and open the SVG offline; check its labels and colours in both themes
- [ ] 8.4 With scripts off, use every control from the keyboard; check both themes at 390 px wide
- [ ] 8.5 Record cold requests and transferred bytes by resource for `/benchmark`
- [ ] 8.6 Throttled mobile Lighthouse on `/benchmark` in the signed-in session: record the command, the score, LCP and CLS for the default and the largest `?model=` view in the build pull request (budget: score ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1); if any figure misses, follow D-9, measure again, and keep this task open until it passes or Fred decides
