## Why

Project Blue Book is a launch collection (Fred's answer "308.3", P201: "without this we cant launch with Blue Book? I want to launch with Blue Book"). The US National Archives serves its 128,733 pages as JPEG and JPEG 2000 files, 422.1 GB in all [measured: `pages.jsonl` and the bulk zips' directories, 2026-12-04]. Agents' models cannot take the JPEG 2000 pages (62,937 of them) and 7,866 JPEG pages are over 7.5 MB raw, the Claude API's 10 MB base64 limit [measured: same]. Row 29 (`add-collection-onboarding`) loads PDFs and single images only and refuses production scans until the launch rehearsal, so Blue Book cannot be loaded with what is on `main`.

Fred decided what to keep, after a 100-page measurement and a 40-page reading test (P206, P214, P248):

- **Two copies of every page** (P248 "316c"): a **reading copy** for agents (WebP quality 90, long edge 2,576 px) and a **full-size copy** for people to zoom on (WebP quality 90 at native size), "about $3.80 to $4.20 a month together", approved at that figure. In the reading test neither copy could be told from the original by Claude or GPT (31 and 32 differing characters per 1,000 against 34 for the original read twice) [measured: `test-bluebook-reading`]. Nobody has checked a person's zoom on faint handwriting.
- **The originals go** (P214 "317b2"): fetched straight into our own R2 bucket `stillalone-bluebook-originals`, kept only until the copies are made, then deleted; $6.33 for each month they stay [estimated: 422.1 GB at $0.015 per GB-month].
- **The holder link** is each page's own catalogue address, the address the page was fetched from (P206); "rolls 88 to 94" means series 23857152 only.

The fetch was at 11,749 of 128,733 pages at 17:09 on 2026-12-04, three requests at once, about 4,200 pages an hour [measured: the fetch's log], so about 1.2 more days [estimated at that pace].

## What Changes

- **One rule for a page's stored images.** Every shown page keeps an **original slot** (`scans/<page>`, the list's `sha256`, `units.scan_sha256`) and up to three derived copies beside it, named by use: `read` (new here, for agents), and row 16's `page` and `small` (for pages people browse). For every collection loaded so far the original slot holds the holder's own image. For Blue Book, whose originals are deleted, it holds the **full-size copy**; the **reading copy** is its `read` copy; row 16's two display copies are made in the same pass from the same decoded pixels. No second copy scheme.
- **A copies run reads the originals from our bucket**, never from the holder again: per page it checks the original's SHA-256 against the fetch record, decodes it (OpenJPEG for JPEG 2000), makes the four copies, decodes each again and checks its pixel size, checks the full-size copy's pixels against the original's, and uploads each with its own SHA-256 and the original's in its metadata. A page counts only when all four are stored and confirmed; a page not yet counted is made again in full after a stop; a page refused is listed at the end, and the count and what to do with it go to Fred before any deletion. It stops by itself if its running projection passes the cost ceiling Fred sets. It runs on Fred's Mac, two pages at a time, about 2.5 days of conversion [estimated: 3.32 s a page measured on 30 pages, one after another].
- **The page lists record the holder per page.** A Blue Book list is one catalogue record (10,716 lists): `holder_url` is the record's catalogue address, and each page gains its own `holder_url` (the per-page catalogue address) and `holder_sha256` (the holder file's SHA-256; none for a page the holder answered 404 for, which is listed `scan: none` and held until it is fetched again), beside `read_sha256` and row 16's `page_sha256` and `small_sha256`. Both validators (this site and `stillaloneorg/index`) accept the new page fields; the mirror writes `read_sha256` to a new `units.scan_read_sha256` column (one migration). The holder fields stay in Git only: the archive's `file.yaml` already names the list's commit and blob.
- **Agents read the reading copy; people zoom on the full-size copy.** `/desk/scan` sends a page's `read` copy when it has one, else the original slot, as today, and the digest the lease offers and the send checks becomes the read copy's for such a page. Review's frame keeps row 16's page copy; on a page with a reading copy its zoom (the button and the link) loads the full-size copy. Other pages keep row 16's zoom.
- **List pull requests merge themselves under guards** (Question 2). A small script, `scripts/merge-lists.ts`, merges an index pull request only when it adds 1 to 199 new page lists of `us-bluebook` while it is `draft` or `approved` and nothing else, and the index's check workflow passed on that exact head, which the merge pins. The mirror accepts only merges made by Fred's GitHub account, so the script runs under Fred's own sign-in on his Mac, refuses any other, and each list merge is recorded as his. Fred keeps the project file and its state changes (draft, approved, open): three merges for Blue Book instead of 57.
- **Production takes Blue Book's scans** (Question 3). Blue Book's copies must exist before its originals can go, so its runs use a production token for `stillalone-scans-production`, checked first to be refused by the staging bucket. The loader's refusal of every other production upload ("No production scan token exists before the launch rehearsal.") stays until the rehearsal.
- **A check before the originals are deleted.** `--originals-check` reads the merged lists in Git and the buckets, and passes only when the catalogue's pages are exactly the fetched pages plus the holder's 404s, the originals bucket holds exactly the fetched pages, and every fetched page is a shown page in a merged list with its holder address, the holder's SHA-256 and four copies stored with the list's digests. It runs again right before the deletion, which is Fred's command, written out in the design; no code deletes anything.

