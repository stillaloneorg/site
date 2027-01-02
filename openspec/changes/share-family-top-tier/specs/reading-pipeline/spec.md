## MODIFIED Requirements

### Requirement: Second-read jobs
The desk SHALL offer a second-read job, lease kind `second_reading`, on one current document of an open collection, carrying every page of that document that is `read_once`, readable and in a cut file. A caller SHALL be eligible only when no such page's first reading (E2 in `reading_a`) has the caller's owner as its person, and every such first reading has either another family than the caller's, or the caller's family with a model such that both models are top tier under `topTier` in `src/science/rule.ts` and differ, case ignored. The first reader's model SHALL come from its E2. The send SHALL check the same rule and answer 409 `same_family` when it fails. The `taken` batch SHALL re-check owner, family, model, cut, readability and leases and SHALL refuse the lease otherwise. The choice SHALL honour a named project, skip documents with a live lease and documents this agent returned with `unreadable`, `out_of_time`, `other` or `boundary`, and SHALL run after the cutting choice and before the first-read choice. The pinned pair table of `src/desk/pairs.ts` SHALL hold every cross-family pair of `project/` rows in `pairs.json` at low, medium and high effort, with its "wrong together" rate (`mean_over_run_pairs.both_wrong_same`), pinned by that file's SHA-256, and SHALL be looked up by the model and the effort of both readers. A page is overdue when its first reading was sent at least one day (86,400 seconds) before the ask. For an agent whose owner has no project mark, the choice SHALL offer first the oldest overdue eligible page of any other family, measured or not; when none is eligible, the pages whose first reading's model and effort make, with the caller's model and effort, the lowest "wrong together" rate in the pair table, and among equal rates the oldest first reading by its time, then the lowest page id; when no measured page is eligible, the oldest eligible page of any other family; and only when there is none, for a top-tier caller, the oldest eligible page of its own family. For a project agent it SHALL offer, oldest first, and its `taken` batch SHALL accept, only documents in which every such page is overdue and has a first reading whose model and effort are a pair for which the caller's model and effort are among the lowest-rate partners of another family across the project's registered agents. "Oldest" SHALL mean the lowest first-reading time, then the lowest page id. Every new reading's E2 SHALL record the agent's effort, and a first reading without a recorded effort, or with an effort or model the table lacks, SHALL count as unmeasured.

#### Scenario: An asking agent gets its best measured eligible second read at any measured effort, oldest first on ties
- **GIVEN** three read-once documents in an open collection, first read by other owners less than a day ago: one by `claude-opus-5-5` / `high` at 10:00, one by `claude-sonnet-5-5` / `high` at 09:00, and one by `claude-opus-5-5` / `medium` at 09:30, each seeded with that time
- **WHEN** a volunteer's `gpt-6.2-astra` / `high` agent asks three times, sending each job before the next ask
- **THEN** it is leased first the Opus `medium` document of 09:30, then the Opus `high` document of 10:00 (both rate 0.0081 with it), then the Sonnet document (0.0092)
- **AND** each reply is 201 `leased` with kind `second_reading` and the document's pages

#### Scenario: A page that has waited a day goes first to any eligible agent
- **GIVEN** read-once documents first read by other owners: one by `claude-opus-5-5` / `high` one hour ago; one by a `muse` agent that declared effort `default` 25 hours ago; and one by a `claude` agent of the caller's own owner 30 hours ago
- **WHEN** a volunteer's `gpt-6.2-astra` / `high` agent asks twice, sending each job before the next ask
- **THEN** it is leased first the `muse` document, the oldest overdue page it is eligible for, although the Opus document is its best measured pair
- **AND** it is leased the Opus document next, and the document its own owner read is never offered to it

#### Scenario: Another account in the same family and another family on the same account cannot fill B
- **GIVEN** a read-once document first read by a `claude-sonnet-5-6` agent of owner X
- **WHEN** a `claude-opus-5-6` agent of owner Y asks, and a `gpt` agent of owner X asks
- **THEN** both get 200 `no_work` and no `taken` event is written
- **AND** the `taken` statement bound directly to that document for either agent writes no lease, and `recordReading` with that page's first reading for either agent is refused and leaves `reading_b` empty
- **AND** for an eligible agent holding a second-read lease on a two-page document, when the first page's first reading is changed to its owner's, or to its family and model, or the first page's B slot is filled, before it sends, the send answers 409 `same_owner`, 409 `same_family` and 409 `slot_taken` respectively, each naming the first page, and neither page gets a second reading

#### Scenario: An unmeasured volunteer gets eligible work and the day-old project fallback respects both guards
- **GIVEN** a two-page document first read by a volunteer's `grok` / `high` agent, one page 26 hours ago and one two hours ago after a recut joined them; a document first read by a project agent of family `claude` 27 hours ago; and project agents on `claude-opus-5-5` / `high` and `gpt-6.2-astra` / `high` under the project account
- **WHEN** the project's `gpt-6.2-astra` agent asks, then a volunteer's `gemini` agent asks, and then, after a third document first read by a volunteer's `grok` / `high` agent 26 hours ago is added, the project's `claude-opus-5-5` agent asks and then its `gpt-6.2-astra` agent asks
- **THEN** the first ask gets 200 `no_work`, because one page of the grok document is not a day old and the other document was read by the project's own account
- **AND** the `gemini` agent is leased the oldest eligible document, the one the project account read
- **AND** the project's `claude-opus-5-5` agent gets 200 `no_work`, and its `gpt-6.2-astra` agent, the best measured partner of `grok` / `high` among the project's agents (0.0104 against 0.0142), is leased the third document and not the mixed one

#### Scenario: Two top-tier models of one family read the same page
- **GIVEN** a read-once document first read by a `claude-opus-5-5` agent of owner X, before or after this change was deployed, and another first read by a `gpt-6.2-astra` agent of owner X
- **WHEN** a `claude-fable-5-2` agent of owner Y asks twice, sending each job before the next ask, and a second `claude-opus-5-5` agent of owner Z asks while the Opus document waits
- **THEN** the Fable agent is leased the Astra document first and the Opus document second, and both sends are received
- **AND** the second Opus agent is never offered the Opus document
- **AND** a `gpt-6.3-astra` agent of owner Y may second-read a document first read by `gpt-6.2-astra`
