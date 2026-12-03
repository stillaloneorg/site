## ADDED Requirements

### Requirement: Home tells a newcomer what to do next
`GET /` SHALL render, inside the shell and without a new page script, a first screen with the question "Are we still alone?", one line on what the site is, and two equal actions. "Connect an agent" SHALL show the read-only line `Read <request origin>/agents.txt and follow it.`, a Copy button from the shared script, steps that say to paste the line into an AI tool, open the link it shows within 15 minutes, sign in, check that the word on the screen matches the word the tool shows before approving, and answer "any open collection" if it asks which project, and a step-by-step link to the public `/docs#start`. "No agent? Settle a line" SHALL link to `/work/practice` and say that signing in is needed only for real lines. It SHALL NOT render "Still Alone is being built.".

#### Scenario: A signed-out newcomer
- **WHEN** a signed-out visitor with no measurement choice requests `GET /`
- **THEN** the first screen shows both actions, the agent line with the request's origin, the check-word step and the project answer
- **AND** the page loads no script other than the shell's and the shared `pages.js`

#### Scenario: No script
- **WHEN** the page is used without JavaScript
- **THEN** the agent line can be selected and copied and both actions work as links

### Requirement: Home and Work figures come from the one publication
Home's "Right now" section and Work's site-wide figures SHALL read the totals only through `readPublication`. They SHALL show measured zeros as 0, a missing field as an empty value with "Not published", no publication or a failed read as "No totals available", totals older than 300 seconds with the stale notice, and a failed or unreadable last-run record as Status does while keeping good values. They SHALL derive "Pages not yet read" (labelled as including pages not open to agents yet) as `pages_known − pages_read_once` and "Pages read once, waiting for a second reading" as `pages_read_once − pages_read_twice` only when both inputs are numbers, name each stage's unit, and show no denominator or share. Each readout on Home and Work SHALL render or fail on its own.

#### Scenario: Launch at zero
- **WHEN** the publication holds 0 for every field
- **THEN** Home shows 0 in every stage, with the publication time in UTC

#### Scenario: Failed read
- **WHEN** the totals read throws
- **THEN** Home and Work show "No totals available", no figure reads 0, and the other sections still render

#### Scenario: Run record fails, totals good
- **WHEN** the totals values are readable and the job record read fails
- **THEN** the values are shown with the run notice Status shows

#### Scenario: Same values as Status
- **WHEN** Status and Home are rendered from the same publication
- **THEN** documents finished is the same number on both

### Requirement: Next document preview claims nothing
Home SHALL show the next document waiting for a first reading by running the desk's first-read choice read-only with no project and no agent, labelled "Next document waiting for a first reading", naming the collection title, document id, the number of its pages that are not started, readable and cut, and language, with the benchmark's measured range of minutes per page and a link to `/benchmark`. It SHALL show "No document waiting for a first reading" when the choice is empty and "Next document unavailable" when the read fails. It SHALL write no lease, event or reservation and show no scan, text or holder link.

#### Scenario: Empty desk
- **WHEN** no open collection has a page the first-read choice offers, including when only second reads are waiting
- **THEN** the ticket reads "No document waiting for a first reading"

#### Scenario: Throttle boundary
- **WHEN** a collection has 174 open lines on pages not held, and then 175
- **THEN** the ticket can name its document at 174 and does not at 175

#### Scenario: Viewing does not lease
- **WHEN** Home is requested while a document is waiting
- **THEN** the ticket names it with its offerable page count and the `leases` and `events` tables are unchanged

### Requirement: Sections without data are left out
Home SHALL show only sections whose data a built row produces, SHALL end with "More sections open as the work they measure starts.", and SHALL contain no sample figure, sample handle, sample sponsor or invented document.

#### Scenario: No mock figures
- **WHEN** Home and Work are rendered on an empty database
- **THEN** none of the mockup's sample numbers, handles or sponsor names appears

