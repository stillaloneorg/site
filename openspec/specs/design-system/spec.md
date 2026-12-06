# design-system Specification

## Purpose
Server-rendered pages built from design tokens, self-hosted fonts and a small set of components, in light and dark themes, with a staging-only gallery.
## Requirements
### Requirement: Server-rendered pages without a client framework
The site SHALL render pages on the server with Hono JSX and style them with plain CSS built from the tokens. No client framework or script bundle SHALL ship to the browser. The only JavaScript SHALL be one small inline script, and its only jobs SHALL be the theme switch and closing the menus. Every page rendered with the shared shell SHALL link the token stylesheet and the site stylesheet, both served as static assets. On staging the stylesheets SHALL carry the same `X-Robots-Tag: noindex, nofollow` header as Worker responses.

#### Scenario: A page renders with the shell and the stylesheets
- **WHEN** a client requests a page built with the shell
- **THEN** the response is HTML with the header, a `main` element and the footer
- **AND** it links the current versioned URLs of both stylesheets (initially `/assets/v1/tokens.css` and `/assets/v1/site.css`)

#### Scenario: A page reads correctly with scripts turned off
- **WHEN** a page built with the shell loads with JavaScript disabled and no `theme` cookie, at 1440 px and at 390 px
- **THEN** all content is visible in the light theme
- **AND** at 390 px the compact menu, and on a signed-in page at 1440 px the avatar menu, open and close with Enter

#### Scenario: Staging stylesheets are not indexed
- **WHEN** a client requests the linked site stylesheet on staging
- **THEN** the response carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: No framework bundle ships
- **WHEN** the HTML of a page built with the shell is inspected
- **THEN** it contains no `<script src` element and one inline script within the site-shell performance budget

### Requirement: Design tokens
Every colour, font family, spacing step and gutter SHALL be defined in one versioned tokens file, initially `public/assets/v1/tokens.css`, with values copied from the approved `home.html`. The spacing scale SHALL be 4, 8, 12, 16, 24, 32, 48, 72 and 112 px. The gutter SHALL be 64 px on desktop and 16 px on phones, with the mockup's 32 px step at 1100 px. Component CSS and component source SHALL take every colour from a token. The live green and the yellow SHALL never colour text.

#### Scenario: A stray colour literal fails the check
- **WHEN** a hex colour, `rgb()`, `rgba()`, `hsl()` or `hsla()` literal appears in a stylesheet under `public/assets/` other than `tokens.css`
- **THEN** the raw-colour test fails and names the file

#### Scenario: Tokens match the approved values
- **WHEN** `tokens.css` is compared with `docs/mockups/spec-screens-shared.md` and `home.html` lines 11 to 37
- **THEN** the palette, font families, spacing scale and phone gutter match the shared specification
- **AND** every copied colour token has the mockup's value in both themes, under its own name or the renamed one listed in `design.md`

### Requirement: Self-hosted fonts
The site SHALL serve Inter, JetBrains Mono, Courier Prime and Fraunces from its own origin as WOFF2 with Latin and Latin Extended coverage, limited to the weights and styles in D-15. Each family SHALL include its OFL licence beside its files. The stylesheets SHALL use `font-display: swap` and metric-adjusted local fallbacks.

#### Scenario: A shell page loads its fonts
- **WHEN** the rendered shell and its stylesheets are inspected
- **THEN** neither references `fonts.googleapis.com` or `fonts.gstatic.com`, and every web font URL resolves to the site's origin
- **AND** the shell contains at most one font preload, for the Latin Inter 400 upright body face
- **AND** the fallback declarations use `size-adjust` and `ascent-override`

### Requirement: Light and dark themes
The site SHALL offer a light theme and a dark theme, and light SHALL be the default. A visitor's choice SHALL be stored in a `theme` cookie whose value is `light` or `dark`. The server SHALL read the cookie and render the chosen theme in the first response. A missing or unknown value SHALL mean light.

#### Scenario: First visit is light
- **WHEN** a visitor without a `theme` cookie requests a page
- **THEN** the response has `data-theme="light"` on the `html` element

#### Scenario: A visitor who chose dark gets dark on the next page
- **WHEN** a visitor presses the theme switch on one page and then opens another page
- **THEN** the HTML of the second response already has `data-theme="dark"`, so the light theme never shows first

#### Scenario: An unknown cookie value falls back to light
- **WHEN** a request carries `theme=purple`
- **THEN** the page renders light

