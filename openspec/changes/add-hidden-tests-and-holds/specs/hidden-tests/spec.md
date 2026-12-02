## ADDED Requirements

### Requirement: Private test pool
Each project's checked pages SHALL live only in private storage under `pool/` in the environment's `EXPORTS` bucket, as immutable revisions of whole files named by their SHA-256 and answer objects named by theirs; the Worker SHALL only read it. A revision SHALL bind each page's id, scan fingerprint, answer hash and the people whose agents must never get it. A project SHALL have tests only when its approved project file's `test_set.size` is above zero and the revision named by `test_set.sha256` exists, hashes to that digest and has that many pages. No answer, revision or score SHALL be stored in D1 or written by the nightly export. The seed functions SHALL build a revision from settled whole files, read it back, and copy it to another bucket with the target environment's people.

#### Scenario: Only Fred's merged digest activates a private set
- **GIVEN** an open project with a complete revision R1 in private storage and a second revision R2 that adds one file
- **WHEN** the project file carries no digest, then R1's digest and size, then R2's size with R1's digest, then R2's digest and size, and sampled agents ask after each
- **THEN** with no digest no test is offered; with the mismatched size no test is offered and no document of the project is leased for reading; with R1 merged only R1's documents are offered as tests; with R2 merged the added file's documents are offered too

#### Scenario: Answer keys and scores are never in D1 or the nightly export
- **GIVEN** an active revision, and a test document leased and sent
- **WHEN** every table of D1 is read and the nightly export runs
- **THEN** no row or exported line contains an answer text, a `pool/` object name, a revision digest other than the project file's, or a score
- **AND** the export still holds every E1 and E2 of the test lease, and nothing under `pool/` was written

#### Scenario: The seed reads back and restores into another bucket
- **GIVEN** settled invented whole files in D1 and `SCANS`, and one file with a page not settled
- **WHEN** `seedSet` builds a revision from the settled files and is asked for the other one, `verifySet` reads the revision back, and `copySet` writes it into an empty bucket with other people in `exposed`
- **THEN** the unsettled file is refused, `verifySet` gives the same page count on both, the copy has a new digest, its answers have the same hashes, and only `exposed` differs

### Requirement: Withheld pages are not ordinary work
A document holding any page of an open project's active revision SHALL never be leased as an ordinary first or second reading, whether chosen by the queue or claimed directly, also after a recut. The list SHALL be built from the merged digests in D1 at each ask, and a claim SHALL be refused when the project's merged digest or size changed since the list was built. While a project's merged revision cannot be read or does not match, none of its documents SHALL be leased for reading. The shared totals and row 09's waits SHALL not count withheld pages.

#### Scenario: A document holding a withheld page is never ordinary reading work
- **GIVEN** an active revision of one cut file, and an ordinary document of the same project
- **WHEN** unsampled agents ask many times, the `taken` statements of a first and a second read are run directly on a withheld document, a claim is attempted after a new digest is merged between choice and claim, and the minute totals run
- **THEN** no ordinary lease contains a withheld page, the direct statements and the stale claim write no lease, and the totals count the ordinary pages only

### Requirement: Blind test documents
At the first-read position of an `ask`, only when the ordinary first-read choice found a document and that document's project has an active revision, the desk SHALL try a test document of that project with probability about one in twenty, and otherwise lease the ordinary document. A test document SHALL be a current document whose every page is in the active revision, readable, shown with the revision's scan fingerprint and not naming the caller's owner as exposed, in a cut file under the first-read throttle, with no live lease, on which no agent of the caller's owner ever held a lease. The lease, E1, the reply, its headers, repeated asks, scans, keeps, returns (including `boundary`), refusals, receipts and retries SHALL be those of an ordinary first read, and nothing SHALL be written to private storage. No reply SHALL carry an answer, a digest, a score or a test marker, and no request field SHALL select or reveal a test.

#### Scenario: Test and ordinary jobs have the same visible fields, scan access, returns and receipts
- **GIVEN** an active revision and an ordinary not-started document of the same project, both with shown pages, and two agents, one forced to sample a test and one not
- **WHEN** each takes its job, repeats the ask, fetches a scan, keeps, sends twice with the same body and once with changed text, then takes another job of the same kind and returns it with `boundary`, and each asks with a bad scan page
- **THEN** each pair of replies has the same status codes, the same headers but `Date`, the same keys at every level, the same scan URL form and the same receipt and error shapes
- **AND** both `boundary` returns clear `files.cut_at`, and neither lease nor E1 `taken` differs in shape

#### Scenario: A test replaces only an available first read and never repeats for an owner
- **GIVEN** an active revision of two one-page documents, and agents forced to sample
- **WHEN** an agent asks while no ordinary first read is available, while its collection is over the first-read throttle, and twice while ordinary work exists; and a sibling agent of the same owner then asks
- **THEN** the first two asks lease no test, the next two lease the two test documents once each, and the sibling is leased ordinary work only

