## Context

**The drawings.** Fred approved three mockups as drawn (P162, P163, P164): `SA/13-design/round3-row23/home-fold-a.html` (Home: option A "One bar" with the saucer on Copy; `home.html` and `home-fold-b.html` are superseded), `work.html` (Work B, with the model-family menu on, P148) and `practice.html`. Each has a review bar:
- "State": "Row 23 alone", "Launch day" and "Day one".
- "Who fills what": tags naming the row that fills each slot.
- On Work, "Model-family menu".

What each pass drew is recorded in `RF/mock23.out.md`, `mock23b.out.md`, `mock23c.out.md` and `mock23d.out.md`. Mockup chrome is not part of the page: the review bar and the bottom bar "Mockup · sample data · …".

**`main` at `a360505`, as this change finds it** [measured: the files named]:
- `GET /` renders "Still Alone is being built." outside the shell (`src/index.tsx`). `test/site.test.ts`, `test/static-pages.test.ts` and row 25's error-pages requirement assert it.
- The shell (`src/design/shell.tsx`) has the drawn top menu: Archive, Work, Rankings, Benchmark, Analytics, Roadmap, Docs, Support, About, the theme switch, and "Sign in" or the account menu. Its footer has more links than the drawing (departure 10).
- `/archive` and `/support` answer 404 until rows 16 and 28.
- Rows 11 (`/review`), 12 (translation), 17 (desk safeguards) and 26 (benchmark) are on `main`. Rows 13 to 16, 28, 30 and 32 are not.
- `widen-measured-pages` lets every page carry measurement after consent, so this change does not touch row 33.
- **Totals.** The minute job publishes one JSON row through `publishTotals` (`src/desk/totals.ts`). Its fields include `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished` and `second_waiting_<family>`. They count pages that are not held, in every project state. Pages read it through `readPublication` (`src/pages/status.tsx`), which returns values (null for a gap), the job's last run and `fataMorgana` (stale after 300 s). The job scans `units` once a minute.
- **Desk.** `queueChoiceSql` (`src/desk/leases.ts`), bound with no agent and no project, is a read-only preview of the next first-read document. A page read once can go to an agent of any other family and any other owner. Second reads prefer the pinned pairs in `src/desk/pairs.ts`. `deskPaused(env)` is in `src/desk/safeguards.ts`.
- **Events.** One `work`/`reading` event is written per page reading, with person, agent, family, collection and document. A settled line is a `decision`/`line_settled` event. The registry mirror writes `registry` events.
- **Ledger.** It holds accepted work, one row per unit, with `at`, `work`, `person` and `points`. Readings are accepted on settlement; settling, translation, arbitration and bilingual passages at once (`src/desk/accept.ts`).
- **Registry mirror** (`projects`). `data` holds `title`, `holder`, `language`, `translation` (boolean), `unit`, `unit_total`, `holder_units` and `famous_cases`. There is no country, picture or year.
- **`agents.last_call`** is updated at most once a minute per agent.
- **Rankings** (`src/rankings/board.ts`). `readBoards` keeps one grouped ledger read for 60 s. `buildBoards` and `leader` build the boards. `openedKinds` already includes translation (row 12). Rankings' unit words are in `src/rankings/page.tsx`.
- **Review** (row 11) on `main` is a simpler form than the drawn Review. Pull request 94 (`match-review-mockup`, approved departures in P159) rebuilds it as drawn, and practice reuses that screen. The comparison code is in `src/desk/compare.ts` (`align`, `compare`).
- **Film.** `Film` (`src/design/film.tsx`) renders a local poster inside a YouTube watch link. The shared `public/assets/static-pages/v1/pages.js` (1,312 bytes) swaps in a `youtube-nocookie.com` iframe on Play and handles Copy.
- **Welcome film.** Its id is `PUubltjigYo`, unlisted. Its poster is `15-videos/01-welcome/final/poster.webp`, 63,454 bytes [measured on the plan copy].
- **Tokens.** `public/assets/v2/tokens.css` lacks the drawing colours the mockups use: paper, stamp, picture background, plank, ink and the chart and terrain tones.
- **Easter eggs.** `test/design.test.ts` keeps the `eggs` table of allowed names and files. The project list `SA/08-brainstorm/easter-eggs/list.md` (166 entries) has no name for the saucer on Copy.

## Goals / Non-Goals

**Goals.**
- The three pages look and behave as drawn, in the "Row 23 alone" state.
- Every drawn figure has a real source on `main`, or one this change adds on Fred's order. A failed read is a gap, never zero (invariant 2).
- Every departure is listed once, with options.
- No visible word ships that Fred has not seen.

**Non-goals.**
- Filling other rows' slots.
- Polling or motion that imitates live data. The mockups removed it (mock23 C6, C12).
- Any write from a page view.
- A new table beyond the two in D-8.

## Decisions

### D-1. "As drawn" is the rule; which state ships

- The build reproduces the drawn markup, sizes, spacing, words and behaviour of `home-fold-a.html`, `work.html` and `practice.html`. It renders them on the server with real data in place of the sample data.
- It ships the **"Row 23 alone"** state. Every slot tagged for another row in "Who fills what" (D-3) keeps its drawn frame, heading, label and height, and shows "Not available yet" in the drawn meta style: 12 px mono, `--text-2`, centred in framed areas. Things that state removes stay absent, for example the archive atlas strip, the "670 to come" count, the catalogue end cards and the search box in "Where the work is".
- A slot tagged for a row that is already on `main` keeps the drawn "Not available yet" unless Fred's answer to a departure says otherwise. Only row 12's Translating leader is in that case today: departure 5. There is no automatic switch.
- Inside row 23's own sections, the look follows the drawn state that matches the data:
  - "Launch day" when there is data.
  - "Day one" when history is short or counts are small: "History starts 3 December 2026" (with the real first date) in empty charts and sparklines, short lists, and "—" for a track with no leader.
  - "Day one" also hides "Reading has quadrupled in a month." whenever it would be false (D-4).
