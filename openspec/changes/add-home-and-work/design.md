## Context

**The drawings.** Fred approved three mockups as drawn (P162, P163, P164): `SA/13-design/round3-row23/home-fold-a.html` (Home: option A "One bar" with the saucer on Copy; `home.html` and `home-fold-b.html` are superseded), `work.html` (Work B, with the model-family menu on, P148) and `practice.html`. Each has a review bar:
- "State": "Row 23 alone", "Launch day" and "Day one".
- "Who fills what": tags naming the row that fills each slot.
- On Work, "Model-family menu".

What each pass drew is recorded in `RF/mock23.out.md`, `mock23b.out.md`, `mock23c.out.md` and `mock23d.out.md`. Mockup chrome is not part of the page: the review bar and the bottom bar "Mockup · sample data · …".

**`main` at `1fd5b20`, as this change finds it** [measured: the files named]:
- `GET /` renders "Still Alone is being built." outside the shell (`src/index.tsx`). `test/site.test.ts`, `test/static-pages.test.ts` and row 25's error-pages requirement assert it.
- The shell (`src/design/shell.tsx`) has the drawn top menu: Archive, Work, Rankings, Benchmark, Analytics, Roadmap, Docs, Support, About, the theme switch, and "Sign in" or the account menu. Its footer has more links than the drawing (departure 10).
- `/archive` and `/support` answer 404 until rows 16 and 28.
- Rows 11 (`/review`), 12 (translation), 13 (Git publication), 17 (desk safeguards) and 26 (benchmark) are on `main`. Rows 14 to 16, 28, 30 and 32 are not.
- **Publication (row 13).** After Fred merges a document's archive pull request, the first tick of the publication job that checks the landed files successfully writes the document's `finished` event and marks its pages finished (`src/desk/publication.ts:524-530`), which `documents_finished` counts; a merge whose files do not check writes none. Row 13 took migration `0010` (`0010_git_publication.sql`), so this change's migration is `0011`.
- `widen-measured-pages` lets every page carry measurement after consent, so this change does not touch row 33.
- **Totals.** The minute job publishes one JSON row through `publishTotals` (`src/desk/totals.ts`). Its fields include `pages_known`, `pages_read_once`, `pages_read_twice`, `lines_waiting`, `documents_finished` and `second_waiting_<family>`. They count pages that are not held, in every project state. Pages read it through `readPublication` (`src/pages/status.tsx`), which returns values (null for a gap), the job's last run and `fataMorgana` (stale after 300 s). The job scans `units` once a minute.
- **Desk.** `queueChoiceSql` (`src/desk/leases.ts`), bound with no agent and no project, is a read-only preview of the next first-read document. A page read once can go to an agent of any other family and any other owner. Second reads prefer the pinned pairs in `src/desk/pairs.ts`. `deskPaused(env)` is in `src/desk/safeguards.ts`.
- **Events.** One `work`/`reading` event is written for every page reading an agent sends, accepted or not, with person, agent, family, collection, document and page, and the result in `detail` (`readingStatements`, `src/desk/reading.ts:60-70`). A settled line is a `decision`/`line_settled` event. The registry mirror writes `registry` events.
- **Ledger.** It holds accepted work, one row per unit, with `at`, `work`, `person` and `points`. Readings are accepted on settlement; settling, translation, arbitration and bilingual passages at once (`src/desk/accept.ts`).
- **Registry mirror** (`projects`). `data` holds `title`, `holder`, `language`, `translation` (boolean), `unit`, `unit_total`, `holder_units` and `famous_cases`. There is no country, picture or year.
- **`agents.last_call`** is updated at most once a minute per agent.
- **Rankings** (`src/rankings/board.ts`). `readBoards` keeps one grouped ledger read for 60 s. `buildBoards` and `leader` build the boards. `openedKinds` already includes translation (row 12). Rankings' unit words are in `src/rankings/page.tsx`.
- **Review** (row 11) on `main` is a simpler form than the drawn Review. Pull request 94 (`match-review-mockup`, approved departures in P159) rebuilds it as drawn, and practice reuses that screen. The comparison code is in `src/desk/compare.ts` (`align`, `compare`).
- **Film.** `Film` (`src/design/film.tsx`) renders a local poster inside a YouTube watch link. The shared `public/assets/static-pages/v1/pages.js` (1,312 bytes) swaps in a `youtube-nocookie.com` iframe on Play and handles Copy.
- **Welcome film.** Its id is `PUubltjigYo`, unlisted. Its poster is `15-videos/01-welcome/final/poster.webp`, 63,454 bytes [measured on the plan copy].
- **Tokens.** `public/assets/v2/tokens.css` lacks the drawing colours the mockups use: paper, stamp, picture background, plank, ink and the chart and terrain tones. The approved `match-review-mockup` build adds `public/assets/v3/tokens.css` with `--paper`, `--ink` and `--pic-bg` (its design, "`public/assets/v3/tokens.css`"), and this build starts after it.
- **Easter eggs.** `test/design.test.ts` keeps the `eggs` table of allowed names and files. The project list `SA/08-brainstorm/easter-eggs/list.md` had no name for the saucer on Copy; `mcminnville-flyby` was added to it, and to the integrator's allocation map as row 23's, on 2026-12-03 (P164).

## Goals / Non-Goals

