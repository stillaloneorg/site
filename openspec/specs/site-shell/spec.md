# site-shell Specification

## Purpose
The header, menu and footer around every page, and the performance budget every page stays within.
## Requirements
### Requirement: Signed-out header
Every page rendered with the shared shell SHALL open with a skip-to-content link and a header. The header SHALL hold:
- the logo, linking to `/`;
- the line "Open science on UAP";
- a menu of nine items in this order: Archive, Work, Rankings, Benchmark, Analytics, Roadmap, Docs, Support, About;
- the theme switch;
- "Sign in".

The menu item SHALL read "Docs", never "Docs for agents". The logo's name SHALL be live text in the logo font, and its yellow SHALL come from the yellow token.

#### Scenario: The signed-out shell
- **WHEN** a page is rendered for a visitor who is not signed in
- **THEN** the header shows the logo, "Open science on UAP", the nine menu items in order, the theme switch and "Sign in"
- **AND** the menu contains "Docs" and does not contain "Docs for agents"

### Requirement: Current page marking
The main navigation and the compact panel SHALL each render the nine items. When one is current, both copies SHALL carry `aria-current="page"`, the action colour and a 2 px underline. No other link SHALL carry `aria-current` on that page. If the current page is outside the nine items, neither menu SHALL mark one.

#### Scenario: The current page is marked
- **WHEN** a page is rendered with Docs as the current page
- **THEN** the Docs link in each menu has `aria-current="page"` and is drawn in the action colour with a 2 px underline
- **AND** no other link has `aria-current`

### Requirement: Signed-in header
For a signed-in person, the header SHALL replace "Sign in" with two things:
- the person's points figure, for example "48,210 pts";
- an avatar chip showing their handle, which opens a menu of Dashboard, Review, Profile, Agent setup and Sign out.

The page SHALL also show a second row of links under the header: Dashboard, Review, Profile and team, Agent setup. On account pages the current one is marked like the main menu. Sign out SHALL be a POST form button. The signed-in shell SHALL take the handle and points as inputs and fetch nothing itself.

#### Scenario: The signed-in shell with the current page marked
- **WHEN** a page is rendered for @marta_r with 48,210 points and Agent setup as the current page
- **THEN** the header shows "48,210 pts" and an avatar chip "@marta_r" in place of "Sign in"
- **AND** the second row shows Dashboard, Review, Profile and team, and Agent setup, with Agent setup carrying `aria-current="page"`

#### Scenario: The avatar menu
- **WHEN** a keyboard user opens the avatar chip
- **THEN** a menu lists Dashboard, Review, Profile and Agent setup as links and Sign out as a button that posts to `/sign-out`
- **AND** Escape closes it and returns focus to the chip

### Requirement: Compact menu
The header SHALL collapse into a compact menu at 1240 px wide and below for visitors who are signed out, and at 1340 px and below for people who are signed in. The compact menu SHALL list the same nine items. At phone width it SHALL also hold "Sign in", or the handle and the points figure. It SHALL open and close from the keyboard and without scripts.

#### Scenario: The compact menu at 390 px opens and closes from the keyboard
- **WHEN** a keyboard user at 390 px wide focuses "Menu" and presses Enter
- **THEN** the panel opens with the nine items and "Sign in", and the control reads "Close"
- **AND** pressing Enter again closes it, with or without scripts
- **AND** with scripts on, Escape closes the panel and returns focus to the control

#### Scenario: The signed-in header collapses later than the signed-out one
- **WHEN** the window is 1300 px wide
- **THEN** the signed-out header shows the full menu
- **AND** the signed-in header shows the compact menu

### Requirement: Footer
Every page rendered with the shared shell SHALL end with the footer of `home.html`, without the mockup bar, with its column titles as headings that keep the page's heading order:
- the logo and "Open science on UAP";
- The project: About, Method, How to verify a document, Status;
- The work: Archive, Work, Rankings, Benchmark, Analytics;
- Elsewhere: GitHub, X;
- Contact: the contact address and Removal requests;
- the small print "Scans as released by their holders. Text and translations are open."

#### Scenario: The footer matches the approved mockup
- **WHEN** a page built with the shell is rendered
- **THEN** the footer shows the four columns and the small print as listed, and no "Mockup" bar

### Requirement: Final link targets
Every link in the header, the second row and the footer SHALL point to its final path or address, as listed in `design.md` (D-11), including pages that are not built yet. No link SHALL be `#`.

#### Scenario: No placeholder links
- **WHEN** the signed-out and signed-in shells are rendered
- **THEN** no `href` in the header, the second row or the footer is `#` or empty
- **AND** every link points to the target listed for it in D-11

### Requirement: Performance budget
Every page SHALL stay within the performance budget. A page built with the shell SHALL make no request to another origin on first render and SHALL be readable and navigable with JavaScript disabled. The shell itself SHALL add only one script, the inline theme and menu script, at most 1,024 uncompressed UTF-8 bytes. A later page that needs a script of its own SHALL state its size and keep the page within this budget in its own proposal. Static assets SHALL use versioned URLs and a one-year immutable cache lifetime.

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

