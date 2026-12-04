## MODIFIED Requirements

### Requirement: Loader inputs and targets
The loader SHALL accept one file by flags, an inventory kept outside the index checkout (at most 100 files for a dry run or apply when the one-statement write is built, else fewer than 200), or a Blue Book batch of at most 199 catalogue records taken from the fetch record and the copies record, SHALL accept PDFs and single JPEG or PNG files as sources, SHALL write link-only lists from a given page count without reading a source, SHALL give held pages `text: held` and, on a file whose default scan is `shown`, `scan: none`, SHALL require a credential-free `https://` holder address for any list with a `holder_link` page, SHALL refuse names publication refuses, names that collide by case and symbolic links, and SHALL check the environment's index repository and the endpoint overrides before reading any credential. In production it SHALL write link-only lists without a credential and SHALL refuse, before any request, any other batch with a shown page, except Blue Book's copies run, list batches and originals check, which SHALL read the production token in process only after the target checks and SHALL stop unless the staging bucket refuses it. The refusal SHALL say "Production scan uploads outside Blue Book wait for the launch rehearsal." The copies run SHALL be refused without `--apply`, writes no page list and takes no index checkout; its target checks are the endpoint overrides and the bucket probes.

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

#### Scenario: Production scans stay refused outside Blue Book
- **WHEN** `--apply` runs on a production inventory batch with a shown page
- **THEN** the run stops with "Production scan uploads outside Blue Book wait for the launch rehearsal." before any request

#### Scenario: A production token that reaches staging
- **WHEN** Blue Book's copies run starts in production and the staging bucket accepts the production token
- **THEN** the run stops with "The production key reaches another bucket." before any upload

### Requirement: Status and opening check
`npm run load-scans -- --ready` SHALL print the project's mirrored state, the cursor against the index's `main`, files whose blobs differ from the accepted ones, the last state change and the batch's refusals, SHALL send bucket requests only for the opening check, and SHALL write nothing. Its opening check SHALL pass only when the state is `approved`, the cursor equals the index's fetched `main`, the project file and every page list at that commit are the accepted blobs with no accepted path missing from Git, the given inventory (or, for Blue Book, the records of the catalogue list given with `--pages`) and the accepted lists match in both directions, every file with a readable page is cut with no page left in its `d000` document, every shown page's object and, where the list names one, its read copy are stored with the list's fingerprints, every holder link and file name passes publication's rules, and the collection has a readable page. It SHALL print, without failing, files with no readable page and documents that hold both held and readable pages.

#### Scenario: An uncut file blocks opening
- **WHEN** one file with readable pages has no current cut
- **THEN** the check fails and names that file

#### Scenario: A missing roll blocks opening
- **WHEN** the inventory has a row with no accepted list
- **THEN** the check fails and names the row

#### Scenario: A missing scan blocks opening
- **WHEN** a shown page's object is absent from the bucket or has another fingerprint
- **THEN** the check fails and names the page

#### Scenario: A missing read copy blocks opening
- **WHEN** a shown page's list names a `read_sha256` and its read copy is absent or has another fingerprint
- **THEN** the check fails and names the page

#### Scenario: A wholly held file does not block
- **WHEN** every other file is cut and one file has only held pages
- **THEN** the check passes and lists the held file
