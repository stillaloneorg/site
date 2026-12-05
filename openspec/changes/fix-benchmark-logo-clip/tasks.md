Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 Write the `benchmark-page` delta: "Save each chart as an image" keeps the logo's whole name visible, with its scenario
- [x] 1.2 Add the test "The whole logo name shows in a chart download with any fallback font" to `test/benchmark.test.ts`; it fails when the fix is removed (task 1.5)
- [x] 1.3 `src/benchmark/page.tsx`: the class `logo-frame` on the logo's nested `<svg>` and the rule `.logo-frame, .logo-frame svg { overflow:visible }` in the download's stylesheet
- [x] 1.4 Rendered `pairs.svg` and `index-best.svg` with `chartSvg` and the committed data, and opened them from `file://` in headless Chrome (`--disable-remote-fonts`), light and dark, as served (Georgia) and with the name forced to Courier New, before and after the fix: before, every crop cuts the name ("Still Alon", "Still Alo"); after, all eight show "Still Alone" whole, and at full frame width the name ends far left of "UAP-Bench v1 · preliminary"
- [x] 1.5 `npm run typecheck`, `npm test` (1,268 tests in 37 files; 85 script tests), `openspec validate --all --strict` (37 of 37) and `scripts/check-signoff.sh` green; the new test fails with either half of the fix removed (no `overflow:visible` rule, or no `logo-frame` class)
- [ ] 1.6 Fred merges the pull request
