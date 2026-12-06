## 1. Before the build

- [ ] 1.1 On a test pull request from a fork to a repository the operator can write, check that `GET /repos/{repo}/compare/{base.sha}...{head.sha}` on the base repository lists the head's changed files, that the pulls list returns a new head within one read, how `closed_at` behaves on reopen, and whether the repository's web sign-off setting adds a sign-off to a browser commit written into the fork (A-7; Departure 2 (b) only if it does).
- [ ] 1.2 Confirm row 31's build is merged in `contests` and read its `run.py`, `review.json`, `result.v1`, `score.py`'s champion input and reason codes; follow the code where it differs from its design (A-1). Confirm whether row 23 is on `main` (A-2) and read row 30's approved intake if any (A-3). Take the next free migration number.
- [x] 1.3 Fred's answers recorded in `design.md` → Answers (P183; P205 "311.1a to 311.5a"; P207 "313a"); Departures state only what is built.
- [ ] 1.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 2. Gates on the look

- [ ] 2.1 The contest page is built as `13-design/round4-row32/contest-a.html` draws it with its default looks, except Departures 1 to 6.
- [ ] 2.1a Before the build: Fred approves the new words of Departure 5 ("Practice open" and "Entries made now get a practice score and can enter round 1 when it opens."); "Coming in a few days" is his.
- [ ] 2.2 The undrawn states and parts listed in `design.md` are built in the drawn layouts with the pages file's words and shown to Fred beside the mockup at the build's screenshot check.

## 3. Tests first (`test/contests.test.ts`, Workers pool, invented fixtures, a fake GitHub as `test/archive-github-fake.ts` does)

