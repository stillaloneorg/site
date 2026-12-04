## 1. Before the build

- [ ] 1.1 Confirm rows 14 (`add-nightly-stamp`) and 23 (`add-home-and-work`) are merged on `main`, and whether M-15 is (D-12); read the merged `stampState` and `collection_totals` producer and follow them where they differ from their designs (A-1). Take the next free migration number (A-2).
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
- [ ] 3.4 Document states: each row of D-5 in order, including a paused collection with open lines (no Review button, no agent box), the catch-all row, held after E6 (404, off the file page, shelf, citation example and search, and not counted in `documents_finished` after the next totals run), publishing and stopped before pause and recut, paused and recut before English pending, an open line, read once only, mixed, not started with the rate from `pointsPerUnit("reading")`; no text, reader, credit or proof in any state before publication; `d000` and unknown ids 404.
- [ ] 3.5 Copy job: base64 decoded and hashed against the E6; a wrong digest, a missing or extra path writes `failed` and no object; two overlapping runs claim different documents and never double the index; a stale claim is retaken; an interrupted run (object written, batch not) is invisible and retried; a batch failing three times gives `copy write`; inserts go through `json_each` in chunks of about 80 KB; a sibling's later `file.yaml` does not fail an older document; no GitHub call when idle; recovery after resetting a row.
- [ ] 3.6 Reader: blank lines kept with their numbers, every mark kind and nested marks, marker-like text inside a line, English blocks beside their first line, a flagged block, non-ASCII text escaped.
- [ ] 3.7 Search: accents and case; `"`, `OR`, `NEAR`, `*` and one-character words inert; words that leave no token (`--`, `¿?`); at most 8 words; the 2,000 cap and its notice, with the match ordered by `rowid DESC` so a common word stops at the cap; stable order; grouping and paging; facets from the same capped set; held, unready and unpublished documents excluded from hits and facets; snippets escaped with the highlight kept; the original/English pair read from the copy; coverage line states including a failed copy; no match with and without named cases.
- [ ] 3.8 Scans: shown, holder link, none; wrong `v`; object metadata differing from the unit; held document; staging signed out and signed in; production public; headers set by the route (`private, no-cache` signed out, also with no measurement ID configured; `private, no-store` signed in), ETag and `304` only after the checks, nosniff; no body on refusal; Proof's fingerprints only for the document's own pages.
- [ ] 3.9 Routes: `_scan` before projects; one project guard on every `/archive/:project/…` route and on `_scan`: draft, approved and non-collection projects give 404 on collection, file, Document, line and scan; every route sends `Cache-Control: private, no-cache` with both measurement IDs empty; line address to its current document after a recut of unsettled pages, an uncut page to the file page, an unknown page 404, a line beyond a published page 404; file table columns and last change with `cut_at` NULL; the server sorts only by reference.
- [ ] 3.10 Proof: E6 commit and pull request linked in the environment's archive; stamp null, pending nightly, pending bitcoin, stamped, failed read; the text check at the E6 commit and the stamp check at the confirmed E9's `ref`; the archive folder path; About's `#citing` and `#verify`.
- [ ] 3.11 Review scope: signed out → sign in → `/review/line?document=<id>` kept by `safeNext` and re-encoded; duplicate or extra parameters, encoded delimiters, a malformed id or `d000` fall back to `/review`, an external target still to `/`; the document carried through skip, submit and resume; the last line settled meanwhile gives "No lines are waiting in this document."; own-agent lines never offered.
- [ ] 3.12 Reader and record: the audit's per-page byte lengths split the raw files (CRLF, multibyte, marker-like lines); typed, multi-line and flagged choices; a document with no English block; contributor count left out with a `former volunteer`; the citation's copied form.
- [ ] 3.13 Collection totals: paused rows; global and per-collection `documents_known` and `documents_finished` both leave out held documents; per collection unaffected by the number of open lines or events; Home and Work output unchanged.
- [ ] 3.14 The route audit in `test/tracking.test.ts` lists the new routes; keyboard use and both themes on both pages.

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

- [ ] 7.1 `documents_finished` and row 23's `documents_known` in `src/desk/totals.ts` leave out held documents (one population); row 23's `collection_totals` producer gains paused rows and the two per-collection counts as separate subqueries (D-4).
- [ ] 7.2 `nextLine` document filter, Review passing `document`, `safeNext`'s one exception, and, when M-15 is on `main`, the same filter in `publicLine` and its sign-in link (D-12).
- [ ] 7.3 About `#citing` and `#verify` (D-11, D-14).
- [ ] 7.4 `scripts/reset-db.sh` skips the FTS5 shadow tables (names whose parent is a virtual table); run it once on staging after the migration and record the result.

## 8. Checks and documents

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-archive-and-document-pages --strict`.
- [ ] 8.2 Staging (Access; needs the Publisher App's access to `archive-staging`, A-3): zero, one and many with invented data; Browse → collection → file → Document → citation and search → line, without scripts; phone and desktop in Chrome beside the mockups, both themes; one failed source; one text check and one stamp check by the recipe; Lighthouse mobile, INP and bytes on every page (Performance); query plans and rows read of search (a common word too) and the Document reads; index size; R2 operations; record in `docs/archive-pages-cost.md`.
- [ ] 8.3 README, both instruction files ("Where things live", "State") and `docs/decisions.md` for the changed behaviour.

## 9. Algorand icon (only after pull request 98 is approved, 283.5a)

- [ ] 9.1 Blocked until `add-algorand-stamp` is approved. Then: the reader and the icon of D-16, its tests (no stamp, every manifest stamped, one manifest missing, read failure, network per environment), and its look as approved in round 4. Until then nothing of it is built and no place is kept for it.
