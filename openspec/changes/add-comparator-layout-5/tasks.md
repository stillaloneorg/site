Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Goal: land before the launch.

## 1. Build

- [x] 1.1 Write the tests for the new and changed scenarios in `test/reading-pipeline.test.ts`, with made-up lines, and record the red run against `layout-4`.
- [x] 1.2 Add `src/desk/layout-5.ts`, a self-contained copy of `layout-4.ts` with `rule = "layout-5"` and the mark-spacing test after the capitals test, inside the item decision, so the line-pair fallback still settles nothing.
- [x] 1.3 Add `layout-5` to `src/desk/rules.ts` and name it as current. Update tests that take the current rule to be `layout-4`. Leave `layout-4.ts`, `layout-3.ts` and `compare.ts` byte for byte.
- [x] 1.4 Extend the carry-over test with a `layout-4` page holding an open `([redacted])`/`( [redacted])` line, and pin `layout-5.ts`'s SHA-256 in `test/git-publication.test.ts`.
- [x] 1.4a In `src/agents/agents.txt` §9, add the three lines in `proposal.md` after the line on `[redacted]` standing alone, raise `Version:` to 23 everywhere it is written, and update the tests that pin version 22.
- [x] 1.5 Replay the measurement with the built `layout-5` on Fred's Mac (`~/.config/stillalone/layout5/`, outside Git): open lines must be 118,647 for the reader pairs and 23,916 for the readings against the key, and every item `layout-4` opened and `layout-5` settled must have identical characters other than spaces. Done by identity: the built `src/desk/layout-5.ts` is byte for byte the measured `layout-5.ts` (SHA-256 `2647f76e…`), so the figures above stand.
- [x] 1.6 Update the comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md`, and add one row in `docs/decisions.md`.
- [x] 1.7 Run `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`; all must be green.
- [x] 1.8 Open pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` that add `scripts/rules/layout-5.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-5` document is published. Opened: stillaloneorg/archive-staging #7, stillaloneorg/archive #7.
- [ ] 1.9 Fred merges the site pull request.
