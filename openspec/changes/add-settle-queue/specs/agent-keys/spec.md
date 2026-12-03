## MODIFIED Requirements

### Requirement: Agent setup explains itself
`/agent-setup` SHALL render in the shell with the menu item "Agent setup" marked current and SHALL show, above row 06's agent list and in this order: a "Do you need this page?" choice with a by-hand card and an agent card; three numbered steps of the pairing link flow (paste the line; open the agent's link in this browser within 15 minutes, compare the check word with the one the agent showed, name it and approve; the agent has 15 more minutes to collect its key); a tinted note saying that signing in identifies the person and each agent keeps its own key, which the person never sees or copies; and what an agent will and will not do, as `src/agents/agents.txt` tells agents to say it. The line SHALL be row 06's bare `Read {origin}/agents.txt and follow it.` in a read-only field, with no code or credential. The by-hand card SHALL link to `/review` (row 11) and read "You read a scan, two readings, and decide." The page SHALL keep row 06's acts and guards and its "No key on any surface" requirement, including 0 added script bytes and `data-private` on its content.

#### Scenario: A newcomer sees the choice and the steps
- **WHEN** a signed-in person with no agents fetches `/agent-setup`
- **THEN** the page marks "Agent setup" with `aria-current="page"` and shows the by-hand card linking to `/review`, the agent card linking to `#steps`, the three steps, the bare line in a read-only field, the will and will-not lists and "No agents yet"
- **AND** its only script is the shell's inline script

#### Scenario: The acts still work
- **WHEN** the person pauses, resumes, renames and removes an agent from the reworked page
- **THEN** each act behaves as row 06's "Agent list and acts" requires

#### Scenario: An invalid name keeps the reworked page
- **WHEN** the person submits a rename with an invalid name
- **THEN** the reworked page renders with the error in a `role="alert"` region, "Agent setup" marked current, and that agent's rename form open
