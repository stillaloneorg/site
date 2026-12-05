Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Build

- [x] 1.1 Write the `static-pages` delta: the stylesheet path `v2/pages.css`, and the Roadmap film under the heading with its scenario
- [x] 1.2 Add the test "The Roadmap film sits under the title, before the paragraph and the tools" to `test/static-pages.test.ts`; point the stylesheet checks at `v2`; Home's check covers every `pages.css` version
- [x] 1.3 One intro block in `src/pages/roadmap.tsx`: kicker, heading, film, paragraph, "Support this"
- [x] 1.4 `public/assets/static-pages/v2/pages.css` from `v1`: desktop keeps the sticky intro only when the viewport is at least 810 px tall (the intro is at most 722 px tall, measured at 1440 to 2560 px wide, and sticks at 80 px); tablet intro at most 40rem; phones lose the rule that moved the film after the tool panels. `src/pages/page.tsx` and `src/design/gallery.tsx` load `v2`
- [x] 1.5 Measured locally (`wrangler dev --local --env staging`, headless Chromium): film 583 × 328 px under the heading at 1440 × 900, 640 × 360 at 1024 × 768, 358 × 201 at 390 × 844 (heading at 122 px, film at 284 px, tool panels from 778 px)
- [x] 1.6 Lighthouse 12.8.2 locally on `/roadmap` (`wrangler dev --local --env staging`, headless Chrome for Testing, performance only, three runs each): mobile 97, 97, 98, LCP 2.5, 2.4, 2.3 s, CLS 0; desktop 100, 100, 100, LCP 0.5 to 0.7 s, CLS 0. The LCP element is now the lazy poster; an eager poster measured 96, 97, 98 with LCP 2.4, 2.4, 2.2 s, no real gain, so `Film` keeps `loading="lazy"`
- [x] 1.7 `README.md`, `CLAUDE.md` and `AGENTS.md` (identical) name the new stylesheet path
- [x] 1.8 `npm run typecheck`, `npm test` (1,126 tests; three timed out at 5 s with the machine's load at 41 and passed on a rerun of their two files, 102 of 102; 85 script tests), `openspec validate --all --strict` (35 of 35) and `scripts/check-signoff.sh` green
- [x] 1.9 One read-only review of the diff (Grok, high, 2026-12-05): OK, no findings; six closed questions on wrappers, order at every width, other pages, the sticky gate and the test's reach all answered without a defect
- [ ] 1.10 Fred merges the pull request
