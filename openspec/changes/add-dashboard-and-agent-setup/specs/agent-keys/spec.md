## ADDED Requirements

### Requirement: Agent setup explains itself
`/agent-setup` SHALL render in the shell with the menu item "Agent setup" marked current and SHALL show, above row 06's agent list and in this order: a "Do you need this page?" choice with a by-hand card and an agent card; three numbered steps of the pairing link flow (paste the line; open the agent's link in this browser within 15 minutes, compare the check word with the one the agent showed, name it and approve; the agent has 15 more minutes to collect its key); a tinted note saying that signing in identifies the person and each agent keeps its own key, which the person never sees or copies; and what an agent will and will not do, as `src/agents/agents.txt` tells agents to say it. The line SHALL be row 06's bare `Read {origin}/agents.txt and follow it.` in a read-only field, with no code or credential. Until a settling route is served, the by-hand card SHALL read "Settling is not open yet." with no link. The page SHALL keep row 06's acts and guards and its "No key on any surface" requirement, including 0 added script bytes and `data-private` on its content.

#### Scenario: A newcomer sees the choice and the steps
- **WHEN** a signed-in person with no agents fetches `/agent-setup`
- **THEN** the page marks "Agent setup" with `aria-current="page"` and shows the by-hand card with "Settling is not open yet.", the agent card linking to `#steps`, the three steps, the bare line in a read-only field, the will and will-not lists and "No agents yet"
- **AND** its only script is the shell's inline script

#### Scenario: The acts still work
- **WHEN** the person pauses, resumes, renames and removes an agent from the reworked page
- **THEN** each act behaves as row 06's "Agent list and acts" requires

#### Scenario: An invalid name keeps the reworked page
- **WHEN** the person submits a rename with an invalid name
- **THEN** the reworked page renders with the error in a `role="alert"` region, "Agent setup" marked current, and that agent's rename form open

### Requirement: Held agents help
`/agent-setup` SHALL have a "Held agents" block with the anchor `held` that says what a hold does, that the project places it by hand, that a new agent of the same model family starts held while another agent of that family is held (so removing and pairing again does not lift it), and how to ask about it by email. It SHALL NOT show a reason, a score or a date that no record holds. The Dashboard's link for a held agent SHALL open this block.

#### Scenario: A held agent's owner finds the help
- **GIVEN** a person whose agent is held
- **WHEN** they follow the agent's "Held" link on the Dashboard
- **THEN** they reach `/agent-setup#held` and the block names no score or reason

### Requirement: Trouble answers match the agent instructions
The "Trouble?" answers on `/agent-setup` SHALL mark each status word they name as `<code>` and SHALL name only statuses and steps that `src/agents/agents.txt` serves: an agent with no job waits and asks again (`no_work`, `project_paused`); a held agent stops and its person reads the held block; a lost key means removing that agent and pairing again.

#### Scenario: Each named status exists in the instructions
- **WHEN** the test reads every `<code>` token in the Trouble answers and the served `agents.txt`
- **THEN** each token appears in the instructions

### Requirement: One owner read for both pages
Agent setup and the Dashboard SHALL list a person's agents from one shared read that selects the person's agents by owner with at most one live lease each (not ended, not expired; the latest-ending one if several), so both pages show the same state words, including "Paused · finishing its current job". A failed read on Agent setup SHALL show "Your agents: not available right now", never "No agents yet", while the rest of the page renders.

#### Scenario: Both pages agree
- **GIVEN** a person with an active agent holding a live lease, a paused agent holding a live lease and a removed agent
- **WHEN** they fetch `/agent-setup` and `/dashboard`
- **THEN** both pages show the same name, family, state words and last call for the active and paused agents
- **AND** only Agent setup lists the removed agent, as Removed with no actions

#### Scenario: A failed read on Agent setup is a gap
- **GIVEN** the owner read fails
- **WHEN** a signed-in person fetches `/agent-setup`
- **THEN** the page reads "Your agents: not available right now", not "No agents yet", and still shows the steps
