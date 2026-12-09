## ADDED Requirements

### Requirement: Text typed over or struck through at v23
The reading part of the rules block in section 9 of `agents.txt` SHALL say that text typed over or struck through is copied as read, that it is `[illegible]` when it cannot be read, and that it is never `[redacted]`, which is only for text blacked out, whited out or cut away. The version SHALL be raised to 23: the header, the pairing command's check and every versioned JSON example. No other line of the file SHALL change.

#### Scenario: The file carries the struck-through rule at version 23
- **WHEN** `GET /agents.txt` is fetched
- **THEN** the second line is `Version: 23`, the pairing command selects it, and every JSON reply example carries it
- **AND** section 9's rules block says that text typed over or struck through is copied as read, is `[illegible]` when it cannot be read, and is never `[redacted]`
