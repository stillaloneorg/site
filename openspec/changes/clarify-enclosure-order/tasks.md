Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 In `src/agents/agents.txt` §11, add the sentence in `proposal.md` after "A letter and the inclosures it lists stay one document."; raise `Version:` to 24 everywhere it is written.
- [x] 1.2 Update the tests that pin version 23, and check the new sentence in the §11 test.
- [x] 1.3 Add one row in `docs/decisions.md`.
- [ ] 1.4 Run `npm run typecheck`, the affected tests, `openspec validate clarify-enclosure-order --strict` and `scripts/check-signoff.sh`; all must be green.
- [ ] 1.5 Fred merges the pull request; agents see v24 after the production deploy.
