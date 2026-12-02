## ADDED Requirements

### Requirement: Rankings page
The site SHALL serve `GET /rankings` to anyone, in the shell with the menu item "Rankings" marked current: a short intro, the season chip (month, day of the season and "closes 00:00 UTC", computed in UTC), the controls, the leaders strip, Overall (twenty places) and the Reading, Settling, Translating and Side track boards (ten places each), a handle finder, a pinned "You" row for a signed-in volunteer, and "How points work". The controls SHALL be links and GET forms: People or Teams, This month or All time, and a collection; an unknown value, including a well-formed collection that is not an open or paused collection, SHALL fall back to the default (People, This month, all collections). A collection SHALL match `[a-z0-9-]+` and be escaped wherever it is printed; a handle searched SHALL be trimmed, lose one leading `@`, be lowercased and match the handle pattern. Each board SHALL be a labelled table; each kind board SHALL sit in a disclosure that is open by default. The collection choice SHALL list every registry project of kind `collection` in state `open` or `paused`, including those with no awards. At 1440 × 900 the boards SHALL start within 380 px of the top, checked in the staging captures. The page SHALL load no page script and no third-party resource, its stylesheet SHALL take colours only from tokens, and no egg name SHALL appear in visible text, ARIA text or URLs. A visitor's response SHALL carry `Cache-Control: private, no-cache` and a signed-in person's `private, no-store`.

#### Scenario: The page works without script
- **WHEN** `/rankings?view=teams&period=all` is requested with JavaScript disabled
- **THEN** the response is 200, "Rankings" carries `aria-current="page"`, the boards are team boards for All time, and every control is a link or a GET form
- **AND** the HTML has no `script` element other than the shell's inline script

#### Scenario: Unknown filters fall back
- **WHEN** `/rankings?view=x&period=y&collection=Z<b>` is requested
- **THEN** the page shows People, This month and all collections, and the malformed value is not printed unescaped
- **AND** when the collections read fails, a well-formed collection in the URL is still applied, never widened to all collections

### Requirement: One board source
Every board figure (places, points, units and parts on `/rankings` and from the lookup) SHALL come from one grouped read of `ledger` rows with status `counted` or `released`, joined to `people` and kept only where `people.project = 0`, grouped by person, team, work kind and collection, for the period. Held awards SHALL NOT count. An award SHALL count in its stored `ledger.month`. Team boards SHALL sum `ledger.team`, the team at acceptance; awards with no team SHALL count only on people boards. Rows SHALL be ranked by summed points, highest first. The boards SHALL map to work kinds as: Reading `reading`; Settling `settling`; Translating `translation`, `arbitration` and `bilingual_passage`; Side track `check` and `science_decision`; Overall all of these plus `dispute_review` and `dispute_accepted`, counting only opened kinds. `contest` SHALL NOT be ranked. A person or team with 0 points in a board's kinds SHALL NOT place on it. With one collection chosen, Reading, Settling, Translating and disputes SHALL count only that collection's awards, Side track SHALL count every project and say so, and Overall SHALL be Reading, Settling, Translating and disputes of that collection. The grouped rows SHALL be kept for at most 60 seconds per period and month, labelled with their time; a failed read SHALL NOT be kept. The shell's personal points and the published volunteers total SHALL stay as they are, with their own sources.

#### Scenario: A project account never ranks
- **GIVEN** a project account that settled a line and a volunteer whose reading was paid when its page settled
- **WHEN** `/rankings` is requested and the totals are published
- **THEN** only the volunteer appears on any board, leader, team sum or finder result, and the volunteer's reading counts once
- **AND** the published volunteers total counts both

#### Scenario: Month, team, hold and release
- **GIVEN** a volunteer with a November award settled on team A, and a reading sent at 23:59 UTC on 30 November and settled at 00:01 UTC on 1 December after their switch to team B takes effect
- **WHEN** This month is shown on 30 November and on 1 December, and All time on 1 December
- **THEN** the late reading is absent on 30 November and counts in December for team B, and All time keeps the November points with team A
- **AND** when Fred holds the late award it leaves every board at the next read, and when he releases it, it returns to December and team B

#### Scenario: Overall with a collection
- **GIVEN** every kind opened in the board builder, and a volunteer with 10 Reading points in collection Denmark, 5 Side track points and 10 dispute points in Denmark
- **WHEN** Overall and Side track are shown for Denmark and for all collections
- **THEN** Overall is 20 for Denmark and 25 for all collections, Side track is 5 in both, and each Overall row's parts, disputes included, add up to the row
- **AND** the same holds for that volunteer's team

