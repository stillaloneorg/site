## MODIFIED Requirements

### Requirement: Archive browse shows the catalogue and the open collections
`GET /archive` SHALL render option A ("Atlas band") of `docs/mockups/nav-archive.html`, in the shell with "Archive" current, from:
- the committed catalogue import;
- the registry's open and paused collections;
- the published totals and the collection figures;
- the nightly `browse_pages` rows;
- the current public copies.

The page SHALL show, in this order:
- the title "Archive" and its lead;
- the search field;
- the filters (`#filters`);
- the atlas band, "Where the files are held", with the country list;
- the results;
- "Where and when the sightings happened";
- "Who holds the files";
- the band "How to cite a passage", "How this text was made" and "Something wrong or private?".

Catalogue page figures SHALL be shown per tier and never added across tiers. A registry project of kind `collection` in state `open` or `paused` SHALL appear once as "Being read", with its gauge "N of M pages published" from `pages_finished` and `pages_known`. Any other catalogue primary SHALL appear as catalogued, not open, with the stamp "Catalogued", its stated size and its opener (`home-and-work`'s "Coming soon is a first-class state"). Each shared figure SHALL come from its one source, and a failed or stale read SHALL be shown as a gap or a stale notice, never as zero. The search and filters SHALL work as a form and links without scripts.

#### Scenario: Launch day
- **GIVEN** an imported catalogue, one open collection with no page read and `documents_finished` published as 0
- **WHEN** a visitor opens `/archive`
- **THEN** the catalogue's countries and the open collection appear, the open collection reads "Being read" with "0 of N pages published", the catalogued grid shows "Catalogued" with a stated size and an opener, and no document text is shown
- **AND** the sighting place, sighting year and named case filters show the stamp "In preparation" with "0 of N pages published", never a list of zeros

#### Scenario: A failed totals read
- **GIVEN** the totals row cannot be read
- **WHEN** a visitor opens `/archive`
- **THEN** the finished count shows "— Finished count unavailable." and the catalogue and collections still render

## ADDED Requirements

### Requirement: One map of where files are held
The atlas band SHALL be the only map on `/archive`. It shows one circle per country, its area set by the number of catalogued collections, filled for a country with a collection being read, and linking `/archive?country=<code>`. The parameter `country` SHALL keep meaning where the files are held. Sighting places SHALL appear only as lists with counts, under the filters and in "Where and when the sightings happened", and never on the map.

#### Scenario: Held and happened stay apart
- **GIVEN** published documents held by a US archive about sightings in Brazil
- **WHEN** `/archive` is rendered
- **THEN** the map fills the United States, not Brazil, and Brazil appears with its count under "Sighting places"

### Requirement: Filters on one result list
The filters SHALL be sighting place (`place`, a country code or a US state code), sighting year (`year`, four digits), named case (`case`, a case page slug), collection (`collection`) and, under "More filters", conclusion (`conclusion`) and language (`language`). They combine with each other and with `q` in the address.

Their values and counts SHALL come from `browse_pages`, read once per request, and from the open and paused collections. Without `q`, the result list SHALL show current public copies matching every filter, newest published first, 50 a page (`page`), with the count in the heading. With `q`, the filters SHALL narrow the word search. Each document card SHALL show:
- its English title and original title;
- its written and sighting dates;
- language and pages;
- collection and holder;
- its state.

The list SHALL read no held page. An unknown or malformed filter value SHALL be ignored, never widened into a different value. A request with filters SHALL make at most one list read, one count read and one `browse_pages` read beyond the page's unfiltered reads.

#### Scenario: Two filters and a search in one address
- **GIVEN** published documents about New Mexico in 1947, about New Mexico in 1952 and about Texas in 1947, one of the first mentioning "Roswell"
- **WHEN** `/archive?place=us-nm&year=1947` and then `/archive?place=us-nm&year=1947&q=Roswell` are requested
- **THEN** the first lists only the New Mexico 1947 documents, newest first, with their count in the heading, and the second lists only the matching passages of those documents

#### Scenario: A case filter uses the case page's value
- **GIVEN** a case page `/cases/<slug>` whose named case is "Operação Prato (1977)"
- **WHEN** `/archive?case=<slug>` is requested
- **THEN** the list shows the documents whose named case is "Operação Prato (1977)"
- **AND** `/archive?case=nonexistent` shows the unfiltered list with no error

### Requirement: Where and when the sightings happened
Under "Where and when the sightings happened", Archive SHALL show sighting places, sighting years and named cases as lists with document counts from `browse_pages`. Each entry links its filter on `/archive`. When the list is filtered by exactly one place, year or named case that has a browse page or case page, its heading links that page. "Location undetermined" is shown with its count and no link. Before any document is published, each of the three SHALL be a coming-soon card with the stamp "In preparation", its opener, "0 of N pages published" and an example labelled "Example".

#### Scenario: Nothing published yet
- **WHEN** `/archive` is rendered with no published document
- **THEN** the section shows three cards stamped "In preparation", each with its opener and "Example", and no count of 0
