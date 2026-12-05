## Why

A chart saved from `/benchmark` and opened offline shows the wordmark cut to "Still Alon", in both themes, on `pairs.svg` and `index-best.svg` (staging check of row 26, task 8.3). The download draws the name in `600 40px Georgia,serif`, inside the logo's two nested `<svg>` frames (`width="122" height="46"`, then `viewBox="0 0 318 120"`). Georgia, and any fallback serif, is wider than the 200 units the drawing leaves after the mark, and a nested `<svg>` clips what runs past its frame. The owner asked for the smallest fix (P270 "389.1a", P283).

## What Changes

- **Download, `src/benchmark/page.tsx`.** The nested `<svg>` that holds the logo gets the class `logo-frame`, and the download's stylesheet gains one rule, `.logo-frame, .logo-frame svg { overflow:visible }`. The name is drawn whole at its natural width, whatever serif the viewer has; the right-hand label starts more than 300 px further right, so nothing overlaps.
- **Test, `test/benchmark.test.ts`.** "The whole logo name shows in a chart download with any fallback font": both downloads hold the name inside `svg.logo-frame`, and both frames are `overflow: visible`.

Not changed: the logo component (`src/design/logo.tsx`) and the site header, the charts, the font rule, any asset under `public/assets/`.

Left out: a `textLength` on the name (it would squeeze or stretch the glyphs, and it lives in the shared logo component) and drawing the wordmark as a path (more bytes for one label).

## Capabilities

### Modified Capabilities

- `benchmark-page`: "Save each chart as an image" keeps the logo's whole name visible whatever font draws it, with one new scenario (base: `add-benchmark-page`, merged on `main` and not yet archived; this delta stands against it until the housekeeping archive).

## Impact

- **Code:** `src/benchmark/page.tsx` (two lines).
- **Tests:** `test/benchmark.test.ts`.
- **Assets, interfaces, database:** none.
