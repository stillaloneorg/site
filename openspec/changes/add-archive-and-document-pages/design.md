## Context

Row 16 builds the Archive and Document pages of the approved mockups `13-design/round2/archive.html` (Browse B, country list A) and `13-design/round2/document.html` (Document A) (repo copies in `docs/mockups/`). Facts were read on `main` at `1fd5b20` (rows 01 to 13, 17, 19, 22, 24, 25, 26, 33), on the approved designs of rows 14 (`origin/feat/add-nightly-stamp`, `16f83b5`) and 23 (`origin/feat/add-home-and-work--proposal`, `8c2211a`), on `match-review-mockup` (M-15) and on the unapproved `add-algorand-stamp` (pull request 98). Planning sources: `12-plan/16-prompt-add-archive-and-document-pages.md` and its pages file (`14-panel/prompts/review-fixes/orch-prompts-a.pages-16.md`, "the pages file"); where they and the code differ, the code wins and the difference is an assumption (A-n). Where the pages file's words and the mockup's differ, the mockup's win.

| Fact | Where | Consequence here |
| --- | --- | --- |
| The shell names `/archive`, `/about#verify` ("How to verify a document") and `/removal-requests`; its footer has more links than the mockups' footers. `/archive` is the shared 404 today. | `src/design/shell.tsx:12-25,99-115` | Both pages use the shell verbatim with "Archive" current (departure 20). P159 puts Review in the public menu; the Review change owns that edit. |
| The consent middleware sets `private, no-cache` only when a measurement ID is configured (both are empty) and only on HTML; a signed-in request ends with the session's `private, no-store`. | `src/tracking/consent.tsx:150-160`, `wrangler.jsonc:18,41`, `src/accounts/session.ts:108-110` | Every route of this row sets its own header (D-1). |
| `projects` holds `kind`, `state` (`draft`, `approved`, `open`, `paused`) and `data` (title, holder, language, `holder_units`, `famous_cases`, …). No country, catalogue id, document title or date exists anywhere. Project ids are `[a-z0-9-]+`. | `migrations/0002_registry.sql`, `src/registry/validate.ts:6-12,72-73` | Country = project id up to its first `-` (row 13 D-2); catalogue match by a committed list (D-2); titles and dates: departures 1 and 16. |
| `units` holds `file`, `document` (`<file>/dNNN`, `<file>/d000` before the cut), `holder_page`, `state`, `scan_use`, `scan_sha256`, `holder_url`, `text_use`, `settled_at`; `files.cut_at` is NULL while a file waits for a cut. A recut cannot retire a document holding a settled page. | `migrations/0001`, `0002`, `0006`; `src/desk/cutting.ts:103-126` | D-5. |
| Scans are private in `SCANS` at `scans/<file>/pNNN` with `customMetadata.sha256`. `/review/scan` serves one to any signed-in person on staging after checking that metadata, `private, no-store`, the original file. | `src/desk/review.tsx:207-218` | D-8 follows the same checks; Question 1 (size). |
| `publicationState(db, document)` returns `published`, `publishing`, `stopped`, `queued`, `english_pending` or null; a failed query throws. It returns `english_pending` without checking a pause or a cleared cut, and `published` after a page is later held. | `src/desk/publication.ts:460-466,668-698` | D-5's order. |
| E6 `finished`: key `publication:<document>:1`, `ref` = merge commit, `detail.files` = path → SHA-256 of the file bytes (with `file.yaml`, which lists every page of the holder file). `publications.files` is `{path: {blob, sha256}}`, the blob id being Git's SHA-1 of the object. `installationToken(env, repository, {contents, pull_requests}, "Registry" \| "Archive", fetchFn)`; `archiveFor(environment string)`. The registry client decodes a blob from base64. | `src/desk/publication.ts:133-137,274-277,292-296,468-475,516-529`; `src/registry/github.ts:48-64,149-152` | D-3. |
| The publication job runs in the `.finally` of the registry sync's `ctx.waitUntil` in the minute case. | `src/index.tsx:64-83` | The copy job chains on the same `.finally`, after publication. |
| `documents_finished` counts every E6 whose document still has units, held or not. `readPublication` returns values, `as_of`, the run and `fataMorgana` (stale after 300 s). | `src/desk/totals.ts:15-16`, `src/pages/status.tsx:8-24` | D-4 excludes held documents at the source. |
| Row 23 adds `documents_known` (all current documents, held included), `collections_open`, and `collection_totals`: one row per open collection, every fifth minute, page counts in one `GROUP BY collection` over pages not held, open lines joined separately, gap when missing or older than 15 minutes, a share of zero shown as 0 %. Home and Work read the rows of open projects. | row 23 `design.md` D-2, D-8 | D-4 adds separate aggregates and paused rows. |
| Row 14: `stampState(db, document)` returns null, `{pending, reason: nightly \| bitcoin, since}` or `{stamped, night, height, block_time, block_time_source, files}`; E9 `confirmed` has `ref` = the head holding the confirmed proof. The workflow runs at `30 2 * * *` UTC. The stamp check runs at a commit holding the confirmed proofs and prints each `ots verify` command. | row 14 `design.md` D-4, D-6 to D-8 | D-11. |
| `safeNext` turns any `/review…` return into `/review` before its other rules; other unknown targets go to `/`. Review carries the collection through `lineUrl` (`collection`, `sitting`, `skip`) and `nextLine(db, scans, person, {collection, skip})`, which never offers a line on a page the person's own agents read. | `src/accounts/session.ts:41-59`; `src/desk/review.tsx:36-39,159-185`; `src/desk/settle.ts:69` | D-12. |
| The catalogue: 719 entries, 676 primaries, 56 country codes (55 countries and `INT`, 19 primaries), `meta.made` `2026-11-29`, eleven holder kinds, page figures by tier with `counts_under_rule` and `meta.totals_rule`; `originating_state` mixes names and codes; 2,192,421 bytes. A trimmed projection of the primaries is 253,797 bytes. | `10-archive-catalogue/merged/collections.json` [measured, 2026-12-04]; projection [measured: the prompt writer's trial] | D-2. The Gulf addendum waits for a merged rebuild. |

## Goals / Non-Goals

Goals: the two approved pages, built as drawn wherever the site has the data, with every departure listed for Fred's yes; reading and proof for anyone without an account, a wallet or an install; no text, reader or proof of a document before it is published (invariant 3, R069); a hold hides a document everywhere at once; one source per shared count and a failed read shown as a gap (invariant 2); within the performance budget (P21).

Non-goals: disputes, "Report a problem" and any award (18); removals, scan reports, "Removed on request" (27); discussion and following (decision 203); document titles, dates, issuers, tags; a full search engine; a browser check of the text (283.4a); the Algorand reader until pull request 98 is approved (283.5a); the Home and Work slots of row 23 (Question 2); the Review page's own look and signed-out view (M-15, P159).

## Decisions

### D-1. Routes, files and caching

| Route | Page |
| --- | --- |
| `GET /archive` | Browse, door "By country". `?by=collection` and `?by=case` open the other doors as links (no scripts needed). `?country=<code>` selects a country. `?q=<words>` with `country`, `collection`, `language`, `english=1` and `page` shows results. |
| `GET /archive/_scan?page=<page id>&v=<sha256>` | Scan bytes (D-8). Registered first; `_` cannot start a project id. |
| `GET /archive/:project` | Collection. Files eight at a time with `?page=` and `?dir=` (sorted by file reference; departure 29). |
| `GET /archive/:project/:file` | File: its documents (held documents left out). |
| `GET /archive/:project/:file/:document` | Document, `dNNN` with `NNN` ≥ `001`; `d000` is never a document address. |
| `GET /archive/:project/:file/:page/:line` | `pNNN` and `lN` (N ≥ 1): 302 to the page's current document with `#pNNN-lN`, or to the file page while the page is in `d000`. For a published document a line beyond the page's last line is 404; before publication the line number is not checked (nothing about the text is shown). |

- **One guard for every `/archive/:project/…` route and for `_scan`:** the project must be of kind `collection` in state `open` or `paused`; otherwise 404. The registry syncs page lists of draft and approved projects too (`src/registry/sync.ts:113`), so nothing of a collection is shown, scans included, before it opens.
- A segment that matches no current project, file, document or page gives the shared 404 (`src/pages/errors.tsx`); so does a held document (D-5). Segments are URL-encoded when written and decoded once when read.
- Code in `src/archive/`, mounted in one `// row 16` block of `src/index.tsx`; styles and scripts in `public/assets/archive/v1/` (`archive.css`, `archive.js`, `document.js`), immutable for a year.
- Caching: every route of this row sets `Cache-Control: private, no-cache` itself; the session middleware turns a signed-in response into `private, no-store`. No route sets a public cache, so no shared cache holds a page a hold must hide.
- File table columns as drawn: "File reference", "Documents" (current documents other than `d000`), "Pages", "State" (the drawn settled share, or "—" when no page is read), "Last change" (latest of `files.opened_at`, `files.cut_at` or the time of the file's last `cut:<lease>` event when `cut_at` is NULL, and the file's units' `changed_at`); one grouped query per page of eight.
- Times UTC; numbers as Analytics formats them; a count of exactly 1 drops the "s" (P175 "278.3a").

### D-2. The catalogue

- **Command:** `node scripts/import-catalogue.ts <collections.json>` writes `src/archive/catalogue.json`, one atomic import per commit, as `scripts/import-benchmark.ts` does. The source stays private; the import records its SHA-256 and `meta.made`, so the release is pinned.
- **Fields per primary** (`role = primary`): `id`, `country` (the two-letter code or `INT`), `names.english`, `names.original`, `holder`, `holder_kind`, `access`, `years` (as written), `languages`, `landing` (only an `https://` address without user name or password, else null), and `pages.measured`, `pages.stated`, `pages.claimed`, each `{value, as_written}` or null. Country names come from a code table in the importer (`INT` → "International bodies"), not from `originating_state`.
- **Tiers:** the importer applies `meta.totals_rule` before trimming: only figures with `counts_under_rule`, children counted in their top-level parent per tier (the larger of the parent's own figure and the children's sum, except collections in `rollup_own_only`), routes and unresolved overlaps adding zero, so no page is counted twice. Tiers are never added together. The import test checks the three tier totals against the totals of `collections.md` of the same release.
- **Holder kinds:** the eleven kinds map onto the drawn nine labels of "Who holds the files" by a table in the importer (the two kinds the drawing does not name go to its "Other or unknown" segment).
- **Bytes:** about 254 KB raw [measured: trial projection, 253,797 bytes], bundled with the Worker, never sent to a browser whole.
- **Matching:** `src/archive/projects.json`, committed by hand, maps a registry project id to one catalogue id. A registry collection with no entry shows its registry data alone. Opening a collection needs no import.

### D-3. The checked copy of each published document (283.1a)

A job `copies`, through `runJob`, chained on the same `.finally` as the publication job in the minute case, after it.

1. **Claim.** Pick up to 5 E6 events of revision 1 with an id above the highest E6 id in `copies`, oldest first, plus any `copying` row claimed more than 10 minutes ago (both indexed reads, so an idle minute reads a row or two however many documents are published) [design value: 5 documents × up to 7 GitHub calls a minute stays under the App's 5,000 calls an hour beside the registry and the publisher, `docs/scans-and-sync-cost.md`], and claim each with `INSERT … ON CONFLICT (document, revision) DO UPDATE … WHERE state = 'copying' AND claimed_at < ?` (`state = 'copying'`, `event` = the E6 id, `claimed_at`, `attempts + 1`); only a claim that changed a row proceeds. None → done, no GitHub call. Overlapping runs claim different documents.
2. **Read and check.** One token: `installationToken(env, archiveFor(env.ENVIRONMENT), {contents: "read", pull_requests: "read"}, "Archive")`. For each path of the document's `publications.files`, `GET git/blobs/<blob>`, decode the base64 as the registry client does, and hash the decoded bytes with SHA-256. The set of paths must equal the E6's `detail.files` keys and each digest its value, `file.yaml` included (the historical blob, so a sibling's later `file.yaml` does not matter). A difference → `state = 'failed'`, note `copy digest`: permanent, the operator looks (Risks). A GitHub or R2 error releases nothing; the claim expires and a later tick retries.
3. **Write.** One object `published/<document>/r1.json` in `SCANS`: `{document, revision, commit, files: {name: text}}`; the same key and bytes on a retry.
4. **Make visible.** One `db.batch`: delete the document's `passages` rows, insert its passages (D-6) with `INSERT … SELECT … FROM json_each(?)`, one JSON parameter per chunk of about 80 KB (so a 147-page document needs a handful of statements, not hundreds), and set the row to `state = 'ready'` with `commit`, `collection`, `country`, `language`, `english` (an English file exists), `finished_at` (the E6's `at`), `excerpt` and `contributors` (D-7), `copied_at`. Every reader requires `state = 'ready'`, so a document is visible only after this batch. A batch failing three times sets `failed`, note `copy write`, so one document cannot block the queue. Rows written: one FTS row per non-blank line and English block, about 4 million at launch size, as 283.2a assumed, written once per document [estimated: row 13 Expected cost line counts]; FTS5 also writes its own index rows, measured on the slice. Subrequests: 5 documents add about 36 to the tick (1 token and up to 7 blob reads each), beside row 13's "well under 100" (`docs/git-publication-cost.md:32`).

Errors are fixed messages (`copy digest`, `copy write`, and row 13's `Archive GitHub HTTP <status>` and token messages), so no text reaches `job_runs.note`. A Document page reads exactly one object for a published document; rights are checked on every request (D-5), never stored. **Recovery:** setting a document's row back to `copying` with an old `claimed_at` (or deleting it) copies and indexes it again from Git. The copy needs the E6 and `publications` rows in D1; a restored database (D1 Time Travel) restores both. `copies` and `passages` are derived and not in the nightly export.

### D-4. Open collections, progress and the finished count

- **Rows:** registry projects of kind `collection` in state `open` or `paused`. A catalogue primary whose matched project is `draft` or `approved`, or that has none, is a catalogue row. Each open project appears once.
- **Row words as drawn:** "Open: {N}% settled" or "Open: nothing settled yet", "Paused", "Catalogued", and "Needs the holder's permission" where the catalogue's `access` says so; the drawn "new" and "Text only" tags by row 23's rules (opened in the last 14 days; no page with a shown scan). "Open" on a catalogue-only row links the catalogue's `landing` address when there is one, else no link. Size: the registry's `holder_units` when matched, else the catalogue's `as_written`.
- **Finished and known, one population.** In `src/desk/totals.ts`, `documents_finished` and row 23's `documents_known` both leave out documents with a held page (`AND NOT EXISTS (SELECT 1 FROM units WHERE document = … AND text_use = 'held')`), so a document held after publication leaves every count at once and "N of M" keeps one population, as Fred's 274.2a defines it (callers: Status, Analytics, Dashboard, Home).
- **Progress** comes only from row 23's `collection_totals` and its stale rule. Row 23's producer gains: rows for paused collections (Home and Work read only open projects' rows, row 23 D-2, so they are unchanged), and two fields, each from its own grouped subquery joined by collection as row 23 joins open lines, so nothing multiplies its page counts: `documents_known` (distinct current documents other than `d000` with no held page) and `documents_finished` (those of them with an E6). Every existing field stays. A share of zero shows 0 %, as on Home.
- **Collection head as drawn:** the breadcrumb "Archive › {country} › {title}"; the title (registry) and, when matched, the catalogue's other-language name under it; "Holder" (registry), "Reference" (project id), "Rights" (departure 25), "Years" and "Size" (catalogue when matched, else `holder_units` or left out), "Finished", "Named cases inside" (D-13), and the size footnote "Pages here are the holder's count for this fonds: {N} {tier}." only when matched. Progress: "Open: {settled}% settled", "Read once", "Read twice", "Settled", "Translated" ("—" for an English collection), "{N} lines waiting · {M} pages to read", "Join" → `/work?open=<id>#r-<id>` (row 23's Work), "Finished {F} of {D} documents" ("of {D}" is the documents found so far, P168 "274.2a"). Paused: "This collection is paused." and no Join (round 4).
- **Archive heading as drawn:** "{N} documents are finished and checked; the rest are being read." from `readPublication(db, ["documents_finished"])`, with its stale rule; zero: "No documents finished yet." (round 4).

### D-5. Document state and its order

Computed per request from D1: the document's units (`units_document`), its open lines, its file, its project, `publicationState` and its `copies` row. The first row that applies wins.

| Order | Condition | Shown |
| --- | --- | --- |
| 1 | No current unit, or `d000` | shared 404 |
| 2 | Any unit held (also after E6) | shared 404; left out of the file page, shelf, citation example, search and every count |
| 3 | Desk read failed | "— Document status unavailable." |
| 4 | `published` | "Finished" (drawn); text from the copy, or "— Published text unavailable." while the copy is missing or failed |
| 5 | `publishing` | "Publication in progress." |
| 6 | `stopped` | "Publication stopped. The operator will check it." |
| 7 | `queued` | "Waiting to be published." |
| 8 | Every unit settled, project paused | "The original has been settled. This collection is paused." |
| 9 | Every unit settled, `files.cut_at` NULL | "The original has been settled. Waiting for the file to be divided again." |
| 10 | `english_pending` | as drawn: "All lines settled" and "Translation is checked next." |
| 10b | Project paused (not every unit settled) | the drawn state word and "This collection is paused.", no Review button or agent box (round 4) |
| 11 | An open line | as drawn: "Being settled: {N} lines waiting", the box "{N} lines need a person. A scan, two readings, you decide. No setup.", with "Open this document in Review" (departure 4) |
| 12 | Every unit `read_once` | "Being read", "Waiting for a second reading." |
| 13 | Some read, no open line | "Being read", "Reading is in progress." |
| 14 | Every unit `not_started` | as drawn: "Not started", "No agent has read this yet", "The scan is here; the text is not. Connect an agent and it may take this document next: {N} pages, {points} points a page." (the first clause only with a shown scan; `{points}` from `pointsPerUnit("reading")`, the one rate table), "Read https://stillalone.org/agents.txt and follow it." with its copy button |
| 15 | Anything else (a desk state none of the rows names) | "— Document status unavailable." |

Rows 3, 5 to 9, 10b, 12, 13 and 15 are undrawn (round 4). Before row 4 nothing of the text, the readers, the credits or the proof is shown (departures 3 and 5). The file page lists its documents with the same words from one grouped query for the page shown.

### D-6. Word search (283.2a)

- **Index:** an FTS5 table `passages` with `text` and unindexed `document`, `line` (the line or block id) and `lang` (`original`, `en`), tokenizer `unicode61 remove_diacritics 2`. One row per non-blank original line and per English block, inserted in document order, so a higher rowid is a later copy. The drawn original/English pair of a hit is read from the copies of the documents on the results page (at most ten R2 reads), not stored twice. D1 supports FTS5 [estimated: Cloudflare D1 documentation, checked first by task 1.2; if refused, the build stops and reports before writing another index].
- **Query:** words split on spaces, words under 2 characters dropped, at most 8, each with `"` doubled and wrapped in quotes, joined by AND, so no query syntax from a visitor reaches the engine. A word that leaves no token under the tokenizer (`--`, `¿?`) is dropped first; with none left, the no-match page is shown without a query. One `MATCH` read ordered by FTS `rowid DESC` (newest copied first), so the engine stops at the cap, then joined to `copies` (`ready`, not held: `NOT EXISTS` on `units_document`) and the filters, capped at 2,000 passages [design value]. Rows read per search: at most the cap plus the passages skipped by filters and holds, about 2,000 to 4,000 [estimated: the cap and one held or filtered row per kept row]; at 30,000 searches a month, about 120 million rows, against 25 billion included and about 17 billion already projected [estimated: `docs/d1-size-and-cost.md:58`, `docs/settle-queue-cost.md:34`]; measured on the slice. The results page, its counts and facets (Country, Collection, Language, "Has a translation") come from that capped set; at the cap the heading says "Showing the newest 2,000 matching passages." (round 4). Results are grouped by document in the order of their newest hit (stable: rowid). Ten documents a page, up to three passages each, "{N} more passages in this document" or "All matching passages shown", "Show {N} more documents".
- **Snippets:** FTS `snippet()` with two private control characters as highlight markers, then HTML-escaped, then the markers replaced by the drawn emphasis.
- **Coverage:** "Search covers documents published up to {date}." where `{date}` is the E6 time of the newest published document before which every E6 has a `ready` or `failed` copy; "Search is being updated." while a later E6 waits; "Waiting for the first search update." before the first; "— Search update failed." when the job's last run failed; "— Search unavailable. Try again." on a failed query (all round 4). "Nothing finished yet." when `documents_finished` is a measured 0.
- **No match** as drawn: "No finished passage for ‘{words}’." and "Nothing in the finished text yet. The search reads the {N} finished documents only; the rest are still being read, and a name may be waiting in one of them." ({N}: ready copies, so it never exceeds what is indexed) followed by "Try" and the named-case examples (D-13; departure 21).

### D-7. Finished cards

- Archive: the three newest ready copies; Collection's "Recently finished": its five newest, each "{document id} · {finished date}" (the E6 date, drawn). None: "No documents finished yet."; one or two: the lead counts what is there ("One document, checked…", "Two documents, newest first.") (round 4).
- Card as drawn: "Finished" or "Text only", "{country} · {collection}", the id as title (departure 1), "{holder} · {language} · {document id}", four lines, "Original" / "English" on every card of a project not in English (departure 23), "English original" for an English project, "{page} · {N} pages · {N} contributors", "Read it". The thumbnail is the first shown scan under D-8; a document with none gets the drawn text-only illustration.
- `excerpt` (the first four non-blank lines of the first page that has four, with their English) and `contributors` (distinct handles among the audit's reader owners, settlers and deciders; null when any is `former volunteer`, and the card then omits the count, departure 19) are written once into the `copies` row, so Browse reads no object.

### D-8. Scans under rights

- `/archive/_scan?page=&v=` serves `scans/<page>` only when D-1's project guard passes, the unit exists in a current document with no held unit, `scan_use = 'shown'`, `v` equals `units.scan_sha256` and the object's `customMetadata.sha256`, and, on staging, the request is signed in, as `/review/scan` does on `main` (`00-brief.md` "Rights": the slice's scans only to its signed-in accounts; staging accounts exist only behind Access). Otherwise 404, no body. Headers: the object's content type, `ETag` = the SHA-256 (a `304` only after the same checks), `X-Content-Type-Options: nosniff`, `private, no-cache` (signed out) or `private, no-store` (signed in).
- On staging, signed out, the scan pane shows "Sign in with a test account to see this scan." and "Sign in" (round 4); after sign-in the person lands where `safeNext` sends them, not back on the document [accepted: staging only].
- `holder_link`: departure 12. `none`: "No scan is available here." Missing object: "— Scan unavailable." (both round 4).
- The size served: Question 1.
- The scan pane as drawn: "Scan as released by the holder", page, zoom and rotate controls, the page strip, "see scan" beside a page break in the text, the phone sheet ("Scan {page}", "Scan of the page you are reading", its previous and next, "Close"). Without scripts: page links and the browser's own zoom. Line positions: departure 13.
- "Scans (SHA-256)" in Proof lists only the document's own pages from the copied `file.yaml`; a null fingerprint: "No scan fingerprint was recorded."

### D-9. The reader

- As drawn: "The text", "Original" / "English" / "Both", "Written in English: no translation needed.", "Show marks as written", "Find a word" with "{current} of {matches}" or the drawn "none", "Permanent address", "Every page and line has its own address. Click a line number to copy it.", "Link copied · #{address}". When the clipboard fails, the address is selected with "Select and copy this address." (round 4).
- Original lines from `dNNN.md` with their numbers and blank lines; English from `dNNN.en.md`, each block beside the original lines of its range ("Both" pairs them as drawn).
- Marks of the archive-mark rules drawn as the mockup draws them, with their accessible names; a mark's tooltip uses only the mark's own text (departure 24). `[folio: …]`, newer than the mockup, is shown as written in the muted mark style (round 4). Everything else is escaped text.
- A flagged English block shows the audit's question, its kept wording and its decider as the drawn underline and tooltip.
- The whole published text is on the page; the largest staging document is measured against the budget (Risks).

### D-10. "How this text was made" and Source

- From the published audit only. Collapsed, as drawn: "Read by {N} agents · {translated and checked | written in English} · {stamp words}" with the lines and people counts, from the audit's readers, choices and settlers, and the drawn "Flagged passages" list from the audit's English questions. Open: each reader ("agent of @{handle}", reading A or B, family, model, pages read, from the audit's per-page `raw` reader ids), "Translation" (each translator and the arbiter with family and model), "People who settled lines" ("@{handle} · {N} lines"), "Lines settled by a person" (address; reading A's and reading B's span, cut from each raw file by the audit's per-page byte lengths and the choice's byte span; the chosen side or the typed wording; "Decided by"), with the drawn focusable dot on each such line. An English project: the drawn "Language: Written in English. No translation." A published document with no line settled by a person: "No lines needed a person." (round 4). Departure 19 lists what the audit cannot give.
- Source as drawn: "Holder", "Holder's reference" (the holder file name), "Collection" (title, with the catalogue size when matched), "Rights" (departure 25), "See it at {holder}" linking the first page's `holder_url` when it is `https://` without user name or password, else left out. Expanded on desktop, collapsed on phone.
- Failures: "— Document record unavailable." / "— Reading comparison unavailable."; the text stays (round 4).

### D-11. Proof and verification (283.4a)

- Proof, after publication only, as drawn: "Revision" (`r1 · {E6 date}`), "Commit" (the E6 merge commit, linked at `https://github.com/{archiveFor(environment)}/commit/<sha>`, "on GitHub"), "Pull request" (`#<pr>`), "Bitcoin", "Proof file", "Scans (SHA-256)".
- Bitcoin from `stampState`: stamped → "block {height} · nightly stamp {night}" and, added by P126, "Block time from Blockstream Explorer: {time} UTC"; "Proof file" links `proofs/{night}/manifest.txt.ots` at the `ref` of that night's E9 `confirmed`. Pending `nightly` → departure 11's sentence. Pending `bitcoin` → "Waiting for Bitcoin since {time}." Null → no Bitcoin row. Failed read → "— Bitcoin stamp unavailable." (the last two round 4).
- "How to verify this yourself" (departure 10): "Check the text. You need Git and Node.js 24." with `git clone https://github.com/{archiveFor(environment)}.git archive && cd archive`, `git checkout {E6 commit}`, `node scripts/verify.ts {country}/{project}/{holder file}/{dNNN}`. Once stamped: "Check the stamp. You also need Python 3 and your own Bitcoin node." with `git checkout {confirmed-proof commit}` (the E9 `ref` above), the two `.ots` lines and `node … --stamp` of row 14 D-8, and "Run each ots verify command it prints."; if the check reports `file.yaml` as pending, a later document of the same file is still waiting for its stamp (row 14 D-7). "Archive instructions" links the archive's README. Every path in a command is shell-quoted (holder file names may hold any character but `/`).
- About: `#citing` gets the citation form with the commit (D-14); `#verify` keeps its heading "How to verify a document yourself" and its steps become the same recipe without a document's values, linking the README. About's only changes.

### D-12. Review on one document (R026)

- "Open this document in Review" (and "Settle the first") link `/review/line?document=<id>`.
- Review carries `document` wherever it carries `collection` today (`lineUrl`, the line form, skip and resume links), and `nextLine` filters by it before choosing; eligibility and the own-agent rule are unchanged (invariant 4). M-15 (approved) opens `GET /review/line` to signed-out visitors through `publicLine(db, scans, collection, skip)` with a sign-in link to `/review`: this row adds the same document filter to `publicLine` and makes that link carry `next=/review/line?document=<id>`. Whichever of M-15 and this row lands second carries the filter into the other's code; the Review look stays M-15's.
- `safeNext`, before its `/review` rule: parse the value against the site's origin; when the path is exactly `/review/line`, the only parameter is one `document`, and its decoded value matches `^[a-z0-9-]+/[A-Za-z0-9._-]{1,100}/d(?!000)[0-9]{3,}$`, return `/review/line?document=` plus that value re-encoded. Otherwise every rule stays as it is (any other `/review…` → `/review`; unknown → `/`). A holder file name outside that pattern falls back to `/review` [accepted: Review then offers any line].
- No line of that document offered: "No lines are waiting in this document." (round 4), or the existing "The lines waiting here are on pages your agents read. Someone else settles them."; never a line of another document.

### D-13. Named cases (283.3a)

`src/archive/cases.json`, committed by hand: `[{name, year, query, collections, checked}]`, `checked` being the date someone ran `query` and confirmed its results are about that case. The door shows "{N} named cases" and the drawn chips by country, only for checked entries, each opening `/archive?q=<query>` (departure 27); Collection's "Named cases inside" lists entries naming it; the first four entries are the search band's "Try" examples. Empty: "No named cases listed yet." (round 4). Work keeps reading the registry's `famous_cases` (row 23): names there, checked searches here.

### D-14. The shared band and citation

- "How to cite a passage", as drawn: "Every line has an address. Quote the address and the commit it was stamped in, and anyone can check it against the holder's page." The example: the first line of the newest ready, not-held copy, "{line address} · commit {short sha}" plus "· stamped {night}" when stamped; "Copy the citation" copies the licence's attribution form (departure 2): "Still Alone, {document id}, {line address}, commit {full sha}, {permalink}, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), Quoted as published." (`LICENSE-CONTENT.md`, decision 185). Before any publication: "Each published line has a permanent address. Add the archive commit to cite the wording you read." (round 4).
- "How this text was made": the drawn three lines; the third: "Stamped nightly. At 02:30 UTC, with Bitcoin block {height} as of {today | date}." from the latest E9 `confirmed` (one indexed read). None: "No confirmed stamp yet." (round 4).
- "Something wrong or private?": departure 8.

### D-15. Archive parts as drawn

- Search band, doors ("Four ways in. …", departure 16), the atlas ("The archive atlas", circles sized by collections with the drawn size key, wide and phone labels, open dots, hover and focus cards "{N} collections catalogued", "Largest: {name} · {as written}" from the largest page figure or "Largest: named in the full catalogue", "Open now · {O} of {N}" from the registry, the phone hint "Tap a circle to see its collections.", the caption and "Show all open"), the open rows (D-4; "Open now, all countries" / "Open now in {country}", "No collection is open in {country} yet." with the drawn catalogued count), the tier line, the country list ("The ten largest first, then all {N} from A to Z.", ten illustrated cards excluding International bodies, A–Z synchronised with the atlas), "Who holds the files" (nine drawn segments, D-2). The atlas and the holder bar are server-drawn SVG; positions and country art come from the mockup; a country the mockup did not illustrate uses its generic drawing (round 4). The script only selects, filters and syncs.
- "Kind of page", "has a disputed line" and the Years filter: departures 14, 7 and 16.

### D-16. The Algorand icon (P170, 283.5a): designed, not built

Nothing of it is built and no place is kept for it until pull request 98 is approved. Then (tasks group 9): a read of each new `proofs/<night>/algorand.json` in the environment's archive in the shape pull request 98's approved D-6 fixes, accepted only when its network matches the environment (TestNet on staging, MainNet in production), its repository is this environment's archive and its manifest digest equals that night's E9; the icon beside "Bitcoin" in Proof only when every night row 14's D-7 used for the document's files has one; label and tooltip "Open Algorand {network} stamp, round {round}, in Lora (new tab)" for the latest of those rounds; a failed read "— Algorand stamp unavailable." and no icon. No wallet and no key on the site. Its look is in round 4. About $0 a month (283.5a).

### D-17. Every copy of a document's text (extends row 13 D-10, for row 27)

Besides row 13's list: `published/<document>/r1.json` in `SCANS`, the document's `passages` rows and its `copies` row with the excerpt. A hold already hides all three at request time. The E6 survives a withdrawal, so row 27 adds a withdrawn check to the copy job's claim (step 1) and deletes the three.

### D-18. What does not change

No points, rate or pay rule: the unread state shows the existing reading rate. `agents.txt` unchanged. No new secret, binding or bucket. Colours only from tokens (invariant 10): the mockups' hard-coded colours map to existing tokens; one without a token is reported, not added. Easter-egg names only where the list allows (invariant 11).

## Departures from the approved mockups

Sample data in the drawings (figures, names, dates, texts) is replaced by live values of the same shape and is not listed. Everything else that would look or behave differently is listed. For each: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes; "(a) cannot be built" says why.

1. **Document titles, English subtitles, dates, issuers and tag chips.** Drawn: "Registro de Observações / Record of observations", "1977-10-12 · I COMAR, Ministério da Aeronáutica · 7 pages · Portuguese" and date, place, organisation, case and person chips (Document); titles and dates on the Archive cards and the bilingual titles in results. (b) The document id as the title, "{holder} · {N} pages · {language}" (with "text only" when no scan is shown), no subtitle, date, issuer or chips. Why: nothing records them. (a) cannot be built. Suggested: (b).
2. **Line address and the copied citation.** Drawn: "br-an/ARX.0.0.184 · d003 · p007 · l5" (Archive band), `…/d003#p007/l5` (Document), the British address ending at the holder file, and a copy button that copies the short line shown. (b) `br-an/ARX.0.0.184/p007/l5` without the document; every Document address ends in `dNNN`, with the line fragment `#p007-l5` in place of `#p007/l5`; "Copy the citation" copies the licence's attribution form (D-14). Why: row 13 D-2 and R067 (a page keeps its address through a recut); `LICENSE-CONTENT.md` asks for the form. Suggested: (b).
3. **Text and readers before publication.** Drawn: "Read once" shows the first reading's text and a named-reader banner; "Being settled" shows both readings with waiting lines highlighted. (b) State words only until the document is published (D-5). Why: invariant 3 (a second reader's agent could read the first reading on a public page) and R069. (a) breaks invariant 3. Suggested: (b).
4. **Settling on the Document page.** Drawn: "Settle them", "Settle the first", "The two readings differ. Which one matches the scan?" with choices, and the switch to "All lines settled" after the last choice. (b) "Open this document in Review" in place of "Settle them", and "Settle the first" linking Review on that document (D-12); no choices on the page. Why: one guarded place to settle, with its timing and the own-agent rule (invariant 4). Suggested: (b).
5. **Proof before publication.** Drawn: Revision r1/r3 with a commit and pull request in "Read once" and "Being settled". (b) Proof only once published. Why: nothing is committed before publication (row 13). (a) cannot be built. Suggested: (b).
6. **Discussion.** Drawn: notes, "Follow this document", "Add a note", "Post note", "Sign in to post…". (b) The heading and "Discussions coming soon!" (decision 203). Why: no row builds discussion. Suggested: (b).
7. **Reports and disputes.** Drawn: "Report a problem" (dialog, four reasons, "Details", "Send report", "The line is marked "Disputed" until a reviewer decides. Accepted reports earn 10 points."), "Disputed" marks, the "has a disputed line" filter, the card note "One letter settled after a dispute: 7, not 1." (b) Left out until row 18. Why: row 18 owns disputes and any award; no points rule here. Suggested: (b).
8. **"Something wrong or private?"** Drawn: "… Tell us and it is looked at by a person." with "Report a problem" and "Removal requests". (b) The heading and first sentence as drawn, then "Write to firstcontact@stillalone.org." (linked), no buttons; the footer keeps "Removal requests". Why: the reporting and removal paths are rows 18 and 27; the promise needs them. Suggested: (b).
9. **Licence on Document's Source.** Drawn: "Our transcription and translation are open (CC0)." (b) "… are open (CC BY 4.0)." Why: decision 185. Suggested: (b).
10. **Proof rows and "How to verify this yourself".** Drawn: "Download d003.txt and d003.txt.ots. Run ots verify d003.txt.ots. It names block 978,412. Hash each scan with shasum -a 256 and compare with the list above." (b) The archive's recipe with two checkouts (D-11), and the added row "Block time from Blockstream Explorer: {time} UTC" (P126). Why: there is no per-document `.txt`/`.ots`; proofs are per night and land after the document (row 14); 283.4a chose the recipe. (a) cannot be built. Suggested: (b).
11. **Stamp time.** Drawn: "not stamped yet: finished documents are stamped at 02:00 UTC", "nightly stamp … 02:00", "At 02:00 UTC, with Bitcoin block 978,412 as of today." (b) The same words with 02:30 UTC; "as of today" only when the latest confirmed night is today, else "as of {date}". Why: row 14's workflow runs at `30 2 * * *`. Suggested: (b).
12. **Pages whose scan is only at the holder.** Drawn (British file): the catalogue illustration, per-page "See it ↗" rows, and "The National Archives does not allow page images to be shown here. See this page in its catalogue. This text was read from it, twice, and checked." (b) The frame and per-page rows as drawn, the sentence replaced by "This page's scan is on the holder's site." and "Open at the holder's site" (P159 "257.8a"). Why: the site does not record why a scan is not shown (for production Brazil the reason is ours). Suggested: (b).
13. **Line positions on the scan.** Drawn: "Click a line on the scan to find it in the text", the line marked on the scan, the phone sheet's "Follows the line you are reading. Tap a line on the scan to jump to it." and "p001 · l1". (b) The scan follows the page being read; the sheet says "Follows the page you are reading." Why: no line coordinates are recorded. (a) cannot be built. Suggested: (b).
14. **"Kind of page" filter.** (b) Left out. Why: no page kind is recorded. (a) cannot be built. Suggested: (b).
15. **Files table "Title" column and its sort.** (b) Left out. Why: files have no title. (a) cannot be built. Suggested: (b).
16. **Years.** Drawn: the By year door ("Documents by year, 1916 to today", the brush, "Years", "Documents", "Finished", "Share finished", "Clear range", "See these documents"), the "Years" filter, the results' year histogram, and the lead "Four ways in." (b) Door, filter and histogram left out until a source dates documents; the lead reads "Three ways in." (c) Build them now; every document shows "Undated" until dates exist. Why: no document carries a date, and collection years must not stand in for them (F-36). Suggested: (b).
17. **"56 countries".** Drawn: "from 56 countries" and "56 countries", counting International bodies. (b) "from 55 countries and international bodies", "55 countries" (door), "{N} collections · 55 countries · international bodies · {O} open now" (caption); the atlas circle and the A–Z entry stay. Why: 19 collections belong to no country. Suggested: (b).
18. **Mockup devices.** Drawn: the "Mockup · preview the state" bar and "Mockup · sample data · 2026-11-30". (b) Left out. Why: tools of the drawing. Suggested: (b).
19. **Record details.** Drawn: per-person dates ("2 lines · 2026-10-24"), roles "translator", "checker", "arbiter" with dates and "arbiter · 2 decisions", and a contributor count on every card. (b) No dates; both translators "translator", the arbiter "arbiter", with family and model; no decision count; the contributor count left out when the audit names a `former volunteer`. Why: the audit records no time per person and no "checker", and deleted accounts cannot be told apart (row 13 D-4). Suggested: (b).
20. **Footer.** Drawn: the mockups' footers (Document's without Docs). (b) The site's shared footer (adds Roadmap, Support, Terms, Privacy, Cookie choices), as Fred chose for row 23 (P168 "274.10a"). Suggested: (b).
21. **"Try" examples.** Drawn: "Colares", "Manises 1979", "radar contact", "weather balloon" under the search and after a no-match. (b) The first four checked named cases (D-13); none, no "Try" line. Why: 283.3a keeps only checked searches. Suggested: (b).
22. **Files paging.** Drawn: "The first eight of 912. Click a heading to sort." with no paging control. (b) The same, plus "Previous" and "Next" under the table. Why: otherwise files after the eighth cannot be reached. Suggested: (b).
23. **Language switch on cards.** Drawn: the switch on the Spanish card only (the Brazilian card has none). (b) On every card of a project not in English. Why: one rule. Suggested: (b).
24. **Mark tooltips.** Drawn: "Illegible on the scan. Both readers left the same gap.", "Uncertain reading. Both readers agree, but the letters are faint." and "Withheld by the holder under Section 40 of the Freedom of Information Act: personal information." (b) The mark's kind and its own text only ("Illegible", "Uncertain", "Redacted: {label}"). Why: nothing records why a gap was left or which law a redaction cites. Suggested: (b).
25. **"Rights" rows.** Drawn: "Public record, scans as released by the holder…", "Crown copyright, released under the Open Government Licence. Page images are not shown here at the holder's request." (Document Source) and "Scans as released by the Arquivo Nacional…" (Collection head). (b) The row left out until a checked source gives a collection's rights; our own text's line stays as departure 9. Why: neither the registry nor the catalogue records rights, and the pages file says to omit a field without a checked source. Suggested: (b).
26. **Text-only card sentence.** Drawn: "The holder publishes the text, not the page images." (b) "No scan is shown here." Why: the site does not record why (as departure 12). Suggested: (b).
27. **Named-case door.** Drawn: "Where a name has a finished search behind it, the chip opens it." with chips that have no search. (b) Only checked cases as chips, and the sentence "Each name opens a checked search." Why: 283.3a keeps only checked searches. Suggested: (b).
28. **Results lead.** Drawn: "…newest corrections included." (b) The lead without that clause. Why: no correction exists before row 18. Suggested: (b).
29. **Sorting the files table.** Drawn: "Click a heading to sort." over Reference, Documents, Pages, Settled and Changed. (b) The server sorts by reference only (with paging, departure 22); the other headings sort the eight rows shown, with a script, and say so ("Sorts this page."). Why: sorting by a count reads the whole collection on every page (a drawn collection has 10,716 files). Suggested: (b).

## States the mockups do not draw (round 4)

Drawn tonight in `13-design/round4-row16/`, not yet approved; each state's build waits for Fred's approval of round 4 (task 2.2). Words from the pages file unless D-n gives others:

- **Archive:** "Catalogue release: {date}"; "No documents finished yet." (heading, shelf, Recently finished); "No collections are open yet."; "No collections catalogued yet."; "— Catalogue unavailable."; "— Collection status unavailable."; "— Finished count unavailable."; "— Finished documents unavailable."; "— Text unavailable."; "Totals last published: {time}" with "These totals are more than five minutes old."; "No named cases listed yet."; the generic drawing for a country without art.
- **Search:** "Nothing finished yet."; "Search covers documents published up to {date}."; "Search is being updated."; "Waiting for the first search update."; "— Search update failed."; "— Search coverage unavailable."; "— Search unavailable. Try again."; "Showing the newest 2,000 matching passages."
- **Collection and file:** "This collection is paused."; "— Collection progress unavailable."; "No files listed yet."; "— Files unavailable."; the File page ("Documents in {holder-file}", "Document", "Pages", "State", "Back to collection"); "Waiting for the file to be divided into documents."; "Waiting for the file to be divided again."; "— Document list unavailable."; "— Contributor count unavailable."
- **Document:** rows 3, 5 to 9, 12 and 13 of D-5; "— Published text unavailable."; "— Document record unavailable."; "— Reading comparison unavailable."; "No lines needed a person."; "Select and copy this address."; `[folio: …]` shown as written; "Discussions coming soon!".
- **Scan:** "Sign in with a test account to see this scan." with "Sign in" (staging); "No scan is available here."; "— Scan unavailable."; the holder-link frame of departure 12.
- **Proof and band:** "Waiting for Bitcoin since {time}."; "— Bitcoin stamp unavailable."; "No scan fingerprint was recorded."; "— Scan fingerprint unavailable."; "— Verification files unavailable."; "No confirmed stamp yet."; "— Latest stamp unavailable."; "— Citation unavailable."; D-14's launch sentence.
- **Review (scoped):** "No lines are waiting in this document."
- **Added after review:** D-5 rows 10b and 15; the one- and two-document leads (D-7); "Sorts this page." (departure 29); "No scan is shown here." (departure 26); "Each name opens a checked search." (departure 27).
- **Algorand icon** (only after pull request 98 is approved): no stamp, stamped, read failed (D-16).

The pages file's six layout choices for these states are Fred's in round 4; the build follows his choice.

## Ease of use first, efficiency second (P123)

Reading, search, English, citation and the stamp's state work for anyone, with no account, wallet, install or knowledge of Git; an account is needed only to settle a line (Review) and, on staging, to see the slice's scans. Only someone checking a text independently installs anything, and the page gives the exact commands with the values filled in. Efficiency: a Document page reads one checked object and a handful of indexed rows; search reads one capped match; the catalogue ships inside the Worker; collection figures come from row 23's five-minute table; an idle minute costs the copy job one indexed query and no GitHub call.

## Performance (P21)

- Targets: mobile p75 LCP ≤ 2.5 s (aim 1.5 s), INP ≤ 200 ms, CLS ≤ 0.1, Lighthouse mobile ≥ 95 on every page; the shell's own script stays ≤ 1,024 bytes [measured: `14-panel/comum-executoras.md`, site-shell spec].
- HTML first, usable without scripts: doors, filters, paging, sort, page links, line links and reader modes are links or forms. Scripts deferred and only on these pages: `archive.js` about 5 KB raw and 2 KB gzip, `document.js` about 7 KB raw and 3 KB gzip; `archive.css` about 14 KB raw and 4 KB gzip for both pages [estimated: the mockups' interaction code and styles without their sample data and drawn scans; measured at build]. No new font or preload.
- Images: explicit width and height, the first scan eager, thumbnails and cards lazy; size: Question 1.
- No page waits on a large scan (D-1, D-5, D-6, D-7).
- Before the build's pull request: Lighthouse mobile on staging for Browse, results, Collection, File and Document (7 pages and the largest staging document), with and without scripts, both themes; scores, LCP, INP, CLS and bytes against the baseline; any regression goes to Fred with its numbers.

## Expected cost

[estimated: counts of the steps above unless marked; measured on the slice before launch in `docs/archive-pages-cost.md`]

| Item | Per unit | At launch size (200,000 pages) |
| --- | --- | --- |
| Copy job, idle minute | 2 indexed D1 reads (the cursor and stale claims), 0 GitHub calls, `runJob`'s 2 writes | — |
| Copy of one document | 1 token, 5 or 6 blob reads [measured: files per document, `src/desk/publication.ts:266-277`], 1 R2 write, 1 D1 batch | about 290 KB of R2 per 20-page document [estimated: row 13 Expected cost], about 2.9 GB in all (283.1a) |
| Index | one row per non-blank line and English block, no stored counterpart | about 2 GB in D1, as approved (283.2a), about 4 million rows written once [estimated: row 13 Expected cost]; D1's included storage is 5 GB [estimated: Cloudflare D1 pricing, not read today]; measured on the slice, and any overage goes to Fred first (P155) |
| Document view | about 8 D1 queries, 1 R2 read, 1 R2 read per scan shown | within the included operations at 1,000 views a day (283.1a's traffic) |
| Search | 1 match stopped at the cap, 1 coverage read, up to 10 R2 reads for the pairs | about 2,000 to 4,000 rows read per search; about 120 million a month at 30,000 searches, inside the 25 billion included beside the 17 billion projected (D-6) [estimated]; measured on the slice |
| Collection figures | two grouped subqueries added to row 23's five-minute run | measured with row 23's |

## Risks

- **A large document on one page** may break the budget; measured on staging and reported with numbers.
- **FTS5 on D1** is checked first (task 1.2).
- **A failed copy** (`copy digest`, `copy write`) leaves a published document without text on the site until the operator looks; R8 carries it [accepted: rare; Git holds the checked bytes].
- **Search follows publication by minutes** (A-4) [accepted].
- **Common words** reach the 2,000-passage cap; results then show the newest [accepted: measured on the slice].
- **Staging scans** go to any signed-in person on staging, as Review's scans do on `main` [accepted: staging accounts exist only behind Access, which admits invited people; no list of slice accounts exists].
- **Unseen recut of unpublished pages** after a document's publication does not change its `file.yaml` copy [accepted: a published document's range cannot change, row 08 D-6].

## Rollback

Remove the `// row 16` block and the copy job's line and deploy; `/archive…` is the shared 404 again; revert About's two sections, the `safeNext` exception, Review's document filter, the totals and `collection_totals` additions. Keep the migration's tables unused (migrations only move forward); objects under `published/` may be deleted. Nothing in Git, E6 or E9 changes. Links that then 404: the shell's "Archive", About's links to Document pages; `/review/line?document=` falls back to Review's normal offer.

## Assumptions

- **A-1.** Rows 14 and 23 are on `main` before this row's build; the build follows their merged code where it differs from their designs.
- **A-2.** The migration takes the next free number when this row is built (rows 14 and 23 each plan `0011`).
- **A-3.** The App's installation can read blobs of both archive repositories (it has contents write, row 13). Staging checks need its access to `archive-staging`, owed by Fred (P174 "277.3b").
- **A-4.** The prompt's nightly index apply becomes the minute copy job: the copy and the index are written together, within minutes of each E6.
- **A-5.** The prompt's own collection-progress producer becomes row 23's `collection_totals` (one source; row 23 was approved after the prompt was written).

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Zero shares | Pages file: no percentage of zero; row 23 D-8: 0 % | 0 %, one rule for Home, Work and Collection |
| English-pending words | Pages file: "The original has been settled. English is pending."; mockup: "All lines settled" / "Translation is checked next." | The mockup's |
| A citation block on Document, links to each landed file in Proof, "Open scan", "View in the archive", "Holder's catalogue" | Pages file | Not drawn; not built |
| Staging "other account" refusal | Pages file | No account list exists; signed in suffices, as on Review (Risks) |
| Nightly index | Prompt item 5 | The minute copy job (A-4) |

## Questions for Fred

1. **How should a scan reach the page at the size shown?** The performance rule says scans are served at the size shown, never the original file (P21); Review on `main` serves the original. (a) When scans are loaded, the loader also stores a page-sized copy (about 1,000 px wide) and a small one for the strip and cards; about $0.20 a month more storage at launch size (about 13 GB on top of about 39 GB of scans, $0.015 per GB-month above R2's 10 GB included) [estimated: 3,917,574 bytes per 20 pages, `docs/scans-and-sync-cost.md`; Cloudflare R2 pricing, not read today]; builder about one day, with an image package in the loader only; the operator runs the loader once more for scans already loaded. (b) Serve the original file, load the strip and cards lazily; $0, no extra work; the page may miss the budget, and the build reports the numbers to you. (c) Cloudflare's image resizing on request; about $0.50 per 1,000 new sizes after 5,000 free a month, about $200 once for 200,000 pages in two sizes [estimated: Cloudflare Images pricing, not read today]; builder about half a day. In (a) the loader records each copy's SHA-256 beside the original's, and the scan route checks the copy it serves against it as D-8 checks the original. Suggested: (a), the rule kept for cents a month.
2. **The Home and Work places row 23 left for this row** (row 23 D-3): Home's atlas panel with "N collections · N countries · N open now" and "Browse the archive", Home's "Who holds the files", Home's catalogued cards, "N to come" and end card, the search box in "Where the work is", and Work's "· N to come · N countries", "Catalogued, not yet open" rows, "+ N more collections in N countries · Open the catalogue" and the "Collection page" link. (a) A small follow-up change right after this one, built as drawn in `13-design/round2/home.html` and `work.html`; builder about one day; they keep row 23's "Not available yet" or stay absent until then. (b) In this change; the same day of work, and this change waits for a departure check of those two drawings. Suggested: (a), so this change stays the two pages you approved.

## Answers

Fred answered this row's five questions with (a) on each on 2026-12-03 (P179, "283a"), recorded in `14-panel/decisoes.md`; P170 asked for the Algorand icon. Questions 1 and 2 above and the departures are not answered yet; nothing that depends on them is built before he answers (task 1.3).

1. **Where does a Document page get its finished text?** **Chosen: (a)** ("283.1a"): a checked private copy of each published document in the existing file storage (R2), written once at publication, within the included allowance (about 2.9 GB at launch size, estimated). Git stays the source of truth (invariant 1). Built as D-3.
2. **Where does word search look?** **Chosen: (a)** ("283.2a"): a small index in the existing database (about 2 GB, estimated), measured on the slice before launch. Built as D-6.
3. **Keep the "By named case" door?** **Chosen: (a)** ("283.3a"): the door stays, showing only cases with a checked saved search. Built as D-13.
4. **How do visitors check a text?** **Chosen: (a)** ("283.4a"): the archive's existing recipe, linked from the page. Built as D-11.
5. **The Algorand reader for the icon.** **Chosen: (a)** ("283.5a"): approved at about $0 a month, built only once the stamp proposal (pull request 98) is approved; until then nothing of it is built and no placeholder is shown. Designed as D-16.

## What rows 18 and 27 can rely on

| Name | Where | Use |
| --- | --- | --- |
| Document routes and line addresses | D-1 | 18 adds "Report a problem" and "Disputed"; 27 adds "Removed on request" and history |
| Departures 7 and 8 | above | the places for 18's and 27's buttons |
| `copies`, `published/<document>/r1.json`, `passages` | D-3, D-6, D-17 | 27 adds a withdrawn check to the claim and deletes them; 18 copies a corrected revision under the same rules |
| D-5's order | D-5 | 18 and 27 add their states before "Finished" |

## Review notes

Draft `465100d` was reviewed by Astra (Codex `gpt-6.2-astra`, high, read-only, account a: not ready, 24 findings and 17 missing departures) and Grok (high, read-only: ready after fixes, 11 findings). One fix round applied both; where both raised a point it is listed once. Fable (Claude, read-only) then reviewed the fixed text: approve with fixes, 3 blockers, 9 should-fix, 11 nits, all accepted in one more round.

| Finding | Source | Decision |
| --- | --- | --- |
| Overlapping copy runs double the index; no claim; base64 and SHA-1 vs SHA-256; poison retries; batch parameter limit | Astra 5, Grok 1–3 | Accepted: claim by primary key before any GitHub call, decode and hash the bytes, full path-set check, visibility by `ready` in the same batch, ≤ 100 parameters, `copy write` after three failures (D-3) |
| The copy job's attachment point; `installationToken` signature | Astra 10, Grok 4 | Accepted: chained on the registry `.finally` after publication; the exact call (D-3) |
| A held document still counted as finished | Astra 2, Grok 7 | Accepted: `documents_finished` excludes held documents at the source (D-4) |
| Held/retired documents in citation, shelf, file page; sibling pages in fingerprints | Astra 3, Grok 7 | Accepted (D-5, D-8, D-14) |
| Coverage claims more than was indexed | Astra 4 | Accepted: coverage by the newest E6 before which every E6 is copied (D-6) |
| Search reads every hit for facets; quoting; snippet escaping; "Has a translation" source; tie-breakers; `*` scenario | Astra 16, Grok 5–6 | Accepted: one capped match, doubled quotes, private markers then escape, `english` column, stable order, spec fixed (D-6) |
| Extending `collection_totals` in the same query multiplies counts; paused rows | Astra 12, Grok 9 | Accepted: separate grouped subqueries, paused rows read only here, every field kept (D-4) |
| `/review?document=` vs `/review/line?document=`; carry the document through Review; strict `safeNext` with canonical re-encoding; fallbacks | Astra 6–7, Grok 8 | Accepted (D-12, proposal) |
| Stamp time is a schedule; proof at the confirmed-proof commit; two checkouts | Astra 8, Grok 10 | Accepted (D-11, departures 10, 11) |
| Publishing and stopped masked by pause/recut | Astra 13 | Accepted: new order (D-5) |
| Route order, project eligibility, file table inputs, line validation | Astra 14 | Accepted (D-1) |
| Catalogue pin, field map, country codes, roll-up | Astra 15 | Accepted (D-2) |
| Scan object metadata check, headers after middleware | Astra 11 | Accepted (D-8) |
| Finish date, excerpt, contributor count with `former volunteer` | Astra 17 | Accepted (D-7, departure 19); the Spanish card's dispute note stays with row 18 (departure 7) |
| Raw spans by audited byte lengths; per-page readers | Astra 18 | Accepted (D-10) |
| Citation form, holder URLs | Astra 19 | Accepted: the licence form with "Quoted as published."; only `https` holder links without credentials (D-10, D-14) |
| Withdrawal and recovery | Astra 20 | Accepted (D-3, D-17) |
| Labels on figures; scan storage cost | Astra 21 | Accepted (Expected cost, Question 1) |
| INP, File page, gzip, tokens for drawn colours | Astra 22 | Accepted (Performance, D-18) |
| Row 23 slots named; Algorand match rules | Astra 23 | Accepted (Question 2, D-16) |
| Spec scenarios | Astra 24 | Accepted (spec) |
| Missing departures: footer, "Try" examples, files paging, card language switch, record details, settling controls, scan-only frame, address and copy payload, proof rows, dates and lead | Astra missing 1, 2, 7, 8, 10–13, 15, 17 | Accepted as departures 1–4, 10–12, 16, 19–23 |
| Missing departures: atlas details, rows, sizes, holder bar, results pairs, marks, Source | Astra missing 3, 5, 6, 9, 14, 16 | Accepted as "build as drawn" with named sources (D-4, D-6, D-9, D-10, D-15), not departures |
| Brazilian scans need a list of slice accounts | Astra 1 | Refused: no such list exists; `main` already serves the slice's scans in Review to any signed-in person on staging (`src/desk/review.tsx:207-218`), and staging is behind Access; stated in Risks |
| Keep the proposal in draft until round 4 is approved; row 15 verdict first | Astra 9 | Refused: the owner ordered proposals tonight where the look is approved (P167); round 4 blocks only its states (task 2.2); App access added as A-3 |
| "Largest" may compare unlike figures | Astra missing 4 | Refused: drawn and approved that way, with the holders' own words |
| Signed-out pages lack `private, no-cache` | Grok 11 | First refused, wrongly; accepted after Fable 1: the consent middleware returns before setting it while both measurement IDs are empty, and skips non-HTML (`src/tracking/consent.tsx:150-160`), so every route sets its own header (D-1) |
| The cache header the design relied on is not sent; the 2,000 cap does not bound rows read; only Collection checks the project's kind and state | Fable 1–3 (blockers) | Accepted: own header on every route (D-1); FTS `rowid DESC` with rows read estimated (D-6, Expected cost); one project guard for every `/archive/:project/…` route and `_scan` (D-1, D-8, task 3.9) |
| M-15's public Review; paused rows 11–14; stored counterpart text and batch size; aggregate sorts; FTS shadow tables in `reset-db.sh`; known/finished populations | Fable 4–9 | Accepted: D-12 with M-15, row 10b, ids not text and `json_each` inserts, departure 29, task 7.4, one population for both counts (D-4) |
| Five undrawn-in-the-list differences; Collection head rows; a `file.yaml` pending at the E9 commit | Fable 10–12 | Accepted: departures 24–28, D-4's head, one sentence in D-11 |
| Nits: spec headers, paused scenario wording, catch-all state, shell quoting, staging sign-in return, one-or-two wording, collapsed summary and fragment, idle cursor and subrequests, no-match N, `projects.json`, resized-copy check, empty-token words | Fable 13–23 | Accepted |
