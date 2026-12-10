TDD: the tests are written first and the red run is recorded; the green run ends the build. Every heavy step runs through the machine lock wrapper.

## 1. Proposal

- [x] 1.1 Read `scripts/load-scans.ts` (`recordLists`, `displayCopies`, `applyPlans`, `inOrder`), `scripts/blue-book.ts` and the list batch tests
- [x] 1.2 Write `proposal.md`, this file and the `blue-book-images` delta
- [x] 1.3 `openspec validate speed-up-list-apply --strict` green
- [x] 1.4 Scope approved in advance ("639b", P472); the proposal ships in the build pull request, as #197 did

## 2. Tests first

- [x] 2.1 List apply: with twenty shown pages whose HEADs are held, eight are in flight, never more, the list is written and 80 HEADs are sent
- [x] 2.2 List apply: two differing digests in flight, the later answering first: the error names the earlier page, no list is written
- [x] 2.3 List apply: a HEAD answering 503 fails the batch, writes no list and starts no page after the first eight
- [x] 2.4 Red run recorded

## 3. Build

- [x] 3.1 `recordLists` checks its shown pages through `inOrder`; a mismatch throws inside the page's task
- [x] 3.2 `node --test scripts/load-scans-test.ts`, `node --test scripts/blue-book-test.ts` and `npm run typecheck` green
- [x] 3.3 `docs/collection-opening.md` and `README.md` updated
- [ ] 3.4 One cross review, read-only, diff against `main` (Codex account C is out of quota until 2026-12-15, so an independent Claude reviewer); fixes once
- [ ] 3.5 Pull request `feat/speed-up-list-apply` → `main` with the results; Fred merges
