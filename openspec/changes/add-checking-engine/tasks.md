## 1. Before the build

- [x] 1.1 Fred's answers (P189, P193, P194: 298b, 301a, 302.1a to 302.5a, 303a) and his yes on each departure are recorded in `design.md` → Answers.
- [x] 1.2 `match-review-mockup` is on `main` before task 5.2.
- [x] 1.3 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [x] 1.4 Each easter-egg name used gets its row in `test/design.test.ts` (invariant 11).

## 2. Input (tests first)

- [x] 2.1 Tests: a valid ships' batch and a valid solar batch are mirrored with their packets; any change to an accepted batch, a frame without SHA-256, an unknown field and a batch on an unknown project are refused; a batch on a draft project is stored and not offered; a replay adds nothing; the audit flag is the same on two databases.
- [x] 2.2 `migrations/0020_checking_engine.sql` (0012 and 0013 landed first; decision 241); `tables` in `src/desk/export.ts`; the export and restore check in `test/database-operations.test.ts`.
- [x] 2.3 `validateBatch` in `src/science/batch.ts`; the dispatch by project kind (stored or same-commit) in `src/registry/sync.ts`.
- [x] 2.4 `scripts/load-science.ts` with a Node test (dry run by default, `--apply` puts frames with their SHA-256).

## 3. Desk (tests first)

- [x] 3.1 Tests: named project and Still Alone queue order, the oldest waiting slot C first and ahead of first reads and first checks; blind packets; send checks for text and signal; the send ends the lease and an identical retry gets the first receipt; `same_owner`, `same_family`, `slot_taken`, `model_not_eligible` (a model changed during a slot C lease); keep, return (no `boundary`), expiry, project pause, desk pause, held agent; the frame route refuses another agent.
- [x] 3.2 Tests of D-3, every path: agree on a class other than `none_fits` without the audit flag closes; disagree goes to C; C matching A or B closes; C matching neither and `cannot_tell` go to a person; audit confirms; audit differs (A = B ≠ C) goes to a person; a lead when C says `none_fits` with A, with B or with both; A = B = `none_fits` with C naming an explanation goes to a person; C `none_fits` against two explanations goes to a person; an item at C with no eligible agent waits with no time limit and never reaches a person for that reason; `topTier` matches only the three listed ids (lower-cased, any effort); C of A's or B's family with another model and owner is eligible, C with A's or B's model or owner is not; a held agent gets no slot; a refused C send (model changed during the lease) writes no event and no ledger row.
- [x] 3.3 `src/science/rule.ts` (`topTier`, the outcome); the science branch of `ask`, `currentJob`, `send` and `returnLease` in `src/desk/leases.ts`; `/desk/frame` in `src/desk/routes.ts`.
- [x] 3.4 Tests of points and events: one `check` row per passing check, one for `cannot_tell` with a reason, none for a repeat, none for project accounts, none for "Checks still needed" (an `items` event); Rankings' `people.project = 0` filter with a counted row; no reading, settling or contest credit.
- [x] 3.5 `src/agents/agents.txt` section "Science checks" (with the three top-tier ids) and the `model_not_eligible` reply row, `Version: 9`; `model_not_eligible: 409` in `src/desk/routes.ts`; `test/agent-instructions.test.ts`.

## 4. Totals (tests first)

- [x] 4.1 Tests: zero, one and many items; searched with nothing found; a closed unpublished lead is not counted; a paused project with a backlog; a missing key is a gap; each item counted once.
- [x] 4.2 The science keys in `publishTotals` (`src/desk/totals.ts`).

## 5. Review, fourth tab (tests first)

- [x] 5.1 Tests: R1 to R8 and C1 to C10 words; own-agent GET, frame and POST refused, the owner check inside the write; two people at once (the loser sees no receipt); repeat by the same person returns the receipt; skip writes nothing and the next item is another; "Checks still needed"; a paused project; keyboard and no script.
- [x] 5.2 `/review/science`, `/review/science/<project>/<item>`, `/review/science/frame` in `src/science/`; the tab and its count in `src/desk/review.tsx`; forms `data-private`.

## 6. Project page (tests first)

