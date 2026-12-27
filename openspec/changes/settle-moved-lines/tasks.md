Every commit carries `Signed-off-by:`.

## 1. Build

- [x] 1.1 `src/desk/look-2.ts`, the tested rule; `look-1` becomes a test fixture.
- [x] 1.2 Every look is settled and recorded with `look-2`; the Document page's audit reader accepts both names.
- [x] 1.3 The minute job's `resettle` step and migration `0034_resettle.sql`.
- [x] 1.4 `test/close-look.test.ts`; `npm run typecheck`; `openspec validate settle-moved-lines --strict`.
- [x] 1.5 `README.md`, `CLAUDE.md`, `AGENTS.md`, decision 480 and `docs/third-agent-cost.md`.

## 2. Before the deploy

- [x] 2.1 `scripts/rules/look-2.ts` lands in `stillaloneorg/archive-staging` and `stillaloneorg/archive`.
- [x] 2.2 Migration `0034_resettle.sql` is applied.
- [x] 2.3 @fredestante merges the pull request.

## 3. Later

- [x] 3.1 Remove `resettle` and drop its two indexes once no page is left (migration `0035_drop_resettle.sql`; it settled 479 pages on 2026-12-27).
