Every commit carries `Signed-off-by:`.

- [x] 1.1 Add `src/desk/layout-6.ts`, `layout-5.ts` plus the lone-dash test, and make it current in `src/desk/rules.ts`.
- [x] 1.2 Test the new scenarios in `test/reading-pipeline.test.ts` and pin the file's SHA-256 in `test/git-publication.test.ts`.
- [x] 1.3 Replay `layout-5` and `layout-6` on the T1, round-1 and UAP-Bench v2 readings, outside Git, and check the changed lines against the scans.
- [x] 1.4 Update the README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`.
- [x] 1.5 Run `npm run typecheck`, the three affected test files and `openspec validate add-comparator-layout-6-sign --strict`.
- [x] 1.6 Run the full `npm test` (54 files, 2,477 tests).
- [ ] 1.7 Open pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` with `scripts/rules/layout-6.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-6` document is published.
- [ ] 1.8 Fred merges the site pull request.
