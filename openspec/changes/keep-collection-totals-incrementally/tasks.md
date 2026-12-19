## 1. Baseline after Fred approves

- [ ] 1.1 Carry the approved artifacts to `feat/keep-collection-totals-incrementally`. Capture current local D1 plans, per-statement `meta.rows_read`, writes, sizes and outputs at fixed ordinary, fifth and hourly ticks on the 155,374-page seed.
- [ ] 1.2 Add comparisons against fresh units for document and collection rows in both directions. Exercise missing, extra, all-zero and wrong rows.

## 2. Counts and readers

- [ ] 2.1 In a new migration extend the unit triggers and document rows with first-read counts and ordering keys. Add the ordered partial index and collection sums, their triggers and atomic backfill. Check nested triggers on local D1. Never check `meta.changes` on writes to `units` or `ledger`.
- [ ] 2.2 Compare after each insert, state change, cut, recut, key correction, permission change, hold, release and failed batch. Verify atomic rebuild, reset and export restore on non-empty and empty inventories.
- [ ] 2.3 Switch both publication statements to the sums and drive translated pages from English rounds. Verify visibility changes, partial finishes, ties, reopened rounds, missing rows and failure handling against the old publications.
- [ ] 2.4 Limit eligible first documents in index order before merging. Test independent minima, holder URL changes, mixed reads, barred families, 174 and 175 waiting lines, uncut files and lease expiry with no write.

## 3. Verification and rollout

- [ ] 3.1 Compare full outputs at equal ticks. Check the 10,000-document scenario and measure both statements at 155,374, 500,000 and 1,000,000 pages. Confirm ordered early stopping and no full document scan. Check the 3,000 and 5,000 read budgets and hourly increment. Repeat with long skipped prefixes, many second reads, English rounds and open lines. Reconcile deviations before rollout.
- [ ] 3.2 Measure trigger reads, writes, index size, migration time and large-file cuts. Record prices, measured results, projections, comparison SQL and atomic rebuild in `docs/d1-size-and-cost.md`. Update README, AGENTS.md, CLAUDE.md and the decision log.
- [ ] 3.3 Run typecheck, the full Vitest suite with `--maxWorkers=2`, the Node tests listed in `package.json` and `openspec validate keep-collection-totals-incrementally --strict`. Preserve existing tests and the site-shell budget.
- [ ] 3.4 Before the staging deploy apply the migration and run all comparisons. Rehearse rollback and rebuild. Repeat migration and comparisons separately on production before deploying its reader. On differences follow the recovery steps in the design. Verify actual job rows and duration in D1 Insights.
