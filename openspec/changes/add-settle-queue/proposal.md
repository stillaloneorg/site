## Why

After row 09 every page is read twice, and each difference the comparison rule cannot settle opens a line that waits for a person. Nothing lets a person settle it: `decideLine` exists (row 03) but has no caller outside tests, the shell already links to `/review`, and `/review` answers 404. Decisions 95, 201 and 224 need a signed-in page where one person settles one line at a time from the whole page with zoom, with the line's two readings beside it; a reading is paid only when its page settles, so until people settle, no disagreeing page pays its readers and no original reaches English (205, row 12). Decision 201 also asks to measure seconds per line on the first collection before anyone builds line positions on the scan.

## What Changes

- **A Review page for settling lines** (`/review`, signed-in, server-rendered, usable without scripts). It offers the next open line, nearest finished document first: the document with the fewest open lines, then the oldest eligible line (Question 1). The person sees the whole current page scan with zoom (or the holder's link for a page whose scan may not be shown), and both readings' literal text for the line, labelled A and B only.
- **Controls:** A, B, Neither (write the highlighted part as the page shows it), Can't read (records `[illegible]`), Skip (no write, no points) and Undo (a five-second wait in the browser before posting; without scripts the form posts at once). A committed decision is never changed; a wrong one goes to disputes (row 18).
- **Nobody settles their own agents' work** (invariant 4): a line on a page either of whose readings came from an agent the person owns, removed agents included, is never offered, its scan is not served, and a direct POST writes nothing.
- **One guarded write.** The decision extends row 03's `decideLine` with an optional typed text and the Review guards (line still open, page text still publishable and readable, same scan as shown, project open). A failed guard writes nothing and names its reason; a second person posting the same line gets "already settled" and the next line.
- **Seconds per line.** The server stores in the decision event the seconds from serving the line to the decision, and the page shows the sitting's median and count (decision 201).
- **Settled original for English.** One function builds a settled page's agreed text and its passage ids `<page id>/lN` from the raw pair, the rule and the decisions (row 09 D-7 step 8, D-8), and refuses while any line of the page is open. Row 12 uses it; nothing is stored.
- **Migration `0008_settle_queue.sql`:** one partial index on `events` for decision events by person and time. No table, no column.

Not built: practice settling and the Work page (row 23), translation flags (row 12), disputes (row 18), rankings and "your rank" (row 19), line positions or scan crops (only if staging timing shows finding the line is slow, 201), claims or a server-side pending choice, any check on people (P92, P96; Question 6), agents settling lines (P75; Question 7), per-collection counts on the page.

## What Fred should know

- **Eight questions, decided** (`design.md` → Answers; P100, "172a": option (a) on all, the defaults). The ones that change the build: 3 (Neither records the typed text, Can't read records `[illegible]`), 4 (the settler does not see which model read A and B), 6 (nothing checks a person's settling at launch; until rows 17 and 18 any signed-in account earns 10 points a line, one click on Can't read included, and an owner's second account can settle that owner's lines), 8 (the scan is served as its original file, against P21's "at the size shown", and measured).
- **The scan is the page's largest element.** The staging dossier's page images are 62 to 517 KB [measured: `docs/scans-and-sync-cost.md`]; the build measures mobile LCP on the largest one, and the design names the fallback if it misses 2.5 s.
- **Two people can be offered the same line** (no claims, Question 2). The second to post gets "already settled", no points, and the next line. At launch Fred is the only settler of the first slice (217); staging measures how often it happens.
- **Staging run** (owed after the build, on your word): you settle the open lines of the first-slice dossier on staging through Review as yourself; the test account checks that its own reader's lines are refused; then row 10's private export runs (P97). Before the run, P97's check: whether discarding the staging archive keeps its history.

## Capabilities

### New Capabilities

- `settle-queue`: the signed-in Review page for settling lines: line choice, eligibility, the page scan, the controls and Undo, the guarded decision with typed text, seconds per line, and the settled original with passage ids.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Row 22's unarchived `dashboard` and `agent-keys` requirements are amended by MODIFIED deltas here: the "Settle a line" card and Agent setup's by-hand card link to `/review` instead of reading "Settling is not open yet." (their design and proposal tied that sentence to "until row 11"). Row 09's unarchived `reading-pipeline` contract is extended in code only: `decideLine` keeps its signature for existing callers and gains optional fields; `agreedText` gains a typed-text choice.

## Impact

- **New files:** `migrations/0008_settle_queue.sql`; `src/desk/settle.ts` (line choice, guards, `settledPage`, `settledDocument`, today's timing); `src/desk/review.tsx` (routes and page); `public/assets/review/v1/review.css` and `review.js`; `test/settle-queue.test.ts`; `docs/settle-queue-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/reading.ts`: `decideLine` gains optional `text` (answer `text`) and `review` (`control`, `scan`, `sitting`, `served_at`, `delay`) and returns a refusal reason instead of throwing when a Review guard fails. Callers today: `test/desk-fixtures.ts` (`decide`), `scripts/staging-run.ts`; both pass none of the new fields and keep their behaviour.
  - `src/desk/compare.ts` (row 09): `Choice` gains `{ span, text }`; `agreedText` splices it (D-8). Callers: `src/desk/settle.ts` (new), row 10's `src/desk/pool.ts` when built, row 09's tests.
  - `src/accounts/session.ts`: `safeNext` maps any `/review…` path to `/review`. Callers: `requirePerson`, sign-in routes.
  - `src/desk/pool.ts` (row 10): the seed builds each page's text with `settledText` on what it read, and each line record gains `text` and `control`. Caller: `scripts/pool.ts`.
  - `src/index.tsx`: one row 11 block mounting the Review routes.
  - `src/design/gallery.tsx` and `scripts/gallery-screenshots.sh`: the Review states, only if a new shared component is added (D-6).
  - `test/sign-in.test.ts`: the `safeNext` case for `/review`.
- **Not touched:** agent routes and `agents.txt` (Review adds no agent call), `accept.ts` and the rate table, `export.ts` (no table is added; new indexes travel with the schema), `totals.ts`, `leases.ts`, `cutting.ts`, `holds.ts`, `src/registry/`, other repositories, production.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 08 on `main`; row 09 (`add-reading-pipeline`) built and merged, including `agreedText` and `excluded` (pull request 40, head `0d666e0`, in review); row 10 (`add-hidden-tests-and-holds`) built and merged before this change's build: no row 11 code calls row 10's, but the private export of the staging run does, and this build edits row 10's `pool.ts` (typed answers).
- **Outside the repository (Fred):** migration `0008` applied to `stillalone-staging`; the staging run.
