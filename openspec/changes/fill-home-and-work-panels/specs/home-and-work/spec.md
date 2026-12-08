## MODIFIED Requirements

### Requirement: Pages built as the approved mockups
`GET /`, `GET /work` and `GET /practice` SHALL reproduce, in the shell and rendered on the server, the markup, sizes, words and behaviour of the approved mockups `home-fold-a.html`, `work.html` and `practice.html` in their "Row 23 alone" state. They SHALL carry real data in place of the sample data and the site's shared footer, and the only differences SHALL be the eleven departures as Fred answered them (P168) his answers to the four later questions (P175), listed under "Answers" in this change's design, and the departures of `fill-home-and-work-panels` (Home's atlas heading and single panel, the circles without the hover card, and Work's catalogued rows). No mockup sample figure, handle, document code or sponsor SHALL appear outside the collection drawings' lettering; a figure the committed catalogue gives, such as its 676 entries or 193 national archives, is real data even where the mockup shows the same number. Every visible word SHALL be a word of the mockups, a word already on the site and reused as the design names, or a word Fred approved in P168 (departure 9's N1 to N13 and departure 11.2's Points lines), or one of those words without its "s" at a count of one (P175), or a word of `fill-home-and-work-panels`'s requirements. `GET /` SHALL NOT render "Still Alone is being built.".

#### Scenario: Home signed out
- **WHEN** a signed-out visitor requests `GET /`
- **THEN** the page shows, in the drawn order, "Are we still alone?", the command bar with "Copy", "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI." with "Step by step", "No agent?" with "Settle a line", the live line with "as of", the document ticket and the sky ticket's frame, "Right now" with its six readouts, "The welcome film", and the later sections in the drawn order

#### Scenario: No sample data
- **WHEN** Home, Work and practice are rendered on an empty database
- **THEN** none of the mockups' sample numbers, handles, document codes or sponsor names appears

### Requirement: Slots of other rows show Not available yet
Each slot that the design's "Who fills what" table assigns to a row not on `main` SHALL keep its drawn frame, heading, label and height and SHALL show "Not available yet". Elements that the "Row 23 alone" state removes SHALL be absent. A slot tagged for a row that is already on `main` SHALL change only through an answered departure or an approved change; today those are row 12's Translating leader (departure 5), and row 16's archive atlas, "Who holds the files" and Work's "Catalogued, not yet open" (`fill-home-and-work-panels`). Home SHALL NOT show "The sky atlas" panel or the word "Not available yet" in its atlas section.

#### Scenario: Row 16 on main
- **WHEN** Home is rendered
- **THEN** "The archive atlas" panel shows the world map and "Who holds the files" shows the bar, neither shows "Not available yet", "The sky atlas" is absent, and no "Search the finished text" field is present

#### Scenario: Science not open
- **WHEN** Work is rendered before rows 30 and 32 are on `main`
- **THEN** the Science column shows its icon, "Science" and "Not available yet", and the count line has no "open projects" part

## ADDED Requirements

### Requirement: Home draws the archive atlas and the holders from the catalogue
Home's atlas section SHALL be headed "Where the files are." and SHALL hold one panel, "The archive atlas", across the grid's full width, then "Who holds the files". The panel SHALL show the key "open now" and "catalogued" at every width, the world map that `/archive` draws, built by the same function from the committed catalogue, and the strip "<entries> collections · <countries> countries · international bodies · <N> open now" with "Browse the archive" linking `/archive`, where N is the published `collections_open`. A missing or null `collections_open` SHALL show "Not available right now" in place of "<N> open now" and SHALL NOT show 0. A country's circle SHALL be filled when one of the open collections Home already reads belongs to that country by the mapping `/archive` uses, and SHALL link `/archive?country=<code>`. When that read fails, every circle SHALL be drawn as catalogued and its title SHALL say "— Collection status unavailable."; the strip SHALL still follow the publication. "Who holds the files" SHALL show the bar `/archive` draws from each entry's `kind`, built by the same function, with the entries that have no `kind` left out. Home SHALL add no D1 read and no script for either.

#### Scenario: One collection open
- **WHEN** Home is rendered with one open collection that maps to a United States catalogue entry and a publication with `collections_open` 1
- **THEN** the United States circle is filled and links `/archive?country=us`, every other circle is drawn as catalogued, and the strip ends "1 open now" with "Browse the archive"

#### Scenario: Failed read of the open collections
- **WHEN** Home's read of the open collections fails and the publication holds `collections_open` 1
- **THEN** every circle is drawn as catalogued with "— Collection status unavailable." in its title, and the strip still ends "1 open now"

#### Scenario: No publication
- **WHEN** Home is rendered with no publication while the open collections are readable
- **THEN** the strip shows "Not available right now" in place of the open count, no figure reads 0 open, and the circles follow the open collections

#### Scenario: Holders as on the archive
- **WHEN** Home and `/archive` are rendered from the same catalogue
- **THEN** both bars have the same nine labels and counts, starting with "National archives and presidential libraries" at 193

### Requirement: Work lists the largest catalogued collections not open
Under "Catalogued, not yet open", Work SHALL list the nine largest catalogue entries, by the page figure `/archive` ranks with and by the same function, that are not mapped in `src/archive/projects.json` to a registry collection and whose parent is not so mapped. Each SHALL be a drawn `crow` row with the country's name, the entry's English title, "<holder> · <size>", where size is the entry's page figure as written followed by " pages" when it ends in a digit or "+", and "catalogued". The list's last item SHALL read "+ <N> more collections in <M> countries" with "Open the catalogue" linking `/archive`, where N counts the other entries this rule keeps and M their countries, not counting international bodies; when those include international bodies, the line SHALL end "in <M> countries and international bodies". A search, or a filter that matches no open collection, SHALL hide the heading and the whole list, on the server and with the page script, as before. The list SHALL depend on no D1 read, and Work SHALL add no script for it.

#### Scenario: Launch with one open collection
- **WHEN** Work is rendered while `br-an` is open
- **THEN** "Catalogued, not yet open" lists nine rows, none of them `br-an`'s catalogue entry, each ending "catalogued", and its last item is "+ N more collections in M countries" or "+ N more collections in M countries and international bodies", with "Open the catalogue"

#### Scenario: A search hides the catalogued list
- **WHEN** `/work?q=prato` is requested
- **THEN** the heading "Catalogued, not yet open", its rows and its "+ N more" line are hidden

#### Scenario: A collection in the registry is not listed as catalogued
- **WHEN** a registry collection is mapped in `src/archive/projects.json` to a catalogue entry that is among the largest
- **THEN** Work lists neither that entry nor its children under "Catalogued, not yet open", whatever the collection's state
