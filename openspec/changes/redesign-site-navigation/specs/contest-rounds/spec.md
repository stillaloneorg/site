## MODIFIED Requirements

### Requirement: Home and Work show contests from the round files
Once row 23 is on `main`, Home and Take part SHALL show each open or paused contest in their science slots, before the planned projects of `src/home/coming.ts`, with its title, phase, close and entry count from the mirror, and the expanded preview's top three from the round file's standings. A failed read SHALL show a gap in that slot, never 0, and SHALL leave the other slots unchanged. Where this capability names Work (`/work`) as the place contests are listed, it names Take part (`/take-part#science`); `/work/<id>` stays the checking project page.

#### Scenario: No contest project yet
- **GIVEN** no contest project exists
- **WHEN** a visitor opens Take part
- **THEN** the Science section shows the 17 planned projects with their stamps and openers, and no contest card

#### Scenario: No contest open
- **GIVEN** contest projects exist and none is open
- **WHEN** a visitor opens Take part
- **THEN** the Science section shows "No detector contests are open yet." before the planned projects

#### Scenario: Tie across third place
- **GIVEN** a current round whose standings put two volunteers at place 3
- **WHEN** Take part's expanded preview is shown
- **THEN** it shows places 1 and 2 and one place 3 with "More programs share this place" linked to the standings

### Requirement: Docs and agent instructions describe entering
The Docs "Detector contests" item SHALL show one of four states (planned, available, no intake, read failed) from the registry and the mirror; a contest whose round 1 is announced SHALL count as available. Its links SHALL go to `/take-part#science`, never `/work`. `src/agents/agents.txt` SHALL carry a dry contest-entry section and a raised `Version:`.

#### Scenario: First contest opens
- **GIVEN** one open contest project with an open round
- **WHEN** a visitor opens `/docs`
- **THEN** the item shows "Submit a detector program by pull request." with "Find a contest on Take part" linking `/take-part#science`
