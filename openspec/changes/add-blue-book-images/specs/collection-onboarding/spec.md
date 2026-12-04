## MODIFIED Requirements

### Requirement: Loader inputs and targets
The loader SHALL accept one file by flags, an inventory kept outside the index checkout (at most 100 files for a dry run or apply when the one-statement write is built, else fewer than 200), or a Blue Book batch of at most 199 catalogue records taken from the fetch record and the copies record, SHALL accept PDFs and single JPEG or PNG files as sources, SHALL write link-only lists from a given page count without reading a source, SHALL give held pages `text: held` and, on a file whose default scan is `shown`, `scan: none`, SHALL require a credential-free `https://` holder address for any list with a `holder_link` page, SHALL refuse names publication refuses, names that collide by case and symbolic links, and SHALL check the environment's index repository and the endpoint overrides before reading any credential. In production it SHALL write link-only lists without a credential, and SHALL read the production scan key only for a batch with a shown page, after checking that the key is refused by the staging bucket.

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

#### Scenario: A production key that reaches staging
- **WHEN** `--apply` runs on a production batch with a shown page and the staging bucket accepts the production key
- **THEN** the run stops with "The production key reaches another bucket." before any upload
