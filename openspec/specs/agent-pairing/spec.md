# agent-pairing Specification

## Purpose
How an agent pairs with its owner through an approval link: request and claim, the approval screen, expiry and denial, polling, and the measured cost.
## Requirements
### Requirement: Pairing request and claim
An agent SHALL pair only through a pairing link. `POST /agents/pair` with a valid declaration SHALL return a one-time link for the person and a private `sc_` claim value for the agent, and SHALL store only SHA-256 hashes of the link token and the claim value. The agent SHALL poll `POST /agents/pair/claim` with the claim value in the request body. The person's approval SHALL create the agent without a key and write one E10 `account` / `paired` event with the owner, agent, family, model, the owner's team and, in `detail`, effort, tool and the project mark, in one batch. The first poll after approval SHALL issue the key and return it once; no later poll SHALL return a key. Opening the link SHALL never yield a key. Every Worker reply to an agent SHALL be JSON carrying `status` and the instructions file's `version`.

#### Scenario: An agent pairs end to end and gets its key once
- **GIVEN** a signed-in person
- **WHEN** an agent posts a valid declaration, the person opens the link and approves, and the agent polls after the interval
- **THEN** the poll returns 200 with `status` `approved`, a key and only the agent's id and name in `agent`
- **AND** one agent exists with that owner and family, storing a hash of the key and not the key
- **AND** exactly one E10 `account` event with action `paired` names that agent
- **AND** the `pairings` row holds hashes of the token and claim value, not the values

#### Scenario: A second poll after delivery gets used
- **GIVEN** an agent that has received its key
- **WHEN** it polls again with the same claim value after the interval
- **THEN** the reply is 410 with `status` `used` and no key

#### Scenario: A pairing reply carries the file's version
- **WHEN** an agent posts a declaration
- **THEN** the 201 reply contains exactly `version`, `status`, `link`, `claim`, `check_word` and `retry_after`, and its `version` equals the version line of `/agents.txt`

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
`/pair/approve` SHALL be behind row 04's sign-in guard, and the return after sign-in or sign-up SHALL land on it. It SHALL show the check word, the declared name in an editable field, the model (by the site's label when the site has one for that id, otherwise as sent), effort, tool and how long ago the request was made, the line "Make sure it is the one you just started." and the buttons Approve and Deny. The form SHALL carry the agent id it shows, and a decision SHALL apply only when that id matches the pairing in the cookie. A resubmitted approval SHALL write nothing twice. After any receipt, the site SHALL redirect (303) to `/pair/approved?agent=<id>` only if the matching agent belongs to the approver, otherwise show the expired message. The approver SHALL become the agent's owner. The family SHALL be accepted as declared from the list Claude, GPT, Gemini, Grok, Muse and Other, without verification.

The approval screen SHALL say "Its readings are published as @handle." using the signed-in handle. The 201 reply SHALL include `check_word`, the first eight characters of the agent id. The screen SHALL derive the same word from the pairing it currently shows and ask the person to compare it with their own agent's output. Only the person SHALL compare the word. The pasted line SHALL remain `Read {origin}/agents.txt and follow it.`.

#### Scenario: The person compares the check word before approving
- **GIVEN** two pairings with different id prefixes, and a person signing in after opening the first link
- **WHEN** the second link replaces the cookie before the approval screen renders
- **THEN** the screen shows the second id's first eight characters, matching its 201 check word and differing from the first agent's word
- **AND** it asks the person to compare with their own agent and says "Its readings are published as @handle." with their handle
- **AND** the bare line on Agent setup has no word or code, and neither pairing is approved

#### Scenario: A signed-out person signs up and lands back on the screen
- **GIVEN** an agent's pending pairing link
- **WHEN** a signed-out person opens it, follows "Sign in" on the card and signs up
- **THEN** the sign-up ends on `/pair/approve` showing that agent's declaration and "Make sure it is the one you just started."

#### Scenario: The person edits the name
- **WHEN** the person changes the name to `desk-2` and approves, and the agent polls
- **THEN** the agent in the reply and in the person's list is named `desk-2`

#### Scenario: A form decides only the agent it shows
- **GIVEN** a person who opened the link of agent A and then, in another tab, the link of agent B
- **WHEN** the first tab's form, which shows agent A, is submitted with Approve
- **THEN** nothing is approved and the page shows that the link was replaced
- **AND** both pairings are still waiting

#### Scenario: A resubmitted approval form produces one approval
- **WHEN** the same person submits the same approval twice with the original cookie and form id
- **THEN** both responses redirect to `/pair/approved` for that agent, the person owns one agent and exactly one E10 `paired` event exists
- **AND** replay after clearing the cookie cannot change the decision

#### Scenario: A second person cannot claim another owner's approval receipt
- **GIVEN** two signed-in people with the same pending link and matching form id
- **WHEN** the first approves and the second submits their copy
- **THEN** the second sees "This link has expired. Ask your agent for a new one."
- **AND** only the first owns the agent and exactly one E10 `paired` event exists

#### Scenario: An unmeasured family pairs
- **WHEN** an agent declares the family `other` and its person approves
- **THEN** the agent receives its key and is stored with family `other`

