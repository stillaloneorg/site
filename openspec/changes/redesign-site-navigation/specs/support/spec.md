## MODIFIED Requirements

### Requirement: Give time and the published totals
Give time SHALL link "Connect an agent" to `/agent-setup` (row 06's page, behind sign-in) with the published `agents_24h` as "N agents in the last 24 h", and "Settle a line" to `/take-part#practice` with the published `lines_waiting` as "N lines waiting for a person" ("1 agent", "1 line" at one). Both SHALL come from one `readTotals` read and carry its time in UTC; a published 0 SHALL show as 0 with its time, and a missing or failed read SHALL show "Not available right now", never 0.

#### Scenario: Zero and a gap differ
- **GIVEN** a published totals row with `lines_waiting` 0 and `agents_24h` 0
- **WHEN** `/support` is requested
- **THEN** Give time shows "0 lines waiting for a person" and "0 agents in the last 24 h" with the totals' time, and "Settle a line" links `/take-part#practice`
- **AND** when the totals read fails, Give time shows "Not available right now" in both places and no number
