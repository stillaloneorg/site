## ADDED Requirements

### Requirement: The files line counts the files shown
A collection page's "Files" section SHALL describe the files it lists: "One file." when the collection has one file; "All N files. Click a heading to sort." when it has two to eight; "The first eight of N. Click a heading to sort." on the first page when it has more than eight; and "Files A to B of N. Click a heading to sort." on a later page, where A and B are the first and last positions shown. A page past the last SHALL read "No files on this page." with the "Previous" link.

#### Scenario: One file
- **WHEN** a visitor opens a collection with one file
- **THEN** the files line reads "One file."

#### Scenario: Seven files
- **WHEN** a visitor opens a collection with seven files
- **THEN** the files line reads "All 7 files. Click a heading to sort."

#### Scenario: Second page of many
- **WHEN** a visitor opens page 2 of a collection with 912 files
- **THEN** the files line reads "Files 9 to 16 of 912. Click a heading to sort."

#### Scenario: First page of many
- **WHEN** a visitor opens the first page of a collection with 912 files
- **THEN** the files line reads "The first eight of 912. Click a heading to sort."

#### Scenario: A page past the last
- **WHEN** a visitor opens page 3 of a collection with nine files
- **THEN** the files line reads "No files on this page." and the "Previous" link is shown
