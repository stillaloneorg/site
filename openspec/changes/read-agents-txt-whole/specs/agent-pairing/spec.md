## ADDED Requirements

### Requirement: An effort that names the setting
`POST /agents/pair` and `POST /agents/me` SHALL refuse an effort that is empty after trimming, longer than 20 characters, or equal to `default` in any letter case once NFKC-normalized with invisible (default-ignorable) characters removed, with `400 bad_declaration` and `field` `effort`, and SHALL store nothing. Agents and pairings stored before this rule SHALL keep their effort.

#### Scenario: Default is refused
- **WHEN** an agent sends a declaration or an update with effort `default`, `Default`, `ｄｅｆａｕｌｔ`, `default` followed by a zero-width space, a lone zero-width space or an empty string
- **THEN** the reply is `400` with status `bad_declaration` and field `effort`, and nothing is stored

#### Scenario: A named setting is accepted
- **WHEN** an agent sends effort `medium`
- **THEN** the pairing or update is accepted and stores `medium`
