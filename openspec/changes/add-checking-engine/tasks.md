## 1. Before the build

- [ ] 1.1 Fred's answers to Questions 1 to 4 and his yes or no on each departure are recorded in `design.md` → Answers.
- [ ] 1.2 `match-review-mockup` is on `main` before task 5.2.
- [ ] 1.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 1.4 Each easter-egg name used gets its row in `test/design.test.ts` (invariant 11).

## 2. Input (tests first)

- [ ] 2.1 Tests: a valid ships' batch and a valid solar batch are mirrored with their packets; any change to an accepted batch, a frame without SHA-256, an unknown field and a batch on an unknown project are refused; a batch on a draft project is stored and not offered; a replay adds nothing; the audit flag is the same on two databases.
- [ ] 2.2 `migrations/0012_checking_engine.sql`; `tables` in `src/desk/export.ts`; the export and restore check in `test/database-operations.test.ts`.
- [ ] 2.3 `validateBatch` in `src/science/batch.ts`; the dispatch by project kind (stored or same-commit) in `src/registry/sync.ts`.
- [ ] 2.4 `scripts/load-science.ts` with a Node test (dry run by default, `--apply` puts frames with their SHA-256).

## 3. Desk (tests first)

- [ ] 3.1 Tests: named project and Still Alone queue order; blind packets; send checks for text and signal; the send ends the lease and an identical retry gets the first receipt; `same_owner`, `same_family`, `slot_taken`; keep, return (no `boundary`), expiry, project pause, desk pause, held agent; the frame route refuses another agent.
- [ ] 3.2 Tests of D-3, every path: agree closes; disagree goes to C; C matching A or B closes; C matching neither and `cannot_tell` go to a person; audit confirms; audit differs (A = B ≠ C) goes to a person; A = B = `none_fits` with C `none_fits` is a lead, with C another class goes to a person; no top-tier third family waits, and the wait of Question 2 applies; `topTier` under Fred's Question 1 answer, with a declared family that does not match the model refused.
- [ ] 3.3 `src/science/rule.ts` (`topTier`, the outcome); the science branch of `ask`, `currentJob`, `send` and `returnLease` in `src/desk/leases.ts`; `/desk/frame` in `src/desk/routes.ts`.
- [ ] 3.4 Tests of points and events: one `check` row per passing check, none for `cannot_tell` (an `abstained` event) or a repeat, none for project accounts, none for "Checks still needed" (an `items` event); Rankings' `people.project = 0` filter with a counted row; no reading, settling or contest credit.
- [ ] 3.5 `src/agents/agents.txt` section "Science checks", `Version: 9`; `test/agent-instructions.test.ts`.

## 4. Totals (tests first)

- [ ] 4.1 Tests: zero, one and many items; searched with nothing found; a closed unpublished lead is not counted; a paused project with a backlog; a missing key is a gap; each item counted once.
- [ ] 4.2 The science keys in `publishTotals` (`src/desk/totals.ts`).

## 5. Review, fourth tab (tests first)

- [ ] 5.1 Tests: R1 to R8 and C1 to C10 words; own-agent GET, frame and POST refused, the owner check inside the write; two people at once (the loser sees no receipt); repeat by the same person returns the receipt; skip writes nothing and the next item is another; "Checks still needed"; a paused project; keyboard and no script.
- [ ] 5.2 `/review/science`, `/review/science/<project>/<item>`, `/review/science/frame` in `src/science/`; the tab and its count in `src/desk/review.tsx`; forms `data-private`.

## 6. Project page (tests first)

- [ ] 6.1 Tests: P1 to P13 words and links, both projects; parent rows (searched with nothing found, incomplete, no coverage); "Waiting for publication" until the merge is checked; "Older results" only when more exist; a failed and an old publication; unknown id and a collection id get the 404.
- [ ] 6.2 `/work/<project id>` in `src/science/`, `public/assets/science/v1/science.css` (tokens only), the `// row 30` block of `src/index.tsx`.
- [ ] 6.3 The "Search coverage" box: look pending Fred's approval of `mock30c` (Slim or Compact). Blocks only this box's build.

## 7. Publication and the rest (tests first)

- [ ] 7.1 Tests: a closed batch opens one pull request after the document job; at most one science creation a tick; a science-only tick; frames uploaded at most 20 a tick; a signal batch without `source.copy: true` refused; a merge with matching blob ids publishes; a closed or changed pull request does not; a restart with an open pull request resumes; an empty batch publishes.
- [ ] 7.2 `src/science/publication.ts` with its state on `science_batches`; `archiveClient` exported with caller-supplied words and binary blobs, the document path's words unchanged (`test/git-publication.test.ts` still passes); the job name `science` in `src/desk/jobs.ts`.
- [ ] 7.3 Verifier pull requests in `stillaloneorg/archive-staging` and `stillaloneorg/archive` (`scripts/verify-science.ts` and its fixtures).
- [ ] 7.4 Dashboard words and source cell (`src/dashboard/page.tsx`, `test/dashboard.test.ts`); Rankings `openedKinds` and the unit word (`src/rankings/board.ts`, `src/rankings/page.tsx`, `test/rankings.test.ts`); Docs section (`src/pages/docs.tsx`, `test/static-pages.test.ts`); `eligiblePath` and `test/tracking.test.ts`.
- [ ] 7.5 README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`; `docs/checking-engine-cost.md`.

## 8. Staging run (owed after approval)

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-checking-engine --strict`.
- [ ] 8.2 Reproduce and pin solar pilot entry A (`06-pilot/solar-M061-2/pilot-results.md`), with its source and settings recorded; run it on a rights-cleared public day off Cloudflare (287.3a, Fred's spare machine); no pilot detection, plant or hold-out day enters a batch.
- [ ] 8.3 Fred merges the opening pull request of each project and, on staging, a cleared solar batch, a ships' batch of real CLIWOC remarks and one searched parent with nothing found.
- [ ] 8.4 Agents of three families check them end to end; one item reaches a person; the batch publishes to `archive-staging` and the log shows it. Compare both pages with the approved drawings on phone and desktop in both themes; measure P21, rows read and written, bytes and time; record agreement by family. Rehearsal counts stay out of launch.
