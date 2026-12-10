Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. No code before Fred decides. The proposal recommends closing it unbuilt (section 2); section 1 applies only if Fred chooses to build.

## 0. Review

- [x] 0.1 Fable 5.2 reviews the proposal and the spec delta independently, round by round, until no blocking finding is left; the rounds go in the pull request.
- [x] 0.2 GPT-6.2 Astra reviews them (Codex account A, since account C is out of quota until 15 December 2026): round 6 fixed, round 7 recorded as known open findings (a build must resolve them first), round 8 with no blocking finding.

## 1. Build

- [ ] 1.0 Resolve every item under "Known open findings" in the proposal, with a new review round, before any other build task.

- [ ] 1.1 Write the tests for the new and changed scenarios in `test/reading-pipeline.test.ts`, with made-up lines, and record the red run against `layout-5`.
- [ ] 1.2 Add `src/desk/layout-6.ts`, a self-contained copy of `layout-5.ts` with `rule = "layout-6"` and the moved-marks test after every item is decided, inside `compare`, so the line-pair fallback still settles nothing.
- [ ] 1.3 Add `layout-6` to `src/desk/rules.ts` and name it as current. Update tests that take the current rule to be `layout-5`. Leave `layout-5.ts`, `layout-4.ts`, `layout-3.ts` and `compare.ts` byte for byte.
- [ ] 1.4 Extend the carry-over test with a `layout-5` page holding a sheet number in another place, and pin `layout-6.ts`'s SHA-256 in `test/git-publication.test.ts`.
- [ ] 1.5 Replay the measurement with the built `layout-6` on Fred's Mac (`~/.config/stillalone/layout6/`, outside Git): open lines must be 118,647 for the reader pairs and 32,268 for the readings against the key (no change), or the difference explained in the pull request.
- [ ] 1.6 Update the comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md`, and add one row in `docs/decisions.md`.
- [ ] 1.7 Run `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`; all must be green.
- [ ] 1.8 Open pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` that add `scripts/rules/layout-6.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-6` document is published.
- [ ] 1.9 Fred merges the site pull request.

## 2. Close unbuilt (the recommendation)

- [ ] 2.1 Add one row to `docs/decisions.md` with the measurement and Fred's decision, and archive this change without applying its delta.
