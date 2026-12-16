Every commit carries `Signed-off-by:`. Group 1 ships first, in its own pull request. Groups 2 to 4 ship together.

## 1. Size alarm

- [ ] 1.1 Add `ledger_rows` (`SELECT max(id) FROM ledger`) to the minute totals in `src/desk/totals.ts`
- [ ] 1.2 Show the notice on Status from 50,000 rows on (`src/pages/status.tsx`), with the threshold as one constant
- [ ] 1.3 Test 49,999, 50,000 and a missing value in `test/static-pages.test.ts`
- [ ] 1.4 Deploy to production and check that `/status` shows no notice. A notice on near-empty data means that a ledger id is out of sequence

## 2. Running totals

- [ ] 2.1 Write `migrations/0026_running_totals.sql`: `award_totals`, `document_totals`, their fill from `ledger` and `units`, and the four triggers (award added, award held or released, page added, page changed)
- [ ] 2.2 Read `award_totals` in `groupedSql` (`src/rankings/board.ts`). `buildBoards` and `placing` take the month's rows for a month and the `all` rows for all time
- [ ] 2.3 Take the page and document counts of `publishTotals` from `document_totals`, the waits from the `read_once` pages, and the mean wait once an hour. Remove the fifth-minute rule for `documents_known`
- [ ] 2.4 Take the page and document counts of `collectionSql` (`src/home/counts.ts`) from `document_totals`

## 3. Tests

- [ ] 3.1 Cover the new scenarios of `points-ledger`, `shared-totals`, `rankings` and `reading-pipeline`. After each write, compare the running totals with a fresh count over `ledger` and `units`
- [ ] 3.2 Update the tests tied to the old reads. The prototype found these:
  - the failure injection on `FROM ledger g` in `test/rankings.test.ts` and `test/team-pages.test.ts`;
  - the fixtures that write a `finished` event without finishing the pages, in `test/home-and-work.test.ts` and `test/shared-totals.test.ts`;
  - the three fifth-minute tests of `documents_known` in `test/home-and-work.test.ts`;
  - the number of grouped rows in `test/checking-engine.test.ts`;
  - the lists of dropped tables in `test/database-operations.test.ts`.
- [ ] 3.3 Run `npm run typecheck`, `npm test`, the `node --test` scripts and `openspec validate add-running-totals --strict`

## 4. Records and release

- [ ] 4.1 Update `docs/d1-size-and-cost.md`: the new costs, the command that compares the totals with `ledger` and `units`, and the command that rebuilds them
- [ ] 4.2 Record C8's results in the Load test section of `docs/launch-rehearsal.md`
- [ ] 4.3 Update `CLAUDE.md` and `AGENTS.md` (the new files, and the rule that `meta.changes` counts the triggers' rows on `ledger` and `units`), and add a row to `docs/decisions.md`
- [ ] 4.4 On staging, apply the migration and then deploy. Run the comparison: no difference
- [ ] 4.5 On production, do the same. The old code keeps working between the two steps. Then read the duration and rows of Rankings' read, the minute totals and the collection figures from D1's insights, and record them
