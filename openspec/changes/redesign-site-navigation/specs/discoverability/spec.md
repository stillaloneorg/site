## MODIFIED Requirements

### Requirement: One indexing table decides noindex in production
The Worker SHALL decide from one ordered table of path patterns whether a production response carries `X-Robots-Tag: noindex`. A request to an indexed path with a query string other than a browse page's `page` SHALL also be `noindex`. Production pages marked `noindex` SHALL keep their links followable. Staging SHALL keep `X-Robots-Tag: noindex, nofollow` on every response. `robots.txt` SHALL NOT block a page that the table marks `noindex`. `/take-part` and `/progress` SHALL be indexed. The table SHALL hold no row for an address that only answers 301.

#### Scenario: A work page in production
- **WHEN** a crawler requests `/review` in production
- **THEN** the response carries `X-Robots-Tag: noindex` without `nofollow`

#### Scenario: A document page in production
- **WHEN** a crawler requests a published document page in production
- **THEN** the response carries no `X-Robots-Tag` header

#### Scenario: A search or filter address
- **WHEN** `/archive?place=us-nm&year=1947` or `/sightings/place/us?decade=1950s` is requested in production
- **THEN** the response carries `X-Robots-Tag: noindex`

#### Scenario: The new pages are indexed
- **WHEN** `/take-part` and `/progress` are requested in production without a query
- **THEN** neither response carries `X-Robots-Tag`

#### Scenario: Staging stays out of search
- **WHEN** any page is requested on staging
- **THEN** the response carries `X-Robots-Tag: noindex, nofollow`

#### Scenario: A dispute page is noindex and crawlable
- **WHEN** `/disputes/<ref>` is requested in production
- **THEN** the response carries `X-Robots-Tag: noindex`
- **AND** `robots.txt` does not disallow it

### Requirement: People can reach the browse pages
Archive SHALL hold the browsing the Sightings hub held: sighting place, sighting year and named case, each with its count from `browse_pages`, and documents about one sighting with no country counted as "Location undetermined" without a page (`archive-pages`' "Filters on one result list" and "Where and when the sightings happened"). `GET /sightings`, with any query, SHALL answer 301 to `/archive#filters` and read nothing. The browse and case pages SHALL stay at their addresses, indexed as before, and SHALL show a breadcrumb trail from "Archive" (`/archive`), in the page and in their `BreadcrumbList`. A `/sightings` browse page SHALL offer the other dimensions as query filters whose links carry `rel="nofollow"`, canonical to the unfiltered page. The main menu SHALL NOT carry "Sightings".

#### Scenario: The hub's old address
- **WHEN** `/sightings` and `/sightings?decade=1950s` are requested
- **THEN** both answer 301 with `Location` `/archive#filters`

#### Scenario: A browse page's breadcrumb starts at Archive
- **WHEN** `/sightings/place/us` is rendered
- **THEN** its breadcrumb's first entry is "Archive" linking `/archive`, in the page and in its JSON-LD, and no link names `/sightings` alone

#### Scenario: A filtered list
- **WHEN** `/sightings/place/us?decade=1950s` is rendered
- **THEN** its canonical address is `/sightings/place/us`

### Requirement: The sitemap lists only indexed pages, in production
In production `/sitemap.xml` SHALL be an index of shards of at most 50,000 addresses. It SHALL list:
- indexed static pages, including `/take-part` and `/progress`;
- archive pages with a published document;
- indexable browse and case pages;
- published, not-held documents.

It SHALL NOT list `/work`, `/rankings`, `/analytics`, `/practice` or `/sightings`. Documents SHALL carry `lastmod` from their current revision; static pages SHALL carry none. Staging SHALL NOT serve a sitemap.

#### Scenario: A noindex browse page
- **WHEN** the sitemap is built
- **THEN** no `noindex` page is listed

#### Scenario: Moved pages leave the sitemap
- **WHEN** the sitemap is built in production
- **THEN** it lists `/take-part` and `/progress`, and none of `/work`, `/rankings`, `/analytics`, `/practice` and `/sightings`

### Requirement: llms.txt
`/llms.txt` SHALL list, under an H1 "Still Alone" and a summary:
- the start pages;
- each collection with a published document;
- `/archive` as "UFO sighting records by place, year and named case", once the nightly job has written the browse summaries;
- the data downloads and licence;
- one real published document as the citation example when one exists.

Every listed address SHALL exist at the time the file is written and SHALL not answer 301. It SHALL list no work route and no transcript excerpt.

#### Scenario: A collection with nothing published
- **WHEN** an open collection has no published document
- **THEN** `llms.txt` does not list it

#### Scenario: Browsing points at Archive
- **WHEN** `llms.txt` is written after the browse summaries exist
- **THEN** its "Browse" section links `/archive` and does not contain `/sightings)`