- States neither drawing shows (nothing waiting, a failed read, a stale publication, a paused desk, a signed-in visitor on practice's last screen, singular counts, no JavaScript) are built from drawn parts. Their words are in departure 9.
- Sample-only content never ships:
  - the sample figures, handles, document codes and the sponsor list;
  - the shelves' "seventeen science projects";
  - the hero ticket drawing's sample text beyond the collection's drawing (D-4).
- Each drawn figure is filled from the source named in D-4 to D-6.
- The build exports the drawings: ticket and card pictures, shelf icons, step icons, rule pictures and the practice page. They come from the mockups' own markup or generator, **by collection and by placement**. Ticket, card, band tile, opened-row picture and mini ticket are different drawings in the mockups (for Spain, the ticket is a military letter and the card a telegram), and their phone crops come along too. The lettering inside a drawing is illustration. No sample identifier becomes a live label.
- The drawings stay **inline SVG**, as in the mockups, so they read the page's colour tokens and switch with the theme. Their shared filters and patterns (grain, shadow) sit once in an inline `<defs>` block. They live as JSX in `src/home/art.tsx`, keyed by project id and placement, with each collection's country, short name and short source as drawn.
- The drawing colours become tokens in `public/assets/v3/tokens.css`, in light and dark, which stays the only file with colour literals (invariant 10). `v2/tokens.css` stays for cached pages. The shell links `v3`.

### D-2. Routes, files and the shell

- `GET /` is Home: title "Open science on UAP", no menu item current.
- `GET /work` is Work, with "Work" current.
- `GET /practice` is practice, with no menu item current.
- All three are public and rendered in the shell. They follow the shell's cache rules: `private, no-cache` signed out, and the session's `private, no-store` signed in.
- Code lives in `src/home/` (`page.tsx`, `work.tsx`, `practice.tsx`, `art.tsx`, `counts.ts`) and is mounted in one `// row 23` block of `src/index.tsx`, which replaces the placeholder route.
- Signed in or out, the pages are the same except for the shell's account menu, Work's hint (D-5) and practice's last screen (departure 9).
- No page shows a person their own figures.
- Number format: as Analytics formats numbers (`toLocaleString("en-US")`).
- Times: "HH:MM UTC", as drawn; Status keeps its own format.
- Every readout reads and fails on its own. One failure shows its own gap, and the rest of the page renders.
- **Shared figures** (one source each, invariant 2) come only from `readPublication`, `collection_totals`, `hours` and `readBoards`.
- **Other reads** are not shared totals. Each one fails on its own and shows "Not available right now" in its place. They are:
  - the open `projects` list (shelf, table, chips, band);
  - the person's live reading leases (Work's hint);
  - the ticket preview;
  - the feed and live line;
  - `src/benchmark/data.json` (the ticket's minutes; the median is computed when the module loads).
- **Staleness.** `collection_totals` and `hours` count as stale when their newest `as_of` (or newest snapshot) is older than 15 minutes [design value: three missed five-minute writes]. A stale per-collection figure shows "Not available right now", as Status treats a stale publication.
- **Short-lived keeps.** The ticket preview, the feed, the `hours` series and the `collection_totals` rows are each kept per Worker for 60 seconds, as `readBoards` keeps the boards, so a burst of visits makes one read a minute.

### D-3. Who fills what

Each row in this table replaces the "Not available yet" slot it fills with the drawn section. That row's tasks name the slot.

| Slot (page) | Row | In the shipped state |
| --- | --- | --- |
| The archive atlas panel, its strip "N collections · N countries · N open now", "Browse the archive" (Home) | 16 | frame and title "The archive atlas", "Not available yet" centred |
| "Who holds the files" (Home) | 16 | heading, "Catalogued collections, by kind of holder", "Not available yet" in a 140 px area |
| Documents shelf: "N to come", the catalogued cards, the end card "and N more collections · Open the catalogue" (Home) | 16 | "N open" stays; one card-sized slot with "Not available yet" after the open cards; no end card |
| Search "Search the finished text: a name, a place, a date" in "Where the work is" (Home) | 16 | absent |
| "· N to come · N countries" on the Documents board, "Catalogued, not yet open" rows, "+ N more collections in N countries · Open the catalogue", "Collection page" link in an opened row (Work) | 16 | "N open" stays; the divider and one row-height slot "Not available yet"; the rest absent |
| Sky ticket "Next sky job" (Home hero) | 30, 32 | ticket frame, label without dot, "Not available yet" |
| "Sky candidates checked" readout (Home) | 30, 32 | label, "Not available yet" in place of the figure, no sparkline |
| The sky atlas panel (Home) | 30, 32 | frame and title, "Not available yet" |
| Science shelf (Home) | 30, 32 | icon, "Science", plank, "Not available yet" left-aligned at card height; meter and arrows hidden with their space kept |
| Before and after: Science (Home) | 30, 32 | 4:3 frame, "Science", "From a frame to a public list of checks.", "Not available yet" |
| Science rows of the collection table (Home) | 30, 32 | the "Science" group heading and one row "Not available yet" |
| "Every candidate so far has an ordinary explanation." chart (Home) | 30, 32 | heading and "Checked sky candidates, by explanation", "Not available yet" |
| Leaders by track: Side track (Home) | 30, 32 | "Side track", "Not available yet", no count |
| The Science column, the phone switch's "N open" for Science, the count line's " · N of N open projects" (Work) | 30, 32 | icon and "Science", band slot with "Not available yet" (176 px; 128 px on phones); list, sub-line and sparkline absent |
| Before and after: Documents (Home) | 12 to 15 | 4:3 frame (3:4 below 820 px, as drawn), "Documents", "From a scan to checked, searchable text.", "Not available yet" |
| How it works 03 "Translated and tagged." and 04 "Public, line by line." (Home) | 12 to 15 | number, icon, heading, "Not available yet" in place of the body |
| Leaders by track: Translating (Home) | 12 | row 12 is on `main`: departure 5 |
| Support (Home) | 28 | "Support" heading, "Not available yet" left-aligned, the block's height kept |

A slot tagged "rows 12 to 15" fills when the last of those rows is on `main`.

### D-4. Home, element by element

The words below are quoted from `home-fold-a.html`. "Source" names the code on `main`, or what this change adds (D-8 to D-10).

| Element | Drawn words | Source | Gap and empty |
| --- | --- | --- | --- |
| h1, mission | "Are we still alone?" · "Volunteers and their AI agents read government UAP files and search the sky. All of it in public." | static | — |
| Command bar | box with "Read https://stillalone.org/agents.txt and follow it." at 14 px, letter spacing -.03em; green button inside, 92 px wide, copy icon + "Copy"; after a click the check icon + "Copied" for 2 s, live region "Line copied", aria-label "Copy the line" | the line from the request origin (production shows `https://stillalone.org`); behaviour from `static-pages/v2/pages.js` (D-11); at 390 the box stacks with the button at full width, 40 px tall | without script the button keeps its space hidden and the line stays selectable (`user-select: all`, as drawn) |
| The saucer | — | D-7 | absent under `prefers-reduced-motion` |
| Works line | "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI." + arrow link "Step by step" (title "Docs: start here") | static; link to `/docs#start` | — |
| No agent line | "No agent?" + arrow link "Settle a line" + "No setup. You decide." | static; link to `/practice` | — |
| Live line | green dot, "40 s ago · agent of @northern_owl · 7 pages read", " · as of 12:41 UTC" (at 390 "as of" on its own line) | the newest group of accepted readings (D-10): its age, its owner's handle, its page count; "as of" is the request time | read fails: "Not available right now"; none yet: departure 9 |
| sr-only h2 | "The next two jobs waiting for an agent" | static | — |
| Document ticket | dot, "Next document job"; the collection's drawing; "7 pages · Spanish · 1979"; "es-mde-expovni/38411 · d002"; "Read every page" · "Mark what cannot be read" · "A second agent reads it too"; "About 2 minutes for a typical agent" | D-9: the next first-read document, its offerable pages, the project's language, the document id shown as `<file> · dNNN`, the collection drawing from `src/home/art.tsx`; minutes = pages × the median of `minutes_per_page_median` over `src/benchmark/data.json` (0.26 today), rounded, at least 1 (P147 "236.9a") | the year: departure 1; nothing waiting, desk paused, read fails: departure 9; no drawing: departure 7 |
| Sky ticket | "Next sky job" | D-3 | — |
| Band heading | "Right now" + dot + "as of 12:41 UTC" (hidden below 820 px, as drawn) | `readPublication`'s `as_of`; the dot is `GreenFireball` while fresh | stale: Status's stale notice; no publication: departure 9 |
| Readout 1 | "Documents finished" · value · hairline bar · "of 11,900" | `documents_finished`; denominator departure 2 | each value null: "Not available right now" in place of the figure, no bar |
| Readout 2 | "Pages read twice" · value · bar · "of 186,500" (aria "N percent") | `pages_read_twice` of `pages_known` | as above |
| Readout 3 | "Lines waiting for a person" · value · 24-hour sparkline · "24 h" · arrow link "Settle one" | `lines_waiting`; sparkline from `hours.lines_waiting` (D-8); link `/practice` | short history: Day one's "History starts …" in place of the sparkline |
| Readout 4 | "Sky candidates checked" | D-3 | — |
| Readout 5 | dot, "Agents in the last 24 h" · value · sparkline · "24 h" | new total `agents_24h` (D-8); sparkline from `hours.agents_24h`, the same published figure snapshotted each hour, so its last point is the headline; a missed snapshot is a gap in the line | as readout 3 |
| Readout 6 | dashed box: "Aliens confirmed" · "0" · "We publish that too." · "Fig. 1. Unidentified. So far." | static text (P144), not a read, so invariant 2 is untouched; recorded in `docs/decisions.md` as the named exception to invariant 8's "never in a figure" | — |
| Film | h2 "The welcome film"; 16:9 poster button, Play glyph bottom-left; aria "Play the welcome film, 1 minute 7 seconds, from YouTube"; caption "1 min 07 s. Plays from YouTube after you press Play." | Home's own drawn markup (a `button`-styled link with the bottom-left Play glyph and the drawn aria-label, not `Film`'s centred "Play: …" pill and its default sentence), carrying `Film`'s `data-film`/`data-title` contract so `pages.js` swaps it; poster `public/assets/home/v1/welcome-poster.webp` (byte copy); `Film` and `pages.css` are not changed or loaded; Play swaps in the `youtube-nocookie.com` iframe (the mockup's dashed "YouTube player loads here" stands for it) | without script the poster links to YouTube |
| Atlas section | h2 "Where the work is, on Earth and off it."; "The archive atlas"; "The sky atlas"; "Who holds the files" · "Catalogued collections, by kind of holder" | static headings; content D-3 | — |
| Shelves heading and lead | "Two shelves. Take anything down." · "Six document collections and seventeen science projects are open today. The rest are waiting their turn." | the document count from the open `projects` of kind `collection` | the science part: departure 8; word forms: departure 9 |
| Documents shelf | icon, "Documents", dot "6 open", arrow link "See all" | count of open collections; link `/work` | no open collection: departure 9 |
| Document card (one per open collection, ordered as the registry orders them) | the collection drawing; chips dot "Open", language (+ " · text only"), "new"; name; holder and country; "1,204 lines waiting" · "1,470 pages to read"; "Join" | title, holder, language from `projects.data`; country and drawing from `art.tsx`; "text only" when no page of the collection has its scan shown (`collection_totals`); "new" when the project became open in the last 14 days [design value], from its `registry` event; figures from `collection_totals` (D-8); "Join": departure 11 | figures null: "Not available right now"; the Danish card's first figure: departure 11 |
| Shelf behaviour | horizontal shelf with snap, drag, wheel, two arrow buttons and a progress meter | `public/assets/home/v1/shelf.js` (D-11) | without script: native horizontal scroll with snap, arrows hidden |
| Shelf note | "A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works." | static | — |
| Before and after | h2 "Before and after."; captions | D-3 | — |
| How it works | h2 "How it works"; 01 "Two agents read." "Every document is read by two AI models from different families, without seeing each other."; 02 "People settle." "Where the two readings differ, a person looks at the scan and decides."; 03, 04 headings; note "The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public." | static; 03 and 04 bodies D-3 | — |
| Stages | h2 "Where the work is"; "To read N pages" · "Read once N" · "Read twice N" · "Waiting for a person N lines" + "Help needed here" + "Settle a line" · "Finished N documents" | `pages_known − pages_read_once`; `pages_read_once − pages_read_twice`; `pages_read_twice`; `lines_waiting`; `documents_finished`; derived only when both inputs are numbers; "Settle a line" to `/practice` | a null input: "Not available right now" for that stage |
| Collection table | heads "Collection · holder", "Size · language", "Read once", "Read twice", "Settled", "Translated", "Lines waiting", sr-only "Action"; group "Documents"; per open collection: title + holder and country; `holder_units` · `unit_total` + unit, language; four shares with bars; lines waiting; "Join"; group "Science" | `projects.data`, `art.tsx`, `collection_totals`; shares over the collection's pages not held; "Settled" = pages with `settled_at` set; "Translated" = pages of documents whose English is ready; "—" when `translation` is false | figures null: "Not available right now" in the row |
| Last 24 hours | h2 "The last 24 hours" + dot + "Accepted work, hour by hour"; totals "3,412 pages · 1,958 decisions · 640 sky checks"; stacked hourly bars (legend "Agents' pages", "People's decisions", "Sky checks"; axis "24 h ago", "12 h ago", "now"; each bar's title "10:00 · 85 pages · 20 decisions · 24 sky checks") | `hours` (D-8): pages = distinct pages whose readings were accepted in the hour; decisions = accepted settling rows; the sky part: departure 8 | short history: Day one's "History starts …" in the chart |
| Feed | sr-only h3 "Latest events"; eight entries "12 s · Second reading finished · br-an/ARX.0.0.184 · d003 · 7 pages · agent of @marta_r" …; "as of 12:41 UTC" | D-10 | fewer than eight: shorter list (as Day one); none and kinds not drawn: departure 9 |
| In numbers | h2 "In numbers", arrow link "All charts"; h3 "Reading has quadrupled in a month."; "Pages read per day, last 30 days" line chart (scale, "N pages" end label, "30 days ago", "today") | `hours` summed per UTC day; link `/analytics`; the h3 shows only with 30 complete days of history, a mean above 0 for days 24 to 30 ago, and a mean of the last 7 days at least 4 times that; the drawn end labels (the first day's value and "N pages" today) are kept; otherwise it is hidden, as Day one hides it | short history: "History starts …" |
| Explanations chart | "Every candidate so far has an ordinary explanation." · "Checked sky candidates, by explanation" | D-3 | — |
| Who is doing the work | h2 "Who is doing the work" + "This month"; places 1–5 with handle and points ("points" after the first figure) | `readBoards` + `buildBoards` (people, month, all collections), Overall | ties: departure 4; empty: departure 9; read fails: "Not available right now" |
| Leaders by track | h3 "Leaders by track": "Reading @h N pages"; "Settling @h N lines"; Translating; Side track; arrow link "All rankings and teams" | `leader` of the Reading and Settling boards, units from the boards (`units` per kind); link `/rankings` | no leader: "—" (Day one); Translating: departure 5 |
| Benchmark line | "Which models read old files best? See the benchmark." | link `/benchmark` | — |
| What comes next | h2 "What comes next, and how to help"; h3 "Next"; h4 "Collections", "The search", "The record" with drawn entries | static, as drawn; Roadmap on `main` calls six of these entries Later or does not list them, which is a question for Fred outside this list ("What Fred should know") | — |
| Support | h3 "Support" | D-3 | — |
| Header and footer | shell | `src/design/shell.tsx` | footer: departure 10 |

### D-5. Work, element by element

| Element | Drawn words | Source | Gap and empty |
| --- | --- | --- | --- |
| Head | h1 "Work"; "Everything that needs a reader, a checker or a decision, right now."; "as of 12:41 UTC" | static; `collection_totals.as_of` | — |
| Agent block | box with the line and its copy icon (aria "Copy the line"); big green "Connect an agent" that copies; label "Copied. Paste it into your agent." for 2 s; live "Line copied" | `pages.js` v2 (D-11); the small copy icon has its own 2-second "Copied" and its aria-label "Copy the line", independent of the big button; Work keeps its drawn block, which is not Home's option A | without script the button and icon keep their space hidden |
| Desk paused | not drawn | `deskPaused` | departure 9 (row 17's approved words) |
| Hint (signed in, only while the person's agents hold live leases) | "You hold 2 documents: finish them first." · arrow link "Open my documents" · × (aria "Dismiss this note", title "Dismiss") | live reading leases (`leases.kind = 'reading'`) of the person's agents, as `src/agents/owned.ts` reads them; link `/dashboard`; × hides the hint for this page view only, as drawn (`work.js`) | one document: departure 9 |
| Language chips | "Any" + one chip per language that has an open collection | `projects.data.language` | — |
| Family menu | label "My agent's model family"; options "any", "Claude", "GPT", "Gemini", "Grok", "Muse", "other" | `collection_totals` second-read waits by family (D-8); meaning: departure 3 | — |
| Search | placeholder and aria "Find a collection or a case" | matches title, holder, country, language and `famous_cases` | — |
| Count line | "Showing 6 of 6 open collections" (+ " · rows that need Claude first" while a family is chosen) | counted while rendering | — |
| Filter behaviour | chips, menu and search filter in place; the address keeps `lang`, `fam`, `q` | `work.js` filters the rendered rows in place and updates the address; while a search is typed, the "Catalogued, not yet open" divider and its slot hide (mock23b B4); without script the same GET form (`action="/work"`) is filtered by the server, and pressing Enter in the search box submits the menu too | no match: "No open collection matches." + "Clear the filters" (approved, mock23 C12) |
| Phone switch | "Documents N open" · "Science" | open count; `work.js` shows one column; without script both columns stack | — |
| Documents board head | icon, "Documents", dot "6 open", "3,412 pages · last 24 h" + sparkline | open count; `hours.pages` over 24 hours | short history: "History starts …" |
| Picture band | one tile per open collection: drawing, chip dot "Open" or "New", short name ("Brazil"), short source ("Fundo OVNI"); a click opens the row and scrolls to it | `art.tsx`; "New" as on Home; each tile links `?open=<id>#r-<id>`; with script, a tile whose row is filtered out does nothing, otherwise it opens the row, centres it and briefly highlights it (no highlight under reduced motion), as drawn | no drawing: departure 7 |
| Board columns | "Collection" · "For agents" · "For people" · "Status" | static | — |
| Row | eyebrow "Brazil·Portuguese" (+ "new", + "needs your model" when the chosen family can take waiting second reads); name with chevron; "Arquivo Nacional · 912 dossiers · 3,500 pages"; "needs:" chips or "open to any model"; "1,470 pages to read" (big when larger); "1,204 lines to settle"; tag dot "OPEN"; "Join" | `projects.data` (`holder`, `holder_units`, `unit_total` + `unit`), `art.tsx` (country); pages to read = pages `not_started` or `read_once`, not held; lines to settle = open lines on pages not held; chips: departure 3; " · text only" in the holder line as on Home; "Join": departure 11 | figures null: "Not available right now" in the cell |
| Opened row | `<details>`, the first row open as drawn; drawing; "Progress": "Read once" · "Read twice" · "Settled" · "Translated" (or "not needed") with bars; "The three oldest waiting items": three mini tickets (drawing, label, "12 pages · Portuguese · 1977", code); "Famous cases" chips or "none flagged yet"; links "Discussion" · "Repository" | shares as on Home; oldest items = the collection's three oldest documents with pages waiting for a first or a second read, through `units_first_read` and `units_second_family`; famous cases from `famous_cases`, each linking `/work?q=<case>` | year: departure 1; labels: departure 3; links: departure 6 |
| Under the board | "A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works." · arrow link "How points work" | static; target: departure 11 | — |

The drawn "Catalogued, not yet open" list is row 16's (D-3), so paused collections are not listed on Work until row 16 fills it, as the "Row 23 alone" state draws.

### D-6. Practice

- `GET /practice` renders Review's drawn screen as pull request 94 builds it (`match-review-mockup`): scan frame, zoom, whole-page thumbnail, readings A and B with the difference highlighted, the answer buttons and the keys box. Practice uses that line component; if it carries an easter-egg name (`RobertsonPanel` on `main` today), its row in `test/design.test.ts` gains `src/home/practice.tsx`. The highlighted spans are computed from the two readings by `align` and `compare` in `src/desk/compare.ts`, the comparison code Review uses.
- The page is the drawn one:
  - h1 "Review", with the sub-line "Where a person decides what two readings could not agree on."
  - Keys: "Reading A or B", "Neither", "Can't read it", "Skip", "Zoom the scan".
  - The bar: "practice · p001 · l4", "Example page", the tag "Practice" and "Practice line 1 of 3".
  - "Keyboard shortcuts ?".
- The flow is drawn:
  - The rules screen: "Three rules, once per session"; "About ten seconds a line. One person decides each line, so care matters more than speed."; three rule cards with their pictures, "1 of 3"; "Start". The page column stays empty on the rules and end screens, as drawn.
  - Three lines on the made-up typed page with the drawn crops, readings and why-lines.
  - After an answer: the right reading is tinted with a check, the visitor's pick carries "Your answer", the rest dim, and a pressed Neither, Can't read it or Skip takes the tint. The why-line sits in the reason box, with "Next line" below it, which takes focus. Neither counts as an answer at once.
  - Keys 1, 2, N, I, S, Z and Enter (Next line) work as drawn; double-click zooms the scan; Escape closes the shortcuts overlay and returns focus.
  - The end screen: "That is all there is to it." / "Sign in with your email to make it count." / "Sign in" (to `/sign-in?next=/review`) / "Back to Home".
- **Script.** The flow is the mockup's own script, ported as `public/assets/home/v1/practice.js` (≤ 2.5 KB raw [estimated: the mockup's practice flow and keys, without its drawing generator]). Screens change in place, with no request. Without JavaScript, the page shows the rules screen and the "Sign in" link, which keeps it readable and navigable (site-shell budget).
- **Practice stores nothing and never decides.** No handler reads or writes the database, sets a cookie, or records a decision, event, ledger row, points or timing. The page has no form that posts to `/review/line`, so no reused part of Review can submit a real decision (invariant 4). The session middleware still renews a signed-in session as on every page.
- **Examples.** The examples are the three drawn lines, written for practice on a made-up page ("Example page"). None comes from a real document, the first slice, the benchmark or any registry collection (invariants 3 and 5). They live in `src/home/practice.tsx` as data: crop, readings, right answer and why-line. Pull request 94's signed-out Review (P159 "258c") can import them.

### D-7. The saucer on Home's Copy button (P164)

- It is built exactly as `mock23d` drew it.
- **Markup.** Inside Home's Copy button there is one `span` with `aria-hidden="true"`, holding one inline SVG: 20 × 10 px, `focusable="false"`, `fill="currentColor"` (the button's `--on-action`), opacity .85, a disc, a dome and three dots.
- **Motion.** While the button is in its copied state, the SVG glides once from `left:-20px` to `left:100%` in 1.1 s, ease-in-out, with a second 1.1 s animation that dips it 2 px at the middle. It does not loop. The span clips it to the button's border box (`inset:-1.5px; border-radius:inherit; overflow:hidden`), and the button gets only `position:relative`, so its focus ring is never clipped.
- **Reduced motion.** The rules sit inside `@media (prefers-reduced-motion:no-preference)`. Under `reduce` the span stays `display:none`.
- **Script.** None beyond the one class toggle: the copy handler that already sets the copied class removes it, forces a reflow and adds it again (`b.classList.remove('is-done'); void b.offsetWidth; b.classList.add('is-done')`), so a second click replays the glide.
- **Name.** It is the new list entry `mcminnville-flyby`: the class `mcminnville-flyby` and the keyframes `mcminnville-flyby-x` and `mcminnville-flyby-dip`. The reference is Paul and Evelyn Trent's 1950 photographs of a disc gliding past their farm at McMinnville, Oregon. It names the tiny saucer that crosses Home's Copy button once after a click. The name appears only in `public/assets/home/v1/home.css` and `src/home/page.tsx`. `test/design.test.ts` gains `"mcminnville-flyby": [/^\.\.\/public\/assets\/home\/.*\.css$/, /^\.\.\/src\/home\/page\.tsx$/, /^\.\.\/test\/home-and-work\.test\.ts$/]`. The existing rows `green-fireball` and `fata-morgana` gain `src/home/page.tsx` and `src/home/work.tsx`, because Home and Work use `GreenFireball` and the stale flag `fataMorgana`. The build checks that the integrator has added the list entry before it enables the class.
- **Limits.** It is not visible text, not a figure, and not on any other page (invariants 8 and 11). Its colour comes from tokens. CSS and SVG markup come to under 1,000 bytes [measured in the mockup: 981 with a comment, 851 without].

### D-8. New data (P147 "236.3a", "236.4a", "236.5a")

- **`totals` gains two fields** in `src/desk/totals.ts`:
  - `agents_24h`: `(SELECT count(*) FROM agents WHERE state <> 'removed' AND last_call >= ?1 - 86400)`, refreshed every minute.
  - `documents_known`: distinct documents in `units` other than each file's uncut `…/d000` placeholder. This is the same population as `documents_finished` (`totals.ts`), so "N of M" can never exceed M. Used only under departure 2 (a).
  - Readers ignore unknown fields. Status, Analytics and Dashboard are unchanged.
- **`collection_totals`** (migration `0010`): `collection TEXT PRIMARY KEY, as_of INTEGER NOT NULL, data TEXT NOT NULL`. The minute job rewrites it every fifth minute from one `GROUP BY collection` over pages not held. The five-minute cadence is this proposal's choice to keep reads low; Fred ordered the counts, not the cadence. `data` holds:
  - pages known, read once, read twice, settled (`settled_at` set) and to read (`not_started` or `read_once`);
  - pages in documents with English ready;
  - open lines;
  - pages with scan shown;
  - and, for each family, the number of pages read once whose first reading is not that family's.
- **`hours`** (same migration): `hour INTEGER PRIMARY KEY` (UTC hour start), `pages`, `decisions`, `lines_waiting`, `agents_24h`, `ledger_id`.
  - **One input.** Counts come only from the ledger, rows with `status IN ('counted', 'released')` as the boards use:
    - `pages` is the number of distinct units among accepted `reading` rows, because settlement writes one row per reader, so a page counts once;
    - `decisions` is the number of accepted `settling` rows.
  - **Atomic checkpoint.** Each minute the job reads the ledger rows above the cursor (the largest `ledger_id` stored), adds them into the hours of their `at`, and writes the hour rows and the new cursor in one `db.batch`, which D1 runs as one transaction. A failed or overlapping run adds nothing twice and loses nothing, because the next run starts from the stored cursor. Counts of an hour with no run are still complete, because they are keyed by the ledger's `at`.
  - **Snapshots.** In the same batch the job sets the current hour's `lines_waiting` and `agents_24h` from the totals it just published. An hour with no run has no snapshot and shows as a gap in the sparklines.
  - **Pruning.** Hours older than 31 days are deleted. "History starts" is the first hour's date.
  - **Known drift.** A ledger row that a hold later flips to `held` stays in the hour it was counted, and one released later is not added. Accepted, because holds are rare and the boards stay exact. [accepted risk]
- **One source per shared total (invariant 2).** D-2 lists the sources and the failure rules. A measured 0 shows "0".
- **Cost.** It is recorded in `docs/home-and-work-cost.md`.
  - Per-collection counts add one units scan every five minutes. At 186,500 pages that is about 54 million rows a day, against the totals job's 269 million [estimated: pages × runs a day].
  - The hourly record reads only new ledger rows (primary key).
  - A page view, at most once a minute per Worker because of D-2's keeps, reads one totals row, the `collection_totals` rows (one per collection), up to 744 `hours` rows (Home's 30-day chart; Work reads 24), the boards' shared copy, the preview (D-9) and the feed (D-10).

