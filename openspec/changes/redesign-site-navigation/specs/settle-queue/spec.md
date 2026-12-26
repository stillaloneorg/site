## REMOVED Requirements

### Requirement: Signed-in Review page
**Reason**: Review's landing (title band figures, tabs, collection rail, speed charts, start screen) moves to Take part. Settling becomes a bare screen (option B of `docs/mockups/nav-settle.html`).
**Migration**: "The settling screen" below, which keeps this requirement's private, uncached pages and the same-origin guard and sign-in on every POST, with their refusal scenarios. Take part's settle door (`home-and-work`) shows the work waiting for the person.

### Requirement: Review signed out
**Reason**: The signed-out landing (counts, rules, practice) moves to Take part. The read-only line stays, in the settling screen.
**Migration**: "The settling screen signed out" below. `home-and-work`'s "Practice on Take part stores nothing".

## MODIFIED Requirements

### Requirement: The page scan and the two readings
For a page whose scan may be shown, the page SHALL show the current scan, served through a checked route, to a signed-in person only with an eligible open line on that page and to a visitor as "The settling screen signed out" states, checked against the stored SHA-256 of the copy it serves and named by it in the URL. The scan appears in two places that use one URL, the page copy where one exists and otherwise the stored scan:
- the page pane, showing the whole page with "Page N of M" and the collection's country and title;
- the loupe, showing a 1.5× band of the page and, on request, a 3× crop.

Where the page has a full-size reading copy, the crop SHALL load it only when the person asks for the zoom; no other request SHALL name it. The scan route SHALL keep today's access checks and cache rules: `private, no-store` for a signed-in person, and `private, max-age=86400` with `Vary: Cookie` for a visitor.

The line's place SHALL be estimated as its line number in reading A's page text, less one half, over that text's number of lines. On every page with a shown scan, the screen SHALL open with an outline drawn at the estimate on the page pane and the loupe's band centred on it. No place SHALL be presented as certain:
- on running text (typed, typeset, printed by a computer, teletype or handwritten) where the two readings put the line at most a tenth of the page apart, the caption SHALL read "Estimated place · line N of M · move with ↑ ↓";
- on any other page the caption SHALL read "Rough estimate · line N of M · move with ↑ ↓".

No horizontal place SHALL be claimed. An answer or an Undo SHALL NOT scroll the page away from the scan.

For a page that links to its holder, the scan place SHALL say "This page's scan is on the holder's site." with the link "Open page N there", and SHALL make no request to the holder before a click. A page whose text is held, whose scan may not be shown, whose scan is missing or changed, or whose holder link is missing SHALL not be decidable: the line is not offered, or is shown with Skip only. The scan route SHALL answer only for a page whose scan may be shown now and whose current fingerprint the request names.

The two readings of the line SHALL be shown as written, labelled A and B only, A being the first reading, after checking each raw text against its E1 SHA-256. They SHALL stay visible beside the scan in every state of the loupe. No reader, owner, model, family or effort SHALL be shown. The differing letters SHALL be highlighted, and the answer SHALL still settle the line's whole span. A line whose two differing parts are punctuation only SHALL show reading A's line with a switch to reading B's, and the two short fragments as the choices. A line where one differing part is exactly `[illegible]` and the other is not empty SHALL show "It is not readable" for that side and "I can read it:" with the other side's part, with the readable side's line under them.

#### Scenario: Only the current shown scan loads and a holder-linked page makes no image request
- **GIVEN** a shown page whose stored page copy matches its SHA-256, a shown page whose stored scan was replaced, and a holder-linked page whose former scan object is still in `SCANS`, each with one eligible open line
- **WHEN** the person is offered each line, requests each page's scan route, and requests the first page's scan with an older fingerprint
- **THEN** the first page's page copy is served, `private, no-store`, from a URL naming its SHA-256, and the older fingerprint gets 404; the second page's line shows Skip only and its scan gets 404; the holder-linked line shows "This page's scan is on the holder's site." and "Open page N there", its HTML names no image of that page, and the scan route answers 404 for it
- **AND** a visitor's request for the first page's scan gets `private, max-age=86400` and `Vary: Cookie`

