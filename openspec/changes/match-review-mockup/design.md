## Context

Facts read on `main` at a5751d8 (row 11 merged at 817b27a; row 17 merged after it without touching any Review file), and again at a360505 after row 12 (`add-translation-pipeline`) landed: row 12 added `src/desk/flags.tsx` (the flag pages `/review/flags` and `/review/flag`, mounted on Review's router and drawn with `reviewPage()`), one line and link on Review's start page, and `flags_waiting` in the totals. Fred answered the eight departures on 2026-12-03 (P159); this design is written at his answers. The full comparison of the built page with the approved mockup is `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md` (R1 to R51, departures D1 to D8, answered in P159). The mockup file is `13-design/round2/review.html`; its numbers (sizes, colours, words) below are copied from it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| No record holds where a line sits on the scan: `lines` keeps byte offsets into each reading's text; `units` keeps file, page, fingerprint and rights, no image size; agents are told to send no position. | `migrations/0001`, `0007`; `src/desk/compare.ts`; `src/agents/agents.txt` line 283 | The drawn crop is estimated and nothing is marked (M-4, answer 1a). |
| The offer already reads both raw texts and knows per pending line whether it is the person's own agents' work (`not_own`). | `src/desk/settle.ts` `nextLine` | The line count and kind come from the texts it holds (M-5, M-10). |
| `sitting()` reads every timed decision of the session, ordered by duration. | `src/desk/settle.ts` | It returns the times in time order for the bars and computes the median apart (M-2). |
| `placing()` returns `placed`, `no_place`, `unknown` or `unavailable`, and a place per board, from kept boards at most 60 s old. | `src/rankings/board.ts:205-300` | "Your rank in settling" (M-1). |
| The minute totals job writes one JSON row of numbers; `readTotals` returns a number or `null` per key; the change counter compares numbers. | `src/desk/totals.ts` | Per-collection counts are numeric keys `lines_waiting:<id>` (M-10). |
| No index on `events` or `lines` by time across people. | `migrations/` | One index for "Settled today, everyone" (M-10). |
| `review.js` is 2,356 bytes of a 2,400-byte limit set by Fred (P149); `review.css` is 3,923 bytes. | `public/assets/review/v1/` [measured: `wc -c`] | New `v2` files; the script limit is answer 5a. |
| Tokens have `--venus` (#F2C230) and `--heat-ink` (#14171C in both themes), but no colour for the highlight's underline, the drawings' ground, paper and ink, or the dialog scrim. Colour literals live only in `tokens.css` (invariant 10); `color-mix()` of tokens and `transparent` is allowed. | `public/assets/v2/tokens.css`, `test/design.test.ts:511-527` | A new `tokens.css` version (M-11). |
| Courier Prime 400 and 700 are self-hosted and declared in `site.css`. | `public/assets/fonts/v1/courier-prime/`, `public/assets/v3/site.css` | No font change. |
| Every page of a registered file is a unit (`missing page N` is refused). | `src/registry/validate.ts:181-183` | "Page N of M" counts the file's units (M-10). |
| `units.file` already carries `<collection>/<file>`. | `src/registry/sync.ts:111-121` | The reference is `<file> · pNNN · lN` (M-3). |
| Production `br-an` pages are holder links only. | `src/registry/validate.ts:148-150` | answer 8a. |
| No CSP header is set; style attributes work. | `public/_headers`, `src/` | The estimated place is a CSS custom property in a `style` attribute (M-4). |
| Row 12's flag pages are separate routes with no script; their decision posts at once (row 12 D-7). | `src/desk/flags.tsx`, `openspec/changes/add-translation-pipeline/design.md` D-7 | The Translation flags tab leads to them; they take the drawn shapes row 12 allows (M-14). |
| `requirePerson` covers every Review route and answers a visitor with a sign-in card. | `src/desk/review.tsx`, `src/accounts/session.ts` | Signed-out Review lifts it on three GET routes only (M-15). |

## Goals / Non-Goals

- **Goal:** the line, start, empty and end states of `/review` look and behave as the mockup's Settle tab at 1440 px, 1240 px and 390 px, light and dark, with the owner's later words and decisions, and with every control working without scripts and by keyboard (the script-only controls of the mockup have the no-script fallbacks named below).
- **Non-goals:** any change to what a decision writes, to the offer's order, to any route path or method, to the agents' instructions, or to a table's columns. No change to row 12's flag decisions beyond its six review findings (M-14); no disputes (row 18). No positions of lines (answer 1a).

## Decisions

### M-1. The frame, the figures and the tabs

- The page drops `.review-page`'s single column for the mockup's frame: `.wrap` with the mockup's gutters (64 px down to 821 px, 16 px below; set on the Review page, since the site's tokens switch to 32 px at 1100 px), the head row (`h1` "Review" 36 px/600, −.03em; the line "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you." 15 px `--text-2`, max 46em; bottom-aligned with the figures), the tab row, then the panel (padding 32 px top, 112 px bottom; `0 72px` at ≤820) with the grid `minmax(0,1fr) minmax(0,720px) minmax(0,1fr)`, gap 48 px: left rail (max 248 px, sticky top 136 px), main, right rail (200 px, sticky top 136 px). 821-1240 px: main and right rail, rail below in three columns, gaps 32/40 px. ≤820 px: one column, the heading and its line kept for screen readers only, figures and right rail hidden.
- **Figures** (label 12 px, value 22 px mono): "Lines waiting" from `lines_waiting`; "Settled today, everyone" from the new `lines_settled_today`; "Your rank in settling" from `placing(db, {person, period: "month", collection: null, at})` as an English ordinal of `boards.settling.place` ("38th"). `no_place`, or `placed` without a settling place: "No place yet". `unknown`, `unavailable`, or a failed totals read: "–" (invariant 2: a gap, never zero).
- **Tabs** (answer 2b): "Settle" with its count pill (the `lines_waiting` value, "–" when unread), "Translation flags" with its count pill (`flags_waiting`, "–" when unread) and "Disputes" without a count; 48 px strip, 2 px selected underline, tinted selected pill (44 px tabs and 20 px gaps at ≤820). Since Settle and Translation flags are separate pages, the tabs are a navigation of links (`<nav aria-label="Review">`, `aria-current="page"` on the selected one), not an ARIA tab list, so they need no script: "Settle" → `/review`, "Translation flags" → `/review/flags` (row 12's pages, M-14), "Disputes" → `#disputes`, a panel on the same page shown by `:target` (it hides the page's own panel through `:has(#disputes:target)`) that says "Not available yet." until row 18. The languages line is left out.

### M-2. The left rail

- **"Take lines from"** with "10 pts a line" (`pointsPerUnit("settling")`). First "All open collections / The server picks the next line" with `lines_waiting`, then one row per open collection, ordered by its waiting count, highest first, then title, each with its count and a 4 px bar sized to its share of `lines_waiting` (bars `--text` at 72%; the chosen row tinted, outlined `--action` at 55%, its bar full `--action`). Counts are the numeric totals `lines_waiting:<id>` (missing: 0; a failed read: "–" on every row and no bars). Names follow answer 3a: `openProjects` also returns `data ->> '$.holder'`; the title is the bold line and the holder the small one. Each row is a link: on a line, to `/review/line?collection=<id>&sitting=<s>&chosen=1`, whose page shows the toast "Lines now come from <title>."; on the start, empty and end pages, to the same page with `collection=<id>`, marking the row chosen for "Start settling" or "Resume". With scripts the list is one tab stop with arrow keys that wrap, as drawn.
- **"This session"** with "median N s a line" (mono), the count (28 px mono) and "lines settled · N pts", a server-rendered SVG bar chart (248 × 56): the last 20 times in time order (answer 7a), a 16 s scale with bars capped at the top (answer 7a), 3 px minimum, the last bar `--lgm-1`, a full-width dashed median line. `sitting()` returns `seconds` in time order and computes the median from a sorted copy; points stay the sum over the session's ledger rows as today. Then "**N** lines from your agents' pages are not shown to you; they go to someone else." (M-9 item 3 for 0 and 1), from one count read (M-10) on every state, over the chosen collection or all open ones.
- **"Keys"**: the six drawn rows with 20 px key chips. The build's second plain list goes into the keyboard dialog (M-3).

### M-3. The top bar, the "⋯" menu and the shortcuts dialog

- 48 px bar with a hairline: a round link back to `/dashboard`; the reference in mono `<u.file> · pNNN · l<line_number>` with `title` holding `<u.file> · dNNN · pNNN · lN`; under it the collection's title; the pill "**N** settled · **N** pts" (`aria-live="polite"`) with the "+10" rise; a round "⋯". At 820 px and below the bar sticks under the header (top 96 px), the reference shows a server-built middle-shortened form when longer than 26 characters (first 7, "…", last 17, as the mockup's script), the collection line is hidden, buttons 32 px.
- **Menu**: the "⋯" button opens a popover (`<button popovertarget="more">` and `<div popover id="more">`, HTML, no script) whose list holds "Pause P" (a link to `/review/done?collection=…&sitting=…`, `autofocus`, so focus moves to it on open), "Change collection" (a link to `#take`, the rail; with scripts it closes the menu, scrolls the chosen row to the centre and focuses it) and "Keyboard shortcuts ?" (a button opening the shortcuts popover). The browser closes the menu on an outside click or Escape and returns focus (light dismiss). "Report a problem with this scan" is left out (answer 6a).
- **Shortcuts dialog**: a popover `#shortcuts` (420 px) with the drawn card, its close button `autofocus`, opened by the menu item and, with scripts, by "?" in every state; the browser closes it on Escape or an outside click and returns focus; the script ignores page keys while any popover is open. Rows as drawn: "Choose reading A or B", "Neither: write the highlighted part yourself" (P149), "Can't read it: records [illegible]", "Skip: no points, someone else gets the line", "Undo the last answer, for 5 seconds", "Zoom the scan in or out", "Pause the session". No "↵ Confirm" row (answer 4b builds no number lines).
- **Popover support.** The Popover API is in every browser of the last two years (Chrome 114, Safari 17, Firefox 125, all 2023-2024). A browser without it shows the menu and the two dialogs as plain content at the end of their parent, still usable; nothing is lost but the floating look.

