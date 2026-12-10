TDD: tests first, red run recorded, then green. Every scenario of the two deltas has one test with its exact title, in `test/benchmark.test.ts` or `test/third-agent.test.ts`. Edge cases use small data objects built in the test. Every commit carries `Signed-off-by:`. Heavy steps run under the machine's load gate.

## 1. Proposal

- [x] 1.1 Read `main` at 1d1b3de, row 26's change and its later deltas, the callers of `Row`, `Data` and `recommend`, and the v2 run folder
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-6, four Open Questions) and the two deltas
- [x] 1.3 `openspec validate update-benchmark-v2 --strict` green
- [x] 1.4 Pull request `feat/update-benchmark-v2--proposal` → `main`: pull request 192

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers or accepts the defaults of Open Questions 1 to 4; record the answers in `design.md`: "5a", all four defaults

## 3. Export and import

- [x] 3.1 v2 harness, outside the repository: `export.py` writes `scoreboard.json` in D-2's shape from the score files (aggregates only)
- [x] 3.2 Tests first: "Imports reproduce the hash and failed refreshes preserve the copy"
- [x] 3.3 `scripts/import-benchmark.ts` per D-2; import rep-1 data; commit `data.json` alone with its hash

## 4. Page and recommendations

- [x] 4.1 Tests first: the benchmark-page scenarios (order and labels, ranks, unranked rows, pair labels, missing values, controls, the eight downloads, the logo, the suggestion line) and the model-recommendation scenarios
- [x] 4.2 `src/benchmark/page.tsx`: v2 types, index caption, ranking with one run, kinds grid, error bars, chart list, CSV columns, removed sections; `src/benchmark/recommend.ts`: translation reads "Not measured yet"
- [x] 4.3 Callers: `src/home/work.tsx`, `src/home/page.tsx`, `src/agents/routes.tsx` and their tests still pass, or are updated where a v1 figure was quoted
- [x] 4.4 `npm run typecheck`, `npm test`, `openspec validate --all --strict`, `scripts/check-signoff.sh` green; page size within the budget in `openspec/specs/site-shell/spec.md`

## 5. Final data

- [x] 5.1 After Fred's check: apply the checked answer key and hold-out truth, rescore every run, export, import; one data commit (scored under `layout-5`, as pull request 194 brings it to the desk)
- [x] 5.2 Knowledge layer: `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`
- [ ] 5.3 Pull request `feat/benchmark-v2` → `main`, CI green, `git ls-remote` matches the head; Fred merges
