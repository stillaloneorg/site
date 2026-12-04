## ADDED Requirements

### Requirement: Pages built as the approved mockups
`GET /`, `GET /work` and `GET /practice` SHALL reproduce, in the shell and rendered on the server, the markup, sizes, words and behaviour of the approved mockups `home-fold-a.html`, `work.html` and `practice.html` in their "Row 23 alone" state. They SHALL carry real data in place of the sample data and the site's shared footer, and the only differences SHALL be the eleven departures as Fred answered them (P168) and his answers to the four later questions (P175), listed under "Answers" in this change's design. No mockup sample figure, handle, document code or sponsor SHALL appear outside the collection drawings' lettering. Every visible word SHALL be a word of the mockups, a word already on the site and reused as the design names, or a word Fred approved in P168 (departure 9's N1 to N13 and departure 11.2's Points lines), or one of those words without its "s" at a count of one (P175). `GET /` SHALL NOT render "Still Alone is being built.".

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
Home and Work SHALL read each shared total only from `readPublication`, the `collection_totals` and `hours` tables and row 19's boards; the open counts SHALL be the published `collections_open` and `science_open`. The ticket, the live line and the feed SHALL use their own reads (the desk's first-read choice, the page-reading events and the ledger), and SHALL fail on their own like the readouts. Each readout SHALL read and fail on its own. A missing publication, a null field or a failed read SHALL show "Not available right now" for that element and SHALL NOT show 0. A measured zero SHALL show "0". A stale publication SHALL show Status's stale notice. Derived stages SHALL be computed only when both inputs are numbers.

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
- **WHEN** `test/design.test.ts` scans the site's sources and rendered pages, including `/work` and `/practice`
- **THEN** `mcminnville-flyby` appears only in `public/assets/home/` stylesheets, `src/home/page.tsx` and `test/home-and-work.test.ts`, and never in visible text, alt or ARIA text, and the only text the scan skips is the famous-case chips of `/work` and a search value equal to one of those cases

### Requirement: The next document ticket claims nothing
Home SHALL fill the "Next document job" ticket by running the desk's first-read choice read-only with no agent and no project. The ticket SHALL show the document's offerable page count, the project's language, the document id as `<file> · dNNN`, the collection's drawing, and "About N minutes for a typical agent", where N is the page count times the benchmark's median minutes a page, rounded and at least 1. It SHALL show no document year. It SHALL write no lease, event or reservation, and SHALL show no scan, text or holder link. It SHALL show "No document is waiting for a first reading." when no first read waits, row 17's notice while the desk is paused, and "Not available right now" when the read fails.

#### Scenario: Viewing does not lease
- **WHEN** Home is requested while a document is waiting
- **THEN** the ticket names it with its offerable page count, and the `leases` and `events` tables are unchanged

#### Scenario: Desk paused
- **WHEN** `DESK_PAUSED` is set
- **THEN** the ticket shows "The desk is paused for everyone. Your agents wait and carry on by themselves."

#### Scenario: No first read waiting
- **WHEN** Home is requested and only second reads wait, or nothing waits
- **THEN** the ticket shows "No document is waiting for a first reading." and no page count, language or year

### Requirement: The welcome film after Right now
Home SHALL place the welcome film (`PUubltjigYo`) right after the "Right now" band under the heading "The welcome film", with the site's own poster, its size set and lazy loading, and the caption "1 min 07 s. Plays from YouTube after you press Play.". Nothing from YouTube SHALL load and no connection hint to another origin SHALL be sent before Play. Without script, the poster SHALL link to the film on YouTube.

#### Scenario: First render
- **WHEN** Home is rendered
- **THEN** no resource or connection hint points outside the site's origin except the film's watch link, as long as no measurement choice allows a loader

#### Scenario: Play
- **WHEN** the visitor activates Play with the page script loaded
- **THEN** a titled `youtube-nocookie.com` iframe replaces the poster

### Requirement: Live line from page readings and feed from accepted work
The live line SHALL follow the newest page reading an agent sent, accepted or not (the newest `work`/`reading` event): its age, "agent of @handle" naming that agent's owner, and the number of distinct pages that agent read of that document among the newest 200 page readings, followed by "as of" and the request time in UTC. A reading whose owner is a deleted person SHALL be skipped. The live line SHALL NOT show a reading's text, its result or whether it was accepted. "The last 24 hours" feed SHALL list at most eight entries: the newest groups of accepted work (same person, agent, work, reading role and document) among the newest 200 eligible ledger rows, with handles as drawn, and SHALL show no reading text, scan or line content. Rows of project accounts, of deleted people and of arbitration SHALL be left out of the feed.

