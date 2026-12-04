# Archive and Document pages: sizes, reads and cost

Row 16, `add-archive-and-document-pages`. Figures are tagged [measured] or [estimated]. MB and KB are decimal. Staging figures are owed until the build reaches staging (task 8.2): this build made no staging deploy, no remote migration and no upload.

## Catalogue

| Item | Result |
| --- | --- |
| `src/archive/catalogue.json` (release of 2026-11-29) | 375,584 bytes raw, 82,826 gzip [measured]; the design estimated about 254 KB |
| Primaries | 676 in 56 country codes; 657 in the nine drawn holder kinds [measured] |
| Tier totals | measured 145,642, stated 159,085, claimed 35,049 pages, equal to the release's per-country totals [measured] |

The file is bundled with the Worker and never sent whole to a browser.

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

| File | Raw | gzip | Design estimate |
| --- | --- | --- | --- |
| `public/assets/archive/v1/archive.css` (Archive, Collection, File and Document) | 50,822 B [measured] | 9,689 B | about 14 KB raw, 4 KB gzip |
| `public/assets/archive/v1/archive.js` (Archive, Collection and File) | 5,986 B [measured] | 1,881 B | about 5 KB raw, 2 KB gzip |
| `public/assets/archive/v1/document.js` (Document) | 10,889 B [measured] | 3,246 B | none stated |

The stylesheet is above the design's estimate; the budget is the Lighthouse result below, and splitting the file waits for a measured miss (decision 211).

## Lighthouse mobile, local [measured]

Lighthouse 13.7.0, mobile form factor, simulated throttling, headless Chrome, on this Mac (2026-12-04). The Archive pages come from `wrangler dev --local` with invented data; the Review line pages are the Worker's rendered HTML for a waiting line, served with the repository's assets and a 169,227-byte page copy as the scan. These are not the staging figures the design asks for (task 8.2).

| Page | Performance | LCP | CLS | TBT | Bytes |
| --- | --- | --- | --- | --- | --- |
| Review line, signed out, page copy | 98 | 2.3 s | 0 | 0 ms | 305,321 |
| Review line, signed in, page copy | 98 | 2.3 s | 0 | 0 ms | 306,598 |
| Browse `/archive` | 100 | 1.2 s | 0 | 0 ms | 169,248 |
| Results `/archive?q=objeto` | 100 | 0.9 s | 0 | 0 ms | 141,324 |
| Collection | 100 | 0.9 s | 0 | 0 ms | 128,697 |
| File | 100 | 0.9 s | 0 | 0 ms | 128,418 |
| Document, finished (3 runs) | 100 | 1.1 to 1.2 s | 0 | 0 ms | 325,721 |
| Document, read once (2 runs) | 99 to 100 | 1.1 to 1.8 s | 0 | 0 ms | 299,699 |
| Document, English (UK project) | 100 | 1.1 s | 0 | 0 ms | 324,216 |

Before the first scan got `fetchpriority="low"`, two of five Document runs missed the LCP limit: 96 with 2.7 s and 95 with 2.9 s. In those runs the largest paint was the title, and the 169 KB scan competed with the fonts in Lighthouse's simulation. On a phone with scripts on, that scan sits in a closed sheet anyway. The image stays eager, as the design asks (Performance: "the first scan eager"), only at low priority; test D28 holds it.

Both Review line pages meet the budget with the page copy, so the P204 exception is removed (decision 212). Accessibility on the published Document is 93: the "Finished" chip's text and background tokens give a contrast of 3.42 against 4.5 (the drawing's colours); the reader's line-number links are 26 by 22 px and the settled dot 10 by 14 px against 24 by 24; the reader tables have no header cells. All three come from the approved drawing and are left for the integrator.

## Reads per view

| View | D1 | R2 |
| --- | --- | --- |
| Collection | the guard, one totals row, one count and one grouped query for the eight files, the five newest copies [counted from `src/archive/collection.tsx`] | 0 |
| File | the guard and one grouped query for the file's documents [counted] | 0 |
| Line address | the guard, one unit read and the document's state; one R2 read only for a published document with a ready copy [counted] | 0 or 1 |

## Owed on staging (task 8.2)

- Lighthouse mobile, INP and bytes on staging for Browse, results, Collection, File and Document, and for Review's line page with the page copy (local figures above).
- Query plans and rows read for search, including a common word, and for the Document reads.
- The `passages` index size, R2 operations and the copies' bytes after the operator reloads the staging slice with copies.
- The staging FTS5 probe. FTS5 with `unicode61 remove_diacritics 2` was checked only in local D1 and in the Workers test pool.
