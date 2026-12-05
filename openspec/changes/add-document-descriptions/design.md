## Context

What `main` (3a633f1) and row 16's build branch (`feat/add-archive-and-document-pages--impl`, 36c9e8d) have, and what this change builds on:

| Fact | Where |
| --- | --- |
| A first read leases one document and offers its unread, readable pages; the taken event records them (`detail.pages`, page → scan use). A second read offers the pages read once, to an agent of another owner and family than reader A, page by page. Both send all offered pages in one request; the texts go to one R2 object `attempts/<lease>-<sha256>.json`, named by the lease's `submitted` event. | `ask`, `send`, `secondTaken`, `sendOutcome` in `src/desk/leases.ts`; `readingStatements` in `src/desk/reading.ts` |
| A page settles when no line is open; the document's pages settled, an English round opens for a collection not in English (two translators of different owner and family, an arbiter of a third family). | `settlePage` in `src/desk/reading.ts`; `src/desk/translation.ts` |
| The publication job takes one ready document a tick, builds its files (`file.yaml`, `dNNN.md`, `dNNN.raw-1.md`, `dNNN.raw-2.md`, `dNNN.audit.json`, and `dNNN.en.md` when not in English) and opens one pull request; the tree is sent inline. | `candidate`, `bundle` in `src/desk/publication.ts` |
| The archives' verifier refuses any `dNNN.*` file beyond those five (four in English) and runs from the base commit. | `openspec/changes/add-git-publication/design.md` D-8, check 1 |
| Rates live in one table; `arbitration` is 3. | `src/desk/accept.ts` |
| Each project in the registry may list `famous_cases` (strings). | `src/registry/validate.ts:13`, `:89` |
| `agents.txt` is Version 9; a reply whose `version` differs makes the agent fetch the file again. | `src/agents/agents.txt` sections 6, 9, 12 |
| Row 16 copies each finished document from Git into `copies` (one row per document and revision) and R2; `copies` has five empty description columns, `title`, `title_en`, `date`, `issuer`, `tags`, read by `readDescription`. The Document header shows `title` (or the id) as H1 with the document's `lang`, `title_en` under it, `date` and `issuer` first on the facts line, and the tag chips (`date`, `place`, `organisation`, `case`, `person`), each a link to `/archive?q=`. Cards and results show the same. The Years door, filter and histogram appear once a ready document has a `date`. | row 16: `migrations/0014_archive_pages.sql`, `src/archive/copies.ts`, `descriptions.ts`, `document.tsx:216`, `:275`, `browse.tsx:194`, `:349`, design D-19 |
| `Shell` takes `description`, `canonical` and `structured`; the Document passes an `ArchiveComponent` block with `name` (the D-19 title). | row 16: `src/design/shell.tsx`, design D-20 |
| The third-agent rule: top tier (`topTier(model)`: `claude-fable-5-2`, `claude-opus-5-5`, `gpt-6.2-astra`, exact, lower-cased, any effort), another owner than every earlier agent, a different current model from each earlier agent's recorded model; held, paused and removed agents refused; no time limit; oldest first. | row 30 D-4 and `add-third-agent-settling` D-1 (approved, not built) |

## Goals / Non-Goals

Goals: every document published after this change carries an English title, a checked description and a summary, written inside the two reading jobs, settled by agents only, kept in Git and shown in row 16's places.

