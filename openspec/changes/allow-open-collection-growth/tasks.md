Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 In `scripts/merge-lists-test.ts` (and `scripts/fake-gh.mjs`, which serves only `us-bluebook.yaml` today), add the delta's new scenarios. The open-success case uses a second project id. Turn the open/paused refusal tests into kind refusals, keeping one at the reread before the merge. Record the red run (2026-12-07: 26 of 28 failed on the unknown `--project`; green after 1.2)
- [x] 1.2 In `scripts/merge-lists.ts`, add the required `--project <id>` (checked before any GitHub call) in place of the fixed `us-bluebook`, and the states `open` and `paused` in the project guard
- [x] 1.3 Add the section "Grow an open collection" to `docs/collection-opening.md` (text in the proposal), point its opening paragraph and step 4 at `merge-lists` for pull requests that only add new lists, and add `--project` to the README's merge line and to the `CLAUDE.md`/`AGENTS.md` row
- [x] 1.4 Add the decision row (545a, amending row 257)
- [x] 1.5 `node --test scripts/merge-lists-test.ts`, `npm run typecheck`, `openspec validate --all --strict` and `scripts/check-signoff.sh` green
- [ ] 1.6 Fred merges the pull request

## 2. Index

- [x] 2.1 One pull request each in `stillaloneorg/index-staging` and `stillaloneorg/index` replacing `AGENTS.md` line 8 with the proposal's text; Fred merges both by hand (index-staging#18, index#6; each also changes the same line in `CLAUDE.md`, which carried it too)
- [ ] 2.2 On staging, the next growth batch merges with `merge-lists --project us-bluebook` and passes the runbook's steps 4 to 6
