## Why

Row 11 (`add-settle-queue`, on `main` since 817b27a) built the Review page (`/review`) so that a person can settle the lines two readings left open. It works and was reviewed, but it does not look like the approved mockup `13-design/round2/review.html` (Variation A, approved "Review: A" on 2026-11-30): it shows the whole page image instead of the cropped and marked line, has no page thumbnail, prints the keys as text at the bottom, uses plain buttons, and opens the Neither editor as a disclosure. Fred merged row 11 as built and ordered a follow-up that brings Review to the approved look before launch (P151, "246b"); the proposal is approved if it builds the mockup exactly, and any departure waits for him (P155, "253a").

This change rebuilds the page's look and the browser behaviour the mockup draws. It does not change what a decision writes (events, ledger, points; invariants 3, 4, 12 and 13 untouched), nor any route's path or method.

The full comparison is `14-panel/prompts/review-fixes/orch-review-mockup.inventory.md`: 51 differences, R1 to R51 (R45 to R51 found by the draft reviews). Where Fred changed words or decided something after the mockup was drawn, his later word wins (P100 "172a" answers 2 and 4; P92 and P96; P149 "242a" and "243a").

## What Changes

- **The frame.** Review gets the mockup's frame at every state: the heading and its one line, three figures at the right (Lines waiting, Settled today, everyone, Your rank in settling), the tab row, and a three-column layout: a left rail, the line in the middle (720 px), the page thumbnail at the right. From 1240 px to 821 px: rail under the line in three columns. 820 px and below: one column, heading kept only for screen readers, figures, rail and thumbnail hidden, as drawn. The Review stylesheet copies the mockup's Settle rules value for value.
- **The left rail.** "Take lines from · 10 pts a line" as a list of links, one per open collection with its waiting count and bar, highest first; "This session" with the median, the count, the points, a bar chart of the last 20 seconds per line and the count of lines from the person's own agents' pages; "Keys" with key chips.
- **The top bar.** Back to the dashboard, the line's reference in the drawn form (`<file> · p007 · l5`, the file carrying its collection), the collection's name, a pill "N settled · N pts" with a rising "+10", and a "⋯" menu (Pause P, Change collection, Keyboard shortcuts ?), which works without scripts.
- **The scan.** A 300 px frame showing the part of the page where the line is estimated to sit, with the tag "Scan · p007 · line 5", "Zoom Z" and "Whole page" tools over it, double-click zoom, a "Whole page" dialog, and the thumbnail at the right. Where the line sits on the page is not stored anywhere (inventory, "What the server knows"), so nothing is marked on the image: see Departure 1.
- **The readings.** Courier Prime, yellow highlight on the differing letters with its underline, key chips 1 and 2, the chosen state with its check mark; the sentence under the readings goes. Lines whose difference is punctuation only, or where one reading is `[illegible]`, get the drawn layouts (Departure 4).
- **Controls.** "Neither N · Can't read it I · Skip S" in one row of quiet buttons; "Line 3 of 5 waiting in this document" with its bar. Neither opens the editor in place: Fred's words of P149, the two insert buttons `[illegible]` and `[?word?]` in Courier Prime, "Cancel" and "Save this line"; Esc closes, Ctrl or Cmd+Enter saves.
- **Answer, toast and Undo.** The chosen reading is marked, the figures move, a dark toast at the bottom says "Settled · +10" with "Undo U" and a five-second bar, and the next line comes in at once while the decision waits five seconds in the browser before it is posted (Fred's answer 2 of P100: nothing is stored until the post). Undo brings the line and the figures back and sends nothing (Departure 5). Without scripts the answer posts at once and the next page shows the toast.
- **States.** The start state shows "Three rules, once per session" with the three drawn pictures and "Start settling"; the empty state shows the drawn card with the shelf and the switch to the collection with most lines waiting; the end state "Session paused" shows the three figures and "Come back tomorrow: N are still waiting." with Resume. States the mockup does not draw use the drawn parts (Departure 7).
- **Small reads, no new writes.** The minute totals job also stores lines settled today (through one new index, a migration holding the index only) and open lines per collection (numeric keys; one source, invariant 2); Review reads the person's rank in settling through `placing()` (row 19), the seconds of each line of the session in time order, a count of lines on the person's agents' pages, the document's lines, the file's page count, the pages still to read (empty state only) and the documents finished in the session (end state only).
- **Query values.** On existing routes: `/review?collection=<id>` marks a collection chosen before "Start settling"; `/review/line` takes `chosen=1` (the toast "Lines now come from <title>."); the POST's redirect carries `done=illegible` and `done=text` beside today's `done=settled`.
- **Assets.** `public/assets/review/v2/review.css` and `review.js` (the `v1` files stay for cached pages); `public/assets/v3/tokens.css` adds the highlight's underline colour, the drawings' ground, paper and ink colours and the dialog scrim (`v2` stays). No new font: Courier Prime is already self-hosted and declared.

Not built, by Fred's later decisions: the family names after a choice (P100 answer 4), A and B swapped at random (P100, row 11 D-5), the slow-down note and "Every tenth line or so is one we already know" (P92, P96: no known lines exist), the Neither editor's "Write the line" and whole-line pre-fill (P149 "242a"). The mockup's "Preview:" switch, "Mockup · sample data" bar and sample figures are mockup apparatus; the header and footer are the shared shell.

## What Fred should know

- **Ease of use (P123, first):** a newcomer sees the three rules with pictures, the part of the page around the line in a small frame instead of a whole page, the keys beside the line, and the next line at once after an answer instead of a five-second wait. Every control still works without scripts and by keyboard. **Efficiency (second):** the five-second hold no longer stops the person, so at about 10 s a line [measured in the replay: `settle-exp/REPORT.md`, assumed 10 s per decision] a sitting settles more lines in the same time; the page adds no request to another origin, no binding and no paid service.
- **Performance:** the line page stays within the site budget (Lighthouse mobile 95 or more, LCP 2.5 s or less, CLS 0.1 or less), measured in the build. The Review script grows from 2,356 bytes [measured] to at most 8,000 bytes [estimated], the stylesheet from 3,923 bytes [measured] to at most 18,000 bytes [estimated], and Courier Prime adds 11,192 bytes for regular and 11,588 for bold [measured: `public/assets/fonts/v1/courier-prime/`], each cached for a year. The script's limit was set by Fred at 2,400 bytes (P149): raising it is Departure 5. With scripts, each answer costs one more read of the next line than today.
- **Closing the tab within five seconds of an answer loses it**, though the toast said "Settled": this follows Fred's rule that nothing is stored before the post (P100 answer 2).
- **Production Brazil shows no scan at all** (`br-an` pages are holder links only, `src/registry/validate.ts`): for those pages the drawn scan cannot appear (Departure 8).
- **Words:** new visitor-facing words for the states the mockup does not draw are listed in `design.md` M-9 for approval, word for word. No light nudge is added.

## Capabilities

### Modified Capabilities

- `settle-queue` (row 11): "Signed-in Review page" (the frame, the rail, the top bar, the states, the document progress), "The page scan and the two readings" (the scan frame, the thumbnail, the dialog, the holder-link frame, the highlight, the punctuation and illegible layouts), "Skip and Undo" (next line at once, the toast, lost and refused posts), "Seconds per line" (the session box and its words).

## Impact

- **Code (in the build):** `src/desk/review.tsx` (markup of every state), `src/desk/settle.ts` (the offer also returns the reading's line count, the kind of difference, the document's lines and the file's page count; the own-agent count, pages unread and finished documents; `sitting()` returns the list of seconds in time order; `openProjects` returns the holder), `src/desk/totals.ts` (`lines_settled_today` and `lines_waiting:<collection>`), one migration with one index, `public/assets/review/v2/review.css` and `review.js` (new), `public/assets/v3/tokens.css` (new), `src/design/shell.tsx` (tokens link `v2` → `v3`), tests `test/settle-queue.test.ts`, `test/review-script.node-test.ts`, `test/design.test.ts`. Callers of `sitting()`, `nextLine()` and `openProjects()`: `src/desk/review.tsx` only; of the totals keys: `readTotals` callers read keys by name and ignore new ones.
- **Not touched:** every route's path and method, `decideLine` and `src/desk/reading.ts`, `src/desk/compare.ts`, every table's columns, `wrangler.jsonc`, `src/agents/agents.txt`, the ledger and the rate table.
- **Database:** one index, `lines(closed_at) WHERE status = 'decided'`; more numeric keys in the totals row each minute (one per collection with open lines).
- **Knowledge layer (in the build):** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live": Review assets `v2`, tokens `v3`), `docs/decisions.md`.

## Departures from the approved mockup

Eight. The proposal is written at each suggestion; nothing in this list is built before Fred answers it. Everything else in the inventory is built exactly as drawn.

**1. The cropped line with the differing word underlined (and the outline on the thumbnail and on "Whole page", the phone view centred on it, the magnifier on a handwritten digit).**
The mockup shows a strip of the page cut around the line, with the word that differs underlined. To cut that strip the site must know where the line is on the image. Nothing stores that: the agents send text only (their instructions forbid positions), the comparison works on the text, and the site has no way to find text on a picture.
- (a) **Show the estimated part of the page, unmarked.** If line 5 of 26 lines of text, the drawn 300 px frame shows the part of the page about 5/26 of the way down (about a third of the page's height), with nothing marked on it; the thumbnail and "Whole page" outline the part shown. No word underline. Built in this change, no new data. On pages whose text does not fill the page evenly (a short note at the top, two columns) the line can fall outside the part shown; the volunteer then uses Zoom or Whole page. The build counts on the staging pages how often the line is inside the part shown.
- (b) **Estimated band.** As (a), with a band drawn across the page at the estimated height. It looks closer to the mockup, but a band a few lines off points at the wrong line.
- (c) **Whole page in the drawn frame, no mark.** The frame, tools, tag and thumbnail are drawn, but the frame shows the whole page, small, and nothing is marked. A volunteer finds the line by its text, as today.
- (d) **Real places later.** A new row after launch asks agents to also send each line's box and each word's box on the image (a new version of the agents' instructions and of what they send; boxes kept only where both readers agree), or uses a text-finding service (a paid service: needs Fred's approval of the cost). Then the exact strip, underline, outline and magnifier are built. Meanwhile volunteers see (a), (b) or (c).
- **Suggestion: (a) now, and (d) only if the staging count shows the line outside the part shown on more than one line in ten.** It gives the drawn look at no cost, marks nothing it does not know, and the readings above the controls carry the line's exact text.

**2. The "Translation flags" and "Disputes" tabs, and "You read Portuguese, Spanish and English · change".**
Neither kind of work exists yet (translation is row 12 or later, disputes are row 18), and the site does not store the languages a person reads.
- (a) Show only the page, with no tab row, until a second tab exists.
- (b) Show the three tabs as drawn; Translation flags and Disputes open a panel that says "Not available yet." with no count; the languages line is left out. Each later row replaces its panel.
- (c) Show only the "Settle" tab with its count, in the drawn tab row.
- **Suggestion: (b)**, the same choice Fred made for Home's later sections ("236.10b"): the page keeps its drawn shape and shows what is coming.

**3. Collections named by country ("United Kingdom", "Brazil · Fundo OVNI, Operação Prato", "the British files").**
A collection in the registry has a title and a holder, not a country.
- (a) Use the collection's title where the mockup puts the country, and its holder in the small line under it, both as written in the registry; the empty state says "<N> lines wait in <title>." and "Switch to <title>".
- (b) Add a country to each collection first (a small change to the registry's project file, its check and its copy in the database; the index repository's files get the field), then show the country as drawn.
- (c) Keep a fixed list in the site's code from collection id to country name. No data change, but every new collection needs a code change.
- **Suggestion: (a)**: no data or code list to keep; (b) can follow if Fred wants countries on Review and elsewhere.

**4. Special layouts for some kinds of line.**
The mockup draws a punctuation line (one line with "Show A / Show B" and two short fragments), an illegible line ("It is not readable" against "I can read it: approved"), a handwritten number (a magnifier on the digit, digit tiles, "Confirm"), and a form whose fields were read in a different order. The site can tell punctuation and `[illegible]` from the two texts alone; it cannot tell a handwritten number from a typed one, the magnifier needs the place on the page (Departure 1), and the comparison rule never opens a "different order" line.
- (a) Build the punctuation and illegible layouts exactly as drawn; every other line keeps the standard layout.
- (b) As (a), and under the illegible layout show the readable side's whole line in small grey text: the drawn layout shows only the word, and the cropped line that gave it its context cannot be cut (Departure 1).
- (c) As (b), and show the digit tiles and "Confirm" for lines whose two parts are digits only, without the magnifier.
- (d) One layout for every line, as today.
- **Suggestion: (b)**: every drawn layout the data supports, and the illegible choice keeps its context.

**5. The next line at once, with Undo afterwards (this needs a bigger page script).**
In the mockup an answer moves straight to the next line and Undo works for five seconds afterwards. Fred's rule is that nothing is stored until the answer is posted (P100 answer 2), so the browser must fetch the next line, hold the answer five seconds, then post it, and put the line back on Undo. With the keyboard dialog, the menu keys, double-click zoom and the editor keys that the mockup also draws, the Review script needs about 8,000 bytes; Fred set its limit at 2,400 bytes (P149). (The stylesheet grows from about 4 KB to about 18 KB whatever the answer: that is the drawn layout.)
- (a) Raise the Review script's limit to 8,000 bytes and build it as drawn. The page stays within the site's speed budget, which the build measures.
- (b) Keep 2,400 bytes: the drawn toast, bar and chosen state, but the person stays on the line for five seconds before the next one loads (as today), and the keyboard dialog, "P", "?", Esc, Ctrl+Enter, double-click zoom, the moving figures and the sliding line are left out.
- **Suggestion: (a)**: a volunteer waits five seconds less on every line, about half the time of a line, for about 6 KB more to download once a year.

**6. Things the mockup draws that have no destination or data yet.**
"Report a problem with this scan" in the "⋯" menu and its "Thanks. The scan is flagged for review." (reports are row 27); the closed hint "A volunteer at the US National Archives typed: …" and its opened state (such hints are a later credited feature, decision 93; no line has one); "Documents this session helped finish" with each document's title as a link (documents have no title and no page before row 16).
- (a) Leave out the menu item, its notice and the hint until their rows add them; list finished documents by their id, in mono, without a link, until row 16 adds titles and pages.
- (b) Show the menu item and the documents' titles greyed with "Not available yet".
- **Suggestion: (a)**: nothing on the page leads nowhere.

**7. States and details the mockup does not draw.**
The site needs states the mockup never shows: the nine refusal notices (for example "Someone settled this line first. Here is the next one."), only your own agents' lines waiting, lines waiting for repair, a scan that went missing, nothing waiting in any collection, lines waiting but none for this person, a person with no place yet in settling, a session with no line yet, a lost answer, and the marks for a space or a line break where the readings differ. The mockup also leaves some details open: what the right column holds on the start, empty and end states (its sample page picture is a demo), how many bars the session chart keeps and what happens to a line slower than its 16-second scale.
- (a) Build each one from a drawn part (the toast, the drawn card, the scan frame, the figure), with the words listed in `design.md` M-9, which keep today's words where they exist; leave the right column empty off a line; keep the last 20 bars and cap a slower line at the top of the scale.
- (b) A designer draws these states first, and Fred looks at them before the build.
- **Suggestion: (a)**, with Fred approving the words in M-9.

**8. Pages whose scan may not be shown (holder link; all of production Brazil today).**
The mockup draws a Brazilian scan, but the Brazilian holder does not allow its scans to be copied here: the site links to the holder's page instead. No thumbnail, zoom or "Whole page" is possible for those pages.
- (a) Show the drawn frame with the tag "Scan · p007 · line 5" and inside it "This page's scan is on the holder's site." and a link "Open page 7 there", which opens a new tab; no thumbnail, Zoom or Whole page.
- (b) Keep today's plain link "Holder page 7".
- **Suggestion: (a)**: the page keeps its shape and the one action is clear.
