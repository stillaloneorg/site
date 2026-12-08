## Why

The integrator's staging audit (2026-12-08) found four panels on the public pages that print a fixed "Not available yet" whatever the data, so they would stay empty in production. They were placeholders for row 16 (the archive), which is now on `main`:

- Home, "The archive atlas" and "Who holds the files" (`src/home/page.tsx`, the atlas section): a fixed `<NA />` and a fixed `<Fill />`, although `/archive` already draws both from the committed catalogue (`src/archive/browse.tsx`, `Atlas` and `Holders`).
- Home, "The sky atlas": a fixed `<NA />`. No sky project exists, and nothing records where a search sits in the sky.
- Work, "Catalogued, not yet open" (`src/home/work.tsx`): one fixed "Not available yet" row, although `src/archive/catalogue.json` holds 676 entries.

A fifth wording fault came with it: a collection page says "The first eight of 1" or "The first eight of 7" when it lists fewer than eight files, and "The first eight" on every later page (`src/archive/collection.tsx`).

Fred asked for the proposal on 2026-12-08: "open the proposal".

## What Changes

- **Home, "The archive atlas".** Draws the world map `/archive` draws, from the same function and the same committed catalogue: one circle per country sized by its collections, filled where a collection is open, each circle a link to `/archive?country=<code>` with its title text. The panel follows the approved Home drawing: heading, the key "open now" and "catalogued", the map, and the strip with `/archive`'s words and "Browse the archive" to `/archive`; its open count is the published `collections_open`, the shelves' source. No hover card and no new script: each circle's title carries the card's words.
- **Home, "Who holds the files".** The catalogue records each collection's kind of holder (`kind`, one of nine labels, set on 657 of 676 entries). Home draws the bar `/archive` already draws from it, from the same function, under Home's own `h3`.
- **Home, "The sky atlas".** Removed until a sky project exists. The remaining panel takes the atlas grid's full width. The section heading "Where the work is, on Earth and off it." becomes "Where the files are." (exact text for Fred's approval).
- **Work, "Catalogued, not yet open".** Lists the nine largest catalogue entries not mapped to a registry collection, in the drawn `crow` rows (country, title, "<holder> · <size as written>", with " pages" after a bare figure, "catalogued"), then, inside the same list, the drawn line "+ N more collections in M countries" with "Open the catalogue" to `/archive`. The ranking is `/archive`'s own. A search or an empty filter still hides the whole list, as today, on the server and with the page script. `src/archive/projects.json` maps only `br-an` today; the build adds the mapping of every collection in the staging registry (so `us-bluebook`'s Blue Book entries are not listed as unopened, on Work or on `/archive`).
- **Collection pages.** The files line reads "One file." for one file, "All N files. Click a heading to sort." for two to eight, keeps the drawn "The first eight of N. Click a heading to sort." on the first of several pages, and reads "Files A to B of N. Click a heading to sort." on a later page, and "No files on this page." past the last page.

Left out: a new table, job or D1 read (the committed catalogue and the open-project reads both pages already make cover all of it); the atlas hover card (it needs `archive.js` or a port of it on Home); a classification of the 19 entries without a `kind` (they stay out of the bar, as on `/archive`); the other "Not available yet" sky slots on Home (sky ticket, "Sky candidates checked", the sky chart), which wait for a sky project like the panel.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `home-and-work`: "Pages built as the approved mockups" admits this change's departures; "Slots of other rows show Not available yet" drops the row 16 slots, which now carry data; two added requirements for the Home atlas and holders, and for Work's catalogued rows (base: `add-home-and-work`, merged on `main` and not yet archived; these deltas stand against it until the housekeeping archive).
- `archive-pages`: one added requirement for the collection page's files line (base: `add-archive-and-document-pages`, merged and not archived).

## Impact

- **Code:** `src/home/page.tsx`, `src/home/work.tsx`, `src/archive/browse.tsx` (the map, the holders bar and the "largest" ranking exported as functions `/archive`, Home and Work call; `/archive`'s markup changes only where a mapping, new or existing, takes an entry or its children out of "Catalogued, not open"), `src/archive/collection.tsx` (the files line), `src/archive/projects.json` (mappings of the registry's collections).
- **Assets:** `public/assets/home/v3/home.css` (new path: Home's stylesheet plus the map and bar rules copied from `archive/v3/archive.css`, and the single-panel grid) and `public/assets/home/v2/work.css` (new path: Work's stylesheet plus the drawn `crow` part and `bmore` rules). Home and Work point at the new paths. No script changes.
- **Tests:** `test/home-and-work.test.ts`, `test/archive.test.ts`.
- **Database, interfaces, jobs:** none.
