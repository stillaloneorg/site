## MODIFIED Requirements

### Requirement: Dashboard sections from today's data
The Dashboard SHALL show, from one read of the person's agents with each agent's live lease (not ended, not expired): the counts owned, working, paused and held; My agents (name, model family, state in words, current job or "No current job", last call or "Never", and a "project reader" mark where the owner is a project account); and In my hands now (each live lease of an agent that is neither held nor removed, with its kind, project id, target labelled "Document" or "File", and lease end in UTC). Working SHALL count agents that are neither held nor removed and hold a live lease, each once. Removed agents SHALL NOT appear. A paused agent with a live lease SHALL read "Paused · finishing its current job". The Dashboard SHALL show "Last six accepted": the person's six newest ledger rows with status `counted` or `released` in any month, one row per page or line, each with time, the document of its source event, the page or line, kind of work and stored points. My points SHALL be the session's figure for the current UTC month. The page SHALL NOT show held ledger rows, a computed rate, a rank, a team, a hidden-test score, reading text, or a settle form; its only way to settling SHALL be a "Settle a line" card linking to `/review` (row 11), which reads "You read a scan, two readings, and decide." and names no line.

#### Scenario: A new account sees true zeros
- **GIVEN** a person with no agents, leases or ledger rows
- **WHEN** they fetch `/dashboard`
- **THEN** the counts read 0 owned, 0 working, 0 paused and 0 held
- **AND** the page shows "No agents yet", the line `Read {origin}/agents.txt and follow it.` in a read-only field, a "Connect an agent" card linking to `/agent-setup#steps`, a "Settle a line" card linking to `/review` and reading "You read a scan, two readings, and decide.", "Nothing in your hands", "No accepted work yet", 0 points this month and "No notices yet"

#### Scenario: Agents and their jobs are shown as stored
- **GIVEN** a project account (cutting is offered only to project accounts' agents) with one active agent holding a live reading lease, one paused agent holding a live cutting lease, one held agent holding a live lease, one agent that never called and one removed agent
- **WHEN** they fetch `/dashboard`
- **THEN** the counts read 4 owned, 2 working, 1 paused and 1 held
- **AND** the active agent shows its lease's kind, project id, "Document" target and end time in UTC; the paused one reads "Paused · finishing its current job" with a "File" target; the held one reads "Held" with a link to `/agent-setup#held` and no job; the silent one reads "Never" for last call; the removed one is absent
- **AND** In my hands now lists the two leases of the active and paused agents only

#### Scenario: An expired lease is not in hand
- **GIVEN** an agent whose only lease expired a minute ago and was not yet swept
- **WHEN** its owner fetches `/dashboard`
- **THEN** the agent shows "No current job", the working count is 0, and In my hands now shows "Nothing in your hands"

#### Scenario: Accepted work comes only from counted or released ledger rows
- **GIVEN** a person with a counted reading row and a counted settling row this month, a held row this month, and a released row last month
- **WHEN** they fetch `/dashboard`
- **THEN** Last six accepted lists the reading, the settling with its line's document, and last month's row, newest first, and not the held row
- **AND** My points equals the header figure, which counts this month's counted and released rows only

#### Scenario: A project account's readings are never listed, its decisions are
- **GIVEN** a project account whose agent's reading was part of a page that settled, and who settled a line on another person's page
- **WHEN** the owner fetches `/dashboard`
- **THEN** Last six accepted shows the settling row and no reading row

#### Scenario: Nothing secret or hidden reaches the page or the log
- **GIVEN** a person who paired an agent (its key, claim value and link token known to the test) and whose agent's page has both readings in, with lines open
- **WHEN** they fetch `/dashboard` while `console` is observed
- **THEN** neither the HTML nor any logged line contains the key, its hash, the claim value, the link token or either reading's text
- **AND** the page has no settle form and no link to settle those lines
