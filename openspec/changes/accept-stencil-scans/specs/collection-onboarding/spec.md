## ADDED Requirements

### Requirement: Stencil pages
The loader SHALL treat a PDF page as a stencil page when its only embedded images are one stencil mask encoded as CCITT and at most one image of 1×1 pixels, and each of them covers the page within 3% with its axes along the page's or turned a quarter. A turned placement and a page rotated by 90° or 270° SHALL both pass. For a shown stencil page the loader SHALL store, as the page's scan, the PNG of the page rendered without anti-aliasing at the mask's pixel size, its width and height swapped when the mask lies across the displayed page. The scan SHALL show the page upright, with the mask's painted samples in the fill colour over the 1×1 image's colour, or over white when there is none. The render check SHALL count the stencil and its 1×1 image as the page's one image and SHALL flag any other visible drawing as before. Every other page SHALL meet the existing rule. A stencil that does not cover its page, a stencil beside any other image, a stencil not encoded as CCITT and a non-stencil image turned on its page SHALL stay refused with the existing messages.

#### Scenario: A Forsvaret page loads black on white and upright
- **GIVEN** the fixture page from Forsvaret's del-2 (page 10): a 3510×2482 CCITT stencil and a white 1×1 image, both turned a quarter on a portrait A4 page with no page rotation
- **WHEN** the loader runs a dry run and then `--apply` with it as a shown page
- **THEN** the dry run neither refuses nor flags the page
- **AND** the stored scan is a 2482×3510 PNG, black on white and upright, matching the mask turned a quarter and inverted in at least 99.9% of its pixels, with its SHA-256 in the list and its page and small copies made
- **AND** a repeated `--apply` uploads nothing

#### Scenario: Both quarter turns and a rotated page are accepted
- **WHEN** a stencil covers a portrait page turned 90°, turned 270°, or unturned on a page with `/Rotate 90`
- **THEN** the loader accepts each page and stores a PNG of the mask's pixel size laid along the displayed page

#### Scenario: Other layouts stay refused
- **WHEN** a page holds a stencil covering half of it, a stencil beside a JPEG, or a JPEG turned a quarter on a portrait page
- **THEN** the loader refuses the row with the same message it gives today and uploads nothing

#### Scenario: A box drawn on a stencil page is flagged
- **WHEN** a stencil page also draws a filled box
- **THEN** the dry run flags the page and `--apply` refuses it until it is held or listed as checked
