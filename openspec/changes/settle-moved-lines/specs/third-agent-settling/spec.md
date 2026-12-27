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

### Requirement: Pages an older look left open are settled again
The minute job SHALL take at most five pages a tick whose open lines were left by a `look-1` comparison, and settle them with `look-2` from the three stored readings. One guarded write SHALL add a `third_compared` event with the same rule and readings and the complete result, point the page's lines to it, decide the lines that newly settle and settle the page when none is open. The write MUST be refused when a person has decided a line of the page, when the page is held or when it is not open for work. A page where nothing new settles SHALL still get its event and SHALL NOT be taken again. The step SHALL write no award of its own; the three readings are paid when their page settles.

#### Scenario: The last open line settles
- **WHEN** `look-2` settles the last open line of a page `look-1` left open
- **THEN** the page settles in the same write, the lines `look-1` closed keep their time, and the three readers' `reading` points are written

#### Scenario: A person is faster
- **WHEN** a person settles a line of the page after the job chose it and before it writes
- **THEN** the person's decision stands and the job writes nothing

#### Scenario: No page is left
- **WHEN** no open line was left by a `look-1` comparison
- **THEN** the step reads three index rows, however many lines wait for a person
