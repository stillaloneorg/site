## Context

What is built, measured on `origin/main` (3a633f1) and on row 16's build `feat/add-archive-and-document-pages--impl` (36c9e8d), 2026-12-04:

| Fact | Where |
| --- | --- |
| Every non-production response gets `X-Robots-Tag: noindex, nofollow`; production gets no header | `src/index.tsx:6-11` |
| `/assets/*` is `noindex, nofollow` everywhere | `public/_headers` |
| The signed-out `/review/line` and `/review/scan` are `noindex` everywhere | `src/desk/review.tsx` |
| 404 and 500 pages return real 404 and 500 codes | `src/pages/routes.tsx:25-45` |
| `<title>` is `{title} · Still Alone`; Home is "Still Alone" | `src/design/shell.tsx` |
| Row 16: `Shell` gains `description`, `canonical`, `structured` (one JSON-LD block, `<`, `>`, `&`, U+2028, U+2029 escaped by `jsonLd`) | row 16 `src/design/shell.tsx`, design D-20 |
| Row 16 fills it on `/archive` (`CollectionPage`), Collection and File (one handler, `Collection`) and Document (`ArchiveComponent`, name = document title or id, `description` = the title) | row 16 `src/archive/browse.tsx:444`, `collection.tsx:151`, `document.tsx:266` |
| Row 16: `copies` (one row per published document revision) has `title`, `title_en`, `date`, `issuer`, `tags`, empty until `add-document-descriptions` fills them; `copies.country` is the holder's country | row 16 `migrations/0014_archive_pages.sql`, design D-19 |
| Row 16: Archive's doors "By country", "By collection", "By year" (once dated), "By named case" (`?by=`), named cases from `src/archive/cases.json` (empty) | row 16 `src/archive/browse.tsx:429-477` |
| Crons: `* * * * *` (minute jobs) and `0 2 * * *` (the desk export into `EXPORTS`) | `wrangler.jsonc:12`, `src/index.tsx:63-108` |
| R2 buckets per environment: `SCANS`, `EXPORTS` | `wrangler.jsonc:34-58` |
| Official accounts in the footer: GitHub and X | `src/design/shell.tsx:20-21` |
| Not built on `main`: `/support`, `/removal-requests`, `/disputes/*`, `/contests/*`, `/@handle`, team pages, `/work/<project>` | `grep` of `src/` |

The description fields this change reads are written by `add-document-descriptions` (proposal running in parallel). Their names and values follow the measured reader instructions v3 (`RF/measure-doc-descriptions/instructions-v3.md`): `doc_type` (ten values), `doc_date`, `sightings` (`one`, `several`, `none`), `event_date`, `place` (as printed), `country` (ISO 3166-1 alpha-2, the sighting's), `region` (ISO 3166-2), `conclusion` (`unidentified`, `astronomical`, `aircraft`, `balloon`, `other_explained`, `insufficient_data`, `open`, `not_stated`), `named_case` (an entry of the collection's named-case list, "Levelland (1957)"), plus the English title, the printed title and the summary. If that change stores them under other column names, this one follows its names. The sighting's country is never `copies.country` (the holder's).

## Goals and non-goals

Goals: every public page has a title, a description, a canonical address and structured data that matches what the page shows; crawlers find every published document and every useful browse page; nothing private is indexed; nothing blocks publication; $0 added a month inside the plan's allowances.

Non-goals: see the proposal's "Not in scope". Also not here: writing or checking descriptions, the OKF description file and the archive's root `index.md` (`add-document-descriptions`); profiles, teams, contests, disputes, Support and Removal requests (each adds its line to the indexing table when it is built, D-2).

## Decisions

### D-1. One nightly job, one bucket, one snapshot time

