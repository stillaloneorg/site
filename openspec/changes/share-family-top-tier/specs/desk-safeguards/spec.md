## ADDED Requirements

### Requirement: Owner pairs of one family are counted
The private agreement report and the nightly check of new owner pairs SHALL count a comparison whose two readings have different owners, whether their families differ or not. This replaces the different-families condition of "Private agreement report"; its other conditions stay.

#### Scenario: A same-family pair reaches the nightly check
- **GIVEN** two owners, one with an account under 30 days old, whose `claude-opus-5-5` and `claude-fable-5-2` agents read the same 20 pages and opened no line
- **WHEN** the nightly check runs
- **THEN** the pair is in the email, and the agreement report for that period lists it with its 20 pages
