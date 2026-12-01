## Context

Checked on 2026-12-01, on the accumulator `feat/add-project-registry-and-gate` at `aac3c2f` and with `gh`:

- GitHub organisation `stillaloneorg`, all private: `site`, `index`, `index-staging`, `archive`, `archive-staging`, `benchmark`, `contests`. The staging copy of `index` is `index-staging`.
- GitHub App `still-alone-publisher` (App ID 6007780, decision P19) has one installation in the organisation, id `187843965`, with selected repositories and permissions `contents: write`, `pull_requests: write`, `metadata: read`. A token minted from it can be narrowed to one repository and to read access.
- Fred's GitHub account `fredestante` has the numeric id `2853530`. `gh` on Fred's Mac is signed in as that account.
- `index` and `index-staging` each hold `.github/CODEOWNERS` with `/projects/** @fredestante` (row 01), no `projects/` folder yet, and allow merge commits, squash merges and rebase merges.
- `wrangler.jsonc`: `staging` binds D1 `stillalone-staging` and R2 `stillalone-scans-staging` as `DB` and `SCANS`; `production` binds `stillalone-production` (id still zeros) and `stillalone-scans-production`. `vars` live in each environment and are not inherited. Marked blocks exist for rows 02 and 03 in `src/index.tsx` and `wrangler.jsonc`; none for row 05 yet. `package.json` has no marked blocks (JSON has no comments).
- Row 03 (`add-event-log-and-records`) is approved (P23) and not merged. This design relies on its approved `design.md` (D-1 event fields, D-3 `idem_key`, D-5 R3 `units` and R8 `job_runs`, D-9 scheduled jobs) and on its implementation branch `feat/add-event-log-and-records--impl` at `c3bbfdb` for names: `write(db, kind, key, statements)` in `src/desk/write.ts`; `runJob(db, job, at, work)` and `scheduled` in `src/desk/jobs.ts`, where the minute cron `* * * * *` runs the totals job; `units(id, collection, document NOT NULL, state, reading_a, reading_b, settled_at, opened_at, changed_at)` in `migrations/0001_desk.sql`; the unit counts of C1 in `src/desk/totals.ts` read `FROM units WHERE true`. Where the merged code differs, the build follows the merged code and records the difference on its task line.
- Row 04 (`add-accounts-and-sign-in`) is being proposed in parallel. The only shared risk is the D1 migration number: this change takes the next free number when it is built.
- `poppler` (`pdfimages`) and Node 26 are installed on Fred's Mac.
- ARX 0197 (`prato.md` §2 and §6): 20 pages, 3,146,229 bytes (0.16 MB a page), 20 of 20 pages typed, served at `http://imagem.sian.an.gov.br/acervo/derivadas/br_dfanbsb_arx/0/0/0197/br_dfanbsb_arx_0_0_0197_d0001de0001.pdf`. The holder's PDFs are ABBYY FineReader 9 files with greyscale JPEG or PNG page images and a poor OCR layer (§3, §4). The sheet's settled verdict on mirroring the scans is FIX: the Arquivo Nacional has not been asked (§5, §9).

## Goals / Non-Goals

**Goals:**
- One file per project that Fred approves by merging, and that the site reads.
- A sync that cannot be moved by anyone but Fred, that never reads the other environment's repository, and that is safe to run twice.
- Pages in R3 with their fingerprints and two permissions, loaded from a list Fred also merges.
- The staging test dossier in staging R2, with three rights findings.

**Non-Goals:**
- Any page or route (16, 25). On staging every response is behind Cloudflare Access (P27), so nothing here serves scans to the public.
- Leases, the "paused" reply, the desk-wide pause (07, 17). Cutting pages into documents (08). The hidden test pool and thresholds (10). `file.yaml` in `archive` (13). Bulk onboarding (29).
- A webhook endpoint, a second GitHub App, branch protection (switched on when `index` becomes public).
- A "finished" state (Open Question 1).

## Decisions

### D-1. Where the files live

| Path (in `index` and `index-staging`) | What |
|---|---|
| `projects/<id>.yaml` | the project file (D-2) |
| `projects/<id>/<file>.yaml` | one page list per holder file (D-6); `<file>` is the holder's file reference, e.g. `ARX.0.0.197` |
| `scripts/check.ts`, `package.json`, `.github/workflows/check.yml` | the validator and its pull request check (D-3) |