### Requirement: Error colour
The tokens SHALL include one error colour per theme, used only for field errors and the error notice, with at least 4.5:1 contrast on every background in the contrast test. The token SHALL be `#B42318` in light and `#F97066` in dark (P20).

#### Scenario: The error colour passes contrast
- **WHEN** the contrast test runs
- **THEN** `--error` is at least 4.5:1 on `--page`, `--surface`, `--band` and `--tint` in both themes

### Requirement: Buttons
The site SHALL provide buttons in three styles, primary, outline and quiet, and three sizes, small, standard and large (32, 44 and 52 px high). They SHALL have hover, pressed, focus and disabled states, using the approved `home.html` values.

#### Scenario: Button styles, sizes and disabled state
- **WHEN** the gallery is viewed in either theme
- **THEN** all nine style and size pairs are shown at rest, along with a disabled example
- **AND** a disabled button cannot be activated

### Requirement: Form fields
The site SHALL provide a text field and a select, each 44 px high with an 8 px radius, with a label and an optional hint. They SHALL have rest, hover, focus, disabled and error states. Keyboard focus SHALL draw the shared focus ring on the field, in the error state too. In the error state the border and the hint SHALL take the error colour and the hint SHALL carry the message. The input SHALL have `aria-invalid="true"` and an `aria-describedby` that points at the hint.

#### Scenario: Resting, disabled and error fields
- **WHEN** the gallery is viewed in either theme
- **THEN** the text field and the select are shown at rest, disabled and in error
- **AND** each label is tied to its control with `for` and `id`

#### Scenario: An error is announced with its field
- **WHEN** a field is rendered in the error state with a message
- **THEN** the input has `aria-invalid="true"` and `aria-describedby` set to the hint's id, and the hint holds the message

### Requirement: Notices
The site SHALL provide a tinted note, a quiet note and an error notice. The tinted note SHALL be the `agents.html` `.tnote` box without its picture column. The quiet note SHALL be the `home.html` `.note` line. The error notice SHALL use the error colour for its border and heading, and keep its body text in the text colour.

#### Scenario: Each notice in both themes
- **WHEN** the gallery is viewed in light and in dark
- **THEN** the tinted note, the quiet note and the error notice are each shown, and their text meets the contrast requirement

### Requirement: Mono readout
The site SHALL provide the readout from `home.html` `.ro`: a label, a number set in the mono face with tabular figures, and a line underneath.

#### Scenario: A readout shows sample figures
- **WHEN** the gallery shows readouts
- **THEN** each uses a figure from the shared sample data, set in mono tabular figures, with its label above and its line below

### Requirement: Table
The site SHALL provide the table from `agents.html` `.ktbl`: a header row, body rows with a hover state, and right-aligned row actions. At 820 px wide and below, each row SHALL be laid out as a card and the header row SHALL be hidden.

#### Scenario: The table on desktop and on a phone
- **WHEN** the gallery's table is viewed at 1440 px and at 390 px
- **THEN** at 1440 px it shows a header and rows with row actions
- **AND** at 390 px each row is a card with its action reachable, and the page does not scroll sideways

### Requirement: Live dot
The site SHALL provide the live dot from `home.html`: an 8 px green dot with a pulsing ring, used only for things that are live.

#### Scenario: The live dot pulses
- **WHEN** the gallery shows the live dot with motion allowed
- **THEN** its ring pulses on a 2.4 s cycle

### Requirement: Card
The site SHALL provide a card: a bordered surface with a heading, one line of text and one action. It SHALL be sufficient for row 04's signed-out "Sign in to continue" card.

#### Scenario: The sign-in card specimen
- **WHEN** the gallery shows the card
- **THEN** it shows a heading "Sign in to continue", one line of text and one primary button in both themes

### Requirement: Long text never widens the page
Handles, identifiers and other unbroken strings SHALL wrap or truncate inside their box. They SHALL never widen the page.

#### Scenario: A long handle and a long identifier
- **WHEN** the gallery shows a long handle in the avatar chip at 1440 px
- **THEN** the chip truncates the handle with an ellipsis
- **WHEN** the gallery is viewed at 390 px with the compact menu open
- **THEN** the long handle and a long identifier in a table card wrap inside their boxes, the row action stays reachable, and the page has no horizontal scroll

