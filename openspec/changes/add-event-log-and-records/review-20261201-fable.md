# Final review, 2026-12-01: Fable

| # | Decision | File and section changed |
|---|---|---|
| 1 | Accepted and applied | `design.md` D-6 guards the slot, settlement and payouts in batch SQL. `specs/points-ledger/spec.md`, “Two people settle the last two open lines at the same moment”, and `tasks.md` 4.1–4.2 cover concurrent decisions. |
| 2 | Accepted and applied | `design.md` D-5 and D-6, `specs/points-ledger/spec.md`, “A returned line can be decided under a fresh line id”, and `tasks.md` 4.1–4.2 retain the returned row and decide its replacement. |
| 3 | Accepted and applied | `design.md` D-2 and D-3, `proposal.md` What Changes, `specs/event-log/spec.md`, “An update to an event row fails”, and `tasks.md` 3.1–3.2 cover replacement by id or key. |
| 4 | Accepted and applied | `tasks.md` sections 3–5 put the repeated submission in section 4 and both volunteer-count tests in section 5. |
| 5 | Accepted and applied | `design.md` D-9, `proposal.md` Impact and `tasks.md` 5.3 keep the named Hono app for row 02's tests alongside the default Worker handlers. |
| 6 | Accepted and applied | `proposal.md` Impact lists the three outside edits together, including each environment's export binding. `design.md` Risks and `tasks.md` section 6 follow that scope. |
| 7 | Accepted and applied | `tasks.md` section 3 and `proposal.md` Impact specify the migrations reader, test binding and setup file. |
| 8 | Accepted and applied | `design.md` D-11, `specs/database-operations/spec.md` and `tasks.md` opening, 6.1, 6.4–6.5 and 7.4 distinguish the empty-database Vitest case, the shell refusal check, the measurement script and the actual staging reset. |
| 9 | Accepted and applied | `design.md` D-6 and `specs/points-ledger/spec.md`, “Holds and releases keep the month of acceptance”, record the row 03 payout and row 10's duty to vacate the held slot. |
| 10 | Accepted and applied | `design.md` D-1 and `specs/event-log/spec.md`, “Append-only event log”, put the gift's display name in E12 detail. |
| 11 | Accepted and applied | `design.md` D-1 and D-6 give the E4 fields and key, exported acceptance functions, arguments and results. `tasks.md` 4.2 names the exports. |
| 12 | Accepted and applied | `design.md` D-10 and question 2, `proposal.md` What Changes, `specs/database-operations/spec.md` and `tasks.md` 6.2 and 7.3 assign 30-day expiry to a verified R2 lifecycle rule. |
| 13 | Accepted and applied | `design.md` D-6, `proposal.md` What Changes and Impact, `specs/points-ledger/spec.md` and `tasks.md` section 4 put acceptance and rates in `accept.ts`. |
| 14 | Accepted and applied | `design.md` D-5 assigns the filer-per-page index to row 18 with the write that uses it. |
| 15 | Accepted and applied | `design.md` D-1, D-6 and D-12, `specs/points-ledger/spec.md`, `specs/database-operations/spec.md` and `tasks.md` 4.2 and 6.5 count one E4 per comparison; its `n` is the disagreement count. |
| 16 | Accepted and applied | `design.md` D-8 and D-12, `specs/database-operations/spec.md`, “The measurement is recorded with its projection”, and `tasks.md` 6.5 use two local loads and their difference. |
| 17 | Accepted and applied | `design.md` Context, Risks and question 1 record the Workers Paid dashboard confirmation of 2026-12-01 and close the plan question. `tasks.md` 2.1 asks for answers to questions 2–4. |
| 18 | Accepted and applied | `design.md` D-8 and Open Questions state the owner defaults for 2 (b), 3 (a) and 4 (a). `specs/shared-totals/spec.md` carries the page-copy rule. |

The final reviewer judged the parts left out of earlier findings 1, 3, 5, 6, 7, 11, 13 and 14 in `review-20261201-astra.md` not to be defects.
