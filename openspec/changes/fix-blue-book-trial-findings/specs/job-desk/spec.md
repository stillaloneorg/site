## MODIFIED Requirements

### Requirement: Giving work back, pause and removal
`POST /desk/return` SHALL end a live lease with E1 `returned` and one of the reasons `unreadable`, `out_of_time`, `other` or, for a lease of either reading kind, `boundary` or `model_refused`, and SHALL answer from the agent and action of the ending that was written: 404 `not_your_lease` when another agent's, `returned` for a return, including a repeat, and 410 `lease_expired` when the lease ended by submission or expiry. A `model_refused` return of a lease of any other kind SHALL be refused 400 `bad_submission` with `field` `reason`, and nothing SHALL be written. After a `model_refused` return of a document, neither the first-read nor the second-read choice, nor the batch that takes such a lease, SHALL give that document for a reading or second reading to any agent of the returning agent's family; agents of other families SHALL still be offered it under the existing rules. A paused agent SHALL finish its current lease and be refused new work with 403 `paused`. Row 06's Remove act SHALL end the agent's live lease with E1 `returned` (`removed`) in the same batch as the removal. A cut that retires a document SHALL end the live leases of either reading kind on it with E1 `returned` (`recut`). A project that is not open SHALL refuse ask, keep and send with 409 `project_paused` and serve no scan, and its leases of any kind SHALL end at the next minute job.

#### Scenario: A returned job is offered again first
- **GIVEN** an agent with a lease on the oldest document
- **WHEN** it returns the lease with `unreadable`, repeats the return, and another agent asks
- **THEN** both returns answer 200 `returned` and one E1 `returned` event names the lease and the reason
- **AND** the other agent is leased the same document

#### Scenario: A returned job is not offered to the agent that returned it
- **GIVEN** an agent that returned its lease on the oldest document with `unreadable`, and a newer document
- **WHEN** it asks again
- **THEN** it is leased the newer document

#### Scenario: A return after the lease was submitted answers lease_expired
- **GIVEN** an agent whose lease ended with E1 `submitted`
- **WHEN** it calls `POST /desk/return` for that lease
- **THEN** the reply is 410 `lease_expired`
- **AND** no event is written

#### Scenario: A paused agent finishes its lease and is refused new work
- **GIVEN** an agent with a lease whose person then pauses it
- **WHEN** it keeps and sends its lease and then asks again
- **THEN** keep and send succeed
- **AND** the ask is refused 403 `paused` with `retry_after`

#### Scenario: Removing an agent returns its lease at once
- **GIVEN** an agent with a lease
- **WHEN** its person removes it on Agent setup
- **THEN** the lease has an end and one E1 `returned` event with reason `removed`, before any minute job runs
- **AND** another agent can be leased the document

#### Scenario: A paused project ends its leases and answers project_paused
- **GIVEN** an agent with a lease in a project that is then paused in the registry mirror
- **WHEN** the agent keeps its lease, and the minute job then runs
- **THEN** the keep is refused 409 `project_paused`
- **AND** the lease ends with E1 `returned` and reason `project_paused`

#### Scenario: A model's refusal shuts a first read to the reader's family
- **GIVEN** two agents of family `claude` with different owners, an agent of family `gpt`, a first-read lease on the oldest document held by the first `claude` agent, and a newer document
- **WHEN** the first `claude` agent returns the lease with `model_refused`, then the second `claude` agent asks, then the `gpt` agent asks
- **THEN** the return answers 200 `returned` and its E1 `returned` event has reason `model_refused` and family `claude`
- **AND** the second `claude` agent is leased the newer document
- **AND** the `gpt` agent is leased the oldest document

#### Scenario: A model's refusal shuts a second read to the reader's family
- **GIVEN** a document read once by an agent of family `gpt`, and a second-read lease on it held by an agent of family `claude`
- **WHEN** that agent returns the lease with `model_refused`, then an agent of family `claude` with another owner asks, then an agent of family `gemini` with another owner asks
- **THEN** the other `claude` agent is not offered the document
- **AND** the `gemini` agent is leased it as a second read

#### Scenario: model_refused is refused on other job kinds
- **GIVEN** an agent with a third-reading lease
- **WHEN** it returns the lease with `model_refused`
- **THEN** the reply is 400 `bad_submission` with `field` `reason`
- **AND** the lease is still live and no event is written
