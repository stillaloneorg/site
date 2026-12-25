## ADDED Requirements

### Requirement: One indexing table decides noindex in production
The Worker SHALL decide from one ordered table of path patterns whether a production response carries `X-Robots-Tag: noindex`. A request to an indexed path with a query string other than a browse page's `page` SHALL also be `noindex`. Production pages marked `noindex` SHALL keep their links followable. Staging SHALL keep `X-Robots-Tag: noindex, nofollow` on every response. `robots.txt` SHALL NOT block a page that the table marks `noindex`.

#### Scenario: A work page in production
- **WHEN** a crawler requests `/review` in production
- **THEN** the response carries `X-Robots-Tag: noindex` without `nofollow`

#### Scenario: A document page in production
- **WHEN** a crawler requests a published document page in production
- **THEN** the response carries no `X-Robots-Tag` header

#### Scenario: A search or filter address
- **WHEN** `/work?q=Levelland` or `/sightings/place/us?decade=1950s` is requested in production
- **THEN** the response carries `X-Robots-Tag: noindex`

#### Scenario: Staging stays out of search
- **WHEN** any page is requested on staging
- **THEN** the response carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: A dispute page is noindex and crawlable
- **WHEN** `/disputes/<ref>` is requested in production
- **THEN** the response carries `X-Robots-Tag: noindex`
- **AND** `robots.txt` does not disallow it

### Requirement: robots.txt allows every crawler and blocks only scans and filters
`/robots.txt` SHALL allow every user agent, including AI training crawlers. It SHALL disallow only `/archive/_scan` and the browse filter parameters `decade`, `conclusion` and `place` on `/sightings` addresses. It SHALL never disallow `page`. Production SHALL add a `Sitemap:` line with its own origin; staging SHALL NOT.

#### Scenario: Paging stays crawlable
- **WHEN** `/robots.txt` is checked against `/sightings/place/us?page=2`
- **THEN** the address is allowed

#### Scenario: A filter is blocked
- **WHEN** `/robots.txt` is checked against `/sightings/place/us?decade=1950s`
- **THEN** the address is disallowed

### Requirement: Every indexed page has a description, a canonical address and matching structured data
Every page the indexing table marks for indexing SHALL carry a meta description, a canonical address and one JSON-LD block of the type the design assigns to it. Every name, description, breadcrumb and listed item in the JSON-LD SHALL also appear on the page. A browse page `?page=n` with n of 2 or more SHALL be canonical to itself; `?page=1` SHALL be canonical to the address without a query. The JSON-LD and page heads SHALL take description values only from the checked fields stored by `add-document-descriptions`, never from a transcription. The page `<title>` SHALL stay `{title} · Still Alone`. A page with a description and a canonical address SHALL also carry its link preview (Open Graph and X card tags) with the image at `/social.png`. In production a holder file or a document with no published text SHALL send `X-Robots-Tag: noindex` until it has some.

#### Scenario: The home page names the site and the project
- **WHEN** `/` is rendered
- **THEN** its JSON-LD has a `WebSite` with `name` "Still Alone" and `url`
- **AND** its `publisher` is a `ResearchProject` with `logo` and the five `sameAs` addresses of the official accounts

#### Scenario: A document page in English
- **WHEN** a published document not in English is rendered
- **THEN** its JSON-LD is a `WebPage` with `inLanguage` `en` and `name` equal to the H1
- **AND** its `mainEntity` is an `ArchiveComponent` with `inLanguage` the original's language
- **AND** its `description` equals the summary shown on the page

#### Scenario: A reported summary
- **WHEN** a document's summary has been reported and the page shows the facts sentence
- **THEN** the JSON-LD `description` is the same facts sentence

#### Scenario: A collection's dataset
- **WHEN** a Collection page with published documents is rendered
- **THEN** its JSON-LD has a `Dataset` whose `description` is the visible paragraph, between 50 and 5,000 characters
- **AND** that `Dataset` has `license` CC BY 4.0
- **AND** it has a `DataDownload` with the CSV's `contentUrl` only while the CSV exists

#### Scenario: A collection's holder
- **WHEN** a Collection page is rendered
- **THEN** its `about` gives the size the page shows as `materialExtent`, as written, with "pages" added when it has no unit of its own
- **AND** it has `holdingArchive`, and `sameAs` when the holder's page is known, only when the project maps to exactly one catalogue entry