### M-4. The scan frame, the thumbnail and "Whole page" (answer 1a; holder link answer 8a)

- **Estimated strip.** The offer returns `line_count`, the number of lines of reading A's page text. The page sets `style="--f:<(line_number − ½) / line_count, 3 decimals>"` on the scan block. Nothing on the scan is marked: no band and no underline, since neither the exact height nor the side-to-side place of the line is known.
- **Frame** (`.scan`, 12 px radius, shadow, `--paper` ground, zoom-in cursor, hidden scrollbars): 300 px tall, as wide as the column; the image `object-fit: cover; object-position: 50% calc(var(--f) * 100%)`. The frame shows about 29% of an A4-shaped page [estimated: 300 px over 720 × 1.414 px], and with `object-position` at `--f` the strip shown runs from `(1 − 0.29) × f` to that plus 0.29 of the page's height, which holds the line whenever the page's text runs evenly from near its top to near its bottom; margins move the true line towards the middle, where the strip leans. Tag "Scan · pNNN · line N" at top left; "Zoom Z" and "Whole page" translucent tools (32 px, blur) with their icons at bottom right, `aria-pressed` on Zoom; "Double-click to zoom" at bottom left. With scripts, Zoom, Z or double-click shows the image at twice its width inside the frame, scrolled to the pointer (or to the strip's centre), with a zoom-out cursor, and back. Without scripts "Zoom" is a link to the image alone (as today); the script adds the class `js` to the root once, and CSS shows the Zoom button and the editor's insert buttons only under `.js` and the link only without it. "Whole page" is a button opening the `#whole` popover, with or without scripts.
- **Phone** (≤820 px): full-bleed, no radius or side borders, height `max(300px, 44svh)`; the image is shown at 2.4 times the frame's height in width (the drawn crop's shape), scrolling sideways; with scripts it starts centred. The tools keep only their icons, with their accessible names; Z and the hint are hidden.
- **Thumbnail** (right rail, 200 px, `aspect-ratio: 1 / 1.414` until loaded; hidden at ≤820 as drawn): the same image; an outline (`--action`, light `--tint` fill) of the strip the frame shows, drawn by CSS alone: the strip's height on the thumbnail is the thumbnail's width × 300 / 720 whatever the page's shape (the frame shows 300 px of a page 720 px wide), and its top is `calc(var(--f) * (100% − that height))`, the same rule as the frame's `object-position`; caption "Page N of M" and "line N"; it lifts 2 px on hover and opens `#whole`. M is the file's page count (M-10).
- **"Whole page" dialog**: a popover `#whole` (560 px; its close button `autofocus`; the browser closes it on Escape or an outside click and returns focus): heading "Whole page", the full reference in mono, the image with the same outline and a small "lN" tag at its right edge. Its image has `loading="lazy"`.
- **Holder-linked page** (answer 8a): the frame on `--band` with the tag, "This page's scan is on the holder's site." and the link "Open page N there" (`rel="noopener noreferrer"`, `target="_blank"`, no request to the holder before a click); no thumbnail, tools or dialog.
- **Scan unavailable**: the frame with "The scan for this page is unavailable." and only Skip under it (row 11 D-5 rule unchanged).

