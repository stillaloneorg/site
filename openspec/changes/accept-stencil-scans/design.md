## Context

`inspectImages` in `scripts/load-scans.ts` reads `pdfinfo` page sizes and `pdfimages -list`. It refuses a page unless the page has exactly one embedded image of type `image`, encoded as JPEG, Flate or CCITT, whose extent covers the page within 3% along the page's axes. `readSource` then stores, as each shown page's scan, the file that `pdfimages -j -png` writes for that image. `renderChecks` flags a page whose `pdftocairo -svg` output draws anything visible besides one image. `displayCopies` renders the page and small copies from the PDF with `pdftoppm`.

Forsvaret's pages are a turned white 1×1 image plus a turned black CCITT stencil (see the proposal). In poppler's SVG of such a page, the 1×1 image is a `<use>` of a 1×1 `<image>` inside a clip group. The stencil is a `<rect>` filled with the fill colour inside a `<g mask="url(#mask-0)">`, whose `<mask>` in `<defs>` uses the 3510×2482 image.

## Goals / Non-Goals

- Goal: load every full-page stencil page of the four Danish files as `shown`, upright and black on white, with every other refusal unchanged.
- Non-goal: lone stencils smaller than their page, several images on a page, colour or Flate stencils, soft masks, or 1-bit output. Option (b) of the proposal's open question covers the first.

## Decisions

### D-1 Which pages are stencil pages

A page is a stencil page when its `pdfimages -list` rows are exactly one `stencil` row encoded `ccitt` and at most one `image` row of 1×1 pixels. Each of those rows must cover the page within 3% with either axis pairing: `(across, down)` against `(width, height)` or against `(height, width)`, where `across = width / x-ppi * 72` as today. `pdfimages` measures the ppi along the image's own axes, so a turned placement shows up as the swapped pairing. A page `/Rotate` of 90 or 270 keeps the image along the media box, so it passes the direct pairing.

The 3% tolerance, the "multiple embedded images" check for other pages and the accepted encodings for `image` rows do not change. A `stencil` row on a page that is not a stencil page keeps the refusal `unsupported stencil encoding …`. A non-stencil image passes only the direct pairing, as today.

Alternative rejected: decoding polarity and turn from the content stream, then rotating and inverting the `pdfimages` mask. That gives a lossless copy of the samples but needs a PDF parser the loader does not have. The render is poppler's own reading of the same operators.

### D-2 The stored scan of a stencil page

For each shown stencil page, the loader runs `pdftoppm -f p -l p -png -aa no -aaVector no -scale-to-x W -scale-to-y H` on the source PDF. `W×H` is the mask's `width×height`, swapped when the mask lies across the displayed page. It lies across when exactly one of these holds: the swapped pairing matched, or the page's `/Rotate` (from `pdfinfo -f 1 -l <n>` `Page n rot:`) is 90 or 270. The PNG is the page's scan. Its SHA-256 goes into `sha256`, and the repeated-page report and the stored-object checks use it as they use any scan fingerprint.

Without anti-aliasing, a mask that covers the page lands on the output grid almost sample for sample (0.02% of pixels differ on del-2 page 1). The fill colour and the 1×1 image's colour come through as drawn, so a gray or coloured fill is kept, not forced to black.

**Checked-copy behaviour.** The bytes depend on poppler's renderer. Two renders of a page with the same poppler are byte-identical (measured twice on del-2 page 10). A reload that renders different bytes, after a poppler upgrade, meets the existing stop "The saved scan differs. Nothing was replaced." before anything is written. The same holds today for `pdfimages`' PNG output of Flate and CCITT pages. Risk accepted: reload with the poppler of the first load, recorded in the run notes. A page flagged by the render check can still be uploaded when the inventory lists it as checked, unchanged.

### D-3 Render check

`visibleDrawing` gets a stencil-page flag. When it is set, one `<rect>` whose nearest enclosing `<g>` carries a `mask` attribute is counted as the page's image, and a `<use>` of an `<image>` defined as 1×1 is not counted. Every other visible `path`, `rect`, glyph `use` or image `use` counts as before, so a box drawn on a stencil page, a second masked fill or a second image flags it.

### D-4 Tests

- One real page as a fixture: `test/fixtures/scans/dk-forsvaret-del-2-p10.pdf`, 10,322 bytes, made by `pdfseparate -f 10 -l 10` from Forsvaret's `-flv_ufo_materiale_side100-199-.pdf`, whose SHA-256 is in the rights record. It is near blank with a few specks near the top, so orientation can still be checked.
- Synthetic stencils from `fixturePdf`: an all-white CCITT G4 mask is one `1` bit per row plus the end-of-block code, which poppler 26.06.0 reads and renders (checked in the scratchpad for a turned 90°, a turned 270°, a `/Rotate 90` page and a mask half the page). A portrait media box with a landscape mask exercises the swap.
- The expected stored PNG for the real page is checked by its pixels, decoded with the `sharp` already reached through Wrangler, not by a pinned SHA-256. A poppler upgrade on CI must not fail an unrelated test.

## Risks / Trade-offs

- Poppler-dependent bytes, covered by D-2's stop.
- About 1.1 s per page to render a 2482×3510 page on this Mac. A batch is CPU-bound for minutes, not hours.
- RGB PNG is larger than 1-bit (D-2, proposal "Not done").
