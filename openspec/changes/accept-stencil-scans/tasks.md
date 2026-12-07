Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Tests are written first and recorded red.

## 1. Fixtures

- [x] 1.1 Add `test/fixtures/scans/dk-forsvaret-del-2-p10.pdf`. Make it with `pdfseparate -f 10 -l 10` from Forsvaret's `side100-199` file (10,322 bytes), after checking that file's SHA-256 against the rights record.
- [x] 1.2 `scripts/load-scans-fixtures.ts`: a one-page `stencilPdf` sharing `fixturePdf`'s PDF writer, with these parts:
  - an all-white CCITT G4 mask, or a Flate one for the refusal, and an optional JPEG beside it;
  - a white 1×1 inline image, optional and painted before or after the mask;
  - a chosen placement and a chosen `/Rotate`;
  - a portrait media box;
  - optional extra drawing on the page.

## 2. Tests (red on `main`)

- [x] 2.1 The real page:
  - the dry run neither refuses nor flags it;
  - `--apply` stores a 2482×3510 PNG that holds ink in the 32×32 patch at (1280, 544) and is white at (1170, 2934), decoded with `sharp`;
  - its fingerprint is in the list, and its page and small copies are made;
  - a repeat uploads nothing.
- [x] 2.2 These synthetic stencil pages are accepted, each stored at the mask's pixel size laid along the displayed page:
  - turned 90°;
  - turned 270°;
  - unturned on a `/Rotate 90` page;
  - turned 90° on a `/Rotate 90` page;
  - a lone stencil covering the page;
  - a lone stencil half the page's size, stored as the whole page at the stencil's ppi.
- [x] 2.3 These are refused with today's message and no request:
  - a lone stencil larger than its page;
  - a 1×1 image with a stencil covering half the page;
  - a Flate stencil;
  - a stencil beside a JPEG;
  - a JPEG turned on a portrait page;
  - the 1×1 image painted after the stencil (`pdfimages` lists it second, so the page is not a stencil page).
- [x] 2.4 Each of these is flagged by the dry run; the first is also refused by an unchecked `--apply` and loaded when listed as checked:
  - a stencil page with a drawn box;
  - drawing inside the mask (exported `visibleDrawing` on the real page's SVG).
- [x] 2.5 A page that would be refused loads when it is not shown: a held turned JPEG in a file whose other page is shown, dry run and `--apply`.

## 3. Loader

- [x] 3.1 `inspectImages`: recognise a stencil page before the existing checks (design D-1), and return for each page its scan (file name, or stencil render arguments) or its refusal (design D-4).
- [x] 3.2 `readSource`: refuse only shown pages; for a shown stencil page, store the `pdftoppm -png -aa no -aaVector no` render (design D-2) instead of the `pdfimages` file.
- [x] 3.3 `visibleDrawing` and `renderChecks`: apply the stencil-page sequence of design D-3.

## 4. Close

- [x] 4.1 Dry-run the four Danish files with `--env production`, without `--apply`, from the inventory with local sources. None is refused; record the `upload` and `requests` lines and any flagged page.
- [x] 4.2 `README.md` and `docs/decisions.md`: one line each for stencil pages.
- [x] 4.3 `npm run typecheck`, `node --test scripts/load-scans-test.ts`, `npm test`, `openspec validate accept-stencil-scans --strict` and `scripts/check-signoff.sh` are green.