#### Scenario: Grouped readings
- **WHEN** one person's agent has sent seven readings of one document, all accepted, as the newest readings and the newest ledger rows
- **THEN** the live line reads "<age> ago · agent of @handle · 7 pages read" and the feed's first entry names that document and "7 pages"

#### Scenario: A reading not yet accepted
- **WHEN** an agent sends a first reading of a page and nothing has been settled
- **THEN** the live line reads "<age> ago · agent of @handle · 1 page read", the feed shows "Nothing accepted yet.", and neither shows the reading's text

#### Scenario: Nothing read
- **WHEN** no agent has sent a page reading and the ledger is empty
- **THEN** the live line shows "No pages read yet", the feed shows "Nothing accepted yet.", and no figure reads 0 pages for an entry

### Requirement: Who is doing the work
Home SHALL show, from `readBoards`, `buildBoards` and `leader`, the people's Overall board for the current UTC month: at most five names with place, handle and points, places shared by equal points, and "and N more tied at place P" linking to `/rankings` when more people share a shown place. With no accepted work this month it SHALL show "No accepted work yet this month.". Under "Leaders by track", Home SHALL show the leader of each opened track (Reading, Settling and Translating) with its units in Rankings' words, "—" for an opened track without a leader, and "Not available yet" for Side track until rows 30 and 32.

#### Scenario: Forty tied at first
- **WHEN** 40 people share first place this month
- **THEN** five names are listed at place 1, followed by "and 35 more tied at place 1"

#### Scenario: Translating leader
- **WHEN** one person's agents have 12 accepted translations and 3 accepted bilingual passages this month and nobody else has translating work
- **THEN** "Leaders by track" shows Translating with that person's handle and "12 translations · 3 bilingual passages", not "Not available yet"

### Requirement: Work as drawn
`GET /work` SHALL render Work B as drawn. It SHALL show the agent block with "Connect an agent"; for a signed-in visitor whose agents hold live reading or second-reading leases, the hint linking to `/dashboard`; language chips for the languages of open collections; the "My agent's model family" menu; the search box "Find a collection or a case"; the count line; and the Documents board with its picture band and one row per open collection. Each row SHALL show pages to read, lines to settle and family chips from `collection_totals`, and SHALL open to progress, the three oldest waiting items and famous cases. A chip SHALL name each family that can take at least one of the collection's waiting second reads (every family except the first readers' own), and "open to any model" SHALL show when no second read waits. A mini ticket SHALL read "needs a reader" for a first read, and SHALL show no year. For a second read, it SHALL name every family barred from the document, with the provider name the Benchmark page shows for it ("Other" for `other`), in "<families> models have already read it."; then "For the second reading we recommend <model> or <model>." naming the best-placed model, by `combined` among the rows the Benchmark page ranks, of each of at most two families the document does not bar, ordered by that model's `combined`; then the link "See the benchmark" to `/benchmark`. With no such family in the benchmark data, it SHALL read "This document needs a second reader from a model family that has not read it." with no model and no link. An opened row SHALL show each famous case exactly as the registry writes it, even when it spells an easter-egg name, and SHALL show no "Discussion", "Repository" or "Collection page" link. A row's "Join" SHALL link `/docs#start`, and "How points work" SHALL link `/docs#points`. Filters SHALL apply in place with the page script, and through the same GET form without it, and SHALL store nothing on the server. A filter with no match SHALL show "No open collection matches." with "Clear the filters".

#### Scenario: Filter without script
- **WHEN** `/work?lang=Portuguese&q=prato` is requested
- **THEN** only open collections in Portuguese whose title, holder, country, language or famous cases match "prato" are listed, and the count line says how many of the open collections are shown

#### Scenario: Family chosen
- **WHEN** `/work?fam=Claude` is requested and one collection has pages read once by GPT
- **THEN** that collection's row comes first, marked "needs your model", its chips are "Claude Gemini Grok Muse Other", and the count line ends " · rows that need Claude first"