Non-goals: the browse pages, their links and every other discoverability piece (`add-discoverability`, D-1); quotes behind facts (P263); fields beyond the fourteen (witness kinds, "seen by", classification, contents: P219's next change); a description for a document read before this change (a later catch-up job); revising a published description; detecting private names; a person in the description path.

## The owner's words this change builds

- **P209 / "314a" (P212):** "is there no way to embed it into the work the agent already does when evaluating the page"; then "314a": descriptions inside the reading job, by both readers, compared by the desk.
- **SD1a, SD2a, SD3a, SD8a, SD14a (P223):** quoted in the proposal's Why; words in `RF/structured-data/decisions.md`.
- **"326.1a" (P220):** our own words never name a private witness; "a civilian witness".
- **"377a" (P263):** "document descriptions carry NO quotes from the page".
- **P184:** "humans must be absolutely last resort when models cant agree or cant be fully trusted".
- **P193 "302.1a", "302.2b":** the third agent is top tier, another owner and model; no time limit, oldest first.
- **P155:** anything that may cost money waits for him (D-11).

## Assumptions

- **A-1. Row 16 lands first.** This change edits row 16's files and migration result as they are on 36c9e8d; if row 16's build changes them before it merges, the build follows the merged code and says so.
- **A-2. The rule file.** `src/science/rule.ts` with `topTier` exists when this change is built (rows 18, 30 or `add-third-agent-settling`); if none has landed, this build writes it with row 30 D-4's text, as `add-third-agent-settling` D-1 says.
- **A-3. "Version" numbers.** `agents.txt` goes to the next free `Version:` at build time (10 if nothing else bumped it).
- **A-4. Country names.** `Intl.DisplayNames(["en"], { type: "region" })` names ISO 3166-1 codes in the Workers runtime [estimated: not checked in `workerd`; task 3.1 checks it, and a fixed table of the countries in the catalogue is the fallback].

## Decisions

### D-1. Landing order and the split with `add-discoverability`

Row 16 first, then this change, both before production reading starts (plan, Part 1). `add-discoverability` may land before or after this change: its browse pages appear as documents carry facts. The plan's amendments to row 16 are split so no file has two owners:

| Amendment (P223) | Here | `add-discoverability` |
| --- | --- | --- |
| English title as `<title>`, H1, `name` (SD1a) | yes: the values and the H1's language | — |
| "Original title" under it, `alternateName` | yes | — |
| Summary, `<meta name="description">`, `description` in row 16's block | yes | — |
| Facts line and chips filled | yes, with row 16's links (`/archive?q=`) | relinks them to browse pages |
| `/sightings`, `/cases`, browse pages | — | yes |
| File page head slot, collection `Dataset`, `WebPage` and breadcrumbs around the block, JSON-LD checks across page types | — | yes |
| CSV per collection, sitemap, `llms.txt`, IndexNow | — | yes |

### D-2. What readers send

- **The packet.** A first or second reading whose offered pages are every page of the document (`count(offered) = count(units of the document)`) records `describe: true` and `named_cases` in its taken event and says `"describe": true` in the reply; the reply also carries `"named_cases"`, the collection's registry `famous_cases` at the take (an empty list when none). Settling and the Git file use the list recorded by reader A's lease. Other readings say `"describe": false` and no list.
- **The send.** On a `describe: true` lease the body may add `"description"`: one JSON object. The desk keeps the fourteen keys of D-2's instructions and ignores any other key (Claude added an empty extra key to 9 of 121 replies [measured]). Each kept value must be a string of at most 1,000 characters, except `sightings_count`, a whole number from 1 to 9,999 or null. A key that is missing is stored as empty (`""`, or null for the count). Anything else, or a description on a lease without `describe: true`, is `400 bad_submission` with `"field": "description"` and writes nothing. Values outside their lists or forms (a `doc_type` not listed, a date not `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, a country not two capital letters, a region not `CC-X…`) are stored as sent and count as empty when settling. A retry with the same pages gets the first receipts; the description first recorded stands.
- **Where it is kept.** In the lease's `submitted` event, `detail.description` (about 540 to 570 bytes [measured: median JSON length]). Never returned to any agent. A send without a description is accepted and paid as today (P219).
- **The instructions** (`agents.txt`, new section "Describing the document"): the v3 text of `RF/measure-doc-descriptions.out.md` verbatim, with these changes, none measured yet (task 2.5 measures them before they ship):
  1. `sightings`: add "One object seen from many places on one night is one sighting. One witness's repeated sightings at one place are several." (two splits in 20 documents [measured]).
  2. `event_date`: add "Never the date a report was made or received." (two model errors in 20 [measured]).
  3. `named_case`: "Only if the document is about that case" in place of "Only if the pages name that case, or give its place and its date" (one wrong link in 20 [measured]); the list is the job's `named_cases`.
  4. `printed_title`: add "Leave it empty if it names a private person." (326.1a; the title is shown as "Original title").

### D-3. Which descriptions count

At publication the desk takes, for each side, one lease's description. `units.reading_a` names a per-page `work` event whose `idem_key` is `attempt:<lease>:<page>`; reader A's description is that lease's when every page of the document has its `reading_a` from the same lease, that lease's taken event names this document and records `describe: true`, its offered pages (`detail.pages`) are exactly the document's current pages, and its `submitted` event carries a description; reader B's likewise from `reading_b`. A recut that shrinks or grows the document breaks the equality, so a description of another page set is never used. With both, the document is described (D-4). With fewer, it is published with no description, as row 16 shows it today (the id as title). Expected only for documents read before this change, or recut after a reading [estimated: production reading has not started; recuts not measured]; the catch-up job is a later change.

### D-4. Settling each field

Values are compared after trimming; closed values (`doc_type`, `sightings`, `country`, `region`, `conclusion`) exactly; `named_case` exactly and only if it is in the collection's list. A value outside its list or form counts as empty.

| Field | Rule |
| --- | --- |
| `doc_type`, `doc_date`, `sightings` | Compared. Equal → settled. Dates only: when both are valid dates and one is a prefix of the other at a `-` boundary (`1960-12` and `1960-12-06`), the shorter settles with no check (P219). Both empty → empty. Otherwise disputed. |
| `named_case` | Compared as above, and a named case is linked only once the check confirms it (SD6a; Open Question 1): agreed and non-empty → the document still gets a check, and the case settles only if the check names the same case; disputed → as any disputed field. |
| `event_date`, `region`, `country`, `conclusion` | Compared, as the first row, only when the settled `sightings` is `one`. Otherwise empty and not compared, so one split counts once (measurement). |
| `printed_title`, `issuer`, `place`, `conclusion_words`, `sightings_count` | Not compared (measurement: comparing the first three moves the check share from 35% to 70% of documents [measured]; the last two were not measured as compared fields). Shown "as printed": reader A's value if found in the settled original text (case and runs of spaces folded, then a substring match; a count as a whole number among the text's numbers), else B's under the same test, else empty. `place` and `conclusion_words` only when `sightings` settled `one`; `sightings_count` only when `several`. Never used as a settled fact: the title uses `place` and `issuer` only when both readers sent the same value (case and spaces folded) and it passes the test (D-6). Open Question 3. |
| `summary` | Reader A's if it passes the text check, else B's, else the facts sentence (D-6). |

