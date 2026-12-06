## Why

Row 31 (`add-contest-scorer` in `stillaloneorg/contests`, approved and merged into its base on 2026-12-02) designs a sealed scorer for one frozen kit, but nothing lets a volunteer enter a program, follow it, or see a weekly result. Decision 56 fixes the shape: a detector entry gets a practice score at once, and a weekly round on fresh hidden data is the official ranking. Decision 188 makes an entry a pull request to the contest's repository. The approved mockup `13-design/round4-row32/contest-a.html` (layout A "Round first", P183 "288.1a") draws the one page a person needs: the round's phase and close, the entries, the standings, their own entries, the candidates sent for checking, past rounds, how to enter, and the kit and rules. Fred answered this row's questions with the suggested option on each (P183 "288.1a 288.2a 288.3a 288.4a"), then the proposal's four questions and departures (P205 "311.1a to 311.5a") and the timing of round 1 (P207 "313a").

## What Changes

- **The contest page `/contests/<project>`**, built as drawn in layout A: breadcrumb, header, round strip, Standings (once scored), Entries, Your entries, Candidates for checking, Past rounds, How to enter, Kit and rules. Server HTML, readable and usable without scripts. A past round opens with `?round=N`; a public author's history with `?author=<GitHub user id>`.
- **Round files in `stillaloneorg/contests`** (named in `design.md` D-2): one round file per weekly round, one entry file per pull request, one delivery file per real-data batch, written by Fred's local tools and merged by Fred. The site imports them only from commits Fred merged.
- **Receipts observed by the site**: while a contest is open, the minute job reads the contest repository's pull requests through the existing Publisher App (288.2a) and appends an observation whenever a head or state changes; a revision's receipt is the first observation of its head, so nothing typed or edited on GitHub can make a late push early. An idle minute with no contest makes no GitHub call.
- **Round 1 announced before it opens (313a)**: at launch the first contest's page is live with the kit, the rules and practice scoring and says "Coming in a few days" with no date; Fred opens round 1 with `rounds.py open` when he judges the traction right; nothing opens by a timer.
- **The weekly round**: half-open weekly windows ending at the close (Sunday 23:59 UTC by default, 288.4a); the freeze takes each pull request's last revision observed before the close, admitted only if its approved review matches it and records every received pull request and its outcome in Git; Fred's sealed scoring with row 31's tools compares every challenger with the round's incumbent, the kit's own incumbent included, and with the kit incumbent when a champion does not score on the set (311.4a); a copy of another author's program is not admitted and a tie at the top goes to the earliest receipt (311.3a); the official result is reduced to row 31's public subset (D-13), and standings are derived from it in the same file.
- **Practice scores**: on receipt, Fred starts row 31's agent review and then a practice run on public practice data with public injections; the result goes into the entry file (288.3a).
- **Events**: one E2 `work`/`contest` per admitted frozen entry with its program hash and no linked person (rate 0, no ledger row, no points); E8 `round` for opened, frozen, published and corrected.
- **Candidates for checking**: the champion's run on an authorised real-data batch is recorded with its counts; the section shows "Waiting for the checking queue." until row 30's intake exists.
- **Home, Work and Docs**: the contest parts of row 23's science slots once row 23 is on `main`, the Docs paragraph's four states, and a contest-entry section in `src/agents/agents.txt`.
- **Migration** (the next free number): the contest mirror, the pull request observations, authors and cursor tables.

Not built here: any scorer, kit or private preparation (row 31); the first public kit (`add-radio-pulses-kit` in `contests`, 311.1a); checking decisions and their queue (row 30); a `contests-staging` repository; any points, badge or board for contests.

## What Fred should know