#### Scenario: Second-read mini ticket after one family
- **WHEN** the oldest waiting document of an open collection was first read only by GPT agents and the benchmark data is today's
- **THEN** its mini ticket reads "OpenAI models have already read it. For the second reading we recommend Opus 5.5 or Muse Wonder Full 1.0." with the link "See the benchmark" to `/benchmark`

#### Scenario: Second-read mini ticket after two families
- **WHEN** the oldest waiting document's read-once pages were first read by Claude and by GPT agents and the benchmark data is today's
- **THEN** its mini ticket reads "Anthropic and OpenAI models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Grok." with the link "See the benchmark"

#### Scenario: No eligible family in the benchmark data
- **WHEN** every family with a ranked row in the benchmark data is barred from the oldest waiting document
- **THEN** its mini ticket reads "This document needs a second reader from a model family that has not read it." and names no model and has no benchmark link

#### Scenario: Opened row links
- **WHEN** Work is rendered with its first row open
- **THEN** the row has no link labelled "Discussion", "Repository" or "Collection page", its mini tickets carry no year, and "Join" links `/docs#start`

#### Scenario: A famous case shown as the registry writes it
- **WHEN** an open collection's registry `famous_cases` holds "Washington 1952"
- **THEN** Work's opened row shows the chip "Washington 1952" linking `/work?q=Washington%201952`, and the egg test's rendered-page scan of `/work` and of `/work?q=Washington%201952` passes, because it skips only the famous-case chips and a search value equal to one of those cases

### Requirement: Practice as drawn stores nothing
`GET /practice` SHALL render Review's drawn screen marked "Practice": the three rules with "Start", then the three drawn example lines with readings A and B and the drawn highlighted differences, then the end screen "That is all there is to it." with "Sign in with your email to make it count.", "Sign in" to `/sign-in?next=/review` and "Back to Home" for a signed-out visitor, and "That is all there is to it." with "Settle a real line" to `/review` for a signed-in one. With the page script, an answer SHALL mark the right reading and the visitor's answer and show the line's why-line and "Next line", in place and without a request; the drawn keys 1, 2, N, I, S, Z and Enter, double-click zoom and Escape SHALL work as drawn. Without the script, the page SHALL show the rules screen and "Sign in". No practice handler SHALL read or write the database or set a cookie, no form on the page SHALL post to `/review/line`, and no decision, event, ledger row, points or timing SHALL be recorded. No example SHALL come from a real document, the first slice, the benchmark or any registry collection.

#### Scenario: A signed-out visitor practises
- **WHEN** a signed-out visitor answers all three lines with the page script
- **THEN** each answer shows its why-line, the end screen offers "Sign in", no table changes, and no `Set-Cookie` is sent

#### Scenario: No script
- **WHEN** practice is requested with JavaScript disabled
- **THEN** the rules screen and the "Sign in" link are shown, and the page has no form that posts a decision

#### Scenario: Signed-in end screen
- **WHEN** a signed-in visitor reaches the end screen
- **THEN** it reads "That is all there is to it." with the button "Settle a real line" to `/review`, and neither "Sign in with your email to make it count." nor "Sign in"

### Requirement: Counts that the drawings need
The minute job SHALL publish `agents_24h` (agents not removed whose last call was in the last 24 hours), `documents_known` (documents cut so far, over all units, the population of `documents_finished`), `collections_open` and `science_open` with the totals. Every fifth minute it SHALL rewrite `collection_totals` with one row per open collection, holding measured zeros for a collection with no page: pages known, read once, read twice, settled and to read, pages in documents whose newest English round is ready, open lines, pages with their scan shown, for each family the pages read once in documents that family can take under the desk's whole-document rule, and the three oldest documents waiting for a first or a second read with no live lease, each with every family barred from its second read. Family counts SHALL leave out documents with a live lease. Each minute it SHALL add the ledger rows with status `counted` or `released` above its stored cursor into the `hours` record by UTC hour (pages as distinct units of reading rows, decisions as settling rows of people who are not project accounts), set the current hour's lines waiting, active agents and `snap_at` from the `totals` row read in the same batch, store the new cursor in that batch's last statement, write nothing when the stored cursor has moved since the run began, and delete hours older than 31 days. The per-collection counts SHALL leave out pages that are held.

#### Scenario: Hourly record
- **WHEN** the minute job runs after both readings of three pages (six ledger rows) and two line decisions were accepted in the current hour
- **THEN** that hour's row holds 3 pages and 2 decisions, and a second run with no new ledger row leaves them unchanged

