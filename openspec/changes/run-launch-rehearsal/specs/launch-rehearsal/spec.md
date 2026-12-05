## ADDED Requirements

### Requirement: Production scan uploads use the production credential
The loader SHALL read the scan credential of the target environment (`stillalone/cloudflare-r2/staging/site` for staging, `stillalone/cloudflare-r2/prod/site` for production) only after its target checks pass, and SHALL NOT refuse a production upload for lack of a token. A dry run SHALL read no credential in either environment.

#### Scenario: A production apply reads only the production credential
- **WHEN** an apply targets production with a shown page and every target check passes
- **THEN** the loader asks for `stillalone/cloudflare-r2/prod/site` and never for the staging credential

#### Scenario: A production dry run reads no credential
- **WHEN** a dry run targets production
- **THEN** no credential is read and nothing is sent to the bucket

### Requirement: Rehearsal on production before the public
Production SHALL serve only a host behind Cloudflare Access until the switch, with publication paused, and the public hosts `stillalone.org` and `www.stillalone.org` SHALL keep serving the Coming soon page until the switch.

#### Scenario: A visitor before the switch
- **WHEN** someone without Access opens the preview host
- **THEN** Access stops the request before the Worker

#### Scenario: Nothing is published during the rehearsal
- **WHEN** a document is settled on production during the rehearsal
- **THEN** no pull request or commit reaches `archive`

### Requirement: Restore test with a pending lease
The rehearsal SHALL restore the production database to a bookmark taken while a reading lease is pending, and SHALL find the lease held by the same agent, no award recorded twice, and totals matching the restored rows within two minutes.

#### Scenario: A send after the bookmark is undone
- **WHEN** the database is restored to a bookmark taken before the agent sent its reading
- **THEN** the lease is pending again for that agent
- **AND** the reading, when sent again or offered again after the sweep, earns its award once

### Requirement: The public site opens with every counter at zero
Before the switch, the production database SHALL be restored to the launch-state bookmark, after which every work counter SHALL read zero and no synthetic or rehearsal row SHALL remain.

#### Scenario: After the final restore
- **WHEN** the database is restored to the launch-state bookmark
- **THEN** Home, Work, Analytics and Rankings show zero work and no synthetic id remains

### Requirement: Restricted-material check before a repository goes public
A repository SHALL go public only after a check of every commit reachable from its branches, tags and pull requests, and of its pull request texts and comments, finds no private key, agent key, pairing claim, local path, local user name, address outside the project's, word of the private list, held unit's file or hidden test page, and after its Actions logs are deleted. The check SHALL report counts and commit ids, never the matched text.

#### Scenario: A hit stops the repository
- **WHEN** the check finds a local path in any commit of a repository
- **THEN** that repository stays private until the hit is removed by the route Fred chose

### Requirement: The switch to public
At the switch, the public hosts SHALL move from the Coming soon Worker to production, production SHALL answer without an `X-Robots-Tag` header on pages, publication SHALL resume, and the preview host and its Access application SHALL be removed.

#### Scenario: The first public request
- **WHEN** a visitor opens `https://stillalone.org/` after the switch
- **THEN** production answers 200 with no `X-Robots-Tag` header
- **AND** `https://preview.stillalone.org/` no longer reaches the Worker
