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
| original | `scans/<page>` (today's `scans/<file>/pNNN`) | `sha256` → `scan_sha256` | Review's zoom on a page that has a `read` copy; `/desk/scan` when there is no `read`; the archive's `file.yaml` | **F**: WebP 90, native size | the holder's own image, as today |
| read | `scans/<page>.read` | `read_sha256` → `scan_read_sha256` (new) | `/desk/scan`, and the digest the lease offers and the send checks | **R**: WebP 90, long edge 2,576 px (never enlarged) | none |
| page | `scans/<page>.page` | `page_sha256` → `scan_page_sha256` (row 16) | Review's frame and preview, archive pages | JPEG 80, 1,000 px wide (row 16) | the same |
| small | `scans/<page>.small` | `small_sha256` → `scan_small_sha256` (row 16) | strips and cards | JPEG 80, 240 px wide (row 16) | the same |

- **F stands in for the original**, which is deleted (P214). It is the best copy Still Alone keeps (P203), so it takes the slot every route, check and archive record already reads. R is a derived copy for agents, as row 16's are for people.
- **Neither stands in for row 16's display copies.** R is 0.26 to 1.07 MB a page (roll means 0.43 to 0.75) [measured: 30 pages], against a mean of 172 KB for row 16's page copy [measured: same pages]; serving R in Review's frame would bring back the miss that P204 excepts. Row 16's copies are derived at load time, in the same pass, from the same decoded pixels as F and R.
- `read` exists only where an original is too large or in a format agents cannot take. Today that is Blue Book only; no rule here makes one for other collections.

Rejected: R in the original slot and F as a fourth copy (the archive's `file.yaml` and every scan check would then fingerprint the smaller copy, and Review would need a new size for zoom); a second scheme of keys or a bucket for Blue Book.

### D-2. The page list of a Blue Book record

- **One list per catalogue record** (10,716 lists). `file` is the record's National Archives identifier, written as a YAML string (`file: "28921348"`; a bare number fails the validator's name check), so the file id is `us-bluebook/28921348`; `holder_url` is the record's catalogue address, `https://catalog.archives.gov/id/28921348`. The project id is `us-bluebook` (publication needs a hyphen after the first character; `br-an` is the pattern). Fred sees the id in the draft project file he merges.
- **Positions follow the catalogue's order** of the record's digital objects, as `pages.jsonl` lists them. Positions are permanent; the dry run prints each list's first and last holder file names.
- **Every page carries its holder record** (P206): `holder_url`, the per-page catalogue address the page was fetched from (for example `https://catalog.archives.gov/medialive/48/9213/28921348/content/TB0106/T1206-ProjectBlueBook/T1206_0001/images/0006.jpg`), and `holder_sha256`, the SHA-256 of the holder's file from the fetch record. With the originals gone, these two fields are how anyone can fetch a page again and prove our copies came from it. A page the holder answered 404 for has no bytes to hash: it carries `holder_url` only (D-5). The per-page `holder_url` is a record of where the holder's file was fetched, not the link agents follow, and the validator's messages and the docs name it "page holder address" to keep it apart from the list's `holder_url`.
- **`file_sha256`** of a record is the SHA-256 of the text made of one line per page in page order: the page's `holder_sha256`, or `-` for a page with none, each followed by a newline. It is reproducible from the list itself, satisfies today's rule (a shown page needs one) and changes if any holder file changes.
- **A shown page** also carries `read_sha256` and row 16's `page_sha256` and `small_sha256`.
- **Validators.** Both copies (`src/registry/validate.ts`, the index's `scripts/check.ts`, in `index-staging` and `index`) accept per page: `read_sha256` (64 lowercase hex, shown pages only); `holder_url` (credential-free `https://`) on any page; `holder_sha256` (64 lowercase hex) only with `holder_url`. Unknown fields stay refused.
- **Mirror.** `applyCommit` writes `read_sha256` to `units.scan_read_sha256` for a shown page (else NULL) and adds the column to its `IS NOT` update rule. The holder fields are not copied to D1: nothing reads them there, and the archive's `file.yaml` already names the list's commit and blob, so they are on the published record (invariant 1).
- **Migration.** One: `ALTER TABLE units ADD COLUMN scan_read_sha256 TEXT`, the next free number at build time.

Size: about 520 bytes of list per page [estimated: five 64-character digests and a 130-character address], about 67 MB of YAML in the index for Blue Book; the largest list (1,019 pages) about 530 KB.

### D-3. The copies run

`npm run load-scans -- --copies --env <staging|production> --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> --max-gb <ceiling> [--missing <missing.jsonl>] [--only <record>…]` (two pages at a time, fixed)

**Per page**, in `pages.jsonl` order, skipping pages already in the copies record and pages listed in `missing.jsonl`:

1. GET the original from `stillalone-bluebook-originals` by its key; its SHA-256 must equal the fetch manifest's, else the page stops with "The original differs from the fetch record." and nothing of it is written.
2. Decode. JPEG with `sharp`; JPEG 2000 with OpenJPEG's `opj_decompress` to a temporary TIFF (D-5).
3. Make F, R, the page copy and the small copy from the decoded pixels (`sharp`: WebP quality 90 for F and R; R resized to fit 2,576 × 2,576 without enlarging; row 16's two copies as row 16 makes them).
4. **Check each before any upload** (an original that cannot be decoded stops its page the same way): decode it again; F's width and height equal the original's; R's long edge equals the smaller of 2,576 and the original's long edge, with the same aspect within 1%; the page and small copies are 1,000 and 240 px wide; F's grey pixels differ from the original's by at most 3 of 255 on average [design value; measured 0.89 to 1.19 on 30 pages]. A failed check stops that page with its name and check, and nothing of it is uploaded. The pixel check is a whole-page grey mean, so it catches a wrong or broken page, not a small local flaw or a colour-channel error; R and the display copies are checked by size only, because they can be remade from F. Pages refused for any reason are listed at the end of the run; their count, and the choice for them (keep those originals, or list them like the holder's 404s, D-5), go to Fred before any deletion, since D-4 fails while any fetched page lacks its copies.
5. PUT each copy to the environment's scan bucket with its content type and metadata `sha256` (its own) and `holder_sha256` (the original's), signed with its SHA-256 so R2 refuses other bytes, and compare the returned ETag with the MD5 of the bytes sent (as the fetch tool does). The PUT is unconditional: nothing refers to these keys until step 6, and the lists are written only from the copies record.
6. Only when all four are confirmed, the run's one writer appends one line to the copies record, `~/bluebook-copies/<env>/copies.jsonl` (the page's key, record, position, `holder_sha256`, the four digests, pixel sizes and bytes), and flushes it to disk. Workers hand their results to that writer; they never append.

**Safe to stop, resumable.** Ctrl-C or `pkill` at any moment leaves at most pages with some objects stored and no record line. On start the run ignores an unreadable last line of the record (that page is done again) and refuses a record with two lines for one page. A page without a line is made again in full from its original and its four objects are written again; a page with a line is never touched. The copies client reads the originals bucket with GET only; the run sends no DELETE anywhere.

**The cost ceiling holds throughout.** Every 1,000 pages and at the end the run prints pages done by format, GB stored by copy, and the projected total for the whole collection (bytes per page so far, JPEG and JPEG 2000 apart, times each format's page count; a format with no page done yet uses this proposal's 30-page ratios to the holder's bytes, 0.242, 0.079 and 0.025 for JPEG, 0.996, 0.560 and 0.183 for JPEG 2000, since `pages.jsonl` order converts about 65,000 JPEG pages first), with its monthly cost at $0.015 per GB-month. When the projection passes `--max-gb` (Fred's approved ceiling, Question 1), it stops after the pages in hand and says so; the number goes to Fred before it runs again (P155).

**Measured on this Mac** (Apple M1, 8 cores, 16 GB; 30 pages from the holder; machine load 14 to 28 from other sessions) [measured]:

| | One page, mean | CPU | Peak memory |
| --- | --- | --- | --- |
| Normal priority, 4 image threads | 3.32 s, one page after another (JPEG 2.95, JPEG 2000 3.56) | about one core (97.8 s of CPU, 5.7 of it system, in 100.2 s) | 0.85 GB |
| Background priority (`taskpolicy -b`), 2 threads | 14.6 s | efficiency cores only | 0.58 GB |

Of the 3.32 s: making F about 1.5 s, R 0.7, the two display copies 0.3, the decode checks 0.3, F's pixel check 0.33, JPEG 2000 decoding 0.41 a JPEG 2000 page. The four copies came to 2.07 MB a page. Not measured: reading the original from R2, request latency and uploading the copies (about 3.3 MB down and 2.1 MB up a page; the only speed known is 28 MB/s up to a Cloudflare speed-test address, from the fetch job), nor how two workers share the cores.

**Where it runs:** on Fred's Mac, started by him with one command (as the fetch was), because it reads two of his keys from the Keychain and runs for days. **Two pages at a time, normal priority: about 2.5 days of conversion** [estimated: 128,733 × 3.32 s ÷ 2, assuming two workers scale and transfers overlap; the slice run measures both], about two cores and under 2 GB, beside the other helpers; one at a time doubles it. Background priority is not used: 4.4 times slower [measured]. Disk: one temporary TIFF per page being decoded (under 100 MB); the 60 GB free is not touched otherwise. It is a long background process like the fetch, not one of the machine's short heavy steps: it does not take the shared lock (it would hold it for days); when the machine must be freed it is stopped with `pkill -f "load-scans.ts --copies"` and resumed later with the same command.

### D-4. What must hold before the originals are deleted

`npm run load-scans -- --originals-check --env production --project us-bluebook --index <checkout of index at main> --pages <pages.jsonl> --originals <fetch manifest> [--missing <missing.jsonl>]` reads Git (the committed blobs on the index's freshly fetched `main`) and the buckets only (no database, which production does not have yet) and writes nothing. It passes, exit 0, only when:

1. **The key sets reconcile exactly.** The catalogue's pages (`pages.jsonl`) are exactly the fetched pages (the fetch manifest) plus the confirmed 404s (`missing.jsonl`), with no key in two of them and no duplicate; and the originals bucket's object keys, read with one LIST walk and leaving out only the fetch tool's own `_manifest/` backup, are exactly the fetched keys.
2. **Every fetched page is a shown page with four checked copies on the record.** It is in a page list at its position with `scan: shown`, its catalogue address as `holder_url` and the fetch manifest's SHA-256 as `holder_sha256`, and all four digests present; and its four objects answer a HEAD with the list's digest and that `holder_sha256` in their metadata. A fetched page that is anything but shown fails the check by name.
3. **Every confirmed 404** is in its list as D-5 writes it and is printed apart.

The pixel and decode checks were made by the copies run before each upload (D-3 step 4), while the original was in memory, and each PUT was signed with the copy's SHA-256; this check proves that what was checked is what is stored and recorded. It prints the index commit it checked. It runs once when the batches are merged, and again immediately before Fred's command, on the index's then-current `main`; any failure stops the deletion. With `--only` or on staging it prints "partial, not a deletion check" and exits non-zero, because item 1 needs the whole collection. About 515,000 HEADs a run [estimated: 4 × 128,733].

**Then Fred's command** (never automatic; from his Terminal, outside the repository):

```bash
CLOUDFLARE_ACCOUNT_ID=bce2723632624f142068cc982049c38c npx --yes wrangler@4.169.1 r2 bucket lifecycle add stillalone-bluebook-originals delete-all --expire-days 1 --force
```

Two days later, when the bucket is empty:

```bash
CLOUDFLARE_ACCOUNT_ID=bce2723632624f142068cc982049c38c npx --yes wrangler@4.169.1 r2 bucket delete stillalone-bluebook-originals
```

Then he deletes the `bluebook-originals-fetch` token in the dashboard (R2 Object Storage → Overview → API Tokens → Manage). The fetch and copies records stay on his Mac; the lists in Git are the record.

### D-5. Decoder, sizes and odd pages

- **JPEG 2000: OpenJPEG** (`opj_decompress`, version 2.5.4 from Homebrew, BSD 2-Clause licence), called as an external command like Poppler. On 5 pages of rolls 50, 71 and 92 it gave pixels identical to macOS `sips` (largest difference 0) in 0.19 to 0.42 s a page [measured]; `measure-bluebook`'s 17.8 to 24.9 s for one roll-92 page was not reproduced here. `sharp`'s own build has no JPEG 2000 support [measured: `sharp.format.jp2k` undefined in 0.35.5]. OpenJPEG runs on Linux as well, so no step is tied to the Mac.
- **The 7,866 JPEG pages over 7.5 MB raw** (the Claude API's 10 MB base64 limit) need nothing special: in `measure-bluebook`'s 100 pages the largest R was 1.64 MB and the largest F 3.35 MB [measured]; agents get R. Decoding such a page takes tens of MB of memory (66 MB for 3,752 × 5,871 pixels in three channels [estimated]), inside the 0.85 GB peak measured.
- **The 26 catalogue frames not in the zips** are ordinary pages: the fetch follows the catalogue, not the zips, so they are in `pages.jsonl` at their catalogue positions and are converted like the others.
- **A page the holder answered 404 for** (`missing.jsonl`; the count is known only when the fetch ends) keeps its position as `scan: none`, `text: held`, with its catalogue address as its page holder address and no `holder_sha256`: no agent is sent to a page the holder does not serve, and Blue Book owes no holder-link browser check. Its document can be read but publishes only once the page is fetched again and listed shown with a forward list change (row 29: a held page blocks its document's publication). The dry run lists each one and the count goes to Fred; none had occurred at about 12,000 pages [measured: no `missing.jsonl`]. The fetch is complete when the fetched pages and the confirmed 404s together are the catalogue's 128,733 (D-4 item 1).
- **Scope:** series 597821, 595175 and 23857152 as `pages.jsonl` lists them (P206); nothing of series 45484701.

### D-6. Lists, batches and the index

- **Lists from the records.** `npm run load-scans -- --env <env> --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> --copies-record <copies.jsonl> --batch <N> --index <checkout> [--missing <missing.jsonl>] [--apply]` writes the lists of the N-th 199 records in `pages.jsonl`'s order (54 batches, 913 to 14,002 pages each, median 1,886 [measured: `pages.jsonl`]; the last, series 23857152 and the end of 595175, is the heaviest). If the staging slice shows the 14,002-page batch does not fit D1's 30 seconds, batches also close at a page cap set from that measurement, and the count of pull requests rises accordingly. The dry run prints them as row 29's dry run does. `--apply` uploads nothing: it HEADs each page's four objects, checks their digests against the copies record, and writes the lists. A record with a page in neither the copies record nor `missing.jsonl` is refused by name. For the opening check, `--ready --pages <pages.jsonl>` takes the whole collection's records from the catalogue list in place of an inventory file, so the comparison does not lean on the merged lists themselves.
- **Pull requests.** The operator commits each batch signed off, pushes a branch and opens one pull request: 54 in all [10,716 ÷ 199, rounded up].
- **They merge themselves, with Fred's GitHub account** (Question 2, suggested (a)). The mirror accepts an index commit only when its pull request was merged by Fred's GitHub user (id 2853530, `approver` in `src/registry/github.ts`); any other merger's lists are all refused `not_approver`. So `merge-lists` runs under Fred's own sign-in to `gh` on his Mac, and the mirror records each list merge as his. `node scripts/merge-lists.ts --env <env> --project us-bluebook --pr <n>` merges a pull request only when all hold, else it names the first that fails and merges nothing:
  0. the signed-in `gh` user's id is the mirror's approver id;
  1. its base is `main` of the environment's index repository;
  2. the complete list of changed paths (paged to the end) has 1 to 199 entries, every one an added regular file `projects/<id>/<file>.yaml` with `<id>` equal to `--project` (no modified, removed or renamed path, no symbolic link, nothing else);
  3. `projects/<id>.yaml` on `main` has `kind: collection` and state `draft` or `approved`, read again immediately before the merge call;
  4. the latest completed run of the index's `check.yml` workflow for the `pull_request` event on the pull request's head commit concluded `success`;
  5. the merge is a merge commit with that head pinned (`gh pr merge <n> --merge --match-head-commit <sha>`), so a moved head is never merged.
  It runs under the operator's GitHub sign-in, one pull request at a time; the next batch starts after `main` moved, and on staging after `--ready` shows the cursor equal with no refusal. There is no switch: the operator stops by not running it. Production has no database yet, so its mirror is not checked there; the staging slice (D-10) proves Blue Book lists, merged this way, through the site's validator and mirror first.
  - **Accepted race** [accepted: it needs Fred himself to merge on the index in the same seconds]: the base can move between guard 3's read and the merge; GitHub's merge pins only the head, and pinning the base needs branch protection, which the Free plan does not enforce on private repositories (as `automate-archive-merge` D-2 states). The worst case is lists added to a collection Fred opened in that moment, which is the collection they belong to.
- **What stays Fred's:** the project file and its states (draft, approved, open), every change to an existing list, and any pull request the guards refuse. The index's instruction files gain one sentence: "List-only pull requests that add new page lists to the draft or approved collection `us-bluebook` are merged by `merge-lists`, under Fred's own sign-in, after the check passes; project files and changes to existing lists stay Fred's."
- **His time:** in production 3 merges, about 10 minutes [estimated], instead of 57, about 2.7 hours more for the 54 lists at about 3 minutes each [estimated: open, see the check, merge, wait for the status]; on staging 4 merges for the slice (D-10).
- **Production's first sync** happens only when production has a database (the rehearsal), with about 57 commits waiting; the sync takes 25 commits a run (`src/registry/sync.ts`), each list commit about 400 D1 reads and 199 blob fetches beside the other minute jobs. The staging slice queues three batch commits before the mirror catches up and records what happens; anything that fails there is fixed before the rehearsal.
- Rejected: an index workflow that merges on GitHub (a second validator copy acting on GitHub's side, more Actions minutes, a token with write access in the index); raising the 199 cap (row 29's measured rule).

### D-7. Agents read R; people zoom on F

- **Desk.** The agent's digest follows the bytes it gets. One expression, `coalesce(u.scan_read_sha256, u.scan_sha256)`, replaces `u.scan_sha256` in the three places that use it for agents: `scan` (with `scans/<page>.read` as the object when `scan_read_sha256` is set, else today's object), the lease offer's `scan_sha256` (`currentJob`'s page read), and the send's `scanChanged` comparison. So an agent that hashes what it downloaded, or echoes the offer, matches; a reading copy that changes is caught as `scan_changed`. The route's metadata check and content type are unchanged; a missing or mismatched read copy answers `scan_missing`, as a missing original does today. Cutting and reading both go through it, so cutting looks at R too.
- **Review.** The frame keeps row 16's page copy, with its own digest. On a page that has a read copy (its original slot is then a full-size copy made for zooming), the zoom link points to the original slot (`/review/scan?page=…&v=<scan_sha256>`, today's URL, with today's signed-in and signed-out guards) and the frame image carries the same URL in `data-full`; the script loads it on the first zoom and swaps it into the frame image once loaded, the page copy staying visible until then; the frame shows it at twice the frame's width, and the link opens it at full size. Other pages keep row 16's zoom on the page copy, unchanged. The form's `scan` field keeps `scan_sha256`, as row 16 has it. The whole-page preview keeps the page copy. For Blue Book the archive's `file.yaml` `sha256` is our full-size copy's digest, not the holder file's; the page list's `holder_sha256` is the holder's, and the docs say so wherever row 16's Proof calls these "the originals' digests". The script moves to the next free versioned path under `public/assets/review/` (golden rule on assets).
- **Archive pages** (row 16) keep the page and small copies; their zoom is unchanged (non-goal).

### D-8. The production key

Blue Book's copies must exist in `stillalone-scans-production` before the originals can go, which is before the launch rehearsal. Under Question 3 (a), Fred creates that bucket if it does not exist and an R2 API token with Object Read & Write on it only, and stores the token value as `stillalone/cloudflare-r2/prod/site` (`cred` accepts `prod`, not `production`), as the staging token is stored today.

- **Only Blue Book's runs use it.** `--copies` uploads with it, and a Blue Book list batch and `--originals-check` read with it. Row 29's refusal of other production batches with a shown page stays as it is until the rehearsal.
- **Order, before any production request:** the target and endpoint checks (row 29); then the token is read in process with `cred get`, verified and turned into the signing pair as the staging token is (`scripts/load-scans.ts`); then a signed HEAD of `stillalone-scans-staging` with it must be refused (403), or the run stops with "The production key reaches another bucket."; then a HEAD of `stillalone-scans-production` must succeed. A dry run reads no key.
- **The originals key** stays as the fetch stored it (`stillalone/cloudflare-r2/prod/bluebook-originals`, `ACCESS_KEY_ID:SECRET`); the copies run and `--originals-check` read it in process and use it for GET and LIST only.

### D-9. Cutting and reading load

| Work | Figure | Basis |
| --- | --- | --- |
| Cutting | about 79.5 hours of project agents' time; one agent cuts the largest record (1,019 pages) in about 38 minutes, under the two-hour lease | 27 pages a minute [measured: a 20-page staging cut, `docs/document-cutting-cost.md`]; 128,733 ÷ 27 [estimated] |
| Cutting image tokens | at most about 0.62 billion for one look at every page | at most 4,784 image tokens a page for Claude at 2,576 px [read: Claude's vision documentation, in `measure-bluebook`] [estimated] |
| Reading | 257,466 readings, about 1,100 agent-hours if every reading takes as long as Claude's | two reads a page; 15.6 s median per Claude reading [measured: reading test]; other families' times not measured [estimated] |
| Pages the desk can offer | about 42 to 47 new pages per person-hour of Review; Blue Book alone about 2,700 to 3,050 person-hours | first reads stop above 174 open lines on pages not held; 7.6 to 8.5 open lines a page [measured on the pilot pairs, `docs/reading-pipeline-cost.md`; applying them to Blue Book is estimated]; 10 s a line [estimated: `docs/settle-queue-cost.md`] |

Agents read R; Review shows row 16's page copy and F at zoom. The pace is set by Review, not by agents, until agents settle lines first (P184's later change). Nothing here changes the throttle.

### D-10. Staging slice

On staging, from the same originals bucket, under a staging project `us-bluebook` in `index-staging` (staging's database and index can be reset, decision 184): the draft project file; the copies run on about 200 pages (one JPEG record of roll 1 holding page `0581`, one of roll 29, one JPEG 2000 record each of rolls 50 and 71, one record of series 23857152); their lists, merged by `merge-lists`; the mirror; `approved`; a project agent's cut; `open`; two agents of different owners and families reading the slice, so that some lines open in Review; an agent's `/desk/scan` (R, `image/webp`, its digest matching the offer); Review's frame (page copy) and zoom (F) on an open line; `--originals-check --only` those records. Separately, under a second staging project, batch 54's 199 real records (14,002 pages, the heaviest) and two lighter batches, written link-only with no objects, merged by `merge-lists` one after another without waiting for the mirror, to measure the heaviest commit's time against D1's 30 seconds and a queue of commits as production will meet it. Fred's merges for the slice: the two draft project files, `approved` and `open` (4). Record the bytes, seconds, requests and Lighthouse figures in `docs/collection-opening.md`. Staging stores about 0.4 GB [estimated: 2.07 MB a page for all four copies, measured].

### D-11. Performance (P21)

- Review's line page keeps its frame image (row 16's page copy); F loads only after a zoom on a Blue Book page, so LCP and CLS are unchanged; the script grows by about 100 bytes [estimated]. Lighthouse mobile on staging for `/review/line` with a Blue Book line, before and after, with and without scripts, recorded in the slice run. No other page, style or font changes.
- The desk's `scan` gains one column read on a primary-key row. The mirror writes one more column per page.

### D-12. Invariants

- Colours: no style changes. One source per total: no new total. Secrets: both keys are read in process with `cred get`, held in memory and never printed; nothing secret is written to the records, the lists or any log (invariants 6 and 7).
- Invariant 1: every digest and holder link is in the index's lists in Git; the archive's `file.yaml` names the list's commit and blob.
- Invariant 9: the staging slice's copies go to the staging bucket and production's to the production bucket. The originals bucket belongs to neither environment (P214); both copies runs only read it.
- Easter eggs: none in any visible text, message, field or file name; internal names follow the list.

## Cost

| Item | Size | $ a month | Basis |
| --- | --- | --- | --- |
| F, full size | 161 to 206 GB | 2.41 to 3.09 | low: this proposal's 30 pages (JPEG 344 GB × 0.242, JPEG 2000 77.93 GB × 0.996); high: `measure-bluebook`'s 100 pages, per-page method [measured ratios; estimated totals] |
| R, reading | 71 to 76 GB | 1.06 to 1.15 | low: this proposal's 30 pages (× 0.079 and × 0.560); high: `measure-bluebook`'s two methods (75.0 to 76.4) [estimated] |
| F and R together (approved $3.80 to $4.20, P248) | 232 to 282 GB | 3.48 to 4.24 | each sample's own pair [estimated] |
| Row 16's page and small copies of Blue Book | about 24 GB | about 0.36 | 172 KB and 12.6 KB a page [measured: 30 pages] × 128,733 [estimated]; row 16's $0.20 assumed 65 KB a page |
| **All four copies** | **255 to 306 GB** | **3.83 to 4.59** | R2 Standard $0.015 per GB-month, from the R2 pricing page read by the fetch job (updated 2026-10-30); gross, the shared free 10 GB not subtracted |
| Originals while they stay | 422.1 GB | 6.33 for each month, by the day | [measured bytes]; deletion after D-4 |
| Writes (Class A) | about 515,000 PUTs and a few hundred LISTs, more for pages redone after a stop | 0 if the account's free 1 million a month are not used up elsewhere (the fetch used about 130,000 this month); 2.32 gross at most | 4 a page [estimated] |
| Reads (Class B) | about 129,000 GETs of originals and about 2.1 million HEADs (list batches 4 a page, two originals checks 4 a page, two opening checks 2 a page) | 0 if the free 10 million a month are not used up elsewhere; under $0.80 gross | [estimated] |
| Index checks (GitHub Actions, private repository) | 54 runs | 0 if the organisation's included minutes are not used up elsewhere [estimated: about one billed minute a run, as measured for the archive verifier] | |
| D1 | 128,733 unit rows, one more column | inside the included writes and storage [estimated: `docs/d1-size-and-cost.md` projects 200,000 pages] | |

## Risks / Trade-offs

- **Zoom on faint handwriting is unverified.** F keeps every pixel, so it is at least what the holder serves, minus WebP 90's loss (mean 1 grey level [measured]); `measure-bluebook` compared faint pen (roll 1 page `0581`) by eye at 1:1 crops and found it readable in WebP 90, but nobody has used Review's zoom on it. The slice run zooms that page in Review and records what a person sees.
- **Lossy and final.** Once the originals are deleted, F is the best copy we hold. The holder still serves every page at the address on the record; the holder's SHA-256 proves a refetch.
- **The machine.** Two days and a half of two busy cores on a shared Mac; stop and resume are safe. A crash mid-page leaves objects nothing refers to, written again on resume.
- **The two validator copies can drift.** The index's check could accept a list the site's mirror refuses; production has no mirror yet to catch it. The staging slice runs the same lists through both; a later refusal stops the registry at that commit (row 05's existing risk) and is fixed forward.
- **Self-merged lists** carry Fred's GitHub account, because the mirror accepts no other merger; the script refuses to run under any other sign-in. The guards accept only added list files of a closed collection, on a head the check passed; a bad list can only be corrected forward, as with Fred's merges.
- **Reading pace** is set by Review (D-9).

## Migration Plan

One migration adding `units.scan_read_sha256` (NULL everywhere until Blue Book's lists are mirrored); applied to staging by the integrator after review (P155 "252a"). Deploy is the ordinary staging deploy on merge; production by hand. Rollback: the desk falls back to the original slot when the column is NULL, and Review's zoom returns to the frame's image; stored copies stay.

## Departures from the brief

1. **OpenJPEG, not `sips`,** decodes JPEG 2000: identical pixels, similar time, an open licence and not tied to macOS (D-5).
2. **The conversion time was measured on 30 pages fetched from the holder**, not read from the bucket (no read key exists for this job); the bucket's transfer time and two-worker scaling are owed to the staging slice.
3. **54 list pull requests, not 54 to 108:** row 29 built the 199 cap, not the 100 one.
4. **Review's zoom loads the full-size copy only on pages that have a reading copy** (today Blue Book's); row 16's zoom on the page copy stays for every other page (D-7).
5. **Production scans are allowed only for Blue Book's runs** before the rehearsal; row 29's refusal stays for every other production batch (D-8).

## Questions for Fred

1. **Cost ceiling for Blue Book's stored copies.** You approved about $3.80 to $4.20 a month for the two copies (P248). Measured again, they come to about $3.48 to $4.24, and row 16's page and small copies of Blue Book add about $0.36, which row 16's $0.20 approval did not foresee (it assumed 65 KB a page; Blue Book's measure 184 KB). Together about $3.83 to $4.59 a month [estimated]. Either way the copies run projects the total every 1,000 pages and stops by itself above the ceiling you set, and the measured number comes back to you (D-3).
   - (a) **Suggested:** approve up to $4.60 a month (about 306 GB) for all four copies.
   - (b) Keep $4.20 (about 280 GB). If the projection passes it, the run stops and you choose then, with the measured figure, whether to raise it or to have row 16's display copies made smaller (not measured beyond 30 pages).
   - Why (a): the difference is under 40 cents a month, and a stop halfway leaves the originals costing $6.33 a month while you decide.
2. **Who merges Blue Book's 54 page-list pull requests.** They add lists to a closed collection and change no state.
   - (a) **Suggested:** they merge themselves through `merge-lists` with D-6's guards, run by the operator on your Mac **with your own GitHub sign-in** (the mirror accepts only merges by you, so each list merge is recorded as yours); you merge only the project file, `approved` and `open`. The script is pinned to `us-bluebook` by its `--project` argument; using it for another collection would come back to you. The index's rule "Agents never merge here" gains one sentence for list-only pull requests of `us-bluebook`.
   - (b) You merge the 54 by hand, one at a time after each check passes: about 2.7 hours more of your time [estimated: about 3 minutes each].
   - Why (a): P184 and P197; the guards keep project files, states and every change to an existing list yours.
3. **The production scans key, before the launch rehearsal.**
   - (a) **Suggested:** create it now (about 15 minutes [estimated]): the bucket `stillalone-scans-production` if it does not exist, an R2 API token with Object Read & Write on that bucket only, then `cred set stillalone/cloudflare-r2/prod/site` with the token value (task 1.3). Only Blue Book's runs use it (D-8). The copies can be made as soon as this change is built, and the originals deleted about a week later [estimated].
   - (b) Wait for the rehearsal (row 34). The copies wait with it, and the originals cost $6.33 for each further month.
   - Why (a): it is the only way to delete the originals before launch.

## Fred's part, all of it

Answer the three questions; merge this proposal's build when it is ready; on `index-staging`, merge the slice's two draft project files, `approved` and `open`; under 3 (a) create the bucket and token and store it (task 1.3); merge the index patch in `index-staging` and `index` (task 6.2); merge `us-bluebook`'s draft project file on `index`; start the copies run (task 5.2, the command below), and start it again after any stop; run D-4's two deletion commands and delete the fetch token; later, merge `approved` and `open` at the rehearsal. The 54 list batches and every check are the operator's.

The copies run, from a checkout of this repository on `main` after `npm ci`, with `pages.jsonl` first copied to `~/bluebook-fetch/pages.jsonl` by the operator (the ceiling below is Question 1 (a), 307 GB; under (b) it is `--max-gb 280`; `--missing` only if `~/bluebook-fetch/missing.jsonl` exists):

```bash
mkdir -p ~/bluebook-copies/production
```

```bash
nohup caffeinate -is npm run load-scans -- --copies --env production --project us-bluebook --pages ~/bluebook-fetch/pages.jsonl --originals ~/bluebook-fetch/manifest.jsonl --missing ~/bluebook-fetch/missing.jsonl --max-gb 307 >> ~/bluebook-copies/production/run.log 2>&1 &!
```

Progress:

```bash
tail -n 5 ~/bluebook-copies/production/run.log
```

To stop it, and to start it again later, the same two commands as D-3: `pkill -f "load-scans.ts --copies"`, then the `nohup` line above.
