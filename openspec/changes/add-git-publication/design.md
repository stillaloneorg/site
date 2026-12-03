## Context

Row 13 publishes each finished document to the archive repository and counts it once the merge is confirmed. It extends rows 03, 05, 07, 08, 09, 11 and 12 and rebuilds none of them. Facts were read on `main` at `5ea7a4c` (rows 01 to 09, 25 and 26), on the approved designs of rows 10 (`feat/add-hidden-tests-and-holds`, `e9f9caf`, P96 to P98), 11 (`feat/add-settle-queue`, `a8e688c`, P100) and 12 (`feat/add-translation-pipeline--proposal`, `fd248ec`, P108), merged into this branch, and on the archive repositories. Rows 10 to 12 are not built; where this design calls their functions it names the signatures their designs fix. Nothing is archived yet (P61).

| Fact | Where | Consequence here |
| --- | --- | --- |
| `registryClient(env, fetchFn)` signs an App JWT (`signJwt`, App ID 6007780), mints a token for installation 187843965 limited to `repositoryFor(env.ENVIRONMENT)` (`index-staging` or `index`, any other value throws) with `contents: read, pull_requests: read`, and wraps every response in `checked`, whose error names only the HTTP status. It reads refs, trees (refusing truncated ones), blobs, history and pull requests. | `src/registry/github.ts` | The token request moves into one exported helper; the archive writer mints its own token for its own repository (D-5). |
| The installation's permissions are `contents: write`, `metadata: read`, `pull_requests: write`, on selected repositories. Which repositories are selected could not be read with the integrator's token. | `GET /orgs/stillaloneorg/installations` [measured, 2026-12-03] | No new permission is needed; that `archive-staging` and `archive` are selected is Fred's check (task 2.4). |
| `stillaloneorg/archive` and `stillaloneorg/archive-staging` exist, private, each holding only the skeleton commit `c04b170` (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `LICENSE-CONTENT.md`, `README.md`, `TRADEMARK.md`, `docs/decisions.md`, `.github/`). The archive's `CLAUDE.md`: Fred merges every change while private; one folder per country; `file.yaml` holds scan addresses, fingerprints and page order; test pages are in no repository. `LICENSE-CONTENT.md` gives the attribution form. | `gh repo list stillaloneorg`, archive checkout [measured] | Row 13 sets the first content layout (D-2) and adds the verifier and its workflow (D-8). |
| The scheduled handler runs `runJob` for `totals`, `registry` and `leases` on `* * * * *` and `export` on `0 2 * * *`; each `runJob` writes R8 (`job_runs`): last attempt, last success, outcome, items changed and a 160-character note from the error message. Its job names are a closed union. | `src/index.tsx`, `src/desk/jobs.ts` | A `publication` job in the minute case (D-6). |
| `events` admits `kind = 'finished'` with `UNIQUE (kind, idem_key)` and triggers that refuse update, delete and replacement; `write(db, kind, key, statements)` returns the first receipt for a key. `documents_finished` is `count(DISTINCT document)` of `finished` events whose document still has units. `units.state` admits `finished`. | `migrations/0001_desk.sql`, `src/desk/write.ts`, `src/desk/totals.ts` | E6 is written once per document and revision through `write`, with the pages' `finished` state in the same batch (D-6). No totals change. |
| Page ids are `<file>/pNNN` (PDF position, three digits), documents `<file>/dNNN`, files `<project>/<holder file>`; an uncut file's pages are in `<file>/d000`. Each E2 `cutting` event holds the whole cut (`detail.documents`, ranges by PDF position) and the ids it retired (`detail.retired`); a recut that would retire a document holding a settled page is refused (`page_settled`). | `src/registry/sync.ts:120`, `src/desk/cutting.ts`, row 08 D-2, D-6, D-9 | `file.yaml` carries the newest cut and the union of retired ids (D-3). A published document's range cannot change. |
| `units` holds `file`, `holder_page`, `scan_use` (`shown`, `holder_link`, `none`), `scan_sha256` (null for pages without a shown scan), `holder_url` and `text_use` (`publish`, `held`). Scans are private, in `SCANS` at `scans/<file>/pNNN`. The registry validator requires project ids `[a-z0-9-]+` and allows any holder file name without `/`. `projects.commit` names the index commit last applied for the project; the page list there carries the holder file's `file_sha256`. | `migrations/0002`, `0005`, `src/registry/validate.ts`, `sync.ts` | `file.yaml` records each page's address and fingerprint and the index commit (D-3); file names are checked before they become paths (D-2). |
| Raw readings are in `SCANS` at `attempts/<lease>-<SHA-256>.json`, named by E1 `submitted` `detail.texts`, with each page's text SHA-256 in `detail.pages`. E4 `detail.rule` names the comparison rule (`layout-2`); `lines` keeps each item's UTF-8 byte spans into A and B; E5 `line_settled` holds `answer` (`a`, `b`, `text`, `neither`), `text` and the decider (`person`). `compare.ts` exports `compare`, `agreedText`, `excluded` and `rule`, and imports nothing. | `src/desk/leases.ts:421-458`, `src/desk/compare.ts`, row 09 D-6 to D-8, row 11 D-8 | The raw files and the audit come from these (D-4); the verifier runs a byte copy of `compare.ts` (D-8). |
| Row 11: `settledPage(db, scans, page)` returns `{page, document, revision, rule, text, passages}` or `null` (unsettled, an open line, text held); `settledDocument` returns the pages in `holder_page` order or `null`; the pure `settledText(a, b, rule, items)` gives the agreed text from texts and decisions already read. Passage ids are `<page id>/lN`, `N` the 1-based line of the agreed text; blank lines keep their number and are not passages. Nothing is stored. | row 11 `design.md` D-10 and hand-off | The original's source and its line ids (D-2). Its evidence is not in the return value: assumption A-1. |
| Row 12: English projects are `language` `en` or `en-…`; every other project needs English (205). `englishDocument(db, scans, document)` returns, in order, each block `{id, page, lines, source, sha256, english, round, revision}` with the round's source object, the E1 objects and hashes of translations A and B and the arbiter, the E2 ids and, for a flagged block, its E5 answer and text, or `null` until every block is ready. A block is a run of at most 4 non-blank lines of one page, named by its first line's id. A document gets one round; nothing can make a settled page settle again (row 12 Question 7). | row 12 `design.md` D-1, D-3, D-11 | The English and its evidence (D-4). Without a trigger for corrections, a document is published once (D-1, Question 6). |
| Row 10 builds only Fred's hold of an owner's agents of one family and the private seed export. No page is reserved, withheld or redone; a held agent's reading stays and is paid when its page settles (P92, P96). | row 10 `design.md` D-7, D-8 | Nothing of row 10 blocks or changes a publication. |
| Sizes: the staging dossier ARX 0197 has 20 pages in four documents (pages 1, 2, 3 to 17, 18 to 20) [measured: row 09 `design.md`, staging cut]; its scan images total 3,917,574 bytes [measured: `docs/scans-and-sync-cost.md`]. | staging runs | The cost estimate (Expected cost); scans never enter Git. |

