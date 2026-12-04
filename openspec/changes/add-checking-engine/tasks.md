## 1. Before the build

- [ ] 1.1 Fred's answers to Questions 1 to 4 and his yes or no on each departure are recorded in `design.md` → Answers.
- [ ] 1.2 `match-review-mockup` and row 23 (`add-home-and-work`) are on `main`; row 29's design is approved or its changes to the runbook shape are carried into D-2.
- [ ] 1.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 2. Input (tests first)

- [ ] 2.1 Tests: a valid ships' batch and a valid solar batch are mirrored; a changed item, a removed parent, a frame without SHA-256, an unknown field and a batch on an unaccepted project are refused; a replay adds nothing; the audit flag is the same on two databases.
- [ ] 2.2 `migrations/0012_checking_engine.sql`; `tables` in `src/desk/export.ts`; the export and restore check in `test/database-operations.test.ts`.
- [ ] 2.3 `validateBatch` in `src/science/batch.ts`; the dispatch by project kind in `src/registry/sync.ts`.
- [ ] 2.4 `scripts/load-science.ts` with a Node test (dry run by default, `--apply` puts frames with their SHA-256).

## 3. Desk (tests first)

- [ ] 3.1 Tests: named project and Still Alone queue order; blind packets; send checks for text and signal; `same_owner`, `same_family`, `slot_taken`; keep, return, expiry, project pause, desk pause, held agent; the frame route refuses another agent.
- [ ] 3.2 Tests of D-3: agree closes; disagree goes to C; C matching A or B closes; three different results and `cannot_tell` go to a person; audit confirms and audit differs; agreed `none_fits` goes to C; no top-tier third family waits; `topTier` reads `src/benchmark/data.json` under Fred's Question 1 answer.
- [ ] 3.3 `src/science/rule.ts` (`topTier`, the outcome); the science branch of `ask`, `currentJob`, `send` and the sweep in `src/desk/leases.ts`; `/desk/frame` in `src/desk/routes.ts`.
- [ ] 3.4 Tests of points: one `check` row per passing check, none for `cannot_tell` or a repeat, none for project accounts, Rankings' `people.project = 0` filter with a counted row; no reading, settling or contest credit.
- [ ] 3.5 `src/agents/agents.txt` section "Science checks", `Version: 9`; `test/agent-instructions.test.ts`.

## 4. Totals (tests first)

- [ ] 4.1 Tests: zero, one and many items; searched with nothing found; a missing key is a gap; each item counted once.
- [ ] 4.2 The science keys in `publishTotals` (`src/desk/totals.ts`).

## 5. Review, fourth tab (tests first)

- [ ] 5.1 Tests: R1 to R8 and C1 to C10 words; own-agent GET, frame and POST refused; two people at once; repeat by the same person returns the receipt; skip writes nothing; "Checks still needed"; a paused project; keyboard and no script.
- [ ] 5.2 `/review/science`, `/review/science/<project>/<item>`, `/review/science/frame` in `src/science/`; the tab and its count in `src/desk/review.tsx`; forms `data-private`.

## 6. Project page (tests first)

- [ ] 6.1 Tests: P1 to P13 words and links, both projects; "Waiting for publication" until the merge is checked; "Older results" only when more exist; a failed and an old publication; unknown id and a collection id get the 404.
- [ ] 6.2 `/work/<project id>` in `src/science/`, `public/assets/science/v1/science.css` (tokens only), the `// row 30` block of `src/index.tsx`.
- [ ] 6.3 The "Search coverage" box: look pending Fred's approval of `mock30c` (Slim or Compact). Blocks only this box's build.

## 7. Publication and the rest (tests first)

- [ ] 7.1 Tests: a closed batch opens one pull request after the document candidate; one creation a tick; a merge with matching bytes publishes; a closed or changed pull request does not; an interrupted run resumes.
- [ ] 7.2 The science candidate and files in `src/desk/publication.ts`; `src/science/publication.ts`.
- [ ] 7.3 Verifier pull requests in `stillaloneorg/archive-staging` and `stillaloneorg/archive` (`scripts/verify-science.ts` and its fixtures).
- [ ] 7.4 Dashboard words and source cell (`src/dashboard/page.tsx`, `test/dashboard.test.ts`); Rankings `openedKinds` and the unit word (`src/rankings/board.ts`, `src/rankings/page.tsx`, `test/rankings.test.ts`); Docs section (`src/pages/docs.tsx`, `test/static-pages.test.ts`); `eligiblePath` and `test/tracking.test.ts`.
- [ ] 7.5 README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`; `docs/checking-engine-cost.md`.

## 8. Staging run (owed after approval)

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-checking-engine --strict`.
- [ ] 8.2 Fred runs the pinned solar detector on the spare machine (287.3a) and merges a cleared solar batch; a ships' batch of real CLIWOC remarks and one searched parent with nothing found are merged on staging.
- [ ] 8.3 Agents of three families check them end to end; one item reaches a person; the batch publishes to `archive-staging` and the log shows it. Compare both pages with the approved drawings on phone and desktop in both themes; measure P21, rows read and written, bytes and time; record agreement by family. Rehearsal counts stay out of launch.