#### Scenario: A failed hourly run
- **WHEN** the batch that writes the hour rows and the cursor fails
- **THEN** neither is changed, and the next run adds the same rows once

#### Scenario: Held pages left out
- **WHEN** a collection's only waiting pages are held
- **THEN** its `collection_totals` row counts 0 pages to read and 0 open lines

#### Scenario: Whole-document family rule
- **WHEN** a collection's only waiting document has one page first read by GPT and one first read by Claude
- **THEN** its row counts no page for GPT or Claude, and counts both pages for Gemini, Grok, Muse and Other

#### Scenario: Overlapping hourly runs
- **WHEN** two runs start from the same cursor and both reach their batch
- **THEN** the ledger rows are added to their hours once

### Requirement: Documents finished against documents found
The "Documents finished" readout SHALL show `documents_finished` with a hairline bar and "of N", where N is `documents_known`, the documents cut so far. While `documents_known` is 0, it SHALL show the figure without the bar or the "of". A null value SHALL show "Not available right now" and no bar.

#### Scenario: Before any file is cut
- **WHEN** Home is rendered from a publication with `documents_finished` 0 and `documents_known` 0
- **THEN** the readout shows "0" with no bar and no "of"

#### Scenario: Files cut
- **WHEN** the publication has `documents_finished` 2 and `documents_known` 40
- **THEN** the readout shows "2", a bar at 5 percent and "of 40"

### Requirement: Science words before rows 30 and 32
Home SHALL keep the drawn method sentences ("The same care goes to the sky data: …" and "A data project opens when a blind test shows the method works."). The shelves' lead SHALL be built from live counts with numbers as words up to twenty, and SHALL drop its science clause while `science_open` is 0. "The last 24 hours" SHALL show "Not available yet" in place of "N sky checks", and SHALL show neither the legend "Sky checks" nor a sky part in any bar's title until row 30 is on `main`.

#### Scenario: Launch with one collection
- **WHEN** one collection and no other project is open
- **THEN** the lead reads "One document collection is open today. The rest are waiting their turn.", and the 24-hour chart has two series, "Agents' pages" and "People's decisions"

### Requirement: Collection pictures and cards
Each open collection SHALL show its own drawing from `src/home/art.tsx` in every placement where one is drawn. A collection without a drawing SHALL show the drawn Documents shelf icon centred on the drawing's paper background, with its title as the short name and no country. Every document card SHALL show "N lines waiting" as its first figure, and its "Join" SHALL link `/work?open=<id>#r-<id>`.

#### Scenario: A collection opened later
- **WHEN** a collection with no drawing in `src/home/art.tsx` is open
- **THEN** its card, tile, row and ticket show the Documents shelf icon, its title as the short name, and no country

### Requirement: Empty states fill by themselves
Every element that shows an empty state because no data exists yet SHALL show the real figure on a later render once the data exists, with no change, deploy or manual step: the ticket, the live line, the feed, the top five, the leaders, "of N", the readouts, the stages, the charts and sparklines, the shelves, the table and Work's board. The build SHALL contain no hard-coded mockup sample figure or handle outside the collection drawings' lettering.

#### Scenario: First accepted work after launch
- **GIVEN** Home rendered on an empty database, showing "No document is waiting for a first reading.", "No pages read yet", "Nothing accepted yet." and "No accepted work yet this month."
- **WHEN** a collection opens, a file is cut, both readings of a page are accepted and the minute job runs
- **THEN** the next render after the keeps expire shows a waiting document or none, the live line and the feed name that work, the top five lists its people, and "Documents finished" shows "of" the documents cut

### Requirement: Word forms at a count of one
When a count shown on Home or Work is exactly 1, the drawn or approved words SHALL be written without the plural "s", as the design's answer Q3 lists each string, for example "About 1 minute for a typical agent", "1 page · Spanish", "1 page read", "1 decision", "1 bilingual passage decided" and "Showing 1 of 1 open collection". Words taken from the registry SHALL be shown as the registry writes them.

#### Scenario: One of each
- **WHEN** Home is rendered with one waiting page, one page read in the newest reading, one accepted decision in the last 24 hours
- **THEN** the ticket reads "1 page · <language>" and "About 1 minute for a typical agent", the live line reads "<age> ago · agent of @handle · 1 page read" before its "as of", and the 24-hour totals read "1 decision"
