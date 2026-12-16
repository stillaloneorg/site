## MODIFIED Requirements

### Requirement: Signed-in Review page
The site SHALL serve `/review` and its routes server-rendered, private and uncached, with every form POST behind the same-origin guards of row 04 and refused without a signed-in person. A visitor SHALL see a sign-in card on `/review/done` and on the flag pages, and SHALL see `/review`, `/review/line` and `/review/scan` only as the requirement "Review signed out" states. The page SHALL show start, line, empty, own-work-only, busy and end states, and every control SHALL work without scripts and by keyboard; a control the mockup runs by script only SHALL have the no-script form of design M-1 to M-7.

Every state SHALL use the approved mockup's frame (`13-design/round2/review.html`, Settle tab): the heading "Review" with the line "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you."; the figures "Lines waiting", "Settled today, everyone" and "Your rank in settling", each read from its one source and shown as "–" when its read fails and, for the rank, as "No place yet" without a place; the tabs as links, "Settle" to `/review` with its count and "Translation flags" to `/review/flags` with its count (each "–" when unread), and "Disputes" to a panel that says "Not available yet."; a left rail with "Take lines from" (one link per open collection, ordered by waiting count, with its title, holder, count and bar; for a signed-in person each count and the count of "All open collections" being the lines Review can offer them now, under the offer's own conditions: an open collection, a scan that may be shown or linked, two compared readings, and no reading by their own agents; for a visitor the minute totals, shown as "–" without bars when the totals read fails; a link to a collection SHALL NOT carry the document of a document-only review), "This session" (median, count, points, the last 20 seconds per line as bars in time order, and the count of open lines on pages the person's own agents read when it is above zero, from the same query as the rail's counts) and "Keys"; and, on a line, a top bar with a link back to the dashboard, the reference `<file> · pNNN · lN` where the file carries its collection, the collection's title, the session's settled count and points, and a popover menu with "Pause", "Change collection" and "Keyboard shortcuts", the last opening a popover listing the keys. From 1240 px down to 821 px the rail SHALL sit under the line; at 820 px and below the page SHALL be one column with the figures, rail and thumbnail hidden, as drawn. The start state SHALL show the three rules with their drawings under "Three rules, once per session" and "Start settling"; the empty state SHALL show "Nothing waiting here." with the pages still to read and, when another open collection has lines, a link to switch to it, only when no line waits in the chosen scope, and "Nothing is waiting here for you now." when lines wait but none is for this person; the end state SHALL show "Session paused", the lines settled, points and median of the session, the documents finished since the session started that hold a line the person decided in it, by id, and "Resume". Words not drawn in the mockup SHALL be those of design M-9 as the owner approved them (P159, answer 7a).

#### Scenario: A visitor gets the sign-in card on the end and flag pages and cannot post
- **GIVEN** an open project with a page whose two readings opened one line, and one open translation flag
- **WHEN** a visitor without a session requests `/review/done`, `/review/flags` and `/review/flag?lang=pt`, and posts an answer for the line
- **THEN** the three responses show the sign-in card with no text of any reading or translation, and the POST is refused with nothing written

#### Scenario: The line state carries the drawn frame without scripts
- **GIVEN** two open projects with 4 and 1 lines waiting in the totals, a settled-today total of 2, a person placed 38th on this month's settling board with two timed decisions in the current sitting, and two open lines on a page their own agent read
- **WHEN** the person requests `/review/line?collection=<first>&sitting=<s>`
- **THEN** the page shows "Lines waiting" 5, "Settled today, everyone" 2 and "Your rank in settling" "38th"; the tabs "Settle", "Translation flags" and "Disputes" link to `/review`, `/review/flags` and `#disputes`, the first two with their counts, and the Disputes panel says "Not available yet."
- **AND** the rail lists the first project before the second, links each to `/review/line?collection=<id>&sitting=<s>&chosen=1` with its count, and shows the session's median, count 2, "20 pts", two bars in the order the lines were decided, and "2 lines from your agents' pages are not shown to you; they go to someone else."
- **AND** the top bar holds the reference `<file> · pNNN · lN`, the collection's title, "2 settled · 20 pts", and a popover menu whose "Pause" links to `/review/done` with the collection and sitting, whose "Change collection" links to the rail and whose "Keyboard shortcuts" opens a popover listing the seven rows of design M-3

