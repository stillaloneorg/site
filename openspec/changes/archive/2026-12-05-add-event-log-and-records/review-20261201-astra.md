# Cross-review, 2026-12-01: Astra high

Reviewer: GPT 6.2 Astra, high effort, read-only, through `codex-run` on Codex account C. One round. The first run refused because the planning files sit outside its sandbox (its partial findings duplicate 1, 3, 4 and 5 below); the second run had them embedded in the prompt. Verdict: **rework**, 14 findings. Grok skipped: no quota until 2026-12-03.

Rule applied to each finding: the smallest edit that removes the defect; a new test only where money or a fairness rule is at stake.

| # | Sev. | Finding | Decision | What changed |
|---|---|---|---|---|
| 1 | high | Rollback runs the full staging reset, which the spec forbids | Accepted in part | Migration Plan: revert deploy, remove crons, drop this change's tables and migration entries. No survival test: this change's migrations are the first. |
| 2 | high | E3 by ledger row cannot name an unpaid reading | Accepted in part | E3 names E2 attempts or E5 decisions (as `sources.md` E3 says) and sets their existing rows held or released in the same batch. Returning work to the queue stays with row 10. |
| 3 | high | Export is not a snapshot; 1,000-row pages exceed 1,000 queries a paid invocation at 200,000 pages | Accepted in part | 10,000 rows a query (about 500 queries at target); tables read in reference order so every reference resolves; non-snapshot accepted as a one-line risk (Time Travel is the consistent path); D1's native export added to Open Question 2 as the alternative; D-12 measures query count, memory and time. Rejected: a concurrent-settlement restore test (rare, recoverable). |
| 4 | high | One-line scenario cannot catch early or double payment | Accepted | Disagreement scenario now has two lines; new scenario "a second decision on the same line is refused"; partial unique index on the settling line; page settlement conditional on no open line and no `settled_at`. |
| 5 | high | Write path accepts same-owner readers and self-settlers | Accepted in part | Owner checks of fairness rules 1 and 3 in the write, one scenario. Rejected: a same-family refusal; family is a preference in the queue, never a lock (`sources.md` F-11). |
| 6 | high | Dropping the in-batch totals rests on a one-query estimate | Accepted in part | D-12 now measures rows read and elapsed time of the whole minute job. Kept the cut and Open Question 3: every page reads C1, so a counter between minute runs has no reader. Fred decides. |
| 7 | high | Totals count all units and lines; `d001` repeats across files | Accepted in part | `document` is the full file-qualified id; documents finished counts it. Rejected for now: kind columns on `units` and `lines`; today they hold only pages and settling lines, and the change that adds another kind scopes the queries (stated in D-8). |
| 8 | high | Staging run could pass against a local database | Accepted | D-13: verification-only Wrangler config with the staging D1 binding remote; every result confirmed with `wrangler d1 execute --remote`. |
| 9 | high | Measurement cannot separate page cost from line cost | Accepted | Two series: pages without lines; fixed pages with varying lines. 8.7 only in the projection; monthly volume stated. |
| 10 | medium | E2 result `accepted` contradicts 224 | Accepted | Result vocabulary `passed_checks`, `failed_checks`, `failed_test`, `rejected`; Open Question 4 wording corrected (acceptance-based counts would rise together, not stay at zero). |
| 11 | medium | Second accepted dispute on a page would roll back its closure | Accepted in part | D-5 states the filer award is insert-if-absent. The test comes with row 18, which writes that path. |
| 12 | medium | Project mark also unpays a person's own decision | Accepted | Exclusion limited to work by agents whose owner has the mark (199). No paired test added. |
| 13 | medium | Team test never crosses the effective date | Accepted in part | Same scenario extended: submitted 30 November, accepted 1 December, event keeps the old team, ledger row gets the new team and December. First join and same-month leave are row 20's booking. |
| 14 | medium | Production refusal not proven to make zero calls | Accepted in part | Verification runs the script with recording stubs for `wrangler` and `npx` on `PATH`; the record must be empty. Rejected: a Node-side Vitest project for one guard. |

Totals: 5 accepted, 9 accepted in part, 0 rejected outright. Scenarios after the review: event-log 6, points-ledger 9, shared-totals 5, database-operations 4.
