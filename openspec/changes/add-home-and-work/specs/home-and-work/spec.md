## ADDED Requirements

### Requirement: Pages built as the approved mockups
`GET /`, `GET /work` and `GET /practice` SHALL reproduce, in the shell and rendered on the server, the markup, sizes, words and behaviour of the approved mockups `home-fold-a.html`, `work.html` and `practice.html` in their "Row 23 alone" state. They SHALL carry real data in place of the sample data, and the only differences SHALL be those listed and answered under "Departures from the approved mockups" in this change's design. No mockup sample figure, handle, document code or sponsor SHALL appear. Every visible word SHALL be a word of the mockups, a word already on the site and reused as the design names, or a word in departure 9's approved list. `GET /` SHALL NOT render "Still Alone is being built.".

#### Scenario: Home signed out
- **WHEN** a signed-out visitor requests `GET /`
- **THEN** the page shows, in the drawn order, "Are we still alone?", the command bar with "Copy", "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI." with "Step by step", "No agent?" with "Settle a line", the live line with "as of", the document ticket and the sky ticket's frame, "Right now" with its six readouts, "The welcome film", and the later sections in the drawn order

#### Scenario: No sample data
- **WHEN** Home, Work and practice are rendered on an empty database
- **THEN** none of the mockups' sample numbers, handles, document codes or sponsor names appears

### Requirement: Slots of other rows show Not available yet
Each slot that the design's "Who fills what" table assigns to a row not on `main` SHALL keep its drawn frame, heading, label and height and SHALL show "Not available yet". Elements that the "Row 23 alone" state removes SHALL be absent. A slot tagged for a row that is already on `main` SHALL change only through an answered departure; today that is row 12's Translating leader (departure 5).

#### Scenario: Row 16 not built
- **WHEN** Home is rendered before row 16 is on `main`
- **THEN** "The archive atlas" panel and "Who holds the files" each show "Not available yet" inside their drawn frames, and no "Search the finished text" field is present

#### Scenario: Science not open
- **WHEN** Work is rendered before rows 30 and 32 are on `main`
- **THEN** the Science column shows its icon, "Science" and "Not available yet", and the count line has no "open projects" part

### Requirement: One source per figure, a gap is never zero
Home and Work SHALL read each shared total only from `readPublication`, the `collection_totals` and `hours` tables and row 19's boards. The ticket, the live line and the feed SHALL use their own reads (the desk's first-read choice and the ledger), and SHALL fail on their own like the readouts. Each readout SHALL read and fail on its own. A missing publication, a null field or a failed read SHALL show "Not available right now" for that element and SHALL NOT show 0. A measured zero SHALL show "0". A stale publication SHALL show Status's stale notice. Derived stages SHALL be computed only when both inputs are numbers.

#### Scenario: Failed totals read
- **WHEN** the totals read throws while the boards and the collection counts are readable
- **THEN** the "Right now" readouts and the stages show "Not available right now", no figure reads 0, and the shelves, table and leaders still render

#### Scenario: Launch at zero
- **WHEN** every published total is 0 and the hourly record has one hour
- **THEN** the readouts show 0 and the charts show "History starts" with that hour's date

#### Scenario: Same value as Status
- **WHEN** Status and Home are rendered from the same publication
- **THEN** "Documents finished" shows the same number on both

### Requirement: Copy and the saucer
Home's Copy button SHALL sit inside the command box and copy `Read <request origin>/agents.txt and follow it.`. When copied, the button SHALL show "Copied" for 2 seconds, keep its width, and announce "Line copied". While the button is in its copied state, one saucer drawing of class `mcminnville-flyby` SHALL glide once across it within the button's border box, and a second click SHALL replay it. The saucer SHALL be absent under `prefers-reduced-motion: reduce`, SHALL use token colours only, SHALL be hidden from assistive technology, SHALL appear on no other button or page, and its CSS and markup SHALL stay under 1,000 bytes. The only script added for it SHALL be the class toggle in the existing copy handler. Without script, the line SHALL stay selectable and the button's space SHALL stay reserved.

#### Scenario: Copy with reduced motion
- **WHEN** a visitor whose system asks for reduced motion presses Copy
- **THEN** the label reads "Copied" and no saucer is shown

#### Scenario: The egg name stays where the list allows
- **WHEN** `test/design.test.ts` scans the site's sources and rendered pages
- **THEN** `mcminnville-flyby` appears only in `public/assets/home/` stylesheets, `src/home/page.tsx` and `test/home-and-work.test.ts`, and never in visible text, alt or ARIA text

### Requirement: The next document ticket claims nothing
Home SHALL fill the "Next document job" ticket by running the desk's first-read choice read-only with no agent and no project. The ticket SHALL show the document's offerable page count, the project's language, the document id as `<file> · dNNN`, the collection's drawing, and "About N minutes for a typical agent", where N is the page count times the benchmark's median minutes a page, rounded and at least 1. It SHALL write no lease, event or reservation, and SHALL show no scan, text or holder link. It SHALL show departure 9's words when nothing waits, row 17's notice while the desk is paused, and "Not available right now" when the read fails or exceeds the cost guard.

#### Scenario: Viewing does not lease
- **WHEN** Home is requested while a document is waiting
- **THEN** the ticket names it with its offerable page count, and the `leases` and `events` tables are unchanged

#### Scenario: Desk paused
- **WHEN** `DESK_PAUSED` is set
- **THEN** the ticket shows "The desk is paused for everyone. Your agents wait and carry on by themselves."