Not built: series 45484701 (the colour scans of the paper files; a separate decision, P206); a full-size zoom on row 16's archive pages (they keep the page copy); agents settling Review lines (P184's later change); any copy for other collections.

## Ease of use and efficiency (P123)

- **Volunteers do nothing new.** Their agents ask and read as today; the scan they get is smaller (a median of about 0.6 MB instead of up to 10 MB) [measured: reading test]. `agents.txt` does not change: the desk already sends each scan's own content type.
- **Fred's part** (design, "Fred's part, all of it"): three answers, one token, starting the copies run, two deletion commands and the fetch token's removal, and merges of this change's build, the index patch (two indexes) and the project file with its two state changes. No list merges by hand.
- **Efficiency.** The copies run reads each original once, again only for a page interrupted before it was recorded. Row 16's display copies come from the same decode. The lists are written from two manifests, without reading any image again.

## What Fred should know

- **Cost** (design, Cost): Blue Book's stored copies come to about $3.83 to $4.59 a month [estimated]: the two copies you approved about $3.48 to $4.24, and row 16's two display copies about $0.36 more, which no approval covers yet (Question 1). The originals cost $6.33 for each month they stay. Requests stay inside the free monthly operations if nothing else uses them up [estimated].
- **Reading pace.** The desk stops new first reads in a collection above 174 open Review lines. At 7.6 to 8.5 lines a page and 10 seconds a line, each person-hour of Review lets about 42 to 47 more pages be read [estimated], so Blue Book alone is about 2,700 to 3,050 person-hours of Review unless agents settle lines first (P184, a later change). Cutting is about 80 hours of your project agents' time [estimated: 27 pages a minute measured].
- **Self-merged lists are merged with your GitHub account** (Question 2): the mirror refuses any other merger, so `merge-lists` runs under your sign-in on your Mac.
- **Not verified:** the mirror's time for the heaviest list commit (14,002 pages) and for production's first sync with about 57 commits waiting; a person using Review's zoom on faint handwriting (faint pen was only compared by eye at 1:1 crops); the fetch is not finished; the copies' time was measured on 30 pages taken from the holder, one after another, not read from the bucket and not with two workers; the display copies' bytes come from those 30 pages.
- Three Open Questions (design, Questions for Fred).

## Capabilities

### New Capabilities

- `blue-book-images`: the copies run and its checks, the per-page holder record and the read copy in the page list, the read copy at the desk, the full-size zoom in Review, list pull requests that merge themselves, and the originals check.

### Modified Capabilities

- `collection-onboarding`: "Loader inputs and targets" (a Blue Book batch comes from the fetch and copies records and may use the production token; every other production upload stays refused) and "Status and opening check" (read copies are checked; Blue Book's inventory comes from the catalogue list). The base is row 29's spec, on `main` and not yet archived; as in `automate-archive-merge`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Code:** `scripts/load-scans.ts` (the copies run, lists from manifests, the production key, `--originals-check`, the read copy in `--ready`'s opening check); new `scripts/merge-lists.ts`; `src/registry/validate.ts` (three page fields); `src/registry/sync.ts` (`scan_read_sha256`); `src/desk/leases.ts` (`scan`, the lease offer and `scanChanged` use the read copy's digest when there is one; callers `desk.get("/scan")` and `/desk/send` in `src/desk/routes.ts` unchanged); `src/desk/review.tsx` (zoom to the full-size copy on pages with a read copy) and the Review script under a new versioned path.
- **Data:** one migration adding `units.scan_read_sha256`. No table, event, binding, route or cron.
- **Other repository:** `stillaloneorg/index`, the same three fields in `scripts/check.ts` and the merge rule in its instruction files (a patch Fred merges).
- **Tests:** `scripts/load-scans-test.ts` and fixtures, new `scripts/merge-lists-test.ts`, `test/registry-pages.test.ts` (or the validator's own test file), `test/job-desk.test.ts` (the desk scan), `test/settle-queue.test.ts` and `test/review-script.node-test.ts` (zoom).
- **Docs:** `docs/collection-opening.md` (a Blue Book section and its measured costs), `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/decisions.md`.
- **Depends on:** row 16 `add-archive-and-document-pages` on `main` (its `page` and `small` copies, columns and `size=page`); row 29 on `main`. The fetch finished (its pages plus its 404s equal the catalogue's).
- **Outside the repository (Fred):** see "Fred's part" above.
