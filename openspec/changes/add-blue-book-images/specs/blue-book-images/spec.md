## ADDED Requirements

### Requirement: Every Blue Book page is stored as four checked copies
The copies run SHALL take Blue Book's pages from series 597821, 595175 and 23857152 as the catalogue list names them, SHALL read each original from the originals bucket with GET only, SHALL refuse a page whose original's SHA-256 differs from the fetch record, and SHALL make from its decoded pixels a WebP quality 90 copy at native size in the page's original slot, a WebP quality 90 reading copy whose long edge is 2,576 px or the original's if smaller in its `read` slot, and the page and small display copies. It SHALL decode every copy again and SHALL upload none of a page's copies unless the full-size copy has the original's width and height, the reading copy has the expected long edge and aspect, the display copies have their widths, and the full-size copy's grey pixels differ from the original's by at most 3 of 255 on average. Each copy SHALL carry its own SHA-256 and the original's in its metadata. An original that cannot be decoded SHALL stop its page the same way.

#### Scenario: A JPEG 2000 page becomes four objects
- **WHEN** the copies run converts one JPEG 2000 page whose original matches the fetch record
- **THEN** `scans/<page>`, `scans/<page>.read`, `scans/<page>.page` and `scans/<page>.small` exist with their content types, each with its own `sha256` and the original's `holder_sha256` in its metadata

#### Scenario: An original that differs from the fetch record
- **WHEN** the original read from the bucket has another SHA-256 than the fetch record
- **THEN** the page stops with "The original differs from the fetch record." and none of its copies is uploaded

#### Scenario: A copy of the wrong size
- **WHEN** a made copy decodes to another size than its rule gives
- **THEN** the page stops naming the copy and the check, and none of its copies is uploaded

### Requirement: The copies run is safe to stop and keeps its cost ceiling
The copies run SHALL list at its end every page it refused, by name and reason; SHALL write a page's line in its copies record only after all four copies are stored and confirmed, from one writer; SHALL make a page without a record line again in full and write its four objects again; SHALL never touch a page that has a record line; SHALL ignore an unreadable last line and refuse a record with two lines for one page; SHALL send no DELETE; and SHALL, before a page's uploads, add that page's encoded bytes to its projected total for the collection and, when that would pass 306 GB (Fred's $4.60 a month, P254, a constant in the script, not a flag), upload nothing of that page and stop, uploading the other page in hand only if its own check admitted it. On staging it SHALL be refused without `--only`, so the whole collection is copied only to production.

#### Scenario: An interrupted page is made again
- **WHEN** a run stopped after two of a page's copies were stored and the same command runs again
- **THEN** all four copies of that page are made and written again and the record gains exactly one line for it

#### Scenario: A recorded page is left alone
- **WHEN** the run starts and a page already has a record line
- **THEN** no request is sent for that page

#### Scenario: The projection would pass the ceiling
- **WHEN** a page's encoded bytes would take the projected total past 306 GB
- **THEN** none of that page's copies is uploaded, the run stops and prints the projected size and monthly cost

### Requirement: A page list records each page's holder file
The registry validators SHALL accept on any page a `holder_url` that is a credential-free `https://` address, a `holder_sha256` of 64 lowercase hexadecimal characters only together with `holder_url`, and on a shown page a `read_sha256` of 64 lowercase hexadecimal characters, and SHALL keep refusing every other unknown field. A Blue Book list SHALL be one catalogue record, with the record's catalogue address as its `holder_url`, its pages in the catalogue's order, each page's own catalogue address, each fetched page's holder SHA-256, and as `file_sha256` the SHA-256 of one line per page in page order holding its `holder_sha256` or `-`, each followed by a newline. The mirror SHALL write `read_sha256` to `units.scan_read_sha256` and SHALL not store the holder fields.

#### Scenario: A plain address is refused
- **WHEN** a page's `holder_url` starts with `http://`
- **THEN** the list is refused naming the page

#### Scenario: A read copy on a link-only page is refused
- **WHEN** a `holder_link` page carries `read_sha256`
- **THEN** the list is refused naming the page

#### Scenario: A page the holder answered 404 for
- **WHEN** a Blue Book list is written for a record with a page in `missing.jsonl`
- **THEN** that page is `scan: none` and `text: held` with its catalogue address and no `holder_sha256`, and the list passes the validator

#### Scenario: A Blue Book list is mirrored
- **WHEN** a merged Blue Book list has shown pages with all their digests
- **THEN** each unit has `scan_sha256` and `scan_read_sha256` from the list, and no holder field is stored in the database

### Requirement: Agents get the reading copy and its digest
For a page whose unit has `scan_read_sha256`, `/desk/scan` SHALL send `scans/<page>.read` after checking its metadata against that digest, the lease SHALL offer that digest as the page's `scan_sha256`, and the send SHALL compare against it; for any other page all three SHALL use `scan_sha256` as before. A missing or mismatched read copy SHALL answer `scan_missing`.

