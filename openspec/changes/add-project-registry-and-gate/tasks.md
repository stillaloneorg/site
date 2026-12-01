TDD: executor writes the tests first; the green suite ends the change. One Vitest test per `#### Scenario:` of `project-registry` and `scan-storage`, named after it, run isolated while building; the whole suite runs once, in 8.3, by the architect. Exceptions run once on staging and recorded on their task lines: "The pull request check fails an invalid file" (7.2), the three loading-script scenarios and "The chosen dossier is loaded on staging" (7.4). Sync tests use a fake GitHub reader that returns the real shape of each REST response (`git/ref`, `compare`, `git/trees`, `git/blobs`, `commits/{sha}/pulls`, `pulls/{n}`), captured once from `index-staging` with `gh api` and trimmed; the `access_tokens` response is written by hand with an invented token. Tests use minimal invented data and run in seconds. No browser test.

Writer: Astra high through `codex-run` (decision P7); the Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`. Before section 3, row 03 must be merged into the accumulator; where its merged code differs from `design.md` → Context, follow the code and note it on the task line.

## 1. Proposal

- [x] 1.1 Read the repository, both `index` copies, the App installation (id 187843965, contents and pull requests write), row 03's approved design and implementation branch, and the planning files; recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-10, Open Questions 1 and 2 with defaults) and the two spec deltas
- [x] 1.3 `openspec validate add-project-registry-and-gate --strict` green (2026-12-01, before and after the review edits)
- [x] 1.4 One cross-review by Astra high (Codex account C): verdict rejected, 29 findings: 20 accepted, 6 in part, 3 rejected; matrix in `review-20261201-astra.md`. Grok skipped, no quota until 2026-12-03
- [ ] 1.5 Pull request `feat/add-project-registry-and-gate--proposal` → `feat/add-project-registry-and-gate`; board updated

## 2. Gate: Fred approves the proposal

- [ ] 2.1 Fred approved the proposal, the derived dates of D-2, and answered Open Questions 1 and 2; answers recorded in `design.md` and not re-argued
- [ ] 2.2 Proposal merged into the accumulator; row 03 merged into it; implementation starts after this

## 3. Registry tables and validator

Scenarios: "A valid collection file passes", "A jump from draft to open fails", "A file with an answers field fails", "A typo in a holder page number is refused". Files: `migrations/<next>_registry.sql`, `src/registry/validate.ts`, `test/registry-validate.test.ts`, `package.json` (`yaml`, pinned to a release at least two weeks old).

- [ ] 3.1 Tests for the four scenarios, red; command and summary on this line
- [ ] 3.2 Migration: `projects`, `registry_files`, `registry_cursor`, and the five `units` columns with their `CHECK`s and defaults (D-6); next free migration number
- [ ] 3.3 `validate.ts` for project files (D-2) and page lists (D-6), erasable type syntax only, so Node runs a verbatim copy
- [ ] 3.4 Green, isolated; time [measured]

## 4. Sync job

Scenarios: "Fred's merge changes the state", "A change by another account is ignored and recorded" (one test per refused shape: direct push, other account, other base branch), "A later merge by Fred does not carry an earlier unapproved change", "A merged pause shows as paused within two minutes", "Running the same commit twice writes nothing new", "An invalid file keeps the last good state", "Staging never reads the production index". Files: `src/registry/github.ts` (App JWT, scoped token, the reads of D-5), `src/registry/sync.ts` (`syncRegistry`, `projectOpen`), `test/registry-sync.test.ts`, `test/fixtures/github/`. Outside new files: `src/desk/jobs.ts` (minute case and job name type).

- [ ] 4.1 Capture the response fixtures (no token in any file), trim them; tests for the scenarios, red
- [ ] 4.2 `github.ts`: RS256 JWT with WebCrypto from `GITHUB_APP_KEY` (PKCS #8), token limited to the repository D-1 derives from `ENVIRONMENT`, `contents: read` and `pull_requests: read`, kept in memory only; any other `ENVIRONMENT` stops before the request
- [ ] 4.3 `sync.ts`: compare-based first-parent walk, 25 commits a run, D-4 rules, one cursor-conditioned D1 batch per commit in the order of D-5; `projectOpen`
- [ ] 4.4 Wire the job into row 03's minute case with its own `ctx.waitUntil` and `runJob(env.DB, "registry", …)`; `npm run cf-typegen` and `npm run typecheck` green
- [ ] 4.5 Green, isolated; time [measured]

## 5. Page lists in the unit inventory

Scenarios: "A British file loads as holder link with text published", "A held PURSUE item adds nothing to pages known". Files: `src/registry/sync.ts` (page list apply), `test/registry-pages.test.ts`. Outside new files: `src/desk/totals.ts` (held predicate on the unit counts and on `lines_waiting`).

- [ ] 5.1 Tests for the two scenarios, red; the held test also holds a page that already has an open line and checks `lines_waiting`
- [ ] 5.2 Page list apply: derived ids, `document = <file>/d001` (Open Question 2), permission updates touch only `scan_use`, `text_use`, `scan_sha256`, `changed_at`
- [ ] 5.3 Green, isolated; time [measured]

## 6. The `index` repositories

Files in `index` and `index-staging` (pull requests that Fred merges): `scripts/check.ts`, `package.json`, `package-lock.json`, `.github/workflows/check.yml`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/decisions.md`. `CODEOWNERS` already names Fred for `projects/**`.

