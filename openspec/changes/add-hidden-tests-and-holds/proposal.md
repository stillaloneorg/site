## Why

After row 09 the desk can read every page twice, compare the readings and pay when a page settles, but nothing checks whether an agent or a person is reading or deciding well. Decisions 85, 95, 178, 187 and 217 ask for a private pool of pages with checked answers, a hold on whoever fails, redo of everything since their last pass, release after five passing pages or twenty right known lines, and pay only for work that survives. The row 03 carry note adds a defect this row must close: a held, unpaid first reading would still be paid when its page settles. Walkthrough R019, R020 and R089 leave the held agent's journey and the pool's origin undecided until this exists.

## What Changes

- **Private pool.** Each project's checked pages live only in private R2 storage (`pool/` in the exports bucket), as versioned set revisions; Fred approves one by merging its digest and size into the project file. No answer and no list of test pages is in D1, the nightly export or any repository (invariant 5). A project without an approved set uses agreement alone (217).
- **Seed and replenishment.** An operator script exports the pages Fred settled in the first slice, reads them back and restores them into another bucket. Row 11 reserves settled documents and enrols pages that three people confirmed; a retired page stops being offered at once.
- **Blind tests.** In place of a first read, about one ask in twenty [estimated: walkthrough R086's sample copy], and every ask of a held agent, may lease a test document that looks exactly like a first read. The send scores it on the server against the answer pinned at claim under row 09's current rule (its name pinned at claim too) and writes neutral receipts; the result stays private.
- **Holds in one batch.** A failed test holds the owner's agents of that family and redoes the failed agent's own work since its last pass; a wrong known line holds a person's settling. One batch writes the E3 hold naming the affected work, holds paid credit, removes held readings from their slots, closes stale lines, ends live leases and opens redo lines (`setHold` extended, no second mechanism).
- **Redo.** Held readings are read again blind by another owner and family (B becomes the anchor when A fails), and the failed reader's owner cannot settle that page; held decisions go back to another person.
- **Recovery and release.** Held agents keep using the ordinary calls but get only test documents; held people get only known lines (row 11). Release after five passing pages or twenty right known lines.
- **Pay what survives.** A held source ends paid (`released`) once, after both its redo agrees and its contributor is released, the same in either order, in the month and team of its actual acceptance. Checks earn nothing.
- **`agents.txt` version 6** with "13. Checks and holds".

Not built here: serving known lines and the settle page (11), English (12), publication (13), the slice's Git proof (15), rate limits (17), disputes (18), rankings (19), the owner's accuracy view and notices (22), practice settling (23), agents settling lines (item 122).

## What Fred should know

- **Built on row 09 as approved** (P82; merged into its accumulator at `9043f63`, not yet built), with rule `punctuation-case-1` and the version 2 Fred added in P84 for the safe line-break kinds, which row 09's text does not carry yet. The design names the row 09 decisions it uses (`design.md` → Context); a change in row 09's build changes this. One departure: when a first reading fails and a second exists, the second becomes the anchor instead of both being cleared.
- **D1 shows when, not what.** No row names a test page or its answer, but someone reading D1 can match a hold to the send it came with and so learn which documents were tests (Open Question 9).
- **The seed is small:** the first slice's one dossier (decision 220); each owner sees each test page once, so a held subject can run out of recovery work until the pool grows. Under Question 5's default (c), pages whose answer holds a checkbox or a bracketed mark are not enrolled, which may leave the seed with few or no pages [estimated: Question 5]. This folder names none of its pages; Open Question 8, kept word for word, names the dossier, and so do `docs/decisions.md` and row 09's design: when `site` becomes public, the seed's origin will be too (Question 8's design note).
- **One new token for you:** R2 access to the exports bucket for `scripts/pool.ts` (the existing scripts token covers the scans bucket only).
- Eight Open Questions word for word from the row prompt and one from the cross-review, each with a default (`design.md`).

## Capabilities

### New Capabilities

- `hidden-tests`: the private pool and its activation, replenishment, blind test documents, scoring in the send, holds, redo of readings and decisions, recovery, release, pay of surviving work, and the agent instructions for checks.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Behaviour of the unarchived contracts of rows 06, 07 and 09 changes and is specified in `hidden-tests`: held agents are admitted to recovery leases (row 06's middleware refusal and row 07's `held` guards narrow); both ordinary reading choices skip documents holding a withheld page, and pages under redo for the failed owner and family; `settlePage` tolerates an existing award and writes held rows for readings under redo; `decideLine` bars held people, a redo line's failed settler and owners of readings under redo.

## Impact

- **New files:** `migrations/0008_hidden_tests_and_holds.sql`; `src/desk/pool.ts` (private storage, cache, test choice, scoring, `reserve`, `enrol`, `retire`, `withheld`); `scripts/pool.ts` (`seed`, `verify`, `copy`); `test/hidden-tests.test.ts`; `docs/hidden-tests-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/holds.ts`: `holdStatements`, release statements, `recordKnownLine`, redo resolution; `setHold` keeps its signature (caller: `test/points-ledger.test.ts`).
  - `src/desk/reading.ts`: `readingStatements` takes `check` (callers: `send` in `leases.ts`, `recordReading`, `test/desk-fixtures.ts`); `settlePage` inserts `ON CONFLICT DO NOTHING` and `held` rows for readings under redo; `decideLine` gains three guards, records `lines.decision` and resolves redo lines (callers: tests; row 11 later).
  - `src/desk/accept.ts`: `acceptance` returns `none` for a check (callers: `reading.ts`).
  - `src/desk/compare.ts` (row 09): `agreedText`.
  - `src/desk/leases.ts`: `ask` and `send` take `EXPORTS`; sampling at the first-read position and recovery in `ask`; `leaseAgentFailure` (no `held`) for lease calls and `scan` and `recoveryFailure` for `currentJob` and the test claim, `agentFailure` and `askFailure` unchanged so ordinary claims still refuse `held`, `sweepLeases` without `held`; `returnLease` keeps the cut on a test lease's `boundary`; document-level withheld filter in both reading choices and guards; redo exclusion in both reading choices and both ordinary reading `taken` guards (first, second); the assignment lookup on every first-read send and the test send path. Callers: `routes.ts`, `src/index.tsx` (sweep).
  - `src/desk/routes.ts`: the middleware admits held agents; `held` gets `retry_after`; `ask`, `send` and `return` get `EXPORTS`.
  - `src/desk/totals.ts`: `publishTotals(db, at, withheld = [])`, the filter bound into the scan and `lines_waiting` (callers: `src/index.tsx`, which now reads `withheld(env)` inside the totals job and passes it; `test/points-ledger.test.ts`, unchanged).
  - `src/desk/export.ts`: table `redo`; `test/database-operations.test.ts` round trip.
  - `src/desk/jobs.ts`, `src/index.tsx` (row 03 block): minute job `checks`, and the totals call with the withheld list, each with a `.catch` like the registry job; `test/database-operations.test.ts` and `test/registry-sync.test.ts` count it.
  - `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts`: version 6.
  - `test/points-ledger.test.ts`: the January/February case extended.
- **Not touched:** `src/desk/cutting.ts` (its claim keeps refusing held agents through the unchanged `askFailure`), `src/registry/`, `src/agents/keys.ts`, `src/agents/routes.tsx` (pairing already inherits a hold), `src/accounts/`, `src/design/`, `public/`, `wrangler.jsonc` (`EXPORTS` is bound), other repositories, production.
- **Database:** `people.held`, `lines.decision` (backfilled), table `redo`, indexes `redo_open`, `redo_line` and `events_person`.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 08 on `main` at `24874f3`; row 09 (`add-reading-pipeline`) merged, with the decisions listed in `design.md` → Context.
- **Outside the repository (Fred):** the nine Open Questions; migration `0008` on staging; the R2 token for the pool; merging test-set digests in `index-staging`.
