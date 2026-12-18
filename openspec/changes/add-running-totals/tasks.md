Every commit carries `Signed-off-by:`. Two pull requests: PR 1 fixes the pages and adds the alarm, PR 2 cuts the cost of the jobs. PR 2 starts after PR 1 runs on production.

# PR 1: award totals and the size alarm

## 1. Size alarm (its own commit, so it can merge alone if the rest slips)

- [x] 1.1 Add `ledger_rows` (`SELECT max(id) FROM ledger`) to the minute totals in `src/desk/totals.ts`
- [x] 1.2 Show the notice on Status from 50,000 rows on (`src/pages/status.tsx`), with the threshold as one constant that the sentence also uses
- [x] 1.3 Add `.github/workflows/size-alarm.yml`: daily and by hand, the script of `design.md` D5, no secret, no permissions
- [x] 1.4 Test 49,999, 50,000 and a missing value in `test/static-pages.test.ts`

## 2. Award totals

- [x] 2.1 Write `migrations/0026_award_totals.sql`: the table, the two triggers (award added, award changed), then the delete and the fill
- [x] 2.2 Read `award_totals` in `groupedSql` (`src/rankings/board.ts`), one row per total with no SQL grouping. `buildBoards` and `placing` take the month's rows for a month and the `all` rows for all time
- [x] 2.3 Read the header's points from `award_totals` (`src/accounts/session.ts:118`)

## 3. Tests

- [x] 3.1 Cover the new scenarios of `points-ledger` and `rankings`. After each write, compare the totals with a fresh sum over `ledger`. Include the members' points of a team page (`src/teams/views.tsx:246`)
- [x] 3.2 Update the tests tied to the old read. The prototype found these:
  - the failure injection on `FROM ledger g` (`test/rankings.test.ts`, `test/team-pages.test.ts`) and on `GROUP BY g.person` (`test/profiles.test.ts`, `test/home-and-work.test.ts`);
  - the number of grouped rows in `test/checking-engine.test.ts`;
  - the list of totals in `test/shared-totals.test.ts` and `test/database-operations.test.ts`, and the latter's lists of dropped tables.
- [x] 3.3 Run `npm run typecheck`, `npm test` and `openspec validate add-running-totals --strict`. Then repeat the local load run of `design.md` at full size with the built code, not the prototype, and record the same table (p50, p95, slowest, not 200) beside the prototype's

## 4. Records and release

- [x] 4.1 Put in `docs/d1-size-and-cost.md`: the costs, the comparison of `award_totals` with `ledger` (both directions, one SQL statement each, `design.md` D6), the rebuild (the migration's delete and fill), and what to do when the notice shows (`design.md` D5). Say there that the rebuild first empties the table: once the readers have shipped it must run as one atomic batch, never statement by statement, or Rankings can take an empty or month-only table for a good read and keep it for 60 seconds
- [x] 4.2 Record C8's results and the local run in the Load test section of `docs/launch-rehearsal.md`
- [x] 4.3 Update `CLAUDE.md` and `AGENTS.md` (the new files, and the rule that `meta.changes` counts the triggers' rows), and add a row to `docs/decisions.md`
- [x] 4.4 Staging: apply the migration from the branch before the merge, because the merge deploys staging. The delete and the fill run as one atomic batch, or while nothing writes to the source (`design.md` D6). Run the comparison in both directions: no difference (2026-12-17: 0026 applied to `stillalone-staging` from bbc9ec1 by `wrangler d1 migrations apply`; 28 ledger rows, 8 totals rows; both directions returned no row)
- [ ] 4.5 Production, in this order: apply the migration, with the delete and the fill as in 4.4; run the comparison in both directions; only when neither shows a difference, deploy the Worker. On a difference, run the rebuild, also as one atomic batch, and compare again. The old code keeps working until the deploy
- [ ] 4.6 Check that `/status` shows no ledger notice, and read the duration and rows of Rankings' read from D1's insights
- [ ] 4.7 Once the workflow is on `main`, Fred starts one run that must fail, from a throwaway branch without the 404 line (the address answers 404 until the switch), and confirms that GitHub's email reached him. Delete the branch
- [ ] 4.8 In the "Switch to public" pull request (`docs/launch.md` D3), remove the 404 line from the workflow and the 404 exception from its requirement. After the switch, run the workflow by hand once. It must reach the page and pass

# PR 2: page counts by document

## 5. Page counts

- [x] 5.1 On production, before the build, read the rows of the two jobs from D1's insights. `design.md` expects about 1.55 million for the collection figures, and about 0.31 million a minute (0.60 million every fifth) for the totals. Another figure means the explanation of C8's gap is wrong: stop and look again (2026-12-17: production's data was wiped after the rehearsal (C9), so its insights cannot show these figures. Measured instead with `main` in the local D1 runtime on the index's real pages at `079b728`: 1,556,746 for the collection figures, 310,337 a minute and 604,245 every fifth for the totals; with C8's load added, 2,576,757, 722,339 and 1,416,248, against the design's 2,572,491, 722,764 and 1,416,707)
- [x] 5.2 Write `migrations/0027_document_totals.sql`: the table, the two triggers (page added, page changed), then the delete and the fill
- [x] 5.3 Take the page and document counts of `publishTotals` from `document_totals`, the waits from the `read_once` pages, and the mean wait once an hour. Remove the fifth-minute rule for `documents_known`
- [x] 5.4 Take the page and document counts of `collectionSql` (`src/home/counts.ts`) from `document_totals`

## 6. Tests

- [x] 6.1 Cover the new scenarios of `shared-totals` and `reading-pipeline`. After each write, compare the counts with a fresh count over `units`
- [x] 6.2 Update the tests tied to the old reads:
  - the fixtures of `test/home-and-work.test.ts` that write a `finished` event without finishing the pages;
  - its three fifth-minute tests of `documents_known`;
  - the lists of dropped tables in `test/database-operations.test.ts`.
- [x] 6.3 Run the checks of 3.3, the full-size local load run with the built code included

## 7. Records and release

- [x] 7.1 Add the costs, the comparison (both directions) and the rebuild (one atomic batch) of `document_totals` to `docs/d1-size-and-cost.md`, and update `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`
- [ ] 7.2 Staging as in 4.4, the atomic batch and both directions of the comparison included
- [ ] 7.3 Production as in 4.5, with the same two rules. Before the deploy, also check that the documents finished counted from events equal those counted from pages
- [ ] 7.4 Read the rows of the two jobs from D1's insights and record them beside the expected 0.17 million a minute and 0.88 million every fifth minute
