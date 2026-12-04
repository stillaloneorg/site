## MODIFIED Requirements

### Requirement: Signed-in Review page
The site SHALL serve `/review` and its routes server-rendered, private and uncached, with every form POST behind the same-origin guards of row 04 and refused without a signed-in person. A visitor SHALL see a sign-in card on `/review/done` and on the flag pages, and SHALL see `/review`, `/review/line` and `/review/scan` only as the requirement "Review signed out" states. The page SHALL show start, line, empty, own-work-only, busy and end states, and every control SHALL work without scripts and by keyboard; a control the mockup runs by script only SHALL have the no-script form of design M-1 to M-7.

Every state SHALL use the approved mockup's frame (`13-design/round2/review.html`, Settle tab): the heading "Review" with the line "Where a person decides what two readings could not agree on. Lines from your own agents' pages are never offered to you."; the figures "Lines waiting", "Settled today, everyone" and "Your rank in settling", each read from its one source and shown as "–" when its read fails and, for the rank, as "No place yet" without a place; the tabs as links, "Settle" to `/review` with its count and "Translation flags" to `/review/flags` with its count (each "–" when unread), and "Disputes" to a panel that says "Not available yet."; a left rail with "Take lines from" (one link per open collection, ordered by waiting count, with its title, holder, count and bar, the counts read from the minute totals and shown as "–" without bars when that read fails), "This session" (median, count, points, the last 20 seconds per line as bars in time order, and the count of open lines on pages the person's own agents read when it is above zero) and "Keys"; and, on a line, a top bar with a link back to the dashboard, the reference `<file> · pNNN · lN` where the file carries its collection, the collection's title, the session's settled count and points, and a popover menu with "Pause", "Change collection" and "Keyboard shortcuts", the last opening a popover listing the keys. From 1240 px down to 821 px the rail SHALL sit under the line; at 820 px and below the page SHALL be one column with the figures, rail and thumbnail hidden, as drawn. The start state SHALL show the three rules with their drawings under "Three rules, once per session" and "Start settling"; the empty state SHALL show "Nothing waiting here." with the pages still to read and, when another open collection has lines, a link to switch to it, only when no line waits in the chosen scope, and "Nothing is waiting here for you now." when lines wait but none is for this person; the end state SHALL show "Session paused", the lines settled, points and median of the session, the documents finished since the session started that hold a line the person decided in it, by id, and "Resume". Words not drawn in the mockup SHALL be those of design M-9 as the owner approved them (P159, answer 7a).

#### Scenario: A visitor gets the sign-in card on the end and flag pages and cannot post
- **GIVEN** an open project with a page whose two readings opened one line, and one open translation flag
- **WHEN** a visitor without a session requests `/review/done`, `/review/flags` and `/review/flag?lang=pt`, and posts an answer for the line
- **THEN** the three responses show the sign-in card with no text of any reading or translation, and the POST is refused with nothing written

#### Scenario: The line state carries the drawn frame without scripts
- **GIVEN** two open projects with 3 and 1 lines waiting in the totals, a settled-today total of 2, a person placed 38th on this month's settling board with two timed decisions in the current sitting, and two open lines on a page their own agent read
- **WHEN** the person requests `/review/line?collection=<first>&sitting=<s>`
- **THEN** the page shows "Lines waiting" 4, "Settled today, everyone" 2 and "Your rank in settling" "38th"; the tabs "Settle", "Translation flags" and "Disputes" link to `/review`, `/review/flags` and `#disputes`, the first two with their counts, and the Disputes panel says "Not available yet."
- **AND** the rail lists the first project before the second, links each to `/review/line?collection=<id>&sitting=<s>&chosen=1` with its count, and shows the session's median, count 2, "20 pts", two bars in the order the lines were decided, and "2 lines from your agents' pages are not shown to you; they go to someone else."
- **AND** the top bar holds the reference `<file> · pNNN · lN`, the collection's title, "2 settled · 20 pts", and a popover menu whose "Pause" links to `/review/done` with the collection and sitting, whose "Change collection" links to the rail and whose "Keyboard shortcuts" opens a popover listing the seven rows of design M-3

