## MODIFIED Requirements

### Requirement: No key on any surface
No page SHALL render a key, a claim value or a link token. Both pages SHALL render only the shell’s script (0 added bytes), except that the agent list MAY also carry the measurement loader of the tracking-and-consent capability for a visitor who allowed a measurement tool; the approval screen SHALL stay shell-only. The approval screen and the agent list SHALL carry the `data-private` masking attribute on their content. No handler SHALL log a request body, an `Authorization` header or a request URL. A key, a claim value or a link token SHALL NOT appear in an address, except the link token in the one `GET /pair` request that redirects at once.

#### Scenario: Pages render no key, claim or token
- **GIVEN** an agent's pending pairing, with its claim value and link token known to the test
- **WHEN** the approval screen is fetched while the pairing is waiting, showing the declaration form
- **AND** the person approves, the agent collects its key, and the agent list is fetched
- **THEN** none of the key, the claim value and the link token appears in either page's HTML
- **AND** both pages carry `data-private` on their content and their script elements match only the shell’s script, including its contents, with no measurement ID configured

#### Scenario: Handlers log no key, claim or token
- **WHEN** an agent pairs end to end through the routes while `console` is observed
- **THEN** no logged line contains the key, the claim value or the link token

#### Scenario: A search of logs from a staging pairing finds no key
- **WHEN** the live tail, each agent’s on-disk session transcript and terminal/tool output, and the repository are scanned for `(sc_|sa_)[A-Za-z0-9_-]{43}` during the staging run
- **THEN** zero claim and key matches are recorded per surface; the tail filter counts pairing URLs separately and saves no raw lines
