TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/nightly-stamp/spec.md` has one test with its exact title: the desk's in `test/nightly-stamp.test.ts` (6 tests, Vitest in the Workers pool, GitHub faked like `test/fixtures/github/`), the archive's in `scripts/*.test.ts` (5 tests, `node --test`). Use invented documents and recorded, scrubbed proof fixtures only.

Writer: the executor the integrator names at build time (P118). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `5ea7a4c`, row 13's proposal (this branch's base), the archive repositories, decisions through P121
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `nightly-stamp` delta
- [x] 1.3 `openspec validate add-nightly-stamp --strict` green
- [ ] 1.4 Reviews of the draft (Astra high, read-only; Gemini Neon high), each finding accepted or refused with a reason, one fix round
- [ ] 1.5 Review of the final text by Fable; its blockers fixed in one commit
- [ ] 1.6 Pull request `feat/add-nightly-stamp--proposal` → `feat/add-nightly-stamp`

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred answers the Open Questions; the answers are recorded under "Answers" in `design.md`
- [ ] 2.2 Row 13 built and merged to `main`; this proposal rebased on its merged names, differences listed in the pull request
- [ ] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this
- [ ] 2.4 **Fred:** in `archive-staging` and `archive`, Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create and approve pull requests" on

## 3. The archive scripts (pull requests in `archive-staging` and `archive`; Fred merges)

- **Files (archive):** `scripts/manifest.ts`, `scripts/stamp-status.ts`, `scripts/verify.ts` (`--stamp`), `scripts/*.test.ts`, `test/fixtures/stamp/`.

- [ ] 3.1 Pin the client: its version and hash; read from its source and record in `docs/decisions.md` the default calendars, the minimum answers, what crosses the network (the submitted commitment and any nonce), the `.ots` header layout `verify.ts` reads, and the `ots info` lines `stamp-status.ts` parses; record one pending and one upgraded proof of an invented manifest as fixtures
- [ ] 3.2 Tests first: "The manifest bytes match the fixture", "A day without change writes no stamp and proof-only commits cannot start another", "A missed night is covered by the next", "Status is read from the client's own output", "The verifier fails when one byte of a listed file changes and reports pending with its own code"; record the red run
- [ ] 3.3 The three scripts; `node --test scripts/` green on Node 24
- [ ] 3.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule

## 4. The workflow (same pull requests)

- [ ] 4.1 `.github/workflows/stamp.yml` (D-1, D-4): schedule and manual dispatch, full checkout, Node 24, the pinned client, `stamp/nightly`, one pull request; `permissions` limited to contents and pull requests
- [ ] 4.2 `README.md` (the recipe of D-8), `CLAUDE.md` and `AGENTS.md` ("Where things live", "Run and verify", "State"), `docs/decisions.md`

## 5. The desk

- **Files (site):** `migrations/0011_nightly_stamp.sql`, `src/desk/stamps.ts`, `src/desk/jobs.ts`, `src/desk/export.ts`, `src/index.tsx` (minute case), `test/nightly-stamp.test.ts`, `test/fixtures/archive/proofs/`, the export tests.

- [ ] 5.1 Tests first: "A night is written once and confirmed later", "Overlapping mirror runs leave one event per key", "Staging reads only archive-staging and a failure shows in R8", "A dead stamp is a failure, not idle", "A revision stays pending until every file matches, then shows the latest block across nights", "Two nightly manifests can verify against the same Bitcoin block"; the export and restore tests list `stamp_files`; record the red run
- [ ] 5.2 `0011`; `mirrorStamps` and `stampState`; `stamps` in `runJob`'s names; the hourly line in the minute case; green run; `npm run typecheck`, `npm test`

## 6. Cost note and knowledge layer

- [ ] 6.1 `docs/nightly-stamp-cost.md`: the workflow's minutes, the calendars' calls, GitHub calls of the mirror on idle, stamp and upgrade hours, D1 reads and rows, manifest bytes for the fixture and for the staging night, the time from submission to confirmation; every figure labelled
- [ ] 6.2 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`

## 7. Staging run (owed, on Fred's word, after row 13's staging publication)

- [ ] 7.1 Migration `0011` on `stillalone-staging`; the build deployed; the archive pull requests merged; Fred's setting of task 2.4 on `archive-staging`
- [ ] 7.2 One real night on `archive-staging` only: record the covered head, changed paths, manifest SHA-256, submission time, the calendars that answered, Fred's merge, E9 `written`, `stampState` pending; on later nights the upgrade, its merge, E9 `confirmed`, height and block time, and the time from submission to confirmation [measured: staging run record]
- [ ] 7.3 Someone with staging access, on a clean machine, follows the README recipe: both texts rebuilt, `verify.ts --stamp` exit 0, `ots verify` against their own node (or the result recorded as owed if no node is at hand); commands, versions and exit codes kept for row 15, with no private content or credential