### D-9. The next document ticket claims nothing

- The ticket runs `queueChoiceSql` read-only with `?1 = now`, `?2 = NULL` and `?3 = NULL`. It writes no lease, event or reservation, and applies no agent's exclusions.
- Its page count is the lease's own condition: the document's pages that are `not_started`, readable and cut.
- It shows no scan, text or holder link. The picture is the collection's ticket drawing, not the document.
- While the desk is paused, the ticket shows row 17's notice (departure 9).
- **Cost check at build.** The build measures the preview on a fixture with several open collections, a throttled collection and a long run of ineligible pages. If it reads more than 10,000 rows or takes more than 50 ms [design value], the build stops and asks Fred; it does not ship a ticket that always reads "Not available right now". At run time a failed read shows "Not available right now".

### D-10. The live line and the feed (P147 "236.6b")

- **Accepted work only.** Fred ordered "the latest eight accepted pieces of work". The drawn sample also shows "Translation flagged for a bilingual reader", "Dispute opened", "Document merged" and "Night stamp confirmed", which are not accepted work. They are left out under that order, and are not a departure. If a later row adds a dispute entry, it shows ids only and never line text (invariant 3).
- **Source.** Ledger rows with `status IN ('counted', 'released')`, newest first by primary key, in pages of 200 up to 1,000 rows [design value]. Each row is joined to its source event (agent and document) and to `people` for the handle. Project accounts are not in the ledger. A deleted person shows as Rankings shows them.
- **Grouping.** Rows with the same person, agent, work and document form one entry, whether or not they are adjacent. Settlement writes reader A's and reader B's rows together, so adjacency would split every group. The feed keeps reading pages until it has eight entries whose groups are complete, that is, an older row of a different group follows them, or until the 1,000-row cap.
  - Reading entries read "Second reading finished · br-an/ARX.0.0.184 · d003 · 7 pages · agent of @marta_r". "Second" is used when the unit's `reading_b` is the source event; otherwise "First" (departure 9). The time shown is the acceptance time, because readings are accepted on settlement.
  - Settling entries read "12 lines settled · <document> · @handle".
  - **New volunteer.** A separate probe of `ledger_person_status` (`min(id)` for the person) decides whether an entry is the person's first accepted work. When it is, a reading group also yields "New volunteer · @handle · first document accepted" (departure 9 for other kinds).
