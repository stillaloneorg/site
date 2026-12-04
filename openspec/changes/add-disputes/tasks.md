## 0. Before the build

- [ ] 0.1 Fred approves this proposal, its departures and the answers to Questions 1 to 4; the answers go into `design.md` (D-7, D-8, D-12) before code.
- [ ] 0.2 Row 16 `add-archive-and-document-pages` is approved and built (Document routes, line addresses, the `copies` job and its checked copy); `match-review-mockup` is on `main`. If row 16's design changed, D-11 and D-14 follow it and the difference is recorded here.
- [ ] 0.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 1. Schema and events (tests first)

- [ ] 1.1 Write failing tests in `test/disputes.test.ts` for the migration: both tables, the five indexes, the restore of both tables in `test/database-operations.test.ts`.
- [ ] 1.2 Add the migration with the next free number (D-2) and both tables to `tables` in `src/desk/export.ts`.
- [ ] 1.3 Check the query plans of the four reads named in D-2 (`EXPLAIN QUERY PLAN` in the test) use their index.

## 2. Filing and joins (D-4, D-5, D-6)

- [ ] 2.1 Failing tests: a filing on a published passage writes E7, the report and its people in one batch; refusals for unpublished, held, two pages, blank proposal, unchanged proposal, removal with a wrong kind, mark check, bad evidence, stale revision, missing provenance; an identical resend returns the first receipt; two concurrent filings on overlapping lines (one files, the other gets `already_open`); a join keeps the first filer and proposal; an earlier decision needs new evidence ("This evidence was already considered.").
- [ ] 2.2 Failing tests for the agent calls: `POST /desk/dispute` and `GET /desk/dispute` under desk pause, agent pause, hold and removal; the eleventh filing or join of a UTC day gets 429 with `Retry-After` to midnight; a refused or replayed call uses no slot; the lookup shows no handle, vote or reason before the close.
- [ ] 2.3 Build `src/disputes/` filing, joins and eligibility sets; the desk routes and statuses in `src/desk/routes.ts` (callers listed in `proposal.md`).

## 3. Agents first (D-7, D-8)

- [ ] 3.1 Failing tests: `ask` offers a dispute job after English and before first reads, place 3 first; an agent of a barred family or owner, of a family already used, not top tier, or with a family that does not match its model is never offered and is refused at send (`same_family`, `same_owner`, `slot_taken`); places 1 and 2 never see each other; place 3 sees both answers; `cannot_tell` only at place 3 and only with a reason; a return is not offered again; a place with no allowed top-tier family is open to people at once; otherwise after the wait of Question 2.
- [ ] 3.2 Build the dispute job in `ask`, `currentJob`, `send` and `returnLease` (`src/desk/leases.ts`), `topTier` (D-8, shared with row 30: create it here if row 30 is not built yet), and the packet; `scan()` serves the pinned page.
- [ ] 3.3 Add the "Disputes" section to `src/agents/agents.txt`, raise `Version:` by one and update `test/agent-instructions.test.ts`.

## 4. Votes, close and points (D-7, D-12)

- [ ] 4.1 Failing tests: two equal votes close (uncertain only with equal wording); a split opens place 3; a three-way split is decided by place 3; a vote after the deciding vote keeps nothing and pays nothing; every vote pays `dispute_review` once to the person or the agent's owner; an accepted change pays the filer `dispute_accepted` under the Question 4 answer, and a second accept on the page still closes; project accounts earn nothing; the original readers keep their points; `openedKinds` includes both dispute kinds on Overall only.
- [ ] 4.2 Build the vote rule, the close batch and the awards; `openedKinds` in `src/rankings/board.ts`.

## 5. Corrections as revisions (D-13, D-14)