### Requirement: Accessibility and widths
Text SHALL have at least 4.5:1 contrast in both themes. Every interactive element SHALL show a visible focus indicator. Under `prefers-reduced-motion: reduce` no animation or transition SHALL run, the live dot's pulse included. Every control SHALL work from the keyboard, and Escape SHALL close any open menu. Every page rendered with the shared shell SHALL offer a skip-to-content link as its first focusable element, and its headings, footer included, SHALL appear in order without skipped levels. Pages SHALL be clean at 1440, 1024 and 390 px with no horizontal page scroll.

#### Scenario: Contrast of every text pair
- **WHEN** the contrast test runs in both themes over `--text`, `--text-2`, `--action`, `--action-hover` and `--error` on `--page`, `--surface`, `--band` and `--tint` blended over `--page`, and over `--on-action` on `--action`, `--action-hover` and `--action-press`
- **THEN** every pair is at least 4.5:1, compared unrounded

#### Scenario: Tab through the shell in both themes
- **WHEN** a keyboard user tabs from the top of a page in light and then in dark
- **THEN** the first stop is "Skip to content", and activating it moves focus to `main`
- **AND** every later stop shows a visible focus ring
- **AND** with scripts on, Escape closes an open menu and returns focus to the control that opened it

#### Scenario: Reduced motion stops the pulse
- **WHEN** the gallery is viewed with `prefers-reduced-motion: reduce`
- **THEN** the live dot shows no pulse and no transition runs

#### Scenario: Nothing scrolls sideways at 390 px
- **WHEN** the gallery is viewed at 390 px wide in either theme
- **THEN** the page's scroll width equals its viewport width

### Requirement: Staging-only gallery
The site SHALL serve one gallery page at `/_gallery` on staging. It SHALL show both shell variants and every component above, with rest, disabled and error examples where applicable. Its figures SHALL come only from the sample data in `spec-screens-shared.md`, limited to the fixtures listed in `design.md` (D-13). On staging, a `theme` query parameter of `light` or `dark` SHALL override the cookie on this route only. Production SHALL answer the gallery's address with 404.

#### Scenario: Staging serves the gallery
- **WHEN** a client requests `GET /_gallery` on staging
- **THEN** the response is 200 HTML showing every component and both shells

#### Scenario: Production hides the gallery
- **WHEN** a client requests `GET /_gallery` on production
- **THEN** the response is 404

#### Scenario: The theme parameter picks the gallery's theme
- **WHEN** a client requests `GET /_gallery?theme=dark` on staging with the cookie `theme=light`
- **THEN** the page renders with `data-theme="dark"`

### Requirement: Gallery screenshot script
The repository SHALL include `scripts/gallery-screenshots.sh`. It SHALL take headless-Chrome screenshots of the gallery at 1440, 1024 and 390 px wide, in light and in dark, and write the six images to a directory outside the repository. It SHALL use no browser-automation package.

#### Scenario: The script writes six images
- **WHEN** a person passes `https://staging.stillalone.org` to the script (the default is `http://localhost:8787`)
- **THEN** the script first checks that the gallery answers 200, and stops if it does not
- **AND** six PNG files, one for each width and theme, appear in the output directory outside the repository, and the script reports their paths

### Requirement: Easter eggs stay in the source
Only these easter-egg names SHALL be used, each on the part named:
- `--venus`, the yellow token;
- `--lgm-1`, the live green;
- `green-fireball`, the live dot;
- `twinkle`, the live dot's keyframes;
- `--angel-hair`, the hairline;
- `--ice-crystal-halo`, the focus ring;
- `saucer-skip`, the skip link;
- `setka`, the footer's CSS grid (`.foot-grid`);
- `--font-blue-book`, the transcription face;
- `--motion-go-fast`, the shortest transition time.

No egg SHALL appear in page text, alt text, ARIA labels, URLs, cookie names or cookie values. The theme values SHALL stay `light` and `dark`.

#### Scenario: The rendered gallery carries no egg
- **WHEN** the text and the attribute values of the rendered gallery are searched for each egg name, excluding `class` attributes
- **THEN** none is found

#### Scenario: Eggs live only in CSS, component source and the design test
- **WHEN** the repository is searched for the ten names, outside `openspec/` and the knowledge-layer documents
- **THEN** they appear only in `public/assets/**/*.css`, class names in `src/design/` and the checks in `test/design.test.ts`
- **AND** the footer's `.foot-grid` carries `setka` and the layout container keeps `.wrap`

