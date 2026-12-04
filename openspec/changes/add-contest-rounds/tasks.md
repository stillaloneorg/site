## 1. Before the build

- [ ] 1.1 On a test pull request to a repository the operator can write, check that GitHub moves the pull request's `updated_at` on every push to its head, including from a fork, and that `GET /pulls/{n}/files` lists the head's changed files. If `updated_at` does not move, the receipt is the read's own time (D-3) and the design's Risks say so.
- [ ] 1.2 Confirm row 31's build is merged in `contests` and read its `run.py`, `review.json`, `result.v1` and reason codes; follow the code where it differs from its design (A-1). Confirm whether row 23 is on `main` (A-2) and read row 30's approved intake if any (A-3). Take the next free migration number.
- [ ] 1.3 Record Fred's answers to Questions 1 and 2 and to each departure in `design.md` → Answers; build a departure only as answered, an unanswered one not at all.
- [ ] 1.4 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 2. Gates on the look

- [ ] 2.1 The contest page is built as `13-design/round4-row32/contest-a.html` draws it with its default looks, except the departures Fred approved (1.3).
- [ ] 2.2 The undrawn states and parts listed in `design.md` are built in the drawn layouts with the pages file's words and shown to Fred beside the mockup at the build's screenshot check.

## 3. Tests first (`test/contests.test.ts`, Workers pool, invented fixtures, a fake GitHub as `test/archive-github-fake.ts` does)

- [ ] 3.1 Receipts: one entry file only; extra files; a paused project; receipt from `updated_at`; a head seen twice keeps its first receipt; a force-push back to an older head; withdrawal before and after the close; reopen; rename; deleted author; idle minute makes no request; one page of pull requests read until `updated_at` stops being newer.
- [ ] 3.2 Import: only approver-merged first-parent commits; changed paths only; each schema with an unknown field at the top and nested; a round whose project or kit differs from the registry; the last valid copy kept after a refusal; staging idle.
- [ ] 3.3 Events: E8 opened, frozen, published, corrected; one E2 per admitted entry with `programHash`; no ledger row; a repeated or interrupted import writes nothing twice; a deleted person's account leaves `person` null.
- [ ] 3.4 Page states A to J of the contest strip, including the close passed with phase `open`, "Preparing the round", "Scoring in progress", "Intake paused", "Scoring paused", "Closed with no entries", "No entries qualified for this round.", the three unavailable lines, the kit mismatch, and the shared 404 for `draft`, other kinds and unknown ids.
- [ ] 3.5 Entry rows: every state of the pages file's Entry table, including "Revision changed" with the earlier result kept, "Received after close", "Waiting for the operator", a zero and a negative practice score, "No score" on failures, each reason phrase, an unknown code, project entries, "Deleted GitHub account".
- [ ] 3.6 Standings: one, many, a negative score, a tie at the top and in the middle, four-decimal display when one decimal collides, project entries only, no eligible score, new champion over the kit baseline and over a volunteer, retained for each reason, no comparison, past rounds under two kits, a corrected round with its earlier commit.
- [ ] 3.7 Your entries: signed out, signed in without `github_id`, matched with none, one and many, `?author=` known and unknown, paging, `data-private`, `Cache-Control` on every response signed out and signed in.
- [ ] 3.8 Candidates for checking: no file, zero found, waiting, partly sent, all sent, failed read.
- [ ] 3.9 Privacy: a fixture result carrying `candidates_sha256`, a seed, a plant list or per-unit candidates is refused by import and never reaches the page or the log.
- [ ] 3.10 `test/tracking.test.ts` leaves `/contests` out; `test/agent-instructions.test.ts` checks the raised version and the paste line; keyboard use, both themes and no third-party request on the page.

## 4. Site mirror and job

