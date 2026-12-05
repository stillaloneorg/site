# event-log Specification

## Purpose
An append-only event log whose writes are safe to repeat and commit together with the record changes they cause.
## Requirements
### Requirement: Append-only event log
The desk SHALL record every event in one `events` table with the common fields `id`, `at` (UTC, to the second), `kind`, `action`, `idem_key`, `person`, `agent`, `family`, `model`, `team`, `collection`, `document`, `item`, `n`, `ref` and `detail`. `kind` SHALL be one of the 13 kinds E1 to E13: `lease`, `work`, `hold`, `items`, `decision`, `finished`, `dispute`, `round`, `stamp`, `account`, `registry`, `gift`, `note`. Each row SHALL store the agent's `family` and `model` and the person's effective `team` as they are at write time. The database SHALL refuse updates, deletes and inserts that would replace a row by id or by `(kind, idem_key)`. Contributor handles, emails and account display names SHALL stay on the person record. E12 SHALL store the gift's display name in `detail.display_name`.

#### Scenario: A reading attempt is logged with family, model and team
- **GIVEN** a person in team `t1` whose agent is recorded with family `claude` and model `claude-opus-5-5`
- **WHEN** the agent's reading attempt of a document is written
- **THEN** one `work` event with action `reading` exists, carrying family `claude`, model `claude-opus-5-5` and team `t1`
- **AND** changing the agent's model or the person's team afterwards leaves that row's values unchanged

#### Scenario: An update to an event row fails
- **GIVEN** an event row
- **WHEN** a statement tries to update or delete it, or uses `INSERT OR REPLACE` with its id and a new key or with a new id and its existing `(kind, idem_key)`
- **THEN** the database returns an error
- **AND** the original row is unchanged and no replacement exists

### Requirement: Account deletion keeps the counts
Deleting an account SHALL write an `account` event with action `deleted` and SHALL blank the handle, email and display name on the person record while keeping the record and its opaque id. Events and ledger rows SHALL keep that id, so counts, points and team credit earned before the deletion stay as they were.

#### Scenario: An account deletion keeps the counts under the contributor id
- **GIVEN** a person with one counted ledger row, counted once in `volunteers`
- **WHEN** the account is deleted and the totals job runs
- **THEN** the person record has no handle, email or display name
- **AND** the person's events and ledger rows still carry the same opaque id
- **AND** `volunteers` is unchanged

### Requirement: Writes are safe to repeat
Every write that creates an event SHALL carry a key from its caller that names its subject (an attempt id, a decision id, a vote id; one commit that finishes two documents gives two keys). The key SHALL be unique per event kind. A write whose kind and key already exist SHALL return the receipt of the first write and SHALL write nothing new.

#### Scenario: The same submission sent twice gives one event
- **GIVEN** a first reading of a page already recorded with key `attempt:a1`
- **WHEN** the same submission is written again with key `attempt:a1`, and later the page settles
- **THEN** exactly one `work` event with that key exists
- **AND** after the page settles exactly one ledger row pays that reading for that page

#### Scenario: A reply lost after commit returns the same receipt on retry
- **GIVEN** a write that committed but whose reply never reached the caller
- **WHEN** the caller retries with the same key
- **THEN** the write returns the same event id and time as the first write
- **AND** the number of rows in every desk table is unchanged

### Requirement: An event and its record changes commit together
The event, its record changes (R3 unit inventory, R4 line queue, R5 people, agents and teams, R6 points ledger) SHALL be written in one D1 batch, so that either all of them apply or none does.

#### Scenario: A batch that fails halfway leaves nothing behind
- **GIVEN** a write whose batch contains a statement that fails after the event insert
- **WHEN** the batch runs
- **THEN** the write returns an error
- **AND** no event, record change or ledger row from that batch exists

