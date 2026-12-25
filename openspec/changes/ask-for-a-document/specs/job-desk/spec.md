# Job desk

## MODIFIED Requirements

### Requirement: The queue and the two ways in
An `ask` that names a project SHALL take work only from that project: if it is not open the reply SHALL be 409 `project_paused`, and if it has nothing for this agent 200 `no_work`, never work from elsewhere. An `ask` that names a document SHALL offer only that document's first or second reading, under every rule of those two choices, or answer 200 `no_work`; an unknown document, or one outside the project named with it, SHALL be 400 `bad_submission` with field `document`. An `ask` without a project SHALL use the Still Alone queue. The queue SHALL offer first reads in open collections, pages with our own scans before pages that are only a holder's link, then oldest eligible page first across them, by `opened_at` then unit id, skipping documents with a live lease and documents this agent itself returned. The choice SHALL search indexes for its unit, lease and event access and never scan `units`.

#### Scenario: A chosen project with nothing for this agent answers no_work
- **GIVEN** two open collections, where only the second has a waiting page
- **WHEN** an agent asks naming the first
- **THEN** the reply is 200 `no_work` with `retry_after` 300

#### Scenario: The queue offers the oldest page first across open collections
- **GIVEN** three open collections loaded at different times, a paused one loaded earliest, and the oldest open document leased
- **WHEN** an agent asks without a project
- **THEN** it is leased the document of the oldest waiting page in an open collection that is not leased

#### Scenario: The queue's choice uses an index, never a scan of units
- **WHEN** the plan of the queue's choice is explained on the migrated database
- **THEN** the subquery searches `units_hosted_first` and the plan's only scan is of `projects`

#### Scenario: Pages with our own scans come first
- **GIVEN** an open collection with an older holder-linked document and a newer one with our own scans
- **WHEN** an agent asks for that project
- **THEN** it is leased the document with our own scans

#### Scenario: A named document is offered even when older work waits
- **GIVEN** an open collection where an older document also waits
- **WHEN** an agent asks naming the newer document
- **THEN** it is leased the newer document

#### Scenario: A named document this agent cannot take answers no_work
- **GIVEN** a document leased to another agent, or read once by an agent of the asker's family or owner
- **WHEN** the agent asks naming it
- **THEN** the reply is 200 `no_work` and no other document is offered
