# Scan and registry sync measurements

## Scans

The build session measured the staging test dossier locally on 2026-12-01. On the same date, `pdfimages -v` on the extraction host reported Poppler 26.06.0. The original timing record omitted the version. MB are decimal. R2 `scans/` holds the extracted page images.

| Metric | Result |
| --- | --- |
| Holder PDF | 3,146,229 bytes / 20 pages = 0.157 MB per page [measured] |
| Extracted images (`pdfimages -j -png`) | 3,917,574 bytes total, 0.196 MB per page [measured] |
| Smallest and largest page images | 61,706 and 517,431 bytes [measured] |
| Local extraction time | 2.4 s [measured] |
| Upload to the staging bucket and total loading time | 38.76 s for 20 pages, 3,917,574 bytes [measured, staging loader output] |
| Reload of the same dossier, second run | 15.24 s, `uploaded=0 skipped=20`, 0 bytes; every stored SHA-256 matched (2026-12-05, Poppler 26.06.0, `index-staging` `main` 0b4fac1) [measured, staging loader output] |
| Time from merge to mirror update | within two minutes, pull requests 3 and 5 on `index-staging` [measured] |

The stored fingerprint covers the PNG bytes Poppler writes for each CCITT page. Another Poppler or zlib version may produce different bytes for the same pixels. A reload then stops and reports both the stored and extracted hashes. Design D-7 reports 13 CCITT pages, while the page ranges in the [dossier checks](decisions.md#staging-test-dossier-checks) account for 12. Correction, 2026-12-01: the file has 12 CCITT and 8 JPEG pages.

## GitHub API calls

An idle run mints an installation token and reads the head ref. That takes 2 calls per minute, or 120 per hour [estimated: `src/registry/github.ts` and `src/registry/sync.ts`]. The installation allows 5,000 calls per hour [estimated: design D-5, installation limit]. An hour of observed idle calls is **owed (staging)**.

On a run with changes, the reader fetches commit history. The following calls are additional for a commit that changes files under `projects/`.

| Request | Calls [estimated: `src/registry/github.ts` and `src/registry/sync.ts`] |
| --- | --- |
| Root tree | 1 for the commit, plus 1 for its parent on the first commit of a run if it has a parent |
| Recursive `projects` trees | 2 for the before and after trees when both exist, fewer when the previous tree is cached |
| Approval lookups | 2 for a merge with one associated pull request |
| File blobs | 1 per changed file read, plus 1 per changed page list with a last accepted version to read |

A late recheck of a refused commit reads the whole tree at the cursor once, to skip a version replaced since: 1 call more, only when GitHub now confirms the merge.

## Shared totals

Local D1 (Miniflare) held 50,000 units, 1 in 50 held, and 5,000 open lines. Across three runs for each query, the totals job took 4–6 ms before the held predicate and 10–14 ms after it [measured]. The local runtime did not report rows read. That count is **owed (staging)**.

The unit counts now need `text_use` as well as `state`, so `units_state` alone cannot cover the query. The job runs once per minute off the request path [estimated: configured schedule]. D-9 keeps the existing indexes given the measured times, without adding `units(state, text_use)`.

## Worker bundle

The staging build used `wrangler deploy --dry-run --env staging`. Most of the increase comes from the `yaml` parser used only by the scheduled job.

| Bundle | Before [measured] | After [measured] |
| --- | ---: | ---: |
| Uncompressed | 169.34 KiB | 389.03 KiB |
| gzip | 40.56 KiB | 91.14 KiB |

The change adds no page, route, style or browser script. Page JavaScript added is 0 bytes [measured].

## D1 batch risk

A large page list adds one D1 statement per page to a single commit batch. If D1 refuses the batch, the cursor stays at the previous commit and later merges wait behind it on every retry.

Row 29 (`add-collection-onboarding`) checked this against Cloudflare's documentation instead of building a one-statement write: "a `db.batch()` call counts as a single query against it, not one query per statement", where "it" is the limit of 10,000 queries per Worker invocation on the paid plan; each statement keeps its own 100 KB limit, and the whole batch must finish within 30 seconds [documented: https://developers.cloudflare.com/d1/platform/limits/, read 2026-12-04]. A page list pull request therefore stays at fewer than 200 lists (row 05), and the loader refuses a larger inventory. The 30-second limit is not measured yet: the staging run of row 29 merges a 2,000-page invented list and a 100-list commit and records their statements, rows and time in `docs/collection-opening.md` (task 7.2).
