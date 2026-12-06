Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Tests are written first and recorded red.

## 1. Fixtures

- [ ] 1.1 Add `test/fixtures/scans/dk-forsvaret-del-2-p10.pdf`. Make it with `pdfseparate -f 10 -l 10` from Forsvaret's `side100-199` file (10,322 bytes), after checking that file's SHA-256 against the rights record.
- [ ] 1.2 `scripts/load-scans-fixtures.ts`: give `fixturePdf` a stencil page kind, with these parts:
  - an all-white CCITT G4 mask, or a Flate one for the refusal;
  - a white 1×1 image, optional and painted before or after the mask;
  - a chosen placement turn and a chosen `/Rotate`;
  - a portrait media box;
  - optional extra drawing, on the page or inside the mask.

## 2. Tests (red on `main`)

- [ ] 2.1 The real page:
  - the dry run neither refuses nor flags it;
  - `--apply` stores a 2482×3510 PNG that holds ink in the 32×32 patch at (1280, 544) and is white at (1170, 2934), decoded with `sharp`;
  - its fingerprint is in the list, and its page and small copies are made;
  - a repeat uploads nothing.
- [ ] 2.2 These synthetic stencil pages are accepted, each stored at the mask's pixel size laid along the displayed page:
  - turned 90°;
  - turned 270°;
  - unturned on a `/Rotate 90` page;
  - turned 90° on a `/Rotate 90` page.
- [ ] 2.3 These are refused with today's message and no request:
  - a lone stencil;
  - a stencil covering half the page;
  - a Flate stencil;
  - a stencil beside a JPEG;
  - a JPEG turned on a portrait page.
- [ ] 2.4 Each of these is flagged by the dry run, refused by an unchecked `--apply`, and loaded when listed as checked:
  - a stencil page with a drawn box;
  - drawing inside the mask;
  - the 1×1 image painted after the stencil.

## 3. Loader

- [ ] 3.1 `inspectImages`: recognise a stencil page before the existing loop (design D-1), and return for each page whether it is a stencil page and its render size.
- [ ] 3.2 `readSource`: for a shown stencil page, store the `pdftoppm -png -aa no -aaVector no` render at that size (design D-2) instead of the `pdfimages` file.
- [ ] 3.3 `visibleDrawing` and `renderChecks`: apply the stencil-page sequence of design D-3.

## 4. Close

- [ ] 4.1 Dry-run each Danish file separately on staging, without `--apply`. del-1 and del-3 should report no refusal and no flag. del-2 should stop at page 33 and del-4 at page 34, unless Fred chose (b).
- [ ] 4.2 `README.md` and `docs/decisions.md`: one line each for stencil pages.
- [ ] 4.3 `npm run typecheck`, `node --test scripts/load-scans-test.ts`, `npm test`, `openspec validate accept-stencil-scans --strict` and `scripts/check-signoff.sh` are green.
