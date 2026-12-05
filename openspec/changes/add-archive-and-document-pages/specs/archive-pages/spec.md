## ADDED Requirements

### Requirement: Archive browse shows the catalogue and the open collections
`GET /archive` SHALL render, in the shell with "Archive" current, the approved Browse page from the committed catalogue import, the registry's open and paused collections, the published totals and the newest published documents. Catalogue page figures SHALL be shown per tier and never added across tiers. A registry project of kind `collection` in state `open` or `paused` SHALL appear once; any other catalogue primary SHALL appear as catalogued, not open. Each shared figure SHALL come from its one source, and a failed or stale read SHALL be shown as a gap or a stale notice, never as zero. The doors and filters SHALL work as links and a form without scripts.

#### Scenario: Launch day
- **GIVEN** an imported catalogue, one open collection with no page read and `documents_finished` published as 0
- **WHEN** a visitor opens `/archive`
- **THEN** the catalogue's rows and the open collection appear, the open row reads "Open" with no share and "0 finished" with no bar, the lead says "No documents finished yet." with "Catalogue release: {date}", the shelf says "No documents finished yet.", the doors are three and no document text is shown

#### Scenario: A failed totals read
- **GIVEN** the totals row cannot be read
- **WHEN** a visitor opens `/archive`
- **THEN** the finished count shows "— Finished count unavailable." and the catalogue and open rows still render

### Requirement: Document state before publication shows no text
A Document page SHALL show the document's state from its units, open lines, file, project and publication state, in the order fixed by the design, and SHALL show no reading, settled text, reader, credit or proof until the document is published. A document with any held page SHALL return the shared 404, also after its publication, SHALL appear on the file page only as a row "Held back: rights not cleared" with no link, and SHALL be absent from the shelf, the finished cards, Recently finished, the citation example, the search and its facets, and from `documents_finished`. `dNNN` equal to `d000` and unknown documents SHALL return the shared 404.

#### Scenario: Read once
- **GIVEN** a document whose pages are all read once
- **WHEN** a visitor opens its Document page
- **THEN** it shows "Being read" and "Waiting for a second reading." and the response contains no text of the reading

#### Scenario: Held after publication
- **GIVEN** a published document one of whose pages is then held in the registry
- **WHEN** a visitor opens its Document page, a line address on it, the Archive shelf and a search for one of its words
- **THEN** the Document page and the line address return the shared 404, the file page shows its row as "Held back: rights not cleared" with no link, the shelf omits it, the search returns no passage of it, and after the next totals run the finished count no longer includes it

#### Scenario: Paused wins over English pending
- **GIVEN** a settled Portuguese document with no ready English round in a collection that is paused
- **WHEN** a visitor opens its Document page
- **THEN** it shows "The original has been settled. This collection is paused." and not "English pending"

#### Scenario: English pending
- **GIVEN** a settled Portuguese document of an open collection whose English round is not finished
- **WHEN** a visitor opens its Document page
- **THEN** the header chip reads "English pending", the band reads "The original has been settled. English is pending.", and no text, record or proof is shown

### Requirement: Published text comes from a checked copy
A job SHALL claim each published document without a copy before any GitHub call, SHALL read its landed files from its environment's archive by the blob ids its publication recorded, SHALL check that the set of paths and the SHA-256 of each decoded file, `file.yaml` included, equal the E6's, and SHALL then write one private object and make the document visible, with its search rows, in one database batch. A document whose files do not match SHALL get a failed copy and no object. Overlapping runs SHALL never copy or index a document twice. A Document page SHALL read the published text only from that object. The job SHALL make no GitHub call when no published document lacks a copy.

#### Scenario: A matching copy
- **GIVEN** a document with an E6 whose landed blobs match its recorded SHA-256s
- **WHEN** the minute job runs
- **THEN** one object `published/<document>/r1.json` and one `copies` row exist, the document's lines are searchable, and its Document page shows the text

#### Scenario: Two overlapping runs
- **GIVEN** three published documents without a copy and two minute runs started at the same time
- **WHEN** both runs finish
- **THEN** each document has exactly one `copies` row and its passages once

#### Scenario: A digest mismatch
- **GIVEN** a published document one of whose landed blobs does not match its E6
- **WHEN** the minute job runs
- **THEN** no object is written, its `copies` row is `failed`, the run's note is `copy digest`, and its Document page shows "Finished" with "— Published text unavailable."

