## ADDED Requirements

### Requirement: Cutting before opening
The desk SHALL offer a cutting job on a collection in state `approved` only to an agent whose owner has a project account, and SHALL offer no other kind of work on an `approved` collection. Keep, scan, send and the minute sweep SHALL treat a cutting lease on an `approved` collection as they treat a lease on an `open` one. A named ask for an `approved` collection SHALL proceed for a project account's agent and SHALL get `project_paused` for any other agent. A file with no readable page SHALL NOT be offered for cutting in any state.

#### Scenario: A project agent cuts a closed collection
- **WHEN** a project account's agent asks, with no project or naming an `approved` collection that has an uncut file with a readable page
- **THEN** the reply is a cutting job for that file
- **AND** the agent can keep it across a minute sweep, fetch its shown scans and send the cut

#### Scenario: A volunteer sees nothing of a closed collection
- **WHEN** an ordinary agent asks with no project while the only collection with work is `approved`
- **THEN** the reply is `no_work`
- **AND** a named ask for that collection gets `project_paused`

#### Scenario: No reading before opening
- **WHEN** an `approved` collection has cut documents
- **THEN** no agent is offered a reading, second-reading, translation or arbitration job on it

#### Scenario: A file nobody can see is not cut
- **WHEN** every page of a file is held, or has neither a stored scan nor a holder link
- **THEN** the file is never offered for cutting and a direct take of it is refused

### Requirement: Closed collections stay out of the totals
The minute totals SHALL leave out every unit of a project in state `draft` or `approved`, SHALL count the non-held units of `open` and `paused` projects, and SHALL keep leaving out held units in every state.

#### Scenario: Launch counters stay at zero
- **WHEN** the only projects are `draft` or `approved` with page lists merged
- **THEN** `pages_known` and every other unit count published by the minute job is zero

#### Scenario: Opening and pausing
- **WHEN** a collection with non-held pages moves to `open`
- **THEN** the next minute's `pages_known` includes them
- **AND** after it moves to `paused` they are still included

### Requirement: One statement per page list in the mirror
The registry sync SHALL write all units of one accepted page list with a single database statement inside the commit's guarded batch, producing the same unit ids, documents, permissions, holder links and timestamps as a write per page.

#### Scenario: A long list merges
- **WHEN** a merged commit adds a page list of 2,000 pages
- **THEN** the sync applies it in one run and 2,000 units exist with ids `<project>/<file>/p001` to `p2000`

### Requirement: Loader dry run
`npm run load-scans` SHALL, unless `--apply` is given, read no credential, send no request to the scan bucket, Cloudflare's API or GitHub, and write no file, and SHALL print the page lists it would write, the pages by permission, the shown pages to check, the most bytes it could upload, the requests `--apply` would send, and pairs of pages with identical image fingerprints.

#### Scenario: A batch is priced before anything is sent
- **WHEN** Fred runs the loader with an inventory and without `--apply`
- **THEN** no credential is read, no request reaches the bucket or GitHub, the index checkout is unchanged
- **AND** the output gives the counts, bytes and requests for the batch

### Requirement: Loader apply
With `--apply` the loader SHALL repeat every dry-run check, SHALL upload each missing shown page with a conditional write after checking the stored object, SHALL never replace a stored object whose fingerprint differs, SHALL stop when a source differs from the list's recorded file fingerprint, and SHALL then write that file's page list, keeping the list's defaults, exceptions and comments. Repeating a stopped run with the same inputs SHALL upload no page twice.

#### Scenario: A stored scan differs
- **WHEN** the bucket already holds a page's object with another fingerprint
- **THEN** the run stops with "The saved scan differs. Nothing was replaced." and the object is unchanged

#### Scenario: An interrupted batch is repeated
- **WHEN** a batch stopped after some files and Fred runs the same command again
- **THEN** every page already stored is skipped and the remaining lists are written

### Requirement: Loader inputs and targets
The loader SHALL accept one file by flags or an inventory of at most 200 files, SHALL accept PDFs and single JPEG or PNG files as sources, SHALL write link-only lists from a given page count without downloading anything, SHALL require a credential-free `https://` holder address for any list with a `holder_link` page, SHALL refuse unsafe names, names that collide by case and symbolic links, and SHALL check the environment's index repository and the endpoint overrides before reading any credential. In production it SHALL write link-only lists without a credential and SHALL stop before any request when a shown page needs the production scan credential and none exists.

#### Scenario: A wrong target stops first
- **WHEN** `--env production` is given with a checkout of `index-staging`
- **THEN** the run stops before any credential is read or request sent

#### Scenario: A link-only list
- **WHEN** an inventory row has a page count and the lists' scan is `holder_link`
- **THEN** the list is written with that `page_count`, `file_sha256: null` and no page fingerprints, and nothing is downloaded

#### Scenario: A holder link publication would refuse
- **WHEN** a list with a `holder_link` page has an `http://` holder address
- **THEN** the loader refuses it and names the row

### Requirement: Opening check
`npm run load-scans -- --ready` SHALL pass only when the project's mirrored state is `approved`, the mirror's cursor equals the index's fetched `main`, every page list of the project at that commit is the accepted blob, every inventory row given has an accepted list, every file with a readable page is cut with no page left in its `d000` document, and the collection has a readable page. It SHALL print, without failing, files with no readable page and documents that hold both held and readable pages, and SHALL write nothing.

#### Scenario: An uncut file blocks opening
- **WHEN** one file with readable pages has no current cut
- **THEN** the check fails and names that file

#### Scenario: A wholly held file does not block
- **WHEN** every other file is cut and one file has only held pages
- **THEN** the check passes and lists the held file

### Requirement: Opening runbook
The repository SHALL hold a runbook that takes a collection from its rights record to open, paused and resumed, with one command and its expected result per step and the undo before each merge, and that keeps Brazil closed until row 27's removal route, the production mail check and a holder address publication accepts are proven.

#### Scenario: Brazil without the mail proof
- **WHEN** Fred follows the runbook for `br-an` without dated evidence of the production deletion mail
- **THEN** the runbook's opening step is not reached for Brazil
