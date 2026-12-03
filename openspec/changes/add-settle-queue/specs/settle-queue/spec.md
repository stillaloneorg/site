## ADDED Requirements

### Requirement: Signed-in Review page
The site SHALL serve `/review` and its routes only to a signed-in person, server-rendered, private and uncached, with every form POST behind the same-origin guards of row 04. A visitor SHALL see a sign-in card and no reading, and sign-in from any `/review` path SHALL return to `/review`. The page SHALL show start, line, empty, own-work-only, busy and end states, and every control SHALL work without scripts.

#### Scenario: A visitor sees neither reading and returns to /review after sign-in
- **GIVEN** an open project with a page whose two readings opened one line
- **WHEN** a visitor without a session requests `/review` and `/review/line?collection=<project>`, then signs in through each card's link
- **THEN** both responses show the sign-in card with no text of either reading and no scan URL, and after each sign-in the person lands on `/review`

### Requirement: Nearest finished document first
The next line offered SHALL be an eligible open line of the open projects, or of the one project the person chose, in the current document with the fewest open lines counted over all its open lines; ties SHALL go to the document whose oldest eligible line opened first, then by document id; within a document lines SHALL follow page order and then their position in reading A. Lines listed in the request's skip list SHALL not be offered. A document SHALL be the page's current `units.document`.

#### Scenario: An eligible person gets the document with the fewest open lines
- **GIVEN** two current documents of one open project, one with three open lines and one with one open line, all eligible for the person
- **WHEN** the person requests the next line
- **THEN** the line of the document with one open line is offered

#### Scenario: A tie uses the oldest line and a recut uses the current document
- **GIVEN** two documents with two open lines each, the second holding the older line on its second page, and then a recut through the cutting send that moves one page with one open line from the first document into the second
- **WHEN** the person requests the next line before and after the recut
- **THEN** before the recut the offered line is the first open line, in page order, of the second document; after it the offered line is the remaining open line of the document that now has one open line, named by its current document id

### Requirement: Nobody settles their own agents' work
A line SHALL be offered, its page scan served and its decision accepted only when no reading of its page came from an agent the person owns, whatever the agent's state, including removed and re-paired agents. A refused POST SHALL write nothing.

#### Scenario: Neither owner can fetch or decide the line, including by direct POST
- **GIVEN** a page read by an agent of owner X and a removed agent of owner Y, with one open line, and a third person Z
- **WHEN** X and Y each request the next line, request the page's scan and POST a decision for the line, and Z requests the next line
- **THEN** X and Y get the own-work-only state, a 404 for the scan and the refusal `own_work` with no event, ledger row or line change, and Z is offered the line

### Requirement: The page scan and the two readings
For a page whose scan may be shown, the page SHALL show the whole current scan, served through a session-checked route only to a person with an eligible open line on that page, checked against the page's stored SHA-256 and named by it in the URL. For a page that links to its holder, the page SHALL show the holder's link and page number and SHALL make no request to the holder. A page whose text is held, whose scan may not be shown, whose scan is missing or changed, or whose holder link is missing SHALL not be decidable: the line is not offered, or is shown with Skip only. The scan route SHALL answer only with no-store caching, for a page whose scan may be shown now and whose current fingerprint the request names. The two readings of the line SHALL be shown as written, labelled A and B only, after checking each raw text against its E1 SHA-256; no reader, owner, model, family or effort SHALL be shown.

#### Scenario: Only the current shown scan loads and a British page makes no image request
- **GIVEN** a shown page whose stored scan matches its SHA-256, a shown page whose stored scan was replaced, and a holder-linked page whose former scan object is still in `SCANS`, each with one eligible open line
- **WHEN** the person is offered each line, requests each page's scan route, and requests the first page's scan with an older fingerprint
- **THEN** the first page's scan is served, `private, no-store`, from a URL naming its SHA-256, and the older fingerprint gets 404; the second page's line shows Skip only and its scan gets 404; the holder-linked line shows the holder's link and page number, its HTML names no image of that page, and the scan route answers 404 for it

#### Scenario: A single reading is hidden and a complete pair has anonymous A and B choices
- **GIVEN** a page with one reading only and a page with two readings and one open line
- **WHEN** the person requests the next line, skips it, and requests the next line again until the empty state
- **THEN** no text of the single reading appears in any response; the pair's line shows both readings' literal span text labelled A and B, and no agent id, owner, model, family or effort appears in the HTML

### Requirement: One guarded decision
A Review decision SHALL be written in one batch with the decision event, the settler's ledger row, the line's closing and, on the last open line, the page's settlement, only when the person is eligible, the line is open, its page's scan fingerprint is the one shown, its page is readable with text that may be published, and its project is open. A refused decision SHALL write nothing and SHALL name its reason (`bad_answer`, `unknown_line`, `already_settled`, `own_work`, `changed`, `unavailable`, `project_paused`, `decision_reused`, `no_text`). The answers SHALL be A, B, a typed text, or Can't read recorded as the text `[illegible]`, and no other; a typed text or `[illegible]` SHALL close the line as decided and be spliced into the agreed text in place of reading A's span. A repeated decision id SHALL return its first receipt only for the same person, line, control and text.

#### Scenario: Two eligible people post for the same line. The second gets ‘already settled’ and the next line without writing anything
- **GIVEN** two eligible people shown the same open line, and a second open line
- **WHEN** both POST a decision for the first line, one after the other
- **THEN** the first gets the settled notice and the second the busy notice with the second line; one E5 and one `settling` ledger row exist for the first line

