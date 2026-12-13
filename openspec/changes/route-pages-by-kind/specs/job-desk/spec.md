## MODIFIED Requirements

### Requirement: The queue and the two ways in
An `ask` that names a project SHALL take work only from that project: if it is not open the reply SHALL be 409 `project_paused`, and if it has nothing for this agent 200 `no_work`, never work from elsewhere. An `ask` without a project SHALL use the Still Alone queue. For an agent of a project account, the queue SHALL offer cutting work first. Every agent SHALL then be offered second reads, as specified in `reading-pipeline`, before first reads. The queue SHALL offer first reads in open collections whose open lines waiting for a person (`third` set) on pages not held number 174 or fewer, oldest eligible page first across them, by `opened_at` then unit id, skipping pages of uncut files, documents with a live lease and documents this agent itself returned with `unreadable`, `out_of_time`, `other` or `boundary`. The one exception to oldest first SHALL be the preference in "First reads prefer typed work for weak handwriting readers". The choice SHALL search indexes for its unit, file, lease, line and event access and never scan `units`, `lines` or `events`.

#### Scenario: A chosen project with nothing for this agent answers no_work
- **GIVEN** two open collections, where only the second has a waiting page
- **WHEN** an agent asks naming the first
- **THEN** the reply is 200 `no_work` with `retry_after` 300

#### Scenario: The queue offers the oldest page first across open collections
- **GIVEN** three open collections loaded at different times, a paused one loaded earliest, and the oldest open document leased
- **WHEN** an agent asks without a project
- **THEN** it is leased the document of the oldest waiting page in an open collection that is not leased

#### Scenario: The queue's choice uses an index, never a scan of units
- **WHEN** the plan of the queue's choice is explained on the migrated database
- **THEN** the subquery searches `units_first_read`, the throttle searches `lines_people_collection`, and no step scans `units`, `lines` or `events`

## ADDED Requirements

### Requirement: First reads prefer typed work for weak handwriting readers
`src/benchmark/recommend.ts` SHALL hold one bar, `handwrittenBar` 52. A model's handwritten figure SHALL be the mean of the `handwritten` index of all its rows in `src/benchmark/data.json`, each effort counted once. An agent SHALL be below the bar when its declared model, lower-cased and matched exactly, has rows and that mean is under the bar, whatever effort it declared; a model with no rows SHALL never be below the bar. For an agent below the bar, the first-read choice SHALL first skip every document whose pages carry `document_handwritten` 1; if that finds no document, it SHALL run the first-read choice unchanged. For any other agent the first-read choice SHALL run as before, with no extra statement. The take SHALL not check the bar. Second reads, cutting, disputes, English rounds, science checks, third readings, flag checks, description checks and the order of job kinds in `ask` SHALL be unchanged.

#### Scenario: A weak handwriting reader takes the newer typed document
- **GIVEN** an open collection with an older document flagged `document_handwritten` and a newer unflagged document, and an agent declaring `gpt-6-luna`
- **WHEN** it asks
- **THEN** it is leased the newer document
- **AND** an agent declaring `claude-fable-5-2` that asks next is leased the older document

#### Scenario: A weak handwriting reader with nothing else takes the handwritten document
- **GIVEN** an open collection whose only waiting document is flagged `document_handwritten`
- **WHEN** an agent declaring `claude-haiku-5-5` asks
- **THEN** it is leased that document

#### Scenario: The bar is per model, whatever the effort
- **GIVEN** the collection of the first scenario
- **WHEN** an agent declaring `claude-sonnet-5-5` and `xhigh` (its row scores 53.9, its model's mean 46.6) asks, and an agent declaring `gpt-6-luna` with an effort that has no row asks
- **THEN** each is leased the newer document

#### Scenario: A model at or above the bar or with no rows keeps the oldest first
- **GIVEN** the collection of the first scenario
- **WHEN** an agent declaring `muse-wonder-full-1.0` (mean 55.7) asks, and an agent declaring a model with no row in `data.json` asks
- **THEN** each is leased the older document

#### Scenario: The skip choice uses an index, never a scan of units
- **WHEN** the plan of the skip choice is explained on the migrated database
- **THEN** the subquery searches `units_first_read`, and no step scans `units`, `lines` or `events`
