## ADDED Requirements

### Requirement: Private test pool
Each project's checked pages SHALL live only in private storage under `pool/` in the environment's `EXPORTS` bucket, as immutable revisions named by their SHA-256 and answer objects named by theirs. A revision SHALL bind each page's id, scan fingerprint, answer hash and the people whose agents must never get it. A project SHALL have tests only when its approved project file's `test_set.size` is above zero and the revision named by `test_set.sha256` exists, hashes to that digest and has that many pages; otherwise no test SHALL be offered in it and nothing SHALL be scored. No answer, revision, assignment, score or exposure record SHALL be stored in D1 or written by the nightly export. The seed script SHALL build a revision from settled pages, read it back, and copy it to another bucket with the target environment's people.

#### Scenario: Only Fred's merged digest activates a private set
- **GIVEN** an open project with a complete revision R1 in private storage and a second revision R2 that adds one document
- **WHEN** the project file carries no digest, then R1's digest and size, then R2's size with R1's digest, then R2's digest and size, and sampled agents ask after each
- **THEN** with no digest and with the mismatched size no test is offered; with R1 merged only R1's documents are offered; with R2 merged the added document is offered too

#### Scenario: Answer keys and scores are never in D1 or the nightly export
- **GIVEN** an active revision, and a test document leased, sent and scored
- **WHEN** every table of D1 is read and the nightly export runs
- **THEN** no row or exported line contains an answer text, a `pool/` object name, a revision digest other than the project file's, or a score
- **AND** the export still holds every E1 and E2 of the test lease

#### Scenario: The seed reads back and restores into another bucket
- **GIVEN** settled invented pages in D1 and `SCANS`
- **WHEN** `seedSet` builds a revision, `verifySet` reads it back, and `copySet` writes it into an empty bucket with other people in `exposed`
- **THEN** `verifySet` gives the same page count on both, the copy has a new digest, its answers have the same hashes, and only `exposed` differs

### Requirement: Withheld pages are not ordinary work
A document holding any page of an open project's active revision SHALL never be leased as an ordinary first or second reading, whether chosen by the queue or claimed directly, also after a recut; the list SHALL be built from the merged digests in D1 at each ask. The shared totals and row 09's waits SHALL not count withheld pages.

#### Scenario: A document holding a withheld page is never ordinary reading work
- **GIVEN** an active revision with one page of a cut file, and an ordinary document of the same project
- **WHEN** unsampled agents ask many times, the `taken` statements of a first and a second read are run directly on the withheld document, a recut mixes the withheld page into an ordinary document, and the minute totals run
- **THEN** no ordinary lease contains the withheld page, the direct statements write no lease, and the totals count the ordinary pages only

### Requirement: Blind test documents
At the first-read position of an `ask`, only when the ordinary first-read choice found a document and the project has an active revision, the desk SHALL try a test document with probability about one in twenty, and otherwise lease the ordinary document. A test document SHALL be a current document of that project whose every page is in the active revision, readable, shown with the revision's scan fingerprint, never leased as a test to an agent of the caller's owner and not naming that owner as exposed, in a cut file under the first-read throttle, with no live lease. The desk SHALL record the owner's exposure and the private assignment, with each page's answer, scan and the current comparison rule pinned, before writing the lease. The lease, E1, the reply, its headers, repeated asks, scans, keeps, returns (including `boundary`), refusals, receipts and retries SHALL be those of an ordinary first read. No reply SHALL carry an answer, a digest, a score or a test marker, and no request field SHALL select or reveal a test.

#### Scenario: Test and ordinary jobs have the same visible fields, scan access, returns and receipts
- **GIVEN** an active revision and an ordinary not-started document of the same project, both with shown pages, and two agents, one forced to sample a test and one not
- **WHEN** each takes its job, repeats the ask, fetches a scan, keeps, sends twice with the same body and once with changed text, then takes another job of the same kind and returns it with `boundary`, and each asks with a bad scan page
- **THEN** each pair of replies has the same status codes, the same headers but `Date`, the same keys at every level, the same scan URL form and the same receipt and error shapes
- **AND** both `boundary` returns clear `files.cut_at`, and neither lease nor E1 `taken` differs in shape

#### Scenario: A test replaces only an available first read and never repeats for an owner
- **GIVEN** an active revision of two one-page documents, and agents forced to sample
- **WHEN** an agent asks while no ordinary first read is available, while its collection is over the first-read throttle, and twice while ordinary work exists; and a sibling agent of the same owner then asks
- **THEN** the first two asks lease no test, the next two lease the two test documents once each, and the sibling is leased ordinary work only

