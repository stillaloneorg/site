## 1. Board source (tests first)

- [ ] 1.1 Tests (`test/rankings.test.ts`, Vitest in the Workers pool, awards written through the real writers where they exist: `recordReading` and `settlePage` through the desk, `decideLine`, `setHold`; plain ledger inserts only for kinds no writer produces yet, labelled as such):
  - "A paid project settler counts in volunteers and in no rank or team sum": a project account's settling award is in `volunteers` from `publishTotals` and on no board, no team sum, no leader, no finder result and no "You".
  - "A late settlement, switch, hold and release keep the credited month and team": a reading settled after 00:00 UTC counts in the new month; a team switch leaves past points with the old team; a held award leaves the boards and its release returns it to its original month and team.
  - "Overall reconciles with its parts for every filter": people and teams, both periods, all collections and one collection.
  - "Boundary ties, handles below the list and You use the same ranks": ties at first and at the last place shown; the finder for a person below the shown places; "You" for the same person; "N points to the next place" (Open Question 6 default).
  - "Deletion removes identity and keeps team points": after `deleteAccount`, the person is off people boards and the finder, and their team keeps the points.
  - Units: Reading counts credited readings, Settling lines; mixed boards show points only.
- [ ] 1.2 `src/rankings/board.ts`: the grouped read (D-3), the build of every board, leaders, shares, finder and "You" from it, the 60-second cache keyed by period and month, and `placing()` for rows 20 to 22 (D-9).

## 2. Page

- [ ] 2.1 Tests:
  - "Empty, unopened, failed and as-of have distinct output": empty ledger, a board whose kinds have no producer, an open board with nothing in the choice, a failed ledger read ("Not available right now", no zero), and the "as of" time.
  - "Filters work without script and sessions never share personal results": every control is a link or GET form; unknown parameter values fall back to the defaults; "You" appears only for the signed-in volunteer, and a signed-in response is `private, no-store`, a visitor's `private, no-cache`.
  - "Launch shows no sample data": with an empty ledger, no handle, number or bar appears beyond zeros and empty states.
  - Escaped handles; no email, internal id or accuracy in the HTML; no page script; same-origin resources only; no egg names in visible text, ARIA or URLs.
- [ ] 2.2 `src/rankings/page.tsx` in `Shell` with `current="Rankings"` (D-1, D-4, D-5, D-7, D-8, D-10).
- [ ] 2.3 `public/assets/rankings/v1/rankings.css` from tokens, kind colours with `color-mix()` (D-11); record its bytes.
- [ ] 2.4 `src/index.tsx`: one `// row 19` block registering `GET /rankings`.
- [ ] 2.5 `scripts/gallery-screenshots.sh`: one `/rankings` capture.

## 3. Checks before the pull request

- [ ] 3.1 `EXPLAIN QUERY PLAN` and D1 rows read for the grouped read, This month and All time, on a labelled synthetic ledger of 100,000 and 1,000,000 award rows; record both next to D-6's estimate (Open Question 3).
- [ ] 3.2 Local throttled mobile Lighthouse for `/rankings`; HTML and CSS bytes raw and gzipped; 0 bytes of page script.
- [ ] 3.3 `npm run typecheck`, `npm test` (with the points-ledger, shared-totals, design and site tests), `openspec validate add-rankings --strict`; signed-off commits.

## 4. Staging run (owed, behind Access)

- [ ] 4.1 Clean boards; then controlled, labelled awards and the row 15 slice: a paid project decision traced off the boards, a held and released award, ties, the finder, a midnight rollover, a failed read. Both themes at 1440, 1024 and 390 px; first-screen density (D-1); phone overflow; keyboard; no JavaScript; reduced motion. Captures kept outside Git.
- [ ] 4.2 Query plans, D1 rows read, duration and result age against the row 03 load; Lighthouse score, LCP, CLS, cold requests and bytes. Field INP owed until there is traffic. Missed budgets reported to Fred.

## 5. Knowledge layer

- [ ] 5.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Rankings page and board source; "State"), `docs/decisions.md` (the board source, its cost and Fred's answers).

Not in this change, from the prompt's test list, because the midnight snapshot is deferred (Open Question 8): "Yesterday's rank survives a later hold", "missing midnight" output and "An interrupted refresh and retry preserve a complete result" (there is no refresh job; a failed computation is a failed read and is not cached).