Staging reads `index-staging` and production reads `index`, through `INDEX_REPO` in each environment's `vars` (invariant 9). For the slice, the `br-an` project file and its page list go only to `index-staging`; production `index` receives the check, the docs and `docs/rights/br-an.md` (D-8), and no project file before launch.

Rejected: one page list per project (a 912-dossier collection would be one file rewritten on every load); page lists in `archive` (`file.yaml` there belongs to row 13).

### D-2. The project file: closed fields, four states

```yaml
id: br-an                      # equals the file name
kind: collection               # collection | checking | contest
title: Arquivo Nacional, Fundo OVNI (BR DFANBSB ARX)
holder: Arquivo Nacional
language: pt
translation: true              # an English translation is needed
unit: page                     # page | day | candidate | movie …
unit_total: null               # integer or null
holder_units: 912 dossiers     # optional text
famous_cases: []               # optional list of text
state: draft                   # draft | approved | open | paused
gate:
  criteria: []                 # public criteria, text
  thresholds: {}               # name: number or null; row 10 fills them
test_set:
  sha256: null                 # one SHA-256 of the whole set, or null while empty
  size: 0
# kit: { sha256: … }           # required when kind is contest, refused otherwise
```

The validator refuses a missing required field, any field not in this list (at any level), a wrong type, an `id` that differs from the file name, a `test_set` with anything but `sha256` and `size`, and a `sha256` that is not 64 lowercase hex characters. A closed list is how "anything that looks like an answer" is refused: an `answers`, `pages` or `expected` key is simply not a field. Free text in `title`, `criteria` or `famous_cases` cannot be checked for answers; the reviewer of the pull request (Fred) reads it.

Transitions, checked against the previous accepted version: a new file starts in `draft`; then `draft → approved`, `approved → open`, `open → paused`, `paused → open`. Any other change of `state` is refused. Deleting a project file is refused. `finished` is not stored (Open Question 1).

Cut from the R2 field list of `sources.md`: `opened date` and `launch approval`. Both are the time of a merge; the E11 event written by the sync records it, and a date typed by hand could disagree with the merge that made it true.

### D-3. One validator, two places

`src/registry/validate.ts` is the only rule set. It uses only type annotations that Node can strip, so `index/scripts/check.ts` is a verbatim copy of it plus a short runner, run by Node 24 without a build step. The runner, on a pull request, validates every changed file under `projects/` against its version on the base branch (the previous state for the transition check) and exits non-zero on the first error. The workflow `.github/workflows/check.yml` runs it on every pull request to `main`, in `index` and in `index-staging`.

The copy can drift. Accepted: the rules change rarely, the copy's header names its source commit, and the site's own sync revalidates everything it applies, so a stale copy can let a bad file be merged but never be applied. Rejected: checking out `site` from the `index` workflow (a private repository needs another credential in Actions); a JSON Schema (it cannot express transitions).

### D-4. Fred's merge is the only approval

The sync applies a change under `projects/` only when all of these hold for the first-parent commit `C` that introduces it on `main`:

1. `C` is the merge commit of a pull request (`GET /repos/{repo}/commits/{C}/pulls`, the one whose `merge_commit_sha` is `C`), and that pull request's `merged_by.id` (`GET /pulls/{n}`) equals `REGISTRY_APPROVER` (`2853530`). The numeric id, not the login, because a login can be renamed.
2. For each changed file, its blob at `C`'s first parent equals the blob the sync last accepted for that path (or both are absent). If someone else changed the file earlier without Fred's merge, Fred's later merge on top of it is refused for that file: a later approval never carries an earlier unapproved change.
3. The new file passes the validator against the last accepted version.

A commit that touches `projects/` and fails 1, or a file that fails 2 or 3, changes nothing in the mirror. The sync writes one E11 event with `action = 'refused'` per commit and file (`detail`: path and reason `not_approver`, `base_changed` or `invalid`) and goes on. To recover from `base_changed`, Fred merges a pull request that restores the file to its last accepted content (a no-op for the mirror) and then merges the intended change.

A direct push to `main`, even from Fred's account, has no merging pull request and is refused. Rebase merging is switched off in both `index` repositories, because a rebased pull request of several commits leaves intermediate commits with no merge of their own; merge commits and squash merges stay.

