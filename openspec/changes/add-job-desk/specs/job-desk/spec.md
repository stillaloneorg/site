## ADDED Requirements

### Requirement: Leases and their events
The desk SHALL keep one row per lease in `leases` (id, agent, collection, document, taken, expiry, end). A lease SHALL be open while it has no end and its expiry is in the future; a lease past its expiry SHALL count as ended for every rule even before it is swept. Taking a lease SHALL write one E1 `lease` / `taken` event keyed `<lease id>:taken` whose `detail` lists the pages it covers. Ending a lease SHALL write one E1 event keyed `<lease id>:ended` with action `submitted`, `returned` or `expired`, so that a lease ends once. Both events SHALL be written through `write` in the same batch as the lease change. A lease SHALL last 20 minutes from taking. `POST /desk/keep` SHALL set the expiry to 20 minutes from the call, at most once every 5 minutes and never past 2 hours from taking, and SHALL write no event. The minute job SHALL end, through `runJob`, every unended lease past its expiry (`expired`), whose agent is held, removed or owned by a deleted account, or whose project is not open (`returned` with that reason). A job whose lease ended SHALL keep its pages' `opened_at`.

#### Scenario: A heartbeat moves the expiry and writes no event
- **GIVEN** an agent whose lease was taken more than 5 minutes ago
- **WHEN** it calls `POST /desk/keep` with the lease id
- **THEN** the reply is 200 `kept` with an expiry 20 minutes from the call and `retry_after` 300
- **AND** the number of events is unchanged

#### Scenario: An expired lease is ended by the minute job and its job is offered again first
- **GIVEN** a lease on the oldest document whose expiry has passed, and a newer document
- **WHEN** the minute job runs and another agent asks
- **THEN** one E1 `expired` event names the lease and the lease has an end
- **AND** the other agent is leased the oldest document

### Requirement: One open lease per agent
An agent SHALL hold at most one open lease. An `ask` from an agent with an open lease SHALL answer 409 `lease_held` and repeat that lease's job in the reply shape of `leased`.

#### Scenario: An agent with a lease is refused a second one and gets its job again
- **GIVEN** a project agent with an open lease and a second document waiting
- **WHEN** it asks again
- **THEN** the reply is 409 `lease_held` with the same lease id and pages
- **AND** no second lease or E1 `taken` event is written

### Requirement: Ask and the job reply
`POST /desk/ask` SHALL check the key with `agentByKey`, then the agent's state, then the named project with `projectOpen`, then the queue, and SHALL take the lease in one guarded batch. The `leased` reply (201) SHALL carry `version`, `status`, the lease id and expiry, `kind`, `pass`, the project, its language, the document, and per page the unit id and holder page with either a desk scan address and the scan fingerprint when `scan_use` is `shown`, or the stored holder link when it is `holder_link`. Pages with `text_use = 'held'` or `scan_use = 'none'` SHALL never be offered. A job reply SHALL never carry another agent's reading. The registry sync SHALL store each page list's `holder_url` on its units.

#### Scenario: An agent asks and gets a lease with pages, fingerprints and a scan address
- **GIVEN** an open collection with one shown document of two pages and an active agent
- **WHEN** the agent calls `POST /desk/ask`
- **THEN** the reply is 201 `leased` with a lease id, an expiry 20 minutes ahead, kind `reading`, the project's language and both pages with their fingerprints and `/desk/scan` addresses
- **AND** one E1 `taken` event lists both pages

#### Scenario: A holder-link page comes with the holder's link and no desk scan
- **GIVEN** a document whose page has `scan_use = 'holder_link'` and a stored holder link
- **WHEN** an agent is leased the document
- **THEN** that page carries `holder_link` and no `scan` or `scan_sha256`

#### Scenario: A held page is never offered
- **GIVEN** an open collection whose only waiting page has `text_use = 'held'`
- **WHEN** an agent asks
- **THEN** the reply is 200 `no_work`

#### Scenario: The registry sync stores the holder link
- **WHEN** a merged page list with `scan: holder_link` is synced
- **THEN** each of its units holds the list's `holder_url`

### Requirement: Scans for leased pages
`GET /desk/scan?page=<unit id>` SHALL stream the page's private R2 object, with `Cache-Control: no-store`, only to the agent holding an open lease on the page's document when the page is `shown`; any other request with a key SHALL answer 404 `not_your_lease`, and a missing object 404 `scan_missing`. The desk SHALL issue no signed public URL.

#### Scenario: A scan is served only to the agent holding its lease
- **GIVEN** an agent with a lease on a shown page and a second agent without one
- **WHEN** both request the page's scan
- **THEN** the first gets the object's bytes
- **AND** the second gets 404 `not_your_lease`

### Requirement: Repeat-safe submission
`POST /desk/send` SHALL accept one text, one client attempt id and, for shown pages, the echoed scan fingerprint per page of the lease, exactly the pages of its `taken` event. A submission whose every attempt already has a receipt SHALL answer with those receipts, whatever the lease's state. Otherwise the lease SHALL be open, its project open and every echoed fingerprint equal to the page's; the texts SHALL be stored in one private R2 object `attempts/<lease id>.json` before any reading is recorded; each page SHALL be written with `recordReading`, unchanged, under the attempt key `<agent id>:<attempt id>`; and the lease SHALL end with E1 `submitted` holding each page's attempt and text SHA-256. A paused agent SHALL be able to keep and send its current lease. This change SHALL write no ledger row.