### Requirement: Open and empty boards
A board SHALL be open only when at least one of its work kinds is in the opened-kinds list in the page source; an unopened board SHALL read "Not open yet". An open board with nothing in the choice SHALL read "Nothing accepted here yet for this choice." A failed read SHALL show "Not available right now" on each board, with no zero, leader or Overall parts, and the next request SHALL read again. In Teams view, while no team has accepted work, the boards SHALL read "No team has accepted work yet. Teams open with the team pages." No board SHALL be padded. Reading SHALL show credited readings, Settling lines, and boards of mixed kinds points with the units of each opened kind kept apart. "How points work" SHALL list the rate and unit from the single rate table for each opened kind only. A failed read of the collections SHALL NOT widen a chosen collection to all collections.

#### Scenario: Launch with an empty ledger
- **GIVEN** an empty ledger
- **WHEN** `/rankings` is requested
- **THEN** Reading, Settling and Overall read "Nothing accepted here yet for this choice.", Translating and Side track read "Not open yet", and no handle, leader or Overall parts are shown
- **AND** the season chip, the rates of opened kinds and the observation time are shown

#### Scenario: Teams before any team has work
- **GIVEN** no award with a team
- **WHEN** `/rankings?view=teams` is requested
- **THEN** the boards read "No team has accepted work yet. Teams open with the team pages."

#### Scenario: A failed read is a gap
- **GIVEN** the grouped read fails
- **WHEN** `/rankings` is requested, and then requested again after the database recovers
- **THEN** the first response shows "Not available right now" on each board with no zero, leader or Overall parts, and the controls still work
- **AND** the second response shows the boards

### Requirement: Places, finder and You
Places SHALL follow the tie rule Fred chose (P100, "178a"): equal points share a place, the next place is skipped, and everyone tied at the last place shown is listed up to 50 rows per board, then "and N more tied"; equal rows ordered by handle or team name for display only. People boards SHALL show the public handle as escaped text and no email, internal id or accuracy. A deleted person SHALL be dropped from the finder at once and, before ranking, from people boards once the kept rows expire (at most 60 seconds), while their team keeps the points. The finder SHALL resolve the handle against active, non-project people first and SHALL then search the scope's full ranking, telling apart a volunteer with a place, a volunteer with no place in the choice ("No place in this choice yet"), an unknown, deleted or project handle ("No volunteer with that handle") and a failed identity read ("Not available right now"). The finder SHALL be offered in People view only. In People view a signed-in volunteer SHALL get a pinned "You" row with the same places as the boards, "No place in this choice yet" when they have none, or "Not available right now" when their identity read fails; a project account or visitor SHALL get none. Shared leaders SHALL read "@first and N more tied" in the leaders strip.

#### Scenario: Ties at the boundary and a handle below the list
- **GIVEN** three people tied at the tenth place of Settling and one person in 25th place on Overall
- **WHEN** the board and the finder for that person are shown
- **THEN** all three tied people are listed with the same place, and the finder gives the 25th person "Overall 25th", the place their "You" row shows when they are signed in

#### Scenario: A volunteer with no awards
- **GIVEN** a volunteer with no ledger rows and a project account with paid decisions
- **WHEN** the finder is used for each handle
- **THEN** the volunteer reads "No place in this choice yet" and the project account "No volunteer with that handle"

#### Scenario: Deleting the leader
- **GIVEN** a volunteer leading Overall, on a team, with the rows already kept
- **WHEN** their account is deleted
- **THEN** the finder reads "No volunteer with that handle" at once
- **AND** once the kept rows expire (at most 60 seconds) the second person is first and the old handle is on no board, and the team's points are unchanged

### Requirement: Lookup for other pages
The rankings code SHALL export one lookup that takes a period, a collection and a person (by id or handle) or a team, and returns a status (`placed`, `no_place`, `unknown` or `unavailable`); when placed, the place and points on each open board and the points and units of each opened kind, from the same kept rows as the page; and always the season as a half-open UTC range, the observation time and the `/rankings` URL of the same scope.

#### Scenario: The lookup matches the page
- **GIVEN** a volunteer with a place on Settling this month
- **WHEN** the page and the lookup for that person, This month, People and all collections, use the same kept rows
- **THEN** the lookup returns the same place, points and observation time as the Settling board, and a URL that opens that scope

#### Scenario: The lookup tells its outcomes apart
- **GIVEN** a volunteer with no awards, a project handle and a failing ledger read
- **WHEN** the lookup is called for each
- **THEN** it returns `no_place`, `unknown` and `unavailable`, each with the season range and the observation time where one exists
