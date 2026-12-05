## Why

The Roadmap film is small and easy to miss. On desktop it sits beside the heading at 227 × 128 px. On phones the `max-width:820px` rule `.plan-media{grid-row:3}` drops it after all three tool panels, about 1,900 px down the page. The owner chose option A of the 2026-12-05 mock-ups ("401a", P276): the film goes directly under the left pane's heading.

## What Changes

- **Markup, `src/pages/roadmap.tsx`.** The intro is one block, in this order: kicker, heading, film, paragraph, "Support this". The `plan-description` and `plan-media` wrappers go.
- **Stylesheet, `public/assets/static-pages/v2/pages.css`.** A copy of `v1/pages.css` with the intro rules simplified:
  - desktop (1101 px and wider): the intro keeps its sticky place in the left column; the film fills that column (about 583 × 328 px at 1440 px);
  - tablet (821 to 1100 px): the intro is one column, at most 40rem wide;
  - phones (820 px and narrower): the intro is a plain block before the tool panels, so the film sits right under the heading.

  Every static page, the error pages and the gallery's row 25 section load `v2`. `v1/pages.css` stays for cached pages.
- **Tests, `test/static-pages.test.ts`.** The stylesheet path, and a new test that the film comes after the heading and before the paragraph, and the intro before the tool panels. Home's check that it loads no `pages.css` now covers every version.
- **Records.** `README.md`, `CLAUDE.md` and `AGENTS.md` name the new stylesheet path.

Not changed: the film itself (`src/design/film.tsx`, poster, script), the tool panels, the copy, any other page's layout.

## Capabilities

### Modified Capabilities

- `static-pages`: "Static pages in the shell" names `v2/pages.css` (base: `widen-measured-pages`); "Roadmap" places the film under the heading and gains one scenario (base: `strengthen-algorand-roadmap`). Both bases are merged on `main` and not yet archived; these deltas stand against them until the housekeeping archive.

## Impact

- **Code:** `src/pages/roadmap.tsx`, `src/pages/page.tsx`, `src/design/gallery.tsx`.
- **Assets:** new `public/assets/static-pages/v2/pages.css` (7,371 bytes; `v1` is 7,837).
- **Tests:** `test/static-pages.test.ts`, `test/home-and-work.test.ts`.
- **Interfaces, database:** none.
