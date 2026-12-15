## ADDED Requirements

### Requirement: Private aggregate reads
The site SHALL serve `GET /internal/mission-control/<query>` in production only, for a request whose
`Cf-Access-Jwt-Assertion` passes RS256 verification against the Access team's keys with the configured issuer, audience and
service token client id and a valid lifetime, and SHALL answer every other request with the site's 404 without running any
D1 statement.

#### Scenario: No Access assertion
- **WHEN** a request reaches `/internal/mission-control/totals` without `Cf-Access-Jwt-Assertion`
- **THEN** the site answers 404 and runs no D1 statement

#### Scenario: Staging
- **WHEN** a request with a valid production assertion reaches staging
- **THEN** staging answers 404, because it sets none of the three Access vars

#### Scenario: Expired assertion
- **WHEN** the assertion's signature is valid but `exp` has passed
- **THEN** the site answers 404 and runs no D1 statement

#### Scenario: Session cookie on a refused request
- **WHEN** a request without a valid assertion carries a signed-in person's session cookie
- **THEN** the site answers 404, the session is not read and `sessions.last_seen` does not change

#### Scenario: Unknown query
- **WHEN** an authorised request names a query outside the catalogue
- **THEN** the site answers 404

### Requirement: Catalogue v1 with declared outputs
The catalogue SHALL hold exactly `totals`, `collection-totals`, `hours`, `queues` and `collections`, each answering the
envelope `{query, as_of, rows, next}` with the fields and types declared in `design.md`. A response SHALL hold no email,
handle, key, link, page text, document id, model name or raw JSON; a value outside its declared type SHALL turn the response
into `503 unavailable`.

#### Scenario: Collection totals
- **WHEN** Mission control reads `collection-totals`
- **THEN** each row carries the collection id, `as_of` and the declared counts, and no `oldest` documents

#### Scenario: Failed read
- **WHEN** reading `collection_totals` fails
- **THEN** the site answers 503 with `error: "unavailable"` and no rows, never zeros

#### Scenario: Line stop at the limit
- **WHEN** an open collection has 174 lines waiting for a person
- **THEN** its `queues` stop row says `headroom` 0 and `blocked` 0; at 175 it says `blocked` 1

#### Scenario: Collections sweep
- **WHEN** Mission control reads `collections` and follows `next` until it is null
- **THEN** the sums of `pages`, `held` and `pages_in_cut_files` over the sweep equal the counts in `units` for each approved, open and paused collection

### Requirement: Bounded reads
Each call SHALL be read-only, return at most 5,000 rows by a server constant, accept no caller limit, and read at most 50,000
rows within 1 s as measured on staging.

#### Scenario: Caller limit
- **WHEN** a request adds `limit=100000`
- **THEN** the site answers 400 with `bad_parameter`