Planning sources read: `12-plan/13-prompt-add-git-publication.md` (written 2026-12-02, before P92's rewrite of row 10 and before rows 11 and 12 were designed; every difference is in the Contradictions table), `00-brief.md`, `plan-final.md` rows 13 to 16; `data-inventory/sources.md` (E6, E9, R3, R8, F-04, F-23 and the files that are not tables); walkthrough R039, R044, R063, R067 to R073 and R104; `08-brainstorm/decisions-2026-11-28.md` (76, 80, 87, 88, 90, 97, 101, 177, 185, 205, 207, 210, 213, 214, 221), `repository-layout.md`, `platform-facts.md` sections 2 and 7; `14-panel/decisoes.md` through P118 (P19, P21, P24, P57, P64, P66, P67, P80, P92, P96, P97, P108, P109, P118); `comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: every finished document reaches the archive once, original and required English in one commit, with both raw readings and an audit from which a stranger rebuilds both texts byte for byte; the document is counted only after its merge is confirmed and its landed bytes are checked; lost replies, overlapping ticks and a failed database write after a merge leave exactly one E6; staging writes only `archive-staging`; nothing private or unsafe reaches Git, a pull request or a log.

Non-goals: corrections of published text, including hand pull requests, re-settled lines, re-translation and redrawn boundaries (Question 6, row 18); nightly stamps and the stamp check of the verifier (14); the slice run (15); Archive and Document pages and the citation format on them (16); disputes (18); removals (27); automatic merge and pull requests opened in a volunteer's name (Question 1); batches (Question 2); `routes.tsv` in `index`; the versioned release credits file (185), which belongs to the first release; tags.

## Decisions

### D-1. What is published, and when

A **candidate** is a current document (one with units) for which all of the following hold. The job reads them in D1 before it builds anything and again on every tick while its pull request is open (D-6):

- its project is a `collection` with `state = 'open'`;
- it is not a file's uncut `d000`, and its file has `cut_at` set (a reader's `boundary` puts the file back in the cutting queue; row 08 D-7);
- every page has `settled_at`, `text_use = 'publish'` and no open line; row 11's `settledDocument` returns it;
- for a project not in English (row 12 D-1's test), row 12's `englishDocument` returns it (every block ready, no unfinished round);
- it has no E6 and no `publications` row;
- no other document of its file has a `publications` row in `opening` or `open` (D-6);
- the registry mirror is current: the `registry` job's last success is at most 5 minutes old [estimated: a design choice; the sync runs every minute], so a rights change made in the registry has reached `units` before a candidate is chosen.

Nothing of row 10 enters: no page is reserved or withheld at launch, and Fred's hold of agents changes no reading (P92, P96). A document's first and only revision at launch is revision 1: nothing in rows 09 to 12 can change a settled page, and every correction of published text is row 18's (Question 6). The revision number is still part of every key, so the row that builds corrections adds revisions without renaming anything.

Not used as a gate: a project `paused` after its pull request opened leaves the pull request open (Fred decides whether to merge); only text held on a page, or a document that stops being current, closes it (D-6).

### D-2. Archive paths and file formats

**Folder:** `<country>/<project>/<holder file>/`, where `<country>` is the project id up to its first `-` (`br-an` → `br`, so `br/br-an/ARX.0.0.197/`), one folder per country in one archive (88, 213). A project id without `-`, or a holder file name that is empty, starts with `.`, contains `..`, a control character or `\`, or is over 100 bytes, is not published: its row gets state `failed` with reason `path` (D-6) [estimated: a design choice; no such name exists in the registry today]. A file name that differs from another only by case is refused the same way (row 08 left that check here).

Per document `dNNN` (the document id's last segment), all UTF-8, LF line ends, each ending in one newline:

| File | Content |
| --- | --- |
| `file.yaml` | D-3. Shared by the file's documents; rewritten whole by each publication of the file. |
| `dNNN.md` | For each page of the document in `holder_page` order: a marker line `=== pNNN ===`, then every line of the page's agreed text (row 11) in order; a non-empty line `N` is written as the line followed by two spaces and `<!-- lN -->`, an empty line as an empty line. |
| `dNNN.en.md` | Only for a project not in English. For each page: `=== pNNN ===`; then for each block (row 12) in order a line `<!-- lN -->` (or `<!-- lN-lM -->` for a block of several lines) followed by the block's English text and an empty line. |
| `dNNN.raw-1.md`, `dNNN.raw-2.md` | Reading A and reading B of each page: `=== pNNN ===`, the raw text byte for byte as the agent sent it, and one newline. The audit records each page's raw length in bytes, so the verifier splits by length and a marker-like line inside a reading cannot confuse it. |
| `dNNN.audit.json` | D-4. |

Example (invented text):

```
=== p003 ===
MINISTÉRIO DA AERONÁUTICA  <!-- l1 -->

Ofício nº 12 [illegible]  <!-- l3 -->
```

The line address is `<file>/pNNN/lN`, for example `br-an/ARX.0.0.197/p003/l3`: it contains neither the document nor the country, so it survives a redrawn boundary (repository layout; R067). A quotation that must freeze its wording also gives the commit. Line numbers are those of row 11 and never change at revision 1.

### D-3. `file.yaml`

Written as JSON, which is valid YAML, so the verifier parses it with no library [estimated: JSON is a subset of YAML 1.2]. Keys in this order:

```json
{
  "file": "br-an/ARX.0.0.197",
  "registry": {"repository": "stillaloneorg/index-staging", "commit": "<projects.commit>"},
  "pages": [
    {"page": "p001", "position": 1, "scan": "shown", "address": "scans/br-an/ARX.0.0.197/p001", "sha256": "<64 hex>", "text": "publish"},
    {"page": "p002", "position": 2, "scan": "holder_link", "address": "https://…", "sha256": null, "text": "publish"}
  ],
  "cut": [{"document": "d001", "first": 1, "last": 1}, {"document": "d002", "first": 2, "last": 2}],
  "retired": ["d005"]
}
```

- `pages`: every page of the file in `holder_page` order, published or not. `address` is the private bucket key for a shown scan (the public address is row 16's), the page's `holder_url` for a holder link, and `null` when no scan may be shown; `sha256` is `units.scan_sha256` or `null`. No text, no reader and nothing about unpublished pages beyond address, fingerprint and text permission.
- `cut`: the newest E2 `cutting` event of the file. `retired`: the union of `detail.retired` over all of the file's `cutting` events, sorted, without `d000` (repository decision 53).
- `registry`: the index repository and commit whose page list for this file carries the holder file's `file_sha256`, so a stranger with the holder's PDF can check it (Question 5).
- A later cut of the file's unpublished pages is written with the file's next publication; the archive copy may lag the private cut until then, and nothing published depends on the lag, because a published document's range cannot change (row 08 D-6).

### D-4. The audit, allow-listed

`dNNN.audit.json` is built field by field from the list below; nothing is copied from an attempt object, an event's `detail` or a row wholesale. Texts are copied only into the fields named.

```json
{
  "format": 1, "document": "br-an/ARX.0.0.197/d001", "revision": 1, "language": "pt", "rule": "layout-2",
  "readers": {"r1": {"owner": "<handle>", "family": "claude", "model": "<model>", "effort": "high", "project": true}},
  "pages": [{"page": "p001", "settled_at": 1764000000,
    "raw": [{"reader": "r1", "bytes": 2048, "sha256": "<hex>"}, {"reader": "r2", "bytes": 2101, "sha256": "<hex>"}],
    "choices": [{"a": [28, 29], "b": [27, 28], "answer": "b", "by": "<handle>"},
                {"a": [40, 52], "b": [39, 50], "answer": "text", "text": "<typed text>", "by": "<handle>"}]}],
  "english": {"ready_at": 1764100000, "translators": ["r3", "r4"], "arbiter": "r5",
    "blocks": [{"id": "p001/l1", "lines": [1, 4], "sha256": "<source hex>", "a": "<A>", "b": "<B>", "arbiter": "<merge>",
                "question": "<the arbiter's question>", "answer": "arbiter", "by": "<handle>", "lang": "pt"}]},
  "settlers": ["<handle>"], "deciders": ["<handle>"]
}
```

- **Readers** are keyed `r1`, `r2`, … in order of first use: the owner's handle (`former volunteer` for a deleted account, 177), the family, model and effort recorded with the E2 (effort `null` where none was recorded), and `project` for agents of project accounts. No agent id, agent name, key, email, GitHub id or event id.
- **Pages**: `raw` lists reading A then reading B; `choices` lists, for each item row 09's comparison left open, its final decision (`a`, `b` or `text` with the typed text) and the final decider's handle; items `compare` settles itself, and `neither` steps that only re-opened a line, are not listed (the verifier recomputes the first, the second change nothing). `settlers` lists everyone who decided any line of the document, `neither` included.
- **English** (absent for an English project): per block the source `sha256` pinned by row 12, both translations, the arbiter's text and question, and, for a flagged block, the person's answer (`a`, `b`, `arbiter` or `text` with `text`), handle and declared `lang`. `deciders` lists the flag deciders.
- **Withheld whole:** if any value would be missing or does not match its recorded hash (a raw object, a translation object, an E1 hash, a page's `settled_at` changed since the bundle was read), the document is not published and its row gets state `failed` with reason `evidence` (D-6). Nothing partial is written.

**Credits.** The audit names everyone above by handle (D-4, 76). The commit also carries one `Co-authored-by:` trailer per credited non-project person who is not deleted (Question 7): a person who signed in with GitHub (`people.github_id`) under their GitHub no-reply address `<id>+<login>@users.noreply.github.com`, the login read with `GET /user/<id>` [estimated: GitHub REST, to confirm at build], so the commit counts on their profile (platform facts 7a); anyone else under the project no-reply address `<handle>@users.noreply.stillalone.org`, which receives no mail. The commit's author and committer are the App's bot account (the default for a commit made with an installation token [estimated: GitHub REST, to confirm at build]); its `Signed-off-by:` is the operator's, Fred's no-reply address (P8, the archive's golden rule: the operator signs for work written by an agent).

**Attribution** follows `LICENSE-CONTENT.md`: the pull request body and `README.md` give the form "Still Alone, <document id>, <link to the file at the landed commit>, CC BY 4.0, <changes>"; the landed commit makes the version link (D-6).

### D-5. The writer

`src/registry/github.ts` exports `installationToken(env, repository, permissions, label, fetchFn)`: today's JWT signing and token request, with the error label (`Registry` or `Archive`) as a parameter so `checked`'s message keeps naming only the job and the HTTP status. `registryClient` calls it unchanged in effect (`contents: read, pull_requests: read`, its own repository), and keeps its approval and path checks.

`archiveFor(environment)` in `publication.ts`: `staging` → `stillaloneorg/archive-staging`, `production` → `stillaloneorg/archive`, anything else throws. The token is minted for that one repository with `contents: write, pull_requests: write`; no caller passes a repository (invariant 9). The `User-Agent` is `stillalone-publisher`.

REST calls, in order, each through `checked`, writes one at a time at least 1 s apart and stopping the tick on a `403` or `429` with a rate-limit header [estimated: platform facts 7c]:

1. `GET git/ref/heads/main` → base commit; `GET git/commits/<base>` → base tree.
2. `POST git/trees` with `base_tree` and the candidate's files as inline `content` entries (mode `100644`, type `blob`).
3. `POST git/commits` with the tree, the base as parent, and the message: title `Publish <document id> (revision 1)`, a body naming the page count and the project, the co-author trailers and the sign-off (D-4).
4. `POST git/refs` for `refs/heads/<branch>`; a `422` because the ref exists is not an error (D-6).
5. `POST pulls` with `head` = the branch and `base` = `main`, title as the commit, body: the document id, page count, language, the verifier command, the attribution line, and no text; a `422` because one exists leads to `GET pulls?head=stillaloneorg:<branch>&state=all`.
6. On later ticks: `GET pulls/<number>`; once merged, `GET contents/<folder>?ref=<merge_commit_sha>`, whose entries give each landed file's Git blob id.

The branch is `publish/<first 16 hex of SHA-256 of the document id>/r1-<first 12 hex of the candidate's file digest>`: a name with no holder-supplied characters, fixed by the document, the revision and the candidate's bytes, so a retry finds the same branch and a changed candidate gets a new one. The candidate's file digest is the SHA-256 of the lines `<path>\t<Git blob id>\n` sorted by path.

### D-6. The publication job

`publish(env, at)` runs in the minute cron as `runJob(env.DB, "publication", at, …)`; a failure is recorded in R8 and logged as one fixed line, and never fails the minute tick (as the registry sync). Its count is the number of rows whose state changed.

`publications` (D-7) holds one row per document and revision. States: `opening` (the row is written before the first GitHub write), `open` (pull request known), `merged` (E6 written), and the stops `closed` (closed without merge, by anyone), `withdrawn` (the job closed it because the document stopped being a candidate), `changed` (the landed files differ from the candidate) and `failed` (evidence or path refused before any GitHub write). A stopped row is never retried by the job; the cost note gives the integrator's one-statement command that deletes such a row once the cause is repaired, on Fred's word.

Each tick:

1. **D1 first.** Read the rows in `opening` or `open`, oldest `checked_at` first, at most 10, and the oldest candidate (D-1) through the partial index `units_publish`. With neither, stop: no GitHub call [estimated: an idle tick costs 2 D1 reads].
2. **Registry fresh**, else fail the tick (R8 note `registry stale`), before any GitHub call.
3. **Open rows.** For each: if the document is no longer a candidate on the D1 conditions (a page's text held, or the document no longer current), close the pull request (`PATCH pulls/<n>` `state: closed`) and set `withdrawn`. Otherwise read it: still open → `checked_at`; closed without merge → `closed`; merged → check that the base is the environment's repository and `main`, read the folder at `merge_commit_sha` and compare every candidate path's blob id with the row's `files`; equal → the E6 batch (below); different or missing → `changed` (R8 note, no E6).
4. **One new candidate.** Build its bundle (D-2 to D-4): read D1, read the R2 objects and check every hash, render the files, compute their Git blob ids (`SHA-1` of `blob <length>\0<bytes>`) and SHA-256s. A refused bundle → insert the row as `failed` with a reason (`evidence`, `path`, `size`). A file over 1 MB or a bundle over 5 MB is refused as `size` [estimated: GitHub recommends objects under 1 MB, platform facts 7d; 5 MB is a design choice far above a 20-page document]. Otherwise insert the row in `opening` with branch and `files`, under the primary key: a second tick that chose the same document fails the insert and stops. Then make calls 1 to 5 and set `open` with the pull request number and head.
5. **Rows left in `opening`** (a lost reply, a crash): the next tick rebuilds the bundle and repeats calls 1 to 5: an existing ref (`422`) and an existing pull request (`422`, then found by its head) are used as they are, so a lost creation reply leads back to the same pull request. If the rebuilt files differ, the row takes the new branch first.

**The E6 batch**, one `write(db, "finished", "publication:<document>:1", …)`: the E6 with `action = 'finished'`, `collection`, `document`, `n` = pages, `ref` = the landed commit, `detail` = `{"revision": 1, "repository", "pr", "commit", "pages": [page ids], "files": {path: SHA-256 of the file's bytes}}` (row 14 reads `files`); `UPDATE units SET state = 'finished', changed_at` for the document's pages; `UPDATE publications SET state = 'merged', landed, checked_at`. D1 runs the batch as one transaction, so a failed write leaves the row `open` and the next tick redoes it; a tick that finds the E6 already written gets the first receipt from `write` and changes nothing. `documents_finished` counts the document from the next minute's totals.

**Overlap.** Whether two minute invocations can overlap is not confirmed in Cloudflare's documentation [estimated: unconfirmed]; the design does not depend on it: the row's primary key admits one opener, the branch name is the same for the same bytes, GitHub refuses a second ref and a second pull request for one head, and the E6 key admits one event.

**N.** One new pull request per tick and at most 10 open rows read: at most 60 new pull requests an hour, 4 content-creating writes each, 240 an hour against GitHub's 500 an hour and 80 a minute [estimated: platform facts 7c]. One open pull request per holder file keeps `file.yaml` from conflicting between two pull requests. Measured on staging (task 8.3).

**Not checked by the job:** who merged. While private only Fred can merge, and the landed bytes are what is counted.

### D-7. Migration `0010_git_publication.sql`

Row 11 takes `0008` and row 12 `0009`; row 10 adds none (P96). If another change lands `0010` first, this one takes the next free number.

```sql
CREATE TABLE publications (
  document TEXT NOT NULL,
  revision INTEGER NOT NULL,
  file TEXT NOT NULL,
  repository TEXT NOT NULL,
  branch TEXT NOT NULL,
  files TEXT NOT NULL,              -- JSON {path: Git blob id} of the candidate
  state TEXT NOT NULL CHECK (state IN ('opening', 'open', 'merged', 'closed', 'withdrawn', 'changed', 'failed')),
  reason TEXT,                      -- a fixed code for a stop: evidence, path, size, ineligible, closed, changed
  pr INTEGER,
  head TEXT,
  landed TEXT,
  opened_at INTEGER NOT NULL,
  checked_at INTEGER,
  PRIMARY KEY (document, revision)
);
CREATE INDEX publications_live ON publications(checked_at) WHERE state IN ('opening', 'open');
CREATE INDEX publications_file ON publications(file) WHERE state IN ('opening', 'open');
CREATE INDEX units_publish ON units(document) WHERE settled_at IS NOT NULL AND state <> 'finished';
```

- `units_publish` holds settled pages not yet finished, so the candidate query reads the backlog, not every page. The query plan is recorded at build.
- `publications` goes into `export.ts`'s `tables` (it references no other table); the export and restore tests list it.

### D-8. The verifier and the archive workflow

In both archive repositories (Question 3):

- `scripts/verify.ts`, run as `node scripts/verify.ts <country>/<project>/<file>/dNNN [--scans <dir>]` with Node.js 24, which runs TypeScript files directly as the site's own scripts do (`node scripts/import-benchmark.ts`) [measured: `CLAUDE.md`]. No dependency.
- `scripts/rules/layout-2.ts`: a byte copy of the site's `src/desk/compare.ts` for rule `layout-2`, with its SHA-256 in `scripts/rules/SHA256SUMS`. The site's test checks that `compare.ts` still has that SHA-256 while its `rule` is `layout-2`, so a change to the comparison must take a new rule name and a new copy; the archive's test checks its copy against the same sum.

Checks, in order; the first failure prints the check, the file and the page or block id, never text:

1. `file.yaml` parses; the document is in `cut`; the audit's pages are that range in order; scan fingerprints in the audit, where present, equal `file.yaml`'s.
2. Each raw file splits into the audit's pages by marker and recorded length; each page's SHA-256 equals the audit's.
3. The audit's `rule` has a copy in `scripts/rules/`, else exit 2.
4. For each page: `compare(a, b)`, the open items matched one to one by span to `choices`, and `agreedText` with the settled-by-B items and the choices; then D-2's rendering. The result must equal `dNNN.md` byte for byte, markers, line ids and final newline included.
5. For a project not in English: blocks derived from the rebuilt text by row 12's rule must match the audit's ids, lines and SHA-256s; each block's English must be the arbiter's text, or the decided answer's text; D-2's rendering must equal `dNNN.en.md` byte for byte. For an English project, `dNNN.en.md` must not exist.
6. With `--scans <dir>`: each shown page's file `<dir>/pNNN.png` or `.jpg` must have the recorded SHA-256. Without it, the verifier says scan fingerprints were not checked.

Exit codes: `0` everything matches; `1` a check failed; `2` usage, a missing file or an unknown rule (Question 3). Row 14 adds the stamp check and its codes to the same script.

Fixtures: one invented two-page Portuguese document (one item decided by typed text, one flag decided) in the site's `test/fixtures/archive/`, rendered by the Workers test and compared byte for byte; the same files, with the same `SHA256SUMS`, in the archive's `test/fixtures/`, verified by `scripts/verify.test.ts` (`node --test`), which also changes one character of each file and expects exit 1.

`.github/workflows/verify.yml` runs on every pull request to `main`: Node 24, `node --test scripts/`, `cmp CLAUDE.md AGENTS.md`, and `verify.ts` on each document folder the pull request changes. No secret; read-only permissions. Fred merges a document pull request only when it passes (Question 1).

**One recipe (R070).** The archive's README and row 16's Document page give the same commands: `git clone`, `git checkout <commit>`, `node scripts/verify.ts br/br-an/ARX.0.0.197/d001`, and the expected exit code; row 14 adds the stamp step; About's illustration (row 25) points there.

### D-9. Publication state for rows 16 and 24 (R104)

`publicationState(db, document)` in `publication.ts` returns one of:

- `{state: "published", revision, commit, pr, at}` from the E6;
- `{state: "publishing", pr, since}` for a row in `opening` or `open`;
- `{state: "stopped", reason, pr}` for `closed`, `withdrawn`, `changed` or `failed`;
- `{state: "english_pending", since}` when every page is settled, the project needs English and `englishDocument` would return `null` (read from row 12's `english` table, without R2);
- `null` otherwise (still being read or settled).

A failed query throws; the caller shows a gap. R8's `publication` row gives the job's last attempt, last success, outcome and note. No new total: `documents_finished` stays the one count of published documents (invariant 2, P24).

### D-10. Every copy of a document's text (for row 27)

A document's text is in its `dNNN.md`, `dNNN.en.md`, both raw files and its audit (typed texts, the translations and the arbiter's question) in the archive, and privately in the `attempts/` and `english/` objects of `SCANS`. `file.yaml` holds none. Row 27 withdraws by a later commit that removes or replaces those files and marks the document id, without rewriting history (210, R072); E6 stays.

### D-11. What does not change

No points: publication is not work in `accept.ts` and earns nothing (invariant 13). `agents.txt` is unchanged: agents never call publication; the server publishes accepted work. No page, route, style or browser script.

## Expected cost (P21)

Per published document of 20 pages [estimated: count of the calls in D-5 and D-6; measured at build in `docs/git-publication-cost.md`]:

| Step | GitHub calls | D1 | R2 |
| --- | --- | --- | --- |
| Idle tick | 0 | 2 reads | 0 |
| Opening | 1 token, 2 reads, 4 writes, 1 per GitHub-linked co-author | the candidate, row 11's and row 12's reads, the insert | the raw objects (1 or 2 per send that read the document), row 12's 4 English objects |
| Each tick while Fred has not merged | 1 token, 1 read | 1 update | 0 |
| Confirmation | 1 token, 2 reads | 1 batch | 0 |

- **Bytes.** For 20 pages at about 2 KB a page for each text [estimated: `repository-layout.md`]: original 40 KB, two raw readings 80 KB, English 40 KB, and an audit holding two translations and the arbiter's text, about 130 KB with choices and credits, so about 290 KB of files and an inline tree request of about 300 to 400 KB [estimated: the same density]. No scan byte: the dossier's 3,917,574 bytes of images stay in R2 [measured: `docs/scans-and-sync-cost.md`]. The build reports the fixture's commit bytes, largest file and request size, and staging's.
- **Limits.** A tick uses well under 100 subrequests and 1,000 D1 queries against the paid plan's limits [estimated: platform facts 2; `docs/d1-size-and-cost.md`]. GitHub: while a pull request waits for Fred, 2 calls a minute, 120 an hour, beside the registry's 120 an hour, against 5,000 an hour for the installation [estimated: `docs/scans-and-sync-cost.md`]. CPU: one comparison per page (row 11 already runs it) and hashing about 300 KB; measured on staging.
- **Pages.** None changes: 0 bytes added to any page, script or style [measured: file boundary of this change]. The job runs off the request path.

## Risks

- **A rights change between a tick and Fred's merge.** A page held in the registry is seen by the next tick, which closes the pull request; Fred can merge inside that minute (plus the registry's own minute) [accepted: rare, and a landed document is withdrawn by a later commit, 210].
- **A pull request Fred closes or edits** stops at `closed` or `changed` and is retried only after the integrator deletes its row on Fred's word [accepted: rare, recoverable].
- **One pull request per holder file at a time** makes a file's documents publish one after another, one merge each (four for ARX 0197).
- **Fred's merges are the throughput** while private (Question 1); the job opens at most 60 an hour.
- **The App's commit identity and the no-reply domain** are not confirmed until the build reads them from a real commit (D-4, Question 7).
- **Raw readings are public with the document** (Question 4): a reading's mistakes are visible beside the settled text, which is what lets a stranger check it.
- **Holder-link pages carry no page fingerprint** (Question 5).
- **Seed pages in a repository.** Under P97 the first slice publishes on `archive-staging`; whether "discarded" deletes that repository or only its content is owed before the slice run (P97), and binds invariant 5 once those pages become test pages.

## Rollback

Stop the job (remove its line from the minute case and deploy). Leave open pull requests for Fred to merge or close; the next deploy with the job confirms merged ones. Keep `publications`, E6 and the archive's commits: a mistake that landed is corrected by a new commit, never by rewriting history without Fred and legal review (210).

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Reserved test pages, withheld readings, holds blocking publication | Prompt items 3, 5, tests "A reserved test page never reaches Git" | Nothing is reserved or withheld at launch; Fred's hold is of agents and changes no reading (P92, P96, row 10 D-7). Dropped |
| Redo after a hold; "A corrected original keeps the old pair"; "Redo after a hold appends a revised E6" | Prompt item 7 and tests | No redo at launch (P92); no row before 18 can change a settled page; every correction goes to row 18 (Question 6) |
| Row 13 wires the correction trigger of row 12 | Row 12 Question 7 (a), approved (P108): "Row 13, whose repair is the first thing planned to change a settled page (or row 18 if it comes first)" | Row 13's repair was the redo P92 removed; the first change to a settled page is a dispute (18). Question 6 puts this to Fred; the default moves it to row 18 |
| Hand pull requests credited in a person's name | `plan-final.md` row 13; prompt item 8 and Question 6 | Question 6: with no correction path, a hand edit cannot be replayed by the verifier; default to row 18, with disputes (90) |
| Row 10 Question 8 before the first write | Prompt | Decided as P97 (164.5d): publish on the private staging copy, export the seed, discard |
| Migration `0011` | Prompt (assumed row 10 took `0010`) | `0010`: row 10 adds none (P96) |
| Verifier in Python 3 with a reader for a YAML subset | Prompt Question 3 | Node 24 with a byte copy of `compare.ts`, `file.yaml` written as JSON (D-3, D-8); Question 3 |
| "Merged automatically" and pull requests in a volunteer's own name | Decision 80 | Fred merges while private (archive `CLAUDE.md`); automatic merge is Question 1 (b); a volunteer's own name needs a user token and is not built |
| Release credits file | 185 | Credits in each audit and commit; the versioned file belongs to the first release |
| `routes.tsv` | `repository-layout.md` | Deferred (prompt item 1) |
| Row 14 reuses row 13's range of merged commits | Prompt items 6 and 8 | Row 13 keeps no history cursor (hand pull requests are row 18's); row 14 reads its own range and the `files` of each E6 |
| The original's evidence | Row 11 returns only the agreed text and passages | Assumption A-1 |

