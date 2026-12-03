## Context

Facts read on `main` at a5751d8 (row 11 merged at 817b27a; row 17 merged after it without touching any Review file). The full comparison of the built page with the approved mockup is `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md` (R1 to R51, departures D1 to D8). The mockup file is `13-design/round2/review.html`; its numbers (sizes, colours, words) below are copied from it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| No record holds where a line sits on the scan: `lines` keeps byte offsets into each reading's text; `units` keeps file, page, fingerprint and rights, no image size; agents are told to send no position. | `migrations/0001`, `0007`; `src/desk/compare.ts`; `src/agents/agents.txt` line 283 | The drawn crop is estimated and nothing is marked (M-4, Departure 1). |
| The offer already reads both raw texts and knows per pending line whether it is the person's own agents' work (`not_own`). | `src/desk/settle.ts` `nextLine` | The line count and kind come from the texts it holds (M-5, M-10). |
| `sitting()` reads every timed decision of the session, ordered by duration. | `src/desk/settle.ts` | It returns the times in time order for the bars and computes the median apart (M-2). |
| `placing()` returns `placed`, `no_place`, `unknown` or `unavailable`, and a place per board, from kept boards at most 60 s old. | `src/rankings/board.ts:205-300` | "Your rank in settling" (M-1). |
| The minute totals job writes one JSON row of numbers; `readTotals` returns a number or `null` per key; the change counter compares numbers. | `src/desk/totals.ts` | Per-collection counts are numeric keys `lines_waiting:<id>` (M-10). |
| No index on `events` or `lines` by time across people. | `migrations/` | One index for "Settled today, everyone" (M-10). |
| `review.js` is 2,356 bytes of a 2,400-byte limit set by Fred (P149); `review.css` is 3,923 bytes. | `public/assets/review/v1/` [measured: `wc -c`] | New `v2` files; the script limit is Departure 5. |
| Tokens have `--venus` (#F2C230) and `--heat-ink` (#14171C in both themes), but no colour for the highlight's underline, the drawings' ground, paper and ink, or the dialog scrim. Colour literals live only in `tokens.css` (invariant 10); `color-mix()` of tokens and `transparent` is allowed. | `public/assets/v2/tokens.css`, `test/design.test.ts:511-527` | A new `tokens.css` version (M-11). |
| Courier Prime 400 and 700 are self-hosted and declared in `site.css`. | `public/assets/fonts/v1/courier-prime/`, `public/assets/v3/site.css` | No font change. |
| Every page of a registered file is a unit (`missing page N` is refused). | `src/registry/validate.ts:181-183` | "Page N of M" counts the file's units (M-10). |
| `units.file` already carries `<collection>/<file>`. | `src/registry/sync.ts:111-121` | The reference is `<file> · pNNN · lN` (M-3). |
| Production `br-an` pages are holder links only. | `src/registry/validate.ts:148-150` | Departure 8. |
| No CSP header is set; style attributes work. | `public/_headers`, `src/` | The estimated place is a CSS custom property in a `style` attribute (M-4). |

## Goals / Non-Goals

- **Goal:** the line, start, empty and end states of `/review` look and behave as the mockup's Settle tab at 1440 px, 1240 px and 390 px, light and dark, with the owner's later words and decisions, and with every control working without scripts and by keyboard (the script-only controls of the mockup have the no-script fallbacks named below).
- **Non-goals:** any change to what a decision writes, to the offer's order, to any route path or method, to the agents' instructions, or to a table's columns. No translation flags or disputes (rows 12 and 18). No positions of lines (Departure 1 (d) is a later row).

## Decisions

### M-1. The frame, the figures and the tabs

- The page drops `.review-page`'s single column for the mockup's frame: `.wrap` with the mockup's gutters (64 px down to 821 px, 16 px below; set on the Review page, since the site's tokens switch to 32 px at 1100 px), the head row (`h1` "Review" 36 px/600, −.03em; the line "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you." 15 px `--text-2`, max 46em; bottom-aligned with the figures), the tab row, then the panel (padding 32 px top, 112 px bottom; `0 72px` at ≤820) with the grid `minmax(0,1fr) minmax(0,720px) minmax(0,1fr)`, gap 48 px: left rail (max 248 px, sticky top 136 px), main, right rail (200 px, sticky top 136 px). 821-1240 px: main and right rail, rail below in three columns, gaps 32/40 px. ≤820 px: one column, the heading and its line kept for screen readers only, figures and right rail hidden.
- **Figures** (label 12 px, value 22 px mono): "Lines waiting" from `lines_waiting`; "Settled today, everyone" from the new `lines_settled_today`; "Your rank in settling" from `placing(db, {person, period: "month", collection: null, at})` as an English ordinal of `boards.settling.place` ("38th"). `no_place`, or `placed` without a settling place: "No place yet". `unknown`, `unavailable`, or a failed totals read: "–" (invariant 2: a gap, never zero).
- **Tabs** (Departure 2, written at (b)): "Settle" with its count pill (the `lines_waiting` value, "–" when unread), "Translation flags" and "Disputes" without a count; 48 px strip, 2 px selected underline, tinted selected pill (44 px tabs and 20 px gaps at ≤820). The tabs are links to `#settle`, `#flags`, `#disputes`; without scripts the target panel shows through `:target` (`.panels:has(#flags:target) #settle {display:none}`); with scripts they follow the tab pattern (`role="tablist"`, arrow keys, Home, End). The flags and disputes panels hold one line: "Not available yet." The languages line is left out.

