## Context

Blue Book is a launch collection (P201 "308.3"). This change is scoped from three measurements, not from a drawing (no page is drawn for it):

- `measure-bluebook` (100 pages sampled from the holder on 2026-12-04): formats, pixel sizes, bytes after conversion, legibility by eye, options A to E.
- `test-bluebook-reading` (40 pages, Claude and GPT, 260 readings): the reading copy (R, WebP 90 at a 2,576 px long edge) and the full-size copy (F, WebP 90 at native size) differ from the original (N) by 31 and 32 characters per 1,000 with image descriptions collapsed, against 34 for N read twice; no interval separates them. A person's zoom was not tested.
- This proposal's own run (30 pages fetched from the holder on 2026-12-04, one at a time with a one-second pause, six each from rolls 1 and 29 (JPEG), 50 and 71 (JPEG 2000) and 92 (series 23857152)): the time, memory and bytes of the copies run below.

| Fact | Where |
| --- | --- |
| 128,733 pages in 10,716 catalogue records: series 597821 116,536 pages in 10,622 records, 595175 3,213 in 55, 23857152 8,984 in 39. A record holds 1 to 1,019 pages, median 6. 62,937 pages are JPEG 2000, 65,796 JPEG. | `pages.jsonl` of the fetch tool [measured, 2026-12-04] |
| 422.1 GB as served: JPEG 2000 77.93 GB, JPEG about 344 GB; 7,866 JPEG pages are over 7.5 MB raw (the Claude API's 10 MB base64 limit). | `measure-bluebook` [measured: zip directories] |
| The originals land in R2 bucket `stillalone-bluebook-originals` under `<series>/<record>/<objectId>-<holder file name>`, each PUT signed with its SHA-256; the fetch keeps `~/bluebook-fetch/manifest.jsonl` (key, sha256, size, url, fetched_at) and lists holder 404s in `missing.jsonl`. 11,749 pages were in at 17:09 on 2026-12-04, about 4,200 an hour. | fetch tool and its log [measured] |
| A shown page's original is stored at `scans/<file>/pNNN` with `customMetadata.sha256`; the list's per-page `sha256` becomes `units.scan_sha256`; `/desk/scan` and `/review/scan` serve that object after checking its metadata against the unit. | `scripts/load-scans.ts`, `src/registry/sync.ts`, `src/desk/leases.ts` `scan`, `src/desk/routes.ts`, `src/desk/settle.ts` `scanObject` |
| Row 16 (proposal merged into its base, build in progress, not on `main`) adds a page copy 1,000 px wide and a small copy 240 px wide, JPEG quality 80, at `scans/<page>.page` and `scans/<page>.small`, with `page_sha256` and `small_sha256` in the list and two `units` columns; Review's frame, zoom link and whole-page preview use the page copy; archive pages never send the original. Its loader borrows `sharp` from `wrangler`'s dependencies. | row 16 `design.md` D-8; its build at `f4b216a` |
| A page list holds `file`, `holder_url`, `file_sha256`, `page_count`, defaults and every page 1 to `page_count`; a shown page needs its `sha256` and the list's `file_sha256`. The index runs the same validator as a copy (`scripts/check.ts`) in its "Check project registry" workflow on every pull request. The index's rule today: "Agents never merge here; only Fred merges a project file." | `src/registry/validate.ts`; `stillaloneorg/index` [measured, 2026-12-04] |
| A dry run or `--apply` takes at most 199 inventory rows (row 29's mirror rule; its one-statement write was not built). Production shown pages are refused in code until the launch rehearsal; production has no database yet. | row 29 `design.md` Build notes and D-6; `wrangler.jsonc` |
| The archive's `file.yaml` names the page list's repository, path, commit and blob, and per page its address and `scan_sha256`. | `src/desk/publication.ts` |
| Review zooms by doubling the frame image's width in CSS; the "Zoom" link opens the same image URL. | `public/assets/review/v2/review.js`, `src/desk/review.tsx` `ScanFrame` |

## Goals / Non-Goals

Goals:
- Every Blue Book page stored twice as Fred decided (R for agents, F for people), plus row 16's display copies, before its originals are deleted.
- Every stored copy checked against its original, and every original's SHA-256 and holder address on the record in Git, before Fred deletes anything.
- Nothing about a page's images defined twice: one rule for every collection.
- No list merges by Fred (P184, P197).

Non-goals:
- Series 45484701, the colour scans of the paper files (P206: a separate decision).
- A full-size zoom on row 16's archive pages (they keep the page copy; a later small change if asked).
- Agents settling Review lines (P184's later change), contests or anything else that scores.
- Copies for other collections; keeping the originals (P214: if wanted later, they are simply not deleted, and the cost returns to Fred first).

## Decisions

### D-1. One rule for a page's images

Every shown page has one **original slot** and up to three **derived copies**, each an object with its own SHA-256 in its metadata and in the page list:

| Slot | Object | List field → `units` column | Who gets it | Blue Book | Other collections |
| --- | --- | --- | --- | --- | --- |
| original | `scans/<page>` (today's `scans/<file>/pNNN`) | `sha256` → `scan_sha256` | Review's zoom; `/desk/scan` when there is no `read`; the archive's `file.yaml` | **F**: WebP 90, native size | the holder's own image, as today |
| read | `scans/<page>.read` | `read_sha256` → `scan_read_sha256` (new) | `/desk/scan` | **R**: WebP 90, long edge 2,576 px (never enlarged) | none |
| page | `scans/<page>.page` | `page_sha256` → `scan_page_sha256` (row 16) | Review's frame and preview, archive pages | JPEG 80, 1,000 px wide (row 16) | the same |
| small | `scans/<page>.small` | `small_sha256` → `scan_small_sha256` (row 16) | strips and cards | JPEG 80, 240 px wide (row 16) | the same |

- **F stands in for the original**, which is deleted (P214). It is the best copy Still Alone keeps (P203), so it takes the slot every route, check and archive record already reads. R is a derived copy for agents, as row 16's are for people.
- **Neither stands in for row 16's display copies.** R is about 0.43 to 0.75 MB a page [measured: 30 pages], against about 0.17 MB for row 16's page copy [measured: same pages, 168 KB mean]; serving R in Review's frame would bring back the miss that P204 excepts. Row 16's copies are derived at load time, in the same pass, from the same decoded pixels as F and R.
- `read` exists only where an original is too large or in a format agents cannot take. Today that is Blue Book only; no rule here makes one for other collections.

Rejected: R in the original slot and F as a fourth copy (the archive's `file.yaml` and every scan check would then fingerprint the smaller copy, and Review would need a new size for zoom); a second scheme of keys or a bucket for Blue Book.

### D-2. The page list of a Blue Book record

- **One list per catalogue record** (10,716 lists). `file` is the record's National Archives identifier (`28921348`), so the file id is `us-bluebook/28921348`; `holder_url` is the record's catalogue address, `https://catalog.archives.gov/id/28921348`. The project id is `us-bluebook` (publication needs a hyphen after the first character; `br-an` is the pattern). Fred sees the id in the draft project file he merges.
- **Positions follow the catalogue's order** of the record's digital objects, as `pages.jsonl` lists them. Positions are permanent; the dry run prints each list's first and last holder file names.
- **Every page carries its holder record** (P206): `holder_url`, the per-page catalogue address the page was fetched from (for example `https://catalog.archives.gov/medialive/48/9213/28921348/content/TB0106/T1206-ProjectBlueBook/T1206_0001/images/0006.jpg`), and `holder_sha256`, the SHA-256 of the holder's file from the fetch record. With the originals gone, these two fields are how anyone can fetch a page again and prove our copies came from it.
- **`file_sha256`** of a record is the SHA-256 of the text made of each page's `holder_sha256` followed by a newline, in page order. It is reproducible from the list itself, satisfies today's rule (a shown page needs one) and changes if any holder file changes.
- **A shown page** also carries `read_sha256` and row 16's `page_sha256` and `small_sha256`.
- **Validators.** Both copies (`src/registry/validate.ts`, the index's `scripts/check.ts`) accept per page: `read_sha256` (64 lowercase hex, shown pages only); `holder_url` (credential-free `https://`) and `holder_sha256` (64 lowercase hex), each only with the other, on any page. Unknown fields stay refused.
- **Mirror.** `applyCommit` writes `read_sha256` to `units.scan_read_sha256` for a shown page (else NULL) and adds the column to its `IS NOT` update rule. The holder fields are not copied to D1: nothing reads them there, and the archive's `file.yaml` already names the list's commit and blob, so they are on the published record (invariant 1).
- **Migration.** One: `ALTER TABLE units ADD COLUMN scan_read_sha256 TEXT`, the next free number at build time.

Size: about 520 bytes of list per page [estimated: five 64-character digests and a 130-character address], about 67 MB of YAML in the index for Blue Book; the largest list (1,019 pages) about 530 KB.

### D-3. The copies run

`npm run load-scans -- --copies --env <staging|production> --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> [--only <record>…] [--limit N] [--workers 1|2]`

**Per page**, in `pages.jsonl` order, skipping pages already in the copies record:

1. GET the original from `stillalone-bluebook-originals` by its key; its SHA-256 must equal the fetch manifest's, else the page stops with "The original differs from the fetch record." and nothing of it is written.
2. Decode. JPEG with `sharp`; JPEG 2000 with OpenJPEG's `opj_decompress` to a temporary TIFF (D-5).
3. Make F, R, the page copy and the small copy from the decoded pixels (`sharp`: WebP quality 90; R resized to fit 2,576 × 2,576 without enlarging; row 16's two copies as row 16 makes them).
4. **Check each before any upload:** decode it again; F's width and height equal the original's; R's long edge equals the smaller of 2,576 and the original's long edge, with the same aspect within 1%; the page and small copies are 1,000 and 240 px wide; F's grey pixels differ from the original's by at most 3 of 255 on average [design value; measured 0.88 to 1.19 on 30 pages]. A failed check stops that page with its name and check, and nothing of it is uploaded.
5. For each copy, HEAD its key in the environment's scan bucket: absent, PUT it with `If-None-Match: *`, its content type, and metadata `sha256` (its own) and `holder_sha256` (the original's); present with the same `holder_sha256`, adopt its `sha256` (a copy made by an earlier, interrupted run); present with another, stop with "The saved scan differs. Nothing was replaced." A PUT's returned ETag is compared with the MD5 of the bytes sent (as the fetch tool does).
6. Only when all four are stored and confirmed, append one line to the copies record, `~/bluebook-copies/<env>/copies.jsonl` (the page's key, position, `holder_sha256`, the four digests, pixel sizes and bytes), and flush it to disk.

**Safe to stop, resumable.** Ctrl-C or `pkill` at any moment leaves at most pages with some copies stored and no record line; the same command adopts them by step 5. The run never sends a DELETE, never writes to the originals bucket and never replaces an object. At the end and every 1,000 pages it prints pages done, GB stored by copy, the projected total and the monthly cost at $0.015 per GB-month, and the pages refused.

**Measured on this Mac** (Apple M1, 8 cores, 16 GB; 30 pages from the holder; machine load 14 to 28 from other sessions) [measured]:

| | One page, mean | CPU | Peak memory |
| --- | --- | --- | --- |
| Normal priority, 4 image threads | 3.32 s (JPEG 2.95, JPEG 2000 3.56) | about one core (92 s of CPU in 100 s) | 0.85 GB |
| Background priority (`taskpolicy -b`), 2 threads | 14.6 s | efficiency cores only | 0.58 GB |

Of the 3.32 s: making F about 1.5 s, R 0.7, the two display copies 0.3, the decode checks 0.3, F's pixel check 0.33, JPEG 2000 decoding 0.4. Not measured: reading the original from R2 and uploading the copies (about 3.3 MB down and 2.4 MB up a page, about 0.2 s at the 28 MB/s measured to Cloudflare by the fetch job [estimated], overlapping the work of the other page).

**Where it runs:** on Fred's Mac, started by him with one command (as the fetch was), because it reads two of his keys from the Keychain and runs for days. **Two pages at a time, normal priority: about 2.5 days** [estimated: 128,733 × 3.32 s ÷ 2], about two cores and under 2 GB, beside the other helpers; one at a time doubles it. Background priority is not used: 4.4 times slower [measured]. Disk: one temporary TIFF per page being decoded (under 100 MB); the 60 GB free is not touched otherwise. It is a long background process like the fetch, not one of the machine's short heavy steps: it does not take the shared lock (it would hold it for days); when the machine must be freed it is stopped with `pkill -f "load-scans.ts --copies"` and resumed later with the same command.

**First 2,000 pages, then the rest.** The runbook starts with `--limit 2000`; the printed projection is checked against Fred's approved ceiling (Question 1) before the run continues. A projection above it stops the run and goes to him with the number (P155).

### D-4. What must hold before the originals are deleted

`npm run load-scans -- --originals-check --env production --project us-bluebook --index <checkout of index at main> --pages <pages.jsonl> --originals <fetch manifest> [--missing <missing.jsonl>]` reads Git and the bucket only (no database, which production does not have yet) and writes nothing. It passes, exit 0, only when:

1. Every page of `pages.jsonl` is in a page list on the index's fetched `main`, at its position, with `holder_url` equal to its catalogue address and `holder_sha256` equal to the fetch manifest's, except pages listed in `missing.jsonl`, which are printed apart (they have no original to delete).
2. Every shown page's four objects answer a HEAD with the list's digest in their metadata and the page's `holder_sha256`.
3. The number of pages in the bucket's originals equals the fetch manifest's lines (one LIST walk).

The pixel and decode checks were made by the copies run before each upload (D-3 step 4), while the original was in memory; this check proves that what was checked is what is stored and recorded. About 515,000 HEADs [estimated: 4 × 128,733], inside the free 10 million Class B a month.

**Then Fred's command** (never automatic; from his Terminal, outside the repository):

```bash
npx --yes wrangler@4.169.1 r2 bucket lifecycle add stillalone-bluebook-originals delete-all --expire-days 1 --force
```

Two days later, when the bucket is empty:

```bash
npx --yes wrangler@4.169.1 r2 bucket delete stillalone-bluebook-originals
```

Then he deletes the `bluebook-originals-fetch` token in the dashboard (R2 Object Storage → Overview → API Tokens → Manage). The fetch and copies records stay on his Mac; the lists in Git are the record.

### D-5. Decoder, sizes and odd pages

- **JPEG 2000: OpenJPEG** (`opj_decompress`, version 2.5.4 from Homebrew, BSD 2-Clause licence), called as an external command like Poppler. On 5 pages of rolls 50, 71 and 92 it gave pixels identical to macOS `sips` (largest difference 0) in 0.19 to 0.42 s a page [measured]; `measure-bluebook`'s 17.8 to 24.9 s for one roll-92 page was not reproduced here. `sharp`'s own build has no JPEG 2000 support [measured: `sharp.format.jp2k` undefined in 0.35.5]. OpenJPEG runs on Linux as well, so no step is tied to the Mac.
- **The 7,866 JPEG pages over 10 MB** need nothing special: their R is under 1.7 MB and F under 3.4 MB [measured: largest of 100 pages in `measure-bluebook`]; agents get R. A decoded page is under 30 MB of pixels.
- **The 26 catalogue frames not in the zips** are ordinary pages: the fetch follows the catalogue, not the zips, so they are in `pages.jsonl` at their catalogue positions and are converted like the others.
- **A page the holder answered 404 for** (`missing.jsonl`; the count is known only when the fetch ends) keeps its position with `scan: holder_link`, readable through the record's catalogue address and its page number, as row 29's link-only pages are; the dry run lists each one. A later refetch can turn it into a shown page with a forward list change.
- **Scope:** series 597821, 595175 and 23857152 as `pages.jsonl` lists them (P206); nothing of series 45484701.

### D-6. Lists, batches and the index

- **Lists from the two records.** `npm run load-scans -- --env <env> --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> --copies-record <copies.jsonl> --batch <N> --index <checkout> [--apply]` writes the lists of the N-th 199 records in `pages.jsonl`'s order (54 batches). The dry run prints them as row 29's dry run does. `--apply` uploads nothing: it HEADs each page's four objects, checks their digests against the copies record, and writes the lists. A record with a page in neither the copies record nor `missing.jsonl` is refused by name.
- **Pull requests.** The operator commits each batch signed off, pushes a branch and opens one pull request: 54 in all [10,716 ÷ 199, rounded up].
- **They merge themselves** (Question 2, suggested (a)). `node scripts/merge-lists.ts --env <env> --pr <n>` merges a pull request only when all hold, else it names the first that fails and merges nothing:
  1. its base is `main` of the environment's index repository;
  2. every changed path is an added `projects/<id>/<file>.yaml` (no modified, removed or renamed path, nothing else), at most 199;
  3. `projects/<id>.yaml` on `main` is in state `draft` or `approved`;
  4. the latest "Check project registry" run on the pull request's head commit concluded `success`;
  5. the merge is a merge commit with that head pinned (`gh pr merge <n> --merge --match-head-commit <sha>`), so a moved head is never merged.
  It runs under the operator's GitHub sign-in, one pull request at a time; the next batch starts after `main` moved, and on staging after `--ready` shows the cursor equal with no refusal. There is no switch: the operator stops by not running it. Production has no database yet, so its mirror is not checked there; the staging slice (D-10) proves a full Blue Book batch through the site's validator and mirror first.
- **What stays Fred's:** the project file and its states (draft, approved, open), every change to an existing list, and any pull request the guards refuse. The index's instruction files gain one sentence: "List-only pull requests that add new page lists to a draft or approved collection are merged by `merge-lists` after the check passes; project files and changes to existing lists stay Fred's."
- **His time:** 3 merges, about 10 minutes [estimated], instead of 57 merges, about 2.7 hours more for the 54 lists at about 3 minutes each [estimated: open, see the check, merge, wait for the status].
- Rejected: an index workflow that merges on GitHub (a second validator copy acting on GitHub's side, more Actions minutes, a token with write access in the index); raising the 199 cap (row 29's measured rule).

### D-7. Agents read R; people zoom on F

- **Desk.** `scan` in `src/desk/leases.ts` selects `scans/<page>.read` with `scan_read_sha256` when the unit has one, else today's object and `scan_sha256`. The route's metadata check and content type are unchanged; a missing or mismatched read copy answers `scan_missing`, as a missing original does today. Cutting and reading both go through it, so cutting looks at R too.
- **Review.** The frame keeps row 16's page copy. The zoom link points to the original slot (`/review/scan?page=…&v=<scan_sha256>`, today's URL), and the frame image carries the same URL in `data-full`; the script loads it into the frame image on the first zoom. This applies to every collection: zoom always shows the most pixels kept. The whole-page preview keeps the page copy. The script moves to the next free versioned path under `public/assets/review/` (golden rule on assets).
- **Archive pages** (row 16) keep the page and small copies; their zoom is unchanged (non-goal).

### D-8. The production key

Blue Book's copies must exist in `stillalone-scans-production` before the originals can go, which is before the launch rehearsal. Under Question 3 (a), Fred creates that bucket if it does not exist and a key with Object Read & Write on it only, stored as `stillalone/cloudflare-r2/prod/site` (`cred` accepts `prod`, not `production`). The loader then accepts production shown pages, reading that key in process as it reads the staging one; before it reads it, a HEAD of `stillalone-scans-staging` with the production key must be refused (403), or the run stops with "The production key reaches another bucket." This lifts row 29's D-6 refusal for every collection: other collections still go through row 29's dry run and price check before any production upload.

### D-9. Cutting and reading load

| Work | Figure | Basis |
| --- | --- | --- |
| Cutting | about 79.5 hours of project agents' time; one agent cuts the largest record (1,019 pages) in about 38 minutes, under the two-hour lease | 27 pages a minute [measured: a 20-page staging cut, `docs/document-cutting-cost.md`]; 128,733 ÷ 27 [estimated] |
| Cutting image tokens | at most about 0.62 billion for one look at every page | at most 4,784 image tokens a page for Claude at 2,576 px [read: Claude's vision documentation, in `measure-bluebook`] [estimated] |
| Reading | 257,466 readings, about 1,100 agent-hours | two reads a page; 15.6 s median per Claude reading [measured: reading test] [estimated] |
| Pages the desk can offer | about 45 new pages per person-hour of Review; Blue Book alone about 2,700 to 3,050 person-hours | first reads stop above 174 open lines on pages not held; 7.6 to 8.5 open lines a page [estimated: `docs/reading-pipeline-cost.md`]; 10 s a line [estimated: `docs/settle-queue-cost.md`] |

Agents read R; Review shows row 16's page copy and F at zoom. The pace is set by Review, not by agents, until agents settle lines first (P184's later change). Nothing here changes the throttle.

### D-10. Staging slice

On staging, from the same originals bucket: the copies run on about 200 pages (one JPEG record of roll 1, one of roll 29, one JPEG 2000 record each of rolls 50 and 71, one record of series 23857152), lists, a pull request merged by `merge-lists`, the mirror, a project agent's cut, an agent's `/desk/scan` (R, `image/webp`), Review's zoom (F) and `--originals-check` with `--only` those records. Plus one invented 199-list commit of Blue Book's shape (the largest record's 1,019 pages among them, link-only, no objects) through `merge-lists` and the mirror, to measure the batch time against D1's 30 seconds. Record the bytes, seconds, requests and Lighthouse figures in `docs/collection-opening.md`. Staging stores about 0.5 GB [estimated: about 2.4 MB a page for all four copies].

### D-11. Performance (P21)

- Review's line page keeps its frame image (row 16's page copy); F loads only after a zoom, so LCP and CLS are unchanged; the script grows by about 100 bytes [estimated]. Lighthouse mobile on staging for `/review/line` with a Blue Book line, before and after, with and without scripts, recorded in the slice run. No other page, style or font changes.
- The desk's `scan` gains one column read on a primary-key row. The mirror writes one more column per page.

### D-12. Invariants

- Colours: no style changes. One source per total: no new total. Secrets: both keys are read in process with `cred get`, held in memory and never printed; nothing secret is written to the records, the lists or any log (invariants 6 and 7).
- Invariant 1: every digest and holder link is in the index's lists in Git; the archive's `file.yaml` names the list's commit and blob.
- Invariant 9: the staging slice's copies go to the staging bucket and production's to the production bucket. The originals bucket belongs to neither environment (P214); both copies runs only read it.
- Easter eggs: none in any visible text, message, field or file name; internal names follow the list.

## Cost

| Item | Size | $ a month | Basis |
| --- | --- | --- | --- |
| F, full size | 161 to 206 GB | 2.41 to 3.09 | JPEG 344 GB × 0.242 [measured ratio on 30 and 100 pages]; JPEG 2000 77.93 GB × 0.996 [measured: 30 pages] to 1.268 [measured: 100 pages]; the high end is `measure-bluebook`'s per-page method [estimated] |
| R, reading | 67 to 81 GB | 1.00 to 1.21 | JPEG × 0.067 to 0.079, JPEG 2000 × 0.560 to 0.685 [measured ratios, 100 and 30 pages] [estimated] |
| F and R together (approved $3.80 to $4.20, P248) | 228 to 287 GB | 3.42 to 4.30 | [estimated] |
| Row 16's page and small copies of Blue Book | about 23 GB | about 0.35 | 181 KB a page [measured: 30 pages] × 128,733 [estimated]; row 16's $0.20 assumed 65 KB a page |
| **All four copies** | **251 to 310 GB** | **3.76 to 4.65** | R2 Standard $0.015 per GB-month, from the R2 pricing page read by the fetch job (updated 2026-10-30); the shared free 10 GB not subtracted |
| Originals while they stay | 422.1 GB | 6.33 for each month, by the day | [measured bytes]; deletion after D-4 |
| Writes | about 515,000 PUTs | 0 inside the free 1 million Class A a month (the fetch used about 130,000 this month); at most 2.32 gross | 4 a page [estimated] |
| Reads | about 129,000 GETs of originals and up to about 1.2 million HEADs | 0 inside the free 10 million Class B | [estimated] |
| Index checks (GitHub Actions, private repository) | 54 runs | 0 inside the organisation's included minutes [estimated: about one billed minute a run, as measured for the archive verifier] | |
| D1 | 128,733 unit rows, one more column | inside the included writes and storage [estimated: `docs/d1-size-and-cost.md` projects 200,000 pages] | |

## Risks / Trade-offs

- **Zoom on faint handwriting is unverified.** F keeps every pixel, so it is at least what the holder serves, minus WebP 90's loss (mean 1 grey level [measured]); nobody has read faint pen at zoom on it. The slice run looks at roll 1's faint dotted pen page (`0581`) at zoom and records what a person sees.
- **Lossy and final.** Once the originals are deleted, F is the best copy we hold. The holder still serves every page at the address on the record; the holder's SHA-256 proves a refetch.
- **The machine.** Two days and a half of two busy cores on a shared Mac; stop and resume are safe. A crash mid-page leaves an orphan object at worst, adopted on resume.
- **The two validator copies can drift.** The index's check could accept a list the site's mirror refuses; production has no mirror yet to catch it. The staging slice runs the same lists through both; a later refusal stops the registry at that commit (row 05's existing risk) and is fixed forward.
- **Self-merged lists** carry the operator's GitHub sign-in. The guards accept only added list files of a closed collection, on a head the check passed; a bad list can only be corrected forward, as with Fred's merges.
- **Reading pace** is set by Review (D-9).

## Migration Plan

One migration adding `units.scan_read_sha256` (NULL everywhere until Blue Book's lists are mirrored); applied to staging by the integrator after review (P155 "252a"). Deploy is the ordinary staging deploy on merge; production by hand. Rollback: the desk falls back to the original slot when the column is NULL, and Review's zoom returns to the frame's image; stored copies stay.

## Departures from the brief

1. **OpenJPEG, not `sips`,** decodes JPEG 2000: identical pixels, similar time, an open licence and not tied to macOS (D-5).
2. **The conversion time was measured on 30 pages fetched from the holder**, not read from the bucket (no read key exists for this job); the bucket's own transfer time is owed to the first 2,000 pages of the run.
3. **54 list pull requests, not 54 to 108:** row 29 built the 199 cap, not the 100 one.
4. **Review's zoom changes for every collection**, not only Blue Book (D-7): one rule.

## Questions for Fred

1. **Cost ceiling for Blue Book's stored copies.** You approved about $3.80 to $4.20 a month for the two copies (P248). Measured again, they come to about $3.42 to $4.30, and row 16's page and small copies of Blue Book add about $0.35, which row 16's $0.20 approval did not foresee (it assumed 65 KB a page; Blue Book's measure 181 KB). Together about $3.76 to $4.65 a month [estimated].
   - (a) **Suggested:** approve up to $4.70 a month for all four copies. The copies run still stops after its first 2,000 pages and comes back to you if its measured projection is above that.
   - (b) Keep $4.20. If the first 2,000 pages project above it, row 16's page copy is made in WebP instead (101 KB instead of 168 KB a page [measured: 30 pages], about $0.14 a month less [estimated]) before the rest, which delays Blue Book by that change's review and build.
   - Why (a): the difference is under 50 cents a month and (b) costs days.
2. **Who merges Blue Book's 54 page-list pull requests.** They add lists to a closed collection and change no state.
   - (a) **Suggested:** they merge themselves through `merge-lists` with D-6's guards; you merge only the project file, `approved` and `open` (3 merges, about 10 minutes). The index's rule "Agents never merge here" gains one sentence for list-only pull requests.
   - (b) You merge the 54 by hand, one at a time after each check passes: about 2.7 hours more of your time [estimated: about 3 minutes each].
   - Why (a): P184 and P197; the guards keep project files, states and every change to an existing list yours.
3. **The production scans key, before the launch rehearsal.**
   - (a) **Suggested:** create it now (about 15 minutes [estimated]): the bucket `stillalone-scans-production` if it does not exist, a key with Object Read & Write on that bucket only, then `cred set stillalone/cloudflare-r2/prod/site`. The copies can be made as soon as this change is built, and the originals deleted about a week later [estimated].
   - (b) Wait for the rehearsal (row 34). The copies wait with it, and the originals cost $6.33 for each further month.
   - Why (a): it is the only way to delete the originals before launch.
