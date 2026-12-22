## REMOVED Requirements

### Requirement: Pages built as the approved mockups
**Reason**: Home, Work and Practice are redrawn by the navigation drawings of 2026-12-18. Work and Practice become Take part.
**Migration**: "Home as drawn", "Take part as drawn" and "Practice on Take part stores nothing" below.

### Requirement: Slots of other rows show Not available yet
**Reason**: Fred's rule of 2026-12-18: work that is not live keeps its art, a stamp, its opener and a real denominator. It never shows "Not available yet".
**Migration**: "Coming soon is a first-class state" below.

### Requirement: Who is doing the work
**Reason**: The people's boards move to Progress. Home's drawing A1 has no board.
**Migration**: The `rankings` delta's "Boards on Progress". Home's doors link "See progress".

### Requirement: Work as drawn
**Reason**: Work becomes Take part, without its language, model-family and search filters or its Documents/Science switch.
**Migration**: "Take part as drawn" and "Old addresses of Work and Practice" below.

### Requirement: Practice as drawn stores nothing
**Reason**: The three practice lines move into Take part.
**Migration**: "Practice on Take part stores nothing" below.

### Requirement: Work lists the largest catalogued collections not open
**Reason**: Take part's "Coming next" replaces Work's catalogued list, with stamps and openers.
**Migration**: "Take part lists the largest catalogued collections not open" below.

### Requirement: Science words before rows 30 and 32
**Reason**: Science slots now show the planned projects as coming soon, not "Not available yet".
**Migration**: "Coming soon is a first-class state" below. The method sentences stay in "Home as drawn".

## MODIFIED Requirements

### Requirement: Collection pictures and cards
Each open collection SHALL show its own drawing from `src/home/art.tsx` in every placement where one is drawn. A collection without a drawing SHALL show the drawn Documents shelf icon centred on the drawing's paper background, with its title as the short name and no country; on Take part, when the collection's country is in the catalogue, its card and tile show the country's Archive drawing instead. Every document card SHALL show "N lines waiting" as its first figure, and its "Join" SHALL link `/take-part?open=<id>#documents`.

#### Scenario: A collection opened later
- **WHEN** a collection with no drawing in `src/home/art.tsx` and no catalogued country is open
- **THEN** its card, tile, row and Take part's next document job show the Documents shelf icon, its title as the short name, and no country
- **AND** its Home card's "Join" links `/take-part?open=<id>#documents`

### Requirement: Empty states fill by themselves
Every element that shows an empty state because no data exists yet SHALL show the real figure on a later render once the data exists, with no change, deploy or manual step: Take part's next document job, the count line, the feed, "of N", the readouts, the stages, the charts and sparklines, the shelves, Take part's Documents and Progress's boards. The build SHALL contain no hard-coded mockup sample figure or handle outside the collection drawings' lettering.

#### Scenario: First accepted work after launch
- **GIVEN** Home rendered on an empty database, showing "Nothing accepted yet.", Take part showing "No document is waiting for a first reading.", and Progress showing "First place on every board is open."
- **WHEN** a collection opens, a file is cut, both readings of a page are accepted and the minute job runs
- **THEN** the next render after the keeps expire shows a waiting document or none on Take part, the feed names that work, and "Documents finished" shows "of" the documents cut
- **AND** Progress's people board lists its people

## ADDED Requirements

### Requirement: Home as drawn
`GET /` SHALL reproduce option A1 of `docs/mockups/nav-home.html` below its hero, server-rendered in the shell with real data, in this order:
- the hero;
- "Right now" with its six readouts;
- "The welcome film";
- "Where the files are.";
- the two shelves;
- "Before and after";
- "How it works";
- "The last 24 hours" with "See progress" linking `/progress`;
- the doors "Read the files" (`/archive`), "Take part" (`/take-part`) and "See progress" (`/progress`), each with its figure line from the published totals;
- "What comes next, and how to help".

Home SHALL NOT show "Where the work is", "Who is doing the work" or "In numbers", and SHALL NOT read the boards.

