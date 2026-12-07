Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [ ] 1.1 Write the new scenarios' tests in `test/reading-pipeline.test.ts` and record the red run against `layout-2`. Add byte and exclusion assertions: `-> cat` against `→ dog` keeps raw span starts 2 and 3; `RE—\nPORT` against `REPORT` settles with the raw `—`; `A⋅` against `a•` settles and `A➜` against `a➜` opens.
- [ ] 1.2 Add `src/desk/layout-3.ts`: a self-contained copy of `compare.ts` with `rule = "layout-3"` and `W = 4_000_000`. Every test reads token text through the glyph fold, the exclusions included. Spans and the agreed text use the raw bytes. The doubt test runs after the layout test.
- [ ] 1.3 Add `src/desk/rules.ts` (rule name to module, `layout-3` current). Move new comparisons in `reading.ts` and `leases.ts` to the current rule. Move `third.ts` (both comparisons and its event's `rule`), `settle.ts`, `pool.ts`, `src/archive/record.tsx`, `scripts/withdraw.ts` and `scripts/staging-run.ts` to the page's rule, read from its E4 event. Leave `compare.ts` byte for byte.
- [ ] 1.4 One carry-over test: a two-page document whose page 1 is stored under `layout-2`, with a `[?am?]`/`am` open line, and whose page 2 is under `layout-3`. Each page keeps its rule through the third reading, settlement, the pool export (the `layout-2` page keeps its line and spans), publication (the audit names each page's rule), the Archive record and withdrawal.
- [ ] 1.5 Pin `layout-3.ts`'s SHA-256 in `test/git-publication.test.ts` beside `layout-2`'s. The shared archive fixture stays `layout-2`.
- [ ] 1.6 Replay the lab's 1,976 stage 0 pairs with the built `layout-3`. The open lines must equal the local `layout-3`'s on every pair (18,989 in all), and any difference must be explained before the pull request. On every item `layout-2` opened and `layout-3` settled, the two sides' digits must be equal exactly. Their letters must be equal after `layout-2`'s case fold, and any letter that differs before that fold is listed apart.
- [ ] 1.7 Measure the slowest and largest comparison under W 4,000,000 in the Workers test pool, and record its time and memory in the pull request.
- [ ] 1.8 README, `CLAUDE.md` and `AGENTS.md` State lines; one row in `docs/decisions.md`.
- [ ] 1.9 `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh` green.
- [ ] 1.10 Pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adding `scripts/rules/layout-3.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-3` document is published.
- [ ] 1.11 Fred merges the site pull request.
