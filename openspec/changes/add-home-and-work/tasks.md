## 1. Before code

- [x] 1.1 Fred answered (a) to all eleven departures (P168, 2026-12-03) and the second review's Q1 to Q4 (P175, 2026-12-03: 1a, 2a, 3a, 4b); `design.md` "Answers" is the reference, and its words N1 to N13 and the six Points lines are approved as quoted. Check that the build of `match-review-mockup` is on `main` (pull request 94 merged only its proposal); practice reuses its line screen and its three practice lines, and it adds `v3/tokens.css`. If it is missing, stop and ask. Q5 is answered (P183, P186, 2026-12-04) and recorded in design "Answers to the third review's question": the second-read mini ticket's words are built as quoted there once Fred approves them with this proposal.
- [x] 1.2 Copy the three approved mockups (`SA/13-design/round3-row23/home-fold-a.html`, `work.html`, `practice.html`) and their `shots/` into the build's scratch folder. They are the reference for every task below. Record each file's SHA-256 in the pull request.
- [x] 1.3 Port the drawings from the mockups' own markup and generator as inline SVG components in `src/home/art.tsx` (design D-1):
  - the six collection pictures (card, tile, ticket and opened-row placements);
  - the shelf and step icons and the rule pictures;
  - the practice crops and page.
  Key them by project id and placement, with each collection's country, short name and short source as drawn. Add departure 7's fallback.
- [x] 1.4 Move every drawing colour that the newest tokens file lacks into the next free version (`public/assets/v4/tokens.css` if `v3` is the newest), in light and dark, reusing `v3`'s `--paper`, `--ink` and `--pic-bg`, and point the shell at it; older versions stay. Update `test/design.test.ts`'s active-tokens assertions to the new path and keep the exemptions of the older ones. SVG filters and gradients and Work's tile highlight take token colours, never literals.
- [x] 1.5 Copy `15-videos/01-welcome/final/poster.webp` to `public/assets/home/v1/welcome-poster.webp` byte for byte, and record its size.
- [x] 1.6 In `test/design.test.ts` (design D-7): add the row `mcminnville-flyby`; add `src/home/page.tsx` and `src/home/work.tsx` to the `green-fireball` and `fata-morgana` rows; add `src/home/practice.tsx` to the row of any egg-named component practice reuses from `match-review-mockup`; add `test/home-and-work.test.ts` to the `washington-1952` row; add the one line beside the `eggs` table that skips `/work`'s famous-case chips in the rendered-page scan, with its one-line reason (registry data shown as written, P175; design "Answers", Q1). No other exemption. Check that `mcminnville-flyby` is still in `SA/08-brainstorm/easter-eggs/list.md` (added 2026-12-03); if not, stop and ask.

## 2. Tests first (`test/home-and-work.test.ts`, Vitest in the Workers pool, real routes, `test/desk-fixtures.ts`, `test/helpers/sign-in.ts`)

- [x] 2.1 Home signed out and signed in:
  - every drawn word of the shipped state in the drawn order;
  - the agent line with the request origin;
  - links to `/docs#start`, `/practice`, `/work`, `/analytics`, `/rankings` and `/benchmark`;
  - no "being built";
  - none of the mockups' sample figures, handles, codes or sponsors.
- [x] 2.2 The "Not available yet" slots of design D-3, each present with its heading. The removed elements are absent. The Translating leader follows departure 5, and the sky words follow departure 8.
- [x] 2.3 Figures:
  - all zeros with one hour of history ("History starts" with its date);
  - a null field, no publication, and a throwing totals read ("Not available right now", no 0, other sections rendered);
  - stale;
  - derived stages with a null input;
  - "Documents finished" equal to Status's;
  - `collection_totals` missing and failing.
- [x] 2.4 Ticket:
  - empty desk;
  - only second reads waiting;
  - a waiting document with held, unreadable and uncut pages (offerable count only);
  - a throttled collection at 174 and 175 open lines;
  - the minutes line;
  - a throwing read;
  - the paused desk;
  - `leases` and `events` unchanged.
