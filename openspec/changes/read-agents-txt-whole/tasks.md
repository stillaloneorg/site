Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Instructions

- [x] 1.1 `src/agents/agents.txt`: the read-whole note before section 1, the end marker, the session names in section 2 and the pointer in section 7; `Version:` 21, the pairing command's check and the JSON examples
- [x] 1.2 Update the tests that pin the version; add a test for the end marker, the note and the session titles
- [x] 1.3 One row in `docs/decisions.md`

## 2. Checks

- [x] 2.1 `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`
- [x] 2.2 Astra review of the text: no agent behaviour changes beyond reading whole and naming the session, and no title can carry what invariant 6 forbids