#### Scenario: The rail leaves out the lines a person's own agents read
- **GIVEN** two open projects with 6 and 1 lines waiting in the totals and a paused one with 1, 2 of the first project's lines being on a page the person's own agent read and 1 on a page whose scan may not be shown
- **WHEN** the person requests `/review` and a line of each project, and a visitor requests a line of the first
- **THEN** the person's rail shows 4 for all open collections, 3 for the first project and 1 for the second, whichever is chosen, and the visitor's shows 8, 6 and 1
- **AND** each of the person's counts equals the number of lines Review offers them when they skip through that choice

#### Scenario: Failed figure reads show a gap and no place shows its words
- **GIVEN** the totals read throws and the person has no place on the settling board
- **WHEN** the person requests `/review`
- **THEN** "Lines waiting", "Settled today, everyone" and the Settle count show "–", the rail's rows still show the person's own counts, and "Your rank in settling" shows "No place yet"
- **AND** a visitor's rail shows "–" and no bars

#### Scenario: Start, empty and end states use the drawn cards
- **GIVEN** one open project with no open line and 13 pages still to read, a second open project with 5 lines waiting, and a person whose sitting decided a line of a document that got its `finished` event after the sitting started
- **WHEN** the person requests `/review`, then the next line of the first project, then the end of the sitting
- **THEN** the start shows "Three rules, once per session", the three rules each with "1 of 3", "2 of 3", "3 of 3" and a drawing, and "Start settling", and not "Every tenth line or so is one we already know"
- **AND** the empty state shows "Nothing waiting here.", "0 lines waiting · 13 pages to read first", "5 lines wait in <second title>." and "Switch to <second title>"
- **AND** the end state shows "Session paused", the three figures, the finished document's id without a link, "Come back tomorrow:" with the lines waiting, and "Resume"

#### Scenario: Lines waiting for others give the short empty card
- **GIVEN** an open project whose only open line the person skipped in this sitting
- **WHEN** the person requests the next line of that project
- **THEN** the page shows "Nothing is waiting here for you now." and no shelf drawing or page count

#### Scenario: The document progress counts the document's lines in page order
- **GIVEN** a document of two pages with three open or decided lines, the offered line being the second of them in page order, and one returned line
- **WHEN** the person is offered that line
- **THEN** the page shows "Line 2 of 3 waiting in this document" with three bar segments, the second marked

### Requirement: The page scan and the two readings
For a page whose scan may be shown, the page SHALL show the current scan, served through a checked route, to a signed-in person only with an eligible open line on that page and to a visitor as the requirement "Review signed out" states, checked against the page's stored SHA-256 and named by it in the URL, in a frame that opens on the page's whole width, with a tag "Scan · pNNN · line N", "Zoom" and "Whole page" tools, a page thumbnail at the right with "Page N of M" and "line N", and a "Whole page" dialog. The line's place SHALL be estimated as its line number in reading A's page text, less one half, over that text's number of lines, and SHALL be trusted only on a page whose kind is running text (typed, typeset, printed by a computer, teletype or handwritten), with 30 lines or more in reading A, where the two readings put the line at most a tenth of the page apart. Where it is trusted, the frame SHALL open on the strip around it and a band SHALL mark it on the frame, the thumbnail and the dialog, within margins of 7% of the page's height. Where it is not, the frame SHALL open on the whole page, the tag SHALL add "place uncertain" and nothing SHALL be marked. Zooming by double-click SHALL centre the point clicked, and by button or key the estimated place; leaving the zoom SHALL return the frame to the view it opened on. With scripts a line page SHALL open scrolled to the frame, once. An answer or an Undo SHALL NOT scroll the page away from the scan; the frame, the thumbnail and the dialog SHALL use one scan URL. No horizontal place SHALL be claimed. For a page that links to its holder, the frame SHALL say "This page's scan is on the holder's site." with the link "Open page N there" and SHALL make no request to the holder before a click; no thumbnail SHALL be shown. A page whose text is held, whose scan may not be shown, whose scan is missing or changed, or whose holder link is missing SHALL not be decidable: the line is not offered, or is shown with Skip only. The scan route SHALL answer only with no-store caching, for a page whose scan may be shown now and whose current fingerprint the request names. The two readings of the line SHALL be shown as written, labelled A and B only, A being the first reading, after checking each raw text against its E1 SHA-256; no reader, owner, model, family or effort SHALL be shown. The differing letters SHALL be highlighted; the answer SHALL still settle the line's whole span. A line whose two differing parts are punctuation only SHALL show reading A's line with a switch to reading B's and the two short fragments as the choices; a line where one differing part is exactly `[illegible]` and the other is not empty SHALL show "It is not readable" for that side and "I can read it:" with the other side's part, and the readable side's line under them.

