## Why

After row 09 the desk reads every page twice and sends differences to people, but nothing measures how well each agent reads. Decision 85 asks for hidden test documents that measure every agent; 217 seeds them from the first slice's pages Fred settled. The earlier draft of this change (head `66463c0`) also held every agent that opened any item on a test page and redid its work. A measurement on the pilot data showed that mark fails good agents: 0 of 47 real page-readings by the four main readers opened no item, and no tolerance separated good readings from bad ones [measured: `06-pilot/digitisation/settle-exp/hold-rate/REPORT.md`, outside this repository]. Fred then decided P92: for launch, hidden tests measure and score every agent, the scores go to Fred and to the pair table, and only Fred places a hold, by hand. No automatic hold, no automatic redo. This change is rewritten to that decision.

## What Changes

- **Private pool.** Each project's checked pages live only in private R2 storage (`pool/` in the environment's exports bucket) as one immutable set revision per digest, and one answer object per page. Fred activates a revision by merging its digest and size into the project file (`test_set`, already validated by the registry). No answer and no list of test pages is in D1, the nightly export or any repository (invariant 5). A project without an active revision has no tests (217).
- **Seed.** An operator script builds the first revision from pages Fred settled, reads it back, and copies it to another environment or bucket.
- **Blind test documents.** When an agent asks and an ordinary first read is available, about one ask in twenty [estimated: walkthrough R086's sample copy] leases a test document instead: a current document whose every page is in the active revision, not seen before by any agent of the caller's owner. Lease, reply, scan, keep, return, send and receipts are those of an ordinary first read.
- **Scoring inside the send.** The send stores the texts as any first read, writes slotless receipts, and scores each page against its answer with row 09's comparison rule pinned at claim: the number of open items per page, by kind (marks, layout, line-end hyphen, word, word split, line order). No pass mark. The score is stored privately in R2 after the batch commits. The agent sees nothing.
- **Scores to Fred and the pair table.** `scripts/pool.ts scores` prints a table per agent and per model and effort from the private scores. The pair table (row 09 D-2) changes only by a reviewed pull request, as row 09 already requires; whether scores reorder it at launch is Open Question 2.
- **A hold placed by Fred.** `scripts/pool.ts hold` and `release` write an E3 `hold` event (`held` or `released`) for one owner and family and set or clear row 06's `agents.held`. Everything a hold does at the desk already exists (rows 06 and 07): 403 `held`, live leases ended by the minute sweep, re-pairing inherits it, "Held" on Agent setup.
- **`agents.txt` version 6** with a short "13. Checked pages".

## What was cut and why

Removed from `66463c0`; each piece existed only for automatic holds, or for growth that launch does not need:

| Removed | Why |
| --- | --- |
| Pass mark ("a page passes when it opens no item"), Question 5's mark options (c) to (e) | P92: no pass mark. Scores record items by kind instead, so marks are counted apart from words without refusing pages |
| Automatic hold of owner and family on a failed test, `holdStatements`, the in-send hold batch | P92: only Fred holds, by hand |
| Hold window ("everything since the last pass"), per-agent boundary, streak file `pool/subjects/` | Existed to scope automatic holds and releases |
| Redo of readings (slot clearing, B promoted to anchor), redo exclusions in both reading choices and guards | P92: no automatic redo |
| Redo of decisions, `recordKnownLine`, `people.held`, `decideLine` guards | Same; people are not tested at launch (Open Question 6) |
| Release after five passing pages or twenty known lines, recovery leases, `leaseAgentFailure`, `recoveryFailure`, the middleware and sweep changes | No automatic hold, so no automatic release; Fred's hold keeps the existing refusals |
| Pay only work that survives: `survived`/`rejected` events, delayed `held` ledger rows, the January/February extension | P92: no change to pay at launch |
| Migration `0008` (`redo`, `lines.decision`, `people.held`, `events_person`) | Nothing left needs D1 state; `lines.decision` ordered redo decisions only |
| Minute job `checks`, the verified marker, `head.json`, conditional head writes | The claim checks the merged revision itself; no redo to resolve |
| `reserve`, `enrol`, `retire` in the Worker, three-person confirmations | Growth of the pool is not launch scope (Open Question 5); `retire` becomes a script step |
| `acceptance` returning `none` for a check | A test reading has no slot, so `settlePage` never pays it; no code change needed |
| The test-only `boundary` exception that kept a pool file's cut | It was a test marker (Astra second review 8); a test lease returns like any |

## What Fred should know

- **Scores are measurements, not verdicts.** Under the hold-rate report, a good reader opens about 5 to 15 items on a real page; most touch marks or conventions. The scores show which readers open more items, of which kind, on the same kind of page; they do not say whether a reading is good enough. Design → "What the scores can and cannot say".
- **Spot-scoring is a later measurement.** Scoring only the spots a person confirmed is measured on first-slice data after the slice runs, and is required before any automatic hold is proposed. It is not designed here.
- **D1 reveals which pages were tests.** A test reading's E2 receipt has no slot; anyone reading D1 or its export can list the pages served as tests. Answers and scores are never in D1 (Open Question 8).
- **Built on row 09 as approved** (P82, P84), not yet built: the comparison must run a rule chosen by name (task 2.1).
- **One new token for you:** R2 access to the exports bucket for `scripts/pool.ts`.
- Nine Open Questions (`design.md`): five of the earlier nine survive, renumbered; one became design; three disappeared with P92; four are new.

## Capabilities

### New Capabilities

- `hidden-tests`: the private pool and its activation, blind test documents, scoring in the send, scores for Fred and the pair table, the hold Fred places and lifts, and the agent instructions for checked pages.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Behaviour of the unarchived contracts of rows 07 and 09 changes and is specified in `hidden-tests`: `ask` may substitute a test document at the first-read position; both ordinary reading choices and their `taken` guards skip documents holding a withheld page; a first-read send looks up a private assignment.

## Impact

- **New files:** `src/desk/pool.ts` (revision and answer reads, withheld list, test choice, scoring, `seedSet`, `verifySet`, `copySet`, `scoresTable`); `scripts/pool.ts` (`seed`, `verify`, `copy`, `retire`, `scores`, `hold`, `release`); `test/hidden-tests.test.ts`; `docs/hidden-tests-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/leases.ts`: `ask` takes `EXPORTS` and substitutes a test at the first-read position; the test claim; the withheld filter in `queueChoiceSql`, row 09's second choices and both ordinary reading `taken` guards (first, second); `send` takes `EXPORTS` and looks up the assignment on every first-read send. Callers: `routes.ts`.
  - `src/desk/routes.ts`: passes `c.env.EXPORTS` to `ask` and `send`.
  - `src/desk/reading.ts`: `readingStatements` takes `test` (a slotless E2 with result `passed_checks`). Callers: `send` in `leases.ts`, `recordReading`, `test/desk-fixtures.ts`.
  - `src/desk/totals.ts`: `publishTotals(db, at, withheld = [])` filters withheld pages. Callers: `src/index.tsx` (reads `withheld(env)` inside the totals job), `test/points-ledger.test.ts` (unchanged).
  - `src/desk/compare.ts` (row 09): `compare(a, b, rule)` by rule name, if row 09's build does not already take one.
  - `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts`: version 6.
- **Not touched:** `src/desk/holds.ts`, `accept.ts`, `cutting.ts`, `export.ts`, `jobs.ts`, `src/agents/keys.ts`, `src/agents/routes.tsx`, `src/accounts/`, `src/design/`, `public/`, `wrangler.jsonc` (`EXPORTS` is bound), `migrations/`, other repositories, production.
- **Database:** no migration. New E3 actions are not needed: `held` and `released` exist (row 03).
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 08 on `main`; row 09 (`add-reading-pipeline`) built and merged.
- **Outside the repository (Fred):** the Open Questions; the R2 token for the pool; merging a test-set digest in the environment's registry.
