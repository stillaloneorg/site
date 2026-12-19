## 1. Part A after Fred approves

- [ ] 1.1 Carry the approved artifacts to `feat/keep-collection-totals-incrementally`. Add `collection_counts` and insert, delete and count-column-only `AFTER UPDATE OF` triggers on `document_totals`. Use plain `INSERT` after `DELETE` for the atomic fill and any rebuild, never `INSERT OR REPLACE`. Leave 0027's unit triggers intact.
- [ ] 1.2 Check contributions on writes, recuts, holds, releases and failed batches. Add the two-way comparison against fresh counts. Verify that restoring units repopulates the derived tables.
- [ ] 1.3 Switch both publications to the sums. Keep the collection `LEFT JOIN` and `coalesce`. Drive `pages_translated` from English rounds. Check visibility, empty collections, partial finishes, tied and reopened rounds and failed reads.

## 2. Part B

- [ ] 2.1 Probe `units_first_read` for the first three distinct eligible documents per open collection under the brake. Count their eligible pages via `units_document` and merge with second reads.
- [ ] 2.2 Test earliest-page ties, multiple pages in one document, holder links, uncut files, live and expired leases, mixed reads, barred families and 174 versus 175 waiting lines.

## 3. Verification and rollout

- [ ] 3.1 Measure the two statements once on the 155,374-page local D1 seed at ordinary, fifth and hourly ticks. Record plans, reads, added writes and outputs against the baseline. Check early stopping with the 10,000-document scenario. Record results, comparison SQL and atomic rebuild in `docs/d1-size-and-cost.md`. Update README, AGENTS.md, CLAUDE.md and the decision log.
- [ ] 3.2 Run typecheck, Vitest with `--maxWorkers=2`, the Node tests in `package.json` and `openspec validate keep-collection-totals-incrementally --strict`. Preserve the site-shell budget.
- [ ] 3.3 Apply the migration and run the two-way comparison once per environment before deploying its reader, staging then production. Resolve any differences before switching.
