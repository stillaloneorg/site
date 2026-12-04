Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 Make a visitor's line view use 3 rounds:
  - the frame runs beside the pick;
  - after the pair query, both reading texts, the scan head, the page count and the document's lines run in one round.

  Sol wrote it from the scoped prompt and the integrator's job tidied the route.
- [x] 1.2 Give a visitor's 200 scan response `Cache-Control: private, max-age=86400` and `Vary: Cookie`. A signed-in person's response and every 404 stay `private, no-store`.
- [x] 1.3 Give the scan frame's image `fetchpriority="high"`. Lighthouse shows no harm: LCP 3.78 to 3.81 s with it, against 3.77 to 3.79 s without.
- [x] 1.4 Add tests in `test/settle-queue.test.ts`, red on `main` 922bb2d (2 failed: the visitor's scan header, and 8 rounds instead of 3). Each mutation below turned a test red:
  - frame after the pick: 4 rounds;
  - the two texts read in sequence: 5 rounds;
  - cache and `Vary` for everyone: `Vary` on a signed-in response;
  - the middleware re-setting `no-store`: the visitor's header;
  - no fetch priority: the frame image test.
- [x] 1.5 Measure locally, with 120 ms per D1 or R2 call:
  - the route takes 0.99 s before and 0.39 s after;
  - Lighthouse mobile, three runs each: 89, 89, 89 before and 89, 89, 89 after;
  - screenshots of the signed-out states at 390, 1240 and 1440: 15 of 15 pixel-identical.
- [x] 1.6 Write the `site-shell` exception, `CLAUDE.md` and `AGENTS.md` (identical) and decision row 198
- [x] 1.7 `npm run typecheck`, `npm test` (760 tests and 54 script tests), `openspec validate --all --strict` (28 of 28) and `scripts/check-signoff.sh` green
