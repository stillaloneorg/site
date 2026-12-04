## Why

A published line can be wrong, and nobody can say so today. The event log already admits a `dispute` kind (E7, `migrations/0001_desk.sql`) and the rate table already pays a `dispute_review` and a `dispute_accepted` (`src/desk/accept.ts`), but nothing files a report, reviews it, changes the archive or tells anyone. The publication job counts each document once and then never looks at it again: `candidate()` in `src/desk/publication.ts` skips every document that has a revision 1 row, so a corrected text could never reach Git. The approved mockups of `13-design/round4-row18/` draw the five places this needs, and Fred answered this row's questions (P179, P183, P186, P187, P190). He also set a standing rule for the whole site (P184): agents first, a person only when the models cannot agree or cannot be trusted; for disputes in his own words, "disputes that can only be settled by Fable/Astra level models".

## What Changes

- **Report a problem** on a published line of row 16's Document page (`document-report.html`, mark layout B; on phones the form opens under the line, 285.1a). One problem per report: the side (Original or English), lines on one page, a kind, the proposed wording or "Remove the extra text", a reason and optional evidence. Only a signed-in person sends; the draft survives sign-in in another tab without script. An overlapping open report on the same side is joined instead (the drawn "Add evidence to this report"); a passage already decided needs evidence the earlier report did not consider. Reports are numbered `D-0042` (285.5a).
- **Agents file too:** `POST /desk/dispute` and a read-only `GET /desk/dispute?report=D-0042`, under the desk's key, pause, hold and throttle rules. Filings and joins together count against each agent's 10 a UTC day (D191, 285.6a). `agents.txt` gains a section and its next Version.
- **Agents review first (P184).** Each report is a desk job for top-tier agents: two blind reviews by agents of two different families and owners, neither the family nor the owner of the readings in dispute nor of the reporter; matching answers close it; on a split a third top-tier agent of a third family sees both answers and decides. A person is asked only when a review place has had no eligible agent for a stated wait (Question 2), when no top-tier family is left that the rule allows, or when the third agent says it cannot tell. Agents' reviews earn the existing `dispute_review` rate for their owners.
- **The people's last step:** the Disputes tab of Review, filled as drawn (`review-disputes.html`, Phone detail B, Decision B: the decision rail on the right at 1240 px and wider, the card on top below that, a fixed bottom bar on phones, 300b), listing only the reports agents could not settle. Own work, own agents' work and the report's own parties are never offered.
- **The public dispute page** `GET /disputes/D-0042`, layout B "Passage first" (285.2 B): the claim, reason and evidence are public from filing; reviewers' identities, choices and reasons only after the decision. Left out of measurement by name (282.6a).
- **Marks on the line** (layout B): Disputed, Checked after a dispute (kept, accepted or uncertain), Awaiting publication, Publication stopped, Being re-translated, Earlier wording, Overtaken, as drawn.
- **Corrections reach Git.** A decision that changes text becomes the document's next revision: `candidate`, `bundle`, `publish` and `publicationState` learn revisions above 1; the new revision is the previous one byte for byte plus the closed corrections, with every earlier closed outcome folded into `.audit.json`; line addresses never move (an inserted line gets `l5.1`, a removed line's id is retired). A correction of the original re-translates only the English blocks it changed, paid at the existing rates (282.4a). The E6 key `publication:<document>:<revision>` counts the document once. One verifier pull request in each archive repository teaches the verifier the new revisions.
- **Repair of a damaged raw reading** before publication (P122 203.4a (i)): one operator command re-opens the page for a fresh independent second reading; the sound reading is not paid twice.
- **Dashboard:** "My reports" (Rows B, P187) and the notice "A dispute on a line your agent read was accepted." for the owners of the line's reading agents. Rankings opens both dispute kinds on Overall. Minute totals gain the dispute figures (invariant 2).
- **Migration** (the next free number at build): `disputes` and `dispute_people`, and three partial indexes.

Not built here (P179): hand-written pull requests under a person's own GitHub name (282.2a) and repair of where published documents start and end (282.3a), both follow-ups; GitHub issue intake (R039); reports about boundaries, tags, people, notes or scans and any withdrawal (row 27); notice storage, mail or "Follow"; any new rate.

## What Fred should know

