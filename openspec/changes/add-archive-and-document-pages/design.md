## Context

Row 16 builds the Archive and Document pages of the approved mockups `13-design/round2/archive.html` (Browse B, country list A) and `13-design/round2/document.html` (Document A) (repo copies in `docs/mockups/`). Facts were read on `main` at `1fd5b20` (rows 01 to 13, 17, 19, 22, 24, 25, 26, 33), on the approved designs of rows 14 (`origin/feat/add-nightly-stamp`, `16f83b5`) and 23 (`origin/feat/add-home-and-work`), on `match-review-mockup` (M-15) and on the unapproved `add-algorand-stamp` (pull request 98). Planning sources: `12-plan/16-prompt-add-archive-and-document-pages.md` and its pages file (`14-panel/prompts/review-fixes/orch-prompts-a.pages-16.md`, cited below as "the pages file"); where the prompt and the code differ, the code wins and the difference is an assumption (A-n).

| Fact | Where | Consequence here |
| --- | --- | --- |
| The shell names `/archive`, `/about#verify` ("How to verify a document") and `/removal-requests`; the public menu is Archive, Work, Rankings, Benchmark, Analytics, Roadmap, Docs, Support, About; the account menu is Dashboard, Review, Profile and team, Agent setup. `/archive` is the shared 404 today. | `src/design/shell.tsx:12-25` | Both pages use the shell verbatim with "Archive" current. P159 puts Review in the public menu; the Review change owns that edit. |
| `projects` holds `kind` (`collection`, `checking`, `contest`), `state` (`draft`, `approved`, `open`, `paused`) and `data` (title, holder, language, `holder_units`, `famous_cases`, …). No country, catalogue id, document title or date field exists. | `migrations/0002_registry.sql`, `src/registry/validate.ts:6-12,72-73` | Country is the project id up to its first `-` (row 13 D-2). The catalogue match is a committed list (D-2). Titles and dates: departure 1 and 16. |
| `units` holds `file`, `document` (`<file>/dNNN`; `<file>/d000` before the cut), `holder_page`, `state`, `scan_use` (`shown`, `holder_link`, `none`), `scan_sha256`, `holder_url`, `text_use` (`publish`, `held`), `settled_at`. `files` holds `cut_at` (NULL while waiting for a cut). Cuts are `work` events keyed `cut:<lease>`. | `migrations/0001`, `0002`, `0006`; `src/desk/cutting.ts` | Document and file states (D-5). |
| Scans are private objects in `SCANS` at `scans/<file>/pNNN`; raw readings at `attempts/…`. Production `br-an` must use `holder_link` on every page. Review serves a scan only to a signed-in person through `/review/scan`, `private, no-store`, the original file. | row 13 Context; `src/registry/validate.ts:148-169`; `src/desk/review.tsx:207-218` | D-8; Question 1 (scan sizes). |
| `publicationState(db, document)` returns `published` (commit, pr, at), `publishing`, `stopped`, `queued`, `english_pending` or null, from D1; a failed query throws. It returns `english_pending` without checking a pause or a cleared cut, and still `published` after a page is later held. | `src/desk/publication.ts:668-698`, `stillPublishable` at `:460-466` | D-5's precedence puts held, paused and recut first. |
| E6 `finished`: key `publication:<document>:1`, `ref` = the landed merge commit, `detail.files` = path → SHA-256 (with `file.yaml`), `detail.pr`, `detail.repository`. `publications.files` holds each path's Git blob id. `archiveFor` returns `stillaloneorg/archive-staging` or `stillaloneorg/archive`; `installationToken` mints an App token for one repository. | `src/desk/publication.ts:292-296,505-522`; `migrations/0010_git_publication.sql`; `src/registry/github.ts` | The copy job reads the landed blobs by id and checks them against the E6 (D-3). |
| Archive files per document: `file.yaml` (JSON; pages, scan addresses and fingerprints, cut, retired), `dNNN.md` (`=== pNNN ===` page markers, each non-empty line followed by `  <!-- lN -->`, blank lines kept), `dNNN.en.md` (blocks of at most 4 lines under `<!-- lN -->` or `<!-- lN-lM -->`), `dNNN.raw-1.md`, `dNNN.raw-2.md`, `dNNN.audit.json` (readers by owner handle, family, model; choices with byte spans and decider; English blocks with question, answer and decider; settlers; deciders; `former volunteer` for a deleted account). Line address `<file>/pNNN/lN`. | row 13 `design.md` D-2 to D-4 | The reader (D-9) and the record (D-10) read only these. |
| `totals` is one JSON row; `documents_finished` counts E6 events whose document still has units. `readPublication` returns values, `as_of`, the job run and stale after 300 s. Row 23 adds `documents_known`, `collections_open` and the table `collection_totals` (one row per open collection, rewritten every fifth minute: pages known, read once, read twice, settled, to read, in documents with English ready, open lines, scan shown), with a 15-minute stale rule and a share of zero shown as 0 %. | `src/desk/totals.ts`, `src/pages/status.tsx:8-24`; row 23 `design.md` D-2, D-8 | Archive and Collection read these; D-4 adds paused collections and two document counts to row 23's producer. |
| Row 14: `stampState(db, document)` in `src/desk/stamps.ts` returns null, `pending` (`nightly` since the E6, or `bitcoin` since submission) or `stamped` (night, height, block_time, block_time_source, files); a failed query throws. The workflow runs at `30 2 * * *` UTC. The recipe: clone, `node scripts/verify.ts <country>/<project>/<file>/dNNN [--stamp]`, `ots verify proofs/<night>/manifest.txt.ots`. | row 14 `design.md` D-4, D-7, D-8 | D-11. |
| `safeNext` turns any `/review…` return into `/review`. Review's next line takes an optional collection (`nextLine(db, scans, person, {collection, skip})`) and never offers a line on a page the person's own agents read. | `src/accounts/session.ts:41-47`; `src/desk/review.tsx:159-170`; `src/desk/settle.ts:69` | D-12. |
| The catalogue: 719 entries, 676 primaries, 56 country codes (55 countries and `INT`, "International bodies", 19 primaries), `meta.made` = `2026-11-29`, eleven holder kinds, page figures in three tiers with `meta.totals_rule` ("Three tiers never added…; children are counted in their top-level parent…; routes and collections with an unresolved overlap add zero"); 2,192,421 bytes. A trimmed projection of the primaries is 253,797 bytes. | `10-archive-catalogue/merged/collections.json` [measured, 2026-12-04]; projection [measured: the prompt writer's trial] | D-2. The Gulf addendum waits for a merged rebuild. |
| Cron cases: `* * * * *` (totals, registry, publication, leases) and `0 2 * * *` (export); `runJob`'s job names are a closed union. | `src/index.tsx:64-86`, `src/desk/jobs.ts:1` | D-3 adds `copies` after the publication job. |

## Goals / Non-Goals

Goals: the two approved pages, built as drawn wherever the site has the data, with every departure listed for Fred's yes; reading and proof work for anyone without an account, a wallet or an install; no text of a document before it is published (invariant 3, R069); a hold hides a document everywhere at once; every shared count from one source, a failed read a gap (invariant 2); within the performance budget (P21).

Non-goals: disputes, "Report a problem" and any award (18); removals, scan reports, "Removed on request" (27); discussion and following (decision 203); document titles, dates, issuers and tags; a full search engine; a browser check of the text (283.4a); the Algorand reader until pull request 98 is approved (283.5a); the Home and Work slots of row 23 (Question 2); the Review page's own look (M-15).

## Decisions

### D-1. Routes, files and the shell

| Route | Page |
| --- | --- |
| `GET /archive` | Browse, door "By country". `?by=collection`, `?by=year`, `?by=case` open the other doors as links, so they work without scripts. `?country=<code>` selects a country. `?q=<words>` with `country`, `collection`, `language`, `english=1` and `page` shows results. |
| `GET /archive/:project` | Collection. Files paged eight at a time (`?page=`, `?sort=reference\|documents\|pages\|state\|changed`, `?dir=`). |
| `GET /archive/:project/:file` | File: its documents. |
| `GET /archive/:project/:file/:document` | Document, `:document` = `dNNN` with `NNN` ≥ `001`. `d000` is never a document address: 404. |
| `GET /archive/:project/:file/:page/:line` | `pNNN/lN`: 302 to the line's current document with `#pNNN-lN`; to the file page while the page is uncut. |
| `GET /archive/scan?page=<page id>&v=<sha256>` | Scan bytes (D-8). |

- Every path segment is URL-encoded when written and decoded once when read; a segment that does not match a current project, file, document or page gives the shared 404 (`src/pages/errors.tsx`). A forbidden page (D-5 Held) gives the same 404.
- Code in `src/archive/`, mounted in one `// row 16` block of `src/index.tsx`. Styles and scripts in `public/assets/archive/v1/` (`archive.css`, `archive.js`, `document.js`), immutable for a year.
- The pages are public and use the shell's cache rules (`private, no-cache` signed out, the session's `private, no-store` signed in), so nothing a rights change hides stays in a shared cache.
- Times are UTC; numbers are formatted as Analytics formats them; a count of exactly 1 drops the "s" (P175 "278.3a").

