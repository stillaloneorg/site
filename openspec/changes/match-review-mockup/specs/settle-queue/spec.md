## MODIFIED Requirements

### Requirement: Signed-in Review page
The site SHALL serve `/review` and its routes only to a signed-in person, server-rendered, private and uncached, with every form POST behind the same-origin guards of row 04. A visitor SHALL see a sign-in card and no reading, and sign-in from any `/review` path SHALL return to `/review`. The page SHALL show start, line, empty, own-work-only, busy and end states, and every control SHALL work without scripts and by keyboard.

Every state SHALL use the approved mockup's frame (`13-design/round2/review.html`, Settle tab): the heading "Review" with the line "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you."; the figures "Lines waiting", "Settled today, everyone" and "Your rank in settling", each read from its one source and shown as "–" when its read fails and, for the rank, as "No place yet" without a place; the tabs "Settle" with its count, "Translation flags" and "Disputes", the last two opening a panel that says "Not available yet."; a left rail with "Take lines from" (one link per open collection with its waiting count and bar, the counts read from the minute totals), "This session" (median, count, points, seconds per line as a bar chart, and the count of lines from the person's own agents' pages when it is above zero) and "Keys"; and, on a line, a top bar with a link back to the dashboard, the reference `<collection>/<file> · pNNN · lN`, the collection's name, the session's settled count and points, and a menu with "Pause", "Change collection" and "Keyboard shortcuts". At 1240 px and below the rail SHALL sit under the line; at 820 px and below the page SHALL be one column with the thumbnail and figures hidden, as drawn. The start state SHALL show the three rules with their drawings under "Three rules, once per session" and "Start settling"; the empty state SHALL show "Nothing waiting here." with the pages still to read and, when another open collection has lines, a link to switch to it; the end state SHALL show "Session paused", the lines settled, points and median of the session, the documents the session finished by id, and "Resume". Words not drawn in the mockup SHALL be those of design M-9.

#### Scenario: A visitor sees neither reading and returns to /review after sign-in
- **GIVEN** an open project with a page whose two readings opened one line
- **WHEN** a visitor without a session requests `/review` and `/review/line?collection=<project>`, then signs in through each card's link
- **THEN** both responses show the sign-in card with no text of either reading and no scan URL, and after each sign-in the person lands on `/review`

#### Scenario: The line state carries the drawn frame without scripts
- **GIVEN** two open projects with 3 and 1 lines waiting in the totals, a settled-today total of 2, a person placed 38th on this month's settling board with two timed decisions in the current session and two open lines on a page their own agent read
- **WHEN** the person requests the next line
- **THEN** the page shows "Lines waiting" 4, "Settled today, everyone" 2 and "Your rank in settling" "38th"; the tabs "Settle", "Translation flags" and "Disputes" link to `#settle`, `#flags` and `#disputes`, and the last two panels say "Not available yet."
- **AND** the rail links each project to `/review/line?collection=<id>` with its count, shows the session's median, count 2, points and two bars, and "2 lines from your agents' pages are not shown to you; they go to someone else."
- **AND** the top bar holds the reference `<collection>/<file> · pNNN · lN`, the collection's title, "2 settled · 20 pts", and a `<details>` menu whose "Pause" links to `/review/done`, whose "Change collection" links to the rail and whose "Keyboard shortcuts" links to a dialog listing the seven keys

#### Scenario: Failed figure reads show a gap and no place shows its words
- **GIVEN** the totals read throws and the person has no place on the settling board
- **WHEN** the person requests `/review`
- **THEN** "Lines waiting" and "Settled today, everyone" show "–", the rail shows no counts or bars, and "Your rank in settling" shows "No place yet"

#### Scenario: Start, empty and end states use the drawn cards
- **GIVEN** one open project with no open line and 13 pages still to read, a second open project with 5 lines waiting, and a person whose session settled the last line of one document
- **WHEN** the person requests `/review`, then the next line of the first project, then the end of the session
- **THEN** the start shows "Three rules, once per session", the three rules each with "1 of 3", "2 of 3", "3 of 3" and a drawing, and "Start settling", and not "Every tenth line or so is one we already know"
- **AND** the empty state shows "Nothing waiting here.", "0 lines waiting · 13 pages to read first", "5 lines wait in <second title>." and "Switch to <second title>"
- **AND** the end state shows "Session paused", the three figures, the finished document's id without a link, "Come back tomorrow:" with the lines waiting, and "Resume"

### Requirement: The page scan and the two readings
For a page whose scan may be shown, the page SHALL show the current scan, served through a session-checked route only to a person with an eligible open line on that page, checked against the page's stored SHA-256 and named by it in the URL, in a 300 px frame placed at the estimated height of the line (its line number in reading A's page text, less one half, over that text's number of lines) with a band at that height, a tag "Scan · pNNN · line N", "Zoom" and "Whole page" tools, a page thumbnail at the right with the band and "Page N of M", and a "Whole page" dialog; the frame, the thumbnail and the dialog SHALL use one scan URL. No horizontal place SHALL be claimed. For a page that links to its holder, the frame SHALL say "This page's scan is on the holder's site." with the link "Open page N there" and SHALL make no request to the holder; no thumbnail SHALL be shown. A page whose text is held, whose scan may not be shown, whose scan is missing or changed, or whose holder link is missing SHALL not be decidable: the line is not offered, or is shown with Skip only. The scan route SHALL answer only with no-store caching, for a page whose scan may be shown now and whose current fingerprint the request names. The two readings of the line SHALL be shown as written, labelled A and B only, A being the first reading, after checking each raw text against its E1 SHA-256; no reader, owner, model, family or effort SHALL be shown. A line whose two differing parts are punctuation only SHALL show reading A's line with a switch to reading B's and the two short fragments as the choices; a line where exactly one differing part contains `[illegible]` SHALL show "It is not readable" for that side and "I can read it:" with the other side's part.

