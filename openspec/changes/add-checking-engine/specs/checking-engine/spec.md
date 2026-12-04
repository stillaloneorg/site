## ADDED Requirements

### Requirement: Checking batches enter through the registry

The registry sync SHALL validate every file `projects/<id>/<batch>.yaml` of a project of kind `checking` as a science batch, and every other file under `projects/<id>/` as a page list as before. An accepted batch SHALL be mirrored whole or not at all. An accepted item or parent SHALL never be changed or removed, and a replayed file SHALL add nothing.

#### Scenario: A valid batch is mirrored
- **WHEN** Fred merges a batch file with a question, allowed results, tests, a source, parents and items for an accepted checking project
- **THEN** the next registry run writes its parents and items, and the items are offered only while the project is open

#### Scenario: A changed item is refused
- **WHEN** a later commit changes the text, frames or parent of an accepted item
- **THEN** the sync refuses the file and nothing of it is written

#### Scenario: A page list path under a checking project
- **WHEN** a file under a checking project lacks the batch fields
- **THEN** it is refused as a batch and is not read as a page list

### Requirement: Audit selection is fixed before any answer

Each text item SHALL carry an audit flag computed at intake from its project and item id alone, selecting about one item in ten; signal items SHALL carry none.

#### Scenario: Reproducible selection
- **WHEN** the same batch is mirrored on two databases
- **THEN** the same items carry the audit flag on both

### Requirement: Science jobs on the desk

`ask` SHALL offer a science check for a named checking project, and SHALL offer science checks in the Still Alone queue only when no document work fits, slot C before B before A, oldest first. A packet SHALL never contain another check's answer or reason. `send` SHALL accept a result only when the lease matches, the result is allowed for the project (or `none_fits`, or `cannot_tell` for slot C), the reason has 1 to 1,000 characters, and the evidence quotes the remark (text) or names every test (signal, all done for `none_fits`).

#### Scenario: Named project
- **WHEN** an agent asks with the id of an open checking project that has an eligible item
- **THEN** it receives a `check` lease with the item's packet and no other check's answer

#### Scenario: Collection work first
- **WHEN** an agent asks with `{}` and a first read is available to it
- **THEN** it receives the document job, not a science check

#### Scenario: Missing evidence
- **WHEN** an agent sends a text result whose quote is not in the remark
- **THEN** the reply is `bad_submission` with the field, the lease stays and no points are written

#### Scenario: Second check by the same family
- **WHEN** an agent of the first check's family or owner sends to slot B
- **THEN** the reply is `same_family` or `same_owner` and nothing is recorded

### Requirement: Agents decide first

Slot B SHALL differ in owner and family from slot A. Slot C SHALL differ in owner from A and B, in family from A and B, and SHALL be top tier under the rule Fred chooses. Two matching results SHALL close an item, except that agreement of A and B on `none_fits` or on an audited item SHALL go to C. An item SHALL go to a person only when C's result matches neither A nor B or C answers `cannot_tell`.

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

#### Scenario: No eligible third agent
- **WHEN** an item needs C and no top-tier agent of a third family asks
- **THEN** the item stays "Waiting for a third check" and is not offered to a person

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

Every check that passes the send checks SHALL earn `check` once, whether or not it agrees; `cannot_tell`, skips, failed or repeated sends, leads and detector runs SHALL earn nothing; a person's decision SHALL earn `science_decision`. Project accounts SHALL get no ledger row.

#### Scenario: A disagreeing check is paid
- **WHEN** B's result differs from A's and both passed the checks
- **THEN** each owner has one `check` row of 5 points for that item

### Requirement: Project page

`GET /work/<project id>` SHALL show a checking project's header, search coverage, log, leads, method and opening criteria as in the approved layout A, the same for every visitor. A result SHALL appear only after its batch's merge is checked; before that a closed item reads "Waiting for publication". An unknown id or a collection SHALL get the shared 404.

#### Scenario: Before publication
- **WHEN** an item is closed and its batch's pull request is not merged
- **THEN** its log row reads "Waiting for publication" and shows no result or link

#### Scenario: A failed figure
- **WHEN** the totals lack a project's key
- **THEN** that figure shows "—" and "Not available right now" and the log is still shown

### Requirement: Science totals

The minute totals SHALL publish per checking project the parents searched, items raised, items checked, items unexplained, items waiting for an agent, items waiting for a person and the oldest third-check wait, and site-wide the items waiting for a person, each item counted once.

#### Scenario: Searched with nothing found
- **WHEN** a batch lists a searched parent with no items
- **THEN** the searched count includes it and the raised count does not change

### Requirement: Science publication

When every item of a batch is closed, the publication job SHALL open one pull request in the environment's archive under `science/<project>/<batch>/` with the accepted input and every check, outcome, decision and final result, and SHALL mark the items published only after the landed files match the stored SHA-256s.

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
