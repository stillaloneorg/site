# Design mockups

The mockups approved on 2026-11-30 and their shared screen specification are the
design reference for later site changes. All figures, accounts and records shown
are sample data. The site does not serve these files.

`benchmark-round3.html` is the Benchmark drawing Fred approved on 2026-12-17 (BM2a,
headline Option A). It shows real UAP-Bench v2 data. Its fonts load from the site's
`/assets/fonts/v1/`.

The navigation drawings Fred approved on 2026-12-18 (NV2b, NV3a, NV4a, HM1a; change
`redesign-site-navigation`) are `nav-home.html`, `nav-archive.html`, `nav-take-part.html`,
`nav-settle.html` and `nav-progress.html`. Each keeps its option and state bar; the
picked option is the one the change's specs name, and the others stay in the files
unbuilt. Their stylesheets load from `../../public/assets/`, their fonts from the site's
`/assets/fonts/v1/`. Their links to one another keep the drawing folder's names
(`take-part.html`, `settle.html`) and do not resolve here. Figures in the "Full data"
states are examples. The settling drawing's "Line" state, with "position checked",
is not built: measured line positions are a follow-up; the site builds "Line, place
estimated".

| File | Page | Picked option | States |
| --- | --- | --- | --- |
| `nav-home.html` | Home (`/`) | A1, "Queue in the first screen" | New visitor, Returning, Full data |
| `nav-archive.html` | Archive (`/archive`) | A, "Atlas band" | Today, Full data, Filtered; signed out and in |
| `nav-take-part.html` | Take part (`/take-part`) | A, "Two doors" | New visitor, Returning, Full data |
| `nav-settle.html` | Settling screen (`/review`) | B, "Magnifier", revised for the exact line | Line, Line with the place estimated, Translation flag, Empty, End of session |
| `nav-progress.html` | Progress (`/progress`) | A, "Every page, once", with the Benchmark section | Today, Full data, Signed in |
