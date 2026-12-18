## Rules for the build

- **Tests first.** Write each test with the exact title of its scenario in the delta, run it red, then make it green. Edge cases use small data objects built in the test.
- **Comparisons with the drawing.** These use `docs/mockups/benchmark-round3.html` and the drawing's `shots/`.
- **Commits.** Every commit carries `Signed-off-by:`. Heavy steps run under the machine's load gate.

## 1. Proposal

- [x] 1.1 Read `main` at a472c7f: row 26 and its three later deltas, `page.tsx`, `import-benchmark.ts`, `benchmark.css`, the site-shell budget, and the approved drawing, its generator and the cost file
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-11, two Open Questions), `tasks.md` and the `benchmark-page` delta
- [x] 1.3 Copy the drawing to `docs/mockups/benchmark-round3.html`, with fonts from `/assets/fonts/v1/`; add the draft decision to `docs/decisions.md`
- [x] 1.4 `openspec validate redesign-benchmark-page --strict` green
- [ ] 1.5 Pull request `feat/redesign-benchmark-page--proposal` → `main`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 (Meta's colour) and 2 (the headline's last words). Record the answers in `design.md` and in the decision entry.

## 3. Data

- [ ] 3.1 Outside the repository: `export.py` writes `languages` on each row and `language_pages` at the top (D-6). Check that its figures equal the drawing's embedded `D.rows[].lang` for all 64 rows, to 0.01, and record the check in the pull request.
- [ ] 3.2 Tests first: "Imports reproduce the hashes and failed refreshes preserve the copy". The test covers two hashes, byte-identical output, nothing copied beyond the three cost fields, and the eight refused inputs, including Danish with 1 page.
- [ ] 3.3 `scripts/import-benchmark.ts`: a second argument, the cost join and checks, and the language floor. `node --test` and `npm test` are green.
- [ ] 3.4 Test first: "The committed refresh only adds keys", comparing with `git show a472c7f:src/benchmark/data.json`.
- [ ] 3.5 Import the new `scoreboard.json` and the approved cost file. Commit `data.json` alone with both hashes.

## 4. Tokens, stylesheet and text widths

- [ ] 4.1 Tests first: "Benchmark colours come from the v6 tokens". The test covers v5 values kept, the eight new tokens in both themes, the 4.5:1 checks including bar ink on `--provider-*-text`, and no easter-egg token in the new stylesheet.
- [ ] 4.2 Add `public/assets/v6/tokens.css` and point the shell at it. Keep `v5`.
- [ ] 4.3 Add `public/assets/benchmark/v1/benchmark.css`, ported from the drawing's `page.css` with plain token names and classes in place of inline styles. Keep `public/assets/v1/benchmark.css`.
- [ ] 4.4 Add `src/benchmark/text.ts`, the advance widths measured from the self-hosted Inter (400, 500, 600) and JetBrains Mono. Test: every character in the committed labels is in the table, and the fallback width is the table's widest.

## 5. Page

- [ ] 5.1 Tests first:
  - "The committed data gives the approved titles" and "Titles follow other data" (D-2);
  - "Sections follow the approved order" and "Axes and word budget";
  - "Pair labels name the measure, the runs and the best pairs";
  - "Missing values differ from measured zero";
  - "Sorting works without JavaScript";
  - the three route scenarios, including "Anonymous rendering needs no D1, loads one deferred script and is complete without it".
- [ ] 5.2 Port the title rules and their neutral names into `page.tsx` (one function per chart, from `gen.py`), then the opening, the run line and the source line.
- [ ] 5.3 Port `place()` and the seven chart functions from `chart.js`, one commit each, in D-1's order. Each is drawn at 1038 px and 332 px, with marks named by `aria-label`.
- [ ] 5.4 Test: for the committed data, the labels each drawing keeps equal the drawing's prerendered labels, and no two kept labels overlap by their computed boxes.
- [ ] 5.5 Add "All results" with GET sort links, and "How it is measured". Remove everything D-7 lists. `ranked`, `models`, `name`, `Row` and `Data` stay exported.
- [ ] 5.6 Set the CSS switch point between the two drawings (D-3) and record the width chosen.

## 6. Downloads

- [ ] 6.1 Tests first: "Each download link returns its own labelled SVG" and "The whole logo name shows in a chart download with any fallback font", for the seven new ids, with the old ids answering 404.
- [ ] 6.2 `chartSvg` builds the 1600×900 frame and reads `/assets/v6/tokens.css` and `/assets/benchmark/v1/benchmark.css`.
- [ ] 6.3 Add the new columns to `/benchmark/scoreboard.csv` (D-6), and update its test in `test/discoverability.test.ts`.

## 7. Highlighting script

- [ ] 7.1 Test first, `test/benchmark-script.node-test.ts` in headless Chrome as Roadmap's: "Hover, pin and Escape in headless Chrome", and the request count after load.
- [ ] 7.2 `public/assets/benchmark/v1/benchmark.js`, from the drawing's `interact.js` (tooltip text from `aria-label`, no `window.__ix`). Test: the served file is at most 3,072 bytes.

## 8. Callers and checks

- [ ] 8.1 `recommend`, Work, Home and Agent setup tests pass unchanged: `test/third-agent.test.ts`, `test/home-and-work.test.ts` and the agents tests.
- [ ] 8.2 `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh` are green.

## 9. Budget, measured on staging and recorded in the pull request

- [ ] 9.1 HTML bytes of `/benchmark`, uncompressed and gzip, before and after. The targets are at most 300,000 and 50,000 (D-10).
- [ ] 9.2 Lighthouse mobile on staging `/benchmark`, with the command: performance ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1.
- [ ] 9.3 Page height at 1440 px and 390 px and the D-11 word count, against the drawing (about 6,630 px, 8,100 px and 520 words).
- [ ] 9.4 Screenshots at 1440 and 390, in light and dark, with scripts on and off, next to the drawing's `shots/`, with every visible difference listed.

## 10. Knowledge layer and pull request

- [ ] 10.1 Update `CLAUDE.md` and `AGENTS.md` "Where things live":
  - the benchmark stylesheet and script paths;
  - the import usage `node scripts/import-benchmark.ts <scoreboard.json> <api-cost.json>`;
  - tokens `v6`.

  Also update `README.md`, and the decision entry with the answers of 2.1.
- [ ] 10.2 Pull request `feat/redesign-benchmark-page` → `main`, with CI green and `git ls-remote` matching the head. Fred merges.
