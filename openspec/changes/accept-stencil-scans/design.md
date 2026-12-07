## Context

`inspectImages` in `scripts/load-scans.ts` reads `pdfinfo` page sizes and `pdfimages -list`. It refuses a page unless the page has exactly one embedded image of type `image`, encoded as JPEG, Flate or CCITT, whose extent covers the page within 3% along the page's axes. `readSource` then stores, as each shown page's scan, the file that `pdfimages -j -png` writes for that image. `renderChecks` flags a page whose `pdftocairo -svg` output draws anything visible besides one image. `displayCopies` renders the page and small copies from the PDF with `pdftoppm`.

Forsvaret's pages are a turned white 1×1 image plus a turned black CCITT stencil (see the proposal). Poppler's SVG of such a page draws two things, in this order:

1. The 1×1 image: a `<use>` of a 1×1 `<image>` (`#source-5`) inside a clip group.
2. The stencil: a `<rect>` filled with the fill colour inside `<g mask="url(#mask-0)">`. The `<mask>` in `<defs>` holds one `<use>` of the 3510×2482 `<image>` (`#source-8`).

## Goals / Non-Goals

- Goal: load every shown page of the four Danish files as `shown`, upright and black on white, with every other refusal unchanged (option (b), decided).
- Non-goals:
  - several images on a page;
  - colour or Flate stencils, and soft masks;
  - 1-bit output;
  - checking where an image sits on the page.

## Decisions

### D-1 Which pages are stencil pages

Before the existing per-row loop, `inspectImages` groups the `pdfimages -list` rows by page. It counts rows, not object IDs. An inline image prints `[inline]` as one token, so today's `columns.slice(10, 12)` is not an object ID for it.

A page is a stencil page when its rows are exactly one of these:

- two rows, in this order: one `image` row of 1×1 pixels, with an encoding the loader already accepts (`image`, `jpeg` or `ccitt`), then one `stencil` row encoded `ccitt`. Both rows must cover the page within 3% under the same axis pairing, tried direct then swapped, so a near-square page cannot settle on a pairing only the stencil passes;
- one `stencil` row encoded `ccitt` that covers the page under either pairing, or fits inside it: `across` and `down` at most 103% of the page's sides under either pairing.

Covering is checked under two axis pairings. The direct pairing compares `(across, down)` against `(width, height)`. The swapped pairing compares it against `(height, width)`. Here `across = width / x-ppi * 72`, as today.

`pdfimages` measures the ppi along the image's own axes, so a turned placement shows up as the swapped pairing. A page `/Rotate` of 90 or 270 keeps the image along the media box, so it passes the direct pairing.

Every other page goes through today's loop unchanged, with its checks in their order and its first message. This covers a lone stencil larger than its page, a 1×1 image with a stencil that does not cover the page, a stencil beside another image, a non-CCITT stencil and a turned JPEG. The 3% tolerance does not change.

Alternative rejected: decoding polarity and turn from the content stream, then rotating and inverting the `pdfimages` mask. That gives a lossless copy of the samples but needs a PDF parser the loader does not have. The render is poppler's own reading of the same operators.

### D-2 The stored scan of a stencil page

For each shown stencil page whose stencil covers the page, the loader runs `pdftoppm -f p -l p -png -aa no -aaVector no -cropbox -singlefile -scale-to-x W -scale-to-y H` on the source PDF. `-cropbox` renders the box `pdfinfo` measured (equal to the media box on every Danish page). Poppler 26.06.0 exits 0 on a damaged CCITT stream and paints it blank, so any output on its stderr refuses the page; the four Danish files render with an empty stderr. `W×H` is the mask's `width×height`, swapped when D-1 matched the swapped pairing. For a lone stencil that only fits inside the page, it runs the same command with `-r R` instead of the scale, where `R` is the larger of the stencil's two ppi: the whole page at the scan's resolution, margins white. `pdfimages` cannot tell which way such a stencil is turned, and its two ppi are equal on every Danish page, so the larger one is used. `/Rotate` is not read. Poppler 26.06.0 applies `-scale-to-x/-y` in the unrotated media box and turns the output by `/Rotate` itself. Measured on 8×16 pt synthetic pages:

