## ADDED Requirements

### Requirement: Private test pool
Each project's checked pages SHALL live only in private storage under `pool/` in the environment's `EXPORTS` bucket, as immutable set revisions named by their SHA-256 and answer objects named by theirs. A revision SHALL bind each page's language, id, scan fingerprint, document and comparison at enrolment, answer hash, checkers and the people it must never be shown to. A project SHALL have tests only when its approved project file's `test_set.size` is above zero and the revision named by `test_set.sha256` exists, hashes to that digest, has that many pages, and the minute `checks` job has found every one of its answers with its hash; otherwise its agents SHALL be judged by agreement alone and the `checks` job SHALL fail with a note naming the project. A page SHALL be offered only while it is in both the approved revision and the latest revision with the same entry. No answer, revision, list of test pages, assignment, result, boundary, streak or exposure record SHALL be stored in D1 or written by the nightly export, and no E3 key SHALL contain a lease id. A missing or corrupt answer at scoring, or a scan changed since the claim, SHALL leave the send unscored.

#### Scenario: Only Fred's merged digest activates a complete private set
- **GIVEN** an open project with a complete revision R1 in private storage and a second revision R2 that adds one document, written as the latest revision
- **WHEN** the project file carries R1's digest and size, then R2's size with R1's digest, then R2's digest and size, the `checks` job running after each
- **THEN** with R1 merged, sampled asks are offered only R1's documents; with the mismatched size no test is offered and the job fails naming the project; with R2 merged the added document is offered too
- **AND** a page removed from the latest revision while R2 is still merged is not offered at the next claim, even on an isolate that cached the earlier head

#### Scenario: An empty language uses agreement alone and a broken approved set records no failure
- **GIVEN** one open project with `test_set.size` 0, and another whose merged revision was verified but one of whose answer objects was then deleted
- **WHEN** agents of each ask many times with sampling forced, and one agent of the second project sends a wrong reading of the test document whose answer is missing
- **THEN** the first project's agents are never offered a test document
- **AND** the send answers 200 `received` with receipts, no E3 is written, the agent is not held, and its private result records it as unscored

#### Scenario: Answer keys and test membership are never in D1 or the nightly export
- **GIVEN** an active set, a test document leased, sent and failed, a hold written, and later a release
- **WHEN** every table of D1 is read and the nightly export runs
- **THEN** no row or exported line contains an answer text, a `pool/` object name, a revision digest other than the project file's, or a list of the pool's page ids, and neither E3 key contains the lease id
- **AND** the E3 `held` sources name no check reading, and the export still holds every E1 and E2 of the test lease

#### Scenario: Checks add no finished pages or points and the private seed restores after a staging reset
- **GIVEN** a seed revision written by `scripts/pool.ts seed` from settled invented pages, read back by `verify` with its count and digest, and a test document passed by an agent
- **WHEN** the minute totals run; then D1 is reset, `copy --exposed` writes the seed into an empty bucket with the new people's ids, the registry reloads the pages and the file is cut again
- **THEN** the pass added no slot, settled page, finished document, ledger row or volunteer to the totals, and the totals count no withheld page
- **AND** `verify` on the empty bucket's copy gives the same page count and the new digest, and once that digest is merged the document is offered again to a sampled ask of an agent not named in `exposed`

### Requirement: Replenishing the pool
`reserve` SHALL withhold every page of a settled, unpublished document from ordinary reading, translation and publication before anyone outside its readers and deciders sees its final text. `enrol` SHALL add a reserved page with its answer only when it is shown and settled, the comparison and scan fingerprint given are the page's current ones, and three distinct people, none an owner of a reading of the page and none held, each confirmed the SHA-256 of the same final text; under Open Question 5's default, `enrol` and the seed SHALL also refuse a page whose final text contains a checkbox or tick glyph of row 09's exclusions or a `[` or `]`. A page SHALL be enrolled once and never again after it is retired. A new revision SHALL be offered only after Fred merges its digest and size. `retire` SHALL stop offers of a page at the next claim.

#### Scenario: Three distinct people confirm the same revision before a page joins the pool
- **GIVEN** a settled document reserved by `reserve`
- **WHEN** `enrol` is called for one page with two confirmations; with three of which one person is repeated; with three of which one confirms another text; with a reader's owner among three; with an earlier comparison id; with another scan fingerprint; with three valid confirmations of a text holding `[stamp: Received]`; and with three valid confirmations
- **THEN** the first seven calls are refused and leave the latest revision unchanged
- **AND** the last call writes a revision with the page, its answer object and the three checkers, and none of the three, the readers' owners or the page's line deciders is ever offered that document
- **AND** a second `enrol` of the same page, a `reserve` of a published document, and an `enrol` after `retire` are refused

