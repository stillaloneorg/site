## ADDED Requirements

### Requirement: Empty choices in Review
For a live line, Review SHALL show an empty side as muted “Nothing here” alone, without a caret, ellipses or surrounding text. A run of spaces, tabs or breaks opposite text SHALL also count as empty. When the difference itself is only whitespace, Review SHALL keep the space or line break symbol for a nonempty run. The A and B labels, scan position, submitted spans and three practice examples SHALL remain unchanged.

#### Scenario: A field is absent from one reading
- **WHEN** a signed-in person or visitor sees an answer on one side and an omission before the next field on the other
- **THEN** the empty choice reads “Nothing here” with none of the next field's text, in either order

#### Scenario: The missing punctuation is an empty span
- **WHEN** punctuation appears only in A
- **THEN** both the B fragment and the Show B view read “Nothing here” alone
