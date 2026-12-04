## Context

Facts were read on 2026-12-04 from the site's `main` at `15d7539` (decision rows rechecked at `79381d7`, where rows 201 to 207 are taken), and from the archive with every queued patch set applied in order to a clone of `archive-staging` at `5a4640f`. The resulting tree is `8de4e78`, as recorded. The patch sets are row 14's four, then `automate-archive-merge`'s two (`after-row-14/`), then `add-algorand-stamp`'s four (`after-automate-archive-merge/`). None is applied to a live archive yet: they wait for the recreated `archive-staging` (decision 184).

| Fact | Where |
| --- | --- |
| `stamp.yml` runs at `30 2 * * *` and by hand, one run at a time (`concurrency: stamp`), only in `archive-staging` until launch, on `ubuntu-24.04`, with `permissions: { contents: write, pull-requests: write }`. | archive `.github/workflows/stamp.yml` at `8de4e78` |
| Its steps: checkout of `main` (`persist-credentials: false`); `DATE`; Node 24; the `.ots` client; the Algorand setup (`continue-on-error`); `node --test` of the three test files on `main`'s scripts; "Upgrade and submit nightly proofs" (copies `scripts/` to `$RUNNER_TEMP/scripts`, checks out `stamp/nightly` or restarts it from `main`, sets `OPEN`, `LEASE`, `STAMP_FAILED`); the Algorand stamp (`continue-on-error`); "Commit nightly proofs and open the pull request"; "Fail the run when an Algorand step failed". | same |
| The commit step stages only `manifest.txt`, `manifest.txt.ots`, `status.json` and `algorand.json` at `proofs/<date>/`. It exits 1 if any staged path is outside `proofs/`. It commits as `github-actions[bot]` with the operator's `Signed-off-by:` line, pushes with `--force-with-lease` against `LEASE` and checks the remote tip with `ls-remote`. It opens "Stamp proofs" with `gh pr create` when no pull request was open, and ends with `exit 1` when `STAMP_FAILED` is 1. | same, lines 83 to 114 |
| The open pull request is found with `gh pr list --head stamp/nightly --state open`, counting only `isCrossRepository == false`. | same, line 53 |
| The pull request's body says "@fredestante merges it". The archive's golden rule makes one exception, for the site's document pull requests. Its State and README say Fred merges the stamp pull request. Decision 3 says "which @fredestante merges". | archive `stamp.yml` line 109, `CLAUDE.md`, `README.md` line 66, `docs/decisions.md` |
| The README says `verify.yml` does not run on the stamp pull request "because the workflow opens it with its own token". | archive `README.md` line 66; row 14 D-4 |
| GitHub now says: "when a workflow using `GITHUB_TOKEN` creates or updates a pull request, the resulting `pull_request` event creates workflow runs in an approval-required state … a user with write access … can start the runs by selecting Approve workflows to run". | [measured: docs.github.com, "Triggering a workflow" and "GITHUB_TOKEN", read 2026-12-04] |
| Merging a pull request (`PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge`) needs the repository permission Contents: write. Its `sha` field is the "SHA that pull request head must match to allow merge", and a mismatch returns `409`. | [measured: docs.github.com, "Permissions required for fine-grained personal access tokens", Contents section; REST "Merge a pull request"; read 2026-12-04] |
| `gh pr merge` has `--merge`, `--match-head-commit <SHA>`, `--subject` and `--body`. | [measured: cli.github.com/manual/gh_pr_merge, read 2026-12-04] |
| The "Allow GitHub Actions to create and approve pull requests" setting governs creating and approving pull requests. It does not cover merging. Row 14 task 2.4 already turns it on. | [measured: docs.github.com, "Managing GitHub Actions settings for a repository", read 2026-12-04] |
| GitHub shows auto-merge "only on pull requests that cannot be merged immediately", for example when a branch protection rule requires reviews or status checks. Branch protection is not enforced on private repositories of the Free plan (decision 221). | [measured: docs.github.com, "Automatically merging a pull request" and "Managing auto-merge …", read 2026-12-04] |
| Repository variables are available to private repositories. On GitHub Free, only organisation-level secrets and variables are not. "If a configuration variable has not been set, the return value of a context referencing the variable will be an empty string." The archive already uses one, `ALGORAND_STAMP_ADDRESS`. | [measured: docs.github.com, "Store information in variables", read 2026-12-04]; archive decision 9 |
| A standard Linux runner draws $0.006 a minute from the included compute usage on a private repository, and a public repository's runs are free. | [measured: docs.github.com, "GitHub Actions billing", read 2026-12-04] |
| The site's hourly mirror (`mirrorStamps`, minute 7) reads only `main`. `stamp overdue` fires when a published file has waited 60 hours for a manifest, and `proof overdue` when a written night has waited 72 hours for Bitcoin. | `src/desk/stamps.ts`, `docs/nightly-stamp-cost.md` |
| No page, email or `agents.txt` text says who merges the stamp pull request. | `git grep -i "stamp"` over `src/pages`, `src/dashboard`, `src/agents/agents.txt` |