#### Scenario: A Blue Book page at the desk
- **WHEN** an agent holding a lease on a Blue Book page asks for its scan, hashes it and sends its reading with that hash
- **THEN** it received `scans/<page>.read` as `image/webp`, the hash equals the offered `scan_sha256`, and the send is accepted

#### Scenario: A page without a reading copy
- **WHEN** an agent asks for the scan of a page whose unit has no `scan_read_sha256`
- **THEN** it receives the original slot and the offered digest is `scan_sha256`, as before this change

### Requirement: Review zooms on the full-size copy of a Blue Book page
On a page with a reading copy, Review's line page SHALL keep the page copy in its scan frame, SHALL point its zoom link and the frame image's `data-full` at the original slot's scan address, and its script SHALL load that address on the first zoom and show it in the frame image once loaded, keeping the page copy visible until then; other pages SHALL keep the page copy's zoom.

#### Scenario: Zooming a Blue Book line
- **WHEN** a person zooms the scan of a Blue Book line
- **THEN** the frame image loads the full-size copy, and before the zoom only the page copy was requested

#### Scenario: Zooming another collection's line
- **WHEN** a person zooms the scan of a line on a page with no reading copy
- **THEN** no request for the original slot is made

### Requirement: Page-list pull requests merge only under guards
`merge-lists` SHALL be run by Fred himself under his own GitHub sign-in, never by another person or an agent (an operating rule: an agent on his Mac shares his sign-in, and the code stops only a run without a terminal). It SHALL refuse to run without a terminal, SHALL refuse any signed-in GitHub account other than the mirror's approver before any request about a pull request and use that one checked token for every later call, SHALL name the environment's index repository in every call, and SHALL merge an index pull request of the project `us-bluebook`, fixed in the script, only when its base repository is the environment's index repository fixed in the script and its base branch is `main`; its head repository is that same repository; its complete list of changed paths has 1 to 199 entries, each an added regular page list under `projects/<id>/` with `<id>` `us-bluebook`; `projects/<id>.yaml` on `main` has `kind: collection` and state `draft` or `approved` when read immediately before the merge; and the latest completed run of the index's `check.yml` workflow for the `pull_request` event on the pull request's head concluded `success`. It SHALL show Fred each pull request's number, head and count of added lists, SHALL merge nothing unless he types `merge`, SHALL merge with a merge commit pinned to the head it showed, and otherwise SHALL merge nothing more and name the first failed guard.

#### Scenario: Run under another GitHub sign-in
- **WHEN** the signed-in GitHub user's id is not the mirror's approver id
- **THEN** nothing is merged and the sign-in guard is named, before any other request about the pull request

#### Scenario: Run without a terminal
- **WHEN** `merge-lists` is started with standard input that is not a terminal
- **THEN** nothing is merged and no request is sent

#### Scenario: A pull request from another repository
- **WHEN** a pull request's base repository is not the environment's index repository, or its head comes from a fork
- **THEN** nothing is merged and the repository guard is named

#### Scenario: A pull request that changes an existing list
- **WHEN** a pull request modifies one page list and adds others
- **THEN** nothing is merged and the guard on added paths is named

#### Scenario: A collection already open or not a collection
- **WHEN** the project file on `main` is `open`, or its kind is `checking`
- **THEN** nothing is merged and the project guard is named

#### Scenario: A head that moved after the check or after it was shown
- **WHEN** the check passed on an earlier head than the pull request's current one, or the head moved after the script showed it to Fred
- **THEN** that pull request is not merged

### Requirement: The originals check passes before any deletion
`--originals-check` SHALL read only Git and the buckets, SHALL write and delete nothing, and SHALL pass only when the catalogue's pages are exactly the fetched pages plus the confirmed 404s with no overlap or duplicate, the originals bucket's keys apart from the fetch tool's `_manifest/` backup are exactly the fetched keys, every fetched page is a shown page in a page list on the index's `main` at its position with its catalogue address, the fetch record's SHA-256 and four digests, and its four copies answer with the list's digests and that SHA-256; it SHALL print the index commit it checked and list the confirmed 404s apart.

#### Scenario: A fetched page with no copy on the record
- **WHEN** one fetched page is in a list as `holder_link`, or in no merged list
- **THEN** the check fails and names the page

#### Scenario: An extra or missing original
- **WHEN** the originals bucket holds one key that is not in the fetch record and lacks one that is
- **THEN** the check fails and names both keys

#### Scenario: A partial check
- **WHEN** the check runs with `--only` or on staging
- **THEN** it prints "partial, not a deletion check" and exits non-zero

#### Scenario: A missing reading copy
- **WHEN** one shown page has no `read` object
- **THEN** the check fails and names the page
