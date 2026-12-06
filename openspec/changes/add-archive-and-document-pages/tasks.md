## 1. Before the build

- [x] 1.1 Confirm row 23 (`add-home-and-work`) is merged on `main` (row 14 and M-15 are, 922bb2d); read its merged `collection_totals` producer and follow it where it differs from its design (A-1). Take the next free migration number (A-2).
- [ ] 1.2 Check that FTS5 with `unicode61 remove_diacritics 2` works in the Workers test pool and on the staging database (one throwaway table, dropped). If either refuses it, stop and report to the integrator before writing the index.
- [x] 1.3 Fred's answers to round 4, every departure and Questions 1 and 2 are recorded in `design.md` → Answers (P183, P205, 2026-12-04); build each as recorded.
- [x] 1.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 2. Gates on the look

- [x] 2.1 Every drawn part is built as `13-design/round2/archive.html` and `document.html` draw it, except the departures Fred chose (design → Departures).
- [x] 2.2 Every state of `design.md` → "States the round 2 mockups do not draw" is built as `13-design/round4-row16/` draws it (approved, P183 286.1a to 286.4a, with the report's suggestions), or, where round 4 does not draw it, in round 4's places with the listed words.

## 3. Tests first (`test/archive.test.ts`, Workers pool, invented fixtures)

- [x] 3.1 Catalogue import: primaries only, tiers never added, children counted in their parent, routes and unresolved overlaps add zero, `INT` kept apart, release date; the three tier totals equal the source release's totals.
- [x] 3.2 Browse: launch (empty registry, zero totals, "Open" and "0 finished" on an open row, three doors), one open and one paused collection, a `draft` project shown as catalogue, one country with none open, stale and failed totals, failed registry read; no-script doors and filters.
- [x] 3.3 Collection and file: zero, one and many files; paging and sort links; uncut file, recut file, a held document as "Held back: rights not cleared" with no link; progress from `collection_totals` with a paused collection, a stale row and a missing row; "Finished {F} of {D}".
- [x] 3.4 Document states: each row of D-5 in order, including a paused collection with open lines (no Review button, no agent box), the catch-all row, held after E6 (404, "Held back: rights not cleared" on the file page, off the shelf, citation example and search, and not counted in `documents_finished` after the next totals run), publishing and stopped before pause and recut, paused and recut before English pending, English pending with its chip and band, an open line, read once only, mixed, not started with the rate from `pointsPerUnit("reading")`; no text, reader, credit or proof in any state before publication; `d000` and unknown ids 404.
- [x] 3.5 Copy job: base64 decoded and hashed against the E6; a wrong digest, a missing or extra path writes `failed` and no object; two overlapping runs claim different documents and never double the index; a stale claim is retaken; an interrupted run (object written, batch not) is invisible and retried; a batch failing three times gives `copy write`; inserts go through `json_each` in chunks of about 80 KB; a sibling's later `file.yaml` does not fail an older document; no GitHub call when idle; recovery after resetting a row.
- [x] 3.6 Reader: blank lines kept with their numbers, every mark kind and nested marks, marker-like text inside a line, English blocks beside their first line, a flagged block, non-ASCII text escaped.
- [x] 3.7 Search: accents and case; `"`, `OR`, `NEAR`, `*` and one-character words inert; words that leave no token (`--`, `¿?`); at most 8 words; the 2,000 cap and its notice, with the match ordered by `rowid DESC` so a common word stops at the cap; stable order; grouping and paging; facets from the same capped set; held, unready and unpublished documents excluded from hits and facets; snippets escaped with the highlight kept; the original/English pair read from the copy; coverage line states including a failed copy; no match with and without named cases.
- [x] 3.8 Scans: shown, holder link, none; page and small copies each checked against their own column and object digest; no request for the original; a shown page with no copies yet shows "— Scan unavailable."; wrong `v`; object metadata differing from the unit; held document; staging signed out and signed in; production public; headers set by the route (`private, no-cache` signed out, also with no measurement ID configured; `private, no-store` signed in), ETag and `304` only after the checks, nosniff; no body on refusal; Proof's fingerprints only for the document's own pages.
- [x] 3.9 Routes: `_scan` before projects; one project guard on every `/archive/:project/…` route and on `_scan`: draft, approved and non-collection projects give 404 on collection, file, Document, line and scan; every route sends `Cache-Control: private, no-cache` with both measurement IDs empty; line address to its current document after a recut of unsettled pages, an uncut page to the file page, an unknown page 404, a line beyond a published page 404; file table columns and last change with `cut_at` NULL; the server sorts only by reference.
- [x] 3.10 Proof: E6 commit and pull request linked in the environment's archive; stamp null, pending nightly ("Waiting for the nightly stamp since …", text check shown, stamp check left out), pending bitcoin, stamped (02:30 UTC), failed read (verify box left out); the text check at the E6 commit and the stamp check at the confirmed E9's `ref`; the archive folder path; About's `#citing` and `#verify`.
- [x] 3.11 Review scope: signed out → sign in → `/review/line?document=<id>` kept by `safeNext` and re-encoded; duplicate or extra parameters, encoded delimiters, a malformed id or `d000` fall back to `/review`, an external target still to `/`; the document carried through skip, submit and resume; the last line settled meanwhile gives "No lines are waiting in this document."; own-agent lines never offered.
- [x] 3.12 Reader and record: the audit's per-page byte lengths split the raw files (CRLF, multibyte, marker-like lines); typed, multi-line and flagged choices; a document with no English block; contributor count left out with a `former volunteer`; the citation's copied form.
- [x] 3.13 Collection totals: paused rows; global and per-collection `documents_known` and `documents_finished` both leave out held documents; per collection unaffected by the number of open lines or events; Home and Work output unchanged.
- [x] 3.14 The route audit in `test/tracking.test.ts` lists the new routes; keyboard use and both themes on both pages.
- [x] 3.15 Descriptions ready (D-19): fixtures with no field and with every field filled; the id as title, no subtitle, date, issuer or chips, "Three ways in." and no Years door while empty; title, subtitle, facts line, chips, the Years door, filter and histogram and "Four ways in." when filled; a held dated document leaves the Years door hidden.
- [x] 3.16 Head slot (D-20): description, canonical without a query (results to `/archive`), one JSON-LD block with `</script>` in a value escaped, no document text before publication; another page's head unchanged.
- [x] 3.17 Loader and registry: `page_sha256` and `small_sha256` accepted on shown pages only, refused on holder-link and none pages and when malformed; the sync writes and updates both columns; the loader's own tests (`node --test scripts/load-scans-test.ts`) for the two copies and their digests.

## 4. Catalogue

- [x] 4.1 `scripts/import-catalogue.ts` and the committed `src/archive/catalogue.json` (D-2); record the measured bytes in `docs/archive-pages-cost.md`.
- [x] 4.2 `src/archive/projects.json` with the open projects' catalogue ids, and `src/archive/cases.json` (empty until a checked search exists; Fred or the operator adds entries).

## 5. Copy and index

- [ ] 5.1 Migration: `copies` with the five empty description columns (D-19), the FTS5 table `passages` (D-3, D-6) and `units.scan_page_sha256`, `units.scan_small_sha256` (D-8); applied to the staging database by the integrator after review.
- [ ] 5.3 Display copies (D-8): the loader writes the page and small copies and their digests into the page list; the validator and the sync carry them to `units`; the operator runs the loader once more for the staging slice before this row's build reaches staging, and records the bytes in `docs/archive-pages-cost.md`.
- [x] 5.2 The `copies` job in `src/archive/`, its name in `src/desk/jobs.ts`, and its line in the minute case after the publication job (`// row 03` block).

## 6. Pages

- [x] 6.1 Routes in the `// row 16` block (D-1); 404 rules.
- [x] 6.2 Archive: heading, search band, doors, atlas, open rows, tiers, country list, finished cards, holder bar, band (D-4, D-7, D-13 to D-15).
- [x] 6.3 Results (D-6).
- [x] 6.4 Collection and file (D-4, D-5).
- [x] 6.5 Document: header and state (D-5), scan pane and phone sheet (D-8), reader (D-9), record and source (D-10), proof and verify (D-11).
- [x] 6.6 Scan route (D-8): page and small copies only; a shown page with no copies yet shows "— Scan unavailable."
- [x] 6.8 The `Shell` head slot and its values on the two page types (D-20); the description places and the Years door, filter and histogram (D-19).
- [x] 6.7 `public/assets/archive/v1/` styles and scripts, colours from tokens only.

## 7. Shared edits

- [x] 7.1 `documents_finished` and row 23's `documents_known` in `src/desk/totals.ts` leave out held documents (one population); row 23's `collection_totals` producer gains paused rows and the two per-collection counts as separate subqueries (D-4).
- [x] 7.2 `nextLine` document filter, Review passing `document`, `safeNext`'s one exception, and, when M-15 is on `main`, the same filter in `publicLine` and its sign-in link (D-12).
- [x] 7.3 About `#citing` and `#verify` (D-11, D-14).
- [x] 7.4 `scripts/reset-db.sh` skips the FTS5 shadow tables (names whose parent is a virtual table); check the DROP list it builds against a local D1 with the migration applied and record the result (never run it on the shared staging database for this check).
- [ ] 7.5 Serve the display copy on Review's scan frame (`/review/scan` with `size=page`; the frame, zoom link and whole-page preview) and remove the Review line page's exception from the performance rule (P204, written by `fix-review-line-speed` in `CLAUDE.md`, `AGENTS.md` or the site-shell spec, wherever it landed), after Lighthouse mobile on staging (8.2) shows that page within the budget; a remaining miss is fixed in this change and measured again (P204 ends the exception with the smaller copy).

## 8. Checks and documents

- [x] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-archive-and-document-pages --strict`.
- [ ] 8.2 Staging (Access; needs the Publisher App's access to `archive-staging`, A-3): zero, one and many with invented data; Browse → collection → file → Document → citation and search → line, without scripts; phone and desktop in Chrome beside the mockups, both themes; one failed source; one text check and one stamp check by the recipe; Lighthouse mobile, INP and bytes on every page and on Review's line page with the page copy (Performance); query plans and rows read of search (a common word too) and the Document reads; index size; R2 operations; the display copies' bytes and their monthly cost, which goes back to Fred before launch if it projects above $0.20 a month (P155); record in `docs/archive-pages-cost.md`.
- [x] 8.3 README, both instruction files ("Where things live", "State") and `docs/decisions.md` for the changed behaviour.

## 9. Algorand row (only after `add-algorand-stamp` is built, 283.5a, P191)

- [ ] 9.1 Blocked until `add-algorand-stamp` (approved) is built and on `main`. Then: the reader and the Proof row of D-16 (place C, drawing 1, as round 4 draws it), its tests (no stamp, every manifest stamped, one manifest missing, read failure, network per environment). Until then nothing of it is built and no place is kept for it.