#### Scenario: The pane and the band share the page copy; the full-size copy waits for the zoom
- **GIVEN** a shown page with a page copy and a full-size reading copy, and the review script loaded
- **WHEN** the person is offered its line, and then presses Z
- **THEN** before Z every image of the screen names the same page-copy URL and no request names the full-size copy; after Z one request names it

#### Scenario: The drawn short page opens outlined
- **GIVEN** a typed page whose two readings have 23 lines and differ on line 5, as in `docs/mockups/nav-settle.html`, in a file of 14 pages, the page being page 7
- **WHEN** the person is offered the line
- **THEN** the page pane shows "Page 7 of 14", an outline at the estimate, the band centred on it, the caption "Estimated place · line 5 of 23 · move with ↑ ↓" and no 3× crop

#### Scenario: Forms and far-apart readings open outlined with a rough estimate
- **GIVEN** the same line on a typed form, and on typed text whose readings of 30 lines put it on lines 9 and 13
- **WHEN** the person is offered each line
- **THEN** each opens with an outline at the estimate and the caption "Rough estimate · line N of M · move with ↑ ↓"
- **AND** readings of 30 lines that put the line on lines 9 and 12, exactly a tenth apart, read "Estimated place"

#### Scenario: A single reading is hidden and a complete pair has anonymous A and B choices
- **GIVEN** a page with one reading only and a page with two readings and one open line
- **WHEN** the person requests the next line, skips it, and requests the next line again until the empty state
- **THEN** no text of the single reading appears in any response; the pair's line shows both readings' span text labelled A and B, with the differing letters highlighted and a space or line break shown as "␣" or "⏎", and no agent id, owner, model, family or effort appears in the HTML

#### Scenario: Punctuation and illegible lines get their drawn layouts
- **GIVEN** one line whose differing parts are "," and "" and one whose differing parts are "approved" and "[illegible]"
- **WHEN** the person is offered each line
- **THEN** the first shows reading A's whole line with a "Show A / Show B" switch and two fragment choices; the second shows "It is not readable" on the `[illegible]` side and "I can read it: approved" on the other, with the other reading's line under them; both still post `a` or `b`

### Requirement: Skip and Undo
Skip SHALL move to the next line without any write, and a skipped line SHALL not be offered again while it is among the last 20 skipped. With scripts, a decision SHALL mark the chosen reading, show the next line at once (the line fetched as Skip would fetch it, naming the seconds of each answer still held), with the figures the server draws as if the held answers counted and nothing stored by that read, show a toast with the drawn words, "Undo" and a five-second bar, and wait five seconds in the browser before it is posted; Undo in that time SHALL bring the line and the figures back and send nothing, closing the tab or leaving by the browser's history in that time SHALL send nothing, leaving by a link of the page SHALL post every held answer first, a refused post SHALL show its refusal in a toast and the figures SHALL be read again, and a post whose response is lost SHALL be sent once more with the same decision id and, if that fails, show "That answer was not recorded." and the figures SHALL be read again. The Review script SHALL stay within the size limit of "Look for the line, then zoom on it". Skip with scripts SHALL show the next line with the toast "Skipped. The line goes to someone else." and Undo, and change no figure. When the next line cannot be fetched, the form SHALL be posted as a normal page after the five seconds. Without scripts the form SHALL post at once and commit once, and the next page SHALL show the toast for that answer without Undo. A held key SHALL answer one line only. A refusal of an older answer SHALL leave the newer answer's Undo and its deadline as they are, with both messages readable.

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
- **GIVEN** a person with 2 lines settled in the sitting
- **WHEN** the person requests the next line with `held=9&held=12`, and then without `held`
- **THEN** the first page's focus bar shows 4 settled and the second page's 2 settled, and no event or ledger row was written

#### Scenario: A refused held post shows its refusal and corrects the counts
- **GIVEN** a person on a line with the script, the line settled by someone else before the five seconds end, and no further line for the person
- **WHEN** the held post is sent
- **THEN** the toast shows "Someone else settled the previous line." and the figures are read again from the server, so the focus bar shows the person's true count