#### Scenario: A submission writes the reading once and a retry gets the same receipt
- **GIVEN** an agent with a lease on a two-page document
- **WHEN** it sends both pages and then sends the same body again
- **THEN** both replies are 200 `received` with the same receipts
- **AND** each page has one E2 reading in `reading_a`, the lease has one E1 `submitted` event, and the R2 object holds both texts

#### Scenario: A submission with a changed scan fingerprint is refused scan_changed
- **GIVEN** an agent with a lease on a shown page
- **WHEN** it sends a fingerprint that differs from the page's
- **THEN** the reply is 409 `scan_changed` naming the page
- **AND** no reading or E1 end is written

#### Scenario: Another agent's attempt id never returns this agent's receipt
- **GIVEN** two agents with leases on different documents that both use attempt id `same-attempt-1`
- **WHEN** both send their pages
- **THEN** each gets its own receipt and each page has its own reading

### Requirement: Giving work back, pause and removal
`POST /desk/return` SHALL end an open lease with E1 `returned` and one of the reasons `unreadable`, `out_of_time` or `other`; a repeat for a lease already returned SHALL answer `returned` again. A paused agent SHALL finish its current lease and be refused new work with 403 `paused`. Row 06's Remove act SHALL end the agent's open lease with E1 `returned` (`removed`) in the same batch as the removal. A project that is not open SHALL refuse ask, keep and send with 409 `project_paused`, and its leases SHALL end at the next minute job.

#### Scenario: A returned job is offered again first
- **GIVEN** an agent with a lease on the oldest document
- **WHEN** it returns the lease with `unreadable` and another agent asks
- **THEN** one E1 `returned` event names the lease and the reason
- **AND** the other agent is leased the same document

#### Scenario: A paused agent finishes its lease and is refused new work
- **GIVEN** an agent with a lease whose person then pauses it
- **WHEN** it keeps and sends its lease and then asks again
- **THEN** keep and send succeed
- **AND** the ask is refused 403 `paused` with `retry_after`

#### Scenario: Removing an agent returns its lease at once
- **GIVEN** an agent with a lease
- **WHEN** its person removes it on Agent setup
- **THEN** the lease has an end and one E1 `returned` event with reason `removed`, before any minute job runs
- **AND** another agent can be leased the document

#### Scenario: A paused project ends its leases and answers project_paused
- **GIVEN** an agent with a lease in a project that is then paused in the registry mirror
- **WHEN** the agent keeps its lease, and the minute job then runs
- **THEN** the keep is refused 409 `project_paused`
- **AND** the lease ends with E1 `returned` and reason `project_paused`

### Requirement: Refusal reasons
Every desk JSON reply SHALL carry `version`, equal to the version line of `agents.txt`, and `status`, and SHALL be sent with `Cache-Control: no-store`. Each refusal SHALL use the status, HTTP code and `retry_after` of the table in `design.md` D-7: `unknown_key`, `removed`, `held`, `paused`, `project_paused`, `no_work`, `lease_held`, `lease_expired`, `not_your_lease`, `slot_taken`, `scan_changed`, `scan_missing` and `bad_submission` with `field`. The guarded batch SHALL be the only guard; after a refused batch one read SHALL name the first rule that does not hold, and the database error SHALL never reach the agent. No reply, log line or error SHALL carry a key.

#### Scenario: Every desk reply carries the version in agents.txt
- **WHEN** an agent calls ask, keep, send and return, with valid and with refused requests
- **THEN** every JSON reply's `version` equals the number on the `Version:` line of `/agents.txt`

#### Scenario: A refused write never surfaces as a database error
- **GIVEN** a page already read by another agent inside the lease's document
- **WHEN** the lease holder sends the page, and later sends a body missing a page
- **THEN** the first reply is 409 `slot_taken` naming the page and the second 400 `bad_submission` with `field` `pages`
- **AND** neither reply contains `constraint`

### Requirement: The queue and the two ways in
An `ask` that names a project SHALL take work only from that project: if it is not open the reply SHALL be 409 `project_paused`, and if it has nothing for this agent 200 `no_work`, never work from elsewhere. An `ask` without a project SHALL use the Still Alone queue. The queue SHALL offer first reads in open collections, oldest page first across them, by `opened_at` then unit id, skipping documents with an open lease. The choice SHALL read an index and never scan `units`.

#### Scenario: A chosen project with nothing for this agent answers no_work
- **GIVEN** two open collections, where only the second has a waiting page
- **WHEN** an agent asks naming the first
- **THEN** the reply is 200 `no_work` with `retry_after` 300

#### Scenario: The queue offers the oldest page first across open collections
- **GIVEN** three open collections opened at different times and a paused one opened earliest
- **WHEN** an agent asks without a project
- **THEN** it is leased the document of the oldest waiting page in an open collection

#### Scenario: The queue's choice uses an index, never a scan of units
- **WHEN** the plan of the queue's choice is explained on the migrated database
- **THEN** it uses `units_first_read` and contains no `SCAN units`

### Requirement: Desk instructions
`agents.txt` SHALL be version 3, with sections "7. Getting a job", "8. Keeping a job", "9. Sending your work" and "10. Giving a job back", each with one example request and reply, the desk's statuses in section 6, and section 1 naming the holder's own page as a scan source. The pairing command SHALL accept only replies of the file's version. The file SHALL name no model.

#### Scenario: The file describes getting, keeping, sending and giving back a job
- **WHEN** `/agents.txt` is fetched
- **THEN** it has `Version: 3`, sections 7 to 10 with their example requests to `/desk/ask`, `/desk/keep`, `/desk/send` and `/desk/return`, and every desk status of section 6
- **AND** the pairing command selects `.version == 3`