#### Scenario: Only the current shown scan loads and a British page makes no image request
- **GIVEN** a shown page whose stored scan matches its SHA-256, a shown page whose stored scan was replaced, and a holder-linked page whose former scan object is still in `SCANS`, each with one eligible open line
- **WHEN** the person is offered each line, requests each page's scan route, and requests the first page's scan with an older fingerprint
- **THEN** the first page's scan is served, `private, no-store`, from a URL naming its SHA-256, and the older fingerprint gets 404; the second page's line shows Skip only and its scan gets 404; the holder-linked line shows "This page's scan is on the holder's site." and "Open page N there", its HTML names no image of that page and no thumbnail, and the scan route answers 404 for it

#### Scenario: The frame, thumbnail and dialog share one URL at the estimated place
- **GIVEN** a shown page whose reading A has 26 lines, with an open line on line 5, in a file of 14 pages, the page being page 7
- **WHEN** the person is offered the line
- **THEN** the scan block carries `--f:0.173`, the tag reads "Scan · p007 · line 5", the thumbnail caption reads "Page 7 of 14" and "line 5", and every image element of the line state names the same scan URL

#### Scenario: A single reading is hidden and a complete pair has anonymous A and B choices
- **GIVEN** a page with one reading only and a page with two readings and one open line
- **WHEN** the person requests the next line, skips it, and requests the next line again until the empty state
- **THEN** no text of the single reading appears in any response; the pair's line shows both readings' literal span text labelled A and B, and no agent id, owner, model, family or effort appears in the HTML

#### Scenario: Punctuation and illegible lines get their drawn layouts
- **GIVEN** one line whose differing parts are "," and "" and one whose differing parts are "approved" and "[illegible]"
- **WHEN** the person is offered each line
- **THEN** the first shows reading A's whole line with a "Show A / Show B" switch and two fragment choices; the second shows "It is not readable" on the `[illegible]` side and "I can read it: approved" on the other; both still post `a` or `b`

### Requirement: Skip and Undo
Skip SHALL move to the next line without any write, and a skipped line SHALL not be offered again while it is among the last 20 skipped. With scripts, a decision SHALL mark the chosen reading, show the next line at once (the line fetched as Skip would fetch it), show a toast with the drawn words, "Undo" and a five-second bar, and wait five seconds in the browser before it is posted; Undo in that time SHALL bring the line back and send nothing, closing the tab in that time SHALL send nothing, and a refused post SHALL show its refusal in a toast and correct the session's count and points. Skip with scripts SHALL show the next line with the toast "Skipped. The line goes to someone else." and Undo. Without scripts the form SHALL post at once and commit once, and the next page SHALL show the toast without Undo.

#### Scenario: Skip writes nothing, and Undo or closing the tab during the browser wait sends no POST
- **GIVEN** a person on a line with the page script loaded under a fake clock and a fake fetch
- **WHEN** the person skips one line, chooses A on the next and presses Undo within five seconds, chooses B on a third and the page is unloaded within five seconds, and chooses A on a fourth and waits five seconds
- **THEN** the skip writes nothing and the skipped line is not offered next; after each choice the next line is shown before any POST; Undo puts the second line back; no submission happens for the second and third lines; the fourth is submitted once, after five seconds, with `delay` 5

#### Scenario: A refused held post shows its refusal and corrects the counts
- **GIVEN** a person on a line with the script, and the line settled by someone else before the five seconds end
- **WHEN** the held post is sent
- **THEN** the toast shows "Someone settled this line first." and the pill and header show the response's count and points

#### Scenario: Without scripts the form posts immediately and commits once
- **GIVEN** the line page rendered without its script
- **WHEN** the person submits A
- **THEN** one POST commits one E5, the response redirects to the next line, and that page shows the toast "Settled · +10" without Undo

### Requirement: Seconds per line
Each Review decision SHALL store in its event detail its sitting, the server's time of serving the line, the seconds from then to the decision, and whether the browser held the post for Undo. Skips, unposted lines, undone choices, refused posts, retries, decisions without timing and invalid observations SHALL not enter timing. The page SHALL show, under "This session", the median time to decide (seconds less the Undo wait) as "median N s a line", the count and the points over the person's valid decisions of the current sitting, and the last 20 times as bars with the median as a dashed line; with no valid decision it SHALL show a count of 0 and no median.

#### Scenario: The server records seconds since the line was served in E5 detail, including without scripts
- **GIVEN** a line served at a known server time, with the route's clock fixed in the test
- **WHEN** the person posts A twelve seconds later without scripts, and another line is posted by the script after its five-second wait
- **THEN** the first E5 detail holds `seconds` 12 and `delay` 0, and the second holds its seconds and `delay` 5

#### Scenario: Skipped, undone and repeated decisions do not enter session timing
- **GIVEN** a person with one decision without timing from an existing caller, one Review decision in an earlier sitting, and, in the current sitting, two settled lines, one skip, one undone choice and one repeated POST
- **WHEN** the person opens the end state of the current sitting
- **THEN** the session figures show a median over two decisions and a count of two, and the line state shows two bars