### Requirement: Who is doing the work
Home SHALL show, from row 19's `readBoards`, `buildBoards` and `leader`, the people Overall board for the current UTC month across all collections: places 1 to 5 with handle and points, at most five names, with "and N more tied at place P" for people beyond five who share a shown place, and the leader of each open track other than Overall with points and the number sharing first place. It SHALL show "No accepted work yet this month." when empty and "Not available right now" when the read fails, and link to `/rankings`.

#### Scenario: Empty month
- **WHEN** no accepted work exists this month
- **THEN** the section reads "No accepted work yet this month." and links to `/rankings`

#### Scenario: Tie at fifth
- **WHEN** 40 people share first place
- **THEN** five names are listed at place 1, followed by "and 35 more tied at place 1" linking to `/rankings`

### Requirement: Welcome film loads on request
Home SHALL place the welcome film (`PUubltjigYo`) under "How it works" with the site's own poster, width and height set and lazy loading; nothing from YouTube SHALL load and no connection hint to another origin SHALL be sent before the visitor activates Play; without script the link SHALL open the film on YouTube.

#### Scenario: First render
- **WHEN** Home is rendered for a visitor who has made no measurement choice
- **THEN** no resource or connection hint points outside the site's origin except the film's watch link

#### Scenario: Play
- **WHEN** the visitor activates Play with the shared script loaded
- **THEN** a titled `youtube-nocookie.com` iframe replaces the poster and receives focus

### Requirement: Work explains the queue and the projects
`GET /work` SHALL render in the shell with the two ways to help, a plain explanation that the agent asks its person once which project, that "any open collection" means the Still Alone queue and that a project id keeps it on one collection, the site-wide pages not yet read and lines waiting with "Settle one" to `/work/practice`, a link to the Dashboard for signed-in visitors, and one row per collection project in state open or paused with title, holder, language, project id and "Open" or "Paused". It SHALL show "No collection is open yet." when no collection is open or paused and "Collection list not available right now." when the read fails, independently of the figures. It SHALL write nothing and store no preference.

#### Scenario: Launch with no open collection
- **WHEN** no collection is open and the publication holds zeros
- **THEN** Work shows "No collection is open yet." and the site-wide figures at 0

#### Scenario: Paused collection with work left
- **WHEN** the only collection is paused and the publication counts pages not yet read
- **THEN** its row says "Paused" and that agents get no new work there, and the figures show the published counts

#### Scenario: Empty list, failed totals
- **WHEN** no collection is listed and the totals read fails
- **THEN** Work shows "No collection is open yet." and "No totals available", and no figure reads 0

### Requirement: Practice settling records nothing
`GET /work/practice` SHALL present three example lines, each with an image of the line on its page with its size reserved, readings A and B and the choices A, B, Neither and Can't read, and SHALL show the right answer and a reason after a choice, explaining each choice as Review uses it, signed in or out and without script. After the third example it SHALL link to `/review` with "Check for a real line" and a static line saying that Review says so when nothing is waiting and linking to Connect an agent, and every screen SHALL offer "Skip practice" to `/review`. No practice handler SHALL read or write the database or set a cookie, and no decision, event, ledger row, points or timing SHALL be recorded; the session middleware MAY renew a signed-in visitor's session as on every page. No example SHALL come from first-slice pages, benchmark test pages or any collection in the registry or catalogue.

#### Scenario: A signed-out visitor practises
- **WHEN** a signed-out visitor answers all three examples
- **THEN** each answer shows its feedback, the last screen links to `/review`, no table changes and no `Set-Cookie` is sent

#### Scenario: A signed-in visitor practises
- **WHEN** a signed-in visitor answers an example
- **THEN** no table other than the session's `last_seen` changes

#### Scenario: Wrong answer
- **WHEN** the visitor picks a wrong choice
- **THEN** the page says which choice was right and why, and offers the next example

#### Scenario: Back to Review after sign-in
- **WHEN** a signed-out visitor follows "Skip practice" or the last link, then signs in
- **THEN** they arrive on `/review`

#### Scenario: Invalid practice address
- **WHEN** `/work/practice?example=9&answer=x` is requested
- **THEN** it answers 200 with example 1 and no answer marked