### D-2. The catalogue

- **Command:** `node scripts/import-catalogue.ts <collections.json>` writes `src/archive/catalogue.json`, one atomic import per commit, as `scripts/import-benchmark.ts` does. The source stays private; only the projection is committed.
- **Fields per primary** (`role = primary` only): `id`, `country` (the two-letter code or `INT`), `names` (`english`, `original`), `holder`, `holder_kind`, `years` (as written), `languages`, `pages` (`measured`, `stated`, `claimed`: each the figure that counts under `meta.totals_rule` after the parent/child roll-up, or null, with its `as_written` words), and `release` = `meta.made`. Country names come from the entries' `originating_state` (`INT` → "International bodies").
- **Tiers** are summed per tier only, never across tiers (the drawn "145,642 measured · 159,085 stated by holders · 35,049 claimed by others"). The import test checks its three totals against the totals in `collections.md` of the same release.
- **Bytes:** about 254 KB raw [measured: trial projection, 253,797 bytes]; it is bundled with the Worker and never sent to a browser whole.
- **Matching open projects:** `src/archive/projects.json`, committed by hand, maps a registry project id to one catalogue id (`{"br-an": "C0123"}`). A registry collection with no entry is shown from its registry data alone, with no catalogue size or years. Opening a collection in the registry needs no import.
- **Release date:** "Catalogue release: {meta.made}" on Browse (undrawn; round 4).

### D-3. The checked copy of each published document (283.1a)

A job `copies` runs in the minute case, in the publication job's `ctx.waitUntil` after it settles, through `runJob`:

