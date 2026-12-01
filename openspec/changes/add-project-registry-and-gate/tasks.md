TDD: executor writes the tests first; the green suite ends the change. One Vitest test per `#### Scenario:` of `project-registry` and `scan-storage`, named after it, run isolated while building; the whole suite runs once, in 8.3, by the architect. Exceptions run once on staging and recorded on their task lines: "The pull request check fails an invalid file" (7.2), "A reload uploads nothing" and "The chosen dossier is loaded on staging" (7.4). The loader's production refusal and altered-PDF checks run locally (6.4–6.6). Sync tests use a fake GitHub reader that returns the real shape of each REST response (`git/ref`, paginated `commits`, `compare`, `git/trees`, `git/blobs`, `commits/{sha}/pulls`, `pulls/{n}`), captured once from `index-staging` with `gh api` and trimmed; the `access_tokens` response is written by hand with an invented token. Tests use minimal invented data and run in seconds. No browser test.

Writer: Astra high through `codex-run` (decision P7); the Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`. Rows 02 and 03 are merged on `main`; use the merged interfaces in `design.md` → Context.

## 1. Proposal

- [x] 1.1 Read the repository, both `index` copies, the App installation (id 187843965, contents and pull requests write), row 03's approved design and implementation branch, and the planning files; recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-10, Open Questions 1 and 2 with defaults) and the two spec deltas
- [x] 1.3 `openspec validate add-project-registry-and-gate --strict` green (2026-12-01, before and after the review edits)
- [x] 1.4 One cross-review by Astra high (Codex account C): verdict rejected, 29 findings: 20 accepted, 6 in part, 3 rejected; matrix in `review-20261201-astra.md`. Grok skipped, no quota until 2026-12-03. Final review: 19 findings accepted and applied; matrix in `review-20261201-fable.md`
- [x] 1.5 Pull request `feat/add-project-registry-and-gate--proposal` → `feat/add-project-registry-and-gate`; board updated (PR 8, merged as 0d44df2)

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approved the proposal, the derived dates of D-2, and confirmed or changed the defaults for Open Questions 1 and 2; answers recorded in `design.md`. Fred owns Open Question 3 before launch. Done 2026-12-01 (decision P36): approved with Open Questions 1 (a) and 2 (a); Open Question 3 at the launch rehearsal (row 34)
- [x] 2.2 Proposal merged into the accumulator with the merged rows 02 and 03 from `main` as its base (f34c69b merges `main` at 7d9ef1b)
- [x] 2.3 First implementation task, five minutes: with P26's one stored staging token string, check a write and read-back of a staging test object via the Cloudflare object API. If that does not work, check signed S3 access using the key id and secret derived from that same string. Record only the working method in D-7 step 3 and remove the test object. If neither works, stop before building the loader. Never print credentials. Done 2026-12-01: object API 403; signed S3 with the derived key id and secret: put, read back, delete and a 404 after delete. Recorded in D-7 step 3

## 3. Registry tables and validator

Scenarios: "A valid collection file passes", "A jump from draft to open fails", "A file with an answers field fails", "A typo in a holder page number is refused". Files: `migrations/<next>_registry.sql`, `src/registry/validate.ts`, `test/registry-validate.test.ts`, `package.json` (`yaml`, pinned to a release at least two weeks old).

- [x] 3.1 Tests for the four scenarios, red; command and summary on this line. Five tests (the four plus the production FIX scenario of 5.2); red: `tsc` TS2307, module missing, before `validate.ts` existed (Astra, 2026-12-01)
- [x] 3.2 Migration: `projects`, `registry_files`, `registry_cursor`, and the five `units` columns with their `CHECK`s and defaults (D-6); next free migration number: `0002_registry.sql`, with the singleton cursor row seeded
- [x] 3.3 `validate.ts` for project files (D-2) and page lists (D-6), erasable type syntax only, so Node runs a verbatim copy (checked: Node 26 type stripping runs it)
- [x] 3.4 Green, isolated; time [measured]: `npx vitest run test/registry-validate.test.ts` 5 passed, 1.56 s [measured]

## 4. Sync job

Scenarios: "Fred's merge changes the state", "A change by another account is ignored and recorded" (direct push, other account, other base branch), "An unverifiable merge does not block a later pause" (null `merged_by` and unexpected approval responses), "A later merge by Fred does not carry an earlier unapproved change", "Restoring the accepted blob clears a divergent base", "A merged pause shows as paused within two minutes", "Running the same commit twice writes nothing new", "An invalid file keeps the last good state", "Staging never reads the production index". Files: `src/registry/github.ts` (App JWT, scoped token, the reads of D-5), `src/registry/sync.ts` (`syncRegistry`, `projectOpen`), `test/registry-sync.test.ts`, `test/fixtures/github/`. Outside new files: `src/index.tsx` (import and minute case in `scheduled`), `src/desk/jobs.ts` (job-name type only).

- [x] 4.1 Capture the response fixtures (no token in any file), trim them; tests for the scenarios and a first run with a paginated history and a side branch, red. Fixtures in `test/fixtures/github/` (shapes of `index-staging`, pull request shapes from `site`, which has the same fields; see its README); fake in `test/registry-github-fake.ts`; red: modules missing before `github.ts` and `sync.ts` (Astra, 2026-12-01)
- [x] 4.2 `github.ts`: RS256 JWT with WebCrypto from `GITHUB_APP_KEY` (PKCS #8), token limited to the repository D-1 derives from `ENVIRONMENT`, `contents: read` and `pull_requests: read`, minted once per run; any other `ENVIRONMENT` stops before the request
- [x] 4.3 `sync.ts`: list commits from the pinned head on first run, then use compare for the first-parent walk; 25 commits a run, D-4 rules (record an unexpected approval response as refused and advance; after rule 1 check the blob at `C` for a no-op before rule 2), one cursor-conditioned D1 batch per commit in the order of D-5; `projectOpen`
- [x] 4.4 Add the registry import in a row 05 block at module scope in `src/index.tsx`. Inside row 03's `scheduled`, between the totals call and the minute case's `break`, add a `// row 05` … `// end row 05` block with its own `ctx.waitUntil(runJob(env.DB, "registry", …))`. Add only `"registry"` to the job-name type in `src/desk/jobs.ts`. Declare `GITHUB_APP_KEY: string` on both generated environment interfaces in `src/registry/env.d.ts` (D-5); run `npm run cf-typegen` and `npm run typecheck` without `.dev.vars`, as in CI (`tsc` exit 0)
- [x] 4.5 Green, isolated; time [measured]: `npx vitest run test/registry-sync.test.ts test/registry-pages.test.ts` 13 passed, 6.56 s [measured]; rule 2 disabled → "A later merge by Fred does not carry an earlier unapproved change" fails