- [x] 2.5 Live line and feed:
  - the live line from the newest `work`/`reading` event through the partial index, accepted or not: a first reading with nothing settled shows "1 page read"; a refused reading (`failed_checks`) is still shown; N counts that agent's distinct pages of the document among the newest 200 readings; a deleted owner's reading is skipped; a project account's reading is shown; no reading text or result in the page; N2 before any reading;
  - the feed's grouping by key within the newest 200 eligible rows, including interleaved keys (A, B, A) and reader A's and B's rows written together; a reading whose document was recut before settlement is shown under the unit's current document;
  - a project account's settling row and a deleted person's row as the newest rows (left out), and an arbitration row (left out);
  - first and second readings;
  - settling;
  - a first-ever accepted row ("New volunteer");
  - project accounts left out of the feed;
  - eight entries at most;
  - none yet;
  - a failed read.
- [x] 2.6 Who is doing the work:
  - an empty month;
  - a tie at fifth;
  - 40 tied at first;
  - a track without a leader ("—");
  - a failed board read.
- [x] 2.7 Copy and saucer:
  - the button inside the box with "Copy", its space reserved without script;
  - the `mcminnville-flyby` span `aria-hidden` inside Home's Copy only;
  - its rules inside `prefers-reduced-motion: no-preference`;
  - its CSS and markup under 1,000 bytes;
  - no egg name in visible text (`test/design.test.ts`), with `/work` and `/practice` added to its rendered-page scan; `/work` with a registry famous case "Washington 1952" passes only through the famous-case exemption, and an egg name anywhere else on `/work` still fails;
  - the class `mcminnville-flyby` on the outer HTML span, not inside the SVG.
- [x] 2.8 Film:
  - after "Right now", before the atlas section;
  - the drawn caption, unchanged after Play (no "Watch on YouTube" fallback);
  - the poster lazy with its size;
  - no resource or hint to another origin on first render;
  - the watch link without script;
  - Roadmap's film and `src/design/film.tsx` unchanged.
- [x] 2.9 Work:
  - chips for the open languages only;
  - the menu with its seven options;
  - `lang`, `fam` and `q` filtering on the server;
  - "No open collection matches." with "Clear the filters";
  - the count line with and without a family;
  - rows with pages to read, lines to settle and family chips (departure 3);
  - the opened first row with progress, the three oldest items (none with a live lease) and famous cases, each exactly as the registry writes it ("Washington 1952" included) and linking `/work?q=<case>`; family chips leave out a document with a live lease; the language name "Danish" for `da`; the count line's total equal to the listed open collections;
  - the hint only with live reading or second-reading leases (including a person whose only job is a second read), and its singular;
  - without script: choosing Portuguese, then pressing Enter in the search box or changing the family keeps `lang=Portuguese` (one `lang` per submission), and clicking another chip sends that chip's language; `?open=<id>` opens a row that is not the first;
  - the paused desk notice;
  - family chips and "open to any model" (departure 3), and the mini tickets' "needs a reader" with no year (departures 1 and 3);
  - the second-read mini ticket (Q5, P183, P186), from a fixture copy of `src/benchmark/data.json`: one barred family, two barred families, three joined "A, B and C", `other` as "Other", one eligible family named alone, and the fallback with no model and no link; "See the benchmark" links `/benchmark`; an unranked row (fewer than three complete runs) is never recommended; Gemini counts as Google, not `other`;
  - no Discussion, Repository or Collection page link (departure 6);
  - Join to `/docs#start` and "How points work" to `/docs#points` (departure 11).
- [x] 2.10 Practice:
  - without script: the rules screen and "Sign in";
  - with `practice.js` (a Node test like `test/review-script.node-test.ts`): each answer's marks and why-line; keys 1, 2, N, I, S, Z and Enter; double-click zoom; Escape closes the overlay and returns focus; the empty thumbnail on the rules and end screens;
  - no form posting to `/review/line`;
  - the end screen signed out ("Sign in" to `/sign-in?next=/review`) and signed in (departure 9);
  - a database snapshot unchanged and no `Set-Cookie` signed out; signed in, only the session's `last_seen` may change;
  - the drawn highlighted spans, and `compare` in `src/desk/compare.ts` finding each example line differing;
  - no scan URL, form or decision call in the rendered page; "Start" hidden without script;
  - the whole-page overlay, the `?` shortcut, backdrop dismissal and focus return.