Fred's orders: P197, P198 ("305a"), P207 ("315a": the stamp's pull request gets the same self-merge in a separate small change), P226, P184 (agent-first), P155 (any extra cost needs his approval), P123 (ease of use first).

## Goals / Non-Goals

Goals: each night's stamp pull request lands without a person. Only that pull request merges, only at its own head, only with the four named proof files, and only after the run's own checks passed. One switch stops it. Nothing else about the stamp changes.

Non-goals (each a possible later change; nothing is built): a proof checker run on the head before the merge; approving, waiting for or removing "Verify archive" runs on the stamp pull request; running the job in `archive` before launch; merge rules and required checks at launch (decision 221, row 14 task 7.4); GitHub's auto-merge.

## Decisions

### D-1. Who merges: the archive's own workflow

Two places could merge it.

- **(a) The stamp workflow itself**, as a last step of the same run. The token that opened the pull request has `contents: write` (`stamp.yml`'s `permissions`), which is the permission the merge endpoint needs (Context). It needs no new token, permission, setting, secret, cron or site code. It runs where the files were just written and tested, and the head it pins is a commit it pushed itself.
- **(b) The site's publication job**, as for documents. The Publisher App can already merge in the archive (contents write). But the guards could not be the same. The pull request was opened by GitHub Actions, not by the job, so the job has no row of its own to pin a head to. "Verify archive" does not run on this pull request without a person's approval (D-3), so the job's "latest successful run on the head" never exists. The stamp workflow's own run is a `schedule` run on `main`, not on the pull request's head. (b) would need a new code path in `publication.ts`, a new compare rule for `proofs/`, fake GitHub routes, tests, and a Worker deploy, and it would couple the stamp to the minute job.

**Chosen: (a).** It is the smaller change and keeps every guard (D-2). It changes neither cost nor anything Fred must do, so it is not put to him.

### D-2. The merge step and its guards

A new step, "Merge the nightly pull request", sits after "Commit nightly proofs and open the pull request" and before "Fail the run when an Algorand step failed". Its condition is `if: vars.STAMP_MERGE_PAUSED == ''`. Because there is no `always()`, GitHub's default `success()` also applies: the step runs only when every earlier step that does not continue on error succeeded. Those steps are the checkout, the installs, `node --test` of `main`'s scripts, the upgrade and stamp step and the commit step. The commit step exits 1 when the Bitcoin stamp failed (`STAMP_FAILED`), so a red Bitcoin night never merges. The Algorand steps continue on error by design (archive decision 9), so an Algorand failure does not hold the Bitcoin proofs back. Any `algorand.json` on the branch was written by `main`'s copied script only after its tests passed (archive decision 9), so nothing untested is merged. The last step still turns the run red.

The step uses the run's `GITHUB_TOKEN` (`GH_TOKEN`) for `gh`; it makes no Git network call. It stops at the first guard that fails.

1. **Find the pull request.** `gh pr list --repo "$REPOSITORY" --head stamp/nightly --state open --json number,isCrossRepository,baseRefName,headRefOid`, keeping only `isCrossRepository == false`. None: exit 0 (an idle night, or a pull request just created and not listed yet: a green run with no merge, and the next run merges it [accepted]). More than one: `stamp merge: pull request`, exit 1.
2. **It targets `main`.** `baseRefName` is `main`, else `stamp merge: pull request`. Who opened the pull request is not checked, as `automate-archive-merge` cut its own opener check: anyone who could open one from `stamp/nightly` could as well push to the workflow's own, and guards 3 and 4 treat both the same; a login check resting on `gh`'s rendering of the bot [estimated] could only stop every merge.
3. **Its head is this run's commit.** `headRefOid` equals `git rev-parse HEAD`: the commit the commit step pushed and checked with `ls-remote`, or, on a night with nothing new, the tip the upgrade step fetched while a pull request was open. Else `stamp merge: head moved`.
4. **It brings only proof files.** `node "$RUNNER_TEMP/scripts/stamp-status.ts" proofs-only origin/main HEAD`, with the `origin/main` the upgrade step fetched; a later document merge on `main` does not move the merge base, and a stale `origin/main` can only make the check stricter. This is `main`'s copy of the script, as row 14 runs every script. The new mode reads `git diff -z --raw --no-renames origin/main...HEAD`, which is the three-dot form, so documents that landed on `main` after the branch point are not counted. It exits 0 only when the list is not empty and every entry has status `A` or `M`, new mode `100644` (a regular file, so a symbolic link or an executable at an allowed name is refused) and a path matching `^proofs/[0-9]{4}-[0-9]{2}-[0-9]{2}/(manifest\.txt|manifest\.txt\.ots|status\.json|algorand\.json)$`. Any other result, and any failure of `git diff` itself (an unknown ref, no merge base, a spawn error, output past the buffer, a list with an odd number of fields), exits 1 with `FAIL proofs-only`, and the step prints `stamp merge: not proofs only`. That rule refuses a deletion, a rename (which `--no-renames` shows as a deletion and an addition), a nested path, a symbolic link, a script, a workflow, a document file and an empty diff. The commit step already refuses staged paths outside `proofs/`. This guard covers the whole pull request, including commits from earlier nights and any push by a person.
5. **Merge.** `gh pr merge "$NUMBER" --repo "$REPOSITORY" --merge --match-head-commit "$HEAD" --subject "Stamp proofs (#$NUMBER)" --body "<the operator's Signed-off-by: line>"`. The body is the same line the commit step uses, because every archive commit carries one. GitHub refuses with `409` if the head moved after step 3 (Context). Any refusal prints `stamp merge: refused` and exits 1, and the pull request stays open. On a normal night the pull request is created and merged seconds apart; GitHub may refuse that with `405` while it still computes mergeability, or because a document merge just changed `main` [not verified: task 5.1 records a create-then-merge night]. The cost is a red run and a day's wait, inside the 60-hour `stamp overdue` limit; no retry is built until it is seen failing.

The fixed lines name no file or value, so a run's log holds nothing that a guard read. Each run makes at most one merge call. Runs are one a night plus any Fred starts by hand, one at a time (`concurrency`). A paused run and a run that finds no pull request end green; every other refusal ends red.

Two races stay, each a window of a few seconds that needs write access to the archive [accepted, as `automate-archive-merge` accepted its own]: a writer retargets the pull request's base after guard 2 (the merge call pins the head, not the base), or pushes to `stamp/nightly` between guard 3 and the merge call (GitHub then refuses with `409`, and the run ends `stamp merge: refused`).

If the repository setting `delete_branch_on_merge` (row 13 task 2.7) is on, GitHub deletes `stamp/nightly` after the merge. The next run then finds no pull request and restarts the branch from `main` with an empty lease, as row 14 D-4 step 1 already does. If the setting is off, the lease is the old tip and the forced push replaces it, which is also row 14's path.

### D-3. "Verify archive" on the stamp pull request

The brief for this change asked for a merge "only after the verifier passed on that commit". For a stamp pull request that means the following.

- GitHub's documentation now says the "Verify archive" run for this pull request is created in an approval-required state (Context); row 14 recorded that no run starts [not verified which holds: task 5.1 records it]. Either way nobody approves it, so it never runs. Row 14's sentence that `verify.yml` "does not run" on it becomes "is not waited for".
- If someone approved it, it would run the head's `scripts/*.test.ts` and `cmp CLAUDE.md AGENTS.md`, then verify the touched documents. Guard 4 proves the head changes nothing outside `proofs/<date>/`. So the head's scripts, tests, workflows and instruction files are `main`'s, and there is no document to verify. The stamp run's own test step already ran those tests on `main`'s scripts, and the same scripts wrote the files. That is the check that passed on this commit's content. The merge commit's tree is `main`'s tree plus the proof files: every file outside `proofs/<date>/` in it is `main`'s, the files this run tested unless `main`'s scripts changed during the run (a test run on the head itself would test older copies of the same scripts, not the ones that land).
- Approving and then waiting for that run would need `actions: write` for the token, a polling loop billed by the minute, and a second notion of "green", for no added check. That option is refused.

If "Verify archive" turns out to run on its own for a workflow-created pull request (the documentation changed once already), nothing here changes. The step does not read it.

### D-4. The pause

The pause is one repository variable in the archive, `STAMP_MERGE_PAUSED`. Any non-empty value pauses. It is plain and not secret, it is read in the step's `if:`, and an unset variable reads as an empty string (Context).

- **Paused:** the merge step is skipped. Everything else runs as row 14 built it: upgrade, stamp, the Algorand stamp, the commit, and opening the pull request or adding to it. Nights pile up on the one pull request, as they did before this change. Fred may merge it by hand.
- **Lifted:** the next run merges whatever is open, because guard 3 accepts the fetched tip on a night with nothing new. To merge at once, start the workflow by hand: `gh workflow run stamp.yml --repo stillaloneorg/archive-staging`.
- **When it applies:** the step's `if:` reads the variable when the step is reached [not verified: whether a run already in progress sees a value set after it started; task 5.1 checks it]. For an immediate stop, set the variable and cancel the run in progress: `gh run list --repo stillaloneorg/archive-staging --workflow stamp.yml --status in_progress`, then `gh run cancel <run id> --repo stillaloneorg/archive-staging`.
- **Why not `PUBLICATION_PAUSED`:** it is a Worker secret, so the archive's workflow cannot read it, and copying its value into the archive would make two places that must agree. The site's pause exists to stop text leaving the site. The stamp lands no text, only hashes and proofs of files that are already on `main`, so a publication pause does not need to hold proofs back.
- **Why not "disable the workflow":** that also stops stamping and upgrading. The pause stops only the merge.

To see the pause: `gh variable list --repo stillaloneorg/archive-staging`. A forgotten pause is not silent. The site's `stamps` job reports `stamp overdue` after 60 hours, because the night's manifest never reaches `main` [accepted].

### D-5. Failures and where they show

No new state, file or page is added. A guard that refuses, or a merge that GitHub refuses, fails the run, and GitHub sends the failed-run notice row 14 already relies on. The pull request stays open, and the next night adds its commit and tries again. A pull request that keeps failing a guard (a person's commit or a foreign path) stays open until a person closes it or merges it. The site's `stamps` job reports `stamp overdue` once a published file has waited 60 hours, as it does today when Fred's merge is late. No retry loop exists: one merge call at most per run.

| Line | When | The pull request |
| --- | --- | --- |
| (none, green) | paused, or no pull request listed (including one just created and not listed yet) | not merged; the next run merges it [accepted] |
| `stamp merge: pull request` | more than one pull request from this repository's `stamp/nightly`, or a base other than `main` | stays open; a person decides |
| `stamp merge: head moved` | its head is not the commit this run pushed or read | stays open; the next run continues from the moved tip and checks again |
| `stamp merge: not proofs only` | the whole pull request changes anything but regular files with the four names under `proofs/<date>/`, or the diff could not be read | stays open; a person removes the foreign commit or closes it |
| `stamp merge: refused` | GitHub refused the merge (`409`, `405`, or another refusal) | stays open; the next run tries again |

### D-6. What does not change

These stay as they are: the manifest, its bytes, the dates, `ots stamp` and `ots upgrade`, the Bitcoin header check, `status.json`, the Algorand stamp and its secret, the commit step and its path check, the lease, `stamp/nightly`, the title "Stamp proofs", `verify.yml`, `verify.ts --stamp`, the site's mirror, E9, `stamp_files`, `stampState`, the overdue limits, and the site's publication job and `PUBLICATION_PAUSED`. The archive's rule that Fred merges every other change also stays, including this change's own archive pull request.

### D-7. Cost (P155)

No billed cost is added. Each night's run gains one `gh pr list`, one script run and one merge call, which is a few seconds [estimated: the commands, not measured]; the new tests add a few seconds to the nightly test step and to each document pull request's "Verify archive" run [estimated]. No new run starts. The approval-required "Verify archive" run never executes, so it uses no minutes [estimated: GitHub's description of approval-required runs]. While `archive-staging` is private, those seconds draw from the included compute usage at $0.006 a Linux minute: Actions bills each job rounded up to the whole minute, so the stamp job adds 0 or 1 billed minute a night: at most 31 minutes, $0.19 a month of included usage [estimated: GitHub billing documentation on rounding, not re-read; the seconds are not measured]. The bill stays $0 while the included usage lasts, because GitHub's default spending limit for the free plan is zero [estimated: `docs/nightly-stamp-cost.md`, which says so without re-reading it; task 5.1 confirms the account's own limit on the billing page]. If the limit is ever above zero, this is a cost to put to Fred (P155). Once public the runs are free [measured: GitHub Actions billing page]. The site sees no change in calls, D1 or subrequests.

### D-8. Words that change

| File | Old | New |
| --- | --- | --- |
| Archive `stamp.yml`, pull request body | "This pull request carries the nightly proofs under proofs/ only. @fredestante merges it." | "This pull request carries the nightly proofs under proofs/ only. The stamp workflow merges it after its own checks pass, unless STAMP_MERGE_PAUSED is set." |
| Archive `CLAUDE.md` = `AGENTS.md`, golden rule | "… except the site's document pull requests, which the site's publication job merges after this repository's check passes on its own commit." | "… except the site's document pull requests, which the site's publication job merges after this repository's check passes on its own commit, and the nightly stamp pull request, which the stamp workflow merges after its own checks pass." |
| Archive `CLAUDE.md` = `AGENTS.md`, State | "… and opens one pull request touching only `proofs/`, which @fredestante merges." | "… and opens one pull request touching only `proofs/`, which it merges itself unless the variable `STAMP_MERGE_PAUSED` is set." |
| Archive `README.md`, stamp paragraph | "The stamp pull request touches only `proofs/` and carries every night not yet merged; @fredestante merges it. Because the workflow opens it with its own token, `verify.yml` does not run on it; …" | "The stamp pull request touches only `proofs/`. The workflow merges it at the end of a green run, with a merge commit and its own head pinned, only when it is this repository's `stamp/nightly` pull request into `main` and changes only regular files named `manifest.txt`, `manifest.txt.ots`, `status.json` or `algorand.json` under `proofs/<date>/`. Set the repository variable `STAMP_MERGE_PAUSED` to any value to stop the merge: nights then wait on the one pull request for a person. Because the workflow opens it with its own token, `verify.yml` is not waited for on it: the head changes no script and no document; …" (the rest of the paragraph stays) |
| Archive `docs/decisions.md` | rows 3 and 7 stay as written | row 11: the stamp workflow merges its own pull request (D-2's guards), `STAMP_MERGE_PAUSED`, and why `verify.yml` is not waited for (site decision 208, P207 "315a"); rows 3 and 7, where Fred merges the stamp pull request, stand for what was decided then |
| Archive `CLAUDE.md` = `AGENTS.md`, "Where things live" row of `scripts/stamp-status.ts` | its modes | adds the `proofs-only` mode |
| Site `CLAUDE.md` = `AGENTS.md`, State | "… the minute job mirrors the nightly OpenTimestamps proofs the archive's own workflow lands under `proofs/<date>/` …" | "… the minute job mirrors the nightly OpenTimestamps proofs the archive's own workflow lands under `proofs/<date>/` by merging its own pull request (unless the archive variable `STAMP_MERGE_PAUSED` is set) …" |
| Site `CLAUDE.md` = `AGENTS.md`, the pause section | — | "Pause the nightly stamp's merge with `gh variable set STAMP_MERGE_PAUSED --body on --repo stillaloneorg/archive-staging` and lift it with `gh variable delete STAMP_MERGE_PAUSED --repo stillaloneorg/archive-staging`: the archive still stamps and opens its pull request, which then waits for a person." |
| Site `README.md`, "Nightly stamp" | "… and opens one pull request touching only `proofs/` for Fred to merge." | "… and opens one pull request touching only `proofs/`, which it merges itself at the end of a green run unless the archive variable `STAMP_MERGE_PAUSED` is set." |
| Site `docs/nightly-stamp-cost.md` | the "Commits and pull requests" row; rollout step 4 "each morning's "Stamp proofs" pull request" | the row adds "and one merge by the workflow (none while paused)"; step 4: the workflow merges each night's pull request; task 5.1's measurements |
| Site `docs/decisions.md` | — | row 208 (the next free row; recheck at build): P207 "315a"; the archive's stamp workflow merges its own pull request under D-2's guards; `STAMP_MERGE_PAUSED`; not the site's job and not `PUBLICATION_PAUSED`, with the reasons of D-1 and D-4 |

No page, email or `agents.txt` text changes.

### D-9. Order of the archive patches

This change's archive half is one patch set on top of the three already queued for the recreated `archive-staging`, at tree `8de4e78`:

1. row 14's four;
2. `automate-archive-merge`'s two (`after-row-14/`);
3. `add-algorand-stamp`'s four (`after-automate-archive-merge/`);
4. this change's set.

Each set is its own pull request, which Fred merges (none of them is a stamp pull request). If this change's set is merged before the first night runs, the first "Stamp proofs" pull request is already merged by the workflow. The production `archive` gets the whole chain at launch with row 14 task 7.4, and none of the four sets has a production variant yet (a rebase at launch, as `add-algorand-stamp` noted).

## Performance budget (P21)

No page, script, style or request path changes. 0 bytes added.

## Invariants

- 1 (nothing needed to check a document lives only in the database): unchanged. The proofs still land in Git, now sooner.
- 2 (one source per shared total; a failed read is a gap): the mirror is unchanged; a night not merged is not mirrored and shows as `stamp overdue`, never as stamped.
- 3, 4, 5, 12, 13: no reading, settling, hidden data, event or point is touched.
- 6, 7 (no secret in a page, log or repository): the variable holds no secret. The step's lines are fixed, and the token stays GitHub's own.
- 8, 11 (easter eggs): the variable, the mode `proofs-only`, the lines and the commit subject are plain. No site name is added.
- 9 (staging and production never share): each archive runs its own copy on its own repository and reads its own variable.
- 10: no colour.

## Risks / Trade-offs

- **No person reads the stamp pull request.** What stands: it carries only four kinds of file under `proofs/<date>/`, written by `main`'s tested scripts, and anyone can check them with the README's recipe [accepted: P184, P207].
- **A person with write access can push to `stamp/nightly`.** Guard 4 limits what lands to the named proof files, and guard 3 refuses a head this run did not push or read. A wrong proof file pushed by such a person before the run fetched the branch could still be merged, for example a forged `status.json` that says `confirmed`, which the upgrade then skips [accepted: such a person can merge anything anyway, today that is Fred; recording the pushed commit somewhere to compare against would add state for no new protection, as in `automate-archive-merge`]. The site's mirror records the night as `confirmed` only when that `status.json` names the manifest it already mirrored as `written`, and anyone can recheck a proof with the README's recipe.
- **A wrong but well-formed proof** (a script bug) lands without a person's look. The upgrade and the Bitcoin header check are row 14's, unchanged, and a later night can correct a `status.json` [accepted].
- **Launch merge rules** (decision 221): if "Verify archive" becomes a required check, it never runs on this pull request (D-3), so the merge would be refused. Row 14 task 7.4 already has to settle that for Fred's own merge. It is settled then, and nothing is built now.
- **The approval-required run** stays listed under the pull request as waiting for approval [not verified: whether GitHub clears it after the merge]. It does no work.

## Rollback

Set `STAMP_MERGE_PAUSED` to stop merges, and cancel a run in progress for an immediate stop (D-4). To undo the change, merge an archive pull request that removes the step and the `proofs-only` mode and restores the words. Merged nights stay merged and mirrored.

## Questions for Fred

None. The choice of who merges (D-1) and of the pause (D-4) changes neither cost nor anything he must do.
