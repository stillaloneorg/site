**Scope cut by P96 ("164b").** This change now builds only (1) the hold Fred places and lifts by hand and (2) the private export of the seed pages. The hidden-tests half (blind test documents, withheld pages, scores) is deferred: it is not designed or built here, and waits for the spot-scoring measurement on first-slice data. The change id stays `add-hidden-tests-and-holds`.

## Why

After row 09 the desk reads every page twice and sends differences to people. Decision 85 asks for hidden test documents that measure every agent; 217 seeds them from the first slice's pages Fred settled. A measurement on the pilot data showed that no mark on open items separates good readings from bad ones: 0 of 47 real page-readings by the four main readers opened no item [measured: `06-pilot/digitisation/settle-exp/hold-rate/REPORT.md`, outside this repository]. Fred decided P92 (only Fred holds, by hand; no automatic hold or redo) and then P96: build the hold and the private seed export now, and design the tests after the first slice run is measured. Fred also asked to keep privately everything a later benchmark or test design could use ("164.2a").

## What Changes

- **A hold placed by Fred.** `scripts/pool.ts hold` and `release`, run by Fred, write an E3 `hold` event (`held` or `released`) for one owner and family and set row 06's `agents.held` from the latest such event. Readings and points are untouched. Everything a hold does at the desk already exists (rows 06 and 07): 403 `held`, live leases ended by the minute sweep, re-pairing inherits it, "Held" on Agent setup.
- **Private seed export.** `scripts/pool.ts seed` writes, for each settled page of the files named on the command line, one private record in `pool/` of the environment's exports bucket: the settled text, both raw readings with each reader's model, effort and family, every line with its spans, its kind under row 09's rule, the choice and who decided it, the scan fingerprint and the rule name. `verify` reads a seed back. The Worker never reads or writes `pool/`; nothing goes to D1, the nightly export or any repository (invariant 5).

## What was cut and why

Cut by P96: each waits for the measurement after the first slice run (P96), which spot-scores first-slice readings and is required before the tests change is proposed.

| Removed (in `e0b1099`) | Why |
| --- | --- |
| Blind test documents: substitution at the first-read position, `testChoiceSql`, the test claim and the test send with slotless receipts | Waits for the measurement after the first slice run (P96) |
| Withheld pages: the filter in `queueChoiceSql`, row 09's second choices and both `taken` guards, the digest re-check, `withheld(env)` | Same |
| The `test_set` activation, cached revision reads and fail-closed reads in the Worker | Same |
| The totals filter (`publishTotals(db, at, withheld)`) and its `.catch` | Same |
| `scores`, `scoresTable`, `--rows`, the kinds-of-item classifier | Same |
| `agents.txt` version 6 and its "13. Checked pages" | Same |
| `exposed` in a revision, `copy --exposed`, `retire`, the whole-file rule | Served test choice and the active set; the records keep readers and deciders, `seed` skips unsettled pages, and a rerun of `seed` replaces a set |
| `routes.ts`, `reading.ts`, `leases.ts`, `totals.ts`, `index.tsx` edits | No Worker change remains |
| The `copy` command and `copySet` (integrator, after Astra S1 and Fable S1 of `rev10e`) | The smallest change that works: when production exists, the handful of immutable objects under `pool/<project>/` is copied by hand with the R2 tool and checked with `verify` on the target |

Earlier, P92 cut from `66463c0` the pass mark, the automatic hold and its window, redo of readings and decisions, automatic release and recovery, survival pay, migration `0008`, the minute job `checks`, `reserve`, `enrol` and the three-person confirmations; the list is in `proposal.md` at `e0b1099`.

## What Fred should know

- **No Worker behaviour changes.** Both commands are operator scripts; no page, route, reply or total changes.
- **One new token for you:** R2 Object Read on the scans bucket and Read & Write on the exports bucket, for `scripts/pool.ts`.
- **The seed is not yet a test set.** It is the private material the later tests change and any later benchmark start from. Answers 164.3a, 164.4a, 164.6a and 164.7b are recorded for that change (`design.md`).
- **164.5 is deferred (P97):** decided after the first slice run with the tests design. The seed export works whichever way it is answered.

## Capabilities

### New Capabilities

- `hidden-tests`: the hold Fred places and lifts, and the private seed export. The tests themselves will be added to this capability by the later tests change.

### Modified Capabilities

None.

## Impact

- **New files:** `src/desk/pool.ts` (`seedSet`, `verifySet`, the hold SQL); `scripts/pool.ts` (`seed`, `verify`, `hold`, `release`); `test/hidden-tests.test.ts`.
- **Edits:** none to existing code. Row 09's build exports its step 7.1 exclusion test from `src/desk/compare.ts` (D-2).
- **Not touched:** the Worker's routes and jobs, `src/desk/holds.ts`, `accept.ts`, `export.ts`, `src/agents/`, `src/accounts/`, `src/design/`, `public/`, `wrangler.jsonc`, `migrations/`, other repositories, production.
- **Database:** no migration. `held` and `released` exist (row 03).
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 08 on `main`; row 09 (`add-reading-pipeline`) built and merged.
- **Outside the repository (Fred):** the R2 token; running `hold`, `release` and `seed`.