#### Scenario: A second eligible person can settle a different open line through Review
- **GIVEN** a page with two open lines and two eligible people
- **WHEN** each settles one line through `/review/line`
- **THEN** both decisions are written, each person has one `settling` row of 10 points, and the page settles once

#### Scenario: A POST after the pair or rights change writes nothing
- **GIVEN** a line shown to an eligible person, then, in turn, its page's scan fingerprint replaced, its page's text set to `held`, its page's scan use set to `none`, and its project paused
- **WHEN** the person POSTs the shown decision in each case
- **THEN** each POST is refused `changed`, `unavailable`, `unavailable` and `project_paused`, the reason carried in the redirect, and no event, ledger row or line changes

#### Scenario: A corrected text reaches the original and a bare Neither keeps its replacement open
- **GIVEN** a page with two open lines, and another page with one open line
- **WHEN** the person posts a bare `neither` to Review for the first line, then a typed text for it and Can't read for the second, and an existing caller decides the other page's line with a bare `neither`
- **THEN** the Review `neither` is refused `bad_answer` and writes nothing; both lines of the first page close as decided with E5 answers `text` holding the typed text and `[illegible]`, and the page's agreed text holds both in place of reading A's spans with its line breaks kept; the other page's line is returned and its replacement is open with the same spans

#### Scenario: A repeated decision returns its receipt and a different answer cannot reuse it
- **GIVEN** a decision posted once with a decision id
- **WHEN** the same POST is sent again, a POST with the same decision id and another answer is sent, and two POSTs with one new decision id and different answers are sent at the same time
- **THEN** the first repeat returns the first receipt and writes nothing; the second is refused `decision_reused` and writes nothing; of the simultaneous pair one succeeds and the other is refused `decision_reused`, with one E5 written

#### Scenario: Concurrent final lines settle the page and pay each eligible reading once
- **GIVEN** a page with two open lines and two non-project reading owners
- **WHEN** two eligible people decide the two lines concurrently
- **THEN** the page is settled once and each reading owner has exactly one `reading` ledger row for the page

### Requirement: Skip and Undo
Skip SHALL move to the next line without any write, and a skipped line SHALL not be offered again while it is among the last 20 skipped. With scripts, a decision SHALL wait five seconds in the browser before it is posted, and Undo or closing the tab in that time SHALL send nothing; without scripts the form SHALL post at once and commit once.

#### Scenario: Skip writes nothing, and Undo or closing the tab during the browser wait sends no POST
- **GIVEN** a person on a line with the page script loaded under a fake clock
- **WHEN** the person skips one line, chooses A on the next and presses Undo within five seconds, chooses B on a third and the page is unloaded within five seconds, and chooses A on a fourth and waits five seconds
- **THEN** the skip writes nothing and the skipped line is not offered next; no submission happens for the second and third lines; the fourth is submitted once, after five seconds

#### Scenario: Without scripts the form posts immediately and commits once
- **GIVEN** the line page rendered without its script
- **WHEN** the person submits A
- **THEN** one POST commits one E5 and the response redirects to the next line

### Requirement: Seconds per line
Each Review decision SHALL store in its event detail its sitting, the server's time of serving the line, the seconds from then to the decision, and whether the browser held the post for Undo. Skips, unposted lines, undone choices, refused posts, retries, decisions without timing and invalid observations SHALL not enter timing. The page SHALL show the median time to decide (seconds less the Undo wait) and the count over the person's valid decisions of the current sitting.

#### Scenario: The server records seconds since the line was served in E5 detail, including without scripts
- **GIVEN** a line served at a known server time, with the route's clock fixed in the test
- **WHEN** the person posts A twelve seconds later without scripts, and another line is posted by the script after its five-second wait
- **THEN** the first E5 detail holds `seconds` 12 and `delay` 0, and the second holds its seconds and `delay` 5

#### Scenario: Skipped, undone and repeated decisions do not enter session timing
- **GIVEN** a person with one decision without timing from an existing caller, one Review decision in an earlier sitting, and, in the current sitting, two settled lines, one skip, one undone choice and one repeated POST
- **WHEN** the person opens the end state of the current sitting
- **THEN** the readout shows a median over two decisions and a count of two

### Requirement: Settled original for English
The site SHALL derive a settled page's agreed text from its raw pair, checked against their E1 hashes, the comparison rule and the line decisions, and number each non-empty line as a passage `<page id>/lN`; each item the rule did not settle SHALL take exactly its one final decision, and items the rule settled with reading B's span SHALL take B's span. It SHALL refuse while any line of the page is open or its text is held, and SHALL fail rather than fall back to reading A when a raw text, a span or a final decision is missing. A document's original SHALL be available only when all its current pages are settled. Nothing SHALL be stored.

#### Scenario: An open line blocks English and a settled page yields ordered source passage ids
- **GIVEN** a document of two pages: one settled at comparison; the other with an item settled by the rule from reading B, a blank line, and two open lines
- **WHEN** the settled original of the document is asked for, the open lines are decided with B and with a typed text, it is asked for again, and the second page's text is then set to `held`
- **THEN** the first answer is none; the second gives both pages in page order with their agreed texts, on the second page the rule's item from reading B, the decided item from reading B and the typed text, and passages `<page id>/l1`, `<page id>/l2`, … numbered from the agreed texts, the blank line keeping its number and giving no passage; after the hold the answer is none
