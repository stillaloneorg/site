## MODIFIED Requirements

### Requirement: Save each chart as an image
Each of the ten charts, the money chart's empty frame included, SHALL have a same-origin "Save as image" link to `/benchmark/chart/<id>.svg` carrying the page's current selections. The response SHALL be `image/svg+xml` with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, rendered by the same chart definition and selection as the page in the cookie theme, with the colour values of that theme inlined from the tokens stylesheet, and SHALL carry the imported `bench` value, the preliminary label, the chart's units, the chart's own run basis from the data and the logo, whose whole name SHALL stay visible whatever font draws it. No download SHALL contain an easter-egg name. An unknown chart id SHALL answer 404.

#### Scenario: Each save link returns its own labelled SVG
- **WHEN** every "Save as image" link on `/benchmark?model=gpt-6.2-astra` is followed, with no theme cookie and with `theme=dark`
- **THEN** there are ten distinct links, each answers 200 `image/svg+xml` with `nosniff` and an attachment file name `uap-bench-v1-<id>.svg`, and each body is a standalone SVG containing "UAP-Bench v1", "preliminary", its units, its own run basis and the logo, with `data-theme` matching the cookie
- **AND** the plotted marks of each download equal those of the same chart in the page, including the dimming for the selected model
- **AND** each download holds a `<style>` that declares exactly the fixed list of plain token names (`--page`, `--surface`, `--band`, `--text`, `--text-2`, `--font`, `--mono` and the tokens v2 adds), and no colour literal outside that style

#### Scenario: The whole logo name shows in a chart download with any fallback font
- **GIVEN** the name is drawn by whatever serif the viewer has, Georgia or another font wider than Fraunces, with web fonts blocked
- **WHEN** `/benchmark/chart/pairs.svg` and `/benchmark/chart/index-best.svg` are opened offline, with no theme cookie and with `theme=dark`
- **THEN** the logo shows "Still Alone" whole, with no letter cut by the logo's frame
- **AND** the frames that hold the logo in the download are drawn with `overflow: visible`