### M-5. The two readings (answer 4b)

- **Word line** (default): two full-width buttons (min 64 px, 1.5 px `--angel-hair` border, 12 px radius, pressed movement, 3 px ring when chosen): tag A or B (28 px, 8 px radius, `--band`, mono 13 px), the line in Courier Prime 22 px/1.3 (20 px at ≤820), no "Reading A" label, a check icon when chosen, key chip 1 or 2 at the right (hidden ≤820). A is always the first reading (P100).
- **The highlight** shows the differing letters: the span less the longest start and end the two spans share (the whole span when they share none), as `<mark>` with `--hl-bg` (`color-mix(in srgb, var(--venus) 50%, transparent)` light, `var(--venus)` dark), text `--heat-ink`, `box-shadow: inset 0 -2px 0 var(--hl-line)`, 1 px padding. This changes what is shown only: the answer still settles the whole span of the line, as today. An empty side is a small "‸" mark titled "nothing here"; a space or a line break keeps today's "␣" and "⏎" with their labels (M-9 item 4).
- **Kind.** The offer sets `kind` from the two spans only: `illegible` when one span, trimmed, equals `[illegible]` and the other is not empty; `punct` when the characters that differ (the two trimmed spans less their longest common start and then their longest common end, as the highlight computes them), without spaces, are made only of Unicode punctuation (`\p{P}`) and at least one side is non-empty, so `21.40` against `21,40` is a punctuation line; otherwise `word` (amended in the build's fix round on the review's finding S7, P181; before, both whole spans had to be punctuation, which `layout-2` settles by rule). An open line is one difference: the mockup's sample with a comma and a capital letter in one line cannot occur (case differences settle by rule under `layout-2`).
- **Punctuation line**: a box with reading A's whole line in Courier Prime 22 px and a "Show A / Show B" switch (two radio inputs with CSS; no script needed), stacked at ≤820; then two half-width buttons, each with the span and up to 6 characters before and 5 after, between "…" (18 px at ≤820, no check). Hovering or focusing a fragment shows that reading's whole line and the pressed look of its Show button, by CSS alone (`.pline:has(~ .readings .frag-b:is(:hover, :focus-visible))`), with or without scripts.
- **Illegible line**: each button has the small label "Reading A" or "Reading B" and either "It is not readable" or "I can read it: " with the other side's span highlighted; under the drawn words, in 13 px `--text-2`, the readable side's line with the word highlighted (answer 4b: the frame shows several lines, so the word needs its line).
- Number and form-order layouts are not built (answer 4b).

### M-6. Controls under the readings and the Neither editor

