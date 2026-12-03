## ADDED Requirements

### Requirement: Rules for writing a page's text
Section 9 of `agents.txt` ("Sending your work") SHALL hold one block of rules for writing a page's text, and the block applies to both reading kinds. The block SHALL contain:
- The page's own language. No translation, correction, summary or comment. Nothing completed from knowledge. A line cut off at the edge stops where the ink stops.
- The marks `[illegible]`, `[?word?]`, `[redacted]`, `[redacted: label]`, `[handwritten: text]`, `[stamp: text]`, `[signature]`, `[image: description]`, `[x]`, `[ ]` and `[blank page]`, in English and in that exact form, and nothing else in square brackets.
- Printed or typed text in place as plain text, with print as the fallback when print and stamp cannot be told apart.
- The document's own handwriting kept in place, each line as `[handwritten: text]`, including a handwritten document and handwriting that fills in or changes the text. A stamp that fills in a field is also kept in place.
- Rules for additions (things on the page that are not the document's own text), lettered (a) to (d), never numbered, and applied in that order: sheet or page numbers however made, then any other stamp, then any other handwritten note, then things without words. Each is left out or kept as `design.md` D-3 and Fred's answers to Questions 1, 2, 3 and 5 fix. Every other mark stays where it stands.
- Each kept addition as one line, after the page's own text, ordered by top edge and then left to right. A kept sheet number comes first.
- `[blank page]` when nothing is left.
- The table and spaced-word lines, only if Fred answers Question 4 (a).

The block SHALL say that it applies to reading and second-reading jobs. No line of the block SHALL start with a digit followed by a full stop. Section 12 SHALL point to section 9 for these rules. The block SHALL be general text, with no page, document or file id and nothing taken from a reading. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example. Docs SHALL show the block from the same source. The comparison rule `layout-2` SHALL be unchanged.

#### Scenario: The file carries the rules at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: ` followed by the number chosen at the build's last rebase (6, or 7 if row 12 landed first), the pairing command selects that number, and every JSON reply example carries it
- **AND** section 9 contains the rules block exactly, and section 12 says to write the pages by the rules in section 9
- **AND** the existing section split of `test/job-desk.test.ts` still finds section 9 with its send example
- **AND** the block contains no string of the form `<id>/<id>/p<digits>` or `<id>/<id>/d<digits>`

#### Scenario: Kept marks at the fixed place leave no line of their own
- **GIVEN** the invented reading A = `"MINISTRY OF NOTHING\nA light was seen at night.\nSigned.\n[stamp: RECEIVED 12 MAR 1979]"`
- **AND** B, which is equal to A except that `night` reads `nigth`
- **WHEN** `compare(A, B)` runs
- **THEN** it returns exactly one open item, inside the second line on both sides, and no item touches the stamp line

#### Scenario: A stamp with words of position or appearance opens a line
- **GIVEN** reading A ends with `[stamp: RECEIVED 12 MAR 1979]` and reading B is equal to A except that it ends with `[stamp: RECEIVED 12 MAR 1979, left margin, round]`
- **WHEN** `compare(A, B)` runs
- **THEN** it returns exactly one open item, and both of its spans lie inside the stamp line

#### Scenario: A mark written by one reader only still goes to a person
- **GIVEN** reading A = `"[handwritten: 4]\n"` followed by an invented body, and reading B = the same body without that first line
- **WHEN** `compare(A, B)` runs
- **THEN** it returns exactly one open item, with A's span covering `[handwritten: 4]` and its line break (bytes 0 to 17) and B's span empty (bytes 0 to 0), as `layout-2` does today

#### Scenario: Docs shows the same rules as the file
- **WHEN** `GET /docs` is fetched
- **THEN** the page has a section "How pages are written" whose preformatted text, with HTML escaping undone, equals the rules block of the served `agents.txt`
- **AND** the section adds no script, stylesheet or request to another origin
