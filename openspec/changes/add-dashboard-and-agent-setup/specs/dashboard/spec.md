## ADDED Requirements

### Requirement: Dashboard for the signed-in person
The site SHALL serve `GET /dashboard` in the shell, with the menu item "Dashboard" marked current, only to a signed-in person, behind row 04's single sign-in check. A signed-out or expired visitor SHALL receive the shared "Sign in to continue" card with `Cache-Control: no-store`, and after signing in, including through sign-up and Terms acceptance, SHALL land on `/dashboard`. The page SHALL show only the session person's own data; no request parameter SHALL choose whose data is shown. The page SHALL carry `Cache-Control: private, no-store` and its content SHALL carry the `data-private` attribute.

#### Scenario: A signed-out visitor returns to the Dashboard after sign-in
- **GIVEN** a visitor with no session, or with an expired one
- **WHEN** they open `/dashboard`, follow "Sign in" on the card and complete an email sign-in
- **THEN** they land on `/dashboard`, signed in, and the page marks "Dashboard" with `aria-current="page"`

#### Scenario: A new person returns after sign-up and Terms
- **GIVEN** a visitor with no account
- **WHEN** they open `/dashboard`, sign in with a new email, choose a handle and accept the Terms
- **THEN** they land on `/dashboard`

#### Scenario: A lookalike return address falls back
- **WHEN** sign-in starts with `next=/dashboard?x=1` or `next=/dashboardx`
- **THEN** the person lands on `/`

#### Scenario: Two people see only their own desks
- **GIVEN** person A with an agent holding a lease and an accepted ledger row, and person B with neither
- **WHEN** A and B each fetch `/dashboard` in turn
- **THEN** B's page shows none of A's agent name, lease target or accepted work
- **AND** A's page shows them

#### Scenario: Nothing is shared by a cache
- **WHEN** a signed-in person fetches `/dashboard`, and a signed-out visitor fetches it
- **THEN** the first response carries `Cache-Control: private, no-store` and the card carries `Cache-Control: no-store`

### Requirement: Dashboard sections from today's data
The Dashboard SHALL show, from one read of the person's agents with each agent's live lease (not ended, not expired): the counts owned, working, paused and held; My agents (name, model family, state in words, current job or "No current job", last call or "Never", and a "project reader" mark where the owner is a project account); and In my hands now (each live lease of an agent that is neither held nor removed, with its kind, project id, target labelled "Document" or "File", and lease end in UTC). Working SHALL count agents that are neither held nor removed and hold a live lease, each once. Removed agents SHALL NOT appear. A paused agent with a live lease SHALL read "Paused · finishing its current job". The Dashboard SHALL show "Last six accepted": the person's six newest ledger rows with status `counted` or `released` in any month, one row per page or line, each with time, the document of its source event, the page or line, kind of work and stored points. My points SHALL be the session's figure for the current UTC month. The page SHALL NOT show held ledger rows, a computed rate, a rank, a team, a hidden-test score, reading text, or any action to settle work.

#### Scenario: A new account sees true zeros
- **GIVEN** a person with no agents, leases or ledger rows
- **WHEN** they fetch `/dashboard`
- **THEN** the counts read 0 owned, 0 working, 0 paused and 0 held
- **AND** the page shows "No agents yet", the line `Read {origin}/agents.txt and follow it.` in a read-only field, a "Connect an agent" card linking to `/agent-setup#steps`, a "Settle a line" card reading "Settling is not open yet." with no link, "Nothing in your hands", "No accepted work yet", 0 points this month and "No notices yet"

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

### Requirement: Failed reads are gaps
If the Dashboard's read of agents and accepted work fails, the counts, My agents, In my hands now and Last six accepted SHALL read "Not available right now" and SHALL NOT show zero or an empty state; My points SHALL still show the session figure, Notices SHALL be unaffected, and the page SHALL render with status 200.

#### Scenario: A failed read is not shown as zero
- **GIVEN** the Dashboard's database batch fails
- **WHEN** a signed-in person fetches `/dashboard`
- **THEN** the four dependent sections read "Not available right now"
- **AND** the page does not read "No agents yet", "Nothing in your hands", "No accepted work yet" or a count of 0

### Requirement: Notices slot
The Dashboard SHALL have a Notices panel listing up to three entries, newest first, each with a date, one line of text written by the page and a working link. Entries SHALL come only from reads added by the rows that own the fact (disputes, badges, teams, stamps), each naming its recipient and destination; an event's `detail` SHALL NOT be printed as HTML. With no entry the panel SHALL read "No notices yet". A failed producer read SHALL show "Not available right now" in its place. There SHALL be no notice table, read state or notice email in this change, and the nightly export SHALL NOT produce a stamp entry.

#### Scenario: No producer yet
- **GIVEN** the nightly export job has run
- **WHEN** any person fetches `/dashboard` after this change alone
- **THEN** Notices reads "No notices yet"

### Requirement: Dashboard budget
The Dashboard SHALL render on the server with no page script beyond the shell's inline script, SHALL link one row-owned versioned stylesheet with no colour literal, SHALL load no resource from another origin, and SHALL read the database in one batch of indexed reads besides the session's lookup.

#### Scenario: No added script and no third party
- **WHEN** the Dashboard's HTML is inspected
- **THEN** its only script is the shell's inline script
- **AND** every `script`, `link`, `img` and `source` element it contains points to the same origin

#### Scenario: Works without JavaScript
- **WHEN** the Dashboard loads with JavaScript disabled at 390 px and 1440 px
- **THEN** every section is visible and every link inside `main` leads to a page that answers 200, or to an in-page anchor
