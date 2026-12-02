## Why

After row 09 the desk reads every page twice and sends differences to people, but nothing measures how well each agent reads. Decision 85 asks for hidden test documents that measure every agent; 217 seeds them from the first slice's pages Fred settled. The earlier draft of this change (head `66463c0`) also held every agent that opened any item on a test page and redid its work. A measurement on the pilot data showed that mark fails good agents: 0 of 47 real page-readings by the four main readers opened no item, and no tolerance separated good readings from bad ones [measured: `06-pilot/digitisation/settle-exp/hold-rate/REPORT.md`, outside this repository]. Fred then decided P92: for launch, hidden tests measure and score every agent, the scores go to Fred and to the pair table, and only Fred places a hold, by hand. No automatic hold, no automatic redo. This change is rewritten to that decision.

## What Changes

- **Private pool.** Each project's checked pages live only in private R2 storage (`pool/` in the environment's exports bucket) as one immutable revision of whole files per digest, and one answer object per page; the Worker only reads it. Fred activates a revision by merging its digest and size into the project file (`test_set`, already validated by the registry). No answer and no list of test pages is in D1, the nightly export or any repository (invariant 5). A project without an active revision has no tests (217).
- **Seed.** An operator script builds the first revision from pages Fred settled, reads it back, and copies it to another environment or bucket.
- **Blind test documents.** When an agent asks and an ordinary first read is available, about one ask in twenty [estimated: walkthrough R086's sample copy] leases a test document instead: a current document whose every page is in the active revision, never leased before to an agent of the caller's owner. Lease, reply, scan, keep, return, send and receipts are those of an ordinary first read; the send writes slotless receipts and nothing else.
- **Scores by the operator.** `scripts/pool.ts scores` compares each test reading (from `attempts/` in `SCANS`) with its answer under a named row 09 rule and prints, per agent and per model and effort, the open items per page by kind (marks, line order, layout, line-end hyphen, word split, word). No pass mark; nothing in the Worker reads or stores a score. The pair table (row 09 D-2) ranks pairs by a joint error rate that per-reader scores cannot give, so scores inform Fred and the table changes only by a reviewed refresh (Open Question 2).
- **A hold placed by Fred.** `scripts/pool.ts hold` and `release`, run by Fred, write an E3 `hold` event (`held` or `released`) for one owner and family and set row 06's `agents.held` from the latest such event. Readings and points are untouched. Everything a hold does at the desk already exists (rows 06 and 07): 403 `held`, live leases ended by the minute sweep, re-pairing inherits it, "Held" on Agent setup.
- **`agents.txt` version 6** with a short "13. Checked pages".

## What was cut and why

Removed from `66463c0`; each piece existed only for automatic holds, or for growth that launch does not need:

| Removed | Why |
| --- | --- |
| Pass mark ("a page passes when it opens no item"), Question 5's mark options (c) to (e) | P92: no pass mark. Scores record items by kind instead, so marks are counted apart from words without refusing pages |
| Automatic hold of owner and family on a failed test, `holdStatements`, the in-send hold batch | P92: only Fred holds, by hand |
| Hold window ("everything since the last pass"), per-agent boundary, streak file `pool/subjects/` | Existed to scope automatic holds and releases |
| Redo of readings (slot clearing, B promoted to anchor), redo exclusions in both reading choices and guards | P92: no automatic redo |
| Redo of decisions, `recordKnownLine`, `people.held`, `decideLine` guards | Same; people are not tested at launch; known lines come after spot-scoring |
| Release after five passing pages or twenty known lines, recovery leases, `leaseAgentFailure`, `recoveryFailure`, the middleware and sweep changes | No automatic hold, so no automatic release; Fred's hold keeps the existing refusals |
| Pay only work that survives: `survived`/`rejected` events, delayed `held` ledger rows, the January/February extension | P92: no change to pay at launch |
| Migration `0008` (`redo`, `lines.decision`, `people.held`, `events_person`) | Nothing left needs D1 state; `lines.decision` ordered redo decisions only |
| Minute job `checks`, the verified marker, `head.json`, conditional head writes | The claim checks the merged revision itself; no redo to resolve |
| Scoring in the Worker, private assignments, results and exposure files, the pinned rule (cut in the fix round, Fable review B1) | Nothing acts on a score in real time; the script scores at operator time, and exposure is read from `leases` |
| `reserve`, `enrol`, `retire` in the Worker, three-person confirmations | Growth of the pool is not launch scope; it comes after spot-scoring (Astra review S8); `retire` becomes a script step |
| `acceptance` returning `none` for a check | A test reading has no slot, so `settlePage` never pays it; no code change needed |
| The test-only `boundary` exception that kept a pool file's cut | It was a test marker (Astra second review 8); a test lease returns like any |

## What Fred should know

- **Scores are measurements, not verdicts.** Under the hold-rate report, a good reader opens about 5 to 15 items on a real page, most touching marks or conventions, and one injected error did not change the counts measurably. Per-agent figures are anecdotes; pooled model rows on common pages may mean something. A score alone is no ground for a hold. Design → "What the scores can and cannot say".
- **You must decide whether test readings earn points** (Open Question 4): either way pay is touched, and the build waits for your answer.
- **Production's first collection is holder-linked** and cannot carry tests (Open Question 7).
- **Spot-scoring is a later measurement.** Scoring only the spots a person confirmed is measured on first-slice data after the slice runs, and is required before any automatic hold is proposed. It is not designed here.
- **D1 reveals which pages were tests.** A test reading's E2 receipt has no slot; anyone reading D1 or its export can list the pages served as tests. Answers and scores are never in D1 (Open Question 6).
- **Built on row 09 as approved** (P82, P84), not yet built; four lines of row 09's design change meaning (`design.md` → last section).
- **One new token for you:** R2 access to the exports bucket for `scripts/pool.ts`.
- Seven Open Questions (`design.md`): five of the earlier nine survive, renumbered; one became design; three disappeared with P92; two are new.

## Capabilities

### New Capabilities

- `hidden-tests`: the private pool and its activation, withheld pages, blind test documents and their send, scores for Fred, the hold Fred places and lifts, and the agent instructions for checked pages.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). Behaviour of the unarchived contracts of rows 07 and 09 changes and is specified in `hidden-tests`: `ask` may substitute a test document at the first-read position; both ordinary reading choices and their `taken` guards skip documents holding a withheld page and projects whose revision cannot be read; a first-read send on a withheld document writes slotless receipts.

