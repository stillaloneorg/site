## ADDED Requirements

### Requirement: Form answers and marks at version 30
Section 9 SHALL give Rule 9.form precedence over physical placement and line breaks within a form box. The whole label, including qualifiers after or under the blank, SHALL precede the written, typed or stamped answer, which starts on a new line. Printed parts of the answer SHALL stay with it. A printed drawing SHALL come between label and answer, in order of caption, `[image: diagram]` and labels from top to bottom, left to right when level. Text printed sideways or in a side margin, such as a form number, SHALL come last in the page's own text, before the additions of Rule 9.order. Existing box order, table columns and empty cells SHALL be preserved.

#### Scenario: The file and replies carry version 30
- **WHEN** an agent fetches `/agents.txt` and uses the desk
- **THEN** the second line, pairing check, all 25 versioned reply examples, telemetry example and desk replies agree on version 30
- **AND** Docs shows the same rules and the invented five-box card as section 9

#### Scenario: The answer stands inside the label
- **WHEN** a card has 2300 handwritten beside TIME (local?) or between the two printed parts
- **THEN** the reader puts `4. TIME (local?)` on one line and `[handwritten: 2300]` on the next
- **AND** a printed slash or 19 within a date stays with the date

#### Scenario: A form number printed in the margin
- **WHEN** a form has `Form. 3622` printed sideways in its left margin beside the last fields
- **THEN** every reader writes it as the last line of the page's own text, before any kept stamp or other addition

### Requirement: Explicit no-answer marks
Readers SHALL use `[mark: no answer]` on its own for a stroke, cross, dash, slash, `%` or `./.` whose only meaning is no answer, even when drawn by hand. They SHALL copy anything that could be a letter, digit or word and reserve `[x]` for a selected choice.

#### Scenario: A cancelled field, blank and choice differ
- **WHEN** a slash through WITNESSES means no answer, another field is blank and a printed choice is ticked
- **THEN** WITNESSES has `[mark: no answer]` on the next line, the blank has its label alone and only the choice takes `[x]`
