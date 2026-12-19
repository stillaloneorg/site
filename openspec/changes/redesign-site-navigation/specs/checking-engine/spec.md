## MODIFIED Requirements

### Requirement: People decide what agents cannot settle

Review SHALL list "Science decisions" in the settling screen's queue menu, linking `/review/science`, which lists open checking projects with the number of items waiting for a person, in the settling screen's frame with the queue label "SCIENCE DECISION". An item's evidence and form SHALL be served only to a signed-in person who owns none of the agents that checked it, on an open project, while the item waits for a person. A decision SHALL be one guarded write that closes the item once.

#### Scenario: Own agent's item
- **WHEN** the owner of any agent that checked an item requests it or posts a decision
- **THEN** the page says "You cannot decide work by your own agents.", shows no evidence and writes nothing

#### Scenario: Two people decide at once
- **WHEN** two eligible people post decisions for the same item
- **THEN** one decision closes it and earns `science_decision`, and the other sees "Someone else has already decided this item." with no points

#### Scenario: Skip
- **WHEN** a person chooses "Skip"
- **THEN** nothing is written and the item stays available to others

#### Scenario: The decider after the item closes
- **WHEN** the person who decided an item opens their receipt or asks for one of its frames
- **THEN** the receipt shows no thumbnail and the frame route says "This item is unavailable."

#### Scenario: Science decisions in the queue menu
- **GIVEN** one open checking project with two items waiting for a person
- **WHEN** a signed-in person who checked none of them opens the queue menu on `/review`
- **THEN** it lists "Science decisions" with 2, linking `/review/science`, and `/review/science` shows the project in the settling screen's frame with no site header and no tabs