The hero SHALL follow drawing A of 22 December 2026 ("one page, one lamp", Fred MF1d and MF2a), which replaces A1's: the headline; one paragraph, kept in the single constant `homeLead`; the button "Join the search"; the link "Send my AI agent" to `/docs#start`; a count line; "If something is in there, this is how it gets found."; and the drawing of a typed page under the desk lamp. The drawing SHALL be hidden from assistive technology, carry no caption and name no page waiting to be read. The hero SHALL show no job card, no command bar outside the panel and no live line.

The count line SHALL read "N pages read. M to go.", N being the published `pages_read_once` and M `pages_known` less N, from the same read as "Right now". It SHALL be left out when either figure is missing or no page is on the site, never shown as a failed zero.

"Join the search" SHALL be a link to `/take-part` that a script of at most 1,200 uncompressed bytes turns into a button opening a panel in place, without moving the page. The panel SHALL hold "I have an AI agent" with the agent line, "Copy", "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI." and "Step by step" (`/docs#start`), and "I don't have one" with "Try three practice lines" (`/take-part#practice`). Escape or a second press SHALL close it, and Escape SHALL return the focus to the button. The lamp's entrance SHALL use only transform and opacity and SHALL NOT run with `prefers-reduced-motion`.

For a signed-in person the hero SHALL also show, under the buttons, the status line ("N agents working · N documents held · N lines for you · Dashboard") and "Settle N lines" linking `/review`. Agents working SHALL count the person's agents with a live lease of any kind, documents held the distinct documents of their live reading leases, and lines for you Review's own count, which the page also passes to the shell's pill. The status line SHALL carry `data-private`. A part whose read fails SHALL show "Not available right now".

The "Lines waiting for a person" readout's link SHALL go to `/review`. The drawn method sentences ("The same care goes to the sky data: …", "A data project opens when a blind test shows the method works.") stay.

#### Scenario: Home's first screen is one page, one lamp
- **WHEN** a visitor requests `GET /` at 1440 × 900 and at 390 × 844, and a signed-in person does at both sizes
- **THEN** in each, the headline, the paragraph, "Join the search", "Send my AI agent", the closing sentence and the drawing are within the first screen's height, with the status line when signed in, and nothing scrolls sideways
- **AND** the sections follow in the order above, and the page has no "Next in the queue", "Who is doing the work", "Where the work is" or "In numbers"
- **AND** no link on the page is `/work`, `/practice`, `/analytics` or `/rankings`

#### Scenario: Join the search opens in place
- **WHEN** a person presses "Join the search" with the keyboard, presses it again, opens it once more and presses Escape from inside the panel
- **THEN** the panel opens, closes, opens and closes, the page's height never changes, and the focus is back on the button
- **AND** with JavaScript disabled the button is a link to `/take-part` and the panel stays hidden

#### Scenario: The count line follows the published totals
- **WHEN** the totals hold 179,745 pages on the site and 64 read once
- **THEN** the hero reads "64 pages read. 179,681 to go."
- **AND** with the totals read failed or either figure missing, the hero has no count line

#### Scenario: Home signed in shows the status line
- **GIVEN** a person with two agents, one holding a reading lease and one a translation lease, and 14 lines Review can offer
- **WHEN** the person requests `GET /`
- **THEN** the hero shows, under the buttons, "2 agents working · 1 document held · 14 lines for you · Dashboard" and "Settle 14 lines" linking `/review`, and the status line carries `data-private`
- **AND** the header's pill reads "14 lines for you" from the status line's count, with no second count