- [x] 2.11 Counts:
  - `agents_24h`, `documents_known` (a finished document whose pages are all held stays within it), `collections_open` and `science_open`;
  - `collection_totals` every fifth minute, with held pages left out, a row of zeros for an open collection with no page, a page with several open lines counted once, the whole-document family rule, a document with a live lease left out of family counts and mini tickets, a share over zero pages as 0 %, and the three oldest waiting documents with every barred family;
  - `hours`: increments from new ledger rows only (status `counted` or `released`, pages as distinct units), the current hour's snapshots, deletion after 31 days, a rerun with nothing new, a failed batch that changes neither the hours nor the cursor, two overlapping runs from one cursor adding each row once, a run whose new rows span two hours adding both hours and raising the cursor once, a project account's settled line left out of decisions, `snap_at` equal to the publication's `as_of`, no snapshot when the publication is older than the current hour, and 31 quiet days that do not prune the cursor.
- [x] 2.12 Home's answered departures:
  - the ticket with no year, and N1 when no first read waits (departures 1 and 9);
  - "Documents finished" with "of" `documents_known`, and the figure alone while it is 0 (departure 2);
  - the Translating leader with Rankings' unit words (departure 5);
  - a collection without a drawing showing the Documents shelf icon (departure 7);
  - the shelves' lead without the science clause, and the 24-hour chart with two series and "Not available yet" for sky checks (departure 8);
  - every card's "N lines waiting" and Home's Join to `/work?open=<id>#r-<id>` (departure 11);
  - the shared footer (departure 10).
- [x] 2.13 Fills by itself (design, "What fills in by itself"): render Home and Work on an empty database, then add, in separate fixtures, an open collection, a cut file, both readings of a page accepted, a settled line, a translation, a live lease and a famous case; run the minute job and advance the clock past the 60-second keeps, the fifth minute, the hour and the month. Every element of that section's first group shows its real figure with no other step (the live line as soon as a page reading is sent, before it is accepted), a missed snapshot shows as a gap, and "Documents finished" stays a measured 0 until a `finished` event exists, then counts it.
- [x] 2.14 Docs: the "Points" section with `id="points"`, the six approved lines in order, its contents-rail link, and each figure equal to `src/desk/accept.ts` (in `test/static-pages.test.ts`).
- [x] 2.15 Counts of one (P175 "278.3a"): render each string of design "Answers" Q3 at a count of exactly 1, and its plural at 2, and at 0 wherever the element still shows a count (the hint disappears at 0).
- [x] 2.16 All three routes:
  - `Cache-Control` `private, no-cache` signed out and `private, no-store` signed in;
  - same-origin assets only;
  - scripts deferred;
  - no colour literal outside `tokens.css`;
  - `/health`, desk replies and staging `noindex` unchanged.
  Update the placeholder assertions in `test/site.test.ts` and `test/static-pages.test.ts`.

## 3. Data

