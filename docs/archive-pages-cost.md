# Archive and Document pages: sizes, reads and cost

Row 16, `add-archive-and-document-pages`. Figures are tagged [measured] or [estimated]. MB and KB are decimal. Staging figures are owed until the build reaches staging (task 8.2): this build made no staging deploy, no remote migration and no upload.

## Catalogue

| Item | Result |
| --- | --- |
| `src/archive/catalogue.json` (release of 2026-11-29) | 375,584 bytes raw, 82,826 gzip [measured]; the design estimated about 254 KB |
| Primaries | 871 in 64 country codes (the release of 24 Dec's 863 and the eight entries of decision 477; 676 in 56 at first); 829 in the nine drawn holder kinds [measured] |
| Tier totals | measured 145,642, stated 159,085, claimed 35,049 pages, equal to the release's per-country totals [measured] |

The file is bundled with the Worker and never sent whole to a browser.

Country and text searches show 20 catalogue matches per page (`catalogue_page`). Document results use `page` independently. The Worker slices the matches in memory before rendering the cards.

Raw HTML bytes [measured] in the local Worker with six open collections and no published documents (`test/archive.test.ts`). The budget is 120,000 bytes.

| Request | Before paging | First page |
| --- | ---: | ---: |
| `/archive` (five highlights) | 78,973 | 78,973 |
| `/archive?q=ufo` | 290,227 | 85,169 |
| `/archive?country=us` | 188,915 | 83,027 |
| `/archive?q=a` | 491,149 | 85,652 |

## Display copies of scans (D-8, 312.1a)

Measured locally on the staging slice's holder file (20 pages), with nothing uploaded:

| Item | Result |
| --- | --- |
| Originals | 3,516,502 bytes [measured] |
| Page copies (1000 px wide, JPEG quality 80) | 2,105,195 bytes; mean 105 KB, largest 147 KB [measured] |
| Small copies (240 px wide) | 209,972 bytes; mean 10.5 KB [measured] |
| Both copies per page | about 116 KB [measured on 20 pages] |

At launch size (200,000 pages) the copies come to about 23 GB [estimated from the 20-page mean]. The design estimated about 65 KB per page, 13 GB in all and about $0.20 a month, and the owner approved that figure (P205). The originals already use more than R2's included 10 GB, so every copy byte is billed. At the measured mean the copies cost about $0.35 a month [estimated: 23 GB at $0.015 per GB-month, a price not read today]. That is above the approved figure, so under P155 it goes back to Fred before launch. A 20-page slice of one holder is a small sample; the loader prints the copies' bytes for every batch in its dry run, before anything is sent.

The loader renders each size with one `pdftoppm` call per file over the pages that need it. Standalone JPEG or PNG inputs are resized with the `sharp` already installed in Wrangler's tree. No package was added.

## Page assets

Browse loads `public/assets/archive/v5/archive.css` and the tile sprite `public/assets/archive/art/v1/tiles.svg` (decision 426, measured below). Collection, File, Document and the discovery pages use `public/assets/archive/v4/archive.css`. The two scripts below still use `v1`.

### Original row 16 measurements

| File | Raw | gzip | Design estimate |
| --- | --- | --- | --- |
| `public/assets/archive/v1/archive.css` (Archive, Collection, File and Document) | 50,822 B [measured] | 9,689 B | about 14 KB raw, 4 KB gzip |
| `public/assets/archive/v1/archive.js` (Archive, Collection and File) | 5,986 B [measured] | 1,881 B | about 5 KB raw, 2 KB gzip |
| `public/assets/archive/v1/document.js` (Document) | 10,889 B [measured] | 3,246 B | none stated |

The original stylesheet exceeded the design's estimate. Decision 239 used the Lighthouse result below as the budget.

## Lighthouse mobile, local [measured]

Lighthouse 13.7.0, mobile form factor, simulated throttling, headless Chrome, on this Mac (2026-12-04). The Archive pages come from `wrangler dev --local` with invented data; the Review line pages are the Worker's rendered HTML for a waiting line, served with the repository's assets and a 169,227-byte page copy as the scan. These are not the staging figures the design asks for (task 8.2).

| Page | Performance | LCP | CLS | TBT | Bytes |
| --- | --- | --- | --- | --- | --- |
| Review line, signed out, page copy | 98 | 2.3 s | 0 | 0 ms | 305,321 |
| Review line, signed in, page copy | 98 | 2.3 s | 0 | 0 ms | 306,598 |
| Browse `/archive` | 100 | 1.2 s | 0 | 0 ms | 171,354 |
| Browse "By collection" (5 runs, median 100) | 99 to 100 | 1.2 to 2.0 s | 0 | 0 to 10 ms | 164,611 |
| Results `/archive?q=objeto` | 100 | 1.1 s | 0 | 0 ms | 143,238 |
| Collection | 100 | 1.1 s | 0 | 0 ms | 130,609 |
| File | 100 | 0.9 s | 0 | 0 ms | 128,418 |
| Document, finished (3 runs) | 99 to 100 | 1.1 to 1.9 s | 0 | 0 ms | 327,559 |
| Document, read once (2 runs) | 99 to 100 | 1.1 to 1.8 s | 0 | 0 ms | 299,699 |
| Document, holder-link pages (UK project) | 100 | 1.1 s | 0 | 0 ms | 157,343 |

The fix round (review findings 6 and 9) measured Browse, By collection, Results, Collection and the finished and holder-link Documents again on the fix round's head, with a machine load average of 16 to 58; File and read once are the earlier figures. Before the round, By collection scored 78 (median of three, 480,685 bytes of HTML); with the drawn groups it is 72,767 bytes. The fix round's first runs showed a layout shift of 0.114 on By collection (one run of five) and 0.219 on the finished Document at phone width: deferred scripts closed the filter panel and the phone scan pane after the first paint. Both now close in CSS under `@media (scripting: enabled)`, and every later run has CLS 0. Accessibility is 100 on every page above.

Before the first scan got `fetchpriority="low"`, two of five Document runs missed the LCP limit: 96 with 2.7 s and 95 with 2.9 s. In those runs the largest paint was the title, and the 169 KB scan competed with the fonts in Lighthouse's simulation. On a phone with scripts on, that scan sits in a closed sheet anyway. The image stays eager, as the design asks (Performance: "the first scan eager"), only at low priority; test D28 holds it.

Both Review line pages meet the budget with the page copy, so the P204 exception is removed (decision 240). Accessibility on the published Document is 93: the "Finished" chip's text and background tokens give a contrast of 3.42 against 4.5 (the drawing's colours); the reader's line-number links were 26 by 22 px and the settled dot 10 by 14 px against 24 by 24; the reader tables have no header cells. The fix round gave the chip the darker `--finished-text` (tokens `v5`, P264 "379.2a"; 4.84 to 1 on its tint) and the line numbers and dot 24 px targets; the header-cell audit has no weight in the score.

