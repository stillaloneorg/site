TDD: tests first; record the red run; the green suite ends each phase. Each MODIFIED or ADDED scenario of `specs/settle-queue/spec.md` and `specs/translation-pipeline/spec.md` gets one test in `test/settle-queue.test.ts` or `test/translation-pipeline.test.ts`; the script's behaviour is tested in `test/review-script.node-test.ts` with a fake DOM, fetch and clock. Row 11's and row 12's tests stay and change only where a requirement here changes the words or markup they read. Every heavy step (`npm ci`, `npm test`, a single test file, a build, Lighthouse) runs through the machine lock wrapper. The build is conducted by Opus and written by Sol (P118): the conductor scopes each piece (files, behaviour, tests) and reviews every diff; Sol writes code and tests. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` (a5751d8), row 11's change, code, tests, assets and screenshots, and the mockup whole; write the inventory `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md` (R1 to R44; R45 to R51 added from the draft reviews)
- [x] 1.2 Write `proposal.md` (with "Departures from the approved mockup"), `design.md` (M-1 to M-13), the `settle-queue` delta
- [x] 1.3 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate match-review-mockup --strict` green
- [x] 1.4 Draft review: Astra high, Gemini Neon high, Grok, each read-only, each comparing the inventory with the mockup and the build; one round of fixes (design "Findings of the reviews")
- [x] 1.5 Pull request `feat/match-review-mockup--proposal` → `feat/match-review-mockup` (PR 94)
- [x] 1.6 Record Fred's answers (P159) in proposal, design, tasks and spec; merge `main` (a360505, rows 12 and 17)
- [x] 1.7 The script work of answer 5a: the reference script written whole, three independent passes (Astra high, Grok, Fable) and the Opus pass, merged, checked by the checklist test; limit set in design M-7a; script saved to `14-panel/prompts/review-fixes/ans94-review-script/`
- [x] 1.8 Signed-out Review drawn: `13-design/round3-review/review-public.html` and its screenshots at 1440 and 390 px; invariant checks and questions C1 to C3 in the proposal
- [x] 1.9 The words for approval: `14-panel/prompts/review-fixes/ans94.words.md`
- [x] 1.10 Final review (Fable, read-only, `14-panel/prompts/review-fixes/ans94.fable.out.md`); its three blockers fixed in one commit

## 2. Gate: Fred approves the words; the main build starts

- [x] 2.1 Fred approves the words of `ans94.words.md` (P159, 257.7a); any word he changes is copied into design M-9, M-14 and the spec before the build starts
- [x] 2.2 Proposal merged into `feat/match-review-mockup`; `main` merged in if it moved

## 3. Tests first (after the owner approves the words, P159, 257.7a)

- **Files:** `test/settle-queue.test.ts`, `test/review-script.node-test.ts`, `test/translation-pipeline.test.ts`, `test/design.test.ts` (egg names and tokens `v3`).

- [x] 3.1 Server tests for every MODIFIED scenario: the drawn frame without scripts; the tabs as links with both counts and the Disputes panel; gaps and "No place yet"; start, both empty cards (with and without a switch) and end cards; document progress; the estimated place `--f`, nothing marked, the tag, "Page N of M" and one scan URL; the holder-linked frame; the highlight, punctuation and illegible layouts; the three no-script toasts after a POST; the session bars in time order and the 0-line sitting; figures drawn with `held` values (and clamped); the new totals keys. Fixtures set the totals row and the kept boards directly
- [x] 3.2 Script tests (the checklist of design M-7a): an answer marks the reading and swaps in the next line fetched with `held` before any POST, holds five seconds and posts once with `delay` 5 and `keepalive`; Undo restores the old page parts and posts nothing; Undo while the next line is arriving or sliding is ignored (B7b); `pagehide` drops held answers; Skip swaps with its toast, holds nothing, and can be undone; a refused response shows its toast and the figures are read again; a lost post is sent once more with the same decision id, then "That answer was not recorded." and the figures are read again; a failed next-line fetch falls back to `requestSubmit` after five seconds; links post held answers before leaving; keys 1, 2, N, I, S, U, Z, P, ?; page keys ignored while a popover is open; Escape resets the editor and focus returns to Neither; Ctrl or Cmd+Enter saves; insert buttons keep row 11 D-7's rule; arrow keys move between collection rows and wrap; focus moves to the new line's first reading
- [x] 3.3 Size tests: `public/assets/review/v2/review.js` at most 4,750 bytes (design M-7a) and `review.css` at most 29,385 bytes (the built file, decision row 189) uncompressed
- [x] 3.4 Record the red run

## 4. Build (after the owner approves the words, P159, 257.7a)

- **Files:** `src/desk/review.tsx`, `src/desk/settle.ts`, `src/desk/totals.ts`, `public/assets/review/v2/review.css` and `review.js` (new), `public/assets/v3/tokens.css` (new), `src/design/shell.tsx` (tokens link). `v1` and `v2` files stay untouched.

- [x] 4.1 Totals: `lines_settled_today` with its index migration (next free number, index only) and the numeric keys `lines_waiting:<collection>` (M-10)
- [x] 4.2 Offer and page reads: `line_count`, `kind`, `page_count`, the document's lines; the own-agent count on every state; pages unread on the empty state only; `sitting()` returns `seconds` in time order; the end state's finished documents; `openProjects` adds the holder (M-10); the figures with `held` values (M-7)
- [x] 4.3 Markup of every state per M-1 to M-9: frame, figures, tabs as links, the Disputes panel, rail, top bar and menu popover, scan frame, thumbnail, popovers, readings and layouts, controls, editor with the reset Cancel, document progress, toasts with their `data-t` words, the script's markup contract of M-7a (`data-f`, `data-u`, `data-undone`, `data-lost`, `aria-keyshortcuts`, popovers, the reset Cancel; `ans94-review-script/gen.mjs` shows it), start, empty, end and the undrawn states with the approved words
- [x] 4.4 Stylesheet `v2` from the mockup's Settle rules, colours through tokens only, with the rules M-4, M-5, M-6 and M-7 move from script to CSS (thumbnail outline, punctuation hover, `.js` switches, chosen and dimmed readings, slide, toast timing, "+10" rise and header flash, reduced motion); tokens `v3` (M-11); shell links `v3`
- [x] 4.5 Script `v2` from the merged reference (`14-panel/prompts/review-fixes/ans94-review-script/review.min.js`, shipped as it is; `review.js` beside it is its readable source), within 4,750 bytes
- [x] 4.6 Egg names where the meaning fits, each listed in `test/design.test.ts`
- [x] 4.7 Typecheck, full suite and Node tests green; record the run

## 5. The look check

- [x] 5.1 Screenshots of the built page (local, signed in, fixture data shaped like the mockup's first line) at true 1440, 1240 and 390 px viewports, beside the mockup's same state, for every layout listed in design M-13, light and dark for the word line, and the two flag pages beside the mockup's flags tab; saved under `14-panel/prompts/review-fixes/match-review-mockup-shots/`
- [x] 5.2 A list of every remaining visible difference, each named with its answer number, its M-14 row, or fixed; the list is empty or every item is named
- [ ] 5.3 The strip count of answer 1a: on the staging pages, how many offered lines sit inside the strip the frame shows and how many fall outside, by eye, with the count and the share; reported to Fred

## 6. Performance and cost

- [ ] 6.1 Lighthouse mobile on the authenticated staging line page with the largest staging scan: performance 95 or more, LCP 2.5 s or less, CLS 0.1 or less; record the figures in the pull request
- [x] 6.2 Rows read and D1 time of one totals run with 10,000 open lines; above 50 ms, tell Fred before merge
- [ ] 6.3 Requests per answer in the browser with scripts (the scan fetched once per line; frame, thumbnail and dialog share it)
- [x] 6.4 Sizes of `review.js`, `review.css`, `tokens.css` `v3` and the line page HTML, [measured]

## 7. Translation flags in the drawn tab (after the owner approves the words, P159, 257.7a)

- **Files:** `src/desk/flags.tsx`, `src/desk/translation.ts`, `src/desk/review.tsx` (the start page's flags line goes), `public/assets/review/v2/review.css`, `test/translation-pipeline.test.ts`.

- [x] 7.1 Tests first for the flag pages in the frame: the tab row with "Translation flags" selected and its count; the question box with its mono line, the age and "20 pts"; "Settled original · <Language>"; the three cards with the words absent from both other cards underlined; the answer buttons; the editor with Cancel; `skipped=1` and `done=<answer>` toasts; the declare page and the undrawn states in the drawn card (design M-14 rows 1, 4, 5, 6, 7, 9, 10, 11, 13 to 18)
- [x] 7.2 Build M-14's rows marked **Built**; leave its **Stays** rows as row 12 built them
- [x] 7.3 From row 12's review, finding 1: `nextFlag` keeps skipped flags omitted by id and adds broken rounds omitted by round (`AND f.round NOT IN …`, a second list), so a load costs at most one pass per broken round; test with two broken flags of one round ahead of a healthy flag, and a skipped flag that does not come back
- [x] 7.4 From row 12's review, finding 2: the round's slot check also requires `translation_a <> translation_b`; test a round whose two slots name one event
- [x] 7.5 From row 12's review, finding 3: the gap above "Translation flags waiting" ends with that line (M-14 row 18); the look check shows it
- [x] 7.6 From row 12's review, finding 5 (first half): a refused written answer (`bad_answer`) answers the flag page again with the editor open and the typed text kept; test it
- [x] 7.7 From row 12's review, finding 5 (second half): Undo on answer buttons where the mockup draws it: the mockup draws none on the flags tab and row 12 D-7 decided no Undo; nothing to build; recorded in design M-14 (F5)
- [x] 7.8 From row 12's review, finding 6: `readTranslation` checks the event's round and action; test an event of another round

## 8. Review in the public menu (BUILD WAITS: the owner sees `13-design/round3-review/review-public.html` in his Chrome first (P149), and answers C1 to C3)

- **Files:** `src/design/shell.tsx`, `src/desk/review.tsx`, `src/desk/settle.ts`, `test/settle-queue.test.ts`, `test/design.test.ts`, `test/tracking.test.ts` (the reviewed row's words).

- [x] 8.1 Fred has seen the drawing in his Chrome and answered C1 to C3; the design and spec follow any answer other than the suggestion
- [x] 8.2 Tests first: "Review" in the public menu signed in and out; signed-out `/review` with the counts, no rank, the rules, the three practice lines and both buttons, and no reading text; a signed-out line with both readings, the scan or the holder's link, "Sign in to settle this line" and "Next line", each reading a button opening the sign-in popover, no form and no decision id; the pick walks at most 100 open lines; lines on held pages never offered signed out; the public scan check refuses holder-linked pages and stale fingerprints; `X-Robots-Tag: noindex, nofollow` on signed-out line and scan responses; `/review/done` and the flag pages still answer the sign-in card; a POST without a person is refused as today
- [x] 8.3 Build M-15: the menu, the three GET routes without `requirePerson`, `publicLine`, the public scan check, the signed-out markup
- [x] 8.4 Rows read and R2 calls of one signed-out line view at 10,000 open lines [measured]; above the estimate of the proposal's C1, tell Fred before merge
- [x] 8.5 The look check of 5.1 for the signed-out start and line, beside `review-public.html`

## 9. Knowledge layer and pull request

- [x] 9.1 `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Review stylesheet and script `v2`, tokens `v3`; State: Review in the public menu and signed out), `docs/decisions.md` (P159 and Fred's answers to C1 to C3)
- [ ] 9.2 Self-review of the diff against the base; pull request `feat/match-review-mockup--impl` → `feat/match-review-mockup` with the checks, the screenshots and the list of 5.2