#### Scenario: Failed figure reads show a gap and no place shows its words
- **GIVEN** the totals read throws and the person has no place on the settling board
- **WHEN** the person requests `/review`
- **THEN** "Lines waiting", "Settled today, everyone" and the Settle count show "–", the rail's rows show "–" and no bars, and "Your rank in settling" shows "No place yet"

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
For a page whose scan may be shown, the page SHALL show the current scan, served through a checked route, to a signed-in person only with an eligible open line on that page and to a visitor as the requirement "Review signed out" states, checked against the page's stored SHA-256 and named by it in the URL, in a 300 px frame showing the strip of the page at the estimated height of the line (its line number in reading A's page text, less one half, over that text's number of lines), with nothing marked on the image, a tag "Scan · pNNN · line N", "Zoom" and "Whole page" tools, a page thumbnail at the right outlining the strip shown with "Page N of M" and "line N", and a "Whole page" dialog with the same outline; the frame, the thumbnail and the dialog SHALL use one scan URL. No horizontal place SHALL be claimed. For a page that links to its holder, the frame SHALL say "This page's scan is on the holder's site." with the link "Open page N there" and SHALL make no request to the holder before a click; no thumbnail SHALL be shown. A page whose text is held, whose scan may not be shown, whose scan is missing or changed, or whose holder link is missing SHALL not be decidable: the line is not offered, or is shown with Skip only. The scan route SHALL answer only with no-store caching, for a page whose scan may be shown now and whose current fingerprint the request names. The two readings of the line SHALL be shown as written, labelled A and B only, A being the first reading, after checking each raw text against its E1 SHA-256; no reader, owner, model, family or effort SHALL be shown. The differing letters SHALL be highlighted; the answer SHALL still settle the line's whole span. A line whose two differing parts are punctuation only SHALL show reading A's line with a switch to reading B's and the two short fragments as the choices; a line where one differing part is exactly `[illegible]` and the other is not empty SHALL show "It is not readable" for that side and "I can read it:" with the other side's part, and the readable side's line under them.

#### Scenario: Only the current shown scan loads and a holder-linked page makes no image request
- **GIVEN** a shown page whose stored scan matches its SHA-256, a shown page whose stored scan was replaced, and a holder-linked page whose former scan object is still in `SCANS`, each with one eligible open line
- **WHEN** the person is offered each line, requests each page's scan route, and requests the first page's scan with an older fingerprint
- **THEN** the first page's scan is served, `private, no-store`, from a URL naming its SHA-256, and the older fingerprint gets 404; the second page's line shows Skip only and its scan gets 404; the holder-linked line shows "This page's scan is on the holder's site." and "Open page N there", its HTML names no image of that page and no thumbnail, and the scan route answers 404 for it

#### Scenario: The frame, thumbnail and dialog share one URL at the estimated place
- **GIVEN** a shown page whose reading A has 26 lines, with an open line on line 5, in a file of 14 pages, the page being page 7
- **WHEN** the person is offered the line
- **THEN** the scan block carries `--f:0.173`, the tag reads "Scan · p007 · line 5", the thumbnail caption reads "Page 7 of 14" and "line 5", no element marks a line on the image, and every image element of the line state names the same scan URL

#### Scenario: A single reading is hidden and a complete pair has anonymous A and B choices
- **GIVEN** a page with one reading only and a page with two readings and one open line
- **WHEN** the person requests the next line, skips it, and requests the next line again until the empty state
- **THEN** no text of the single reading appears in any response; the pair's line shows both readings' span text labelled A and B, with the differing letters highlighted and a space or line break shown as "␣" or "⏎", and no agent id, owner, model, family or effort appears in the HTML

