## MODIFIED Requirements

### Requirement: Signed-out header
Every page rendered with the shared shell SHALL open with a skip-to-content link and a header. The header SHALL hold:
- the logo, linking to `/`;
- the line "Open science on UAP";
- a menu of five items in this order: Archive (`/archive`), Take part (`/take-part`), Progress (`/progress`), Roadmap (`/roadmap`), Support (`/support`);
- the theme switch;
- "Sign in".

Home SHALL be reached by the logo and SHALL NOT be a menu item. Docs, About and Benchmark SHALL NOT be in the menu; the footer links to them. The logo's name SHALL be live text in the logo font, and its yellow SHALL come from the yellow token.

#### Scenario: The signed-out shell
- **WHEN** a page is rendered for a visitor who is not signed in
- **THEN** the header shows the logo linking `/`, "Open science on UAP", the five menu items in order with their addresses, the theme switch and "Sign in"
- **AND** neither menu contains "Home", "Work", "Sightings", "Review", "Rankings", "Analytics", "Benchmark", "Docs" or "About"

### Requirement: Current page marking
The main navigation and the compact panel SHALL each render the five items. When one is current, both copies SHALL carry `aria-current="page"`, the action colour and a 2 px underline. Archive SHALL be current on `/archive` and every page under it; Take part on `/take-part`; Progress on `/progress`; Roadmap on `/roadmap`; Support on `/support`. No other link in the header SHALL carry `aria-current` on that page, except that on an account page the avatar menu marks its own link. If the current page is outside the five items, neither menu SHALL mark one.

#### Scenario: The current page is marked
- **WHEN** `/progress` and `/take-part` are rendered
- **THEN** on each, its own link in each menu has `aria-current="page"` and is drawn in the action colour with a 2 px underline
- **AND** no other link in the header has `aria-current`

#### Scenario: A page outside the menu marks nothing
- **WHEN** `/benchmark` or `/docs` is rendered
- **THEN** no menu link has `aria-current`

### Requirement: Signed-in header
For a signed-in person, the header SHALL replace "Sign in" with:
- on Home and Take part only, the pill "N lines for you" linking `/review`, where N is the shell's `lines` input, written "100+" at 100 or more, and the pill absent when `lines` is 0 or missing;
- an avatar chip showing the handle, which opens, at every width, a menu headed by the handle and "N points this month", with the links Dashboard (`/dashboard`), Review (`/review`), Profile and team (`/account`), Agent setup (`/agent-setup`) and Account (`/account#account`), and Sign out.

The points figure SHALL NOT appear in the header row. The avatar menu SHALL be the only place the account links appear: the page SHALL show no second row of links under the header, and the menu SHALL NOT list "My public page". On account pages the avatar menu marks the current one with `aria-current="page"`. Sign out SHALL be a POST form button. The pill, the avatar chip's menu and the compact panel's handle line SHALL carry `data-private`.

The signed-in shell SHALL take the handle, points and lines as inputs and fetch nothing itself. Only Home and Take part SHALL pass `lines`, as the count of lines Review can offer the person that their status line already reads; every other page SHALL pass no `lines`, and its header SHALL show no pill and run no statement to count lines. When the status line's count fails, the page SHALL still render, with `lines` missing, never 0.

#### Scenario: The signed-in shell with the current page marked
- **WHEN** `/agent-setup` is rendered for @marta_r with 48,210 points and 14 lines for her, and `/take-part` is rendered for her
- **THEN** on `/agent-setup` the header shows an avatar chip "@marta_r" in place of "Sign in", no pill and no "48,210 pts" in the header row
- **AND** the avatar menu's head shows "48,210 points this month", and its Agent setup link carries `aria-current="page"` and is the only link that does
- **AND** on `/take-part` the header shows the pill "14 lines for you" linking `/review`
- **AND** the pill and the avatar menu carry `data-private`, and the menu has no "My public page"

#### Scenario: The pill is absent at zero and on a failed count
- **WHEN** `/take-part` is rendered for her with 0 lines for her, and again with the status line's count throwing
- **THEN** both responses are 200 with the avatar chip, neither has the pill, and neither shows "0 lines for you"

#### Scenario: The pill caps its count
- **GIVEN** 140 open lines Review can offer a person and 30 on pages their own agents read
- **WHEN** `/` is rendered for that person
- **THEN** the pill reads "100+ lines for you"