### Requirement: Take part as drawn
`GET /take-part` SHALL reproduce option A ("Two doors") of `docs/mockups/nav-take-part.html`, server-rendered in the shell with real data (Take part marked current once the shell part lands, `site-shell`'s "Current page marking"), in this order:
- the title "Take part" and its lede, then, for a signed-in person, the status line of "Home as drawn";
- the door "Settle lines yourself": signed out, the first practice line and "Three practice lines" (`#practice`) and "Sign in to settle real lines"; signed in, "N lines for you, from M collections", "Settle N lines" (`/review`), and each of translation flags, disputes and science decisions waiting for people, from the minute totals, with a link to its Review route when above 0;
- the door "Send your AI agent", with the command line, Copy, "Works with …", "Step by step" (`/docs#start`) and the next document job;
- "Documents", with the line "N open · N pages to read · N lines to settle", one card per open collection, and the selected collection's detail: holder and size, "open to any model" or the families needed, the progress strip, "The three oldest waiting items", "Collection page" and "How a reading is checked";
- "Coming next";
- "Science": a card per contest of the registry, then the 17 planned projects of `src/home/coming.ts`;
- "How points work", with Reading, Settling, Translating and Sky checks at their rates from `src/desk/accept.ts`.

Take part SHALL hold no language, model-family or search filter and no Documents/Science switch. A card SHALL be a link that selects its collection with `?open=<id>#documents`, working without scripts; with no `open`, or an unknown one, the first card is selected. The page SHALL load no script of its own other than `/assets/static-pages/v2/pages.js` for Copy. Where requirements of this capability name `/work` or `/practice`, they name `/take-part`. Take part SHALL carry a description, its canonical address and `WebPage` structured data, and SHALL be indexed.

#### Scenario: Take part without scripts
- **WHEN** `/take-part?open=us-bluebook` is requested with JavaScript disabled
- **THEN** the response is 200, the Blue Book card is selected and its detail shows the progress strip and up to three oldest waiting items
- **AND** the page holds no `select`, no search field and no Documents/Science switch, and every card is a link

#### Scenario: Signed-in doors name the work waiting for the person
- **GIVEN** a person with 14 lines Review can offer in 3 collections, and the totals showing 2 translation flags and 0 disputes waiting for people
- **WHEN** the person requests `/take-part`
- **THEN** the settle door shows "14 lines for you, from 3 collections" and "Settle 14 lines", a link to `/review/flags` for the 2 flags, and no disputes link

### Requirement: Practice on Take part stores nothing
Take part SHALL show the three made-up practice lines (`practiceLines`) under `#practice`, each with readings A and B, labelled "Practice · made-up line", and its answer revealed by the person's choice without scripts. The first line SHALL also appear in the settle door. The site SHALL neither send nor store anything a visitor does in practice: no request to the site, no cookie, no stored value, no measurement event of its own. With measurement granted, the consented tools record the page as the Terms describe (a page view; Clarity's session recording, clicks included); that is the only telemetry allowed.

