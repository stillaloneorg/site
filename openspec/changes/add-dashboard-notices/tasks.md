## 0. Order

- [ ] 0.1 Start the build from `main` after row 16's build (`add-archive-and-document-pages`, PR 126) is merged to `main` (design D-5), and after the owner's yes to the easter-egg list exception in design, Answers, with the exception in `list.md` (invariant 8).

## 1. Tests first (`test/dashboard.test.ts`, `test/desk-safeguards.test.ts`)

- [ ] 1.1 A person whose agent's reading is in the ledger (`counted`) on a page of a document with a `finished` event in an open collection sees one line: "It's out there now: a document you worked on is published: ", a link whose `href` is row 16's `path(document)` and whose text is the document id, " · " and the `finished` time as `YYYY-MM-DD HH:MM UTC`; "No notices yet" is gone. The same for an agent's translation and arbitration row. The same for a person with no agent and one `settling` row (the line's page in the document), and for one with no agent and one `bilingual_passage` row (the flag's English round for the document). A `settling` row whose line is missing lists nothing, even when a page has the line's id.
- [ ] 1.2 Four published documents with accepted work on several pages each: three lines, newest `finished` first, ties by the larger event id; one line per document; the first line opens with "It's out there now: a document" and the other two with "A document". One document reached by the person's agent reading, a line they settled and a flag they decided: one line.
- [ ] 1.3 A page read by the person's agent, and a page with a line the person settled, each in one document and moved by a recut into another, published document: the line names the document the page is in now.
- [ ] 1.4 Not listed: a document with the person's work and no `finished` event; a published document where only another person and their agents have accepted work; a ledger row with `status = 'held'`; a published document with a held page; a published document in a project that is not an open or paused collection. With a hidden document among the four newest, the next one fills the third line and the newest shown line carries the opening.
- [ ] 1.5 A failed batch (the existing stub, now three statements): Notices reads "Not available right now" and not "No notices yet"; the other sections as today; status 200.
- [ ] 1.6 Desk paused (`test/desk-safeguards.test.ts`): the pause notice and "See Status" come first, then the lines; with no line, no "No notices yet", as today; with a failed batch, the pause notice then "Not available right now".
- [ ] 1.7 Distinctive made-up commit, pull request number and repository name in the `finished` event's `detail` do not appear in the Notices section.

## 2. Build

- [ ] 2.1 `src/dashboard/page.tsx`: the D-2 statement as a constant, third in the existing `db.batch`; the lines (D-3: the opening on the first line only) and the states (D-4) in the Notices section; `path` imported from `src/archive/collection.tsx`; the D-7 comment updated to name this producer.
- [ ] 2.2 After the merge to `main`, run `EXPLAIN QUERY PLAN` of the statement on staging and confirm the D-2 plan (no `SCAN` of `ledger`, `lines`, `units`, `flags`, `english` or `events`).

## 3. Words

- [ ] 3.1 `CLAUDE.md`, `AGENTS.md` and `README.md`: "Dashboard page and its notices slot" becomes "Dashboard page and its notices (published documents)"; the State paragraph says that Notices lists the published documents a person or their agents worked on, the newest line opening with "It's out there now:".
- [ ] 3.2 `docs/decisions.md`: one row for P260 "366b", P261 "376.1b" and P262 "376.2b", with the owner's yes to the easter-egg list exception.

## 4. Checks

- [ ] 4.1 `npm run typecheck` and `npm test` (through the lock wrapper), and `openspec validate add-dashboard-notices --strict`.
- [ ] 4.2 On staging, once it has a published document whose pages an agent of a test account read, or on which that account settled a line (after the first slice run; none today): that account's Dashboard shows the line and the link opens the document page, and Lighthouse mobile on that Dashboard stays within the budget (row 22's performance section). Until then the tests of section 1 are the evidence, and the report says this check is owed.
