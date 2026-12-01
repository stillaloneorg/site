## Why

The desk (07), cutting (08), publication (13) and the opening tool (29) need one answer to "is this collection or project open, and which of its pages may be worked on and published". Decision 150 makes Fred the one who approves each project's gates and test sets, and decision 190 makes that approval a merge of a pull request to the project's file in `index`. Nothing records a project, its state or its pages today, and no scan of the first slice is in storage. Row 03 left the registry mirror and the publication permissions on the unit inventory (R3) to this change.

## What Changes

- **Project file.** One YAML file per collection or science project at `projects/<id>.yaml` in `index` (and in `index-staging` for staging), with a closed list of fields: the R2 fields of `sources.md`, plus `state` (`draft`, `approved`, `open`, `paused`), `gate` (public criteria, thresholds left blank until row 10), `test_set` (one SHA-256 of the whole set and its size, nothing else) and, for a contest, the kit's SHA-256. One validator refuses a missing or unknown field (so an `answers` field fails), a malformed value and a transition other than draft → approved → open ⇄ paused.
- **Approval by merge.** `CODEOWNERS` already names Fred for `projects/**` in both `index` repositories. GitHub does not enforce reviews on the free private plan, so the site enforces the rule: the sync applies a change under `projects/` only from a pull request into that repository's `main` merged by Fred's GitHub account (id 2853530). A push, or a merge by any other account, is ignored and recorded. A later merge by Fred never carries an earlier unapproved change with it. A check workflow in each `index` repository runs the same validator on every pull request. Rebase merging is switched off there.
- **Sync job.** Every minute, beside row 03's totals job, the Worker reads the head of its own environment's `index` copy (fixed in code by `ENVIRONMENT`) with a GitHub App token scoped to that one repository and read-only. It walks every first-parent commit since the last one synced and applies each in one D1 batch conditioned on the cursor: mirror, unit inventory, one E11 event per state change (repeat key: commit SHA plus project id) and the cursor together. It records its run in R8. `projectOpen(db, id)` answers row 07.
- **Page lists and permissions.** One page list per holder file, beside the project file (`projects/<id>/<file>.yaml`): the holder file's address and SHA-256, its page count, the default `scan` (`shown`, `holder_link`, `none`) and `text` (`publish`, `held`), and one entry per page with its holder page number, its scan SHA-256 and any exception. The sync loads each page into R3 with five new columns. A held page stays in R3 but is excluded from the shared totals, and later changes must not offer it for work or search.
- **Loading script.** `scripts/load-scans.ts --env staging` downloads one holder PDF at one request a second, takes its SHA-256, extracts each page's embedded image (JPEG byte for byte, Flate as lossless PNG; anything else stops), takes each page's SHA-256, uploads the pages whose scan is `shown` to the environment's R2 bucket (skipping a page whose stored SHA-256 matches, never overwriting one that differs) and writes the page list into a clean checkout of `index-staging` for a pull request. It stops when the holder's file has changed. `--env production` stops: no production token exists before the launch rehearsal.
- **First slice.** Check that ARX 0197 (20 pages, the Operação Prato cover letter and subject index of February 1979) is typed official text, has no public transcription and no press pages; list the pages whose text the holder's PDF already exposes; load it on staging as "the staging test dossier"; record three rights findings in `docs/decisions.md` (scans shown publicly: FIX until the Arquivo Nacional answers; Portuguese text: yes; English translation: yes), with their grounds, for Fred and his lawyer, not as permission to open the collection.
- **Derived, not stored.** The R2 fields "opened date" and "launch approval" are not typed in the project file: they are the `merged_at` of the merges that moved the project to `open` and `approved`, kept in the E11 events.
- **Measurements.** Megabytes per page, the dossier's total storage, loading time and the GitHub API calls per hour the sync uses.

Not built here: the desk-wide pause (17), leases and the "paused" reply (07), cutting (08), the hidden test pool (10), `file.yaml` in `archive` (13), any page that shows projects or scans (16, 25), opening whole collections (29), any contact with the Arquivo Nacional (Fred's task).

## Capabilities

### New Capabilities

- `project-registry`: the project file and its validator, approval by Fred's merge, the minute sync into the mirror with E11 events and its R8 run, and the open-project check.
- `scan-storage`: page lists with per-file defaults and per-page exceptions, the R3 permission columns, held pages excluded from the totals, the loading script with fingerprints, and the staging test dossier.

### Modified Capabilities

None. `openspec/specs/` is empty; row 03's capabilities are approved but not archived.

## Impact

- New in `site`: `migrations/<next>_registry.sql`, `src/registry/` (validator, GitHub reader, sync), `scripts/load-scans.ts`, tests and fixtures under `test/`, `docs/scans-and-sync-cost.md`.
- No row 05 marked block is needed: `src/index.tsx` and `wrangler.jsonc` gain nothing (the job is wired through row 03's `scheduled`; the repository, App ID, installation id and approver id are constants in `src/registry/`). Edits outside new files, to check against the accumulator: (1) `src/desk/jobs.ts`, the minute case runs the registry job beside the totals job and the job name type gains `registry`; (2) `src/desk/totals.ts`, the unit counts read `FROM units WHERE text_use <> 'held'` instead of `WHERE true`, and `lines_waiting` leaves out lines of held units; (3) `package.json` gains the `yaml` dependency and a `load-scans` script (JSON has no comment syntax, so no marked block); (4) `docs/decisions.md`, `README.md`, `CLAUDE.md`, `AGENTS.md`.
- New in `index` and `index-staging`: `scripts/check.ts` (a verbatim copy of the site's validator plus a small runner), `package.json` with `yaml`, `.github/workflows/check.yml`, docs. In `index-staging` only: `projects/br-an.yaml` (draft) and `projects/br-an/ARX.0.0.197.yaml`. Repository setting on both: rebase merging off.
- Secrets: `GITHUB_APP_KEY` per environment, set by Fred with `wrangler secret put` from the App key of decision P19. The loading script reads `stillalone/cloudflare-r2/staging/site` (decision P26) inside the command.
- Depends on row 03 (`units`, `events`, `job_runs`, `write`, `runJob`, `scheduled`) being merged into the base before this change is built, and on its migration being applied on staging.
- Cloudflare: no new resource. GitHub: no new App; the existing App's token is minted read-only per repository.
