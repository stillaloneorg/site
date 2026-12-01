TDD: executor writes the tests first; the green suite ends each phase. One Vitest test per `#### Scenario:` of `project-registry` and `scan-storage`, named after it, with these exceptions run once on staging and recorded on their task lines: "The pull request check fails an invalid file" (7.3), the three loading-script scenarios (7.6 to 7.8) and "The chosen dossier is loaded on staging" (7.9). Sync tests use a fake GitHub reader that returns the real shape of each REST response (`git/ref`, `git/commits`, `git/trees`, `git/blobs`, `commits/{sha}/pulls`, `pulls/{n}`, `access_tokens`), captured once from `index-staging` and trimmed. Tests use minimal invented data and run in isolation in seconds; the existing suite runs once at the end, by the architect. No browser test.

Writer: Astra high through `codex-run` (decision P7); the Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`. Before section 3, row 03 must be merged into the accumulator; where its merged code differs from `design.md` → Context, follow the code and note it on the task line.

## 1. Proposal

- [x] 1.1 Read the repository, both `index` copies, the App installation (id 187843965, contents and pull requests write), row 03's approved design and implementation branch, and the planning files; recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-10, Open Questions 1 and 2 with defaults) and the two spec deltas
- [ ] 1.3 `openspec validate add-project-registry-and-gate --strict` green
- [ ] 1.4 One cross-review by Astra high; matrix in `review-20261201-astra.md`; Grok skipped, no quota until 2026-12-03
- [ ] 1.5 Pull request `feat/add-project-registry-and-gate--proposal` → `feat/add-project-registry-and-gate`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approved the proposal and answered Open Questions 1 and 2; answers recorded in `design.md` and not re-argued
- [ ] 2.2 Proposal merged into the accumulator; row 03 merged into it; implementation starts after this

## 3. Registry tables and validator

Scenarios: "A valid collection file passes", "A jump from draft to open fails", "A file with an answers field fails", "A typo in a holder page number is refused". Files: `migrations/<next>_registry.sql`, `src/registry/validate.ts`, `test/registry-validate.test.ts`, `package.json` (`yaml`, pinned to a release at least two weeks old).

- [ ] 3.1 Tests for the four scenarios, red; command and summary on this line
- [ ] 3.2 Migration: `projects`, `registry_files`, `registry_cursor`, and the five `units` columns with their `CHECK`s and defaults (D-6); next free migration number
- [ ] 3.3 `validate.ts` for project files (D-2) and page lists (D-6), erasable type syntax only, so Node runs a verbatim copy
- [ ] 3.4 Green; time [measured]

## 4. Sync job

Scenarios: "Fred's merge changes the state", "A change by another account is ignored and recorded", "A later merge by Fred does not carry an earlier unapproved change", "A merged pause shows as paused within two minutes", "Running the same commit twice writes nothing new", "An invalid file keeps the last good state", "Staging never reads the production index". Files: `src/registry/github.ts` (App JWT, scoped token, the reads of D-5), `src/registry/sync.ts` (`syncRegistry`, `projectOpen`), `test/registry-sync.test.ts`, `test/fixtures/github/`. Outside the row 05 block: `src/desk/jobs.ts` (minute case and job name type) and the `vars` of both environments in `wrangler.jsonc` (`INDEX_REPO`, `REGISTRY_APPROVER` = `2853530`, `GITHUB_APP_ID` = `6007780`, `GITHUB_INSTALLATION_ID` = `187843965`).

- [ ] 4.1 Capture the response fixtures from `index-staging` with `gh api` (no token in any file), trim them; tests for the seven scenarios, red
- [ ] 4.2 `github.ts`: RS256 JWT with WebCrypto from `GITHUB_APP_KEY` (PKCS #8), token limited to the repository of `INDEX_REPO` with `contents: read` and `pull_requests: read`, kept in memory only
- [ ] 4.3 `sync.ts`: first-parent walk from the cursor, 25 commits a run, D-4 rules, D-5 writes through row 03's `write`, cursor last; `projectOpen`
- [ ] 4.4 Wire the job into row 03's minute case with its own `ctx.waitUntil` and `runJob(env.DB, "registry", …)`; `npm run cf-typegen` and `npm run typecheck` green
- [ ] 4.5 Green; time [measured]

## 5. Page lists in the unit inventory

Scenarios: "A British file loads as holder link with text published", "A held PURSUE item adds nothing to pages known". Files: `src/registry/sync.ts` (page list apply), `test/registry-pages.test.ts`. Outside the row 05 block: `src/desk/totals.ts` (`WHERE text_use <> 'held'`).

- [ ] 5.1 Tests for the two scenarios, red
- [ ] 5.2 Page list apply: derived ids, `document = <file>/d001` (Open Question 2), permission updates touch only `scan_use`, `text_use`, `changed_at`; held pages kept and left out of the unit counts
- [ ] 5.3 Green; whole suite once; time [measured]

## 6. The `index` repositories

Files in `index` and `index-staging` (pull requests that Fred merges): `scripts/check.ts`, `package.json`, `package-lock.json`, `.github/workflows/check.yml`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/decisions.md`. `CODEOWNERS` already names Fred for `projects/**`.

