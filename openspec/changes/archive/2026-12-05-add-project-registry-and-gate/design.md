## Context

Repository and App checks on 2026-12-01, on the accumulator `feat/add-project-registry-and-gate` at `aac3c2f` and with `gh`:

- GitHub organisation `stillaloneorg`, all private: `site`, `index`, `index-staging`, `archive`, `archive-staging`, `benchmark`, `contests`. The staging copy of `index` is `index-staging`.
- GitHub App `still-alone-publisher` (App ID 6007780, decision P19) has one installation in the organisation, id `187843965`, with selected repositories and permissions `contents: write`, `pull_requests: write`, `metadata: read`. A token minted from it can be narrowed to one repository and to read access.
- Fred's GitHub account `fredestante` has the numeric id `2853530`. `gh` on Fred's Mac is signed in as that account.
- `index` and `index-staging` each hold `.github/CODEOWNERS` with `/projects/** @fredestante` (row 01), no `projects/` folder yet, and allow merge commits, squash merges and rebase merges.
- `wrangler.jsonc`: `staging` binds D1 `stillalone-staging` and R2 `stillalone-scans-staging` as `DB` and `SCANS`; `production` binds `stillalone-production` (id still zeros) and `stillalone-scans-production`. `ENVIRONMENT` is `staging` or `production` in each environment's `vars`. Marked blocks exist for rows 02 and 03 in `src/index.tsx` and `wrangler.jsonc`. `package.json` has no marked blocks (JSON has no comments).
- Rows 02 and 03 are merged on `main`. In the merged `src/index.tsx`, the `// row 03` block defines `scheduled`; its minute case runs totals and its nightly case runs export. Row 05 adds its import in a marked block at module scope and its own `// row 05` … `// end row 05` block between the totals call and the minute case's `break`. In `src/desk/jobs.ts`, only the job-name type of `runJob(db, job, at, work)` gains `"registry"`.
- The merged `migrations/0001_desk.sql` defines append-only `events` with `UNIQUE(kind, idem_key)`, R8 `job_runs`, and R3 `units(id, collection, document NOT NULL, state, reading_a, reading_b, settled_at, opened_at, changed_at)` with `units_state ON units(state)`. In `src/desk/totals.ts` the unit counts read `FROM units WHERE true` and `lines_waiting` counts open lines.
- Row 04 (`add-accounts-and-sign-in`) is being proposed in parallel. The only shared risk is the D1 migration number: this change takes the next free number when it is built.
- `poppler` (`pdfimages`, `pdftoppm`, `pdftotext`) and Node 26 are installed on Fred's Mac.
- ARX 0197, from `prato.md` §2 and §6 (the writer's measurements, not re-measured here): 20 pages, 3,146,229 bytes of PDF (0.16 MB a page), 20 of 20 pages typed, served at `http://imagem.sian.an.gov.br/acervo/derivadas/br_dfanbsb_arx/0/0/0197/br_dfanbsb_arx_0_0_0197_d0001de0001.pdf`. The holder's PDFs are ABBYY FineReader 9 files with greyscale JPEG or PNG page images and a poor OCR layer (§3, §4). The sheet's settled verdict on mirroring the scans is FIX: the Arquivo Nacional has not been asked (§5, §9).

## Goals / Non-Goals

**Goals:**
- One file per project that Fred approves by merging, and that the site reads.
- A sync that accepts changes only from merges by Fred's GitHub account, that never reads the other environment's repository, and that is safe to run twice or in overlap.
- Pages in R3 with their fingerprints and two permissions, loaded from a list Fred also merges.
- The staging test dossier in staging R2, with three rights findings.

**Non-Goals:**
- Any page or route (16, 25), including the page that shows a holder link or a scan.
- Leases, the "paused" reply, the desk-wide pause (07, 17). Cutting pages into documents (08). The hidden test pool and thresholds (10). `file.yaml` in `archive` (13). Bulk onboarding (29).
- A webhook endpoint, a second GitHub App, branch protection (switched on when `index` becomes public).
- Project ids with a slash (the layout's `us-nara/597821`): ids here are one path segment; the first such collection brings its own mapping.
- A stored "finished" state (Open Question 1).

## Decisions

### D-1. Where the files live

| Path (in `index` and `index-staging`) | What |
|---|---|
| `projects/<id>.yaml` | the project file (D-2); `<id>` is `[a-z0-9-]+` |
| `projects/<id>/<file>.yaml` | one page list per holder file (D-6); `<file>` is the holder's file reference, e.g. `ARX.0.0.197` |
| `scripts/check.ts`, `package.json`, `.github/workflows/check.yml` | the validator and its pull request check (D-3) |

The environment picks its repository in code: `ENVIRONMENT = staging` reads `stillaloneorg/index-staging`, `production` reads `stillaloneorg/index`, and any other value stops the job before a token is requested (invariant 9). For the slice, the `br-an` project file and its page list go only to `index-staging`; production `index` receives only the check and the docs before launch.

Rejected: one page list per project (a 912-dossier collection would be one file rewritten on every load); page lists in `archive` (`file.yaml` there belongs to row 13); the repository name as a Worker var (a config typo could point staging at production).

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
  sha256: null                 # null when size is 0; 64 lowercase hex otherwise
  size: 0                      # integer, 0 or more
# kit: { sha256: … }           # required when kind is contest, refused otherwise
```

The validator refuses a missing required field, any field not in this list (at any level), a wrong type, an `id` that differs from the file name, a `test_set` with anything but `sha256` and `size`, a non-null `sha256` that is not 64 lowercase hex characters, `test_set.sha256: null` with a size above 0 and a hex `sha256` with size 0. A closed list is how "anything that looks like an answer" is refused: an `answers`, `pages` or `expected` key is simply not a field. Free text in `title`, `criteria` or `famous_cases` cannot be checked for answers; Fred reads it when he merges.

Transitions, checked against the previous version: a new file starts in `draft`; then `draft → approved`, `approved → open`, `open → paused`, `paused → open`. Any other change of `state` is refused. Deleting a project file is refused.

Derived instead of stored (a deviation from the R2 list of `sources.md`, for Fred to see): `opened date` and `launch approval`. Both are the time of a merge. The sync stores the pull request's `merged_at` in the `detail` of each E11 state change; the approval date is the `merged_at` of the transition to `approved`, the opened date that of the first transition to `open`. A date typed by hand could disagree with the merge that made it true.

### D-3. One validator, two places

`src/registry/validate.ts` is the only rule set. It uses only type annotations that Node can strip, so `index/scripts/check.ts` is a verbatim copy of it plus a short runner, run by Node 24 without a build step. The runner, on a pull request, validates every changed file under `projects/` against its version on the base branch and exits non-zero on the first error. The workflow `.github/workflows/check.yml` runs it on every pull request to `main`, in `index` and in `index-staging`.

The copy can drift. Accepted: the rules change rarely, the copy's header names its source commit, and the site's sync revalidates everything it applies, so a stale copy can let a bad file be merged but never applied. Rejected: checking out `site` from the `index` workflow (a private repository needs another credential in Actions); a JSON Schema (it cannot express transitions).

### D-4. Fred's merge is the only approval

The sync applies a change under `projects/` only when all of these hold for the first-parent commit `C` that introduces it on `main`:

1. `GET /repos/{repo}/commits/{C}/pulls` lists a pull request whose `merge_commit_sha` is `C`, and `GET /pulls/{n}` shows `merged_at` set, `base.repo.full_name` equal to this environment's repository, `base.ref` equal to `main`, and `merged_by.id` equal to `2853530` (a constant in code; the numeric id, because a login can be renamed).
   Once rule 1 passes, compare the file at `C` with the last accepted blob (including absence). If equal, it is a no-op: skip the file before rule 2 and validation. It writes no mirror row or E11 event; the commit still advances the cursor.
2. For each remaining changed file, its blob at `C`'s first parent equals the blob the sync last accepted for that path (or both are absent). If someone else changed the file earlier without Fred's merge, Fred's later merge on top of it is refused for that file: a later approval never carries an earlier unapproved change.
3. The new file passes the validator against the last accepted version.

If rule 1 fails, every changed project path is refused. If rule 2 or 3 fails for one file, that file keeps its last accepted state. The sync writes one E11 event with `action = 'refused'` per commit and file (`detail`: path and reason `not_approver`, `base_changed` or `invalid`) and advances the cursor in the same batch. A 2xx approval lookup with no matching pull request, malformed JSON, or missing or invalid fields (including a null `merged_by`) fails rule 1 (`not_approver`). An invalid UTF-8 file fails rule 3 (`invalid`). These refusals let the job process the next commit, including a pause. A transport failure or a non-2xx response on either lookup fails the run before the commit's batch. The next run retries that commit, including after a 5xx, a 429 or a rate-limited 403. E11 is chosen over a log because the R8 note is overwritten every minute and Worker logs are not kept; readers of state changes select `action <> 'refused'`.

Recovery from `base_changed` requires restoring the last accepted blob; every different proposal on the divergent base still fails rule 2. Fred merges a pull request that restores that exact file. The PR check can fail against the branch base (for example, a reverse state transition); the free private plan lets Fred merge the restore. The no-op check above applies before rule 2. The next merge can use the restored file as its base.

A direct push to `main`, even from Fred's account, has no merging pull request and is refused. With rebase merging enabled, intermediate commits without a matching merge fail rule 1, and the last one then fails rule 2, so the whole pull request is lost and its files stay refused until restored. Rebase merging must therefore be off on `index` and `index-staging`; it was turned off on 2026-12-02.

### D-5. The sync job

**When.** Row 03's minute cron (`* * * * *`) runs `runJob(env.DB, "registry", at, () => syncRegistry(env, at))` beside the totals job, each in its own `ctx.waitUntil`, so one failing does not stop the other. When runs succeed, a merge shows within two minutes: up to one minute to the next run, plus the run; task 7.2 measures it. Rejected: a webhook, which needs another public endpoint, another secret and a retry story.

**Token.** The Worker signs an App JWT (RS256 with WebCrypto; App ID 6007780 and installation 187843965 are constants in code, not secrets), then calls `POST /app/installations/187843965/access_tokens` with `repositories: [<repository of D-1>]` and `permissions: { contents: "read", pull_requests: "read" }`. The token can read only this environment's `index` copy. Each run mints its own token and discards it at the end (invariant 6). `GITHUB_APP_KEY` is a Worker secret holding the App's private key in PKCS #8 form (the P19 key is PKCS #1; Fred converts it with `openssl pkcs8` while setting the secret). A checked-in ambient declaration in `src/registry/env.d.ts` adds `GITHUB_APP_KEY: string` to both `Cloudflare.StagingEnv` and `Cloudflare.ProductionEnv` by interface merging. CI can generate bindings and typecheck without a `.dev.vars` file or a secret value; setting the runtime secret is a separate owner step. Staging holds the same key as production and could mint a production token if its code were changed; accepted, because the repository comes from code reviewed by Fred, not from config.

**Walk.** Read `main`'s head SHA (one call). Equal to the cursor: done. Otherwise one `GET /compare/{cursor}...{head}` lists the commits with their parents; follow first parents from the head back to the cursor. If the cursor is not on the first-parent chain (`main` was rewritten) or the gap is over 250 commits (the compare limit), the run fails with a note and the mirror stays. On the first run, pin the head and list commits with `GET /repos/{repo}/commits?sha={head}&per_page=100`, following pagination. Index the returned SHAs and parent lists, trace `parents[0]` from the pinned head to the parentless root and reverse that chain. There is no compare call without a base. The root is compared with an empty tree and expects a null cursor. The same 250-commit gap limit applies. Process at most 25 commits a run, oldest first. For each, compare the `projects/` tree with its parent's (Git trees API); a commit whose `projects/` tree did not change only advances the cursor.

**Apply, one D1 batch per commit.** Validate the whole commit first (D-4, D-2, D-6). Then send one `db.batch()` (one transaction) holding, in order:
1. page lists (new `units` rows and permission updates) and project field changes;
2. each project state change: the E11 insert and the mirror upsert;
3. each refusal: the E11 `refused` insert;
4. the `registry_files` rows of the accepted files (path, blob, commit);
5. the cursor, set to `C`.

So a merge that opens a project and holds some of its pages never shows the project open before the holds. Every statement carries the predicate "the cursor still equals the commit this run read as `C`'s parent" (`WHERE (SELECT commit FROM registry_cursor) IS ?`), so if an overlapping run got there first the whole batch changes nothing and the run stops. Events are inserted only if absent (`INSERT … SELECT … WHERE NOT EXISTS (SELECT 1 FROM events WHERE kind = 'registry' AND idem_key = ?)`), keyed `<C>:<id>` for a state change (the commit SHA plus the project id) and `<C>:<path>:refused` for a refusal, which keeps row 03's insert trigger quiet. A crash before the batch commits leaves nothing applied; a crash after it leaves the cursor at `C`. This batch does not go through row 03's `write`, because `write` returns early when its event exists and would then skip the mirror rows a rebuilt mirror needs (see Migration Plan); it uses the same `(kind, idem_key)` contract.

E11 fields: `kind = 'registry'`, `action` = the new state, `collection` = the project id, `ref` = `C`, `detail = { from, to, reason, merged_at }`, where `reason` is the pull request's title.

**Run record.** `runJob` writes R8 `job_runs` row `registry`; `items_changed` counts the files applied. A file refusal counts as a successful run. A transport or HTTP error during an approval lookup, an unreadable commit walk or tree, or a D1 error fails the run. The cursor stays at the last commit fully written and the next minute retries. After R8 records the failure, the minute handler catches the registry rejection and logs its error message with `console.error`. The totals job can finish independently.

**Open check.** `projectOpen(db, id)` returns `true` only when the mirror row exists and its `state` is `open`. Row 07 calls it before offering work.

API cost [estimated: one head read a run, plus one token mint per run; measured in task 8.1]: 120 calls an hour when nothing changes, about 6 more per changed commit, against the installation's limit of 5,000 an hour.

**Pull request size.** Each changed page list costs two database reads and one or two GitHub reads in the run, and D1 allows 1,000 queries per run: an index pull request of about 450 page lists or more would fail every minute and stop the registry. Keep each index pull request under 200 page lists. The reads are batched in code only when a real import needs more.

### D-6. Page lists and the unit inventory

```yaml
# projects/br-an/ARX.0.0.197.yaml
file: ARX.0.0.197              # equals the file name
holder_url: http://imagem.sian.an.gov.br/acervo/derivadas/br_dfanbsb_arx/0/0/0197/br_dfanbsb_arx_0_0_0197_d0001de0001.pdf
file_sha256: <64 hex>          # required when any page's scan is shown; null when the file was never downloaded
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

The validator refuses: a field not in this list; a `holder_url` that does not start with `http://` or `https://`; a `file` that differs from the file name; page numbers other than exactly 1 to `page_count`, each once; a missing or extra `sha256` for the page's effective `scan`; a missing `file_sha256` when a page is `shown`; a page list whose project was accepted neither previously nor in the same commit; a page that disappears from the list (page ids are permanent). A permission may change in either direction within the rights finding of D-8. The PR check uses its base repository and the sync uses D-1 to enforce production `br-an` holder links, including page exceptions, while the verdict is FIX.

The holder link a reader follows is the file's `holder_url`; a page-level address is row 16's to show and, for a holder that needs one, row 29's to add.

A page list's file name never changes. A renamed list would add a second copy of the dossier, and the old list could not be removed until row 27.

Migration `<next>_registry.sql`:

- `projects`: `id` (primary key), `kind`, `state` (`CHECK` in the four states), `data` (the validated file as JSON), `commit`, `changed_at`.
- `registry_files`: `path` (primary key), `blob` (the last accepted Git blob SHA), `commit`. Needed by D-4 rule 2.
- `registry_cursor`: one row, `commit`, `synced_at`.
- `units` gains `file` (`br-an/ARX.0.0.197`), `holder_page` (integer), `scan_sha256`, `scan_use` (`shown`, `holder_link`, `none`) and `text_use` (`publish`, `held`), with `CHECK`s. The defaults `scan_use = 'none'` and `text_use = 'publish'` cover existing rows and future inserts that omit these columns. Row 03's fixtures omit them and expect the pages to count. Registry imports always write both effective permissions.

Each page becomes one `units` row: `id` = `<project>/<file>/p<page>` with the page number zero-padded to at least three digits (`p005`, `p1000`), so an id never changes when a file grows; `collection` = project id, `file`, `holder_page`, `scan_sha256`, `scan_use`, `text_use`, `state = 'not_started'`, `opened_at` and `changed_at` = the run's time. The id is derived, never typed, so the only typo the list can hold is in `page`, which the range check catches. A permission change updates `scan_use`, `text_use`, `scan_sha256` and `changed_at` and nothing else: the document, the reading slots and the work state stay.

`document` is `NOT NULL` in row 03's table, and pages are cut into documents only by row 08. Until then the sync sets `document = <file>/d001` using the project-prefixed R3 `file` (for example, `br-an/ARX.0.0.197/d001`): the whole holder file as one document, which is the Arquivo Nacional's own unit (`prato.md` §2). Row 08 redraws and retires ids as `sources.md` R3 already allows. Open Question 2.

**Held pages.** A page with `text_use = 'held'` keeps its row (so a page held after work has started keeps its history) and is left out of the counts. In `src/desk/totals.ts` the unit counts read `FROM units WHERE text_use <> 'held'`, and `lines_waiting` counts only open lines whose unit is not held. `documents_finished` is left alone: a document finished and published before a hold is a removal, which belongs to publication (row 13). Rows 07 and the search change must leave out `text_use = 'held'` when they offer or index pages; this spec states the rule, they implement it.

### D-7. The loading script

`node scripts/load-scans.ts --env staging --project br-an --file ARX.0.0.197 --url <holder PDF> --index <local checkout of index-staging>`

1. `--env` is required. `production` exits non-zero with "No production scan token exists before the launch rehearsal." before reading any credential or sending any request. Any value but `staging` exits too.
2. `--index` must be a clean checkout of `stillaloneorg/index-staging` whose `HEAD` equals its freshly fetched `origin/main`; the page list path is derived from it (`projects/<project>/<file>.yaml`), never given by hand. Test a changed holder file by serving an altered local fixture PDF against the unchanged list in a clean fixture checkout at its fetched `origin/main`; the checkout and recorded hash stay intact.
3. Read the R2 token inside the process: `execFileSync("cred", ["get", "stillalone/cloudflare-r2/staging/site"])`, held in memory only, never printed. Decision P26 stores one token string. Use only the object-access method verified by the five-minute check in task 2.3. Record that choice before writing the loader; it has one way to read and write R2 objects. **Verified 2026-12-01 (task 2.3): signed S3 access.** The Cloudflare object API (`/accounts/{account}/r2/buckets/{bucket}/objects/{key}`) answers 403 to this token. The S3 endpoint `https://<account id>.r2.cloudflarestorage.com/<bucket>/<key>` accepts AWS Signature V4 (region `auto`, service `s3`) with the access key id = the token's id, read from `GET /accounts/<account id>/tokens/verify`, and the secret = the SHA-256 hex of the token value. Put, get and delete of a test object succeeded; the object was removed. The loader signs with `aws4fetch` (dev dependency). The account id is not a secret and is a constant in the script.
4. Download the PDF (one request; any further holder request waits one second), compute its SHA-256. If the page list exists and its `file_sha256` differs, stop and report both hashes: the holder's file has changed. Upload nothing.
5. `pdfimages -list` must show exactly one image per page, `page_count` pages, each image covering its page, each JPEG (`jpeg`), Flate-encoded (`image`) or CCITT fax (`ccitt`); any other encoding (JBIG2, JPX) or count stops the run. `pdfimages -j -png` then writes JPEG streams byte for byte and Flate and CCITT images as lossless PNG (pixel-identical, not re-compressed lossily). Take each image's SHA-256. **Changed at build, 2026-12-01, for Fred to confirm:** ARX 0197 has 13 CCITT pages (1-bit, 6-12, 14-17, 19) and 7 JPEG pages; the approved rule would stop the loader on it. CCITT is lossless, so its PNG is pixel-identical; JBIG2 and JPX can be lossy and still stop. The allowed set is one constant in `scripts/load-scans.ts`.
   Correction, 2026-12-01: the file has 12 CCITT pages (6–12, 14–17 and 19) and 8 JPEG pages (1–5, 13, 18 and 20).
6. Resolve each page's effective permissions (the list's defaults and exceptions, or `scan: shown`, `text: publish` for a new list). Only pages whose effective `scan` is `shown` are fingerprinted in the list and uploaded; a file with no `shown` page uploads nothing.
7. For each page to upload, read the object `scans/<page id>` in the environment's bucket. Absent: put it with its `sha256` in the object's metadata and its `Content-Type`. Present with the same `sha256`: skip. Present with another `sha256`: stop before writing anything more; the object is never overwritten.
8. Write or update the page list, keeping any exception already in it. Print a summary: pages, bytes, uploaded, skipped, seconds.

For each new dossier, before opening the pull request, the operator renders its pages with `pdftoppm` and compares them with the extracted images. The loader serves the image embedded in the PDF and cannot see a stamp or redaction box drawn over it, so a served scan could differ from the page the holder shows.

The operator opens the pull request to `index-staging` with the page list; Fred merges it; the sync loads R3. The script signs nothing with the GitHub App and never touches `index`.

Rejected: a Worker that fetches holder files (row 29's tool); keeping the holder's PDF in R2 as well (the page images are the scans; the verification expects one object per page).

### D-8. The staging test dossier and the rights findings

Before loading, the operator confirms and records on the task line: (1) all 20 pages are typed official text with stamps; (2) a search for an existing public transcription by dossier number and title (web, UFOpedia and `operacaoprato.com`), with sources and result recorded; (3) no press or magazine pages. If a public transcription is found or either page check fails, stop and ask Fred. Also list the pages whose text the holder's PDF already exposes (`pdftotext` on each page; `prato.md` §4 measured pages 1 and 12); they are listed for Fred and do not stop the slice. The Brazil fact sheet flags private witnesses' names in the Operação Prato material. ARX 0197 (cover letter and subject index): not checked: to verify when the scans are loaded. Inspect all 20 pages by eye and record presence or absence and the pages checked in `docs/decisions.md`, without copying names. After extraction, compare three extracted images by eye with `pdftoppm` renderings of the same holder pages (first, middle, last): any stamp, annotation or mark visible on the rendering and missing from the image stops the run for Fred.

Recorded in the repositories, by name "the staging test dossier" only:
- `site` `docs/decisions.md`: the dossier chosen for the staging slice, the three checks and their results, and the three rights findings, each with its grounds and marked "finding for Fred and his lawyer, not permission":
  - **Scans shown publicly: FIX.** Lei 9.610 art. 8 IV puts official acts outside copyright and the holder serves the files openly, but whether the Arquivo Nacional accepts a public mirror is unasked (`prato.md` §5, settled FIX). While the collection's scan verdict is FIX, a production `br-an` list must use `scan: holder_link` for the file and every page. The holder serves the scans. Only the staging slice may use `shown`, with access limited to its own signed-in accounts when the reading page serves them.
  - **Portuguese text published: yes, for the official acts.** Same article; decisions 82 and 141 (published as released, the holder's redactions kept, a removal contact).
  - **English translation published: yes.** A translation of an unprotected official act; same conditions.
  - The unanswered question to the Arquivo Nacional is recorded as a risk.
- `index-staging` `projects/br-an.yaml`: the draft project file, with the three checks as YAML comments.

The bucket's privacy is checked, not assumed: task 7.5 confirms that `stillalone-scans-staging` has no public `r2.dev` address and no custom domain. Serving a scan to the slice's signed-in accounts is the job of the reading page (rows 09 and 16), behind sign-in and behind Cloudflare Access on staging (P27); nothing here serves scans.

### D-9. Performance (decision P21)

R2 `scans/` holds the original extracted page images. The change that serves pages makes sized copies and serves only those copies. This change serves no scans.

This change adds no page, no route, no style and no browser script (0 bytes of page JavaScript). The Worker bundle gains the `yaml` parser and the registry module, used only by the scheduled job; the size before and after is measured at build (`wrangler deploy --dry-run --outdir`) and stated in the pull request. `projectOpen` is one primary-key lookup. The sync runs off the request path. The held-page predicate makes the totals job read `text_use`, which row 03's `units_state` index does not cover: task 8.1 compares rows read and elapsed time of the totals job on the same load before and after, and adds an index on `units(state, text_use)` only if the numbers call for it.

### D-10. Measurement (task 8.1)

Record in `docs/scans-and-sync-cost.md`, each figure marked [measured] or [estimated: source]: PDF megabytes per page and R2 megabytes per page of the dossier (the sheet expects 0.55 for the fund and measured 0.16 of PDF for 0197), the dossier's total bytes in R2, the loading time, merge-to-mirror time on staging, the sync's GitHub API calls per hour (idle over one hour, and per changed commit), and the totals job before and after the held predicate.

## Risks / Trade-offs

- [The Arquivo Nacional has not been asked about mirroring] → D-8 ties the FIX finding to production holder links and signed-in staging access.
- [Fred's account is the gate, not Fred] → agents on his machine use `gh` as `fredestante`; GitHub reports the same authenticated merger. The reviewer rates the risk low on staging (reversible, visible in E11) and moderate for production. Both instruction files in each index repository reserve merges to Fred (task 6.2); the production credential is Fred's decision (Open Question 3).
- [Any collaborator can push a project file directly to `index/main` while private] → the push is refused but leaves a divergent base. It can block Fred's next merge for that file, including a pause, until the D-4 restore. Branch protection requiring pull requests, with no direct-push bypass, removes this risk once the repository is public.
- [The validator copy in `index` drifts] → the sync revalidates everything it applies (D-3).
- [One App key in both environments] → the repository is fixed in code per environment and each token is narrowed to it at mint time.
- [No GitHub response, a failed history read or a sync gap over 250 commits] → the run fails, R8 records it, the mirror keeps the last good state; a gap over 250 needs a hand reset of the cursor, recorded in the README.
- [`main` of an `index` copy is rewritten] → the cursor is not found, the job fails every minute until Fred resets the cursor by hand (one `wrangler d1 execute`); recorded in the README.
- [Overlapping minute runs] → each batch is conditioned on the cursor; the later run changes nothing.
- [`holder_page` as an integer] → fits the Arquivo Nacional and the fixtures; a holder with folio references such as `12r` needs a later change.
- [A finished document with a page held later still counts in `documents_finished`] → a removal after publication is row 13's.

## Migration Plan

Apply `<next>_registry.sql` on staging with `wrangler d1 migrations apply DB --env staging --remote` after row 03's migration. Fred sets `GITHUB_APP_KEY` for staging. Deploy staging.

Rollback, in this order: (1) remove the row 05 registry call from the minute case in `src/index.tsx`, deploy and let any in-flight run finish; (2) delete the dossier's objects under `scans/br-an/ARX.0.0.197/` in the staging bucket; (3) on staging delete `units WHERE file = 'br-an/ARX.0.0.197'` (only if no reading event names them; the slice's work history is row 03's to discard) and the rows of `projects`, `registry_files` and `registry_cursor`; E11 events are append-only and stay; (4) revert the pull requests to `index-staging` (Fred merges the reverts; the job is off, so the refusal rules do not apply to them). If only steps 1 to 3 were done and the job is deployed again, it rebuilds the mirror from the root commit: events already present are skipped by key and the mirror rows are written again. Not the full reset of row 03. Production holds nothing.

## Open Questions

1. **"Finished".** `sources.md` R2 lists open, paused, finished and catalogued; Fred approved draft, approved, open and paused (walkthrough Q8, decision 190). Should the project file (a) store only the four approved states, with "finished" computed by later changes from documents, or (b) add a fifth stored state `finished`? **Fred chose (a) on 2026-12-01 (decision P36):** “finished” is not stored.
2. **Pages before cutting.** Row 03's `units.document` is `NOT NULL`, and documents exist only after row 08 cuts a file. Should the sync (a) set `document = <file>/d001` for every page of a file until row 08 redraws, or (b) rebuild `units` to allow `NULL`? **Fred chose (a) on 2026-12-01 (decision P36):** `<file>` includes the project prefix, e.g. `br-an/ARX.0.0.197/d001`. One document per holder file is the Arquivo Nacional's own unit.
3. **Production merge credential.** Before launch, should the credential Fred's agents use lose write access to `index`? Fred decides at the launch rehearsal, row 34 (decision P36).
