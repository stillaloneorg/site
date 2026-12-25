## Context

What is built, measured on `origin/main` (3a633f1) and on row 16's build `feat/add-archive-and-document-pages--impl` (36c9e8d), 2026-12-04:

| Fact | Where |
| --- | --- |
| Every non-production response gets `X-Robots-Tag: noindex, nofollow`; production gets no header | `src/index.tsx:6-11` |
| `/assets/*` is `noindex, nofollow` everywhere | `public/_headers` |
| The signed-out `/review/line` and `/review/scan` are `noindex` everywhere | `src/desk/review.tsx` |
| 404 and 500 pages return real 404 and 500 codes | `src/pages/routes.tsx:25-45` |
| `<title>` is `{title} · Still Alone`; Home is "Still Alone"; Home's H1 is "Are we still alone?" | `src/design/shell.tsx`, `src/home/page.tsx` |
| Row 16: `Shell` gains `description`, `canonical`, `structured` (one JSON-LD block, `<`, `>`, `&`, U+2028, U+2029 escaped by `jsonLd`) | row 16 `src/design/shell.tsx`, design D-20 |
| Row 16 fills it on `/archive` (`CollectionPage`), Collection and File (one handler, `Collection`) and Document (`ArchiveComponent`, name = document title or id, `description` = the title) | row 16 `src/archive/browse.tsx:444`, `collection.tsx:151`, `document.tsx:266` |
| Row 16: `copies` has one row per published document revision, with `title`, `title_en`, `date`, `issuer`, `tags`, empty until `add-document-descriptions` fills them; `copies.country` is the holder's country; a document with a held page is hidden by `NOT EXISTS (… text_use = 'held')` | row 16 `migrations/0014_archive_pages.sql`, design D-19, `collection.tsx:143-146` |
| Row 16: Archive's doors "By country", "By collection", "By year" (once dated), "By named case" (`?by=`), named cases from `src/archive/cases.json` (empty) | row 16 `src/archive/browse.tsx:429-477` |
| Crons: `* * * * *` (minute jobs) and `0 2 * * *` (the desk export into `EXPORTS`, about 653 of the 1,000 D1 queries allowed per invocation at 200,000 pages [estimated]) | `wrangler.jsonc:12`, `src/index.tsx:63-108`, `docs/d1-size-and-cost.md:41` |
| R2 buckets per environment: `SCANS`, `EXPORTS` | `wrangler.jsonc:34-58` |
| Official accounts in the footer: GitHub and X | `src/design/shell.tsx:20-21` |
| Easter-egg names include real case names (`washington-1952`, `green-fireball`, `mcminnville-flyby`, `fata-morgana`); registry case names may show as written on `/work` only (P175) | `test/design.test.ts:18-38`, invariant 11 |
| Not built on `main`: `/support`, `/removal-requests`, `/disputes/*`, `/contests/*`, `/@handle`, team pages, `/work/<project>` | `grep` of `src/` |

The description fields this change reads are written by `add-document-descriptions` (proposal running in parallel). Their names and values follow the measured reader instructions v3 (`RF/measure-doc-descriptions/instructions-v3.md`): `doc_type` (ten values), `doc_date`, `sightings` (`one`, `several`, `none`), `event_date`, `place` (as printed), the sighting's country (ISO 3166-1 alpha-2), `region` (ISO 3166-2), `conclusion` (`unidentified`, `astronomical`, `aircraft`, `balloon`, `other_explained`, `insufficient_data`, `open`, `not_stated`), `named_case` (an entry of the collection's named-case list, "Levelland (1957)"), plus the English title, the printed title and the summary.

**The contract this change needs from that one** (task 1.2 checks it before the build): each field stored per document revision in its own column, with the sighting's country in a column that is not `copies.country`; only values that passed that change's checks (no private name, 326.1a; no quote from the page, P263) are stored where this change reads them, with empty meaning "not given"; the page's shown summary and its facts-sentence fallback readable in one place. This change never reads a transcription. If the columns carry other names, this change follows them.

## Goals and non-goals

Goals: every public page has a title, a description, a canonical address and structured data that matches what the page shows; crawlers find every published document and every useful browse page; nothing private is indexed; nothing blocks publication; $0 added a month inside the plan's allowances [estimated].

