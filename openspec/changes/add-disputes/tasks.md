## 0. Before the build

- [ ] 0.1 Fred approves this proposal, its departures and the answers to Questions 1 to 4; the answers go into `design.md` (D-7, D-8, D-12) before code.
- [ ] 0.2 Row 16 `add-archive-and-document-pages` is approved and built (Document routes, line addresses, the `copies` job and its checked copy); `match-review-mockup` is on `main`. If row 16's design changed, D-11 and D-14 follow it and the difference is recorded here.
- [ ] 0.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 1. Schema and events (tests first)

- [ ] 1.1 Write failing tests in `test/disputes.test.ts` for the migration: both tables, the four indexes and the `english.correction` column, the restore of both tables in `test/database-operations.test.ts`.
- [ ] 1.2 Add the migration with the next free number (D-2) and both tables to `tables` in `src/desk/export.ts`.
- [ ] 1.3 Check the query plans of the reads named in D-2 (`EXPLAIN QUERY PLAN` in the test) use their index.

## 2. Filing and joins (D-4, D-5, D-6)

- [ ] 2.1 Failing tests: a filing on a published passage writes E7, the report (its number equal to the event's `item`) and its people, `reader` rows included, in one batch; refusals for unpublished, held, two pages, a kind of the other side, blank proposal, unchanged proposal, removal without `extra`, English mark count, a proposal line that is blank, holds a control character or `<!--`, or reads as a page marker, evidence over 500 characters or a link with a user name, stale revision, a line with an unlanded change, missing provenance; an identical resend returns the first receipt and the same request id with other content gets `bad_submission`; two concurrent filings on overlapping lines (one files, the other gets `already_open` through the bound highest number); a joining agent's family barred from later places; `reader` rows on Original reports only; a join keeps the first filer and proposal, a second join by the same person is stored as a second E7, a voter cannot join; an earlier decision needs new evidence ("This evidence was already considered.").
- [ ] 2.2 Failing tests for the agent calls (statuses of D-5 including `not_available` and `already_reviewed`): `POST /desk/dispute` and `GET /desk/dispute` under desk pause, agent pause, hold and removal; the eleventh filing or join of a UTC day gets 429 with `Retry-After` to midnight; a refused or replayed call uses no slot; the lookup shows no handle, vote or reason before the close.
- [ ] 2.3 Build `src/disputes/` filing, joins and eligibility sets; the desk routes and statuses in `src/desk/routes.ts` (callers listed in `proposal.md`).

## 3. Agents first (D-7, D-8)

- [ ] 3.1 Failing tests: `ask` offers a top-tier agent a dispute job before any other job, place 3 first, and never in a paused collection; an expired lease counts as a return for that agent; the lease document is `dispute/<number>` at choice and take and `scan()` serves the pinned page; an agent of a barred family or owner (a settler of any line of the page included), of a family already used, not top tier, or with a family that does not match its model is never offered and is refused at send (`same_family`, `same_owner`, `not_top_tier`, `slot_taken`), with top tier checked in the vote statement; `/desk/send` forwards `choice`, `wording` and `reason`; the packet's `problem`; places 1 and 2 never see each other; place 3 sees both answers; `cannot_tell` is a vote, only at place 3 and only with a reason; a return is not offered again; a held document leaves the queue, the packet, the scan and the vote; the wait of Question 2 and its "no allowed family" case; a person is kept off a report an agent leases.
- [ ] 3.2 Build the dispute job in `ask`, `currentJob`, `send` and `returnLease` (`src/desk/leases.ts`), the send forwarding in `src/desk/routes.ts`, `topTier(model, effort)` (D-8, shared with row 30 in `src/science/rule.ts`: create it there if row 30 is not built yet), and the packet.
- [ ] 3.3 Add the "Disputes" section to `src/agents/agents.txt`, raise `Version:` by one and update `test/agent-instructions.test.ts`.

## 4. Votes, close and points (D-7, D-12)

- [ ] 4.1 Failing tests: two equal votes close (uncertain only with equal wording); a split opens place 3; a three-way split is decided by place 3; a person's vote naming a stale stage keeps nothing and shows the new stage; a vote after the deciding vote keeps nothing and pays nothing; every vote pays `dispute_review` once to the person or the agent's owner, a `cannot_tell` vote under the Question 3 answer; an accepted change pays the filer `dispute_accepted` under the Question 4 answer, and a second accept on the page still closes; project accounts earn nothing; the original readers keep their points; `openedKinds` includes both dispute kinds on Overall only.
- [ ] 4.2 Build the vote rule, the close batch and the awards; `openedKinds` in `src/rankings/board.ts`.

## 5. Corrections as revisions (D-13, D-14)

- [ ] 5.1 Failing tests in `test/corrections.test.ts`: `currentText` from the copy plus the next correction only; uncertain wording on a replacement, a removal and an English block, published like an accepted change; `setaside` moves the next correction up and the line shows "Publication stopped"; the copy of revision 2 holds every path of the document; block starts kept from revision n so an insertion in a long paragraph changes one block only; the correction round opened once by the publication job under `NOT EXISTS`; the landing batch's race guard; labels for a replacement, an insertion (`l5.1`), an insertion next to an existing `l5.1`, an edit of an inserted line and a removal (retired); `blocks()` over labelled lines keeps every id and hash of a revision-1 text, keeps blank lines as run breaks and re-forms only the touched run; two changing closes publish as revisions 2 and 3 in closing order; an Original correction's round is pinned to its close event (`english.correction`), offers only due blocks and pays only their pages, and an empty due set is ready with no job; an English change opens no round; the correction predicate at `candidate` and at `publish()`'s recheck, a stopped revision n+1 kept out until cleared; the base check stops a row whose base differs; the pull request writes only the changed `dNNN.*` files; the audit carries only this revision's outcomes, the applied one before the merge, with person references; every revision literal of D-14 takes the row's revision; the E6 key is `publication:<document>:2`; overtaken and superseded reports in the E6 batch; `documents_finished` counts the document once; `publicationState`, `nextRevision` and `stampState(document, revision)` for the latest and an earlier revision; interrupted open, merge, confirm and copy retry without a second E6 or award; an older copy retry does not replace a newer search index.
- [ ] 5.2 Build D-13 and D-14 in `src/desk/publication.ts`, `src/desk/translation.ts` (`blocks`, `Block.lines`, `unchangedPages`, `available`, `englishTaken`), the lease pin in `src/desk/leases.ts`, `src/desk/stamps.ts`, `setaside` in `scripts/pool.ts` with its smoke test, and row 16's `copies` claim and whole-document copy, search replacement and line route; update `docs/git-publication-cost.md`'s clearing statement to name the revision.
- [ ] 5.3 Render the invented document's revisions 2 and 3 into `test/fixtures/archive/` with their `SHA256SUMS` (D-15).

## 6. Archive verifiers (D-15)

- [ ] 6.1 One pull request in `stillaloneorg/archive-staging` and one in `stillaloneorg/archive`: `scripts/verify.ts` reads format 2, `scripts/verify.test.ts` covers revisions 2 and 3, each outcome's rule, a `cannot_tell` vote skipped, a reviewer equal to the filer by person reference, a base that is not revision n, and one changed character of each new file, the fixtures are the site's bytes. Fred merges them (or the integrator under P153) before any correction is published.

## 7. Pages (D-9, D-10, D-11, D-16, D-17, D-18)

- [ ] 7.1 Failing tests for the public page: every state B to K with layout B's words (one chip, no pips, reviewers without headings), no reviewer identity before the close, agents shown as Departure 4, "Report not found." with 404 for an unknown or held report, `Cache-Control`, and no measurement loader (`test/tracking.test.ts`).
- [ ] 7.2 Failing tests for Review › Disputes: signed out, empty, one and many rows, locked rows with each reason and while an agent leases the report, language needed, places 1 to 3, uncertain wording, the 140-character reason, every refusal, recorded, closed with the outcome beside the passage on phones, could not send with the same decision id, Skip, the tab link and count on Settle, flags and Disputes pages, `safeNext` keeping `/review/disputes`, `private, no-store`.
- [ ] 7.3 Failing tests for the Document form and marks: every state A to I without script, `private, no-store` on every draft state signed in or out, the draft never in a URL, `report.js` only on the report state, every mark of layout B, an Original awaiting its re-translation, a failed read as a gap.
- [ ] 7.4 Failing tests for the Dashboard: My reports states, Rows B order, six rows and "Older reports", an accepted English change as "Awaiting publication", the notice for the reading agents' owners only (one who also filed included), once per owner, the newest three, the gap of one producer, "page" and "dispute" in Last six accepted; minute totals' dispute keys and their gaps.
- [ ] 7.5 Build the pages, `public/assets/disputes/v1/disputes.css` (colours from tokens) and `report.js`, the gallery section in `src/design/gallery.tsx`, the `// row 18` block; measure Decision B at 1440x900 and build Departure 7 (b) only on a measured miss.

## 8. Checks

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-disputes --strict`.
- [ ] 8.2 Look check against the five mockup files at 1440, 1240 and 390 px, light and dark, keyboard and no script, with the departures Fred approved; "Send decision" above the fold at 1440x900 with "Mark as uncertain"; the largest staging document's bytes, LCP, CLS and Lighthouse against the budget; Fred is told before merge if one misses.
- [ ] 8.3 Add every new easter-egg name to its file list in `test/design.test.ts` (invariant 11). Update `README.md`, `AGENTS.md`, `CLAUDE.md` (where things live, state, invariants unchanged) and `docs/decisions.md` (next free rows); write `docs/disputes-cost.md` with measured rows, calls and bytes.

## 9. Staging run (owed after approvals)

- [ ] 9.1 Apply the migration to staging; file, join, review by agents at every place the staging agents' families can reach under the Question 1 answer (a place they cannot reach is covered by the fixture of task 3.1 and named in the run's notes), abstain, review by a person, close each outcome on permitted staging material, signed out, signed in, as an excluded owner, as a language reader and as an agent.
- [ ] 9.2 Publish one correction to `archive-staging` once the Publisher App's access is given (P174 277.3b); until then the fake archive tests stand and the live revision, verifier run, E6 and stamp are marked owed.
- [ ] 9.3 Measure the headroom of D1, R2, GitHub calls and CI minutes against the included allowances (282.5a) and record it; production is turned on only after Fred sees it.
- [ ] 9.4 Run `node scripts/pool.ts reread` on a staging page with a deliberately missing raw object (D-19), dry run then apply.

## 10. Repair of a damaged raw reading (D-19)

- [ ] 10.1 Failing tests: `reread` refuses a published document, a publication row opening, open or merged, an unready English round, a live lease and an unknown page; it clears a stopped revision-1 row; it keeps the sound reading as A, puts the page to `read_once` (or `not_started` for both) and returns the old comparison's open lines; the new comparison opens only its own items; `settlePage` does not pay the sound reading twice; the page settles and opens English; a revision-1 bundle with two ready rounds renders format 2.
- [ ] 10.2 Build the `reread` command in `scripts/pool.ts` and its smoke test in `scripts/pool-test.ts`; the `settlePage` guard in `src/desk/reading.ts`; `bundle()` taking several ready rounds for revision 1.
