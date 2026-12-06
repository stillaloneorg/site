## 1. Before the build

- [ ] 1.1 Draw the hub `/sightings` and one browse page (`/sightings/place/us/nm`, page 1 and page 2) on row 16's results list, phone and wide, in `docs/mockups/sightings.html`, with D-6's words. OWNER STEP: Fred approves the drawing before task 3. Drawn; the built pages beside it await the owner's look.
- [x] 1.2 Confirm row 16's build and `add-document-descriptions` are on `main`, and that the latter meets the contract in design Context (own columns, the sighting's country apart from `copies.country`, checked values only, the shown summary readable); take its column names. If it does not, stop and tell the integrator. Not met: `add-document-descriptions` is not built. The build reads its PR 132 column names through `src/discovery/fields.ts`, with a test stand-in, and must not reach staging before that migration (decision 331). Met at the merge of `main` on 2026-12-06: migration `0022` (PR 157) renames `title_en` to `printed_title` and adds the other columns under the names `src/discovery/fields.ts` already used; the stand-in is removed.

## 2. The site

- [x] 2.1 `src/discovery/indexing.ts` with D-2's table and the query rule; production middleware in `src/index.tsx`; staging unchanged.
- [x] 2.2 `/robots.txt` (D-3), `Sitemap:` line in production only.
- [x] 2.3 `src/discovery/site.ts`: the `ResearchProject`, `WebSite` and the `sameAs` list; `/logo.svg`; head values (D-4, D-6) on Home, About, Docs, Roadmap, Terms, Work, Rankings, Benchmark; `/benchmark/scoreboard.csv` from `data.json`.
- [x] 2.4 Archive, Collection, File and Document markup (D-4); the Collection paragraph; the CSV link and `DataDownload` only while the CSV exists.

## 3. Browse pages and the nightly job

- [x] 3.1 Migration (next free number): `browse_pages` and the expression indexes on `copies` (D-5); cron `30 2 * * *` and `INDEXNOW_KEY` in `wrangler.jsonc`. Built: `browse_pages`, the cron and `INDEXNOW_KEY`; the expression indexes wait for task 5.3's plans (decision 330).
- [x] 3.2 The `discovery` job (D-1) in its order: `browse_pages` (D-5), CSVs (D-9), sitemap shards then index (D-7), `llms.txt` (D-8), IndexNow (D-10); routes `/sitemap.xml`, `/sitemap-*.xml`, `/llms.txt`, `/data/<project>.csv`, `/{key}.txt` served from `EXPORTS` `site/` keys only, 404 when over 48 hours old.
- [x] 3.3 `/sightings`, place, state, year, decade, conclusion and case pages as drawn (task 1.1): paging, filters on `/sightings` pages only, with `rel="nofollow"`, breadcrumbs, `noindex` when not eligible, 404 when absent or out of range.
- [x] 3.4 The Document facts line's links; Archive's door "Sightings by place and year" and the named-case links; "Sightings" in the main menu after "Archive".

## 4. Checks

- [x] 4.1 `test/discoverability.test.ts` with D-11's checks; update `test/archive.test.ts`, `test/static-pages.test.ts`, `test/design.test.ts` (menu; easter-egg names: none added; the case-page exception of 387.2a: the rendered-page scan skips data-sourced case names and `/cases/` addresses on case pages and in links to them, as `workRegistryData` does for `/work`, with a fixture case named "Washington (1952)" showing the page renders and the rest of the page is still scanned).
- [ ] 4.2 `npm run typecheck`, `npm test`, `openspec validate add-discoverability --strict`.
- [ ] 4.3 Lighthouse mobile on staging: `/sightings`, a 50-document browse page, a Document page and a Collection page within the budget; the pull request records the JSON-LD bytes of a Document and a full browse page.
- [ ] 4.4 Rich Results Test (code input) and Schema Markup Validator on the rendered fixtures, one page of each type, and the logo's size (≥112 px); results in the pull request before review.

## 5. Staging and cost

- [ ] 5.1 Deploy to staging; trigger the `discovery` job once; check R8 and the R2 keys.
- [ ] 5.2 Check `robots.txt`, `llms.txt`, a browse page, a CSV and the headers on staging (staging serves no sitemap; the snapshot test covers it).
- [ ] 5.3 Measure the run on staging (rows read and written, query count and duration, R2 operations, CPU ms, wall time, peak memory) and the deepest browse page's query plan and `rows_read`; keep only the indexes the plans use; scale to 200,000 documents in `docs/discoverability-cost.md`; if any figure leaves the allowance, bring the dollars a month to Fred before launch (P155). The browse step's ordered keyset read is the nightly's largest (decision 338): add the sibling-column index in the cards' order and measure it here.

## 6. At launch (production)

- [ ] 6.1 Rich Results Test and Schema Markup Validator on one live page of each type.
- [ ] 6.2 OWNER STEP, after the first successful production run of the `discovery` job (R8 shows it; `/sitemap.xml` answers 200): Search Console: submit `https://stillalone.org/sitemap.xml`; confirm Settings → "Search generative AI" is Include.
- [ ] 6.3 OWNER STEP, same timing: Bing Webmaster Tools (already set up under Fred's own Microsoft login, P231): submit the sitemap and confirm it is received.
- [ ] 6.4 OWNER STEP: Brave: submit the home page at search.brave.com/submit-url.

## 7. Words

- [x] 7.1 `CLAUDE.md` and `AGENTS.md` (where-things-live rows, State, invariant 11 ends with the sentence in design Answers 2, 387.2a), README, a row in `docs/decisions.md`, `docs/discoverability-cost.md`.
