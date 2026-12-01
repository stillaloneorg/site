# Decision log

Add one entry for each decision accepted for this repository. Give the reason and link to the discussion or pull request so a reader can trace the decision to its source.

| Number | Date | Decision | Why | Who decided | Where it was decided |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-01 | Database triggers make events append-only (D-2). | Later code and hand-run SQL cannot update, delete or replace history. | Proposal, approved by @fredestante | PR #4 (proposal add-event-log-and-records) |
| 2 | 2026-12-01 | Writes are repeat-safe through `UNIQUE (kind, idem_key)` (D-3). | A retry returns the original receipt. The event, record changes and points are applied once in one transaction. | Proposal, approved by @fredestante | PR #4 (proposal add-event-log-and-records) |
| 3 | 2026-12-01 | The minute job computes shared totals from the records, with no in-batch counters (D-8, Open Question 3a). | Readers use the published row. Separate counters would add work to each write and could drift. | Proposal, approved by @fredestante (D-8). @fredestante (Open Question 3). | PR #4 (proposal add-event-log-and-records) |
| 4 | 2026-12-01 | Use a private export bucket per environment (`stillalone-exports-staging` on staging) and expire nightly exports after 30 days by R2 lifecycle rule. D1 Time Travel stays the first recovery path (Open Question 2b). | Exports contain email addresses. A separate bucket keeps them private if scans become public. Time Travel provides a consistent snapshot. | @fredestante | PR #4 (proposal add-event-log-and-records) |
| 5 | 2026-12-01 | “Read once” and “read twice” count pages whose readings passed their automatic checks. Page copy never calls them accepted on that basis (Open Question 4a). | Reading points wait for settlement. Counting only at settlement would make both totals rise together. | @fredestante | PR #4 (proposal add-event-log-and-records) |
