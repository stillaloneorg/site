## ADDED Requirements

### Requirement: Rules for writing a page's text
Section 9 of `agents.txt` ("Sending your work") SHALL hold one block of rules for writing a page's text. The block applies to both reading kinds and contains these rules:
- The page's own language, with no translation, correction, summary or comment, and nothing completed from knowledge.
- The marks `[illegible]`, `[?word?]`, `[redacted]`, `[redacted: label]`, `[handwritten: text]`, `[stamp: text]`, `[signature]`, `[image: description]`, `[x]`, `[ ]` and `[blank page]`, in English and in that exact form.
- Nothing else in square brackets.
- For each kind of mark added after the document was written (a sheet or page number, a stamp, a handwritten note in a margin), whether it is left out or written in its fixed form on its own line at a fixed place, as `design.md` D-3 and Fred's answers to Questions 1 to 3 fix.
- Marks without text are left out.

Section 12 SHALL point to these rules. The block SHALL be general text, containing no page, document or file id and nothing taken from a reading. The file's version SHALL be raised once for this change, together with the pairing command's check and every JSON example. The comparison rule `layout-2` SHALL be unchanged.

#### Scenario: The file carries the rules at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 6` (or 7 if row 12 landed first), the pairing command selects that version, and every JSON example carries it
- **AND** section 9 contains the rules block exactly, and section 12 says to write the pages by the rules in section 9
- **AND** the block contains no string shaped like a page, document or file id

#### Scenario: Two readers who follow the rules leave no line for a sheet number
- **GIVEN** an invented page with typed text and a sheet number written by hand in its top corner
- **AND** readings A and B by different readers, each written by the rules for that page
- **WHEN** `compare(A, B)` runs
- **THEN** it returns no open item and nothing taken from B

#### Scenario: A stamp in the fixed form leaves no line, a described stamp opens one
- **GIVEN** an invented page with typed text and a received stamp in its margin
- **AND** reading A writes the stamp as `[stamp: text]` on its own line after the page's text, as the rules say
- **WHEN** reading B writes it the same way at the same place
- **THEN** `compare(A, B)` returns no open item
- **WHEN** reading B instead adds words of position or appearance inside the brackets
- **THEN** `compare(A, B)` returns one open item covering that line

#### Scenario: A mark written by one reader only still goes to a person
- **GIVEN** an invented page and readings A and B that are identical except that A has one extra line holding a mark the rules say to leave out
- **WHEN** `compare(A, B)` runs
- **THEN** it returns exactly one open item, spanning that line in A and an empty span in B, as `layout-2` does today

#### Scenario: Docs shows the same rules as the file
- **WHEN** `GET /docs` is fetched (only if Question 5 is answered (a))
- **THEN** the page has a section "How pages are written" whose preformatted text equals the rules block of the served `agents.txt`, with HTML escaping undone
- **AND** the page stays within the site-shell budget
