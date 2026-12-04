TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/nightly-stamp/spec.md` has one test with its exact title: the desk's in `test/nightly-stamp.test.ts` (7 tests, Vitest in the Workers pool, GitHub faked like `test/fixtures/github/`), the archive's in `scripts/*.test.ts` (5 tests, `node --test`). Use invented documents and recorded, scrubbed proof fixtures only.

Writer: the executor the integrator names at build time (P118). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `5ea7a4c`, row 13's proposal (this branch's base), the archive repositories, decisions through P121
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `nightly-stamp` delta
- [x] 1.3 `openspec validate add-nightly-stamp --strict` green
- [x] 1.4 Reviews of the draft (Astra high, read-only; Gemini Neon high), each finding accepted or refused with a reason, one fix round
- [x] 1.5 Review of the final text by Fable; its blockers fixed in one commit
- [x] 1.6 Pull request `feat/add-nightly-stamp--proposal` → `feat/add-nightly-stamp`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred answers the questions put to him; the answers are recorded under "Answers" in `design.md`
- [x] 2.2 Row 13 built and merged to `main`; this proposal rebased on its merged names, differences listed in the pull request
- [x] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this
- [ ] 2.4 **Fred:** organisation `stillaloneorg` → Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to create and approve pull requests" on; then the same setting in `archive-staging` → Settings → Actions → General

## 3. The archive scripts (a pull request in `archive-staging`; Fred merges)

- **Files (archive):** `scripts/stamp-requirements.txt`, `scripts/manifest.ts`, `scripts/stamp-status.ts`, `scripts/verify.ts` (`--stamp`), `scripts/*.test.ts`, `test/fixtures/stamp/`.

- [x] 3.1 Pin the client: version, every dependency with its hash in `scripts/stamp-requirements.txt`; read from its source and record in `docs/decisions.md` the default calendars and minimum answers, what crosses the network (the blinded digest), the "still pending" output and exit code of `ots upgrade`, the `ots info` lines `stamp-status.ts` and `verify.ts` read, how the root a Bitcoin attestation commits to is read with the client's library, and the Blockstream Explorer endpoint for a header at a height; record one pending and one upgraded proof of an invented manifest, with the explorer's header for its block, as fixtures. If the root cannot be read, stop and ask Fred before building `confirmed`
- [x] 3.2 Tests first: "The manifest bytes match the fixture", "A day without change writes no stamp and proof-only commits cannot start another", "A missed night is covered by the next and a date is stamped once", "Status is read from the client's own output", "The verifier fails on a changed digest and reports pending with its own code"; untitled tests for a base that is not an ancestor, a path with a control character, a first manifest with no base, a missing `.ots` (exit 2) and two Bitcoin attestations; record the red run
- [x] 3.3 The three scripts; `node --test scripts/` green on Node 24

## 4. The workflow (same pull request)

- [x] 4.1 `.github/workflows/stamp.yml` (D-1, D-4): schedule and manual dispatch, `concurrency`, full checkout, Node 24, the client in a virtual environment from the hashed requirements, `node --test scripts/`, the bot identity and the operator's `Signed-off-by:` line (row 13 task 2.5), `stamp/nightly` pushed with `--force-with-lease`, one pull request; `permissions` limited to contents and pull requests
- [x] 4.2 `README.md` (the recipe of D-8), `CLAUDE.md` and `AGENTS.md` ("Where things live", "Run and verify", "State"), `docs/decisions.md`

## 5. The desk

- **Files (site):** `migrations/0011_nightly_stamp.sql`, `src/desk/stamps.ts`, `src/desk/jobs.ts`, `src/desk/export.ts`, `src/index.tsx` (minute case), `test/nightly-stamp.test.ts`, `test/fixtures/archive/proofs/` (manifests and statuses; placeholder proof bytes, since the desk never parses a proof), the export tests.

- [x] 5.1 Tests first: "A night is written once and confirmed later", "Overlapping mirror runs leave one event per key", "Staging reads only archive-staging and a failure shows in R8", "A manifest naming another repository is refused", "A dead stamp is a failure, not idle", "A revision stays pending until every file matches, then shows the latest block across nights", "The lowest confirmed height of each file decides, and a removal never matches"; untitled tests for `proof overdue`, a truncated `proofs` tree, a status without its proof, a `file.yaml` matched with identical bytes in an earlier night, `stampState` returning `null` and raising on a failed read; the export and restore tests list `stamp_files`; record the red run
- [x] 5.2 `0011`; `mirrorStamps` and `stampState`; `stamps` in `runJob`'s names; the hourly line in the minute case; green run; `npm run typecheck`, `npm test`; the query plan of `stampState` recorded
- [x] 5.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule

## 6. Cost note and knowledge layer

- [x] 6.1 `docs/nightly-stamp-cost.md`: the workflow's minutes, the calendars' calls, GitHub calls of the mirror on idle and per night, D1 statements and rows per night written, manifest bytes for the fixture and for the staging night, the time from submission to confirmation; every figure labelled
- [x] 6.2 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`

## 7. Staging run (owed, on Fred's word, after row 13's staging publication)

- [ ] 7.1 Migration `0011` on `stillalone-staging` BEFORE the merge to `main` deploys the build (the reverse order fails the 02:00 export and every minute-7 run until applied); the build deployed; the archive patches only on the recreated `archive-staging` (decision 184); the `archive-staging` pull request merged; Fred's setting of task 2.4
- [ ] 7.2 One real night on `archive-staging` only: record the covered head, changed paths, manifest SHA-256, submission time, the calendars that answered, Fred's merge, E9 `written`, `stampState` pending; on later nights the upgrade, the header check, its merge, E9 `confirmed`, height and block time, and the time from submission to confirmation [measured: staging run record]
- [ ] 7.3 Someone with staging access, on a clean machine, follows the README recipe on a clone of `archive-staging`: both texts rebuilt, `verify.ts --stamp` exit 0, `ots verify` against their own node (or the result recorded as owed if no node is at hand); commands, versions and exit codes kept for row 15, with no private content or credential
- [ ] 7.4 Owed to the launch, on Fred's word: `stamp.yml` added to `archive`, the repository setting of task 2.4 there, and how stamp pull requests pass the launch merge rules (221): closed and reopened by Fred so `verify.yml` runs, or merged with an administrator's bypass; in a public repository GitHub disables a scheduled workflow after 60 days without repository activity, so a quiet archive needs a manual run or a re-enable