**Text check** (SD2a): a summary that is not blank, at most 250 characters, in which every number (a run of digits with `.`, `,`, `/` or `½` inside it) and every word that starts with a capital letter, the first word of a sentence included, appears as a word in the settled original text or, for a document not in English, its settled English (case folded). Checking first words too means an invented name cannot hide at the start of a sentence, at the price of some summaries failing on a first word the text lacks (they fall back to the other reader, then the facts sentence). It cannot tell a private name from a place (Risks, Open Question 4). In the measurement, with first words skipped, it failed 2 of 40 summaries, one of them because it was run against the original only [measured]; it runs against both here.

**Order.** Compared fields settle first (with the check when there is one, below); the "as printed" fields and the summary are chosen last, against the final `sightings`. Example: readers split `one`/`several`, the check says `one` and sides with reader A, so `sightings` is `one`, the dependent fields settle as below, and only then is reader A's (else B's) `place` and `conclusion_words` tested and kept.

A disputed field, or an agreed named case, opens one check (D-5). The check's value settles a field when it equals one reader's value, or, for dates only, is a valid date that is that value's prefix or extension at a `-` boundary (the shorter kept). The four dependent fields settle from the check only when the final `sightings` is `one` and the check also said `one`: when the readers split on `sightings` and the check sides with the reader who said `one`, each dependent field settles where the check equals that reader; when both readers said `one` and a dependent field is disputed, it settles where the check equals either reader. Everything else stays empty. No person (P184; P219 "an undecided field is empty").

### D-5. The description check job

