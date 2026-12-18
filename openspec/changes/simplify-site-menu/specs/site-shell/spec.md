## MODIFIED Requirements

### Requirement: Signed-out header
Every page rendered with the shared shell SHALL open with a skip-to-content link and a header. The header SHALL hold:
- the logo, linking to `/`;
- the line "Open science on UAP";
- a menu of nine items in this order: Archive, Sightings, Work, Review, Rankings, Benchmark, Analytics, Roadmap, Support;
- the theme switch;
- "Sign in".

Docs and About SHALL NOT be in the menu; the footer links to both. The logo's name SHALL be live text in the logo font, and its yellow SHALL come from the yellow token.

#### Scenario: The signed-out shell
- **WHEN** a page is rendered for a visitor who is not signed in
- **THEN** the header shows the logo, "Open science on UAP", the nine menu items in order, the theme switch and "Sign in"
- **AND** neither menu contains "Docs" or "About", and the footer links to `/docs` and `/about`

### Requirement: Current page marking
The main navigation and the compact panel SHALL each render the nine items. When one is current, both copies SHALL carry `aria-current="page"`, the action colour and a 2 px underline. No other link in the header SHALL carry `aria-current` on that page, except that Review, which is also in the avatar menu, is marked there too for a signed-in person. If the current page is outside the nine items, neither menu SHALL mark one.

#### Scenario: The current page is marked
- **WHEN** a page is rendered with Roadmap as the current page
- **THEN** the Roadmap link in each menu has `aria-current="page"` and is drawn in the action colour with a 2 px underline
- **AND** no other link in the header has `aria-current`

### Requirement: Signed-in header
For a signed-in person, the header SHALL replace "Sign in" with two things:
- the person's points figure, for example "48,210 pts";
- an avatar chip showing their handle, which opens a menu of Dashboard, Review, Profile and team, My public page, Agent setup and Sign out, at every width.

The avatar menu SHALL be the only place the account links appear: the page SHALL show no second row of links under the header. On account pages the avatar menu marks the current one with `aria-current="page"`. Sign out SHALL be a POST form button. The signed-in shell SHALL take the handle and points as inputs and fetch nothing itself.

#### Scenario: The signed-in shell with the current page marked
- **WHEN** a page is rendered for @marta_r with 48,210 points and Agent setup as the current page
- **THEN** the header shows "48,210 pts" and an avatar chip "@marta_r" in place of "Sign in"
- **AND** the page has no second row of account links (no `.subnav`)
- **AND** the avatar menu's Agent setup link carries `aria-current="page"` and is the only link that does

#### Scenario: The avatar menu
- **WHEN** a keyboard user opens the avatar chip
- **THEN** a menu lists Dashboard, Review, Profile and team, My public page and Agent setup as links and Sign out as a button that posts to `/sign-out`
- **AND** Escape closes it and returns focus to the chip

### Requirement: Final link targets
Every link in the header, the avatar menu and the footer SHALL point to its final path or address, as listed in `design.md` (D-11), including pages that are not built yet. No link SHALL be `#`.

#### Scenario: No placeholder links
- **WHEN** the signed-out and signed-in shells are rendered
- **THEN** no `href` in the header, the avatar menu or the footer is `#` or empty
- **AND** every link points to the target listed for it in D-11
