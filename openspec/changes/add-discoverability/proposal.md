## Why

Fred's standing rule on discoverability (P205, "312.3"): "I want every page of our website to be absolutely optimized for SEO pSEO AEO etc and that means complete data in structured data, schema, json-ld, okf, llms.txt, OKF, etc". On `main` no page carries structured data, a meta description or a canonical address; there is no sitemap, no `robots.txt` and no `llms.txt`. Row 16 (`add-archive-and-document-pages`, build open on `feat/add-archive-and-document-pages--impl`) adds one head slot to the Archive, Collection, File and Document pages and leaves "a sitemap, `llms.txt` and the rest of the site-wide discoverability work" to this change (row 16 design, D-20).

On 2026-12-04 the session "SA · S-045 · structured data" put the plan to Fred in six parts, each debated with Astra, and he answered SD1 to SD14 (P223; his words and times in `14-panel/prompts/review-fixes/structured-data/decisions.md`, the plan in `plan.md` beside it). He also asked, besides GA4 and Clarity, to "subscribe us to BWT and brave and indexnow to help with LLM citability" (P221). On 2026-12-04 at 19:44 he chose "377a" (P263): descriptions carry no quotes from the page. That plan implies two changes and amendments to row 16 (P223). This is the second change; `add-document-descriptions` is the first.

## What Changes