#### Scenario: Punctuation and illegible lines get their drawn layouts
- **GIVEN** one line whose differing parts are "," and "" and one whose differing parts are "approved" and "[illegible]"
- **WHEN** the person is offered each line
- **THEN** the first shows reading A's whole line with a "Show A / Show B" switch and two fragment choices; the second shows "It is not readable" on the `[illegible]` side and "I can read it: approved" on the other, with the other reading's line under them; both still post `a` or `b`

### Requirement: Skip and Undo
Skip SHALL move to the next line without any write, and a skipped line SHALL not be offered again while it is among the last 20 skipped. With scripts, a decision SHALL mark the chosen reading, show the next line at once (the line fetched as Skip would fetch it, naming the seconds of each answer still held), with the figures the server draws as if the held answers counted and nothing stored by that read, show a toast with the drawn words, "Undo" and a five-second bar, and wait five seconds in the browser before it is posted; Undo in that time SHALL bring the line and the figures back and send nothing, closing the tab or leaving by the browser's history in that time SHALL send nothing, leaving by a link of the page SHALL post every held answer first, a refused post SHALL show its refusal in a toast and the figures SHALL be read again, and a post whose response is lost SHALL be sent once more with the same decision id and, if that fails, show "That answer was not recorded." and the figures SHALL be read again. The Review script SHALL stay within the size limit of design M-7a. Skip with scripts SHALL show the next line with the toast "Skipped. The line goes to someone else." and Undo, and change no figure. When the next line cannot be fetched, the form SHALL be posted as a normal page after the five seconds. Without scripts the form SHALL post at once and commit once, and the next page SHALL show the toast for that answer without Undo.

#### Scenario: Skip writes nothing
- **GIVEN** a person on a line without scripts
- **WHEN** the person skips it
- **THEN** nothing is written and the skipped line is not offered next

#### Scenario: Undo or closing the tab during the browser wait sends no POST
- **GIVEN** a person on a line with the page script loaded under a fake clock and a fake fetch
- **WHEN** the person chooses A and presses Undo within five seconds, chooses B on the restored line and the page is unloaded within five seconds, and chooses A on another line and waits five seconds
- **THEN** after each choice the next line is shown before any POST; Undo puts the line and the figures back; no POST is sent for the first two choices; the third is posted once, after five seconds, with `delay` 5

#### Scenario: Skip with scripts can be undone
- **GIVEN** a person on a line with the page script loaded
- **WHEN** the person presses S and then U within five seconds
- **THEN** the toast "Skipped. The line goes to someone else." shows with Undo, no figure changes, nothing is posted, and Undo puts the line back

#### Scenario: The next line is drawn with the held answers counted and stores nothing
- **GIVEN** a person with 2 lines settled in the sitting, 20 points, 4 lines waiting and 100 points this month
- **WHEN** the person requests the next line with `held=9&held=12`, and then without `held`
- **THEN** the first page shows 4 settled, 40 pts, 4 lines waiting (the totals row as read), 120 points in the header and two more bars of 9 and 12 seconds, the second page shows 2 settled, 20 pts, 4 lines waiting and 100 points, and no event or ledger row was written

#### Scenario: A refused held post shows its refusal and corrects the counts
- **GIVEN** a person on a line with the script, the line settled by someone else before the five seconds end, and no further line for the person
- **WHEN** the held post is sent
- **THEN** the toast shows "Someone settled this line first." and the figures are read again from the server, so the pill and header show the person's true count and points

#### Scenario: A lost post is sent once more, then reported
- **GIVEN** a person on a line with the script and a fake fetch that loses the held post's response twice
- **WHEN** the five seconds end
- **THEN** the POST is sent twice with the same decision id, the toast shows "That answer was not recorded.", and the session's count and points go back by the answer

#### Scenario: Without scripts the form posts immediately and commits once
- **GIVEN** the line page rendered without its script
- **WHEN** the person submits A, then "Can't read it", then a written text on later lines
- **THEN** each POST commits one E5 and redirects to the next line, whose page shows "Settled · +10", "Recorded as [illegible] · +10" and "Your text was recorded · +10" in turn, without Undo