- [ ] 6.1 `check.ts`: verbatim copy of `src/registry/validate.ts` with a header naming its source commit, plus the runner of D-3; workflow on every pull request to `main`
- [ ] 6.2 Rebase merging off in both repositories (`gh api -X PATCH repos/stillaloneorg/index -F allow_rebase_merge=false`, same for `index-staging`)
- [ ] 6.3 Knowledge layer of both repositories: the project file, page lists, states, Fred's merge as the only approval, the recovery from `base_changed` (D-4), the cursor reset by hand

## 7. Staging run

Database checks use `wrangler d1 execute DB --env staging --remote`; any HTTP check sends the Access service token (P27).

- [ ] 7.1 Owner step (block to the integrator with the exact command): Fred sets `GITHUB_APP_KEY` for staging from the P19 key converted to PKCS #8, without printing it. Then apply the migration on staging and deploy; the next minute's R8 row `registry` shows a success
- [ ] 7.2 Registry exercise on `index-staging`: (a) a pull request with an invalid project file: its check fails and names the field; closed unmerged; (b) `projects/br-an.yaml` in `draft` (with the dossier checks of 7.3 as comments), Fred merges; then Fred's pull request to `approved`: the mirror and one E11 row appear, merge-to-mirror time [measured]; R8 shows the runs; (c) a state change merged by an account other than Fred's if the integrator names one, otherwise a direct push: the mirror does not move and one E11 `refused` row appears (the other refused shapes are covered in 4.x)
- [ ] 7.3 Dossier checks of D-8 (typed official text with stamps, no public transcription, no press pages), the list of pages whose text the holder's PDF exposes, and the by-eye comparison of three extracted images with their renderings; result on this line and in `docs/decisions.md`. Any check fails → stop and ask Fred
- [ ] 7.4 Dossier exercise: confirm the token path of D-7 step 3; `scripts/load-scans.ts --env staging` for ARX 0197; pull request with the page list; Fred merges; then: "The chosen dossier is loaded on staging" (one object per page in `stillalone-scans-staging`, each SHA-256 equal to its R3 row; `select count(*)` of the dossier's rows equals 20, none with a null `scan_sha256`, `scan_use` or `text_use`); "A reload uploads nothing" (second run); "A scan altered at the holder stops the run" (a copy of the page list with one changed hex digit in `file_sha256`, in a scratch checkout); "The production bucket stays empty during the slice" (`--env production` exits non-zero before any request)
- [ ] 7.5 The staging bucket has no public `r2.dev` address and no custom domain (`wrangler r2 bucket dev-url get` and `wrangler r2 bucket domain list`)

## 8. Measurement, knowledge layer, pull request

- [ ] 8.1 `docs/scans-and-sync-cost.md` (D-10): PDF and R2 MB per page, dossier bytes, loading time, merge-to-mirror time, GitHub API calls per hour idle and per changed commit, D1 rows written per page, the totals job before and after the held predicate (index added only if needed); each figure [measured] or [estimated: source]
- [ ] 8.2 Worker bundle size before and after (`wrangler deploy --dry-run`), stated in the pull request (P21); `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live"), `docs/decisions.md` (dossier, checks, three findings) in `site`
- [ ] 8.3 `openspec validate add-project-registry-and-gate --strict`, `npm run typecheck`, whole `npm test` once, green [measured]; pull request to the accumulator with the results
