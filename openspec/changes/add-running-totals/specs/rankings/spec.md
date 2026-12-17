## MODIFIED Requirements

### Requirement: One board source
Every board figure (places, points, units and parts on `/rankings` and from the lookup) SHALL come from one grouped read of `award_totals`, the running totals of `ledger` rows with status `counted` or `released`, joined to `people` and kept only where `people.project = 0`, grouped by person, team, work kind and collection, for the period. The read SHALL visit only the all-time rows and the current month's rows, and SHALL NOT read `ledger`. Held awards SHALL NOT count. An award SHALL count in its stored `ledger.month`. Team boards SHALL sum `ledger.team`, the team at acceptance; awards with no team SHALL count only on people boards. Rows SHALL be ranked by summed points, highest first. The boards SHALL map to work kinds as: Reading `reading`; Settling `settling`; Translating `translation`, `arbitration` and `bilingual_passage`; Side track `check` and `science_decision`; Overall all of these plus `dispute_review` and `dispute_accepted`, counting only opened kinds. `contest` SHALL NOT be ranked. A person or team with 0 points in a board's kinds SHALL NOT place on it. With one collection chosen, Reading, Settling, Translating and disputes SHALL count only that collection's awards, Side track SHALL count every project and say so, and Overall SHALL be Reading, Settling, Translating and disputes of that collection. The grouped rows SHALL be kept for at most 60 seconds per period and month, labelled with their time; a failed read SHALL NOT be kept. The shell's personal points SHALL be the person's points of the current month in `award_totals`, with their meaning unchanged and project accounts included. The published volunteers total SHALL stay as it is, with its own source.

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

#### Scenario: The boards do not read the ledger
- **GIVEN** a volunteer with 3 accepted lines in a collection, and then with 300
- **WHEN** the grouped read runs each time
- **THEN** it reads the same number of rows both times, and the points are 30 and 3,000
- **AND** the same holds for the points in that volunteer's header
