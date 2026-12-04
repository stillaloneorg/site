Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 Write the `static-pages` delta: the Roadmap scenario names both Algorand entries and the old title's absence
- [x] 1.2 Update the scenario's test "Roadmap distinguishes planned, open, paused and unavailable" in `test/static-pages.test.ts` and record the red run (2026-12-03: fails on the missing Next entry)
- [x] 1.3 Replace the Algorand entry in `src/pages/roadmap.tsx` with the two approved entries
- [x] 1.4 Add row 139 to `docs/decisions.md`
- [x] 1.5 `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh` green
- [x] 1.6 One read-only review by Astra; accepted findings applied. Done 2026-12-03: words exact; should-fix (the test matched substrings, so a missing body or a duplicate could pass) applied: the test now checks each entry's full text in its stage and one copy of each title; nit (proposal wording) applied. Blocker refused: "The proof that it existed cannot" be deleted rests on the fact sheet's finality row, makes neither forbidden claim, and is the owner's approved sentence
- [ ] 1.7 Fred merges the pull request