### Requirement: Word search covers published text only
Search SHALL look only in copied, published documents with no held page, SHALL apply the same rights and filters to hits and facets, SHALL pass each visitor word of at least two characters to the index as a quoted term so that no query syntax is interpreted, SHALL ignore case and accents, SHALL read at most a fixed number of matching passages per query, and SHALL say up to which publication it covers.

#### Scenario: Accents and syntax
- **GIVEN** a published line "Operação Prato" and a visitor query `operacao OR *`
- **WHEN** the visitor searches
- **THEN** `*` is dropped, `OR` is searched as a word, the query returns nothing, and a query `operacao` returns the line with its address

#### Scenario: Unpublished text is never found
- **GIVEN** a document being settled whose readings contain the word "Colares"
- **WHEN** a visitor searches for "Colares"
- **THEN** no passage of it is returned

### Requirement: Scans are served only under current rights, at the size shown
The scan route SHALL serve a page's page copy or small copy only when the page exists, its document has no held page, its scan may be shown, the requested fingerprint equals that copy's recorded SHA-256 and the stored object's, and, on staging, the request is signed in; otherwise it SHALL return 404 with no image. The Archive and Document pages SHALL NOT send the original scan file of a page that has its copies, and Review's scan frame SHALL use the page copy. It SHALL send `Cache-Control: private, no-cache` to a signed-out request and `private, no-store` to a signed-in one, and never a public cache or bucket address. A page whose scan is shown only by the holder SHALL link to the holder's address and SHALL NOT proxy it.

#### Scenario: A replaced object
- **GIVEN** a shown scan whose stored page copy's SHA-256 differs from the unit's recorded page-copy fingerprint
- **WHEN** a request asks for the page copy with the unit's fingerprint
- **THEN** the response is 404 with no image

#### Scenario: Display copies
- **GIVEN** a published document whose shown pages have page and small copies
- **WHEN** a signed-in visitor on staging opens its Document page
- **THEN** the scan frame requests the page copy and the strip the small copies, each answered with its own SHA-256 as `ETag`, and no request asks for the original file

#### Scenario: Staging, signed out
- **GIVEN** a shown scan on staging
- **WHEN** a signed-out request asks for it directly and a signed-out visitor opens its Document page
- **THEN** the direct request gets 404 with no image, and the page shows "Sign in with a test account to see this scan." in the scan's place

#### Scenario: Holder link
- **GIVEN** a page whose scan is a holder link
- **WHEN** a visitor opens its Document page
- **THEN** the scan pane links to the holder's address and no scan request is made to the site

### Requirement: Line addresses resolve by current membership
`/archive/<project>/<holder file>/pNNN/lN` SHALL redirect to the Document page of the page's current document at that line, or to the file page while the page is not yet in a document, and SHALL return the shared 404 for an unknown page.

#### Scenario: After a recut
- **GIVEN** page `p003` moved from `d001` to `d002` by a recut
- **WHEN** a visitor opens `…/p003/l3`
- **THEN** the response redirects to `…/d002#p003-l3`

### Requirement: Proof and verification use the published commit
A published Document page SHALL show its E6 commit and pull request in its environment's archive, the scan fingerprints of its own pages from the copied `file.yaml`, its Bitcoin stamp state from `stampState`, and the archive's verification commands with the real repository and archive folder path: the text check at the E6 commit and, once stamped, the stamp check at the commit holding the confirmed proof. A failed stamp read SHALL show a gap with a reason. The page SHALL show no Algorand row and keep no place for one until a reader of Algorand stamps is built.

#### Scenario: Waiting for the nightly stamp
- **GIVEN** a document published today whose files are in no manifest
- **WHEN** a visitor opens its Document page on staging
- **THEN** Proof links the commit in `stillaloneorg/archive-staging`, the Bitcoin row and the line under the facts say "Waiting for the nightly stamp since {E6 time} UTC.", the page shows the text check commands at the E6 commit and not the stamp commands, and shows no Algorand row

### Requirement: Review can be opened on one document
"Open this document in Review" SHALL open Review offering only lines of that document, SHALL keep that document through sign-in, and SHALL never offer a line on a page read by the person's own agents. Sign-in SHALL keep only `/review/line?document=<id>` with one valid, re-encoded document id other than `d000` and no other parameter; any other Review return SHALL become `/review`, and other targets SHALL keep their existing fallbacks.

#### Scenario: Through sign-in
- **GIVEN** a signed-out visitor on a Document page with two lines waiting
- **WHEN** they follow "Open this document in Review", whether the public Review line (M-15) is on `main` or not, and sign in
- **THEN** any line shown before sign-in and the line offered after it are of that document

