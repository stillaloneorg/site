## ADDED Requirements

### Requirement: The places a look leaves open are settled together
Every look SHALL be settled by `look-2`, also under a live lease that names `look-1`, and its comparison and the audit's page SHALL name `look-2`. `look-2` SHALL keep each result of `look-1` and then settle the places still open together. In that second pass a word that neither reading has at that place without doubt SHALL be marked `[?word?]`; `---` and `[mark: no answer]` SHALL count as one empty field and as no word; a `[redacted]` neither reading has there SHALL be published as `[illegible]`; and an empty answer SHALL take the reading that holds only an empty-field or illegible mark. A place SHALL stay open when a word both readings have there is not in the answer as often, and when, on the finished page, it makes a word stand more often than in either reading or less often than in both, or when it holds no word and a word a reading is sure of there does not stand on the page as often as in the reading that has it most.

#### Scenario: Lines in another order
- **WHEN** the readings have `Source Civilian` or `City Dayton` at one place and `City Dayton` or `Source Civilian` at the next, and the look answers `City Dayton` and `Source: Civilian`
- **THEN** both places settle with the look's words

#### Scenario: A word both readings have at the place
- **WHEN** the readings have `was not seen` and `is not seer` at a place, the look answers `was seen`, and `not` stands elsewhere on the page
- **THEN** the place waits for a person

#### Scenario: A word the page would lose
- **WHEN** a look answers `---` where one reading has `Dayton`, and `Dayton` stands nowhere else on the page
- **THEN** the place waits for a person