## Impact

- **New files:** `src/desk/pool.ts` (revision reads, withheld list, test choice, kinds of item, `seedSet`, `verifySet`, `copySet`, `scoresTable`, the hold SQL); `scripts/pool.ts` (`seed`, `verify`, `copy`, `retire`, `scores`, `hold`, `release`); `test/hidden-tests.test.ts`; `docs/hidden-tests-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/leases.ts`: `ask` takes `EXPORTS` and substitutes a test at the first-read position; the test claim; the withheld filter and digest re-check in `queueChoiceSql`, row 09's second choices and both ordinary reading `taken` guards (first, second); `send` takes `EXPORTS` and writes slotless receipts for a withheld document. Callers: `routes.ts`.
  - `src/desk/routes.ts`: passes `c.env.EXPORTS` to `ask` and `send`.
  - `src/desk/reading.ts`: `readingStatements` takes `test` (a slotless E2 with result `passed_checks`). Callers: `send` in `leases.ts`, `recordReading`, `test/desk-fixtures.ts`.
  - `src/desk/totals.ts`: `publishTotals(db, at, withheld = [])` filters withheld pages. Callers: `src/index.tsx` (reads `withheld(env)` inside the totals job), `test/points-ledger.test.ts` (unchanged).
  - `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts`: version 6.
- **Not touched:** `src/desk/holds.ts`, `accept.ts`, `cutting.ts`, `export.ts`, `jobs.ts`, `src/agents/keys.ts`, `src/agents/routes.tsx`, `src/accounts/`, `src/design/`, `public/`, `wrangler.jsonc` (`EXPORTS` is bound), `migrations/`, other repositories, production.
- **Database:** no migration. New E3 actions are not needed: `held` and `released` exist (row 03).
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 08 on `main`; row 09 (`add-reading-pipeline`) built and merged.
- **Outside the repository (Fred):** the Open Questions; the R2 token for the pool; merging a test-set digest in the environment's registry.