Non-goals: see the proposal's "Not in scope". Also not here: writing or checking descriptions, the OKF description file and the archive's root `index.md` (`add-document-descriptions`); profiles, teams, contests, disputes, Support and Removal requests (each adds its line to the indexing table when it is built, D-2).

## Decisions

### D-1. One nightly job in its own cron, one bucket

A new job `discovery` runs on a new cron `30 2 * * *`, its own invocation, so it does not share the desk export's D1 query budget (1,000 queries per invocation) or its 15 minutes of CPU [read: Workers limits, as quoted in `sources.md`: 15 min for hourly or longer crons]. It runs through `runJob` (R8 `job_runs` records it). At one snapshot time `S` (the job's start) it runs these steps in this order, each depending only on objects already written:

1. rebuild `browse_pages` (D-5) in one D1 batch, which D1 runs as one transaction; if it fails, steps 3 to 5 are skipped that night and yesterday's objects stay;
2. write one CSV per collection with a published document (D-9);
3. write the sitemap shards, then the sitemap index last, listing only shards written or still present (D-7);
4. write `llms.txt`, listing only CSVs and pages that exist after steps 1 to 3 (D-8);
5. in production, ping IndexNow with the difference between the previous and the new sitemap shards (D-10).

Everything goes to the environment's `EXPORTS` bucket under `site/`; the Worker serves exact keys only, never a listing, so the private `pool/` and desk exports beside them are never reachable. A failed step records its note in R8 and leaves the previous night's object; the route serves an object only while it is under 48 hours old [design value] and answers 404 after, so a broken job cannot keep a withdrawn document in a download for more than two days. Why nightly and not on each publication: one place, no new work in the minute tick, and the sitemap is never rebuilt per request (plan, part 4). Fred chose nightly over live counts (387.3a, P271; Answers).

### D-2. One indexing table

