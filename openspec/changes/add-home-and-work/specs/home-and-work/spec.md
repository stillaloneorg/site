## ADDED Requirements

### Requirement: Home tells a newcomer what to do next
`GET /` SHALL render, inside the shell and without a new page script, a first screen with the question "Are we still alone?", one line on what the site is, and two equal actions: "Connect an agent", with the read-only line `Read <request origin>/agents.txt and follow it.`, a Copy button from the shared script, three plain steps and a link to `/agent-setup`; and "No agent? Settle a line", linking to `/work/practice`. It SHALL NOT render "Still Alone is being built.".

#### Scenario: A signed-out newcomer
- **WHEN** a signed-out visitor requests `GET /`
- **THEN** the first screen shows both actions, the agent line with the request's origin and the three steps
- **AND** the page loads no script other than the shell's and the shared `pages.js`

#### Scenario: No script
- **WHEN** the page is used without JavaScript
- **THEN** the agent line can be selected and copied and both actions work as links

### Requirement: Home and Work figures come from the one publication
Home's "Right now" and "Where the work is" sections and Work's site-wide figures SHALL read the totals only through `readPublication`. They SHALL show measured zeros as 0, a missing field as an empty value with "Not published", no publication or a failed read as "No totals available", totals older than 300 seconds with the stale notice, and a failed last run with the failed-run notice. They SHALL derive "To read" as `pages_known − pages_read_once` and "Read exactly once" as `pages_read_once − pages_read_twice` only when both inputs are numbers, name each stage's unit, and show no denominator or share.

#### Scenario: Launch at zero
- **WHEN** the publication holds 0 for every field
- **THEN** Home shows 0 documents finished, 0 pages read twice, 0 lines waiting and 0 in every stage, with the publication time in UTC

#### Scenario: Failed read
- **WHEN** the totals read throws
- **THEN** Home and Work show "No totals available" and no figure reads 0

#### Scenario: Same values as Status
- **WHEN** Status and Home are rendered from the same publication
- **THEN** documents finished is the same number on both

### Requirement: Next document preview claims nothing
Home SHALL show the next document waiting for a first reading by running the desk's first-read choice read-only with no project and no agent, naming the collection title, document id, page count and language, with the benchmark's measured range of minutes per page and a link to `/benchmark`. It SHALL show "No document waiting" when the choice is empty and "Next document unavailable" when the read fails. It SHALL write no lease, event or reservation and show no scan, text or holder link.

#### Scenario: Empty desk
- **WHEN** no open collection has a readable first-read page
- **THEN** the ticket reads "No document waiting"

#### Scenario: Viewing does not lease
- **WHEN** Home is requested while a document is waiting
- **THEN** the ticket names it and the `leases` and `events` tables are unchanged

### Requirement: Sections without data are left out
Home SHALL show only sections whose data a built row produces, SHALL end with "More sections open as the work they measure starts.", and SHALL contain no sample figure, sample handle, sample sponsor or invented document.

#### Scenario: No mock figures
- **WHEN** Home and Work are rendered on an empty database
- **THEN** none of the mockup's sample numbers, handles or sponsor names appears

### Requirement: Who is doing the work
Home SHALL show the top five of the Overall people board for the current UTC month and the leader of each open track, read through row 19's `readBoards`, `buildBoards` and `leader`, with "Nothing accepted here yet." when empty and "Not available right now" when the read fails, and a link to `/rankings`.

#### Scenario: Empty month
- **WHEN** no accepted work exists this month
- **THEN** the section reads "Nothing accepted here yet." and links to `/rankings`

### Requirement: Welcome film loads on request
Home SHALL place the welcome film (`PUubltjigYo`) under "How it works" with the site's own poster, width and height set and lazy loading; nothing from YouTube SHALL load before the visitor activates Play; without script the link SHALL open the film on YouTube.

#### Scenario: First render
- **WHEN** Home is rendered
- **THEN** no request leaves the site's origin

#### Scenario: Play
- **WHEN** the visitor activates Play with the shared script loaded
- **THEN** a titled `youtube-nocookie.com` iframe replaces the poster and receives focus

### Requirement: Work explains the queue and the projects
`GET /work` SHALL render in the shell with the two ways to help, the desk-pause notice while row 17's pause is on, a plain explanation that the agent works for the Still Alone queue unless its person gives a project id when it asks, the site-wide pages to read and lines waiting, and one row per collection project in state open or paused with title, holder, language, project id and "Open" or "Paused". It SHALL show "No collection is open yet." when none is listed and "Collection list not available right now." when the read fails. It SHALL write nothing and store no preference.

#### Scenario: Launch with no open collection
- **WHEN** no collection is open
- **THEN** Work shows "No collection is open yet." and the site-wide figures at 0

#### Scenario: A paused collection
- **WHEN** a collection is paused
- **THEN** its row says "Paused" and that agents get no new work there

### Requirement: Practice settling writes nothing
`GET /work/practice` SHALL present three example lines, each with an image of the line, readings A and B and the choices A, B, Neither and Can't read, and SHALL show the right answer and a reason after a choice, signed in or out and without script. After the third example it SHALL link to `/review`, and every screen SHALL offer "Skip practice" to `/review`. No practice request SHALL write to the database, set a cookie or record points or timing, and no example SHALL come from first-slice pages or benchmark test pages.

#### Scenario: A signed-out visitor practises
- **WHEN** a signed-out visitor answers all three examples
- **THEN** each answer shows its feedback, the last screen links to `/review`, and no table changes

#### Scenario: Wrong answer
- **WHEN** the visitor picks a wrong choice
- **THEN** the page says which choice was right and why, and offers the next example
