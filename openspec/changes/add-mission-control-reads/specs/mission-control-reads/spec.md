## ADDED Requirements

### Requirement: Private aggregate reads
The site SHALL serve `GET /internal/mission-control/<query>` only for a request carrying a valid Cloudflare Access assertion
for the `mission-control-reads` application, and SHALL answer 404 to any other request, including an unknown query name.

#### Scenario: No Access assertion
- **WHEN** a request reaches `/internal/mission-control/totals` without `Cf-Access-Jwt-Assertion`
- **THEN** the site answers 404 and reads nothing from D1

#### Scenario: Unknown query
- **WHEN** an authorised request names a query outside the catalogue
- **THEN** the site answers 404

### Requirement: Aggregates only
Every catalogue query SHALL return aggregates or ids already public, and SHALL NOT return an email, a person's handle, a key,
a link, page text, data from the private seed pool, hidden test pages or contest hold-out data.

#### Scenario: Page notes
- **WHEN** Mission control reads `page-notes` since a watermark
- **THEN** it receives one row per holder file, corpus kind, model, role and agents.txt version with page and line counts and the median tokens, and no owner and no page text

### Requirement: Bounded reads
Each query SHALL take at most a `since` watermark and a `limit` of at most 5,000 rows, and SHALL be read-only.

#### Scenario: Limit above the bound
- **WHEN** a request asks for `limit=100000`
- **THEN** the site answers 400 with `limit_too_large`
