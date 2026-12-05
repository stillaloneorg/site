# Discoverability: reads, writes and cost

`add-discoverability`. Figures are tagged [measured] or [estimated]. MB and KB are decimal. This build made no staging deploy, no remote migration and no upload, so the staging run of task 5.3 is owed: its figures replace the estimates here before launch, and any dollar figure goes to Fred first (P155).

## Per page view

| Page | D1 queries | Rows read |
| --- | --- | --- |
| Browse or case page | 3: the `browse_pages` row, one card query (at most 50 cards with a page-count subquery), one query for collection titles [measured in `test/discoverability.test.ts`, "A browse view reads one summary row and one bounded card query with one registry title query"] | 1 + up to 50 cards + the offset on page n ((n − 1) × 50) [estimated, design D-12] |
| Hub `/sightings` | 1: every `browse_pages` row (about 400 at launch size) [measured: one query] | about 400 [estimated] |
| Archive | +1: the hub row and the case rows | up to the named cases + 1 |
| Document page | +1: up to three `browse_pages` paths | up to 3 |
| Collection page | +1 R2 `head` for the CSV link (piece 5) | — |

## Nightly job (`30 2 * * *`)

The browse step reads the current public copies once in keyset pages of 5,000, not in the design's seven grouped passes. It then replaces `browse_pages` in one D1 batch.

| Item | Figure |
| --- | --- |
| Rows read | about 4 passes over the current public copies (browse, CSVs, sitemap, IndexNow difference): about 800,000 a night at 200,000 documents [estimated], under the design's 1.8 million |
| D1 queries | browse: 1 + 40 keyset pages + 1 batch of about 400 statements; CSVs, sitemap and difference: about 40 keyset pages each; plus a few small reads. About 570 at 200,000 documents [estimated] against 1,000 per invocation. The design estimated about 100; the swap batch is the difference (decision 248) |
| Rows written | about 400 `browse_pages` rows a night [estimated, design D-12] |
| R2 writes | design D-12's figure stands: about 40 Class A operations a night at 200,000 documents [estimated] |
| IndexNow | at most one post per 10,000 changed addresses, production only |

Risk, in one line: if named cases or places grow the table past about 800 rows, the swap batch alone nears the 1,000-query limit [estimated; whether each statement of a batch counts against the limit is not confirmed]. Task 5.3 measures it.

## Page weight

| Item | Result |
| --- | --- |
| `public/assets/sightings/v1/sightings.css` | 1,790 bytes raw [measured] |
| `public/assets/archive/v2/archive.css` | v1 plus two rules (`.cp-data`, `.cp-csv`) [measured: the diff is those two lines] |
| JSON-LD, full browse page (50 cards, `/sightings/place/us/nm`) | 6,084 bytes raw, 869 gzip [measured locally] |
| JSON-LD, hub (`/sightings`, 23 categories) | 4,880 bytes raw, 812 gzip [measured locally] |
| JSON-LD, Document page | 1,291 bytes raw, 506 gzip [measured locally] |
| JSON-LD, Collection page with no `collection_totals` row (no Dataset) | 654 bytes raw, 299 gzip [measured locally] |
| Whole browse page, 50 cards | 41,725 bytes raw, 5,602 gzip [measured locally] |

Lighthouse 13.5.0, mobile, local `wrangler dev --local --env staging` with a seeded scratch database [measured]:

| Page | Performance | LCP | CLS | TBT | Accessibility | SEO |
| --- | --- | --- | --- | --- | --- | --- |
| `/sightings` | 99 | 1.70 s | 0 | 0 ms | 100 | 66 |
| `/sightings/place/us/nm` (50 cards) | 99 | 1.70 s | 0 | 0 ms | 98 | 66 |
| Document page | 99 | 1.67 s | 0 | 0 ms | 100 | 66 |
| Collection page | 99 | 1.68 s | 0 | 0 ms | 100 | 66 |

SEO is 66 on every page because staging answers `X-Robots-Tag: noindex, nofollow` on purpose (the only failing audit is `is-crawlable`). Accessibility 98 on the browse page is `heading-order`: the H1 is followed by `h3` rail headings and card titles with no `h2`, as in the approved drawing. Staging figures (task 4.3) are owed.