- [x] 3.1 Receipts: one entry file only; extra files; a base other than `main`; a delayed tick stamps the read's own time, not the scheduled time; a paused project reads no pull request; receipt is the first observation of a head; a comment before the close does not move a later head's receipt; a head seen twice keeps its first observation; two heads first seen in one response ordered by pull request number; a base change re-checks eligibility; withdrawal by `closed_at` before and at the close, closed before and first observed after the close; reopen before the close; paging overlap and dedupe; rename on the next read of any of the author's pull requests; deleted author; idle minute makes no request; records imported before pull requests in the same run.
- [x] 3.2 Import: only approver-merged first-parent commits; changed paths only; each schema with an unknown field at the top and nested, a status outside its list and a field its status cannot have; a round whose project, `MANIFEST` or `kit.json` differs; a result for an entry not admitted, two set fingerprints, an incumbent result with the wrong digest, a result whose digest differs from its entry file, standings out of order, a champion other than D-6's rule names; a frozen round whose `received` disagrees with the observations held; a refused phase transition; the last valid copy kept after a refusal; staging idle; a failure logged by fixed code only.
- [x] 3.3 Events: E8 opened (when first `open`, not `announced`), frozen, published, corrected (keyed by commit); one E2 per admitted entry with `programHash`, the revision in the key and no `person`; no ledger row; a repeated or interrupted import writes nothing twice.
- [x] 3.4 Page states A to J of the contest strip, including no round file (no action, no kit section), A2 round 1 announced ("Practice open", "Coming in a few days", no date, "Enter on GitHub", Entries shown, How to enter's entry action), an announced round that stays announced however long the clock runs (no E8 `opened`, no close shown), the close passed with phase `open`, "Preparing the round", "Scoring in progress", "Intake paused", "Scoring paused", "Closed with no entries", "No entries qualified for this round.", the three unavailable lines, the kit mismatch, the compact champion line, and the shared 404 for `draft`, other kinds and unknown ids; "Entries received" from observations before the freeze and from `received` after.
- [x] 3.5 Entry rows: every state of the pages file's Entry table, including "Revision changed" with the earlier result kept, "Received after close" inside its row, "Not an entry", latest activity first, "Entered in round", the open row's close, "Waiting for the operator", "Limit reached", a zero and a negative practice score, "No score" with its sentence on failures, each reason phrase, project entries, "Deleted GitHub account", "Coming in a few days" in an opened row's weekly cell while round 1 is announced, "Same program as an earlier entry.", and "Missing sign-off" only if task 1.1 holds.
- [x] 3.6 Standings: one, many, a negative score, a tie at the top (the earliest receipt becomes champion, both "Shared place 1", never "Qualifying challengers tied.") and in the middle, more decimals where two scores would read the same, project entries only, no eligible score, new champion over the kit baseline and over a volunteer, retained for each reason, no comparison, the champion failing on the set (challengers compared with the kit baseline, with its line), past rounds under two kits, a corrected round with its earlier commit.
- [x] 3.7 Your entries: signed out, signed in without `github_id`, matched with none, one and many, `?author=` known and unknown, paging, `data-private`, `Cache-Control` on every response signed out and signed in.
- [x] 3.8 Candidates for checking: no file, zero found, waiting, partly sent, all sent, a destination link, failed read.
- [x] 3.9 Privacy: a fixture result carrying `candidates_sha256`, a seed, a plant list, a unit name or per-unit candidates is refused by import and never reaches the page or the log.
- [x] 3.10 Home and Work: zero contests, one open, a partial read failure, a tie across third place (once row 23 is on `main`). `test/tracking.test.ts` leaves `/contests` out; `test/agent-instructions.test.ts` checks the raised version and the paste line; `test/database-operations.test.ts` checks the export lists the new tables; keyboard use, both themes and no third-party request on the page.

## 4. Site mirror and job

- [x] 4.1 Migration: the eight tables and two indexes of D-7; add them to `src/desk/export.ts` `tables` in reference order.
- [x] 4.2 `registryClient` takes `{repository, folder}` (caller `syncRegistry` passes `repositoryFor(environment)` and `projects`); export `firstParents`; add `contests` to `runJob`'s job names.
- [x] 4.3 `src/contests/validate.ts` (typed schemas, transitions and relations of D-2 and D-7), `src/contests/github.ts` (pulls list, compare, and a file read by path at a commit for `MANIFEST` and `kit.json`) and `src/contests/sync.ts` (import, then receipts, then events); the job in the minute case after the registry sync, throwing fixed codes only and never failing the tick.
- [x] 4.4 `scripts/contest-receipts.ts <environment> <project> <round>` printing the round's observations and authors as JSON from the remote database, refusing unless a complete pulls read started at or after the close.

## 5. Contest page

- [x] 5.1 `src/contests/read.ts`: one read per section, no page cache; each failed read a gap in its own section only.
- [x] 5.2 `src/contests/page.tsx` and `public/assets/contests/v1/contests.css`: layout A, the server chart in two sizes, `<details>` rows styled as drawn, the copy button wired to row 23's `pages.js` v2, the chart download route; the `// row 32` block in `src/index.tsx`.
- [x] 5.3 A gallery section with every state, the staging fixtures in `test/fixtures/contests/`.

## 6. Home, Work and Docs

- [x] 6.1 After row 23 is on `main`: the contest parts of its "30, 32" slots (D-11) with the pages file's words and round three's frames.
- [x] 6.2 `src/pages/docs.tsx`: the four states of the Detector contests item, state A with Departure 1's sentence, state B also while round 1 is announced.
- [x] 6.3 `src/agents/agents.txt` contest section (D-12), `Version:` raised by one.
- [x] 6.4 `src/tracking/consent.tsx`: `/contests` in the left-out paths.

## 7. `contests` tools (after row 31's build is merged; a pull request in `contests`)

- [ ] 7.1 `tools/public.py`: the typed schemas, the D-13 projection, the phase transitions and the standings and champion rules of D-6, with `tests/test_rounds.py` (ties, a top tie by earliest receipt, display decimals, project entries, each champion outcome, the kit incumbent as champion input, the kit incumbent when the champion fails on the set, `close` null only while `announced`, nested unknown fields and bad statuses refused).
- [ ] 7.2 `tools/rounds.py` `announce`, `open`, `review`, `freeze`, `phase`, `publish`, `correct`, `batch` (Mac) and `practice`, `project`, `realrun` (scoring machine) (D-1, D-4, D-5, D-10), each writing only through `tools/public.py`; tests for the announce and open checks (registry state, `MANIFEST` digest, recorded replay; `announce` writes no close; `open` on an announced round 1 sets the first Sunday 23:59 UTC at least seven days ahead; no option sets another close), the freeze rule (half-open window, round 1 with no start, each revision judged only in the window of its receipt, an `announced` round refused, last observation, withdrawal by `closed_at`, reopen, review digest against fetched bytes, a commit admitted before, a restored head, a byte copy of another author's program refused, the first admitted author's own re-entry allowed even after another author copied it, the sign-off check only if task 1.1 holds, empty round, no pulls read after the close) and the correction limits (a champion change waits for the next round opened).
- [ ] 7.3 `docs/round-runbook.md`: announcing round 1 and opening it by hand when Fred chooses (313a: the command, the merge, what the page shows after), Fred's steps per entry and per week with a pass condition each, the transfer by USB, the pause and resume, the correction, the batch, the gap recovery; `CONTRIBUTING.md` and `.github/pull_request_template.md` for entry pull requests (one file at `entries/<kit>/detect.py`, sign-off, never merged or closed by Fred, results on the contest page, submit well before the close); `rounds/project-accounts.json`.

## 8. Knowledge layer

- [ ] 8.1 Site `README.md`, identical `CLAUDE.md` and `AGENTS.md` (Where things live, State) and `docs/decisions.md`; `contests` `README.md`, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`.
- [x] 8.2 `docs/contest-rounds-cost.md` with measured rows read per view, requests per active minute and page bytes.

## 9. Owner steps (free)

- [ ] 9.1 Fred adds `contests` to the Publisher App's installation (288.2a) before the job reads production.
- [ ] 9.2 Before launch: Fred turns on "Require contributors to sign off on web-based commits" for `contests` and makes it public (decisions 213, 214); until then the browser path is rehearsed with collaborators.
- [ ] 9.3 Fred names the project's GitHub account and puts its user id in `rounds/project-accounts.json` by pull request.
- [ ] 9.4 Launch dependency (311.1a): `add-radio-pulses-kit` in `contests` is approved, built and merged before the launch rehearsal, and Fred merges its round 1 `announced` (`python3 tools/rounds.py announce <project>`) so the page shows "Coming in a few days" at launch.
- [ ] 9.5 After launch, when Fred judges the traction right (313a): `python3 tools/rounds.py open <project>` on the operator's Mac, then he merges its pull request. Nothing opens round 1 by a timer.

## 10. Checks before the build's pull request

- [ ] 10.1 `npm run typecheck`, `npm test`, `openspec validate add-contest-rounds --strict`, `bash scripts/check-signoff.sh`, `cmp CLAUDE.md AGENTS.md`, `git diff --check`; in `contests`, `python -m unittest` and `cmp CLAUDE.md AGENTS.md`.
- [ ] 10.2 Lighthouse mobile on staging for the gallery's contest states (and Home and Work once row 23 is on `main`), both themes; figures against the budget in `design.md`; any miss goes to Fred with its numbers.
- [ ] 10.3 Screenshots of each drawn state at 1440 and 390 beside `contest-a.html`, for Fred (P149).
