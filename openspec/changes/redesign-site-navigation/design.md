## Context

Facts read on `main` at cd0c9d5 on 2026-12-18, and from the five drawings in `docs/mockups/nav-*.html` (copied from the approved folder `20261218-navigation-mockups`). Round 1 of review (GPT-6.3 Astra and Fable 5.2, both CHANGES) and Fred's answers to the three Open Questions are folded in.

| Fact | Where | Consequence |
| --- | --- | --- |
| The menu has nine items. A signed-in header shows the points figure (`#hp`, `data-private`) and the avatar menu. | `src/design/shell.tsx:12-24,61` | The menu drops to five items. The points figure gives way to the pill, which carries the same private mark (D-2, D-3). |
| `/work`, `/practice`, `/analytics`, `/rankings` and `/sightings` are separate pages. `/work/<id>` is the checking project page. | `src/index.tsx` rows 23, 24, 19 and add-discoverability, row 30 | Five addresses answer 301. `/work/<id>` stays (D-1). |
| The session middleware runs before every route: one D1 read for a request with a cookie, a refresh write after it, and `private, no-store` on the response. | `src/index.tsx:30`, `src/accounts/session.ts:111-140` | The five redirects are registered before it, so they read and write nothing (D-1). |
| Review's landing (`GET /review`) shows rules, tabs, figures and the rail. The line page is `/review/line`. Flags, disputes and science decisions are Review sub-routes. Review's middleware exempts `/review` alone from the visitor's `noindex, nofollow`. | `src/desk/review.tsx:18-37` | `/review` becomes the settling screen, and the exemption goes (D-10). |
| Review places the scan with `linePlace(line, count) = (line − ½) / count` and trusts it only on running text of 30 lines or more where both readings agree within a tenth (`placed`). The approved drawing's example page has 23 lines and is outlined. | `src/desk/settle.ts:165-173,239`, `docs/mockups/nav-settle.html:411,482` | The outline and the band are drawn on every page. The 30-line threshold goes; only the caption's words change with the page kind and the readings' agreement (D-10). |
| Review's line pane uses the page copy (`size=page`). Where a full-size reading copy exists, the script loads it on the first zoom (`data-full`). A visitor's scan may be kept by the browser for a day (P204); a signed-in person's is `private, no-store`. | `src/desk/review.tsx:347-355,455-456,511-528` | The pane and the band share the page copy; the full-size copy loads only on an explicit zoom; the access checks and cache rules stay (D-10). |
| Review v5's script swaps `#rv`, `#hp` and `#mp` from the next page; it tolerates a missing element. | `public/assets/review/v5/review.js:3-6` | The settling screen ships before the shell part, so no shell change runs under v5's live pages (Migration Plan). |
| Skip writes nothing. The skipped ids travel in the URL (`skip=`, last 20); Resume starts a new list. | `src/desk/review.tsx:54-63,540` | "Can't find this line on the page" is a Skip with its own words and the same bound (D-10). |
| `sitting()` returns the count, points, median and seconds of the sitting's decisions from one statement; each decision's detail stores its `control`. `finishedDocuments` lists the documents the sitting helped finish. Skips and the lines' scans are not stored. | `src/desk/settle.ts:333-356`, `src/desk/reading.ts:117,200` | The end state shows count, points, the mix of answers (one more column of the same statement) and finished documents. No "skipped" figure and no contact sheet (D-10). |
| `personLines` counts what Review can offer a person by walking every open line (`lines_people_collection`), with ownership probes per line. | `src/desk/settle.ts:51-71`, `src/desk/reading.ts:113` | Too heavy for every request. The pill shows only on Home and Take part, which already read it for the status line (D-3, Fred D13a). |
| `collection_totals` holds, per open or paused collection, pages known, read once, read twice and settled, and documents known and finished (`held = 0 AND finished = pages`), every fifth minute. It holds no finished-page count. | `src/home/counts.ts:11-14,33-40`, `migrations/0027_document_totals.sql` | `pages_finished` is added with the documents' own predicate (D-5). |
| `readHours` always reads the newest 744 `hours` rows and keeps them 60 s; callers slice. | `src/home/counts.ts:173-184` | Progress's 720 rows fit in the read Home already makes. `readHours` does not change (D-5). |
| The totals publish `volunteers` (people with any counted award, ever), not people active in the last 30 days. | `src/desk/totals.ts:48` | Progress shows "People with accepted work" (D-8). |
| The catalogue has 676 primaries. `pagesOf` returns the first of `measured`, `stated` and `claimed`; 132 entries are measured, 34 stated, 20 claimed and 490 have no figure. | `src/archive/catalogue.json`, `src/archive/browse.tsx:37` | A catalogued size is labelled by its tier and shown only when one exists (D-7). |
| Browse pages count place only for copies with `sightings = 'one'` and a valid country (a state also needs a `US-XX` region), year for any dated copy with `sightings = 'one'` whatever its country, and named case and conclusion for any copy. | `src/discovery/browse.ts:83-112` | Archive's filters use one shared membership rule with the nightly job (D-11). |
| `searchArchive` filters `country`, `collection`, `language` and written-date `from`/`to` on the revision-1 copy, inside a 20,000-passage window. | `src/archive/search.ts:15-54` | Place, sighting year, case and conclusion are new filters for it (D-11). |
| The hub row is `indexable` and `pageAddresses` also selects `/sightings` by name. | `src/discovery/browse.ts:146-151`, `src/discovery/sitemap.ts:24-26` | The hub leaves the sitemap explicitly; `llms.txt` keeps using the hub row's existence (D-1). |
| Today's Archive search covers published text only. The drawing says "Search covers collection names, holders and countries until then." | `src/archive/browse.tsx:359,504`, `docs/mockups/nav-archive.html:694-699` | `q` also matches the committed catalogue, in memory (D-11). |
| The 17 science drawings are 204 KB raw (36.6 KB gzip) in the drawings; with whitespace and precision trimmed, 194 KB raw (28.6 KB gzip). | measured 2026-12-18 on `nav-take-part.html` | Fred NQ2a: the art ships as drawn, inline (Take part's science drawings: one sprite, decision 418); a page over its byte target asks Fred for an exception (D-9). |
| `/benchmark`'s first chart is `Card` for id `index`, two SVGs (wide and narrow) that reference `#benchmark-logo`, a symbol defined once in `BenchmarkContent`. | `src/benchmark/page.tsx:159-174,254-257`, `src/benchmark/charts.tsx:107` | Progress renders `Card` and the logo symbol (D-6). |
| Work's `open` takes collection ids and contest ids. Contests' "View checking project" links `/work?open=<destination>`. No link in `src/` sends a contest id to `/work?open=`: contest cards link `/contests/<id>`. | `src/home/work.tsx:52`, `src/contests/page.tsx:284` | The 301 keeps `open`; an `open` Take part does not know, a contest id included, selects the first card. The contest page links `/work/<id>` directly (D-1, D-4). |

## Goals / Non-Goals

Goals:
- A five-item menu, and the five pages as drawn, with real data in every place a figure appears.
- Coming soon as a first-class state, as Fred ruled, with the drawings' own art.
- No position on a scan presented as certain, and the estimate always movable.
- Every old address keeps working.

Non-goals (each in one line):
- Measured line positions, whether boxes from readers or the server aligning text to the scan: follow-up `add-measured-line-places`.
- One mixed queue across lines, flags, disputes and science (the drawing's "Up next"): follow-up.
- "Pages by decade": no per-page date source in D1 or the committed catalogue: follow-up.
- Rank movement (▲▼), "lines to the next place", people active in the last 30 days, agents active per hour, agent owners in 24 hours, "oldest N days": no source today, so not built.
- A preview of a real waiting line on Take part (full-data state): not built. Take part shows the practice line in every state.
- Live sky coverage, a real sky job on Home, and planned cards replaced by registry projects: no mapping from `src/home/coming.ts` to the registry exists. A later change adds it with the first project.
- The settling screen's contact sheet and "skipped" count: no stored source.
- The Archive drawing's option B and the other unpicked options: left in the files, not built.
- New tables, events or tokens. A migration only if the measurement step (D-13) shows one is needed, and then with Fred's decision.

## Decisions

### D-1. Routes and redirects

| Address | After this change | Why |
| --- | --- | --- |
| `/take-part` | New. Take part. | Fred's menu. |
| `/progress` | New. Progress. | Fred's menu. |
| `/review` | The settling screen: the next line, with the same query parameters `/review/line` takes (`collection`, `document`, `sitting`, `skip`, `held`). | One address for the pill and the avatar menu. Every post, script and test keeps its route. |
| `/review/line`, `/review/scan`, `/review/done`, `/review/flags`, `/review/flag`, `/review/disputes…`, `/review/science…` | Unchanged addresses, drawn in the settling screen's frame. | Posts and the script keep working. |
| `/work` | 301 to `/take-part`. With `open=<id>`, 301 to `/take-part?open=<id>#documents`. Other parameters are dropped. | Work's filters are gone. `open` still selects a shelf card; an unknown one selects the first card (D-4). |
| `/practice` | 301 to `/take-part#practice`. | The three lines live on Take part. |
| `/analytics` (any query) | 301 to `/progress`. | One page now. |
| `/rankings?<query>` | 301 to `/progress?<view, period, collection, find>#people`. Unknown parameters are dropped. | Board links and handle finders keep their scope. |
| `/sightings` (any query) | 301 to `/archive#filters`. | Archive holds place, year and named-case browsing. |
| `/sightings/place/…`, `/sightings/year/…`, `/sightings/decade/…`, `/sightings/conclusion/…`, `/cases/<slug>` | Unchanged and still indexed. Their breadcrumb starts at "Archive" (`/archive`), not "Sightings". | These are search landing pages in the sitemap, linked from Document facts. |
| `/work/<id>`, `/contests/<project>`, `/disputes/<ref>`, `/team/<id>`, `/@handle`, `/benchmark`, `/dashboard`, `/agent-setup`, `/account…` | Unchanged. Breadcrumbs "Work" on `/work/<id>` and `/contests/<project>` become "Take part" (`/take-part`). | Deep pages stay. Only their parent changes. |

**How a redirect is built:**
- One block in `src/index.tsx`, registered after `indexing` and `measurement` and before `session`, holds five exact GET routes (`/work`, `/practice`, `/analytics`, `/rankings`, `/sightings`). Each handler builds its `Location` from the request URL alone and returns `c.redirect(target, 301)`. It reads nothing and writes nothing, so a refreshable session cookie is neither read nor refreshed.
- Child routes (`/work/:id`, `/work/:id/frame`, `/sightings/place/…`) and every POST are untouched. None of the five addresses takes a POST today.
- The 301 carries `Cache-Control: public, max-age=86400`, so a browser keeps it at most a day.
- Each part moves its own redirects, in the part that ships the destination.

Callers that name a moved route, all changed in the part that moves it:
- `src/design/shell.tsx` (`paths`, `main`, footer columns): the shell part (E).
- `src/home/page.tsx`: `joinHref` (233) → `/take-part?open=<id>#documents` in part A, with Take part's `open`. `/practice` ×3 (lines 219, 420, 472), `/work` (255, 457), `/rankings` ×2 (363, 370), `/analytics` (480): Home's part (F). Until then they reach the new pages by 301.
- `src/home/work.tsx`: deleted in part A (`rowHref`, the case chips, the canonical address, the form `action` and the empty-state link go with it).
- `src/archive/collection.tsx:55` (Join → `/take-part?open=<id>#documents`).
- `src/science/project.tsx:203` and `src/contests/page.tsx:327` (breadcrumb "Take part"); `src/contests/page.tsx:284` ("View checking project" → `/work/<destination>`).
- `src/pages/docs.tsx:153,156` (contest links → `/take-part#science`).
- `src/support/page.tsx:295` (`/practice` → `/take-part#practice`).
- `src/profiles/page.tsx:129` (breadcrumb "Rankings" → "Progress", `/progress#people`); `src/profiles/card.tsx:73` and `src/profiles/images.tsx:115` ("See on Rankings" → "See on Progress"); `src/profiles/editor.tsx:82` ("Rankings" → "Progress" in the sentence).
- `src/rankings/board.ts:225-245` (`rankingsUrl` returns `/progress?…#people`), used by `src/rankings/page.tsx`, `src/teams/views.tsx` and, through the placing's `url`, `src/profiles/card.tsx`.
- `src/rankings/page.tsx:260,271` (form actions); the module keeps its exports (`ordinal`, `kindMeta`, `collectionTitle`) for `src/profiles/*` and `src/profiles/badges.ts`, and the boards' rendering moves to Progress.
- `src/analytics/page.tsx` (deleted).
- `src/discovery/pages.tsx:48` (breadcrumb root) and the hub (deleted, lines 177-206).
- `src/archive/browse.tsx:481,518` (Sightings door).
- `src/agents/routes.tsx:242` and `src/dashboard/page.tsx:151` keep `/review`.
- Sitemap, `src/discovery/sitemap.ts`:
  - line 17 lists `/take-part` and `/progress` instead of `/work` and `/rankings`;
  - lines 24-25 read `WHERE indexable = 1 AND path <> '/sightings'`, so the hub never reaches the sitemap or the IndexNow pings built from it.
- `llms.txt`: `src/discovery/llms.ts:16-18`. The "Browse" line links `/archive` with "UFO sighting records by place, year and named case", on the same condition (the hub row exists).
- Indexing table: `src/discovery/indexing.ts:7,9`. The `/practice` and `/analytics` rows go, because a 301 needs no rule. `/take-part` and `/progress` are indexed by default, and line 37 (`/sightings` and `/cases/` noindex logic) is unchanged.
- Structured data:
  - The hub's `CollectionPage` + `ItemList` goes with the hub.
  - The browse pages' `BreadcrumbList` starts at Archive.
  - Archive keeps its `CollectionPage`/`DataCatalog`.
  - Take part and Progress carry a `WebPage` with their name and description.
- Shell wrappers and fixtures that pass `user` (D-2): `src/pages/page.tsx:16`, `src/accounts/session.ts:149` (`page()`), `src/design/gallery.tsx:28` and every page that renders the shell with `user`, 20 sites today (`grep -rn 'user: person &&\|user={' src`).
- Tests that name a moved route or a removed screen:
  - routes: `test/design.test.ts`, `test/home-and-work.test.ts`, `test/practice-script.node-test.ts`, `test/analytics.test.ts`, `test/rankings.test.ts`, `test/discoverability.test.ts`, `test/archive.test.ts`, `test/static-pages.test.ts`, `test/support.test.ts`, `test/third-agent.test.ts`, `test/tracking.test.ts` (the measured-page list and the header mask selectors), `test/team-pages.test.ts`, `test/profiles.test.ts`, `test/collection-onboarding.test.ts`, `test/database-operations.test.ts`, `test/science-project.test.ts`, `test/contests-page.test.ts`, `test/agent-pairing.test.ts`, `test/agent-instructions.test.ts`;
  - the queues' screens: `test/settle-queue.test.ts`, `test/review-script.node-test.ts`, `test/translation-pipeline.test.ts` (flag pages), `test/dispute-review.test.ts`, `test/science-review.test.ts`, `test/checking-engine.test.ts`, `test/removals-and-reports.test.ts:196-217` (the scan-report entry on the old landing).
  - Each keeps its assertion and moves to the new address or screen, or asserts the 301.
- `scripts/gallery-screenshots.sh` names `/work`, `/practice`, `/analytics` and `/rankings`.

Rejected:
- Keeping `/work` and `/rankings` as aliases rendering the new pages: two canonical addresses for one page.
- A new `/settle` address: every Review post, script fetch and test would move for no gain.
- Retiring the `/sightings/*` browse pages: they are the indexed landing pages the sitemap and IndexNow already announce.
- A redirect that reads the registry to choose its target: a redirect reads nothing; Take part decides from its own reads (D-4).

### D-2. The header, menu and footer

- **Main menu:** Archive, Take part, Progress, Roadmap, Support. Home is the logo. The compact panel lists the same five.
- **Current page:** a page passes its menu label as `current`. Archive marks Archive on `/archive` and its sub-pages. Take part and Progress mark themselves. Benchmark, Docs and the account pages mark nothing in the menu.
- **Signed out:** the theme button and "Sign in".
- **Signed in:**
  - the theme button;
  - on Home and Take part only, the pill "N lines for you", linking `/review`, absent at 0 and when its count is missing, marked `data-private` as the points figure was (Fred D13a);
  - the avatar chip.
- **Avatar menu:**
  - Its head is the handle and "N points this month", marked `data-private`.
  - Its links are Dashboard (`/dashboard`), Review (`/review`), Profile and team (`/account`), Agent setup (`/agent-setup`) and Account (`/account#account`, the editor's existing Account tab).
  - Sign out is a POST. "My public page" is not in the menu (Fred NQ3a).
- **Header points:** the points figure leaves the header row. It stays in the avatar menu's head and in the compact panel's "@handle · N pts" line.
- **Compact header:** one breakpoint for both variants. The header collapses at 1100 px and below, the stylesheet's existing middle breakpoint, in place of 1240 and 1340 px, because five items and the pill fit above it. At phone width the pill stays in the bar and "Sign in" moves into the panel, as today.
- **Footer:**
  - The project: About, Method, How to verify a document, Roadmap, Support, Status.
  - The work: Archive, Take part, Progress, Benchmark, Docs.
  - Elsewhere: GitHub, X, YouTube (`https://www.youtube.com/@stillaloneorg`).
  - Contact: unchanged.
- **Inputs:** the shell takes `{ handle, points, lines? }` and still fetches nothing. Every call site gets its `user` from one helper (D-3), so the 20 sites change in one way.
- **Until the shell part (E):** the shell is untouched. Its old items (Work, Rankings, Analytics, Sightings) reach the new pages by 301, and Take part and Progress mark no current item. No part ships a dead link. So the checks that need the new shell (the current item on Take part and Progress, no `/sightings` link in the header or footer) are `site-shell` scenarios tested in E; A, B and C test only their page bodies.

Rejected: a second row of account links (removed on 2026-12-17, decision 393).

### D-3. The pill's count

- **Where it shows (Fred D13a):** only on Home and Take part, for a signed-in person. Those pages already read `personLines` for the status line and pass its sum to the one helper, `shellUser(c, lines?)` in `src/accounts/session.ts`, which returns `{ handle, points, lines }`. Every other page calls `shellUser(c)` with no count: its header has no pill and runs no statement for one. The session read is unchanged.
- **Failure:** when the status line's count fails, `lines` is missing. The pill is left out, never shown as 0, and the request does not fail (invariant 2).
- **Wording:** 100 or more shows as "100+ lines for you".
- **Measured (D-13):** a capped statement of its own on every shell page read 50,996 rows in 14 ms for a person whose agents read 10,000 open lines, against a target of 20,000 rows and 10 ms (`docs/settle-queue-cost.md`).

Rejected:
- A capped statement of its own on every shell page (`offerableLines`): D-13 measured it above the target, since the walk passes the person's own lines before the cap can stop it.
- A subquery in the session read: it would run on every request with a cookie (scans, posts, redirects), and its failure would fail sign-in.
- `personLines` on every page: it walks every open line.
- The minute totals' `lines_waiting`: it counts lines on the person's own agents' pages, which Review never offers them.
- A cookie cache: a second source for one figure.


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
| Agent door: the command line, Copy and the next document job | `agentLine`, `readTicket` (Home's, kept 60 s) | 3 cold with a waiting job, 1 without, 0 kept |
| Documents: count line "N open · N pages to read · N lines to settle", one card per open collection, the selected collection's detail (progress strip, three oldest waiting items, links) | `readProjects`, `readCollectionTotals`, `readPublication` (totals and the run row) | 4 |
| Coming next: the ten largest catalogue entries not mapped in `projects.json`, with stamp "Catalogued", art, holder, size by tier and the opener sentence, then "+ N more in the Archive" | `rankedCatalogue` (as Work today) | 0 |
| Science: a card per contest in the registry (as Work today), then the 17 planned projects in Roadmap's order, each with number, stamp, title, denominator and opener | `readContestSlots`, `src/home/coming.ts` (new, committed) | 1, plus 2 per approved, open or paused contest (none today) |
| How points work: the four kinds of the drawing with their rates | `src/desk/accept.ts` rate table | 0 |

- **Total, cold:** about 10 statements for a signed-in person and 8 for a visitor while no contest exists, fewer while the ticket is kept. The shell's pill reuses the status line's count.
- **Selection:** `?open=<id>` selects a shelf card, as Work's `open` did, and works without scripts. The card is a link, not a `<button>`. An unknown `open`, a contest id included, selects the first card; no contest exists and the site is private, so no old contest selection needs a redirect. No checking project exists, and the one link that sent a checking project to `/work?open=` (contests' "View checking project") now links `/work/<id>`.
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
| Catalogued rivers, outlined, at the size its tier gives | `rankedCatalogue`, four largest with a figure | 0 | in the same SVG |
| The sky: one grid per planned project at its recorded scale, stamp and opener | `src/home/coming.ts` only | 0 | one SVG per project |
| Activity: pages read and lines settled per day, last 30 days; `agents_24h` at each hour, last 24 hours | `readHours`, unchanged (the newest 744 rows, kept 60 s) | 1 | two inline SVGs |
| The boards: Rankings' boards, controls, finder and You, unchanged in logic | `readCollections` (the collection control, as `src/rankings/page.tsx` reads it), `readBoards` (kept 60 s), `placing` for You and the finder | 2 to 4 | as `/rankings` today |
| Benchmark: the index chart of `/benchmark`, "Download SVG" and "Full agent benchmark" | `src/benchmark/data.json` through `prepare` and `Card` | 0 | the chart's two SVGs and the logo symbol |
| How points work: the ten kinds and the ruler | `src/desk/accept.ts` | 0 | small |

- **Total, cold:** 6 to 8 statements; the header has no pill and no count. Analytics read 2 and Rankings 3 to 5.
- **`pages_finished`:** one more sum in the fifth-minute `collection_totals` query (`src/home/counts.ts:33`), with the predicate `documents_finished` already uses: `sum(pages) FILTER (WHERE held = 0 AND finished = pages AND document NOT LIKE '%/d000')`. Pages of a document with a held sibling are never counted.
- **Stages:** the totals are cumulative, so the wall and the rivers draw disjoint stages from differences:
  - published = `pages_finished`;
  - settled = `pages_settled` − `pages_finished`;
  - read twice = `pages_read_twice` − `pages_settled`;
  - read once = `pages_read_once` − `pages_read_twice`;
  - not started = `pages_known` − `pages_read_once`.

  The five sum to `pages_known`. A row where any difference is negative is drawn as a gap ("Not available right now"), never clamped.
- **The wall:**
  - It is one server-made SVG. Each collection is a block whose cell count is its `pages_known`, drawn as a `<pattern>` of 1-unit cells.
  - Stages are filled in reading order by count.
  - The three smallest collections are repeated enlarged 8× on the right, as drawn.
  - There are no per-page nodes: fewer than 200 descendant elements in all.
  - The caption says the cells are coloured by count, not by which page is in which state.
  - The drawing's yellow "line waiting" cells are not built: pages holding a waiting line are not counted per collection.
- **The sky:** the 17 planned grids, each one SVG drawn the wall's way (a `<pattern>` at the recorded scale, fewer than 200 descendant elements each). Live coverage is not built until a project opens (Non-goals).
- **Activity:** an hour with no `hours` row is drawn as a gap. "No accepted work in the last 30 days." is said only when the rows exist and are all zero.
- **Scripts:** no page script. The anchor row is links, and the boards' controls stay GET forms with `action="/progress"` and `#people`.

Rejected:
- Tabs, or keeping "Mission control": Fred chose one scroll.
- A per-page cell wall from `units`: 154,912 nodes, or a full walk per view.
- An image built by the minute job: a second store for a figure the totals already hold.
- A narrower `readHours`: Progress needs 720 of the 744 rows Home already keeps.

### D-6. The Benchmark section on Progress

- **Sharing:** `Card` and `draw` stay in `src/benchmark/`. `page.tsx` exports `Card` and `BenchmarkLogo` (the `<symbol id="benchmark-logo">` both chart SVGs reference). Progress renders the logo symbol once and `Card` for `index`, with its headline from `indexTitle`, from the one `data.json`. No wrapper.
- **Styles:** the card's rules (both the wide and the narrow variant, and the logo frame) move into `progress.css`. Progress does not load the 10.9 KB `benchmark.css`.
- **Links:** "Download SVG" links `/benchmark/chart/index.svg` and "Full agent benchmark" links `/benchmark`.
- **Test:** both variants on both pages, at 1440 and 390 px: the same markup, and the logo resolves.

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
  - denominator `{ value, unit, scale, source }`, or none.
- **Figures (Fred NQ1a):** the integrator writes the 17 figures with their sources in `src/home/coming.ts` during part A, and Fred checks them in that pull request. A project whose figure has no source shows its art, stamp and opener and no number.
- **Changing it:** only by a reviewed change.
- **Stamps (Fred NQ2a):** In preparation: Solar images, Ships' logbooks, Martian sky. On the list: the other 14. One file feeds Home, Take part and Progress, so the three agree.
- **Catalogued collections:** the stamp "Catalogued", the entry's size from `pagesOf`, labelled by its tier, and an opener from `access`. The size is the tier's `as_written`, as Work and `/archive` print it today, with its unit and qualification (C0562's "7,388 digital objects", C0019's "7,700+ (pages on the mirror only, not the holder's total)"), followed by the tier's word. As `sizeLine` in `src/home/work.tsx` does today, an `as_written` that ends in a digit or "+" (no unit of its own, as C0197's "about 100,000" and C0283's "9,358") takes " pages"; one helper does this for every page:
  - measured: "<as written>, measured";
  - stated: "<as written>, stated by the holder";
  - claimed: "<as written>, claimed";
  - no figure (490 of 676 entries): no size line.

  `pagesOf` returns its tier with the figure; `value` only ranks and scales. `/archive`, Take part and Progress use the same words wherever they show the entry.

  | `access` | Opener |
  | --- | --- |
  | `open` | "Opens after a rights check and a test read by two agents." |
  | `on site only`, `free viewer only` or `login` | "Opens with the holder's permission to show images, or a permitted mirror." |
  | `on request` | "Opens with access to the files." |
  | `mixed` | "Opens after a rights check of each part." |
  | `unknown` or `broken` | "Opens when the files can be reached." |

- **Registry projects:** a contest in the registry is shown as its own card before the planned ones, as Home and Work do today. Nothing replaces a planned card until a later change maps planned ids to registry projects.
- **Never:** a disabled button, a dashed empty box, "Not available yet" for planned work, or a row of bare zeros. A measured zero that is real ("0 of 154,912 pages read twice") is shown with its denominator.
- **Illustrations:** every picture of work that has not happened carries the word "Illustration" or "Example", as drawn:
  - Home's before and after;
  - Archive's "Where and when" examples.

### D-8. What each section shows today and with full data

"Today" is the data on staging and production as of 2026-12-18. "Not built" means no source exists.

| Page · section | Today | Full data | Not built |
| --- | --- | --- | --- |
| Home · hero | One page, one lamp (Fred MF1d, 22 December): "Join the search" with its panel (command, copy, practice), "Send my AI agent", and "N pages read. M to go." or no line. | same | — |
| Home · returning hero (signed in) | Status line (agents working, documents held, lines for you, Dashboard) and "Settle N lines" | same | — |
| Home · Right now | Six readouts. "Sky candidates checked": In preparation with a denominator. | Real figures | — |
| Home · shelves | Real cards; contest cards, then 17 planned science cards with stamps | same | Planned cards replaced by registry projects |
| Home · Before and after | Illustration, labelled | Same until published text exists | — |
| Home · How it works | Steps 3 and 4 with stamps and openers | Stamps drop when the step runs | — |
| Home · last 24 h, doors, next band | Real; "See progress" → `/progress` | Real | — |
| Take part | D-4. Practice line labelled "Practice · made-up line". | Real counts | Real-line preview |
| Progress · totals | Real; "People with accepted work" from `volunteers` | Real | People in the last 30 days, "N new", owners in 24 h, oldest wait |
| Progress · wall, rivers | Measured pages, all "not started" | Real stage counts | Per-page state, "line waiting" cells, pages by decade |
| Progress · sky | 17 planned grids, stamped, with their recorded denominators | same | Live coverage |
| Progress · activity | "No accepted work in the last 30 days." | Bars from `hours` | Agents active per hour (shown: agents in the 24 hours before each hour) |
| Progress · boards | "First place on every board is open." | Rankings' boards | Rank movement, lines to the next place |
| Progress · Benchmark, points | Real committed data, rate table | same | — |
| Archive · filters | Sighting place, year, named case: In preparation with "0 of N pages published". Collection: real list. | Real counts from `browse_pages` | — |
| Archive · atlas band, countries | Real catalogue | same | — |
| Archive · results | Search over the catalogue; being read (real gauges "0 of N pages published") and the catalogued grid (five cards, then "N more") | Documents, newest first, 50 a page | — |
| Archive · Where and when | Three coming-soon cards with labelled examples | Lists with counts, never on the map | — |
| Settling screen | Real lines, empty and end states | same | "Position checked", contact sheet, skipped count |

### D-9. Assets, art, versions and bytes

New versioned paths (CLAUDE.md rule), each in the part that first needs it:

| File | Part | Change | Target |
| --- | --- | --- | --- |
| `public/assets/v6/site.css` | A | `v5` plus `.stamp`, the first part that renders a stamp; the shell links `v6` | ≤ 21.5 KB raw (v5: 20.7 KB) |
| `public/assets/take-part/v1/take-part.css` | A | New page | ≤ 24 KB raw |
| `public/assets/progress/v1/progress.css` | B | New page, including the index card rules | ≤ 20 KB raw |
| `public/assets/archive/v5/archive.css` | C | Filters sheet, atlas band, grids, results | ≤ 58 KB raw (v4: 56.5 KB) |
| `public/assets/review/v6/review.css` | D | Bare screen, focus bar, page pane, loupe | ≤ 26 KB raw (v5: 23.9 KB) |
| `public/assets/review/v6/review.js` | D | ↑/↓ outline, Z zoom on the chosen line, F, P | ≤ 6,144 B raw. This raises M-7a's limit (v5 is 4,903 B) by the stated number. |
| `public/assets/v7/site.css` | E | Five-item menu, pill, avatar menu head, footer, one 1100 px breakpoint | ≤ 24 KB raw |
| `public/assets/home/v5/home.css` | F | Hero A1, doors | ≤ 34 KB raw (v4: 32.3 KB) |
| `public/assets/home/v5/pictures.svg` | F | Home sprite (Fred NB3a, decision 424) | 71,655 B raw, 11,939 B gzip, cached |
| `public/assets/archive/v1/archive.js` | C | Unchanged unless the filters sheet needs it; any change gets `v2` | — |

- **Kept:** `v5/site.css`, `v6/site.css` (after E), `home/v4/*`, `archive/v4/archive.css`, `review/v5/*`, `analytics/v1/analytics.css`, `rankings/v3/rankings.css`, `home/v1/practice.*` and `home/v4/work.css` stay for cached pages.
- **Tokens:** unchanged. Every custom property the drawings use is in `tokens.css` v6 or defined from one.

**Art (Fred NQ2a, "you had a bunch of nice pics in the mockups, use those"):**
- The 17 science pictures and the collection and catalogue pictures are the drawings' own art, kept as drawn.
- Only lossless minification: whitespace, number precision that draws the same pixels at the drawn size, and defs shared between drawings. Nothing is redrawn.
- Each page carries only the symbols it shows.
- Every drawing is inline in the page's HTML, as drawn, with its class rules using `var()` only, no colour literal (invariant 10). No separate art file is added, with one exception below.
- **Exception (Fred NB1a, decision 418, 2026-12-18):** Take part's 17 science drawings move to one versioned same-origin sprite, `public/assets/take-part/art/v1/science.svg`, built from `src/home/coming-art.ts` by `src/home/science-sprite.ts`; each frame keeps its `<use>` and names the sprite. Inline art made the visitor page 257 KB against its 120 KB target, and precision trimming could not close it. The catalogue crops stay inline. The page's sheets do not reach an external symbol, so the sprite carries the drawings' class rules (`var()` only), and the tokens reach its shapes through the `<use>` element. Its gradients and filters are styled inside the sprite, where no token is defined, so they carry no colour and the colour moved to a token class on the shape: three gradient fills became alpha masks, the grain filter takes the shape's fill, and the page shadow is a blurred copy under the page. That is the one change to the drawings' markup; in headless Chrome they draw as inline in both themes, seven exactly, the others within a few levels of 255 (`docs/home-and-work-cost.md`, `test/take-part-browser.node-test.ts`).
- **Exception (Fred NB3a, decision 424)** for Home's ticket, card, door and solar comparison drawings. `scripts/home-sprite.ts` builds the cached same-origin sprite `public/assets/home/v5/pictures.svg` (71,655 B raw, 11,939 B gzip).

**Bytes per page,** a rough total from the drawings (option and state as picked, art bytes plus the rest of the section, plus about 6 KB for the shell's header and footer), measured on 2026-12-18 with `gzip -9`:

| Page (state) | Art inline: raw / gzip | HTML target | Verdict |
| --- | --- | --- | --- |
| Home A1 (new visitor) | 375 KB / 67 KB | ≤ 120 KB | Over. |
| Take part A (new / full) | 316 / 327 KB, 52 / 55 KB | ≤ 120 KB | Over. Within after decision 418: 67,672 B visitor, 68,789 B signed in (`docs/home-and-work-cost.md`). |
| Progress A (today / full data) | 318 / 352 KB, 57 / 61 KB | ≤ 120 KB | Over. |
| Archive A (today / full / filtered) | 134 / 153 / 90 KB, 18 / 22 / 12 KB | ≤ 90 KB | Over except filtered. Today and full count the catalogued grid as drawn (D-11). |
| Settling screen B (line / end), bare, no shell | 18 / 16 KB, 5 / 3 KB, plus the scan | ≤ 40 KB plus the scan | Within. |

- Where a page exceeds its target, the part's pull request records the measured bytes and the staging Lighthouse result and asks Fred for an exception, as P246 did (Fred NQ2a). The binding rule stays site-shell's budget (≥ 95, LCP ≤ 2.5 s, CLS ≤ 0.1, on staging, mobile).
- A shared, cached art file is not part of this change, except Take part's science sprite (decision 418). Any other would be proposed separately only if a page fails the staging Lighthouse budget.

**Easter-egg names (invariant 11),** one line each for the names whose listed files this change moves; `test/design.test.ts`'s table is edited in that part:
- `green-fireball`: `src/analytics/page.tsx` and `src/home/work.tsx` leave its row; `src/progress/page.tsx` (part B) and `src/home/take-part.tsx` (part A) join it, and the test file that replaces `test/analytics.test.ts`.
- `fata-morgana`: `src/analytics/page.tsx` and `src/home/work.tsx` leave; `src/progress/page.tsx` and `src/home/take-part.tsx` join; `src/archive/browse.tsx` and `src/home/page.tsx` stay.
- `tic-tac`: the season chip moves to Progress, so `public/assets/progress/v1/progress.css` and `src/progress/page.tsx` join (part B); the rankings rows stay while those files still carry it.
- `sky-lantern`: `public/assets/review/v6/review.css` joins (part D), then `v7` (decision 471).
- `robertson-panel`: stays in `src/desk/review.tsx`.
- `mcminnville-flyby`: `home/v5/home.css` is already covered by its pattern.
- `workRegistryData` (P175's case chips on `/work`) goes with Work: Take part shows no case chip.
- Recording masks: the pill, the avatar head and the status line carry `data-private`; `test/tracking.test.ts`'s mask test moves to the new selectors.

### D-10. The settling screen and the exact line

- **Frame:**
  - Every Review route renders bare: no site header, menu or footer.
  - Every route stays server-rendered, private and uncached, and every POST (lines, flags, disputes, science decisions) stays behind row 04's same-origin guards and is refused without a signed-in person.
  - A 48 px focus bar holds:
    - the mark (linking `/take-part`, "Leave settling: back to Take part");
    - the queue label (SETTLE, TRANSLATION FLAG, DISPUTE or SCIENCE DECISION) with the reference;
    - the session's settled count;
    - Pause (P, `/review/done`);
    - the help disclosure (three rules, keys, and, for a signed-in person on a shown scan, "Report a problem with this scan" with today's dialog and safe reference);
    - the theme button.
- **Queue menu:** the queue label is a disclosure listing Lines, Translation flags, Disputes and Science decisions with the tab counts Review reads today, each linking its route. This is departure 1: without it, the three other queues lose their only link once the tabs go.
- **Removed:** the title band figures, tabs, rail, speed bars and start screen. `/review` opens on the next line.
- **Placing the line, on every page:**
  1. The left pane shows the whole page copy with the outline drawn at the estimate.
  2. The right column opens on the loupe's band, a 1.5× strip of the same page copy around the estimate. Under it sits "Look for: <text>" (below).
  3. ↑ and ↓ (and the two buttons) move the outline one estimated line height, which is page height ÷ the line count of reading A. Clicking the page moves it to the clicked line.
  4. Z (or "Zoom on this line") opens a 3× crop on the outlined line only. No crop opens before the person asks.
- **Caption:** "Estimated place · line N of M · move with ↑ ↓" on running text where both readings put the line within a tenth of the page; "Rough estimate · line N of M · move with ↑ ↓" on any other page (forms, tables, readers far apart). Once moved: "moved N lines from the estimate". The 30-line threshold of `placed` goes; the drawing's 23-line page opens outlined with "Estimated place · line 5 of 23".
- **"Look for":** the two readings' whole lines are compared, each taken from its reading's raw text at the line's place before `excerpt` reduces an insertion's side to the bare span (`src/desk/settle.ts:89-96`); the displayed sides are unchanged, so an empty side still shows "Nothing here" alone. The lines are compared with the calculation the highlighted difference already uses (common prefix, common suffix). It prints the shared prefix, "_" for everything between, and the shared suffix:
  - a substitution: "a Baía d_ Sol, em";
  - an insertion on one side: the same, with "_" where the text is missing;
  - two differences on one line: one "_" spans both and the text between them;
  - no shared text at either end: no "Look for" line.
- **Scan, cache and access:**
  - The pane and the band name one URL: the page copy (`size=page`) where one exists, else the stored scan.
  - The 3× crop uses that copy. Where a full-size reading copy exists, the script loads it only when the person asks for the zoom, as `data-full` does today.
  - Without scripts, the "Zoom on this line" links crop the page copy by CSS `:target`.
  - Access checks (`scanObject`, `publicScanObject`, `disputeScanObject`) and cache rules are today's: a signed-in person's scan `private, no-store`; a visitor's `private, max-age=86400` with `Vary: Cookie` (P204).
- **Readings:** A and B are visible throughout, and a person can answer without zooming. Answers, Skip, Undo and the five-second hold are unchanged.
- **"Can't find this line on the page" (F):**
  - It is Skip with its own toast: "Sent back. It never counts against you."
  - It writes nothing: no event, no ledger row, no new table. It adds the line to the URL's `skip` list, which keeps the last 20 skipped or sent-back lines; the line is held back only while it is among them, and an older one, or any after Resume, may be offered again.
  - Counting how often the estimate fails belongs to the measured-positions follow-up.
- **Visitors:** signed out, `/review`, `/review/line` and `/review/scan` carry `X-Robots-Tag: noindex, nofollow` in every environment; the middleware's exemption of `/review` goes. `/review/done` and the flag, dispute and science pages show the sign-in card.
- **Reads:** today's line reads, less the rank lookup (`placing`) for the removed figure band. The queue menu's counts come from the totals row the tabs already read. The bare screen renders no shell, so no pill count runs.
- **Empty state:** "No lines are waiting for you." with the reason, the open collections' count, "Three practice lines" and "Back to Take part", a link to another queue with work for the person, and one coming-soon card: the first project of `src/home/coming.ts` in Roadmap order that is a checking project stamped "In preparation", or none.
- **End state:** "N settled · N points" and the mix "N readings chosen · N written · N can't read", from `sitting()` (one more column, `control`, in the same statement), "Documents this session helped finish" (`finishedDocuments`), "Next line" and "Back to Take part". No median, speed bars, seconds, skipped count or contact sheet. `seconds` and `delay` are still stored.

Rejected:
- Keeping the 300 px strip with a band claimed as the line: Fred's report of wrong lines.
- Zoom on the estimate at open: it magnifies a guess.
- Hiding the outline on short or uneven pages: the person loses the one thing to move.
- A server alignment of text to scan: that is the follow-up.

### D-11. Archive

- **Order:** search, the filters sheet, the atlas band, results, "Where and when the sightings happened", "Who holds the files", then the citation, method and privacy band.
- **Parameters,** combined in the URL with `q`:
  - `place=<country code | us-state code>`, `year=<YYYY>` (the sighting's year), `case=<slug>` (the `named_case` read from the `browse_pages` row `/cases/<slug>`) and `conclusion`, all under the membership rule below;
  - `collection=<id>` and `language`, as `searchArchive` has them;
  - the existing `country` keeps meaning where the file is held (the atlas).
- **One membership rule:** `src/discovery/membership.ts` holds `sightingKeys(copy)`, which the nightly job uses to build `browse_pages`, and the SQL fragments for `place`, `year`, `case` and `conclusion`, which the list, its count and the search use. Place matches only a copy with `sightings = 'one'` and a valid country code, and, for a state, a `US-XX` region; year matches a dated copy with `sightings = 'one'` whatever its country, as `src/discovery/browse.ts` counts today; case and conclusion match any copy. A test runs both forms over one fixture set (a document about several sightings, a dated copy with a bad country, a region outside `US-XX`, an undated copy, a case-only copy) and asserts the same members for each filter. The counts beside each filter therefore match its list.
- **Lists:**
  - Without `q`, the filters select from current public copies (`currentPublicCopy`), newest first, 50 a page (`page=`).
  - With `q`, `searchArchive` gains `place`, `year`, `case` and `conclusion`. It keeps its 20,000-passage window, its revision-1 join (the only revision until corrections land) and its held-page and project checks, and its `country`, `collection`, `language` and written-date `from`/`to` are unchanged.
  - With `q`, the committed catalogue's English and original titles, holders and country names are matched in memory, with no read, and matching collections are listed under "Collections". Before any document is published that is the only result, as drawn: "Search covers collection names, holders and countries until then."
- **Filter lists and counts:** from `browse_pages` (`SELECT path, kind, value, documents` for kinds `country`, `state`, `year`, `case`, `conclusion`, plus the hub row's "undetermined"). One read of a few hundred rows, built nightly.
- **Links:** every filter link carries `rel="nofollow"`, as the browse pages' filters do. Filtered addresses are `noindex` by the indexing table.
- **Catalogued grid, as drawn:** the five largest catalogue primaries not being read (`rankedCatalogue`), then "N more catalogued collections are listed by country in the atlas above." No other catalogued card is rendered on `/archive`; the rest appear only under `/archive?country=<code>`. This bounds the page: D-9's Archive bytes were measured on the drawing's five cards.
- **Sizes:** catalogued entries carry the size by tier of D-7, and no figure when the catalogue has none.
- **Map:** one map, where files are held. Sighting places never go on the map. They appear as lists with counts (NV3a).
- **Reads:**
  - Without filters: today's six statements, less the shelf of three copies (the results grid replaces it), plus `browse_pages`.
  - With filters: one list query and one count query over current public copies, plus one `browse_pages` read.
  - Cost and plan come from D-13; the proposal sets the target (at most 100 ms and 500,000 rows read per filtered request at 63,703 copies, on rare, empty, combined and deep-page results).
- **Hub:** the hub's figures move here, and `/sightings` answers 301.

Rejected:
- Serving combined filters from `browse_lists`: those lists hold one filter each.
- A second map for sighting places: Fred's NV3a.
- A second copy of the membership rule written by hand in SQL: the counts would drift from the lists.

### D-12. Home

- **Hero (Fred MF1d and MF2a, 22 December, replacing HM1a):** one typed page under the lamp, "Join the search" and "Send my AI agent"; the spec's "Home as drawn" is the reference. The job tickets, the command bar and the live line leave Home with their reads; Take part keeps the next document job. A signed-in person's status line and "Settle N lines" sit under the buttons.
- **Hero A1 (until 22 December):** the tickets sat under "Next in the queue" in the first screen, at 1440 × 900 and 390 × 844, signed out and signed in. Signed in, the hero shows the status line and "Settle N lines" in place of the command, as drawn. Its reads are those of Take part's status line, and its count is the shell's `lines`.
- **Removed:**
  - "Where the work is", "Who is doing the work" and "In numbers" leave Home, with their reads: `readBoards` goes. `readHours` stays as it is (Home shows the last 24 hours).
  - The doors section ("Read the files", "Take part", "See progress") takes their place, from figures Home already reads.
- **Net reads:** one fewer statement for a visitor, two more for a signed-in person (the status line), and no separate pill count.

### D-13. Measurement before part A

One step, before part A, on a local D1 seeded at full size in the local D1 runtime that reports each query's rows, as decision 394's measurement did ("Document totals" in `docs/d1-size-and-cost.md`):
- **Seed:** 154,912 units, 63,703 current copies with description columns spread over places, years, cases and conclusions; about 1,000 open lines, 300 of them on one person's agents' pages. A separate worst-case seed gives a second person 10,000 open lines on their own agents' pages, first in the open-lines index's order, ahead of fewer than 100 lines that person may settle, so the cap cannot stop the walk early.
- **The pill's statement:** query plan, rows read and latency for a person with no agent, the person with 300 own lines, and the worst-case person with 10,000.
- **The Archive filtered list and count, and the search with filters:** query plan, rows read and latency on a rare value (one document), an empty result, a combined filter (place, year and case), page 50 of a common value, and `q` with each.
- **Result:** the numbers go into `docs/settle-queue-cost.md` and `docs/archive-pages-cost.md` and settle the design: below the targets of D-3 and D-11, the design stands. Above, the step's report names the smallest fix (for the pill, Home and Take part only; for Archive, an index on `copies` by a migration, or fewer combinations) and Fred decides before part A.
- **Measured (2026-12-18):** the pill's statement missed (50,996 rows, 14 ms for 10,000 own lines), and Fred chose D13a: the pill shows only on Home and Take part (D-3). Archive stands (at most 129,747 rows, 54 ms).

## Departures from the drawings (for Fred's review)

1. The settling screen's queue label opens a menu of the four queues (D-10), to keep flags, disputes and science decisions reachable without tabs.
2. Progress's totals row shows "People with accepted work" (`volunteers`) in place of "People in the last 30 days". The second activity chart shows agents in the 24 hours before each hour, not agents active per hour.
3. Science stamps follow one file (Fred NQ2a): the Progress drawing's ten "In preparation" contests follow the Take part and Home drawings.
4. "A team is everyone on the same address" (Progress drawing) is wrong: teams are joined. The boards keep Rankings' team words.
5. The drawing's avatar links `/profile` and `/agents` do not exist. They go to `/account` and `/agent-setup`, and Account goes to `/account#account`.
6. The drawings' YouTube link and "Download SVG" link take their real addresses.
7. The settling screen's end state has no contact sheet and no "skipped" count, and Progress's sky has no live coverage: no source exists for them.
8. The case filter carries the case page's slug in `?case=`. Where a real case name spells an easter-egg name, the slug does too, as on its case page (P270). Invariant 11 gains this one place, `/archive?case=<slug>`, beside P270's case-page address; `test/design.test.ts`'s case rewriter covers it.

## Risks / Trade-offs

- The pill shows only on Home and Take part (Fred D13a, after D-13 measured a count on every page above the target). Elsewhere a person reaches their lines from the avatar menu's Review.
- The art kept as drawn, inline, puts Home, Take part, Progress and Archive over their byte targets. The binding check is Lighthouse on staging; bytes over target need Fred's exception.
- The 301s drop Work's `lang`, `fam` and `q` and the Analytics `view` parameter. Bookmarks with them land on the page without the filter.
- The settling screen moves the line's place only by the person's eye. A wrong estimate now costs one key press, not a wrong decision.

## Migration Plan

- **Order:** the measurement step (D-13), then six pull requests, each deployable alone, with the old pages serving until their part lands:
  - A Take part;
  - B Progress;
  - C Archive;
  - D the settling screen;
  - E the shell (menu, pill, footer);
  - F Home.
- **Why this order:**
  - The shell changes after every destination exists, so no menu or footer link is dead.
  - The settling screen ships before the shell, so the pill opens a line from its first day, and Review v5's header swap never runs against a changed header.
  - `.stamp` ships with part A, the first part that draws a stamp.
  - Home comes last because its status line and links use every earlier page.
- **Rollback:** a revert of the part. A browser may keep a 301 for up to a day (its `Cache-Control`), so a revert of a part that added a redirect keeps the destination page served for that day; destinations of earlier parts are never removed by a later part's revert.
- **No data migration:** `pages_finished` appears in `collection_totals` at the next fifth minute, and a row without it shows a gap.

## Answers to the Open Questions (Fred, 2026-12-18)

1. **NQ1a, science denominators.** The integrator writes the 17 figures with their sources in `src/home/coming.ts` during part A, for Fred to check in that pull request. A project whose figure has no source shows its art, stamp and opener and no number (D-7).
2. **NQ2a, stamps and art.** In preparation: Solar images, Ships' logbooks and Martian sky; the other 14 On the list. Verbatim: "but you had a bunch of nice pics in the mockups, use those?" The 17 science pictures and the collection pictures are the drawings' art, kept as drawn, with lossless minification only (D-9).
3. **NQ3a, avatar menu.** "My public page" leaves the avatar menu (D-2).

No question is open. Departure 8 (the case slug in `?case=`) was approved by Fred (NV2a, decision 410).
