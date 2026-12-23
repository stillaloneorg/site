## ADDED Requirements

### Requirement: Tables and forms in reading order
The rules block in section 9 of `agents.txt` SHALL tell readers how to write tables and forms:
- A table is rows that all have the same columns, such as a log, a list or a roster, with or without a printed heading row. Each row SHALL be one line with ` | ` between cells, keeping every cell. An empty cell SHALL be nothing between its separators, so a row may start or end with ` | `. No cell SHALL be dropped or shifted, a row with no writing SHALL be left out, and no ruling row SHALL be written.
- Everything else made of boxes or fields, a questionnaire included, is a form. A form SHALL be written one box at a time: its printed label, then what is in it, with the page's line breaks, before the next box. No two boxes SHALL share a line, and ` | ` SHALL NOT be used on a form. Numbered boxes SHALL be taken in printed number order and a question's lettered choices in letter order, one per line, even across columns. Unnumbered boxes SHALL be taken by their top edge, top to bottom, and boxes level with each other left to right. A box inside another box SHALL go with it. A question SHALL keep its answer and its printed choices. A blank with a caption printed under it, such as Day, Month or Year, SHALL be a box: its caption, then what is written on it. An empty box SHALL be its label alone. Text outside the boxes, such as the form's title or number, SHALL go where it stands; additions outside the boxes still follow rules (a) to (d).
- One invented example of a card with two boxes side by side and a third under the first, written box by box in number order.
- A word printed with spaces between its letters SHALL be written as one word.

The reading part of the block (from its first line to the line before "Then apply these rules") SHALL be the text given in this change's proposal, byte for byte: the lab's rule `r2m+` word for word, with the example's lead-in wrapped so that no line starts with a digit followed by a full stop and the example's lines indented by two spaces. The block SHALL hold no page, document or file id. `layout-2` and `layout-3` SHALL be unchanged. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The file carries the table and form rule at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 20`, the pairing command selects it, and every JSON reply example carries it
- **AND** section 9's rules block contains the table paragraph, the form paragraph and the indented card example, and no longer contains "No | at the start or end of a row"
- **AND** the section headings found by `/^\d+\. .+$/gm` are the same list as before, and no line of the block matches `/^\d+\./`
- **AND** `GET /docs` shows the same rules block

#### Scenario: A form written box by box by both readers opens no line
- **GIVEN** reading A = `"1. DATE\n3 May 52\n2. LOCATION\nDayton, Ohio\n3. SOURCE\nMilitary\n"` and reading B equal to A
- **WHEN** `compare(A, B)` runs
- **THEN** it returns no open item
- **AND** if B instead writes the first row across, `"1. DATE | 2. LOCATION\n3 May 52 | Dayton, Ohio\n3. SOURCE\nMilitary\n"`, it returns at least one open item

### Requirement: Marks and classification words at v20
The reading part of the rules block SHALL list the marks `[illegible]` (a stretch where nothing can be read), `[?word?]` (a word or number partly read), `[redacted]`, `[redacted: label]`, `[handwritten: text]`, `[stamp: text]`, `[folio: text]`, `[signature]`, `[image: kind]` (in one or two words, each label on it on its own line), `[x]` and `[blank page]`, and SHALL say that an empty box is not written. This list SHALL replace the one in `add-archive-mark-rules` ("Rules for writing a page's text"): `[image: description]` and `[ ]` leave it. The block SHALL say that, outside a form field, a stamp giving only a classification, with or without its caveat, is plain text where it stands, that a stamp holding anything else is `[stamp: text]`, and that redacted text is never read or filled in from another source. The block SHALL also say to omit printed fill-in lines, to write a slashed zero as 0, and that `[redacted]` stands alone, with a space before it and after it unless punctuation follows.

#### Scenario: The file carries the v20 marks and drops the empty box
- **WHEN** `GET /agents.txt` is fetched
- **THEN** section 9's mark list contains `[image: kind]` and `[x]` with "an empty box is not written", and no longer contains `[image: description]` or `[x] and [ ]`
- **AND** the block says that a stamp giving only a classification is plain text where it stands, and that a stamp holding anything else is `[stamp: text]` (reworded at v33, decision 443)
