## Why

The header had grown cluttered. On 2026-12-17 Fred asked, in his words: "remove DOCS and ABOUT from top menu" and "remove this bar 'dashboard review profile and team agent setup' from every page, it became cluttered and confusing should be only in the dropdown from the profile button". Those words are the approval of this change.

## What Changes

- **Main menu, `src/design/shell.tsx`.** Docs and About leave the main and compact menus, which now list nine items: Archive, Sightings, Work, Review, Rankings, Benchmark, Analytics, Roadmap, Support. Both stay in the footer, and `/docs` and `/about` keep working.
- **Account sub-bar.** The second row under the header (`<nav class="subnav" aria-label="Your account">`) goes. Its links (Dashboard, Review, Profile and team, Agent setup) are already in the avatar dropdown, with My public page and Sign out, at every width; the dropdown alone marks the current account page.
- **Stylesheet.** A new version, `public/assets/v5/site.css`, adds one rule: the avatar menu scrolls within the viewport (`max-height:calc(100dvh - 64px);overflow:auto`), so every account link stays reachable on a short landscape phone now that the sub-bar is gone. The `.subnav` rules stay unused until a later version; no layout rule depended on the sub-bar's height. The responsive breakpoints stay.
- **Tests.** `test/design.test.ts` (menu list, current page checked on Roadmap, no `.subnav`, the dropdown alone marks Agent setup) and `test/static-pages.test.ts` (Docs and About mark no menu link).

Not changed: the footer, the avatar dropdown, the compact-menu breakpoints, any page's content. `src/pages/docs.tsx` and `about.tsx` still pass their own label as `current`; it now matches no menu link and marks nothing.

## Capabilities

### Modified Capabilities

- `site-shell`: "Signed-out header" (nine items, without Docs and About), "Current page marking", "Signed-in header" (no second row; the avatar menu is the only place for account links) and "Final link targets" (no second row).
- `static-pages`: "Static pages in the shell": only Roadmap marks its main-menu link. Base: `fix-roadmap-film`, merged on `main` and not yet archived; this delta stands against it until the housekeeping archive.

## Impact

- **Code:** `src/design/shell.tsx`.
- **Tests:** `test/design.test.ts`, `test/static-pages.test.ts`.
- **Interfaces, database, assets:** none.
