Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [ ] 1.1 Write the tests for the new and changed scenarios in `test/reading-pipeline.test.ts`, and record the red run against `layout-3`. Use made-up lines in the shape of each measured pair (invariant 5 keeps the hold-out's words out of Git):
  - pairs that settle to the capitals side: a capitals abbreviation against the same word capitalized, one capitals word against the same word capitalized, and a phrase in capitals against the same phrase in lowercase on either reading;
  - the refused pairs, which stay open: an abbreviation capitalized against lowercase, on each reading, a capitalized word against lowercase, and a case difference that comes with a doubt mark on one side only.
- [ ] 1.2 Add `src/desk/layout-4.ts`, a self-contained copy of `layout-3.ts` with `rule = "layout-4"`. Add the capitals test after the doubt test, inside the item decision, so the line-pair fallback still settles nothing.
- [ ] 1.3 Add `layout-4` to `src/desk/rules.ts` and name it as current. Update `scripts/pool-test.ts`, `scripts/withdraw-test.ts` and other tests that take the current rule to be `layout-3`. Leave `layout-3.ts` and `compare.ts` byte for byte.
- [ ] 1.4 Write one carry-over test: a three-page document with one page under each rule. Its `layout-3` page has a `[stamp: JUN.]`/`[stamp: Jun.]` line open. Each page keeps its rule through the third reading, settlement, the pool export, publication, the Archive record and withdrawal.
- [ ] 1.5 Pin `layout-4.ts`'s SHA-256 in `test/git-publication.test.ts` beside the other two.
- [ ] 1.6 Replay the measurement's pairs with the built `layout-4` on Fred's Mac (`~/.config/stillalone/layout4/`, outside Git).
  - The open lines must equal the local rule's "caps" counts on every pair: 139, 896, 2,747, 2,978 and 3,691 by set.
  - Every item that `layout-3` opened and `layout-4` settled must have sides equal once lowercased and must take the side with no lowercase letter.
  - Explain any difference before the pull request.
- [ ] 1.7 Update the comparison-rules row and the State lines in the README, `CLAUDE.md` and `AGENTS.md`, and add one row in `docs/decisions.md`.
- [ ] 1.8 Run `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`; all must be green.
- [ ] 1.9 Open pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` that add `scripts/rules/layout-4.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-4` document is published.
- [ ] 1.10 Fred merges the site pull request.
