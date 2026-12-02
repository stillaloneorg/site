## Why

The shell's main menu links to `/rankings`, which answers the 404 page. Decision 103 fixes the boards at launch (one Overall board and one per kind of work: reading, settling, translating, side track; people and teams; this month and all time; a filter by collection), Fred approved the mockup "B" (decision 166, `13-design/round2/rankings.html`), and a season is one calendar month. Row 03 already writes every award to the points record (`ledger`), with its month, team at acceptance and status. Decision P91 starts this proposal before the first slice run, so the page must be true with an empty ledger and must not fix anything rows 09 to 14 have not built.

## What Changes

- **`GET /rankings`**, server-rendered in the shell with "Rankings" current: a short intro, the season chip (month, day of the season, "closes 00:00 UTC"), the leaders strip, Overall (twenty places) on the left and Reading, Settling, Translating and Side track (ten places each) beside it, a handle finder, a pinned "You" row for a signed-in volunteer, and "How points work". Controls are GET links and a GET form: People or Teams, This month or All time, a collection. No page script.
- **One source for every board:** one grouped read of `ledger` rows with status `counted` or `released`, joined to `people` and kept only where `people.project = 0` (project accounts never rank, decisions 58 and 199; the volunteers total is unchanged). Boards, leaders, each Overall row's parts, the finder, "You" and the lookup are all computed from that one result, so no two board figures can disagree. The grouped rows are kept in the Worker's memory for 60 seconds per period. The shell's personal points and the volunteers total stay separate numbers with their own sources.
- **Boards map to stored work kinds:** Reading `reading`; Settling `settling`; Translating `translation`, `arbitration`, `bilingual_passage`; Side track `check`, `science_decision`; Overall all of these plus `dispute_review` and `dispute_accepted` (Overall only, R056). Contests are not ranked here. A board whose work has no producer yet reads "Not open yet"; an open board with nothing accepted reads "Nothing accepted here yet for this choice."
- **People and teams:** people boards show public handles only; deleted accounts leave the people boards (Open Question 7); team boards sum `ledger.team`, the team at acceptance, so a switch never moves past points (decisions 152, 193).
- **Collections** come from the `projects` registry mirror (`kind = 'collection'`, open or paused), so a new collection appears when it is admitted.
- **Lookups for rows 20, 21 and 22:** one exported function returns a person's (by id or handle) or team's place and points for a scope from the same result, including "no place", with the season, the observation time and the `/rankings` URL of that scope.
- **One stylesheet** under a new versioned folder, `public/assets/rankings/v1/rankings.css`, with the mockup's four kind colours derived from existing tokens.

Left out: the "since yesterday" arrows (they need a stored daily snapshot; Open Question 8), the daily bars (drawable later from `ledger.at`), badge marks on rows (row 21), a Previous months view (R058: later, from `ledger.month`), any new table, job, migration or ledger writer.

## What Fred should know

- The live desk takes first readings only, so no award reaches the ledger until rows 09 and 11 serve second readings and settling; until then every board is empty; Translating and Side track read "Not open yet" until rows 12 and 30.
- Three departures from the prompt, all for the smaller change: no midnight snapshot, so no "since yesterday" arrows (Open Question 8; places not captured are lost for good); no daily bars (drawable later from `ledger.at`); and no precomputed placings at launch, with a gate before production launch (D-6, Open Question 3), because the page then waits on a scan that grows with all awards, against P21's rule, until the ledger is large enough to matter.
- Reading the boards straight from the ledger is cheap at launch and grows with all awards ever made; at the projected archive it would be too costly and too slow (D-6). The proposal measures it on staging; you set a reads budget and a latency limit, and the cure is settled before production launch (Open Question 3).
- Eight Open Questions in `design.md`: ties, season top ten, the cost of reading the boards, disputes in a filtered Overall, Teams before row 20, "to the next place", deleted accounts, and the "since yesterday" arrows.

## Capabilities

### New Capabilities

- `rankings`: the Rankings page, its boards, scopes, ties, lookups and empty states.

### Modified Capabilities

None.

## Impact

- **New files (build):** `src/rankings/page.tsx`, `src/rankings/board.ts` (the grouped read, the kept rows and the lookup), `public/assets/rankings/v1/rankings.css`, `test/rankings.test.ts`.
- **Edits outside the new files, named:**
  - `src/index.tsx`: one `// row 19` block registering `GET /rankings`.
  - `scripts/gallery-screenshots.sh`: one `/rankings` capture.
- **Not touched:** `migrations/`, `src/desk/` (read-only use of `pointsPerUnit` and the ledger), `src/desk/jobs.ts`, `src/desk/export.ts`, `test/database-operations.test.ts`, `wrangler.jsonc`, `src/design/` (no shared component), `public/assets/v2/tokens.css`, `test/design.test.ts`, the award writers, other rows' blocks.
- **Database:** no migration (Open Question 3 decides whether one comes later).
- **Knowledge layer, in the build:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Parallel rows (P91):** 22, 24, 28 and 33 edit `src/index.tsx` in their own blocks, and `scripts/gallery-screenshots.sh`. Whichever merges second rebases and runs both rows' tests.
