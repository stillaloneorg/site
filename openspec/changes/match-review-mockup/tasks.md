TDD: tests first; record the red run; the green suite ends each phase. Each MODIFIED scenario of `specs/settle-queue/spec.md` gets one test in `test/settle-queue.test.ts`; the script's behaviour is tested in `test/review-script.node-test.ts` with a fake DOM, fetch and clock. Row 11's tests stay and change only where a MODIFIED requirement changes the words they read. Every heavy step (`npm ci`, `npm test`, a single test file, a build, Lighthouse) runs through the machine lock wrapper. The build is conducted by Opus and written by Sol (P118): the conductor scopes each piece (files, behaviour, tests) and reviews every diff; Sol writes code and tests. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` (a5751d8), row 11's change, code, tests, assets and screenshots, and the mockup whole; write the inventory `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md` (R1 to R44; R45 to R51 added from the draft reviews)
- [x] 1.2 Write `proposal.md` (with "Departures from the approved mockup"), `design.md` (M-1 to M-13), the `settle-queue` delta
- [x] 1.3 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate match-review-mockup --strict` green
- [x] 1.4 Draft review: Astra high, Gemini Neon high, Grok, each read-only, each comparing the inventory with the mockup and the build; one round of fixes (design "Findings of the reviews")
- [ ] 1.5 Pull request `feat/match-review-mockup--proposal` → `feat/match-review-mockup`

## 2. Gate: Fred answers the departures

- [ ] 2.1 Fred answers Departures 1 to 8 and approves the words of design M-9; answers recorded in `design.md`; the spec and design follow any answer other than the suggestion before the build starts
- [ ] 2.2 Proposal merged into `feat/match-review-mockup`; `main` merged in if it moved

## 3. Tests first

- **Files:** `test/settle-queue.test.ts`, `test/review-script.node-test.ts`, `test/design.test.ts` (egg names and tokens `v3`).

- [ ] 3.1 Server tests for every MODIFIED scenario: the drawn frame without scripts; gaps and "No place yet"; start, both empty cards (with and without a switch) and end cards; document progress; the estimated place `--f`, nothing marked, the tag, "Page N of M" and one scan URL; the holder-linked frame; the highlight, punctuation and illegible layouts; the three no-script toasts after a POST; the session bars in time order and the 0-line sitting; the new totals keys. Fixtures set the totals row and the kept boards directly
- [ ] 3.2 Script tests: an answer changes the figures and swaps in the fetched next line before any POST, holds five seconds and posts once with `delay` 5; Undo restores the old line and the figures and posts nothing; `pagehide` posts nothing; Skip swaps with its toast, changes no figure and posts nothing, and can be undone; a refused response shows its toast and takes its counts; a lost post is sent once more with the same decision id, then "That answer was not recorded." and the figures go back; a failed next-line fetch falls back to a normal post after five seconds; links post held answers before leaving; keys 1, 2, N, I, S, U, Z, P, ?; Escape closes the dialogs, the menu and the editor and returns focus; Ctrl or Cmd+Enter saves; insert buttons keep row 11 D-7's rule; focus moves to the new line's first reading
- [ ] 3.3 Size tests: `public/assets/review/v2/review.js` at most 8,000 bytes and `review.css` at most 18,000 bytes uncompressed (or the figures of Fred's answer to Departure 5)
- [ ] 3.4 Record the red run

## 4. Build

- **Files:** `src/desk/review.tsx`, `src/desk/settle.ts`, `src/desk/totals.ts`, `public/assets/review/v2/review.css` and `review.js` (new), `public/assets/v3/tokens.css` (new), `src/design/shell.tsx` (tokens link). `v1` and `v2` files stay untouched.

- [ ] 4.1 Totals: `lines_settled_today` with its index migration (next free number, index only) and the numeric keys `lines_waiting:<collection>` (M-10)
- [ ] 4.2 Offer and page reads: `line_count`, `kind`, `page_count`, the document's lines; the own-agent count on every state; pages unread on the empty state only; `sitting()` returns `seconds` in time order; the end state's finished documents; `openProjects` adds the holder (M-10)
- [ ] 4.3 Markup of every state per M-1 to M-9: frame, figures, tabs and panels, rail, top bar and menu, scan frame, thumbnail, dialogs, readings and layouts, controls, editor, document progress, toasts, start, empty, end and the undrawn states with M-9's words
- [ ] 4.4 Stylesheet `v2` from the mockup's Settle rules, colours through tokens only; tokens `v3` (M-11); shell links `v3`
- [ ] 4.5 Script `v2` per M-7 and the keys of M-1 to M-6, within its limit
- [ ] 4.6 Egg names where the meaning fits, each listed in `test/design.test.ts`
- [ ] 4.7 Typecheck, full suite and Node tests green; record the run

## 5. The look check

- [ ] 5.1 Screenshots of the built page (local, signed in, fixture data shaped like the mockup's first line) at true 1440, 1240 and 390 px viewports, beside the mockup's same state, for every layout listed in design M-13, light and dark for the word line; saved under `14-panel/prompts/review-fixes/match-review-mockup-shots/`
- [ ] 5.2 A list of every remaining visible difference, each named with its departure number or fixed; the list is empty or every item is named
- [ ] 5.3 The strip measurement of Departure 1 (a): on the staging pages, how many offered lines sit inside the strip the frame shows, by eye, with the count and the share

## 6. Performance and cost

- [ ] 6.1 Lighthouse mobile on the authenticated staging line page with the largest staging scan: performance 95 or more, LCP 2.5 s or less, CLS 0.1 or less; record the figures in the pull request
- [ ] 6.2 Rows read and D1 time of one totals run with 10,000 open lines; above 50 ms, tell Fred before merge
- [ ] 6.3 Requests per answer in the browser with scripts (the scan fetched once per line; frame, thumbnail and dialog share it)
- [ ] 6.4 Sizes of `review.js`, `review.css`, `tokens.css` `v3` and the line page HTML, [measured]

## 7. Knowledge layer and pull request

- [ ] 7.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Review stylesheet and script `v2`, tokens `v3`), `docs/decisions.md` (the departures as Fred answered them)
- [ ] 7.2 Self-review of the diff against the base; pull request `feat/match-review-mockup--impl` → `feat/match-review-mockup` with the checks, the screenshots and the list of 5.2
