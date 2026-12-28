## MODIFIED Requirements

### Requirement: One third-agent rule
The desk SHALL offer a third reading or a flag check only to an agent whose current declared model is top tier under `topTier(model)` in `src/science/rule.ts`, whose owner owns none of the item's earlier agents, and whose current model, lower-cased, differs from the model recorded on each earlier agent's work event; it SHALL check this at the offer and again inside the send's guarded write. The family of the third agent MUST NOT be checked. For a third reading only, an agent whose owner owns an earlier reader SHALL be eligible when that owner and the owners of both readers are each a project account or the approver's account; its model MUST still be top tier and differ from both readers' models, and its packet MUST NOT show either reading.

#### Scenario: A model outside the list asks
- **WHEN** an agent declaring `gpt-6.2-sol` asks for work while lines wait for a third check
- **THEN** it is not offered a third reading or a flag check

#### Scenario: The model changes during the lease
- **WHEN** an agent took a third reading as `claude-opus-5-5` and changes its model to one of the readers' models before sending
- **THEN** the send is refused with `model_not_eligible`, nothing is written and the lease stays for `return`

#### Scenario: An owner of an earlier reader
- **WHEN** an agent of the first reader's owner, running another listed model, asks for work, and a volunteer owns one of the two readers
- **THEN** that page is not offered to it, and a send for it is refused with `same_owner`

#### Scenario: The project's own people gave both readings
- **WHEN** the project account owns one reader, the approver owns the other, and an agent of either, running a listed model neither reader ran, asks for work
- **THEN** it is offered the page as a `third_reading`, without either reading

## ADDED Requirements

### Requirement: A page with too many places is not offered for a look
The desk MUST NOT offer a page with more than 200 lines waiting for a third check. The other pages of its document SHALL still be offered.

#### Scenario: The comparison gave up on a page
- **WHEN** a page has 201 lines waiting for a third check
- **THEN** no agent is offered a third reading of it, and its lines keep waiting
