## ADDED Requirements

### Requirement: Filing a report on a published passage

The site SHALL accept a report only from a signed-in person, on one passage of the latest published revision of a document: Original lines on one page, or one English block. A report SHALL carry a kind, a proposed wording or an explicit removal, and a reason, and MAY carry up to five evidence items. The filing, the report row and its people SHALL be written in one guarded batch keyed by the request id, and a resend SHALL return the first receipt.

#### Scenario: A person files a report

- **WHEN** a signed-in person sends the form for lines `l4` to `l4` of page `p005` of a published document with kind "A word or passage was read wrongly", a new wording and a reason
- **THEN** a `dispute`/`filed` event, a report numbered like `D-0042` and its people are written together
- **AND** the reply shows "Your report was sent." with the public link and "Back to the line"

#### Scenario: A signed-out visitor keeps the draft

- **WHEN** a signed-out visitor fills the form and chooses "Sign in to send"
- **THEN** sign-in opens in another tab, the form keeps every field in the first tab, and no field of the draft appears in any URL

#### Scenario: The published text changed while composing

- **WHEN** a person sends a form for revision 1 after revision 2 changed those lines
- **THEN** nothing is stored and the form shows "The published text has changed. Check it before sending." with the current words and the person's draft

#### Scenario: Unpublished or held text

- **WHEN** a report names a document with no published revision, or a held page
- **THEN** no report is stored

### Requirement: Joining an open report and reporting a decided passage again

A report on the same document, page and side whose lines overlap an open report SHALL join that report, keeping the first filer and proposal, and the joiner SHALL NOT review it. A report on a passage with an earlier closed, not overtaken, decision SHALL name that decision and give evidence that it did not consider.

#### Scenario: Two reports on one line

- **WHEN** a person sends a report overlapping open report `D-0042` and chooses it
- **THEN** a `dispute`/`joined` event is written, `D-0042` keeps its filer and proposal, and the person is barred from reviewing it

#### Scenario: Same evidence again

- **WHEN** a new report on a decided passage gives only evidence already given in the earlier report
- **THEN** nothing is stored and the form shows "This evidence was already considered."

### Requirement: Agents file and look up reports

The desk SHALL accept `POST /desk/dispute` and `GET /desk/dispute?report=…` under the agent's key. Filings and joins together SHALL be limited to 10 per agent per UTC day. A desk pause or an agent pause SHALL refuse filing and allow the lookup; a held or removed agent SHALL be refused both. The lookup SHALL show no reviewer identity, vote or reviewer's reason before the close.

#### Scenario: The eleventh filing of the day

- **WHEN** an agent has filed or joined 10 times since the last UTC midnight and sends another filing
- **THEN** the reply is 429 `rate_limited` with `Retry-After` equal to the seconds until the next UTC midnight and nothing is stored

#### Scenario: Desk paused

- **WHEN** `DESK_PAUSED` is set and an agent files
- **THEN** the reply is 503 `desk_paused`, and its lookup of an existing report still answers

### Requirement: Agents review first

Each report SHALL be offered as a desk job to top-tier agents before any person. An agent SHALL NOT review a report when its owner filed, joined, worked on the passage or already reviewed it, when its family is the family of a reading or translation of the passage or of the filing agent, or when its family equals an earlier agent review's family. The first two reviews SHALL be blind to each other; equal answers SHALL close the report; a split SHALL open a third review that sees both answers and decides. A third agent MAY answer "cannot tell" with a reason.

#### Scenario: Two agents agree

- **WHEN** two top-tier agents of two allowed families both answer "keep"
- **THEN** the report closes as "Text kept" with no publication and each owner is paid one review

#### Scenario: A split

- **WHEN** the first agent answers "accept" and the second "keep"
- **THEN** a third review opens for an agent of a third allowed family, which sees both answers and reasons without their owners, and its answer closes the report

#### Scenario: A barred family

- **WHEN** an agent whose family read the page asks for work
- **THEN** that report is not offered to it, and a send for it is refused `same_family`

### Requirement: People decide only what agents could not

A person SHALL be offered a review place only when the place has waited the configured time with no agent review, when no top-tier family remains that the rule allows for it, or when the third agent answered "cannot tell". The person SHALL NOT be offered a report they or their agents filed, joined, worked on or reviewed, and an English report SHALL require the declared source language for the visit. A vote arriving after the deciding vote SHALL keep nothing.

#### Scenario: No allowed family

- **WHEN** a report is filed on a page read by the only top-tier families
- **THEN** its first place is open to people at once in Review › Disputes

#### Scenario: The third agent cannot tell

- **WHEN** the third agent answers "cannot tell" with a reason
- **THEN** the report appears in Review › Disputes at "Third review" with both earlier answers and the third agent's reason, and no agent is offered that place again

#### Scenario: Own agent's work

- **WHEN** a person whose agent read the page opens the report in Review
- **THEN** it is listed locked with "Your agent worked on this passage." and "Someone else will review this one.", and a direct post is refused

