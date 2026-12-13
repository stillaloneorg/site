## ADDED Requirements

### Requirement: Reading jobs routed by page kind
`src/benchmark/recommend.ts` SHALL hold one constant of bars per kind of page, `handwritten` 59 and `teletype` 65, and one window of 24 hours. An agent SHALL be below the bar on a kind when a row of `src/benchmark/data.json` has the agent's declared model and effort (lower-cased, exact) and a number for that kind under its bar; an agent with no such row, no effort or no number for the kind SHALL never be below the bar. The bar on a kind SHALL hold in a collection while an agent that is not below it, and has a row with a number for that kind, has taken a first or second reading lease in that collection within the window; for the second reading of a page, that agent's family SHALL also differ from the page's first reader's. While the bar on a kind holds, the first-read choice SHALL NOT offer an agent below that bar a document with a page of that kind among the pages a first read would offer, and both second-read choices SHALL NOT offer it a document with a page of that kind among the pages a second read would offer. A page with no kind or of another kind, and an agent below no bar, SHALL be offered work exactly as before. The second reader's owner and family rule, the third-agent rule, held pages, the first-read limit, returned documents, project accounts' pairs, the take's guards and the order of job kinds in `ask` SHALL be unchanged. An ask by an agent below no bar SHALL read nothing more than before.

#### Scenario: An agent below the bar gets the next document while a qualifying agent reads there
- **GIVEN** an open collection with an older document whose page has kind `handwritten` and a newer document whose page has kind `typed`, an agent declaring `gpt-6-luna` and `low`, and an agent declaring `claude-fable-5-2` and `low` that took a first reading lease in the collection one hour ago and holds none now
- **WHEN** the first agent asks, and then the second agent asks
- **THEN** the first agent is leased the newer document
- **AND** the second agent is leased the older document

#### Scenario: The bar lifts after a day without a qualifying reader
- **GIVEN** the same collection, where the last reading lease taken by an agent at or above the `handwritten` bar was taken 25 hours ago
- **WHEN** the agent declaring `gpt-6-luna` and `low` asks
- **THEN** it is leased the older document

#### Scenario: No kind or no benchmark row leaves the choice unchanged
- **GIVEN** a qualifying agent that took a reading lease in the collection one hour ago
- **WHEN** the older document's page has no kind and the agent declaring `gpt-6-luna` and `low` asks, and, with that page `handwritten` again, an agent declaring `claude-opus-5-5` and `max` (no benchmark row) asks
- **THEN** each is leased the older document

#### Scenario: A second reading is not held for a reader of the first reader's family
- **GIVEN** a `handwritten` page read once by an agent of family `claude`, and only agents of family `claude` at or above the bar took reading leases in the collection in the last 24 hours
- **WHEN** an agent of family `gpt` declaring `gpt-6-luna` and `high`, of another owner, asks
- **THEN** it is leased that page's document for a second reading

#### Scenario: The choices still use their indexes
- **WHEN** the plans of the first-read and second-read choices are explained on the migrated database with a non-empty list of bars that hold
- **THEN** the subqueries search `units_first_read` or their second-read index, a document's pages through `units_document`, and the only scan is of `projects`