## Reads per view

| View | D1 | R2 |
| --- | --- | --- |
| Collection | the guard, one totals row, one count and one grouped query for the eight files, the five newest copies [counted from `src/archive/collection.tsx`] | 1 (the newest copy, for the band's citation) |
| File | the guard, one totals row, one grouped query counting the file's documents and returning up to 50, the five newest copies [counted] | 1 (the band's citation) |
| Line address | the guard, one unit read and the document's state; one R2 read only for a published document with a ready copy [counted] | 0 or 1 |
| Retired document address | the Document's reads, then one read of the file's cuts: 142 and 469 rows, about 1 ms, on two production files of 2026-12-29 [measured]; the file cut most often had 48 cuts | 0 |

## Round trips and rendering (2026-12-24) [measured]

The Archive answered slowly for two reasons: its reads ran one after another, and with many open collections most of the time was the Worker's own rendering. Local D1 with the `base` seed of `scripts/measure/navigation.ts`, plus file rows, totals and one stamped document with its stored copy. A round trip is one wait for D1 or R2; reads sent together count once.

| Request | Round trips before | After | Rows before | After | ms with 40 ms added to each read, before | After |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/archive` | 10 | 2 | 1,119 | 1,119 | 502 | 171 |
| `/archive`, signed in | 11 | 3 | 1,121 | 1,121 | 687 | 240 |
| `/archive?place=us` | 10 | 3 | 92,409 | 92,409 | 550 | 206 |
| `/archive?q=object` | 14 | 4 | 28,078 | 28,078 | 889 | 344 |
| Document, published | 10 | 2 | 34 | 35 | 509 | 141 |
| Document, published, signed in | 11 | 3 | 36 | 37 | 1,329 | 266 |
| Document, not read | 9 | 2 | 22 | 28 | 1,193 | 108 |

The rows and round trips are exact. The times are single requests on a busy Mac, so only their order of size counts. SQL time stayed at 0 to 2 ms, except about 50 ms for `place=us` and 12 ms for the search. The HTML of all seven requests is the same, byte for byte.

Rendering `/archive` with 70 open collections (the fixture of `test/fixtures/collections.ts`) and instant reads took a median of 323 ms before and 16 ms after. `primaryOf` built the project's catalogue ids again for each of the 863 entries, and the world map calls it for every open collection and country. It now looks the entry up by id.

`/archive` no longer reads the last totals run, which it never showed. `test/archive.test.ts` holds the number of round trips. No cache was added.

`content-visibility: auto` was tried for the phone score and left out. Lighthouse 13.7.0 mobile, 70 open collections, saved HTML from a local server, runs interleaved, CLS 0 in every run:

| Page | Before, median (runs) | On whole sections | On the drawings' boxes |
| --- | ---: | ---: | ---: |
| Archive | 100 (10) | 97 (5) | 98 (10) |
| Take part | 98 (5) | 98 (5) | already in place |
| Progress | 99 (10) | 97 (5) | 98 (5) |

On whole sections it also changed the height of Progress by up to 368 px.

## File pagination [measured]

On 19 December 2026, `/archive/us-bluebook/28921348` returned 165,678 raw HTML bytes in production. The local test in `test/discoverability.test.ts` uses the same address with 300 one-page documents awaiting a first reading. The production document count is unknown. The local response went from 117,677 bytes to 29,374 on page one, 29,437 on page two, 29,444 on pages three through five and 29,378 on page six.

The query counts all document rows except `d000` before taking 50 in document order. Held rows keep their place without a link. The JSON-LD lists only the links on the current page. The collection totals and the file's canonical address stay the same across pages.

## Original reads at 128,733 pages [measured]

Local D1 (`wrangler` 4.169 platform proxy, no `ANALYZE`), a synthetic seed: 128,733 pages in 1,288 files of 12 open collections, 30% published (5,805 ready copies, 348,300 passages), 1% held, 263,271 events. `meta.rows_read` of each statement before the fix round and after it (`0014`'s two new indexes, `units_held` and `events_kind_id`, `copies_ready` on `(finished_at, document)`, and the query changes).

| Statement | Before | After | Plan after |
| --- | --- | --- | --- |
| Browse, open projects (shown pages now from `collection_totals.pages_scan_shown`) | 1,560,264 | 15,468 | `SEARCH files` per project, no `SCAN units` |
| Browse, shelf (three copies first, then their page reads) | 188 | 114 | `copies_ready`, `units_held` |
| Browse, facets and ready count | 56,115 | 17,415 | `SCAN copies_ready`, `units_held` probe |
| Results, a word in every passage, no filter | 19,729 | 25,998 | rowid floor over the newest 20,000 matches |
| Results, a word in every passage, a filter that matches nothing | 3,448,170 | 59,999 | same; was every match joined and probed |
| Results, a rare word | 11,610 | 4,644 | same |
| Results, search coverage | 23,224 | 6 | `events_kind_id (kind=? AND id<?)`, `copies_claim` |
| Collection, files page (eight files) | 131,412 | 1,987 | `CROSS JOIN`: `SEARCH u USING INDEX units_file (file=?)` |
| Collection, file count and newest five | 6,157 | 6,108 | unchanged |
| Document, state and pages | 137 | 137 | unchanged, plus the held probe on the pages read |
| Copy job, idle minute | 5,808 | 2 | `events_kind_id (kind=? AND id>?)`, no sort |
| Copy job, a first copy's passage delete | 348,300 | 0 | skipped: only a row copied before (`copied_at`) can have passages |
| Totals, `documents_finished` (each minute) | 56,116 | 11,611 | `units_held` probe per finished event; `kind` already led the unique `(kind, idem_key)` index, the cost was the probes into `units` |
| Totals, `documents_known` (every fifth minute) | 257,478 | 257,478 | unchanged: a grouped scan of `units` |
| Home counts, per-collection documents (every fifth minute) | 276,581 | 276,581 | unchanged: a grouped scan of `units` |
| Totals, the page counts (each minute, row 03) | 128,733 | 128,733 | unchanged |

Search now applies filters and rights within the newest 20,000 matching passages. A rare filter on a very common word can miss older passages; "Showing the newest 2,000 matching passages." still marks the cap of what is shown.

Month at 128,733 pages, with the review's traffic (1,000 Browse views, 500 results pages and 1,000 Collection views a day; every search taken at its worst):

| Reads | Rows a month |
| --- | --- |
| Browse, about 33,000 a view | 1.0 billion |
| Results, about 93,000 a view (it also runs Browse's reads) | 1.4 billion |
| Collection, about 8,100 a view | 0.24 billion |
| `documents_finished`, each minute | 0.50 billion |
| `documents_known` and the per-collection documents, every fifth minute | 4.6 billion |
| The page counts, each minute (row 03) | 5.6 billion |
| Total | about 13.4 billion, inside the 25 billion included |

Before the fix round the same traffic read about 36 billion rows a month on the Archive alone (the review's figure). The jobs not listed (registry sync, leases, publication) are unchanged by this change.

## Filtered lists at 63,703 copies (`redesign-site-navigation` D-13)

**Initial measurements before the route was built.** The `base` seed of `scripts/measure/navigation.ts` (see "The header's pill at full size" in `docs/settle-queue-cost.md`): 63,703 current ready copies, revision 1, with description columns spread over 21 sighting countries (one bad code), 51 states, 86 years (10% undated), 40 named cases plus one with a single document, and the conclusions; 637,030 passages, ten a copy, with `object` in 4 of 10. At the time of this measurement `src/discovery/membership.ts` did not exist, so the script writes D-11's place, year and case fragments itself, and adds them to `currentPublicCopy` (read from `src/discovery/fields.ts`) for the list (newest first, 50 a page) and its count, and to `searchArchive`'s statement for `q`. Rows are `meta.rows_read`; ms the median of 5 `meta.duration`, then the wall time through the platform proxy, summed over the request's statements (the Worker runs them in parallel) [measured 2026-12-18, Apple M1 under other load].

Plans: list and count `SEARCH c USING INDEX copies_ready`, then per copy the revision probe (`copies` primary key), `units_held` and the `projects` primary key; with `q`, `passages` MATCH with the rowid floor, then `copies` by primary key and the same probes.

| Request | Rows read | SQL ms (wall) |
| --- | ---: | ---: |
| `browse_pages` read (216 rows), in every request below | 216 | 0 (7) |
| Rare (`place=uy`, one document): list + count | 127,626 | 41 (65) |
| Empty (`year=1939`) | 127,622 | 38 (59) |
| Combined (`place=us-ar&year=1953&case=Case 03`, 64 documents) | 113,568 | 35 (56) |
| Common (`place=us`, 27,530 documents), page 1 | 119,181 | 47 (88) |
| Common, page 50 | 129,747 | 39 (61) |
| Rare case (one document) | 127,626 | 54 (87) |
| `q` + rare: hits + the window count | 79,998 | 29 (44) |
| `q` + empty | 79,998 | 25 (42) |
| `q` + combined: hits + window count + 5 copies | 80,033 | 25 (52) |
| `q` + common (page 50 slices the same hits in memory) | 32,706 | 14 (47) |

**Initial result for the list and count alone.** The worst filtered request reads 129,747 rows and 54 ms of SQL against D-11's 500,000 rows and 100 ms. Without `q` the list and the count read each current copy about once (no index on the description columns), so both grow with the copies: about 2 rows a copy per request. Production took 2 to 4 times this Mac's time in `add-running-totals`; at that ratio the slowest request would pass 100 ms, so the time is owed on staging. Rows carry over.

### Built Archive requests, 2026-12-19

The local Worker handled signed-out requests against the same `base` seed (63,703 copies, 637,030 passages). A wrapper around local D1 recorded every statement from the route, including the registry, totals, 207 browse rows, citation and stamp reads. It used `all()` for `first()` to collect metadata and kept the Worker's batches intact. Each row below sums `meta.rows_read` and `meta.duration` per request and reports the median of five runs. Wall time sums the local proxy calls, counting a batch once. It excludes rendering and the fixture bucket. Timings varied with machine load.

| Query on `/archive` | Cards | Rows read | SQL ms | D1 wall ms |
| --- | ---: | ---: | ---: | ---: |
| `place=us` | 50 | 92,396 | 40 | 75 |
| `place=uy` | 1 | 127,880 | 51 | 91 |
| `place=uy&year=1947` | 0 | 127,868 | 41 | 73 |
| `place=us-ar&year=1953&case=case-03` | 50 | 114,249 | 38 | 70 |
| `place=us&page=50` | 50 | 100,512 | 43 | 73 |
| `place=us&q=object` | 10 | 33,273 | 15 | 87 |
| `place=uy&q=object` | 0 | 80,455 | 23 | 61 |
| `place=uy&year=1947&q=object` | 0 | 80,455 | 24 | 60 |
| `place=us-ar&year=1953&case=case-03&q=object` | 5 | 80,545 | 40 | 185 |
| `place=us&page=50&q=object` | 10 | 33,273 | 14 | 77 |

All ten requests stayed below 130,000 rows and 100 ms of median SQL time. The rare filter read the most rows (127,880) and had the highest median (51 ms). Individual runs reached 197 ms. The collection filter counts and dataset links now use `collection_totals`, and the unfiltered total comes from the minute publication. These figures can trail ready copies by one minute-chain run. The newest public copy for the citation took seven reads in the same batch, replacing a 254,817-row grouping query.

The citation, list and count use `copies_ready`. Each statement reads the eligible project IDs once and still checks the latest ready revision and `units_held` per candidate. This brought page 50 down from 130,528 rows after removing the grouping query to 100,512. With `q`, search reads metadata for the capped matches and looks up pages and thumbnails for at most ten visible documents. The rare copy falls outside the search window. The empty test uses two valid filters because the route drops a year absent from the nightly choices.

## Archive atlas band (`redesign-site-navigation` D-9, 2026-12-19)

Local Worker responses on localhost, measured with `wc -c` and `gzip -9` on standard input. The single open collection is Project Blue Book. The five-tile fixture adds Defensa, FBI Vault, PURSUE and RG 615. The 50-card lists repeat the ten example titles with distinct document ids. Word search shows up to ten cards, so the 50-card filtered list uses the same place and year without `q`.

| Response | 1 open, bytes | Gzip | 5 open, bytes | Gzip |
| --- | ---: | ---: | ---: | ---: |
| Today, before publication | 108,647 | 17,955 | 134,652 | 21,118 |
| Full, ten documents | 116,986 | 18,946 | 143,498 | 22,385 |
| Filtered, four documents at `?place=us-nm&year=1947&q=radar` | 86,340 | 14,179 | 87,810 | 14,529 |
| Full, 50 documents | 146,914 | 19,731 | 173,684 | 23,091 |
| Filtered, 50 documents at `?place=us-nm&year=1947` | 108,816 | 12,629 | 110,383 | 13,038 |

Only the four-card filtered responses fit the 90,000-byte HTML target. The five-tile launch response fell by 10,075 bytes after shortening the map titles, rounding circle coordinates and sharing the drawing definitions. The launch test then allowed 110,000 bytes for one collection and 136,000 for five. `public/assets/archive/v5/archive.css` is 31,635 bytes (6,932 gzip), within 58,000 bytes. No new script.

The Archive reads the nightly choices once. The live list and count share the public-copy predicate and the filters. Search still checks the newest 20,000 matching passages. It also checks the committed catalogue in memory, which is the only search before the first publication. The gauges read `pages_known` and Part B's `pages_finished` from the same collection publication. Missing or stale data leaves a gap.

## Archive tile sprite (Fred NB4a, 2026-12-19)

Bytes before publication [measured], with the full committed catalogue. Gzip uses `gzip -9` on standard input. The HTML budget is 120,000 raw bytes.

| Response | Inline raw | Inline gzip | With sprite raw | With sprite gzip |
| --- | ---: | ---: | ---: | ---: |
| Saved production `/archive`, six tiles (Denmark paused) | 139,296 | 22,326 | 78,496 | 12,554 |
| Local Worker, six open | 139,773 | 22,326 | 78,973 | 12,520 |
| Local Worker, eight open | 147,564 | 23,721 | 80,836 | 12,732 |
| `/assets/archive/art/v1/tiles.svg` | — | — | 67,222 | 9,490 |
| `/assets/archive/art/v2/tiles.svg` (28 countries, decision 431) | — | — | 126,879 | 20,995 |
| `/assets/archive/art/v3/tiles.svg` (all 56 countries, decision 432) | — | — | 247,696 | 45,006 |
| `/assets/archive/art/v4/tiles.svg` (all 64 countries, decision 433) | — | — | 277,388 | 50,240 |

The saved response was replayed locally by removing the three inline definition blocks and rewriting their uses. This gave the same bytes as rerendering the Worker for all four fixtures in `test/archive.test.ts` (one, five, six and eight open). The six-collection fixture adds Denmark to the five above. The eight-collection fixture also includes Brazil and the UK. The test checks the HTML size and that every tile references a symbol in the generated file.

Run `node scripts/cover-sprite.ts --archive` after raising the version in `tileSprite`. The file includes six distinct tiles, the fallback icon, twelve country drawings and their filters and masks. Blue Book, RG 615 and FBI Vault share one tile. Sorting symbols by size groups similar drawings for compression. The saved HTML and SVG together total 22,044 gzip bytes on first load, 282 fewer than inline. The sprite is cached for a year, so later visits save 9,772 gzip bytes of HTML. No extra script or database read.

Accepted risk (review of decision 426): no test forces the version raise, so a drawing added while rebuilding `v1` in place draws nothing for returning visitors until their cached copy expires; new drawings are rare, and the rebuild command above says to raise the version first. TODO: drop the country drawings' rules (`.ci`, `.cif`, `.cw`, `.cws`, `.cb`, `.cm-t`, `.drawing-defs`), now unused on Browse, at the next `archive/v6` stylesheet.

At 390 and 1440 px in light and dark themes, headless Chrome compared all 19 symbols with the inline drawings. On paper drawings, at most 0.97% of pixels differed by more than six levels in any channel (maximum 23 of 255). The separate token-coloured shadow and mask follow decision 418.

## Owed on staging (task 8.2)

- Lighthouse mobile, INP and bytes on staging for Browse, results, Collection, File and Document, and for Review's line page with the page copy (local figures above).
- Query plans and rows read for search, including a common word, and for the Document reads.
- The `passages` index size, R2 operations and the copies' bytes after the operator reloads the staging slice with copies.
- The staging FTS5 probe. FTS5 with `unicode61 remove_diacritics 2` was checked only in local D1 and in the Workers test pool.
