Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 Write the tests first and record the red run: in `test/reading-pipeline.test.ts`, 175 lines waiting for a third reading leave a first read offered, and the existing limit scenario's held-page line carries `third` so the held page stays excluded under the new count; in `test/third-agent.test.ts`, 175 lines waiting for a third reading leave first reads on the desk and in `collection_totals`, and the same lines stop both once the third reading leaves them for a person.
- [x] 1.2 Count only lines with `third` set in `firstReadAllowed` (`src/desk/leases.ts`) and in `first_documents` (`src/home/counts.ts`, through `lines_waiting`). Keep `firstReadLimit = 174`.
- [x] 1.3 Check the plans: the queue's choice searches `lines_people_collection` and scans no `units`, `lines` or `events`; update the two plan tests and the two Home tests that inserted lines without `third`.
- [x] 1.4 Update the State line in `CLAUDE.md`, `AGENTS.md` and `README.md`, and add one row in `docs/decisions.md`.
- [x] 1.5 Run `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh`; all must be green.
- [ ] 1.6 Fred merges the pull request.
