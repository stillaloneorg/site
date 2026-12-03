Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 Write `test/nested-marks.test.ts` and record the red run (2026-12-03, on `main` b70a924: 3 failed, 10 passed, all three failures nested marks)
- [x] 1.2 Write the `reading-pipeline` delta: the mark sentence by depth and the nested scenario
- [x] 1.3 Add the scenario's test to `test/reading-pipeline.test.ts` (red under the flag mutation, green with the fix)
- [x] 1.4 Track a mark by depth in `spanReader` of `src/desk/compare.ts` (written by Astra; 2026-12-03: 79 of 79 in the two test files)
- [x] 1.5 Run the pilot's page pairs and the seeded pairs before and after, and list every item whose outcome changes (466 page pairs: no outcome changes; 3 open items gain the line kind `mark`, all after an inner mark inside an open mark)
- [x] 1.6 Mutations, each turning a test red: a flag instead of a depth (5 red); a depth allowed below zero (1 red); the depth not reset at a line break (2 red)
- [x] 1.7 Add the decision row with the dated note on earlier comparisons (row 140)
- [ ] 1.8 `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh` green
- [ ] 1.9 An independent Opus review and a Fable review
- [ ] 1.10 Fred merges the pull request
