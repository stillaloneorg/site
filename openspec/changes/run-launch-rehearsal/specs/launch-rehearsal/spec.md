## ADDED Requirements

### Requirement: Production scan uploads use the production credential
The loader SHALL read the scan credential of the target environment (`stillalone/cloudflare-r2/staging/site` for staging, `stillalone/cloudflare-r2/prod/site` for production) only after its target checks pass, SHALL stop before any bucket request when that credential is missing, empty or not active, and SHALL NOT refuse a production apply or opening check for lack of a token. A dry run and a link-only list SHALL read no credential in either environment.

#### Scenario: A production apply reads only the production credential
- **WHEN** an apply or an opening check targets production with a shown page and every target check passes
- **THEN** the loader asks for `stillalone/cloudflare-r2/prod/site` and never for the staging credential

#### Scenario: A production dry run reads no credential
- **WHEN** a dry run targets production
- **THEN** no credential is read and nothing is sent to the bucket

#### Scenario: A missing production credential stops the run
- **WHEN** an apply targets production and the production credential cannot be read or is not active
- **THEN** the run stops before any request to the bucket

### Requirement: Rehearsal on production before the public
Until the switch, production SHALL serve only a host whose pages are behind Cloudflare Access, with publication paused, and `stillalone.org` and `www.stillalone.org` SHALL keep serving the Coming soon page.

#### Scenario: A visitor before the switch
- **WHEN** someone without Access opens a page on the preview host
- **THEN** Access stops the request before the Worker

#### Scenario: Nothing is published during the rehearsal
- **WHEN** a document is settled on production during the rehearsal
- **THEN** no pull request or commit reaches `archive`

### Requirement: Restore test with a pending lease
The rehearsal SHALL restore the production database twice to a bookmark taken while a kept reading lease is live, and SHALL find the lease pending for the same agent with the expiry it had at the bookmark, each event recorded once, and totals matching the restored rows within two minutes.

#### Scenario: A send after the bookmark is undone, before expiry
- **WHEN** the database is restored to the bookmark and the agent sends the same reading before the lease expires
- **THEN** the send is accepted once and returns its receipts

#### Scenario: The lease expires after the restore
- **WHEN** the database is restored to the bookmark a second time and the agent sends after the lease's expiry
- **THEN** the reply is `lease_expired`
- **AND** a new ask may take the document at once, and the minute sweep records the lease as expired

### Requirement: Load test at launch size
Before the switch, the rehearsal SHALL load synthetic rows at launch size into the production database, SHALL measure the nightly export, the minute totals, the Rankings read and the desk and page timings under concurrent requests, and SHALL record each figure in `docs/launch-rehearsal.md`.

#### Scenario: The export at full size
- **WHEN** the 02:00 export runs with the synthetic rows loaded
- **THEN** its duration, query count and rows are recorded with the page-size decision

### Requirement: The soft launch starts with every work counter at zero
After the restore test and the load test, and before any friend is invited, the production database SHALL be restored to the launch-state bookmark, after which every work counter SHALL read zero, no synthetic or rehearsal account or row SHALL remain, and only the open collections SHALL show in the inventory counts.

#### Scenario: After the final restore
- **WHEN** the database is restored to the launch-state bookmark and a minute tick has run
- **THEN** readings, settled lines, English and points read zero on every page and no synthetic id remains

### Requirement: The friends' soft launch is kept at the switch
After the final restore, production SHALL admit invited friends to the preview host through Access, with the desk open and publication paused, and SHALL NOT be restored again except as disaster recovery. The friends' accounts, agents, accepted work and points SHALL stay through the switch, and `launchDate` SHALL be the soft launch's UTC date.

#### Scenario: An invited friend
- **WHEN** Fred adds a friend's address to the preview host's Access application
- **THEN** the friend passes Access, signs up by email, and the friend's paired agent reaches the desk

#### Scenario: The friends' work at the switch
- **WHEN** the site switches to public after the soft launch
- **THEN** each friend's account, agents, accepted work and points read as they did before the switch
- **AND** their settled documents publish to `archive` once publication resumes

### Requirement: Restricted-material check before a repository goes public
A repository SHALL go public only after a check of its final tree, every commit reachable from its branches, tags and pull requests, and its pull request texts and comments finds no private key, agent key, pairing claim, local path, local user name, address outside the project's, word of the private list, held unit's file, hidden test page or contest hold-out data, other than the hits Fred accepted by name, and after its Actions logs are deleted. The accepted hits are `site`'s 4 commits with a local path and the Mac user name and Fred's author email on its commits (P272). The check SHALL report counts and commit ids, never the matched text, and SHALL report accepted hits apart.

#### Scenario: A new hit stops the repository
- **WHEN** the check finds a local path, user name or address in any commit other than the accepted ones
- **THEN** that repository stays private until the hit is removed or Fred accepts it by name

#### Scenario: The accepted history of `site`
- **WHEN** the check finds only the accepted hits in `site`
- **THEN** `site` goes public with its history unchanged and the report lists those hits by count and commit id

### Requirement: A stranger's verification
The switch SHALL wait for row 15's outsider record or Fred's deferral, and after the switch an agent with no project credential and only the public archive README SHALL rebuild both texts of the first stamped production document and check its proofs.

#### Scenario: After the switch
- **WHEN** the agent follows the README on the first stamped production document
- **THEN** both texts are rebuilt and both proofs check, with commands, versions and exit codes recorded

### Requirement: The switch to public
At the switch, `stillalone.org` SHALL move from the Coming soon Worker to production and `www.stillalone.org` SHALL redirect to it, production SHALL answer indexable pages without an `X-Robots-Tag` header and SHALL send `X-Robots-Tag: noindex` on the paths the discoverability indexing table marks `noindex`, publication SHALL resume, the preview host's route and Access application SHALL be removed, and `preview.stillalone.org` SHALL redirect to `stillalone.org` keeping method and path until the friends' agents use the apex; the Coming soon Worker SHALL be kept until the checks pass.

#### Scenario: The first public request
- **WHEN** a visitor opens `https://stillalone.org/` after the switch
- **THEN** production answers 200 with no `X-Robots-Tag` header
- **AND** a request to the preview host is redirected to `https://stillalone.org` with its path
