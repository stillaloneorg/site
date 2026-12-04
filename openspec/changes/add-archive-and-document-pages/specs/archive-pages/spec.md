## ADDED Requirements

### Requirement: Archive browse shows the catalogue and the open collections
`GET /archive` SHALL render, in the shell with "Archive" current, the approved Browse page from the committed catalogue import, the registry's open and paused collections, the published totals and the newest published documents. Catalogue page figures SHALL be shown per tier and never added across tiers. A registry project of kind `collection` in state `open` or `paused` SHALL appear once; any other catalogue primary SHALL appear as catalogued, not open. Each shared figure SHALL come from its one source, and a failed or stale read SHALL be shown as a gap or a stale notice, never as zero. The doors and filters SHALL work as links and a form without scripts.

#### Scenario: Launch day
- **GIVEN** an imported catalogue, one open collection with no page read and `documents_finished` published as 0
- **WHEN** a visitor opens `/archive`
- **THEN** the catalogue's rows and the open collection appear with its counts at 0, the shelf says "No documents finished yet." and no percentage or document text is shown

#### Scenario: A failed totals read
- **GIVEN** the totals row cannot be read
- **WHEN** a visitor opens `/archive`
- **THEN** the finished count shows "— Finished count unavailable." and the catalogue and open rows still render

### Requirement: Document state before publication shows no text
A Document page SHALL show the document's state from its units, open lines, file, project and publication state, in the order fixed by the design, and SHALL show no reading, settled text, credit or proof until the document is published. A document with any held page SHALL return the shared 404, also after its publication, and SHALL be absent from the shelf, the search and its facets. `dNNN` equal to `d000` and unknown documents SHALL return the shared 404.

#### Scenario: Read once
- **GIVEN** a document whose pages are all read once
- **WHEN** a visitor opens its Document page
- **THEN** it shows "Being read" and "Waiting for a second reading." and the response contains no text of the reading

#### Scenario: Held after publication
- **GIVEN** a published document one of whose pages is then held in the registry
- **WHEN** a visitor opens its Document page, a line address on it, the Archive shelf and a search for one of its words
- **THEN** the Document page and the line address return the shared 404, the shelf omits it and the search returns no passage of it

#### Scenario: Paused wins over English pending
- **GIVEN** a settled Portuguese document with no ready English round in a collection that is paused
- **WHEN** a visitor opens its Document page
- **THEN** it shows "The original has been settled. This collection is paused." and not "English is pending."

### Requirement: Published text comes from a checked copy
A job SHALL copy each published document from the archive repository of its environment at the E6 commit, SHALL check the SHA-256 of every file, `file.yaml` included, against the E6 before writing one private object and its search rows in one step, and SHALL write nothing for a document whose files do not match. A Document page SHALL read the published text only from that object. The job SHALL make no GitHub call when no published document lacks a copy.

#### Scenario: A matching copy
- **GIVEN** a document with an E6 whose landed blobs match its recorded SHA-256s
- **WHEN** the minute job runs
- **THEN** one object `published/<document>/r1.json` and one `copies` row exist, the document's lines are searchable, and its Document page shows the text

#### Scenario: A digest mismatch
- **GIVEN** a published document one of whose landed blobs does not match its E6
- **WHEN** the minute job runs
- **THEN** no object is written, its `copies` row is `failed`, the run's note is `copy digest`, and its Document page shows "Finished" with "— Published text unavailable."

### Requirement: Word search covers published text only
Search SHALL look only in copied, published documents with no held page, SHALL apply the same rights and filters to hits and facets, SHALL pass each visitor word to the index as a quoted term so that no query syntax is interpreted, SHALL ignore case and accents, and SHALL say up to when it covers changes.

#### Scenario: Accents and syntax
- **GIVEN** a published line "Operação Prato" and a visitor query `operacao OR *`
- **WHEN** the visitor searches
- **THEN** the query is treated as the three quoted words, matches nothing for `OR` and `*`, and a query `operacao` returns the line with its address

#### Scenario: Unpublished text is never found
- **GIVEN** a document being settled whose readings contain the word "Colares"
- **WHEN** a visitor searches for "Colares"
- **THEN** no passage of it is returned

### Requirement: Scans are served only under current rights
The scan route SHALL serve a page's scan only when the page exists, its document has no held page, its scan may be shown, the requested fingerprint matches, and, on staging, the request is signed in; otherwise it SHALL return 404 with no image. It SHALL send `Cache-Control: private, no-cache` and never a public cache or bucket address. A page whose scan is shown only by the holder SHALL link to the holder's address and SHALL NOT proxy it.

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
A published Document page SHALL show its E6 commit and pull request in its environment's archive, its scan fingerprints from the copied `file.yaml`, its Bitcoin stamp state from `stampState`, and the archive's verification commands with the real repository, commit and archive folder path. A failed stamp read SHALL show a gap with a reason. The page SHALL show no Algorand icon and keep no place for one until a reader of Algorand stamps is built.

#### Scenario: Waiting for the nightly stamp
- **GIVEN** a document published today whose files are in no manifest
- **WHEN** a visitor opens its Document page on staging
- **THEN** Proof links the commit in `stillaloneorg/archive-staging`, says the document is not stamped yet with the 02:30 UTC time, shows the text check commands and not the stamp commands, and shows no Algorand icon

### Requirement: Review can be opened on one document
"Open this document in Review" SHALL open Review offering only lines of that document, SHALL keep that document through sign-in, and SHALL never offer a line on a page read by the person's own agents. Sign-in SHALL keep only `/review/line?document=<id>` with a valid document id other than `d000` and nothing else; any other Review return SHALL become `/review`.

#### Scenario: Through sign-in
- **GIVEN** a signed-out visitor on a Document page with two lines waiting
- **WHEN** they follow "Open this document in Review" and sign in
- **THEN** Review offers a line of that document

#### Scenario: Last line settled during sign-in
- **GIVEN** the same visitor, and the document's last waiting line settled by someone else while they sign in
- **WHEN** they arrive in Review
- **THEN** Review says "No lines are waiting in this document." and offers no line of another document

### Requirement: The pages stay within the performance budget
Archive and Document pages SHALL be readable and navigable without scripts, SHALL make no request to another origin on first render, SHALL load only their own deferred script with a size stated in the build's pull request, and SHALL meet the site's mobile budget on staging or report the measured regression.

#### Scenario: No scripts
- **WHEN** a visitor with JavaScript disabled opens Browse, runs a search, opens a collection, a file, a Document, changes the scan page and follows a line link
- **THEN** every step works through links and forms
