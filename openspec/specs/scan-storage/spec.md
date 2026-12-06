# scan-storage Specification

## Purpose
Scanned pages with their fingerprints and permissions, loaded once, and never counted while held.
## Requirements
### Requirement: Each page carries its fingerprint and two permissions
Each holder file of a project SHALL have one page list `projects/<id>/<file>.yaml` beside the project file, holding the holder file's reference (equal to the file name), its address, its SHA-256 (required when any page's scan is `shown`, otherwise `null` when the file was never downloaded), its page count, a default `scan` permission (`shown`, `holder_link` or `none`) and a default `text` permission (`publish` or `held`), and one entry per page with the holder's page number, the scan's SHA-256 when the page's scan is `shown`, and any per-page exception. The validator SHALL refuse page numbers other than exactly 1 to the page count, each once; a missing or extra scan SHA-256; an unknown field; a page list whose project is not accepted; and the removal of a page. When the sync applies a page list, each page SHALL be one unit inventory (R3) row with its permanent identifier (`<project>/<file>/p<page>`, the page number zero-padded to at least three digits), its holder file, its holder page number, its scan fingerprint and both permissions. Until row 08 cuts the file, the sync SHALL set the document to the project-prefixed R3 file followed by `/d001`, e.g. `br-an/ARX.0.0.197/d001`. A permission change SHALL update the permissions and the scan fingerprint and SHALL leave the page's document and work state unchanged.

#### Scenario: A British file loads as holder link with text published
- **GIVEN** a fixture page list whose file defaults are `scan: holder_link` and `text: publish`, with no scan fingerprints
- **WHEN** Fred's merge of it is synced
- **THEN** each of its pages has one unit row with `scan_use = 'holder_link'`, `text_use = 'publish'` and no scan fingerprint

#### Scenario: A production br-an list uses holder links while the verdict is FIX
- **GIVEN** the collection's public scan verdict is FIX
- **WHEN** the validator checks a production `br-an` page list
- **THEN** it requires `scan: holder_link` as the default and on every page after exceptions, and refuses a list with a `shown` exception

#### Scenario: A typo in a holder page number is refused
- **GIVEN** a page list with `page_count: 20` and a page entry `page: 21`
- **WHEN** the validator checks it
- **THEN** it refuses the file and names the page

### Requirement: A held page is never counted
A page whose `text` permission is `held` SHALL keep its unit row and SHALL be left out of every shared total that counts pages, and its open lines SHALL be left out of the lines waiting. Changes that offer pages for work or index them for search SHALL leave held pages out.

#### Scenario: A held PURSUE item adds nothing to pages known
- **GIVEN** published totals and a fixture page list of one PURSUE item with `text: held`
- **WHEN** Fred's merge of it is synced and the totals job runs
- **THEN** the item's pages have unit rows with `text_use = 'held'`
- **AND** `pages_known` is unchanged

### Requirement: Scans are loaded with fingerprints, once
A script SHALL load one holder file into the R2 bucket of the environment named by a required `--env` argument. It SHALL refuse `--env production` before reading a credential or sending any network request while no production token exists. It SHALL read its storage token from the keychain inside the process and SHALL never print it. It SHALL download the holder's file at no more than one request a second, record the file's SHA-256, extract each page's embedded image without lossy re-encoding (stopping on any encoding other than JPEG, Flate or CCITT), record each page's SHA-256, upload only pages whose scan permission is `shown` and that are not yet stored, and write the page list for a pull request to the environment's `index` copy. It SHALL never overwrite a stored scan whose SHA-256 differs; it SHALL stop instead. It SHALL stop, uploading nothing, when the holder's file no longer matches the SHA-256 in an existing page list.

#### Scenario: A reload uploads nothing
- **GIVEN** a dossier already loaded on staging
- **WHEN** the script loads it again
- **THEN** it uploads no object and reports every page as skipped

#### Scenario: A scan altered at the holder stops the run
- **GIVEN** an unchanged page list in a clean checkout at its fetched `origin/main` and a local holder fixture serving altered PDF bytes
- **WHEN** the script runs for that file
- **THEN** it stops with both SHA-256 values and uploads nothing

#### Scenario: The production bucket stays empty during the slice
- **WHEN** the script runs with `--env production`
- **THEN** it exits with an error before any credential read or network request
- **AND** it writes no object

### Requirement: The staging test dossier is loaded and assessed
The staging slice SHALL load one dossier of the Arquivo Nacional's Fundo OVNI, chosen beforehand, after confirming that it is typed official text with stamps, that no public transcription of it is found and that it holds no press or magazine pages; the operator SHALL stop for Fred if one check fails. Pages whose text the holder's file already exposes SHALL be listed for Fred. At load time the operator SHALL inspect all 20 pages of ARX 0197 for private witnesses' names and record the result and pages checked without reproducing names. Three verdicts SHALL be recorded with their grounds as findings, not as permission to open the collection: whether the scans may be shown publicly, whether the Portuguese text may be published and whether the English translation may be published. While the Arquivo Nacional has not answered, the scan verdict SHALL stay FIX and the staging bucket SHALL have no public address. While the collection's verdict is FIX, a production `br-an` list SHALL set both its default and every page's effective scan permission to `holder_link`; production links to the scans at the holder. The staging slice SHALL limit scan serving to its own signed-in accounts. The later reading page SHALL make and serve sized copies of the originals in R2 `scans/`. This change serves no scans. The repositories SHALL name it only as "the staging test dossier".

#### Scenario: The chosen dossier is loaded on staging
- **WHEN** the dossier's page list is merged by Fred into `index-staging` and synced
- **THEN** the staging bucket holds one object per page whose SHA-256 matches its unit row
- **AND** every unit row of the dossier has a scan fingerprint, a `scan_use` and a `text_use`

