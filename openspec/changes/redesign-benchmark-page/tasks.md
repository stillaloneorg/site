## Rules for the build

- **Tests first.** Write each test with the exact title of its scenario in the delta, run it red, then make it green. Edge cases use small data objects built in the test.
- **Comparisons with the drawing.** These use `docs/mockups/benchmark-round3.html` and the drawing's `shots/`.
- **Commits.** Every commit carries `Signed-off-by:`. Heavy steps run under the machine's load gate.

## 1. Proposal

- [x] 1.1 Read `main` at a472c7f: row 26 and its three later deltas, `page.tsx`, `import-benchmark.ts`, `benchmark.css`, the site-shell budget, and the approved drawing, its generator and the cost file
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-11), `tasks.md` and the `benchmark-page` delta
- [x] 1.3 Copy the drawing to `docs/mockups/benchmark-round3.html`, with fonts from `/assets/fonts/v1/`; add the draft decision to `docs/decisions.md`
- [x] 1.4 `openspec validate redesign-benchmark-page --strict` green
- [x] 1.5 Pull request #231, `feat/redesign-benchmark-page--proposal` → `main`
- [x] 1.6 Revise after the two reviews of 7fe441b:
  - merge `origin/main` and number the decision 395 (393 is on `main`, 394 goes to #229);
  - strip `da` from the drawing's embedded data;
  - settle Meta's colour and the headline in the spec;
  - drop the CSV change;
  - write the input key lists and the output projection;
  - keep the drawing's two width exceptions;
  - add "All pairs" and the no-script keyboard scenario;
  - add a changed-data fixture for each title;
  - 404 only for retired ids;
  - "no cost reported";
  - the v6 test updates;
  - the measurement path before merge.
- [x] 1.7 Revise after the two reviews of db377da: the three old assertions (8.2), dependent titles in the changed-data fixtures, the Chrome test in `package.json`, the 332 px label exception, Enter on "All results" before its sort links, one tooltip source order with the mark selector, and the pairs list stacking below 944 px of card width.

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves (Astra and Grok approved 8f10bd9, which stands for Fred's approval by his order of 17 Dec 2026). Meta's colour and the headline are settled in the spec (design, "Settled questions"); record the approval in the decision entry.

## 3. Data

- [x] 3.1 Outside the repository: `export.py` writes `languages` on each row, only for languages with at least 10 pages from 3 documents, and `language_pages` at the top (D-6). It writes `written` as the date of the last scored run (2026-12-13). Check that its `en`, `pt` and `es` figures equal the drawing's embedded `D.rows[].lang` for all 64 rows, to 0.01, and record the check in the pull request. No other language is compared or written.
- [x] 3.2 Tests first: "Imports reproduce the hashes and failed refreshes preserve the copy". The test covers:
  - two hashes and byte-identical output;
  - a cost file carrying `source`, `method`, prices and tokens, of which nothing is written beyond the three cost fields;
  - a language under the floor dropped from `language_pages`;
  - the ten refused inputs, including a cost row with an unknown key, an API cost of 0, and `da` with 1 page.
- [x] 3.3 `scripts/import-benchmark.ts`: a second argument, one key list per input, the fixed output projection, the cost join and checks, and the language floor. The import and its `node --test` checks are complete. The full `npm test` passed on `5282652` (8.3).
- [x] 3.4 Test first: "The committed refresh only adds keys", comparing with `git show a472c7f:src/benchmark/data.json`. Only `sources[0].sha256` may differ, and `"da"` appears nowhere.
- [x] 3.5 Import the new `scoreboard.json` and the approved cost file. Commit `data.json` alone. Record both SHA-256 values in the pull request twice: from the import's printout, and from `shasum -a 256` on each file. Give the command that rebuilds the file byte for byte from them.

## 4. Tokens, stylesheet and text widths

- [x] 4.1 Tests first: "Benchmark colours come from the v6 tokens". The test covers:
  - v5 values kept, with `--provider-meta` and `--provider-meta-text` gold as in v5;
  - the eight new tokens in both themes;
  - the 4.5:1 checks, including bar ink on `--provider-*-text`;
  - no easter-egg token in the new stylesheet.
- [x] 4.2 Add `public/assets/v6/tokens.css` and point the shell at it. Keep `v5`, which the contest downloads (`src/contests/page.tsx`) still read.
- [x] 4.3 Add `public/assets/benchmark/v1/benchmark.css`, ported from the drawing's `page.css` with plain token names and classes in place of inline styles. Keep `public/assets/v1/benchmark.css`.
- [x] 4.4 Add `src/benchmark/text.ts`, the advance widths measured from the self-hosted Inter (400, 500, 600) and JetBrains Mono. Test: every character in the committed labels is in the table, and the fallback width is the table's widest.

## 5. Page

- [x] 5.1 Tests first:
  - "The committed data gives the approved titles", "Titles follow other data", "Overlapping run ranges give the cautious headline whatever the medians" and "Each chart's title follows changed data" (D-2);
  - "Sections follow the approved order" and "Axes and word budget";
  - "Pair labels name the measure, the runs and the best pairs";
  - "Missing values differ from measured zero";
  - "Sorting works without JavaScript";
  - the three route scenarios, including the full `h1` and the `Dataset` name, and "Anonymous rendering needs no D1, loads one deferred script and is complete without it".
- [x] 5.2 Port the title rules and their neutral names into `page.tsx` (one function per chart, from `gen.py`), then the opening, the run line and the source line. The `Dataset` `name` comes from the computed `h1`.
- [x] 5.3 Port `place()` from `chart.js`, then each chart function in its own commit, in D-1's order. Marks are named by `aria-label`, with `data-tip` only on the cost and time label buttons:
  - [x] 5.3.1 `index`: `barsA` at 1038 px, and `barsB` (horizontal bars) at 332 px;
  - [x] 5.3.2 `cost` at 1038 and 332 px;
  - [x] 5.3.3 `time` at 1038 and 332 px;
  - [x] 5.3.4 `effort` at 1038 and 332 px;
  - [x] 5.3.5 `pairs` at 610 and 332 px, with the list of ten;
  - [x] 5.3.6 `kinds` at 1038 and 332 px;
  - [x] 5.3.7 `languages` at 1038 and 332 px, from `language_pages` only.
- [x] 5.4 Test, for the committed data and at each drawing's own width:
  - no two kept labels overlap by their computed boxes;
  - the required labels of D-3 are kept.

  The screenshots of 9.4 list any other label the drawing keeps and the build drops.
- [x] 5.5 Add "All results" with GET sort links, its note "— means no cost was reported", and the "All pairs" table under it. Add "How it is measured". Remove everything D-7 lists. `ranked`, `models`, `name`, `Row` and `Data` stay exported.
- [x] 5.6 Set the CSS switch point between the two drawings and the pairs list's stacking (D-3), and record the width chosen. The drawings switch at 1,016 px of viewport and the pairs list stacks below 944 px of card content.

## 6. Downloads

- [x] 6.1 Tests first: "Each download link returns its own labelled SVG" and "The whole logo name shows in a chart download with any fallback font", for the seven ids. The six retired ids answer 404, and `pairs` and `kinds` answer 200.
- [x] 6.2 `chartSvg` builds the 1600×900 frame and reads `/assets/v6/tokens.css` and `/assets/benchmark/v1/benchmark.css`.

## 7. Highlighting script and keyboard

- [x] 7.1 Tests first, in `test/benchmark-script.node-test.ts` in headless Chrome, as Roadmap's:
  - "Hover, pin and Escape in headless Chrome", with the Right and Left presses at 1440 and 390 px and no page error;
  - "Every plotted figure is reachable without scripts";
  - the request count after load.

  The test file is in the `test` script's `node --test` list in `package.json`. The integrator ran it in headless Chrome on `5282652` and both tests passed.
- [x] 7.2 Write `public/assets/benchmark/v1/benchmark.js` from the drawing's `interact.js` with D-5's three changes: `data-tip` or `aria-label`, with bars and pairs found by `.bar` and `.dot`, arrow keys inside the focused mark's own `<svg>`, and no `window.__ix`. Test: the served file is at most 3,072 bytes.

## 8. Callers and checks

- [x] 8.1 Move the tests that name the shell's tokens path to `v6`:
  - `test/home-and-work.test.ts` (lines 788, 930, 2439);
  - `test/settle-queue.test.ts` (line 2163);
  - `test/design.test.ts` (lines 174, 258, 502);
  - `test/benchmark.test.ts` (lines 119, 444);
  - `test/roadmap-script.node-test.ts` (line 45).

  Line numbers are as at the merge of `main` 7406363.
- [x] 8.2 Update the three assertions on the old page that D-7 removes:
  - `test/third-agent.test.ts:1716`, "Benchmark intro": the opening paragraph is gone, so the new text is the method's "Two blind readers; a third model, then a person, settles disagreements.", and the old text stays absent;
  - `test/third-agent.test.ts:1843–1847`, "Departure 21": the suggestion line is removed (REMOVED "Suggestion line"), so the test checks that `/benchmark` contains neither "Agent setup suggests a model for each kind of work." nor "red mark";
  - `test/rankings.test.ts:872–874`: `/benchmark` now has one more `<script` than `/rankings`, its deferred `/assets/benchmark/v1/benchmark.js`, so the test expects the count plus one and that `src`.

  The `recommend`, Work, Home and Agent setup tests pass with no other change: the rest of `test/third-agent.test.ts`, `test/home-and-work.test.ts` and the agents tests.
- [x] 8.3 The integrator ran `npm run typecheck` and `npm test` on `5282652`. All 54 files and 2,487 tests passed. Round 2 also passed `npm run typecheck` and `openspec validate --all --strict`. `scripts/check-signoff.sh` passed on the existing commits.

## 9. Budget, measured before merge and recorded in the pull request

Staging deploys only from `main`, so these run on the branch with `npm run dev` (D-10).
- [x] 9.1 The integrator's `GET /benchmark` on `5282652` measured 288,711 bytes raw and 39,260 with `gzip -9`. After round 2, an in-process render measured 288,939 raw and 39,339 with gzip level 9. The targets are at most 300,000 and 50,000 (D-10).
- [x] 9.2 Lighthouse mobile on the local `/benchmark` at `5282652` measured performance 99, LCP 1.8 s, CLS 0 and TBT 0 ms (targets ≥ 95, ≤ 2.5 s and ≤ 0.1 for the first three).
- [x] 9.3 The round 2 render counted 468 words under D-11, against about 520 in the drawing. The drawing's height references are about 6,630 px at 1440 px and 8,100 px at 390 px. The integrator measured the served page at 7,157 px at 1440 px (+8%) and 8,727 px at 390 px (+8%), with no horizontal overflow; the source line and units drawn inside each chart's SVG account for most of the difference.
- [x] 9.4 The integrator compared screenshots from `5282652` at 1440 and 375 px with the drawing's `shots/`. The differences kept by the spec are Meta in the site's gold and SVG-only downloads.

## 10. Knowledge layer and pull request

- [x] 10.1 Update `CLAUDE.md` and `AGENTS.md` "Where things live":
  - the benchmark stylesheet and script paths;
  - the import usage `node scripts/import-benchmark.ts <scoreboard.json> <api-cost.json>`;
  - tokens `v6`.

  Also update `README.md`, and the decision entry with Fred's approval.
- [ ] 10.2 Pull request `feat/redesign-benchmark-page` → `main`, with CI green and `git ls-remote` matching the head. The integrator reviews data and fidelity to the drawing, merges and deploys production (Fred's order of 17 Dec 2026).
- [ ] 10.3 After the merge, staging deploys. Rerun Lighthouse mobile on `https://staging.stillalone.org/benchmark` and record it on the pull request. A miss blocks the manual production deploy until a fix is merged.
