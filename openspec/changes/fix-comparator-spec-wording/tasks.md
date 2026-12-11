Every commit carries `Signed-off-by:`. Text only: no code, test or data changes.

## 1. Spec

- [x] 1.1 Check each finding against `src/desk/layout-5.ts` and the older rules with made-up texts (2026-12-10: the mark-spacing page opens 0 lines under `layout-5` and 1 under `layout-2`, `layout-3` and `layout-4`; the described seven-line page opens 6; the test's seven-line page opens 5 at the spans the scenario gives; `á-b` with a combining accent against `áb` opens 1; the runtime reports Unicode 17.0)
- [x] 1.2 Write the `reading-pipeline` delta from `add-comparator-layout-5`'s, changing only the four places in the proposal
- [x] 1.3 `npx openspec validate fix-comparator-spec-wording --strict`
- [ ] 1.4 Fred approves and merges the pull request