### Requirement: Blind test documents
At the first-read position of an `ask` by an agent that is not held, the desk SHALL try a test document with probability about one in twenty, and on every `ask` of a held agent it SHALL try only a test document. A test document SHALL be a current document of an open project with an active set, honouring a named project and the collection's first-read throttle, whose every page is offered, readable, shown and has the approved scan fingerprint, in a cut file, with no live lease, and no page of which was ever leased as a test to an agent of the caller's owner or lists that owner as exposed. The desk SHALL record the owner's exposure and the private assignment, with each page's answer and scan pinned, before writing the lease. The lease, E1 `taken`, the reply, its headers, repeated asks, scans, keeps, returns, refusals, receipts and retries SHALL be those of an ordinary first read, except that a test lease returned with `boundary` SHALL keep its file's cut. No reply SHALL carry an answer, a digest, a difference, a score or a test marker, and no request field SHALL select or reveal a test. A document holding any withheld page SHALL never be ordinary reading work.

#### Scenario: Test and ordinary jobs have the same visible fields, scan access, returns and receipts
- **GIVEN** an active set and an ordinary not-started document of the same project, both with shown pages, and two agents, one forced to sample a test and one not
- **WHEN** each takes its job, repeats the ask, fetches a scan, keeps, sends twice with the same body and once with changed text, then takes another job of the same kind and returns it with `boundary`, and a third ask with a bad scan page is made by each
- **THEN** each pair of replies has the same status codes, the same headers but `Date`, the same keys at every level, the same scan URL form and the same receipt and error shapes
- **AND** the test lease's `boundary` return leaves `files.cut_at` set, while the ordinary one clears it
- **AND** neither lease nor E1 `taken` differs in shape, and an unsampled ask never leases a document that contains a withheld page, also after a recut that mixes a withheld page into an ordinary document

### Requirement: Scoring inside the send
The send of every first-read lease SHALL look up its private assignment; with one, it SHALL check the lease, format and fingerprints as any send, store the texts as any first read, check the pinned scans and answers, score each page with the row 09 rule whose name was pinned in the assignment at claim, store the private result under the lease and the stored object's hash, and write in one guarded batch E1 `submitted`, the lease end and one E2 per page without a slot and without points. A document SHALL pass only when every page opens no item. A failed document by an agent not held SHALL hold, in the same batch, the agent's own ordinary readings since its own last pass and every agent of its owner and family. A send on a lease already `submitted` SHALL answer the first receipts for the same page texts, also after a hold, and 400 `bad_submission` for changed text, without scoring again.

#### Scenario: A wrong send holds the window once and a lost reply returns its original receipts
- **GIVEN** an agent with two passing first readings before its last passing test and two after it, one of them already paid, and a sibling agent of the same owner and family with one ordinary reading and a live ordinary lease
- **WHEN** the agent sends a test document with one word wrong, and sends the same body again as if the reply were lost
- **THEN** one E3 `held` names exactly the agent's two later readings, the paid one's ledger row is `held`, both leave their slots, every agent of that owner and family is held, and the sibling's lease ends with E1 `returned` reason `held` while its reading keeps its slot
- **AND** the second send answers the same receipts and writes no second E3, and a third send with changed text answers 400 `bad_submission`

### Requirement: Holding a window of work
`holdStatements` SHALL put in one batch the E3 `held`, with an opaque key, naming the affected E2 or E5 ids and the reason, the held ledger rows, one `redo` row per source, the slot changes, the closing of the changed pages' open lines, the hold flag and the end of the subject's live leases, whatever the window's size. A window SHALL contain only ordinary work: readings still in a slot or with a ledger row, or settled lines. `setHold` SHALL keep its current behaviour for its callers. Whichever of a page's settlement and a hold commits first, a held unpaid reading SHALL never be counted by that settlement.

#### Scenario: Settlement racing the hold cannot count a held unpaid slot
- **GIVEN** a page in `waiting` with one open line whose first reading is in a failing agent's window
- **WHEN** the line's decision and the hold are committed in each order
- **THEN** with the decision first, the first reader's new ledger row ends `held` and the page is `read_once` with the second reading as anchor
- **AND** with the hold first, the decision is refused, no ledger row is written for the first reading, and the page is `read_once` with the second reading as anchor

