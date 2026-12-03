## Context

Facts read on `main` at a5751d8 (row 11 merged at 817b27a; row 17 merged after it without touching any Review file). The full comparison of the built page with the approved mockup is `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md` (R1 to R44, departures D1 to D8). The mockup file is `13-design/round2/review.html`; its numbers (sizes, colours, words) below are copied from it.

| Fact | Where | Consequence here |
| --- | --- | --- |
| No record holds where a line sits on the scan: `lines` keeps byte offsets into each reading's text; `units` keeps file, page, fingerprint and rights; agents are told to send no position. | `migrations/0001`, `0007`; `src/desk/compare.ts`; `src/agents/agents.txt` line 283 | The drawn crop and marks are estimated (M-4, Departure 1). |
| The offer already reads both raw texts, counts every document's open lines (`remaining`) and knows per pending line whether it is the person's own agents' work (`not_own`). | `src/desk/settle.ts` `nextLine` | The line count, the document progress and the own-agent count come from the same read or one small read (M-10). |
| `sitting()` already reads every timed decision of the session. | `src/desk/settle.ts` | It also returns the list of seconds for the bar chart (M-2). |
| `placing()` returns a person's place on the month's settling board from the kept boards, at most 60 s old. | `src/rankings/board.ts` | "Your rank in settling" (M-1). |
| The minute totals job writes one row of named keys; readers read keys by name. | `src/desk/totals.ts` | Three keys are added (M-10, invariant 2). |
| `review.js` is 2,397 bytes of a 2,400-byte limit set by Fred (P149); `review.css` is 3,923 bytes. | `public/assets/review/v1/` [measured] | New `v2` files; the limit is Departure 5. |
| Tokens have `--venus` (#F2C230) but no colour for the highlight's underline (#C99A10 light, #F2C230 dark) or the drawings' paper and ink. Colour literals live only in `tokens.css` (invariant 10); `color-mix()` of tokens and `transparent` is allowed. | `public/assets/v2/tokens.css`, `test/design.test.ts` | A new `tokens.css` version (M-11). |
| Courier Prime 400 and 700 are self-hosted and declared in `site.css`. | `public/assets/fonts/v1/courier-prime/`, `public/assets/v3/site.css` | No font change. |
| Production `br-an` pages are holder links only. | `src/registry/validate.ts:148-150` | Departure 8. |
| No CSP header is set; style attributes work. | `public/_headers`, `src/` | The estimated place is passed as a CSS custom property in a `style` attribute (M-4). |

## Goals / Non-Goals

- **Goal:** the line, start, empty and end states of `/review` look and behave as the mockup's Settle tab at 1440 px, 1240 px and 390 px, light and dark, with the owner's later words and decisions, and with every control working without scripts and by keyboard.
- **Non-goals:** any change to what a decision writes, to the offer's order, to any route or method, to the agents' instructions, or to the schema. No translation flags or disputes (rows 12 and 18). No positions of lines (Departure 1 (c) is a later row).

## Decisions

### M-1. The frame, the figures and the tabs

- The page drops `.review-page`'s single column for the mockup's frame: `.wrap` at 1440 px with the 64 px gutter, the head row (`h1` "Review" 36 px/600, −.03em; the line "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you." 15 px `--text-2`, max 46em), the figures at the right, the tab row, then the panel (padding 32 px top, 112 px bottom) with the grid `minmax(0,1fr) minmax(0,720px) minmax(0,1fr)`, gap 48 px: left rail (max 248 px, sticky top 136 px), main, right rail (200 px, sticky top 136 px). Breakpoints and rules as the mockup's `@media (max-width:1240px)` and `(max-width:820px)`, Settle parts only.
- **Figures** (label 12 px, value 22 px mono): "Lines waiting" from `lines_waiting`; "Settled today, everyone" from the new `lines_settled_today`; "Your rank in settling" from `placing(db, {person, period: "month", collection: null, at})`, shown as an English ordinal ("38th") of `boards.settling.place`. `no_place` and `unknown` show "No place yet"; a failed read of any figure shows "–" (invariant 2: a gap, never zero).
- **Tabs** (Departure 2, written at (b)): "Settle" with its count pill (the `lines_waiting` value), "Translation flags" and "Disputes" without a count. The tabs are links to `#settle`, `#flags`, `#disputes`; without scripts the target panel shows through `:target` (`.panels:has(#flags:target) #settle {display:none}`); with scripts they follow the tab pattern (`role="tablist"`, arrow keys, Home, End) as drawn. The flags and disputes panels hold one line: "Not available yet." The languages line is left out.

### M-2. The left rail

- **"Take lines from"** with "10 pts a line" (`pointsPerUnit("settling")`). One link per open collection (`openProjects`), first "All open collections / The server picks the next line", each with its waiting count and a 4 px bar sized to its share of `lines_waiting`. Counts come from the new `lines_waiting_by_collection` key (a JSON object of collection id to count; a missing id counts 0; a failed read shows "–" and no bars). On the start state a link goes to `/review?collection=<id>` and marks the row chosen; "Start settling" carries it. On a line a link goes to `/review/line?collection=<id>&sitting=<s>` and a toast "Lines now come from <name>." follows, as drawn. Names follow Departure 3 (a): the title in the bold line, the holder in the small one. Arrow keys move between rows with scripts.
- **"This session"** with "median N s a line" (mono), the count (28 px mono) and "lines settled · N pts", an inline SVG bar chart (248 × 56) of the session's seconds per line, last 20, the last bar `--lgm-1`, a dashed median line, rendered by the server; then "**N** lines from your agents' pages are not shown to you; they go to someone else." shown only when N > 0 (M-9). `sitting()` returns `seconds` (time order) with today's `median`, `count`, `points`.
- **"Keys"**: the six drawn rows with key chips. The build's second plain list goes into the keyboard dialog (M-3).

### M-3. The top bar and the "⋯" menu

- 48 px bar with a hairline: a round link back to `/dashboard`; the reference in mono `<collection>/<file> · pNNN · l<line_number>` with `title` holding `<collection>/<file> · dNNN · pNNN · lN` (document's last segment); under it the collection's name (Departure 3 (a)); the pill "**N** settled · **N** pts" (`sitting()` count and points) with the "+10" rise; a round "⋯". At 820 px and below the bar sticks under the header (top 96 px), the reference shows a server-built middle-shortened form when it is longer than 26 characters (first 7, "…", last 17, as the mockup's script), the collection line is hidden.
- **Menu** as `<details>`: "Pause P" (a link to `/review/done?…`), "Change collection" (a link to the rail's `#take`), "Keyboard shortcuts ?" (a link to `#shortcuts`). "Report a problem with this scan" is left out (Departure 6). Escape closes it with scripts.
- **Keyboard shortcuts dialog** at `#shortcuts`, shown by `:target` without scripts (a close link to `#`); with scripts also on "?" and closed by Escape with focus returned. Rows as drawn: "Choose reading A or B", "Neither: write the highlighted part yourself" (P149), "Can't read it: records [illegible]", "Skip: no points, someone else gets the line", "Undo the last answer, for 5 seconds", "Zoom the scan in or out", "Pause the session". The "↵ Confirm, on number lines" row is left out with the number layout (Departure 4).

### M-4. The scan frame, the thumbnail and "Whole page" (Departure 1 written at (a))

- **Estimated place.** The offer returns `line_count`, the number of lines of reading A's page text (line breaks + 1). The page sets `style="--f:<(line_number − 0.5) / line_count, 3 decimals>"` on the scan block. No horizontal place is claimed.
- **Frame** (`.scan`, 12 px radius, shadow): 300 px tall at 720 px wide; the image `object-fit: cover; object-position: 50% calc(var(--f) * 100%)`, so the estimated height of the line sits at the same relative height in the frame and is always inside it; a band across the frame at `top: calc(var(--f) * 100%)` (2 px `--action` rule under a light `--tint` fill, the drawn underline's colour and weight). Tag "Scan · pNNN · line N" at top left; "Zoom Z" and "Whole page" tools at bottom right; "Double-click to zoom" at bottom left. With scripts, Zoom or double-click shows the image at twice the frame's width inside the frame, scrolled to the pointer (or to the band), and back. Without scripts "Zoom" is a link to the image alone (as today) and "Whole page" a link to `#whole`.
- **Phone** (≤820 px): full-bleed, no radius, height `max(300px, 44svh)`; the band is centred because `object-position` follows `--f`.
- **Thumbnail** (right rail, 200 px, hidden ≤820 px): the same image at its own ratio, the band outlined and lightly filled at `top: calc(var(--f) * 100%)`, caption "Page N of M" and "line N"; it is a link to `#whole`. `M` is the file's page count (M-10).
- **"Whole page" dialog** at `#whole` (`:target` without scripts; with scripts focus moves to its close button and Escape closes): heading "Whole page", the full reference in mono, the image with the band and a small "lN" tag at its right end.
- **Holder-linked page** (Departure 8 at (a)): the frame on `--band` with the tag, "This page's scan is on the holder's site." and the link "Open page N there" (`rel="noopener noreferrer"`, `target="_blank"`, no request to the holder before a click); no thumbnail, tools or dialog.
- **Scan unavailable**: the frame with "The scan for this page is unavailable." and only Skip under it (row 11 D-5 rule unchanged).
- The image is the same URL in the frame, the thumbnail and the dialog; the dialog's image has `loading="lazy"`. The build counts the scan requests per line in the browser (task 6.3).

### M-5. The two readings (Departure 4 written at (a))

- **Word line** (default): two full-width buttons (min 64 px, 1.5 px `--angel-hair` border, 12 px radius): tag A or B (28 px, `--band`, mono 13 px), the line in Courier Prime 22 px (20 px at ≤820), the difference as `<mark>` with `background: var(--hl-bg)` and `box-shadow: inset 0 -2px 0 var(--hl-line)`, no "Reading A" label, a check icon shown when chosen, key chip 1 or 2 at the right (hidden ≤820). An empty side is a small "‸" mark titled "nothing here"; a space or line break keeps today's "␣" and "⏎" with their labels (M-9). A is always the first reading (P100).
- **Kind.** The offer sets `kind` from the two spans only: `illegible` when exactly one span contains `[illegible]`; `punct` when both spans, without spaces, are made only of Unicode punctuation (`\p{P}`) and at least one is non-empty; otherwise `word`.
- **Punctuation line**: a box with reading A's whole line in Courier Prime 22 px and a "Show A / Show B" switch (two radio inputs with CSS, no script needed), then two half-width buttons, each with the span and up to 6 characters before and 5 after, between "…" (the mockup's fragment rule).
- **Illegible line**: each button has the small label "Reading A" or "Reading B" and either "It is not readable" (the side with `[illegible]`) or "I can read it: " followed by the other side's span highlighted.
- Number and form-order layouts are not built (Departure 4).

### M-6. Controls under the readings and the Neither editor

- One centred row of quiet buttons (44 px, 15 px/500, `--text-2`, hover `--band`): "Neither N", "Can't read it I", "Skip S", key chips hidden at ≤820 px, the row spread at ≤820 px. Skip stays a link and Can't read it a submit, as today.
- **Neither** is a `<details>` whose summary looks and sits like the other quiet buttons and shows the pressed look when open; the editor opens below the row (border `--action`, 12 px radius, 3 px `--tint` ring), as drawn. Label: "Write the highlighted part as the page shows it" and, in `--text-2`, "· pre-filled with reading A" (P149). Text box: Courier Prime 20 px, min 64 px, 2 rows, `--page` background, pre-filled with A's span with its edge separators trimmed (row 11 D-7). Row under it: "[illegible]" and "[?word?]" (P149) small quiet buttons in Courier Prime bold, a spacer, "Cancel", "Save this line" (small primary, `answer=text`). Insert buttons and Cancel are shown only with scripts; without scripts the line "Gap marks: `[illegible]` `[?word?]`" takes their place. Inserting keeps row 11 D-7's rule. With scripts: focus goes to the text box on open, Escape closes and returns focus to Neither, Ctrl or Cmd+Enter saves.
- **"Line N of M waiting in this document"** with an M-segment bar (done `--text` at .72, current `--action`, rest `--angel-hair`): M is the document's lines in the current comparisons, N is the decided ones + 1 (M-10).

### M-7. Answer, toast, next line and Undo (Departure 5 written at (a))

- **With scripts.** A submit with `answer` is held as today (`delay=5`). The script marks the chosen reading (`.chosen` on it, `.dim` on the other) for 400 ms, then fetches the Skip link's URL (the next line with this line skipped), swaps the panel's content with the fetched panel (the old one is kept in memory), moves focus to the new line's first reading, raises "+10" on the pill and on the header's points (optimistic), and shows the toast: "Settled · **+10**", "Recorded as [illegible] · **+10**" or "Your text was recorded · **+10**", with "Undo U" and a 2 px `--lgm-1` bar draining over five seconds. After five seconds it posts the held form with `fetch` and reads the response page: if it carries a refusal toast, the script shows that toast's text and replaces the pill and header points with the response's values. Undo within the five seconds cancels the post, puts the old panel back and shows "Undone. The line is back." Skip with scripts does the same swap with "Skipped. The line goes to someone else." and Undo, and posts nothing.
- Each held answer has its own timer; Undo applies to the latest one only, as in the mockup. `pagehide` cancels every held post (nothing is sent; row 11 Q2). A failed fetch shows "That answer was not recorded." and puts the old panel back.
- **Without scripts** the form posts at once (as today) and the next page shows the same toast without Undo, from `done=settled`, `done=illegible` or `done=text` (the POST's redirect names the control it recorded) or `refused=<reason>`.
- The toast: fixed, bottom 24 px, centred, `--text` background, `--page` text, 12 px radius, min 48 px; at ≤820 px full width with 16 px sides. `role="status"`.
- Timing is unchanged: `served_at` is the next line's server time, `delay` is 5 for a held post and 0 otherwise (row 11 D-9).

### M-8. Start, empty and end states

- **Start** (`/review`): the frame and rail; in the main column "Three rules, once per session" (22 px/600), "About ten seconds a line. One person decides each line, so care matters more than speed.", three cards (16 px padding, 12 px radius) each with the drawn picture (inline SVG 240 × 112 from the mockup, colours through tokens), "1 of 3" (mono 12 px) and the rule; "Start settling" (large primary). No top bar. At ≤820 px the cards are rows with the picture at the left (112 px). The mockup's last sentence is not shown (P92, P96).
- **Empty**: the drawn card: the shelf drawing with the caption "0 lines waiting · N pages to read first" (N from `pages_unread_by_collection`), "Nothing waiting here.", the sentence and the buttons of M-9 item 6 or 7; the top bar shows "<collection id> · 0 lines waiting" and the collection's name.
- **End** (`/review/done`): no top bar; "Session paused", "Thank you. Here is what this stretch did.", the three figures (Lines settled, Points, Median per line; 32 px mono), "Documents this session helped finish" listing each document id in mono without a link (Departure 6 (a)), left out when none, "Come back tomorrow: **N** are still waiting." (`lines_waiting`), "Resume" (primary) and "Back to the dashboard" (quiet). "P" or the menu's "Pause" lead here.
- Own work only, lines waiting for repair: the drawn card with the words of M-9.

### M-9. Words

Drawn words are copied exactly from the mockup except where Fred changed them later (P149: the Neither label and "[?word?]"; "Neither: write the highlighted part yourself"). The words below are not in the mockup; each keeps today's words where today's page has them. Fred approves this list (Departure 7). No nudge is added (P140).

1. Translation flags and Disputes panels: "Not available yet."
2. Rank with no place: "No place yet". Any figure whose read failed: "–".
3. The own-agent sentence of the rail is left out when the count is 0, and for 1 reads "**1** line from your agents' pages is not shown to you; it goes to someone else."
4. A space or a line break where the readings differ: "␣" labelled "space", "⏎" labelled "line break" (today's).
5. Refusals, in the toast, today's words unchanged: "Someone settled this line first. Here is the next one." ("Someone settled this line first." when nothing follows), "Your agents read this page. Someone else settles it.", "The scan of this page changed after it was shown.", "This page can no longer be settled.", "This collection is paused.", "That answer was not recorded.", "Write the highlighted part before you send it.", "That line does not exist."
6. Empty, chosen collection, another has lines: "Nothing waiting here." · "<Title> has no lines for a person yet: agents are still reading them. <N> lines wait in <Other title>." · "Switch to <Other title>" · "Back to the dashboard".
7. Empty everywhere (or no other collection has lines): "Nothing waiting here." · "No collection has lines for a person yet: agents are still reading them." (or "<Title> has no lines for a person yet: agents are still reading them.") · "Back to the dashboard".
8. Own work only: "Nothing waiting here." · "The lines waiting here are on pages your agents read. Someone else settles them." · "Back to the dashboard".
9. Lines waiting for repair: "Some lines are waiting for repair." · "Try other lines".
10. Scan unavailable: "The scan for this page is unavailable."
11. Holder-linked page: "This page's scan is on the holder's site." · "Open page <N> there".
12. A failed post or fetch: "That answer was not recorded."
13. Collection chosen on a line: "Lines now come from <Title>." (drawn pattern).

### M-10. Reads added (no write changes)

- **Totals** (`src/desk/totals.ts`), three keys in the existing row: `lines_settled_today` (E5 `decision`/`line_settled` events with `at` from the job's UTC midnight), `lines_waiting_by_collection` (`lines_waiting`'s rule grouped by `lines.collection`, as a JSON object), `pages_unread_by_collection` (units with `text_use <> 'held'` and `state IN ('not_started','read_once')`, grouped by collection). The build measures rows read per run at 10,000 open lines (task 6.2); if a run exceeds 50 ms of D1 time [design value, row 11 D-3], Fred is told before merge.
- **Offer** (`nextLine`): `line_count` and `kind` from the texts it already holds; `own_lines` as `count(*) FILTER (WHERE can_read AND paired AND NOT not_own)` in the same read; `doc_open` (the `remaining` it already counts) and `doc_lines` (one count over `lines` joined through `units_document` for the document, current comparisons); `page_count` (one count on `units_file` for the file).
- **Session**: `sitting()` returns `seconds`; the end state adds one read of the session's documents with no open line left (E5s of the session through `events_decision_person`, their lines' units, `NOT EXISTS` an open line in the document).
- **Rank**: `placing()` as on the Dashboard.

### M-11. Assets and versions

- `public/assets/review/v2/review.css` and `review.js` (new; `v1` kept for cached pages; Review links `v2`). The script stays `defer` and loads on the line state only; the start, empty and end states need none except the tab and dialog keys, which ship in the same file loaded on every Review state.
- `public/assets/v3/tokens.css`: `v2` plus `--hl-bg` (`rgba(242,194,48,.5)` light, #F2C230 dark), `--hl-line` (#C99A10 light, #F2C230 dark), `--paper` (#EDE4CF, #D6CCB3) and `--ink` (#2F2B24, #2A261F) for the rule drawings. `src/design/shell.tsx` links `v3`; `v2` stays for cached pages. Every other page's colours are unchanged.
- Class, function and fixture names come from the easter-egg list where the meaning fits (invariant 11; `test/design.test.ts` lists each in its file).

### M-12. Performance (P21, site-shell "Performance budget")

| Item | Today | After | Source |
| --- | --- | --- | --- |
| Review script | 2,397 B | at most 8,000 B uncompressed | [measured]; [estimated: the mockup's Settle script is 36 KB without its drawing code; the parts built here, written compactly as `v1` is] |
| Review stylesheet | 3,923 B | at most 18,000 B uncompressed | [measured]; [estimated: the mockup's Settle rules are 21,600 B plus 3,266 B at the breakpoints, less the number, slow-down and hint rules] |
| Fonts | none on Review | Courier Prime 400 latin 11,192 B, 700 latin 11,588 B; latin-ext 7,124 B and 7,216 B only for those characters | [measured: `public/assets/fonts/v1/courier-prime/`] |
| Line page HTML | 11,416 B | about 20,000 B | [measured: `RF/fix2-add-settle-queue.review.html`]; [estimated: rail, bar chart, three rule drawings on the start state, dialogs] |
| Scan | 62 to 517 KB, once | the same image once (frame, thumbnail and dialog share the URL) | [measured: `docs/scans-and-sync-cost.md`]; [estimated: the in-document image cache; task 6.3 counts requests] |
| Requests per answer with scripts | POST, redirect, GET | GET next line, then the held POST and its redirected GET | [design] |

The budget stays: Lighthouse mobile performance 95 or more, LCP 2.5 s or less, CLS 0.1 or less on the authenticated line page with the largest staging scan (517,431 B), measured in the build. The frame has a fixed height and the thumbnail a fixed width with `aspect-ratio: 1 / 1.414` until the image loads, so no shift is expected. No request to another origin.

### M-13. Tests and the look check

- Tests first, red then green: each MODIFIED scenario of `specs/settle-queue/spec.md` has a test in `test/settle-queue.test.ts`; the script's behaviour (fetch and swap, the held post, Undo, Skip, refusal, failed fetch, keys, the dialog, the editor keys) in `test/review-script.node-test.ts` with a fake DOM, fetch and clock, as today; a size test pins `review.js` at 8,000 B and `review.css` at 18,000 B. The existing scenarios of row 11 stay green unchanged except where a MODIFIED requirement changes the words they read.
- **Look check.** For each state (start, a word line, a punctuation line, an illegible line, a holder-linked line, the hold with the toast, Undo done, the editor open, Can't read it held, Skip toast, a refusal toast, own work only, repair, empty with a switch, empty everywhere, end of a session, the shortcuts dialog, the whole-page dialog, the menu open), a screenshot of the built page at 1440 and 390 beside the mockup's same state (the mockup's "Preview:" switch gives start, line, empty and end; the other states are compared with the drawn parts they reuse), light and dark for the line state, saved under `14-panel/prompts/review-fixes/` for the integrator, with a list of every remaining visible difference: it is empty or each one is named with its departure number.
- **Writers.** The build is conducted by Opus and written by Sol (P118): the conductor scopes each piece (files, behaviour, tests) and reviews every diff.

## Risks

- **The band can sit off the line** (Departure 1 (a)): pages with large margins, headings, forms or columns. The readings carry the exact text; the build measures how often the band covers the right line on the staging pages and reports it [accepted until measured].
- **Optimistic "+10".** With scripts the pill and header add 10 before the post; a refused post corrects them from the response, so a figure can be 10 too high for up to five seconds [accepted].
- **Two settlers on one line** are unchanged (row 11 Risks); the second now learns it from a toast on the next line.
- **Swapping the panel** must keep keyboard focus and screen-reader order: focus goes to the new line's first reading, and the toast is `role="status"`. Tested in the script tests.
- **Tokens `v3`** changes the stylesheet link of every page; the values of the existing tokens are unchanged, and the design test checks every page's colours still come from tokens.

## Rollback

Revert the build's merge: Review links `v1` again and the shell links tokens `v2`; both old files stay published. The three totals keys stay in old rows and are ignored. No data to undo.

## Open Questions for Fred

The eight departures in `proposal.md` → "Departures from the approved mockup", each with options and a suggestion. The spec is written at the suggestions.
