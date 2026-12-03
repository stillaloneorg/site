## MODIFIED Requirements

### Requirement: Dashboard budget
The Dashboard SHALL render on the server with no page script beyond the shell's inline script, apart from the same-origin measurement loader of the tracking-and-consent capability, for a visitor who allowed at least one measurement tool, which starts no request before the page has painted, SHALL link one row-owned versioned stylesheet with no colour literal, SHALL load no resource from another origin on first render, and SHALL read the database in one batch of indexed reads besides the session's lookup.

#### Scenario: No added script and no third party
- **WHEN** the Dashboard's HTML is inspected with no measurement ID configured
- **THEN** its only script is the shell's inline script
- **AND** every `script`, `link`, `img` and `source` element it contains points to the same origin

#### Scenario: Works without JavaScript
- **WHEN** the Dashboard loads with JavaScript disabled at 390 px and 1440 px
- **THEN** every section is visible and every link inside `main` leads to a page that answers 200, or to an in-page anchor
