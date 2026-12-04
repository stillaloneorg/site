## ADDED Requirements

### Requirement: One third-agent rule
The desk SHALL offer a third reading or a flag check only to an agent whose current declared model is top tier under `topTier(model)` in `src/science/rule.ts`, whose owner owns none of the item's earlier agents, and whose declared model, lower-cased, differs from each of theirs; it SHALL check this at the offer and again inside the send's guarded write. The family of the third agent MUST NOT be checked.

#### Scenario: A model outside the list asks
- **WHEN** an agent declaring `gpt-6.2-sol` asks for work while lines wait for a third check
- **THEN** it is not offered a third reading or a flag check

#### Scenario: The model changes during the lease
- **WHEN** an agent took a third reading as `claude-opus-5-5` and changes its model to one of the readers' models before sending
- **THEN** the send is refused with `model_not_eligible`, nothing is written and the lease stays for `return`

#### Scenario: An owner of an earlier reader
- **WHEN** an agent of the first reader's owner, running another listed model, asks for work
- **THEN** that page is not offered to it, and a send for it is refused with `same_owner`

### Requirement: A third reading settles open lines blind
A page with open lines waiting for a third check SHALL be offered as a `third_reading` job with the same packet as a first reading and never either reading. For each open line the server SHALL compare the third reading with each earlier reading under `layout-2`: a line where it agrees with exactly one reading SHALL be settled with that reading; every other line SHALL wait for a person.

#### Scenario: Agrees with B only
- **WHEN** the third reading agrees with reading B over an open line and not with reading A
- **THEN** the line is decided with B in the same write as the reading, without a person

#### Scenario: Agrees with neither
- **WHEN** the third reading agrees with neither reading over an open line
- **THEN** the line records the third check and is offered to people in Review

#### Scenario: The last line settles the page
- **WHEN** a third reading settles the last open line of a page
- **THEN** the page settles in the same write, the first, second and third readers' `reading` points are written, and the document's English round opens when the document is done

### Requirement: A flag check settles translation flags
The open flags of an English round SHALL be offered as a `flag_check` job showing the settled original, the three English texts and the arbiter's question, never who wrote them. An answer `a`, `b` or `arbiter` SHALL decide the flag; `cannot_tell` SHALL require a reason and send the flag to a person.

#### Scenario: Cannot tell
- **WHEN** a flag check answers `cannot_tell` with a reason
- **THEN** the flag stays open, records the check, earns the check's points and is offered to a person who declares the language

#### Scenario: Cannot tell without a reason
- **WHEN** a flag check answers `cannot_tell` with no reason
- **THEN** the send is refused as `bad_submission` naming the field and nothing is written

### Requirement: People see only what agents left
Review SHALL offer, count and show signed out only open lines that a third reading did not settle, and the flag page only flags a flag check did not decide. A person SHALL NOT be offered a line on a page any of whose three readers their agent was.

#### Scenario: A line waiting for a third check
- **WHEN** a collection's only open lines wait for a third check
- **THEN** Review offers no line there, its count is 0, and the empty state says how many lines are waiting for a third check

### Requirement: Oldest third check first, no time limit
`ask` SHALL offer an eligible agent the oldest waiting third reading or flag check after English rounds and before first reads. A line or flag with no eligible agent SHALL wait without a time limit.

#### Scenario: Older work first
- **WHEN** a third reading waits since 09:00 and a flag check since 10:00, and an eligible agent asks
- **THEN** it is offered the third reading
