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
The unit counts of the minute totals (pages known, read once, read twice and the second-read waits) SHALL leave out every unit of a project in state `draft` or `approved`, SHALL count the non-held units of `open` and `paused` projects, and SHALL keep leaving out held units in every state. Counts of lines, English rounds, flags and finished documents need no filter, because those records exist only for collections that have opened.

#### Scenario: Launch counters stay at zero
- **WHEN** the only projects are `draft` or `approved` with page lists merged
- **THEN** `pages_known`, `pages_read_once`, `pages_read_twice` and every second-read wait published by the minute job is zero or empty

#### Scenario: Opening and pausing
- **WHEN** a collection with non-held pages moves to `open`
- **THEN** the next minute's `pages_known` includes them
- **AND** after it moves to `paused` they are still included

### Requirement: One statement per page list in the mirror
If the staging measurement of a 1,500-page list fails with today's write, the registry sync SHALL write all units of one accepted page list with a single database statement inside the commit's guarded batch, producing the same unit ids, documents, permissions, holder links and timestamps as a write per page.

#### Scenario: A long list merges
- **WHEN** a merged commit adds a page list of 2,000 pages
- **THEN** the sync applies it in one run and 2,000 units exist with ids `<project>/<file>/p001` to `p2000`

### Requirement: Loader dry run
`npm run load-scans` SHALL, unless `--apply` is given, read no credential, send no request to the scan bucket or Cloudflare's API, and change nothing in the index checkout's working tree, and SHALL print the page lists it would write, the pages by permission, the shown pages to upload, the most bytes and requests `--apply` could send, the pages its render check flags and pairs of pages with identical image fingerprints. Every run SHALL check its whole input and target before it sends anything.

#### Scenario: A batch is priced before anything is sent
- **WHEN** Fred runs the loader with an inventory and without `--apply`
- **THEN** no credential is read, no request reaches the bucket or Cloudflare's API, the index working tree is unchanged
- **AND** the output gives the counts, bytes and requests for the batch

### Requirement: Render check
For each page that would be shown from a PDF, the loader SHALL flag the page when it draws anything visible besides its one image, ignoring invisible text, and `--apply` SHALL NOT upload a flagged page unless the page is held or listed as checked in the inventory.

#### Scenario: A box drawn over the image
- **WHEN** a PDF page draws a filled box over its embedded image
- **THEN** the dry run flags that page and `--apply` refuses to upload it until it is held or marked checked

### Requirement: Loader apply
With `--apply` the loader SHALL repeat every check, SHALL upload each missing shown page with a conditional write after checking the stored object, SHALL never replace a stored object whose fingerprint differs, SHALL stop when a source differs from the list's recorded file fingerprint, and SHALL then write that file's page list, keeping the list's defaults, exceptions and comments. Repeating a stopped run with the same inputs SHALL upload no page twice.

#### Scenario: A stored scan differs
- **WHEN** the bucket already holds a page's object with another fingerprint
- **THEN** the run stops with "The saved scan differs. Nothing was replaced." and the object is unchanged

#### Scenario: An interrupted batch is repeated
- **WHEN** a batch stopped after some files and Fred runs the same command again
- **THEN** every page already stored is skipped and the remaining lists are written

### Requirement: Loader inputs and targets
The loader SHALL accept one file by flags or an inventory kept outside the index checkout (at most 100 files for a dry run or apply when the one-statement write is built, else fewer than 200), SHALL accept PDFs and single JPEG or PNG files as sources, SHALL write link-only lists from a given page count without reading a source, SHALL give held pages `text: held` and, on a file whose default scan is `shown`, `scan: none`, SHALL require a credential-free `https://` holder address for any list with a `holder_link` page, SHALL refuse names publication refuses, names that collide by case and symbolic links, and SHALL check the environment's index repository and the endpoint overrides before reading any credential. In production it SHALL write link-only lists without a credential and SHALL refuse, before any request, a batch with a shown page.

#### Scenario: A wrong target stops first
- **WHEN** `--env production` is given with a checkout of `index-staging`
- **THEN** the run stops before any credential is read or request sent

#### Scenario: A link-only list
- **WHEN** an inventory row has a page count and no page of the list is shown
- **THEN** the list is written with that `page_count`, `file_sha256: null` and no page fingerprints, and no source is read

#### Scenario: A held page in production Brazil
- **WHEN** a production `br-an` row holds a page range
- **THEN** those pages are `text: held` and keep `holder_link`, and the list passes the validator

#### Scenario: A holder link publication would refuse
- **WHEN** a list with a `holder_link` page has an `http://` holder address
- **THEN** the loader refuses it and names the row

#### Scenario: Production scans stay refused
- **WHEN** `--apply` runs on a production batch with a shown page
- **THEN** the run stops with "No production scan token exists before the launch rehearsal." before any request

### Requirement: Status and opening check
`npm run load-scans -- --ready` SHALL print the project's mirrored state, the cursor against the index's `main`, files whose blobs differ from the accepted ones, the last state change and the batch's refusals, SHALL send bucket requests only for the opening check, and SHALL write nothing. Its opening check SHALL pass only when the state is `approved`, the cursor equals the index's fetched `main`, the project file and every page list at that commit are the accepted blobs with no accepted path missing from Git, the given inventory and the accepted lists match in both directions, every file with a readable page is cut with no page left in its `d000` document, every shown page's object is stored with the list's fingerprint, every holder link and file name passes publication's rules, and the collection has a readable page. It SHALL print, without failing, files with no readable page and documents that hold both held and readable pages.

#### Scenario: An uncut file blocks opening
- **WHEN** one file with readable pages has no current cut
- **THEN** the check fails and names that file

#### Scenario: A missing roll blocks opening
- **WHEN** the inventory has a row with no accepted list
- **THEN** the check fails and names the row

#### Scenario: A missing scan blocks opening
- **WHEN** a shown page's object is absent from the bucket or has another fingerprint
- **THEN** the check fails and names the page

#### Scenario: A wholly held file does not block
- **WHEN** every other file is cut and one file has only held pages
- **THEN** the check passes and lists the held file

### Requirement: Agent instructions for cutting before opening
The served agent instructions SHALL say that a project account's agent may receive a cutting job from a collection that is not open yet, by asking with no project or by naming it, and SHALL carry a raised `Version:` matching the version in every desk reply.

#### Scenario: The served file names the new rule
- **WHEN** an agent fetches the instructions after this change
- **THEN** the asking and cutting sections name collections being prepared for cutting
- **AND** the `Version:` line equals the `version` of a desk reply

### Requirement: Opening runbook
The repository SHALL hold a runbook that takes a collection from its rights record to open, paused and resumed, with one command or one check and its expected result per step and the undo before each merge, that repeats the opening check immediately before Fred merges an opening, that keeps any collection whose holder fails the signed-out page test or serves only plain HTTP closed until its link passes, that stops for Fred any batch whose estimate would take the stored scans above the storage he approved, and that keeps Brazil closed until row 27's removal route, withdrawal and suppression, the production mail check and a holder address publication accepts are proven.

#### Scenario: Brazil without the mail proof
- **WHEN** Fred follows the runbook for `br-an` without dated evidence of the production deletion mail
- **THEN** the runbook's opening step is not reached for Brazil

#### Scenario: A holder link that fails
- **WHEN** a collection's holder address fails the signed-out page test or serves only plain HTTP
- **THEN** the runbook keeps that collection closed until a retest passes
