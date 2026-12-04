## 1. Before the build

- [ ] 1.1 Confirm rows 14 (`add-nightly-stamp`) and 23 (`add-home-and-work`) are merged on `main`; read the merged `stampState` and `collection_totals` producer and follow them where they differ from their designs (A-1). Take the next free migration number (A-2).
- [ ] 1.2 Check that FTS5 with `unicode61 remove_diacritics 2` works in the Workers test pool and on the staging database (one throwaway table, dropped). If either refuses it, stop and report to the integrator before writing the index.
- [ ] 1.3 Record Fred's answers to Questions 1 and 2 and to each departure in `design.md` → Answers; build each departure only as answered, and an unanswered one not at all.
- [ ] 1.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 2. Gates on the look

- [ ] 2.1 Every drawn part is built as `13-design/round2/archive.html` and `document.html` draw it, except the departures Fred approved (1.3).
- [ ] 2.2 Look pending the owner's approval of round 4 (`13-design/round4-row16/`): each undrawn state listed in `design.md` → "States the mockups do not draw" is built only after Fred approves its drawing; until then that state alone waits, and the rest of the build goes ahead.

## 3. Tests first (`test/archive.test.ts`, Workers pool, invented fixtures)

- [ ] 3.1 Catalogue import: primaries only, tiers never added, children counted in their parent, routes and unresolved overlaps add zero, `INT` kept apart, release date; the three tier totals equal the source release's totals.
- [ ] 3.2 Browse: launch (empty registry, zero totals), one open and one paused collection, a `draft` project shown as catalogue, one country with none open, stale and failed totals, failed registry read; no-script doors and filters.
- [ ] 3.3 Collection and file: zero, one and many files; paging and sort links; uncut file, recut file, held page; progress from `collection_totals` with a paused collection, a stale row and a missing row; "Finished {F} of {D}".
- [ ] 3.4 Document states: each row of D-5 in order, including held after E6 (404, off the shelf, out of search), paused and recut winning over English pending, an open line, read once only, mixed, not started with the rate from `pointsPerUnit("reading")`; no text, reading, credit or proof in any state before publication; `d000` and unknown ids 404.
- [ ] 3.5 Copy job: digest match writes one object and one batch; a wrong digest or missing path writes a failed row and no object; overlap of two runs leaves one row; no GitHub call when idle; recovery after deleting a row; `file.yaml` checked.
- [ ] 3.6 Reader: blank lines kept with their numbers, every mark kind and nested marks, marker-like text inside a line, English blocks beside their first line, a flagged block, non-ASCII text escaped.
- [ ] 3.7 Search: accents and case, quoted words only (FTS syntax in the query is inert), at most 8 words, grouping and paging, facets equal to hits under the same filters, held and unpublished documents excluded from hits and facets, coverage line states, no match with and without named cases.
- [ ] 3.8 Scans: shown, holder link, none; wrong `v`; held document; staging signed out and signed in; production public; headers `private, no-cache`, ETag, nosniff; no body on refusal.
- [ ] 3.9 Line address: current document, after a recut, uncut page to the file page, unknown page or line 404.
- [ ] 3.10 Proof: E6 commit and pull request linked in the environment's archive; stamp null, pending nightly, pending bitcoin, stamped, failed read; recipe values filled in with the archive folder path.
- [ ] 3.11 Review scope: signed out → sign in → `/review/line?document=<id>` kept by `safeNext`; extra parameters, a malformed id, `d000` or an external target fall back to `/review`; the last line settled meanwhile gives "No lines are waiting in this document."; own-agent lines never offered.
- [ ] 3.12 The route audit in `test/tracking.test.ts` lists the new routes; keyboard use and both themes on both pages.

## 4. Catalogue

- [ ] 4.1 `scripts/import-catalogue.ts` and the committed `src/archive/catalogue.json` (D-2); record the measured bytes in `docs/archive-pages-cost.md`.
- [ ] 4.2 `src/archive/projects.json` with the open projects' catalogue ids, and `src/archive/cases.json` (empty until a checked search exists; Fred or the operator adds entries).

## 5. Copy and index

- [ ] 5.1 Migration: `copies` and the FTS5 table `passages` (D-3, D-6); applied to the staging database by the integrator after review.
- [ ] 5.2 The `copies` job in `src/archive/`, its name in `src/desk/jobs.ts`, and its line in the minute case after the publication job (`// row 03` block).

## 6. Pages

- [ ] 6.1 Routes in the `// row 16` block (D-1); 404 rules.
- [ ] 6.2 Archive: heading, search band, doors, atlas, open rows, tiers, country list, finished cards, holder bar, band (D-4, D-7, D-13 to D-15).
- [ ] 6.3 Results (D-6).
- [ ] 6.4 Collection and file (D-4, D-5).
- [ ] 6.5 Document: header and state (D-5), scan pane and phone sheet (D-8), reader (D-9), record and source (D-10), proof and verify (D-11).
- [ ] 6.6 Scan route (D-8), in the size Fred chose (Question 1).
- [ ] 6.7 `public/assets/archive/v1/` styles and scripts, colours from tokens only.

## 7. Shared edits

- [ ] 7.1 Row 23's `collection_totals` producer: paused collections, `documents_known`, `documents_finished` per collection (D-4).
- [ ] 7.2 `nextLine` document filter, Review passing `document`, `safeNext`'s one exception (D-12).
- [ ] 7.3 About `#citing` and `#verify` (D-11, D-14).

## 8. Checks and documents

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-archive-and-document-pages --strict`.
- [ ] 8.2 Staging (Access): zero, one and many with invented data; Browse → collection → file → Document → citation and search → line, without scripts; phone and desktop in Chrome beside the mockups; one failed source; one text check and one stamp check by the recipe; Lighthouse mobile and bytes (Performance); query plans and rows read of the search and Document reads; R2 operations; record in `docs/archive-pages-cost.md`.
- [ ] 8.3 README, both instruction files ("Where things live", "State") and `docs/decisions.md` for the changed behaviour.

## 9. Algorand icon (only after pull request 98 is approved, 283.5a)

- [ ] 9.1 Blocked until `add-algorand-stamp` is approved. Then: the reader and the icon of D-16, its tests (no stamp, every manifest stamped, one manifest missing, read failure, network per environment), and its look as approved in round 4. Until then nothing of it is built and no place is kept for it.
