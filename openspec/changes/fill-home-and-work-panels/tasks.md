Every commit carries `Signed-off-by:`. Heavy steps run one at a time under the machine's shared lock.

## 1. Shared pieces on the archive

- [x] 1.1 `src/archive/browse.tsx`: export the world map (plate, circles, titles, labels) as a function of the open ids and the selected country, the holders bar as a function, and the "largest" ranking as a function of the excluded entries (an entry or its parent mapped) and a count; `/archive` calls all three, and its rendered HTML of `/archive` and `/archive?by=collection` on fixed input is byte-identical before and after this step, except rows the parent rule removes (children of a mapped entry, such as `br-an`'s `C0047`), each listed in the pull request
- [x] 1.2 `src/archive/projects.json`: add the mapping of every collection in the staging registry, each checked against its registry file list and the catalogue entries; list them in the pull request

## 2. Home

- [x] 2.1 `src/home/page.tsx`: the heading "Where the files are."; one `apanel` "The archive atlas" with the key "open now" and "catalogued", the shared map fed by `readProjects`' ids, the strip with the published `collections_open` and "Browse the archive" to `/archive`; the sky panel removed
- [x] 2.2 "Who holds the files": the shared bar inside Home's `div.holders` with its `h3`
- [x] 2.3 `public/assets/home/v3/home.css`: `v2` plus the map and bar rules copied from `archive/v3/archive.css` and the one-column atlas grid, without `/archive`'s phone rule hiding `.ap-key`; Home links the new path; colours only from tokens

## 3. Work

- [x] 3.1 `src/home/work.tsx`: nine `crow` rows from the shared ranking, then `li.bmore` inside `#docsComing` with "Open the catalogue" to `/archive`; a search or an empty filter still hides the whole list
- [x] 3.2 `public/assets/home/v2/work.css`: `v1` plus the drawn `.crow .cc/.cn/.cf/.cs`, the phone country span and the `bmore` rules; Work links the new path

## 4. Collection pages

- [x] 4.1 `src/archive/collection.tsx`: the files line by the table in design D-5, including a page past the last

## 5. Tests and checks

- [x] 5.1 `test/home-and-work.test.ts`: the scenarios "Row 16 on main", "One collection open", "Failed read of the open collections", "No publication", "Holders as on the archive", "Launch with one open collection" (exact ranked ids and the remainder count), "A search hides the catalogued list" (direct GET, typing and clearing, and a language filter with no match) and "A collection in the registry is not listed as catalogued"; update the drawn-order check, the assertion that no `.bmore` exists and the stylesheet URLs
- [x] 5.2 `test/archive.test.ts`: the five files-line scenarios, with the existing zero-files and failed-read states unchanged
- [x] 5.3 `npm run typecheck`, `npm test`, `openspec validate fill-home-and-work-panels --strict`, `scripts/check-signoff.sh origin/main HEAD`
- [ ] 5.4 Measure and record in the pull request: Home's and Work's raw and gzip HTML, `home/v3/home.css` and `home/v2/work.css` bytes, the Worker bundle's growth, Home's and Work's render CPU (the build measured the added parts alone, see design "Build measurements"; whole-page CPU waits for staging's Workers metrics), and Lighthouse mobile on Home and Work (score, LCP, CLS); a miss goes to Fred with the figure
- [x] 5.5 Look at Home's atlas section and Work's catalogued list at 390 and 1440 px, light and dark
- [ ] 5.6 Fred merges the pull request; on staging, the atlas section and Work's list show the catalogue, the files line reads right on a small collection, and Lighthouse mobile on Home and Work meets the budget again