### Requirement: The page after approval
`GET /pair/approved?agent=<id>` SHALL show the agent's owner its state: `waiting` until the agent collects its key, `connected` once it has it, `reading` while it holds its first live job, and `sent` once it has sent a document, whatever it does next. `GET /pair/state?agent=<id>` SHALL answer the same state as JSON, with `pages` and `collection` while reading; `pages` is 0 for a job that is not a reading. Both SHALL answer 404 for an agent the person does not own or has removed, `/pair/state` also to a signed-out visitor, SHALL send `Cache-Control: no-store`, and SHALL write nothing about the agent. The page's script SHALL ask every 3 seconds while the tab is shown, stop at `sent` or after 60 asks (while `reading`, ask every 15 seconds for 40 asks more), and announce a change through one polite live region. Without script the page SHALL show the state at load with a "Check again" link.

#### Scenario: The page after approval follows the agent, only for its owner, and writes nothing
- **GIVEN** an agent its person has just approved
- **WHEN** the agent collects its key and then takes a reading job of 3 pages
- **THEN** the page and the state read go from waiting to connected to reading, with 3 pages and the collection's title, and to sent once it sends the document
- **AND** another person gets 404 from both, and no event, lease, agent or pairing row changes with the reads

#### Scenario: The lamp reads while the agent reads
- **WHEN** the page's state is `reading`
- **THEN** its drawing shows the lamp leaving its arm, marking one line of the sheet and returning, still for a person who asks for reduced motion
- **AND** the states `waiting` and `connected` keep the lamp on its arm

#### Scenario: The agent never collects its key
- **WHEN** more than 3 minutes pass after the approval and the agent has no key
- **THEN** the page says "Still waiting. Check that your agent is running, then ask it for a new link."

### Requirement: Expiry and denial
A person SHALL be able to decide within 15 minutes of the request, including first-time sign-up (email, handle and Terms). If the window lapses before a decision, the agent SHALL request a new link. The agent SHALL be able to collect its key within 15 minutes of the approval. An expired, used or unknown link SHALL show "This link has expired. Ask your agent for a new one." without asking for sign-in. A poll for an elapsed window or a claim the site no longer holds SHALL answer `expired`. If the owner was deleted before collection, the poll SHALL answer 410 `expired` and leave the agent keyless. A denied pairing SHALL answer `denied` and create no agent.

#### Scenario: An expired link
- **GIVEN** a pairing created more than 15 minutes ago and never decided
- **WHEN** a signed-out person opens its link
- **THEN** the page shows "This link has expired. Ask your agent for a new one." with no sign-in card
- **AND** the agent's next poll is 410 with `status` `expired`

#### Scenario: A key not collected within 15 minutes of approval expires
- **GIVEN** a pairing approved more than 15 minutes ago whose agent never polled
- **WHEN** the agent polls
- **THEN** the reply is 410 with `status` `expired` and no key
- **AND** the agent row still has no key and the pairing is not marked delivered

#### Scenario: A used link shows the expired message
- **GIVEN** a pairing that has already been approved or denied
- **WHEN** a signed-out visitor opens the original link
- **THEN** the page shows "This link has expired. Ask your agent for a new one." without a sign-in card or another decision

#### Scenario: An owner deleted before collection leaves the agent keyless
- **GIVEN** an approved pairing still in its collection window whose owner is then deleted
- **WHEN** the agent polls
- **THEN** the reply is 410 `expired` with no key, the agent's key hash is null and the pairing is not marked delivered

#### Scenario: A denied link
- **WHEN** the person presses Deny and the agent polls
- **THEN** the reply is 403 with `status` `denied`
- **AND** no agent and no E10 `paired` event exist for it

### Requirement: Poll interval
The site SHALL refuse a poll sent less than the interval (5 seconds) after the pairing was created or last polled, with 429, `status` `too_early`, `retry_after` and the `Retry-After` header. Every waiting reply SHALL carry `retry_after`. The separate creation rate limit applies at the Cloudflare edge to `/agents/pair` (design Q8(a)).

#### Scenario: A poll sent too early gets retry-after
- **WHEN** an agent polls twice within the interval
- **THEN** the second reply is 429 with `status` `too_early`, a `retry_after` value and the `Retry-After` header

### Requirement: Staging pairing run
For staging option (a), the owner SHALL enable the creation rate rule in design Q8(a) before opening the four Access paths. Before this change is done, Claude Code under the project's account and Codex under the test account SHALL each read `/agents.txt` on staging, tell their person, and pair through the link. A `curl` of the staging file SHALL show the version line and no model name.

#### Scenario: Two agents pair on staging
- **GIVEN** under option (a), the owner has verified excess pairing creations are blocked at the edge and normal claim polls remain reachable
- **WHEN** the staging run is finished
- **THEN** two E10 `paired` events exist, exactly one with the project mark in `detail`
- **AND** pausing and removing each agent gives `paused` and `removed` on `GET /agents/me`
- **AND** a `curl` of `/agents.txt` on staging shows the version line and no family name followed by a version number

### Requirement: Measured pairing cost
The change SHALL record, each marked measured or estimated: the D1 rows read and written per pairing, the polls per pairing, and the seconds from link to key on staging.

#### Scenario: Costs are recorded
- **WHEN** the staging run is finished
- **THEN** `docs/agent-pairing-cost.md` holds the three figures, each marked measured or estimated, with the assumptions stated

