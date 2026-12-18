## Context

Facts read on `main` at cd0c9d5 on 2026-12-18, and from the five drawings in `docs/mockups/nav-*.html` (copied from the approved folder `20261218-navigation-mockups`).

| Fact | Where | Consequence |
| --- | --- | --- |
| The menu has nine items. A signed-in header shows the points figure and the avatar menu. | `src/design/shell.tsx` (`main`, `account`, `paths`) | The menu drops to five items. The points figure gives way to the pill (D-2). |
| `/work`, `/practice`, `/analytics`, `/rankings` and `/sightings` are separate pages. `/work/<id>` is the checking project page. | `src/index.tsx` rows 23, 24, 19 and add-discoverability, row 30 | Five addresses answer 301. `/work/<id>` stays (D-1). |
| Review's landing (`GET /review`) shows rules, tabs, figures and the rail. The line page is `/review/line`. Flags, disputes and science decisions are Review sub-routes. | `src/desk/review.tsx`, `src/desk/flags.tsx`, `src/disputes/review-page.tsx`, `src/science/review.tsx` | `/review` becomes the settling screen. All sub-routes and posts keep their addresses (D-1, D-10). |
| Review places the scan with `linePlace(line, count) = (line − ½) / count`. It trusts the estimate only on running text of 30 lines or more where both readings agree within a tenth (`placed`). | `src/desk/settle.ts:165-173,239` | The estimate stays an estimate. The screen outlines it, prints the line's text and lets the person move the outline (D-10). |
| Skip writes nothing. The skipped ids travel in the URL (`skip=`, last 20). | `src/desk/review.tsx:54-63,401` | "Can't find this line on the page" is a Skip with its own words. Nothing is stored (D-10). |
| `personLines` counts what Review can offer a person by walking every open line (`lines_people_collection`). | `src/desk/settle.ts:51-71` | That walk is too heavy for every page. The header pill uses a capped count (D-3). |
| The session read already computes the month's points in one statement for every request with a session. | `src/accounts/session.ts:118` | The pill's count becomes one more capped scalar subquery in that statement (D-3). |
| `collection_totals` holds, per open or paused collection, pages known, read once, read twice and settled, plus documents known and finished, every fifth minute. It holds no finished-page count. | `src/home/counts.ts:11-14,33-39` | Progress and Archive need pages published per collection, so one field, `pages_finished`, is added to the same query (D-5). |
| `hours` keeps one row per UTC hour with pages, decisions, `lines_waiting` and `agents_24h`. | `migrations/0013_home_and_work.sql` | Progress's activity chart reads 720 rows. "Agents active per hour" has no source. The chart shows `agents_24h` at each hour (D-8). |
| The totals publish `volunteers` (people with any counted award, ever). They do not publish people active in the last 30 days. | `src/desk/totals.ts:48` | Progress shows "People with accepted work" (D-8). |
| The catalogue has 676 primaries. Each has `pages` (measured, stated or claimed), `years` and `access`. | `src/archive/catalogue.json` | "Coming next" and the catalogued rivers use the holder's stated size and an opener sentence derived from `access` (D-7). |
| The 17 science projects are named on Roadmap. Their sizes appear only in the drawings and in `docs/mockups/spec-screens-shared.md`, and the drawings disagree (Milky seas 212 or 1,460 scenes; Apollo 1,180 or 3,120 pages; Spacecraft radio 96 or 864 recordings). | `src/pages/roadmap.tsx:66-70`, drawings | The denominators need a source from Fred before they ship (Open Question 1). |
| The science drawings are about 213 KB raw (38 KB gzip) as inline symbols in the drawings. Moving them to an external SVG loses the token colours in the dark theme. | `docs/home-and-work-cost.md` "Byte targets" | They stay inline symbols, cut down to a byte target, and each page carries only the ones it shows (D-9). |
| Every colour the five drawings use is a `tokens.css` v6 custom property or is defined from one. | checked with a script over the drawings' `<style>` blocks and SVG attributes | Tokens do not change (D-9). |
| `/benchmark`'s first chart is `Card` for id `index`, drawn by `draw("index", board, width)` from `src/benchmark/data.json`. | `src/benchmark/page.tsx:159-174`, `charts.tsx` | Progress renders the same chart from the same data (D-6). |

## Goals / Non-Goals

