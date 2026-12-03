## ADDED Requirements

### Requirement: Commit trailers follow each person's GitHub credit choice
When the publication job makes a document's commit, it SHALL write one `Co-authored-by:` trailer per credited person who is neither deleted nor a project account, named by the handle: followed by the address in angle brackets: the person's stored GitHub no-reply address when they chose GitHub credit and the stored value matches the anchored address pattern, and `<handle>@users.noreply.stillalone.org` otherwise. It SHALL read the choice when it makes the commit, SHALL make no GitHub call for it, and SHALL never change a commit already made.

#### Scenario: Trailers for each kind of person
- **GIVEN** a finished document credited to `ana` with credit on (`12+ana-gh@users.noreply.github.com`), `bea` with credit off, a deleted account and a project account
- **WHEN** the job makes its commit
- **THEN** the message carries exactly `Co-authored-by: ana <12+ana-gh@users.noreply.github.com>` and `Co-authored-by: bea <bea@users.noreply.stillalone.org>`, and no trailer for the other two
- **AND** the fake GitHub received no call for the credit

#### Scenario: A choice made after the commit does not change it
- **GIVEN** a document whose commit and branch were made while `bea` had credit off
- **WHEN** `bea` turns credit on and a later tick retries the same candidate and finds the branch
- **THEN** the pull request's head is the same commit, with the project address for `bea`

#### Scenario: A stored value that is not an address adds no line
- **GIVEN** `ana`'s `github_credit` set by hand to a value with a line break
- **WHEN** the job makes its commit
- **THEN** `ana`'s trailer uses the project address and the message has no other added line