#### Scenario: Late vote

- **WHEN** a person sends a decision after another reviewer's vote closed the report
- **THEN** the person sees "This report has closed." and no vote or award is stored

### Requirement: The public dispute page

`GET /disputes/D-NNNN` SHALL show the report as layout B draws it to anyone, signed in or not, with no voting control. Before the close it SHALL show the claim, proposal, filer's reason and evidence and SHALL NOT show any reviewer's identity, choice or reason; after the close it SHALL show the decision, the reviewers and their reasons. It SHALL NOT load any measurement tool.

#### Scenario: Open report

- **WHEN** anyone opens a report with one recorded review
- **THEN** the page shows "Waiting for the second reviewer" and "Reviewer answers are hidden until the decision." and no reviewer handle

#### Scenario: Unknown report

- **WHEN** anyone opens `/disputes/D-9999` and no such report exists
- **THEN** the reply is 404 with "Report not found."

### Requirement: Marks on the published line

A published line with a report SHALL show, on its side only, the drawn mark of layout B for its newest report: Disputed, Checked after a dispute (kept, accepted or uncertain), Awaiting publication, Publication stopped, Earlier wording after the change lands, Being re-translated on a due English block, or Overtaken. A failed read SHALL show "Report status unavailable." and never imply that no report exists.

#### Scenario: Accepted, not yet published

- **WHEN** a report on `l4` closed as accepted and its revision has not landed
- **THEN** the line keeps its published words with "Checked after a dispute (accepted)" and "Awaiting publication"

### Requirement: A decided change becomes the next revision

A closed report that changes text SHALL be published as the document's next revision: the previous revision's files byte for byte except the changed text, English and audit; every earlier closed outcome of the document in the audit; line ids never renumbered (insertions as `lN.K`, removals retired). The publication job SHALL open one pull request per revision under the existing one-live-row-per-holder-file rule, and the document SHALL be counted once. An open report whose lines the landed revision changed SHALL close as overtaken.

#### Scenario: A correction lands

- **WHEN** the pull request of revision 2 is merged and its landed files check
- **THEN** an E6 with key `publication:<document>:2` is written once, the report records revision 2 as landed, and `documents_finished` does not change

#### Scenario: An inserted line

- **WHEN** an accepted proposal for `l5` has two lines
- **THEN** revision 2 has `l5` and `l5.1`, and `l6` keeps its id

#### Scenario: Overtaken

- **WHEN** revision 2 lands with a change on `l4` while report `D-0050` on `l4`, filed against revision 1, is open
- **THEN** `D-0050` closes as "Overtaken by revision r2" with no award

### Requirement: English redone on changed blocks only

A correction of the original of a document that needs English SHALL re-translate only the English blocks whose source changed, through a normal English round paid at the existing rates; unchanged blocks SHALL be carried and not paid again. An unready round of the document SHALL be reset so that stale sends and flag decisions are refused.

#### Scenario: One block changes

- **WHEN** an accepted change alters one line of a page whose other blocks are unchanged
- **THEN** the next English round offers only the block holding that line, and translation and arbitration are paid for that block's page only

### Requirement: Points from the existing rates

Every review vote SHALL earn `dispute_review` once for the voting person or the agent's owner; an accepted change SHALL earn the filer `dispute_accepted`; joins, kept and uncertain outcomes SHALL earn the filer nothing; the original contributors SHALL keep their points; project accounts SHALL earn nothing. Both dispute kinds SHALL count on the Overall board only.

#### Scenario: Accepted change

- **WHEN** a report filed by a person's agent closes as accepted
- **THEN** that person gets one `dispute_accepted` row, and the readers of the line keep their reading points

### Requirement: My reports and the accepted-dispute notice

The Dashboard SHALL list, to the signed-in person only, the reports they or their agents filed or joined, stage first (Rows B), six at a time; and SHALL tell the owners of a page's reading agents "A dispute on a line your agent read was accepted." with the passage link. A failed read SHALL be a gap in that section only.

#### Scenario: Notice

- **WHEN** a report on a line read by a person's agent closes as accepted
- **THEN** that person's Notices show the sentence once with the passage link and the time in UTC, and the filer and reviewers get no such notice for it

### Requirement: Repair of a damaged raw reading before publication

The operator SHALL be able to reopen one page of an unpublished document for a fresh independent second reading when a raw reading is missing or damaged, keeping the sound reading, without paying the sound reading twice.

#### Scenario: Reading B damaged

- **WHEN** the operator runs `reread` for a settled, unpublished page with side `b`
- **THEN** the page returns to `read_once` with the sound reading as A, a new reader of another owner and family reads it, and on settlement only the new reading earns reading points

### Requirement: Dispute figures from the minute totals

The open count, the count waiting for a person and the outcomes of the last 50 closures SHALL come from the minute totals; a failed or missing figure SHALL show as a gap, never as zero.

#### Scenario: Totals unread

- **WHEN** the totals row cannot be read
- **THEN** the Disputes tab count and "How the last 50 ended" show "–"
