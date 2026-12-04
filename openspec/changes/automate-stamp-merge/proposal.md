## Why

Row 14 (`add-nightly-stamp`) has the archive's own workflow, `.github/workflows/stamp.yml`, write each night's manifest and its OpenTimestamps proof under `proofs/<date>/`, upgrade earlier proofs, and, since `add-algorand-stamp`, record the Algorand stamp beside them. It then opens one "Stamp proofs" pull request from `stamp/nightly`, and Fred merges it by hand (row 14 D-4). Until he does, that night's proof is not on `main` and the desk cannot mirror it.

On 2026-12-04 Fred said he does not want to click merges that the checks already decided (P197: "something that doesnt require myself clicking dozens or hundreds of open PRs"). He chose that the publication job merges its own document pull requests (P198, "305a"; `automate-archive-merge`, on `main` as 1e2ed49, P226). He then ordered the same for the stamp (P207, "315a"): "the nightly stamp's pull request gets the same self-merge in a separate small change". The standing rule P184 applies: people are the last resort, not a step on every night's path.

## What Changes

- **The stamp workflow merges its own pull request.** At the end of each run, a new step in `stamp.yml` merges the open "Stamp proofs" pull request with a merge commit. It merges only when all of these hold: the pull request comes from this repository's `stamp/nightly` and targets `main`; its head is exactly the commit this run pushed or read; it adds or changes only regular files with the four proof names under `proofs/<date>/`; and row 14's own steps in this run succeeded, including the tests of `main`'s scripts that wrote those files. The step pins the head (`--match-head-commit`). It makes at most one merge call a run, and the workflow runs once a night (design D-1, D-2).
- **Who merges: the archive's workflow, not the site.** The pull request is opened by the workflow's own `GITHUB_TOKEN`. The same token already has `contents: write`, which GitHub's merge endpoint needs, so the merge needs no new token, permission, setting, secret, site code or Worker change (D-1).
- **"Verify archive" is not waited for.** On a pull request opened with `GITHUB_TOKEN`, "Verify archive" does not run without a person's approval (GitHub's documentation says it waits for one; row 14 saw no run start). On a pull request that touches only `proofs/`, that check would run the same tests on the same scripts and find no document. The stamp run's own test step stands for it, as row 14 already says (D-3).
- **One pause.** A new repository variable in the archive, `STAMP_MERGE_PAUSED`, with any non-empty value, stops the merge step. The workflow still stamps, upgrades and opens or updates its pull request, which waits for a person, as it does today. The site's `PUBLICATION_PAUSED` is a Worker secret that the archive's workflow cannot read, and the stamp lands no text, so the two switches stay separate (D-4).
- **Failures show where they already show.** If the run fails, GitHub sends its failed-run notice. A guard that refuses fails the run with one fixed line and leaves the pull request open. A red night is not merged, and the next green night merges what is open. If nothing lands for 60 hours, the site's `stamps` job reports `stamp overdue` (D-5).
- **The words follow.** The archive changes its golden-rule exception, its State, its README stamp paragraph, the pull request's own body, and one decision row. The site changes `CLAUDE.md`, `AGENTS.md`, the README's "Nightly stamp" paragraph, `docs/nightly-stamp-cost.md` and one row in `docs/decisions.md` (D-8).

Not in scope, each a possible later change: a proof checker that re-reads each night's files before the merge, beyond the tests and the path rule; approving or waiting for "Verify archive" on the stamp pull request; merging the stamp in `archive` before launch (row 14 task 7.4 still moves the job there); merge rules at launch (decision 221).

## Ease of use and efficiency (P123)

No volunteer, agent or page changes. Fred stops merging one pull request a night, and each night's proof reaches `main` within the same run, at the end of the nightly run, instead of waiting for him. The desk's hourly mirror then sees it at the next minute 7. The run gains a few seconds and starts no new run.

## What Fred should know

- After this change, no person looks at the stamp pull request before it lands. It holds only hashes, proofs and Algorand records, written by `main`'s tested scripts. A guard refuses anything else.
- Pause: `gh variable set STAMP_MERGE_PAUSED --body on --repo stillaloneorg/archive-staging`. Lift: `gh variable delete STAMP_MERGE_PAUSED --repo stillaloneorg/archive-staging`. To stop a run already in progress as well, cancel it (design D-4). While it is set, merge the pull request by hand as today, or leave it: the first unpaused run merges everything open.
- A night whose Bitcoin stamp fails stays unmerged until the next green night (row 14's red run already tells you). An Algorand failure does not hold the Bitcoin proofs back: the run still merges, then turns red (D-2).
- Each night that lands leaves two commits on the archive's `main`: the proof commit and the merge commit.
- No owner step is new. You merge this change's archive pull request, which is not a stamp pull request, after the three archive patch sets already queued for the recreated `archive-staging` (D-9).
- No Open Question.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `nightly-stamp`: "Proofs live in the archive and are upgraded until confirmed". `main` changes only by the merge of the workflow's own pull request. One requirement is added: "The stamp workflow merges only its own proofs pull request, unless paused". The base is row 14's spec, `openspec/changes/add-nightly-stamp/specs/nightly-stamp/spec.md`, which is merged on `main` and not yet archived. As in `automate-archive-merge`, this delta stands against the unarchived change until the housekeeping archive.

## Impact

- **Archive (`archive-staging`; `archive` at launch):** `.github/workflows/stamp.yml` gains one step, and the pull request's body changes. `scripts/stamp-status.ts` gains a `proofs-only` mode. `scripts/stamp-status.test.ts` gains tests. `README.md`, `CLAUDE.md` = `AGENTS.md` and `docs/decisions.md` (row 11) change. The patch is built on tree `8de4e78`, after row 14's, `automate-archive-merge`'s and `add-algorand-stamp`'s patch sets.
- **Site:** words only: `CLAUDE.md`, `AGENTS.md`, `README.md`, `docs/nightly-stamp-cost.md`, `docs/decisions.md`. No code, test, migration, binding, cron, route, secret or page changes.
- **Cost:** at most one more billed Actions minute a night while private (about $0.19 a month), from the included usage, so $0 billed while the spending limit stays zero (design D-7).
- **Owner:** he merges the archive pull request (task 4.2) and uses the pause only if needed.