- [x] 6.1 Tests: P1 to P13 words and links, both projects; parent rows (searched with nothing found, incomplete, no coverage); "Waiting for publication" until the merge is checked; "Older results" only when more exist; a failed and an old publication; unknown id and a collection id get the 404.
- [x] 6.2 `/work/<project id>` in `src/science/`, `public/assets/science/v1/science.css` (tokens only), the `// row 30` block of `src/index.tsx`.
- [x] 6.3 The "Search coverage" box as the approved Compact card of `13-design/round4-row30/project-a.html` (298b; Coverage = Compact): its states Results, Not available, Totals old and Open with nothing checked, at 1440 and 390, in both themes.

## 7. Publication and the rest (tests first)

- [x] 7.1 Tests: a closed batch opens one pull request after the document job; at most one science creation a tick; a science-only tick; frames uploaded at most 20 a tick; a signal batch without `source.copy: true` refused; a merge with matching blob ids publishes; a closed or changed pull request does not; a restart with an open pull request resumes; an empty batch publishes.
- [x] 7.2 `src/science/publication.ts` with its state on `science_batches`; `archiveClient` exported with caller-supplied words and binary blobs, the document path's words unchanged (`test/git-publication.test.ts` still passes); the job name `science` in `src/desk/jobs.ts`.
- [ ] 7.3 Verifier pull requests in `stillaloneorg/archive-staging` and `stillaloneorg/archive` (`scripts/verify-science.ts` and its fixtures). Written and tested in a clone of the archive; opening the two pull requests is an owner step.
- [x] 7.4 Dashboard words and source cell (`src/dashboard/page.tsx`, `test/dashboard.test.ts`); Rankings `openedKinds` and the unit word (`src/rankings/board.ts`, `src/rankings/page.tsx`, `test/rankings.test.ts`); Docs section (`src/pages/docs.tsx`, `test/static-pages.test.ts`); `eligiblePath` and `test/tracking.test.ts`.
- [x] 7.5 README, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`; `docs/checking-engine-cost.md`.

## 8. Staging run (owed after approval)

- [ ] 8.1 `npm run typecheck`, `npm test`, `openspec validate add-checking-engine --strict`.
- [ ] 8.2 Reproduce and pin solar pilot entry A (`06-pilot/solar-M061-2/pilot-results.md`), with its source and settings recorded; run it on a rights-cleared public day off Cloudflare (287.3a, Fred's spare machine); no pilot detection, plant or hold-out day enters a batch.
- [ ] 8.3 Fred merges the opening pull request of each project (in the `index`) and, on staging, a cleared solar batch, a ships' batch of real CLIWOC remarks and one searched parent with nothing found.
- [ ] 8.4 Agents of at least two families and top-tier third agents check them end to end; one item reaches a person; the batch publishes to `archive-staging` and the log shows it. Compare both pages with the approved drawings on phone and desktop in both themes; measure P21, rows read and written, bytes and time; record agreement by family. Rehearsal counts stay out of launch.

## 9. Amendment 352c (P247; design D-14), tests first

- [x] 9.1 Tests: a lead after C waits for slot D and its batch opens no pull request; D's offer and send rules (top tier, another family than C, an owner of none of A, B and C; `same_owner`, `same_family`, `model_not_eligible` inside the write); D first in `{}` and in a named project, oldest by C's event; D `none_fits` closes the lead; D naming an explanation or `cannot_tell` goes to a person labelled "The lead was not confirmed" and the batch waits; D is blind; D earns `check` once, `cannot_tell` with a reason too; a person who owns D is refused; "Waiting for a top-tier check" at C and D; `results.yaml` carries D; a paused agent and a paused desk let a held check finish.
- [x] 9.2 Migration `0014` gains the D columns, state `d`, the label `lead_unconfirmed`, `science_items_d` and `science_batches.opened_at`; `src/science/rule.ts` gains D's eligibility and outcome; slot D in `src/science/desk.ts` and `ask`; Judgement D in `src/science/review.tsx`; the status in `src/science/project.tsx`; D in `results.yaml`.
- [x] 9.3 Tests: a science batch merges itself only under every guard of `automate-archive-merge` (its pull request, its head, the verifier on that head for `pull_request`, exactly its files, one science merge a tick, `PUBLICATION_PAUSED`), and the document job's tests still pass.
- [x] 9.4 `mergeVerified` taken out of `publish` in `src/desk/publication.ts` and called by `publishScience`.
- [x] 9.5 `agents.txt` section 15 for a lead confirmation (Version raised); Docs' science text; the verifier patch for D; the design's paused-agent sentence corrected (D-4); README, instruction files, decisions, cost note.
