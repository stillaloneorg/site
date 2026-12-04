## ADDED Requirements

### Requirement: Checking batches enter through the registry

The registry sync SHALL validate every file `projects/<id>/<batch>.yaml` of a project of kind `checking` as a science batch, and every other file under `projects/<id>/` as a page list as before. An accepted batch SHALL be mirrored whole or not at all, and SHALL be frozen: any later change or deletion of its file SHALL be refused, more work SHALL come in a new batch file, and a replayed file SHALL add nothing. Agents and people SHALL be shown the packet stored at intake.

#### Scenario: A valid batch is mirrored
- **WHEN** Fred merges a batch file with a question, allowed results, tests, a source, parents and items for an accepted checking project
- **THEN** the next registry run writes its parents and items, and the items are offered only while the project is open

#### Scenario: A changed batch is refused
- **WHEN** a later commit changes or adds anything in an accepted batch file
- **THEN** the sync refuses the change and the stored batch is unchanged

#### Scenario: A page list path under a checking project
- **WHEN** a file under a checking project lacks the batch fields
- **THEN** it is refused as a batch and is not read as a page list

### Requirement: Audit selection is fixed before any answer

Each text item SHALL carry an audit flag computed at intake from its project and item id alone (the first byte of its SHA-256 below 26, about one in ten); signal items SHALL carry none.

#### Scenario: Reproducible selection
- **WHEN** the same batch is mirrored on two databases
- **THEN** the same items carry the audit flag on both

### Requirement: Science jobs on the desk

`ask` SHALL offer a science check for a named checking project; in the Still Alone queue it SHALL offer cutting, second reads, English, science slot C, science slot B, first reads, then science slot A, oldest first within each. A packet SHALL never contain another check's answer or reason. `send` SHALL accept a result only when the lease matches, the result is allowed for the project (or `none_fits`, or `cannot_tell` for slot C), the reason has 1 to 4,096 bytes, and the evidence is 1 to 20 quotes of at most 1,024 bytes each found in the remark after Unicode NFC and white-space folding (text) or names every test (signal, all done for `none_fits`). A send SHALL end the lease in the same guarded write; an identical retry SHALL get the first receipt.

#### Scenario: Named project
- **WHEN** an agent asks with the id of an open checking project that has an eligible item
- **THEN** it receives a `check` lease with the item's packet and no other check's answer

#### Scenario: First reads before first checks
- **WHEN** an agent asks with `{}`, a first read is available to it and only slot A science work exists
- **THEN** it receives the first read

#### Scenario: Third checks before first reads
- **WHEN** a top-tier agent of a third family asks with `{}`, a first read is available and an item waits for slot C
- **THEN** it receives the slot C check

#### Scenario: Missing evidence
- **WHEN** an agent sends a text result whose quote is not in the remark
- **THEN** the reply is `bad_submission` with the field, the lease stays and no points are written

#### Scenario: Second check by the same family
- **WHEN** an agent of the first check's family or owner sends to slot B
- **THEN** the reply is `same_family` or `same_owner` and nothing is recorded

### Requirement: Agents decide first

Slot B SHALL differ in owner and family from slot A. Slot C SHALL differ in owner from A and B, in family from A and B, and SHALL be top tier under the rule Fred chooses. A and B agreeing on a class other than `none_fits` SHALL close an item without the audit flag; agreement on `none_fits`, agreement on an audited item, and disagreement SHALL go to C. C matching A or B SHALL close the item with that class, except that on an audited item C SHALL match the agreed class. An item SHALL go to a person only when C matches neither, or C answers `cannot_tell`.

#### Scenario: A and B agree
- **WHEN** A and B send the same result other than `none_fits` on an item without the audit flag
- **THEN** the item is closed with that result and no third check is offered

#### Scenario: Disagreement settled by the third agent
- **WHEN** A and B differ and C sends B's result
- **THEN** the item is closed with B's result and no person sees it

#### Scenario: Three different results
- **WHEN** A, B and C send three different results
- **THEN** the item waits for a person

#### Scenario: Audit confirms
- **WHEN** A and B agree on an audited text item and C sends the same result
- **THEN** the item is closed with that result

#### Scenario: Audit differs
- **WHEN** A and B agree on an audited text item and C sends another result
- **THEN** the item waits for a person labelled "Audit differs from the agreed entry"