`src/discovery/indexing.ts` holds one ordered list of path patterns, each `index` or `noindex` (the plan's part 5, SD12b, SD13a). In production a middleware sets `X-Robots-Tag: noindex` (links still followed) on a `noindex` match, and on any request to an indexed path that carries a query string other than a browse page's `page` (so `/archive?q=`, `/work?q=`, `/rankings?find=` and browse filters are `noindex`); staging keeps today's `noindex, nofollow` on everything. A path in no line is indexed (public pages are the default; private ones are listed).

| Index | Noindex |
| --- | --- |
| `/`, `/archive`, `/archive/<project>`, files, documents, `/sightings` and eligible browse pages (D-5), `/cases/<slug>`, `/work`, `/rankings`, `/benchmark`, `/docs`, `/about`, `/roadmap`, `/terms`, `/logo.svg` | `/practice`, `/review` and below, `/analytics`, `/status`, `/dashboard`, `/agent-setup`, `/account` and below, `/sign-in` and below, `/sign-up`, `/sign-out-everywhere`, `/l/`, `/pair` and below, `/auth/` and below, `/agents/` and below, `/desk/` and below, `/health`, browse pages that fail D-5, `/disputes/` and below |

Pages not yet built take their line when their change builds them: `/@handle` and team pages index (`ProfilePage`, SD12b); `/work/<project>`, `/contests/<project>` (`WebPage`), `/support`, `/removal-requests` index; `/disputes/<ref>` noindex (already listed). `/status` is `noindex` as the plan's part 5 says: it changes every minute and holds no document.

### D-3. `robots.txt`

Served at `/robots.txt` in both environments, built in code:

```
User-agent: *
Disallow: /archive/_scan
Disallow: /sightings*decade=
Disallow: /sightings*conclusion=
Disallow: /sightings*place=

Sitemap: https://stillalone.org/sitemap.xml
```

The `Sitemap:` line only in production, with the environment's own origin. All crawlers are allowed, training ones included (SD9a), with no per-crawler line. `page` and browse paths are never matched (`/sightings/place/us` holds `place/`, not `place=`; every line is a `Disallow`, so no longest-match conflict). Case pages have no filters, so `/cases` needs no line (plan, part 4). Staging keeps its header and sign-in and gets no `Disallow: /` (it would hide the header; plan, part 4).

Known limit, accepted because the plan chose robots.txt for filters (part 2): a blocked filter address that is linked can still be listed by Google without its content, since the crawler cannot read its `noindex`. Filter links carry `rel="nofollow"` to keep that rare.

### D-4. Page heads and structured data

Every indexed page passes `description`, `canonical` (its own address without a query; on a browse page with `?page=n`, n ≥ 2, the address with that `page` only) and `structured` to row 16's slot. Types (plan, parts 3 to 5):

| Page | JSON-LD |
| --- | --- |
| Home | `WebSite` (`name` "Still Alone", `alternateName` "stillalone.org", `url`), `publisher` = `ResearchProject` (an `Organization` subtype; `@id` `https://stillalone.org/#project`, `name`, `url`, `logo`, `description`, `sameAs`) |
| About | `AboutPage`, `about` = the `ResearchProject` by `@id` |
| Docs, Roadmap, Terms, Work, Rankings | `WebPage` with `name`, `description`, `inLanguage` `en` |
| Benchmark | `Dataset` (`name`, `description`, scans tested, scoring, sample sizes and model versions from `src/benchmark/data.json` in `measurementTechnique` and `variableMeasured`), `distribution` = `DataDownload` with `contentUrl` `/benchmark/scoreboard.csv` (new, built from `data.json` on request); the SVG charts are not data |
| `/archive` | `DataCatalog` + `CollectionPage`, `dataset` = the catalogue alone, described in full. Changed 24 December 2026: Google reported the collections listed by `@id` alone as datasets with no name or description; each collection's `Dataset` is on its own page |
| Collection | `CollectionPage`, `about` = row 16's `Collection` (the holder's), `mainEntity` = our `Dataset` (D-6's paragraph as `description`, 50 to 5,000 characters; `isBasedOn` the holder's catalogue record (`landing` in `catalogue.json`) when it has one; `license` CC BY 4.0 for our transcriptions, translations and descriptions, not for the holder's scans (Terms, `src/accounts/terms.tsx:10`); `temporalCoverage` the range of the published documents' `doc_date`, left out when none; `distribution` = a `DataDownload` with `contentUrl` the CSV only while it exists; the Git archive as `url` of the collection's folder, not a download) |
| File | `CollectionPage` + `ItemList` (its documents, `ListItem` with `position` and `url`) + `BreadcrumbList`, `mainEntity` = the holder's file as `ArchiveComponent` with `holdingArchive` an `ArchiveOrganization` |
| Document | `WebPage` (`inLanguage` `en`, `name` = English title = H1, `description` = the summary shown), `mainEntity` = `ArchiveComponent` (`name` the English title; `alternateName` only when a printed title is stored; `inLanguage` the original's; `dateCreated` `doc_date`; `spatialCoverage` (a `Place` named from region and country codes) and `temporalCoverage` (`event_date`) only for one sighting; `holdingArchive` an `ArchiveOrganization`; `isPartOf`; `materialExtent` "{N} pages"; `license`; the commit's address as today), `BreadcrumbList` |
| `/sightings` | `CollectionPage` + `ItemList` of the categories shown (`ListItem` with `position`, `name`, `url`) |
| Browse and case pages | `CollectionPage` + `ItemList` (the documents shown, `ListItem` with `position` and `url`) + `BreadcrumbList` |

Rules: every `url`, `item`, `@id` and canonical is absolute (`https://stillalone.org/…` in production, the environment's origin elsewhere); no `headline`, no FAQ markup; `BreadcrumbList` only where the page shows a trail of at least two items, the last item without `item`. Every value in the JSON-LD is also on the page (tests, D-11); the Document's `description` switches to the facts sentence whenever the page does. `logo` is the existing icon served at `/logo.svg` (the Worker returns `public/assets/v1/icon.svg` from `ASSETS`), because `/assets/*` carries `noindex` and a `noindex` image may not be used; Google Images supports SVG [read by Astra: Google's supported image formats]; the 112 px minimum is checked in task 4.4. `sameAs`, in one list in `src/discovery/site.ts` that takes more entries (SD10b): `https://github.com/stillaloneorg`, `https://x.com/stillaloneorg`, `https://www.youtube.com/@stillaloneorg`, `https://www.patreon.com/cw/stillaloneorg`, `https://buymeacoffee.com/stillaloneorg`.

`<title>` stays `{title} · Still Alone` (plan, part 1). Size: a Document block about 1.9 KB raw, 0.7 KB gzip; a 50-document browse block about 6.6 KB raw, 0.7 KB gzip [measured on sample objects with real-length values, 2026-12-04]. The pull request records the bytes measured on the built pages.

### D-5. Browse pages

- **Addresses.** `/sightings`; `/sightings/place/<cc>` (ISO 3166-1 alpha-2, lowercase: `/sightings/place/us`); `/sightings/place/us/<st>` (the 50 states and DC only at launch, the ISO 3166-2 code without `US-`, lowercase: `/sightings/place/us/nm`); `/sightings/year/<yyyy>`; `/sightings/decade/<yyyy>s`; `/sightings/conclusion/<value>` (`_` as `-`: `other-explained`; none for `not_stated`); `/cases/<slug>` (the named-case entry's name and year, lowercase, words joined by `-`: `levelland-1957`; every named case gets one, including those whose name spells an easter-egg name: 387.2a, Answers). Codes rather than names so one place has one address. No `/sightings/place/at-sea` or `in-the-air` (the reader leaves the country empty there).
- **Who is on a page.** Each document counts once, by its current public revision: its highest revision whose copy is `ready`, with no held page (row 16's rule). Place, year and decade pages take documents with `sightings = one` (the fields exist only then); conclusion and case pages take any document with that value. A year needs a sighting date of at least `YYYY`.
- **Eligibility, decided nightly in `browse_pages`.** 0 documents: no row, the address is a 404 and nothing links to it. Comparable parents are only country → state and decade → year; a page whose document set equals its parent's is `noindex` and out of the sitemap. Fewer than 3 documents [judgement, plan part 2]: `noindex`, out of the sitemap. A case page has no parent comparison and is indexed from 1 document. A `noindex` page stays reachable by links.
- **Fresh and withdrawn.** Counts, headers, eligibility and the sitemap come from the night's snapshot (documents with `finished_at <= S`). The cards are the night's stored list for the page (decision 338), each read live with the same held and ready rule and `finished_at <= S`, so a document held or withdrawn during the day leaves the cards at once while counts catch up the next night [accepted: a page can show one card fewer than its header for up to a day].
- **Content.** One template on row 16's results list (cards as row 16 builds them), drawn first (task 1.1). H1 and `<title>` per D-6. A header computed nightly: "{N} documents · {first year} to {last year} · {share} unidentified · most in {up to three states or countries}" ("{share}" = documents with conclusion `unidentified` over all documents on the page; years from sighting dates, left out when none; places from codes through one fixed list, never from `place`: country names from row 16's `catalogue.json` `countries`, US state names from a list of the 50 states and DC in `src/discovery/places.ts`). Then 50 documents a page, ordered by sighting date then id, undated last, taken from the page's stored list (decision 338), with `<a href>` Previous, Next and page numbers. `?page=1` is canonical to the clean address; a page past the last, `0` or not a number is a 404. Inside a `/sightings` browse page (not a case page), the other dimensions narrow it by query (`?decade=`, `?conclusion=`, `?place=`): blocked in `robots.txt`, `noindex`, canonical to the unfiltered page.
- **Hub.** Countries, US states, decades and years, conclusions and named cases with their counts, linking only to rows that exist; "Location undetermined: {N} documents" (documents about one sighting with no country) as text, no page; the UAP sentence once (D-6).
- **Links into them**, shipped with the pages: Archive's doors gain "Sightings by place and year" (to `/sightings`); the "By named case" door's entries link to `/cases/<slug>` when that page exists; the Document facts line links the sighting date to its year page, the place to its state or country page, the conclusion and the named case to theirs, each only when that page exists in `browse_pages` (one read on the Document page), else plain text; "Sightings" in the main menu after "Archive" (plan, part 2; the menu has no sub-items). Breadcrumbs: "Sightings › United States › New Mexico". Search stays row 16's `/archive?q=`.
- **Two meanings kept apart.** `/sightings` is where and when a sighting happened; `/archive?country=` is who holds the file. Counts say "documents", never "sightings".

`browse_pages` (one row per page that exists: `path` primary key, `kind`, `value`, `parent`, `documents`, `indexable`, `header` JSON, `members` (a SHA-256 of its document ids in the cards' order), `lastmod` (S when `members` changed, else kept), `snapshot` = S) is replaced in one D1 batch each night. Each list, unfiltered and per filter value, is stored as pages of at most 50 ids in `browse_lists`, whose previous night's rows the same batch drops (decision 338). The nightly read of `copies` goes through expression indexes on the fields it reads, partial on `state = 'ready'` (row 16's own predicate, `migrations/0014_archive_pages.sql`: `state IN ('copying', 'ready', 'failed')` and index `copies_ready`; the held rule is its separate `NOT EXISTS`); which indexes stay is decided by the query plans measured in task 5.3.

### D-6. Visible words (approved as written, 387.1a)

- Titles and H1 (SD5a): "UFO sighting records in {Country}"; "UFO sighting records in {State}, United States"; "UFO sighting records from {yyyy}"; "UFO sighting records from the {yyyy}s"; conclusion pages "UFO sighting records left unidentified", "… explained as astronomical objects", "… explained as aircraft", "… explained as balloons", "… with other explanations", "… closed for insufficient data", "… still open"; case pages "{Case name}: UFO sighting records" ("Levelland (1957): UFO sighting records"); hub "UFO sighting records by place, year and conclusion".
- Hub lead: "Where and when the sightings in published documents happened. Counts are of documents: three memos on one event count three."
- Hub, once: "The files say UFO, and so do most searches. Governments now say UAP, unidentified anomalous phenomena; so does the rest of this site."
- Hub, no place: "Location undetermined: {N} documents".
- Browse header: "{N} documents · {first year} to {last year} · {share} unidentified · most in {places}"; paging "Page {n} of {m}", "Previous", "Next".
- Meta descriptions: browse "{N} published documents on UFO sightings in {place}, {first year} to {last year}, each transcribed and checked by independent readers." (year, conclusion and case pages in the same form); Home "Open science on UAP: volunteers' agents read public government files on UFO sightings, and people settle where independent readings disagree."; About "Who runs Still Alone, how documents are read and checked, and how to verify a document yourself."; Docs "How Still Alone works: reading, checking, settling and publishing public files on UAP."; Roadmap "What Still Alone has built and what comes next."; Terms "The terms, privacy notice and cookie choices of Still Alone."; Work "How disagreements between independent readings are settled, and where to help."; Rankings "Monthly and all-time rankings of the people and teams whose agents' work was accepted."; Benchmark "How well AI models read scanned UAP files: scans tested, scoring and preliminary results."
- Collection page, new paragraph (the `Dataset` description): "Still Alone's transcriptions of the {N} published documents ("the one published document" when N is 1) from this collection{, with checked English translations}. Each page was read by two independent agents of different owners; people settled the lines they disagreed on. Our transcriptions and descriptions are free to reuse under CC BY 4.0." and, once the CSV exists, a link "Download the document list (CSV)".
- Archive door: "Sightings by place and year". Main menu: "Sightings".

These speak to any visitor, not directly to a volunteer, so they stay dry and carry no nudge (P140).

### D-7. Sitemap

Production only. `/sitemap.xml` is an index of shards, each served from R2 with `Content-Type: application/xml`, each under 50,000 addresses and 50 MB uncompressed [read: Google sitemaps]:

- `sitemap-pages.xml`: the indexed static pages, `/archive`, every collection page (row 16 shows each open or paused collection, published or not), each file page with a published document, `/sightings` and the indexable browse and case pages (`lastmod` from `browse_pages`); split like the documents if it ever passes the limits.
- `sitemap-documents-<k>.xml`: published documents (current public revision) in order of document id (the plan's stable id range), 50,000 a shard, `lastmod` = the current revision's `finished_at`. A new document can shift later shards' boundaries; every shard is rewritten nightly anyway.

Static pages carry no `lastmod` (plan: only on publication or revision). A `noindex` or missing page is never listed. Before the first night after deploy, `/sitemap.xml` is a 404.

### D-8. `llms.txt`

One file at `/llms.txt`, written nightly from the registry and `browse_pages`, served as `text/plain; charset=utf-8` in both environments: H1 "Still Alone"; a one-line summary; two short paragraphs on how documents are read and checked; then sections "Start here" (Home, About, Docs, how to verify), "Collections" (each collection with a published document: name, holder, count), "Browse" (`/sightings`, once it has a row), "Data" (each CSV that exists, the Git archive, the licence) and "How to cite" (the newest published document's address as the example, left out while none is published). No private name, no work route, no transcript excerpt. No `llms-full.txt`, no `.md` twins.

### D-9. CSV per collection

`/data/<project>.csv` (outside `/archive/` so it never meets row 16's file addresses), served from R2 with `Content-Type: text/csv; charset=utf-8`, UTF-8 without a byte-order mark, RFC 4180 quoting. One row per published document (current public revision); columns: `id`, `title_en`, `summary`, `doc_type`, `doc_date`, `sightings`, `event_date`, `place`, `region`, `country` (the sighting's), `conclusion`, `named_case`, `page_url`, `git_path`. Values come only from the checked description fields (Context); `summary` is the one the page shows that night. A document withdrawn during the day leaves the CSV the next night, and a CSV over 48 hours old is not served (D-1).

Reads go by keyset pages of 5,000 rows (about 3 MB [estimated: about 600 bytes a row]); a file under 5 MiB is written with one PUT; a larger one with an R2 multipart upload whose parts (all but the last) are 10 MiB [R2 requires equal non-final parts of at least 5 MiB, read by Astra], so memory stays near one part plus one read page, far under the 128 MB isolate limit. Size: Blue Book's CSV ≈ 42 MB at 70,000 documents [estimated: its 128,707 pages at the measured 1.85 pages a document]; all CSVs together ≈ 120 MB at the plan's 200,000-document ceiling. Memory does not grow with the file.

### D-10. IndexNow

Production only. A key of 32 hexadecimal characters in `wrangler.jsonc` as `INDEXNOW_KEY` (the protocol publishes it at `/{key}.txt`, so it is not a secret); that route serves the key as text. The baseline is the previous night's sitemap shards themselves: before a shard is overwritten, the job reads the old one; the old and new lists are merged as two streams in document id order across all shards, one old and one new shard in memory at a time (so a shifted boundary is not a change), giving added, changed (`lastmod`) and removed addresses. They are posted to `https://api.indexnow.org/indexnow` as `{host, key, keyLocation, urlList}` in batches of at most 10,000 [read: indexnow.org documentation], all batches the same night (one subrequest each, two when the first engine does not take it). Additions and changes are live, indexable addresses; removals name addresses that are now 404 or `noindex`, as the protocol allows. A batch that address does not take is offered once, the same night, to `https://yandex.com/indexnow`: `api.indexnow.org` answers 429 to the addresses Workers share with other sites, and the engines share what they accept [the 429 measured from a Worker on 2026-12-25; the sharing read: indexnow.org]. One try a night at each: a batch both refuse is an R8 note and is not resent (the sitemap carries the change; rare and recoverable). The first night has no old shards and pings nothing: the launch set reaches the engines through the sitemap Fred submits in Search Console and Bing Webmaster Tools (task 6), which is the plan's "first big batch by hand". Never on the publication path.

### D-11. Checks in CI

In `test/discoverability.test.ts`, fixtures rendered in the Workers runtime, including an empty database and lists of 0, 1, 3, 50 and 51 documents:

- the JSON-LD parses, has the expected `@type`s and Google's required properties (`Dataset`: `name`, `description` of 50 to 5,000 characters; `BreadcrumbList`: `itemListElement` with `position` and `name`; `WebSite`: `name`, `url`), and matches the page: on Document, browse and case pages `name` = H1; `description` = the summary shown; the breadcrumb trail; the listed documents or categories;
- a reported-summary fixture switches both the page and the JSON-LD to the facts sentence;
- a private-name sentinel and a quote sentinel placed in the transcription and in description values that failed the sibling's check never reach a title, description, header, CSV, `llms.txt` or JSON-LD;
- a document with one held page, a collection losing its last public document, a revision that moves a document to another year, a US-held file about a sighting in another country, and a document about several sightings land where D-5 says;
- production headers match D-2's table, including `/l/<token>`, `/pair/approve`, `/desk/…`, `/work?q=`, a browse filter and a clean `?page=2`; staging keeps `noindex, nofollow`;
- a `noindex` browse page is absent from the sitemap; a 0-document page and an out-of-range page are 404; `?page=2` is self-canonical and not blocked; filters are blocked;
- `/disputes/<ref>` is `noindex` and not blocked;
- the job's ordering: a failed CSV step leaves `llms.txt` without that CSV, and the sitemap index lists only shards that exist;
- snapshots of the sitemap, `robots.txt` and `llms.txt` from one fixture database.

Before the pull request is put to review: Google's Rich Results Test (code input) and the Schema Markup Validator on the rendered fixtures, one page of each type (task 4.4). At launch only the live checks (task 6).

### D-12. Cost (P155)

All figures are the estimated added cost on Workers Paid, whose allowances the account already pays for; none is measured yet.

| Item | Figure | Allowance | Cost |
| --- | --- | --- | --- |
| D1 rows read, nightly job | about 1.8 million a night (seven grouped passes for `browse_pages`, one for the sitemap, one for the CSVs) ≈ 54 million a month at 200,000 published documents [estimated; 200,000 is the plan's ceiling, launch is far below it] | 25 billion a month [as quoted in row 16's design; D1 pricing not reopened here] | $0 |
| D1 queries per run | about 100 (keyset pages of 5,000 rows for the CSVs and the sitemap, the grouped passes, one batch) [estimated] in its own invocation | 1,000 per invocation | — |
| D1 rows written, nightly | about 400 `browse_pages` rows [estimated: ≤100 countries, 51 US states and DC, about 80 years, 9 decades, 7 conclusions, the named cases] ≈ 12,000 a month, plus index upkeep on `copies` writes (one write per index per published revision) | 50 million a month [same source] | $0 |
| D1 per view | browse page: 1 row + up to 50 + the offset ((n−1) × 50 on page n); Document page: +1 query of up to 4 rows. One crawl of every page of a 200,000-document list reads about 400 million rows; every list of all six dimensions at most about 2.4 billion [estimated], about 10% of the month's allowance if crawled monthly | 25 billion a month | $0 |
| R2 Class A | about 40 writes a night at 200,000 documents (4 document shards and the index, about 12 CSV parts of 10 MiB plus one create and complete per large CSV, small CSVs, `llms.txt`) ≈ 1,200 a month [estimated] | 1 million free [read: R2 pricing] | $0 |
| R2 storage | under 0.2 GB (CSVs about 120 MB and sitemap about 20 MB at 200,000 documents) [estimated] | 10 GB-month free | $0 |
| R2 Class B | the job's reads of old shards, crawler reads of the sitemap, CSVs and `llms.txt`, thousands a month [estimated] | 10 million free | $0 |
| Worker CPU and memory, nightly | a few seconds of CPU [estimated] against 15 minutes; peak memory one CSV part plus one read page, or one shard pair (about 12 MB [estimated: 2 × 50,000 entries of about 120 bytes]) against 128 MB | 30 million CPU-ms a month [not reopened] | $0 |
| Subrequests, nightly | R2 operations above plus up to 20 IndexNow posts at 200,000 changed addresses | 1,000 per invocation | $0 |
| Page weight | D-4's measured sample sizes | budget unchanged | — |

This change adds nothing to the publication path, so the plan's "measure one publication" (part 6) belongs to `add-document-descriptions`. Task 5.3 measures one nightly run on staging at fixture scale (rows read and written, query count and duration, R2 operations, CPU ms, wall time, peak memory) and the deepest browse page's query plan and `rows_read`, scales them, and brings Fred the dollars a month before launch if any figure leaves the allowance. The staging run itself reads a few thousand rows [estimated], inside the allowance.

## Risks

- **Doorway pages.** Google's spam policy targets many near-identical pages made to rank; a browsable hierarchy is not its target [read: spam policies, plan sources]. The 404, identical-set and under-3 rules keep thin pages out of the index.
- **A wrong description on a browse page.** A misread country or conclusion puts a document on the wrong page until a revision; pages show only settled values.
- **Nightly staleness.** Counts, the sitemap and the CSV trail a withdrawal by up to a day (two days if the job fails); the cards and the document page do not. Accepted.
- **An IndexNow batch both engines refuse** is not resent; the sitemap carries the change. Accepted.
- **Contract with `add-document-descriptions`.** If it lands without the contract in Context, task 1.2 stops the build and the gap goes to the integrator.

## Answers

Fred answered the three Open Questions in the integrator's chat (S-050) on 2026-12-05. No question is open.

1. **The visible words in D-6: "387.1a"** (07:55, P270). Approved as written; the drawing (task 1.1) and the build use them unchanged.
2. **Case names that are also easter-egg names: "387.2a"** (07:55, P270: "real case names get /cases pages; exception like P175"). Four easter eggs carry real case names (`washington-1952`, `green-fireball`, `mcminnville-flyby`, `fata-morgana`). A real case name from a collection's named-case list is content, not an easter egg, so every named case gets its page, `/cases/washington-1952` included. The build ends invariant 11 in `CLAUDE.md` and `AGENTS.md` with this sentence, in place of the current one on registry data:

   > Real case names are the one exception: a famous-case name the registry writes is stored in the mirror and shown as written on `/work` (P175), and a named case from a collection's named-case list is stored, shown as written and used in its address on its case page `/cases/<slug>` (title, H1, header, breadcrumbs, structured data), in the links to that page, in `browse_pages`, in the sitemap and in the CSV's `named_case` column (P270), even when it spells an easter-egg name.

   `test/design.test.ts` gains the matching scope (task 4.1): on a `/cases/<slug>` page, and in the hub's, Archive door's and Document facts line's links to case pages, the scan of rendered pages skips the case name and the `/cases/` address that come from data, as `workRegistryData` does for `/work`; easter-egg names in source files keep their current rows, and any test file that writes one of the four names as a fixture case gets its own row.
3. **How fresh the browse pages are: "387.3a"** (09:05, P271). Nightly, as designed (D-1, D-5): a document joins its browse pages, the sitemap, the CSV and `llms.txt` the night after it is published; the document itself is live at once and IndexNow covers the rest overnight.

## Reviews

Written by Claude Opus 5.5. Reviewed on the draft (78941d6), one fix round after both:

- **Astra** (Codex `gpt-6.2-astra`, high, read-only, account c): **not ready**, 4 blockers, 13 should-fix. Its run ended `BLOCKED` because its sandbox would not read the staged plan, decisions and row 16 files outside the worktree; it reviewed the proposal against `main` and public primary sources, and did not check the departures from the plan (Grok did).
- **Grok** (grok-run, high, read-only, the design, the spec and the plan): **ready after fixes**, 1 blocker, 4 should-fix, 3 nits.

Accepted: withdrawn documents leave cards at once and every download within 48 hours (Astra 1); one current public revision per document, comparable parents only country → state and decade → year, case exception precedence, page 1 and out-of-range pages, share denominator (Astra 2, 7); only checked description fields, with name and quote sentinels (Astra 3); step order, index last, `llms.txt` lists only what exists, skip on a failed `browse_pages` swap (Astra 4, Grok 2); query strings `noindex`, the filter-blocking limit stated, `rel="nofollow"` (Astra 5); one landing instead of two layers, no link to missing pages, no citation when none is published, an empty-database fixture (Astra 6); the description contract with `add-document-descriptions` and the sighting's country apart from `copies.country` (Astra 8); IndexNow sends every batch, first night by the sitemap submit (Astra 9, Grok Q1, Q4); own cron `30 2 * * *` for the D1 query budget (Astra 10); 10 MiB multipart parts, CSV size at 200,000 documents (Astra 11, Grok 1, Q6); OFFSET crawl figure and plan-based indexes (Astra 12); `/logo.svg` outside the `noindex` `/assets/*`, `name` = H1 scoped (Astra 13); `DataDownload.contentUrl`, `materialExtent`, `ArchiveOrganization`, licence scoped to our output (Astra 14); hub `ItemList` of categories, breadcrumbs of two or more, fixture validation before review (Astra 15); "Sightings" in the menu as the plan says, the menu question dropped (Astra 16); case names that are easter-egg names became Question 2 (Astra 17); no filters on case pages and no `/cases` line in `robots.txt` (Grok Q1); document shards by id, as the plan says (Grok Q4); a requirement for the hub, menu, doors, breadcrumbs and filters (Grok Q5); absolute URLs (Grok 3); every collection page in the sitemap (Grok 6); singular wording and a fixed code-to-name list (Grok 7); submit the sitemap after the first production run (Grok 8).

Refused:

- **Grok Q4, drop the live held filter on cards.** Kept: a held or withdrawn document must leave the public lists at once (Astra 1); the count trailing by a day is stated.
- **Grok 1 and Q4, one streamed `put` for the CSV.** An R2 `put` of a stream needs its length first; multipart with 10 MiB parts keeps memory flat.
- **Grok 4, `llms.txt` in production only.** Staging is already `noindex, nofollow` on every response, and task 5.2 checks the file there.
- **Grok 5, the `state = 'ready'` predicate.** It is row 16's measured schema and its own `copies_ready` index; the held rule is a separate `NOT EXISTS`, kept.
- **Grok Q5, OKF files and a publication measurement.** They belong to `add-document-descriptions` (design Context, D-12).
- **Astra 4 (part), advance IndexNow only after delivery; resend failures.** A lost batch is rare and the sitemap carries it; resend bookkeeping would add state for no frequent failure.

Not re-reviewed: this fix round (the brief allows one round).
