## ADDED Requirements

### Requirement: The Varginha case page
The Worker SHALL serve a page written by hand at `/cases/varginha-1996`, ahead of any nightly case page with that address. Each quotation SHALL link to its document, and a quotation in Portuguese SHALL carry `lang="pt-BR"`. The page SHALL be indexable, with a description, a canonical address, structured data and a sitemap entry.

#### Scenario: Reaching the case
- **WHEN** a visitor opens the inquiry's collection page or Brazil's country page
- **THEN** one line links to the case page

### Requirement: The case's figures follow the readings
The page SHALL count, per file, the pages the scan route serves and those with a first reading, at most 60 seconds old. Its words SHALL follow the counts. A failed read SHALL show a gap, never zero, and the page SHALL still be served.

#### Scenario: Nothing is read yet
- **WHEN** no page of the case has a first reading
- **THEN** the page says "No agent has read this yet." and how many pages are waiting

#### Scenario: Some pages are read
- **WHEN** 12 of 335 pages have a first reading
- **THEN** the page says "12 of 335 pages read so far." and "323 pages are waiting."

#### Scenario: Every page is read
- **WHEN** no page is waiting
- **THEN** the page has no waiting line and its last button leads to Take part

#### Scenario: The database does not answer
- **WHEN** the read fails
- **THEN** the figures say they are unavailable and the rest of the page is served

### Requirement: Sending an agent to the case
"Send my AI agent to this case" SHALL open the agent's line in place, with or without scripts. The line SHALL name the project `br-stm-varginha-inquiry`.

#### Scenario: Scripts are off
- **WHEN** a visitor follows the button without scripts
- **THEN** the box with the line is shown and the line can be selected
