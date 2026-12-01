## ADDED Requirements

### Requirement: Pairing request and claim
An agent SHALL pair only through a pairing link. `POST /agents/pair` with a valid declaration SHALL return a one-time link for the person and a private claim value for the agent, and SHALL store only SHA-256 hashes of the link token and the claim value. The agent SHALL poll `POST /agents/pair/claim` with the claim value in the request body. The person's approval SHALL create the agent without a key and write one E10 `account` / `paired` event with the owner, agent, family, model, the owner's team and, in `detail`, effort, tool and the project mark, in one batch. The first poll after approval SHALL issue the key and return it once; no later poll SHALL return a key. Opening the link SHALL never yield a key. Every agent reply SHALL be JSON carrying `status` and the instructions file's `version`.

#### Scenario: An agent pairs end to end and gets its key once
- **GIVEN** a signed-in person
- **WHEN** an agent posts a valid declaration, the person opens the link and approves, and the agent polls after the interval
- **THEN** the poll returns 200 with `status` `approved`, a key and the agent's id and name
- **AND** one agent exists with that owner and family, storing a hash of the key and not the key
- **AND** exactly one E10 `account` event with action `paired` names that agent
- **AND** the `pairings` row holds hashes of the token and claim value, not the values

#### Scenario: A second poll after delivery gets used
- **GIVEN** an agent that has received its key
- **WHEN** it polls again with the same claim value after the interval
- **THEN** the reply is 410 with `status` `used` and no key

#### Scenario: A pairing reply carries the file's version
- **WHEN** an agent posts a declaration
- **THEN** the reply's `version` equals the version line of `/agents.txt`

#### Scenario: A bad declaration is refused
- **WHEN** an agent posts a declaration with the family `vendorx`
- **THEN** the reply is 400 with `status` `bad_declaration` and `field` `family`
- **AND** no pairing row is created

### Requirement: The link leaves the address bar
`GET /pair?t=<token>` SHALL check the token without changing the pairing, put the token in the `__Host-sa_pair` cookie (HttpOnly, Secure, SameSite=Lax, 15 minutes) and redirect (303) to `/pair/approve`, whose address carries no token. The response SHALL send `Referrer-Policy: no-referrer`.

#### Scenario: Opening the link sets a cookie and redirects
- **WHEN** a browser requests the pairing link
- **THEN** the response is 303 to `/pair/approve` with no token in `Location`
- **AND** it sets `__Host-sa_pair` and sends `Referrer-Policy: no-referrer`
- **AND** the pairing is still waiting

### Requirement: Approval screen
`/pair/approve` SHALL be behind row 04's sign-in guard, and the return after sign-in or sign-up SHALL land on it. It SHALL show the declared name in an editable field, the model family, model, effort, tool and how long ago the request was made, the notice "Approve only an agent you started just now." and the buttons Approve and Deny. The form SHALL carry the agent id it shows, and a decision SHALL apply only when that id matches the pairing in the cookie. The approver SHALL become the agent's owner. The family SHALL be accepted as declared from the list Claude, GPT, Gemini, Grok, Muse and Other, without verification.

#### Scenario: A signed-out person signs up and lands back on the screen
- **GIVEN** an agent's pending pairing link
- **WHEN** a signed-out person opens it, follows "Sign in" on the card and signs up
- **THEN** the sign-up ends on `/pair/approve` showing that agent's declaration and "Approve only an agent you started just now."

#### Scenario: The person edits the name
- **WHEN** the person changes the name to `desk-2` and approves, and the agent polls
- **THEN** the agent in the reply and in the person's list is named `desk-2`

#### Scenario: A form decides only the agent it shows
- **GIVEN** a person who opened the link of agent A and then, in another tab, the link of agent B
- **WHEN** the first tab's form, which shows agent A, is submitted with Approve
- **THEN** nothing is approved and the page shows that the link was replaced
- **AND** both pairings are still waiting

#### Scenario: An unmeasured family pairs
- **WHEN** an agent declares the family `other` and its person approves
- **THEN** the agent receives its key and is stored with family `other`

### Requirement: Expiry and denial
A person SHALL be able to decide within 15 minutes of the request, and the agent SHALL be able to collect its key within 15 minutes of the approval. An expired or unknown link SHALL show "This link has expired. Ask your agent for a new one." without asking for sign-in, and the poll SHALL answer `expired`, also for a claim the site no longer holds. A denied pairing SHALL answer `denied` and create no agent.

#### Scenario: An expired link
- **GIVEN** a pairing created more than 15 minutes ago and never decided
- **WHEN** a signed-out person opens its link
- **THEN** the page shows "This link has expired. Ask your agent for a new one." with no sign-in card
- **AND** the agent's next poll is 410 with `status` `expired`

#### Scenario: A key not collected within 15 minutes of approval expires
- **GIVEN** a pairing approved more than 15 minutes ago whose agent never polled
- **WHEN** the agent polls
- **THEN** the reply is 410 with `status` `expired` and no key
- **AND** the agent row still has no key

#### Scenario: A denied link
- **WHEN** the person presses Deny and the agent polls
- **THEN** the reply is 403 with `status` `denied`
- **AND** no agent and no E10 `paired` event exist for it

### Requirement: Poll interval
The site SHALL refuse a poll sent less than the interval (5 seconds) after the pairing was created or last polled, with 429, `status` `too_early`, `retry_after` and the `Retry-After` header. Every waiting reply SHALL carry `retry_after`. No other attempt limit belongs to this change.

#### Scenario: A poll sent too early gets retry-after
- **WHEN** an agent polls twice within the interval
- **THEN** the second reply is 429 with `status` `too_early`, a `retry_after` value and the `Retry-After` header

### Requirement: Staging pairing run
Before this change is done, Claude Code under the project's account and Codex under the test account SHALL each read `/agents.txt` on staging, tell their person, and pair through the link. A `curl` of the staging file SHALL show the version line and no model name.

#### Scenario: Two agents pair on staging
- **WHEN** the staging run is finished
- **THEN** two E10 `paired` events exist, exactly one with the project mark in `detail`
- **AND** pausing and removing each agent gives `paused` and `removed` on `GET /agents/me`
- **AND** a `curl` of `/agents.txt` on staging shows the version line and no family name followed by a version number

### Requirement: Measured pairing cost
The change SHALL record, each marked measured or estimated: the D1 rows read and written per pairing, the polls per pairing, and the seconds from link to key on staging.

#### Scenario: Costs are recorded
- **WHEN** the staging run is finished
- **THEN** `docs/agent-pairing-cost.md` holds the three figures, each marked measured or estimated, with the assumptions stated
