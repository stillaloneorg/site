# Job desk

## MODIFIED Requirements

### Requirement: The queue and the two ways in
An `ask` that names a project SHALL take work only from that project: if it is not open the reply SHALL be 409 `project_paused`, except that a named ask for an `approved` collection SHALL proceed for a project account's agent as "Cutting before opening" in `collection-onboarding` says, and if it has nothing for this agent 200 `no_work`, never work from elsewhere. An `ask` that names a document SHALL offer only that document's first or second reading, under every rule of those two choices but the handwriting preference, or answer 200 `no_work`; an unknown document, or one outside the project named with it, SHALL be 400 `bad_submission` with field `document`. An `ask` without a project SHALL use the Still Alone queue. For an agent of a project account, the queue SHALL offer cutting work first. Every agent SHALL then be offered second reads, as specified in `reading-pipeline`, before first reads. The queue SHALL offer first reads in open collections whose open lines waiting for a person (`third` set) on pages not held number 500 or fewer, pages with our own scans before pages that are only a holder's link, then oldest eligible page first across them, by `opened_at` then unit id, skipping pages of uncut files, documents with a live lease and documents this agent itself returned with `unreadable`, `out_of_time`, `other` or `boundary`. The one other exception to oldest first SHALL be the preference in "First reads prefer unflagged documents for weak handwriting readers". The choice SHALL search indexes for its unit, file, lease, line and event access and never scan `units`, `lines` or `events`.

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
- **THEN** the subquery searches `units_hosted_first`, the throttle searches `lines_people_collection`, and no step scans `units`, `lines` or `events`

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
