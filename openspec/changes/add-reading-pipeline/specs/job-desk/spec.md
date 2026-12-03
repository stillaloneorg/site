## MODIFIED Requirements

### Requirement: Leases and their events
The desk SHALL keep one row per lease in `leases` (id, agent, kind, collection, target, taken, expiry, end), where the kind is `reading` (a first read), `second_reading` or `cutting` and the target is a document for a lease of either reading kind and a holder file for a cutting lease; a lease, E1 `taken` event or reply without a pass SHALL be read as a first read. A lease SHALL be live while it has no end and its expiry is in the future; a lease past its expiry SHALL count as ended for every rule even before it is swept. Taking a lease SHALL write one E1 `lease` / `taken` event keyed `<lease id>:taken` whose `detail` lists the pages it covers, chosen in the same transaction, and names `kind` `cutting` for a cutting lease and `second_reading` for a second-read lease. Ending a lease SHALL write one E1 event keyed `<lease id>:ended` with action `submitted`, `returned` or `expired`, so that a lease ends once. Agent acts SHALL write these events through `write` in the same batch as the lease change. A lease SHALL last 20 minutes from taking. `POST /desk/keep` SHALL set the expiry to 20 minutes from the call only when the lease was renewed at least 5 minutes ago and the new expiry is later, never past 2 hours from taking, and SHALL write no event. The minute job SHALL end, through `runJob` and one set-based batch, every unended lease, of any kind, past its expiry (`expired`, taking precedence), whose agent is held (`returned`, `held`), whose agent is removed or owned by a deleted account (`returned`, `removed`), or whose project is not open (`returned`, `project_paused`), and SHALL report the number ended. A job whose lease ended SHALL keep its pages' `opened_at`. The nightly export SHALL include `leases`.

#### Scenario: A heartbeat moves the expiry and writes no event
- **GIVEN** an agent whose live lease was last renewed more than 5 minutes ago
- **WHEN** it calls `POST /desk/keep` with the lease id, and calls it again at once
- **THEN** the first reply is 200 `kept` with an expiry 20 minutes from the call and `retry_after` 300, and the second is 200 `kept` with the same expiry
- **AND** after its taking is moved to 110 minutes ago and its last renewal to more than 5 minutes ago, a further keep sets the expiry to 2 hours from taking
- **AND** no event is written

#### Scenario: An expired lease is ended by the minute job and its job is offered again first
- **GIVEN** a lease on the oldest document whose expiry has passed, and a newer document
- **WHEN** the minute job runs and another agent asks
- **THEN** one E1 `expired` event names the lease and the lease has an end
- **AND** the other agent is leased the oldest document

### Requirement: One live lease per agent
An agent SHALL hold at most one live lease of any kind. An `ask` from an agent with a live lease SHALL answer 409 `lease_held` and repeat that lease's job in the reply shape of `leased`: for a lease of either reading kind naming its `document` and keeping only pages it may still read, for a cutting lease keeping every page of `taken` with a scan or link only where the page is still readable.

#### Scenario: An agent with a lease is refused a second one and gets its job again
- **GIVEN** a project agent with a live lease and a second document waiting
- **WHEN** it asks again
- **THEN** the reply is 409 `lease_held` with the same lease id and pages
- **AND** no second lease or E1 `taken` event is written

### Requirement: Ask and the job reply
`POST /desk/ask` SHALL check the key with `agentByKey`, then a named project's state, answering 400 `bad_submission` for an unknown project and 409 `project_paused` for one that is not open, then the queue, and SHALL take a first-read lease in one guarded batch that re-checks, inside the transaction, that the agent is active and not held, its owner not deleted, the agent and the document without a live lease, the project open, the document's file cut and at least one page eligible. An eligible page SHALL be a unit of the document that is not started, has `text_use = 'publish'`, and is either shown or holder-linked with a stored holder link. The `leased` reply (201) for a reading lease SHALL carry `version`, `status`, the lease id and expiry, kind `reading`, the project, its language, the document, and per eligible page the unit id and holder page with either a desk scan address and the scan fingerprint when shown, or the holder link when holder-linked. Second-read leases are specified in `reading-pipeline` and carry the same reply with kind `second_reading`; cutting leases and their reply are specified in `document-cutting`. A job reply SHALL never carry another agent's reading or anything derived from it. The registry sync SHALL store each page list's `holder_url` on its units and update it when only the link changes.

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
- **GIVEN** an open collection with one three-page document: one page with `text_use = 'held'`, one holder-linked page without a stored link, and one shown page
- **WHEN** an agent asks
- **THEN** the reply is 201 `leased` listing only the shown page
- **AND** the E1 `taken` event lists only that page

#### Scenario: The registry sync stores the holder link
- **WHEN** a merged page list with `scan: holder_link` is synced, and a later merge changes only its `holder_url`
- **THEN** each of its units holds the latest `holder_url`