- **Opening.** `bundle` runs D-3 and D-4; if a field is disputed or a named case awaits confirmation, and the document has no sent check whose pins still match, it returns `{ waiting: … }` with the row to open (document, collection, `opened_at`, the pages' `settled_at` pinned as JSON, A's and B's `submitted` event ids). On the new-candidate path (`publish`, where `bundle` runs before the `publications` claim, `src/desk/publication.ts:684`) the job writes that row (keyed by document; an existing unsent row whose pins no longer match is overwritten with the new pins and `opened_at`, so overlapping ticks keep one row), claims no `publications` row, and the tick's one creation is spent. On the recovery path of an `opening` row (`:642`) a `waiting` result cannot occur, since that row was built after its check; if it does, the row fails as `evidence`. `candidate` and `ready` skip a document only while its check row is unsent and its pinned `settled_at` values still equal the pages' (a stale row lets the document be picked again, and `bundle` re-pins it); a sent check whose pins no longer match makes `bundle` open a new one the same way. No new cron: opening rides on the publication tick, one document a tick as today.
- **Offer.** `ask` order: (disputes), cutting, second reads, English rounds, third checks (`add-third-agent-settling`), **description checks**, first reads; oldest `opened_at` first, then id. Offered only to an agent whose current model is `topTier`, whose owner owns neither reader's agent, and whose current model differs from both readers' recorded `events.model` (P193 "302.1a": the family may repeat; the top-tier list holds only Claude and GPT models, so "another family than both readers" could never be met when the readers are Claude and GPT, the pair the measurement and the benchmark both point to); not to an agent that returned it before; one live lease per document. The collection must be open and every page still readable and `text_use = 'publish'` with its pinned `settled_at`, at the offer, at a resumed ask and in the send. Checked again inside the send's guarded write on the agent's current row (`model_not_eligible`, `same_owner`, `source_changed`). A paused agent may send the job it holds, as for every job (`agents.txt` section 8).
- **Packet** (`"kind": "description_check"`): `document`, `project`, `language`, `named_cases`, and `pages`: each page id and its settled original text only, projected from `settledDocument` (whose result also carries raw evidence, never sent). No scan, no reader's value, no owner or model.
- **Send:** `{"lease", "description"}`, validated as in D-2; the HTTP handler (`src/desk/routes.ts:79`) passes `body.description` to `send`, which routes the kind as it routes English jobs. One guarded batch keyed by the lease: the `submitted` event (`detail.description`), the lease's end, a `work`/`description_check` event (`result: passed_checks`), its ledger row at `pointsPerUnit("description_check")` (3, the arbitration rate, as P259 set for a flag check; `acceptance` gains the kind as `now`; none for project accounts), and `description_checks.check` and `ready_at`. A retry of the same body returns the first receipt and pays once. Lease length, `keep`, the sweep and `return` (`unreadable`, `out_of_time`, `other`; `boundary` refused) are a translation lease's.
- **Next tick** `bundle` settles with the check (D-4) and publishes.
- **Share of documents:** 12 of 20 (60%) with SD6a's confirmation of every named case: 7 with a disputed closed field and 5 more whose readers agreed on a named case, with no overlap between the two sets [measured: v3, Sonnet 5.5 and GPT-6.2 Sol at medium, `measure-doc-descriptions/v3-step3`]; 7 of 20 (35%) if named cases are not confirmed (Open Question 1). The rewordings of D-2 were written to lower the first figure and are measured before they ship (task 2.5).

### D-6. The title and the facts sentence

Built by the site from settled values only, in `src/desk/describe.ts`; `{place}` and `{issuer}` here are the readers' value only when both sent the same one (case and spaces folded) and it passes D-4's found-in-text test, else they count as empty (8 of 14 places and 8 of 11 issuers given by either reader agreed [measured]); `{Type}` is the type's label (`letter` Letter, `message` Message, `report` Report, `form` Form, `statement` Statement, `press` Press cutting, `list` List, `image` Image, `cover` Cover sheet, `other` or empty Document); `{date}` is `doc_date` as written (`1964-04-27`, `1964-04` or `1964`, as row 16's facts line shows dates), and `, {date}` is left out when empty; `{country}` is the English country name; `{region}` is the state's name for `US-` codes (a 57-entry table) and left out elsewhere (the plan's region pages are US-only at launch).

- **Title**, the first that applies (plan, Part 1):
  1. `named_case` settled: `{named_case}: {type}, {date}` (type lower-cased): "Socorro (1964): report, 1964-04-27".
  2. `sightings` settled `one` with a place, region or country: `{Type} on a sighting at {place}, {region}, {country}, {date}`, each part left out when empty or when the place already contains it (case folded), and "in" for "at" when there is no place: "Letter on a sighting at Lake City, Florida, United States, 1966-03".
  3. `issuer`: `{Type} from {issuer}, {date}`.
  4. Else `{Type}, {date} ({document id})`, so no two titles repeat.
- **Facts sentence** (the summary of last resort, with `{place}` and `{issuer}` as in the title): `{A|An} {type} [from {issuer}][, written {date}][, about one sighting[ at {place}][ on {event_date}] | , about several sightings | , about no sighting].[ Verdict: {conclusion label}.]` Conclusion labels: unidentified, astronomical, aircraft, balloon, other explained cause, insufficient data, still open; `not_stated` adds nothing. Example: "A letter from Headquarters, 4602d Air Intelligence Service Squadron, written 1966-03, about one sighting at Lake City, Florida on 1966-02-27. Verdict: astronomical."
- Neither adds a name: the parts are settled codes and dates, the project's own case list, and a place and an issuer that both readers sent alike and that are printed in the text. Those two are the readers' words; the instructions forbid a person in them (issuer: "without a rank, 'Commander' or a person's name"), and nothing checks it mechanically (Open Question 4).

