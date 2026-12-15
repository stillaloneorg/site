## ADDED Requirements

### Requirement: A third settle keeps text all three readings hold
For each new third check the desk SHALL keep the original per-line outcome (C agrees with exactly one side at the same mapped place under the page's E4 rule) and SHALL leave the line open instead when:
- the chosen side has no word and C has any token in the range mapped from either side, widened through adjoining spaces, tabs and line breaks including CRLF;
- the chosen side has no word and C holds more copies of a dropped word than the chosen reader's whole page does;
- the chosen side has no word and the dropped side is one lone visual mark (`[illegible]`, `[signature]`, `[redacted]`, `[image: …]`, `[mark: no answer]`, `[x]`);
- a page-level check finds that the settled page, with open lines able to keep either side, could no longer hold as many copies of a word as all three readings contain; every settle that lowered it reopens.
Alignment overflow SHALL leave the page open. The rule SHALL only reopen lines the original rule settles, except that a complete answer C wrote at the same field, beside or below its label, may settle to the side that wrote it. No previous decision SHALL be rewritten.

#### Scenario: Two different answers beside an omission
- **WHEN** A omits a field, B writes Nej beside its label and C writes Ja on the following line
- **THEN** the line stays open in either order of A and B, even across several breaks

#### Scenario: The third reader confirms the value
- **WHEN** B alone gives Nej and C gives Nej on its own line at the same field
- **THEN** B wins, and reversing A and B still chooses Nej

#### Scenario: Repeated labels
- **WHEN** the same label appears twice, B answers the first and C the second
- **THEN** the line waits for a person who sees only A and B

#### Scenario: A form number in three places
- **WHEN** A, B and C each write `Form. 3622` at a different place
- **THEN** both lines that hold it stay open, so a person keeps it once
