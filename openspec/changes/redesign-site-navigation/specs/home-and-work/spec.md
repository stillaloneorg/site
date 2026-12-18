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
Each open collection SHALL show its own drawing from `src/home/art.tsx` in every placement where one is drawn. A collection without a drawing SHALL show the drawn Documents shelf icon centred on the drawing's paper background, with its title as the short name and no country. Every document card SHALL show "N lines waiting" as its first figure, and its "Join" SHALL link `/take-part?open=<id>#documents`.

#### Scenario: A collection opened later
- **WHEN** a collection with no drawing in `src/home/art.tsx` is open
- **THEN** its card, tile, row and ticket show the Documents shelf icon, its title as the short name, and no country
- **AND** its Home card's "Join" links `/take-part?open=<id>#documents`

## ADDED Requirements

### Requirement: Home as drawn
`GET /` SHALL reproduce option A1 of `docs/mockups/nav-home.html`, server-rendered in the shell with real data, in this order:
- the hero;
- "Next in the queue" with the document ticket and the sky ticket, inside the first screen at 1440 × 900 and 390 × 844;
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

For a signed-in person the hero SHALL show, in place of the command bar, the status line ("N agents working · N documents held · N lines for you · Dashboard") and "Settle N lines" linking `/review`. Agents working and documents held SHALL come from the owner's live leases and lines for you from Review's own count. A part whose read fails SHALL show "Not available right now".

"No agent? Settle a line" and the "Lines waiting for a person" readout's link SHALL go to `/take-part#practice` and `/review`. The drawn method sentences ("The same care goes to the sky data: …", "A data project opens when a blind test shows the method works.") stay.

#### Scenario: Home signed out keeps the queue in the first screen
- **WHEN** a visitor requests `GET /` at 1440 × 900
- **THEN** "Are we still alone?", the command bar with "Copy", "Next in the queue", the document ticket and the sky ticket are all within the first 900 px
- **AND** the sections follow in the order above, and the page has no "Who is doing the work", "Where the work is" or "In numbers"
- **AND** no link on the page is `/work`, `/practice`, `/analytics` or `/rankings`

#### Scenario: Home signed in shows the status line
- **GIVEN** a person whose two agents hold one reading lease and who has 14 lines Review can offer
- **WHEN** the person requests `GET /`
- **THEN** the hero shows "2 agents working · 1 document held · 14 lines for you · Dashboard" and "Settle 14 lines" linking `/review`, and no command bar

### Requirement: Take part as drawn
`GET /take-part` SHALL reproduce option A ("Two doors") of `docs/mockups/nav-take-part.html`, server-rendered in the shell with Take part marked current and real data, in this order:
- the title "Take part" and its lede, then, for a signed-in person, the status line of "Home as drawn";
- the door "Settle lines yourself": signed out, the first practice line and "Three practice lines" (`#practice`) and "Sign in to settle real lines"; signed in, "N lines for you, from M collections", "Settle N lines" (`/review`), and each of translation flags, disputes and science decisions waiting for people, from the minute totals, with a link to its Review route when above 0;
- the door "Send your AI agent", with the command line, Copy, "Works with …", "Step by step" (`/docs#start`) and the next document job;
- "Documents", with the line "N open · N pages to read · N lines to settle", one card per open collection, and the selected collection's detail: holder and size, "open to any model" or the families needed, the progress strip, "The three oldest waiting items", "Collection page" and "How a reading is checked";
- "Coming next";
- "Science";
- "How points work", with Reading, Settling, Translating and Sky checks at their rates from `src/desk/accept.ts`.

Take part SHALL hold no language, model-family or search filter and no Documents/Science switch. A card SHALL be a link that selects its collection with `?open=<id>#documents`, working without scripts; with no `open`, or an unknown one, the first card is selected. The page SHALL load no script of its own other than `/assets/static-pages/v2/pages.js` for Copy. Where requirements of this capability name `/work` or `/practice`, they name `/take-part`. Take part SHALL carry a description, its canonical address and `WebPage` structured data, and SHALL be indexed.

#### Scenario: Take part without scripts
- **WHEN** `/take-part?open=us-bluebook` is requested with JavaScript disabled
- **THEN** the response is 200, Take part is marked current, the Blue Book card is selected and its detail shows the progress strip and up to three oldest waiting items
- **AND** the page holds no `select`, no search field and no Documents/Science switch, and every card is a link

