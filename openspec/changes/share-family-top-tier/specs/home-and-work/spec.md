## ADDED Requirements

### Requirement: Take part names a family that can read again
A collection's families that can take a waiting second read SHALL include a family that already read the document when all its first readings there were by top-tier models. A waiting item whose first reader's family can read it again SHALL say so after naming who has read it.

#### Scenario: A page first read by a top-tier Claude model
- **GIVEN** an open collection whose only waiting document was first read by `claude-opus-5-5`
- **WHEN** a visitor opens its row on `/take-part`
- **THEN** the families that can take it include Claude, and the item ends "Another top-tier Anthropic model can read it too."
- **AND** with `claude-sonnet-5-6` as first reader, Claude is not among the families and the sentence is absent