Known limit, accepted: the rule identifies Fred's account, not Fred. Agents on Fred's Mac use `gh` as `fredestante`, so an agent that merged in `index` would pass. The repositories' instructions already say that Fred personally merges; nothing here can tell the difference.

### D-5. The sync job

**When.** Row 03's minute cron (`* * * * *`) runs `runJob(env.DB, "registry", at, () => syncRegistry(env, at))` beside the totals job, each in its own `ctx.waitUntil`, so one failing does not stop the other. A merge shows within two minutes: up to one minute to the next run, plus the run. Rejected: a webhook, which needs another public endpoint, another secret and a retry story.

**Token.** The Worker signs an App JWT (RS256 with WebCrypto, `GITHUB_APP_ID`), then calls `POST /app/installations/{GITHUB_INSTALLATION_ID}/access_tokens` with `repositories: [<name from INDEX_REPO>]` and `permissions: { contents: "read", pull_requests: "read" }`. The token can read only this environment's `index` copy, which is how staging never reads production. It is kept in module memory until five minutes before it expires; it is never written to D1 or to a log (invariant 6). `GITHUB_APP_KEY` is a Worker secret holding the App's private key in PKCS #8 form, which WebCrypto imports (the App key of P19 is PKCS #1; Fred converts it with `openssl pkcs8` while setting the secret).

**Walk.** Read `main`'s head SHA (one call). Equal to the cursor: done. Otherwise follow first parents back from the head (`GET /git/commits/{sha}`) until the cursor. If the root is reached without it (`main` was rewritten), the run fails with a note and the mirror stays. On the very first run there is no cursor and the walk goes to the root. Then process the commits oldest first, at most 25 a run; the rest wait for the next minute. For each commit, compare the `projects/` tree with the parent's (Git trees API); a commit whose `projects/` tree did not change only advances the cursor.