- [ ] 4.1 Migration: the six tables and three indexes of D-7; add them to `src/desk/export.ts` `tables` in reference order.
- [ ] 4.2 `registryClient` takes the repository (caller `syncRegistry` passes `repositoryFor`); export `firstParents`; add `contests` to `runJob`'s job names.
- [ ] 4.3 `src/contests/validate.ts` (closed schemas of D-2) and `src/contests/sync.ts` (receipts, import, events); the job in the minute case after the registry sync, its failure logged by code and never failing the tick.
- [ ] 4.4 `scripts/contest-receipts.ts <environment> <project> <round>` printing the round's receipts as JSON from the remote database.

## 5. Contest page

- [ ] 5.1 `src/contests/read.ts`: one read per section, kept 60 seconds per Worker by mirror commit; each failed read a gap in its own section only.
- [ ] 5.2 `src/contests/page.tsx` and `public/assets/contests/v1/contests.css`: layout A, the server chart in two sizes, `<details>` rows, the copy button wired to row 23's `pages.js` v2, the chart download route; the `// row 32` block in `src/index.tsx`.
- [ ] 5.3 A gallery section with every state, the staging fixtures in `test/fixtures/contests/`.

## 6. Home, Work and Docs

- [ ] 6.1 After row 23 is on `main`: the contest parts of its "30, 32" slots (D-11) with the pages file's words and round three's frames.
- [ ] 6.2 `src/pages/docs.tsx`: the four states of the Detector contests item; Departure 1 only if approved.
- [ ] 6.3 `src/agents/agents.txt` contest section (D-12), `Version:` raised by one.
- [ ] 6.4 `src/tracking/consent.tsx`: `/contests` in the left-out paths.

## 7. `contests` tools (after row 31's build is merged; a pull request in `contests`)

- [ ] 7.1 `tools/public.py`: the closed schemas, the D-13 allowlist and the standings and champion rules of D-6, with `tests/test_rounds.py` (ties, display decimals, project entries, each champion outcome, nested unknown fields refused).
- [ ] 7.2 `tools/rounds.py` `open`, `review`, `practice`, `freeze`, `publish`, `correct`, `batch` (D-4, D-5, D-10), each writing only through `tools/public.py`; tests for the freeze rule (deadline, withdrawal, change after review, already frozen, sign-off if approved, empty round).
- [ ] 7.3 `docs/round-runbook.md`: Fred's steps per entry and per week with a pass condition each, the pause and resume, the correction, the batch; `CONTRIBUTING.md` and `.github/pull_request_template.md` for entry pull requests (one file at `entries/<kit>/detect.py`, sign-off, never merged, what happens next); `rounds/project-accounts.json`.

## 8. Knowledge layer

- [ ] 8.1 Site `README.md`, identical `CLAUDE.md` and `AGENTS.md` (Where things live, State) and `docs/decisions.md`; `contests` `README.md`, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`.
- [ ] 8.2 `docs/contest-rounds-cost.md` with measured rows read per view, requests per active minute and page bytes.

## 9. Owner steps (free)

- [ ] 9.1 Fred adds `contests` to the Publisher App's installation (288.2a) before the job reads production.
- [ ] 9.2 Before launch: Fred turns on "Require contributors to sign off on web-based commits" for `contests` and makes it public (decisions 213, 214); until then the browser path is rehearsed with collaborators.
- [ ] 9.3 Fred names the project's GitHub account and puts its user id in `rounds/project-accounts.json` by pull request.

## 10. Checks before the build's pull request

- [ ] 10.1 `npm run typecheck`, `npm test`, `openspec validate add-contest-rounds --strict`, `bash scripts/check-signoff.sh`, `cmp CLAUDE.md AGENTS.md`, `git diff --check`; in `contests`, `python -m unittest` and `cmp CLAUDE.md AGENTS.md`.
- [ ] 10.2 Lighthouse mobile on staging for the gallery's contest states (and Home and Work once row 23 is on `main`), both themes; figures against the budget in `design.md`; any miss goes to Fred with its numbers.
- [ ] 10.3 Screenshots of each drawn state at 1440 and 390 beside `contest-a.html`, for Fred (P149).