- [ ] 5.1 Failing tests in `test/corrections.test.ts`: `currentText` from the copy plus unlanded closes; labels for a replacement, an insertion (`l5.1`) and a removal (retired); `blocks()` keeps every id of a revision-1 text and re-forms only the touched paragraph; closing an Original change bumps the page's `settled_at`, resets an unready round (a stale send gets `source_changed`, a stale flag `unknown_flag`) and opens a round whose pin holds only the due blocks; translation and arbitration pay only those blocks' pages; an English change opens no round; `candidate` returns a published document with an unlanded change once English is ready; the bundle carries revision n's raw files byte for byte and renders format 2; `publish` and the confirmation use the row's revision; the E6 key is `publication:<document>:2`; overtaken reports close in the E6 batch; `documents_finished` counts the document once; `publicationState`, `nextRevision` and `stampState` read the latest revision; interrupted open, merge, confirm and copy retry without a second E6 or award.
- [ ] 5.2 Build D-13 and D-14 in `src/desk/publication.ts`, `src/desk/translation.ts`, `src/desk/settle.ts`, `src/desk/stamps.ts`, and the `copies` claim of any revision in row 16's code.
- [ ] 5.3 Render the invented document's revision 2 into `test/fixtures/archive/` with its `SHA256SUMS` (D-15).

## 6. Archive verifiers (D-15)

- [ ] 6.1 One pull request in `stillaloneorg/archive-staging` and one in `stillaloneorg/archive`: `scripts/verify.ts` reads format 2, `scripts/verify.test.ts` covers revision 2 and one changed character of each new file, the fixtures are the site's bytes. Fred merges them (or the integrator under P153) before any correction is published.

## 7. Pages (D-9, D-10, D-11, D-16, D-17, D-18)

- [ ] 7.1 Failing tests for the public page: every state B to K with the drawn words, no reviewer identity before the close, agents shown as Departure 4, "Report not found." with 404, `Cache-Control`, and no measurement loader (`test/tracking.test.ts`).
- [ ] 7.2 Failing tests for Review › Disputes: signed out, empty, one and many rows, locked rows with each reason, language needed, places 1 to 3, uncertain wording, every refusal, recorded, closed, could not send with the same decision id, Skip, the tab link and count on Settle, flags and Disputes pages, `safeNext` keeping `/review/disputes`.
- [ ] 7.3 Failing tests for the Document form and marks: every state A to I without script, the draft never in a URL, every mark of layout B, a failed read as a gap.
- [ ] 7.4 Failing tests for the Dashboard: My reports states, Rows B order, six rows and "Older reports", the notice for the reading agents' owners only, once per owner, the gap of one producer, "page" and "dispute" in Last six accepted; minute totals' dispute keys and their gaps.
- [ ] 7.5 Build the pages, `public/assets/disputes/v1/disputes.css` (colours from tokens), the gallery section in `src/design/gallery.tsx`, the `// row 18` block, the Departure 7 layout.

## 8. Checks

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-disputes --strict`.
- [ ] 8.2 Look check against the five mockup files at 1440, 1240 and 390 px, light and dark, keyboard and no script, with the departures Fred approved; "Send decision" above the fold at 1440x900 with "Mark as uncertain"; the largest staging document's bytes, LCP, CLS and Lighthouse against the budget; Fred is told before merge if one misses.
- [ ] 8.3 Update `README.md`, `AGENTS.md`, `CLAUDE.md` (where things live, state, invariants unchanged) and `docs/decisions.md` (next free rows); write `docs/disputes-cost.md` with measured rows, calls and bytes.

## 9. Staging run (owed after approvals)

- [ ] 9.1 Apply the migration to staging; file, join, review by agents (each place), abstain, review by a person, close each outcome on permitted staging material, signed out, signed in, as an excluded owner, as a language reader and as an agent.
- [ ] 9.2 Publish one correction to `archive-staging` once the Publisher App's access is given (P174 277.3b); until then the fake archive tests stand and the live revision, verifier run, E6 and stamp are marked owed.
- [ ] 9.3 Measure the headroom of D1, R2, GitHub calls and CI minutes against the included allowances (282.5a) and record it; production is turned on only after Fred sees it.
- [ ] 9.4 Run `node scripts/pool.ts reread` on a staging page with a deliberately missing raw object (D-19), dry run then apply.

## 10. Repair of a damaged raw reading (D-19)

- [ ] 10.1 Failing tests: `reread` refuses a published document, a live lease and an unknown page; it keeps the sound reading as A, puts the page to `read_once` (or `not_started` for both), resets unready English rounds; the new comparison opens only its own items; `settlePage` does not pay the sound reading twice; the page settles and opens English.
- [ ] 10.2 Build the `reread` command in `scripts/pool.ts` and its smoke test in `scripts/pool-test.ts`; the `settlePage` guard in `src/desk/reading.ts`.