## 5. Page lists in the unit inventory

Scenarios: "A British file loads as holder link with text published", "A production br-an list uses holder links while the verdict is FIX", "A held PURSUE item adds nothing to pages known". Files: `src/registry/validate.ts` (production scan permissions), `src/registry/sync.ts` (page list apply), `test/registry-pages.test.ts`. Outside new files: `src/desk/totals.ts` (held predicate on the unit counts and on `lines_waiting`).

- [x] 5.1 Tests for the three scenarios, red; the held test also holds a page that already has an open line and checks `lines_waiting`
- [x] 5.2 Validate production `br-an` defaults and effective page permissions against D-8 in the PR check and sync (production repository context). Page list apply: derived ids, `document = <file>/d001` with the project-prefixed R3 `file` (Open Question 2), permission updates touch only `scan_use`, `text_use`, `scan_sha256`, `changed_at`
- [x] 5.3 Green, isolated; time [measured]: in the 13 of 4.5 (pages) and the 5 of 3.4 (production FIX)

## 6. The `index` repositories and scan loader

Files in `index` and `index-staging` (pull requests that Fred merges): `scripts/check.ts`, `package.json`, `package-lock.json`, `.github/workflows/check.yml`, `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/decisions.md`. `CODEOWNERS` already names Fred for `projects/**`.

- [x] 6.1 `check.ts`: verbatim copy of `src/registry/validate.ts` with a header naming its source commit, plus the runner of D-3; workflow on every pull request to `main`. stillaloneorg/index#1 (85818ba) and stillaloneorg/index-staging#1 (fc12d20), open for Fred; copy of site 4bf2c1a; check green on index#1 in 10 s
- [x] 6.2 In both `AGENTS.md` and `CLAUDE.md` of both `index` and `index-staging`, add one line: “agents never merge here; only Fred merges a project file”
- [x] 6.3 Knowledge layer of both repositories: the project file, page lists, states, Fred's merge as the only approval, the recovery from `base_changed` (D-4), the cursor reset by hand (README of both, same pull requests)

### Build the scan loader

- [x] 6.4 Write the local loader tests first, red. “The production bucket stays empty during the slice”: invoke the CLI with `--env production`, require a non-zero exit, no credential read and no network request. “A scan altered at the holder stops the run”: serve changed PDF bytes from a local fixture with the original hash in a clean fixture checkout at its fetched `origin/main` (fixture Git transport); require both hashes in the error and zero uploads. Cover extraction, upload/skip and refusal to overwrite with a fixture PDF and local object store. `test/load-scans-node.ts` (Node test runner, not Vitest): a 2-page PDF built in the test, a local server playing holder, token verify and S3, a bare `index-staging.git` fixture; red before the script existed (Astra, 2026-12-01)
- [x] 6.5 Write `scripts/load-scans.ts` for D-7 and the `load-scans` script in `package.json` (`node scripts/load-scans.ts`). Implement only the access method established in 2.3. If it requires S3 signing, add `aws4fetch` as a dev dependency and update `package-lock.json`. Signed S3 (2.3); `aws4fetch` 1.0.20; CCITT accepted as lossless (D-7 step 5, for Fred to confirm)
- [x] 6.6 Green, isolated, through the package script; command and summary on this line: `node --test scripts/load-scans-test.ts` (moved out of `test/`, which `tsc` checks; each test runs `npm run --silent load-scans`): 5 passed, 0 failed, 12.5 s [measured]

