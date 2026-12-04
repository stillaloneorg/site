Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock. The archive half is built as a patch set on tree `8de4e78` (design D-9); this build opens no pull request in an archive.

## 1. Owner step

- [ ] 1.1 None before the build. Fred approves this proposal; after the build he merges the archive pull request of task 4.2 (it is not a stamp pull request). No App permission, Actions setting, secret or Worker change is new.

## 2. Tests first (archive `scripts/stamp-status.test.ts`, red before the code)

- [ ] 2.1 `proofs-only`, each case in a throwaway Git repository as `scripts/manifest.test.ts` builds them: passes for one night adding `manifest.txt`, `manifest.txt.ots`, `status.json`; passes for a branch whose later commit changes an earlier night's `status.json` and adds `algorand.json`; passes when `main` gained a document folder after the branch point; refuses a branch that also changes `scripts/verify.ts`; refuses `proofs/2026-12-05/run.sh`; refuses the deletion of a `status.json` that exists at the merge base; refuses `proofs/2026-12-5/manifest.txt` and `proofs/x/2026-12-05/manifest.txt`; refuses a symbolic link named `proofs/2026-12-05/status.json`; refuses an empty diff; refuses a renamed `status.json` (its deletion entry)
- [ ] 2.2 The workflow text, read from `.github/workflows/stamp.yml`: the step "Merge the nightly pull request" exists once, after "Commit nightly proofs and open the pull request" and before "Fail the run when an Algorand step failed"; its `if:` is `vars.STAMP_MERGE_PAUSED == ''` with no `always()` or `failure()`; it runs `"$RUNNER_TEMP/scripts/stamp-status.ts" proofs-only`; its merge has `--merge` and `--match-head-commit`, and neither `--squash`, `--rebase`, `--admin` nor `--auto`; its list keeps only `isCrossRepository` false and checks base `main` and the author
- [ ] 2.2a The step's `run:` block, extracted from `stamp.yml` and run with `bash` in a throwaway Git repository with a fake `gh` first on `PATH` that records its calls: zero pull requests ends 0 with no merge call; one own pull request at the run's head ends 0 with exactly one `pr merge` call carrying that number, `--merge` and `--match-head-commit <head>`; two pull requests, a cross-repository one only, a base other than `main`, an author other than GitHub Actions and a head other than `HEAD` each end 1 with their fixed line and no merge call; a fake merge that exits 1 ends 1 with `stamp merge: refused`
- [ ] 2.3 Mutations, each turning a test of 2.1 or 2.2 red: accept a path outside `proofs/`; accept any file name under a night; accept status `D`; accept any file mode; accept a date or depth other than `proofs/YYYY-MM-DD/<name>`; diff with two dots instead of three (the "main gained a document" case refuses); accept an empty diff; drop `--match-head-commit`; drop the pause condition; `--squash` for `--merge`; add `always()` to the step or move it after the Algorand failure step; run the branch's `scripts/stamp-status.ts` instead of `$RUNNER_TEMP/scripts`; drop the cross-repository filter; drop the author check; drop the head comparison; call the merge before the guards. Record each in the build's mutation log

## 3. Build (archive)

- [ ] 3.1 `scripts/stamp-status.ts`: the mode `proofs-only <base> <head>` of design D-2 step 4 (exit 0, or 1 with `FAIL proofs-only`; 2 on bad arguments, as the file's other modes)
- [ ] 3.2 `.github/workflows/stamp.yml`: the step of design D-2 (guards 1 to 5, the four fixed lines of D-5, the operator's `Signed-off-by:` line as the merge body) and the pull request body of D-8; no other step changes
- [ ] 3.3 `README.md`, `CLAUDE.md` = `AGENTS.md`, `docs/decisions.md` row 11, as design D-8
- [ ] 3.4 The patch set on a clean clone of `archive-staging` at `5a4640f` after the three queued sets (tree `8de4e78`): `git am --keep-cr`, the new tree recorded, `cmp CLAUDE.md AGENTS.md`, `node --test scripts/manifest.test.ts scripts/stamp-status.test.ts scripts/verify.test.ts` green, the Algorand tests untouched

## 4. Words (site) and the archive pull request

- [ ] 4.1 Site `CLAUDE.md` = `AGENTS.md`, `README.md`, `docs/nightly-stamp-cost.md`, `docs/decisions.md` row 201, as design D-8
- [ ] 4.2 The integrator opens the archive pull request in the recreated `archive-staging` after the three queued sets are merged; Fred merges it

## 5. Staging (after 4.2, on the recreated `archive-staging`)

- [ ] 5.1 With `STAMP_MERGE_PAUSED` set, let one night (or a run started by hand) open "Stamp proofs": record `gh pr view --json author` (the login guard 2 expects), the "Verify archive" run's state on that pull request, and that the merge step was skipped. Lift the pause, start the workflow by hand: the pull request is merged by the run with subject "Stamp proofs (#n)" and the `Signed-off-by:` body, `stamp/nightly` is deleted, the step's seconds are recorded, and the site's next minute-7 mirror writes the night's E9 `written`. The next night starts the branch again from `main` and merges its own pull request. Also record: whether a run already in progress skips the merge when the variable is set after it started (D-4); whether `delete_branch_on_merge` is on; that the account's Actions spending limit is zero (D-7)
- [ ] 5.2 If 5.1's login differs from `app/github-actions`, every merge is refused safely until a follow-up archive pull request, which Fred merges, corrects guard 2 and the tests of 2.2 and 2.2a

## 6. Checks

- [ ] 6.1 `openspec validate automate-stamp-merge --strict`, the site's CI and `scripts/check-signoff.sh` green
- [ ] 6.2 An independent review of the archive patch and the site diff against this design before Fred's review
- [ ] 6.3 Fred merges the site pull request