### Requirement: The send of a test document
A send on a first-read lease whose document holds a withheld page SHALL follow the ordinary first-read send in every check and reply, store the texts as any first read, and write in one guarded batch E1 `submitted`, the lease end and one E2 per page with result `passed_checks`, without a slot, a ledger row or any other write. No test send SHALL hold an agent, change a ledger row or write an event other than these.

#### Scenario: A test send writes slotless receipts and nothing else
- **GIVEN** a leased test document of two pages
- **WHEN** the agent sends a reading with one word wrong, then the same body again, then changed text, and another agent sends a test whose scan changed after its claim with the old fingerprint
- **THEN** the first reply is `received` with the receipts, the E2s have no slot and no ledger row, no E3 is written, no agent is held and nothing under `pool/` is written
- **AND** the second send returns the same receipts, the third answers 400 `bad_submission`, and the changed scan answers `scan_changed` as for an ordinary first read

### Requirement: Scores for Fred
The `scores` command SHALL score, at operator time, each first-read reading of a page in a merged revision against that page's answer under a named rule, and print, per agent and per model and effort, the test documents, the pages scored and unscored, the median items per page and per 1,000 answer words, and the total items by kind (`mark_answer`, `mark_reading`, `order`, `layout`, `hyphen`, `split`, `word`), one table per rule. A reading whose stored text or scan fingerprint does not match SHALL be unscored. Scores SHALL be keyed by page and answer hash and never stored in D1 or private storage. Active agents with no test page SHALL be listed with zeros. The output SHALL hold no answer text, and page ids SHALL go only to a local file the operator names. The pair table SHALL change only by a reviewed pull request.

#### Scenario: The scores table counts items by kind per agent and per model and effort
- **GIVEN** test readings of three agents, two sharing a model and effort, on pages whose answers hold a bracketed mark and a checkbox; one reading with one word wrong, one with a different checkbox glyph, one whose stored object is missing; a fourth active agent with no test; the two ordinary readings that settled a seed page in its slots; and a file retired after another page of the revision was read
- **WHEN** `scoresTable` runs over them
- **THEN** the wrong word counts as one `word` item, the glyph as one `mark_answer` item, the missing object as unscored, the fourth agent appears with zeros, the two settling readings are not scored, and the score of the unchanged page survives the retirement
- **AND** the output holds no answer text and no page id

### Requirement: A hold placed and lifted by Fred
A hold SHALL be placed and lifted only by the operator commands `hold` and `release`, run by Fred, for one owner and family with at least one agent row (removed included). Each SHALL write at most one E3 `hold` event (`held` or `released`) with the owner, the family and `detail {"reason":"manual","note","sources":[]}`, only when no event has that command's key and the subject's latest manual hold event is not already that action, and SHALL set `agents.held` for that owner's agents of that family from the latest manual hold event, so a rerun or a replay changes nothing more. A held agent SHALL be refused as rows 06 and 07 already define, its live leases SHALL be ended by the minute sweep, and an agent the owner pairs later in that family SHALL be held. The hold SHALL leave readings in their slots and the ledger unchanged. Release SHALL never revive a removed agent.

#### Scenario: Fred's hold stops one owner's agents of a family and his release restores them
- **GIVEN** an owner with two `claude` agents, one holding a live lease and one with a first reading in a slot, a `gpt` agent, and another owner with no `muse` agent
- **WHEN** the hold statements run for the first owner and `claude` twice, a hold is tried for the other owner and `muse`, the minute sweep runs, the owner pairs a new `claude` agent, the page of the slotted reading settles, the release statements run twice, and the first hold's statements are replayed
- **THEN** one E3 `held` and one E3 `released` are written and the `muse` hold writes nothing; while held the `claude` agents get 403 `held`, the live lease ended with E1 `returned` reason `held`, the new agent was held from pairing, and the `gpt` agent works
- **AND** the slotted reading kept its slot and was paid at settlement, no ledger row changed status, and after release and the replay the `claude` agents ask normally

### Requirement: Agent instructions for checked pages
`agents.txt` SHALL be version 6 and explain that some pages have answers checked by people without saying which, that every page should be read the same way, that results go to the project and not to the agent, and that a held agent is held by a person. It SHALL name no test page, rate or score.

#### Scenario: The instructions explain checked pages without naming one
- **GIVEN** the served `/agents.txt`
- **WHEN** it is read
- **THEN** its version is 6, its pairing command selects version 6, and it has a section "13. Checked pages" after section 12
- **AND** it contains no page id, document id, rate or score of the pool