- One centred row of quiet buttons (44 px, 15 px/500, `--text-2`, transparent, hover `--band`): "Neither N", "Can't read it I", "Skip S", key chips hidden and the row spread at ≤820. Skip stays a link and Can't read it a submit, as today.
- **Neither** is a visually hidden checkbox before the row and a `<label>` styled as the quiet button in the row; the editor follows the row and shows when the box is checked (`#neither:checked ~ .edit`), so the row never breaks (the build's `<details>` pushed its summary to a row of its own). The label shows the pressed look when checked; the checkbox carries the focus ring. With scripts, N toggles it. Editor: border `--action`, 12 px radius, 3 px `--tint` ring; label (13 px/600) "Write the highlighted part as the page shows it" and, in `--text-2`, "· pre-filled with reading A" (P149); text box Courier Prime 20 px, min 64 px, 2 rows, `--page` ground, hover and focus as drawn, `spellcheck="false"`, pre-filled with A's span with its edge separators trimmed (row 11 D-7). Row under it: "[illegible]" and "[?word?]" (P149) small (32 px) quiet buttons in Courier Prime bold (scripts only; without scripts the line "Gap marks: `[illegible]` `[?word?]`" takes their place), a spacer, "Cancel" (`<button type="reset">`: the browser unchecks Neither, which closes the editor, and puts back the pre-filled text, with or without scripts) and "Save this line" (small primary, `answer=text`). Inserting keeps row 11 D-7's rule. With scripts: focus goes to the text box on open; Escape resets the form as Cancel does; after a reset focus returns to Neither; Ctrl or Cmd+Enter saves.
- **"Line N of M waiting in this document"** with an M-segment bar at the right (at most 240 px, 3 px segments and gaps; before the offered line `--text` at .72, the offered one `--action`, after it `--angel-hair`): M is the document's lines with status `open` or `decided` (a `returned` line was replaced by a copy), N is the offered line's place among them in page order then `a_start` (M-10).

### M-7. Answer, toast, next line and Undo (answer 5a)

- **With scripts.** A submit with `answer` is held (`delay=5`). The script blocks further answers and marks the chosen reading (`data-pick` on the page; CSS draws the chosen and dimmed readings) and at once fetches the next line from the Skip link's URL (the next line with this one skipped) with one `held=<seconds>` per answer still held; after 400 ms for A and B, 120 ms for the others (as drawn), it shows the toast and swaps in the fetched line when the fetch has answered (the fetch overlaps the pause, M-7a). **The server draws the figures as if the held answers counted** (M-7a): the session count +1 and points +10 each, the held seconds appended to the bars and the median, the header and compact-menu points +10 each, and the "+10" rise and the header flash as CSS animations that play when the new page parts are inserted. Nothing is stored by that read. "Lines waiting" and the Settle pill are not lowered (build, Fable's final review item 6, invariant 2): they come from the minute totals, which would show the old number again once the held post lands, so the figure would flicker; they always show the totals row as read. The old line slides 48 px left over 260 ms; the fetched page's main part and the two header points replace the current ones and the new line enters from 56 px right over 320 ms (CSS); focus moves to the new line's first reading. The toast words come from the page (`data-t` on each answer button and on Skip, `data-undone` and `data-lost` on the page), so every word is in the server's markup: "Settled · **+10**", "Recorded as [illegible] · **+10**" or "Your text was recorded · **+10**", with "Undo U" and a 2 px `--lgm-1` bar draining over five seconds (a CSS animation; the toast ends by CSS after five seconds; a new toast replaces the old). After five seconds from the answer the held form is posted with `fetch` (same decision id, `keepalive`). Undo within the five seconds cancels the post, puts the old page parts back (with their figures) and shows "Undone. The line is back." Skip with scripts does the same move with "Skipped. The line goes to someone else." and Undo; it holds nothing, so no figure changes and nothing is posted. Reduced motion removes the movement (CSS).
- **Several held answers.** Each has its own timer and posts on its own; Undo applies to the latest only, as drawn. Pause, collection rows, the back link and the page's other links post every held answer at once before leaving (`keepalive`, so leaving does not cancel the post). Closing the tab, or leaving by the browser's back button, within five seconds sends nothing (`pagehide` drops the held answers, as `v1` does; row 11 answer 2, Fred's rule): the person saw "Settled" and moved on, so that answer is lost (risk, accepted by that rule).
- **After the post.** The script reads the response page (the POST's redirect to the next line): when it carries a refusal toast, that toast is shown and the figures are read again (one GET of the current line's own URL, `data-u`, with the answers still held, whose `data-f` parts replace the shown ones); otherwise nothing changes. If the next line cannot be fetched, the line stays, the toast keeps its Undo, and after five seconds the form is submitted as a normal page post with its submitter (`requestSubmit`). If the post's response is lost, the script posts once more with the same decision id (the server answers a repeat with its first receipt, row 11 D-8); if that fails too, the toast says "That answer was not recorded." and the figures are read again the same way, so they go back by the answer.
- **Without scripts** the form posts at once (as today) and the next page shows the toast without Undo: the POST's redirect carries `done=settled` for A and B (as today), `done=illegible` or `done=text`; `refused=<reason>` as today. This is a new value of an existing query parameter on an existing route.
- The toast: fixed, bottom 24 px, centred, `--text` ground, `--page` text, 12 px radius, min 48 px; at ≤820 px left and right 16 px, bottom 16 px, wrapping, 13 px. `role="status"`.
- Timing: `served_at` is the next line's server time; `delay` is the whole seconds the script held the answer, 5 when the timer posts it and fewer when a link posts it early, and 0 for a post without scripts (row 11 D-9; the fix round accepts 0 to 5). The `held` values are the browser's seconds on each held line, used for display only, each clamped to 0-3,600 and at most 20 counted; a forged value changes only that person's own page.

### M-7a. The Review script and its size limit (answer 5a, Fred's condition)

Fred's condition (P159, 257.5a): "brainstorm this code with you opus astra grok in order to make it smaller and more efficient." The script was written whole first, then reworked by four independent passes, then merged. Everything sits outside the repository in `14-panel/prompts/review-fixes/ans94-review-script/`: the readable `review.js`, the shipped form `review.min.js`, the fixtures that set the markup contract (`gen.mjs`), the checklist test (`test.mjs`, headless Chrome with a fake clock and a fake fetch), `CHECKLIST.md`, `strip.mjs` and each pass's script and report under `passes/`.

| Script | Raw, as delivered | Gzipped | Raw after the same whitespace strip | Gzipped | Checks | Best saving it brought |
| --- | --- | --- | --- | --- | --- | --- |
| Reference (every behaviour of M-7, written whole) | 11,755 | 4,296 | 9,672 | 4,019 | 65/65 | the baseline |
| Opus | 5,756 | 2,437 | 4,798 | 2,266 | 65/65 | the server draws the figures with the held answers counted (`held=`), so the script holds no figure arithmetic; popovers; CSS for the outline, slide, toast and punctuation |
| Astra high | 9,168 | 3,938 | 8,874 | 3,831 | not run (Chrome aborted in its sandbox) | the next-line fetch starts at the answer and overlaps the 400/120 ms pause; `setRangeText` for the insert buttons |
| Grok | 10,660 | 4,069 | 8,820 | 3,819 | 65/65 | Undo during the slide must not let the incoming line paint over the restored one |
| Fable | 6,761 (comments included) | 3,159 | 4,921 | 2,635 | 65/65 | `aria-keyshortcuts` in the markup as the key map (it also names each key to screen readers); `Document.parseHTMLUnsafe`; listeners once on the document |
| **Merged** | 5,561 readable | 2,386 | **4,643 shipped** | **2,228** | 67/67 | Opus's base with Astra's overlap and `setRangeText`, Fable's key map and parser, and Grok's guard |

Bytes are `wc -c` and `gzip -9c < file | wc -c` [measured]. "The same whitespace strip" is `strip.mjs`: it drops indentation and the spaces between tokens where neither side is a word character, and keeps every newline and every string. Astra's run ended "BLOCKED" because it read the five-second hold as forbidding checklist item B9, the post when the person leaves by a link. B9 is this design (M-7, "Several held answers"), so its files were used and its refusal is noted here. Grok and Fable were told that B9 is intended.

- **The limit: `public/assets/review/v2/review.js` at most 4,750 bytes uncompressed**, the merged shipped form's 4,643 rounded up to the next 250 (Fred allowed up to 8,000). The build ships the stripped form, kept one statement per line, and copies it from `review.min.js`. The readable `review.js` stays beside the reference as its source. The size test of task 3.3 pins the limit.
- **Techniques kept in the script:**
  - listeners once on the document (submit, click, double-click, change, reset, keydown), so nothing is wired again after a swap or Undo;
  - one `held=` per answer still held on every next-line and figure fetch;
  - the next-line fetch starts at the answer;
  - the old page parts (`#rv` and the two header points) are kept for Undo;
  - one timer per held answer, and a `keepalive` POST with the same decision id, retried once;
  - `requestSubmit(submitter)` as the fallback;
  - `pagehide` drops held answers;
  - links of the page post held answers first;
  - `fix()` reads the figures again from the line's own URL;
  - keys found by `aria-keyshortcuts`;
  - `setRangeText` for the inserts;
  - Change collection focuses the chosen row;
  - the arrow keys rove the rows;
  - zoom to the pointer, and the strip centred on phones;
  - the `.js` class switch.
- **Moved out of the script:**
  - **To the HTML:** every toast word (`data-t` on each answer and on Skip; `data-undone` and `data-lost` on the page); every figure that moves, marked `data-f`; the line's own URL in `data-u`; the keys in `aria-keyshortcuts`; the menu and both dialogs as popovers opened by `popovertarget`, with Close buttons and `autofocus`; Cancel as `<button type=reset>`; and the Zoom link beside the Zoom button.
  - **To the CSS:** the chosen and dimmed readings (`data-pick`); the slide (`.out`); the toast's five-second life and draining bar; the "+10" rise and the header flash; the thumbnail outline from `--f`; the punctuation line shown by `:has()` on hover or focus; and what `.js` shows or hides.
  - **To the server:** the figures with the held answers counted (M-7, M-10); the toast words; the refusal toast in the POST's response; and the estimated place `--f`.
- **Not taken:**
  - Astra's `X-Review: 2` partial response: a new server branch for a few kilobytes per answer. Its 204 on an accepted POST was taken in the build (Fable's final review item 4): a scripted POST (`Sec-Fetch-Mode` present and not `navigate`) that settles gets 204, so each answer runs the offer once, not twice; the no-script form, the `requestSubmit` fallback and every refusal keep the 303, and the script needs no byte.
  - Astra's native `<dialog>`: larger than popovers.
  - Fable's `data-d` figure arithmetic in the browser: the server draws held figures instead.
  - Grok's server-drawn outline height `--h`: CSS does it from the image's own ratio.
  - Fable's proposal to drop the tab pattern: answer 2b already makes the tabs links.