- **Your answers are built as given** (`design.md` → Answers): layout A, results through the Publisher App, you start practice on your machine after each agent review, every bundled default as suggested, and 311.1a to 311.5a and 313a.
- **Agent-first (P184)**: no step of this change asks a person to judge anything. Entry review is row 31's agent; scoring, replay and publication are mechanical runs; checking goes to row 30's agents. What stays a person's, and why, is in `design.md` → "Agent-first (P184)". One visible sentence changes (Departure 1).
- **Departures from the approved mockup: 6** (`design.md` → Departures): 1 to 4 as you approved them (311.5a); 5, the "Coming in a few days" state built from drawn parts (313a), whose tag "Practice open" and line "Entries made now get a practice score and can enter round 1 when it opens." are new words for your yes; 6, the drawn "Qualifying challengers tied." line is no longer reached under 311.3a.
- **No open question.** Round size is measured by each kit change (311.2a); copies are refused and a top tie goes to the earliest entry, amending Q4a (311.3a); a champion that fails is replaced by the kit baseline for comparison (311.4a).
- **Your steps, all free**: add `contests` to the Publisher App's installation once (288.2a); before launch, turn on GitHub's "Require contributors to sign off on web-based commits" for `contests` and make it public (decisions 213, 214); name the project's GitHub account for project entries. Per entry about 10 to 15 minutes and per week about 20 to 30 minutes hands-on, plus 3.5 to 5 machine hours per round of 20 units with replay and 1 to 1.6 hours per further entry before replay, about as much again with it [estimated: row 31 design D-14, not measured on the scoring machine]. Publication to `contests` `main` stays yours, and so does opening round 1: `python3 tools/rounds.py open <project>` on your Mac, then merge its pull request (313a).
- **Launch depends on** `add-radio-pulses-kit` (311.1a), the radio pulses kit's own change in `contests`, before the launch rehearsal.
- **Depends on** row 31's build (its tools and `result.v1`), row 23's build (`add-home-and-work`, approved, not built: the Home and Work slots and the copy script `static-pages/v2/pages.js`), and row 30 (`add-checking-engine`, proposal being written: the checking queue). The site part builds and tests on fixtures before any of them lands.

## Capabilities

### New Capabilities

- `contest-rounds`: the contest page and its states; round, entry and delivery files and their import; receipts from pull request data; the weekly round, freeze, practice and publication rules; standings and the champion; contest events; the Home, Work and Docs contest parts; agent instructions for entering.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Shared files changed by this row are listed under Impact.

## Impact

- **New site files:** `src/contests/` (`github.ts`, `page.tsx`, `read.ts`, `sync.ts`, `validate.ts`), `scripts/contest-receipts.ts`, `public/assets/contests/v1/contests.css`, `migrations/00NN_contest_rounds.sql`, `test/contests.test.ts`, `test/fixtures/contests/`, `docs/contest-rounds-cost.md`.
- **New `contests` files** (built in `contests` after row 31's build is merged): `tools/rounds.py`, `tools/public.py`, `tests/test_rounds.py`, `docs/round-runbook.md`, `rounds/project-accounts.json`; data under `rounds/<project>/`; edits to `CONTRIBUTING.md`, `.github/pull_request_template.md` and each kit's `RULES.md` entry location.
- **Shared site edits, with callers:**
  - `src/index.tsx`: a `// row 32` route block; the contest job in the minute case of the `// row 03` block, after the registry sync.
  - `src/registry/github.ts`: `registryClient` takes `{repository, folder}` (caller: `syncRegistry`, which passes `repositoryFor(environment)` and `projects`); `src/registry/sync.ts` exports `firstParents` (new caller: the contest job).
  - `src/desk/jobs.ts`: the job name `contests` (caller: the scheduled handler).
  - `src/desk/export.ts`: the new tables in `tables` (caller: the nightly export; `test/database-operations.test.ts`).
  - `src/tracking/consent.tsx`: `/contests` in the left-out paths (callers: the measurement middleware, `test/tracking.test.ts`).
  - `src/pages/docs.tsx`: the detector-contest item.
  - `src/agents/agents.txt` (`Version:` raised by one) and `src/agents/instructions.ts` if it carries the version, `test/agent-instructions.test.ts`.
  - `src/design/gallery.tsx`: the contest states (caller: the staging gallery route).
  - Row 23's Home and Work modules, once built: the contest parts of the science slots.
- **Pages:** one new page; no new script; every page stays within the budget (`design.md` → Performance).
- **Cost:** $0 in new services [estimated: `design.md` → Expected cost].
