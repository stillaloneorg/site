## 0. Order

- [ ] 0.1 Start the build from `main` after row 16's build (`add-archive-and-document-pages`, PR 126) is merged to `main` (design D-5), and after the owner's answers to Questions 1 and 2 are recorded in `design.md`.

## 1. Tests first (`test/dashboard.test.ts`, `test/desk-safeguards.test.ts`)

- [ ] 1.1 A person whose agent's reading is in the ledger (`counted`) for a document with a `finished` event in an open collection sees one line: the chosen sentence, a link whose `href` is row 16's `path(document)` and whose text is the document id, and the `finished` time as `YYYY-MM-DD HH:MM UTC`; "No notices yet" is gone.
- [ ] 1.2 Four published documents with accepted work: three lines, newest `finished` first, ties by event id; several ledger rows for one document give one line.
- [ ] 1.3 Not listed: a document with accepted work and no `finished` event; a published document where only another person has accepted work; a ledger row with `status = 'held'`; a published document whose project is not an open or paused collection.
- [ ] 1.4 Question 1's answer: with (a) a settling row lists its document; with (b) it does not.
- [ ] 1.5 A failed batch (the existing stub, now three statements): Notices reads "Not available right now" and not "No notices yet"; the other sections as today; status 200.
- [ ] 1.6 Desk paused (`test/desk-safeguards.test.ts`): the pause sentence and "See Status" come first, then the lines; with no line, no "No notices yet", as today.
- [ ] 1.7 Nothing from the `finished` event's `detail` (commit, pull request number, repository) appears in the page.

## 2. Build

- [ ] 2.1 `src/dashboard/page.tsx`: the D-2 statement as a constant, third in the existing `db.batch`; the lines (D-3) and the states (D-4) in the Notices section; `path` imported from `src/archive/collection.tsx`; the D-7 comment updated to name this producer.
- [ ] 2.2 Run `EXPLAIN QUERY PLAN` of the statement on staging after the merge to `main` and confirm the D-2 plan (no `SCAN` of `ledger` or `events`).

## 3. Words

- [ ] 3.1 `CLAUDE.md`, `AGENTS.md` and `README.md`: "Dashboard page and its notices slot" becomes "Dashboard page and its notices (published documents)"; the State paragraph says that Notices lists the published documents a person worked on.
- [ ] 3.2 `docs/decisions.md`: one row for P260 "366b" and the answers to Questions 1 and 2.

## 4. Checks

- [ ] 4.1 `npm run typecheck` and `npm test` (through the lock wrapper), and `openspec validate add-dashboard-notices --strict`.
- [ ] 4.2 On staging after the merge to `main`: a Dashboard view of a person with a published document shows the line and the link opens the document page.
