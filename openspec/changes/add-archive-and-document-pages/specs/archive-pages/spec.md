## ADDED Requirements

### Requirement: Archive browse shows the catalogue and the open collections
`GET /archive` SHALL render, in the shell with "Archive" current, the approved Browse page from the committed catalogue import, the registry's open and paused collections, the published totals and the newest published documents. Catalogue page figures SHALL be shown per tier and never added across tiers. A registry project of kind `collection` in state `open` or `paused` SHALL appear once; any other catalogue primary SHALL appear as catalogued, not open. Each shared figure SHALL come from its one source, and a failed or stale read SHALL be shown as a gap or a stale notice, never as zero. The doors and filters SHALL work as links and a form without scripts.

#### Scenario: Launch day
- **GIVEN** an imported catalogue, one open collection with no page read and `documents_finished` published as 0
- **WHEN** a visitor opens `/archive`
- **THEN** the catalogue's rows and the open collection appear with its counts at 0 and its shares at 0 %, the shelf says "No documents finished yet." and no document text is shown

#### Scenario: A failed totals read
- **GIVEN** the totals row cannot be read
- **WHEN** a visitor opens `/archive`
- **THEN** the finished count shows "— Finished count unavailable." and the catalogue and open rows still render

### Requirement: Document state before publication shows no text
A Document page SHALL show the document's state from its units, open lines, file, project and publication state, in the order fixed by the design, and SHALL show no reading, settled text, reader, credit or proof until the document is published. A document with any held page SHALL return the shared 404, also after its publication, and SHALL be absent from the file page, the shelf, the citation example, the search and its facets, and from `documents_finished`. `dNNN` equal to `d000` and unknown documents SHALL return the shared 404.

#### Scenario: Read once
- **GIVEN** a document whose pages are all read once
- **WHEN** a visitor opens its Document page
- **THEN** it shows "Being read" and "Waiting for a second reading." and the response contains no text of the reading

#### Scenario: Held after publication
- **GIVEN** a published document one of whose pages is then held in the registry
- **WHEN** a visitor opens its Document page, a line address on it, the Archive shelf and a search for one of its words
- **THEN** the Document page and the line address return the shared 404, the shelf omits it, the search returns no passage of it, and after the next totals run the finished count no longer includes it

#### Scenario: Paused wins over English pending
- **GIVEN** a settled Portuguese document with no ready English round in a collection that is paused
- **WHEN** a visitor opens its Document page
- **THEN** it shows "The original has been settled. This collection is paused." and not "Translation is checked next."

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

### Requirement: Scans are served only under current rights
The scan route SHALL serve a page's scan only when the page exists, its document has no held page, its scan may be shown, the requested fingerprint matches, and, on staging, the request is signed in; otherwise it SHALL return 404 with no image. It SHALL send `Cache-Control: private, no-cache` to a signed-out request and `private, no-store` to a signed-in one, and never a public cache or bucket address. A page whose scan is shown only by the holder SHALL link to the holder's address and SHALL NOT proxy it.

#### Scenario: A replaced object
- **GIVEN** a shown scan whose stored object's SHA-256 differs from the unit's fingerprint
- **WHEN** a request asks for it with the unit's fingerprint
- **THEN** the response is 404 with no image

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
A published Document page SHALL show its E6 commit and pull request in its environment's archive, the scan fingerprints of its own pages from the copied `file.yaml`, its Bitcoin stamp state from `stampState`, and the archive's verification commands with the real repository and archive folder path: the text check at the E6 commit and, once stamped, the stamp check at the commit holding the confirmed proof. A failed stamp read SHALL show a gap with a reason. The page SHALL show no Algorand icon and keep no place for one until a reader of Algorand stamps is built.

#### Scenario: Waiting for the nightly stamp
- **GIVEN** a document published today whose files are in no manifest
- **WHEN** a visitor opens its Document page on staging
- **THEN** Proof links the commit in `stillaloneorg/archive-staging`, says the document is not stamped yet with the 02:30 UTC schedule, shows the text check commands at the E6 commit and not the stamp commands, and shows no Algorand icon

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
Archive and Document pages SHALL be readable and navigable without scripts, SHALL make no request to another origin on first render, SHALL load only their own deferred script with a size stated in the build's pull request, and SHALL meet the site's mobile budget on staging or report the measured regression.

#### Scenario: No scripts
- **WHEN** a visitor with JavaScript disabled opens Browse, runs a search, opens a collection, a file, a Document, changes the scan page and follows a line link
- **THEN** every step works through links and forms

### Requirement: Collection and file pages show sourced progress
Every `/archive/<project>/…` route and the scan route SHALL answer only for a registry project of kind `collection` in state `open` or `paused`, and SHALL otherwise return the shared 404; each SHALL set `Cache-Control: private, no-cache` itself. A collection page SHALL take its progress from `collection_totals` with its stale rule, and SHALL show a gap when that row is missing or stale. A file page SHALL list the file's current documents other than `d000`, without held documents, with their state words.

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