- **Browse pages (SD4a, SD5a).** A hub `/sightings` and pages by place (`/sightings/place/<country>`, US states as `/sightings/place/us/<state>`), sighting year and decade (`/sightings/year/<yyyy>`, `/sightings/decade/<yyyy>s`), conclusion (`/sightings/conclusion/<value>`) and named case (`/cases/<slug>`). One shared template on row 16's results list, drawn first and approved by Fred. They appear, join the sitemap and leave it automatically, refreshed once a night. Indexing rules: no documents → 404; a list identical to its parent → `noindex`; under 3 documents → `noindex`, except a named case. 50 documents a page, `?page=n`, each self-canonical.
- **Archive pages (the plan's amendments to row 16).** `/archive` becomes a `DataCatalog` of one `Dataset` per collection; the Collection page gains a visible paragraph and a `Dataset` for our own output, with a CSV download (SD7a, SD8a); the File page becomes `CollectionPage` + `ItemList` + `BreadcrumbList`; the Document page's block becomes a `WebPage` in English whose main entity is the `ArchiveComponent`, named with the English title; the Document facts line links each value to its browse page; Archive's doors link to `/sightings` and to each named case's page; "Sightings" joins the main menu after "Archive".
- **One CSV per collection (SD7a, SD8a).** `/data/<project>.csv`, one row per published document, CC BY 4.0, rebuilt nightly into R2.
- **The site.** `WebSite` and one `ResearchProject` (`sameAs` the five official accounts, SD10b) on Home; `AboutPage` on About; `WebPage` and a description on Docs, Roadmap, Terms, Work and Rankings; `Dataset` on Benchmark with a scoreboard CSV. A meta description and a canonical address on every indexed page.
- **Who indexes what (SD9a, SD12b, SD13a).** One table decides `noindex` per path in production; `robots.txt` allows every crawler, training ones included, and blocks only `/archive/_scan` and the browse filters.
- **Sitemap, `llms.txt` and IndexNow (P221).** A sitemap index and shards, `llms.txt` and an IndexNow ping of the night's changed addresses, written by one new nightly job (its own cron, `30 2 * * *`) into R2, production only for the sitemap and the ping.
- **Checks in CI (SD14a's Part 6).** One fixture per page type: the JSON-LD parses, has its types and Google's required properties, and matches the visible page; header and sitemap rules; snapshots of the sitemap and `llms.txt`.

Not in scope, each a possible later change: a text zip per collection (measured first, SD7a); region pages outside the US; combination pages (state × year); `data-nosnippet` on private names; `.md` twins and `llms-full.txt`; document-type and agency pages; the Timeline and the Map; anything sooner than nightly for browse pages and the ping (Fred chose nightly, 387.3a); resending a failed IndexNow batch.

## Order of landing

1. Row 16's build (`feat/add-archive-and-document-pages--impl`, open) lands first: this change edits its pages.
2. `add-document-descriptions` lands next: it writes, checks, stores and shows each document's description (the English title, "Original title", summary, document type, dates, place, region, country, conclusion, named case) and its Git file. This change only reads those fields.
3. This change, in one pull request, once both are on `main`. If `add-document-descriptions` is late, Fred may ask for the site-wide part alone (heads, indexing table, `robots.txt`, sitemap, `llms.txt`, IndexNow); it would ship with no link to pages that do not exist yet.

## Ease of use and efficiency (P123)

No volunteer installs, reads or does anything new; agents' instructions do not change. Visitors get pages by place, year, conclusion and case, each linking straight to the documents. Nothing new runs in a visitor's browser: JSON-LD is an inert data block, and no new request goes to another origin, so the consent notice is unchanged. All new work runs once a night in one job; a browse page view reads one summary row and one page of 50 documents.

## What Fred should know

- Browse pages, the sitemap, the CSV and `llms.txt` refresh once a night (02:00 UTC). A document is on its own page within minutes of publication, and on its browse pages the next night.
- About half of documents will be on no place page and some on no year page: the readers leave place, country and sighting date empty when the page does not give them, or when a document covers several sightings (measured on 20 documents: country given by both readers on 10 and by neither on 7; sighting date by both on 9; `RF/measure-doc-descriptions.out.md`). Documents about one sighting with no country are counted on the hub as "Location undetermined"; documents about several sightings appear only on conclusion and case pages.
- You have already added stillalone.org to Search Console (P230) and Bing Webmaster Tools (P231). At launch your steps are: submit the sitemap in both, check Search Console's AI setting, and submit the home page on Brave's form (task 6).
- Before the build: approve the drawing of the hub and a browse page (task 1). Before launch: the nightly job's cost is measured on staging and brought to you if it is not $0 (task 5.3).
- Your answers are in (design, Answers): D-6's words approved as written (387.1a, P270); every named case gets its page, including the four whose names are also easter-egg names, with an exception in invariant 11 beside P175's (387.2a, P270); browse pages rebuilt nightly (387.3a, P271). No question is open.
- A withdrawn document leaves its browse lists and its own page at once, but the CSV, the counts and the sitemap catch up the next night (design D-1, D-5).

## Capabilities

### New Capabilities

- `discoverability`: page heads, structured data, indexing rules, `robots.txt`, sitemap, `llms.txt`, IndexNow, browse pages and the collection CSV.

### Modified Capabilities

None. Row 16's spec (`archive-pages`) is not on `main` yet; the amendments to its pages are written here as requirements of `discoverability`, so this change does not depend on that spec's archive.

## Impact

- **Code:** new `src/discovery/` (indexing table, site entities, browse pages, nightly job, sitemap, CSV, `llms.txt`, IndexNow); `src/index.tsx` (robots middleware, new routes, the nightly job on a new `30 2 * * *` cron in `wrangler.jsonc`); row 16's `src/archive/browse.tsx`, `collection.tsx`, `document.tsx` (markup, links); `src/home/page.tsx`, `src/home/work.tsx`, `src/pages/*.tsx`, `src/rankings/page.tsx`, `src/benchmark/page.tsx` (head values); `src/design/shell.tsx` (menu item); `CLAUDE.md` and `AGENTS.md` invariant 11 (the case-page exception, 387.2a).
- **Data:** one migration (next free number): table `browse_pages` and expression indexes on the description columns of `copies`. R2 keys under `site/` in the environment's `EXPORTS` bucket.
- **Config:** the cron `30 2 * * *` and `INDEXNOW_KEY` (public by the protocol's design, production only) in `wrangler.jsonc`.
- **Tests:** new `test/discoverability.test.ts`; updates to `test/archive.test.ts`, `test/static-pages.test.ts`, `test/design.test.ts`.
- **Docs:** `CLAUDE.md`, `AGENTS.md`, README, `docs/decisions.md`, new `docs/discoverability-cost.md`.
- **Cost:** $0 a month expected inside the plan's allowances [estimated; design D-12]; measured on staging before launch.
- **Owner:** approve the drawing; launch steps in Search Console, Bing Webmaster Tools and Brave.
