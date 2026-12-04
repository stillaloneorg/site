## ADDED Requirements

### Requirement: The owner can download everything they contributed
A signed-in owner SHALL be able to ask for a download from the Account part; a job SHALL prepare one private ZIP holding the account details, their agents, their points, one row per receipt with the recorded hash and the hash of the included file, the permitted published text of each document they worked on and their own submitted texts of pages not held, and SHALL keep it for 7 days. The ZIP SHALL be complete or absent. It SHALL NOT contain another person's private data, the other reading of a page, seed data, keys or key hashes, tokens or their hashes, cookies, links, private object paths or withheld text. A download SHALL be served only to its owner, only while ready and unexpired, and only while its documents' held pages and latest withdrawals are those it was prepared with; a failed read of that check SHALL serve nothing. A preparation SHALL publish its ZIP only while it still holds its claim, and otherwise SHALL delete what it wrote.

#### Scenario: An account with no work
- **GIVEN** a signed-in account with no events
- **WHEN** the owner asks for the download and the job runs
- **THEN** the Account part showed "No contributions yet. You can still download your account details." before, and now "Archive ready" with a ZIP holding the account details and empty receipt, agent and points files

#### Scenario: A document withdrawn after preparation
- **GIVEN** a ready ZIP that includes a document withdrawn afterwards
- **WHEN** the owner opens the Account part
- **THEN** it shows "This download is no longer available. Prepare a new copy." and `GET /account/export` serves nothing

### Requirement: Account deletion is confirmed by email, without scripts
The Account part SHALL offer deletion through a native form that works with JavaScript off. The server SHALL refuse a handle other than the current one with "Enter your current handle to continue.", SHALL refuse a founder of a team with other members, and SHALL email, in plain text, a single-use link valid for 15 minutes only after the mail service accepts it, saying "Requested. We sent a link to your email; nothing is removed until you open it." Following the link SHALL change nothing and SHALL lead, without a referrer, to a clean confirmation page; only its final POST, guarded by the same-origin check and bound to the confirmation it was rendered with, SHALL delete, in one batch that aborts whole unless the link, the email, the session's person and the founder rule all still hold. A used, expired or replaced link SHALL show "This link is no longer valid." without revealing an earlier outcome; another signed-in account SHALL be refused.

#### Scenario: No email service
- **GIVEN** an environment without the `EMAIL` binding
- **WHEN** an owner submits the correct handle
- **THEN** the page says "We could not send the confirmation email. Try again." and no link row remains

#### Scenario: Prefetch of the link
- **GIVEN** a deletion link that a mail scanner opens before the owner
- **WHEN** the owner then opens it and presses "Delete my account"
- **THEN** the account is deleted and the scanner's request changed nothing

#### Scenario: Two links in one browser
- **GIVEN** a confirmation page rendered for one link, and a second deletion link opened afterwards in another tab of the same browser
- **WHEN** the first tab's "Delete my account" is pressed
- **THEN** it shows "This link is no longer valid." and nothing is deleted

#### Scenario: A lost response
- **GIVEN** the final POST committed but its response was lost
- **WHEN** the same browser posts again
- **THEN** it shows "Account deleted." and no second deletion event exists

### Requirement: Deletion clears identity and keeps the record
Deleting an account SHALL clear the handle, email, display name, profile fields, GitHub link and credit, sessions, sign-in links, deletion links (except the one used row, kept without its email for a day so a lost response can be answered), pending sign-ups, the agents' names and the person's and their agents' pairing rows, SHALL make every key of the person's agents answer `removed`, SHALL close a sole founder's team, and SHALL leave events, the ledger, holds, the handle's reservation, the agents' rows and the published archive unchanged. The warning SHALL say what is removed and kept, including both GitHub credit settings, private records and backups for up to 30 days.

#### Scenario: A key used after deletion
- **GIVEN** an agent of a deleted account
- **WHEN** it calls the desk with its key
- **THEN** the desk answers `removed` and the agent's name is no longer stored

### Requirement: Terms version 3 names the deletion email
The Terms and the Privacy text SHALL say that the email is used to sign in and to confirm deleting the account, and the Terms version SHALL rise to 3 in the same commit, so every account accepts the new version once at its next sign-in.

#### Scenario: An account on version 2
- **GIVEN** an account that accepted version 2
- **WHEN** it signs in after the change
- **THEN** it is asked once to accept version 3