#### Scenario: Signed-in doors name the work waiting for the person
- **GIVEN** a person with 14 lines Review can offer in 3 collections, and the totals showing 2 translation flags and 0 disputes waiting for people
- **WHEN** the person requests `/take-part`
- **THEN** the settle door shows "14 lines for you, from 3 collections" and "Settle 14 lines", a link to `/review/flags` for the 2 flags, and no disputes link

### Requirement: Practice on Take part stores nothing
Take part SHALL show the three made-up practice lines (`practiceLines`) under `#practice`, each with readings A and B, labelled "Practice · made-up line", and its answer revealed by the person's choice without scripts. The first line SHALL also appear in the settle door. Nothing a visitor does in practice SHALL be sent or stored.

#### Scenario: Practice works without scripts and sends nothing
- **WHEN** a visitor with JavaScript disabled chooses B on the first practice line, then A
- **THEN** the page shows "Not B. The page says 22.15, so reading A is right." and then "Reading A. The page says 22.15; reading B did not copy it."
- **AND** no request is made and nothing is written

### Requirement: Coming soon is a first-class state
Work that is not live SHALL be shown as coming soon. Each item SHALL show:
- its drawing at full strength;
- a stamp: "In preparation", "On the list", or "Catalogued" for a catalogued collection;
- one sentence on what opens it;
- one real denominator with its unit (for a planned project, as recorded with its source in `src/home/coming.ts`; for a catalogued collection, its page figure as written, labelled "stated").

A coming-soon item SHALL NOT be a disabled button, a dashed empty box, "Not available yet" or a row of bare zeros. A measured zero SHALL be shown with its denominator. Every picture of work that has not happened SHALL carry the word "Illustration" or "Example".

The 17 planned science projects SHALL come from one committed file, `src/home/coming.ts`, changed only by a reviewed change. Home, Take part and Progress SHALL read their stamps, openers and denominators from it, and a contest or checking project of the registry SHALL replace its planned item once it exists. A planned project without a recorded source SHALL show no figure.

A catalogued collection's opener SHALL follow its catalogue `access` as `design.md` D-7 lists.

#### Scenario: Science before any project is open
- **WHEN** Home, Take part and Progress are rendered with no contest and no checking project in the registry
- **THEN** each shows the planned projects with their drawings and stamps, and the stamp, opener and denominator of Solar images are the same on all three
- **AND** none shows "Not available yet", a disabled button or "0 open" without a denominator

#### Scenario: A planned project without a source
- **GIVEN** `src/home/coming.ts` with one project whose denominator has no source
- **WHEN** Take part is rendered
- **THEN** that project shows its drawing, stamp and opener and no number

#### Scenario: Illustrations are labelled
- **WHEN** Home is rendered with no published document
- **THEN** "Before and after" shows its readings with the word "Illustration"

### Requirement: Take part lists the largest catalogued collections not open
Under "Coming next", Take part SHALL list the ten largest catalogue entries, by the page figure `/archive` ranks with and by the same function, that are not mapped in `src/archive/projects.json` to a registry collection and whose parent is not so mapped. Each SHALL show:
- its country;
- the stamp "Catalogued";
- its drawing, or the country's catalogue drawing;
- its English title;
- its holder;
- "stated" with its page figure as written;
- its opener.

The list SHALL end with "+ N more in the Archive" linking `/archive`, with the catalogue's collection and country counts and the open count.

#### Scenario: Launch with one open collection
- **WHEN** Take part is rendered while `br-an` is open
- **THEN** "Coming next" lists ten entries, none of them `br-an`'s catalogue entry, each with "Catalogued", "stated" and an opener sentence, and ends with "+ N more in the Archive"

### Requirement: Old addresses of Work and Practice
`GET /work` SHALL answer 301 to `/take-part`, or to `/take-part?open=<id>#documents` when it carries `open=<id>`, dropping every other parameter. `GET /practice` SHALL answer 301 to `/take-part#practice`. `GET /work/<id>` SHALL stay the checking project page, with its breadcrumb's parent "Take part" linking `/take-part`. A redirect SHALL read nothing from D1.

#### Scenario: Old Work links land on Take part
- **WHEN** `/work?open=es-defensa&lang=Spanish&q=x`, `/work` and `/practice` are requested
- **THEN** they answer 301 with `Location` `/take-part?open=es-defensa#documents`, `/take-part` and `/take-part#practice`
- **AND** `/work/<id>` of a checking project still answers 200 with "Take part" in its breadcrumb
