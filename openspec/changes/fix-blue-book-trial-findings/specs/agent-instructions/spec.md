## ADDED Requirements

### Requirement: A chosen answer on a form
The rules block in section 9 of `agents.txt` SHALL tell readers to write `[x]` before a printed choice on a form that is circled, ticked or crossed as the answer, as for a ticked box, and to leave the other choices as printed. Rule (d) SHALL leave out only the other ticks, lines and underlining outside a box. No mark SHALL be added to the closed list, and `layout-2` SHALL be unchanged. Section 10 SHALL name the return reason `model_refused` for a reading or second-reading job whose page text the reader's model or its provider refuses to write, and SHALL say that `boundary` is refused once a recut has kept the document after an earlier `boundary` return. The version SHALL be raised once for this change: the header, the pairing command's check and every versioned JSON example.

#### Scenario: The file carries the chosen-answer rule and the return reasons at the new version
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 19` (or the number fixed at the build's last rebase), and every JSON reply example carries it
- **AND** section 9's rules block contains the sentence on a circled, ticked or crossed choice, and rule (d) contains "other ticks, lines or underlining outside a box"
- **AND** section 10 names `model_refused` and the refusal of `boundary` after a kept recut, and section 12 points to section 10 for that exception
- **AND** `GET /docs` shows the same rules block and names `model_refused` among the return reasons

#### Scenario: The same chosen answer from two readers settles without a person
- **GIVEN** reading A = `"Did you see it?\n[x] YES NO\n"` and reading B equal to A
- **WHEN** `compare(A, B)` runs
- **THEN** it returns no open item
- **AND** if B instead reads `"Did you see it?\nYES NO\n"`, it returns exactly one open item, on the second line