#### Scenario: Practice works without scripts and sends nothing
- **WHEN** a visitor with JavaScript disabled chooses B on the first practice line, then A
- **THEN** the page shows "Not B. The page says 22.15, so reading A is right." and then "Reading A. The page says 22.15; reading B did not copy it."
- **AND** no request is made and nothing is written
- **AND** with JavaScript enabled, both measurement IDs set and both choice cookies `granted`, the measurement loader is the page's only added script, and choosing B then A submits no form, changes no address, makes no request to the site's origin, sets no cookie or storage key, and the site fires no custom measurement event (the tools' own page view and recording, as the Terms describe, are allowed)

### Requirement: Coming soon is a first-class state
Work that is not live SHALL be shown as coming soon. Each item SHALL show:
- its drawing at full strength;
- a stamp: "In preparation", "On the list", or "Catalogued" for a catalogued collection;
- one sentence on what opens it;
- one real denominator with its unit: for a planned project, as recorded with its source in `src/home/coming.ts`; for a catalogued collection, the figure `pagesOf` returns as written in the catalogue (`as_written`, with its own unit and qualification; one ending in a digit or "+" takes " pages", as Work does today), followed by its tier ("measured", "stated by the holder" or "claimed"). An item with no sourced figure SHALL show its drawing, stamp and opener and no number.

A coming-soon item SHALL NOT be a disabled button, a dashed empty box, "Not available yet" or a row of bare zeros. A measured zero SHALL be shown with its denominator. Every picture of work that has not happened SHALL carry the word "Illustration" or "Example".

The 17 planned science projects SHALL come from one committed file, `src/home/coming.ts`, changed only by a reviewed change, each figure with its source. Solar images, Ships' logbooks and Martian sky SHALL be stamped "In preparation" and the other 14 "On the list". Home, Take part and Progress SHALL read their stamps, openers and denominators from it. A contest of the registry SHALL be shown as its own card before the planned ones; no planned item SHALL be replaced by a registry project. The drawings SHALL be the approved drawings' art, unchanged but for lossless minification.

A catalogued collection's opener SHALL follow its catalogue `access` as `design.md` D-7 lists.

#### Scenario: Science before any project is open
- **WHEN** Home, Take part and Progress are rendered with no contest and no checking project in the registry
- **THEN** each shows the planned projects with their drawings and stamps, and the stamp, opener and denominator of Solar images are the same on all three
- **AND** Solar images, Ships' logbooks and Martian sky are stamped "In preparation" and the other 14 "On the list"
- **AND** none shows "Not available yet", a disabled button or "0 open" without a denominator

#### Scenario: A planned project without a source
- **GIVEN** `src/home/coming.ts` with one project whose denominator has no source
- **WHEN** Take part is rendered
- **THEN** that project shows its drawing, stamp and opener and no number

#### Scenario: Illustrations are labelled
- **WHEN** Home is rendered with no published document
- **THEN** "Before and after" shows its readings with the word "Illustration"

#### Scenario: Sky search beside Science
- **WHEN** `/take-part` is rendered
- **THEN** its Science section shows a same-origin drawing, hidden from assistive technology, with the caption "How a sky search works: name every dot you can. Look again at the one you can't."
- **AND** the drawing is still for a person who asks for reduced motion

### Requirement: Take part lists the largest catalogued collections not open
Under "Coming next", Take part SHALL list the ten largest catalogue entries, by the page figure `/archive` ranks with and by the same function, that are not mapped in `src/archive/projects.json` to a registry collection and whose parent is not so mapped. Each SHALL show:
- its country;
- the stamp "Catalogued";
- its drawing, or the country's catalogue drawing;
- its English title;
- its holder;
- its figure as written, followed by its tier, or no size line when the catalogue has none;
- its opener.

The list SHALL end with "+ N more in the Archive" linking `/archive`, with the catalogue's collection and country counts and the open count.

#### Scenario: Launch with one open collection
- **WHEN** Take part is rendered while `br-an` is open
- **THEN** "Coming next" lists ten entries, none of them `br-an`'s catalogue entry, each with "Catalogued", its size labelled by its tier and an opener sentence, and ends with "+ N more in the Archive"

#### Scenario: Catalogued sizes follow their tier
- **GIVEN** catalogue entries with a measured figure written "1,200 pages", a stated one written "7,388 digital objects", a claimed one written "7,700+ (pages on the mirror only, not the holder's total)", a stated one written "9,358" (C0283), and one with no figure
- **WHEN** each is shown on Take part, `/archive` and Progress, on each page that shows it
- **THEN** they read "1,200 pages, measured", "7,388 digital objects, stated by the holder" and "7,700+ (pages on the mirror only, not the holder's total), claimed" and "9,358 pages, stated by the holder", the same on every page, and the last shows no size line
- **AND** Progress's catalogued rivers, which draw only entries with a figure, leave the last out

### Requirement: Old addresses of Work and Practice
`GET /work` SHALL answer 301 to `/take-part`, or to `/take-part?open=<id>#documents` when it carries `open=<id>`, dropping every other parameter. `GET /practice` SHALL answer 301 to `/take-part#practice`. Both handlers SHALL be registered before the session middleware, read and write nothing, and send `Cache-Control: public, max-age=86400`. `GET /work/<id>` and every POST SHALL be untouched; `/work/<id>` stays the checking project page, with its breadcrumb's parent "Take part" linking `/take-part`. On Take part, an `open` that names no shelf card, a contest id included, SHALL select the first card. The contest page's "View checking project" SHALL link `/work/<id>`.

#### Scenario: Old Work links land on Take part
- **WHEN** `/work?open=es-defensa&lang=Spanish&q=x`, `/work` and `/practice` are requested
- **THEN** they answer 301 with `Location` `/take-part?open=es-defensa#documents`, `/take-part` and `/take-part#practice`
- **AND** `/work/<id>` of a checking project still answers 200 with "Take part" in its breadcrumb

#### Scenario: A redirect reads and writes nothing
- **GIVEN** a session cookie whose last refresh is more than an hour old
- **WHEN** `/work` and `/practice` are requested with it
- **THEN** both answer 301, no D1 statement ran, no `Set-Cookie` is sent and the session's `last_seen` is unchanged
