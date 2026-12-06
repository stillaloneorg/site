Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. Tests are written first and recorded red.

## 1. Fixtures

- [ ] 1.1 Add `test/fixtures/scans/dk-forsvaret-del-2-p10.pdf` (`pdfseparate -f 10 -l 10` of Forsvaret's `side100-199` file, 10,322 bytes; check its SHA-256 against the rights record's source file first)
- [ ] 1.2 `scripts/load-scans-fixtures.ts`: `fixturePdf` gains a stencil page kind (an all-white CCITT G4 mask, an optional white 1×1 image, a chosen placement turn, a chosen `/Rotate` and a portrait media box)

## 2. Tests (red on `main`)

- [ ] 2.1 The real page: the dry run neither refuses nor flags it; `--apply` stores a 2482×3510 PNG matching the mask turned and inverted in at least 99.9% of its pixels (decoded with `sharp`), with its fingerprint in the list and its page and small copies made; a repeat uploads nothing
- [ ] 2.2 Synthetic stencils turned 90°, turned 270° and unturned on a `/Rotate 90` page are accepted, each stored at the mask's pixel size laid along the displayed page
- [ ] 2.3 Refusals unchanged: a stencil covering half the page, a stencil beside a JPEG, and a JPEG turned on a portrait page, each with today's message and no request
- [ ] 2.4 A stencil page with a drawn box is flagged; listed as checked, it loads

## 3. Loader

- [ ] 3.1 `inspectImages`: recognise a stencil page (design D-1) and return, per page, whether it is one with its render size
- [ ] 3.2 `readSource`: for a shown stencil page, store the `pdftoppm -png -aa no -aaVector no` render at that size (design D-2) instead of the `pdfimages` file
- [ ] 3.3 `visibleDrawing` and `renderChecks`: the stencil-page rule of design D-3

## 4. Close

- [ ] 4.1 Dry run of the four Danish files on staging, without `--apply`: del-1 and del-3 report their pages with no refusal or flag; del-2 and del-4 stop on the pages named in the proposal, unless Fred chose (b)
- [ ] 4.2 `README.md` and `docs/decisions.md`: one line each for stencil pages
- [ ] 4.3 `npm run typecheck`, `node --test scripts/load-scans-test.ts`, `npm test`, `openspec validate accept-stencil-scans --strict` and `scripts/check-signoff.sh` green
