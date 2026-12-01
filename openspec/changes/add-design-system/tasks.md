TDD: the executor writes the tests first, and a green suite ends the phase. Mark a box `[x]` only with proof on its line: date, SHA, command and time `[measured]`.

## 1. Proposal

- [x] 1.1 Check the premises against the disk (row 01's stack, mockup tokens, collapse points, fields, traps, contrast) and record them in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-16, owner decisions P20 and P21 and the resolved staging address) and the deltas for `design-system` and `site-shell`
- [x] 1.3 `openspec validate add-design-system --strict` passes (2026-12-01, before and after the review edits)
- [x] 1.4 One review by Astra high (account C, 2026-12-01; Grok skipped, no quota): 15 findings, 2 high, 12 accepted, 2 accepted in part, 1 rejected after final review; matrix in `review-20261201-astra.md`
- [x] 1.5 Pull request `feat/add-design-system--proposal` → `feat/add-design-system`; board updated (PR #3, head e10464c, 2026-12-01)

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approved the proposal (2026-12-01, board decision P23). His answers to questions 1 and 2 are recorded in `design.md` (P20, P21)
- [x] 2.2 The proposal pull request is merged into `feat/add-design-system` with the approval recorded. Implementation starts only after this (merge acb54bf, 2026-12-01)

## 3. Tokens, shell, components and gallery

TDD, targeted: the scenarios below are proven in isolation with minimal invented data, in seconds. The existing suite runs once, at the end.

- [x] 3.1 Write `test/design.test.ts` first, with the four tests of D-14:
  - shell render (signed out and signed in: "Docs", no "Docs for agents", exactly the two Docs links marked current, one in each menu, "48,210 pts", D-16 same-origin assertions on resource `src`, `href` and image `srcset`, one inline script of at most 1,024 uncompressed UTF-8 bytes and no external script). Assert neither shell contains `fonts.googleapis.com` or `fonts.gstatic.com` and at most one font preload appears, for Latin Inter 400 upright;
  - gallery 200 on staging, 404 on production, and the rendered theme on staging: light without a cookie, dark with `theme=dark`, light with `theme=purple`, and dark with `?theme=dark` over `theme=light`;
  - approved token values (task 4.5) and contrast in both themes. Check D-15's font faces, same-origin WOFF2 URLs, subset ranges, swap and fallback metric declarations in the raw CSS;
  - the raw-colour check.

  Run only this file and record the red run (command and summary). Try the D-14 raw CSS glob in the Workers pool. If it fails, report the failure and propose a fallback then
  - Red, 2026-12-01: `npx vitest run test/design.test.ts` → `Cannot find module '../src/design/shell'`, 1 failed suite, 1.9 s [measured].
  - Raw glob: the pool accepts it, but Vitest returns an **empty string** for every CSS file outside `test.css.include`, so the CSS tests passed on nothing. Fallback: one `test.css.include` line in `vitest.config.ts`; `checkFiles()` now also fails on empty CSS.
- [x] 3.2 Write `public/assets/v1/tokens.css` (D-3, including P20) and `public/_headers` (D-2 staging indexing header and D-16 immutable caching on versioned asset paths). Add `"assets": { "directory": "./public" }` inside the row 02 block of `wrangler.jsonc`
  - Obtain the four families and their OFL licence texts. Subset the D-15 weights and styles to Latin and Latin Extended WOFF2 and add the files and licences together in versioned directories under `public/assets/fonts/`
  - Done 2026-12-01: the Google Fonts `latin` and `latin-ext` WOFF2 subsets of the mockup's own font request (Inter and JetBrains Mono as variable files limited to the D-15 weights), 12 files, 309 KB in all, with each family's `OFL.txt` from the Google Fonts source repository, in `public/assets/fonts/v1/<family>/`. Fallback metrics measured with fontTools against Arial, Courier New and Georgia.
- [x] 3.3 Write `public/assets/v1/site.css`. Add the D-15 font faces with `font-display: swap` and metric-adjusted fallback stacks. It holds the base, `.wrap`, `.saucer-skip`, the focus ring, reduced motion, the shell (header, compact menu, avatar menu, second row, footer with `.setka` on `.foot-grid`; collapse at 1240 and 1340 px), buttons, fields, notices, the readout, the table with phone cards, the live dot (`.green-fireball`, `@keyframes twinkle`) and the card. Copy values from the mockup classes named in `design.md` and apply D-4, D-6 and D-15
- [x] 3.4 Write `src/design/`:
  - the logo, the shell (signed out and signed in, current-page marking, D-11 paths and the `theme` cookie read);
  - the inline script (D-6);
  - `Field`, `Readout`, `Notice`, `Card` and `LiveDot`;
  - the gallery page (D-13), using only the sample data in `spec-screens-shared.md`
- [x] 3.5 Put the gallery import and the `GET /_gallery` registration inside `// row 02: design system` … `// end row 02` in `src/index.tsx`. Keep the import out of the top import group shared with row 03. Return 404 unless `ENVIRONMENT` is `staging`
- [x] 3.6 The isolated tests pass. Record the red-to-green evidence and the time `[measured]`
  - Green, 2026-12-01: `npx vitest run test/design.test.ts` → 4 passed, 1.5 s [measured]. Guard: `a{color:#fff}` appended to `site.css` fails the raw-colour test with `../public/assets/v1/site.css: #fff`; reverted, 4 passed.
- [x] 3.7 Write `scripts/gallery-screenshots.sh` (D-13). Run it against `npm run dev` (`http://localhost:8787/_gallery`), check that both 390 px PNGs are exactly 390 pixels wide, record its duration `[measured]`, and put the six images in the folder Fred names, outside the repository
  - 2026-12-01: `scripts/gallery-screenshots.sh http://localhost:8787 <out>` → six PNGs in 4.6 s [measured]; both 390 px images are 390 × 3706, 1024 px are 1024 × 2917, 1440 px are 1440 × 2645; every image ends with the footer. Images: `~/Library/Mobile Documents/com~apple~CloudDocs/ai/claude/20261201-stillalone-gallery-local/`.
  - **D-13 premise was wrong:** Chrome's own `--window-size=390,… --screenshot` lays the page out at 500 px (Chrome's minimum window width, measured: `innerWidth` is 500 for both 390 and 500) and crops it to 390, cutting the right edge. The script now drives the same headless Chrome over the DevTools protocol with Node built-ins (`fetch`, `WebSocket`), sets a true 390 px viewport and measures each height at capture time. Still no browser-automation package; the three height constants are gone.

## 4. Manual checks, costs and knowledge layer

- [ ] 4.1 At 390 px in both themes, a person confirms:
  - there is no horizontal scroll;
  - buttons show their hover and pressed states, and fields show their hover state;
  - keyboard focus is visible on every control, including fields in error;
  - the skip link moves focus to `main`;
  - headings, the footer's included, run in order;
  - a long handle is truncated in the chip at 1440 px and wraps in the open compact menu at 390 px;
  - Escape closes both menus with scripts on;
  - with scripts off at 390 and 1440 px, the content is readable, links work and each visible menu opens and closes with Enter;
  - during a cold font load, fallback text keeps its line breaks and baselines when the web fonts arrive;
  - the pulse stops under reduced motion.

  Record who checked and when
  - Agent pass, 2026-12-01, S-010 (Claude) in headless Chrome over the DevTools protocol against `wrangler dev`, both themes: no horizontal scroll at 390 (scrollWidth 390); hover and pressed change buttons, hover changes fields; a 2 px solid focus ring on buttons, fields and the field in error; the first Tab stop is "Skip to content" and Enter moves focus to `main#main`; headings run h1 → h2 → h3 with the footer's h2s last; the long handle is truncated with an ellipsis in the chip at 1440 and wraps inside the open compact menu at 390; Escape closes both menus and returns focus to the summary; a click outside closes the avatar menu; with scripts off, Enter opens and closes the compact menu at 390 and the avatar menu at 1440; with web fonts blocked, page height is unchanged at 1440 (2645) and differs by 1 px at 390 (3707 vs 3706); under reduced motion the live dot's animation is `none` and button transitions are 0 s (2.4 s `twinkle` otherwise); the theme switch writes `theme=dark` and the next page renders dark; at 1300 px the signed-out header shows the full menu and the signed-in one the compact menu.
  - Owed: a person's visual pass. Fred reviews the six screenshots (task 5.4).
- [x] 4.2 Search the rendered gallery's text and non-class attributes for the ten egg names and find none. Search the source and find them only in `public/assets/**/*.css` and `src/design/`. Record the commands
  - 2026-12-01, `EGGS='venus|lgm-1|angel-hair|font-blue-book|motion-go-fast|ice-crystal-halo|green-fireball|twinkle|saucer-skip|setka'`: `curl -s localhost:8787/_gallery | sed -E 's/ class="[^"]*"//g' | grep -ciE "$EGGS"` → 0. `grep -rlE "$EGGS"` outside `node_modules`, `.wrangler`, `openspec/`, `docs/` and the three knowledge-layer files → `public/assets/v1/site.css`, `public/assets/v1/tokens.css`, `src/design/components.tsx`, `src/design/shell.tsx` and `test/design.test.ts`. The test names the renamed tokens because task 4.5 asserts their values; that is the one place outside the two allowed ones.
- [x] 4.3 Measure and record in this file:
  - `site.css` and `tokens.css` sizes, raw and gzipped;
  - the gallery's HTML size and its request count (two stylesheets and the font subsets the page uses, all same-origin);
  - the screenshot script's duration.

  Mark each figure `[measured]`
  - 2026-12-01: `site.css` 19,850 bytes raw, 4,367 gzip -9; `tokens.css` 1,543 raw, 739 gzip -9 [measured].
  - Gallery HTML 15,235 bytes raw, 3,535 gzip -9; first render makes five requests, all same-origin: the two stylesheets and three font files (Inter Latin upright, preloaded; JetBrains Mono Latin; Fraunces Latin), 104,608 bytes of fonts [measured, Resource Timing in headless Chrome]. Chrome also asks for `/favicon.ico` on its own; there is no favicon yet (non-goal).
  - Inline script 885 bytes [measured]. Screenshot script 4.6 s [measured].
  - Lighthouse 12.8.2 mobile against `wrangler dev` (a preview; the recorded check is task 5.4 on staging): `/_gallery` 99, LCP 1.9 s, CLS 0; `/` 100, LCP 0.8 s, CLS 0 [measured].
- [x] 4.4 Update `README.md` (staging address, gallery, screenshot script), `CLAUDE.md` and `AGENTS.md`. In both instruction files, add to "Where things live" (tokens, site CSS, `src/design/`, gallery, script) and to the invariants (colours only from tokens; eggs only from the list, never in visible text). Record D-1, D-2, D-5, D-8 and the owner decisions P20 and P21 in `docs/decisions.md`

- [x] 4.5 In task 3.1, before writing `tokens.css`, add assertions to the contrast test for the palette, font families, spacing scale and phone gutter in `docs/mockups/spec-screens-shared.md`, and for every copied colour in both themes in `home.html` (including the D-3 renames). Assert the P20 error value in each theme. Record the failing run in 3.1 and the passing run in 3.6

- [x] 4.6 Add this line under "Golden rules" in both `CLAUDE.md` and `AGENTS.md`, keeping the files identical: "Performance is a rule: every page stays within the budget in `openspec/specs/site-shell/spec.md`; a change that breaks it is not done." Add a line under "Project rules" in `.github/pull_request_template.md`: `- [ ] Every affected page stays within the site-shell performance budget.`

## 5. Closing

- [x] 5.1 The whole existing suite, one run, by the architect: `npm run typecheck` and `npm test` pass. Record the time `[measured]`
  - 2026-12-01: `npm ci && npm run cf-typegen && npm run typecheck && npm test` → typecheck exit 0, 2 files and 7 tests passed, 13 s in all, tests 1.47 s [measured]. `openspec validate add-design-system --strict` → valid, 0.9 s [measured].
- [ ] 5.2 Internal pull requests are merged into `feat/add-design-system`. Run `openspec archive add-design-system` there, then `git merge` `main` into it. The affected suite passes
- [ ] 5.3 Final pull request `feat/add-design-system` → `main`, with CI green. Fred squash-merges it
- [ ] 5.4 After the staging deploy:
  - `https://staging.stillalone.org/_gallery` shows every component in both themes;
  - the production gallery returns 404 once production exists;
  - run `scripts/gallery-screenshots.sh https://staging.stillalone.org` (the default is `http://localhost:8787`); Fred has reviewed the six screenshots, and each one shows the footer;
  - `curl -sI https://staging.stillalone.org/assets/v1/site.css` shows `X-Robots-Tag: noindex, nofollow`. Use `curl -sI` on both linked stylesheets and a linked WOFF2 file to confirm the D-16 cache header;
  - run the Lighthouse CLI once per URL, with its default mobile settings: `npx lighthouse "$url" --only-categories=performance --output=json --output-path=stdout` for `url=https://staging.stillalone.org/_gallery` and `url=https://staging.stillalone.org/`. Record the command, URL, performance score (out of 100), LCP (seconds) and CLS for each in the implementation pull request. Both must meet 95 or more, ≤ 2.5 s and ≤ 0.1 respectively. Keep this a manual verification task.