A new job `discovery` runs in the existing `0 2 * * *` cron after the desk export, through `runJob` (so R8 `job_runs` records it). In one run, at one snapshot time `S` (the job's start), it:

1. rebuilds `browse_pages` (D-5) from the published, not-held copies with `finished_at <= S`;
2. writes the sitemap shards (D-7);
3. writes one CSV per collection with a published document (D-9);
4. writes `llms.txt` (D-8);
5. in production, pings IndexNow with the addresses that changed since the last run (D-10).

Everything goes to the environment's `EXPORTS` bucket under `site/`; the Worker serves exact keys only, never a listing, so the private `pool/` and desk exports beside them are never reachable. A step that fails records its note in R8 and leaves the previous night's object in place; the next steps still run. Why nightly and not on each publication: one place, no new work in the minute tick, and the sitemap is never rebuilt per request (plan, part 4). What it costs a visitor is Question 3.

### D-2. One indexing table

`src/discovery/indexing.ts` holds one ordered list of path patterns, each `index` or `noindex` (the plan's part 5, SD12b, SD13a). In production a middleware sets `X-Robots-Tag: noindex` (links still followed) on a `noindex` match; staging keeps today's `noindex, nofollow` on everything. `robots.txt` never blocks a `noindex` page, so crawlers can read the header.

| Index | Noindex |
| --- | --- |
| `/`, `/archive` (without query), `/archive/<project>`, files, documents, `/sightings` and eligible browse pages (D-5), `/cases/<slug>`, `/work`, `/rankings`, `/benchmark`, `/docs`, `/about`, `/roadmap`, `/terms` | `/practice`, `/review` and below, `/analytics`, `/status`, `/dashboard`, `/agent-setup`, `/account`, `/sign-in` and below, `/sign-up`, `/sign-out-everywhere`, `/l/`, `/pair` and below, `/auth/` and below, `/health`, `/archive?…` (search results; canonical stays `/archive`, row 16), browse pages that fail D-5, `/disputes/` and below |

Pages not yet built take their line when their change builds them: `/@handle` and team pages index (`ProfilePage`, SD12b); `/work/<project>`, `/contests/<project>` (`WebPage`), `/support`, `/removal-requests` index; `/disputes/<ref>` noindex (already in the table). `/status` is `noindex` as the plan's part 5 says, although it is a public page: it changes every minute and holds no document.

### D-3. `robots.txt`

Served at `/robots.txt` in both environments, built in code:

```
User-agent: *
Disallow: /archive/_scan
Disallow: /sightings*decade=
Disallow: /sightings*conclusion=
Disallow: /sightings*place=
Disallow: /cases*decade=
Disallow: /cases*conclusion=
Disallow: /cases*place=

Sitemap: https://stillalone.org/sitemap.xml
```

The `Sitemap:` line only in production, with the environment's own origin. All crawlers are allowed, training ones included (SD9a: GPTBot, ClaudeBot, Google-Extended, CCBot and the rest), with no per-crawler line. `page` is never blocked. Staging keeps its header and sign-in and gets no `Disallow: /` (it would hide the header; plan, part 4).

### D-4. Page heads and structured data

Every indexed page passes `description`, `canonical` (its own address; on a browse page with `?page=n`, n ≥ 2, the address with that `page` only) and `structured` to row 16's slot. Types (plan, parts 3 to 5):

| Page | JSON-LD |
| --- | --- |
| Home | `WebSite` (`name` "Still Alone", `alternateName` "stillalone.org", `url`), `publisher` = `ResearchProject` (`@id` `https://stillalone.org/#project`, `name`, `url`, `logo`, `description`, `sameAs`) |
| About | `AboutPage`, `about` = the `ResearchProject` by `@id` |
| Docs, Roadmap, Terms, Work, Rankings | `WebPage` with `name`, `description`, `inLanguage` `en` |
| Benchmark | `Dataset` (name, description, scans tested, scoring, sample sizes and model versions in `variableMeasured`/`measurementTechnique` from `src/benchmark/data.json`), `distribution` = `DataDownload` of `/benchmark/scoreboard.csv` (new, built from `data.json` on request); the SVG charts are not data |
| `/archive` | `DataCatalog` + `CollectionPage`, `dataset` = each collection with a published document, by `@id` (`/archive/<project>#dataset`) |
| Collection | `CollectionPage`, `about` = row 16's `Collection` (the holder's), `mainEntity` = our `Dataset` (D-9's paragraph as `description`, published documents only and their count, `isBasedOn` the holder's catalogue record (`landing` in `catalogue.json`), `license` CC BY 4.0, `distribution` the CSV and the Git archive, `temporalCoverage` labelled "of published documents") |
| File | `CollectionPage` + `ItemList` (its documents) + `BreadcrumbList`, `mainEntity` = the holder's file as `ArchiveComponent` with `holdingArchive` |
| Document | `WebPage` (`inLanguage` `en`, `name` = English title, `description` = the summary shown), `mainEntity` = `ArchiveComponent` (`name` English title; `alternateName` only when a printed title exists and passes 326.1a; `inLanguage` the original's; `dateCreated` `doc_date`; `spatialCoverage` and `temporalCoverage` only for one sighting; `holdingArchive`, `isPartOf`, `numberOfPages`, `license`, the commit as today), `BreadcrumbList` |
| `/sightings`, browse, case pages | `CollectionPage` + `ItemList` (the documents shown, `url` only) + `BreadcrumbList` |

Rules: no `headline` (an article property), no FAQ markup, `BreadcrumbList` only where the page shows a trail. Every value in the JSON-LD is also on the page (tests, D-11); the Document's `description` switches to the facts sentence whenever the page does (a reported summary, `add-document-descriptions`). `logo` is `public/assets/v1/icon.svg` [estimated: Google's logo rule asks for a format Google Images supports and ≥112 px; the launch check (task 6.1) confirms it; if refused, a 512 px PNG at a new versioned path]. `sameAs`, in one list in `src/discovery/site.ts` that takes more entries (SD10b): `https://github.com/stillaloneorg`, `https://x.com/stillaloneorg`, `https://www.youtube.com/@stillaloneorg`, `https://www.patreon.com/cw/stillaloneorg`, `https://buymeacoffee.com/stillaloneorg`.

`<title>` stays `{title} · Still Alone` (plan, part 1). Size: a Document block about 1.9 KB raw, 0.7 KB gzip; a 50-document browse block about 6.6 KB raw, 0.7 KB gzip [measured on sample objects with real-length values, 2026-12-04; row 16 estimated under 1 KB raw for its Document block]. The pull request records the bytes measured on the built pages.

### D-5. Browse pages

- **Addresses.** `/sightings`; `/sightings/place/<cc>` (ISO 3166-1 alpha-2, lowercase: `/sightings/place/us`); `/sightings/place/us/<st>` (US states only at launch, the ISO 3166-2 code without `US-`, lowercase: `/sightings/place/us/nm`); `/sightings/year/<yyyy>`; `/sightings/decade/<yyyy>s` (`/sightings/decade/1950s`); `/sightings/conclusion/<value>` (the value with `_` as `-`: `other-explained`; none for `not_stated`); `/cases/<slug>` (the named-case list entry's name and year, lowercase, words joined by `-`: `levelland-1957`). Codes rather than names so one place has one address. No `/sightings/place/at-sea` or `in-the-air` (the reader instructions leave country empty there).
- **Who is on a page.** Published, not-held documents (row 16's rule) with `sightings = one` for place, year and decade pages (the fields exist only then); conclusion and case pages take any document with that value. `finished_at <= S`, the last snapshot, so the list, the count and the sitemap agree.
- **Eligibility, decided nightly in `browse_pages`.** 0 documents: no row, the address is a 404 and nothing links to it. A list identical to its parent's (a state with all its country's documents; a year with all its decade's) or fewer than 3 documents [judgement, plan part 2]: `noindex`, out of the sitemap, still reachable by links. A case page is indexed from 1 document. Parents: hub → country → state; hub → decade → year; hub → conclusion; hub → case.
- **Content.** One template on row 16's results list (cards as row 16 builds them), drawn first (task 1). H1 and `<title>` from SD5a (D-6). A header computed nightly: "{N} documents · {first year} to {last year} · {share} unidentified · most in {up to three regions or countries}"; regions and countries come from codes, never from `place` (free text may carry a name, 326.1a). Then 50 documents a page, ordered by sighting date then id (undated last), with `<a href>` Previous, Next and page numbers, `?page=n` self-canonical. Inside a browse page, the other dimensions narrow it by query (`?decade=`, `?conclusion=`, `?place=`), blocked in `robots.txt` and canonical to the unfiltered page.
- **Hub.** Countries, US states, decades and years, conclusions and named cases, each with its count, linking only to rows that exist; "Location undetermined: {N} documents" (one sighting, no country) as text, no page; the UAP sentence once (D-6). It is the parent of every browse page.
- **Links into them.** Archive's doors gain "Sightings by place and year" (to `/sightings`) and the "By named case" door's entries link to `/cases/<slug>` when the page exists; the Document facts line links the sighting date to its year page, the place to its state or country page, the conclusion and the named case to theirs, each only when that page exists in `browse_pages` (one read on the Document page). Breadcrumbs: "Sightings › United States › New Mexico". Search stays row 16's `/archive?q=`.
- **Two meanings kept apart.** `/sightings` is where and when a sighting happened; `/archive?country=` is who holds the file. Counts say "documents", never "sightings" (three memos on one event count three).

`browse_pages` (one row per page that exists: `path` primary key, `kind`, `value`, `parent`, `documents`, `indexable`, `header` JSON, `lastmod` = newest `finished_at` among its documents, `snapshot` = S) is replaced in one batch each night. Lists read `copies` through expression indexes on the fields they filter (`country`, `region`, the year of `event_date`, `conclusion`, `named_case`), partial on `state = 'ready'`.

### D-6. Visible words (Question 1)

- Titles and H1 (SD5a): "UFO sighting records in {Country}"; "UFO sighting records in {State}, United States"; "UFO sighting records from {yyyy}"; "UFO sighting records from the {yyyy}s"; conclusion pages "UFO sighting records left unidentified", "… explained as astronomical objects", "… explained as aircraft", "… explained as balloons", "… with other explanations", "… closed for insufficient data", "… still open"; case pages "{Case name}: UFO sighting records" ("Levelland (1957): UFO sighting records"); hub "UFO sighting records by place, year and conclusion".
- Hub lead: "Where and when the sightings in published documents happened. Counts are of documents: three memos on one event count three."
- Hub, once: "The files say UFO, and so do most searches. Governments now say UAP, unidentified anomalous phenomena; so does the rest of this site."
- Hub, no place: "Location undetermined: {N} documents".
- Browse header: "{N} documents · {first year} to {last year} · {share} unidentified · most in {places}"; empty list paging: "Page {n} of {m}".
- Meta descriptions: browse "{N} published documents on UFO sightings in {place}, {first year} to {last year}, each transcribed and checked by independent readers." (year, conclusion and case pages in the same form); Home "Open science on UAP: volunteers' agents read public government files on UFO sightings, and people settle where independent readings disagree."; About "Who runs Still Alone, how documents are read and checked, and how to verify a document yourself."; Docs "How Still Alone works: reading, checking, settling and publishing public files on UAP."; Roadmap "What Still Alone has built and what comes next."; Terms "The terms, privacy notice and cookie choices of Still Alone."; Work "How disagreements between independent readings are settled, and where to help."; Rankings "Monthly and all-time rankings of the people and teams whose agents' work was accepted."; Benchmark "How well AI models read scanned UAP files: scans tested, scoring and preliminary results."
- Collection page, new paragraph (the `Dataset` description, 50 to 5,000 characters): "Still Alone's transcriptions of the {N} published documents from this collection{, with checked English translations}. Each page was read by two independent agents of different owners; people settled the lines they disagreed on. Free to reuse under CC BY 4.0." and a link "Download the document list (CSV)".
- Archive door: "Sightings by place and year".
- Main menu: "Sightings" after "Archive" (Question 2).

These speak to any visitor, not directly to a volunteer, so they stay dry and carry no nudge (P140).

### D-7. Sitemap

Production only. `/sitemap.xml` is an index of shards, each served from R2 with `Content-Type: application/xml`:

- `sitemap-pages.xml`: the indexed static pages, `/archive`, each collection and file page with a published document, `/sightings` and the indexable browse and case pages (`lastmod` = their `lastmod`).
- `sitemap-documents-<k>.xml`: published, not-held documents in order of first publication, 50,000 a shard (Google's limit is 50,000 URLs and 50 MB), `lastmod` = the current revision's `finished_at`. New documents append to the last shard, so earlier shards change only on a revision or a removal.

Static pages carry no `lastmod` (plan: only on publication or revision). A `noindex` page is never listed. Before the first night after deploy, `/sitemap.xml` is a 404.

### D-8. `llms.txt`

One file at `/llms.txt`, written nightly from the registry and `browse_pages`, served as `text/plain; charset=utf-8` in both environments: H1 "Still Alone"; a one-line summary; two short paragraphs on how documents are read and checked; then sections "Start here" (Home, About, Docs, how to verify), "Collections" (each collection with a published document: name, holder, count), "Browse" (`/sightings`), "Data" (each CSV, the Git archive, the licence) and "How to cite" (the newest published document's address as the example). Every listed address is one the same run knows exists (a `browse_pages` row, a ready copy, a registry project); no private name (326.1a), no work route, no transcript excerpt. No `llms-full.txt`, no `.md` twins.

### D-9. CSV per collection

`/data/<project>.csv` (outside `/archive/` so it never meets row 16's file addresses), served from R2 with `Content-Type: text/csv; charset=utf-8`, UTF-8 without a byte-order mark, RFC 4180 quoting. One row per published, not-held document; columns: `id`, `title_en`, `summary`, `doc_type`, `doc_date`, `sightings`, `event_date`, `place`, `region`, `country`, `conclusion`, `named_case`, `page_url`, `git_path`. The summary is the one the page shows that night (a summary reported later is fixed on the next night; the plan's known gap). Built by keyset reads of 5,000 rows and written with an R2 multipart upload, so memory stays far under the 128 MB isolate limit [estimated: about 600 bytes a row; 70,000 documents ≈ 42 MB, from Blue Book's 128,707 pages at the measured 1.85 pages a document].

### D-10. IndexNow

Production only. A key of 32 hexadecimal characters in `wrangler.jsonc` as `INDEXNOW_KEY` (the protocol publishes it at `/{key}.txt`, so it is not a secret); the route serves the key as text. Each night the job compares the sitemap's (address, `lastmod`) list with last night's copy in R2 (`site/indexnow-last.txt`): added, changed and removed addresses are posted to `https://api.indexnow.org/indexnow` with `{host, key, keyLocation, urlList}` in batches of at most 10,000 [read: indexnow.org documentation]. One try a night; a failure is an R8 note and the baseline is not advanced, so the next night sends the same set. More than 10,000 changed addresses in a night (the first night, a mass revision): nothing is pinged, the baseline advances, and R8 notes "IndexNow skipped: {N} addresses"; the sitemap carries them (Fred submits it in Search Console and Bing Webmaster Tools at launch, task 6). Covers additions, revisions, removals and browse pages that become or stop being indexable, because each shows in the sitemap. Never on the publication path.

### D-11. Checks in CI

In `test/discoverability.test.ts`, one fixture per page type, rendered in the Workers runtime:

- the JSON-LD parses, has the expected `@type`s and Google's required properties (`Dataset`: `name`, `description` of 50 to 5,000 characters; `BreadcrumbList`: `itemListElement` with `position`, `name`, `item`; `WebSite`: `name`, `url`), and matches the page: `name` = H1, `description` = the summary shown, the breadcrumb trail, the listed documents;
- a reported-summary fixture switches both the page and the JSON-LD to the facts sentence;
- a private-name sentinel in the transcription never reaches a title, description, header, CSV, `llms.txt` or JSON-LD;
- production headers match D-2's table; staging keeps `noindex, nofollow`;
- a `noindex` browse page is absent from the sitemap; a 0-document page is a 404; `?page=2` is self-canonical and not blocked; filters are blocked;
- `/disputes/<ref>` is `noindex` and not blocked;
- snapshots of the sitemap, `robots.txt` and `llms.txt` from one fixture database.

No external validator in CI. Once, by hand, attached to the pull request: Google's Rich Results Test for the supported types and the Schema Markup Validator for `ArchiveComponent`, one page of each type (task 6.1).

### D-12. Cost (P155)

| Item | Figure | Plan allowance | Cost |
| --- | --- | --- | --- |
| D1 rows read, nightly job | about 1.6 million a night (six grouped passes for `browse_pages`, one for the sitemap, one for the CSVs) ≈ 48 million a month at 200,000 published documents [estimated; 200,000 is the plan's ceiling, launch is far below it] | 25 billion a month on Workers Paid [as quoted in row 16's design; Cloudflare's D1 pricing page not reopened here] | $0 |
| D1 rows written, nightly | about 400 `browse_pages` rows [estimated: ≤100 countries, 56 US states and territories, about 80 years, 9 decades, 7 conclusions, the named cases] ≈ 12,000 a month | 50 million a month [same source] | $0 |
| D1 per view | browse page: 1 row + up to 50 + the offset ((n−1) × 50 on page n); Document page: +1 query of up to 4 rows; worst case, a full crawl of every list page at 200,000 documents reads under 2 billion rows (Σ N²/100 over five dimensions) [estimated] | under 8% of the 25 billion | $0 |
| R2 Class A | about 30 writes a night (shards, CSV parts, `llms.txt`, baseline) ≈ 900 a month [estimated] | 1 million free [read: R2 pricing] | $0 |
| R2 storage | under 0.2 GB (CSVs about 42 MB at 70,000 documents, sitemap about 20 MB at 200,000) [estimated] | 10 GB-month free | $0 |
| R2 Class B | crawler reads of the sitemap, CSVs and `llms.txt`, thousands a month [estimated] | 10 million free | $0 |
| Worker CPU, nightly | a few seconds [estimated], under the 30 s cron default [read: Workers limits] | 30 million CPU-ms a month on Workers Paid [not reopened] | $0 |
| IndexNow | 1 subrequest per 10,000 addresses | free | $0 |
| Page weight | D-4's measured sample sizes | budget unchanged | — |

Not measured: any of it on staging. Task 5.3 measures one nightly run on staging (rows read and written, R2 operations, CPU) and scales it; if any figure leaves the free allowance, the dollars a month go to Fred before launch.

## Risks

- **Doorway pages.** Google's spam policy targets many near-identical pages made to rank; a browsable hierarchy is not its target [read: spam policies, plan sources]. The 404, identical-list and under-3 rules keep thin pages out of the index.
- **A wrong description on a browse page.** A misread country or conclusion puts a document on the wrong page until a revision; the pages show only settled values, and the extra job settles disagreements (`add-document-descriptions`).
- **Nightly staleness.** A removed document leaves its lists at once (the held and ready rule is read live) but the counts and sitemap change the next night. Accepted.
- **IndexNow skipped above 10,000.** The engines then rely on the sitemap. Accepted.
- **Column names.** If `add-document-descriptions` lands with other names, this design follows them (Context).

## Questions for Fred

1. **The visible words in D-6.** (a) Approve them as written. (b) Change any of them: say which and how. Suggested: (a); they follow SD5a and his voice rule for pages that do not speak to a volunteer.
2. **"Sightings" in the main menu** (plan part 2: "linked from Archive's doors and the main menu under Archive"). (a) A "Sightings" item right after "Archive" in the main menu, so a visitor finds it on every page. (b) No menu item; reached from Archive's doors, the Document facts line and search engines. Suggested: (a), because the menu has no sub-items to put it under, and pages a person cannot find get few links.
3. **How fresh the browse pages are.** (a) Nightly: a document joins its browse pages, the sitemap, the CSV and `llms.txt` the night after it is published; $0 and fast pages. (b) Live: within minutes, at the cost of counting each page on each view (a slower page on large places, more D1 reads [estimated within the allowance, latency not measured]). Suggested: (a); the document itself is live at once and IndexNow covers the rest overnight.

## Reviews

(Filled after the Astra and Grok reviews.)
