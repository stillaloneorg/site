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
- "Who holds the files", then the catalogue's release date, its page totals by tier and the link to its CSV;
- the band "How to cite a passage", "How this text was made" and "Something wrong or private?".

Catalogue page figures SHALL be shown per tier; only Home adds them, as one catalogue figure (decision 441). A registry project of kind `collection` in state `open` or `paused` SHALL appear once under "Open now", an open one stamped "Open" and a paused one with its "Paused" chip only (every count of open collections leaves the paused out), with its gauge "N of M pages published" from `pages_finished` and `pages_known`. The catalogued grid, "Catalogued, not yet open", SHALL show as drawn only the five largest other catalogue primaries by page figure (`rankedCatalogue`, leaving out the open and paused collections), each with the stamp "Catalogued", its figure as written followed by its tier ("measured", "stated by the holder" or "claimed") or no size line when the catalogue has none, and its opener (`home-and-work`'s "Coming soon is a first-class state"). The grid SHALL end with "N more catalogued collections are listed by country in the atlas above.", N being the catalogue primaries neither shown nor open or paused, and no other catalogued card SHALL be rendered on `/archive`; the rest are listed only under `/archive?country=<code>`. Each shared figure SHALL come from its one source, and a failed or stale read SHALL be shown as a gap or a stale notice, never as zero. The search and filters SHALL work as a form and links without scripts.

#### Scenario: Launch day
- **GIVEN** an imported catalogue, one open collection with no page read and `documents_finished` published as 0
- **WHEN** a visitor opens `/archive`
- **THEN** the catalogue's countries and the open collection appear, the open collection reads "Open" with "0 of N pages published", the catalogued grid holds exactly five cards, each "Catalogued" with its size labelled by its tier and an opener, followed by "N more catalogued collections are listed by country in the atlas above." with N the catalogue primaries neither shown nor open or paused, and no document text is shown
- **AND** the sighting place, sighting year and named case filters show the stamp "In preparation" with "0 of N pages published", never a list of zeros

#### Scenario: A failed totals read
- **GIVEN** the totals row cannot be read
- **WHEN** a visitor opens `/archive`
- **THEN** the finished count shows "— Finished count unavailable." and the catalogue and collections still render

## ADDED Requirements

### Requirement: One map of where files are held
The atlas band SHALL be the only map on `/archive`. It shows one circle per country, its area set by the number of catalogued collections, filled for a country with an open collection, and linking `/archive?country=<code>`. The parameter `country` SHALL keep meaning where the files are held. Sighting places SHALL appear only as lists with counts, under the filters and in "Where and when the sightings happened", and never on the map.

#### Scenario: Held and happened stay apart
- **GIVEN** published documents held by a US archive about sightings in Brazil
- **WHEN** `/archive` is rendered
- **THEN** the map fills the United States, not Brazil, and Brazil appears with its count under "Sighting places"

### Requirement: Filters on one result list
The filters SHALL be sighting place (`place`, a country code or a US state code), sighting year (`year`, four digits), named case (`case`, a case page slug), collection (`collection`) and, under "More filters", conclusion (`conclusion`) and language (`language`). They combine with each other and with `q` in the address. Every filter link SHALL carry `rel="nofollow"`.

Place, year, case and conclusion SHALL use one membership rule, shared with the nightly job that builds `browse_pages`: place matches only a copy about one sighting with a valid country code and, for a US state, a `US-XX` region; year matches any dated copy about one sighting, whatever its country, and is the year of the sighting's date, not of the document's; case and conclusion match any copy. The count shown beside a filter value SHALL therefore equal the number of documents its list holds at the same snapshot.

Their values and counts SHALL come from `browse_pages`, read once per request, and from the open and paused collections. Without `q`, the result list SHALL show current public copies matching every filter, newest published first, 50 a page (`page`), with the count in the heading. With `q`, the filters SHALL narrow the word search, inside its existing window of the newest 20,000 matching passages and on the copies it already reads; `q` SHALL also match the committed catalogue's English and original titles, holders and country names, with no database read, and list the matching collections under "Collections". Before any document is published, the search SHALL say "Search covers collection names, holders and countries until then." Each document card SHALL show:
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

#### Scenario: Filters and counts follow one membership rule
- **GIVEN** published documents: one about a single sighting in New Mexico in 1947 written in 1950; one about several sightings with country `US`, region `US-NM` and date 1947; one about a single sighting with country `XX` and date 1947; one with region `NM` and date 1952; one undated, about a single sighting, with country `US` and region `US-NM`; and one held, about New Mexico in 1947
- **WHEN** the nightly job builds `browse_pages` and `/archive?place=us-nm`, `/archive?year=1947` and `/archive?year=1947&q=<a word of the first>` are requested
- **THEN** `place=us-nm` lists the first and the undated document, with the count 2 beside `us-nm`
- **AND** `year=1947` lists the first and the `XX` document, with the count 2 beside 1947, and the search lists only the first
- **AND** `/archive?q=<that word>&from=1947&to=1947` does not list it, since its written date is 1950

#### Scenario: A case filter uses the case page's value
- **GIVEN** a case page `/cases/<slug>` whose named case is "Operação Prato (1977)"
- **WHEN** `/archive?case=<slug>` is requested
- **THEN** the list shows the documents whose named case is "Operação Prato (1977)"
- **AND** `/archive?case=nonexistent` shows the unfiltered list with no error

#### Scenario: Search finds catalogued collections before publication
- **GIVEN** no published document and the committed catalogue
- **WHEN** `/archive?q=Defensa` is requested
- **THEN** the results list the catalogue entries whose title or holder contains "Defensa" under "Collections", with "Search covers collection names, holders and countries until then.", and no database statement ran for that match

### Requirement: Where and when the sightings happened
Under "Where and when the sightings happened", Archive SHALL show sighting places, sighting years and named cases as lists with document counts from `browse_pages`. Each entry links its filter on `/archive`. When the list is filtered by exactly one place, year or named case that has a browse page or case page, its heading links that page. "Location undetermined" is shown with its count and no link. Before any document is published, each of the three SHALL be a coming-soon card with the stamp "In preparation", its opener, "0 of N pages published" and an example labelled "Example".

#### Scenario: Nothing published yet
- **WHEN** `/archive` is rendered with no published document
- **THEN** the section shows three cards stamped "In preparation", each with its opener and "Example", and no count of 0

#### Scenario: Shapes people reported
- **WHEN** `/archive` is rendered
- **THEN** the section ends with the drawn card "Shapes people reported", nine named shapes and "Drawn for this site like a wartime spotting card. A drawing, not a count."
- **AND** its drawings are hidden from assistive technology, load from this origin and show no number of reports
