# Discoverability: reads, writes and cost

`add-discoverability`. Figures are tagged [measured] or [estimated]. MB and KB are decimal. This build made no staging deploy, no remote migration and no upload, so the staging run of task 5.3 is owed: its figures replace the estimates here before launch, and any dollar figure goes to Fred first (P155).

## Per page view

Measured with `sqlite3 .scanstats` on a 200,000-document copy of the schema (400,000 pages, five open collections, `ANALYZE` run): the rows each query visits. D1 bills rows read, which `.scanstats` approximates.

| Page | D1 queries | Rows visited |
| --- | --- | --- |
| Browse or case page | 4: the `browse_pages` row, the stored list page (`browse_lists`, at most 50 ids), one card query over those ids only, one query for collection titles [measured in `test/discoverability.test.ts`, "A browse view reads one summary row and one stored list then only its documents in the stored order"] | about 312 at any size: 1 + 1 + 300 (50 ids, 50 copies, 50 revision checks, 0 held checks, 50 project checks, 100 page rows for the page counts) + 10 [measured on page 1,001 of the 140,172-document United States list]. The built code before decision 338 visited 822,000 on that page [measured] |
| Former hub `/sightings` | 0, answers 301 to `/archive#filters` before session reads | 0 |
| Archive | One read of the place, year, case, conclusion and hub rows in `browse_pages`. The hub row supplies the undetermined count and still gates the Archive link in `llms.txt`. The sitemap excludes it. | About 400 [estimated]. For live results see `docs/archive-pages-cost.md`. |
| List of countries `/archive/country` | 2: the open and paused collections and `collection_totals`, kept 60 seconds | about 140 with 68 collections [estimated] |
| Country page `/archive/country/<code>` | 3 and one R2 read: the two above, the nightly `site/pictures/<code>.json`, and the live check of the ids about to be shown | about 140, plus 4 a checked id: 440 for 110 ids [measured, `rows_read` of local D1]. At most 21 picks, 96 candidates and 1 per collection for the covers; 48 on a page of one kind, which reads a second R2 file, `site/pictures/<code>/<kind>.json`. Never a scan of `units` |
| Document page | +1: up to three `browse_pages` paths | up to 3 |
| Collection page | +1 R2 `head` for the CSV link and the coverage stored on it; no D1 read for coverage [measured in "Collection coverage is the nightly year range of current public document dates stored on the CSV"] | 0 for coverage. Before decision 338, 280,000 a view on a 40,000-document collection [measured] |

## Nightly job (`30 2 * * *`)

The browse step reads the current public copies once, in keyset pages of 5,000 in the cards' order (undated last, then event date, then id), so each list fills in order. It writes each list, filtered or not, 50 ids to a `browse_lists` row, in bulk statements of about 1 MB, then replaces `browse_pages` and drops the previous night's lists in one D1 batch.