#### Scenario: A file page lists its documents
- **WHEN** a File page is rendered
- **THEN** its JSON-LD is a `CollectionPage` whose `mainEntity` is an `ItemList` of the documents shown and whose `about` is the file's `ArchiveComponent`, with a `BreadcrumbList` of the trail shown

### Requirement: Browse pages by place, year, conclusion and named case
The site SHALL serve `/sightings` and browse pages by country, by US state, by sighting year and decade, by conclusion and by named case. Counts, headers and eligibility SHALL come from the last nightly snapshot; each document SHALL count once, by its current public revision. Cards SHALL apply the held and ready rule on every request. Place, year and decade pages SHALL include only documents about one sighting. A page with no document SHALL be a 404 and SHALL NOT be linked. A state whose document set equals its country's, or a year whose set equals its decade's, or any page with fewer than 3 documents, SHALL be `noindex` and absent from the sitemap; a named case page SHALL be indexed from 1 document. Every named case SHALL get its page, including a case whose name spells an easter-egg name (P270). Lists SHALL show 50 documents a page with `?page=n` links; a page number out of range SHALL be a 404. Counts SHALL say "documents". Headers SHALL be computed from codes and counts, never from a document's free-text place.

#### Scenario: An empty place
- **WHEN** no published document has a sighting in a country
- **THEN** that country's address returns 404
- **AND** no page links to it

#### Scenario: A state identical to its country
- **WHEN** every document on a country page is in one state
- **THEN** that state page is `noindex` and not in the sitemap

#### Scenario: A small named case
- **WHEN** a named case has one published document
- **THEN** its case page is indexed and in the sitemap

#### Scenario: A case name that is also an easter-egg name
- **WHEN** a collection's named-case list has "Washington (1952)" and a published document names it
- **THEN** `/cases/washington-1952` serves its case page titled "Washington (1952): UFO sighting records"

#### Scenario: A newly published document
- **WHEN** a document is published after the night's snapshot
- **THEN** it appears on its browse pages after the next nightly run, and on its own page at once

#### Scenario: A document held after publication
- **WHEN** a page of a published document is held
- **THEN** the document is absent from every browse list on the next request
- **AND** it leaves the counts, the sitemap and the CSV after the next nightly run

#### Scenario: A revision moves a document to another year
- **WHEN** a document's current revision changes its sighting year
- **THEN** after the next nightly run it is counted on the new year's page only

#### Scenario: A page past the last
- **WHEN** `?page=` names a page after the last one
- **THEN** the response is 404

### Requirement: People can reach the browse pages
The hub SHALL list every browse and case page that exists with its count, and SHALL count documents about one sighting with no country as "Location undetermined" without a page. The main menu SHALL show "Sightings" after "Archive". Archive's doors SHALL link to `/sightings` and the named-case door's entries to their case pages when those exist. Browse and case pages SHALL show a breadcrumb trail from "Sightings". A `/sightings` browse page SHALL offer the other dimensions as query filters whose links carry `rel="nofollow"`, canonical to the unfiltered page.

#### Scenario: A visitor on any page
- **WHEN** any shell page is rendered
- **THEN** the main menu links "Sightings" to `/sightings` right after "Archive"

#### Scenario: A filtered list
- **WHEN** `/sightings/place/us?decade=1950s` is rendered
- **THEN** its canonical address is `/sightings/place/us`

### Requirement: The Document page links its facts to browse pages
A Document page SHALL link its sighting date, place, conclusion and named case to the browse page for that value when that page exists, and SHALL show the value unlinked otherwise.

#### Scenario: A place with no page
- **WHEN** a document's state has no browse page
- **THEN** the place is shown as text without a link

### Requirement: One nightly job writes the sitemap, CSVs and llms.txt
One job on its own daily cron SHALL rebuild, in this order, the browse page summaries, one CSV per collection with a published document, the sitemap shards and then the sitemap index, and `llms.txt`, into the environment's `EXPORTS` bucket under `site/`, recording its run in `job_runs`. A later step SHALL list only objects that exist. If the browse page summaries cannot be replaced in one transaction, the sitemap, `llms.txt` and IndexNow steps SHALL be skipped that night. The Worker SHALL serve only these exact keys, and SHALL answer 404 for an object over 48 hours old. A failed step SHALL leave the previous object in place. Nothing in this job SHALL run on the publication path.