- **Checklist changes from the reference** (each because a behaviour moved out of the script):
  - B5 also requires `held=`.
  - B4 reads the toast's CSS animation.
  - The refused, lost and skip scenarios serve the figure re-read.
  - B13 requires the answer in the fallback post.
  - K2 and D2 (Escape, outside click) are the browser's own popover dismissal; they are checked by reading, since a synthetic event cannot trigger them.
  - P1 reads computed CSS; a headless window without focus matches no `:focus`, and the rule is then checked by reading.
  - B1 accepts `data-pick`.
  - **Added, B7b:** Undo pressed while the next line is still arriving or sliding is ignored, and the answer posts once at five seconds. Without the guard this check fails [measured].
- **Browser floor:** the Popover API, `:has()`, `Document.parseHTMLUnsafe`, `setRangeText` and `fetch` `keepalive` (all shipped in the main browsers by 2024). Without `parseHTMLUnsafe` every fetch fails, so each answer falls back to the page post after five seconds. The no-script page stays whole.
- **Risk:** Undo is not available during the slide (about 260 ms plus the fetch); the answer then posts at five seconds as shown [accepted].

### M-8. Start, empty and end states

- **Start** (`/review`): the frame and rail; in the main column "Three rules, once per session" (22 px/600), "About ten seconds a line. One person decides each line, so care matters more than speed.", three cards (16 px padding, 12 px radius) each with the drawn picture (inline SVG 240 × 112 from the mockup on `--pic-bg`, the first with the grain filter, colours through tokens), "1 of 3", "2 of 3", "3 of 3" (mono 12 px) and the rule (15 px/500); "Start settling" (52 px primary). No top bar; the right rail is empty (answer 7a). At ≤1100 px the cards are one per row with the picture at the left (240 px), and at ≤560 px the picture sits above the rule, as the later drawing `13-design/round3-review/review-public.html` has them for every state. The mockup's last sentence is not shown (P92, P96).
- **Empty** (no line offered): when the chosen collection's (or all open collections') `lines_waiting` is 0 and the read succeeded, the drawn card: the shelf drawing with "0 lines waiting · N pages to read first" (N from one count of the pages not yet read twice, read only here, M-10), "Nothing waiting here.", the sentence and buttons of M-9 item 6 or 7; the top bar shows "<collection id> · 0 lines waiting" and the collection's title. Otherwise (lines exist but none is for this person now, after skips or because the rest are withheld) the same card without the shelf, with M-9 item 8. Own work only and lines waiting for repair: the same card with M-9 items 9 and 10.
- **End** (`/review/done`): no top bar; the right rail is empty; "Session paused", "Thank you. Here is what this stretch did.", the three figures (Lines settled, Points, Median per line; 32 px mono, 24 px ≤820), "Documents this session helped finish" listing, in mono without a link, each document that got a `finished` event at or after the sitting's start and has a line the person decided in the sitting (answer 6a), left out when none; "Come back tomorrow: **N** are still waiting." (`lines_waiting`), "Resume" (primary) and "Back to the dashboard" (quiet). "P" or the menu's "Pause" lead here.

### M-9. Words