### M-2. The left rail

- **"Take lines from"** with "10 pts a line" (`pointsPerUnit("settling")`). First "All open collections / The server picks the next line" with `lines_waiting`, then one row per open collection, ordered by its waiting count, highest first, then title, each with its count and a 4 px bar sized to its share of `lines_waiting` (bars `--text` at 72%; the chosen row tinted, outlined `--action` at 55%, its bar full `--action`). Counts are the numeric totals `lines_waiting:<id>` (missing: 0; a failed read: "–" on every row and no bars). Names follow Departure 3 (a): `openProjects` also returns `data ->> '$.holder'`; the title is the bold line and the holder the small one. Each row is a link: on a line, to `/review/line?collection=<id>&sitting=<s>&chosen=1`, whose page shows the toast "Lines now come from <title>."; on the start, empty and end pages, to the same page with `collection=<id>`, marking the row chosen for "Start settling" or "Resume". With scripts the list is one tab stop with arrow keys that wrap, as drawn.
- **"This session"** with "median N s a line" (mono), the count (28 px mono) and "lines settled · N pts", a server-rendered SVG bar chart (248 × 56): the last 20 times in time order (Departure 7), a 16 s scale with bars capped at the top (Departure 7), 3 px minimum, the last bar `--lgm-1`, a full-width dashed median line. `sitting()` returns `seconds` in time order and computes the median from a sorted copy; points stay the sum over the session's ledger rows as today. Then "**N** lines from your agents' pages are not shown to you; they go to someone else." (M-9 item 3 for 0 and 1), from one count read (M-10) on every state, over the chosen collection or all open ones.
- **"Keys"**: the six drawn rows with 20 px key chips. The build's second plain list goes into the keyboard dialog (M-3).

### M-3. The top bar, the "⋯" menu and the shortcuts dialog