| Page | Requested | Output |
| --- | --- | --- |
| `/Rotate 90` | 8×16 | 16×8 |
| `/Rotate 0`, turned placement | 16×8 | 16×8 |

The PNG is the page's scan. Its SHA-256 goes into `sha256`. The repeated-page report and the stored-object checks use it as they use any scan fingerprint.

Without anti-aliasing, a mask that covers the page lands on the output grid almost sample for sample: 0.02% of pixels differ on del-2 page 1. The fill colour and the 1×1 image's colour come through as drawn, so a gray or coloured fill is kept, not forced to black.

**Checked-copy behaviour.** The bytes depend on poppler's renderer. Two renders of a page with the same poppler are byte-identical (measured twice on del-2 page 10). A reload whose render gives different bytes, after a poppler upgrade, meets the existing stop "The saved scan differs. Nothing was replaced." when the loader reaches that object. The loader checks stored objects one at a time while uploading, so missing pages before it may already be uploaded. The differing object is never replaced. The same holds today for `pdfimages`' PNG output of Flate and CCITT pages. Risk accepted: reload with the poppler of the first load, and record its version in the run notes. A page flagged by the render check can still be uploaded when the inventory lists it as checked, unchanged.

### D-3 Render check

`visibleDrawing` gets a stencil-page flag. When it is set, the visible drawing must be exactly these, in order:

1. One `<use>` of an `<image>` defined as 1×1, on a page that has the 1×1 image, and nothing on a lone-stencil page.
2. One `<rect>` with exactly one enclosing `<g mask="url(#id)">`, where the `<mask id>` holds a single `<use>` of an `<image>` of the stencil's pixel size and nothing else. A masked `<path>` or glyph, a second mask around the fill, and a visible `<use>` of anything but an image flag the page.

Anything missing, repeated or out of order flags the page. So does any other visible `path`, `rect`, glyph `use` or image `use`, and any extra drawing inside that mask. Pages without the flag are checked exactly as today. Painting order matters because a 1×1 image painted after the stencil would cover it. Such a page is already refused by D-1, because `pdfimages -list` lists images in painting order; the render check keeps the order rule for drawing that `pdfimages` does not list.

### D-4 Only shown pages are refused

`inspectImages` keeps refusing at once what concerns the whole file: no valid page count, or a `pdfimages` row outside the pages. For each page it returns either the page's scan or the refusal today's checks would give for that page, in today's order. `readSource` raises a page's refusal only when the page's effective scan is `shown`, after the page count and holds are applied, so a held page, a `holder_link` page or a `none` page with an unsupported image no longer stops the row. The first shown page with a refusal gives the message, as the first refused page does today when every page is shown. Pages that are not shown get no scan, no render check and no display copy, as today.

### D-5 Tests

- **One real page as a fixture.** `test/fixtures/scans/dk-forsvaret-del-2-p10.pdf` is 10,322 bytes, made by `pdfseparate -f 10 -l 10` from Forsvaret's `-flv_ufo_materiale_side100-199-.pdf`, whose SHA-256 is in the rights record. It is near blank, with 1,668 nonwhite pixels out of 8,711,820, so a match percentage cannot tell it from a white page. The test therefore checks:
  - the PNG is 2482×3510;
  - with the origin at the top left, the 32×32 patch at (1280, 544) holds ink (233 black pixels measured);
  - the patch at the opposite corner position, (1170, 2934), is white (0 measured).
- **One real page is not kept as a fixture for the smaller lone stencil.** Those Danish pages are forms with names on them. A synthetic stencil half the page's size covers that case.

  This fixes both polarity and the quarter turn. The pixels are decoded with the `sharp` already reached through Wrangler. A pinned SHA-256 is not used, so a poppler upgrade on CI cannot fail an unrelated test.
- **Synthetic stencils from `fixturePdf`.** An all-white CCITT G4 mask is one `1` bit per row plus the end-of-block code. Poppler 26.06.0 lists and renders it, checked in the scratchpad for a turned 90°, a turned 270°, a `/Rotate 90` page, a turned placement on a `/Rotate 90` page and a mask half the page. A portrait media box with a landscape mask exercises the swap.
- **Drawing inside the mask** cannot be made from a CCITT stencil in a PDF, so `visibleDrawing` is exported and checked on the real page's SVG with a path added inside its mask.
