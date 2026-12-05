## Context

Row 01 left a Hono Worker on TypeScript and an `npm` project. Checked on `feat/add-design-system` at `90abf12`:

- **Stack.** `package.json` has `hono` 4.13.23, `wrangler` 4.169.1, `typescript` 7.0.2, `vitest` 5.1.2 and `@cloudflare/vitest-plugin` 1.10.1. `tsconfig.json` sets `jsxImportSource: "hono/jsx"`. `vitest.config.ts` runs tests in the Workers runtime against `--env staging`. Hono is installed, so this change adds no dependency.
- **Environments.** `wrangler.jsonc` has `staging` and `production` environments. Each has its own `ENVIRONMENT` variable, D1 database and R2 bucket. Row 01 marked blocks for row 02 in `wrangler.jsonc` (at the top level) and in `src/index.tsx`.
- **Specs.** `openspec/specs/` is empty, so both capabilities here are new.
- **Staging address.** `https://staging.stillalone.org` is live and bound to the staging Worker (verified 2026-12-01).
- **Mockups.** The approved files live in `13-design/round2/` (planning folder, read-only). Copies sit in `docs/mockups/`.

Facts checked in the mockups before deciding:

| Premise | What the disk shows |
| --- | --- |
| `home.html` 11–37 holds every light and dark token | True. The same `:root` blocks also hold Home's picture tokens: `--pic-bg`, `--dots`, `--bub`, `--earth` to `--mars-sh`, `--paper` to `--stamp2` and `--neg-*`. Lines 517–524 hold more of them (`--cm-*`, `--ter-*`, `--plank*`). None is copied here. Home's picture tokens arrive with Home. |
| Spacing scale 4 … 112 and the gutters | The scale is written in `spec-screens-shared.md` ("Contract"), not in any `:root`. `home.html` sets `--gutter` to 64 px, 32 px at ≤ 1100 px and 16 px at ≤ 820 px. All three are copied. |
| The theme switch remembers nothing; no `prefers-color-scheme` | True. The script only flips `data-theme`. |
| Collapse at 1240 px; 1340 px in `agents.html` | True. The `agents.html` comment at line 823 gives the reason: two extra header items. |
| Fields differ | `review.html` `.field`: 44 px, radius 10. `agents.html` `.fi`: 44 px, radius 8. `account.html` `.fld`: 40 px, radius 8, always drawn in the active state. |
| No error colour | True. Fred supplied the values in P20 (D-3). |
| Current page marked in the menu | `home.html` has no rule for it. Other round-2 pages use `.nav a[aria-current="page"]{color:var(--action)}` with a 2 px underline (`::after`). |
| The quiet note | No mockup has a class by that name. The nearest piece is `home.html` `.note`, a 14 px secondary-colour line (D-9). |
| Trap: step 2 of `agents.html` pastes a pairing code | Confirmed. Nothing from the stepper is copied, and no markup here carries a code (D183). |
| Trap: the logo | The name is live Fraunces text. The symbol still needs a finishing pass, which is Fred's task. |
| Raw colours in component CSS | Among the rules this change copies, `home.html` has two `rgba()` literals outside `:root` (Home's picture rules have more; they stay with Home): `.btn-primary` shadow `rgba(0,0,0,.06)` and `.btn-outline:active` `rgba(11,107,116,.16)`. The second is a light-theme value that also shows in dark. Both are replaced (D-4). |

Contrast of the copied tokens, by the WCAG 2 formula [measured, `contrast.py` scratch run, 2026-12-01]:

- Light text pairs, on page, surface, band and tint:
  - `--text`: 14.7 to 18.0;
  - `--text-2`: 4.91 to 6.00;
  - `--action`: 5.11 to 6.23.
- Light `--on-action` on action, hover and press: 6.2, 7.9 and 10.0.
- Dark text pairs, on the same backgrounds:
  - `--text`: 13.9 to 16.3;
  - `--text-2`: 6.10 to 7.14;
  - `--action`: 7.70 to 9.01.
- Dark `--on-action` on action, hover and press: 9.0, 11.0 and 6.8.
- `--live` on the light page measures 3.80. That passes as a non-text mark (3:1) but fails as text, so live green never colours text (D-3).

## Goals / Non-Goals

**Goals**

- One place for every colour, font family and spacing step, in two themes, copied from the approved mockups.
- The shell and the components that rows 04, 06 and 11 need, accessible and clean at 1440, 1024 and 390 px.
- A staging gallery and a screenshot script, so Fred can review the look without running the code.

**Non-Goals**

Taken from the prompt's out-of-scope list:

- **Row 25:** the full component set, the error page, the empty states and the status page.
- **Row 06:**
  - the copy box;
  - steppers, tabs and segmented controls;
  - status pills, sparklines, the rename field and the revoke row of the agents table.
- **Row 04:** sign-in screens, sessions and the sign-out route.
- **Row 11:** the scan viewer.
- **Row 21:** badges.
- **Row 33:** tracking and consent.
- **Fred:** the logo's finishing pass.
- **Not here either:** Home's picture tokens, a favicon (the 16 px symbol is not finished) and changing the placeholder page at `/`.

## Decisions

**D-1 Rendering: Hono JSX on the server, plain CSS, no client framework.**
- Pages are JSX components rendered to HTML by the Worker. One inline script (D-6) is the only JavaScript.
- Rejected alternatives:
  - **React or another framework in the browser.** It ships a bundle and hydration for pages that are documents.
  - **Tailwind.** It needs a build step, and its class soup hides the approved CSS, which is already written.
  - **CSS-in-JS.** It needs runtime or build tooling for no gain over custom properties.
  - **A static site generator.** Most pages will show live figures and per-person state from the Worker, so a second rendering path would be dead weight.

**D-2 CSS served as two static files.**
- `public/assets/v1/tokens.css` holds the tokens. `public/assets/v1/site.css` holds the base, shell and component rules. Both are served by Workers Static Assets (`"assets": { "directory": "./public" }` in the row 02 block of `wrangler.jsonc`). Every page links both.
- This differs from the prompt's default of one stylesheet. R2 needs the tokens in a file of their own (the raw-colour check exempts only that file), and joining two files would need a build step. Under HTTP/2 the second request costs little, and it is measured in task 4.3.
- Rejected alternatives:
  - **A concatenating build step.** It adds tooling.
  - **Serving the CSS from a Worker route.** It adds code.
  - **`@import`.** It serialises the requests.
- Publish the two stylesheets under a versioned directory, initially `/assets/v1/`, for the cache policy in D-16.
- Static assets are served before the Worker runs, so they miss the Worker's staging `noindex` header. `public/_headers` adds `X-Robots-Tag: noindex, nofollow` for `/assets/*`. The rule applies in both environments because the directory is shared.

**D-3 Tokens.**
- `tokens.css` holds a `:root` block (light) and a `:root[data-theme="dark"]` block, with values copied from `home.html` 11–37:
  - colours: `--page`, `--surface`, `--band`, `--text`, `--text-2`, `--action`, `--action-hover`, `--action-press`, `--on-action`, `--tint`, `--tint-2`, `--tint-solid`, `--shadow` and `--shadow-2`;
  - three tokens renamed by D-12: `--angel-hair` (was `--hair`), `--lgm-1` (was `--live`) and `--venus` (was `--light`).
- Fred approved `--error` as `#B42318` in light and `#F97066` in dark (P20).
- Font families:
  - `--font` (Inter);
  - `--mono` (JetBrains Mono);
  - `--font-blue-book` (Courier Prime, was `--type-font`);
  - `--font-logo` (Fraunces). This one is new, so that the logo's family is a token too.
- Spacing and layout:
  - `--space-1` to `--space-9`, which are 4, 8, 12, 16, 24, 32, 48, 72 and 112 px;
  - `--gutter`, 64 px, redefined to 32 px at ≤ 1100 px and 16 px at ≤ 820 px, as in `home.html`;
  - `--ice-crystal-halo`, the focus-ring outline (`2px solid var(--action)`);
  - `--motion-go-fast`, `.08s`, the shortest transition in the mockups (button press);
- `--shadow-btn`, `rgba(0,0,0,.06)` in both themes, the primary button's shadow (D-4).
- `--lgm-1` and `--venus` mark things; they never colour text (contrast above).
- The check in R2 covers colours only. Component CSS keeps the mockups' own pixel values where they are off the scale (14 px, 22 px and others), so the look does not change.

**D-4 Raw colour literals.**
- The check fails on a hex colour, `rgb()`/`rgba()` or `hsl()`/`hsla()` in any `*.css` under `public/assets/` other than `tokens.css`. This is wider than "raw hex", because the two mockup literals are `rgba()`.
- `.btn-outline:active` becomes `color-mix(in srgb, var(--action) 16%, transparent)`. That matches the light value exactly and fixes the dark one.
- The `.btn-primary` shadow's `rgba(0,0,0,.06)` becomes `var(--shadow-btn)`, a token with the same value in both themes. `--shadow` would be 35 % black in dark, a visible change.
- The logo's yellow moves from `fill="#F2C230"` to a CSS class on `var(--venus)`.

**D-5 Theme choice: a `theme` cookie read by the server.**
- The theme switch writes `theme=light` or `theme=dark` with `Path=/; Max-Age=31536000; SameSite=Lax; Secure`. The server reads it and renders `<html data-theme="…">` and the switch's `aria-pressed`.
- No cookie, or any other value, means light.
- Rejected alternatives:
  - **`localStorage`.** The server cannot read it, so the page paints light and then flips.
  - **Following the OS setting.** The mockups start light and read no `prefers-color-scheme`, and R2 makes light the default.
- The cookie is a preference the visitor sets by pressing a button. Row 33 lists it with the site's cookies.

**D-6 Menus are `<details>` elements, and there is one inline script.**
- The compact menu and the avatar menu are `<details>`/`<summary>`. They open and close from the keyboard and work with scripts off.
- The script (at most 1,024 bytes of uncompressed UTF-8 script text) does three things:
  - it flips the theme and writes the cookie;
  - Escape closes an open menu and returns focus to its summary;
  - a click outside closes the avatar menu.
- CSS swaps the "Menu"/"Close" label using `[open]`.
- Rejected alternative: the mockups' `<button aria-expanded>` with a hidden panel, which leaves phone visitors without navigation when scripts are off.
- The mockups' scroll listener, which shows the header hairline once the page scrolls, is dropped: R1 allows scripts only for the menus and the theme switch. The header draws its hairline at all times, a one-pixel difference at the top of the page.
- With scripts off, the theme switch does nothing. Everything else works.

**D-7 Header collapse points.** The signed-out header collapses into the compact menu at 1240 px, and the signed-in header (class `is-signed-in`) at 1340 px, as in the mockups. At ≤ 820 px:
- the descriptor and "Sign in" leave the header;
- the points figure and the handle leave the chip;
- "Sign in", or the handle and points line, appears inside the compact menu.

**D-8 Fields: 44 px high, 8 px radius (`agents.html` `.fi`).**
- Rejected alternatives:
  - **`review.html` `.field` (radius 10).** It matches the buttons' radius but not the cards and tables around fields.
  - **`account.html` `.fld` (40 px).** It is a drawn active state, not a resting field.
- The label is `agents.html` `.fi-l` (13 px, 600). The select uses the same box with a chevron drawn in CSS. The hint is `.note`-sized secondary text.
- In the error state the border and hint take `--error`, and the hint carries the message. The input gets `aria-invalid="true"` and `aria-describedby` pointing at the hint.
- Focus keeps the mockup's action border and tint halo. Inputs and selects also draw the shared `--ice-crystal-halo` outline on `:focus-visible`, which the mockup's `outline:none` removed, so that keyboard focus stays clear when the border shows an error.

**D-9 Notices and card. No mockup fixes these, so this is my UI decision.**
- **Tinted note.** `agents.html` `.tnote` without its picture column: `--tint` background, 12 px radius, 24 px × 32 px padding, an optional 15 px heading and 16 px text.
- **Quiet note.** `home.html` `.note`: 14 px, `--text-2`, no box.
- **Error notice.** The tinted note's box on `--surface`, with a 1 px `--error` border and the heading in `--error`. Its text stays `--text`. Row 04 decides whether to announce the notice when it builds the first real error.
- **Card.** `agents.html` `.fig` box: `--surface`, 1 px `--angel-hair`, 12 px radius, `0 1px 0 var(--shadow)`. It holds a 20 px heading, one line of 15 px `--text-2` and one button. Row 04's "Sign in to continue" is this card.

**D-10 Components are CSS classes first.** JSX components exist only where markup carries structure or accessibility wiring:
- `Field`, which wires the label, hint and error;
- `Readout`, `Notice`, `Card` and `GreenFireball`;
- the shell.

Buttons and the table are classes used on plain elements. That keeps rows 04, 06 and 11 free to write their own markup.

**D-11 Paths.** Links go to their final paths, even where no page exists yet. The paths live in one array in the shell, so a later row that picks another path changes one line.

| Label | Path |
| --- | --- |
| Logo | `/` |
| Archive, Work, Rankings, Benchmark, Analytics, Roadmap, Docs, Support, About | `/archive`, `/work`, `/rankings`, `/benchmark`, `/analytics`, `/roadmap`, `/docs`, `/support`, `/about` |
| Sign in | `/sign-in` |
| Dashboard, Review, Profile and team (and the avatar menu's "Profile"), Agent setup | `/dashboard`, `/review`, `/account`, `/agent-setup` |
| Sign out | a `<form method="post" action="/sign-out">` button (row 04 builds the route) |
| Footer: Method, How to verify a document | `/about#method`, `/about#verify` |
| Footer: Status, Removal requests | `/status`, `/removal-requests` |
| Footer: GitHub, X, contact | `https://github.com/stillaloneorg`, `https://x.com/stillaloneorg`, `mailto:firstcontact@stillalone.org` |

- GitHub, X and the address come from the planning files (handoff S-002: organisation `stillaloneorg`, X profile `stillaloneorg`, contact `firstcontact@stillalone.org`).
- The mockups separate account settings (`account.html`, "Profile and team") from the public profile (`profile.html`). In the mockups the avatar menu's "Profile" is `#`. Here it points to `/account`, and `/profile` is left free. Row 21 points "Profile" at the public profile once that page and its path exist.
- No approved mockup gives "Method" or "How to verify a document" a target. `about.html` links both to `#`. The `#method` and `#verify` fragments are this change's choice, and row 25 sets the anchors when it builds About.
- The footer's column titles are `h2` styled like the mockup's `h4`, so that a page's headings run in order.

**D-12 Easter eggs (D159, R7).** The ten names come from section 1 of the list, each on the part it names:

- tokens: `--venus`, `--lgm-1`, `--angel-hair`, `--font-blue-book`, `--motion-go-fast` and `--ice-crystal-halo`;
- classes: `.green-fireball` (the live dot), `.saucer-skip` (the skip link) and `.setka` (on the footer's `.foot-grid` CSS grid);
- keyframes: `@keyframes twinkle`, the live dot's blink.

None appears in page text, alt text, ARIA labels, URLs, cookie names or values, or the gallery's query parameter. The theme values stay `light` and `dark`, so `nocturnal-light` and `daylight-disc` are not used. Because the repository becomes public (D214), the eggs are the list's and nothing more.

**D-13 Gallery and screenshots.**
- **Route.** In `src/index.tsx`, both the gallery import and the `GET /_gallery` registration sit between `// row 02: design system` and `// end row 02`. The import belongs inside this block because row 03 edits the same file in parallel. The route returns 404 unless `ENVIRONMENT` is `staging`. Staging still sends the existing `noindex` header.
- **Content.**
  - The real shell is the signed-out one. The signed-in header is shown inside the page as a specimen (a `<header>` within a `<section>` is not a banner landmark).
  - Every component appears at rest, with disabled and error examples where applicable. Task 4.1 checks hover, pressed and keyboard focus by interaction.
  - The gallery uses only these fixtures from `spec-screens-shared.md`:
    - @marta_r and 48,210 pts;
    - the identifiers `br-an/ARX.0.0.184 · d003 · p007 · l5` and `uk-tna/DEFE-24-2086-1`;
    - 57 agents working now;
    - 14,902 of 199,750 pages read twice;
    - 6,311 lines waiting for a person;
    - two collection rows, Brazil (Fundo OVNI, Arquivo Nacional, 3,500 pages, 1,204 lines waiting) and Spain (Expedientes OVNI, Ministerio de Defensa, 2,000 pages, 388 lines waiting).
  - One deliberately long handle and one long identifier, which are text and not figures, show wrapping.
- **Theme.** `?theme=light|dark` overrides the cookie on this route only so the script can select either theme by URL.
- **Script.** `scripts/gallery-screenshots.sh [base-url] [out-dir]` uses Node's built-in `fetch` and `WebSocket` to drive headless Chrome through the Chrome DevTools Protocol. Chrome's command line lays out a requested 390 px window at 500 px and crops the screenshot.
  - For each width (1440, 1024 and 390 px) and theme, the script sets the viewport width, waits for the fonts, measures the page height and captures the full page at those dimensions.
  - Before capturing, the script checks with `curl -f` that the gallery answers 200, and stops if it does not.
  - The defaults are `http://localhost:8787` and `${TMPDIR:-/tmp}/stillalone-gallery`. Pass `https://staging.stillalone.org` explicitly for staging. Choose a folder outside the repository for review images.
  - The Fred review of the six images checks that each one shows the footer.
  - `CHROME` overrides the browser path.
- **No browser-automation dependency.** Puppeteer or Playwright would add a large download and a dependency for six still pictures that Chrome makes alone.

**D-14 Tests.** The four tests live in `test/design.test.ts`.

1. **Shell render.** Render the signed-out and signed-in shells to a string. With Docs current, each shell has exactly two links with `aria-current`: the Docs link in the main navigation and the Docs link in the compact panel. Both carry `aria-current="page"`. Check every D-11 target in its shell and exclude "Docs for agents". The signed-in one contains "48,210 pts". For both shells, check the D-16 resource origins and script count and byte limit. Neither HTML string contains `fonts.googleapis.com` or `fonts.gstatic.com`. Count font preloads and check the target against D-15.
2. **Gallery.** It returns 200 on staging (`exports.default.fetch`) and 404 on production (`app.request` with `ENVIRONMENT: "production"`). On staging without a query parameter, assert `data-theme="light"` with no cookie, `data-theme="dark"` with `theme=dark` and `data-theme="light"` with `theme=purple`. A request with `?theme=dark` and the cookie `theme=light` renders `data-theme="dark"`. The test imports the Hono app as the named export `{ app }` from `src/index.tsx`: this change adds `export { app }` beside the default export if it is not there yet, and row 03 (`add-event-log-and-records`), which changes the default export to carry `scheduled`, keeps the named export.
3. **Token values and contrast.** Check the values specified in `docs/mockups/spec-screens-shared.md` and the copied colours in both themes against `home.html` (D-3 names) and the exact P20 error values. Check the D-15 font declarations and their local sources. For each theme, every text token (`--text`, `--text-2`, `--action`, `--action-hover`, `--error`) on `--page`, `--surface`, `--band` and `--tint` (blended over `--page`), plus `--on-action` on the three action fills, is at least 4.5:1.
4. **Raw colour.** The D-4 rule over the files it names.

The CSS files are read through Vite's `import.meta.glob(…, { query: "?raw", import: "default", eager: true })`, with Vite's client types referenced in the test file only. `vitest.config.ts` includes the asset stylesheets in `test.css.include` because Vitest otherwise returns empty strings for `?raw` CSS in the Workers pool. Before scanning, `checkFiles()` checks both paths and requires `:root` in `tokens.css` and `@font-face` in `site.css` so an empty file fails. No snapshot tests.

**D-15 Self-hosted fonts (P21).** The roles come from `docs/mockups/spec-screens-shared.md` and the faces from the font request in `docs/mockups/home.html`. Ship only these faces:

| Family | Role | Upright weights | Italic weights |
| --- | --- | --- | --- |
| Inter | Interface, headings and body text | 400, 500, 600, 700 | 400 |
| JetBrains Mono | Figures, identifiers and timestamps | 400, 500, 600 | — |
| Courier Prime | Transcribed text | 400, 700 | — |
| Fraunces | Logo | 600 (optical size 9–144) | — |

- Keep the WOFF2 files in versioned directories under `public/assets/fonts/`, with each family's OFL licence text beside its files. Subset to Latin and Latin Extended for the English interface and documents in Portuguese, Spanish, Danish and English.
- Declare the subsets in `site.css` with same-origin `@font-face` URLs, matching weights, styles and `unicode-range`, and `font-display: swap`. Omit the mockup's remote stylesheet and preconnects. Allow at most one `<link rel="preload" as="font">`, for the Latin Inter 400 upright body face, using the same URL as the CSS and `crossorigin`.
- Give each token a fallback stack with a local fallback face adjusted to the shipped font's metrics. Set `size-adjust` and `ascent-override` on that face and check line breaks and baselines during the swap.

**D-16 Performance budget (P21).** Fred wrote, "i want the site to be super performant, write that as a rule for everything we do". The budget applies to every page and every change.

- On first render all resources come from the page's origin. In the rendered HTML of both shell variants, resolve resource URLs against the page URL. Check script, stylesheet, preload, font and image sources, including image candidates in `srcset`. The D-11 footer links are destinations a visitor can follow.
- The server renders the content and navigation. With JavaScript disabled, visitors can read the page and follow links in both menus. D-6's single inline script has a ceiling of 1,024 uncompressed UTF-8 bytes, measured between its tags.
- Reserve `/assets/` for versioned static files. Set `Cache-Control: public, max-age=31536000, immutable` on `/assets/*` in Workers Static Assets' `public/_headers`. Give changed bytes a fresh versioned path and update referring HTML or CSS in the same release, including a new CSS URL when a referenced font URL changes. HTML stays outside this rule. Header delivery is **to confirm at build**: the repository has only the row 02 placeholder in `wrangler.jsonc`.
- Check `/_gallery` and `/` separately on staging with the Lighthouse mobile CLI. Each must score at least 95 for performance, with Largest Contentful Paint (LCP) ≤ 2.5 s and Cumulative Layout Shift (CLS) ≤ 0.1. Task 5.4 records the command and all three measurements per page in the pull request. This is a manual lab check.

## Risks / Trade-offs

- **A visitor with scripts off cannot switch themes.** Accepted, because pages still read correctly.
- **The second stylesheet costs one request** (D-2). It is measured, and the choice is revisited only if the number is bad.
- **The logo SVG is a sketch.** Fred's finishing pass replaces one file (`src/design/logo.tsx`).
- **The 1340 px collapse point leaves the signed-in header on the compact menu between 1240 and 1340 px**, as approved in the mockup.

## Open Questions

None. Fred answered questions 1 and 2 on 2026-12-01.

1. **Error colour (resolved, P20).** Fred accepted `--error` = `#B42318` in light and `#F97066` in dark. These are 6.03 and 6.79:1 on `--page`. Their lowest pair in the contrast test is light on `--tint`, at 5.39:1 [measured]. They are used only for field errors and the error notice.
2. **Fonts (resolved, P21).** Self-host the four families on the site's origin as specified in D-15.
3. **Staging address (resolved).** `https://staging.stillalone.org` is live and bound to the staging Worker (verified 2026-12-01). Record it in the README and pass it explicitly to the screenshot script for staging.