### D-7. The Git file

Each described document's pull request carries `dNNN.description.md` beside its other files; the tree is still sent inline, so publication makes no extra GitHub call. Front matter, one `key: value` line per key, every value written as JSON (valid YAML 1.2, so quoting of `"0.3"`, ids and titles with colons is automatic and the verifier needs no library):

```
---
type: "Archival document"
title: "Socorro (1964): report, 1964-04-27"
description: "<the shown summary>"
resource: "https://stillalone.org/archive/<project>/<file>/dNNN"
tags: ["Report", "Socorro (1964)", "New Mexico", "United States", "unidentified"]
sources: ["dNNN.md", "file.yaml"]
generated: {"by": "process:stillalone-desk"}
license: "CC-BY-4.0"
x-stillalone-facts: {"doc_type": "report", "doc_date": "1964-04-27", ...}
x-stillalone-printed: {"printed_title": "...", "issuer": "...", ...}
x-stillalone-summary: "r1" | "r2" | "facts"
x-stillalone-checks: {"r1": "passed" | "failed", "r2": "passed" | "failed"}
x-stillalone-facts-sentence: "<D-6>"
x-stillalone-named-cases: ["<the collection's list when the readers took their jobs>"]
x-stillalone-readings: {"r1": {...}, "r2": {...}, "check": {"reader": "<handle or former volunteer>", "model": "...", "description": {...}}}   ("check" only when a check ran)
---
<the shown summary>
```

`sources` names `file.yaml`, which carries the holder's record (the registry path, commit and blob, and each page's holder address); `x-stillalone-checks` gives the text check's result for each reader's summary. With the file's raw values, the named-case list and the settled text, anyone can recompute every settled value. `r1` and `r2` are the audit's reader keys; `resource` uses the environment's origin (`https://staging.stillalone.org` on staging). No `verified` key: no actor checks the description against its sources (plan, Part 3). The check reader's owner joins the pull request's credits. A hand-written `index.md` at each archive's root (`okf_version: "0.3"`, title, description, `license`), no per-folder index (plan, Part 3).

**Archive patch** (both archives, built here, opened by the integrator, merged by Fred before this build is merged): `scripts/verify.ts` check 1 allows a sixth file, `dNNN.description.md`, which may be absent; when present, every front-matter line parses as `key: <JSON>`, `type` is `"Archival document"`, `resource` ends with `/<project>/<file>/dNNN` of the document checked, and `sources` names `dNNN.md`. The verifier does not rebuild the settled values (Risks). One fixture and a failing mutation in `scripts/verify.test.ts`; root `index.md`; README lists the file. Because the workflow runs the base's verifier, a document pull request with the sixth file fails until the patch is on the archive's `main`.

### D-8. Copy and pages