## 7. Staging run

Database checks use `wrangler d1 execute DB --env staging --remote`; HTTP checks of the staging site send the Access service token (P27).

- [ ] 7.1 Owner step (block to the integrator with the exact command): Fred sets `GITHUB_APP_KEY` for staging from the P19 key converted to PKCS #8, without printing it. Then apply the migration on staging and deploy; the next minute's R8 row `registry` shows a success
- [ ] 7.2 Registry exercise on `index-staging`: (a) a pull request with an invalid project file: its check fails and names the field; closed unmerged (done 2026-12-01: stillaloneorg/index-staging#2, branched from #1 so the workflow ran, failed in 10 s with `projects/check-test.yaml: unknown field test_set.answers`, closed unmerged, branch deleted); (b) `projects/br-an.yaml` in `draft` (with the dossier checks of 7.3 as comments), Fred merges; then Fred's pull request to `approved`: the mirror and one E11 row appear, merge-to-mirror time [measured]; R8 shows the runs; (c) Fred uses the GitHub App's write access to merge a valid state-change PR on `index-staging`; confirm `merged_by.id` identifies the App's bot, the mirror does not move and one E11 `refused` row appears. Fred merges the D-4 restore from his own account
- [ ] 7.3 Dossier checks of D-8 (typed official text with stamps, sources and result of the public-transcription search, no press pages), the page-by-page finding on private witnesses' names (record pages checked without names), the list of pages whose text the holder's PDF exposes, and the by-eye comparison of three extracted images with their renderings; result on this line and in `docs/decisions.md`. Any check fails → stop and ask Fred
- [ ] 7.4 Dossier exercise: use the method verified in 2.3; `npm run load-scans -- --env staging` for ARX 0197; pull request with the page list; Fred merges; then: "The chosen dossier is loaded on staging" (one object per page in `stillalone-scans-staging`, each SHA-256 equal to its R3 row; `select count(*)` of the dossier's rows equals 20, none with a null `scan_sha256`, `scan_use` or `text_use`); "A reload uploads nothing" (second run). The altered-scan evidence comes from 6.4–6.6: change the local fixture PDF and keep the clean checkout's recorded `file_sha256`. The production refusal also runs locally there
- [x] 7.5 The staging bucket has no public `r2.dev` address and no custom domain (`wrangler r2 bucket dev-url get` and `wrangler r2 bucket domain list`). 2026-12-01: "Public access via the r2.dev URL is disabled." and "There are no custom domains connected to this bucket."

## 8. Measurement, knowledge layer, pull request

- [x] 8.1 `docs/scans-and-sync-cost.md` (D-10): PDF and R2 MB per page, dossier bytes, loading time, merge-to-mirror time, GitHub API calls per hour idle and per changed commit, the totals job before and after the held predicate (index added only if needed); each figure [measured] or [estimated: source]. Local figures measured 2026-12-01 (PDF 0.157 MB a page, images 0.196 MB a page, totals 4–6 ms → 10–14 ms on 50,000 units, no index added); staging loading time, merge-to-mirror, API calls over an hour and rows read are owed with 7.1–7.4
- [x] 8.2 Worker bundle size before and after (`wrangler deploy --dry-run`), stated in the pull request (P21); `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live"), `docs/decisions.md` (dossier, checks, three findings) in `site`. Bundle 169.34 → 389.03 KiB, gzip 40.56 → 91.14 KiB [measured], mostly the `yaml` parser; decisions 12–23 and the dossier checks section
- [x] 8.3 `openspec validate add-project-registry-and-gate --strict`, `npm run typecheck`, whole `npm test` once, green [measured]; pull request to the accumulator with the results. 2026-12-01: `npm ci && npm run cf-typegen && npm run typecheck && npm test` 9 files, 52 passed, 18.9 s [measured]; `node --test scripts/load-scans-test.ts` 5 passed, 13.2 s [measured]; OpenSpec valid, 1.2 s. The first full run failed row 03's `test/database-operations.test.ts` twice (the minute tick now also runs the registry job; the round trip re-applies migration 0002): the registry job's rejection is caught after R8 records it, and that test drops the registry tables and expects two R8 rows
