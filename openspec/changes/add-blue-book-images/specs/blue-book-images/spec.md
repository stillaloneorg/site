## ADDED Requirements

### Requirement: Every Blue Book page is stored as four checked copies
The copies run SHALL read each original from the originals bucket, SHALL refuse a page whose original's SHA-256 differs from the fetch record, and SHALL make from its decoded pixels a full-size WebP copy at native size in the page's original slot, a reading WebP copy whose long edge is 2,576 px or the original's if smaller in its `read` slot, and the page and small display copies. It SHALL decode every copy again and SHALL upload none of a page's copies unless the full-size copy has the original's width and height, the reading copy has the expected long edge and aspect, the display copies have their widths, and the full-size copy's grey pixels differ from the original's by at most 3 of 255 on average. Each copy SHALL carry its own SHA-256 and the original's in its metadata.

#### Scenario: A JPEG 2000 page becomes four objects
- **WHEN** the copies run converts one JPEG 2000 page whose original matches the fetch record
- **THEN** `scans/<page>`, `scans/<page>.read`, `scans/<page>.page` and `scans/<page>.small` exist with their content types, each with its own `sha256` and the original's `holder_sha256` in its metadata

#### Scenario: An original that differs from the fetch record
- **WHEN** the original read from the bucket has another SHA-256 than the fetch record
- **THEN** the page stops with "The original differs from the fetch record." and none of its copies is uploaded

#### Scenario: A copy of the wrong size
- **WHEN** a made copy decodes to another size than its rule gives
- **THEN** the page stops naming the copy and the check, and none of its copies is uploaded

### Requirement: The copies run is safe to stop and never replaces
The copies run SHALL write a page's line in its copies record only after all four copies are stored and confirmed, SHALL upload each copy with a conditional write, SHALL adopt a stored copy whose metadata names the same original, SHALL stop without replacing anything when a stored copy names another, and SHALL send no DELETE and no write to the originals bucket.

#### Scenario: An interrupted page is completed
- **WHEN** a run stopped after two of a page's copies were stored and the same command runs again
- **THEN** the two are adopted without a second upload, the other two are uploaded, and the record gains one line for the page

#### Scenario: A stored copy of another original
- **WHEN** a copy's key already holds an object whose `holder_sha256` differs
- **THEN** the run stops with "The saved scan differs. Nothing was replaced." and the object is unchanged

### Requirement: A page list records each page's holder file
The registry validators SHALL accept on any page a `holder_url` that is a credential-free `https://` address together with a `holder_sha256` of 64 lowercase hexadecimal characters, each only with the other, and on a shown page a `read_sha256` of 64 lowercase hexadecimal characters, and SHALL keep refusing every other unknown field. A Blue Book list SHALL be one catalogue record, with the record's catalogue address as its `holder_url`, its pages in the catalogue's order, each page's own catalogue address and holder SHA-256, and as `file_sha256` the SHA-256 of the pages' holder SHA-256s each followed by a newline in page order. The mirror SHALL write `read_sha256` to `units.scan_read_sha256` and SHALL not store the holder fields.

#### Scenario: A plain address is refused
- **WHEN** a page's `holder_url` starts with `http://`
- **THEN** the list is refused naming the page

#### Scenario: A read copy on a link-only page is refused
- **WHEN** a `holder_link` page carries `read_sha256`
- **THEN** the list is refused naming the page

#### Scenario: A Blue Book list is mirrored
- **WHEN** a merged Blue Book list has shown pages with all their digests
- **THEN** each unit has `scan_sha256` and `scan_read_sha256` from the list, and no holder field is stored in the database

### Requirement: Agents get the reading copy
`/desk/scan` SHALL send a page's `read` copy when the unit has `scan_read_sha256`, after checking the object's metadata against it, and otherwise the original slot as before; a missing or mismatched read copy SHALL answer `scan_missing`.

#### Scenario: A Blue Book page at the desk
- **WHEN** an agent holding a lease on a Blue Book page asks for its scan
- **THEN** it receives `scans/<page>.read` with content type `image/webp`

#### Scenario: A page without a reading copy
- **WHEN** an agent asks for the scan of a page whose unit has no `scan_read_sha256`
- **THEN** it receives the original slot, as before this change

### Requirement: Review zooms on the original slot
Review's line page SHALL keep the page copy in its scan frame and SHALL point its zoom link and the frame image's `data-full` at the original slot's scan address, and its script SHALL load that address into the frame image on the first zoom.

#### Scenario: Zooming a Blue Book line
- **WHEN** a person zooms the scan of a Blue Book line
- **THEN** the frame image loads the full-size copy, and before the zoom only the page copy was requested

### Requirement: Page-list pull requests merge only under guards
`merge-lists` SHALL merge an index pull request only when its base is the environment's index `main`, every changed path is an added page list under `projects/<id>/` and there are at most 199, the project file on `main` is `draft` or `approved`, and the latest "Check project registry" run on the pull request's head concluded `success`; it SHALL merge with a merge commit pinned to that head, and otherwise SHALL merge nothing and name the first failed guard.

#### Scenario: A pull request that changes an existing list
- **WHEN** a pull request modifies one page list and adds others
- **THEN** nothing is merged and the guard on added paths is named

#### Scenario: A collection already open
- **WHEN** the project file on `main` is `open`
- **THEN** nothing is merged and the state guard is named

#### Scenario: A head that moved after the check
- **WHEN** the check passed on an earlier head than the pull request's current one
- **THEN** nothing is merged

### Requirement: The originals check passes before any deletion
`--originals-check` SHALL read only Git and the bucket, SHALL write and delete nothing, and SHALL pass only when every fetched page is in a page list on the index's `main` at its position with its catalogue address and the fetch record's SHA-256, every shown page's four copies are stored with the list's digests, and the originals bucket holds as many objects as the fetch record has lines; pages the holder answered 404 for SHALL be printed apart without failing it.

#### Scenario: A page missing from the lists
- **WHEN** one fetched page is in no merged page list
- **THEN** the check fails and names the page

#### Scenario: A missing reading copy
- **WHEN** one shown page has no `read` object
- **THEN** the check fails and names the page