#### Scenario: The pill shows only on Home and Take part
- **GIVEN** a signed-in person with 3 lines Review can offer
- **WHEN** the person requests `/roadmap`, `/progress`, `/archive`, `/dashboard`, `/` and `/take-part`
- **THEN** only `/` and `/take-part` show the pill "3 lines for you", each from its status line's count with no second count
- **AND** the other four headers have no pill and run no statement to count the person's lines

#### Scenario: The avatar menu
- **WHEN** a keyboard user opens the avatar chip
- **THEN** a menu lists Dashboard, Review, Profile and team, Agent setup and Account as links to `/dashboard`, `/review`, `/account`, `/agent-setup` and `/account#account`, and Sign out as a button that posts to `/sign-out`
- **AND** Escape closes it and returns focus to the chip

### Requirement: Compact menu
The header SHALL collapse into a compact menu at 1100 px wide and below, for visitors who are signed out and for people who are signed in. The compact menu SHALL list the same five items. At phone width it SHALL also hold "Sign in", or the handle and the points figure; the pill SHALL stay in the header bar. It SHALL open and close from the keyboard and without scripts.

#### Scenario: The compact menu at 390 px opens and closes from the keyboard
- **WHEN** a keyboard user at 390 px wide focuses "Menu" and presses Enter
- **THEN** the panel opens with the five items and "Sign in", and the control reads "Close"
- **AND** pressing Enter again closes it, with or without scripts
- **AND** with scripts on, Escape closes the panel and returns focus to the control

#### Scenario: Both headers collapse at the same width
- **WHEN** the window is 1200 px wide, and then 1100 px wide
- **THEN** at 1200 px the signed-out and the signed-in headers both show the full menu
- **AND** at 1100 px both show the compact menu

### Requirement: Footer
Every page rendered with the shared shell SHALL end with the footer of `nav-home.html`, without the mockup bar, with its column titles as headings that keep the page's heading order:
- the logo and "Open science on UAP";
- The project: About, Method, How to verify a document, Roadmap, Support, Status;
- The work: Archive, Take part, Progress, Benchmark, Docs;
- Elsewhere: GitHub, X, YouTube;
- Contact: the contact address, Removal requests, Terms, Privacy, Cookie choices;
- the small print "Scans as released by their holders. Text and translations are open."

Take part SHALL link to `/take-part`, Progress to `/progress`, YouTube to `https://www.youtube.com/@stillaloneorg`, Terms to `/terms`, Privacy to `/terms#privacy` and Cookie choices to `/terms#cookie-choices`; the other links keep the targets of `design.md` D-11 of `add-design-system`.

#### Scenario: The footer matches the approved mockup
- **WHEN** a page built with the shell is rendered
- **THEN** the footer shows the four columns and the small print as listed, and no "Mockup" bar
- **AND** the footer contains no "Work", "Rankings" or "Analytics" link

#### Scenario: Footer links reach the agreed paths and About anchors
- **WHEN** the signed-out shell is rendered
- **THEN** the footer links Take part to `/take-part`, Progress to `/progress`, Benchmark to `/benchmark`, YouTube to `https://www.youtube.com/@stillaloneorg` right after X, Roadmap to `/roadmap`, Docs to `/docs`, Support to `/support`, Terms to `/terms`, Privacy to `/terms#privacy`, Cookie choices to `/terms#cookie-choices`, Method to `/about#method` and How to verify a document to `/about#verify`
- **AND** `/about` contains elements with `id="method"` and `id="verify"`, and `/terms` contains elements with `id="privacy"` and `id="cookie-choices"`

#### Scenario: The sky behind the top of the footer
- **WHEN** a page with the shared footer is rendered
- **THEN** a drawn band about 160 px high stands above the footer's links, dusk in light and night in dark, hidden from assistive technology and with no text over it
- **AND** one light crosses it in about 5 seconds of every 45, by transform and opacity only, and none moves for a person who asks for reduced motion

### Requirement: Final link targets
Every link in the header, the avatar menu and the footer SHALL point to its final path or address, as listed in the requirements above and in `redesign-site-navigation`'s `design.md` (D-1, D-2). No link SHALL be `#` or point to an address that answers 301.

#### Scenario: No placeholder or redirected links
- **WHEN** the signed-out and signed-in shells are rendered
- **THEN** no `href` in the header, the avatar menu or the footer is `#` or empty
- **AND** none is `/work`, `/practice`, `/analytics`, `/rankings` or `/sightings`
