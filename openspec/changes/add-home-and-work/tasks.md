## 1. Before code

- [ ] 1.1 Check that Fred has answered the eleven departures in `design.md`, and apply any answer that differs from the suggested one to the design, spec and these tasks first. Check that pull request 94 (`match-review-mockup`) is on `main`; practice reuses its line screen. If either is missing, stop and ask.
- [ ] 1.2 Copy the three approved mockups (`SA/13-design/round3-row23/home-fold-a.html`, `work.html`, `practice.html`) and their `shots/` into the build's scratch folder. They are the reference for every task below. Record each file's SHA-256 in the pull request.
- [ ] 1.3 Port the drawings from the mockups' own markup and generator as inline SVG components in `src/home/art.tsx` (design D-1):
  - the six collection pictures (card, tile, ticket and opened-row placements);
  - the shelf and step icons and the rule pictures;
  - the practice crops and page.
  Key them by project id and placement, with each collection's country, short name and short source as drawn. Add departure 7's fallback.
- [ ] 1.4 Move every drawing colour that `v2/tokens.css` lacks into `public/assets/v3/tokens.css`, in light and dark, and point the shell at `v3`; `v2` stays.
- [ ] 1.5 Copy `15-videos/01-welcome/final/poster.webp` to `public/assets/home/v1/welcome-poster.webp` byte for byte, and record its size.
- [ ] 1.6 In `test/design.test.ts` (design D-7): add the row `mcminnville-flyby`; add `src/home/page.tsx` and `src/home/work.tsx` to the `green-fireball` and `fata-morgana` rows; add `src/home/practice.tsx` to the row of any egg-named component practice reuses from PR 94. Check that the integrator has added `mcminnville-flyby` to `SA/08-brainstorm/easter-eggs/list.md`; if not, stop and ask.

## 2. Tests first (`test/home-and-work.test.ts`, Vitest in the Workers pool, real routes, `test/desk-fixtures.ts`, `test/helpers/sign-in.ts`)

- [ ] 2.1 Home signed out and signed in:
  - every drawn word of the shipped state in the drawn order;
  - the agent line with the request origin;
  - links to `/docs#start`, `/practice`, `/work`, `/analytics`, `/rankings` and `/benchmark`;
  - no "being built";
  - none of the mockups' sample figures, handles, codes or sponsors.
- [ ] 2.2 The "Not available yet" slots of design D-3, each present with its heading. The removed elements are absent. The Translating leader follows departure 5, and the sky words follow departure 8.
- [ ] 2.3 Figures:
  - all zeros with one hour of history ("History starts" with its date);
  - a null field, no publication, and a throwing totals read ("Not available right now", no 0, other sections rendered);
  - stale;
  - derived stages with a null input;
  - "Documents finished" equal to Status's;
  - `collection_totals` missing and failing.
- [ ] 2.4 Ticket:
  - empty desk;
  - only second reads waiting;
  - a waiting document with held, unreadable and uncut pages (offerable count only);
  - a throttled collection at 174 and 175 open lines;
  - the minutes line;
  - a throwing read;
  - the paused desk;
  - `leases` and `events` unchanged.
- [ ] 2.5 Live line and feed:
  - grouping of consecutive ledger rows;
  - first and second readings;
  - settling;
  - a first-ever accepted row ("New volunteer");
  - project accounts left out;
  - eight entries at most;
  - none yet;
  - a failed read.
- [ ] 2.6 Who is doing the work:
  - an empty month;
  - a tie at fifth;
  - 40 tied at first;
  - a track without a leader ("—");
  - a failed board read.
- [ ] 2.7 Copy and saucer:
  - the button inside the box with "Copy", its space reserved without script;
  - the `mcminnville-flyby` span `aria-hidden` inside Home's Copy only;
  - its rules inside `prefers-reduced-motion: no-preference`;
  - its CSS and markup under 1,000 bytes;
  - no egg name in visible text (`test/design.test.ts`).
- [ ] 2.8 Film:
  - after "Right now", before the atlas section;
  - the drawn caption;
  - the poster lazy with its size;
  - no resource or hint to another origin on first render;
  - the watch link without script;
  - Roadmap's film and `src/design/film.tsx` unchanged.
- [ ] 2.9 Work:
  - chips for the open languages only;
  - the menu with its seven options;
  - `lang`, `fam` and `q` filtering on the server;
  - "No open collection matches." with "Clear the filters";
  - the count line with and without a family;
  - rows with pages to read, lines to settle and family chips (departure 3);
  - the opened first row with progress, the three oldest items and famous cases;
  - the hint only with live reading leases, and its singular;
  - the paused desk notice;
  - no Discussion or Repository link (departure 6);
  - Join and "How points work" targets (departure 11).
- [ ] 2.10 Practice:
  - without script: the rules screen and "Sign in";
  - with `practice.js` (a Node test like `test/review-script.node-test.ts`): each answer's marks and why-line; keys 1, 2, N, I, S, Z and Enter; double-click zoom; Escape closes the overlay and returns focus; the empty thumbnail on the rules and end screens;
  - no form posting to `/review/line`;
  - the end screen signed out ("Sign in" to `/sign-in?next=/review`) and signed in (departure 9);
  - a database snapshot unchanged and no `Set-Cookie` signed out; signed in, only the session's `last_seen` may change;
  - readings highlighted by `compare.ts`.