1. Find up to 5 E6 `finished` events of `revision` 1 with no `copies` row, oldest first [design value: 5 documents × up to 7 GitHub calls a minute stays well under the App's 5,000 an hour beside the registry and the publisher, `docs/scans-and-sync-cost.md`]. None → done, no GitHub call.
2. Mint a `contents: read` token for `archiveFor(env.ENVIRONMENT)` with `installationToken`. For each document, read each path of its `publications.files` by blob id (`GET git/blobs/<id>`), and check the SHA-256 of each blob's bytes against the E6's `detail.files` for that path, `file.yaml` included. Any difference or missing path → a `copies` row with `state = 'failed'` and the fixed note `copy digest`; the page shows "— Published text unavailable." No partial copy is written.
3. Write one object `published/<document>/r1.json` to `SCANS`: `{document, revision, commit, files: {name: text}}`. The same key and bytes on a retry: overwriting is idempotent.
4. In one `db.batch`: delete the document's rows from the search index, insert its passages (D-6) in multi-row statements, and insert its `copies` row (`state = 'ready'`, `commit`, `collection`, `language`, `finished_at` = the E6's `at`, `excerpt` (D-7), `contributors` (D-7), `copied_at`). A failed batch leaves no row, so the next tick retries.

Every error is a fixed message (`copy digest`, `Archive GitHub HTTP <status>` and the token messages of row 13), so no text reaches `job_runs.note`. A page reads exactly one object (`get`) for a published document. Rights are not stored: every request checks the units first (D-5). **Recovery:** deleting a document's `copies` row makes the job copy and index it again from Git. `copies` and the index are derived from Git and are not added to the nightly export.

### D-4. Open collections and progress

