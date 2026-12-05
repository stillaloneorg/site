## 1. Badges and reads (tests first)

- [x] 1.1 Tests in `test/profiles.test.ts` (Vitest in the Workers pool; awards through `recordReading` and `decideLine` in `src/desk/reading.ts`, holds through `setHold`; times passed as `at`):
  - "Accepted pages cross each badge threshold once; held, replayed and project reads add nothing": a held threshold row with a later qualifying row moves the date; a manual agent hold (`src/desk/pool.ts`) changes no badge; the Dashboard notice applies the same eligibility.
  - "UTC booking and release preserve the season; no test scores enter either view": the late-settlement case; Three seasons; Founding volunteer with `launchDate` unset, set mid-month, and on a staging database.
  - "Below-cutoff handles, points and named places agree with Rankings": the card's place and points equal `placing()` and the boards at one observation; equal best places name every tied board; contest rows earn no badge; a project account gets no badge notice and sees only the Account part; `placed`, `no_place`, `unknown` and `unavailable` each map as D-4 says, for month and all time from one `at` and one `kept`.
- [x] 1.2 The migration (next free number): the columns and the `people(handle)` index of D-3; `EXPLAIN QUERY PLAN` and timing of the badge reads for a person with 10,000 awards, recorded; a ledger index only if they need it.
- [x] 1.3 `src/profiles/badges.ts` (D-7) and the reads of D-2 and D-8.

## 2. Pages and downloads

- [x] 2.1 Tests:
  - "Verified zero, unknown handle and unavailable source give different pages"; a deleted handle, a project handle and a project account's earlier handle answer 404, downloads too.
  - "Only the signed-in owner can edit; either sign-in returns to the editor".
  - "Legacy defaults, field limits, link validation, concurrent edits and origin checks hold": two tabs changing different switches; a deletion between `requirePerson` and the save writes nothing; site sign-in, pairing and OAuth paths refused as links; two sign-ups for the same handle still answer "handle taken".
  - "Switches suppress data in HTML and both downloads; live visibility is independent": each switch against visitor HTML, owner view, accessible text and tables, links and both SVG files; the editor's inputs, errors and signed-in shell carry `data-private=""` (decision 181).
  - "Both cards show the empty finished-work state while the record lists accepted ledger work".
  - "Downloaded images open offline and honour privacy; deletion removes the card and preserves credit".
  - No email, score, internal id or bio in downloads; escaped text; no page script; cache headers; no token name (`--…`) and no easter-egg name in either SVG; a failed token-sheet, badge or board read gives 503 for both downloads.
- [x] 2.2 `src/profiles/` page, editor, card and downloads (D-1, D-4 to D-9), one `// row 21` block in `src/index.tsx`.
- [x] 2.3 `src/accounts/session.ts` `safeNext`: `/account`. `src/desk/people.ts` `deleteAccount`: clear `line` and `links`; run every test file that calls it.
- [x] 2.4 `src/design/shell.tsx` avatar menu and its expectation in `test/design.test.ts` (D-10).
- [x] 2.5 `src/rankings/page.tsx` handle links (People view only, the finder on `no_place` too) and their test; `src/dashboard/page.tsx` badge notice and its test (D-10).
- [x] 2.6 `public/assets/profiles/v1/profiles.css` from tokens; record raw and gzipped bytes and the bytes of each download.
- [x] 2.7 `test/agent-pairing.test.ts`: its scan of pages holding guarded forms ("No page holding a guarded form sends no-referrer") visits `/account` and reaches both new POST routes.
- [x] 2.8 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 2.9 (Owed: row 20 is not on `main`; this build is the first of the two to merge, so the second does this.) Second of rows 20 and 21 to merge: add and check roster links to profiles, the profile's team chip, `/account` and `/account/team` both served, the tab names "Profile", "Team" and "Account" linked on both pages, the sign-in returns in `safeNext` (row 21's `/account`; row 20's `/account/team`, `/join` and `/team/<id>`), distinct migration numbers, both `deleteAccount` changes in one batch, both sets of Rankings links, both Dashboard notice producers (badges; team requests) each failing apart, both sets of pages in the route scan of `test/agent-pairing.test.ts`; run the full suite on the combined result.
- [ ] 2.10 (Drafted; the words are in the pull request for @fredestante before merge.) The words that speak directly to a volunteer are drafted under P140 and shown to the owner before the build ships them: the profile's and card's empty states, the badge notice, the card's lines, the editor's hints, switch labels and the line after a save (errors a person must act on and figures stay plain).

## 3. Checks before the pull request

- [x] 3.1 `npm run typecheck`, `npm test`; local Lighthouse (mobile, throttled) on `/@handle` and `/account`: score, LCP, CLS, requests, bytes, page JavaScript (expected 0); bytes of each download.
- [ ] 3.2 (Owed: no staging deploy from this build.) Staging: new, active, deleted and unavailable profiles as visitor and owner at 1440, 1024 and 390 px in both themes; keyboard, no JavaScript, sign-in return, switch changes, both downloads opened offline; rows read per view for a busy owner. Captures outside Git.
- [x] 3.3 Knowledge layer: `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`; tell the integrator to add the stamp motifs to the easter-egg list and to open the Season top ten follow-up (D-13), due before 00:00 UTC on the 3rd of the month after the launch month.
- [ ] 3.4 (Follow-up, P267 "384.1a"; not this change.) A small change adds the Bilingual and Collection finished badges. Contest work earns no badge (P267 "384.2a", confirmed; D-7).