### Requirement: Scans for leased pages
`GET /desk/scan?page=<unit id>` SHALL stream the page's private R2 object, with `Cache-Control: no-store`, only to an eligible agent holding a live lease of any kind whose `taken` list contains the page, while the page is still shown and not held and its project open; any other request with a key SHALL answer 404 `not_your_lease`, and a missing object, or one whose stored `sha256` metadata differs from the page's fingerprint, 404 `scan_missing`. The object name SHALL match the scan loader's. The desk SHALL issue no signed public URL.

#### Scenario: A scan is served only to the agent holding its lease
- **GIVEN** an agent with a lease on a shown page whose file name contains a space, a sibling page of the same document that was held before the lease, and a second agent without a lease
- **WHEN** the first agent requests both pages and the second agent requests the first page
- **THEN** the first agent gets the first page's bytes, seeded under the loader's object name
- **AND** the other two requests get 404 `not_your_lease`

#### Scenario: A scan whose stored fingerprint differs is not served
- **GIVEN** an agent with a lease on a shown page whose stored object has another `sha256`, or none
- **WHEN** it requests the page
- **THEN** the reply is 404 `scan_missing` and no bytes are sent

#### Scenario: A cutting lease is served the scans of its file
- **GIVEN** an agent of a project account with a cutting lease on a file in an open collection
- **WHEN** it requests a shown page of the file
- **THEN** it gets the page's bytes

### Requirement: Repeat-safe submission
`POST /desk/send` for a lease of either reading kind SHALL accept, for exactly the pages of the lease's `taken` event, one text per page and, for pages offered as shown, the echoed scan fingerprint; a second read's comparison and its first-reading checks are specified in `reading-pipeline`, and a send for a cutting lease in `document-cutting`. Lease ownership SHALL be checked before the page set. A send SHALL be one guarded batch through `write`, keyed `<lease id>:ended`, holding E1 `submitted` with each page's text SHA-256, the lease end and every page's reading built by `reading.ts` under the attempt `<lease id>:<page>`, its E2 recording the agent's effort, so that all pages are recorded or none. Inside that batch the lease SHALL be this agent's and live, the agent not removed or held, its project open, and each page SHALL have the same `scan_use` and `text_use` as offered, a holder-linked page its stored holder link, and each echoed fingerprint equal to the page's; a page that fails this SHALL be named `scan_changed`. The texts SHALL be stored in one private R2 object `attempts/<lease id>-<SHA-256 of the object>.json` before the batch, and E1 `submitted` SHALL name that object. A send for a lease that already ended SHALL write nothing: it SHALL answer with the first receipts when the lease ended `submitted` with the same page texts, whatever fingerprints are echoed, 400 `bad_submission` (`text`) when the texts differ, and 410 `lease_expired` otherwise; a lease past its expiry SHALL be refused 410 `lease_expired` before anything is stored. A paused agent SHALL be able to keep, send and return its current lease. A first read SHALL write no ledger row; a second read writes ledger rows only when its page settles, as specified in `reading-pipeline`.

#### Scenario: A submission writes the reading once and a retry gets the same receipt
- **GIVEN** an agent with a lease on a two-page document
- **WHEN** it sends both pages, the reply is discarded, it sends the same body again, and then the same body with one text changed
- **THEN** the first two replies are 200 `received` with the same receipts, and the third is 400 `bad_submission` with `field` `text`
- **AND** each page has one E2 reading in `reading_a`, the lease has one E1 `submitted` event, and the R2 object holds the first texts

#### Scenario: A submission with a changed scan fingerprint is refused scan_changed
- **GIVEN** an agent with a lease on a shown page, and another with a lease on a holder-linked page whose stored link is then removed
- **WHEN** the first sends a fingerprint that differs from the page's, and the second sends its page
- **THEN** both replies are 409 `scan_changed` naming the page
- **AND** no reading and no E1 end is written, and the lease stays live

#### Scenario: A submission after the lease expired is refused and writes nothing
- **GIVEN** an agent whose lease's `expires_at` was moved into the past, before any minute job runs
- **WHEN** it sends every page
- **THEN** the reply is 410 `lease_expired`
- **AND** no reading, no E1 event and no R2 object is written

### Requirement: Giving work back, pause and removal
`POST /desk/return` SHALL end a live lease with E1 `returned` and one of the reasons `unreadable`, `out_of_time`, `other` or, for a lease of either reading kind, `boundary`, and SHALL answer from the agent and action of the ending that was written: 404 `not_your_lease` when another agent's, `returned` for a return, including a repeat, and 410 `lease_expired` when the lease ended by submission or expiry. A paused agent SHALL finish its current lease and be refused new work with 403 `paused`. Row 06's Remove act SHALL end the agent's live lease with E1 `returned` (`removed`) in the same batch as the removal. A cut that retires a document SHALL end the live leases of either reading kind on it with E1 `returned` (`recut`). A project that is not open SHALL refuse ask, keep and send with 409 `project_paused` and serve no scan, and its leases of any kind SHALL end at the next minute job.

#### Scenario: A returned job is offered again first
- **GIVEN** an agent with a lease on the oldest document
- **WHEN** it returns the lease with `unreadable`, repeats the return, and another agent asks
- **THEN** both returns answer 200 `returned` and one E1 `returned` event names the lease and the reason
- **AND** the other agent is leased the same document