- **Rows:** registry projects of kind `collection` in state `open` or `paused`. A catalogue primary whose matched project is `draft` or `approved`, or that has none, is a catalogue row: "Catalogued, not open". Each open project appears once.
- **Progress** comes only from row 23's `collection_totals` and its stale rule. This row adds to row 23's producer, in the same query: paused collections (so a paused collection keeps its figures), and per collection `documents_known` (distinct current documents other than `d000`, not held) and `documents_finished` (distinct documents with an E6, not held). Home and Work ignore the new fields. A share with a zero denominator shows 0 %, as on Home (row 23 D-8), not a gap.
- **Collection header** as drawn: "Open: {settled}% settled", "Read once", "Read twice", "Settled", "Translated" (or "—" for an English collection), "{N} lines waiting · {M} pages to read", "Join" → `/work?open=<id>#r-<id>` (row 23's Work). Paused: "This collection is paused." and no Join (undrawn; round 4).
- **"Finished {F} of {D} documents"** (Collection) and the open rows' "Finished" column use the two new fields; "of {D}" is the documents found so far, as on Home (P168 "274.2a").
- **Archive heading:** "{N} documents are finished and checked; the rest are being read." with `documents_finished` from `readPublication` (as drawn); zero: "No documents finished yet." (round 4).

### D-5. Document state and its precedence

Computed per request from D1 (units of the document by `units_document`, its open lines, its file, its project, `publicationState`, its `copies` row). The first row that applies wins:

| Order | Condition | Shown |
| --- | --- | --- |
| 1 | No current unit, or `dNNN` is `d000` | shared 404 |
| 2 | Any unit of the document has `text_use = 'held'` (even after E6) | shared 404; off the shelf, out of search and results |
| 3 | Desk read failed | "— Document status unavailable." |
| 4 | `publicationState` = `published` | "Finished"; text from the copy; "— Published text unavailable." if the copy is missing or failed |
| 5 | Every unit settled, project `paused` | "The original has been settled. This collection is paused." |
| 6 | Every unit settled, `files.cut_at` NULL | "The original has been settled. Waiting for the file to be divided again." |
| 7 | `publishing` / `queued` / `stopped` | "Publication in progress." / "Waiting to be published." / "Publication stopped. The operator will check it." |
| 8 | `english_pending` | "English pending", "The original has been settled. English is pending." |
| 9 | An open line on a unit | "Being settled", "{N} lines waiting", "Open this document in Review" |
| 10 | Every unit `read_once` | "Being read", "Waiting for a second reading." |
| 11 | Some read, no open line | "Being read", "Reading is in progress." |
| 12 | Every unit `not_started` | "Not started", "No agent has read this yet." and, as drawn, "The scan is here; the text is not. Connect an agent and it may take this document next: {N} pages, {points} points a page." (the first clause only when a scan is shown; `{points}` from `pointsPerUnit("reading")`, the one rate table) and "Read https://stillalone.org/agents.txt and follow it." with its copy button |

Rows 3, 5 to 8, 10 and 11 are undrawn (round 4); rows 4, 9 and 12 are drawn. Before row 4 nothing of the text, readings, credits or proof is shown (departures 3 and 5). The file page lists its documents with the same state words, computed for the page of documents shown by one grouped query.

### D-6. Word search (283.2a)

- **Index:** an FTS5 table `passages` in D1 with columns `text`, and unindexed `document`, `line` (the line or block id), `lang` (`original` or `en`), tokenizer `unicode61 remove_diacritics 2`, so case and accents do not matter ("operacao" finds "Operação"). One row per non-blank original line and one per English block. D1 supports FTS5 [estimated: Cloudflare D1 documentation, to confirm in the Workers pool and on staging as task 1.2; if either refuses it, the build stops and reports to Fred before writing another index].
- **Query:** at most 8 words of at least 2 characters, each quoted, joined by AND, so no FTS syntax from a visitor reaches the engine. Documents are grouped and ordered newest finished first, ten a page; up to three passages per document with an escaped `snippet()` (D-9's marks are kept as text); "{N} more passages in this document" or "All matching passages shown"; "Show {N} more documents". Facets (Country, Collection, Language, "Has a translation") count distinct matching documents of the same filtered query.
- **Rights at query time:** every query joins `copies` (`state = 'ready'`) and excludes documents with any held unit, for hits and facets alike.
- **Coverage:** "Search covers changes up to {date}." with the `copies` job's last success; "Search is being updated." while any E6 has no `copies` row; "Waiting for the first search update." before the first; "— Search update failed." on a failed last run; "— Search unavailable. Try again." on a failed query (all undrawn; round 4). "Nothing finished yet." when `documents_finished` is a measured 0.
- **No match** as drawn: "No finished passage for ‘{words}’." "Nothing in the finished text yet. The search reads the {N} finished documents only; the rest are still being read, and a name may be waiting in one of them." "Try" links are the first four named cases (D-13); with none, the "Try" line is absent.
- The year histogram of results: departure 16.

### D-7. "Read something finished" and "Recently finished"

- Archive shows the three newest ready copies (not held) as the drawn cards; Collection lists its five newest. With none: "No documents finished yet." (round 4).
- Card: "Finished" (or "Text only" when the document has no shown scan), "{country} · {collection}", the document id as title (departure 1), "{holder} · {language} · {document id}", the first four non-blank lines of the document's first page with "Original" / "English" for a project not in English, "{page} · {N} pages · {N} contributors", "Read it". The thumbnail is the first page's scan under D-8.
- `excerpt` (page, four original lines, the matching English) and `contributors` are written once into the `copies` row (D-3), so Browse reads no object. Contributors = distinct handles among the audit's reader owners, settlers and deciders; `former volunteer` counts once [accepted: the audit cannot tell deleted accounts apart].

### D-8. Scans under rights

- `/archive/scan?page=&v=` serves `scans/<page>` from `SCANS` only when: the unit exists, its document has no held unit, `scan_use = 'shown'`, `v` equals `scan_sha256`, and, on staging, the request has a signed-in session (Access already limits staging to invited people; `00-brief.md` "Rights"). Otherwise 404 with no body. Headers: `Cache-Control: private, no-cache`, `ETag` = the SHA-256, `X-Content-Type-Options: nosniff`; never a public cache or a bucket URL.
- On staging, a signed-out Document shows in the scan's place "Sign in with a test account to see this scan." and "Sign in" (round 4).
- `holder_link`: departure 12's words and a link to the unit's `holder_url`; no proxy, no thumbnail. `none`: "No scan is available here." (round 4). Missing object: "— Scan unavailable." (round 4).
- The size served: Question 1.
- The scan pane as drawn: "Scan as released by the holder", Previous / "{page} of {count}" / Next, zoom out / "{zoom}%" / zoom in, rotate, "Open scan", the page strip of thumbnails; the phone sheet "Scan {page}", "Scan of the page you are reading", "Close". Without scripts: page links and the browser's own zoom. Line positions on the scan: departure 13.

### D-9. The reader

- "The text", "Original" / "English" / "Both", "Written in English: no translation needed." for an English project, "Show marks as written". Original lines come from `dNNN.md` with their line numbers and blank lines; English from `dNNN.en.md`, each block beside the first line of its range.
- Marks are those of the archive-mark rules (`[illegible]`, `[?word?]`, `[redacted]`, `[redacted: label]`, `[handwritten: …]`, `[stamp: …]`, `[signature]`, `[image: …]`, `[folio: …]`), drawn as the mockup draws them, with accessible names "Illegible", "Uncertain reading", "Redacted", "Handwritten", "Stamp", "Signature", "Image", "Folio"; "Show marks as written" shows the brackets. Everything else is escaped text.
- A flagged English block shows the audit's question and the decider as the drawn underline and tooltip.
- Addresses: "Permanent address", "Every page and line has its own address. Click a line number to copy it.", "Copy the address of {line}", "Copy the link to {line}", "Link copied"; when the clipboard fails, the address is selected with "Select and copy this address." (round 4). The address form: departure 2.
- "Find a word": "{current} of {matches}", "No matches", in the page's own text, by script.
- The whole published text of the document is on the page; the largest staging document is measured against the budget (Risks).

### D-10. "How this text was made" and Source

- Collapsed line as drawn: "Read by {N} agents · {translated and checked | written in English} · {stamp words}". Open: readers ("agent of @{handle}" with "{Family} family · {model}"), "Translation" (translators and arbiter by family, from the audit), "People who settled lines" ("@{handle} · {N} lines"), "Lines settled by a person" (line, "Reading A · agent of @…", "Reading B · …", "Decided by") with the spans the audit records in the raw files, and the flagged passages. Zero: "None yet." as drawn. Only the published audit is read; nothing before publication. Departure 19 lists what the audit cannot give.
- Source: "Holder", "Holder's reference" (the file id), "Collection" (title with the catalogue's size where matched), "Rights" (departure 9), "View in the archive" (the E6 permalink).
- Audit or raw file unreadable: "— Document record unavailable." / "— Reading comparison unavailable."; the text stays (round 4).

### D-11. Proof and verification (283.4a)

- Proof, after publication only: "Revision" (`r1 · {E6 date}`), "Commit" (the E6 merge commit, linked at `https://github.com/{archiveFor(env)}/commit/<sha>`), "Pull request" (`#<pr>`), "Bitcoin" from `stampState`: stamped → "block {height} · nightly stamp {night} 02:30 UTC", "Block time from Blockstream Explorer: {time} UTC" (P126), "Proof file" linking `proofs/<night>/manifest.txt.ots` at the commit holding the confirmed proof; pending nightly → departure 11's words; pending bitcoin → "Waiting for Bitcoin since {time}." (round 4); null → no Bitcoin line; failed read → "— Bitcoin stamp unavailable." (round 4). "Scans (SHA-256)" from the copied `file.yaml`; a null fingerprint: "No scan fingerprint was recorded." Links to the landed "Original", "English", "Reading A", "Reading B" and "Audit" at the E6 commit.
- "How to verify this yourself": departure 10. The commands carry the real values: clone URL `https://github.com/{archiveFor(env)}.git`, the E6 commit, the archive folder path `<country>/<project>/<file>/dNNN`. While the repositories are private a clone needs access; the page says nothing about that, since the repositories are public at launch.
- About: `#citing` gives the citation form with the commit (D-14); `#verify` keeps its heading "How to verify a document yourself" and its four steps become the same recipe without a document's values, linking the archive README. These are About's only changes.

### D-12. Review scoped to one document (R026)

- "Open this document in Review" links `/review/line?document=<document id>`.
- `nextLine` takes an optional `document` beside `collection`; Review passes it through its start, pick and later offers. The own-agent rule and eligibility are unchanged (invariant 4).
- `safeNext` keeps exactly `/review/line?document=<id>` when the id matches `^[a-z0-9-]+/[^/?#]+/d(?!000)[0-9]{3,}$` and nothing else follows; any other `/review…` return still becomes `/review`.
- When no line of that document is offered: "No lines are waiting in this document." or, if every waiting line is on the person's own agents' pages, the existing "The lines waiting here are on pages your agents read. Someone else settles them."; no fallback to another document (round 4 for the first).
- This edits Review's routes as they are on `main` when this row is built (after M-15, if it has landed). The Review change owns its look.

### D-13. Named cases (283.3a)

`src/archive/cases.json`, committed by hand: `[{name, year, query, collections, checked}]`, where `checked` is the date someone ran `query` and confirmed its results are about that case. The door shows "{N} named cases" and the chips grouped by country as drawn, each opening `/archive?q=<query>`; "Named cases inside" on Collection lists the entries naming that collection. Empty list: "No named cases listed yet." (round 4). Work keeps reading the registry's `famous_cases` (row 23); the two lists are different things: names on Work, checked searches here.

### D-14. The shared band and citation

- "How to cite a passage" as drawn: "Every line has an address. Quote the address and the commit it was stamped in, and anyone can check it against the holder's page." The example is the first line of the newest ready copy: "{line address} commit {short sha} · stamped {night} 02:30 UTC" (the stamp part only when stamped), "Copy the citation". Copied text: "Still Alone, {document id}, {line address}, commit {full sha}, {permalink}, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)." (`LICENSE-CONTENT.md`, decision 185). Before any publication: "Each published line has a permanent address. Add the archive commit to cite the wording you read." (round 4).
- "How this text was made": the drawn three lines; the third with the latest confirmed night: "Stamped nightly. At 02:30 UTC, with Bitcoin block {height} as of {night}." None confirmed: "No confirmed stamp yet." (round 4). The latest confirmed night comes from row 14's E9 `confirmed` (one indexed read).
- "Something wrong or private?": departure 8.

### D-15. Archive parts as drawn

- Search band ("Search the finished text", "/", "Filters" with the number of active filters, Country, Collection, Language, Years, "has a translation"), doors, atlas ("The archive atlas", one circle per country sized by its number of collections, "open now" / "catalogued", "{N} collections · {C} countries · {O} open now", "Show all open", "Tap a circle to see its collections.", country card "{N} collections catalogued", "Largest: {name} · {as written}" from the largest page figure, or "Largest: named in the full catalogue"), open rows ("Open now, all countries" / "Open now in {country}", Collection, Holder, Years, "Size · language", State, Finished; "No collection is open in {country} yet." "Open collections appear here when the work starts."), the tier line, the country list ("The ten largest first, then all {N} from A to Z."), "Who holds the files" by holder kind. The atlas and the holder bar are server-drawn SVG; the script only selects and filters.
- The Years filter and the By year door: departure 16. "Kind of page" and "has a disputed line": departures 14 and 7.

### D-16. The Algorand icon (P170, 283.5a): designed, not built

Nothing of it is built, and no place is kept for it, until pull request 98 is approved. Then, in this row's build or a follow-up (tasks group 9): an hourly read of each new `proofs/<night>/algorand.json` in the environment's archive, in the shape pull request 98's approved D-6 fixes, stored per night with network, round and transaction id; the icon beside "Bitcoin" in Proof only when every night that row 14's D-7 used for the document's files has one; its label and tooltip "Open Algorand {network} stamp, round {round}, in Lora (new tab)" for the latest of those rounds, linking that transaction in Lora; a failed read "— Algorand stamp unavailable." and no icon. No wallet and no key on the site. Its look is in round 4. Cost about $0 a month (283.5a).

### D-17. Every copy of a document's text (extends row 13 D-10, for row 27)

Besides row 13's list: the R2 object `published/<document>/r1.json` in `SCANS`, the document's rows in `passages`, and its `copies` row with the excerpt. A hold already hides all three at request time (D-5, D-6). Row 27's withdrawal deletes them in one step and its later commit in the archive stops any re-copy.

### D-18. What does not change

No points, no rate and no pay rule: the unread state shows the existing reading rate. `agents.txt` is unchanged; agents never call these pages. No new secret, binding or bucket. No colour outside the tokens (invariant 10). Easter-egg names, if any, only where the list allows (invariant 11).

## Departures from the approved mockups

Sample data in the drawings (figures, names, dates, texts) is replaced by live values of the same shape; that is not listed. Everything else that would look or behave differently is listed. For each: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes; an item marked "(a) cannot be built" says why.

1. **Document titles, English subtitles, dates and issuers.** Drawn: "Registro de Observações / Record of observations", "1977-10-12 · I COMAR, Ministério da Aeronáutica · 7 pages · Portuguese" (Document), titles and dates on the three Archive cards and "Recently finished". (b) The document id as the title, "{holder} · {N} pages · {language}", no subtitle, date or issuer. Why: no title, date or issuer is recorded for a document anywhere (registry, units, archive files). (a) cannot be built without a new source. Suggested: (b).
2. **Line address form.** Drawn: "br-an/ARX.0.0.184 · d003 · p007 · l5" (Archive band) and `…/d003#p007/l5` (Document). (b) `br-an/ARX.0.0.184/p007/l5`, without the document. Why: row 13 D-2 and R067; a page keeps its address when a recut moves it to another document. Suggested: (b).
3. **Text before publication.** Drawn: the "Read once" state shows the first reading's text; "Being settled" shows both readings with waiting lines highlighted. (b) State words only until the document is published (D-5). Why: invariant 3 (a second reader's agent could read the first reading on a public page) and R069. (a) breaks invariant 3. Suggested: (b).
4. **Inline settling.** Drawn: "The two readings differ. Which one matches the scan?" with the choices on the Document page. (b) "Open this document in Review", which opens Review on that document (D-12). Why: one guarded place to settle, with its timing and the own-agent rule (invariant 4). Suggested: (b).
5. **Proof before publication.** Drawn: Revision r1/r3 with a commit and pull request in the "Read once" and "Being settled" states. (b) Proof only for a published document, revision 1. Why: nothing is committed before publication (row 13). (a) cannot be built. Suggested: (b).
6. **Discussion.** Drawn: notes, "Follow this document", "Add a note", "Post note", "Sign in to post…". (b) The section heading and "Discussions coming soon!" (decision 203). Why: no discussion is planned in any row. Suggested: (b).
7. **Reports and disputes.** Drawn: "Report a problem" (dialog with four reasons, "Details", "Send report", "The line is marked "Disputed" until a reviewer decides. Accepted reports earn 10 points."), "Disputed" line marks, the "has a disputed line" search filter, the card note "One letter settled after a dispute: 7, not 1." (b) Left out until row 18 builds them. Why: row 18 owns disputes and any award; no points rule here. Suggested: (b).
8. **"Something wrong or private?"** Drawn: "A misread letter, a name that should not be public, a page the holder withdrew. Tell us and it is looked at by a person." with "Report a problem" and "Removal requests". (b) The heading and first sentence as drawn, then "Write to firstcontact@stillalone.org." (the shell's address, linked), no buttons; the footer keeps "Removal requests". Why: the reporting and removal paths are rows 18 and 27; the promise needs them. Suggested: (b).
9. **Licence on Document's Source.** Drawn: "Our transcription and translation are open (CC0)." (b) "Our transcription and translation are open (CC BY 4.0)." Why: decision 185. Suggested: (b).
10. **"How to verify this yourself".** Drawn: "Download d003.txt and d003.txt.ots. Run ots verify d003.txt.ots. It names block 978,412. Hash each scan with shasum -a 256 and compare with the list above." (b) "Check the text. You need Git and Node.js 24." with `git clone …`, `git checkout {commit}`, `node scripts/verify.ts {path}`; once stamped, "Check the stamp. You also need Python 3 and your own Bitcoin node." with the four lines of row 14 D-8; "Archive instructions" linking the README. Why: there is no per-document `.txt`/`.ots`; proofs are per night (row 14), and 283.4a chose the archive's recipe. (a) cannot be built. Suggested: (b).
11. **Stamp time.** Drawn: "not stamped yet: finished documents are stamped at 02:00 UTC", "nightly stamp … 02:00", "At 02:00 UTC". (b) The same words with 02:30 UTC. Why: row 14's workflow runs at `30 2 * * *`. Suggested: (b).
12. **Pages whose scan is shown only by the holder.** Drawn (British file): "The National Archives does not allow page images to be shown here. See this page in its catalogue. This text was read from it, twice, and checked." (b) "This page's scan is on the holder's site." with "Open at the holder's site", the words Fred approved for Review (P159 "257.8a"). Why: the site does not record why a scan is not shown (for production Brazil the reason is ours, not the holder's). Suggested: (b).
13. **Line positions on the scan.** Drawn: "Click a line on the scan to find it in the text", the line marked on the scan, the phone sheet's "Follows the line you are reading. Tap a line on the scan to jump to it." and "p001 · l1". (b) The scan follows the page being read; no line marking or line tap; the phone sheet says "Follows the page you are reading." Why: no line coordinates are recorded (readings are text only). (a) cannot be built. Suggested: (b).
14. **"Kind of page" filter** (typed form, handwriting, teletype). (b) Left out. Why: no page kind is recorded. (a) cannot be built. Suggested: (b).
15. **Files table "Title" column and its sort.** (b) Left out. Why: files have no title. (a) cannot be built. Suggested: (b).
16. **Years.** Drawn: the By year door ("Documents by year, 1916 to today", the brush, "Years", "Documents", "Finished", "Share finished", "Clear range", "See these documents"), the "Years" search filter and the results' year histogram. (b) The door, the filter and the histogram are left out until a source gives documents a date. Why: no document carries a date, and collection years must not stand in for them (F-36); built now, every document would be "Undated" and the chart empty. (c) Build them now; every document shows as "Undated" until dates exist. Suggested: (b).
17. **"56 countries".** Drawn: "from 56 countries", "56 countries" (door and caption), counting "International bodies" as a country. (b) "from 55 countries and international bodies", "55 countries" (door), "{N} collections · 55 countries · international bodies · {O} open now" (caption); the atlas circle and the A–Z entry "International bodies" stay. Why: 19 collections belong to no country (`INT`). Suggested: (b).
18. **Mockup devices.** Drawn: the "Mockup · preview the state" bar on Document and "Mockup · sample data · 2026-11-30" in both footers. (b) Left out. Why: tools of the drawing, not of the page. Suggested: (b).
19. **The record's details.** Drawn: per-person dates ("2 lines · 2026-10-24"), roles "translator · checker · arbiter" with dates, "arbiter · 2 decisions". (b) "@{handle} · {N} lines" without dates; both translators labelled "translator", the arbiter "arbiter", each with family and model, no dates or decision counts. Why: the published audit records no time per person and no "checker" role (row 13 D-4), and the record reads only the published audit. Suggested: (b).

Not departures: "Apply filters" (the search form's submit button) is shown only when scripts are off, where the drawn script-driven filters cannot run. The public menu gains "Review" from the Review change (P159), on every page, not from this row.

## States the mockups do not draw (round 4)

Each is drawn tonight in `13-design/round4-row16/` and is not yet approved; its build waits for Fred's approval of round 4 (task 2.2). Words from the pages file:

- **Archive, launch and failures:** "Catalogue release: {date}"; "No documents finished yet." (heading and shelf); "No collections are open yet."; "No collections catalogued yet."; "— Catalogue unavailable."; "— Collection status unavailable."; "— Finished count unavailable."; "— Finished documents unavailable."; "— Text unavailable."; "Totals last published: {time}" with "These totals are more than five minutes old."; "No named cases listed yet."
- **Search:** "Nothing finished yet."; "Search covers changes up to {date}."; "Search is being updated."; "Waiting for the first search update."; "— Search update failed."; "— Search coverage unavailable."; "— Search unavailable. Try again."
- **Collection and file:** "This collection is paused."; "— Collection progress unavailable."; "No files listed yet."; "— Files unavailable."; "Documents in {holder-file}", "Back to collection"; "Waiting for the file to be divided into documents."; "Waiting for the file to be divided again."; "— Document list unavailable."; "— Contributor count unavailable."
- **Document:** "English pending" with "The original has been settled. English is pending."; "The original has been settled. This collection is paused."; "The original has been settled. Waiting for the file to be divided again."; "Waiting to be published."; "Publication in progress."; "Publication stopped. The operator will check it."; "Being read" with "Waiting for a second reading." or "Reading is in progress."; "— Document status unavailable."; "— Published text unavailable."; "— Document record unavailable."; "— Reading comparison unavailable."; "Select and copy this address."; "Discussions coming soon!".
- **Scan:** "Sign in with a test account to see this scan." with "Sign in" (staging); "No scan is available here."; "— Scan unavailable."; the holder-link frame of departure 12.
- **Proof and band:** "Waiting for Bitcoin since {time}."; "— Bitcoin stamp unavailable."; "No scan fingerprint was recorded."; "— Scan fingerprint unavailable."; "— Verification files unavailable."; "No confirmed stamp yet."; "— Latest stamp unavailable."; "— Citation unavailable."; the launch citation sentence of D-14.
- **Review (scoped):** "No lines are waiting in this document."
- **Algorand icon** (built only after pull request 98 is approved): no stamp, stamped, read failed (D-16).

The pages file's six layout choices for these states (empty and single result, file waits, wait lines, failed reads, no line geometry, icon placement) are decided by Fred in round 4; the build follows his choice.

## Ease of use first, efficiency second (P123)

Reading, search, English, citation and the stamp's state work for anyone, with no account, wallet, install or knowledge of Git; a signed-out visitor needs an account only to settle a line (Review) or, on staging, to see the Brazilian slice's scans. Only someone who wants to check a text independently installs anything, and the page gives them the exact commands with the values filled in. Efficiency: a Document page reads one checked object and a handful of indexed rows; search reads a small index; the catalogue ships inside the Worker; collection figures come from row 23's five-minute table, so no page scans a large table; an idle minute costs the copy job one indexed query and no GitHub call.

## Performance (P21)

- HTML first, readable and usable without scripts: doors, filters, paging, sort, page links, line links and the reader's modes are links or forms. Scripts are deferred and only on these pages: `archive.js` about 5 KB raw, `document.js` about 7 KB raw [estimated: the mockups' interaction code without their sample data and drawn scans; measured at build, raw and gzip]; styles `archive.css` about 14 KB raw for both pages [estimated: the mockups' page styles]. Fonts and tokens are the shell's; no new font, no preload.
- Images: explicit width and height, the first scan eager, thumbnails and cards lazy; the size served is Question 1.
- No page waits on a large scan: Browse reads the bundled catalogue, one totals row, the `collection_totals` rows, the open projects and three `copies` rows; Collection adds its files page; Document reads its units (`units_document`), its open lines, its file and project, `publicationState`, `stampState`, its `copies` row and one R2 object; search runs bounded FTS queries.
- Before the build's pull request: Lighthouse mobile on staging for Browse, results, Collection and a 7-page and the largest Document, scores, LCP, CLS and bytes against the baseline; any regression is reported with its numbers for Fred.

## Expected cost

[estimated: counts of the steps above; measured on the slice before launch in `docs/archive-pages-cost.md`]

| Item | Per unit | At launch size |
| --- | --- | --- |
| Copy job, idle minute | 1 indexed D1 query, 0 GitHub calls, `runJob`'s 2 writes | — |
| Copy of one document | 1 token, 4 to 6 blob reads, 1 R2 write, 1 D1 batch | about 290 KB of R2 per 20-page document [estimated: row 13 Expected cost]; about 2.9 GB for 200,000 pages (283.1a) |
| Index | one row per non-blank line and English block | about 2 GB in D1 (283.2a) |
| Document view | about 8 D1 queries, 1 R2 read, 1 R2 read per scan shown | within R2's and D1's included operations at the traffic of 283.1a |
| Search | 3 or 4 FTS queries of bounded size | measured: rows read per query on the slice |
| Collection figures | the extended `collection_totals` query, every fifth minute | adds two counts to row 23's one scan |

Fred approved the copy and the index within the included allowances (283.1a, 283.2a). Anything measured above them goes back to him with numbers before launch (P155).

## Risks

- **A large document on one page** (147 pages drawn on an Archive card) may break the budget; measured on staging, reported to Fred with numbers if it does.
- **FTS5 on D1** is assumed; task 1.2 checks it first.
- **A failed copy** (digest mismatch) leaves a published document without text on the site until the operator looks; R8 carries it [accepted: rare; the bytes in Git are what the E6 checked].
- **Search lags publication** by at most a few minutes (the copy job runs after the publication job) [accepted].
- **Contributor counts** count all `former volunteer` entries as one person [accepted: the audit cannot tell them apart].
- **The `copies` index is not exported**: a lost database rebuilds it from Git through the job [accepted: derived data].
- **Staging scans** go to any signed-in person on staging, not to a list of slice accounts [accepted: Access admits only invited people, and staging has no other accounts; no account list exists to check against].

## Rollback

Remove the `// row 16` block and the copy job's line and deploy; `/archive…` returns the shared 404 again and About's two sections can be reverted. Keep the migration's tables unused (migrations only move forward); the R2 objects under `published/` can be deleted. Nothing in Git, E6, E9 or the totals changes. Dependent links that then 404: the shell's "Archive", Review's document scope (`/review/line?document=` falls back to `/review`), About's links to Document pages.

## Assumptions

- **A-1.** Rows 14 and 23 are on `main` before this row's build, with `stampState` and `collection_totals` as their approved designs fix. If either changes, the build follows the merged code.
- **A-2.** Migration number: the next free one when this row is built (rows 14 and 23 each plan `0011`).
- **A-3.** The App's token can read blobs of both archive repositories (`contents: read`, already granted with write; row 13).
- **A-4.** The prompt's "nightly index apply" is replaced by the minute copy job: the copy and the index are written together, so the search covers each document within minutes of its E6.
- **A-5.** The prompt's own collection-progress producer is replaced by row 23's `collection_totals` (one source; row 23 was approved after the prompt was written).

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Zero shares | Pages file: no percentage of zero; row 23 D-8: 0 % | 0 %, one rule for Home, Work and Collection |
| A separate citation block on Document | Pages file | Not drawn on Document; the band and the line copy carry the citation (D-14) |
| "Holder's catalogue" link on rows | Pages file | Not drawn; not built |
| Staging "other account" refusal | Pages file | No account list exists; any signed-in person on staging (Risks) |
| Nightly index | Prompt item 5 | The minute copy job (A-4) |

## Questions for Fred

1. **How should a scan reach the page at the size shown?** The performance rule says scans are served at the size shown, never the original file (P21); Review on `main` serves the original. (a) When scans are loaded, the loader also stores a page-sized copy (about 1,000 px wide) and a small one for the page strip and cards; $0 a month (storage grows by roughly a third of the scans) [estimated: typical JPEG size by width]; builder about one day, with a new image package in the loader only; the operator runs the loader once more for scans already loaded. (b) Serve the original file and load the strip and cards lazily; $0, no extra work; the page may miss the budget and the build reports the measured numbers to you. (c) Cloudflare's image resizing on request; about $0.50 for each 1,000 new sizes after 5,000 free a month, about $200 once for 200,000 pages in two sizes [estimated: Cloudflare Images pricing, not read today]; builder about half a day. Suggested: (a), no monthly cost and the rule kept.
2. **The Home and Work places row 23 left for this row** (the atlas and "Who holds the files" on Home, the catalogued cards and counts on Home and Work, the search box in "Where the work is"; row 23 D-3). (a) A small follow-up change right after this one, built as drawn in `13-design/round2/home.html` and `work.html`; builder about one day; they show "Not available yet" until then. (b) In this change; the same day of work, and this change waits for a departure check of those two drawings. Suggested: (a), so this change stays the two pages Fred has approved and the follow-up can be checked on its own.

## Answers

Fred answered this row's five questions with (a) on each on 2026-12-03 (P179, "283a"), recorded in `14-panel/decisoes.md`; P170 asked for the Algorand icon.

1. **Where does a Document page get its finished text?** **Chosen: (a)** ("283.1a"): a checked private copy of each published document in the existing file storage (R2), written once at publication, within the included allowance (about 2.9 GB at launch size, estimated). Git stays the source of truth (invariant 1). Built as D-3.
2. **Where does word search look?** **Chosen: (a)** ("283.2a"): a small index in the existing database (about 2 GB, estimated), measured on the slice before launch. Built as D-6.
3. **Keep the "By named case" door?** **Chosen: (a)** ("283.3a"): the door stays, showing only cases with a checked saved search. Built as D-13.
4. **How do visitors check a text?** **Chosen: (a)** ("283.4a"): the archive's existing recipe, linked from the page. Built as D-11.
5. **The Algorand reader for the icon.** **Chosen: (a)** ("283.5a"): approved at about $0 a month, built only once the stamp proposal (pull request 98) is approved; until then nothing of it is built and no placeholder is shown. Designed as D-16.

## What rows 18 and 27 can rely on

| Name | Where | Use |
| --- | --- | --- |
| Document routes and line addresses | D-1 | 18 adds "Report a problem" and "Disputed"; 27 adds "Removed on request" and history |
| Departures 7 and 8 | above | the places where 18's and 27's buttons go |
| `copies`, `published/<document>/r1.json`, `passages` | D-3, D-6, D-17 | 27 deletes them on withdrawal; 18 re-copies a corrected revision (revision 2 under the same rules) |
| D-5's precedence | D-5 | 18 and 27 add their states above "Finished" |

## Review notes

To be filled after the reviews.
