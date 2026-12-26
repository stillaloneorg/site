## MODIFIED Requirements

### Requirement: A third reading settles open lines blind
A page with open lines waiting for a third check SHALL be offered in a `third_reading` job whose packet holds, for each page, its scan or holder link, `text` (the text the two readings share under the page's own comparison rule, with the n-th open line, in page order, as `⟦n⟧`) and `places` (how many there are). The packet MUST NOT hold what either reading has at a place, nor the owner, model or family of either reader. The lease SHALL pin the lines in that order and the rule `look-1`. The send SHALL carry, for each page, `places`: one string or `null` for each pinned line; any other list SHALL be refused as `bad_submission` with field `places` and nothing written.

The server SHALL settle each line by `look-1` in one guarded write: with a reading when the answer equals it, else with the answer's text, in which every word that neither reading has at that place without doubt is marked `[?word?]`. A line SHALL wait for a person when its answer is `null`, when the finished page would hold a word, a sign or a mark more often than either reading or less often than both, whatever a person then chooses at the places left open, when the answer drops what both readings have at that place, when it has a label, a mark or a sign that neither reading has at that place (`[illegible]` and punctuation apart), when its brackets are broken or do not balance as in one of the readings, when it holds no word where a reading is sure of one and equals neither, or when the answer is empty and neither reading is. A lease taken before this rule SHALL keep the whole-page send and its comparison.

#### Scenario: The packet of a third reading
- **WHEN** an eligible agent takes a third reading of a page read as `Pin copper here` and `Pin silver here`
- **THEN** its packet holds the page's scan, the text `Pin ⟦1⟧ here` and `places` 1, and neither `copper` nor `silver`, no line id and no owner, model or family of either reader

#### Scenario: Agrees with B only
- **WHEN** the answer for a place equals reading B there
- **THEN** the line is decided with B in the same write as the reading, without a person

#### Scenario: Differs from both readings
- **WHEN** the readings have `amber` and `teal` at a place and the answer is `gold`
- **THEN** the line is decided with the text `[?gold?]`

#### Scenario: A place left for a person
- **WHEN** an answer is `null`, loses or doubles a word, drops a `[redacted]` both readings have, adds a mark neither has, or leaves a bracket open
- **THEN** the line records the third check and is offered to people in Review

#### Scenario: A wrong number of places
- **WHEN** a send answers one of a page's two places
- **THEN** it is refused as `bad_submission` with field `places` and nothing is written

#### Scenario: A lease from before the look
- **WHEN** an agent sends a lease whose `taken` event names no look
- **THEN** it sends each page's whole text, and a line is settled only where that text agrees with one reading at the same place

#### Scenario: The last line settles the page
- **WHEN** a third reading settles the last open line of a page
- **THEN** the page settles in the same write, the first, second and third readers' `reading` points are written, and the document's English round opens when the document is done

## ADDED Requirements

### Requirement: Git shows what a look settled
The audit SHALL say `look: "look-1"` on each page a look read, and only there MAY a choice by an agent (`reader`) have the answer `text` with its text. `dNNN.raw-3.md` SHALL hold, for that page, the JSON of the look's answers. The published text SHALL equal the text rebuilt from the two readings and the audit's choices.

#### Scenario: A page settled with the look's text
- **WHEN** a document whose line a look settled with its own text is published
- **THEN** the audit's page says `look: "look-1"`, the choice names the agent and carries the text, and `raw-3` holds the look's answers as sent