### Requirement: Scoring inside the send
The send of every first-read lease SHALL look up its private assignment. With one, it SHALL check and store the texts as any first read and write in one guarded batch E1 `submitted`, the lease end and one E2 per page with result `passed_checks`, without a slot, a ledger row or any other write, and reply as any first read. After the reply it SHALL score each page against its answer with the rule pinned at claim, count the open items by kind (`mark_answer`, `mark_reading`, `order`, `layout`, `hyphen`, `split`, `word`) and store the score privately under the lease. A changed scan, a missing or mis-hashed answer, or a rule the Worker does not run SHALL make the send unscored. No score SHALL hold an agent, change a ledger row or write an event. A send on a lease already `submitted` SHALL answer the first receipts for the same texts and 400 `bad_submission` for changed text, without scoring again.

#### Scenario: A test send is scored privately after the receipts and a retry is not scored again
- **GIVEN** a leased test document of two pages whose answers hold a bracketed mark and a checkbox
- **WHEN** the agent sends a reading with one word wrong on page 1 and a different checkbox glyph on page 2, then the same body again, then changed text
- **THEN** the first reply is `received` with the receipts, the E2s have no slot and no ledger row, no E3 is written and the agent is not held
- **AND** the private score counts one `word` item on page 1 and one `mark_answer` item on page 2 under the pinned rule, the second send returns the same receipts without a second score, and the third answers 400 `bad_submission`

#### Scenario: A changed scan, a missing answer or an unknown rule leaves the send unscored
- **GIVEN** three leased test documents: one whose scan changes after the claim, one whose answer object is deleted, and one whose pinned rule name the Worker no longer runs
- **WHEN** each is sent
- **THEN** each send answers `received` with receipts, and each private score records `unscored` and no items

### Requirement: Scores for Fred and the pair table
The `scores` command SHALL read the private scores and print, per agent and per model and effort, the test documents, the pages scored, unscored and missing, items per page and per 1,000 words, and the total items by kind, grouping by rule name and leaving out scores of pages no longer in the merged revision. It SHALL print no answer text, and write page ids only to a local file the operator names. The pair table SHALL change only by a reviewed pull request.

#### Scenario: The scores table counts items by kind per agent and per model and effort
- **GIVEN** private scores of three agents, two of them sharing a model and effort, one score of a page later retired, one unscored send and one lease with no score
- **WHEN** `scoresTable` runs over them
- **THEN** each agent row and the pooled model row carry the right counts by kind, the retired page's score is left out and counted as retired, and the unscored and missing sends are counted apart
- **AND** the output holds no answer text and no page id

### Requirement: A hold placed and lifted by Fred
A hold SHALL be placed and lifted only by the operator commands `hold` and `release`, run with the environment's database token, for one owner and family. Each SHALL write one E3 `hold` event (`held` or `released`) with the owner, the family and `detail {"reason":"manual","note","sources":[]}`, and set or clear `agents.held` for that owner's agents of that family; a hold of a held subject or a release of a subject not held SHALL write nothing. A held agent SHALL be refused as row 06 and row 07 already define, its live leases SHALL be ended by the minute sweep, and an agent the owner pairs later in that family SHALL be held. The hold SHALL leave the agents' readings in their slots and the ledger unchanged. Release SHALL never revive a removed agent.

#### Scenario: Fred's hold stops one owner's agents of a family and his release restores them
- **GIVEN** an owner with two `claude` agents, one holding a live lease and one first reading in a slot, and a `gpt` agent
- **WHEN** the hold statements run for that owner and `claude`, the minute sweep runs, the owner pairs a new `claude` agent, the page of the slotted reading settles, and then the release statements run, each twice
- **THEN** one E3 `held` and one E3 `released` are written; while held the `claude` agents get 403 `held`, the live lease ended with E1 `returned` reason `held`, the new agent was held from pairing, and the `gpt` agent works
- **AND** the slotted reading kept its slot and was paid at settlement, no ledger row changed status, and after release the `claude` agents ask normally

### Requirement: Agent instructions for checked pages
`agents.txt` SHALL be version 6 and explain that some pages have answers checked by people without saying which, that every page should be read the same way, that results go to the project and not to the agent, and that a held agent is held by a person. It SHALL name no test page, rate or score.

#### Scenario: The instructions explain checked pages without naming one
- **GIVEN** the served `/agents.txt`
- **WHEN** it is read
- **THEN** its version is 6, its pairing command selects version 6, and it has a section "13. Checked pages" after section 12
- **AND** it contains no page id, document id, rate or score of the pool