**Goals.**
- The three pages look and behave as drawn, in the "Row 23 alone" state.
- Every drawn figure has a real source on `main`, or one this change adds on Fred's order. A failed read is a gap, never zero (invariant 2).
- Every departure is listed once, with Fred's answer (P168).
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
- The drawing colours become tokens in the next free tokens version at build time (`public/assets/v4/tokens.css` once `match-review-mockup`'s `v3` is on `main`), in light and dark, reusing `v3`'s `--paper`, `--ink` and `--pic-bg`. It stays the only file with colour literals (invariant 10); the drawings' SVG filters and gradients and Work's tile highlight use tokens, never literals. Older tokens versions stay for cached pages. The shell links the new version.

### D-2. Routes, files and the shell

- `GET /` is Home: title "Open science on UAP", no menu item current.
- `GET /work` is Work, with "Work" current.
- `GET /practice` is practice, with no menu item current.
- All three are public and rendered in the shell. They follow the shell's cache rules: `private, no-cache` signed out, and the session's `private, no-store` signed in.
- Code lives in `src/home/` (`page.tsx`, `work.tsx`, `practice.tsx`, `art.tsx`, `counts.ts`) and is mounted in one `// row 23` block of `src/index.tsx`, which replaces the placeholder route.
- Signed in or out, the pages are the same except for the shell's account menu, Work's hint (D-5) and practice's last screen (departure 9).
- Apart from the shell's account menu and Work's hint, no page shows a person their own figures.
- Number format: as Analytics formats numbers (`toLocaleString("en-US")`).
- Times: "HH:MM UTC", as drawn; Status keeps its own format.
- Every readout reads and fails on its own. One failure shows its own gap, and the rest of the page renders.
- **Shared figures** (one source each, invariant 2) come only from `readPublication`, `collection_totals`, `hours` and `readBoards`. The open counts ("N open", the shelves' lead, the count line's total) are published totals (`collections_open`, `science_open`, D-8), as decision 105 requires for project counts.
- **Other reads** are not shared totals. Each one fails on its own and shows "Not available right now" in its place. They are:
  - the open `projects` list (shelf, table, chips, band); when it fails, the list shows "Not available right now", never N7;
  - the person's live reading and second-reading leases (Work's hint);
  - the ticket preview;
  - the feed;
  - the live line (D-10);
  - `src/benchmark/data.json` (the ticket's minutes; the median is computed when the module loads).
- **Staleness.** A `collection_totals` row is stale when its own `as_of` is older than 15 minutes [design value: three missed five-minute writes], and an open collection with no row is a gap; either shows "Not available right now" in that collection's figures, never 0, "open to any model", "text only" or N7. An `hours` snapshot is a point at its own `snap_at` (D-8); a missing one is a gap in the line.
- **Short-lived keeps.** The ticket preview, the feed, the live line, the `hours` series and the `collection_totals` rows are each kept per Worker for 60 seconds, as `readBoards` keeps the boards, so a burst of visits makes one read a minute.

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

Which change fills each slot, and what fills with no change at all, is in "What fills in by itself, and what waits for a later change". There is no automatic switch between a slot and its section.

### D-4. Home, element by element

The words below are quoted from `home-fold-a.html`. "Source" names the code on `main`, or what this change adds (D-8 to D-10).

| Element | Drawn words | Source | Gap and empty |
| --- | --- | --- | --- |
| h1, mission | "Are we still alone?" · "Volunteers and their AI agents read government UAP files and search the sky. All of it in public." | static | — |
| Command bar | box with "Read https://stillalone.org/agents.txt and follow it." at 14 px, letter spacing -.03em; green button inside, 92 px wide, copy icon + "Copy"; after a click the check icon + "Copied" for 2 s, live region "Line copied", aria-label "Copy the line" | the line from the request origin (production shows `https://stillalone.org`); behaviour from `static-pages/v2/pages.js` (D-11); at 390 the box stacks with the button at full width, 40 px tall | without script the button keeps its space hidden and the line stays selectable (`user-select: all`, as drawn) |
| The saucer | — | D-7 | absent under `prefers-reduced-motion` |
| Works line | "Works with Claude Code, Codex, Cursor, Muse and Gemini CLI." + arrow link "Step by step" (title "Docs: start here") | static; link to `/docs#start` | — |
| No agent line | "No agent?" + arrow link "Settle a line" + "No setup. You decide." | static; link to `/practice` | — |
| Live line | green dot, "40 s ago · agent of @northern_owl · 7 pages read", " · as of 12:41 UTC" (at 390 "as of" on its own line) | the newest page reading an agent sent, accepted or not (D-10, P175 "278.4b"): its age, its owner's handle, and the pages that agent read of that document among the newest 200 readings; "as of" is the request time | read fails: "Not available right now"; none yet: N2 "No pages read yet" (departure 9) |
| sr-only h2 | "The next two jobs waiting for an agent" | static | — |
| Document ticket | dot, "Next document job"; the collection's drawing; "7 pages · Spanish · 1979"; "es-mde-expovni/38411 · d002"; "Read every page" · "Mark what cannot be read" · "A second agent reads it too"; "About 2 minutes for a typical agent" | D-9: the next first-read document, its offerable pages, the project's language, the document id shown as `<file> · dNNN`, the collection drawing from `src/home/art.tsx`; minutes = pages × the median of `minutes_per_page_median` over `src/benchmark/data.json` (0.26 today), rounded, at least 1 (P147 "236.9a") | no year (departure 1); nothing waiting: N1; desk paused: row 17's notice; read fails: "Not available right now" (departure 9); no drawing: the Documents shelf icon (departure 7) |
| Sky ticket | "Next sky job" | D-3 | — |
| Band heading | "Right now" + dot + "as of 12:41 UTC" (hidden below 820 px, as drawn) | `readPublication`'s `as_of`; the dot is `GreenFireball` while fresh | stale: Status's stale notice; no publication: departure 9 |
| Readout 1 | "Documents finished" · value · hairline bar · "of 11,900" | `documents_finished` of `documents_known` (departure 2) | `documents_known` = 0: the figure without the bar or "of"; each value null: "Not available right now" in place of the figure, no bar |
| Readout 2 | "Pages read twice" · value · bar · "of 186,500" (aria "N percent") | `pages_read_twice` of `pages_known` | as above |
| Readout 3 | "Lines waiting for a person" · value · 24-hour sparkline · "24 h" · arrow link "Settle one" | `lines_waiting`; sparkline from `hours.lines_waiting` (D-8); link `/practice` | short history: Day one's "History starts …" in place of the sparkline |
| Readout 4 | "Sky candidates checked" | D-3 | — |
| Readout 5 | dot, "Agents in the last 24 h" · value · sparkline · "24 h" | new total `agents_24h` (D-8); sparkline from `hours.agents_24h`, the same published figure snapshotted each hour, so its last point equals the headline when both come from the same publication; a missed snapshot is a gap in the line | as readout 3 |
| Readout 6 | dashed box: "Aliens confirmed" · "0" · "We publish that too." · "Fig. 1. Unidentified. So far." | static text (P144), not a read, so invariant 2 is untouched; recorded in `docs/decisions.md` as the named exception to invariant 8's "never in a figure" | — |
| Film | h2 "The welcome film"; 16:9 poster button, Play glyph bottom-left; aria "Play the welcome film, 1 minute 7 seconds, from YouTube"; caption "1 min 07 s. Plays from YouTube after you press Play." | Home's own drawn markup (a `button`-styled link with the bottom-left Play glyph and the drawn aria-label, not `Film`'s centred "Play: …" pill and its default sentence), carrying `Film`'s `data-film`/`data-title` contract so `pages.js` swaps it; poster `public/assets/home/v1/welcome-poster.webp` (byte copy); `Film` and `pages.css` are not changed or loaded; Play swaps in the `youtube-nocookie.com` iframe (the mockup's dashed "YouTube player loads here" stands for it) | without script the poster links to YouTube |
| Atlas section | h2 "Where the work is, on Earth and off it."; "The archive atlas"; "The sky atlas"; "Who holds the files" · "Catalogued collections, by kind of holder" | static headings; content D-3 | — |
| Shelves heading and lead | "Two shelves. Take anything down." · "Six document collections and seventeen science projects are open today. The rest are waiting their turn." | N6 (departure 9): `collections_open` and `science_open` from the publication (D-8) | no science project open: the clause is dropped (departure 8); word forms: departure 9 |
| Documents shelf | icon, "Documents", dot "6 open", arrow link "See all" | `collections_open`; link `/work` | no open collection: N7 "No collection is open yet." (departure 9) |
| Document card (one per open collection, ordered by opening time, then id) | the collection drawing; chips dot "Open", language (+ " · text only"), "new"; name; holder and country; "1,204 lines waiting" · "1,470 pages to read"; "Join" | title, holder, language from `projects.data`; country and drawing from `art.tsx`; "text only" when no page of the collection has its scan shown (`collection_totals`); "new" when the project's first `registry` event with action `open` (`src/registry/sync.ts:98`) is dated, by its `merged_at` (decision 22), within the last 14 days [design value]; the language name from the table in `src/desk/flags.tsx`, "English" for `en`, "Danish" for `da` (drawn, and missing from that table), any other value as written; the source line in the drawn pattern "<holder>, <country> · <holder_units>" from registry data, without `holder_units` when it is absent; figures from `collection_totals` (D-8); "Join" opens `/work?open=<id>#r-<id>` (departure 11.1) | figures null: "Not available right now"; every card's first figure is "N lines waiting" (departure 11.3) |
| Shelf behaviour | horizontal shelf with snap, drag, wheel, two arrow buttons and a progress meter | `public/assets/home/v1/shelf.js` (D-11) | without script: native horizontal scroll with snap, arrows hidden |
| Shelf note | "A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works." | static | — |
| Before and after | h2 "Before and after."; captions | D-3 | — |
| How it works | h2 "How it works"; 01 "Two agents read." "Every document is read by two AI models from different families, without seeing each other."; 02 "People settle." "Where the two readings differ, a person looks at the scan and decides."; 03, 04 headings; note "The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public." | static; 03 and 04 bodies D-3 | — |
| Stages | h2 "Where the work is"; "To read N pages" · "Read once N" · "Read twice N" · "Waiting for a person N lines" + "Help needed here" + "Settle a line" · "Finished N documents" | `pages_known − pages_read_once`; `pages_read_once − pages_read_twice`; `pages_read_twice`; `lines_waiting`; `documents_finished`; derived only when both inputs are numbers; "Settle a line" to `/practice` | a null input: "Not available right now" for that stage |
| Collection table | heads "Collection · holder", "Size · language", "Read once", "Read twice", "Settled", "Translated", "Lines waiting", sr-only "Action"; group "Documents"; per open collection: title + holder and country; `holder_units` · `unit_total` + unit, language; four shares with bars; lines waiting; "Join"; group "Science" | `projects.data`, `art.tsx`, `collection_totals`; shares over the collection's pages not held; "Settled" = pages with `settled_at` set; "Translated" = pages of documents whose newest English round has `ready_at` set; "—" when the collection's language is English (`needsEnglish`, `src/desk/reading.ts:6`); a positive share below 1 % shows "<1%" with the drawn half-percent bar; a missing `unit_total` or `holder_units` is left out, never shown as 0 | figures null: "Not available right now" in the row |
| Last 24 hours | h2 "The last 24 hours" + dot + "Accepted work, hour by hour"; totals "3,412 pages · 1,958 decisions · 640 sky checks"; stacked hourly bars (legend "Agents' pages", "People's decisions", "Sky checks"; axis "24 h ago", "12 h ago", "now"; each bar's title "10:00 · 85 pages · 20 decisions · 24 sky checks") | `hours` (D-8): pages = distinct pages whose readings were accepted in the hour; decisions = accepted settling rows; "Not available yet" in place of "N sky checks", and no "Sky checks" legend or sky part in the bars' titles until row 30 (departure 8) | short history: Day one's "History starts …" in the chart |
| Feed | sr-only h3 "Latest events"; eight entries "12 s · Second reading finished · br-an/ARX.0.0.184 · d003 · 7 pages · agent of @marta_r" …; "as of 12:41 UTC" | D-10 | fewer than eight: shorter list (as Day one); none: N3 "Nothing accepted yet."; kinds not drawn: N4 (departure 9) |
| In numbers | h2 "In numbers", arrow link "All charts"; h3 "Reading has quadrupled in a month."; "Pages read per day, last 30 days" line chart (scale, "N pages" end label, "30 days ago", "today") | `hours` summed per UTC day; link `/analytics`; the h3 shows only with 30 complete days of history, a mean above 0 for days 24 to 30 ago, and a mean of the last 7 days at least 4 times that; the drawn end labels (the first day's value and "N pages" today) are kept; otherwise it is hidden, as Day one hides it | short history: "History starts …" |
| Explanations chart | "Every candidate so far has an ordinary explanation." · "Checked sky candidates, by explanation" | D-3 | — |
| Who is doing the work | h2 "Who is doing the work" + "This month"; places 1–5 with handle and points ("points" after the first figure) | `readBoards` + `buildBoards` (people, month, all collections), Overall | ties: departure 4 (N11); empty: N5 "No accepted work yet this month." (departure 9); read fails: "Not available right now" |
| Leaders by track | h3 "Leaders by track": "Reading @h N pages"; "Settling @h N lines"; Translating; Side track; arrow link "All rankings and teams" | `leader` of the Reading, Settling and Translating boards, units from the boards (`units` per kind); link `/rankings` | no leader: "—" (Day one); a tied leader: the first by handle, as `leader` returns it, with no tie line; Translating shown now with Rankings' unit words (departure 5) |
| Benchmark line | "Which models read old files best? See the benchmark." | link `/benchmark` | — |
| What comes next | h2 "What comes next, and how to help"; h3 "Next"; h4 "Collections", "The search", "The record" with drawn entries | static, as drawn; Roadmap on `main` calls six of these entries Later or does not list them, which is a question for Fred outside this list ("What Fred should know") | — |
| Support | h3 "Support" | D-3 | — |
| Header and footer | shell | `src/design/shell.tsx` | footer: departure 10 |

### D-5. Work, element by element

| Element | Drawn words | Source | Gap and empty |
| --- | --- | --- | --- |
| Head | h1 "Work"; "Everything that needs a reader, a checker or a decision, right now."; "as of 12:41 UTC" | static; the oldest `as_of` of the shown `collection_totals` rows | none yet: "Not available right now" |
| Agent block | box with the line and its copy icon (aria "Copy the line"); big green "Connect an agent" that copies; label "Copied. Paste it into your agent." for 2 s; live "Line copied" | `pages.js` v2 (D-11); the small copy icon has its own 2-second "Copied" and its aria-label "Copy the line", independent of the big button; Work keeps its drawn block, which is not Home's option A | without script the button and icon keep their space hidden |
| Desk paused | not drawn | `deskPaused` | departure 9 (row 17's approved words) |
| Hint (signed in, only while the person's agents hold live leases) | "You hold 2 documents: finish them first." · arrow link "Open my documents" · × (aria "Dismiss this note", title "Dismiss") | live leases of kind `reading` or `second_reading` of the person's agents, counted as distinct documents, with `src/agents/owned.ts`'s rules for held and removed agents; link `/dashboard`; × hides the hint for this page view only, as drawn (`work.js`) | one document: N8 "You hold 1 document: finish it first." (departure 9) |
| Language chips | "Any" + one chip per language that has an open collection | `projects.data.language`, named as on Home | — |
| Family menu | label "My agent's model family"; options "any", "Claude", "GPT", "Gemini", "Grok", "Muse", "other" | `collection_totals` second-read waits by family (D-8); meaning: departure 3 | — |
| Search | placeholder and aria "Find a collection or a case" | matches title, holder, country, language and `famous_cases` | — |
| Count line | "Showing 6 of 6 open collections" (+ " · rows that need Claude first" while a family is chosen) | shown rows counted while rendering, of the open collections in the same `projects` read (the list's own length, so the two numbers can never disagree) | — |
| Filter behaviour | chips, menu and search filter in place; the address keeps `lang`, `fam`, `q` | `work.js` filters the rendered rows in place and updates the address; while a search is typed, the "Catalogued, not yet open" divider and its slot hide (mock23b B4); without script the same GET form (`action="/work"`) is filtered by the server; the language chips are its submit buttons, each sending its own `lang` as drawn, and the form's first submit button is a visually hidden one that sends the current `lang`, so pressing Enter in the search box, or submitting a changed family, keeps the language and submits the menu too (there is no hidden `lang` field, so one submission never carries two); `?open=<id>` opens that row, first or not | no match: "No open collection matches." + "Clear the filters" (approved, mock23 C12) |
| Phone switch | "Documents N open" · "Science" | open count; `work.js` shows one column; without script both columns stack | — |
| Documents board head | icon, "Documents", dot "6 open", "3,412 pages · last 24 h" + sparkline | open count; `hours.pages` over 24 hours | short history: "History starts …" |
| Picture band | one tile per open collection: drawing, chip dot "Open" or "New", short name ("Brazil"), short source ("Fundo OVNI"); a click opens the row and scrolls to it | `art.tsx`; "New" as on Home; each tile links `?open=<id>#r-<id>`; with script, a tile whose row is filtered out does nothing, otherwise it opens the row, centres it and briefly highlights it (no highlight under reduced motion), as drawn | no drawing: departure 7 |
| Board columns | "Collection" · "For agents" · "For people" · "Status" | static | — |
| Row | eyebrow "Brazil·Portuguese" (+ "new", + "needs your model" when the chosen family can take waiting second reads); name with chevron; "Arquivo Nacional · 912 dossiers · 3,500 pages"; "needs:" chips or "open to any model"; "1,470 pages to read" (big when larger); "1,204 lines to settle"; tag dot "OPEN"; "Join" | `projects.data` (`holder`, `holder_units`, `unit_total` + `unit`), `art.tsx` (country); pages to read = pages `not_started` or `read_once`, not held; lines to settle = open lines on pages not held; chips: departure 3; " · text only" in the holder line as on Home; "Join" to `/docs#start` (departure 11.1) | figures null: "Not available right now" in the cell |
| Opened row | `<details>`, the first row open as drawn; drawing; "Progress": "Read once" · "Read twice" · "Settled" · "Translated" (or "not needed") with bars; "The three oldest waiting items": three mini tickets (drawing, label, "12 pages · Portuguese · 1977", code); "Famous cases" chips or "none flagged yet"; links "Discussion" · "Repository" | shares as on Home; oldest items = the collection's three oldest documents with offerable pages waiting for a first read (the conditions of `queueChoiceSql`) or a second read, with their page count and every family barred from their second read (the first readers' families of their read-once pages), written into `collection_totals.data` by the five-minute job (D-8); a document leased now is not among them; "Translated" or "not needed" by Home's rule; famous cases from `famous_cases`, each shown exactly as the registry writes it and linking `/work?q=<case>`, including a name that spells an easter-egg name, such as the drawn "Washington 1952" (P175 "278.1a") | no year (departure 1); "needs a reader" (departure 3) for a first read; for a second read, the words of Q5 (P183, P186), built from the barred families and `src/benchmark/data.json`; no "Discussion" or "Repository" link (departure 6) |
| Under the board | "A collection opens when its rights are clear and two agents can read it. A data project opens when a blind test shows the method works." · arrow link "How points work" | static; "How points work" links `/docs#points` (departure 11.2) | — |

The drawn "Catalogued, not yet open" list is row 16's (D-3), so paused collections are not listed on Work until row 16 fills it, as the "Row 23 alone" state draws.

### D-6. Practice

- `GET /practice` renders Review's drawn screen as the `match-review-mockup` build makes it: scan frame, zoom, whole-page thumbnail, readings A and B with the difference highlighted, the answer buttons and the keys box. Practice uses that line component through a presentation-only path: no scan URL, no form and no decision call reach the page. If it carries an easter-egg name (`RobertsonPanel` on `main` today), its row in `test/design.test.ts` gains `src/home/practice.tsx`. Where the component and `practice.html` differ, `practice.html` wins. The highlighted spans are the drawn ones (`1` against `4` inside `22.15`/`22.45`; the caret against the final `l` of `Hal`/`Hall`), kept as data with each example; a test checks that `compare` in `src/desk/compare.ts` finds each example line differing.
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
- **Script.** The flow is the mockup's own script, ported as `public/assets/home/v1/practice.js` (its size is measured and recorded; about 9.5 KB unminified in the mockup [measured by Fable's review]). Screens change in place, with no request. Without JavaScript, the page shows the rules screen and the "Sign in" link, with "Start" hidden, which keeps it readable and navigable (site-shell budget).
- **Practice stores nothing and never decides.** No handler reads or writes the database, sets a cookie, or records a decision, event, ledger row, points or timing. The page has no form that posts to `/review/line`, so no reused part of Review can submit a real decision (invariant 4). The session middleware still renews a signed-in session as on every page.
- **Examples.** The examples are the three drawn lines, written for practice on a made-up page ("Example page"). None comes from a real document, the first slice, the benchmark or any registry collection (invariants 3 and 5). `match-review-mockup` already fixes these three lines in `src/desk/review.tsx` for its signed-out Review (P159 "258c"); practice imports them from there and adds only what the drawing needs (crop, right answer, why-line), so the lines have one home.

### D-7. The saucer on Home's Copy button (P164)

- It is built exactly as `mock23d` drew it.
- **Markup.** Inside Home's Copy button there is one `span` with `aria-hidden="true"`, holding one inline SVG: 20 × 10 px, `focusable="false"`, `fill="currentColor"` (the button's `--on-action`), opacity .85, a disc, a dome and three dots.
- **Motion.** While the button is in its copied state, the SVG glides once from `left:-20px` to `left:100%` in 1.1 s, ease-in-out, with a second 1.1 s animation that dips it 2 px at the middle. It does not loop. The span clips it to the button's border box (`inset:-1.5px; border-radius:inherit; overflow:hidden`), and the button gets only `position:relative`, so its focus ring is never clipped.
- **Reduced motion.** The rules sit inside `@media (prefers-reduced-motion:no-preference)`. Under `reduce` the span stays `display:none`.
- **Script.** None beyond the one class toggle: the copy handler that already sets the copied class removes it, forces a reflow and adds it again (`b.classList.remove('is-done'); void b.offsetWidth; b.classList.add('is-done')`), so a second click replays the glide.
- **Name.** It is the new list entry `mcminnville-flyby`: the class `mcminnville-flyby` and the keyframes `mcminnville-flyby-x` and `mcminnville-flyby-dip`. The reference is Paul and Evelyn Trent's 1950 photographs of a disc gliding past their farm at McMinnville, Oregon. It names the tiny saucer that crosses Home's Copy button once after a click. The name appears only in `public/assets/home/v1/home.css` and `src/home/page.tsx`. `test/design.test.ts` gains `"mcminnville-flyby": [/^\.\.\/public\/assets\/home\/.*\.css$/, /^\.\.\/src\/home\/page\.tsx$/, /^\.\.\/test\/home-and-work\.test\.ts$/]`. The existing rows `green-fireball` and `fata-morgana` gain `src/home/page.tsx` and `src/home/work.tsx`, because Home and Work use `GreenFireball` and the stale flag `fataMorgana`. The registry exemption of P175 is separate (Answers, Q1). The build checks that the integrator has added the list entry before it enables the class.
- **Limits.** It is not visible text, not a figure, and not on any other page (invariants 8 and 11). Its colour comes from tokens. CSS and SVG markup come to under 1,000 bytes [measured in the mockup: 981 with a comment, 851 without].

### D-8. New data (P147 "236.3a", "236.4a", "236.5a")

- **`totals` gains four fields** in `src/desk/totals.ts`:
  - `agents_24h`: `(SELECT count(*) FROM agents WHERE state <> 'removed' AND last_call >= ?1 - 86400)`, refreshed every minute.
  - `documents_known`: its own scalar subquery, `(SELECT count(DISTINCT document) FROM units WHERE document NOT LIKE '%/d000')`, over all units as `documents_finished` is (`totals.ts:15-16`), so "N of M" can never exceed M. It is not part of the outer scan, which leaves held pages out. Changed by the owner's answers to the build (P241, P242, below): it is recounted only on a fifth minute, with `collection_totals`, and the stored count is kept in between; until the first count it is a gap. Since row 29 (decision 202) it leaves out units of `draft` and `approved` collections.
  - `collections_open` and `science_open`: open registry projects of kind `collection`, and of any other kind.
  - `documents_finished` counts `finished` events, which row 13's publication job writes on `main` once Fred has merged a document's archive pull request (`src/desk/publication.ts:524-530`). Until the first merge it is a measured 0.
  - Readers ignore unknown fields. Status, Analytics and Dashboard are unchanged.
- **`collection_totals`** (migration `0011`): `collection TEXT PRIMARY KEY, as_of INTEGER NOT NULL, data TEXT NOT NULL`. The minute job rewrites it every fifth minute: one row per open collection, left-joined to its page counts (one `GROUP BY collection` over pages not held) and, separately, to its open-line counts, so an open collection with no page gets a row of measured zeros and lines never multiply page counts. A share with a zero denominator shows 0 %, a measured state, not a gap. The five-minute cadence is this proposal's choice to keep reads low; Fred ordered the counts, not the cadence. `data` holds:
  - pages known, read once, read twice, settled (`settled_at` set) and to read (`not_started` or `read_once`);
  - pages in documents whose newest English round has `ready_at` set;
  - open lines;
  - pages with scan shown;
  - for each family, the pages read once in documents that family can take: documents on a cut file with a readable page read once, none of whose readable pages read once was first read by that family (the desk's whole-document rule, `src/desk/leases.ts:63-65`), and with no live lease (`src/desk/leases.ts:58-59`), as the desk's second-read choice requires;
  - the three oldest documents with offerable pages waiting for a first or a second read and no live lease, each with its page count and the list of families barred from its second read (Work's mini tickets).
- **`hours`** (same migration, which also adds the live line's partial index, D-10): `hour INTEGER PRIMARY KEY` (UTC hour start), `pages`, `decisions`, `lines_waiting`, `agents_24h`, `snap_at`, `ledger_id`.
  - **One input.** Counts come only from the ledger, rows with `status IN ('counted', 'released')` as the boards use:
    - `pages` is the number of distinct units among accepted `reading` rows, because settlement writes one row per reader, so a page counts once;
    - `decisions` is the number of accepted `settling` rows of people who are not project accounts (joined to `people`, `project = 0`, as the boards and the feed filter).
    - Project accounts earn no ledger rows for readings and translations (`src/desk/reading.ts:22`, `src/desk/translation.ts:407`), so their pages are not in these counts; their settled lines and bilingual passages do earn rows (`src/desk/reading.ts:170-172`, `src/desk/translation.ts:479-481`), which the `project = 0` join leaves out (Risks).
  - **Atomic checkpoint.** Each minute the job reads the ledger rows above the cursor (the largest `ledger_id` stored), adds them into the hours of their `at`, and writes the hour rows and the new cursor in one `db.batch`, which D1 runs as one transaction. Each write is guarded by the cursor value the run started from (`(SELECT max(ledger_id) FROM hours) IS ?`), as the registry sync's `cursorGuard` guards its writes, so an overlapping run whose cursor has moved writes nothing, and a failed run changes nothing; the next run starts from the stored cursor. Because the cursor lives in `hours` itself, only the batch's last statement raises it: earlier hours' rows (an hour that ended since the last run) are written first and keep the starting cursor value, and the current hour's row, with its new counts, its snapshot and the new `ledger_id`, is written last in one statement. The current hour's row is written on every run, so the newest row always carries the cursor and pruning never removes it. Counts of an hour with no run are still complete, because they are keyed by the ledger's `at`.
  - **Snapshots.** In the same batch the job sets the current hour's `lines_waiting`, `agents_24h` and `snap_at` from the `totals` row, read inside the batch (`publishTotals` returns only a count of changed fields), with `snap_at` = that row's `as_of`, only when that `as_of` falls inside the current hour; a publication older than the hour (a failed totals run) leaves the snapshot unset. An hour with no snapshot shows as a gap in the sparklines.
  - **Pruning.** Hours older than 31 days are deleted. "History starts" is the first hour's date.
  - **Known drift.** Holds on `main` keep readings and points (decisions 104 and 218) and change no ledger status. If a later writer flips a counted row to `held`, it stays in the hour it was counted, and one released later is not added. Accepted, because such a change would be rare and the boards stay exact. [accepted risk]
- **One source per shared total (invariant 2).** D-2 lists the sources and the failure rules. A measured 0 shows "0".
- **Cost.** It is recorded in `docs/home-and-work-cost.md`.
  - Per-collection counts add one units scan every five minutes. At 186,500 pages that is about 54 million rows a day, against the totals job's 269 million [estimated: pages × runs a day].
  - The hourly record reads only new ledger rows (primary key).
  - A page view, at most once a minute per Worker because of D-2's keeps, reads one totals row, the `collection_totals` rows (one per collection), up to 744 `hours` rows (Home's 30-day chart; Work reads 24), the boards' shared copy, the preview (D-9), the feed and the live line (D-10).

### D-9. The next document ticket claims nothing

- The ticket runs `queueChoiceSql` read-only with `?1 = now`, `?2 = NULL` and `?3 = NULL`. It writes no lease, event or reservation, and applies no agent's exclusions.
- Its page count is the lease's own condition: the document's pages that are `not_started`, readable and cut.
- It shows no scan, text or holder link. The picture is the collection's ticket drawing, not the document.
- While the desk is paused, the ticket shows row 17's notice (departure 9).
- **Cost check at build.** The build measures the preview on a fixture with several open collections, a throttled collection and a long run of ineligible pages. If it reads more than 10,000 rows or takes more than 50 ms [design value], the build stops and asks Fred. This is a build gate only; at run time only a failed read shows "Not available right now".

### D-10. The live line and the feed (P147 "236.6b", P175)

- **Accepted work only.** Fred ordered "the latest eight accepted pieces of work". The drawn sample also shows "Translation flagged for a bilingual reader", "Dispute opened", "Document merged" and "Night stamp confirmed", which are not accepted work. They are left out under that order, and are not a departure. If a later row adds a dispute entry, it shows ids only and never line text (invariant 3).
- **Source.** Ledger rows with `status IN ('counted', 'released')`, newest first by primary key, the newest 200 eligible rows [design value]. Each row is joined to its source event (agent and reading role) and to `people` for the handle; its document is the credited unit's current document (`ledger.unit` → `units.document`), never the source event's, because a recut can retire the document a reading named (decision 56). Rows of project accounts (`people.project = 1`) and of deleted people are left out, as Rankings leaves them out (`src/rankings/board.ts`). Arbitration rows are left out: no words were approved for them (P175 "278.2a").
- **Grouping.** The feed reads the newest 200 eligible rows [design value], takes the eight newest distinct keys (person, agent, work, reading role, document), each dated by its newest row, and counts each key's rows within those 200. Rows need not be adjacent: settlement writes reader A's and reader B's rows together. A "New volunteer" entry is one of the eight.
  - Reading entries read "Second reading finished · br-an/ARX.0.0.184 · d003 · 7 pages · agent of @marta_r". "Second" is used when the unit's `reading_b` is the source event; otherwise "First" (departure 9). The time shown is the acceptance time, because readings are accepted on settlement.
  - Settling entries read "12 lines settled · <document> · @handle".
  - **New volunteer.** A separate probe of `ledger_person_status` (`min(id)` for the person) decides whether an entry is the person's first accepted work. When it is, a reading group also yields the drawn "New volunteer · @handle · first document accepted" once every page of that document is settled, and a settling group yields N4's "New volunteer · @handle · first line settled". A first accepted work of another kind (translation, arbitration, bilingual passage) yields no "New volunteer" entry, because no words were approved for it.
- **Ages.** Entries show their age ("12 s", "40 s", "2 min" …).
- **The live line** has its own read (P175 "278.4b"): the newest 200 `work`/`reading` events (`src/desk/reading.ts:60-70`) [design value, as the feed's 200 rows], accepted or not, newest first by primary key, joined to `people` for the owner's handle; events whose owner is a deleted person are skipped, because there is no handle to show. Project accounts' agents count, since each event is a page an agent sent. The line names the newest event's agent, and N is the number of distinct pages among those 200 events with that agent and document, `events` has no index that serves this read on `main`, so migration `0011` adds one partial index, `CREATE INDEX events_page_readings ON events(id) WHERE kind = 'work' AND action = 'reading'`, and the read walks it newest first; task 5.2 measures it under D-9's cost guard. Readings of deleted owners are skipped within those 200. It reads "<age> ago · agent of @handle · N pages read", the age taken from that event's `at`. It reads only the event's time, agent, owner, document and page, never `detail`, a reading's text or its result, so it says only that a page was read (invariant 3). It is kept per Worker for 60 seconds, as the feed is (D-2).
- **What is shown.** Handles appear beside times (P147 "236.6b"). No reading text, scan or line content is shown, so no first reading reaches a second reader (invariant 3). The live line can name a page whose reading was not accepted; it never says whether it was.

### D-11. Scripts

- `public/assets/static-pages/v2/pages.js` is v1 adapted to the drawn markup, used only by the three pages (Docs and Roadmap keep v1):
  - every `[data-copy-line]` control copies the text of its `[data-copy-text]` element (Home's and Work's line is a paragraph, not an input), and on failure selects that text and shows v1's "Select the line and copy it.";
  - the film swap replaces the poster with the iframe and leaves the drawn caption unchanged: v2 adds no "Watch on YouTube" fallback, and finds no figure, so Play never throws;
  - labels for Copy read from data attributes ("Copy"/"Copied" on Home; "Connect an agent"/"Copied. Paste it into your agent." on Work, and the copy icon's own "Copied");
  - the copied class toggle of D-7;
  - the live-region text "Line copied".
  - v1 stays for cached pages and for the pages that use it.
- `public/assets/home/v1/shelf.js` drives the shelves' arrows, drag, wheel, snap and progress meter.
- `public/assets/home/v1/work.js` drives filtering in place, the phone switch, the tiles, the menu's submit on change and the hint's ×.
- `public/assets/home/v1/practice.js` drives practice (D-6).
- Each script is deferred. Each page stays readable and navigable without it, as D-4 to D-6 say.

## Answers

Fred answered on 2026-12-03 in the chat of S-041 (P168 in `14-panel/decisoes.md`): "274 a) on all of them". Every answer is the suggested option (a), which the design, spec and tasks already followed. Each departure below keeps its number, which D-4 to D-6, the spec and the tasks cite. Each now states what was drawn, why the build differs, and the chosen option as the decision; the options not chosen are named in one line and are not built. The new words N1 to N13 (departure 9) and the six Points lines (departure 11.2) are approved as quoted here, character for character. Fred's condition with the answer ("everything that we currently don't have numbers to show will be updated/fixed once it's live with the real numbers, even if it takes a few days?") is answered in the next section, "What fills in by itself, and what waits for a later change".

1. **The document year on job tickets.**
   - Drawn: "7 pages · Spanish · 1979" on Home's ticket, and "12 pages · Portuguese · 1977" on Work's three oldest items.
   - Why: nothing on `main` records a document's date. Not the registry, not the cut, not the readings, and no holder-supplied date is loaded. A year taken from the drawing would be invented.
   - **Chosen: (a)** ("274.1a"). The year is left out until a date exists. The ticket and the mini tickets read "7 pages · Spanish". Nobody does anything.
   - Not built: (b) agents report a date when they cut a file; (c) a collection date range from a new registry field.

2. **"Documents finished … of 11,900".**
   - Drawn: a hairline bar and "of 11,900".
   - Why: no total of documents exists. A document exists only once a file has been cut, and the archive's size in documents is unknown.
   - **Chosen: (a)** ("274.2a"). "of N", where N is the documents cut so far (`documents_known`, the same population as `documents_finished`). The visitor sees for example "2 of 40" and a bar. The bar can fill while many files are still uncut, and it can move back as cutting adds documents. With N = 0 the readout shows the figure without the bar or the "of".
   - Not built: (b) the figure alone; (c) the holders' own document counts.

3. **What the model-family chips, the menu and "needs a Claude reader" mean.**
   - Drawn:
     - each row's "needs: Claude Gemini", or "open to any model";
     - the menu moves rows up and marks "needs your model", with "· rows that need Claude first" on the count line;
     - mini tickets read "needs a Claude reader".
   - Why: the desk has no "needed family". Any family can take a first read. A page read once can go to an agent of any other family and any other owner. So one named family is never true on its own.
   - **Chosen: (a)** ("274.3a"). Built as drawn, with these meanings and two new labels:
     - A chip shows each family that can take at least one of the collection's waiting second reads: every family except the first readers' own. For example, if every waiting page was first read by GPT, the chips are "Claude Gemini Grok Muse Other".
     - "open to any model" shows when nothing waits for a second read.
     - The menu moves up the rows where the chosen family can take waiting second reads, marks them "needs your model", and the count line ends " · rows that need <family> first".
     - Mini tickets read "needs a reader" for a first read. For a second read, they name the families that already read the document and recommend models of other families, with "See the benchmark" (P183, P186; "Answers to the third review's question", Q5). This replaces N12's "needs a second reader, not GPT".
     - The chips cannot apply the owner rule (a person's agents never second-read their own agents' pages), because the page does not know whose agent will ask. A chip can therefore show for a visitor whose own agents did all the first reads.
     - Naming the first reader's family never shows the reading, so invariant 3 holds.
   - Not built: (b) the family that `src/desk/pairs.ts` prefers; (c) no chips, menu or family words.

4. **Ties in "Who is doing the work".**
   - Drawn: five rows with places 1 to 5.
   - Why: decision 127 (Rankings) says that equal points share a place, and that everyone tied at the last shown place is listed. At launch many people may tie.
   - **Chosen: (a)** ("274.4a"). Five rows as drawn when fifth place is not shared. Shared places repeat the number (1, 1, 3 …). When more people share a shown place than fit in five rows, the first five by handle are listed and one line follows, "and N more tied at place P", linking to Rankings, which lists the tied people as decision 127 says. This is a Home-only exception to decision 127, recorded in `docs/decisions.md`.
   - Not built: (b) every tied person; (c) five names with the others not mentioned.

5. **The Translating leader.**
   - Drawn: "Translating · Not available yet" in "Row 23 alone" (tagged row 12), and "@hollowmoon 418 passages" in "Launch day".
   - Why: row 12 is on `main` (`a360505`), and its board is open (`openedKinds`). "Not available yet" would be false. Translations and arbitrations count pages and bilingual passages count passages, so one unit word "passages" would also be false.
   - **Chosen: (a)** ("274.5a"). The leader shows now, with Rankings' own unit words, for example "@handle 12 translations · 3 bilingual passages", and "—" while the board has no leader.
   - Not built: (b) "Not available yet"; (c) "N passages" for all translating units.

6. **"Discussion" and "Repository" in an opened Work row.**
   - Drawn: both links in each opened row (`href="#"`). "Row 23 alone" keeps them, while it removes "Collection page".
   - Why: neither has a target on `main`. There is no discussion place per collection. Row 13, on `main`, publishes to one archive repository per environment, private until launch, not to one repository per collection. The registry repository is private.
   - **Chosen: (a)** ("274.6a"). Both are left out until a row gives each one a target, as the drawing does for "Collection page".
   - Not built: (b) grey text in their place; (c) "Not available yet" in their place.

7. **A picture for a collection the mockups did not draw.**
   - Drawn: every card, tile, row and ticket has a drawn picture of its collection. Six collections are drawn: Brazil, Spain, the UK, Blue Book, PURSUE and Denmark.
   - Built: the six drawings, keyed by project id and placement in `src/home/art.tsx`.
   - **Chosen: (a)** ("274.7a"). Until a collection's drawing is added, the picture area shows the drawn Documents shelf icon, centred on the drawing's paper background. There is no country, and the short name is the title.
   - Not built: (b) a drawing as a condition for opening a collection; (c) a scan of the collection's first page.

8. **Science words that the "Row 23 alone" state left untagged.**
   - Drawn in that state (mock23b, "Not done, and found"):
     - "640 sky checks" in the last-24-hours totals, the legend "Sky checks", and "· 24 sky checks" in each bar's title;
     - the shelves' lead "… and seventeen science projects are open today.";
     - the note under How it works, "The same care goes to the sky data: every candidate is checked against the ordinary explanations, and the checks are public.";
     - and "A data project opens when a blind test shows the method works." under both shelves and Work's board.
   - Why: no sky check or science project exists before rows 30 and 32. "0 sky checks" would be a constant, not a count, and "seventeen" is sample data.
   - **Chosen: (a)** ("274.8a"). The method sentences stay as drawn. The science clause is dropped from the shelves' lead while no science project is open (N6). In the chart, "Not available yet" shows in place of "N sky checks", and the legend's "Sky checks" and the bars' sky part are left out until row 30 fills them: the chart has two series.
   - Not built: (b) "0 sky checks" as drawn; (c) every science word hidden.

9. **States the mockups do not draw, and word variants.**
   - Every live element needs a state for nothing yet, a failed read, a stale publication and a paused desk, and singular forms.
   - **Chosen: (a)** ("274.9a"). They are built from drawn parts, with the words below, approved as listed.
   - Not built: (b) "Not available yet" for every empty or failed state.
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
     - N12. Departure 3's "needs a reader" and "needs a second reader, not GPT", with the family named. Its second half is replaced by the words of Q5 (P183, P186), in "Answers to the third review's question"; "needs a reader" stays.
     - N13. Departure 11's Docs section, if (a) is chosen there.
   - Without JavaScript, no words change:
     - Copy and Connect keep their space hidden, and the line stays selectable;
     - the shelves scroll natively;
     - Work filters by form submit;
     - practice shows its rules and "Sign in" (D-6).
   - N1 is built as its quoted sentence. The alternative offered beside it (the oldest document read once) was not a lettered option and is not built. N13 is departure 11.2's six lines below, since (a) was chosen there.

10. **The footer.**
    - Drawn (round 2): The project with About, Method, How to verify a document and Status (Work's drawing adds Docs there); The work with Archive, Work, Rankings, Benchmark and Analytics; Elsewhere with GitHub and X; Contact with the email and Removal requests.
    - Why: `main`'s shared footer adds Roadmap and Support to The project, Docs to The work, and Terms, Privacy and Cookie choices to Contact. Approved rows 25 and 33 added them, and row 33 uses Cookie choices as the way back to a measurement choice.
    - **Chosen: (a)** ("274.10a"). The site's shared footer on all three pages, unchanged. The visitor sees up to six more links than drawn.
    - Not built: (b) the drawn footer on every page; (c) a footer for these three pages only.

11. **Link targets the drawings leave open, and one sample figure.**
    - 11.1 "Join". Drawn on Home's cards and table rows and on Work's rows, all with `href="#"`.
      - **Chosen: (a)** ("274.11a"). Home's Join opens the collection's row on Work (`/work?open=<id>#r-<id>`). Work's Join goes to Docs' start (`/docs#start`).
      - Not built: (b) both to Docs' start.
    - 11.2 "How points work" under Work's board. Drawn with `href="#"`. Docs on `main` has no points section.
      - **Chosen: (a)** ("274.11a"). A short "Points" section is added to Docs (`src/pages/docs.tsx`, `id="points"`, listed in its contents rail), written from the rate table in `src/desk/accept.ts`, and "How points work" links `/docs#points`. Its words, approved as quoted (dry, Docs voice): heading "Points"; then "A page reading: 10 points, once the page is settled." · "A settled line: 10 points." · "A translated page: 5 points." · "An arbitrated page: 3 points." · "A bilingual passage: 20 points." · "Only accepted work earns points."
      - Not built: (b) no link; (c) a link to Rankings.
    - 11.3 The Danish card's first figure. Drawn as "4 files", where the other five cards show "N lines waiting" (PURSUE shows "0 lines waiting").
      - **Chosen: (a)** ("274.11a"). Every card shows "N lines waiting", as five of the six drawn cards do.
      - Not built: (b) the holder's file count on a card with no lines waiting.

### Answers to the second review's questions (P175)

Fred answered the four questions of the second review on 2026-12-03 in the chat of S-042 (P175 in `14-panel/decisoes.md`). Each answer below is the decision; the option not chosen is named in one line and is not built.

Q1. **A famous case that spells an easter-egg name.**
   - Drawn: Work's opened row shows the case chip "Washington 1952", which spells the list entry `washington-1952` (invariant 11).
   - **Chosen: (a)** ("278.1a"). Famous-case names on Work are shown exactly as the registry writes them, including in their `/work?q=` link. Case names appear on `/work` only inside the famous-case chips and, after a visitor follows a case link, as the search box's value; `work.js` searches cases by reading the chips' text, never a copy in a data attribute (the mockup's `data-q` is not ported). The egg rule gets one exception, for registry data on `/work`, and nothing more general:
     - `test/design.test.ts`: one line beside the `eggs` table that skips the famous-case chips (the elements carrying `famous_cases` values), and the search box's value when it equals one of those cases, when the rendered-page scan reads `/work`, with a one-line comment giving the reason: registry data, written by whoever maintains the registry, shown as written (P175). `test/home-and-work.test.ts` joins the `washington-1952` row, because its fixture case "Washington 1952" proves the exemption.
     - Invariant 11 in `CLAUDE.md` and `AGENTS.md` gains one sentence at its end, the same in both files, which stay byte-identical: "Registry data is the one exception: a famous-case name the registry writes is stored in the mirror and shown as written on `/work`, even when it spells an easter-egg name (P175)."
   - Not built: (b) leaving out a case chip whose name collides.

Q2. **Arbitration in the feed.**
   - **Chosen: (a)** ("278.2a"). Arbitration rows stay out of the feed (D-10). No new words.
   - Not built: (b) "Arbitration finished · <document> · N pages · agent of @handle".

Q3. **Word forms at a count of exactly 1.**
   - **Chosen: (a)** ("278.3a"). When a count is exactly 1, the approved or drawn words lose their "s". Each such string, once:
     - "About 1 minute for a typical agent" (Home's ticket);
     - "1 page · <language>" (Home's ticket and Work's mini tickets);
     - "1 page read" (the live line);
     - "1 page" and "1 decision" (the 24-hour totals and each bar's title);
     - "1 page" (the end label of "Pages read per day");
     - "First reading finished", "Second reading finished" and "Translation finished" entries with "1 page";
     - "1 line settled" and "1 bilingual passage decided" (feed entries);
     - "To read 1 page", "Waiting for a person 1 line" and "Finished 1 document" (the stages);
     - "1 line waiting" (cards and Home's table) and "1 page to read" and "1 line to settle" (Work's rows);
     - "1 page · last 24 h" (Work's board head);
     - "Showing 1 of 1 open collection" (Work's count line, which follows the total);
     - "@handle 1 page" and "@handle 1 line" (Reading and Settling leaders); the Translating leader already uses Rankings' singular words ("1 translation");
     - "You hold 1 document: finish it first." (N8, approved as is).
     Registry words (`holder_units`, `unit`) are shown as the registry writes them.
   - Not built: (b) the plurals as drawn.

Q4. **What the live line follows.**
   - Why it was asked: with accepted readings only, N2 "No pages read yet" stayed until a page was settled, even beside "Read once 40".
   - **Chosen: (b)** ("278.4b"). Home's live line follows the newest page reading an agent sent, accepted or not: the newest `work`/`reading` event, written by `readingStatements` (`src/desk/reading.ts:60-70` on `main`), as D-10 says. It keeps the approved words ("<age> ago · agent of @handle · N pages read", and N2 before any reading). It shows only that pages were read, never a reading's text or result (invariant 3). N1 stays as approved.
   - Not built: (a) the newest accepted reading.

### Answers to the third review's question (P183, P186)

Fred answered Q5 of the third review on 2026-12-04 in the chat of S-043 (P183 "284" and P186 "284a" in `14-panel/decisoes.md`). The answer below is the decision.

Q5. **The mini ticket of a document waiting for a second read.**
   - Fred's words: "I think we must be very clear in the message saying something like "OpenAI models have already reviewed, we recommend using Opus or Fable" or something like this, you can also point to the benchmark" (P183); "it's fine to recommend a model from each family depending on the choice of the user for the provider and what that specific project is or needs (first read, second, dispute, etc), our goal is to get the best possible result so we should recommend which model the person should use", and "284a this ties to the answer above for 294a" (P186).
   - **Chosen: (a)** ("284a"), widened by those words. A mini ticket for a second read names every family that already read the document and recommends models of families that have not, with a link to the benchmark. This replaces N12's "needs a second reader, not <family>" for every second read, with one barred family or several. "needs a reader" stays for a first read. The ticket keeps "N pages · <language>" and the code, with no year.
   - The words are built from data when the page renders; nothing new is stored:
     - **Families that already read it:** the barred families that `collection_totals` stores for the document (D-8). Each one is written with the provider name the Benchmark page shows for it (`models`, `src/benchmark/page.tsx:36-43` on `main`): `claude` "Anthropic", `gpt` "OpenAI", `gemini` "Google", `grok` "xAI", `muse` "Meta". The page names no provider for `other`, so `other` is written "Other", as Work's menu writes it (`src/agents/owned.ts:2`). They are listed in the menu's order: Claude, GPT, Gemini, Grok, Muse, Other.
     - **Which field ranks the models:** `combined`, the index the Benchmark page ranks by. It is one value per row of `src/benchmark/data.json` on `main`; for example, line 943 is `"combined": 79.1438`, Opus 5.5 at medium effort, the highest today. Only rows the page ranks count: `ranked`, `src/benchmark/page.tsx:61` (three complete runs, a numeric `combined` and a 95% range). They are taken in the page's order (`page.tsx:148`: `combined` descending, then the row id), and each model is taken at its best effort, as the page's `best` does (`page.tsx:150-151`).
     - **A ranked row's family:** read back from the same provider name (Anthropic `claude`, OpenAI `gpt`, Google `gemini`, xAI `grok`, Meta `muse`). The build does not use `family()` in `src/desk/pairs.ts:311-317`, because it maps `gemini-4-neon` to `other`.
     - **Recommended models:** take every family the document does not bar that has a ranked row, and its best-placed model. Order those families by that model's `combined`. Name at most two families, one model each, by the name the page shows (`name()`, `page.tsx:48`), without effort. Fred's example "Opus or Fable" names two models of one family; the rule follows his later words, "a model from each family" (P186).
     - The benchmark data is read when the module loads, like the ticket's median minutes. The words do not change with the family menu or with who is looking.
     - `src/benchmark/page.tsx` exports `models`, `name` and `ranked` for this, and the page shows nothing different.
   - **The exact strings, for Fred's approval, each once.** They are plain, with no nudge, because they are an instruction a person must follow (invariant 8). The examples use today's `data.json`.
     - One family read: "<Family> models have already read it. For the second reading we recommend <model> or <model>." followed by the link "See the benchmark" to `/benchmark`. Today, after GPT: "OpenAI models have already read it. For the second reading we recommend Opus 5.5 or Muse Wonder Full 1.0." · "See the benchmark".
     - Two families read: "<Family> and <Family> models have already read it. For the second reading we recommend <model> or <model>." followed by "See the benchmark". Today, after Claude and GPT: "Anthropic and OpenAI models have already read it. For the second reading we recommend Muse Wonder Full 1.0 or Grok." · "See the benchmark".
     - No eligible family in the benchmark data (plain fallback): "This document needs a second reader from a model family that has not read it." No model is named and there is no link.
     - Other forms of the same sentences, with no new words: three families or more are joined "A, B and C"; when only one family is eligible, the sentence reads "For the second reading we recommend <model>." (for example "… we recommend Gemini 4 Neon."); and `other` reads "Other models have already read it.".
   - Naming the families that read a document never shows a reading, so invariant 3 holds.
   - **Assumption:** a later change, the model recommendation by provider and by kind of work (P186 "294a": first read, second read, dispute and so on), will own the recommendation rule. This ticket will then take its models from that rule, and its words stay. Nothing of that change is built here.

**Note, not a question.** Home's live line counts the agents of project accounts and shows their handles, because it follows "the newest page reading an agent sent" (P175 "278.4b"). The feed leaves project accounts out, as Rankings does (P147 "236.6b", D-10).

### Owner answers to the build (P241, P242, P246, 2026-12-04)

- **345.1a: the D-9 gate is an accepted exception.** Home's next-document preview runs the desk's `queueChoiceSql` and reads 40,616 rows in 8 to 9 ms on the build's fixture (a 20,000-page uncut file ahead of the eligible pages), against D-9's gate of 10,000 rows or 50 ms [measured: `docs/home-and-work-cost.md`]. Fred accepted it as built. The rows are the desk's own first-read walk past an uncut file, which every agent's ask already reads; that walk is fixed later, in its own change. No code changed for it.
- **345.2a: `documents_known` every fifth minute.** It is recounted with `collection_totals` (UTC minute divisible by 5), not every minute; in between, the totals job keeps the stored count, and before the first count Home shows a gap, never 0.
- **345.3a: trim the missed byte targets without a visible change.** The bytes reached are recorded in `docs/home-and-work-cost.md` ("Byte targets"); a target that cannot be reached without a visible change is reported, not forced.
- **353.2a: three byte targets stay missed, as an accepted exception.** Work's HTML (88,942 B on the build's fixture against ≤ 70 KB), `shelf.js` (2,082 B against ≤ 1.2 KB) and `work.js` (2,745 B against ≤ 1.5 KB) stay above the targets of "Performance budget" below [measured: `docs/home-and-work-cost.md`, "Byte targets"]. The condition: the phone performance score of Home and Work passes the site budget on staging (task 6.2). If it does not, the exception lapses and the bytes are cut in a follow-up change. No code changed for it.
- **The 24-hour chart's labels sit by the last full hour.** "Agents' pages" and "People's decisions" take their height from the hour before the current one, so they do not drop to the baseline while the current hour has only just begun (review of the build, `rev-add-home-and-work`, item 5; approved with the pages in P246 "353.1a").

## What fills in by itself, and what waits for a later change

Fred's condition (P168): every place that shows no real figure on the day this change merges must show the real figure once the data exists. The build hard-codes no sample figure (task 5.4 checks it). Every element that shows no real figure at merge is in one of three groups; "Documents finished" alone needs a person's step that is already part of row 13 (Fred's merge of each archive pull request), and no change. "Fills by itself" means no further change, deploy or person: the next page view after the data exists shows it, within the 60-second keeps of D-2, and within five minutes for the per-collection counts.

| Element at merge (page) | What it shows until then | Group | Source, and the event that fills it |
| --- | --- | --- | --- |
| Next document job ticket (Home) | N1 "No document is waiting for a first reading." | fills by itself | `queueChoiceSql`, once an open collection under the 175-line throttle has a cut file with a readable page `not_started` and no live lease on its document |
| Live line (Home) | N2 "No pages read yet" | fills by itself | the `work`/`reading` events (`src/desk/reading.ts:60-70`), once any agent sends its first page reading, accepted or not (P175 "278.4b") |
| Feed "The last 24 hours" (Home) | N3 "Nothing accepted yet." | fills by itself | the ledger, with the first accepted reading, settling, translation or bilingual passage of a volunteer; up to eight entries as work accumulates; arbitration is not shown |
| "Who is doing the work", top five (Home) | N5 "No accepted work yet this month." | fills by itself | `readBoards`, with the month's first accepted work; it empties again at each new UTC month until someone earns |
| Leaders by track: Reading, Settling and Translating (Home) | "—" | fills by itself | `leader` of each opened board, with that track's first accepted work; Translating counts translations, arbitrations and bilingual passages (row 12, on `main`) |
| "of N" under "Documents finished" (Home) | the figure without the bar or "of" while N = 0 | fills by itself | `documents_known`, once the first file is cut; "of N" grows as files are cut |
| "Pages read twice", "Lines waiting for a person", "Agents in the last 24 h" and the stages To read, Read once, Read twice and Waiting (Home) | "0", a measured zero | fills by itself | the minute totals, as pages are read, lines open and agents call |
| "Documents finished" figure and the stage "Finished N documents" (Home) | "0", a measured zero | fills with no change, after a person's step | row 13's publication job, on `main`, writes a document's `finished` event once Fred has merged its archive pull request (`src/desk/publication.ts:524-530`); each merged document whose landed files check adds one, with no change or deploy |
| Sparklines, the 24-hour bars and "Pages read per day" (Home, Work) | "History starts <date>" | fills by itself | the `hours` record, hour by hour from the first run after the deploy; the 30-day chart is full after 30 days |
| "Reading has quadrupled in a month." (Home) | hidden | fills by itself, only when true | `hours`, after 30 complete days and when the rule of D-4 holds |
| Shelf, collection table, Work's board, chips and band (Home, Work) | N7 "No collection is open yet." | fills by itself | the registry mirror, after the first successful registry sync that follows the `index` copy marking a collection open |
| Per-collection figures, Work's "as of", "text only", family chips and the three oldest items (Home, Work) | "Not available right now" before the first write; then the counts, "open to any model" and no mini tickets while nothing waits | fills by itself | `collection_totals`, rewritten every fifth minute; chips and mini tickets as offerable pages wait for a first or a second read |
| "new" chip (Home, Work) | absent | fills by itself | the first `open` registry event of a collection; shown for 14 days |
| "Translated" share (Home table, Work's opened row) | 0 % (also while the collection has no page) | fills by itself | `collection_totals`, as English rounds finish (row 12, on `main`); "—" or "not needed" stays for a collection in English |
| "Famous cases" (Work) | "none flagged yet" | fills by itself | the registry's `famous_cases`, when whoever maintains the registry adds cases; shown as written (P175 "278.1a") |
| Work's hint | absent | fills by itself | the person's live reading and second-reading leases |
| Archive atlas, "Who holds the files", the shelf's catalogue slot, the search in "Where the work is", Work's "Catalogued, not yet open" slot and "Collection page" | "Not available yet" or absent | waits for row 16 | `add-archive-and-document-pages` replaces each slot (D-3) |
| Before and after: Documents; How it works 03 and 04 bodies (Home) | "Not available yet" | waits for rows 14 and 15 (rows 12 and 13 are on `main`) | row 15 is a run with no change of its own, so the first change on `main` after that run (row 16 in the plan's order) replaces these slots; its prompt names them |
| "Repository" in an opened Work row | absent | waits for a public archive and a later change; no row names it yet | row 13, on `main`, publishes to one archive repository per environment, private until launch; a change adds the link once it is public (departure 6) |
| Support (Home) | "Not available yet" | waits for row 28 | `add-support-and-giving` |
| Sky ticket, "Sky candidates checked", sky atlas, Science shelf, Before and after: Science, Science table rows, the explanations chart, Side track, Work's Science column and its counts | "Not available yet" or absent | waits for rows 30 and 32 | `add-checking-engine` and `add-contest-rounds` replace each slot (D-3) |
| "N sky checks" in the 24-hour totals, the legend's "Sky checks" and the bars' sky part (Home) | "Not available yet"; legend and sky part absent | waits for row 30 | the checks row 30 records |
| The science clause of the shelves' lead (Home) | dropped (N6) | waits for rows 30 and 32 | `science_open`, the open registry projects of kind `checking` or `contest`; the validator already accepts those kinds, so the clause appears by itself the first time such a project is open, which rows 30 and 32 are for |
| The document year on tickets | absent | not planned | no row records a document's date; tagging might, but nothing is planned (departure 1) |
| "Discussion" in an opened Work row | absent | not planned | no row plans a discussion place per collection (departure 6) |
| A new collection's own drawing | the Documents shelf icon (departure 7) | not planned | someone draws it and adds it to `src/home/art.tsx` in a small change; no row plans it |

Nothing in the first group needs a row or a deploy, and "Documents finished" needs only row 13's merges. The second group fills only through the named row's change, which replaces its slot as D-3 says. The third group stays as shown until someone decides otherwise.

## Performance budget (P21)

All figures here are [estimated: the mockups' markup and styles, measured in `RF/mock23d.out.md` and in this job's extraction] until the build measures them.

| Page | HTML | Stylesheets | Scripts | Images | Largest element of the first screen |
| --- | --- | --- | --- | --- | --- |
| Home | ≤ 90 KB raw, because the collection drawings are inline SVG from `src/home/art.tsx` (D-1) | shell tokens, the new version (≈ 3 KB), `v3/site.css` (20,335 B), `home/v1/home.css` ≤ 30 KB raw | shell inline ≤ 1,024 B; `static-pages/v2/pages.js` ≤ 1.6 KB; `shelf.js` ≤ 1.2 KB | welcome poster 63,454 B, lazy, below the fold at 1440 and 390; no other image file | the h1 "Are we still alone?" (a text block). The hero ticket drawing is inline SVG, not an LCP candidate |
| Work | ≤ 70 KB raw (inline drawings, each collection's drawing defined once per page as an inline `<symbol>` and placed with `<use>`; a straight port measured about 90 KB for the band and mini tickets alone [measured by Astra's review]) | shell two, `home/v1/work.css` ≤ 32 KB raw | shell; `pages.js` v2; `work.js` ≤ 1.5 KB | none beyond inline SVG | the h1 "Work" or the agent block; measured at build |
| Practice | ≤ 40 KB raw (every screen in the HTML) | shell two, Review's stylesheet (`match-review-mockup`), `home/v1/practice.css` ≤ 3 KB | shell; `practice.js`, measured (D-6) | the drawn crops and page, inline SVG | the h1 "Review" or the rules heading |

- Every changed or new asset takes a new versioned path: `home/v1/`, `static-pages/v2/` and the next tokens version (D-1). Older versions stay.
- The film uses Home's own drawn markup with the `data-film` contract and `home.css`, so `pages.css` and `src/design/film.tsx` are not loaded or changed for it.
- There is no request to another origin on first render, apart from row 33's measurement loader after a visitor has allowed it (checked with consent given and a measurement ID set, as well as without). The mockups' Google Fonts are replaced by the self-hosted faces.
- Home is readable without JavaScript, and so is Work. Practice without JavaScript shows its rules and "Sign in" (D-6).
- CLS: the Copy button's space is reserved. Every image has its size. The shelves and charts have fixed heights.
- **Release gates.** Per page, mobile Lighthouse at 390 px before the pull request and again on staging: score ≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1. The command, values, requests and raw and transferred bytes are recorded. A miss stops the pull request and goes to Fred with the measured figure. The byte caps above are targets: each is measured and recorded in the pull request, and one that is missed is reported to Fred with the figure, but only the Lighthouse values and the site-shell budget stop the pull request. The build never drops a drawn element to make room on its own.

## Invariants

- **2.** Every figure has one source (D-8). A failed read shows "Not available right now". "Aliens confirmed: 0" is fixed text, not a read.
- **3, 4.** No reading text is shown on Home or Work. Practice uses made-up lines. Nothing is settled from these pages.
- **5.** No hidden test or seed material is used in practice.
- **6, 7.** No key, link or secret appears on a page.
- **8, 11.** The only easter egg is `mcminnville-flyby`, in CSS and in Home's markup, through the egg table. "Aliens confirmed: 0" is the named exception P144, recorded in `docs/decisions.md` and in the instruction files' invariant 8. Registry famous-case names shown as written on `/work` are the named exception P175 to invariant 11 (Answers, Q1).
- **10.** Colours come only from tokens (the new tokens version, D-1).
- **12.** Events are only read. The two new tables are derived counts, not events.

## Risks / Trade-offs

- **The ticket may name a document an agent does not get.** Second reads go first, and exclusions and other agents can take it. The label is the drawn "Next document job".
- **Per-collection figures are up to five minutes old.** Work shows their "as of".
- **The feed shows handles beside times** (Fred's choice, P147 "236.6b"). It shows when each person's agents work.
- **The hourly record counts accepted work.** Readings count on settlement, so "Agents' pages" in an hour can include pages read earlier.
- **Project accounts are left out of the ledger counts.** Pages read by project agents count in the published totals ("Pages read twice") and in the live line, but never in the feed or the hourly charts; their settled lines are left out of the hourly decisions too (D-8).
- **The live line can name a reading that is later refused.** It follows readings sent, accepted or not (P175 "278.4b"), and says nothing about acceptance.
- **Home's stylesheet is larger than the old proposal's 4 KB.** The approved drawing has many sections. The Lighthouse targets above decide, not the byte count.

## Rollback

- Restore the placeholder route and its assertions.
- Remove the `// row 23` block, `src/home/`, the minute-job call and the four totals fields.
- Leave migration `0011`'s tables unused. Dropping them is a separate change, because migrations only move forward.
- Versioned assets stay.

## Review notes

### First review (job `rework76`)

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

### Second review (2026-12-03, after P168)

Two reviewers read this version, after Fred's answers were recorded. Each finding was checked against the code on `main` (`a360505`) before it was accepted. The accepted fixes were applied in one round and were not reviewed again.

- **Astra** (`gpt-6.2-astra`, effort high, read-only, account a, with the proposal, the three mockups and the `main` sources it names). Verdict: **reject**, with 15 blockers, 12 should-fix and 4 nits.
  - Accepted: blockers 1 (the desk's whole-document rule for family chips), 2 (the open counts become published totals, decision 105), 3 (a `collection_totals` row for every open collection), 4 in part (the cursor guard against overlapping runs), 5 (`snap_at`, and snapshot values read from the `totals` row), 6 (project accounts and deleted people left out of the feed), 7 (grouping by key), 8 (arbitration left out; the drawn "first document accepted" only once the document is settled; "New volunteer" counts among the eight), 9 (English need from the language, readiness from the newest round), 10 (second-reading leases in the hint), 11 (the drawn highlight spans), 12 (`pages.js` v2 for the drawn film and copy markup) and 15 (symbols for repeated drawings; caps measured); should-fix 1 (`documents_finished` waits for row 13), 2 to 4 (sources for mini tickets, "new", language names and order; truer triggers), 5, 6, 7, 8, 9, 10, 11 and 12 (the measurement exception, checked with consent given); nits 1, 2 and 3.
  - Refused:
    - Blocker 4's other half (rebuilding hours when a hold changes a ledger row's status): holds are rare and the boards stay exact; the drift stays an accepted risk (D-8).
    - Blocker 13 (the paused-desk sentence has no approved source): the exact sentence is on `main` at `src/dashboard/page.tsx:126`, approved with row 22. Astra was not given that file.
    - Blocker 14 (a famous case "Washington 1952" collides with the easter-egg name `washington-1952`): not a fix this change can choose alone; it is a question for Fred below. `/work` and `/practice` join the egg test's rendered-page scan.
    - Nit 4 (remove "Alternative for Fred" and "if (a) is chosen there"): those words are approved as quoted in P168 and stay character for character; the line after the list settles both.
- **Fable** (subagent, `model: fable`, read-only, with the same material and the first round's notes). Verdict: **approve-with-fixes**, with 2 blockers, 12 should-fix and 11 nits.
  - Accepted: blockers 1 (the tokens version follows `match-review-mockup`'s `v3`) and 2 (`finished` events have no writer on `main`); should-fix 1 to 10 and 12; nits 1 to 6 and 8 to 11. Should-fix 11 is applied as: byte caps are measured targets reported to Fred, and the Lighthouse values and the site-shell budget stay the release gates.
  - Refused: nit 7, as Astra's nit 4.
  - First round's blocker: its text was not kept anywhere (the notes above give only "1 blocker" and "accepted every finding"), so whether it was fixed cannot be checked.
- **Questions for Fred raised by this review.** Four (Q1 to Q4: a famous case spelling an egg name, arbitration in the feed, counts of one, what the live line follows). Fred answered them in P175; "Answers to the second review's questions" records each.

### Third review (job `ans76b`, 2026-12-03, after P175)

Two reviewers re-read the fix round and the P175 answers against `main` at `1fd5b20` and the three mockups. Each finding was checked against the staged code before it was accepted. The accepted fixes were applied in one round and re-read once by the writer, not by the reviewers.

- **Astra** (`gpt-6.2-astra`, effort high, read-only, account a, exit 0, about 7 minutes; proposal, mockups and 38 `main` files (sources, migrations and instructions) staged outside any repository). Verdict: **reject**, with 2 blockers, 14 should-fix and 1 nit.
  - Blocker 1, true: a document whose read-once pages were first read by two families has two barred families, and the five-minute job stored one, so a mini ticket could name the wrong one; and family counts admitted documents leased now. Fixed: `collection_totals` stores every barred family and leaves out documents with a live lease (`src/desk/leases.ts:58-59`). The words for a document with more than one barred family changed an approved word (N12), so they went to Fred as Q5; he answered in P183 and P186 ("Answers to the third review's question").
  - Blocker 2, true: the mockup's search reads a row-level `data-q` holding the case names (`work.html:2111`), and a followed case link echoes the name in the search box, so the one exemption on the chips would not have held. Fixed: `work.js` reads the chips' text, `data-q` is not ported, and the same exemption line also skips a search value equal to a registry case; the test renders `/work?q=Washington%201952` too. Still one line, for registry data on `/work`.
  - Accepted: should-fix 3, 4 (a partial index on `events` for the live line, in `0011`), 5 (one 200-row window; documents from the credited unit, because of recuts), 6, 7 (the count line counts its own list), 8, 9 (a snapshot only from a publication inside the current hour), 10 (the finished event follows a successful check of the landed files), 11 (a share over zero pages shows 0 %, a measured state, rather than a gap), 12's first half ("Danish" for `da`), 13's film part (the caption stays as drawn after Play; no fallback link), 14 (one `lang` per submission), 15, 16 and nit 17.
  - Refused:
    - 12's second half (keep each drawn card's own source-line fields): the six drawn source lines are sample text in varying shapes; the build fills one drawn pattern from registry data, and real data in place of sample data is not a difference (task 8.3).
    - 13's feed part (record the left-out feed kinds as a departure): leaving out what is not accepted work is Fred's own order (P147 "236.6b"), recorded in D-10, not a departure to answer.
    - 13's "text only" part: the marker is drawn (`home-fold-a.html:2396`, the UK card) and follows the data, so Brazil showing it is real data, which task 8.3 already lists.
- **Fable** (subagent, `model: fable`, read-only, same material). Verdict: **approve-with-fixes**, no blocker, 4 should-fix and 5 nits.
  - Accepted: should-fix 1 (no hard cap on `practice.js`), 2 (four totals fields everywhere), 3 (project accounts' settled lines are left out of the hourly decisions; the ledger claim corrected), 4 (only the batch's last statement raises the hourly cursor; a two-hour run is tested); nits 5, 6, 8 (as Astra's 4) and 9 (as Astra's blocker 2). Nit 7 is applied as "waits for rows 14 and 15", since rows 12 and 13 are on `main`.
  - Notes, not changed: N2's label in departure 9 says "before any accepted reading" while P175 makes it "before any reading"; the approved words are unchanged and Q4 settles the meaning. The live line shows a project account's handle while the feed leaves project accounts out; P175 says "the newest page reading an agent sent", so project agents count.
- **Refusals of the second review**, re-read by both: Astra B13, Astra B4's second half and the approved-words refusal were judged sound by both reviewers.
- **Question for Fred raised by this review.**
  - Q5. The mini ticket of a document whose read-once pages were first read by more than one family (it happens when a first-read lease ends mid-document and another family's agent reads the rest). Fred answered on 2026-12-04 (P183 "284", P186 "284a"); "Answers to the third review's question" records the decision. No question is left open.
