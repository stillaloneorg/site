## ADDED Requirements

### Requirement: Stencil pages
The loader SHALL treat a PDF page as a stencil page when its embedded images are exactly one image of 1×1 pixels followed by one stencil mask encoded as CCITT, both covering the page within 3% with their axes along the page's or turned a quarter, or exactly one stencil mask encoded as CCITT that covers the page so or fits inside it within 3%. A turned placement and a page rotated by 90° or 270° SHALL both pass. For a shown stencil page the loader SHALL store, as the page's scan, the PNG of the page rendered without anti-aliasing: at the mask's pixel size, laid along the displayed page, when the stencil covers the page, and otherwise as the whole page at the stencil's resolution. The scan SHALL show the page upright, with the mask's painted samples in the fill colour over the 1×1 image's colour or the white page. The render check SHALL accept on a stencil page only the 1×1 image, when the page has one, followed by one fill whose mask draws only the stencil, and SHALL flag anything missing, repeated, out of that order or added. Every other page SHALL go through the existing checks in their existing order. A lone stencil larger than its page, a 1×1 image with a stencil that does not cover the page, a stencil beside any other image, a stencil not encoded as CCITT and a non-stencil image turned on its page SHALL stay refused with the existing messages. The loader SHALL refuse a page for its images only when the page's effective scan permission is `shown`.

#### Scenario: A Forsvaret page loads black on white and upright
- **GIVEN** the fixture page from Forsvaret's del-2 (page 10): a white 1×1 image and a 3510×2482 CCITT stencil, both turned a quarter on a portrait A4 page with no page rotation
- **WHEN** the loader runs a dry run and then `--apply` with it as a shown page
- **THEN** the dry run neither refuses nor flags the page
- **AND** the stored scan is a 2482×3510 PNG whose 32×32 patch at (1280, 544), from the top left, holds ink and whose patch at (1170, 2934) is white, with its SHA-256 in the list and its page and small copies made
- **AND** a repeated `--apply` uploads nothing

#### Scenario: Quarter turns and rotated pages are accepted
- **WHEN** a 1×1 image and a stencil cover a portrait page turned 90°, turned 270°, unturned on a page with `/Rotate 90`, or turned 90° on a page with `/Rotate 90`
- **THEN** the loader accepts each page and stores a PNG of the mask's pixel size laid along the displayed page

#### Scenario: A smaller lone stencil is stored with its page
- **WHEN** a page's only image is a CCITT stencil half the page's size
- **THEN** the loader accepts the page and stores the whole page rendered at the stencil's resolution

#### Scenario: A page that is not shown is not refused for its images
- **GIVEN** a file whose page 2 holds a JPEG turned a quarter on a portrait page
- **WHEN** the loader runs with page 2 held and page 1 shown
- **THEN** it neither refuses the row nor uploads page 2

#### Scenario: Other layouts stay refused
- **WHEN** a shown page holds a lone stencil larger than the page, a 1×1 image with a stencil covering half the page, a 1×1 image with a stencil not encoded as CCITT, a stencil beside a JPEG, or a JPEG turned a quarter on a portrait page
- **THEN** the loader refuses the row with the same message it gives today and uploads nothing

#### Scenario: Extra drawing on a stencil page is flagged
- **WHEN** a stencil page also draws a filled box, draws inside the stencil's mask, or paints the 1×1 image after the stencil
- **THEN** the dry run flags the page, and `--apply` refuses it until it is held or listed as checked