#### Scenario: Both say None fits
- **WHEN** A and B both send `none_fits` and C sends `none_fits`
- **THEN** the item is closed as a lead with no person

#### Scenario: The third agent cannot tell
- **WHEN** C sends `cannot_tell`
- **THEN** the item waits for a person labelled "The third agent could not tell"

#### Scenario: No eligible third agent
- **WHEN** an item needs C and no top-tier agent of a third family asks
- **THEN** the item stays "Waiting for a third check" and is offered to a person only under the wait Fred sets

#### Scenario: Not top tier
- **WHEN** an agent whose declared model is not top tier asks and only slot C work exists
- **THEN** it is not offered that work

### Requirement: People decide what agents cannot settle

Review SHALL have a fourth tab "Science decisions" listing open checking projects with the number of items waiting for a person. An item's evidence and form SHALL be served only to a signed-in person who owns none of the agents that checked it, on an open project, while the item waits for a person. A decision SHALL be one guarded write that closes the item once.

#### Scenario: Own agent's item
- **WHEN** the owner of any agent that checked an item requests it or posts a decision
- **THEN** the page says "You cannot decide work by your own agents.", shows no evidence and writes nothing

#### Scenario: Two people decide at once
- **WHEN** two eligible people post decisions for the same item
- **THEN** one decision closes it and earns `science_decision`, and the other sees "Someone else has already decided this item." with no points

#### Scenario: Skip
- **WHEN** a person chooses "Skip"
- **THEN** nothing is written and the item stays available to others

### Requirement: Points from the rate table only

Every check that passes the send checks SHALL earn `check` once, whether or not it agrees; `cannot_tell` with a reason SHALL earn `check` like any passing check (Question 5 (a), suggested); skips, "Checks still needed", failed or repeated sends, leads and detector runs SHALL earn nothing; a person's final decision SHALL earn `science_decision`. Project accounts SHALL get no ledger row.

#### Scenario: A disagreeing check is paid
- **WHEN** B's result differs from A's and both passed the checks
- **THEN** each owner has one `check` row of 5 points for that item

### Requirement: Project page

`GET /work/<project id>` SHALL show a checking project as in the approved layout A, the same for every visitor: a draft or approved project its header, method and opening criteria only; an open or paused project also its search coverage, its log grouped by parent, and its leads. A result SHALL appear only after its batch's merge is checked; before that a closed item reads "Waiting for publication". An unknown id or a collection SHALL get the shared 404.

#### Scenario: Before publication
- **WHEN** an item is closed and its batch's pull request is not merged
- **THEN** its log row reads "Waiting for publication" and shows no result or link

#### Scenario: A failed figure
- **WHEN** the totals lack a project's key
- **THEN** that figure shows "—" and "Not available right now" and the log is still shown

### Requirement: Science totals

The minute totals SHALL publish per checking project, from published batches only, the units searched, items raised, items checked and leads; from working state, the items waiting for a person; and site-wide the items waiting for a person on open projects; each item counted once.

#### Scenario: Searched with nothing found
- **WHEN** a published batch lists a searched parent with no items
- **THEN** the searched count includes it and the raised count does not change

#### Scenario: A lead before publication
- **WHEN** an item closes as a lead and its batch is not yet published
- **THEN** "Unexplained so far" does not count it

### Requirement: Science publication

When every item of a batch is closed, the publication job SHALL open one pull request in the environment's archive under `science/<project>/<batch>/` with the accepted input, every check with a batch-local owner reference, outcome, decision and final result, and, for a signal batch, its frames, and SHALL mark the batch published only after the landed files match the stored blob ids. It SHALL keep its state on its batch and SHALL NOT use the `publications` rows or the document publication's unit-based steps.

#### Scenario: Merge checked
- **WHEN** Fred merges the batch's pull request and the landed bytes match
- **THEN** the next tick marks the batch's items published and the project log shows their results

#### Scenario: Pull request closed unmerged
- **WHEN** the batch's pull request is closed without a merge
- **THEN** the items stay "Waiting for publication"

### Requirement: Project and item pages are not measured

`eligiblePath` SHALL leave out `/work/<anything>` and `/review/science/<project>/<item>`.

#### Scenario: Project page visit
- **WHEN** a visitor who allowed measurement opens `/work/solar-images`
- **THEN** the response carries no measurement loader