#### Scenario: A lost post is sent once more, then reported
- **GIVEN** a person on a line with the script and a fake fetch that loses the held post's response twice
- **WHEN** the five seconds end
- **THEN** the POST is sent twice with the same decision id, the toast shows "That answer was not recorded.", and the session's count goes back by the answer

#### Scenario: Without scripts the form posts immediately and commits once
- **GIVEN** the line page rendered without its script
- **WHEN** the person submits A, then "Can't read it", then a written text on later lines
- **THEN** each POST commits one E5 and redirects to the next line, whose page shows "Settled · +10", "Recorded as [illegible] · +10" and "Your text was recorded · +10" in turn, without Undo

### Requirement: Seconds per line
Each Review decision SHALL store in its event detail its sitting, the server's time of serving the line, the seconds from then to the decision, and whether the browser held the post for Undo. Skips, "Can't find this line on the page", unposted lines, undone choices, refused posts, retries, decisions without timing and invalid observations SHALL not enter timing. The settling screen SHALL NOT show a median, speed bars or seconds. The session's count and points SHALL be counted over the person's valid decisions of the current sitting.

#### Scenario: The server records seconds since the line was served in E5 detail, including without scripts
- **GIVEN** a line served at a known server time and a second line served at a later known time, with the route's clock fixed in the test
- **WHEN** the person posts A on the first twelve seconds after it was served without scripts, and the script posts B on the second seventeen seconds after it was served, after its five-second wait
- **THEN** the first E5 detail holds `seconds` 12 and `delay` 0, and the second holds `seconds` 17 and `delay` 5

#### Scenario: Skipped, undone and repeated decisions do not enter the session count
- **GIVEN** a person with one decision without timing from an existing caller, one Review decision in an earlier sitting, and, in the current sitting, two settled lines, one skip, one "Can't find", one undone choice and one repeated POST
- **WHEN** the person opens the end state of the current sitting
- **THEN** it shows "2 settled", and no response of the sitting shows a median or a bar of seconds