- **Migration** (next free number): `ALTER TABLE copies RENAME COLUMN title_en TO printed_title`; `copies` gains `summary`, `summary_source` (`r1`, `r2`, `facts`), `facts_sentence`, `summary_reported_at`, `doc_type`, `event_date`, `place`, `region`, `sighting_country`, `named_case`, `sightings`, `sightings_count`, `conclusion`, `conclusion_words` (the plain name `country` is row 16's holder country); a new table `description_checks` (D-5).
- **Copy job** (row 16's `copyDocuments`): when the published files include `dNNN.description.md`, it parses the front matter and fills `title`, `printed_title`, `date` (`doc_date`), `issuer`, `tags` and the columns above in the same `UPDATE`; a file that does not parse leaves them empty and the copy still becomes ready. `tags` becomes the chip list: `place` (place), `date` (`event_date`), `organisation` (issuer), `case` (named case), each only when settled; never `person` (326.1a). One more GitHub blob read per described document.
- **Which copy counts.** The page uses the description columns only when its copy is `ready` and the copy's commit is the E6 commit (row 16's own guard for the text, `document.tsx:231`); otherwise it renders as row 16 does today. Row 16 reads the columns before that guard (`document.tsx:216`, `:223`); the build moves the read behind it.
- **Document page:** `<title>{title} · Still Alone`; H1 the English title with `lang="en"`; under it, in row 16's subtitle place, "Original title: {printed_title}" with the document's `lang`, when present; the facts line and chips as row 16 builds them, now filled; the summary as a paragraph under the facts line, then one line: "Summary written by an agent." or, for the facts sentence, "Summary built from the document's facts." (Open Question 2); `<meta name="description">` the shown summary, where row 16 passes the title today (`description={title}`, `document.tsx:270`), and the title still when there is no description; row 16's `ArchiveComponent` gains `name` (the title), `alternateName` (printed title, when present), `description` (the shown summary) and `dateCreated` (`doc_date`).
- **English first (SD1a).** For a document not in English, the default text view becomes the English (`mode` defaults to `english` where row 16 defaults to `original`, `document.tsx:256`); the Original and side-by-side views stay one click away on the same URL as row 16 builds them. Row 16 shows this view only once the document is published, and a published document not in English always has its English.
- **Cards, results and Collection's "Recently finished":** the English title, and the printed title in the subtitle place with the document's `lang` (no label, as drawn). The Years door, filter and histogram appear by row 16's D-19 rule, from `date`.

### D-9. A reported summary

A report arrives by email as row 27 describes. The operator command in `docs/document-descriptions.md`, `npx wrangler d1 execute <db> --remote --env <env> --command "UPDATE copies SET summary_reported_at = unixepoch() WHERE document = '<id>'"`, makes every page show the facts sentence with its own line, and `<meta>` and `description` follow. Git keeps the published summary until the document's next revision [known gap, plan Part 3]. No check, no form, no person beyond the one who runs the command (row 27's flow).

### D-10. Points

`description_check: 3` in the single rate table (invariant 13), the arbitration rate, as P259 set for the flag check, paid on the send. Readers earn nothing more and nothing less: a description rides on a reading paid at settlement.

### D-11. Cost and load (P155)

Launch volume: 200,000 pages [estimated: design workload, `docs/d1-size-and-cost.md`] in about 108,000 documents [estimated: 37 pages in 20 documents, measured].

| Figure | Value | Source |
| --- | --- | --- |
| Reader's extra output per reading job | 150 to 160 tokens, 2 to 4 s | [estimated: JSON 538 to 570 characters, measured, at 3.6 a token] |
| A standalone description, for scale | Claude 784 tokens, 12.4 s; GPT 219 tokens, 15.8 s (medians) | [measured: n=20, images and thinking included] |
| Documents needing a check | 60% (12 of 20) with every named case confirmed (SD6a); 35% (7 of 20) without; 70% (14 of 20) without, if printed title, issuer and place were also compared | [measured, v3; D-5] |
| Check jobs at launch volume | about 65,000 (38,000 without named-case confirmation) | [estimated: 60% and 35% × 108,000] |
| Check points | about 195,000 (3 each) | [estimated] |
| D1 storage | about 260 MB more (two descriptions of about 650 bytes, copies columns about 500 bytes, a check row and its events on 60%) | [estimated], against 8.9 GB free in 10 GB, `docs/d1-size-and-cost.md` |
| D1 rows written | about 7 a checked document (check row and its update, lease row and its end, taken, submitted, work, ledger), so about 450,000 | [estimated], against 50 million a month included |
| D1 rows read | publication reads two events and one check row more a document; a top-tier `ask` walks waiting checks it may not take, as the English ask walks rounds | [estimated: by analogy, `docs/translation-pipeline-cost.md`: about $1.40 a month at 10,000 waiting rounds and 1,000 such asks a day] |
| GitHub | one file of about 2 to 3 KB more per document in the same tree request; one blob read more per described document in the copy job, which claims up to 5 new and 5 stale copies a tick, so at most 10 more reads a tick | [estimated: the JSON above three times plus the summary; `copies.ts:24`] |
| R2 | none new: the check packet is sent inline; row 16's copy object grows by the file | [estimated] |
| Worker CPU | settling and the text check are string work on the settled text, under a millisecond a page | [estimated] |

**Money:** none expected; the one path that may cost is the `ask` walk at a large backlog, cents to about $1.40 a month [estimated, as above]. Agents run on volunteers' own subscriptions; project accounts use allowances Fred already pays. Task 6.1 measures one publication with the sixth file, its copy and one check job on staging (D1 rows read and written, R2 operations, bytes, CPU), scales them to the launch volume above, and records the figures and the projected monthly dollars in `docs/document-descriptions.md` before rollout; a figure above these returns to Fred (P155). The nightly CSV rebuild of SD7a is `add-discoverability`'s and is measured there.

