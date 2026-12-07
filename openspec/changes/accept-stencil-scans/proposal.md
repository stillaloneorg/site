## Why

Fred decided to host our own copies of Forsvaret's Danish UFO files at launch (decision 518b, 2026-12-06). The loader refuses all four PDFs. Its production dry run stops at `row 1 (del-1): page 1: image does not cover its page within 3%`.

Measured with poppler 26.06.0 (`pdfimages -list`, `pdfinfo`, the page content stream):

- 332 of the 339 pages draw one 1×1 inline gray image of value 255 (white) stretched over the page, then set the fill to black (`0 g`) and draw a 3510×2482 CCITT G4 **stencil** mask (`/ImageMask true`) at 300 ppi over the whole page. Both images are placed turned a quarter (`0 7013 -4958 0 …` in the content stream). The A4 page itself is portrait with `/Rotate 0`. These pages carry no fonts and no other drawing.
- `scripts/load-scans.ts` (`inspectImages`) refuses each such page three ways: the 1×1 image does not cover the page along the page's axes, a `stencil` is not an accepted type, and the stencil would fail the same cover test because it is turned.
- Its existing extraction would also be wrong for a stencil: `pdfimages -png` writes the mask's samples, white on black and lying on its side (98.7% of the pixels of del-2 page 1 are black).

## What Changes

1. **A stencil page is accepted.** A PDF page whose images are exactly one 1×1 image followed by one CCITT stencil mask is accepted when each covers the page within 3% with its axes along the page's or turned a quarter. The turn can come from the placement or from a 90° or 270° page `/Rotate`. A page whose only image is one CCITT stencil is accepted when the stencil covers the page in the same way or fits inside it, overrunning neither side by more than 3%. Any other sequence of images goes through today's checks in today's order.
2. **Its scan is the page rendered at the mask's own resolution.** The loader stores, as that page's scan, the PNG that `pdftoppm -png -aa no -aaVector no` renders. A stencil that covers the page is rendered at exactly the mask's pixel size (width and height swapped when the placement is turned in the unrotated page box; `pdftoppm` applies `/Rotate` itself). A smaller lone stencil is rendered as the whole page, margins included, at the mask's resolution (`-r`, the larger of its two ppi). The page then reads upright, with the painted samples in the fill colour over the 1×1 image's colour or the white page: black on white for Forsvaret. On del-2 page 1 the render differs from the raw mask, turned and inverted, in 1,838 of 8,711,820 pixels (0.02%). The list's `sha256` is that PNG's fingerprint. The display copies are made from the PDF as today.
3. **The render check sees one image.** On a stencil page, poppler's SVG must draw exactly the 1×1 image first, when the page has one, and then one fill rectangle whose mask draws only the stencil image. Anything missing, repeated, out of that order or added flags the page. A page listed as checked in the inventory still passes, as today.
4. **Only shown pages are inspected.** A page whose effective scan permission is not `shown` (held, `holder_link` or `none`) is not refused for its images, because none of them is stored. Shown pages are refused as today, with today's messages. This covers the held JPEG on del-4 page 37.
5. Every other refusal stays: a lone stencil larger than its page, a 1×1 image with a stencil that does not cover the page, a stencil beside any other image, a stencil not encoded as CCITT, a non-stencil image turned on its page, and every existing message.

With these rules all four Danish files load as `shown`: del-2 pages 33, 84, 89 and 92 and del-4 pages 34 and 36 are lone CCITT stencils at 79 to 101 ppi covering about 56% of the page, and del-4 page 37 is held.

## Not done

- 1-bit PNG output. `pdftoppm -png` writes 8-bit RGB: 210 KB for del-1 page 1 against 135 KB for the mask's own PNG. That is about 50 MB for Denmark, under $0.001 a month at $0.015 per GB-month. Writing 1-bit PNG needs our own encoder, because poppler 26.06.0's `pdftoppm -png` ignores `-mono` and `-gray`.
- Any other format or layout: a colour or Flate stencil, a soft mask, several images on a page, or a page with drawing besides its scan.
- Where an image sits on the page. `pdfimages -list` gives scale, not position, so a page-sized image moved off the page edge passes the cover test today for every encoding. This change keeps that gap for stencils, and a smaller lone stencil is only checked to fit, not placed. The risk is rare and visible in the copy, so it is recorded here and not fixed.
- The direction of an image's axes. `pdfimages -list` gives each axis's length, not its direction, so a lone stencil larger than the page along one side can pass the fit test in the other pairing, and a tilted stencil can pass. The stored scan is poppler's render of the page as it displays, so such a page is stored exactly as the holder's page shows it, cropped or tilted. Checking the placement needs a content-stream parser the loader does not have; the risk is rare and visible in the copy, so it is recorded and not fixed (Codex review, finding 3).
- A lower bound on a lone stencil's size. A small stencil on an otherwise empty page is stored with the page; any other drawing on that page is flagged by the render check.

## Decision

The open question was answered **(b)** by the integrator under Fred's pre-approval P336(b) and decision 518b: also accept a lone CCITT stencil smaller than its page, stored by the same render, and do not inspect pages whose scan is not shown.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `scan-storage`: "Scans are loaded with fingerprints, once" names the rendered scan of a stencil page.
- `collection-onboarding`: adds "Stencil pages".

`collection-onboarding` is unarchived on `main` (`add-collection-onboarding`). As in `fix-blue-book-trial-findings`, the added requirement stands beside that change until the housekeeping archive.

## Impact

- `scripts/load-scans.ts`: `inspectImages` (page rule, stored scan, per-page refusals), `visibleDrawing` (render check) and the PDF branch of `readSource` (only shown pages refused).
- `scripts/load-scans-fixtures.ts`: a one-page `stencilPdf` beside `fixturePdf`, sharing its PDF writer. The test builds an all-white G4 mask, one bit per row, so no image file is needed.
- `test/fixtures/scans/dk-forsvaret-del-2-p10.pdf`: one real page, 10,322 bytes (`pdfseparate` of del-2 page 10, holder page 109). It is a near-blank page with a few specks, so it holds no names or text. Its stencil is 3,215 bytes.
- `scripts/load-scans-test.ts`: the tests in `tasks.md`.
- The Worker, the database, the page-list format and the validator are unchanged. A stencil scan is a PNG, and PNG is already served.
- Load time: about 1.1 s per page to render. That is about 6 minutes for Denmark's 316 shown pages on one core, in the dry run as in the apply.