### Requirement: Headings and link names on the Settle pages
On every state of the settling screen, signed in or out, the headings SHALL run without a skipped level. The h1 SHALL be the question asked of the person ("Which does the page show?" on a line, the arbiter's question on a flag, "No lines are waiting for you." when empty, "N settled · N points" at the end). The help disclosure's "Three rules" and "Keys" SHALL be level-two headings. Each icon-only control (help, theme, the outline's up and down) SHALL carry an accessible name, and the no-script zoom link SHALL carry the accessible name "Zoom on this line" at every width.

#### Scenario: The line page's headings and links pass without scripts
- **GIVEN** a waiting line a visitor may see, on a page whose scan is shown and available
- **WHEN** a visitor requests `/review/line`
- **THEN** the first heading in document order is the h1 "Which does the page show?", and no heading is more than one level below the heading before it
- **AND** the link `#zoom-link` has `aria-label="Zoom on this line"`
- **AND** a Lighthouse mobile run of the page on staging, with `review.js` and with it blocked, passes `heading-order` and `link-name`

## ADDED Requirements

### Requirement: The settling screen
`/review` and every Review route (`/review/line`, `/review/done`, `/review/flags`, `/review/flag`, `/review/disputes…`, `/review/science…`) SHALL render option B ("Magnifier") of `docs/mockups/nav-settle.html` as revised: a bare screen with no site header, menu or footer, under a 48 px focus bar. Every route SHALL be server-rendered, private and uncached, and every form POST of every queue (lines, translation flags, disputes, science decisions) SHALL be behind the same-origin guards of row 04 and refused without a signed-in person, with nothing written. The focus bar holds:
- the site mark, linking `/take-part` with the name "Leave settling: back to Take part";
- the queue label (SETTLE, TRANSLATION FLAG, DISPUTE or SCIENCE DECISION) with the reference `<file> · pNNN · lN`, or the passage or report;
- the session's settled count;
- Pause (P) linking `/review/done` with the collection and sitting;
- the help disclosure with the three rules and the keys, and, for a signed-in person on a line whose scan is shown, "Report a problem with this scan", opening the removal capability's dialog with the scan's safe reference;
- the theme button.

The queue label SHALL open a menu of Lines (`/review`), Translation flags (`/review/flags`), Disputes (`/review/disputes`) and Science decisions (`/review/science`), each with the count Review read for its former tab, "–" when unread.

`GET /review` SHALL serve what `GET /review/line` serves for the same query (`collection`, `document`, `sitting`, `skip`, `held`): the next line, with no start screen. The screen SHALL show no title band figures, no tabs, no collection rail and no speed chart. The keys SHALL be 1, 2, 3, N, I, T, S, U, ↑, ↓, Z, F and P, as the help lists them.

The empty state SHALL show:
- "No lines are waiting for you." with the reason;
- the open collections' count;
- "Three practice lines" (`/take-part#practice`) and "Back to Take part";
- as a coming-soon card, the first project of `src/home/coming.ts` in Roadmap order that is a checking project stamped "In preparation", or no card when none is;
- when another queue has work for the person, a link to it.

The end state SHALL show "N settled · N points" and the mix "N readings chosen · N written · N can't read", all from the sitting's decisions read in one statement, "Documents this session helped finish", "Next line" and "Back to Take part". It SHALL show no skipped count and no contact sheet. Every control SHALL work without scripts and by keyboard.

#### Scenario: The bare screen on a line
- **GIVEN** a signed-in person with an eligible line on a shown scan, 2 lines settled in the sitting, and 3 translation flags waiting in the totals
- **WHEN** the person requests `/review`
- **THEN** the response has no site `header` or `footer`, a focus bar with the mark linking `/take-part`, "SETTLE" with the line's reference, "2 settled", Pause linking `/review/done`, and the help disclosure with "Report a problem with this scan" and the scan's safe reference
- **AND** the queue menu lists Lines, Translation flags with 3, Disputes and Science decisions with their links
- **AND** the page has no "Lines waiting" figure band, no tab list and no rail, and carries `Cache-Control: private, no-store`

#### Scenario: Old deep links keep working
- **WHEN** `/review?document=<id>` and `/review/line?collection=<id>&sitting=<s>` are requested by a signed-in person
- **THEN** each shows the next line of that document or collection in the settling screen, and posts from it go to `/review/line`

#### Scenario: Every queue refuses a post without a person or from another origin
- **GIVEN** one open line, one open translation flag, one dispute waiting for a person and one science item waiting for a person
- **WHEN** a visitor without a session posts an answer to each, and a signed-in person posts an answer to each with a cross-origin `Origin`
- **THEN** every post is refused and nothing is written
- **AND** a visitor's request for `/review/done`, `/review/flags`, `/review/disputes` and `/review/science` shows the sign-in card with no text of any reading, translation or evidence

#### Scenario: The end state counts what was stored
- **GIVEN** a person whose current sitting holds two decisions choosing a reading, one written and one "Can't read it", two skips and a document that got its `finished` event after the sitting started
- **WHEN** the person opens `/review/done`
- **THEN** it shows "4 settled · 40 points", "2 readings chosen · 1 written · 1 can't read" and the finished document, and no skipped count, contact sheet, median or seconds

#### Scenario: Nothing waiting shows the lamp
- **WHEN** `/review` is opened and no line can be offered
- **THEN** a drawing of the lamp reading a sheet stands above "No lines are waiting for you.", loaded from this origin and hidden from assistive technology

### Requirement: The settling screen signed out
Without a signed-in person, `/review` and `/review/line` SHALL show an open line of the open collections (or of the chosen one), read only. It is the first in the open-lines index's order within a walk of at most 100 open lines that has both readings and its comparison, is on a page whose text may be published, and was not among the visitor's last 20 views. It is shown with its scan where it may be shown or the holder's link, both readings labelled A and B only, and, in place of the answers, "Sign in to review this document" and "Next line". It SHALL hold no decision form and no decision id; the consent notice's form of the tracking-and-consent capability is the only form it may carry. `/review/scan` SHALL serve a visitor only the current scan of a page with such a line whose scan may be shown. Signed-out `/review`, `/review/line` and `/review/scan` responses SHALL carry `X-Robots-Tag: noindex, nofollow` in every environment, `/review` included. `/review/done` and the flag, dispute and science routes SHALL show a sign-in card. Nothing a visitor does SHALL be stored.

#### Scenario: A visitor looks at a waiting line read only
- **GIVEN** an open project with one open line on a shown page, one on a holder-linked page and one on a held page
- **WHEN** a visitor without a session requests `/review`, follows "Next line" until the empty state, and requests each shown page's scan
- **THEN** the shown page's line shows both readings labelled A and B, its scan URL and "Sign in to review this document", the holder-linked line shows "This page's scan is on the holder's site." and no image, and the held page's line is never shown
- **AND** no response holds a form other than the consent notice's, a decision id, an agent, owner, model or family, and the `/review`, line and scan responses carry `X-Robots-Tag: noindex, nofollow`, in production as on staging

### Requirement: Look for the line, then zoom on it
The loupe's caption SHALL print "Look for:" with the text the two readings share around the difference: the two whole lines, each taken from its reading's text at the line's place before an insertion's side is reduced to its bare span, are compared by the calculation that highlights the differing letters (common prefix and common suffix), and the caption prints the shared prefix, "_" for everything between, and the shared suffix. When the two lines share no text at either end, the caption SHALL print no "Look for" line. The displayed sides SHALL be unchanged: an empty side still shows "Nothing here" alone.

↑ and ↓ (and their two buttons) SHALL move the outline one estimated line height, page height over reading A's line count, on the page pane and the band. Clicking the page pane SHALL move the outline to the clicked height. The caption SHALL say "at the estimate", or "moved N lines from the estimate" once moved. Z (or "Zoom on this line") SHALL open a 3× crop of the outlined line only, and Escape or Z again SHALL close it. No crop SHALL open before the person asks for it.

Without scripts, the band and the whole page SHALL show. Each estimated line within the band SHALL be offered as a "Zoom on this line" link that opens its 3× crop of the page copy by CSS alone. The script that moves the outline and zooms SHALL be `/assets/review/v7/review.js`, at most 6,144 uncompressed bytes, replacing the limit of design M-7a.

#### Scenario: The outline moves and the zoom follows the chosen line
- **GIVEN** a line 20 of 40 on a typed page, with the script loaded
- **WHEN** the person presses ↓ twice and then Z
- **THEN** the caption reads "moved 2 lines from the estimate", the outline sits two line heights lower, and the 3× crop shows the band at line 22's height, not line 20's
- **AND** the readings A and B are still visible

#### Scenario: Look for prints the shared text
- **GIVEN** lines whose readings are "a Baía de Sol, em" and "a Baía do Sol, em"; "a Baía do Sol, em" and "a Baía Sol, em"; "o disco às 19h40 sobre a baía" and "o disco as 19h40 sobre a baia"; and "Hal" and "Cop"
- **WHEN** each line is offered
- **THEN** the captions read "Look for: a Baía d_ Sol, em", "Look for: a Baía _Sol, em", "Look for: o disco _a" and no "Look for" line
- **AND** on the second line, where B's side of the difference is empty, B still shows "Nothing here" alone

### Requirement: Can't find this line on the page
The screen SHALL offer "Can't find this line on the page" (F), with the line "Sends it back. It never counts against you.", wherever Skip is offered on a line. It SHALL act as Skip:
- nothing is written: no event, no ledger row, no timing;
- the line joins the URL's `skip` list, which keeps the last 20 skipped or sent-back lines, so it is not offered again while it is among them; once 20 later lines have been skipped or sent back, or after Resume, it may be offered again;
- with scripts, it shows the toast "Sent back. It never counts against you." with Undo.

It SHALL change no figure of the person.

#### Scenario: Can't find writes nothing
- **GIVEN** a person on a line, with and without scripts
- **WHEN** the person presses F, or follows "Can't find this line on the page"
- **THEN** nothing is written, the next line is offered, the sent-back line is not offered again while it is among the last 20 in `skip`, and the settled count is unchanged
- **AND** after 20 more lines are skipped or sent back, or after Resume, the line may be offered again