#### Scenario: A failed step
- **WHEN** writing a CSV fails
- **THEN** the previous CSV is still served while under 48 hours old
- **AND** the job's run records the failure

#### Scenario: A first CSV fails
- **WHEN** a collection's first CSV cannot be written
- **THEN** `llms.txt` and the Collection page do not offer it

### Requirement: The sitemap lists only indexed pages, in production
In production `/sitemap.xml` SHALL be an index of shards of at most 50,000 addresses. It SHALL list indexed static pages, archive pages with a published document, `/sightings`, indexable browse and case pages, and published, not-held documents. Documents SHALL carry `lastmod` from their current revision, collection pages from the latest change of their record or their newest published document, Archive from the newest of those, and Benchmark from its data's date; other static pages SHALL carry none. The index SHALL give each shard it wrote the newest `lastmod` inside it. Staging SHALL NOT serve a sitemap.

#### Scenario: A noindex browse page
- **WHEN** the sitemap is built
- **THEN** no `noindex` page is listed

### Requirement: The collection CSV
`/data/<project>.csv` SHALL hold one UTF-8 row per published document, by its current public revision with no held page, of the collection with the columns `id`, `title_en`, `summary`, `doc_type`, `doc_date`, `sightings`, `event_date`, `place`, `region`, `country`, `conclusion`, `named_case`, `page_url` and `git_path`, under CC BY 4.0. Its values SHALL come only from the checked description fields.

#### Scenario: A private name in a transcription
- **WHEN** a transcription contains a private witness's name, or a description value failed the private-name or quote check
- **THEN** that text appears in no CSV field, title, description, header, JSON-LD or `llms.txt`

### Requirement: The catalogue CSV
`/data/catalogue.csv` SHALL hold, in every environment, one UTF-8 row per collection of the committed catalogue, with the columns `id`, `title_en`, `title_original`, `holder`, `holder_kind`, `country`, `languages`, `years`, `size`, `size_source` and `holder_page`, under CC BY 4.0. `size` SHALL be the figure as written of the first tier that has one, and `size_source` that tier (`measured`, `stated` or `claimed`). The Worker SHALL build it from the committed catalogue, not from the nightly job. `/archive` SHALL link it and describe it as a `Dataset` in its JSON-LD, and `llms.txt` SHALL list it.

#### Scenario: Before anything is published
- **WHEN** `/data/catalogue.csv` is requested and no document is published
- **THEN** the response is 200 `text/csv` with a header and one row per catalogued collection

### Requirement: llms.txt
`/llms.txt` SHALL list, under an H1 "Still Alone" and a summary, how many documents are published, the start pages, each open or paused collection with its published documents or that none is published yet, `/archive` as the place to browse once a browse page exists, the data downloads and licence, and one real published document as the citation example when one exists. Every listed address SHALL exist at the time the file is written. It SHALL list no work route and no transcript excerpt.

#### Scenario: A collection with nothing published
- **WHEN** an open collection has no published document
- **THEN** `llms.txt` lists it as open for reading, with none published yet

### Requirement: IndexNow pings changed addresses once a night, in production
In production the nightly job SHALL post to IndexNow the addresses added to, changed in or removed from the sitemap since the previous night's shards, in batches of at most 10,000, all sent the same night, with the key served at `/{key}.txt`. A batch the first engine does not take SHALL be offered once, the same night, to a second engine of the protocol. A batch neither takes SHALL be recorded in the job's run and not resent. The first night, with no previous shards, SHALL post nothing. Shards SHALL follow document id order, and the comparison SHALL treat an address that only moved between shards as unchanged.

#### Scenario: A failed ping
- **WHEN** both engines answer a batch with an error
- **THEN** the job's run records it
- **AND** the next night posts only that night's differences

#### Scenario: The first engine refuses
- **WHEN** the first engine answers a batch with 429 and the second accepts it
- **THEN** the batch counts as sent and the job's run records no failure

#### Scenario: The first night
- **WHEN** the job runs with no previous sitemap shards
- **THEN** nothing is posted

#### Scenario: A large night
- **WHEN** 25,000 addresses changed since the previous night
- **THEN** three batches are posted, none over 10,000 addresses
