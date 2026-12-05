## Why

Three screens come next: sign-in (row 04), agent pairing (row 06) and settling (row 11). Each needs the approved look, the page shell and a handful of shared parts. If each row copies them from the mockups on its own, the site ends up with three header variants and three field styles. This change turns the approved mockups into code once: the tokens, two themes, the shell and the few components those rows need. A staging-only gallery lets a person review all of it.

## What Changes

- Pages are rendered on the server with Hono JSX and styled with plain CSS. No framework code ships to the browser. One small inline script handles the theme switch and closing the two menus with Escape.
- One tokens file holds every colour, font family, spacing step and gutter, with a light theme (the default) and a dark theme. The palette comes from the approved `home.html`, with `--error` set to `#B42318` in light and `#F97066` in dark (P20). A test fails on raw colour literals in other CSS files under `public/assets/`.
- The four approved font families are self-hosted as WOFF2 with their OFL licences (P21). The shell loads fonts only from the site's origin.
- Every page must stay within the performance budget (P21). Shell pages make only same-origin requests on first render, stay readable and navigable with scripts off, and ship at most 1,024 bytes of inline JavaScript. Versioned static assets have a one-year immutable cache lifetime. On staging, both the gallery and the placeholder must score at least 95 in Lighthouse mobile, with LCP ≤ 2.5 s and CLS ≤ 0.1.
- The theme choice is kept in a `theme` cookie (`light` or `dark`). The server reads it, so the page never flashes the wrong theme.
- The page shell: a header with the logo, the descriptor, the nine-item menu, the theme switch and "Sign in". A signed-in variant shows the points figure, the avatar menu and a second row of account links. Below that sit the footer and a compact menu for narrow screens. Every link points to its final path.
- Components for rows 04, 06 and 11:
  - buttons in three styles and three sizes;
  - the text field, select, label, hint and error state;
  - the tinted note, the quiet note and the error notice;
  - the mono readout;
  - the table, which becomes cards on a phone;
  - the live dot;
  - the card.
- Accessibility: contrast of at least 4.5:1, visible focus rings, no motion under `prefers-reduced-motion`, keyboard use, a skip link and headings in order. Pages stay clean at 1440, 1024 and 390 px.
- A gallery page at `/_gallery` shows every component and both shells, using the shared sample data. Staging serves it and production answers 404. `scripts/gallery-screenshots.sh` saves six headless-Chrome screenshots (three widths, two themes) outside the repository.
- Ten easter-egg names from section 1 of the approved list, used only in CSS and component source.
- Four tests:
  - shell render;
  - gallery 200 on staging and 404 on production;
  - approved token values and contrast;
  - the raw-colour check.

## Deviations from the prompt

- The prompt asks to scan rendered text and attributes for easter eggs. Task 4.2 excludes `class` attributes because the approved CSS class names appear there by design.
- D-3 enforces “tokens only” for colours. The spacing scale is defined in tokens, but components keep the mockups' off-scale spacing, including 14 and 22 px, to preserve their dimensions.

## Notes for the owner

Dropping the scroll listener makes the header hairline visible even at the top of the page. In the mockups it appears only after scrolling (D-6).

There are no open questions. Fred resolved the error colour (P20) and font hosting (P21) on 2026-12-01.

## Capabilities

### New Capabilities

- `design-system`: rendering approach, tokens, themes and self-hosted fonts, the components for rows 04, 06 and 11, accessibility and widths, the gallery and screenshot script, and where easter eggs may go.
- `site-shell`: the header (signed out and signed in), current-page marking, the compact menu, the footer, the link targets and the performance budget.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- New files:
  - `public/assets/v1/tokens.css` and `public/assets/v1/site.css`, served as static assets, and `public/_headers`, which sets their cache lifetime and keeps staging's `noindex` header on static assets;
  - `public/assets/fonts/` for the font files and licences;
  - `src/design/` for the shell, components, gallery and theme cookie;
  - `test/design.test.ts`;
  - `scripts/gallery-screenshots.sh`.
- Shared files, edited only inside the row 02 marked blocks:
  - `wrangler.jsonc` gains one `assets` entry;
  - `src/index.tsx` gains the gallery route.

  `package.json` needs no change, because Hono 4.13.23 is already installed.
- Knowledge layer: `README.md`, `CLAUDE.md`, `AGENTS.md` ("Golden rules", "Where things live" and invariants) and `docs/decisions.md`.
- The pull request template gains a performance-budget item under "Project rules".
- No new dependency, secret, database table or public API.
