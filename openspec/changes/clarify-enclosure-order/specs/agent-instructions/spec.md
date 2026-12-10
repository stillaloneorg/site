## ADDED Requirements

### Requirement: Inclosures before or after their letter at v24
Section 11 of `agents.txt` SHALL say, after "A letter and the inclosures it lists stay one document.", that the inclosures may come before or after their letter, that a letter is matched to its inclosures by what is written on them (the letter's list of inclosures, a reference, a date or a place) and never by position alone, and that they are joined only when their pages are consecutive. The version SHALL be raised to 24: the header, the pairing command's check and every versioned JSON example. No other line of the file SHALL change.

#### Scenario: The file carries the inclosure order rule at version 24
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 24`, the pairing command selects it, and every JSON reply example carries it
- **AND** section 11 says the inclosures may come before or after their letter, are matched by what is written on them, never by position alone, and are joined only when their pages are consecutive