#### Scenario: A malformed return
- **GIVEN** a sign-in link whose return is `/review/line?document=x&collection=y`
- **WHEN** the person signs in
- **THEN** they land on `/review`

#### Scenario: Last line settled during sign-in
- **GIVEN** the same visitor, and the document's last waiting line settled by someone else while they sign in
- **WHEN** they arrive in Review
- **THEN** Review says "No lines are waiting in this document." and offers no line of another document

### Requirement: The pages stay within the performance budget
Archive and Document pages SHALL be readable and navigable without scripts, SHALL make no request to another origin on first render, SHALL load only their own deferred script with a size stated in the build's pull request, and SHALL meet the site's mobile budget on staging; a page that misses it SHALL be fixed and measured again before the change is done.

#### Scenario: No scripts
- **WHEN** a visitor with JavaScript disabled opens Browse, runs a search, opens a collection, a file, a Document, changes the scan page and follows a line link
- **THEN** every step works through links and forms

### Requirement: Collection and file pages show sourced progress
Every `/archive/<project>/…` route and the scan route SHALL answer only for a registry project of kind `collection` in state `open` or `paused`, and SHALL otherwise return the shared 404; each SHALL set `Cache-Control: private, no-cache` itself. A collection page SHALL take its progress from `collection_totals` with its stale rule, and SHALL show a gap when that row is missing or stale. A file page SHALL list the file's current documents other than `d000` with their state words, a document with a held page only as "Held back: rights not cleared" with no link.

#### Scenario: A paused collection
- **GIVEN** a paused collection with three settled pages of ten
- **WHEN** a visitor opens its page
- **THEN** it shows "This collection is paused.", its progress figures and no "Join"

#### Scenario: A draft project
- **WHEN** a visitor opens `/archive/<id>`, one of its file or Document pages, or a scan of one of its pages, for a draft project whose page list is synced
- **THEN** each response is the shared 404 with no image

### Requirement: The reader keeps the published lines and their numbers
The Document page of a published document SHALL show each line of the published original with its number, SHALL keep blank lines and their numbers, SHALL escape all text other than the archive's marks, and SHALL show each English block beside the original lines of its range.

#### Scenario: Blank lines and marks
- **GIVEN** a published page whose original has lines 1 and 3 and a blank line 2, with `[illegible]` and `<b>` in line 3
- **WHEN** a visitor opens the Document page
- **THEN** lines 1 and 3 carry those numbers, line 2 is blank, `[illegible]` is drawn as the illegible mark and `<b>` appears as text

### Requirement: Description places are ready and empty
Each ready document SHALL have empty places for a title, an English subtitle, a date, an issuer and tags, read from its copy row and written by no part of this change. While a field is empty the page SHALL show the document id as the title and SHALL leave out the subtitle, date, issuer and chip row; the By year door, the Years filter and the year histogram SHALL be shown only when at least one ready document with no held page has a date, and the Archive lead SHALL then read "Four ways in." instead of "Three ways in."; no document SHALL be labelled "Undated".

#### Scenario: No descriptions yet
- **GIVEN** published documents with no description field filled
- **WHEN** a visitor opens the Archive, a search result and a Document page
- **THEN** each document is titled by its id, no subtitle, date, issuer or chip is shown, the lead reads "Three ways in." and there is no Years door, filter or histogram

#### Scenario: A description filled later
- **GIVEN** one ready document whose copy row has a title, an English subtitle, a date of `1977-10-12`, an issuer and two tags
- **WHEN** a visitor opens its Document page and the Archive
- **THEN** the Document header shows the title, the subtitle, the date and issuer in the facts line and the two chips, and the Archive shows the By year door with that document in 1977

### Requirement: Archive pages carry one head slot for discoverability
The Archive, collection, file and Document pages SHALL write in the page head a description, a canonical address without a query and one JSON-LD block of schema.org data built from values the page already has, with every `<`, `>` and `&` escaped inside the block; before publication a Document's block SHALL carry no text of the document. Pages of other rows SHALL render their head as before.

#### Scenario: A published Document
- **GIVEN** a published document `br-an/ARX.0.0.184/d003`
- **WHEN** a visitor opens its Document page with the query `?view=both`
- **THEN** the head has one description, a canonical address ending `/archive/br-an/ARX.0.0.184/d003` with no query, and one JSON-LD block naming the document, its holder, its collection's address, its language, its page count, the CC BY 4.0 licence and its E6 commit's address
