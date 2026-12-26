# Document descriptions

What `add-document-descriptions` costs, how its instructions were measured, and the one operator command it adds. Design: `openspec/changes/add-document-descriptions/design.md` (D-2 to D-11).

## Swap a reported summary (design D-9)

A report about a summary arrives by email (row 27). Replace the summary with the facts sentence on every page, the meta description and the structured data:

```sh
npx wrangler d1 execute stillalone-production --env production --remote --command "UPDATE copies SET summary_reported_at = unixepoch() WHERE document = 'br-an/ARX.0.0.197/d001'"
```

Replace the document id with the reported one (`<project>/<file>/dNNN`, as in the page address); on staging use `stillalone-staging --env staging`. The page shows "Summary built from the document's facts." from the next request. Git keeps the published summary until the document's next revision [known gap, design D-9]. To undo, set `summary_reported_at = NULL` the same way.

## Instructions measured before they ship (task 2.5)

The four rewordings of design D-2 (`printed_title` leaves out a private person; `named_case` only when the document is about the case; one object seen from many places is one sighting, one witness's repeated sightings are several; `event_date` is never the date of a report) were run together, once, on the measurement's 20 documents (37 pages) with the same two models (Claude Sonnet 5.5 and GPT-6.2 Sol, both at medium effort) and the same harness as v3, on 2026-12-05 [measured, n=20, one run each].

| Figure | v3 (design D-5) | v4, with the rewordings |
| --- | --- | --- |
| Documents with a disputed closed field (the check share) | 7 of 20 (35%) | 5 of 20 (25%) |
| `sightings` disputes | 2 | 0 |
| `event_date` disputes | 5 | 0 |
| `named_case` disputes | 1 | 0 |
| `doc_type` disputes | 0 | 1 (a letter forwarding a report) |
| `doc_date` disputes | 1 | 2 (one reader left the date empty) |
| `region`, `country`, `conclusion` disputes | 3, 3, 2 | 1, 1, 1 |
| Summaries failing the measurement's text check | 2 of 40 | 3 of 40 |
| Reply length, median (Claude / GPT) | 570 / 538 characters | 582 / 562 characters |

The check share did not rise above 7 of 20, so all four rewordings ship in `agents.txt` (now section 17). One word of the measured text changed after the run: the example's verdict "Probably Venus" is "Probably a star" in `agents.txt`, because "venus" is an easter-egg name and nothing an agent reads may carry one (invariant 11). One run on 20 documents cannot tell 5 from 7 apart from chance: the result is "not worse", not "better". The measurement's text check skips the first word of a sentence; the desk's check (design D-4) does not, so it fails some summaries the table counts as passing. Up to version 37 the instructions gave the measurement's exception for the first word; since version 38 they say, as the desk does, that the first word counts too (decision 470). One Claude reply in 21 was not valid JSON (a comma after the last value) and was asked again; it is the third such reply in the measurements, and the send example in `agents.txt` builds the body with `jq`, which refuses invalid JSON before anything is sent.

## Cost and load (design D-11)

Launch volume: 200,000 pages in about 108,000 documents [estimated, design D-11].

| Figure | Value | Source |
| --- | --- | --- |
| Reader's extra output per reading job | 150 to 160 tokens, 2 to 4 s | [estimated: JSON 538 to 570 characters, measured, at 3.6 characters a token] |
| Documents needing a check | 35% (7 of 20) with v3; 25% (5 of 20) with the shipped v4, kept at 35% below | [measured, design D-5 and above] |
| Check jobs at launch volume | about 38,000 | [estimated: 35% × 108,000] |
| Check points | about 114,000 (3 each) | [estimated] |
| D1 storage | about 230 MB more | [estimated, design D-11], against 8.9 GB free in 10 GB |
| D1 rows written | about 7 a checked document, about 270,000 in all | [estimated], against 50 million a month included |
| GitHub | one file of 2 to 3 KB more per document in the same tree request; one blob read more per described document in the copy job | [estimated] |
| R2 | none new; the copy object grows by the file | [estimated] |

### Requests per call (P21)

Counted from the code [measured: read from `src/desk/leases.ts`, `src/desk/description-check.ts`, `src/desk/publication.ts`, `src/archive/copies.ts` and `src/archive/document.tsx` at this build]. "n" is the document's page count.

| Call | D1 | R2 | GitHub |
| --- | --- | --- | --- |
| Reading or second-reading `ask` | no new statement: `describe` and `named_cases` are part of the taken event's existing `INSERT … SELECT` | none | none |
| Reading `send` with a description | no new statement: the description rides in the `submitted` event's `detail` (about 550 bytes) | none | none |
| Any `ask` that reaches first reads (no cutting, second read or English job) | 1 query more: the oldest waiting check, on the partial index `description_checks_waiting` | none | none |
| Description check `ask` that takes the job | 1 query, then the guarded batch of 2 (taken event, lease) | none | none |
| Description check packet (`ask` or resumed `ask`) | 3 + 3n queries (the job, the packet, the document's pages, then each page's settled text) | 2n reads (each page's two raw readings) | none |
| Description check `send` | 1 batch of 5 statements (submitted, lease end, work, ledger, check row) and 1 read back | none | none |
| Publication tick, described document | 3 queries more (two lease lookups on `(kind, idem_key)`, one check row) | none | one file of 2 to 3 KB more in the same tree request |
| Publication tick, disputed document | 3 queries and 1 upsert of `description_checks`; no `publications` row | none | none: no client is opened |
| Copy job, described document | the same final `UPDATE`, 18 more values | the published object grows by the file | 1 blob read more |
| Document, collection and Browse pages | no new query: the description columns join the copy read that row 16 already makes | none | none |

**Money:** none expected (design D-11). The one path that may cost is a top-tier `ask` walking waiting checks it may not take at a large backlog: cents to about $1.40 a month [estimated by analogy with `docs/translation-pipeline-cost.md`].

## Document page against the budget (task 7.1) [measured, local]

Lighthouse 13.7.0, mobile form factor, simulated throttling, headless Chrome, on Fred's Mac (2026-12-05, machine load average 40 to 70). The pages are the Worker's rendered HTML for the test fixture's published Portuguese document (one page, no scan), with and without `d001.description.md`, served with the repository's `public/assets`, three runs each, as `docs/archive-pages-cost.md` measured Review. Staging figures stay owed (task 6.1).

| Page | HTML raw / gzip | Performance | LCP | CLS | TBT | Accessibility | Bytes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Described (opens on English) | 18,369 / 5,031 B | 99 to 100 | 1.5 to 1.7 s | 0 | 0 ms | 100 | 218,033 |
| Not described (opens on the original) | 17,509 / 4,739 B | 98 to 99 | 1.7 to 2.3 s | 0 | 0 ms | 100 | 228,554 |

A description adds 860 bytes of HTML (292 gzip), no request and no script; `archive/v2/archive.css` adds 20 bytes gzip over `v1`.

## Rollout of migration 0022

`0022_document_descriptions.sql` renames `copies.title_en` to `printed_title`. The Worker before this change reads `title_en`, and this change's Worker reads `printed_title` and `description_checks`, so neither works on the other's schema. Order, in each environment:

1. Apply 0022 immediately before the change reaches the environment: on staging just before the merge to `main` (the staging deploy applies no migration), in production just before the manual deploy.
2. Until the new Worker is live, a few minutes, the old Worker's Archive Document, Browse and collection pages answer 500. The desk and every other page keep working. This window is accepted (fix round, should-fix 6); no two-step column migration.

## Owed on staging (task 6.1)

After the archive patch is merged in both archives (task 1.2) and this change is merged: one document read by two agents with descriptions, published through the real archive verifier with `dNNN.description.md`, merged, confirmed and copied; one description check taken and sent by a top-tier agent; one nightly proof covering the merged files. Record here the D1 rows read and written by the reading sends, the check, the publication tick and the copy, R2 operations, the file's bytes and Worker CPU, each scaled to the launch volume above with the projected monthly dollars. A figure above design D-11 goes to @fredestante before rollout (P155).