## Assumptions

- **A-1.** Row 11's build returns, beside `settledPage`'s text, the evidence it already reads: both raw texts with their E1 object names and hashes, and each open item's final decision with its decider. If it does not, this build adds those fields to `settledPage`'s return (task 4.1), without a second read of the same rows.
- **A-2.** Row 12's `englishDocument` returns what its D-11 lists; the audit takes the translations' texts from the objects it names.
- **A-3.** Every person has a handle (row 04: a handle is set at sign-up and is public from the start).

## Open Questions for Fred

Each has a proposed default, (a), which this design builds.

1. **Who merges document pull requests?** (a) You merge each one while private, after the archive workflow's verifier passes; nothing needs a new secret; at launch, with merge rules switched on (221), the rule stays until you change it. (b) The App merges a pull request itself once the verifier passes (decision 80); an exception to the archive's rule that you merge, and the job adds one merge call with the expected head. (c) You merge without a workflow, running the verifier yourself when you want. (a) keeps every change to the archive in your hands while it is private; at launch volume that is one merge per finished document. Private repositories on the free plan have a monthly allowance of Actions minutes [estimated: GitHub's plan page, not read today]; each run takes about a minute.
2. **One pull request per document, or batches?** (a) One per document, one open per holder file, at most one new one a minute. (b) Batches of documents per pull request, one commit each (repository layout, above about 1,000 a day). (a) until the measured rate needs (b).
3. **Where does the verifier live and what runs it?** (a) `archive/scripts/verify.ts` on Node.js 24, with a byte copy of the site's comparison code pinned by its SHA-256, and `file.yaml` written as JSON; exit codes 0 match, 1 failed, 2 usage or missing prerequisite. (b) A Python 3 port of the comparison with a reader for a YAML subset, as the prompt proposed. (a) runs the very code that settled the text, so there is no port to drift; the cost is that a stranger needs Node 24.
4. **Do both raw readings go to Git?** (a) Yes, beside the settled text, as the layout and invariant 1 require for the replay. (b) Only their fingerprints, the readings staying private. (a): without the readings nobody outside can rebuild the text.
5. **What is published for pages shown only by the holder's link?** Production `br-an` may only link to the holder's scans (row 05), and such pages have no page fingerprint. (a) Publish: `file.yaml` records the holder's address and the PDF position with the fingerprint marked missing, and names the index commit whose page list carries the whole PDF's `file_sha256`, so a stranger can check the file they download; the text check is unaffected. (b) Hold such documents until you approve a rule. (b) blocks every production Brazilian document.
6. **Who builds corrections of published text?** Nothing in rows 09 to 12 can change a settled page; your answer 7a on row 12 gave the trigger to "row 13, whose repair is the first thing planned to change a settled page (or row 18 if it comes first)", and row 13's repair was the redo P92 removed. (a) Row 13 publishes first revisions only; row 18 (disputes) builds every correction: hand pull requests credited by handle (decision 90, R039), re-settled lines, re-translation of changed passages (row 12's `dueBlocks`), a corrected pair replacing the old one in one commit, and redrawn boundaries of published documents. Until then a non-desk pull request that changes a document fails the verifier. (b) Row 13 also credits hand pull requests: the desk reads the archive's merged commits and appends E6 `revised` with the author's handle, and the verifier learns recorded hand edits. (c) (b) and also re-settlement in the desk as row 12's 7a describes. (a) keeps this row to what the first slice needs; corrections are one design in one row.
7. **Who is named on the App's commits?** (a) A `Co-authored-by:` trailer for every credited person who is not a project account and not deleted: those who signed in with GitHub under their GitHub no-reply address (so it counts on their GitHub profile, decision 76), everyone else under `<handle>@users.noreply.stillalone.org`; the sign-off is yours as operator (P8). This makes public which GitHub account belongs to a handle; today's Terms say the handle is public but not that; the lawyer-reviewed Terms you need before production (P78) gain one sentence saying so. (b) No trailers: credits only in the audit. (a) is decision 76; (b) gives nobody GitHub credit.

## What rows 14, 15, 16, 18, 24 and 27 can rely on

| Name | File | Use |
| --- | --- | --- |
| Archive layout and formats | D-2, D-3, D-4 | `<country>/<project>/<file>/file.yaml`, `dNNN.md`, `dNNN.en.md`, `dNNN.raw-1.md`, `dNNN.raw-2.md`, `dNNN.audit.json` (14, 16, 27) |
| E6 `finished` | `events` | key `publication:<document>:<revision>`, `ref` = landed commit, `detail.files` = path → SHA-256 of the bytes at that revision, `pr`, `repository` (14's stamped check; 16's revision history) |
| `publications` | `0010` | the queue and each document's pull request and state |
| `publicationState(db, document)` | `src/desk/publication.ts` | published, publishing, stopped or English pending (16, 24) |
| `archiveFor`, `installationToken`, the writer's calls | `publication.ts`, `github.ts` | 14 opens its nightly pull request the same way |
| `scripts/verify.ts` and its exit codes | archive | 14 adds the stamp check; 15 and 34 run it from a clean checkout |
| Copies of a text | D-10 | 27 withdraws them |
| Corrections | Question 6 | 18 builds them, starting from row 12's `dueBlocks` and the revision number in every key |
