## Why

Row 13 publishes each finished document to the archive repository and counts it once Fred's merge is checked, but nothing on the site shows the holdings, the finished text or its proof. The shell already links "Archive" and "How to verify a document" (`src/design/shell.tsx`), and `/archive` returns the shared 404. The approved mockups `13-design/round2/archive.html` (Browse B with country list A) and `13-design/round2/document.html` (Document A) draw the two pages a visitor needs: browse what the governments hold, find a passage in the finished text, read it beside its scan, cite it and check it. Fred answered this row's five questions with (a) on each (P179, 283.1a to 283.5a) and asked for a small Algorand icon on each Document page (P170).

## What Changes

- **Archive at `/archive`**, built as drawn: the heading, the search band, four doors (By country, By collection, By year, By named case), the archive atlas, the open collections, the catalogue's page sizes in three tiers never added together, the country list, three finished documents, "Who holds the files", the shared band (how to cite, how the text was made, something wrong) and the shell's footer. Search results use the same route.
- **Collection at `/archive/<project>`, file at `/archive/<project>/<holder file>`, Document at `/archive/<project>/<holder file>/dNNN`**, and a permanent line address `/archive/<project>/<holder file>/pNNN/lN` that resolves to the line's current document.
- **The catalogue** of 676 primary collections in 56 country groups [measured: `10-archive-catalogue/merged/collections.json` `meta`] is imported once per commit into `src/archive/catalogue.json` by `node scripts/import-catalogue.ts`, as the Benchmark page imports its scoreboard. The registry stays the one source of which collections are open.
- **A checked private copy of each published document** (283.1a): an off-request job reads the landed files from the archive at the E6 commit, checks each against the SHA-256 the E6 recorded, and writes one object to the existing private bucket `SCANS`. A Document page reads that one object. Git stays the source (invariant 1).
- **Word search** (283.2a): the same job indexes each copied document's lines and English blocks in a small full-text table in the existing database; rights are applied at query time, so a hold hides a document at once.
- **Scans** are served same-origin, only for pages the registry lets us show, never into a shared cache; on staging only to signed-in people (the Brazilian slice, `00-brief.md` "Rights"); holder-link pages link to the holder.
- **Proof and verification** (283.4a): the E6 commit and pull request, the scan fingerprints, row 14's stamp state, and the archive's own recipe with the real values filled in. About's `#citing` and `#verify` sections are brought to the same citation form and recipe.
- **"Open this document in Review"** replaces the drawn inline settling: it opens `/review/line?document=<id>`, Review carries that document as it carries a collection, and sign-in keeps that one parameter.
- **Collection progress** reuses row 23's `collection_totals`, extended to paused collections and to each collection's documents found and finished, so every count has one source (invariant 2). `documents_finished` and `documents_known` stop counting a document held after publication.
- **Named cases** (283.3a): a short committed list of checked searches; the door shows only those.
- **Migration** (the next free number after rows 14 and 23): the copy table and the search index.

Not built here: the Algorand reader and icon until `add-algorand-stamp` (pull request 98) is approved (283.5a; no placeholder); disputes, "Report a problem", "Disputed" and any award (row 18); removal marks, scan reports and "Removed on request" (row 27); discussion and following; document titles, dates and tags; the Home and Work slots row 23 hands to this row (Question 2); any change to points, `accept.ts` or `agents.txt`.

## What Fred should know

- **Your five answers are built as given** (`design.md` → Answers). The Algorand icon is designed but not built until you approve pull request 98.
- **Departures from the approved mockups: 29**, each listed in `design.md` → "Departures from the approved mockups" with what is drawn, what would be built, why, and (a) build as drawn or (b) the departure. Nothing of a departure is built without your yes. Most come from data the site does not have (document titles and dates, line positions on scans, file titles) or from rules you already set (no text before publication, CC BY 4.0, disputes in row 18, the stamp at 02:30 UTC), and one from cost (the files table sorts by reference on the server).
- **States the mockups do not draw** (launch day, waits, failed reads, the scan sign-in on staging, the Algorand icon) are being drawn in `13-design/round4-row16/`; each is listed with its words, and its build waits for your approval of round 4.
- **Two new questions** (`design.md` → Questions for Fred): how scans reach the page at the size shown (P21), and whether the Home and Work slots row 23 left for this row are filled here or in a small follow-up.
- **Depends on** row 13 (on `main`), row 14 (`add-nightly-stamp`, approved, building) for `stampState`, and row 23 (`add-home-and-work`, approved, building) for `collection_totals`. This row's build starts after rows 14 and 23 are on `main`. It also fits M-15 (approved): if M-15's public Review line lands first, this row adds the document filter to it; if this row lands first, M-15 carries it.

## Capabilities

### New Capabilities

- `archive-pages`: Archive, collection, file and Document pages; the catalogue import; the checked copy of published documents and the word search over it; scans under rights; line addresses; proof and verification; the Review link scoped to one document.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Shared files changed by this row are listed under Impact.

## Impact

- **New files:** `src/archive/` (pages, catalogue reader, copy job, search, states), `src/archive/catalogue.json`, `src/archive/projects.json`, `src/archive/cases.json`, `scripts/import-catalogue.ts`, `public/assets/archive/v1/` (`archive.css`, `archive.js`, `document.js`), `migrations/00NN_archive_pages.sql`, `test/archive.test.ts`, `docs/archive-pages-cost.md`.
- **Shared edits, with callers:**
  - `src/index.tsx`: a `// row 16` route block; the copy job chained after the publication job in the minute case of the `// row 03` block.
  - `src/desk/jobs.ts`: the job name `copies` (caller: the scheduled handler).
  - `src/desk/totals.ts`: `documents_finished` and `documents_known` leave out documents with a held page (callers: Status, Analytics, Dashboard, Home).
  - Row 23's producer of `collection_totals`: paused collections and two document counts added (callers: Home and Work, which ignore unknown fields).
  - `src/desk/review.tsx` and `src/desk/settle.ts`: an optional document filter on the next line, and on M-15's `publicLine` once it exists (callers: Review's routes only).
  - `src/accounts/session.ts` `safeNext`: keeps `/review/line?document=<valid id>` (callers: sign-in routes and `requirePerson`).
  - `src/pages/about.tsx`: `#citing` and `#verify` texts.
  - `test/tracking.test.ts`: the new routes in the route audit.
  - `scripts/reset-db.sh`: skips the search index's shadow tables (caller: the operator, staging only).
- **Pages:** two new pages and two new scripts; every page stays within the budget (`design.md` → Performance).
- **Cost:** within the included allowances at launch size for R2 and D1 (283.1a, 283.2a) [estimated: `design.md` → Expected cost]; measured on the slice before launch.
