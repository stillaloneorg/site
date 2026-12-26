## ADDED Requirements

### Requirement: File titles retain the holder's reference
The Archive SHALL link the title above the file name and use it in the file heading and breadcrumb, keeping the name in File. Catalogue titles SHALL take precedence. A missing or unreadable title or a wholly held file SHALL leave the reference alone.

#### Scenario: An agent names a file
- **WHEN** an agent supplies the visible title
- **THEN** the list says "Agent's title" and the file says "Title written by an agent."

#### Scenario: The last page goes on hold
- **WHEN** every page of a file is held
- **THEN** neither page reveals its title, including in metadata

### Requirement: Blue Book file finder
Only the Blue Book collection SHALL offer a literal, case-insensitive title search of 2 to 60 characters and links by state and year with accessible file counts. Invalid filters SHALL be ignored.

#### Scenario: Following a state without scripts
- **WHEN** a visitor follows a state, changes reference order and turns the page
- **THEN** the state stays selected, the heading gives the file count and state, the canonical URL stays the collection's and Show all files clears the filter