#### Scenario: Only the current shown scan loads and a holder-linked page makes no image request
- **GIVEN** a shown page whose stored scan matches its SHA-256, a shown page whose stored scan was replaced, and a holder-linked page whose former scan object is still in `SCANS`, each with one eligible open line
- **WHEN** the person is offered each line, requests each page's scan route, and requests the first page's scan with an older fingerprint
- **THEN** the first page's scan is served, `private, no-store`, from a URL naming its SHA-256, and the older fingerprint gets 404; the second page's line shows Skip only and its scan gets 404; the holder-linked line shows "This page's scan is on the holder's site." and "Open page N there", its HTML names no image of that page and no thumbnail, and the scan route answers 404 for it

#### Scenario: The frame, thumbnail and dialog share one URL at the estimated place
- **GIVEN** a shown page whose reading A has 26 lines, with an open line on line 5, in a file of 14 pages, the page being page 7
- **WHEN** the person is offered the line
- **THEN** the scan block carries `--f:0.173`, the tag reads "Scan · p007 · line 5 · place uncertain", the thumbnail caption reads "Page 7 of 14" and "line 5", no element marks a line on the image, and every image element of the line state names the same scan URL

#### Scenario: The frame opens on the line's strip only where its place can be trusted
- **GIVEN** a page whose two readings have 40 lines and differ on line 20, a page of 29 lines, and a page whose reading B has ten more lines above the same words
- **WHEN** the person is offered the line of the first page as typed text, as a typed form and without a kind, and the lines of the other two as typed text
- **THEN** the first opens on the strip with a band on the frame, the thumbnail and the dialog as typed text only
- **AND** every other case opens on the whole page with "place uncertain" and no band
- **AND** readings of 30 lines that put the line on lines 9 and 12, exactly a tenth apart, open on the strip, and on lines 9 and 13 on the whole page

#### Scenario: A single reading is hidden and a complete pair has anonymous A and B choices
- **GIVEN** a page with one reading only and a page with two readings and one open line
- **WHEN** the person requests the next line, skips it, and requests the next line again until the empty state
- **THEN** no text of the single reading appears in any response; the pair's line shows both readings' span text labelled A and B, with the differing letters highlighted and a space or line break shown as "␣" or "⏎", and no agent id, owner, model, family or effort appears in the HTML

#### Scenario: Punctuation and illegible lines get their drawn layouts
- **GIVEN** one line whose differing parts are "," and "" and one whose differing parts are "approved" and "[illegible]"
- **WHEN** the person is offered each line
- **THEN** the first shows reading A's whole line with a "Show A / Show B" switch and two fragment choices; the second shows "It is not readable" on the `[illegible]` side and "I can read it: approved" on the other, with the other reading's line under them; both still post `a` or `b`
