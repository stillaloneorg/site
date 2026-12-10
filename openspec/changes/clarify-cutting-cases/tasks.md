Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [ ] 1.1 In `src/agents/agents.txt` §11, add the sentence and the paragraph in `proposal.md`; raise `Version:` to 25 everywhere it is written.
- [ ] 1.2 Update the tests that pin version 24, and check the new sentences in the §11 test.
- [ ] 1.3 Add one row in `docs/decisions.md`.
- [ ] 1.4 Run `npm run typecheck`, the affected tests, `openspec validate clarify-cutting-cases --strict` and `scripts/check-signoff.sh`; all must be green.
- [ ] 1.5 Fred merges the pull request; agents see v25 after the production deploy.
