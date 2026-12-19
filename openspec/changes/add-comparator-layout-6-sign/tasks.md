Every commit carries `Signed-off-by:`.

- [x] 1.1 Add `src/desk/layout-6.ts`, `layout-5.ts` plus the lone-dash insertion, and register it in `src/desk/rules.ts` with `layout-5` kept current.
- [x] 1.2 Test the new scenarios and Astra's counterexamples in `test/reading-pipeline.test.ts` and pin the file's SHA-256 in `test/git-publication.test.ts`.
- [x] 1.3 Replay `layout-5` and `layout-6` on the T1, round-1 and UAP-Bench v2 readings, outside Git: open lines, dashes kept, line boundaries, third answers and other text.
- [x] 1.4 Update the README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`.
- [x] 1.5 Run `npm run typecheck`, the full test suite and `openspec validate add-comparator-layout-6-sign --strict`.
- [ ] 1.6 Open pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` with `scripts/rules/layout-6.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-6` document is published.
- [ ] 1.7 Fred merges the site pull request.
- [ ] 1.8 Fred decides when to make `layout-6` current in `src/desk/rules.ts`.

## Archives to repin

Before the first `layout-6` publication, copy `src/desk/layout-6.ts` byte for byte and pin its SHA-256 `ab973e6b7b8a992303e97a204db1a1c21d75043faab16ba0fe4621db424d463b` in both archives.

| Repository | Rule copy | File to update for `layout-6.ts` |
| --- | --- | --- |
| `stillaloneorg/archive` | `scripts/rules/layout-6.ts` | `scripts/rules/SHA256SUMS` |
| `stillaloneorg/archive-staging` | `scripts/rules/layout-6.ts` | `scripts/rules/SHA256SUMS` |
