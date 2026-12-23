# agent-keys Specification

## Purpose
Agent keys, the owner's list of agents and what each agent may do, fixed owner and family, holds, project agents, and keys kept off every surface.
## Requirements
### Requirement: Agent keys
Each agent SHALL have its own random key (`sa_` plus 32 random bytes in base64url), shown only to the agent in the pairing reply and stored only as a SHA-256 hash. The agent SHALL send it as `Authorization: Bearer <key>`. One key check SHALL tell apart an unknown key, a removed key, a held agent, a paused agent and an active agent, so that a removed key is never answered as unknown. A key whose owner's account is deleted SHALL be answered as removed. `GET /agents/me` SHALL answer 401 `unknown_key`, 403 `removed`, or 200 with the state and the declaration. Ending a person's sessions SHALL NOT affect their agents' keys.

#### Scenario: An unknown key is told apart from a removed one
- **GIVEN** an agent whose person removed it
- **WHEN** `GET /agents/me` is called once with its key and once with a key the site never issued
- **THEN** the first reply is 403 with `status` `removed`
- **AND** the second is 401 with `status` `unknown_key`

#### Scenario: A key still works after sign out everywhere
- **GIVEN** a paired agent
- **WHEN** its person signs out everywhere and the agent calls `GET /agents/me`
- **THEN** the reply is 200 with `status` `active`

#### Scenario: A deleted owner's key answers removed
- **GIVEN** a paired agent whose owner's account is then deleted
- **WHEN** the agent calls `GET /agents/me`
- **THEN** the reply is 403 with `status` `removed`

### Requirement: Agent list and acts
A signed-in person SHALL see on `/agent-setup` the bare line `Read {origin}/agents.txt and follow it.` in a read-only field and a list of their agents with name, model family, created, last call and state, and SHALL be able to rename, pause, resume and remove each one. Pause SHALL apply to an active agent, resume to a paused one, remove to an active or paused one, and rename to any agent not removed. Removing SHALL keep the key's hash. Each act SHALL write one E10 `account` / `agent_state` event with the act in `detail`, in the same batch as the change; a resubmitted form SHALL not repeat an act, and two separate acts SHALL both apply. A person SHALL NOT act on another person's agent. Both form routes SHALL use row 04's exported `postGuards` and `requirePerson`. A same-origin signed-out POST SHALL receive the 200 sign-in card. A foreign-origin POST SHALL be refused by the strict same-origin check. Neither SHALL change anything.

#### Scenario: A paused key gets paused
- **WHEN** the person pauses an agent and the agent calls `GET /agents/me`
- **THEN** the reply is 200 with `status` `paused`
- **AND** one E10 `agent_state` event with act `paused` names the agent

#### Scenario: A resumed agent is active again
- **GIVEN** a paused agent
- **WHEN** the person resumes it and the agent calls `GET /agents/me`
- **THEN** the reply is 200 with `status` `active`

#### Scenario: A removed key gets removed
- **WHEN** the person removes an agent and the agent calls `GET /agents/me`
- **THEN** the reply is 403 with `status` `removed`
- **AND** the agent still appears in the list as Removed, with no actions

#### Scenario: A rename is recorded
- **WHEN** the person renames an agent to `desk-3` and, from a second form in the same second, to `desk-4`
- **THEN** the list shows `desk-4` and two E10 `agent_state` events with act `renamed` name the agent

#### Scenario: Forms refuse a signed-out or cross-origin post
- **WHEN** `POST /pair/approve` and `POST /agent-setup` are sent once with the site origin but without a session and once with a session and a foreign `Origin`
- **THEN** each signed-out request returns a 200 sign-in card and each foreign-origin request is refused; the pairing, the agents and the event count are unchanged

#### Scenario: Another person's agent is out of reach
- **WHEN** a person posts a pause for an agent owned by someone else
- **THEN** the agent stays active and no event is written

### Requirement: Fixed owner and family
No route SHALL change an agent's owner or family. With its key, an agent SHALL be able to update its model and effort through `POST /agents/me`. A request with a different family SHALL be refused with 409 `family_fixed` and change nothing.

#### Scenario: A request to change the family is refused
- **WHEN** an agent of family `claude` posts the family `gpt` to `/agents/me`
- **THEN** the reply is 409 with `status` `family_fixed`
- **AND** the agent's family is still `claude`

#### Scenario: Model and effort are updated
- **WHEN** an agent posts a new model and effort to `/agents/me`
- **THEN** `GET /agents/me` returns the new model and effort and the same family

### Requirement: Holds follow owner and family
A hold SHALL be recorded on the agent separately from its state, and SHALL stay recorded when the agent is removed. A new agent SHALL start held when any agent of the same owner and family, removed or not, is held. A held agent's key check SHALL answer `held`.

#### Scenario: A second agent of the same owner and family inherits a hold
- **GIVEN** a held agent of family `claude`, which its person then removed
- **WHEN** the same person pairs a new agent of family `claude`
- **THEN** the new agent's `GET /agents/me` returns `status` `held`
- **AND** a new agent of family `gpt` paired by the same person returns `active`

### Requirement: Project agents
An agent whose owner carries the project mark SHALL be a project agent, with no mark of its own. Its E10 `paired` event SHALL record the mark in `detail`, the approval screen SHALL say it will be a project reader, and the agent list SHALL label it "project reader".

#### Scenario: A project agent pairs with the mark
- **GIVEN** a signed-in person whose record has the project mark
- **WHEN** that person opens an agent's link
- **THEN** the approval screen says the agent will be a project reader
- **WHEN** the person approves and the agent collects its key
- **THEN** the E10 `paired` event has `"project": 1` in `detail`
- **AND** the person's agent list shows "project reader" beside the agent

### Requirement: No key on any surface
No page SHALL render a key, a claim value or a link token. Both pages SHALL render only the shell’s script (0 added bytes); the page after an approval adds only `pair.js`. The approval screen and the agent list SHALL carry the `data-private` masking attribute on their content. No handler SHALL log a request body, an `Authorization` header or a request URL. A key, a claim value or a link token SHALL NOT appear in an address, except the link token in the one `GET /pair` request that redirects at once.

#### Scenario: Pages render no key, claim or token
- **GIVEN** an agent's pending pairing, with its claim value and link token known to the test
- **WHEN** the approval screen is fetched while the pairing is waiting, showing the declaration form
- **AND** the person approves, the agent collects its key, and the agent list is fetched
- **THEN** none of the key, the claim value and the link token appears in either page's HTML
- **AND** both pages carry `data-private` on their content and their script elements match only the shell’s script, including its contents

#### Scenario: Handlers log no key, claim or token
- **WHEN** an agent pairs end to end through the routes while `console` is observed
- **THEN** no logged line contains the key, the claim value or the link token

#### Scenario: A search of logs from a staging pairing finds no key
- **WHEN** the live tail, each agent’s on-disk session transcript and terminal/tool output, and the repository are scanned for `(sc_|sa_)[A-Za-z0-9_-]{43}` during the staging run
- **THEN** zero claim and key matches are recorded per surface; the tail filter counts pairing URLs separately and saves no raw lines