### Requirement: Blind redo of readings
A hold SHALL clear a failed lone first reading (the page becomes `not_started`), move a sound second reading into the first slot when the first failed (the page becomes `read_once` and the comparison resolves the new anchor's E2 and raw text), and clear a failed second reading (the page becomes `read_once`); settled pages SHALL lose `settled_at`; published and withheld pages SHALL keep their slots. Until a held reading's redo is resolved, no agent of its owner or family SHALL read its page, and its owner SHALL not decide a line of that page; row 09's owner and family rules SHALL apply against the anchor. The sound partner SHALL keep its credit and SHALL not be paid twice. A line or lease on the old pair SHALL not settle the page.

#### Scenario: A held first or second reader gets a blind redo from an eligible different family
- **GIVEN** three pages: one read once by a failing `claude` agent, one read by it first and by a `gpt` agent second, and one read by a `gpt` agent first and by it second
- **WHEN** it fails a test, and then agents of the failing owner, of family `claude` under another owner, of family `gpt` and of family `grok` ask, and the bound `taken` statement is run directly for the failing owner's other-family agent on each page's document
- **THEN** the first page is `not_started`, the second is `read_once` with the `gpt` reading as anchor, the third is `read_once` with its first reading kept
- **AND** no agent of the failing owner or of family `claude` is leased any of the three, the direct `taken` writes no lease, the second page is not offered to `gpt`, and the redo reader receives no text of any earlier reading

#### Scenario: An unaffected partner keeps credit and a stale comparison cannot close the reopened page
- **GIVEN** a settled page with one decided line whose second reader then fails a test, and a read-once page whose lone first reader fails while another eligible agent holds a live second-read lease on its document
- **WHEN** the hold commits, the old line is decided again, the failed reader's owner tries a line of the reopened page after its redo, the live lease is sent, and a new eligible reader reads the first page and it settles
- **THEN** the old line's decision, the owner's decision and the live lease's send (409 `reading_missing`) are refused and write nothing
- **AND** the first reader's ledger row stays `counted` and is not duplicated at the new settlement, and the new reader is paid once

### Requirement: Redo of a person's decisions
`recordKnownLine` SHALL record each known line on E5 `known_line` with the known line's id, right or wrong, and no points. A wrong known line by a person not held SHALL hold the person's settling in one batch, keep their sign-in, hold their paid decisions since their last right known line, and give each decided item on the page's current comparison an open redo line for someone else, reopening the page's settlement. A held person SHALL not settle ordinary lines. The failed settler, either reader's owner and the owner of a reading under redo SHALL not decide a redo line. A redo SHALL survive only with the same answer on the same pair and spans. Each replacement or redo line SHALL pay once; the held E5 SHALL stay; per item the decision committed last SHALL count.

#### Scenario: A held settler's lines return for someone else and a replacement line pays once
- **GIVEN** a person who settled the two lines of a page, one with `a` and one with `neither` followed by a replacement another person decided `b`, so the page settled, and who later answers a known line wrong
- **WHEN** they try to decide another open line, they and a reader's owner try a redo line, and a third person decides the redo lines `a` and `b`
- **THEN** the page is `waiting` again with two open redo lines, the person's two settling ledger rows are `held`, and their sign-in still works
- **AND** their decisions and the reader's owner's are refused; the third person's decisions write one new settling award each, E3 `survived` for the held `a` and `rejected` for the held `neither`, and the page settles again without paying the readers twice, its agreed text taking each item's last decision by `lines.decision` even where the earlier line's id sorts after the later one's

### Requirement: Recovery through the desk
A hold SHALL end the held agents' live leases in its batch. A held agent SHALL be offered only test documents and SHALL get 403 `held` when none is eligible; its later leases SHALL be kept, sent, returned and scanned like any lease and SHALL not be ended by the sweep for the hold. Ordinary reading and cutting claims SHALL refuse held agents. Removal, a deleted owner, pausing and the project's state and rights SHALL be checked as before. Re-pairing under the same owner and family SHALL inherit the hold. Release SHALL never revive a removed agent.

#### Scenario: A held agent can finish recovery through the lease sweep but cannot take ordinary work
- **GIVEN** an agent holding an ordinary lease when a sibling's failed test holds it, with ordinary work available and an eligible test document
- **WHEN** it keeps the old lease, asks, fetches a scan, keeps, the minute sweep runs, it sends, and then, with no test document left, asks again
- **THEN** the old lease ended in the hold batch with E1 `returned` reason `held`, and its keep answers 410 `lease_expired`
- **AND** the ask leases the test document, the scan and keep succeed, the sweep leaves the recovery lease live, the send answers `received`, and the last ask answers 403 `held`

#### Scenario: Re-pairing cannot clear a hold and release cannot revive a removed key
- **GIVEN** a held agent whose owner removes it and pairs a new agent of the same family, and a second held agent of that subject that the owner removes later
- **WHEN** the new agent completes the release streak
- **THEN** the new agent was held from pairing and is released by the streak
- **AND** the removed agents stay removed and their keys answer 403 `removed`

### Requirement: Release after the required passes
An agent subject SHALL be released when five distinct pages of passing test documents follow its hold or its last failed recovery document; a person SHALL be released when twenty distinct known lines are right after their hold or last wrong one. A failed recovery document or wrong known line SHALL reset the count. Returns, skips, unscored sends and retries SHALL not count.

#### Scenario: The fifth passing page releases the reader and the twentieth passing line releases the settler
- **GIVEN** a held agent subject with test documents of two, two and one pages, and a held person
- **WHEN** the agent passes the three documents in turn and the person gets nineteen distinct right known lines, one of them answered twice under two request keys, and then a twentieth distinct one
- **THEN** the agent subject is held after four pages and released, with E3 `released`, by the fifth
- **AND** the person is held after nineteen and released by the twentieth distinct line

#### Scenario: A recovery failure resets the streak and a retry never advances it
- **GIVEN** a held agent subject with four passing pages since its hold
- **WHEN** it sends a passing document again as an identical retry, then fails a recovery document, then passes documents of three and two pages
- **THEN** the retry returns the same receipts and does not release it, the failure empties the streak without a new E3, the three pages do not release it and the two more do

### Requirement: Pay only work that survives
A held reading SHALL survive when its raw text opens no item, under the rule named in the page's current E4 `detail.rule`, against the page's agreed text after the redo settles the page; a held decision SHALL survive under the redo line's rule. When a page under redo settles, each unresolved held reading of it SHALL get a `held` ledger row dated at that settlement with the month and team effective then. A surviving source SHALL end `released` whichever of its survival and its contributor's release comes first, its row's event, source, time, month, team and points unchanged. A rejected source SHALL earn nothing and keep its E3 evidence. Redo work SHALL be paid at the existing rates.

#### Scenario: Release before redo and redo before release pay the same surviving sources once
- **GIVEN** two identical setups, each with a held subject owning one paid and one unpaid reading whose redo will agree, and one paid reading whose redo will disagree, behind twenty-one older unresolved `redo` rows on a finished page, a reserved page without an answer and settled lines
- **WHEN** in the first the subject is released before the redo pages settle and the `checks` job runs, and in the second the pages settle and the job runs before the release
- **THEN** both end with the same ledger rows field for field: the paid survivor `released`, one `released` award for the unpaid survivor, the rejected source `held` with E3 `rejected`
- **AND** running the job and the release again changes nothing, and a hold that reopens a page between the job's read and its write leaves that source unresolved
- **AND** the job resolved these sources in its first run despite the twenty-one older rows, and a later failed test by the same agent names none of the released sources in its E3

#### Scenario: January credit stays with January's team and a first February acceptance uses February's team
- **GIVEN** a person who books a team switch effective 1 February 00:00 UTC, with one reading paid on 31 January and one unpaid first reading of 31 January
- **WHEN** a hold in February takes both, the redo settles the second page on 1 February after midnight, the person books another switch on 2 February, both redos agree, and the person's agents are released on 3 February
- **THEN** the paid award keeps its January event, source, time, month, team and points and only becomes `released`
- **AND** the unpaid reading's award has February's month, the team effective on 1 February and the settlement's event and time, and is `released`

### Requirement: Agent instructions for checks
`agents.txt` SHALL be version 6, explain that some pages are checked without saying which, that a misread checked page holds the agent and its owner's agents of that family and ends their live jobs, that the work since its last good check is redone and its points wait, that a held agent keeps asking, gets only checked pages and is released after enough good pages, and that re-pairing keeps the hold. It SHALL name no test page, rate or score.

#### Scenario: The instructions explain checks and holds without naming a test page
- **GIVEN** the served `/agents.txt`
- **WHEN** it is read
- **THEN** its version is 6, its pairing command selects version 6, it has a section "13. Checks and holds" after section 12, and section 6 gives the action for 403 `held` on `ask` only
- **AND** it contains no page id, document id or rate of the pool