- [ ] 6.1 `check.ts`: verbatim copy of `src/registry/validate.ts` with a header naming its source commit, plus the runner of D-3 (each changed file under `projects/` against the base branch); workflow on every pull request to `main`
- [ ] 6.2 Rebase merging off in both repositories (`gh api -X PATCH repos/stillaloneorg/<repo> -F allow_rebase_merge=false`)
- [ ] 6.3 Knowledge layer of both repositories: the project file, page lists, states, Fred's merge as the only approval, the cursor reset by hand

## 7. Staging run

Staging checks over HTTP send the Access service token (P27); database checks use `wrangler d1 execute DB --env staging --remote`.

- [ ] 7.1 Owner step (block to the integrator with the exact command): Fred sets `GITHUB_APP_KEY` for staging from the P19 key converted to PKCS #8, without printing it
- [ ] 7.2 Apply the migration on staging, deploy staging; the next minute's R8 row `registry` shows a success
- [ ] 7.3 Pull request to `index-staging` with an invalid project file: the check fails and names the field; close it unmerged
- [ ] 7.4 Dossier checks of D-8 (typed official text with stamps, no public transcription, no press pages) and the list of pages whose text the holder's PDF exposes; result on this line and in `docs/decisions.md`. Any check fails → stop and ask Fred
- [ ] 7.5 Pull request to `index-staging` with `projects/br-an.yaml` in `draft`; Fred merges; then Fred's pull request to `approved`; the mirror and one E11 row appear within two minutes; R8 shows the run
- [ ] 7.6 `scripts/load-scans.ts --env staging` for ARX 0197 after confirming the R2 key derivation of P26 in Cloudflare's docs; pull request with the page list; Fred merges; R3 rows appear. Then a second run: "A reload uploads nothing"
- [ ] 7.7 "A scan altered at the holder stops the run": a local copy of the page list with one changed hex digit in `file_sha256`; the run stops with both values and uploads nothing
- [ ] 7.8 "The production bucket stays empty during the slice": `--env production` exits non-zero before any network request
- [ ] 7.9 "The chosen dossier is loaded on staging": one object per page in `stillalone-scans-staging`, each SHA-256 equal to its R3 row; `select count(*)` of the dossier's rows equals 20 and none has a null `scan_sha256`, `scan_use` or `text_use`
- [ ] 7.10 A state change merged by another account (a test account or a direct push to `index-staging`): the mirror does not move and one E11 `refused` row appears
- [ ] 7.11 `index` pull request with `docs/rights/br-an.md` (D-8), the three verdicts as findings for Fred and his lawyer

## 8. Measurement, knowledge layer, pull request

- [ ] 8.1 `docs/scans-and-sync-cost.md` (D-10): MB per page, dossier bytes, loading time, GitHub API calls per hour idle and per changed commit, D1 rows written per page; each figure [measured] or [estimated]
- [ ] 8.2 Worker bundle size before and after (`wrangler deploy --dry-run`), stated in the pull request (P21)
- [ ] 8.3 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live"), `docs/decisions.md` in `site`
- [ ] 8.4 `openspec validate add-project-registry-and-gate --strict`, `npm run typecheck`, `npm test` green [measured]; pull request to the accumulator with the results
