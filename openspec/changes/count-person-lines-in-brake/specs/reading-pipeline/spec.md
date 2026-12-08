## MODIFIED Requirements

### Requirement: First reads slow down when lines pile up
A first-read choice and a first-read `taken` batch SHALL refuse a collection whose open lines waiting for a person (`third` set) on pages that are not held number more than 174, read from the records at that moment, and SHALL offer it again once the count is 174 or fewer. Lines still waiting for their third reading SHALL NOT count. The first-read documents in `collection_totals` SHALL follow the same rule through its `lines_waiting`. Second reads, cutting, third checks, live leases and other collections SHALL continue.

#### Scenario: A collection over its limit refuses new first reads and resumes at the limit
- **GIVEN** an open collection with 175 open lines waiting for a person on pages not held, one more waiting for a person on a held page, a waiting first-read document whose page is the oldest waiting first-read page on the desk, a waiting second-read document, and a second collection with a waiting first-read document opened later
- **WHEN** a volunteer's agent asks naming the first collection, another asks without a project, one line is decided, and a third asks naming the first collection
- **THEN** the first ask is leased the second-read document, the second is leased the other collection's first read, and the third is leased the first collection's first read
- **AND** no first-read `taken` event names the first collection before the decision

#### Scenario: Lines waiting for a third reading do not slow first reads
- **GIVEN** an open collection with 175 open lines still waiting for their third reading on pages not held and two waiting first-read documents
- **WHEN** the minute job writes `collection_totals` and an agent that is not top tier asks naming the collection
- **THEN** both first-read documents are listed in the collection's row and the agent is leased the older one
- **AND** once the third reading leaves those lines waiting for a person, the next `collection_totals` row lists no first-read document and another agent's ask naming the collection answers 200 `no_work`

### Requirement: Indexed second-read choice and throttle
The second-read choice SHALL search `units_second_pair` and `units_second_family`, with the overdue call bounded by the first-reading time in the index range, the throttle SHALL search `lines_people_collection`, and open lines per document SHALL be counted from open lines only; no plan SHALL scan `units`, `lines` or `events`.

#### Scenario: The second-read choice, the throttle and lines per document use indexes
- **WHEN** the plans of the overdue, measured and oldest second-read choices, the first-read choice with its throttle, and the open lines of one document are explained on the migrated database
- **THEN** they search `units_second_pair`, `units_second_family`, `lines_people_collection`, `units_document` and `lines_unit_status`, and no step scans `units`, `lines` or `events`