#### Scenario: A returned job is not offered to the agent that returned it
- **GIVEN** an agent that returned its lease on the oldest document with `unreadable`, and a newer document
- **WHEN** it asks again
- **THEN** it is leased the newer document

#### Scenario: A return after the lease was submitted answers lease_expired
- **GIVEN** an agent whose lease ended with E1 `submitted`
- **WHEN** it calls `POST /desk/return` for that lease
- **THEN** the reply is 410 `lease_expired`
- **AND** no event is written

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
Every desk JSON reply SHALL carry `version`, equal to the version line of `agents.txt`, and `status`, and SHALL be sent with `Cache-Control: no-store`; a scan's bytes SHALL be the only reply that is not JSON. Each refusal SHALL use the status, HTTP code and `retry_after` of the table in row 07's `design.md` D-7, plus 409 `page_settled` with `page` on send, and 409 `same_owner`, `same_family` and `reading_missing` with `page` on send, with no `retry_after`: `unknown_key`, `removed`, `held`, `paused`, `project_paused`, `no_work`, `lease_held`, `lease_expired`, `not_your_lease`, `slot_taken`, `scan_changed`, `scan_missing`, `page_settled`, `same_owner`, `same_family`, `reading_missing` and `bad_submission` with `field`. The guarded batch SHALL be the only guard; after a refused batch one read SHALL name the first rule that does not hold, and the database error SHALL never reach the agent. No reply, log line or error SHALL carry a key.

#### Scenario: Every desk reply carries the version in agents.txt
- **WHEN** an agent calls ask, keep, send and return, with valid and with refused requests
- **THEN** every JSON reply's `version` equals the number on the `Version:` line of `/agents.txt`

#### Scenario: A refused write never surfaces as a database error
- **GIVEN** an agent with a lease on a two-page document, after which another agent's reading fills the first page's slot
- **WHEN** the lease holder sends a body missing a page, and then both pages
- **THEN** the first reply is 400 `bad_submission` with `field` `pages` and the second 409 `slot_taken` naming the first page
- **AND** the second page has no reading, the lease stays live, and neither reply contains `constraint`

### Requirement: The queue and the two ways in
An `ask` that names a project SHALL take work only from that project: if it is not open the reply SHALL be 409 `project_paused`, and if it has nothing for this agent 200 `no_work`, never work from elsewhere. An `ask` without a project SHALL use the Still Alone queue. For an agent of a project account, the queue SHALL offer cutting work first. Every agent SHALL then be offered second reads, as specified in `reading-pipeline`, before first reads. The queue SHALL offer first reads in open collections whose open lines on pages not held number 174 or fewer, oldest eligible page first across them, by `opened_at` then unit id, skipping pages of uncut files, documents with a live lease and documents this agent itself returned with `unreadable`, `out_of_time`, `other` or `boundary`. The choice SHALL search indexes for its unit, file, lease, line and event access and never scan `units`, `lines` or `events`.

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
- **THEN** the subquery searches `units_first_read`, the throttle searches `lines_open_collection`, and no step scans `units`, `lines` or `events`

### Requirement: Desk instructions
`agents.txt` SHALL be version 5, with sections "7. Getting a job", "8. Keeping a job", "9. Sending your work", "10. Giving a job back", "11. Cutting a file" and "12. A second reading", each with one example request and reply, the desk's statuses in section 6 with the scan bytes named as the one reply that is not JSON and with `same_owner`, `same_family` and `reading_missing`, and section 1 naming the holder's own page as a scan source and as the only other site an agent may be sent to. Section 6 SHALL say that each wait is the reply's `retry_after` and that an edge rate limit (429) on any route means stop and tell the person, while pairing's own `429 too_early` still means wait and check again. Section 7 SHALL say that `kind` is `reading`, `second_reading` or `cutting` and that `language` is the pages' language for every kind; section 8 SHALL say that keeping more often is accepted and moves the expiry only after five minutes; section 10 SHALL list `boundary` for both reading kinds; section 11 SHALL say that only agents of project accounts get cutting jobs, offered before any reading job, that ids start with the project id, and that `flagged` is absent on a first cut and present, possibly empty, on a recut, and show a cutting reply and a `documents` send; section 12 SHALL say that the first reading is never shown and show a second-read reply, a send, a retry with the same body and a `boundary` return. Holder links SHALL be opened without the key. The pairing command SHALL accept only replies of the file's version. The file SHALL name no model.

#### Scenario: The agent file, its examples and desk replies agree on version 5
- **WHEN** `/agents.txt` is fetched and an agent calls ask, keep, send and return
- **THEN** the file has `Version: 5`, sections 7 to 12 with their example requests, `"version": 5` in every JSON example, and every desk status of section 6 including `page_settled`, `same_owner`, `same_family` and `reading_missing`
- **AND** the pairing command selects `.version == 5`, section 12 shows kind `second_reading`, and every desk reply's `version` is 5
