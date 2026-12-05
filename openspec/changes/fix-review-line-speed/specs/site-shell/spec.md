## MODIFIED Requirements

### Requirement: Performance budget
Every page SHALL stay within the performance budget. A page built with the shell SHALL make no request to another origin on first render and SHALL be readable and navigable with JavaScript disabled. The shell itself SHALL add only one script, the inline theme and menu script, at most 1,024 uncompressed UTF-8 bytes. A later page that needs a script of its own SHALL state its size and keep the page within this budget in its own proposal. Static assets SHALL use versioned URLs and a one-year immutable cache lifetime.

One page has a known exception (owner decision P204, 2026-12-04): the Review line page shown to a visitor who is not signed in, `/review/line`, is exempt from the mobile performance score and the LCP limit until scans have a display-size reading copy. Its scan image is the page's largest paint, and the stored original is served at full size. The exception ends when the line page shows a display-size reading copy of the scan, expected with the change `add-blue-book-images`. From then on, the page meets the budget again. Every other requirement of this budget still applies to that page, including CLS, no request to another origin, and readability without JavaScript. Every other page keeps the whole budget.

#### Scenario: First render uses only the site's origin
- **WHEN** the rendered HTML of either shell variant is inspected
- **THEN** every resource `src` or `href` for scripts, stylesheets, fonts or images resolves to the page's origin, including preloads
- **AND** every image candidate in `srcset` resolves to the same origin
- **AND** the shell contributes one inline script with at most 1,024 bytes of script text and no external script

#### Scenario: Navigation with JavaScript disabled
- **WHEN** a visitor opens a shell page with JavaScript disabled at 390 px or 1440 px
- **THEN** its content is readable and the visitor can follow the navigation links
- **AND** the compact and signed-in avatar menus can each be opened and closed with the keyboard wherever they appear

#### Scenario: A new release changes a static asset
- **WHEN** a release changes a stylesheet, font or other static asset
- **THEN** its references resolve to a new versioned URL
- **AND** a request to that URL returns `Cache-Control: public, max-age=31536000, immutable`

#### Scenario: Staging pages meet the mobile lab budget
- **WHEN** Lighthouse mobile measures the gallery at `/_gallery` and the placeholder at `/` on staging
- **THEN** each page scores at least 95 for performance, with LCP at or under 2.5 s and CLS at or under 0.1
- **AND** the pull request records the command and the three measured values for each page

#### Scenario: The signed-out Review line page is exempt until scans have a reading copy
- **WHEN** Lighthouse mobile measures `/review/line` for a visitor who is not signed in, while the page still shows the stored original scan
- **THEN** a performance score under 95 or an LCP over 2.5 s does not fail the budget for that page
- **AND** CLS stays at or under 0.1 and the page makes no request to another origin
- **AND** no other page, including the signed-out `/review` start page, takes this exception