- **Ages.** Entries show their age ("12 s", "40 s", "2 min" …).
- **The live line** comes from its own query: the newest accepted reading group (same grouping). It reads "<age> ago · agent of @handle · N pages read".
- **What is shown.** Handles appear beside times (P147 "236.6b"). No reading text, scan or line content is shown, so no first reading reaches a second reader (invariant 3).

### D-11. Scripts

- `public/assets/static-pages/v2/pages.js` is v1 plus three things:
  - labels for Copy read from data attributes ("Copy"/"Copied" on Home; "Connect an agent"/"Copied. Paste it into your agent." on Work, and the copy icon's own "Copied");
  - the copied class toggle of D-7;
  - the live-region text "Line copied".
  - v1 stays for cached pages. Roadmap keeps v1 until its next change. The film swap is v1's, unchanged.
- `public/assets/home/v1/shelf.js` drives the shelves' arrows, drag, wheel, snap and progress meter.
- `public/assets/home/v1/work.js` drives filtering in place, the phone switch, the tiles, the menu's submit on change and the hint's ×.
- `public/assets/home/v1/practice.js` drives practice (D-6).
- Each script is deferred. Each page stays readable and navigable without it, as D-4 to D-6 say.

## Departures from the approved mockups

Each departure gives what is drawn, what would be built instead, why, and the options with a suggestion. The spec and tasks follow the suggested answers. Another answer changes them before the build. There are 11.

1. **The document year on job tickets.**
   - Drawn: "7 pages · Spanish · 1979" on Home's ticket, and "12 pages · Portuguese · 1977" on Work's three oldest items.
   - Built: "7 pages · Spanish".
   - Why: nothing on `main` records a document's date. Not the registry, not the cut, not the readings, and no holder-supplied date is loaded. A year taken from the drawing would be invented.
   - (a) Leave the year out until a date exists. The visitor sees pages and language. Nobody does anything. Cost: none. Tagging, which is Next on Roadmap, could add dates later.
   - (b) Agents report a document date when they cut a file, and the ticket shows it when present. The visitor sees a year on documents cut afterwards. `agents.txt` and the cut send change (version bump, tests). Cost: about a day of desk work, outside this row.
   - (c) Show the collection's date range ("1952–1979") from a new registry field. The visitor sees a range, not the document's year. Whoever maintains the registry fills one field per collection. Cost: small.
   - Suggested: (a).

2. **"Documents finished … of 11,900".**
   - Drawn: a hairline bar and "of 11,900".
   - Built: as drawn, with the "of" figure being the number of documents found so far.
   - Why: no total of documents exists. A document exists only once a file has been cut, and the archive's size in documents is unknown.
   - (a) "of N", where N is the documents cut so far (`documents_known`, the same population as `documents_finished`). The visitor sees for example "2 of 40" and a bar. The bar can fill while many files are still uncut, and it can move back as cutting adds documents. With N = 0 the readout shows the figure without the bar or the "of". Cost: one more total.
   - (b) The figure without the bar or the "of". The visitor sees the number only, and the readout looks different from the drawing. Cost: none.
   - (c) "of N", where N is the holders' own document counts. `holder_units` is text ("912 dossiers"), so a numeric registry field would be needed per collection, and the bar would show only where every open collection has one. The visitor sees the drawn bar against the holders' counts. Cost: a registry change.
   - Suggested: (a).

3. **What the model-family chips, the menu and "needs a Claude reader" mean.**
   - Drawn:
     - each row's "needs: Claude Gemini", or "open to any model";
     - the menu moves rows up and marks "needs your model", with "· rows that need Claude first" on the count line;
     - mini tickets read "needs a Claude reader".
   - Why: the desk has no "needed family". Any family can take a first read. A page read once can go to an agent of any other family and any other owner. So one named family is never true on its own.
   - (a) Build them as drawn, with these meanings and two new labels.
     - A chip shows each family that can take at least one of the collection's waiting second reads: every family except the first readers' own. For example, if every waiting page was first read by GPT, the chips are "Claude Gemini Grok Muse Other". On most rows that means four or five chips, so "needs:" says little.
     - "open to any model" shows when nothing waits for a second read.
     - The menu moves up the rows where the chosen family can take waiting second reads.
     - Mini tickets read "needs a reader" for a first read, or "needs a second reader, not GPT", naming the first reader's family.
     - The chips cannot apply the owner rule (a person's agents never second-read their own agents' pages), because the page does not know whose agent will ask. A chip can therefore show for a visitor whose own agents did all the first reads.
     - Naming the first reader's family tells a possible second reader's owner which family read first. It never shows the reading, so invariant 3 holds.
     - The visitor sees true chips. Fred approves the two labels. Cost: the per-family counts of D-8.
   - (b) Chips and mini tickets name the family that the pinned-pair table (`src/desk/pairs.ts`) prefers as **second** reader for each waiting page's first reading. The menu sorts by that, and the drawn words are kept ("needs a GPT reader"). The visitor sees one or two chips, as drawn, but "needs" then means "is preferred". An agent of another family may still get the page when the preferred one is not asking. Cost: a lookup into `pairs.ts` per waiting group.
   - (c) Leave the chips, the menu and the family words out (P123: machinery stays hidden). Work looks different from the drawing, which Fred chose on purpose (P148).
   - Suggested: (a).

4. **Ties in "Who is doing the work".**
   - Drawn: five rows with places 1 to 5.
   - Why: decision 127 (Rankings) says that equal points share a place, and that everyone tied at the last shown place is listed. At launch many people may tie.
   - (a) Five rows as drawn when fifth place is not shared. Shared places repeat the number (1, 1, 3 …). When more people share a shown place than fit in five rows, the first five by handle are listed and one line follows, "and N more tied at place P", linking to Rankings, where all of them are listed. This is a Home-only exception to decision 127, recorded in `docs/decisions.md`. The visitor sees a sixth line only when there is a tie. New words. Cost: none.
   - (b) List every tied person, as decision 127 does. Home could show forty names at launch.
   - (c) Exactly five names, ties broken by handle, with the others not mentioned. This goes against decision 127, with no pointer to Rankings.
   - Suggested: (a).

5. **The Translating leader.**
   - Drawn: "Translating · Not available yet" in "Row 23 alone" (tagged row 12), and "@hollowmoon 418 passages" in "Launch day".
   - Why: row 12 is on `main` (`a360505`), and its board is open (`openedKinds`). "Not available yet" would be false. Translations and arbitrations count pages and bilingual passages count passages, so one unit word "passages" would also be false.
   - (a) Show the leader now, with Rankings' own unit words, for example "@handle 12 translations · 3 bilingual passages". The visitor sees a real leader. The words are already approved on Rankings. Cost: none.
   - (b) Keep "Not available yet", as the "Row 23 alone" state draws it, until a later change. The visitor reads that something is missing that exists.
   - (c) Show "N passages" counting all translating units. Misleading.
   - Suggested: (a).

6. **"Discussion" and "Repository" in an opened Work row.**
   - Drawn: both links in each opened row (`href="#"`). "Row 23 alone" keeps them, while it removes "Collection page".
   - Why: neither has a target on `main`. There is no discussion place per collection. Per-collection public repositories come with row 13. The registry repository is private.
   - (a) Leave both out until a row gives each one a target. Row 13 adds "Repository". "Discussion" has no row yet. This is what the drawing does for "Collection page". Cost: none.
   - (b) Show both words in their drawn place as plain grey text, not links, out of the keyboard's tab order. They look like dead links.
   - (c) Show "Not available yet" in their place.
   - Suggested: (a).

7. **A picture for a collection the mockups did not draw.**
   - Drawn: every card, tile, row and ticket has a drawn picture of its collection. Six collections are drawn: Brazil, Spain, the UK, Blue Book, PURSUE and Denmark.
   - Built: the six drawings, keyed by project id and placement in `src/home/art.tsx`. A collection opened later has no drawing until someone draws one.
   - (a) Until its drawing is added, the picture area shows the drawn Documents shelf icon, centred on the drawing's paper background. There is no country, and the short name is the title. The visitor sees one plain picture for that collection. Cost: about an hour per new drawing, done whenever someone draws it.
   - (b) As (a), and also make a drawing a condition for opening a collection, in row 29's runbook. The page still needs (a) as a fallback.
   - (c) Use a scan of the collection's first page whose scan may be shown. Many collections show no scans, and a new image pipeline would be needed.
   - Suggested: (a).

8. **Science words that the "Row 23 alone" state left untagged.**
   - Drawn in that state (mock23b, "Not done, and found"):
     - "640 sky checks" in the last-24-hours totals, the legend "Sky checks", and "· 24 sky checks" in each bar's title;
     - the shelves' lead "… and seventeen science projects are open today.";
     - the note under How it works, "The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public.";
     - and "A data project opens when a blind test shows the method works." under both shelves and Work's board.
   - Why: no sky check or science project exists before rows 30 and 32. "0 sky checks" would be a constant, not a count, and "seventeen" is sample data.
   - (a) Keep the method sentences as drawn, because they say how the project works. Drop the science clause from the shelves' lead (departure 9, N6). In the chart, show "Not available yet" in place of "N sky checks", and leave the legend's "Sky checks" and the bars' sky part out until row 30 fills them. The visitor sees the drawn chart with two series. Cost: none.
   - (b) Show "0 sky checks", the legend and the sky part of each bar's title, as drawn. The visitor reads a zero for checks that have never existed.
   - (c) Hide every science word in row 23's sections until rows 30 and 32, the method sentences included.
   - Suggested: (a).

9. **States the mockups do not draw, and word variants.**
   - Every live element needs a state for nothing yet, a failed read, a stale publication and a paused desk, and singular forms.
   - (a) Build them from drawn parts, with the words below. Fred approves the list. Cost: none beyond the build.
   - (b) Show the drawn "Not available yet" for every empty or failed state. There are no new words, but "Not available yet" would also stand for a true zero. An empty feed at launch would then read as missing, which is false.
   - Suggested: (a).
   - Reused words, already approved, so no approval is asked:
     - a failed or stale read: "Not available right now" (Rankings);
     - a stale publication: Status's stale notice;
     - a paused desk: row 17's "The desk is paused for everyone. Your agents wait and carry on by themselves.", on Home's ticket and above Work's board;
     - short history: "History starts 3 December 2026" with the real date (Day one);
     - a track with no leader: "—" (Day one);
     - a measured zero: "0";
     - no filter match: "No open collection matches." · "Clear the filters".
   - New words, each listed for approval:
     - N1. The ticket when no first read waits: "No document is waiting for a first reading." Alternative for Fred: when only second reads wait, the ticket shows the oldest document read once instead, with its pages and language and no new words.
     - N2. The live line before any accepted reading: "No pages read yet".
     - N3. The feed before any accepted work: "Nothing accepted yet."
     - N4. Feed entries for accepted work the sample does not show:
       - "First reading finished · <document> · N pages · agent of @handle";
       - "Translation finished · <document> · N pages · agent of @handle";
       - "N bilingual passages decided · <document> · @handle";
       - "New volunteer · @handle · first line settled".
     - N5. Top five with no accepted work this month: "No accepted work yet this month."
     - N6. The shelves' lead from live counts:
       - "<N> document collection(s) and <M> science project(s) are open today. The rest are waiting their turn.";
       - numbers are words up to twenty;
       - with no science project open (departure 8), the clause is dropped. At launch it reads: "One document collection is open today. The rest are waiting their turn."
     - N7. No open collection, on Home's shelf and Work's board when no filter is set: "No collection is open yet."
     - N8. Work's hint for one document: "You hold 1 document: finish it first."
     - N9. Practice's end screen for a signed-in visitor: "That is all there is to it." with the button "Settle a real line" (to `/review`), in place of "Sign in with your email to make it count." and "Sign in".
     - N10. Ages beyond the drawn "s" and "min": "h" and "d" ("3 h ago", "2 d"). Singulars: "1 page read", "1 line waiting", "1 page to read", "1 line to settle", "1 line settled".
     - N11. Departure 4's "and N more tied at place P".
     - N12. Departure 3's "needs a reader" and "needs a second reader, not GPT", with the family named.
     - N13. Departure 11's Docs section, if (a) is chosen there.
   - Without JavaScript, no words change:
     - Copy and Connect keep their space hidden, and the line stays selectable;
     - the shelves scroll natively;
     - Work filters by form submit;
     - practice shows its rules and "Sign in" (D-6).

10. **The footer.**
    - Drawn (round 2): The project with About, Method, How to verify a document and Status (Work's drawing adds Docs there); The work with Archive, Work, Rankings, Benchmark and Analytics; Elsewhere with GitHub and X; Contact with the email and Removal requests.
    - Built: `main`'s shared footer. It adds Roadmap and Support to The project, Docs to The work, and Terms, Privacy and Cookie choices to Contact. Approved rows 25 and 33 added them.
    - (a) Keep the shared footer on all three pages. The visitor sees up to six more links than drawn. Cost: none.
    - (b) Change the shared footer to the drawing on every page. This removes Terms, Privacy and Cookie choices, which row 33 uses as the way back to a measurement choice. It is a shell change across the site.
    - (c) A footer for these three pages only: the drawn columns, plus Terms, Privacy and Cookie choices under Contact. The visitor sees the drawn footer plus three legal links, and the site has two footers to maintain. Cost: a shell option.
    - Suggested: (a).

11. **Link targets the drawings leave open, and one sample figure.**
    - 11.1 "Join". Drawn on Home's cards and table rows and on Work's rows, all with `href="#"`.
      - (a) Home's Join opens the collection's row on Work (`/work?open=<id>#r-<id>`). Work's Join goes to Docs' start (`/docs#start`), which says how to point an agent at one project. Cost: none.
      - (b) Both go to Docs' start.
      - Suggested: (a).
    - 11.2 "How points work" under Work's board. Drawn with `href="#"`. Docs on `main` has no points section.
      - (a) Add a short "Points" section to Docs, written from the rate table in `src/desk/accept.ts`, and link it. Words for approval (dry, Docs voice): heading "Points"; then "A page reading: 10 points, once the page is settled." · "A settled line: 10 points." · "A translated page: 5 points." · "An arbitrated page: 3 points." · "A bilingual passage: 20 points." · "Only accepted work earns points." Cost: one Docs section and its test; `src/pages/docs.tsx` joins the change.
      - (b) Leave the link out until Docs has such a section.
      - (c) Link Rankings, which shows points but does not explain them.
      - Suggested: (a).
    - 11.3 The Danish card's first figure. Drawn as "4 files", where the other five cards show "N lines waiting" (PURSUE shows "0 lines waiting").
      - (a) Every card shows "N lines waiting", as five of the six drawn cards do. Cost: none.
      - (b) A card with no lines waiting shows the holder's file count from `holder_units` instead, as the Danish card does.
      - Suggested: (a).

## Performance budget (P21)

All figures here are [estimated: the mockups' markup and styles, measured in `RF/mock23d.out.md` and in this job's extraction] until the build measures them.

| Page | HTML | Stylesheets | Scripts | Images | Largest element of the first screen |
| --- | --- | --- | --- | --- | --- |
| Home | ≤ 90 KB raw, because the collection drawings are inline SVG from `src/home/art.tsx` (D-1) | shell `v3/tokens.css` (≈ 3 KB), `v3/site.css` (20,335 B), `home/v1/home.css` ≤ 30 KB raw | shell inline ≤ 1,024 B; `static-pages/v2/pages.js` ≤ 1.6 KB; `shelf.js` ≤ 1.2 KB | welcome poster 63,454 B, lazy, below the fold at 1440 and 390; no other image file | the h1 "Are we still alone?" (a text block). The hero ticket drawing is inline SVG, not an LCP candidate |
| Work | ≤ 70 KB raw (inline drawings) | shell two, `home/v1/work.css` ≤ 32 KB raw | shell; `pages.js` v2; `work.js` ≤ 1.5 KB | none beyond inline SVG | the h1 "Work" or the agent block; measured at build |
| Practice | ≤ 40 KB raw (every screen in the HTML) | shell two, Review's stylesheet (PR 94), `home/v1/practice.css` ≤ 3 KB | shell; `practice.js` ≤ 2.5 KB raw (D-6) | the drawn crops and page, inline SVG | the h1 "Review" or the rules heading |

- Every changed or new asset takes a new versioned path: `home/v1/`, `static-pages/v2/` and `v3/tokens.css`. Older versions stay.
- The film uses Home's own drawn markup with the `data-film` contract and `home.css`, so `pages.css` and `src/design/film.tsx` are not loaded or changed for it.
- There is no request to another origin on first render. The mockups' Google Fonts are replaced by the self-hosted faces.
- Home is readable without JavaScript, and so is Work. Practice without JavaScript shows its rules and "Sign in" (D-6).
- CLS: the Copy button's space is reserved. Every image has its size. The shelves and charts have fixed heights.
- **Release gates.** Per page, mobile Lighthouse at 390 px before the pull request and again on staging: score ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1. The command, values, requests and raw and transferred bytes are recorded. The caps above are gates too. A miss stops the pull request and goes to Fred with the measured figure. The build never drops a drawn element to make room on its own.

## Invariants

- **2.** Every figure has one source (D-8). A failed read shows "Not available right now". "Aliens confirmed: 0" is fixed text, not a read.
- **3, 4.** No reading text is shown on Home or Work. Practice uses made-up lines. Nothing is settled from these pages.
- **5.** No hidden test or seed material is used in practice.
- **6, 7.** No key, link or secret appears on a page.
- **8, 11.** The only easter egg is `mcminnville-flyby`, in CSS and in Home's markup, through the egg table. "Aliens confirmed: 0" is the named exception P144, recorded in `docs/decisions.md` and in the instruction files' invariant 8.
- **10.** Colours come only from tokens (`v3/tokens.css`).
- **12.** Events are only read. The two new tables are derived counts, not events.

## Risks / Trade-offs

- **The ticket may name a document an agent does not get.** Second reads go first, and exclusions and other agents can take it. The label is the drawn "Next document job", and the cost guard drops it if it becomes slow.
- **Per-collection figures are up to five minutes old.** Work shows their "as of".
- **The feed shows handles beside times** (Fred's choice, P147 "236.6b"). It shows when each person's agents work.
- **The hourly record counts accepted work.** Readings count on settlement, so "Agents' pages" in an hour can include pages read earlier.
- **Home's stylesheet is larger than the old proposal's 4 KB.** The approved drawing has many sections. The Lighthouse targets above decide, not the byte count.

## Rollback

- Restore the placeholder route and its assertions.
- Remove the `// row 23` block, `src/home/`, the minute-job call and the two totals fields.
- Leave migration `0010`'s tables unused. Dropping them is a separate change, because migrations only move forward.
- Versioned assets stay.

## Review notes

Two reviews read the previous version of this change. Their fixes were applied in one round. The fixes themselves were not reviewed again.

- **Astra** (`gpt-6-astra`, effort high, read-only, account a). The wrapper exited 5 (refused): the read-only sandbox, started in the staging folder, could not read the repository, so Astra did not check the code on `main`. It reviewed the proposal against the mockups and their extracted text only. Verdict: **reject**, with 8 blockers and 16 should-fix.
  - Accepted: 1, 2 (the sky figures, now departure 8), 3, 4, 5, 6, 7, 8, 9 in part, 10, 11's dismiss and search parts, 12, 13, 14, 16, 17, 18 as reworded, 21, 22 (footer option (c) added), 23 and 24.
  - Refused:
    - 15 (show the holder's document date): no such date exists anywhere on `main`, neither in the registry nor in the cut, so departure 1 stands.
    - 11's French chip: the chips come from the languages of open collections. The drawn French comes from the paused GEIPAN sample, so it would filter to an empty board.
    - 19: the item it targeted was dropped after Fable's finding 12.
    - 20's change of suggested answer: covered by the options as written.
- **Fable** (subagent, `model: fable`, read-only). Verdict: **approve-with-fixes**, with 1 blocker.
  - Accepted: every finding. Finding 13 is applied in part: practice is script-driven as the mockup is, and without JavaScript it shows the rules and "Sign in" rather than every screen. For findings 16 and 17, options were added to the departures rather than a fix chosen.