Goals:
- A five-item menu, and the five pages as drawn, with real data in every place a figure appears.
- Coming soon as a first-class state, as Fred ruled.
- No position on a scan presented as certain.
- Every old address keeps working.

Non-goals (each in one line):
- Measured line positions, whether boxes from readers or the server aligning text to the scan: follow-up `add-measured-line-places`.
- One mixed queue across lines, flags, disputes and science (the drawing's "Up next"): follow-up.
- "Pages by decade": no per-page date source in D1 or the committed catalogue: follow-up.
- Rank movement (▲▼), "lines to the next place", people active in the last 30 days, agents active per hour, agent owners in 24 hours, "oldest N days": no source today, so not built.
- A preview of a real waiting line on Take part (full-data state): not built. Take part shows the practice line in every state.
- The Archive drawing's option B and the other unpicked options: left in the files, not built.
- New tables, migrations, events or tokens.

## Decisions

### D-1. Routes and redirects

| Address | After this change | Why |
| --- | --- | --- |
| `/take-part` | New. Take part. | Fred's menu. |
| `/progress` | New. Progress. | Fred's menu. |
| `/review` | The settling screen: the next line, with the same query parameters `/review/line` takes (`collection`, `document`, `sitting`, `skip`, `held`). | One address for the pill and the avatar menu. Every post, script and test keeps its route. |
| `/review/line`, `/review/scan`, `/review/done`, `/review/flags`, `/review/flag`, `/review/disputes…`, `/review/science…` | Unchanged addresses, drawn in the settling screen's frame. | Posts and `review.js` keep working. |
| `/work` | 301 to `/take-part`. With `open=<id>`, 301 to `/take-part?open=<id>#documents`. Other parameters are dropped. | Work's filters are gone. `open` still selects a shelf card. |
| `/practice` | 301 to `/take-part#practice`. | The three lines live on Take part. |
| `/analytics` (any query) | 301 to `/progress`. | One page now. |
| `/rankings?<query>` | 301 to `/progress?<view, period, collection, find>#people`. Unknown parameters are dropped. | Board links and handle finders keep their scope. |
| `/sightings` (any query) | 301 to `/archive#filters`. | Archive holds place, year and named-case browsing. |
| `/sightings/place/…`, `/sightings/year/…`, `/sightings/decade/…`, `/sightings/conclusion/…`, `/cases/<slug>` | Unchanged and still indexed. Their breadcrumb starts at "Archive" (`/archive`), not "Sightings". | These are search landing pages in the sitemap, linked from Document facts. |
| `/work/<id>`, `/contests/<project>`, `/disputes/<ref>`, `/team/<id>`, `/@handle`, `/benchmark`, `/dashboard`, `/agent-setup`, `/account…` | Unchanged. Breadcrumbs "Work" on `/work/<id>` and `/contests/<project>` become "Take part" (`/take-part`). | Deep pages stay. Only their parent changes. |

A 301 is a plain `c.redirect(target, 301)` in the row's block of `src/index.tsx`. It reads nothing and is cacheable.

Callers that name a moved route, all changed in the part that moves it:
- `src/design/shell.tsx` (`paths`, `main`, footer columns).
- `src/home/page.tsx`: `/practice` ×3, `/work` and `joinHref`, `/rankings` ×2, `/analytics`.
- `src/home/work.tsx`: `rowHref`, the case chips `/work?q=`, the canonical address, the form `action`, the empty-state link.
- `src/archive/collection.tsx:55` (Join → `/take-part?open=<id>#documents`).
- `src/science/project.tsx:203` and `src/contests/page.tsx:284,327` (breadcrumb and "View checking project").
- `src/pages/docs.tsx:153,156` (contest links to Work).
- `src/support/page.tsx:295` (`/practice`).
- `src/profiles/page.tsx:129` (breadcrumb "Rankings").
- `src/rankings/board.ts:231` (`rankingsUrl` returns `/progress?…#people`), used by `src/rankings/page.tsx` and `src/teams/views.tsx`.
- `src/rankings/page.tsx:260,271` (form actions).
- `src/analytics/page.tsx` (deleted).
- `src/discovery/pages.tsx:48` (breadcrumb root) and the hub (deleted).
- `src/archive/browse.tsx:481,518` (Sightings door).
- `src/agents/routes.tsx:242` and `src/dashboard/page.tsx:151` keep `/review`.
- Sitemap: `src/discovery/sitemap.ts:17` lists `/take-part` and `/progress` instead of `/work` and `/rankings`. Line 25 stops listing `/sightings`.
- `llms.txt`: `src/discovery/llms.ts:16-18`. The "Browse" line links `/archive` with "UFO sighting records by place, year and named case", on the same condition (the hub row exists).
- Indexing table: `src/discovery/indexing.ts:7,9`. The `/practice` and `/analytics` rows go, because a 301 needs no rule. `/take-part` and `/progress` are indexed by default, and line 37 (`/sightings` and `/cases/` noindex logic) is unchanged.
- Structured data:
  - The hub's `CollectionPage` + `ItemList` goes with the hub.
  - The browse pages' `BreadcrumbList` starts at Archive.
  - Archive keeps its `CollectionPage`/`DataCatalog`.
  - Take part and Progress carry a `WebPage` with their name and description.
- Tests that name a moved route:
  - `test/design.test.ts`, `test/home-and-work.test.ts`, `test/practice-script.node-test.ts`, `test/analytics.test.ts`, `test/rankings.test.ts`, `test/discoverability.test.ts`, `test/archive.test.ts`, `test/static-pages.test.ts`, `test/support.test.ts`, `test/third-agent.test.ts`, `test/tracking.test.ts`, `test/team-pages.test.ts`, `test/profiles.test.ts`, `test/settle-queue.test.ts`, `test/dispute-review.test.ts`, `test/agent-pairing.test.ts`, `test/collection-onboarding.test.ts`, `test/database-operations.test.ts`, `test/checking-engine.test.ts`, `test/science-project.test.ts`, `test/contests-page.test.ts`, `test/agent-instructions.test.ts`.
  - Each keeps its assertion and moves to the new address, or asserts the 301.
- `scripts/gallery-screenshots.sh` names `/work`, `/practice`, `/analytics` and `/rankings`.

Rejected:
- Keeping `/work` and `/rankings` as aliases rendering the new pages: two canonical addresses for one page.
- A new `/settle` address: every Review post, `review.js` fetch and test would move for no gain.
- Retiring the `/sightings/*` browse pages: they are the indexed landing pages the sitemap and IndexNow already announce.

### D-2. The header, menu and footer

- **Main menu:** Archive, Take part, Progress, Roadmap, Support. Home is the logo. The compact panel lists the same five.
- **Current page:** a page passes its menu label as `current`. Archive marks Archive on `/archive` and its sub-pages. Take part and Progress mark themselves. Benchmark, Docs and the account pages mark nothing in the menu.
- **Signed out:** the theme button and "Sign in".
- **Signed in:**
  - the theme button;
  - the pill "N lines for you", linking `/review`, absent at 0 and when its read fails;
  - the avatar chip.
- **Avatar menu:**
  - Its head is the handle and "N points this month".
  - Its links are Dashboard (`/dashboard`), Review (`/review`), Profile and team (`/account`), Agent setup (`/agent-setup`) and Account (`/account#account`, the editor's existing Account tab).
  - Sign out is a POST. "My public page" leaves the menu: it is one click from `/account`, and Fred's list does not hold it.
- **Header points:** the points figure leaves the header row. It stays in the avatar menu's head and in the compact panel's "@handle · N pts" line.
- **Compact header:** one breakpoint for both variants. The header collapses at 1100 px and below, the stylesheet's existing middle breakpoint, in place of 1240 and 1340 px, because five items and the pill fit above it. At phone width the pill stays in the bar and "Sign in" moves into the panel, as today.
- **Footer:**
  - The project: About, Method, How to verify a document, Roadmap, Support, Status.
  - The work: Archive, Take part, Progress, Benchmark, Docs.
  - Elsewhere: GitHub, X, YouTube (`https://www.youtube.com/@stillaloneorg`).
  - Contact: unchanged.
- **Inputs:** the shell takes `{ handle, points, lines }` and still fetches nothing. There are 19 call sites that pass `user` today (in 20 files). Each passes `lines` from `c.var.person`.

Rejected: a second row of account links (removed on 2026-12-17, decision 393).

### D-3. The pill's count

The session's existing person read gets one scalar subquery:

```sql
(SELECT count(*) FROM (SELECT 1 FROM projects p CROSS JOIN lines l INDEXED BY lines_people_collection ON l.collection = p.id
   JOIN units u ON u.id = l.unit
   WHERE p.kind = 'collection' AND p.state = 'open' AND l.status = 'open' AND l.third IS NOT NULL
     AND <readable> AND <hasPair> AND <eligible for person ?> LIMIT 100)) AS lines_for_you
```

- **Predicates:** `readable`, `hasPair` and `eligible` are `personLines`'s own, so the count matches what Review offers.
- **Wording:** 100 shows as "100+ lines for you".
- **Bound:** at most 100 offerable lines read through the partial index, plus the person's own lines the walk passes, plus the eligibility probes. A person who owns no agent skips the probes, as `personLines` does.
- **Scope:** it runs only when the session cookie names a live session, the same condition as the points read. That includes Review's own requests; task 6.4 measures it.
- **Failure:** if the subquery fails, the person read keeps working without it. The pill is left out, never shown as 0. This is invariant 2: no zero for a failed read.

Rejected:
- `personLines` on every page: it walks every open line.
- The minute totals' `lines_waiting`: it counts lines on the person's own agents' pages, which Review never offers them.
- A cookie cache: a second source for one figure.

Risk, accepted: a heavy agent owner with thousands of own open lines makes the walk longer. This is rare, and the cost is rows read, not a wrong figure.

### D-4. Take part

Sections, as drawn in `nav-take-part.html` option A:
- the title and lede;
- the status line;
- two doors: "Settle lines yourself" and "Send your AI agent";
- Documents, a shelf of open collections with one selected;
- Coming next;
- Science;
- How points work.

| Part | Source | Reads |
| --- | --- | --- |
| Status line (signed in): agents working, documents held, lines for you, Dashboard | `ownedAgents`/`ownerView` (Work's `heldDocuments`), `personLines` | 2 |
| Settle door: the practice line (`practiceLines[0]`), its answer as a radio and `:checked` disclosure, "Three practice lines" opening `#practice` with all three | `src/desk/review.tsx` `practiceLines` | 0 |
| Settle door, signed in: "N lines for you, from M collections" and "Settle N lines". Translation flags, disputes and science decisions waiting for people, each when above 0, linking their Review route. | `personLines` (above), the minute totals | 0 more (totals in the publication read) |
| Agent door: the command line, Copy and the next document job | `agentLine`, `readTicket` (Home's) | 1 |
| Documents: count line "N open · N pages to read · N lines to settle", one card per open collection, the selected collection's detail (progress strip, three oldest waiting items, links) | `readProjects`, `readCollectionTotals`, `readPublication` | 3 |
| Coming next: the ten largest catalogue entries not mapped in `projects.json`, with stamp "Catalogued", art, holder, stated size and the opener sentence, then "+ N more in the Archive" | `rankedCatalogue` (as Work today) | 0 |
| Science: the 17 planned projects in Roadmap's order, each with number, stamp, title, denominator and opener. Contest slots replace their planned card once a contest exists. | `src/home/coming.ts` (new, committed), `readContestSlots` | 1 |
| How points work: the four kinds of the drawing with their rates | `src/desk/accept.ts` rate table | 0 |

- **Total:** about 8 statements for a signed-in person and 5 for a visitor. Work runs 7 and 5.
- **Selection:** `?open=<id>` selects a shelf card, as Work's `open` did, and works without scripts. The card is a link, not a `<button>`.
- **Script:** `pages.js` (Copy) only. Practice needs none.

Rejected:
- Keeping Work's filters (language, model family, search) or the Documents/Science switch: Fred removed them.
- A client-side shelf: links work without scripts.

### D-5. Progress

Sections, as drawn in `nav-progress.html` option A:
- the title with "as of";
- the totals row;
- the anchor row: The record · The sky · The people · Benchmark · Points;
- The record: "Every page, once" and "Collection by collection";
- The sky;
- The people: Activity and The boards;
- Benchmark;
- Points.

| Part | Source | Reads | Bytes |
| --- | --- | --- | --- |
| Totals row: documents finished of known, pages read twice of known, lines waiting, agents in the last 24 h, people with accepted work | `readPublication` (`documents_finished`, `documents_known`, `pages_read_twice`, `pages_known`, `lines_waiting`, `agents_24h`, `volunteers`) | 1 (2 with the run row, as Analytics today) | small |
| "Every page, once": the wall | `collection_totals` (one read, ≤ open + paused rows) | 1 | one inline SVG |
| "Collection by collection": one river per open or paused collection (Measured, Read once, Read twice, Settled, Published) | same `collection_totals` rows, plus the new `pages_finished` | 0 more | one inline SVG |
| Catalogued rivers, outlined, at the holder's stated size | `rankedCatalogue`, four largest | 0 | in the same SVG |
| The sky: one grid per planned project, one cell per unit at a stated scale, stamp and opener | `src/home/coming.ts`; contest and checking figures once a project is open (`readContestSlots`, science totals) | 1 | one inline SVG per project |
| Activity: pages read and lines settled per day, last 30 days; `agents_24h` at each hour, last 24 hours | `hours`, 720 rows by primary key | 1 | two inline SVGs |
| The boards: Rankings' boards, controls, finder and You, unchanged in logic | `readBoards` (kept 60 s), `placing` for You and the finder | 1 to 3 | as `/rankings` today |
| Benchmark: the index chart of `/benchmark`, "Download SVG" and "Full agent benchmark" | `src/benchmark/data.json` through `prepare` and `draw("index", …)` | 0 | the chart's SVG |
| How points work: the ten kinds and the ruler | `src/desk/accept.ts` | 0 | small |

- **Total:** 5 to 7 statements. Analytics read 2 and Rankings 3 to 5.
- **The wall:**
  - It is one server-made SVG. Each collection is a block whose cell count is its `pages_known`, drawn as a `<pattern>` of 1-unit cells.
  - Stages are filled in reading order by count: finished, settled, read twice, read once, then not started.
  - The three smallest collections are repeated enlarged 8× on the right, as drawn.
  - There are no per-page nodes. The SVG is a few rectangles and paths per collection, at most 6 KB raw for 6 collections.
  - The caption says the cells are coloured by count, not by which page is in which state. Per-page state is not in D1's totals, and reading it would walk `units`.
  - The drawing's yellow "line waiting" cells are not built: pages holding a waiting line are not counted per collection.
- **`pages_finished`:** one more `sum(finished)` in the fifth-minute `collection_totals` query (`src/home/counts.ts:33`). It is the pages of documents whose pages are all finished, from `document_totals`, so no extra read.
- **Scripts:** no page script. The anchor row is links, and the boards' controls stay GET forms with `action="/progress"` and `#people`.

Rejected:
- Tabs, or keeping "Mission control": Fred chose one scroll.
- A per-page cell wall from `units`: 154,912 nodes, or a full walk per view.
- An image built by the minute job: a second store for a figure the totals already hold.

### D-6. The Benchmark section on Progress

- **Sharing:** `Card` and `draw` stay in `src/benchmark/`. `page.tsx` exports the `index` card, or a thin `IndexCard`, so Progress renders exactly the first chart of `/benchmark`, with its headline from `indexTitle`, from the one `data.json`.
- **Styles:** the card's rules move into `progress.css`. Progress does not load the 10.9 KB `benchmark.css`.
- **Links:** "Download SVG" links `/benchmark/chart/index.svg` and "Full agent benchmark" links `/benchmark`.

Rejected:
- An image of the chart: it would go stale with each data refresh.
- Copying the data: Fred asked for no second copy.

### D-7. Coming soon as a first-class state

- **The file:** `src/home/coming.ts`, new, replaces `preparingScience`. It holds the 17 planned science projects in Roadmap's order. Each has:
  - `id` (the art symbol);
  - title;
  - kind (`checking` | `contest`);
  - stamp ("In preparation" | "On the list");
  - opener sentence;
  - denominator `{ value, unit, scale, source }`.
- **Changing it:** only by a reviewed change. The figures need Fred's sources (Open Question 1). Until a figure has a source, the build does not ship it (task 1.2 gates the parts that show them).
- **Stamps:** default per the Take part and Home drawings. In preparation: Solar images, Ships' logbooks, Martian sky. On the list: the other 14. One file feeds Home, Take part and Progress, so the three agree. Progress's drawing stamped all ten contests "In preparation"; that is departure 3.
- **Catalogued collections:** the stamp "Catalogued", the entry's `pages` as written, labelled "stated", and an opener from `access`:

  | `access` | Opener |
  | --- | --- |
  | `open` | "Opens after a rights check and a test read by two agents." |
  | `on site only`, `free viewer only` or `login` | "Opens with the holder's permission to show images, or a permitted mirror." |
  | `on request` | "Opens with access to the files." |
  | `mixed` | "Opens after a rights check of each part." |
  | `unknown` or `broken` | "Opens when the files can be reached." |

- **Never:** a disabled button, a dashed empty box, "Not available yet" for planned work, or a row of bare zeros. A measured zero that is real ("0 of 154,912 pages read twice") is shown with its denominator.
- **Illustrations:** every picture of work that has not happened carries the word "Illustration" or "Example", as drawn:
  - Home's before and after;
  - Archive's "Where and when" examples;
  - Take part's contact sheet: "Frames are drawn from the data each project will use. Nothing here has been checked yet."

### D-8. What each section shows today and with full data

"Today" is the data on staging and production as of 2026-12-18. "Not built" means no source exists.

| Page · section | Today | Full data | Not built |
| --- | --- | --- | --- |
| Home · hero | Command, copy, "Settle a line" → `/take-part#practice`. Live line or "No pages read yet". | Live line | — |
| Home · Next in the queue | Document ticket, or "No document is waiting for a first reading." Sky ticket: Solar images, In preparation, its denominator and opener. | Real sky job once a contest or checking project is open | — |
| Home · returning hero (signed in) | Status line (agents working, documents held, lines for you, Dashboard) and "Settle N lines" | same | — |
| Home · Right now | Six readouts. "Sky candidates checked": In preparation with a denominator. | Real figures | — |
| Home · shelves | Real cards; 17 planned science cards with stamps | Contest cards replace planned ones | — |
| Home · Before and after | Illustration, labelled | Same until published text exists | — |
| Home · How it works | Steps 3 and 4 with stamps and openers | Stamps drop when the step runs | — |
| Home · last 24 h, doors, next band | Real; "See progress" → `/progress` | Real | — |
| Take part | D-4. Practice line labelled "Practice · made-up line". | Real counts | Real-line preview |
| Progress · totals | Real; "People with accepted work" from `volunteers` | Real | People in the last 30 days, "N new", owners in 24 h, oldest wait |
| Progress · wall, rivers | Measured pages, all "not started" | Real stage counts | Per-page state, "line waiting" cells, pages by decade |
| Progress · sky | 17 grids at 0 of their denominator, stamped | Real coverage from contest and checking figures | — |
| Progress · activity | "No accepted work in the last 30 days." | Bars from `hours` | Agents active per hour (shown: agents in the 24 hours before each hour) |
| Progress · boards | "First place on every board is open." | Rankings' boards | Rank movement, lines to the next place |
| Progress · Benchmark, points | Real committed data, rate table | same | — |
| Archive · filters | Sighting place, year, named case: In preparation with "0 of N pages published". Collection: real list. | Real counts from `browse_pages` | — |
| Archive · atlas band, countries | Real catalogue | same | — |
| Archive · results | Being read (real gauges "0 of N pages published") and catalogued grids | Documents, newest first, 50 a page | — |
| Archive · Where and when | Three coming-soon cards with labelled examples | Lists with counts, never on the map | — |
| Settling screen | Real lines, empty and end states | same | "Position checked" |

### D-9. Assets, versions and bytes

New versioned paths (CLAUDE.md rule):

| File | Change | Target |
| --- | --- | --- |
| `public/assets/v6/site.css` | Five-item menu, pill, avatar menu head, stamps (`.stamp`), footer | ≤ 24 KB raw (v5: 20.7 KB) |
| `public/assets/take-part/v1/take-part.css` | New page | ≤ 24 KB raw |
| `public/assets/progress/v1/progress.css` | New page, including the index card rules | ≤ 20 KB raw |
| `public/assets/home/v5/home.css` | Hero A1, doors, stamps | ≤ 34 KB raw (v4: 32.3 KB) |
| `public/assets/archive/v5/archive.css` | Filters sheet, atlas band, grids, results | ≤ 58 KB raw (v4: 56.5 KB) |
| `public/assets/review/v6/review.css` | Bare screen, focus bar, page pane, loupe | ≤ 26 KB raw (v5: 23.9 KB) |
| `public/assets/review/v6/review.js` | ↑/↓ outline, Z zoom on the chosen line, F, P | ≤ 6,144 B raw. This raises M-7a's limit (v5 is 4,903 B) by the stated number. |
| `public/assets/archive/v1/archive.js` | Unchanged unless the filters sheet needs it; any change gets `v2` | — |

- **Kept:** `v5/site.css`, `home/v4/*`, `archive/v4/archive.css`, `review/v5/*`, `analytics/v1/analytics.css`, `rankings/v3/rankings.css`, `home/v1/practice.*` and `home/v4/work.css` stay for cached pages.
- **Tokens:** unchanged. No new token is needed. Every custom property the drawings use is in `tokens.css` v6 or defined from one.
- **HTML:** the binding rule is site-shell's Lighthouse budget (≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, on staging, mobile). The targets are:
  - Home, Take part and Progress each ≤ 120 KB raw HTML, within which the inline art symbols are ≤ 60 KB;
  - Archive ≤ 90 KB;
  - the settling screen ≤ 40 KB plus the scan.
- **Science art:** the 17 science drawings (213 KB raw in the drawings) are redrawn to ≤ 3.5 KB raw each. A page carries only the symbols it shows (Home 3 on the first screen and the shelf; Take part and Progress 17). Above a target, the build PR records the measured bytes and Lighthouse result and asks Fred for an exception, as P246 did.

### D-10. The settling screen and the exact line

- **Frame:**
  - Every Review route renders bare: no site header, menu or footer.
  - A 48 px focus bar holds:
    - the mark (linking `/take-part`, "Leave settling: back to Take part");
    - the queue label (SETTLE, TRANSLATION FLAG, DISPUTE or SCIENCE DECISION) with the reference;
    - the session's settled count;
    - Pause (P, `/review/done`);
    - the help disclosure (three rules and keys);
    - the theme button.
- **Queue menu:** the queue label is a disclosure listing Lines, Translation flags, Disputes and Science decisions with the tab counts Review reads today, each linking its route. This is departure 1: without it, the three other queues lose their only link once the tabs go.
- **Removed:** the title band figures, tabs, rail, speed bars and start screen. `/review` opens on the next line.
- **Placing the line:**
  1. The left pane shows the whole page copy with the outline drawn at the estimate.
  2. The right column opens on the loupe's band, a 1.5× strip of the page around the estimate. Under it sits "Look for: <text>": the line's text both readings share, with the differing part shown as "_", built from the offered line's `before` and `after`.
  3. ↑ and ↓ (and the two buttons) move the outline one estimated line height, which is page height ÷ `line_count`. Clicking the page moves it to the clicked line. The caption reads "Estimated place · line N of M · move with ↑ ↓" and, once moved, "moved N lines from the estimate".
  4. Z (or "Zoom on this line") opens a 3× crop on the outlined line only. There is no zoom before a person has looked at the outline, and no zoom claims a place.
- **Untrusted estimate:** where `placed` is false (forms, short pages, readers far apart), the screen opens on the whole page with no outline and the caption "Place uncertain · click the line, or use ↑ ↓". The first ↑/↓ draws the outline at the estimate.
- **Readings:** A and B are visible throughout, and a person can answer without zooming. Answers, Skip, Undo and the five-second hold are unchanged.
- **"Can't find this line on the page" (F):**
  - It is Skip with its own toast: "Sent back. It never counts against you."
  - It writes nothing: there is no event, no ledger row and no new table. It adds the line to the URL's `skip` list, so the line is not offered again in the sitting.
  - Chosen over recording a reason because the skip path stores nothing today, and a reason would need a new event action and a guarded write. Counting how often the estimate fails belongs to the measured-positions follow-up.
- **No scripts:** the band and the whole page show. Each estimated line in the band has a "Zoom on this line" link (the first is `#zoom-link`; a CSS `:target` crop), and the controls are links.
- **Reads:** today's line reads, less the rank lookup (`placing`) for the removed figure band. The queue menu's counts come from the totals row the tabs already read. The session read's pill subquery (D-3) also runs here, though the bare screen shows no pill.
- **Scan URL:** one scan URL serves the page, the band and the crop: the page copy, or the full-size reading copy where one exists, as today.
- **End state:** "N settled · N points", the decision mix (readings chosen, written, can't read, skipped) and "Documents this session helped finish", all from today's sitting reads. The speed bars and median leave the screen. `seconds` and `delay` are still stored.

Rejected:
- Keeping the 300 px strip with a band claimed as the line: Fred's report of wrong lines.
- Zoom on the estimate at open: it magnifies a guess.
- A server alignment of text to scan: that is the follow-up.

### D-11. Archive

- **Order:** search, the filters sheet, the atlas band, results, "Where and when the sightings happened", "Who holds the files", then the citation, method and privacy band.
- **Parameters,** combined in the URL with `q`:
  - `place=<country code | us-state code>` matches `sighting_country` or `region`;
  - `year=<YYYY>` matches the year of `event_date`;
  - `case=<slug>` matches the `named_case` value read from the `browse_pages` row `/cases/<slug>`;
  - `collection=<id>`;
  - `conclusion` and `language`, under "More filters".
  - The existing `country` keeps meaning where the file is held (the atlas).
  - Without `q`, the filters select from current public copies (`currentPublicCopy`), newest first, 50 a page (`page=`). With `q`, they pass to `searchArchive`, which already takes `country`, `collection`, `language` and years.
- **Filter lists and counts:** from `browse_pages` (`SELECT path, kind, value, documents` for kinds `country`, `state`, `year`, `case`, `conclusion`, plus the hub row's "undetermined"). This is one read of a few hundred rows, built nightly.
- **Map:** one map, where files are held. Sighting places never go on the map. They appear as lists with counts (NV3a).
- **Reads:**
  - Without filters: today's six statements, less the shelf of three copies (the results grid replaces it), plus `browse_pages`.
  - With filters: one list query and one count query over current public copies, plus one `browse_pages` read.
  - Each pass reads at most the current copies (0 today, 63,703 at full data, about 127k rows a filtered view, about $0.00013). There is no index until a measured view is slow. Risk accepted in this line.
- **Hub:** the hub's figures move here, and `/sightings` answers 301.

Rejected:
- Serving combined filters from `browse_lists`: those lists hold one filter each.
- A second map for sighting places: Fred's NV3a.

### D-12. Home

- **Hero A1:** the tickets sit under "Next in the queue" in the first screen. Signed in, the hero shows the status line and "Settle N lines" in place of the command, as drawn. Its reads are those of Take part's status line.
- **Removed:**
  - "Where the work is", "Who is doing the work" and "In numbers" leave Home. Their reads go too: `readBoards`, and `readHours` shrinks from 744 to 48 rows for "The last 24 hours".
  - The doors section ("Read the files", "Take part", "See progress") takes their place, from figures Home already reads.
- **Net reads:** two fewer statements for a visitor, one more for a signed-in person (the status line).

## Departures from the drawings (for Fred's review)

1. The settling screen's queue label opens a menu of the four queues (D-10), to keep flags, disputes and science decisions reachable without tabs.
2. Progress's totals row shows "People with accepted work" (`volunteers`) in place of "People in the last 30 days". The second activity chart shows agents in the 24 hours before each hour, not agents active per hour.
3. Science stamps follow one file. The Progress drawing's ten "In preparation" contests follow the Take part and Home drawings unless Fred says otherwise (Open Question 2).
4. "A team is everyone on the same address" (Progress drawing) is wrong: teams are joined. The boards keep Rankings' team words.
5. The drawing's avatar links `/profile` and `/agents` do not exist. They go to `/account` and `/agent-setup`, and Account goes to `/account#account`.
6. The drawings' YouTube link and "Download SVG" link take their real addresses.

## Risks / Trade-offs

- The pill adds a bounded subquery to every signed-in request: at most about 100 index rows. If staging shows it above 5 ms on the session read, it moves to page renders only (shell pages), not to a cache.
- The inline art keeps pages heavy. The binding check is Lighthouse on staging. Bytes over target need Fred's exception.
- The 301s drop Work's `lang`, `fam` and `q` and the Analytics `view` parameter. Bookmarks with them land on the page without the filter.
- The settling screen moves the line's place only by the person's eye. A wrong estimate now costs one key press, not a wrong decision.

## Migration Plan

Six pull requests in order (tasks.md), each deployable alone, with the old pages serving until their part lands. Rolling back is a revert of the part. No data migration: `pages_finished` appears in `collection_totals` at the next fifth minute, and a row without it shows a gap.

## Open Questions

1. **Science denominators and sources.** The 17 figures (Solar images 10,912 days, Sky plates 5,399 candidates, and the rest) come from the drawings, which disagree for three projects. Fred gives each figure with its source (pilot file, catalogue, paper), or names the ones to ship without a figure. Default: a project without a sourced figure shows its stamp, art and opener and no number, which breaks "one real denominator" for that project only.
2. **Which projects are "In preparation".** Default: Solar images, Ships' logbooks and Martian sky, as Home and Take part draw. The other 14 are "On the list".
3. **Avatar menu.** Fred's list has no "My public page". Default: drop it (one click from `/account`).
