TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/git-publication/spec.md` has one test with its exact title in `test/git-publication.test.ts` (16 tests), except the verifier's, which runs in the archive (`scripts/verify.test.ts`, `node --test`). Use invented documents, texts and handles only; GitHub is a fake `fetch` built like `test/fixtures/github/`; where a phase's test needs a settled page or a ready English round before rows 11 and 12 are on `main`, the fixture writes their rows and events directly. Use the migrated local `DB` and `SCANS`, the scheduled handler and `test/desk-fixtures.ts`.

Writer: the executor the integrator names at build time (P118: Sol or Sonnet once this design scopes the piece; Astra or Opus for the delicate parts). The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `5ea7a4c`, the approved designs of rows 10, 11 and 12 (merged into this branch), the archive repositories, decisions through P118
- [x] 1.2 `proposal.md`, `design.md`, `tasks.md` and the `git-publication` delta
- [x] 1.3 `openspec validate add-git-publication --strict` green
- [x] 1.4 Reviews of the draft (Astra high, read-only; Gemini Neon high), each finding accepted or refused with a reason, one fix round
- [x] 1.5 Review of the final text by Fable; its blockers fixed in one commit
- [x] 1.6 Pull request `feat/add-git-publication--proposal` → `feat/add-git-publication`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred answers the questions put to him; the answers are recorded under "Answers" in `design.md`
- [x] 2.2 Rows 10, 11 and 12 built and merged to `main`; this proposal rebased on the merged names (`settledPage`, `englishDocument`, migration numbers), differences listed in the pull request
- [x] 2.3 Proposal merged into the accumulator; `main` merged in. Implementation starts after this
- [ ] 2.4 **Fred (the on-switch: last, after the merge and migration `0010` on staging):** GitHub → organisation `stillaloneorg` → Settings → GitHub Apps → Still Alone Publisher → Configure → Repository access → "Only select repositories" → add `archive-staging` → Save. Add `archive` only when production is deployed. Permissions stay as they are (contents write, pull requests write, metadata read)
- [x] 2.5 **Fred (blocks the merge):** open `src/desk/publication.ts` at the `signOff` constant, which reads `Signed-off-by: estantef <2853530+fredestante@users.noreply.github.com>`; reply "2.5 confirmed" or give the exact `Signed-off-by:` line to use instead (P8). It goes into every archive commit and cannot be changed afterwards. Confirmed by the owner on 2026-12-03: the line as written
- [x] 2.6 Row 11 merged: `scripts/rules/layout-2.ts` and its sum are taken from `compare.ts` as row 11 leaves it
- [ ] 2.7 **Fred (blocks the staging run, not the merge):** in `archive-staging`, then `archive`, Settings → General → Pull Requests → tick "Automatically delete head branches" (otherwise one branch per document accumulates against GitHub's branch limit; both are `false` today). The command equivalent is `gh api -X PATCH repos/stillaloneorg/archive-staging -F delete_branch_on_merge=true`, then the same for `archive`

## 3. Token helper and migration

- **Files:** `src/registry/github.ts`, `migrations/0010_git_publication.sql`, `src/desk/export.ts`, `src/desk/jobs.ts`, `test/git-publication.test.ts`, the registry and export tests.

- [x] 3.1 Tests first: the export and restore tests list `publications`; an untitled test that the registry token request is unchanged; record the red run
- [x] 3.2 `installationToken` extracted; `registryClient` calls it; registry tests unchanged and green
- [x] 3.3 `0010` (table, three partial indexes, one unique); `publications` in `tables`; `publication` in `runJob`'s names; record the green run and the plans of the candidate query and of `publicationState`

## 4. Candidate, bundle and files

- **Files:** `src/desk/publication.ts`, row 11's `src/desk/settle.ts` (assumption A-1 only), `test/git-publication.test.ts`, `test/fixtures/archive/`.

- [x] 4.1 If row 11's build does not return the original's evidence, add it to `settledPage`'s return with its own test (A-1)
- [x] 4.2 Tests first: "The rendered files match the shared fixture"; untitled tests, on the bundle function, for a bad raw hash, an unsafe name, a holder URL with credentials, a deleted account in every handle field, a zero-block English document, and a GitHub reply that is not JSON leaving a fixed note; record the red run
- [x] 4.3 The candidate query, the bundle, D-2 to D-4's rendering, path and URL checks, blob ids and SHA-256s; the fixture files written once and committed; green run

## 5. The job, the writer and confirmation

- **Files:** `src/desk/publication.ts`, `src/index.tsx` (minute case), `test/git-publication.test.ts`.

- [x] 5.1 Tests first: "Staging can write only archive-staging and registry tokens stay read-only", "English pending blocks publication", "Held text, an open line or a stale registry blocks a candidate", "First publication writes the cut and retired ids", "A bad raw hash or an unsafe name stops before the first write", "One pull request per holder file at a time", "A pair lands together and counts once", "A merge by Fred is found on the next tick and counted once", "Overlapping runs and a failed D1 write leave one E6", "A landed file that differs is not counted", "A GitHub failure shows a gap and never marks the candidate published", "A lost PR creation reply leads back to the same PR", "A rights change before merge blocks the checked head", "A merge that wins the race with the close is recorded, not counted", "States follow the publication"; untitled tests for a recovery whose pull request Fred closed, a changed bundle with no pull request, a failing row that does not block a later merged one, a recovery whose branch exists after `main` moved, a `413` on the tree stopping the row as `github`, a `null` from `englishDocument` failing the run with `not ready`, and archive calls counted apart from the registry's; record the red run
- [x] 5.2 `archiveFor`, the calls of D-5, the tick of D-6, the E6 batch, `publicationState`; the minute case with its fixed log line; green run; `npm run typecheck`, `npm test`
- [x] 5.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule

## 6. The archive (pull requests in `archive-staging` and `archive`; Fred merges)

- **Files (archive):** `LICENSE` (Apache 2.0), `.gitattributes`, `scripts/verify.ts`, `scripts/rules/layout-2.ts`, `scripts/rules/SHA256SUMS`, `scripts/verify.test.ts`, `test/fixtures/`, `.github/workflows/verify.yml`, `README.md` ("How to verify a document", the attribution line), `CLAUDE.md` and `AGENTS.md` ("Where things live", "Run and verify", "State"), `docs/decisions.md`.

- [x] 6.1 Tests first: "The verifier reproduces the text and fails on one changed character", plus exit 2 for a missing file and an unknown rule, and exit 1 for an extra `d001.en.md` on an English document; record the red run. Built in a local clone and handed over as a patch (decision 180). The scenario is split into "shared fixture verifies without local scans" and one "one changed character in d001… fails …" test per file. Red: 32 of 34 fail with `verify.ts` set aside (the two sum tests do not need it).
- [x] 6.2 `verify.ts` (D-8), the rule copy and its sum, the fixtures copied from the site with the same sums; `node --test scripts/` green on Node 24. Green 35 of 35, run locally on Node 26; the workflow pins 24. Rule and fixtures are `cmp`-identical to the site's. 12 hand mutations of `verify.ts` are all red.
- [ ] 6.3 The workflow (the base commit's verifier, targets from `git diff -z`); one pull request in each archive repository; Fred merges them before the staging run. The workflow is written and in the patch. The two pull requests are owed: this build may not write to a real repository. After the fix round the archive half is two patches on `c04b170`; the integrator opens one pull request in each repository from them. **Fred (blocks the first document pull request, not the site merge):** GitHub → `stillaloneorg/archive-staging` → Pull requests → "Add the document verifier, its workflow and licence…" → Files changed (check `scripts/`, `.github/workflows/verify.yml`, `LICENSE`) → Merge pull request; then the same in `stillaloneorg/archive`. The workflow must be on `main` before any document pull request opens, or that pull request gets no check

## 7. Cost note and knowledge layer

- [x] 7.1 `docs/git-publication-cost.md`: calls, D1 and R2 per step (idle, opening, waiting, confirmation), fixture bytes (each file, the commit, the request), CPU and wall time, the candidate query plan, the integrator's read-only status query and the one statement that deletes a stopped row on Fred's word; every figure labelled
- [x] 7.2 `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`

## 8. Staging run (owed, on Fred's word)

- [x] 8.1 Before any slice publication (P97), and before the merge if `archive-staging` is already selected in 2.4: Fred chooses (a) after the slice, delete `stillaloneorg/archive-staging` with its branches, pull requests and history, and recreate it empty for later staging runs, or (b) only empty it with a later commit. Under invariant 5 only (a) removes the seed pages from Git: history and `refs/pull/*` keep them under (b). Recorded in `docs/decisions.md`. The owner chose (a) on 2026-12-03 (decision 184): after the first slice run, `archive-staging` is deleted once, with its branches, pull requests and history, and recreated empty under the same name as the testbed for later staging runs; the verifier patches are applied to the new repository again and the Publisher App's access to it is selected again (task 2.4)
- [ ] 8.2 Migration `0010` on `stillalone-staging`; the build deployed to staging; the archive pull requests of task 6.3 merged
- [ ] 8.3 The settled, translated documents of ARX 0197 [measured: four documents, row 09's staging cut] published to `archive-staging` only, under P97's handling of the first slice; Fred merges each pull request after the workflow passes; nothing goes to `archive`. After the run and its measurements (8.4, 8.5), `archive-staging` is deleted once and recreated empty under the same name (task 8.1, decision 184), so the seed pages are in no repository; the verifier patches go to the new repository again (task 6.3) and the Publisher App's access to it is selected again (task 2.4)
- [ ] 8.4 Record, without names, readings or answers: pull requests, landed commits, E6, `documents_finished`, GitHub calls per step, bytes per file and per request, the tree request size, tick times, and the D1 calls and CPU of the opening tick of the largest document (`settledDocument` runs twice for a document not in English, and D1's 1,000 queries per invocation are shared with the other minute jobs; cut the double read only if a measured failure shows; review finding 14); lost replies are covered by the tests, not drilled on staging. Fred never presses "Update branch" on a `publish/` branch
- [ ] 8.5 Someone with staging access runs the verifier on a clean machine at a landed commit, from the archive's README only, and records the commands, Node version and exit codes for row 15

The pull request to `main` lists the staging results or marks each one owed.
