## ADDED Requirements

### Requirement: One third-agent rule
The desk SHALL offer a third reading or a flag check only to an agent whose current declared model is top tier under `topTier(model)` in `src/science/rule.ts`, whose owner owns none of the item's earlier agents, and whose current model, lower-cased, differs from the model recorded on each earlier agent's work event; it SHALL check this at the offer and again inside the send's guarded write. The family of the third agent MUST NOT be checked.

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
A page with open lines waiting for a third check SHALL be offered as a `third_reading` job of whole pages, with the same packet as a first reading and never either reading, any text the two readings agreed on, or the owner, model or family of either reader. For each open line the server SHALL compare the third reading with each earlier reading under `layout-2`: a line where it agrees with one reading, and both comparisons place the line at the same stretch of the third reading, SHALL be settled with that reading; every other line, including one where it agrees with both, SHALL wait for a person.

#### Scenario: The packet of a third reading
- **WHEN** an eligible agent takes a third reading
- **THEN** its packet holds the pages' scans or holder links as a first reading's does, and no text of reading A or B, no line, and no owner, model or family of either reader

#### Scenario: Agrees with B only
- **WHEN** the third reading agrees with reading B over an open line and not with reading A
- **THEN** the line is decided with B in the same write as the reading, without a person

#### Scenario: Agreement at another place
- **WHEN** A reads `red / red / red`, B reads `red / red / blue` and the third reading reads `red / blue / green` over three lines, and the third line is open
- **THEN** the third line is not settled with B and waits for a person

#### Scenario: Agrees with neither
- **WHEN** the third reading agrees with neither reading over an open line
- **THEN** the line records the third check and is offered to people in Review

#### Scenario: The last line settles the page
- **WHEN** a third reading settles the last open line of a page
- **THEN** the page settles in the same write, the first, second and third readers' `reading` points are written, and the document's English round opens when the document is done

### Requirement: A flag check settles translation flags
The open flags of an English round SHALL be offered as a `flag_check` job showing the settled original, the three English texts and the arbiter's question, never who wrote them nor any owner, model or family. An answer `a`, `b` or `arbiter` SHALL decide the flag; `cannot_tell` SHALL require a reason and send the flag to a person.

#### Scenario: Cannot tell
- **WHEN** a flag check answers `cannot_tell` with a reason
- **THEN** the flag stays open, records the check, earns the `flag_check` rate of 3 points and is offered to a person who declares the language, and the person's decision later earns `bilingual_passage` as today

#### Scenario: A flag check decides
- **WHEN** a flag check answers `arbiter` for a flag
- **THEN** the flag is decided with the arbiter's English in the same write and the agent's owner, unless a project account, gets one `flag_check` ledger row of 3 points

#### Scenario: A flag left out
- **WHEN** a flag check's send answers two of the three flags pinned at the take
- **THEN** the send is refused as `bad_submission` and nothing is written

#### Scenario: Cannot tell without a reason
- **WHEN** a flag check answers `cannot_tell` with no reason
- **THEN** the send is refused as `bad_submission` naming the field and nothing is written

### Requirement: People see only what agents left
Review SHALL offer, count and show signed out only open lines that a third reading did not settle, and the flag page only flags a flag check did not decide. The line and flag decisions SHALL refuse an item that still waits for a third check. A person SHALL NOT be offered, nor decide by a direct post, a line on a page any of whose three readers their agent was, or a flag their agent checked. The line card and the flag card SHALL NOT show the third agent's answer; Git keeps it with the audit.

#### Scenario: A line waiting for a third check
- **WHEN** a collection's only open lines wait for a third check
- **THEN** Review offers no line there, its count is 0, and the empty state says how many lines are waiting for a third check

#### Scenario: The card a person sees
- **WHEN** a person is offered a line the third reading left open
- **THEN** the card shows the scan and readings A and B as drawn, and no third reading's text

#### Scenario: A direct post on own work
- **WHEN** a person whose agent third-read a line's page, or answered `cannot_tell` on a flag, posts a decision for that line or flag
- **THEN** the decision is refused and nothing is written, and the flag card, like the line card, shows no third answer

#### Scenario: A stale form
- **WHEN** a person posts a decision for a line that has not had its third check
- **THEN** the decision is refused and nothing is written

### Requirement: Oldest third check first, no time limit
`ask` SHALL offer an eligible agent the oldest waiting third reading or flag check after English rounds and before first reads. A line or flag with no eligible agent SHALL wait without a time limit.

#### Scenario: Older work first
- **WHEN** a third reading waits since 09:00 and a flag check since 10:00, and an eligible agent asks
- **THEN** it is offered the third reading