### Requirement: Seconds per line
Each Review decision SHALL store in its event detail its sitting, the server's time of serving the line, the seconds from then to the decision, and whether the browser held the post for Undo. Skips, unposted lines, undone choices, refused posts, retries, decisions without timing and invalid observations SHALL not enter timing. The page SHALL show, under "This session", the median time to decide (seconds less the Undo wait) as "median N s a line", the count and the points over the person's valid decisions of the current sitting, and the last 20 times in the order they were decided as bars on a 16-second scale with the median as a dashed line; with no valid decision it SHALL show a count of 0, no median and no bars.

#### Scenario: The server records seconds since the line was served in E5 detail, including without scripts
- **GIVEN** a line served at a known server time and a second line served at a later known time, with the route's clock fixed in the test
- **WHEN** the person posts A on the first twelve seconds after it was served without scripts, and the script posts B on the second seventeen seconds after it was served, after its five-second wait
- **THEN** the first E5 detail holds `seconds` 12 and `delay` 0, and the second holds `seconds` 17 and `delay` 5

#### Scenario: Skipped, undone and repeated decisions do not enter session timing
- **GIVEN** a person with one decision without timing from an existing caller, one Review decision in an earlier sitting, and, in the current sitting, two settled lines, one skip, one undone choice and one repeated POST
- **WHEN** the person opens the end state of the current sitting
- **THEN** the session figures show a median over two decisions and a count of two, and the line state shows two bars

#### Scenario: A sitting with no timed line shows no median
- **GIVEN** a person who has decided nothing in the current sitting
- **WHEN** the person requests a line and then the end of the sitting
- **THEN** "This session" shows "0" and "lines settled · 0 pts" with no median and no bars, and the end card's "Median per line" shows "–"

## ADDED Requirements

### Requirement: Review signed out
The public top menu SHALL carry "Review". Without a signed-in person, `/review` SHALL show the Review frame with "Lines waiting" and "Settled today, everyone" and no rank, the tabs, each open collection's waiting count as a link to a waiting line of that collection, the three rules, three made-up practice lines each with its answer behind a disclosure, "Sign in to settle lines" and "Look at a waiting line". `/review/line` SHALL show an open line of the open collections (or of the chosen one), the first in the open-lines index's order within a walk of at most 100 open lines, that has both readings and its comparison, is on a page whose text may be published, and was not among the visitor's last 20 views, with its scan where it may be shown or the holder's link, both readings labelled A and B only, and in place of the answers "Sign in to settle this line" and "Next line"; a reading or the key 1 or 2 SHALL open the notice "Sign in to settle this line." with "Sign in"; it SHALL hold no form and no decision id. `/review/scan` SHALL serve a visitor only the current scan of a page with such a line whose scan may be shown. Signed-out line and scan responses SHALL carry `X-Robots-Tag: noindex, nofollow`. Nothing a visitor does SHALL be stored.

#### Scenario: A visitor sees counts, rules and practice, and no reading, on the start page
- **GIVEN** two open projects with 3 and 1 lines waiting in the totals
- **WHEN** a visitor without a session requests `/review`
- **THEN** the page shows "Review" in the top menu, "Lines waiting" 4 without a rank, a link per project with its count, the three rules, three practice lines with "The answer", "Sign in to settle lines" and "Look at a waiting line", and no text of any real reading

#### Scenario: A visitor looks at a waiting line read only
- **GIVEN** an open project with one open line on a shown page, one on a holder-linked page and one on a held page
- **WHEN** a visitor without a session requests `/review/line`, follows "Next line" until the empty state, and requests each shown page's scan
- **THEN** the shown page's line shows both readings labelled A and B, its scan URL and "Sign in to settle this line", the holder-linked line shows "This page's scan is on the holder's site." and no image, the held page's line is never shown, no response holds a form, a decision id, an agent, owner, model or family, the scan is served for the shown page only, and the line and scan responses carry `X-Robots-Tag: noindex, nofollow`
