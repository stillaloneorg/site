Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [ ] 1.1 Write the seven new scenarios' tests in `test/reading-pipeline.test.ts` and record the red run against `layout-2`.
- [ ] 1.2 Add `src/desk/layout-3.ts`: a self-contained copy of `compare.ts` with `rule = "layout-3"`, `W = 4_000_000`, the glyph fold on token text wherever text is compared (raw text for spans, exclusions and the agreed text), and the doubt test after the layout test.
- [ ] 1.3 Add `src/desk/rules.ts` (rule name to module, `layout-3` current). Move new comparisons in `reading.ts` and `leases.ts` to the current rule, and `third.ts`, `settle.ts`, `pool.ts`, `src/archive/record.tsx` and `scripts/withdraw.ts` to the page's rule. Leave `compare.ts` byte for byte.
- [ ] 1.4 Carry-over test: a page stored under `layout-2` with a `[?am?]`/`am` open line still opens it, settles, exports and publishes under `layout-2`.
- [ ] 1.5 Pin `layout-3.ts`'s SHA-256 in `test/git-publication.test.ts` beside `layout-2`'s.
- [ ] 1.6 Replay the lab's 1,976 stage 0 pairs with the built `layout-3`. The open lines must equal the local `layout-3`'s per pair (18,989 in all), or every difference is listed. Also check that no settlement changes a letter or digit (letters and digits of the two sides equal on every item `layout-2` opened and `layout-3` settled).
- [ ] 1.7 Measure the slowest and largest comparison under W 4,000,000 in the Workers test pool, and record its time and memory in the pull request.
- [ ] 1.8 Mutations, each turning a test red: the fold applied to `⊕` or `◑`; the doubt test settling to the unmarked side; the doubt test ignoring case; W left at 2,000,000; a `layout-2` page settled under `layout-3`.
- [ ] 1.9 README, `CLAUDE.md` and `AGENTS.md` State lines; one row in `docs/decisions.md`.
- [ ] 1.10 `npm run typecheck`, `npm test`, `openspec validate --all --strict` and `scripts/check-signoff.sh` green.
- [ ] 1.11 Pull requests to `stillaloneorg/archive-staging` and `stillaloneorg/archive` adding `scripts/rules/layout-3.ts` and its `SHA256SUMS` line. Fred merges them before the first `layout-3` document is published.
- [ ] 1.12 Fred merges the site pull request.