- [x] 3.1 `migrations/0011_home_and_work.sql` (`0010` is row 13's): `collection_totals`, `hours` and the partial index `events_page_readings` (design D-8, D-10).
- [x] 3.2 `src/desk/totals.ts`: `agents_24h`, `documents_known`, `collections_open` and `science_open`. `src/home/counts.ts`: the per-collection rewrite every fifth minute and the hourly record. The minute handler in `src/index.tsx` calls both after the totals, each failing on its own.

## 4. Pages

- [x] 4.1 `src/home/page.tsx`: Home, section by section as design D-4, with `public/assets/home/v1/home.css` and `shelf.js`.
- [x] 4.2 `src/home/work.tsx`: Work as design D-5, with `work.css` and `work.js`. The second-read mini ticket's words follow design Q5 (P183, P186); `src/benchmark/page.tsx` exports `models`, `name` and `ranked` for them and renders nothing different.
- [x] 4.3 `src/home/practice.tsx`: practice as design D-6, with `practice.css` and `practice.js` (its size measured and recorded, design D-6).
- [x] 4.4 `public/assets/static-pages/v2/pages.js` (design D-11). Home's film is its own drawn markup with the `data-film` contract; `src/design/film.tsx` and `pages.css` are not changed.
- [x] 4.5 `src/index.tsx`: remove the placeholder route, and add one `// row 23` block for `/`, `/work` and `/practice`.
- [x] 4.6 `scripts/gallery-screenshots.sh`: the three pages.
- [x] 4.7 `src/pages/docs.tsx`: the "Points" section (departure 11.2), with the six approved lines as quoted and a contents-rail entry.

## 5. Checks (before the pull request)

- [x] 5.1 Through the machine's lock wrapper: `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`.
- [x] 5.2 Record in `docs/home-and-work-cost.md`: `EXPLAIN QUERY PLAN`, rows read and time for Home's whole view (the live line's events read included), Work and the minute job's new statements, on a fixture with several open collections, a throttled collection and a long ledger. Apply design D-9's cost guard if it is exceeded.
- [x] 5.3 Mobile Lighthouse per page at 390 px: command, score, LCP, CLS, requests, and raw and transferred bytes, with fresh cookies and again with consent given and a measurement ID set. Also record each page's HTML, script and stylesheet bytes against the design's caps (targets, reported to Fred when missed), and the requests before and after Play. The Lighthouse values and the site-shell budget are release gates: a miss stops the pull request and goes to Fred with the figure.
- [x] 5.4 Sample sweep (Fred's condition, P168). List every sample number (with and without thousands separators), handle, document code and sponsor name that the three mockups show, leaving out the drawn static words (for example "0" of "Aliens confirmed", "1 min 07 s", "24 h", "1 of 3"). Check the text of every data-bearing element of `/`, `/work` and `/practice`, signed in and out, on an empty database and on two fixtures with different figures, against the values the fixture implies, so a figure that does not move with the data fails; grep the rendered HTML and the files under `src/home/` and `public/assets/home/` for the distinctive handles, document codes and sponsor names exactly. A hit outside a collection drawing's lettering fails the check. List the hits inside the drawings' lettering in the pull request, one line each.

## 6. Staging run

- [ ] 6.1 On staging, check the three pages signed in and out, with the keyboard, with reduced motion and without script. Also check: an empty desk; one page reading appearing in the live line after a reload, and in the feed once it is accepted; a failed totals run; the paused desk.
- [ ] 6.2 Repeat 5.3 on staging with fresh cookies and with consent given; staging's measurement IDs are empty, so the run with an ID set stays local.

## 7. Knowledge layer

- [x] 7.1 `README.md`, plus `CLAUDE.md` and `AGENTS.md`:
  - "Where things live": `src/home/`, `public/assets/home/v1/`, the counts, the migration and the new tokens version;
  - "State": Home, Work and practice;
  - invariant 8: the named exception "Aliens confirmed: 0" on Home (P144);
  - invariant 11: append the one sentence of design "Answers", Q1, word for word, to both files, and check that `CLAUDE.md` and `AGENTS.md` stay byte-identical (`cmp`).
- [x] 7.2 `docs/decisions.md`:
  - P144's exception;
  - Fred's answers to the eleven departures (P168), with departure 4's Home-only exception to decision 127;
  - Fred's answers Q1 to Q4 (P175): registry famous cases as written on `/work` and the egg-scan exemption, arbitration out of the feed, singulars, and the live line following readings sent;
  - the saucer and its list entry;
  - the five-minute cadence of `collection_totals`.

## 8. Side by side with the approved mockups (P149)

- [x] 8.1 Screenshot each built page at 1440 × 900 and 390 × 844, full page, in light theme, plus dark at 1440. Use the states below, with the matching mockup screenshot taken from the approved file in the same state and at the same size:
  - Home, shipped state against `home-fold-a.html?state=r23`;
  - Home's first screen with the copied state and the saucer mid-glide against `shots/home-fold-a-copy-2-1440.png` and `-390.png`;
  - Home's Day-one sections (charts, sparklines, short lists, "—" leaders) against the same sections of `?state=day1`;
  - Work, shipped state against `work.html?state=r23`;
  - Work with a family chosen, and with a search that matches nothing;
  - Work with the opened first row;
  - a share below 1 % ("<1%"), a tie between the two counts in a Work row, Work's phone band and Science header at 390, and Day-one charts with their axes;
  - Practice: rules, line 1 answered wrong, line 2 answered right, line 3 skipped, and the end screen, against `practice.html` and its `shots/practice-*.png`.
- [ ] 8.2 Put each pair side by side in one image per state and size, under `docs/screenshots/row23/` in the pull request (or attached to it). Bring the built pages to Fred in his Chrome before the build is approved (P149).
- [x] 8.3 List every visible difference in the pull request, one line each, as either "departure N" (answered) or "difference to fix". Real data in place of sample data is not a difference. Known in advance: a collection whose scans are not shown carries "· text only" (for example Brazil, whose pages are `holder_link`), which the drawing does not show. Any line marked "difference to fix" is fixed before the pull request is marked ready.