- [ ] 2.11 Counts:
  - `agents_24h` and `documents_known`;
  - `collection_totals` every fifth minute, with held pages left out;
  - `hours`: increments from new ledger rows only (status `counted` or `released`, pages as distinct units), the current hour's snapshots, deletion after 31 days, a rerun with nothing new, and a failed batch that changes neither the hours nor the cursor.
- [ ] 2.12 All three routes:
  - `Cache-Control` `private, no-cache` signed out and `private, no-store` signed in;
  - same-origin assets only;
  - scripts deferred;
  - no colour literal outside `tokens.css`;
  - `/health`, desk replies and staging `noindex` unchanged.
  Update the placeholder assertions in `test/site.test.ts` and `test/static-pages.test.ts`.

## 3. Data

- [ ] 3.1 `migrations/0010_home_and_work.sql`: `collection_totals` and `hours` (design D-8).
- [ ] 3.2 `src/desk/totals.ts`: `agents_24h` and `documents_known`. `src/home/counts.ts`: the per-collection rewrite every fifth minute and the hourly record. The minute handler in `src/index.tsx` calls both after the totals, each failing on its own.

## 4. Pages

- [ ] 4.1 `src/home/page.tsx`: Home, section by section as design D-4, with `public/assets/home/v1/home.css` and `shelf.js`.
- [ ] 4.2 `src/home/work.tsx`: Work as design D-5, with `work.css` and `work.js`.
- [ ] 4.3 `src/home/practice.tsx`: practice as design D-6, with `practice.css` and `practice.js` (≤ 2.5 KB raw).
- [ ] 4.4 `public/assets/static-pages/v2/pages.js` (design D-11). Home's film is its own drawn markup with the `data-film` contract; `src/design/film.tsx` and `pages.css` are not changed.
- [ ] 4.5 `src/index.tsx`: remove the placeholder route, and add one `// row 23` block for `/`, `/work` and `/practice`.
- [ ] 4.6 `scripts/gallery-screenshots.sh`: the three pages.

## 5. Checks (before the pull request)

- [ ] 5.1 Through the machine's lock wrapper: `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`.
- [ ] 5.2 Record in `docs/home-and-work-cost.md`: `EXPLAIN QUERY PLAN`, rows read and time for Home's whole view, Work and the minute job's new statements, on a fixture with several open collections, a throttled collection and a long ledger. Apply design D-9's cost guard if it is exceeded.
- [ ] 5.3 Mobile Lighthouse per page at 390 px: command, score, LCP, CLS, requests, and raw and transferred bytes. Also record each page's HTML, script and stylesheet bytes against the design's caps, and the requests before and after Play. These are release gates: a miss stops the pull request and goes to Fred with the figure.

## 6. Staging run

- [ ] 6.1 On staging, check the three pages signed in and out, with the keyboard, with reduced motion and without script. Also check: an empty desk; one accepted reading appearing in the live line and the feed after a reload; a failed totals run; the paused desk.
- [ ] 6.2 Repeat 5.3 on staging.

## 7. Knowledge layer

- [ ] 7.1 `README.md`, plus `CLAUDE.md` and `AGENTS.md`:
  - "Where things live": `src/home/`, `public/assets/home/v1/`, the counts, the migration and the tokens `v3`;
  - "State": Home, Work and practice;
  - invariant 8: the named exception "Aliens confirmed: 0" on Home (P144).
- [ ] 7.2 `docs/decisions.md`:
  - P144's exception;
  - Fred's answers to the eleven departures;
  - the saucer and its list entry;
  - the five-minute cadence of `collection_totals`.

## 8. Side by side with the approved mockups (P149)

- [ ] 8.1 Screenshot each built page at 1440 × 900 and 390 × 844, full page, in light theme, plus dark at 1440. Use the states below, with the matching mockup screenshot taken from the approved file in the same state and at the same size:
  - Home, shipped state against `home-fold-a.html?state=r23`;
  - Home's first screen with the copied state and the saucer mid-glide against `shots/home-fold-a-copy-2-1440.png` and `-390.png`;
  - Home with Day-one data against `?state=day1`;
  - Work, shipped state against `work.html?state=r23`;
  - Work with a family chosen, and with a search that matches nothing;
  - Work with the opened first row;
  - Practice: rules, line 1 answered wrong, line 2 answered right, line 3 skipped, and the end screen, against `practice.html` and its `shots/practice-*.png`.
- [ ] 8.2 Put each pair side by side in one image per state and size, under `docs/screenshots/row23/` in the pull request (or attached to it). Bring the built pages to Fred in his Chrome before the build is approved (P149).
- [ ] 8.3 List every visible difference in the pull request, one line each, as either "departure N" (answered) or "difference to fix". Real data in place of sample data is not a difference. Any line marked "difference to fix" is fixed before the pull request is marked ready.