- 48 px bar with a hairline: a round link back to `/dashboard`; the reference in mono `<u.file> · pNNN · l<line_number>` with `title` holding `<u.file> · dNNN · pNNN · lN`; under it the collection's title; the pill "**N** settled · **N** pts" (`aria-live="polite"`) with the "+10" rise; a round "⋯". At 820 px and below the bar sticks under the header (top 96 px), the reference shows a server-built middle-shortened form when longer than 26 characters (first 7, "…", last 17, as the mockup's script), the collection line is hidden, buttons 32 px.
- **Menu**: a `<details>` whose list holds "Pause P" (a link to `/review/done?collection=…&sitting=…`), "Change collection" (a link to the rail's chosen row; with scripts it scrolls the row to the centre and focuses it) and "Keyboard shortcuts ?" (a link to `#shortcuts`). "Report a problem with this scan" is left out (Departure 6). With scripts: focus moves to the first item on open; an outside click or Escape closes it and Escape returns focus to "⋯".
- **Shortcuts dialog** at `#shortcuts` (420 px), shown by `:target` without scripts, with a close link to `#`; with scripts also on "?" in every state, closed by Escape or a backdrop click with focus returned, page keys blocked while open. Rows as drawn: "Choose reading A or B", "Neither: write the highlighted part yourself" (P149), "Can't read it: records [illegible]", "Skip: no points, someone else gets the line", "Undo the last answer, for 5 seconds", "Zoom the scan in or out", "Pause the session". The "↵ Confirm, on number lines" row appears only if Departure 4 (c) is chosen.

### M-4. The scan frame, the thumbnail and "Whole page" (Departure 1 written at (a))

- **Estimated strip.** The offer returns `line_count`, the number of lines of reading A's page text. The page sets `style="--f:<(line_number − ½) / line_count, 3 decimals>"` on the scan block. Nothing on the scan is marked: no band and no underline, since neither the exact height nor the side-to-side place of the line is known.
- **Frame** (`.scan`, 12 px radius, shadow, `--paper` ground, zoom-in cursor, hidden scrollbars): 300 px tall, as wide as the column; the image `object-fit: cover; object-position: 50% calc(var(--f) * 100%)`. The frame shows about 29% of an A4-shaped page [estimated: 300 px over 720 × 1.414 px], and with `object-position` at `--f` the strip shown runs from `(1 − 0.29) × f` to that plus 0.29 of the page's height, which holds the line whenever the page's text runs evenly from near its top to near its bottom; margins move the true line towards the middle, where the strip leans. Tag "Scan · pNNN · line N" at top left; "Zoom Z" and "Whole page" translucent tools (32 px, blur) with their icons at bottom right, `aria-pressed` on Zoom; "Double-click to zoom" at bottom left. With scripts, Zoom, Z or double-click shows the image at twice its width inside the frame, scrolled to the pointer (or to the strip's centre), with a zoom-out cursor, and back. Without scripts "Zoom" is a link to the image alone (as today) and "Whole page" a link to `#whole`.
- **Phone** (≤820 px): full-bleed, no radius or side borders, height `max(300px, 44svh)`; the image is shown at 2.4 times the frame's height in width (the drawn crop's shape), scrolling sideways; with scripts it starts centred. The tools keep only their icons, with their accessible names; Z and the hint are hidden.
- **Thumbnail** (right rail, 200 px, `aspect-ratio: 1 / 1.414` until loaded; hidden at ≤820 as drawn): the same image; an outline (`--action`, light `--tint` fill) of the strip the frame shows, from the A4 estimate, corrected by the script from the image's natural size; caption "Page N of M" and "line N"; it lifts 2 px on hover and links to `#whole`. M is the file's page count (M-10).
- **"Whole page" dialog** at `#whole` (560 px; `:target` without scripts; with scripts focus moves to its close button, Escape or a backdrop click closes and returns focus): heading "Whole page", the full reference in mono, the image with the same outline and a small "lN" tag at its right edge. Its image has `loading="lazy"`.
- **Holder-linked page** (Departure 8 at (a)): the frame on `--band` with the tag, "This page's scan is on the holder's site." and the link "Open page N there" (`rel="noopener noreferrer"`, `target="_blank"`, no request to the holder before a click); no thumbnail, tools or dialog.
- **Scan unavailable**: the frame with "The scan for this page is unavailable." and only Skip under it (row 11 D-5 rule unchanged).

### M-5. The two readings (Departure 4 written at (b))

- **Word line** (default): two full-width buttons (min 64 px, 1.5 px `--angel-hair` border, 12 px radius, pressed movement, 3 px ring when chosen): tag A or B (28 px, 8 px radius, `--band`, mono 13 px), the line in Courier Prime 22 px/1.3 (20 px at ≤820), no "Reading A" label, a check icon when chosen, key chip 1 or 2 at the right (hidden ≤820). A is always the first reading (P100).
- **The highlight** shows the differing letters: the span less the longest start and end the two spans share (the whole span when they share none), as `<mark>` with `--hl-bg` (`color-mix(in srgb, var(--venus) 50%, transparent)` light, `var(--venus)` dark), text `--heat-ink`, `box-shadow: inset 0 -2px 0 var(--hl-line)`, 1 px padding. This changes what is shown only: the answer still settles the whole span of the line, as today. An empty side is a small "‸" mark titled "nothing here"; a space or a line break keeps today's "␣" and "⏎" with their labels (M-9 item 4).
- **Kind.** The offer sets `kind` from the two spans only: `illegible` when one span, trimmed, equals `[illegible]` and the other is not empty; `punct` when both spans, without spaces, are made only of Unicode punctuation (`\p{P}`) and at least one is non-empty; otherwise `word`. An open line is one difference: the mockup's sample with a comma and a capital letter in one line cannot occur (case differences settle by rule under `layout-2`).
- **Punctuation line**: a box with reading A's whole line in Courier Prime 22 px and a "Show A / Show B" switch (two radio inputs with CSS; no script needed), stacked at ≤820; then two half-width buttons, each with the span and up to 6 characters before and 5 after, between "…" (18 px at ≤820, no check). With scripts, hovering or focusing a fragment shows that reading's whole line and presses its Show button.
- **Illegible line**: each button has the small label "Reading A" or "Reading B" and either "It is not readable" or "I can read it: " with the other side's span highlighted; under the drawn words, in 13 px `--text-2`, the readable side's line with the word highlighted (Departure 4 (b): the frame shows several lines, so the word needs its line).
- Number and form-order layouts are not built (Departure 4).

### M-6. Controls under the readings and the Neither editor

- One centred row of quiet buttons (44 px, 15 px/500, `--text-2`, transparent, hover `--band`): "Neither N", "Can't read it I", "Skip S", key chips hidden and the row spread at ≤820. Skip stays a link and Can't read it a submit, as today.
- **Neither** is a visually hidden checkbox before the row and a `<label>` styled as the quiet button in the row; the editor follows the row and shows when the box is checked (`#neither:checked ~ .edit`), so the row never breaks (the build's `<details>` pushed its summary to a row of its own). The label shows the pressed look when checked; the checkbox carries the focus ring. With scripts, N toggles it. Editor: border `--action`, 12 px radius, 3 px `--tint` ring; label (13 px/600) "Write the highlighted part as the page shows it" and, in `--text-2`, "· pre-filled with reading A" (P149); text box Courier Prime 20 px, min 64 px, 2 rows, `--page` ground, hover and focus as drawn, `spellcheck="false"`, pre-filled with A's span with its edge separators trimmed (row 11 D-7). Row under it: "[illegible]" and "[?word?]" (P149) small (32 px) quiet buttons in Courier Prime bold (scripts only; without scripts the line "Gap marks: `[illegible]` `[?word?]`" takes their place), a spacer, "Cancel" (a second `<label>` for the checkbox, so it works without scripts) and "Save this line" (small primary, `answer=text`). Inserting keeps row 11 D-7's rule. With scripts: focus goes to the text box on open, Escape and Cancel close it, return focus to Neither and put back the pre-filled text, Ctrl or Cmd+Enter saves.
- **"Line N of M waiting in this document"** with an M-segment bar at the right (at most 240 px, 3 px segments and gaps; before the offered line `--text` at .72, the offered one `--action`, after it `--angel-hair`): M is the document's lines with status `open` or `decided` (a `returned` line was replaced by a copy), N is the offered line's place among them in page order then `a_start` (M-10).

### M-7. Answer, toast, next line and Undo (Departure 5 written at (a))

- **With scripts.** A submit with `answer` is held as today (`delay=5`). The script blocks further answers, marks the chosen reading (`.chosen` on it, `.dim` on the other; 400 ms for A and B, 120 ms for the others, as drawn), then changes the figures (session count +1, points +10, bars and median redrawn, "Lines waiting" and the Settle pill −1, header and compact-menu points +10 with the green flash, "+10" rising on the pill) and shows the toast; then the old line slides 48 px left over 260 ms while the next line, fetched from the Skip link's URL (the next line with this one skipped), enters from 56 px right over 320 ms; focus moves to the new line's first reading. The toast: "Settled · **+10**", "Recorded as [illegible] · **+10**" or "Your text was recorded · **+10**", with "Undo U" and a 2 px `--lgm-1` bar draining over five seconds from the moment of the answer. After five seconds the held form is posted with `fetch` (same decision id). Undo within the five seconds cancels the post, puts the old line and every figure back and shows "Undone. The line is back." Skip with scripts does the same move with "Skipped. The line goes to someone else." and Undo; it changes no figure and posts nothing. A new toast replaces the old; every toast ends after five seconds; reduced motion removes the movement.
- **Several held answers.** Each has its own timer and posts on its own; Undo applies to the latest only, as drawn. Pause, collection rows, the back link and the page's other links post every held answer at once before leaving. Closing the tab within five seconds sends nothing (row 11 answer 2, Fred's rule): the person saw "Settled" and moved on, so that answer is lost (risk, accepted by that rule).
- **After the post.** The script reads the response page (the POST's redirect to the next line): when it carries a refusal toast, that toast is shown and the pill, rail and header take the response's figures; otherwise nothing changes. If the next line cannot be fetched, the line stays, the toast keeps its Undo, and after five seconds the form is submitted as a normal page post (today's behaviour). If the post's response is lost, the script posts once more with the same decision id (the server answers a repeat with its first receipt, row 11 D-8); if that fails too, the toast says "That answer was not recorded." and the figures go back by the answer.
- **Without scripts** the form posts at once (as today) and the next page shows the toast without Undo: the POST's redirect carries `done=settled` for A and B (as today), `done=illegible` or `done=text`; `refused=<reason>` as today. This is a new value of an existing query parameter on an existing route.
- The toast: fixed, bottom 24 px, centred, `--text` ground, `--page` text, 12 px radius, min 48 px; at ≤820 px left and right 16 px, bottom 16 px, wrapping, 13 px. `role="status"`.
- Timing is unchanged: `served_at` is the next line's server time, `delay` is 5 for a held post and 0 otherwise (row 11 D-9).

### M-8. Start, empty and end states

- **Start** (`/review`): the frame and rail; in the main column "Three rules, once per session" (22 px/600), "About ten seconds a line. One person decides each line, so care matters more than speed.", three cards (16 px padding, 12 px radius) each with the drawn picture (inline SVG 240 × 112 from the mockup on `--pic-bg`, the first with the grain filter, colours through tokens), "1 of 3", "2 of 3", "3 of 3" (mono 12 px) and the rule (15 px/500); "Start settling" (52 px primary). No top bar; the right rail is empty (Departure 7). At ≤820 px the cards are rows with the picture at the left (112 px). The mockup's last sentence is not shown (P92, P96).
- **Empty** (no line offered): when the chosen collection's (or all open collections') `lines_waiting` is 0 and the read succeeded, the drawn card: the shelf drawing with "0 lines waiting · N pages to read first" (N from one count of the pages not yet read twice, read only here, M-10), "Nothing waiting here.", the sentence and buttons of M-9 item 6 or 7; the top bar shows "<collection id> · 0 lines waiting" and the collection's title. Otherwise (lines exist but none is for this person now, after skips or because the rest are withheld) the same card without the shelf, with M-9 item 8. Own work only and lines waiting for repair: the same card with M-9 items 9 and 10.
- **End** (`/review/done`): no top bar; the right rail is empty; "Session paused", "Thank you. Here is what this stretch did.", the three figures (Lines settled, Points, Median per line; 32 px mono, 24 px ≤820), "Documents this session helped finish" listing, in mono without a link, each document that got a `finished` event at or after the sitting's start and has a line the person decided in the sitting (Departure 6 (a)), left out when none; "Come back tomorrow: **N** are still waiting." (`lines_waiting`), "Resume" (primary) and "Back to the dashboard" (quiet). "P" or the menu's "Pause" lead here.

### M-9. Words

Drawn words are copied exactly from the mockup except where Fred changed them later (P149: the Neither label and "[?word?]"; "Neither: write the highlighted part yourself"). The words below are not in the mockup; each keeps today's words where today's page has them. Fred approves this list (Departure 7). No nudge is added (P140).

1. Translation flags and Disputes panels: "Not available yet."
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
- **Every state**: the own-agent count (one count with the offer's own rules: open, paired, readable lines of the chosen or all open collections whose page a person's agent read).
- **Empty only**: the pages not yet read twice in the chosen collection or all open ones (`text_use <> 'held'`, `state IN ('not_started','read_once')`, through `units_first_read` and the `read_once` partial indexes).
- **Session**: `sitting()` returns `seconds` in time order; **End only**: the finished documents of M-8.
- **Rank**: `placing()` as on the Dashboard; `openProjects` adds the holder.

### M-11. Assets and versions

- `public/assets/review/v2/review.css` (the mockup's Settle rules, value for value: inventory R45) and `review.js` (new; `v1` kept for cached pages; Review links `v2`). The script is `defer` and loads on every Review state, since "?", the tabs and the collection rows work in every state, as drawn.
- `public/assets/v3/tokens.css`: `v2` plus `--hl-line` (#C99A10 light, #F2C230 dark), `--pic-bg` (#F2EFE8, #1A1F27), `--paper` (#EDE4CF, #D6CCB3), `--ink` (#2F2B24, #2A261F) and `--scrim` (#0E1116, used at 55%) with `--scrim-shadow` (`rgba(0,0,0,.45)`). `--hl-bg` is a `color-mix()` in `review.css`; mark text uses `--heat-ink`. `src/design/shell.tsx` links `v3`; `v2` stays for cached pages. No existing token's value changes.
- Class, function and fixture names come from the easter-egg list where the meaning fits (invariant 11; `test/design.test.ts` lists each in its file).

### M-12. Performance (P21, site-shell "Performance budget")

| Item | Today | After | Source |
| --- | --- | --- | --- |
| Review script | 2,356 B | at most 8,000 B uncompressed; the build reports the measured size | [measured]; [estimated: the mockup's Settle script is 36 KB without its drawing code; the parts built here, written compactly as `v1` is] |
| Review stylesheet | 3,923 B | at most 18,000 B uncompressed, whatever Departure 5's answer | [measured]; [estimated: the mockup's Settle rules are 21,600 B plus 3,266 B at the breakpoints, less the number, slow-down and hint rules] |
| Fonts | none on Review | Courier Prime 400 latin 11,192 B, 700 latin 11,588 B; latin-ext 7,124 B and 7,216 B only for those characters | [measured: `public/assets/fonts/v1/courier-prime/`] |
| Line page HTML | 11,416 B | about 20,000 B | [measured: `RF/fix2-add-settle-queue.review.html`]; [estimated: rail, bar chart, dialogs] |
| Scan | 62 to 517 KB, once | the same image once (frame, thumbnail and dialog share the URL) | [measured: `docs/scans-and-sync-cost.md`]; [estimated: the in-document image cache; task 6.3 counts requests] |
| Requests per answer with scripts | POST, redirect, GET | GET next line, then the held POST and its redirected GET (one more offer read per answer, used only to learn of a refusal) | [design] |

The budget stays: Lighthouse mobile performance 95 or more, LCP 2.5 s or less, CLS 0.1 or less on the authenticated line page with the largest staging scan (517,431 B), measured in the build. The frame has a fixed height and the thumbnail a fixed ratio until the image loads. No request to another origin.

### M-13. Tests and the look check

- Tests first, red then green. Server output once, in `test/settle-queue.test.ts` (each MODIFIED scenario); the hold, fetch, Undo and post races once, in `test/review-script.node-test.ts` with a fake DOM, fetch and clock; focus, `:target`, hover and layout in a real browser during the look check. Size tests pin `review.js` and `review.css`. Row 11's scenarios stay green, changed only where a MODIFIED requirement changes the words they read.
- **Look check.** A real browser at true 1440, 1240 and 390 px viewports (device emulation, not a narrow window), signed in, fixture data shaped like the mockup's first line. One screenshot per distinct layout: start; a word line; a punctuation line; an illegible line; a holder-linked line; the toast with Undo after an answer; the editor open; the menu open; the shortcuts dialog; the whole-page dialog; empty with the shelf and switch; the own-work card; end of a session; light and dark for the word line. Each beside the mockup's same state (its "Preview:" switch gives start, line, empty and end; the others are compared with the drawn parts they reuse). Copy variants (refusals, the other cards) are checked by the server tests. Saved under `14-panel/prompts/review-fixes/match-review-mockup-shots/` with a list of every remaining visible difference: empty, or each named with its departure number.
- **Writers.** The build is conducted by Opus and written by Sol (P118): the conductor scopes each piece (files, behaviour, tests) and reviews every diff.

## Risks

- **The strip can miss the line** on a page whose text block sits far from where an even spread puts it (a short note at the top of a page, two columns) (Departure 1 (a)). The readings carry the exact text; the look check counts, on the staging pages, how often the line is inside the strip [accepted until measured].
- **The finer highlight shows letters, the answer settles the span** (M-5). A person choosing A settles A's whole span, as today; only the marking is narrower [accepted: the drawn look].
- **Optimistic figures.** With scripts the figures move before the post; a refused or lost post corrects them, so a figure can be 10 too high for up to about five seconds [accepted].
- **Closing the tab within five seconds loses an answer the toast called settled** (M-7) [accepted under Fred's rule, P100 answer 2].
- **Two settlers on one line** are unchanged (row 11 Risks); the second now learns it from a toast on the next line.
- **Swapping the line** must keep keyboard focus and screen-reader order: focus goes to the new line's first reading, and the toast is `role="status"`.
- **Tokens `v3`** changes the stylesheet link of every page; the existing tokens' values are unchanged, and the design test checks every page's colours still come from tokens.

## Rollback

Revert the build's merge: Review links `v1` again and the shell links tokens `v2`; both old files stay published. The new totals keys stay in old rows and are ignored; the index can stay (nothing else uses it) or be dropped. No data to undo.

## Open Questions for Fred

The eight departures in `proposal.md` → "Departures from the approved mockup", each with options and a suggestion. The spec is written at the suggestions.

## Findings of the reviews

Draft reviews of 2026-12-03, each read-only, each comparing the inventory with the mockup and the build: Astra high ("not ready"), Neon high ("ready after fixes"), Grok ("ready"). Accepted findings are applied above and in the inventory (R45 to R51). Grok's one objection, that a band at the estimated height can lead a newcomer to the wrong words, is met by the same change as Neon's Q3.3: nothing is marked on the image. The three agree on which items are departures. Refused, with reasons:
- Astra Q3.1, "reuse the server-rendered stage instead of fetching the next line": the next line cannot be shown at once without fetching it; the extra offer read per answer is named in M-12.
- Astra Q3.4, "scope the new colours to a Review-only token sheet": invariant 10 allows colour literals in `tokens.css` only.
- Neon Q3.2, "load the script on the line state only": the mockup's "?" and collection keys work in every state; the file is cached for a year.
- Neon Q3.3, "make the whole unmarked page the suggestion": the suggestion moved to an unmarked estimated strip, which removes the risk Neon named (a band on the wrong line) and keeps the drawn frame on phones; the whole page stays option (c).
