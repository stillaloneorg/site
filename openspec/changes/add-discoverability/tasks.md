## 1. Before the build

- [ ] 1.1 Draw the hub `/sightings` and one browse page (`/sightings/place/us/nm`, page 1 and page 2) on row 16's results list, phone and wide, in `docs/mockups/sightings.html`, with D-6's words. OWNER STEP: Fred approves the drawing before task 3.
- [ ] 1.2 Confirm row 16's build is on `main` (layer 1) and `add-document-descriptions`' columns are on `main` (layer 2); take their column names.

## 2. Layer 1: the site (needs row 16 only)

- [ ] 2.1 `src/discovery/indexing.ts` with D-2's table; production middleware in `src/index.tsx` sets `X-Robots-Tag: noindex` on matches; staging unchanged.
- [ ] 2.2 `/robots.txt` (D-3), `Sitemap:` line in production only.
- [ ] 2.3 `src/discovery/site.ts`: the `ResearchProject`, `WebSite` and the `sameAs` list; head values (D-4, D-6) on Home, About, Docs, Roadmap, Terms, Work, Rankings, Benchmark; `/benchmark/scoreboard.csv` from `data.json`.
- [ ] 2.4 Archive and Collection markup (D-4): `/archive` as `DataCatalog`; Collection with `about` the holder's collection and `mainEntity` our `Dataset`, with D-6's paragraph and the CSV link shown only once the CSV exists; File as `CollectionPage` + `ItemList` + `BreadcrumbList`.
- [ ] 2.5 The `discovery` job in the `0 2 * * *` cron after the export (D-1): sitemap index and shards (D-7), `llms.txt` (D-8), IndexNow with the key route (D-10); routes `/sitemap.xml`, `/sitemap-*.xml`, `/llms.txt`, `/{key}.txt` served from `EXPORTS` `site/` keys only.

## 3. Layer 2: browse pages and descriptions (needs `add-document-descriptions`)

- [ ] 3.1 Migration (next free number): `browse_pages` and the expression indexes on `copies` (D-5).
- [ ] 3.2 The job's `browse_pages` step and eligibility rules (D-5); the sitemap reads it.
- [ ] 3.3 `/sightings`, place, state, year, decade, conclusion and case pages as drawn (task 1.1), paging, filters, breadcrumbs, `noindex` when not eligible, 404 when absent.
- [ ] 3.4 Document markup (D-4) and the facts line's links; Archive's door "Sightings by place and year" and the named-case links; "Sightings" in the main menu if Question 2 is (a).
- [ ] 3.5 CSV per collection (D-9) in the job; `/data/<project>.csv`.

## 4. Checks

- [ ] 4.1 `test/discoverability.test.ts` with D-11's checks; update `test/archive.test.ts`, `test/static-pages.test.ts`, `test/design.test.ts` (easter-egg names: none added).
- [ ] 4.2 `npm run typecheck`, `npm test`, `openspec validate add-discoverability --strict`.
- [ ] 4.3 Lighthouse mobile on staging: `/sightings`, a 50-document browse page, a Document page, a Collection page within the budget; the pull request records the JSON-LD bytes of a Document and a full browse page.

## 5. Staging and cost

- [ ] 5.1 Deploy to staging; run the `discovery` job once by hand (the scheduled-handler test route or `wrangler` trigger); check R8 and the R2 keys.
- [ ] 5.2 Check `robots.txt`, `llms.txt`, a browse page, a CSV and the headers on staging (staging serves no sitemap; the sitemap snapshot test covers it).
- [ ] 5.3 Measure the nightly run on staging (D1 rows read and written, R2 operations, CPU ms), scale to 200,000 documents in `docs/discoverability-cost.md`; if any figure leaves the free allowance, bring the dollars a month to Fred before launch (P155).

## 6. At launch (OWNER STEPS, production)

- [ ] 6.1 Rich Results Test and Schema Markup Validator on one page of each type; results attached to the pull request (the logo check of D-4 included).
- [ ] 6.2 OWNER STEP: Search Console: submit `https://stillalone.org/sitemap.xml`; confirm Settings → "Search generative AI" is Include.
- [ ] 6.3 OWNER STEP: Bing Webmaster Tools: submit the sitemap and confirm it is received.
- [ ] 6.4 OWNER STEP: Brave: submit the home page at search.brave.com/submit-url.

## 7. Words

- [ ] 7.1 `CLAUDE.md` and `AGENTS.md` (where-things-live rows, State), README, a row in `docs/decisions.md`, `docs/discoverability-cost.md`.