Drawn words are copied exactly from the mockup except where Fred changed them later (P149: the Neither label and "[?word?]"; "Neither: write the highlighted part yourself"). The words below are not in the mockup; each keeps today's words where today's page has them. **Fred approves them before the build (answer 7a)**: the list he reads is `14-panel/prompts/review-fixes/ans94.words.md` (its items 1 to 17 cover this list in its own numbering, items 18 to 31 the holder's frame, the flags tab and signed-out Review); where the two differ, his approved list wins. No nudge is built unless he picks one there (P140).

1. Disputes panel: "Not available yet."
2. Rank with no place: "No place yet". Any figure or count whose read failed: "–".
3. The own-agent sentence of the rail is left out when the count is 0, and for 1 reads "**1** line from your agents' pages is not shown to you; it goes to someone else."
4. A space or a line break where the readings differ: "␣" labelled "space", "⏎" labelled "line break" (today's).
5. Refusals, in the toast, today's words unchanged: "Someone settled this line first. Here is the next one." ("Someone settled this line first." when nothing follows), "Your agents read this page. Someone else settles it.", "The scan of this page changed after it was shown.", "This page can no longer be settled.", "This collection is paused.", "That answer was not recorded.", "Write the highlighted part before you send it.", "That line does not exist."
6. Empty, chosen collection, another has lines: "Nothing waiting here." · "<Title> has no lines for a person yet: agents are still reading them. <N> lines wait in <Other title>." · "Switch to <Other title>" · "Back to the dashboard".
7. Empty everywhere (or no other collection has lines): "Nothing waiting here." · "No collection has lines for a person yet: agents are still reading them." (or "<Title> has no lines for a person yet: agents are still reading them.") · "Back to the dashboard".
8. Lines exist but none is for this person now: "Nothing is waiting here for you now." (today's) · "Back to the dashboard".
9. Own work only: "Nothing waiting here." · "The lines waiting here are on pages your agents read. Someone else settles them." · "Back to the dashboard".
10. Lines waiting for repair: "Some lines are waiting for repair." · "Try other lines".
11. Scan unavailable: "The scan for this page is unavailable."
12. Holder-linked page: "This page's scan is on the holder's site." · "Open page <N> there".
13. A post lost twice: "That answer was not recorded."
14. Collection chosen: "Lines now come from <Title>." (drawn pattern).
15. A session with no timed line yet: "This session" without the median label, "0" and "lines settled · 0 pts", no bars; on the end card "Median per line" shows "–".
16. Illegible line, under the drawn words: the readable side's line, unlabelled (M-5).

### M-10. Reads added (no change to what a decision writes)

- **Totals** (`src/desk/totals.ts`): `lines_settled_today`, the count of `lines` with `status = 'decided'` and `closed_at` at or after the job's UTC midnight, through a new index `lines(closed_at) WHERE status = 'decided'` (a migration with the next free number, holding the index only); and `lines_waiting:<collection>` for each collection with open lines, numbers merged into the row's JSON (`json_patch` with a `json_group_object` of `lines_waiting`'s rule grouped by `lines.collection`). `readTotals` callers name the keys they want; the change counter compares numbers as today. The build measures rows read per run at 10,000 open lines (task 6.2); above 50 ms of D1 time [design value, row 11 D-3] Fred is told before merge.
- **Offer** (`nextLine`): `line_count` and `kind` from the texts it holds; `page_count` (one count on `units_file` for the line's file); the document's lines (one read of the document's lines with status `open` or `decided` through `units_document` and `lines_unit_status`, ordered by `holder_page`, `a_start`).
- **Every state**: the own-agent count (one count with the offer's own rules: open, paired, readable lines of the chosen or all open collections whose page a person's agent read), after one `agents_owner` read that ends it at 0 for a person who owns no agent (fix round).
- **Empty with the shelf only**: the pages not yet read twice. All open collections: the minute total `pages_unread` (one more filter on the totals run's existing scan of `units`). A chosen collection: through `units_first_read` and the `read_once` partial index, stopping at 1,001 and shown as "1,000+" beyond (fix round).
- **Session**: `sitting()` returns `seconds` in time order; **End only**: the finished documents of M-8.
- **Rank**: `placing()` as on the Dashboard; `openProjects` adds the holder.
- **Held figures** (M-7): no new read. The line state adds the `held` values (each clamped to 0-3,600, at most 20) to the figures it already reads ("Lines waiting" and the pill stay as read, M-7): the sitting's count plus their count and its points plus 10 each, the seconds appended to `sitting()`'s list before the bars and the median are drawn, the header and menu points plus 10 each.
- **Signed out** (M-15): the totals row as signed in, the public pick `publicLine` (one walk of `lines_open_collection` in its own order, capped at 100 open lines, with `hasPair` and `readable`, then row 11's pair read: at most about 400 rows for the walk plus the pair read and the document's lines, two R2 gets and one head per view, whatever the queue [measured in the fix round, `docs/settle-queue-cost.md`; the build's walk did not seek the chosen collection and grew with the queue]), and the public scan check (`scanObject` without `eligible`). No rank, no sitting, no own-agent count.

### M-11. Assets and versions

- `public/assets/review/v2/review.css` (the mockup's Settle and flags rules, value for value: inventory R45, M-14) and `review.js` (new; `v1` kept for cached pages; Review links `v2`). The script is `defer` and loads on every Review state, since "?" and the collection rows work in every state, as drawn; the flag pages do not load it (row 12 D-7).
- `public/assets/v3/tokens.css`: `v2` plus `--hl-line` (#C99A10 light, #F2C230 dark), `--pic-bg` (#F2EFE8, #1A1F27), `--paper` (#EDE4CF, #D6CCB3), `--ink` (#2F2B24, #2A261F) and `--scrim` (#0E1116, used at 55%) with `--scrim-shadow` (`rgba(0,0,0,.45)`). `--hl-bg` is a `color-mix()` in `review.css`; mark text uses `--heat-ink`. `src/design/shell.tsx` links `v3`; `v2` stays for cached pages. No existing token's value changes.
- Class, function and fixture names come from the easter-egg list where the meaning fits (invariant 11; `test/design.test.ts` lists each in its file).

### M-12. Performance (P21, site-shell "Performance budget")

| Item | Today | After | Source |
| --- | --- | --- | --- |
| Review script | 2,356 B | at most 4,750 B uncompressed (the limit, M-7a); the merged reference script is 4,643 B, 2,228 B gzipped | [measured: `wc -c`, `gzip -9`, the shipped form `RF/ans94-review-script/review.min.js`]; the build reports its own size |
| Review stylesheet | 3,923 B | at most 18,000 B uncompressed; the build pins the built size (Fable's final review item 9) | [measured]; [estimated: the mockup's Settle rules are 21,600 B plus 3,266 B at the breakpoints, less the number, slow-down and hint rules] |
| Fonts | none on Review | Courier Prime 400 latin 11,192 B, 700 latin 11,588 B; latin-ext 7,124 B and 7,216 B only for those characters | [measured: `public/assets/fonts/v1/courier-prime/`] |
| Line page HTML | 11,416 B | about 20,000 B | [measured: `RF/fix2-add-settle-queue.review.html`]; [estimated: rail, bar chart, dialogs] |
| Scan | 62 to 517 KB, once | the same image once (frame, thumbnail and dialog share the URL) | [measured: `docs/scans-and-sync-cost.md`]; [estimated: the in-document image cache; task 6.3 counts requests] |
| Requests per answer with scripts | POST, redirect, GET | GET next line, then the held POST answered 204 (one offer read per answer, as today); a refused POST is redirected to a GET that shows its toast | [design; build] |

The budget stays: Lighthouse mobile performance 95 or more, LCP 2.5 s or less, CLS 0.1 or less on the authenticated line page with the largest staging scan (517,431 B), measured in the build. The frame has a fixed height and the thumbnail a fixed ratio until the image loads. No request to another origin.

### M-13. Tests and the look check

- Tests first, red then green. Server output once, in `test/settle-queue.test.ts` (each MODIFIED scenario, the figures with `held`, the signed-out pages) and `test/translation-pipeline.test.ts` (the flag pages' markup and the six findings); the hold, fetch, Undo and post races once, in `test/review-script.node-test.ts` with a fake DOM, fetch and clock (the reference's checklist test, `RF/ans94-review-script/test.mjs`, ran the same scenarios in headless Chrome and can be reused); focus, popovers, `:target`, hover and layout in a real browser during the look check. Size tests pin `review.js` (at most 4,750 bytes) and `review.css`. Row 11's scenarios stay green, changed only where a MODIFIED requirement changes the words they read.
- **Look check.** A real browser at true 1440, 1240 and 390 px viewports (device emulation, not a narrow window), signed in, fixture data shaped like the mockup's first line. One screenshot per distinct layout: start; a word line; a punctuation line; an illegible line; a holder-linked line; the toast with Undo after an answer; the editor open; the menu open; the shortcuts dialog; the whole-page dialog; empty with the shelf and switch; the own-work card; end of a session; light and dark for the word line. Each beside the mockup's same state (its "Preview:" switch gives start, line, empty and end; the others are compared with the drawn parts they reuse). Copy variants (refusals, the other cards) are checked by the server tests. Saved under `14-panel/prompts/review-fixes/match-review-mockup-shots/` with a list of every remaining visible difference: empty, or each named with its departure number.
- **Writers.** The build is conducted by Opus and written by Sol (P118): the conductor scopes each piece (files, behaviour, tests) and reviews every diff.

### M-14. Translation flags in the drawn tab (answer 2b, row 12's pages)

Row 12 built the flags as their own pages (`/review/flags`, `/review/flag`, `src/desk/flags.tsx`, row 12 design D-7). This change keeps those routes and their writes and puts them in the Review frame: the head, the figures and the tab row of M-1, with "Translation flags" selected and its count (`flags_waiting`, "–" when unread). The flag pages get no script (row 12 D-7: "No script … there is no Undo"). Their rules go into `review/v2/review.css`, copied from the mockup's flags rules (`.flagq`, `.tf-cols`, `.orig`, `.tcards`, `.tf-ans`, `.write`), colours through tokens.

The 19 visible differences found in row 12's review (`RF/rev-add-translation-pipeline.out.md`), each with what this change does:

| # | Difference | This change |
| --- | --- | --- |
| 1 | No tab bar | **Built**: the drawn tab row on both flag pages |
| 2 | No side list of flags | **Stays** (row 12 Contradictions, P24: one flag at a time, oldest first) |
| 3 | No "flags waiting by pair" box | **Stays** (P24: one count from the totals); the count is on the tab |
| 4 | No profile languages; a declare page instead | **Stays** (row 12 Question 2: declared per sitting); the declare page sits in the frame as a drawn card |
| 5 | Plain question instead of the tinted box with icon, mono line and "20 pts" | **Built**: `.flagq` with the icon, the mono line "<Language> → English · <passage id>", the arbiter's question as the 22 px heading and the "20 pts" pill (`pointsPerUnit("bilingual_passage")`) |
| 6 | The flag's age is new | **Stays** (row 12 D-7), at the end of the mono line: "· Waiting 3 h 12 min" |
| 7 | No "Show the passages before and after" switch; no "The original is settled; only the English is in question." | Switch **stays out** (row 12 Contradictions); the sentence is **built** (drawn, static) |
| 8 | No scan strip | **Stays** (row 12 Contradictions: the flag page has no scan) |
| 9 | Original card without language name or highlight | **Built**: "Settled original · <Language>" in the drawn `.orig` card; the word highlight **stays out** (row 12 Contradictions) |
| 10 | One column instead of two | **Built**: two columns (original 5/12, translations 7/12) above 1240 px, one at 1240 px and below, as drawn (the drawing's `@media (max-width:1240px)`) |
| 11 | Each card is a submit button | **Built**: three read-only cards and a row of outline buttons "Translation A", "Translation B", "The arbiter's English" (row 12's labels), "Write it" (quiet) and Skip (quiet) |
| 12 | No reader sublabels; "The merged one" renamed | **Stays** (row 12 D-7 Labels) |
| 13 | No underlined differing words in A, B and the arbiter's English | **Built**: the words of each card absent from both other cards are underlined (one word comparison on the server: the longest common subsequence of words, per pair of cards), no data added |
| 14 | "Write it" disclosure without Cancel | **Built** in the drawn editor look (a checkbox and label as Settle's Neither, M-6), with "Cancel" (a reset of the form, M-6); row 12's words "Write it", "Write English", "Record English" stay |
| 15 | Plain Skip link, no toast | **Built**: the quiet Skip; its link carries `skipped=1` and the next page shows the drawn toast "Skipped. The flag goes to someone else." |
| 16 | Tinted "Recorded. +20" | **Built**: the drawn toast "Recorded: translation A · +20" (words list item 22); the POST redirect carries `done=a|b|arbiter|text`, replacing today's `done=decided` |
| 17 | Undrawn states (own work, none left, none needed, refusals) | **Stay** with row 12's words, in the drawn card and toast looks |
| 18 | Review start's second readout and link | **Gone**: the tab carries the count and the link (this also ends row 12's finding 3, the missing gap) |
| 19 | At 390 px the icon hides and the question wraps | **Built** as drawn; the shell's sub-navigation scroll is the shell's, not this change's |

**From row 12's review** (`RF/revf-add-translation-pipeline.out.md`, its six findings), each a task of this change:

- **F1 read cap on broken flags** (finding 1): `nextFlag` keeps omitting skipped flags by id (`f.id NOT IN (SELECT value FROM json_each(?3))`, the ids of the Skip URL) and adds a list of broken rounds (`AND f.round NOT IN (SELECT value FROM json_each(?4))`, the loop pushing `flag.round` there instead of `flag.id`), so one page load costs at most one pass per broken round and Skip still works.
- **F2 slot A and B** (finding 2): the round check in `src/desk/translation.ts` also requires `translation_a <> translation_b`.
- **F3 the gap above "Translation flags waiting"** (finding 3): the line is gone (item 18 above).
- **F4 a refused written answer keeps the typed text** (finding 5): on `bad_answer` the POST answers the flag page again (status 422, no redirect) with the editor open and the person's text in it, and the refusal toast; other refusals keep row 12's redirect.
- **F5 Undo on answer buttons where the mockup draws it** (finding 5): the mockup's flags tab draws no Undo (its decision toast has none, `review.html` `flagAnswer`), and row 12 D-7 decided no script and no Undo; nothing is built.
- **F6 `readTranslation`'s check** (finding 6): `readTranslation(db, scans, id, round, action)` checks the event's `ref` and `action`, as the send guard does.

### M-15. Review signed out (P159 "258c"; BUILD WAITS for Fred's look at `13-design/round3-review/review-public.html`, P149)

- **Menu.** `src/design/shell.tsx`: "Review" joins the public main menu after "Work" (both the wide menu and the compact one), with `aria-current` on Review pages. The account sub-menu keeps its Review link.
- **Routes.** `requirePerson` stops covering `GET /review`, `GET /review/line` and `GET /review/scan`; every POST, `/review/done` and the flag pages keep it. With a person, those three routes behave as today. Without one:
  - `GET /review`: the frame of M-1 with "Lines waiting" and "Settled today, everyone" (no rank), the tabs, the rail's "Take lines from" (rows link to `/review/line?collection=<id>`; no "This session" or "Keys" box), the three rules with their drawings, three practice lines and "Sign in to settle lines" (`/sign-in?next=/review`) and "Look at a waiting line" (`/review/line`). The practice lines are made up and fixed in `src/desk/review.tsx` (the three of row 23's practice drawing, so row 23 can share them): each shows reading A and B and a `<details>` "The answer" with its sentence; no script and nothing stored.
  - `GET /review/line[?collection=&skip=…]`: the **public pick**, `publicLine(db, scans, collection, skip)` in `src/desk/settle.ts`: the first line, in the order of the index `lines_open_collection` (collection, then page; the index holds no opening time), of an open collection (or of the chosen one), with `hasPair` and `readable` as the signed-in offer and not in `skip` (at most 20), the walk looking at no more than 100 open lines (a `LIMIT 100` inner read); then row 11's pair read and hash checks. None of the 100 passing gives the empty state; a visitor who follows "Next line" sees at most 21 lines of a collection in turn, in a loop, and reaches the empty state only when 20 or fewer lines pass [accepted: a look, not a queue]. No own-work rule (no person). The page shows the line state of M-3 to M-6 without the pill, menu, keys and editor; the readings are buttons (`popovertarget`, `aria-keyshortcuts` 1 and 2) opening one popover drawn as the toast, "Sign in to settle this line." with a "Sign in" link; the control row is "Sign in to settle this line" (to `/sign-in?next=/review/line?collection=<id>`) and "Next line" (the URL with this line added to `skip`). Empty: M-9's empty cards without the dashboard button.
  - `GET /review/scan?page=&v=`: without a person the check is `scanObject` without `eligible` (the page has an open paired line, `scan_use = 'shown'`, `text_use = 'publish'`, the project open, the named fingerprint current).
  - Signed-out line and scan responses carry `X-Robots-Tag: noindex, nofollow`; every Review response stays `no-store`.
- **Script.** The signed-out pages load the same `review.js`; it finds no form; the keys 1 and 2 click the readings through `aria-keyshortcuts`, which opens the sign-in popover with no script of its own; zoom and the dialogs work. No byte is added to the script.
- **Measurement.** Unchanged: `/review/*` stays a reviewed route of the visit measurement (`test/tracking.test.ts`), with its words naming signed-out pages.
- **Carry note for the tests change** (C3 (a)): hidden test pages must leave both offers; the shared filter is `readable` in `src/desk/leases.ts`.
- **Not built:** a signed-out view of Translation flags or Disputes (they keep the sign-in card; signed-out Disputes shows that card's words in its panel, fix round), any count of a visitor's views, any stored record of a signed-out visit.

## Risks

- **The strip can miss the line** on a page whose text block sits far from where an even spread puts it (a short note at the top of a page, two columns) (answer 1a). The readings carry the exact text; the look check counts, on the staging pages, how often the line is inside the strip [accepted until measured].
- **The finer highlight shows letters, the answer settles the span** (M-5). A person choosing A settles A's whole span, as today; only the marking is narrower [accepted: the drawn look].
- **Optimistic figures.** With scripts the figures move before the post; a refused or lost post corrects them, so a figure can be 10 too high for up to about five seconds [accepted].
- **Closing the tab within five seconds loses an answer the toast called settled** (M-7) [accepted under Fred's rule, P100 answer 2].
- **Pause within five seconds of an answer** shows an end card without that answer: the held post is sent with `keepalive` while `/review/done` loads and reads the sitting (Fable's final review item 12) [accepted: the figures are right on the next view].
- **Two settlers on one line** are unchanged (row 11 Risks); the second now learns it from a toast on the next line.
- **Swapping the line** must keep keyboard focus and screen-reader order: focus goes to the new line's first reading, and the toast is `role="status"`.
- **Tokens `v3`** changes the stylesheet link of every page; the existing tokens' values are unchanged, and the design test checks every page's colours still come from tokens.

## Rollback

Revert the build's merge: Review links `v1` again and the shell links tokens `v2`; both old files stay published. The new totals keys stay in old rows and are ignored; the index can stay (nothing else uses it) or be dropped. No data to undo.

## Answers of the owner (P159) and open questions

Fred answered the eight departures on 2026-12-03 (P159): 1a, 2b, 3a, 4b, 5a with his condition, 6a, 7a, 8a; `proposal.md` → "Departures from the approved mockup, as answered by the owner (P159)" quotes each and names where it is built. Still open, each with options and a suggestion in `proposal.md` → "Review in the public menu": **C1** (cost of public line views), **C2** (an owner seeing the other reading of their own agents' pages while signed out), **C3** (future hidden tests). The words of `ans94.words.md` wait for his approval (answer 7a), and signed-out Review waits for his look at its drawing (P149).

## Findings of the reviews

Review of the build (PR 101, 2026-12-04, verdict fix first): one blocker (the toast's Undo could not be clicked) and nine should-fix items. The fix round fixed them within this design, amended M-5's kind rule (P181) and the timing sentence of M-7, and measured the reads again (decision rows 195 to 197, `docs/settle-queue-cost.md`).

Script passes of 2026-12-03 (answer 5a): Opus, Astra high, Grok and Fable each rewrote the whole reference script on their own, and the merge took the best of each (M-7a). Grok found that Undo during the slide could let the incoming line paint over the restored one; the merged script ignores Undo until the swap ends (B7b). Astra's run ended "BLOCKED" on B9, and B9 stays as designed (M-7a).

Final review (Fable, read-only, 2026-12-03, "ready after the blockers"). It found three blockers, now fixed:
- The public pick cannot take the oldest line through an index that holds no opening time; it now takes the first line in the index's order, capped at 100 lines looked at, with C1's estimate redone.
- F1 as first written would have broken Skip on the flag page; broken rounds now get their own list.
- The sign-in notice on a reading was in the words and the drawing but not in the design; it is now a popover, with no script.

Its should-fix items are in `ans94.fable.out.md` and wait for the build or for Fred (P155 "254b" for the cost items).


Draft reviews of 2026-12-03, each read-only, each comparing the inventory with the mockup and the build: Astra high ("not ready"), Neon high ("ready after fixes"), Grok ("ready"). Accepted findings are applied above and in the inventory (R45 to R51). Grok's one objection, that a band at the estimated height can lead a newcomer to the wrong words, is met by the same change as Neon's Q3.3: nothing is marked on the image. The three agree on which items are departures. Refused, with reasons:
- Astra Q3.1, "reuse the server-rendered stage instead of fetching the next line": the next line cannot be shown at once without fetching it; the extra offer read per answer is named in M-12.
- Astra Q3.4, "scope the new colours to a Review-only token sheet": invariant 10 allows colour literals in `tokens.css` only.
- Neon Q3.2, "load the script on the line state only": the mockup's "?" and collection keys work in every state; the file is cached for a year.
- Neon Q3.3, "make the whole unmarked page the suggestion": the suggestion moved to an unmarked estimated strip, which removes the risk Neon named (a band on the wrong line) and keeps the drawn frame on phones; the whole page was option (c), not taken (P159 257.1a).
