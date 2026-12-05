## Why

Row 13 publishes each finished document to the archive repository and counts it once its merge is checked (the publication job is to merge it itself once the archive's verifier passes, P198), but nothing on the site shows the holdings, the finished text or its proof. The shell already links "Archive" and "How to verify a document" (`src/design/shell.tsx`), and `/archive` returns the shared 404. The approved mockups `13-design/round2/archive.html` (Browse B with country list A) and `13-design/round2/document.html` (Document A) draw the two pages a visitor needs: browse what the governments hold, find a passage in the finished text, read it beside its scan, cite it and check it. Fred answered this row's five questions with (a) on each (P179, 283.1a to 283.5a), asked for a small Algorand icon on each Document page (P170), approved the round 4 drawings of the undrawn states (P183, 286.1a to 286.4a) and chose every departure and the two later questions (P205, 2026-12-04).

## What Changes

- **Archive at `/archive`**, built as drawn: the heading, the search band, three doors (By country, By collection, By named case; the By year door is built and shows once documents carry dates), the archive atlas, the open collections, the catalogue's page sizes in three tiers never added together, the country list, three finished documents, "Who holds the files", the shared band (how to cite, how the text was made, something wrong) and the shell's footer. Search results use the same route.
- **Collection at `/archive/<project>`, file at `/archive/<project>/<holder file>`, Document at `/archive/<project>/<holder file>/dNNN`**, and a permanent line address `/archive/<project>/<holder file>/pNNN/lN` that resolves to the line's current document.
- **The catalogue** of 676 primary collections in 56 country groups [measured: `10-archive-catalogue/merged/collections.json` `meta`] is imported once per commit into `src/archive/catalogue.json` by `node scripts/import-catalogue.ts`, as the Benchmark page imports its scoreboard. The registry stays the one source of which collections are open.
- **A checked private copy of each published document** (283.1a): an off-request job reads the landed files from the archive at the E6 commit, checks each against the SHA-256 the E6 recorded, and writes one object to the existing private bucket `SCANS`. A Document page reads that one object. Git stays the source (invariant 1).
- **Word search** (283.2a): the same job indexes each copied document's lines and English blocks in a small full-text table in the existing database; rights are applied at query time, so a hold hides a document at once.
- **Scans** are served same-origin at the size shown (312.1a): the loader also stores a page copy and a small copy of each shown scan, each with its own SHA-256 beside the original's, and the pages never send the original file. Only for pages the registry lets us show, never into a shared cache; on staging only to signed-in people (the Brazilian slice, `00-brief.md` "Rights"); holder-link pages link to the holder. Review's scan frame takes the page copy too, which ends its exception to the phone budget (P204).
- **Ready for descriptions** (312.3): the places the drawings give to a document's title, English subtitle, date, issuer, tags and the Years door, filter and histogram read five empty fields that a later change, `add-document-descriptions`, fills; until then the id is the title and the Archive says "Three ways in."
- **One head slot** (312.3): the shell gains an optional description, canonical address and structured-data block, filled on these two page types with what exists today; the site-wide discoverability change (sitemap, `llms.txt`) is separate.
- **Proof and verification** (283.4a): the E6 commit and pull request, the scan fingerprints, row 14's stamp state, and the archive's own recipe with the real values filled in. About's `#citing` and `#verify` sections are brought to the same citation form and recipe.
- **"Open this document in Review"** replaces the drawn inline settling: it opens `/review/line?document=<id>`, Review carries that document as it carries a collection, and sign-in keeps that one parameter.
- **Collection progress** reuses row 23's `collection_totals`, extended to paused collections and to each collection's documents found and finished, so every count has one source (invariant 2). `documents_finished` and `documents_known` stop counting a document held after publication.
- **Named cases** (283.3a): a short committed list of checked searches; the door shows only those.
- **Migration** (the next free number after rows 14 and 23): the copy table and the search index.

Not built here: the Algorand reader and its row until `add-algorand-stamp` (pull request 98, approved) is built (283.5a, P191; no placeholder); disputes, "Report a problem", "Disputed" and any award (row 18); removal marks, scan reports and "Removed on request" (row 27); discussion and following; writing document titles, dates, issuers and tags (`add-document-descriptions`); a sitemap and `llms.txt`; the Home and Work slots row 23 hands to this row (a follow-up right after it, 312.2a); any change to points, `accept.ts` or `agents.txt`.

## What Fred should know

- **Every answer is recorded and built as given** (`design.md` → Answers): the five of P179, round 4 as drawn (P183), departures 2 to 15 and 17 to 29 as suggested, departures 1 and 16 as (b) with their places kept ready, and Questions 1 and 2 as (a) (P205). Nothing is left open.
- **Cost:** the display copies of scans, about $0.20 a month at launch size [estimated], approved at that figure; the build measures it on the slice and brings back any higher figure (P155). Everything else stays within the included R2 and D1 allowances [estimated: `design.md` → Expected cost].
- **Depends on** row 13 and row 14 (on `main`) and row 23 (`add-home-and-work`, approved, building) for `collection_totals`; this row's build starts after row 23 is on `main`. The Algorand row waits for `add-algorand-stamp`'s build. The Review page (M-15) is on `main`; this row adds the document filter to it.

## Capabilities

### New Capabilities

- `archive-pages`: Archive, collection, file and Document pages; the catalogue import; the checked copy of published documents and the word search over it; scans under rights; line addresses; proof and verification; the Review link scoped to one document.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Shared files changed by this row are listed under Impact.

## Impact

- **New files:** `src/archive/` (pages, catalogue reader, copy job, search, states), `src/archive/catalogue.json`, `src/archive/projects.json`, `src/archive/cases.json`, `scripts/import-catalogue.ts`, `public/assets/archive/v1/` (`archive.css`, `archive.js`, `document.js`), `migrations/00NN_archive_pages.sql` (`copies` with the five description columns, `passages`, the two `units` copy columns), `test/archive.test.ts`, `docs/archive-pages-cost.md`.
- **Shared edits, with callers:**
  - `src/index.tsx`: a `// row 16` route block; the copy job chained after the publication job in the minute case of the `// row 03` block.
  - `src/desk/jobs.ts`: the job name `copies` (caller: the scheduled handler).
  - `src/desk/totals.ts`: `documents_finished` and `documents_known` leave out documents with a held page (callers: Status, Analytics, Dashboard, Home).
  - Row 23's producer of `collection_totals`: paused collections and two document counts added (callers: Home and Work, which ignore unknown fields).
  - `src/desk/review.tsx` and `src/desk/settle.ts`: an optional document filter in `nextLine` and `publicLine`; `/review/scan` serves the page copy with `size=page`, and the frame and preview use it (callers: Review's routes only).
  - `scripts/load-scans.ts` (and `scripts/load-scans-test.ts`): the page and small copies with their digests (caller: the operator). `src/registry/validate.ts` and `src/registry/sync.ts`: the page list's `page_sha256` and `small_sha256` on shown pages, into `units` (callers: the minute registry sync, the loader).
  - `src/design/shell.tsx`: optional `description`, `canonical` and `structured` properties in the head (every other caller unchanged).
  - The performance rule: the Review line page's exception written by `fix-review-line-speed` (P204) is removed where that change put it (`CLAUDE.md`, `AGENTS.md`, the site-shell spec).
  - `src/accounts/session.ts` `safeNext`: keeps `/review/line?document=<valid id>` (callers: sign-in routes and `requirePerson`).
  - `src/pages/about.tsx`: `#citing` and `#verify` texts.
  - `test/tracking.test.ts`: the new routes in the route audit.
  - `scripts/reset-db.sh`: skips the search index's shadow tables (caller: the operator, staging only).
- **Pages:** two new pages and two new scripts; every page stays within the budget (`design.md` → Performance).
- **Cost:** within the included allowances at launch size for R2 and D1 (283.1a, 283.2a), plus about $0.20 a month for the display copies (312.1a, approved at that figure) [estimated: `design.md` → Expected cost]; measured on the slice before launch.