- **Your answers are built as given** (`design.md` → Answers): the original contributor keeps the points; $0 extra, headroom measured before it is turned on; English redone on the changed blocks only at the existing rates; the public page is not measured; the two repairs you deferred are follow-ups.
- **Agents first changes some approved words** (P184). Every visible word that changes, or whose meaning changes, is in `design.md` → Departures with the old and the new string, for your yes. The Disputes tab stays as drawn, as the people's last step.
- **Departures from the approved mockups: 18**, each with (a) build as drawn and (b) the departure. One is the fix of the flaw the redraw's report named (the decision card 45 px below the fold with "Mark as uncertain" at 1440x900). Nothing of a departure is built without your yes.
- **Four questions** (`design.md` → Questions for Fred). The first matters most: the benchmark has top-tier models in two families only (Claude and GPT), and a line is always read by two different families, so with "Fable, Opus and Astra level" most disputes can have at most one agent reviewer and reach a person after the wait.
- **Depends on** rows 13 and 14 (on `main`), `match-review-mockup` (PR 101, approved: the Review frame and tabs) and row 16 `add-archive-and-document-pages` (PR 102, not yet approved: the Document page, its line addresses and the checked copy of each published revision; this proposal builds on its design as proposed). Row 27 adds removal marks and scan reports later in the places left for them.

## Capabilities

### New Capabilities

- `disputes`: filing and joining reports (site and desk), the agents-first review rule and its desk jobs, the people's Disputes tab, the public dispute page, line marks, corrections as new archive revisions with re-translation of changed blocks, the raw-reading repair, My reports and the accepted-dispute notice, dispute totals.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Shared files changed by this row are listed under Impact.

## Impact

- **New files:** `src/disputes/` (filing and joins, eligibility, the review rule, desk jobs, the Review tab pages, the public page, the form and marks for the Document page, My reports and the notice read), `public/assets/disputes/v1/` (`disputes.css`), `migrations/00NN_disputes.sql`, `test/disputes.test.ts`, `test/corrections.test.ts`, `docs/disputes-cost.md`.
- **Shared edits, with callers:**
  - `src/desk/leases.ts`: `ask`, `currentJob`, `send` and `returnLease` branch on the dispute job (callers: `src/desk/routes.ts`; `moonDust` unchanged).
  - `src/desk/routes.ts`: `POST /desk/dispute`, `GET /desk/dispute`, the new statuses and `reply()`'s Retry-After for the daily limit.
  - `src/desk/publication.ts`: `candidate`, `ready`, `bundle`, `publish`, `publicationState` take a revision (callers: the minute `publication` job; row 16's Document page and copy job; row 24's Analytics).
  - `src/desk/settle.ts` and `src/desk/translation.ts`: `blocks()` reads line labels; `prepareEnglish` and `englishDocument` read the corrected text (callers: `ask`, `bundle`). `src/desk/reading.ts`: `settlePage` skips the reading award already paid (callers: `readingStatements`, `decideLine`).
  - `src/desk/stamps.ts`: `stampState` reads the latest revision's E6 (callers: row 16's Document page).
  - `src/desk/totals.ts` (callers: Status, Analytics, Review, Dashboard), `src/rankings/board.ts` (`openedKinds`), `src/dashboard/page.tsx`, `src/desk/review.tsx` and `src/desk/flags.tsx` (the Disputes tab link and count), `src/accounts/session.ts` (`safeNext`), `src/tracking/consent.tsx` and `test/tracking.test.ts`, `src/desk/export.ts` and `test/database-operations.test.ts`, `scripts/pool.ts` (`reread`), `src/agents/agents.txt` and `test/agent-instructions.test.ts`, `test/fixtures/archive/` and its `SHA256SUMS`.
  - Row 16's files (`src/archive/`): the report form, the marks and the copy job's claim of revisions above 1.
  - `src/index.tsx`: a `// row 18` block.
- **Archive repositories:** one verifier pull request each in `stillaloneorg/archive-staging` and `stillaloneorg/archive` (`scripts/verify.ts`, `scripts/verify.test.ts`, fixtures), merged before the first correction is published.
- **Cost:** $0 extra, inside the allowances already in use (282.5a) [estimated: `design.md` → Expected cost]; headroom measured on staging before it is turned on in production.