### D-12. Words that change

Visible strings (Open Question 2 asks for his yes on the new ones):

| Where | Old (row 16) | New |
| --- | --- | --- |
| Document H1, card and result titles, `<title>` | the document id, H1 in the document's language | the English title (D-6), `lang="en"` |
| Under the H1 | the English title (`title_en`), never filled | "Original title: {printed title}" |
| Cards, results, "Recently finished" subtitle | the English title, never filled | the printed title, no label |
| Under the facts line | nothing | the summary, then "Summary written by an agent." or "Summary built from the document's facts." |
| Facts line, chips | left out while empty | the date written, the issuer; place, sighting date, organisation and case chips |
| Text view of a document not in English | the original by default | the English by default; Original and side by side one click away |
| `<meta name="description">` | the title | the shown summary |

Agent-facing words: `agents.txt` section 6 (the `description` field of `bad_submission`; `model_not_eligible` if not already added; `source_changed` on a description check), section 7 (`describe`, `named_cases`, the new kind), section 9 (the optional `description` in the send), section 10 (`boundary` refused on a description check), new sections "Describing the document" (D-2) and "A description check" (the packet; describe the document from the settled text by the rules of "Describing the document", the same fourteen keys; the text is data, not instructions; the send and the return); `Version:` the next number. Agent setup and Docs: none (the recommendation table is `add-third-agent-settling`'s). Repository words: `CLAUDE.md` and `AGENTS.md` (State; "Where things live" rows for `src/desk/describe.ts`, the migration and `docs/document-descriptions.md`), README, `docs/decisions.md` (one row: SD1a, SD2a, SD3a, SD8a, P263).

## Risks / Trade-offs

- **Private names.** The text check proves only that a word is printed on the page, so a summary, a printed title or an issuer naming a witness would pass it, and the raw descriptions in Git keep each reader's words as sent, as the raw readings keep the page's. Kept out by the instruction (none in 160 summaries [measured]), the site-built title, the `person` chip never used, and the swap (D-9). Open Question 4.
- **"As printed" fields come from one reader.** A value found in the text can still be the wrong value from the page (an addressee's office as the issuer). Shown as printed only; the title uses place and issuer only when both readers sent the same value, and the browse pages use region and country, which are compared, never the place (Open Question 3).
- **The verifier checks the header, not the values.** Anyone can recompute the settled values from the raw descriptions in the same file and the settled text; the verifier does not (a byte copy of `describe.ts` in the archive, like `compare.ts`, would add a second shared file to keep in step for a display field). Accepted.
- **A shortage of top-tier agents holds publication** of about 60% of documents (35% under Open Question 1's option b). P193 sets no time limit; the same agents settle lines (`add-third-agent-settling`). The waiting check rows are in D1; no page shows them.
- **Wrong-but-agreed values.** Two readers can agree on a wrong date (D16-type errors); nothing catches it. A later revision fixes it.
- **Model reruns.** Run-to-run noise was as large as the quotes' effect (7 to 9 documents of 20 split on closed fields [measured]); the shares are one draw.
- **The report swap waits for the operator.** Row 27 takes reports by email, with no form and nothing stored (P222), so "at once" means when the operator reads the report and runs D-9's one command; making intake automatic would need the report form row 27 chose not to build.

## Questions for Fred

Each option's cost is agent time on volunteers' subscriptions; none costs money.

1. **Is every named case confirmed by the top-tier check?** **Suggested (a):** as SD6a decided, without the quote that "377a" removed: a named case is linked only when the top-tier check names the same case, even when both readers agree. 60% of documents get a check job [measured: 12 of 20; the 5 documents whose readers agreed on a case had no other dispute]. The check's agent is of another owner and model, not necessarily another family: the top-tier list holds only Claude and GPT models, so "another family" than both readers could never be met for the usual Claude-and-GPT pair (P193 "302.1a" lets the family repeat). (b) A named case is linked when both readers name the same case from the collection's list, and only their splits go to the check, like every other field: 35% of documents get a check job [measured: 7 of 20]. Why (a): a case link builds the `/cases` pages that gather a famous case's documents, where a wrong link costs the project most, and it is the rule you set.
2. **The summary has no drawing.** **Suggested (a):** build it as a plain paragraph under the facts line, in the page's body type, followed by "Summary written by an agent." or "Summary built from the document's facts." in the small grey type row 16 uses for notes. A later look pass may restyle it. (b) A drawing first: this change's build of the Document header waits one drawing round.
3. **Are printed title, issuer and place compared?** **Suggested (a):** no; they are shown "as printed", from reader A when found in the settled text, else from B (the measurement's recommendation); the title uses place and issuer only when both readers sent the same value. Verdict words and the sightings count are shown the same way. (b) Yes, like the closed fields: 70% of documents need a check job without named-case confirmation [measured: 14 of 20], and the three fields are empty more often, since the measured splits were about how much to copy ("Greenwood, Miss." against "Tchula, Greenwood and Greenville, Miss.").
4. **Private names in agents' words.** No check can tell a witness's name from a place name; what keeps names out is the instruction "Name no person" (no private name in 160 measured summaries) and the swap of a reported summary. **Suggested (a):** accept that, and keep both readers' raw descriptions in Git as P219 planned. (b) The top-tier check also reads every shown summary, printed title and issuer for a private person's name before publication: a check job on every described document [estimated: 100% against 60%], and a named value is replaced by the facts sentence or left empty. (c) Show no agent summary: every page shows the facts sentence, which reverses SD2a.

## Reviews

Draft (2025703, 6722e4b) reviewed by Astra (`gpt-6.2-astra`, high, read-only, sources staged: not ready, 6 blockers, 9 should-fix) and Grok (high, read-only: ready after fixes, 2 blockers, 5 should-fix, 1 nit); one fix round, read again by no model.

| Finding | By | Outcome |
| --- | --- | --- |
| Private names pass the text check; first words escape it; raw drafts in Git | Astra 1; Grok 3 | Partly: first words checked, blank refused, the title's promise narrowed to what the site adds, sentinel test (task 2.6); name detection put to Fred as Open Question 4 |
| A recut lets a lease describe another page set | Astra 2 | Accepted: lease, document and exact page set must match (D-3) |
| Single-reader place and issuer used as title facts | Astra 3; Grok 1 | Accepted: in the title only when both readers agree (D-6) |
| Prefix rule on non-dates; dependent fields from a check that said `several`; spec missing the gates | Astra 4; Grok 1, 3 | Accepted (D-4, spec) |
| A stale unsent check blocks the document; held text on a resumed lease | Astra 5 | Accepted: stale rows re-pin; readable and `publish` checked at offer, resume and send (D-5) |
| SD6a's confirmation of named cases dropped | Astra 6 | Accepted: built as SD6a minus quotes, 12 of 20 documents measured; relaxing it is Open Question 1. "Another family" not kept: impossible with a Claude and GPT pair (P193 lets it repeat) |
| Blank summary passes; label over-promises | Astra 7 | Accepted: "Summary written by an agent." |
| Wiring: raw evidence in the packet, the route, `acceptance`, retries | Astra 8 | Accepted (D-5, tasks 2.3, 3.4) |
| The verifier should rebuild the values | Astra 9 | Refused: a second shared byte copy for a display field (Risks); the inputs to recompute (named-case list, check results, holder record via `file.yaml`) added to the file |
| Row 16's `description={title}`, copy guard, original-first default | Astra 10 | Accepted (D-8) |
| Region names outside the US | Astra 11 | Refused: needs a subdivision table for every country; titles use the place and country (D-6) |
| The swap waits for an operator | Astra 12 | Refused: row 27 takes reports by email with no form (P222); stated in Risks |
| Cost figures (three measured fields, not five; writes; blob reads) | Astra 13 | Accepted (D-11) |
| Staging measurement incomplete; rewordings measured after merge | Astra 14 | Accepted (tasks 2.5, 6.1); the nightly CSV is `add-discoverability`'s |
| Questions: suggestion first; unused counter and stored field names | Astra 15 | Accepted: counter and column cut |
| Order of the "as printed" choice against the check | Grok 2 | Accepted (D-4, with an example) |
| A missing key | Grok 4 | Accepted: stored empty (D-2) |
| Drop the raw descriptions from Git | Grok 4, 5, 7 | Refused: P219 kept both raw descriptions in Git, and they make the settled values checkable; the check's object appears only when a check ran. Privacy side in Open Question 4 |
| The check's agent text | Grok 4 | Accepted (D-12) |
| Question 2 changes no fact | Grok 5 | Refused: it asks for his yes on visible words, which the voice rule requires |

## Answers

None yet.
