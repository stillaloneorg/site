## MODIFIED Requirements

### Requirement: Dispute figures from the minute totals

The open count, the count waiting for a person and the outcomes of the last 50 closures SHALL come from the minute totals; a failed or missing figure SHALL show as a gap, never as zero.

#### Scenario: Totals unread

- **WHEN** the totals row cannot be read
- **THEN** the Disputes count in the settling screen's queue menu and "How the last 50 ended" show "–"