**Apply.** For each commit that changes `projects/`, check D-4 and validate, project files before page lists. Then write:
- each project whose `state` changed: `write(db, "registry", "<sha>:<id>", [E11 insert, mirror upsert])` (row 03's write function), E11 with `collection = <id>`, `ref = <sha>`, `action = <new state>`, `detail = { from, to, reason }`, where `reason` is the pull request's title;
- other accepted changes (project fields, page lists): upserts in one batch with the `registry_files` rows;
- a refusal: E11 `refused` with key `<sha>:<path>:refused`, inserted the same way;
- the cursor, last, in its own statement.

Every write is keyed by commit, so re-running a commit (after a crash before the cursor moved) writes nothing new: `write` returns the earlier receipt and the upserts set the same values.

**Run record.** `runJob` writes R8 `job_runs` row `registry`; `items_changed` counts the files applied. A refusal is a success of the job (the refusal is the job doing its work); a GitHub or D1 error is a failure, with the cursor left at the last commit fully written.

**Open check.** `projectOpen(db, id)` returns `true` only when the mirror row exists and its `state` is `open`. Row 07 calls it before offering work.

API cost [estimated: one head read plus at most one token mint a run; measured in task 6.4]: about 60 to 70 calls an hour when nothing changes, about 6 more per changed commit, against the installation's limit of 5,000 an hour.

### D-6. Page lists and the unit inventory

```yaml
# projects/br-an/ARX.0.0.197.yaml
file: ARX.0.0.197
holder_url: http://imagem.sian.an.gov.br/acervo/derivadas/br_dfanbsb_arx/0/0/0197/br_dfanbsb_arx_0_0_0197_d0001de0001.pdf
file_sha256: <64 hex>          # the holder's PDF as downloaded; null for a file never downloaded
page_count: 20
scan: shown                    # default for the file: shown | holder_link | none
text: publish                  # default for the file: publish | held
pages:
  - page: 1                    # the holder's page number
    sha256: <64 hex>           # required when the page's scan is shown, refused otherwise
  - page: 2
    sha256: <64 hex>
    text: held                 # an exception for this page
```

The validator refuses: a field not in this list; a `page` that is not an integer from 1 to `page_count`, or that appears twice; a missing or extra `sha256` for the page's `scan`; a page list whose project file is not accepted; a page that disappears from the list (page ids are permanent). A permission may change in either direction.

Migration `<next>_registry.sql`:

- `projects`: `id` (primary key), `kind`, `state` (`CHECK` in the four states), `data` (the validated file as JSON), `commit`, `changed_at`.
- `registry_files`: `path` (primary key), `blob` (the last accepted Git blob SHA), `commit`. Needed by D-4 rule 2.
- `registry_cursor`: one row, `commit`, `synced_at`.
- `units` gains `file` (`br-an/ARX.0.0.197`), `holder_page` (integer), `scan_sha256`, `scan_use` (`shown`, `holder_link`, `none`) and `text_use` (`publish`, `held`). `ALTER TABLE … ADD COLUMN` with `CHECK`s; existing rows from row 03's tests and loads get `scan_use = 'none'` and `text_use = 'publish'` by default.

Each page becomes one `units` row: `id` = `<project>/<file>/p<NNN>` (zero-padded to three digits, wider when `page_count` needs it), `collection` = project id, `file`, `holder_page`, `scan_sha256`, `scan_use`, `text_use`, `state = 'not_started'`, `opened_at` and `changed_at` = the run's time. The id is derived, never typed, so the only typo the list can hold is in `page`, which the range and uniqueness checks catch. A permission change updates `scan_use` and `text_use` and `changed_at` and nothing else.

`document` is `NOT NULL` in row 03's table, and pages are cut into documents only by row 08. Until then the sync sets `document = <file>/d001`: the whole holder file as one document, which is the Arquivo Nacional's own unit (`prato.md` §2). Row 08 redraws and retires ids as `sources.md` R3 already allows. Open Question 2.

**Held pages.** A page with `text_use = 'held'` keeps its row (so a page held after work has started keeps its history) and is left out of every count. In `src/desk/totals.ts` the unit counts read `FROM units WHERE text_use <> 'held'`; `documents_finished` is unaffected (it reads `finished` events). Rows 07 and the search change must filter `text_use <> 'held'` when they offer or index pages; this spec states the rule, they implement it.

### D-7. The loading script

`node scripts/load-scans.ts --env staging --project br-an --file ARX.0.0.197 --url <holder PDF> --pages <path to the page list in a local index-staging checkout>`

1. `--env` is required. `production` exits non-zero with "No production scan token exists before the launch rehearsal." before any network call. Any other value but `staging` exits too.
2. Read the R2 token inside the process: `execFileSync("cred", ["get", "stillalone/cloudflare-r2/staging/site"])`, held in memory only, never printed. Per decision P26 the stored value is the token itself. The S3 access key id is the token's id (`GET /accounts/{account}/tokens/verify` with the token) and the S3 secret is the SHA-256 of the token value, as Cloudflare documents; the build confirms this against the docs first and stops if it no longer holds.
3. Download the PDF (one request; any further holder request waits one second), compute its SHA-256. If the page list already exists and its `file_sha256` differs, stop and report both hashes: the holder's file has changed. Upload nothing.
4. `pdfimages -list` must show exactly one image per page and `page_count` pages; otherwise stop and report. `pdfimages -all` writes each embedded image in its own format (JPEG streams byte for byte, lossless images as PNG). Take each image's SHA-256.
5. For each page, `HEAD` the object `scans/<page id>` in the environment's bucket (`stillalone-scans-staging`, S3 endpoint of the account). If its `x-amz-meta-sha256` equals the page's SHA-256, skip it. Otherwise `PUT` it with that metadata and its `Content-Type`.
6. Write or update the page list (defaults `scan: shown`, `text: publish` unless given), keeping any exception already in it. Print a summary: pages, bytes, uploaded, skipped, seconds.

The operator opens the pull request to `index-staging` with the page list; Fred merges it; the sync loads R3. The script signs nothing with the GitHub App and never touches `index`.

S3 requests are signed with `aws4fetch` (a dev dependency of a few kilobytes) rather than the AWS SDK. Rejected: a Worker that fetches holder files (row 29's tool); keeping the holder's PDF in R2 as well (the page images are the scans; the verification expects one object per page).

### D-8. The staging test dossier and the rights findings

Before loading, the operator confirms and records on the task line: (1) all 20 pages are typed official text with stamps; (2) no public transcription of ARX 0197 is found (search the dossier number and its title on the web, UFOpedia and `operacaoprato.com`); (3) no press or magazine pages. If one fails, stop and ask Fred. Also list the pages whose text the holder's PDF already exposes (`pdftotext` on each page; `prato.md` §4 measured pages 1 and 12); they are listed for Fred and do not stop the slice.

Recorded in the repositories, by name "the staging test dossier" only:
- `site` `docs/decisions.md`: the dossier chosen for the staging slice, the three checks and their results.
- `index-staging` `projects/br-an.yaml`: the draft project file, with the three checks as YAML comments.
- `index` `docs/rights/br-an.md`: three verdicts, each with its grounds and a status of "finding for Fred and his lawyer, not permission": scans may be shown (Lei 9.610 art. 8 IV, official acts; the holder serves them openly; the mirroring question to the Arquivo Nacional is unanswered, so the sheet's FIX stands); Portuguese text may be published (same article; decisions 82 and 141, published as released, with a removal contact); English translation may be published (a translation of an unprotected official act). It records the unanswered question as a risk and the fallback: text only, each scan linked at `imagem.sian.an.gov.br`.

On staging the scans are reachable only behind Cloudflare Access (P27), which admits Fred's addresses and the service token; nothing in this change serves them on a route.

### D-9. Performance (decision P21)

This change adds no page, no route, no style and no browser script. The Worker bundle gains the `yaml` parser and the registry module, used only by the scheduled job; the size is measured at build (`wrangler deploy --dry-run --outdir`) and stated in the pull request. `projectOpen` is one primary-key lookup. The sync runs off the request path, and the held-page predicate adds no table scan to the totals job (it filters the same scan of `units`).

### D-10. Measurement (task 6.4)

Record in `docs/scans-and-sync-cost.md`, each figure marked [measured] or [estimated]: megabytes per page of the dossier (the sheet expects 0.55 for the fund and measured 0.16 for 0197), the dossier's total bytes in R2, the loading time, the sync's GitHub API calls per hour (idle, counted over one hour of runs, and per changed commit) and the D1 rows written per page loaded.

## Risks / Trade-offs

- [The Arquivo Nacional has not been asked about mirroring] → the dossier stays on staging behind Access; the findings say FIX; the fallback is text only with links to the holder.
- [Fred's account is the gate, not Fred] → D-4 known limit; an agent with `gh` as `fredestante` could merge. The instructions forbid it; nothing technical stops it.
- [The validator copy in `index` drifts] → the sync revalidates everything it applies (D-3).
- [The App key is shared by both environments] → each token is narrowed to one repository at mint time; the key itself is one secret per environment.
- [GitHub API outage] → the run fails, R8 records it, the mirror keeps the last good state and the next run resumes from the cursor.
- [`main` of an `index` copy is rewritten] → the cursor is not found, the job fails every minute until Fred resets the cursor by hand (one `wrangler d1 execute`); recorded in the README.
- [`holder_page` as an integer] → fits the Arquivo Nacional and the fixtures; a holder with folio references such as `12r` needs a later change.
- [Row 03's code differs from its approved design when merged] → the build follows the merged code and names the difference.

## Migration Plan

Apply `<next>_registry.sql` on staging with `wrangler d1 migrations apply DB --env staging --remote` after row 03's migration. Set `GITHUB_APP_KEY` for staging (Fred). Deploy staging. Rollback: delete the dossier's objects under `scans/br-an/` in the staging bucket; delete this change's rows on staging (`DELETE FROM units WHERE collection = 'br-an'`, the three registry tables' rows, and the E11 events are append-only and stay as history); revert the pull requests to `index-staging`; remove the job line from `src/desk/jobs.ts`. Not the full reset of row 03. Production holds nothing.

## Open Questions

1. **"Finished".** `sources.md` R2 lists open, paused, finished and catalogued; Fred approved draft, approved, open and paused (walkthrough Q8, decision 190). Should the project file (a) store only the four approved states, with "finished" computed by later changes from documents, or (b) add a fifth stored state `finished`? **Proposed default: (a).**
2. **Pages before cutting.** Row 03's `units.document` is `NOT NULL`, and documents exist only after row 08 cuts a file. Should the sync (a) set `document = <file>/d001` for every page of a file until row 08 redraws, or (b) rebuild `units` to allow `NULL`? **Proposed default: (a)**: one document per holder file is the Arquivo Nacional's own unit, and (b) rewrites row 03's table.
