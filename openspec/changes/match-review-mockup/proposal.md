## Why

Row 11 (`add-settle-queue`, on `main` since 817b27a) built the Review page (`/review`) so that a person can settle the lines two readings left open. It works and was reviewed, but it does not look like the approved mockup `13-design/round2/review.html` (Variation A, approved "Review: A" on 2026-11-30): it shows the whole page image instead of the cropped and marked line, has no page thumbnail, prints the keys as text at the bottom, uses plain buttons, and opens the Neither editor as a disclosure. Fred merged row 11 as built and ordered a follow-up that brings Review to the approved look before launch (P151, "246b"); the proposal is approved if it builds the mockup exactly, and any departure waits for him (P155, "253a").

This change rebuilds the page's look and the browser behaviour the mockup draws. It does not change what a decision writes (events, ledger, points; invariants 3, 4, 12 and 13 untouched), nor any route.

The full comparison is `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md`: 44 differences, R1 to R44. Where Fred changed words or decided something after the mockup was drawn, his later word wins (P100 "172a" answers 2 and 4; P92 and P96; P149 "242a" and "243a").

## What Changes

- **The frame.** Review gets the mockup's frame at every state: the heading and its one line, three figures at the right (Lines waiting, Settled today, everyone, Your rank in settling), the tab row, and a three-column layout: a left rail, the line in the middle (720 px), the page thumbnail at the right. 1240 px and below: rail under the line in three columns. 820 px and below: one column, heading kept only for screen readers, figures and thumbnail hidden, as drawn.
- **The left rail.** "Take lines from · 10 pts a line" as a list of links, one per open collection with its waiting count and bar; "This session" with the median, the count, the points, a small bar chart of seconds per line and the count of lines from the person's own agents' pages; "Keys" with key chips.
- **The top bar.** Back to the dashboard, the line's reference in the drawn form (`<collection>/<file> · p007 · l5`), the collection's name, a pill "N settled · N pts" with a rising "+10", and a "⋯" menu (Pause P, Change collection, Keyboard shortcuts ?), which works without scripts.
- **The scan.** A 300 px frame with the tag "Scan · p007 · line 5", "Zoom Z" and "Whole page" tools over it, double-click zoom, a "Whole page" dialog, and the thumbnail at the right. Where the line sits on the page is not stored anywhere (inventory, "What the server knows"): see Departure 1.
- **The readings.** Courier Prime, yellow highlight with its underline, key chips 1 and 2, the chosen state with its check mark; the sentence under the readings goes. Lines whose difference is punctuation only, or where one reading has `[illegible]`, get the drawn layouts (Departure 4).
- **Controls.** "Neither N · Can't read it I · Skip S" in one row of quiet buttons; "Line 3 of 5 waiting in this document" with its bar. Neither opens the editor in place: Fred's words of P149, the two insert buttons `[illegible]` and `[?word?]` in Courier Prime, "Cancel" and "Save this line"; Esc closes, Ctrl or Cmd+Enter saves.
- **Answer, toast and Undo.** The chosen reading is marked, a dark toast at the bottom says "Settled · +10" with "Undo U" and a five-second bar, and the next line comes in at once while the decision waits five seconds in the browser before it is posted (Fred's answer 2 of P100: nothing is stored until the post). Undo brings the line back and sends nothing (Departure 5).
- **States.** The start state shows "Three rules, once per session" with the three drawn pictures and "Start settling"; the empty state shows the drawn card with the shelf and the switch to the collection with most lines waiting; the end state "Session paused" shows the three figures and "Come back tomorrow: N are still waiting." with Resume. States the mockup does not draw use the drawn parts (Departure 7).
- **Small reads, no new writes.** The minute totals job also stores lines settled today and open lines per collection (one source, invariant 2); Review reads the person's rank in settling through `placing()` (row 19), the seconds of each line of the session, a count of lines on the person's agents' pages, the document's lines by status and the file's page count. No migration.
- **Assets.** `public/assets/review/v2/review.css` and `review.js` (the `v1` files stay for cached pages); `public/assets/v3/tokens.css` adds the highlight's underline colour and the two paper colours of the rule drawings (`v2` stays). No new font: Courier Prime is already self-hosted and declared.

Not built, by Fred's later decisions: the family names after a choice (P100 answer 4), A and B swapped at random (P100, row 11 D-5), the slow-down note and "Every tenth line or so is one we already know" (P92, P96: no known lines exist), the Neither editor's "Write the line" and whole-line pre-fill (P149 "242a"). The mockup's "Preview:" switch and "Mockup · sample data" bar are mockup apparatus; the header and footer are the shared shell.

## What Fred should know

- **Ease of use (P123, first):** a newcomer sees the three rules with pictures, the line in a small frame instead of a whole page to search, the keys beside the line, and the next line at once after an answer instead of a five-second wait. Every control still works without scripts and by keyboard. **Efficiency (second):** the five-second hold no longer stops the person, so at about 10 s a line [measured in the replay: `settle-exp/REPORT.md`, assumed 10 s per decision] a sitting settles more lines in the same time; the page adds no new request to another origin, no binding and no paid service.
- **Performance:** the line page stays within the site budget (Lighthouse mobile 95 or more, LCP 2.5 s or less, CLS 0.1 or less), measured in the build. The Review script grows from 2,397 bytes [measured] to at most 8,000 bytes [estimated], the stylesheet from 3,923 bytes [measured] to at most 18,000 bytes [estimated], and Courier Prime adds 11,192 bytes for regular and 11,588 for bold [measured: `public/assets/fonts/v1/courier-prime/`], each cached for a year. The script's limit was set by Fred at 2,400 bytes (P149): raising it is Departure 5.
- **Production Brazil shows no scan at all** (`br-an` pages are holder links only, `src/registry/validate.ts`): for those pages the drawn scan cannot appear (Departure 8).
- **Words:** new visitor-facing words for the states the mockup does not draw are listed in `design.md` M-9 for approval, word for word.

## Capabilities

### Modified Capabilities

- `settle-queue` (row 11): "Signed-in Review page" (the frame, the rail, the top bar, the states), "The page scan and the two readings" (the scan frame, the thumbnail, the dialog, the holder-link frame, the punctuation and illegible layouts), "Skip and Undo" (next line at once, the toast), "Seconds per line" (the session box and its words).

## Impact

- **Code (in the build):** `src/desk/review.tsx` (markup of every state), `src/desk/settle.ts` (the offer also returns the reading's line count, the kind of difference, the document's progress and the file's page count; `sitting()` returns the list of seconds), `src/desk/totals.ts` (two keys), `public/assets/review/v2/review.css` and `review.js` (new), `public/assets/v3/tokens.css` (new), `src/design/shell.tsx` (tokens link `v2` → `v3`), tests `test/settle-queue.test.ts`, `test/review-script.node-test.ts`, `test/design.test.ts` (new egg names, if any). Callers of `sitting()`: `src/desk/review.tsx` only; of `nextLine()`: `src/desk/review.tsx` only; of the totals keys: `readTotals` callers read keys by name and ignore new ones.
- **Not touched:** every route and its method, `decideLine` and `src/desk/reading.ts`, `src/desk/compare.ts`, `migrations/`, `wrangler.jsonc`, `src/agents/agents.txt`, the ledger and the rate table.
- **Database:** no schema change; two more keys in the totals row each minute.
- **Knowledge layer (in the build):** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Review assets `v2`, tokens `v3`), `docs/decisions.md`.

## Departures from the approved mockup

Eight. The proposal is written at each suggestion; nothing in this list is built before Fred answers it. Everything else in the inventory is built exactly as drawn.

**1. The cropped line with the differing word underlined (and the outline on the thumbnail and on "Whole page", the phone view centred on it, the magnifier on a handwritten digit).**
The mockup shows a strip of the page cut around the line, with the word that differs underlined. To cut that strip the site must know where the line is on the image. Nothing stores that: the agents send text only (their instructions forbid positions), the comparison works on the text, and the site has no way to find text on a picture.
- (a) **Estimate the place from the line's number.** If line 5 of 26 lines of text, show the part of the page about 5/26 of the way down in the drawn 300 px frame, with a band across the page at that height on the frame, the thumbnail and "Whole page". No word underline (the side-to-side place is unknown). Built in this change, no new data. A volunteer sees the drawn look, but on pages with wide margins, headings, forms or two columns the band can sit a few lines off; the build measures on the staging pages how often the band covers the right line and reports it.
- (b) **Whole page in the drawn frame, no mark.** The frame, tools, tag and thumbnail are drawn, but the frame shows the whole page and nothing is marked. A volunteer finds the line by its text, as today.
- (c) **Real places later.** A new row after launch asks agents to also send each line's box on the image (a new version of the agents' instructions and of what they send; boxes kept only where both readers agree), or uses a text-finding service (a paid service: needs Fred's approval of the cost). Then the exact strip, underline and outline are built. Meanwhile volunteers see (a) or (b).
- **Suggestion: (a) now, and (c) only if the staging measurement shows the band misses the line on more than one line in ten.** It gives the drawn look at no cost, and the readings above the controls carry the line's exact text, so a band that is slightly off still leads the eye to the right place.

**2. The "Translation flags" and "Disputes" tabs, and "You read Portuguese, Spanish and English · change".**
Neither kind of work exists yet (translation is row 12 or later, disputes are row 18), and the site does not store the languages a person reads.
- (a) Show only the page, with no tab row, until a second tab exists.
- (b) Show the three tabs as drawn; Translation flags and Disputes open a panel that says "Not available yet." with no count; the languages line is left out. Each later row replaces its panel.
- (c) Show only the "Settle" tab with its count, in the drawn tab row.
- **Suggestion: (b)**, the same choice Fred made for Home's later sections ("236.10b"): the page keeps its drawn shape and shows what is coming.

**3. Collections named by country ("United Kingdom", "Brazil · Fundo OVNI, Operação Prato", "the British files").**
A collection in the registry has a title and a holder, not a country.
- (a) Use the collection's title where the mockup puts the country, and its holder in the small line under it (for example "Ministry of Defence UFO files" over "The National Archives"); the empty state says "3,105 lines wait in Ministry of Defence UFO files." and "Switch to Ministry of Defence UFO files".
- (b) Add a country to each collection first (a small change to the registry's project file, its check and its copy in the database; the index repository's files get the field), then show the country as drawn.
- **Suggestion: (a)**: no data change before launch; (b) can follow if Fred wants countries on Review and elsewhere.

**4. Special layouts for some kinds of line.**
The mockup draws a punctuation line (one line with "Show A / Show B" and two short fragments), an illegible line ("It is not readable" against "I can read it: approved"), a handwritten number (a magnifier on the digit, digit tiles, "Confirm"), and a form whose fields were read in a different order.
- (a) Build the punctuation and illegible layouts, which the site can recognise from the two texts alone. Number lines and form-order lines keep the standard layout: the magnifier needs the place on the page (Departure 1), the site cannot tell a handwritten number from a typed one, and the comparison rule never opens a "different order" line.
- (b) One layout for every line, as today.
- **Suggestion: (a)**: it builds every drawn layout the data supports.

**5. The next line at once, with Undo afterwards (this needs a bigger page script).**
In the mockup an answer moves straight to the next line and Undo works for five seconds afterwards. Fred's rule is that nothing is stored until the answer is posted (P100 answer 2), so the browser must fetch the next line, hold the answer five seconds, then post it, and put the line back on Undo. With the keyboard dialog, the menu keys, double-click zoom and the editor keys that the mockup also draws, the Review script needs about 8,000 bytes; Fred set its limit at 2,400 bytes (P149). The stylesheet grows from about 4 KB to about 18 KB.
- (a) Raise the Review script's limit to 8,000 bytes and build it as drawn. The page stays within the site's speed budget, which the build measures.
- (b) Keep 2,400 bytes: the drawn toast, bar and chosen state, but the person stays on the line for five seconds before the next one loads (as today), and the keyboard dialog, "P", "?", Esc, Ctrl+Enter and double-click zoom are left out.
- **Suggestion: (a)**: a volunteer waits five seconds less on every line, about half the time of a line, for about 3 KB more to download once a year.

**6. Things the mockup draws that have no destination or data yet.**
"Report a problem with this scan" in the "⋯" menu (reports are row 27); the closed hint "A volunteer at the US National Archives typed: …" (such hints are a later credited feature, decision 93; no line has one); "Documents this session helped finish" with each document's title as a link (documents have no title and no page before row 16).
- (a) Leave out the menu item and the hint until their rows add them; list finished documents by their id, in mono, without a link, until row 16 adds titles and pages.
- (b) Show the menu item and the documents' titles greyed with "Not available yet".
- **Suggestion: (a)**: nothing on the page leads nowhere.

**7. States the mockup does not draw.**
The site needs states the mockup never shows: the nine refusal notices (for example "Someone settled this line first. Here is the next one."), only your own agents' lines waiting, lines waiting for repair, a scan that went missing, nothing waiting in any collection, a person with no place yet in settling, and the marks for a space or a line break where the readings differ.
- (a) Build each one from a drawn part (the toast, the drawn card, the scan frame, the figure), with the words listed in `design.md` M-9, which keep today's words where they exist.
- (b) A designer draws these states first, and Fred looks at them before the build.
- **Suggestion: (a)**, with Fred approving the words in M-9.

**8. Pages whose scan may not be shown (holder link; all of production Brazil today).**
The mockup draws a Brazilian scan, but the Brazilian holder does not allow its scans to be copied here: the site links to the holder's page instead. No thumbnail, zoom or "Whole page" is possible for those pages.
- (a) Show the drawn frame with the tag "Scan · p007 · line 5" and inside it "This page's scan is on the holder's site." and a link "Open page 7 there", which opens a new tab; no thumbnail, Zoom or Whole page.
- (b) Keep today's plain link "Holder page 7".
- **Suggestion: (a)**: the page keeps its shape and the one action is clear.
