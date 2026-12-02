## ADDED Requirements

### Requirement: Rankings page
The site SHALL serve `GET /rankings` to anyone, in the shell with the menu item "Rankings" marked current: a short intro, the season chip (month, day of the season and "closes 00:00 UTC", computed in UTC), the controls, the leaders strip, Overall (twenty places) and the Reading, Settling, Translating and Side track boards (ten places each), a handle finder, a pinned "You" row for a signed-in volunteer, and "How points work". The controls SHALL be links and GET forms: People or Teams, This month or All time, and a collection; an unknown value SHALL fall back to the default (People, This month, all collections). Each board SHALL be a labelled table; on narrow screens each kind board SHALL be a native disclosure. The page SHALL load no page script and no third-party resource. A visitor's response SHALL carry `Cache-Control: private, no-cache` and a signed-in person's `private, no-store`.

#### Scenario: The page works without script
- **WHEN** `/rankings?view=teams&period=all` is requested with JavaScript disabled
- **THEN** the response is 200, "Rankings" carries `aria-current="page"`, the boards are team boards for All time, and every control is a link or a GET form
- **AND** the HTML has no `script` element other than the shell's inline script

#### Scenario: Unknown filters fall back
- **WHEN** `/rankings?view=x&period=y&collection=z` is requested
- **THEN** the page shows People, This month and all collections

### Requirement: One board source
Every number on the page SHALL come from one grouped read of `ledger` rows with status `counted` or `released`, joined to `people` and kept only where `people.project = 0`, grouped by person, team, work kind and collection, for the period. Held awards SHALL NOT count. An award SHALL count in its stored `ledger.month`. Team boards SHALL sum `ledger.team`, the team at acceptance; awards with no team SHALL count only on people boards. The boards SHALL map to work kinds as: Reading `reading`; Settling `settling`; Translating `translation`, `arbitration` and `bilingual_passage`; Side track `check` and `science_decision`; Overall all of these plus `dispute_review` and `dispute_accepted`. `contest` SHALL NOT be ranked. Boards, leaders, shares by kind, the finder, "You" and the exported lookup SHALL all be computed from the same result, which SHALL be kept for at most 60 seconds per period and month and labelled with its time. The volunteers total SHALL stay as published by the minute job.

#### Scenario: A project account never ranks
- **GIVEN** a project account that settled a line and a volunteer who read a page that settled
- **WHEN** `/rankings` is requested and the totals are published
- **THEN** only the volunteer appears on any board, leader, team sum or finder result
- **AND** the published volunteers total counts both

#### Scenario: Month, team, hold and release
- **GIVEN** a reading sent before 00:00 UTC on the last day of a month and settled after it, by a volunteer who switches team at the month change
- **WHEN** This month is shown in the new month
- **THEN** the reading counts in the new month for the team stored on the award
- **AND** when Fred holds that award it leaves every board at the next computation, and when he releases it, it returns to the same month and team

#### Scenario: Overall reconciles with its parts
- **GIVEN** awards of several kinds in two collections
- **WHEN** any combination of view, period and collection is shown
- **THEN** each Overall row's points equal the sum of its parts by kind

### Requirement: Open and empty boards
A board SHALL be open only when at least one of its work kinds has a writer in the code, from one list in the page source; an unopened board SHALL read "Not open yet". An open board with nothing in the choice SHALL read "Nothing accepted here yet for this choice." A failed read SHALL show "Not available right now" on each board and SHALL never show zeros. No board SHALL be padded. Boards of mixed kinds SHALL show points only; Reading SHALL show credited readings and Settling lines. "How points work" SHALL list the rate from the single rate table for each opened kind only.

#### Scenario: Launch with an empty ledger
- **GIVEN** an empty ledger
- **WHEN** `/rankings` is requested
- **THEN** Reading, Settling and Overall read "Nothing accepted here yet for this choice.", Translating and Side track read "Not open yet", and no handle, leader, share or number other than the season chip is shown

#### Scenario: A failed read is a gap
- **GIVEN** the ledger read fails
- **WHEN** `/rankings` is requested
- **THEN** each board reads "Not available right now", no zero is shown, and the controls still work

### Requirement: Places, finder and You
Places SHALL follow the tie rule Fred chooses (proposed: equal points share a place, the next place is skipped, and everyone tied at the last place shown is listed, ordered by handle for display only). People boards SHALL show the public handle as escaped text and no email, internal id or accuracy. A deleted person SHALL be absent from people boards and the finder from the next computation, while their team keeps the points. The finder SHALL search the whole result before truncation and SHALL tell apart a volunteer with a place, an eligible person with no place in the choice ("No place in this choice yet") and an unknown, deleted or project handle ("No volunteer with that handle"). A signed-in volunteer SHALL get a pinned "You" row with the same places as the boards; a project account or visitor SHALL get none.

#### Scenario: Ties at the boundary and a handle below the list
- **GIVEN** three people tied at the tenth place of Settling and one person in 25th place on Overall
- **WHEN** the board and the finder for that person are shown
- **THEN** all three tied people are listed with the same place, and the finder gives the 25th person "Overall 25th" with the place their "You" row shows when they are signed in

#### Scenario: Deletion keeps team credit
- **GIVEN** a volunteer with awards on a team
- **WHEN** their account is deleted and the result is recomputed
- **THEN** their handle is on no people board and the finder reads "No volunteer with that handle", and the team's points are unchanged

### Requirement: Lookup for other pages
The rankings code SHALL export one lookup that returns, for a period, view and collection, a person's or a team's place and points on each board, or no place, with the result's time, from the same cached result as the page.

#### Scenario: The lookup matches the page
- **GIVEN** a volunteer with a place on Settling this month
- **WHEN** the lookup is called for that person, This month, People and all collections
- **THEN** it returns the same place and points the Settling board shows, and the same "as of" time