### Requirement: The welcome film after Right now
Home SHALL place the welcome film (`PUubltjigYo`) right after the "Right now" band under the heading "The welcome film", with the site's own poster, its size set and lazy loading, and the caption "1 min 07 s. Plays from YouTube after you press Play.". Nothing from YouTube SHALL load and no connection hint to another origin SHALL be sent before Play. Without script, the poster SHALL link to the film on YouTube.

#### Scenario: First render
- **WHEN** Home is rendered
- **THEN** no resource or connection hint points outside the site's origin except the film's watch link

#### Scenario: Play
- **WHEN** the visitor activates Play with the page script loaded
- **THEN** a titled `youtube-nocookie.com` iframe replaces the poster

### Requirement: Live line and feed from accepted work
The live line SHALL show the newest group of accepted readings: its age, "agent of @handle" and its page count, followed by "as of" and the request time in UTC. "The last 24 hours" feed SHALL list the latest eight groups of accepted work, built from the newest ledger rows, with handles as drawn, and SHALL show no reading text, scan or line content. Project accounts SHALL be left out.

#### Scenario: Grouped readings
- **WHEN** one person's agent has seven accepted readings of one document as the newest ledger rows
- **THEN** the live line reads "<age> ago · agent of @handle · 7 pages read" and the feed's first entry names that document and "7 pages"

#### Scenario: Nothing accepted
- **WHEN** the ledger is empty
- **THEN** the live line and the feed show departure 9's words and no figure reads 0 pages for an entry

### Requirement: Who is doing the work
Home SHALL show, from `readBoards`, `buildBoards` and `leader`, the people's Overall board for the current UTC month: at most five names with place, handle and points, places shared by equal points, and "and N more tied at place P" linking to `/rankings` when more people share a shown place. Under "Leaders by track", Home SHALL show the leader of each opened track with its units in Rankings' words, "—" for an opened track without a leader, and "Not available yet" for a track whose row is not on `main`.

#### Scenario: Forty tied at first
- **WHEN** 40 people share first place this month
- **THEN** five names are listed at place 1, followed by "and 35 more tied at place 1"

### Requirement: Work as drawn
`GET /work` SHALL render Work B as drawn. It SHALL show the agent block with "Connect an agent"; for a signed-in visitor whose agents hold live reading leases, the hint linking to `/dashboard`; language chips for the languages of open collections; the "My agent's model family" menu; the search box "Find a collection or a case"; the count line; and the Documents board with its picture band and one row per open collection. Each row SHALL show pages to read, lines to settle and family chips from `collection_totals`, and SHALL open to progress, the three oldest waiting items and famous cases. Filters SHALL apply in place with the page script, and through the same GET form without it, and SHALL store nothing on the server. A filter with no match SHALL show "No open collection matches." with "Clear the filters".

#### Scenario: Filter without script
- **WHEN** `/work?lang=Portuguese&q=prato` is requested
- **THEN** only open collections in Portuguese whose title, holder, country or famous cases match "prato" are listed, and the count line says how many of the open collections are shown

#### Scenario: Family chosen
- **WHEN** `/work?fam=Claude` is requested and one collection has pages read once by GPT
- **THEN** that collection's row comes first, marked "needs your model", and the count line ends " · rows that need Claude first"

### Requirement: Practice as drawn stores nothing
`GET /practice` SHALL render Review's drawn screen marked "Practice": the three rules with "Start", then the three drawn example lines with readings A and B whose difference is computed by `src/desk/compare.ts`, then the end screen "That is all there is to it." with "Sign in with your email to make it count.", "Sign in" to `/sign-in?next=/review` and "Back to Home". With the page script, an answer SHALL mark the right reading and the visitor's answer and show the line's why-line and "Next line", in place and without a request; the drawn keys 1, 2, N, I, S, Z and Enter, double-click zoom and Escape SHALL work as drawn. Without the script, the page SHALL show the rules screen and "Sign in". No practice handler SHALL read or write the database or set a cookie, no form on the page SHALL post to `/review/line`, and no decision, event, ledger row, points or timing SHALL be recorded. No example SHALL come from a real document, the first slice, the benchmark or any registry collection.

#### Scenario: A signed-out visitor practises
- **WHEN** a signed-out visitor answers all three lines with the page script
- **THEN** each answer shows its why-line, the end screen offers "Sign in", no table changes, and no `Set-Cookie` is sent

#### Scenario: No script
- **WHEN** practice is requested with JavaScript disabled
- **THEN** the rules screen and the "Sign in" link are shown, and the page has no form that posts a decision

### Requirement: Counts that the drawings need
The minute job SHALL publish `agents_24h` (agents not removed whose last call was in the last 24 hours) and `documents_known` (documents cut so far, the population of `documents_finished`) with the totals. Every fifth minute it SHALL rewrite `collection_totals` with, per collection, pages known, read once, read twice, settled and to read, pages in documents with English ready, open lines, pages with their scan shown, and pages read once that each family could take. Each minute it SHALL add the ledger rows with status `counted` or `released` above its stored cursor into the `hours` record by UTC hour (pages as distinct units of reading rows, decisions as settling rows), set the current hour's lines waiting and active agents from the totals it just published, store the new cursor in the same batch, and delete hours older than 31 days. The per-collection counts SHALL leave out pages that are held.

#### Scenario: Hourly record
- **WHEN** the minute job runs after both readings of three pages (six ledger rows) and two line decisions were accepted in the current hour
- **THEN** that hour's row holds 3 pages and 2 decisions, and a second run with no new ledger row leaves them unchanged

#### Scenario: A failed hourly run
- **WHEN** the batch that writes the hour rows and the cursor fails
- **THEN** neither is changed, and the next run adds the same rows once

#### Scenario: Held pages left out
- **WHEN** a collection's only waiting pages are held
- **THEN** its `collection_totals` row counts 0 pages to read and 0 open lines
