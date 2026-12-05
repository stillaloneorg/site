## MODIFIED Requirements

### Requirement: Each page carries its fingerprint and two permissions
Each holder file of a project SHALL have one page list `projects/<id>/<file>.yaml` beside the project file, holding the holder file's reference (equal to the file name), its address, its SHA-256 (required when any page's scan is `shown`, otherwise `null` when the file was never downloaded), its page count, a default `scan` permission (`shown`, `holder_link` or `none`) and a default `text` permission (`publish` or `held`), and one entry per page with the holder's page number, the scan's SHA-256 when the page's scan is `shown`, and any per-page exception. The validator SHALL refuse page numbers other than exactly 1 to the page count, each once; a missing or extra scan SHA-256; an unknown field; a page list whose project is not accepted; and the removal of a page. When the sync applies a page list, each page SHALL be one unit inventory (R3) row with its permanent identifier (`<project>/<file>/p<page>`, the page number zero-padded to at least three digits), its holder file, its holder page number, its scan fingerprint and both permissions. The sync SHALL set a new page's document to the project-prefixed R3 file followed by `/d000`, e.g. `br-an/ARX.0.0.197/d000`, until a cut places the page (`document-cutting`). A permission change SHALL update the permissions and the scan fingerprint and SHALL leave the page's document and work state unchanged.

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
