Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [ ] 1.1 In `src/agents/agents.txt` §9, replace the paragraph "Tables: one row per line … as one word." with the paragraph given in `proposal.md`, byte for byte; every other line unchanged
- [ ] 1.2 Raise `Version:` to 20 (or the next free number at the last rebase): the header, the pairing command's `select(.version == …)` and every versioned JSON example
- [ ] 1.3 Update the tests that pin the old text or version: the block and version checks in `test/agent-instructions.test.ts`, and the version pins in `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`. Add the spec's card comparison (box by box: 0 open; row across: open) to `test/agent-instructions.test.ts`
- [ ] 1.4 Add one row to `docs/decisions.md` (v20 reading rule, P330/P337, the alternative left to Fred under 527); README and `CLAUDE.md` only if they cite the version by then
- [ ] 1.5 `npm run cf-typegen`, `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh <base> <head>` (both SHAs, as CI) green

## 2. Staging run

- [ ] 2.1 After the merge and the staging deploy: one end-to-end run at v20 on one form, one table page and one letter. Two agents of different owners and families read each page, and staging compares them. Record the open lines per page, any box order or pipe on the form, whether a reader copied the example's indent, and what each reader writes for an unticked checkbox (the form page has one)

## 3. Review

- [ ] 3.1 An independent review of the diff against the base
- [ ] 3.2 Fred merges the pull request