| Item | Figure |
| --- | --- |
| Rows read, browse step | 800,000 a keyset page at 200,000 documents: with no index on the event date, each page sorts every ready copy again [measured]. 40 pages: about 32 million a night [estimated from the measured page]. At 540,000 documents about 233 million a night, about 7 billion a month, inside the 25 billion a month the plan includes [estimated] |
| Rows read, other steps | CSVs, sitemap and IndexNow difference: about 3 passes over the current public copies by id, about 600,000 a night at 200,000 documents [estimated]. The sitemap and the difference also take the files' addresses from those copies: 2,608 rows and 5 ms each at 724 documents [measured in production, 2026-12-29], where the earlier query, which checked each of 20,942 files, read 15.1 million in 5.8 s and overloaded D1 |
| Rows read, picture files | one row a page of each open or paused collection, plus one a page whose document has a held page: 86 pages read 87 rows [measured, `rows_read` of local D1]. About 230,000 a night, 170,000 of them for the United States, 7 million a month [estimated], in keyset reads of at most 5,000 pages by primary key: about 110 queries and one R2 write a country (24) [estimated] |
| D1 queries | browse: 1 + 40 keyset pages + about 86 list statements + 1 batch of about 400 statements; CSVs, sitemap and difference: about 40 keyset pages each; plus a few small reads. About 260 at 200,000 documents if a batch counts as one query, about 660 if each of its statements counts as decision 336 counts them; at 540,000 documents about 670 or 1,070 [estimated], against 1,000 per invocation |
| Rows written | 53,685 `browse_lists` rows at 200,000 documents [measured: the job's list rule run over the copy], plus as many deleted from the night before, and about 400 `browse_pages` rows: about 108,000 a night, 3.2 million a month, inside the 50 million a month the plan includes [estimated] |
| R2 writes | design D-12's figure stands: about 40 Class A operations a night at 200,000 documents [estimated] |
| IndexNow | at most one post per 10,000 changed addresses, two when the first engine does not take it, production only |

Risks, one line each:
- If each statement of a batch counts against the 1,000-query limit [not confirmed], the job passes it near 500,000 documents, or sooner if named cases or places grow `browse_pages` past about 800 rows [estimated]. Task 5.3 measures it; larger keyset pages would be the first cut.
- The browse step's re-sort per keyset page is the nightly's largest read. Task 5.3 adds an index on the sibling's `event_date` in the cards' order once that column exists; tried on the copy as `copies((coalesce(event_date, '') = ''), coalesce(event_date, ''), document) WHERE state = 'ready'`, a page then visited 5,000 to 75,600 rows instead of 800,000, because the keyset start is still found by a scan [measured].

## Page weight

| Item | Result |
| --- | --- |
| `public/assets/sightings/v2/sightings.css` | 1908 bytes raw [measured]: v1 plus the full-width header line and the chosen filter's filled box |
| `public/assets/archive/v4/archive.css` (browse and case pages, Collection, File and Document) | 56,492 bytes raw, 10,757 gzip [measured with `wc -c` and `gzip -9` on standard input]. For `/archive` itself see `docs/archive-pages-cost.md`. |
| `public/assets/archive/countries/v1/countries.css` (the only sheet of the country pages beside the shell's; the pager's `sightings.css` on a page of one kind) | 13,401 bytes raw, 3,727 gzip [measured] |
| `/archive/country/br` at 1440 px, with copies of production's pages | 3.0 MB before scrolling, 3.2 MB whole [measured locally]; the hero and the first row, all that is above the fold, are 0.58 MB of it, and the browser fetches the lazy rows near the screen early |
| `/archive/country/br` at 390 px | 1.9 MB before scrolling, 3.2 MB whole [measured locally] |
| JSON-LD, full browse page (50 cards, `/sightings/place/us/nm`) | 6,084 bytes raw, 869 gzip [measured locally] |
| JSON-LD, former hub (`/sightings`, 23 categories) | 4,880 bytes raw, 812 gzip [measured locally] |
| JSON-LD, Document page | 1,291 bytes raw, 506 gzip [measured locally] |
| JSON-LD, Collection page with no `collection_totals` row (no Dataset) | 654 bytes raw, 299 gzip [measured locally] |
| Whole browse page, 50 cards | 41,725 bytes raw, 5,602 gzip [measured locally] |

Lighthouse 13.5.0, mobile, local `wrangler dev --local --env staging` with a seeded scratch database [measured]:

| Page | Performance | LCP | CLS | TBT | Accessibility | SEO |
| --- | --- | --- | --- | --- | --- | --- |
| `/sightings` before the redirect | 99 | 1.70 s | 0 | 0 ms | 100 | 66 |
| `/sightings/place/us/nm` (50 cards) | 99 | 1.70 s | 0 | 0 ms | 98 | 66 |
| Document page | 99 | 1.67 s | 0 | 0 ms | 100 | 66 |
| Collection page | 99 | 1.68 s | 0 | 0 ms | 100 | 66 |

SEO is 66 on every page because staging answers `X-Robots-Tag: noindex, nofollow` on purpose (the only failing audit is `is-crawlable`). Accessibility 98 on the browse page is `heading-order`: the H1 is followed by `h3` rail headings and card titles with no `h2`, as in the approved drawing. Staging figures (task 4.3) are owed.
