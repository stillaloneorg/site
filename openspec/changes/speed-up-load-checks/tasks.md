TDD: the tests are written first and the red run is recorded; the green run ends the build. Every heavy step runs through the machine lock wrapper.

## 1. Proposal

- [x] 1.1 Read `scripts/load-scans.ts` (`readyStatus`, `originalsCheck`, `head`), `scripts/blue-book.ts`, both test files and their fixtures
- [x] 1.2 Write `proposal.md`, this file and the `collection-onboarding` and `blue-book-images` deltas
- [x] 1.3 `openspec validate speed-up-load-checks --strict` green
- [x] 1.4 Pull request `feat/speed-up-load-checks--proposal` → `main`; scope approved in advance ("632a", P467)

## 2. Tests first

- [x] 2.1 Fixtures: a hold on HEAD answers, as PUT and originals GETs already have
- [x] 2.2 Opening check: with twenty shown pages whose HEADs are held, at most eight are in flight and eight are reached; with answers finishing in reverse order, the `fail` lines and their order equal page order
- [x] 2.3 Opening check: a HEAD answering 503 while others are in flight stops the run with today's message, no `opening check:` line and exit 1
- [x] 2.4 Originals check: at most eight in flight and eight reached; reverse-order answers keep the `404` and `fail` lines in page order; a 503 copy prints `fail copy`
- [x] 2.5 Existing tests that compare HEAD arrival order compare the set
- [x] 2.6 Red run recorded

## 3. Build

- [x] 3.1 An ordered pool of eight in `scripts/load-scans.ts`; `readyStatus` and `originalsCheck` use it; on an error no new task starts and the first error in page order is thrown
- [x] 3.2 `node --test scripts/load-scans-test.ts`, `node --test scripts/blue-book-test.ts` and `npm run typecheck` green
- [x] 3.3 `docs/collection-opening.md` and `README.md` updated
- [x] 3.4 One cross review, read-only, diff against `main` (Codex account C was out of quota until 2026-12-15 and account A is not allowed, so an independent Claude reviewer did it: ready); fixes once
- [ ] 3.5 Pull request `feat/speed-up-load-checks` → `main` with the results; Fred merges
