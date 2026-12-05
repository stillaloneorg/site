## Context

Row 13 publishes each finished document to the archive repository and counts it once the merge is confirmed. It extends rows 03, 05, 07, 08, 09, 11 and 12 and rebuilds none of them. Facts were read on `main` at `5ea7a4c` (rows 01 to 09, 25 and 26; `main` has since taken only staging fixes, `6828230`, P121), on the approved designs of rows 10 (`feat/add-hidden-tests-and-holds`, `e9f9caf`, P96 to P98; its build is merged into that branch as `cc71643`, P119, not yet on `main`), 11 (`feat/add-settle-queue`, `a8e688c`, P100) and 12 (`feat/add-translation-pipeline--proposal`, `a7e0eb9`, P108 and its review fixes), merged into this branch, and on the archive repositories. Rows 10 to 12 are not on `main`; where this design calls their functions it names the signatures their designs fix. Nothing is archived yet (P61).

| Fact | Where | Consequence here |
| --- | --- | --- |
| `registryClient(env, fetchFn)` signs an App JWT (`signJwt`, App ID 6007780), mints a token for installation 187843965 limited to `repositoryFor(env.ENVIRONMENT)` (`index-staging` or `index`, any other value throws) with `contents: read, pull_requests: read`, and wraps every response in `checked`, whose error names only the HTTP status. It reads refs, trees (refusing truncated ones), blobs, history and pull requests. | `src/registry/github.ts` | The token request moves into one exported helper; the archive writer mints its own token for its own repository (D-5). |
| The installation's permissions are `contents: write`, `metadata: read`, `pull_requests: write`, on selected repositories. Which repositories are selected could not be read with the integrator's token. | `GET /orgs/stillaloneorg/installations` [measured, 2026-12-03] | No new permission is needed; that `archive-staging` and `archive` are selected is Fred's check (task 2.4). |
| `stillaloneorg/archive` and `stillaloneorg/archive-staging` exist, private, each holding only the skeleton commit `c04b170` (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `LICENSE-CONTENT.md`, `README.md`, `TRADEMARK.md`, `docs/decisions.md`, `.github/`). The archive's `CLAUDE.md`: Fred merges every change while private; one folder per country; `file.yaml` holds scan addresses, fingerprints and page order; test pages are in no repository. `LICENSE-CONTENT.md` gives the attribution form. Code in the project is Apache 2.0 (207). | `gh repo list stillaloneorg`, archive checkout [measured] | Row 13 sets the first content layout (D-2) and adds the verifier, its licence and its workflow (D-8). |
| The scheduled handler runs `runJob` for `totals`, `registry` and `leases` on `* * * * *` and `export` on `0 2 * * *`, each in its own `ctx.waitUntil`, so they run at the same time. Each `runJob` writes R8 (`job_runs`): last attempt, last success, outcome, items changed, and a note of the first 160 characters of the error message. Its job names are a closed union. | `src/index.tsx`, `src/desk/jobs.ts` | A `publication` job chained after the registry sync (D-1, D-6); every error it throws carries a fixed code, never a message from data (D-6). |
| `events` admits `kind = 'finished'` with `UNIQUE (kind, idem_key)` and triggers that refuse update, delete and replacement; `write(db, kind, key, statements)` returns the first receipt for a key. `events` has no index on `document`. `documents_finished` is `count(DISTINCT document)` of `finished` events whose document still has units. `units.state` admits `finished`. | `migrations/0001_desk.sql`, `src/desk/write.ts`, `src/desk/totals.ts` | E6 is written once per document and revision through `write`, with the pages' `finished` state in the same batch (D-6); a partial index serves the E6 lookups (D-7). No totals change. |
| Page ids are `<file>/pNNN` (PDF position, three digits), documents `<file>/dNNN`, files `<project>/<holder file>`; an uncut file's pages are in `<file>/d000`. Each E2 `cutting` event (`kind = 'work'`, key `cut:<lease>`) holds the whole cut (`detail.documents`, full ids, ranges by PDF position) and the ids it retired (`detail.retired`, never `d000`); a recut that would retire a document holding a settled page is refused (`page_settled`); a `boundary` return clears `files.cut_at`. | `src/registry/sync.ts:120`, `src/desk/cutting.ts`, `src/desk/leases.ts`, row 08 D-2, D-5 to D-9 | `file.yaml` carries the newest cut and the union of retired ids (D-3). A published document's range cannot change. |
| `units` holds `file`, `holder_page`, `scan_use` (`shown`, `holder_link`, `none`), `scan_sha256` (null for pages without a shown scan), `holder_url` and `text_use` (`publish`, `held`). Scans are private, in `SCANS` at `scans/<file>/pNNN`. The registry validator requires project ids `[a-z0-9-]+`, allows any holder file name without `/`, and any `holder_url` starting with `http`. `registry_files` records, for each index path, the blob and commit last accepted; the page list `projects/<project>/<file>.yaml` carries the holder file's `file_sha256` where the holder publishes one (it may be null). `projects.commit` changes only with the project's own file. | `migrations/0002`, `0005`, `src/registry/validate.ts`, `sync.ts:92-129` | `file.yaml` pins the page list's commit and blob from `registry_files` (D-3); names and URLs are checked before they reach Git (D-2). |
| Raw readings are in `SCANS` at `attempts/<lease>-<SHA-256>.json`, named by E1 `submitted` `detail.texts`, with each page's text SHA-256 in `detail.pages`; one attempt object can hold pages of several documents. Texts are stored as sent: CR, CRLF and trailing newlines stay. E4 `detail.rule` names the comparison rule (`layout-2`); `lines` keeps each item's UTF-8 byte spans into A and B; E5 `line_settled` holds `answer` (`a`, `b`, `text`, `neither`), `text` and the decider (`person`). `compare.ts` on `main` exports `compare`, `agreedText(a, b, choices)` with `Choice = {span, side: "A" \| "B"}`, `excluded` and `rule`, and imports nothing; row 11 extends `Choice` with typed text. | `src/desk/leases.ts:421-458`, `src/desk/compare.ts`, row 09 D-6 to D-8, row 11 D-8 | The raw files and the audit come from these (D-4); the verifier runs a byte copy of `compare.ts` as row 11 leaves it (D-8). |
| Row 11: `settledPage(db, scans, page)` returns `{page, document, revision, rule, text, passages}` or `null` (unsettled, an open line, text held); `settledDocument` returns the pages in `holder_page` order or `null`; the pure `settledText(a, b, rule, items)` gives the agreed text from texts and decisions already read. Passage ids are `<page id>/lN`, `N` the 1-based line of the agreed text; blank lines keep their number and are not passages. Typed text is stored with `\r\n` and `\r` as `\n`. Nothing is stored. A raw object lost after an offer makes `settledPage` refuse the page; row 11 names its repair as row 13's. | row 11 `design.md` D-8, D-10, Risks, hand-off | The original's source and its line ids (D-2). Its evidence is not in the return value: assumption A-1. Repair: row 18 (Question 4 (i)). |
| Row 12: English projects are `language` `en` or `en-…`; every other project needs English (205). `englishDocument(db, scans, document)` returns, in order, each block `{id, page, lines, source, sha256, english, round, revision}` with the round's source object (`{document, pages: [{page, revision, settled_at}], passages}`), the E1 objects and hashes of translations A and B and the arbiter, the E2 ids with agent, family, model and person, and, for a flagged block, its E5 answer and text; it returns `null` until every block is ready and throws on a missing or changed object. A block is a run of at most 4 non-blank lines of one page, named by its first line's full id. Each E1 `submitted` carries per passage the SHA-256 of `JSON.stringify([text, question ?? null])`. A document with no non-blank line gets a round with no block, ready at once. The `english` table holds `opened_at` and `ready_at` per round. A document gets one round; nothing can make a settled page settle again (row 12 Question 7). | row 12 `design.md` D-1, D-3 to D-5, D-11 | The English and its evidence (D-4). Without a trigger for corrections, a document is published once (D-1, Question 4). |
| Row 10 builds only Fred's hold of an owner's agents of one family and the private seed export. No page is reserved, withheld or redone; a held agent's reading stays and is paid when its page settles (P92, P96). P97: the first slice publishes on the private staging copy, the seed is exported, then the copy is discarded. | row 10 `design.md` D-7, D-8; P97 | Nothing of row 10 blocks or changes a publication; the slice's disposal is checked before it runs (task 8.1). |
| Sizes: the staging dossier ARX 0197 has 20 pages in four documents (pages 1, 2, 3 to 17, 18 to 20) [measured: row 09 `design.md`, staging cut]; its scan images total 3,917,574 bytes [measured: `docs/scans-and-sync-cost.md`]. | staging runs | The cost estimate (Expected cost); scans never enter Git. |

Planning sources read: `12-plan/13-prompt-add-git-publication.md` (written 2026-12-02, before P92's rewrite of row 10 and before rows 11 and 12 were designed; every difference is in the Contradictions table), `00-brief.md`, `plan-final.md` rows 13 to 16; `data-inventory/sources.md` (E6, E9, R3, R8, F-04, F-23 and the files that are not tables); walkthrough R039, R044, R063, R067 to R073 and R104; `08-brainstorm/decisions-2026-11-28.md` (76, 80, 87, 88, 90, 97, 101, 177, 185, 205, 207, 210, 213, 214, 221), `repository-layout.md`, `platform-facts.md` sections 2 and 7; `14-panel/decisoes.md` through P121 (P8, P19, P21, P24, P57, P64, P66, P67, P80, P92, P96, P97, P108, P109, P118); `comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: every finished document reaches the archive once, original and required English in one commit, with both raw readings and an audit from which a stranger rebuilds both texts byte for byte; the document is counted only after its merge is confirmed and its landed bytes are checked; lost replies, overlapping ticks and a failed database write after a merge leave exactly one E6; staging writes only `archive-staging`; nothing private or unsafe reaches Git, a pull request or a log.

Non-goals: corrections of published text and repair of lost evidence (Question 4); nightly stamps and the stamp check of the verifier (14); the slice run (15); Archive and Document pages and the citation format on them (16); disputes (18); removals (27); automatic merge; batches of documents per pull request (one per document until a measured rate needs batches, repository layout); `routes.tsv` in `index`; the versioned release credits file (185), which belongs to the first release; tags.

## Decisions

### D-1. What is published, and when

Three separate checks, all in D1:

- **Ready** (a document may be published): a current document (one with units), not a file's uncut `d000`, whose file has `cut_at` set (a reader's `boundary` puts the file back in the cutting queue; row 08 D-7); its project a `collection` with `state = 'open'`; every page with `settled_at`, `text_use = 'publish'`, `state <> 'finished'` and no open line; for a project not in English (row 12 D-1's test), a round of the document with `ready_at` set and none without. The oldest ready document first: by `coalesce(` its latest round's `ready_at`, its latest page `settled_at` `)`, then document id.
- **Claimable** (the job may start on it now): ready, no `publications` row for the document and revision, and no row in `opening` or `open` for its file (a unique partial index, D-7).
- **Still publishable** (a pull request in progress stays): every page of the candidate still a unit of the document with `text_use = 'publish'` and no open line, and no other page added to the document. A cleared `files.cut_at` (a sibling document returned with `boundary`) or a paused project does not withdraw: the document's range cannot change, and Fred decides whether to merge.

**Registry first.** The minute case runs the publication job in the same `ctx.waitUntil` as the registry sync, after it settles (`try … finally`). When the tick has work (D-6 step 1) and the registry job's last success is not this tick's, the job fails with `registry stale` before any GitHub call, so a rights change merged in the index reaches `units` before the job reads them. The job checks "ready" again immediately before its first GitHub write. What remains is the window between a tick and Fred's merge (Risks).

**Evidence.** The bundle reads row 11's `settledDocument` and row 12's `englishDocument`. If either returns `null` although D1 says ready (a page held or reopened between the reads), the tick writes nothing and the run fails with `not ready`, so a lasting disagreement between D-1's query and rows 11 and 12 shows in R8 instead of repeating unseen. If either throws, or a hash does not match, the document stops as `failed` with reason `evidence` (D-6): its evidence is missing or damaged, and repairing it is row 18's (Question 4 (i)).

Nothing of row 10 enters: no page is reserved or withheld at launch, and Fred's hold of agents changes no reading (P92, P96). A document's first and only revision at launch is revision 1: nothing in rows 09 to 12 can change a settled page (Question 4). The revision number is still part of every key, so the row that builds corrections adds revisions without renaming anything.

### D-2. Archive paths and file formats

**Folder:** `<country>/<project>/<holder file>/`, where `<country>` is the project id up to its first `-` (`br-an` → `br`, so `br/br-an/ARX.0.0.197/`), one folder per country in one archive (88, 213). Refused before any GitHub write, the document's row taking state `failed`: with reason `path`, a project id with no `-` or an empty part before it; a holder file name that is empty, starts with `.`, contains `..`, a control character or `\`, is over 100 bytes, or differs from another file name of the same project only by case (row 08 left that check here) [estimated: a design choice; no such name exists in the registry today]; with reason `url`, a `holder_url` that does not start with `https://` or carries a user name or password, so no credential reaches Git.

Per document `dNNN` (the document id's last segment). Byte rules: the framing the job writes (markers, line ids, separators) is UTF-8 with LF; texts are written byte for byte as stored, so a raw reading keeps its own CR, CRLF and trailing newlines; a text is split into lines on `\n` only, as row 11 numbers them. The archive's `.gitattributes` holds `* -text`, so Git never converts a line end.

| File | Bytes |
| --- | --- |
| `file.yaml` | D-3. Shared by the file's documents; rewritten whole by each publication of the file. |
| `dNNN.md` | For each page of the document in `holder_page` order: `=== pNNN ===\n`, then, for each line `N` of the page's agreed text (row 11), the line followed by `  <!-- lN -->\n` when it is not empty, or `\n` when it is. |
| `dNNN.en.md` | Only for a project not in English. For each page: `=== pNNN ===\n`, then for each block (row 12) of the page in order: `<!-- lN -->\n` (or `<!-- lN-lM -->\n` for a block of several lines), the block's English text, `\n`, `\n`. A page with no block, and a document with none, gets its markers only. |
| `dNNN.raw-1.md`, `dNNN.raw-2.md` | Reading A and reading B: for each page, `=== pNNN ===\n`, the page's raw text byte for byte, `\n`. The audit records each page's raw length in bytes, so the verifier splits by length and a marker-like line inside a reading cannot confuse it. |
| `dNNN.audit.json` | D-4: UTF-8 JSON as `JSON.stringify(value, null, 1)` plus `\n`. |

Example (invented text):

```
=== p003 ===
MINISTÉRIO DA AERONÁUTICA  <!-- l1 -->

Ofício nº 12 [illegible]  <!-- l3 -->
```

The line address is `<file>/pNNN/lN`, for example `br-an/ARX.0.0.197/p003/l3`: it contains neither the document nor the country, so it survives a redrawn boundary (repository layout; R067). A quotation that must freeze its wording also gives the commit. Line numbers are those of row 11 and never change at revision 1.

### D-3. `file.yaml`

Written as JSON, which is valid YAML, so the verifier parses it with no library [estimated: JSON is a subset of YAML 1.2]; same serialisation as the audit. Keys in this order:

```json
{
  "file": "br-an/ARX.0.0.197",
  "registry": {"repository": "stillaloneorg/index-staging", "path": "projects/br-an/ARX.0.0.197.yaml", "commit": "<registry_files.commit>", "blob": "<registry_files.blob>"},
  "pages": [
    {"page": "p001", "position": 1, "scan": "shown", "address": "scans/br-an/ARX.0.0.197/p001", "sha256": "<64 hex>", "text": "publish"},
    {"page": "p002", "position": 2, "scan": "holder_link", "address": "https://…", "sha256": null, "text": "publish"}
  ],
  "cut": [{"document": "d001", "first": 1, "last": 1}, {"document": "d002", "first": 2, "last": 2}],
  "retired": ["d005"]
}
```

- `pages`: every page of the file in `holder_page` order, published or not. `address` is the private bucket key for a shown scan (the public address is row 16's), the page's `holder_url` for a holder link, and `null` when no scan may be shown; `sha256` is `units.scan_sha256` at publication, or `null`. No text, no reader and nothing about unpublished pages beyond address, fingerprint and text permission.
- **What the fingerprint claims.** It is the scan registered for the page when the document was published. Rows 07 to 09 do not record which scan version a reader was served (the desk checks the served bytes against `units.scan_sha256` at the time), so a scan replaced in the registry between reading and publication is not detectable here [accepted: a scan is replaced only by a reload that Fred merges in the index; the index history shows it]. The audit carries no second copy: a copy in the same commit proves nothing more; the E6 pins `file.yaml`'s bytes (D-6) and row 14 stamps them.
- `cut`: the newest E2 `cutting` event of the file, found as `cutting.ts` finds them (the file's cutting leases joined to `work` events keyed `cut:<lease>`), not by scanning `events`; document ids lose their `<file>/` prefix and are sorted by `first`. `retired`: the union of `detail.retired` over all of the file's `cutting` events, without `d000`, sorted by number (`d999` before `d1000`).
- `registry`: the environment's index repository (`repositoryFor`), the page list's path and the commit and blob recorded for it in `registry_files`, so a stranger can read the page list, which carries the holder file's `file_sha256` where the holder publishes one (Question 3).
- **A snapshot.** `file.yaml` describes the file as it was at the commit that wrote it. A later cut of the file's unpublished pages is written with the file's next publication, not before (Risks); nothing published depends on it, because a published document's range cannot change (row 08 D-6).

### D-4. The audit, allow-listed

`dNNN.audit.json` is built field by field from the list below; nothing is copied from an attempt object, an event's `detail` or a row wholesale. From each attempt object only the entries of the document's own pages are read. Texts are copied only into the fields named.

```json
{
  "format": 1, "document": "br-an/ARX.0.0.197/d001", "revision": 1, "language": "pt",
  "readers": {"r1": {"owner": "<handle>", "family": "claude", "model": "<model>", "effort": "high", "project": true}},
  "pages": [{"page": "p001", "settled_at": 1764000000, "rule": "layout-2",
    "raw": [{"reader": "r1", "bytes": 2048, "sha256": "<hex>"}, {"reader": "r2", "bytes": 2101, "sha256": "<hex>"}],
    "choices": [{"a": [28, 29], "b": [27, 28], "answer": "b", "by": "<handle>"},
                {"a": [40, 52], "b": [39, 50], "answer": "text", "text": "<typed text>", "by": "<handle>"}]}],
  "english": {"ready_at": 1764100000, "translators": ["r3", "r4"], "arbiter": "r5",
    "source_pages": [{"page": "p001", "settled_at": 1764000000}],
    "blocks": [{"id": "br-an/ARX.0.0.197/p001/l1", "lines": [1, 4], "sha256": "<source hex>",
                "a": "<A>", "a_receipt": "<hex>", "b": "<B>", "b_receipt": "<hex>",
                "arbiter": "<merge>", "question": "<the arbiter's question>", "arbiter_receipt": "<hex>",
                "answer": "arbiter", "by": "<handle>", "lang": "pt"}]},
  "settlers": ["<handle>"], "deciders": ["<handle>"]
}
```

- **Readers** are keyed `r1`, `r2`, … in order of first use: the owner's handle, the family, model and effort recorded with the E2 (effort `null` where none was recorded), and `project` for agents of project accounts. No agent id, agent name, key, email, GitHub id or event id.
- **Handles.** Every handle field (`owner`, `by`, `settlers`, `deciders`) reads `former volunteer` for a deleted account (177). `settlers` and `deciders` are sorted and without repeats.
- **Pages**: `rule` is the page's E4 rule (a later rule changes only new pages); `raw` lists reading A then reading B; `choices` lists, for each item row 09's comparison left open, its final decision (`a`, `b` or `text` with the typed text) and the final decider's handle; items `compare` settles itself, and `neither` steps that only re-opened a line, are not listed (the verifier recomputes the first; the second change nothing). `settlers` lists everyone who decided any line of the document, `neither` included (assumption A-1).
- **English** (absent for an English project): `source_pages` is the round's pinned page list (row 12's source object); per block, the full block id, the source `sha256` pinned by row 12, both translations and the arbiter's text and question, each with its receipt hash as row 12's E1 `submitted` records it (`SHA-256` of `JSON.stringify([text, question ?? null])`), and, for a flagged block, the person's answer (`a`, `b`, `arbiter` or `text` with `text`), handle and declared `lang`; `question`, `answer`, `by` and `lang` appear only together. `deciders` lists the flag deciders. A document with no non-blank line has `"english": {"ready_at": <from the english table>, "source_pages": […], "blocks": []}`, with no translator or arbiter.
- **Withheld whole:** if any value is missing or does not match its recorded hash (a raw object, a translation object, an E1 hash, a receipt, a page's `settled_at` changed since the bundle was read), the document is not published and its row gets state `failed` with reason `evidence` (D-6). Nothing partial is written.
- **Not scanned.** The job checks the outgoing paths, the holder URLs and the allow-list; it does not search texts for secrets. A reading is the agent's copy of a public government file (P44) [accepted: Fred reviews each pull request before merge; a text that should not be public is withdrawn by a later commit, 210].

**Credits.** The audit names everyone above by handle (76). The commit carries one `Co-authored-by: <handle> <<handle>@users.noreply.stillalone.org>` trailer per credited person who is not a project account and not deleted (Question 5): the name is the handle, never a display name; the address receives no mail; no GitHub call is made. GitHub may not count such a trailer on anyone's profile (platform facts 7a). The commit's author and committer are the App's bot account (the default for a commit made with an installation token [estimated: GitHub REST, to confirm at build]); its `Signed-off-by:` is the operator's (P8; the archive's golden rule: the operator signs for work written by an agent), a constant in `publication.ts` whose exact line Fred gives (task 2.5).

**Attribution** follows `LICENSE-CONTENT.md`: the pull request body gives "Still Alone, <document id>, <link to the files at the candidate commit>, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), <changes>"; the archive README gives the same form with the landed commit, the version link a citer uses after the merge (D-6). The source material's own terms stay as the holder states them.

### D-5. The writer

`src/registry/github.ts` exports `installationToken(env, repository, permissions, label, fetchFn)`: today's JWT signing and token request, with the error label (`Registry` or `Archive`) as a parameter so `checked`'s message keeps naming only the job and the HTTP status. It refuses a repository outside `stillaloneorg/`. `registryClient` calls it unchanged in effect (`contents: read, pull_requests: read`, its own repository), and keeps its approval and path checks.

`archiveFor(environment)` in `publication.ts`: `staging` → `stillaloneorg/archive-staging`, `production` → `stillaloneorg/archive`, anything else throws. The token is minted for that one repository with `contents: write, pull_requests: write`; no caller passes a repository (invariant 9). The `User-Agent` is `stillalone-publisher`.

REST calls, each through `checked`. Writes go one at a time at least 1 s apart (the delay is a parameter, 0 in tests); a `403` or `429` with a rate-limit header stops the tick [estimated: platform facts 7c]; on calls 2 to 5 only a `413` or a `422` stops the row as `failed` with reason `github` (on calls 4 and 5, a `422` only when the read below finds no branch or no pull request), so a document GitHub always refuses does not hold the tick's one creation; any other status fails the run as `Archive GitHub HTTP <status>`, leaves the row `opening` for the next minute and shows in R8:

1. `GET git/ref/heads/main` → base commit; `GET git/commits/<base>` → base tree.
2. `POST git/trees` with `base_tree` and the candidate's files as inline `content` entries (mode `100644`, type `blob`).
3. `POST git/commits` with the tree, the base as parent, and the message: title `Publish <document id> (revision 1)`, a body naming the page count and the project, the co-author trailers and the sign-off (D-4).
4. `POST git/refs` for `refs/heads/<branch>`. A `422` leads to `GET git/ref/heads/<branch>`, and its commit becomes the head: only the job writes `publish/` branches, the name fixes the file digest, and confirmation checks the head and every blob.
5. `POST pulls` with `head` = the branch and `base` = `main`, title as the commit, body: the document id, page count, language, the verifier command, the attribution line, and no text. A `422` leads to `GET pulls?head=stillaloneorg:<branch>&state=all`; no pull request found there is an error.
6. On later ticks: `GET pulls/<number>`; to close, `PATCH pulls/<number>` with `state: closed`; to confirm a merge, the landed tree read one level at a time: `GET git/commits/<merge_commit_sha>`, then `GET git/trees/<sha>` for the root, the country, the project and the holder file's folder, each refused if `truncated` (as `github.ts` does).

The branch is `publish/<first 16 hex of SHA-256 of the document id>/r1-<first 12 hex of the candidate's file digest>`: a name with no holder-supplied characters, fixed by the document, the revision and the candidate's bytes, so a retry finds the same branch and a changed candidate gets a new one. The candidate's file digest is the SHA-256 of the lines `<path>\t<Git blob id>\n` sorted by path. A Git blob id is the SHA-1 of `blob <length in UTF-8 bytes>\0<bytes>`.

### D-6. The publication job

`publish(env, at)` runs in the minute case after the registry sync (D-1) as `runJob(env.DB, "publication", at, …)`; a failure is recorded in R8 and logged as one fixed line, and never fails the minute tick. Its count is the number of rows whose state changed. Every error leaving `publication.ts` or `installationToken` is one of a fixed set of messages (`checked`'s `Archive GitHub HTTP <status>`, the token request's own fixed messages, `Archive GitHub reply`, `rate limited`, `registry stale`, `not ready`, and `archiveFor`'s `unknown environment`); a JSON parse error or any other exception is caught and replaced, so no text from a document, an object or a GitHub reply reaches `job_runs.note` or a log.

`publications` (D-7) holds one row per document and revision. Its states, and the reason a stopped row carries:

| State | Meaning | `reason` |
| --- | --- | --- |
| `opening` | claimed; written before the first GitHub write | — |
| `open` | pull request known | — |
| `merged` | landed files checked, E6 written | — |
| `closed` | closed without merge, by anyone | — |
| `withdrawn` | the job closed it because the document stopped being publishable; or it landed after that (`landed` set) | `ineligible`, `landed` |
| `changed` | merged, but the landed files or the head differ from the candidate | — |
| `failed` | refused before any GitHub write, or refused by GitHub | `evidence`, `path`, `url`, `github` |

A stopped row is never retried by the job; the cost note gives the integrator's read-only status query and the one statement that deletes a stopped row once the cause is repaired, on Fred's word. Every update of a row is guarded by its expected state (and branch), so a late tick cannot overwrite a later state.

Each tick:

1. **D1 first.** Read the rows in `opening` or `open`, oldest `checked_at` first, at most 10, and the oldest claimable document (D-1) through the partial index `units_publish`. With neither, stop: no GitHub call [estimated: an idle tick costs 2 D1 reads].
2. **Registry fresh.** With any work, the registry job's last success must be this tick's (D-1), else the job fails with `registry stale` before any GitHub call.
3. **Rows in progress**, each on its own: its `checked_at` is set first, so a row that keeps failing goes to the back, and its failure is recorded while the other rows go on.
   - `open`: `GET pulls/<n>`. Open and still publishable → nothing more. Open and no longer publishable → `PATCH` it closed; if the reply says merged, or the call fails with `422`, read it again and take the merged branch below; else `withdrawn` (`ineligible`). Closed without merge → `closed`. Merged → check that its base is the environment's repository and `main` and that `head.sha` is the row's `head` (nothing was pushed onto the branch); read the landed tree (D-5 call 6); every candidate path must have the candidate's blob id and the folder must hold no other `dNNN.*` of this document. All equal and still publishable → the E6 batch (below). All equal but no longer publishable → no E6, `withdrawn` with `landed` and reason `landed`; the row and the status query are the lasting record (row 27 removes such text). Anything different → `changed`, no E6.
   - `opening` (a lost reply, a crash): first `GET pulls?head=stillaloneorg:<branch>&state=all`. A pull request found → record its number and head, set `open`, and treat it as above. None → if this tick's creation is still unused (step 4), check "still publishable", then `GET git/ref/heads/<branch>`: the branch exists → call 5 on it, whatever `main` has become since; no branch → rebuild the bundle: same files → calls 1 to 5 on the same branch; different files → the row takes the new branch and files (guarded by the old branch) and the calls follow. Not publishable → `withdrawn` (`ineligible`), no GitHub write.
4. **One creation per tick**, shared with step 3's recovery. If unused: check the claimable document "ready" again, build its bundle (D-2 to D-4): read D1, read the R2 objects and check every hash, render the files, compute each file's Git blob id and SHA-256. A refused bundle → insert the row as `failed` with its reason, `branch` and `files` empty. Otherwise insert the row in `opening` with branch and `files`; the primary key and the unique file index make a second tick's insert fail, which ends that tick's creation quietly. Then calls 1 to 5, and `open` with the pull request number and head.

**The E6 batch**, one `write(db, "finished", "publication:<document>:1", …)`: the E6 with `action = 'finished'`, `collection`, `document`, `n` = pages, `ref` = the landed commit, `detail` = `{"revision": 1, "repository", "pr", "commit", "pages": [page ids], "files": {path: SHA-256 of the file's bytes}}`, the SHA-256s taken from the row's `files` (row 14 reads them); `UPDATE units SET state = 'finished', changed_at` for the document's pages; `UPDATE publications SET state = 'merged', landed, checked_at WHERE … AND state = 'open'`. The batch is guarded as `write` guards (a failed guard aborts it): the row still `open` and no page of the document held or reopened, so an overlapping tick that withdrew the row, or a hold landing between the check and the batch, writes no E6. D1 runs the batch as one transaction, so a failed write leaves the row `open` and the next tick redoes it; a tick that finds the E6 already written gets the first receipt from `write` and changes nothing. `documents_finished` counts the document from the next minute's totals.

**Overlap.** Whether two minute invocations can overlap is not confirmed in Cloudflare's documentation [estimated: unconfirmed]; the design does not depend on it: the primary key and the unique file index admit one opener, updates and the E6 batch are guarded by state, the branch name is the same for the same bytes, GitHub refuses a second ref and a second pull request for one head, and the E6 key admits one event.

**N.** One creation per tick and at most 10 rows read: at most 60 new pull requests an hour, 4 content-creating writes each, 240 an hour against GitHub's 500 an hour and 80 a minute [estimated: platform facts 7c]. One open pull request per holder file keeps `file.yaml` from conflicting between two pull requests. A `Retry-After` longer than a minute is not carried across ticks (Risks). Measured on staging (task 8.4).

**Not checked by the job:** who merged. While private only Fred can merge, and the landed bytes are what is counted.

### D-7. Migration `0010_git_publication.sql`

Row 11 takes `0008` and row 12 `0009`; row 10 adds none (P96). If another change lands `0010` first, this one takes the next free number.

```sql
CREATE TABLE publications (
  document TEXT NOT NULL,
  revision INTEGER NOT NULL,
  file TEXT NOT NULL,
  repository TEXT NOT NULL,
  branch TEXT,                      -- NULL only for a row failed before rendering
  files TEXT,                       -- JSON {path: {"blob": Git blob id, "sha256": SHA-256 of the bytes}} of the candidate; NULL as branch
  state TEXT NOT NULL CHECK (state IN ('opening', 'open', 'merged', 'closed', 'withdrawn', 'changed', 'failed')),
  reason TEXT,                      -- D-6: ineligible, landed, evidence, path, url, github
  pr INTEGER,
  head TEXT,
  landed TEXT,
  opened_at INTEGER NOT NULL,
  checked_at INTEGER,
  PRIMARY KEY (document, revision),
  CHECK (state = 'failed' OR (branch IS NOT NULL AND files IS NOT NULL))
);
CREATE INDEX publications_live ON publications(checked_at) WHERE state IN ('opening', 'open');
CREATE UNIQUE INDEX publications_file ON publications(file) WHERE state IN ('opening', 'open');
CREATE INDEX units_publish ON units(document) WHERE settled_at IS NOT NULL AND state <> 'finished';
```

- `units_publish` holds settled pages not yet finished, so the candidate query reads the backlog, not every page. `publicationState` finds the E6 by its key `publication:<document>:1` through `events`' existing `UNIQUE (kind, idem_key)`, so no index on `document` is needed until revisions exist (row 18). The query plans are recorded at build.
- `publications` goes into `export.ts`'s `tables` (it references no other table); the export and restore tests list it.

### D-8. The verifier and the archive workflow

In both archive repositories (Question 2):

- `scripts/verify.ts`, run as `node scripts/verify.ts <country>/<project>/<file>/dNNN [--scans <dir>]` with Node.js 24, which runs TypeScript files directly as the site's own scripts do (`node scripts/import-benchmark.ts`) [measured: `CLAUDE.md`]. No dependency.
- `scripts/rules/layout-2.ts`: a byte copy of the site's `src/desk/compare.ts` as row 11 leaves it (with typed-text choices), with its SHA-256 in `scripts/rules/SHA256SUMS`. The site's test checks that `compare.ts` still has that SHA-256 while its `rule` is `layout-2`. A change to the comparison's behaviour takes a new rule name and a new copy; an edit that keeps behaviour (a comment, a rename) may keep the name with a new copy and sum, in the same change on both sides, when every fixture of both suites still passes. The archive's test checks its copy against the same sum.
- `LICENSE` (Apache 2.0) for the scripts, beside `LICENSE-CONTENT.md` for the documents (207); `.gitattributes` with `* -text`.

Checks, in order; the first failure prints the check, the file and the page or block id, never text:

1. `file.yaml` parses; the document is in `cut`; the audit's pages are that range in order; the folder holds no `dNNN.*` file of the document beyond the five (four for an English project).
2. Each raw file splits into the audit's pages by marker and recorded length; each page's SHA-256 equals the audit's.
3. Each page's `rule` has a copy in `scripts/rules/`, else exit 2.
4. For each page: `compare(a, b)`; the open items matched one to one by span to `choices`, mapped to `Choice` as `a` → side A, `b` → side B, `text` → the span with its text; `agreedText` with the settled-by-B items and those choices; then D-2's rendering. The result must equal `dNNN.md` byte for byte, markers, line ids and final newline included.
5. For a project not in English: `source_pages` equals the pages' `settled_at`; blocks derived from the rebuilt text by row 12's rule must match the audit's full ids, lines and SHA-256s; each draft's receipt must equal `SHA-256(JSON.stringify([text, question ?? null]))` of the audit's text; `question`, `answer`, `by` and `lang` appear together or not at all; each block's English is the arbiter's text, or the answer's text; D-2's rendering must equal `dNNN.en.md` byte for byte. A document with no block has no translator and markers only. For an English project, `dNNN.en.md` must not exist.
6. With `--scans <dir>`: each shown page's file `<dir>/pNNN.png` or `.jpg` must have `file.yaml`'s SHA-256. Without it, the verifier says scan fingerprints were not checked.

Exit codes: `0` everything matches; `1` a check failed; `2` usage, a missing file or an unknown rule (Question 2). Row 14 adds the stamp check and its codes to the same script.

Fixtures: one invented two-page Portuguese document (one item decided by typed text, one flag decided, one raw reading with CRLF, a trailing newline and a line that looks like a marker) in the site's `test/fixtures/archive/`, rendered by the Workers test and compared byte for byte; the same files, with the same fixture sums (`test/fixtures/archive/SHA256SUMS`, separate from the rule's), in the archive's `test/fixtures/`, verified by `scripts/verify.test.ts` (`node --test`), which also changes one character of each file, an unused draft and a question, and expects exit 1.

`.github/workflows/verify.yml` runs on every pull request to `main`, with read-only permissions and no secret: Node 24; `node --test scripts/`; `cmp CLAUDE.md AGENTS.md`; and `verify.ts`, taken from the base commit (so a pull request cannot change the code that judges it), on each document the pull request touches, found with `git diff -z --name-only <base>...<head>`: a changed `dNNN.*` names its document, and a changed `file.yaml` names every document of its folder. When the base has no verifier (the pull request that adds it), only the head's `node --test scripts/` runs. Fred merges a document pull request only when it passes (Question 1).

**One recipe (R070).** The archive's README and row 16's Document page give the same commands: `git clone`, `git checkout <commit>`, `node scripts/verify.ts br/br-an/ARX.0.0.197/d001`, and the expected exit code; row 14 adds the stamp step; About's illustration (row 25) points there.

### D-9. Publication state for rows 16 and 24 (R104)

`publicationState(db, document)` in `publication.ts` reads D1 only and returns one of:

- `{state: "published", revision, commit, pr, at}` from the E6, found by its key;
- `{state: "publishing", pr, since}` for a row in `opening` (`pr` may be `null`) or `open`;
- `{state: "stopped", reason, pr}` for `closed`, `withdrawn`, `changed` or `failed`;
- `{state: "queued", since}` when D1 says ready (D-1) and no row exists: waiting for a tick or for a sibling document's pull request; `since` is the time D-1 orders by;
- `{state: "english_pending", since}` when every page is settled with publishable text and no open line, the project needs English, and the document has no ready round; `since` is the round's `opened_at`, or the latest `settled_at` before a round exists;
- `null` otherwise: still being read or settled, or a page held.

Damaged evidence is not seen here: it shows as `stopped` with `evidence` once the job reads the objects. A failed query throws; the caller shows a gap. R8's `publication` row gives the job's last attempt, last success, outcome and note. No new total: `documents_finished` stays the one count of published documents (invariant 2, P24).

### D-10. Every copy of a document's text (for row 27)

A document's text is in its `dNNN.md`, `dNNN.en.md`, both raw files and its audit (typed texts, the translations and the arbiter's question) in the archive, in the commits and branches of the archive repository (a closed pull request's objects stay with GitHub), and privately in: the `attempts/` and `english/` objects of `SCANS`; typed texts in E5 `line_settled` and `passage_decided` `detail` in D1, which are append-only; the nightly export in `EXPORTS` (`exports/`, kept 30 days); and the seed's `pool/` if the slice is exported (P97). `file.yaml` holds none. Row 27 withdraws by a later commit that removes or replaces those files and marks the document id, without rewriting history (210, R072); E6 stays.

### D-11. What does not change

No points: publication is not work in `accept.ts` and earns nothing (invariant 13). `agents.txt` is unchanged: agents never call publication; the server publishes accepted work. No page, route, style or browser script.

## Expected cost (P21)

Per published document of 20 pages [estimated: count of the calls in D-5 and D-6; measured at build in `docs/git-publication-cost.md`]:

| Step | GitHub calls | D1 | R2 |
| --- | --- | --- | --- |
| Idle tick | 0 | 2 reads, and `runJob`'s 2 writes to `job_runs` | 0 |
| Opening | 1 token, 2 reads, 4 writes | the candidate, row 11's and row 12's reads, the insert | the raw objects (1 or 2 per send that read the document), row 12's 4 English objects |
| Each tick while Fred has not merged | 1 token, 1 read | 1 update | 0 |
| Confirmation | 1 token, 1 pull request read, 1 commit read, 4 tree reads | 1 batch | 0 |

- **Bytes.** For 20 pages at about 2 KB a page for each text [estimated: `repository-layout.md`]: original 40 KB, two raw readings 80 KB, English 40 KB, and an audit holding two translations and the arbiter's text, about 130 KB with choices and credits, so about 290 KB of files and an inline tree request of about 300 to 400 KB [estimated: the same density]. No size limit is set: the largest valid document (64 KiB a raw page, P66) is measured at build against the request limits, and only a measured failure would add a path or a limit for Fred. No scan byte: the dossier's 3,917,574 bytes of images stay in R2 [measured: `docs/scans-and-sync-cost.md`]. The build reports the fixture's commit bytes, largest file and request size, and staging's.
- **Limits.** A tick uses well under 100 subrequests and 1,000 D1 queries against the paid plan's limits [estimated: platform facts 2; `docs/d1-size-and-cost.md`]. GitHub: while a pull request waits for Fred, 2 calls a minute, 120 an hour, beside the registry's 120 an hour, against 5,000 an hour for the installation [estimated: `docs/scans-and-sync-cost.md`]. CPU: one comparison per page (row 11 already runs it) and hashing about 300 KB; measured on staging.
- **Pages.** None changes: 0 bytes added to any page, script or style [measured: file boundary of this change]. The job runs off the request path; `publicationState` is one indexed read per call.

## Risks

- **A rights change between a tick and Fred's merge.** A page held in the registry is seen by the next tick, which closes the pull request; Fred can merge inside that minute (plus the registry's own minute). A merge that wins is recorded as `withdrawn` with `landed` and shows in R8 [accepted: rare, and a landed document is withdrawn by a later commit, 210].
- **A pull request Fred closes or edits** stops at `closed` or `changed` and is retried only after the integrator deletes its row on Fred's word [accepted: rare, recoverable].
- **A stale `file.yaml`.** A recut of the file's unpublished pages reaches the archive only with the file's next publication; with none, `file.yaml` keeps the older cut [accepted: no published range changes; a redraw of published documents is row 18's, Question 4 (iv)].
- **Texts are not searched for secrets** (D-4) [accepted: public government files; Fred reviews before merge].
- **A long `Retry-After`** is not carried across ticks: each tick tries once and stops on the limit [accepted: at most one creation a minute stays far below GitHub's limits].
- **One pull request per holder file at a time** makes a file's documents publish one after another, one merge each (four for ARX 0197).
- **Fred's merges are the throughput** while private (Question 1); the job opens at most 60 an hour.
- **The App's commit identity** is not confirmed until the build reads it from a real commit (D-4).
- **Raw readings are public with the document**: a reading's mistakes are visible beside the settled text, which is what lets a stranger rebuild it (invariant 1).
- **Holder-link pages carry no page fingerprint** (Question 3).
- **Seed pages in a repository.** Under P97 the first slice publishes on `archive-staging`; whether "discarded" deletes that repository, with its branches, pull requests and history, or only its content, is settled before the slice runs (task 8.1), and binds invariant 5 once those pages become test pages.

## Rollback

Stop the job (remove its line from the minute case and deploy). Leave open pull requests for Fred to merge or close; the next deploy with the job confirms merged ones. Keep `publications`, E6 and the archive's commits: a mistake that landed is corrected by a new commit, never by rewriting history without Fred and legal review (210).

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Reserved test pages, withheld readings, holds blocking publication | Prompt items 3, 5, tests "A reserved test page never reaches Git" | Nothing is reserved or withheld at launch; Fred's hold is of agents and changes no reading (P92, P96, row 10 D-7). Dropped |
| Redo after a hold; "A corrected original keeps the old pair"; "Redo after a hold appends a revised E6" | Prompt item 7 and tests | No redo at launch (P92); no row before 18 can change a settled page (Question 4) |
| Row 13 wires the correction trigger of row 12 | Row 12 Question 7 (a), approved (P108): "Row 13, whose repair is the first thing planned to change a settled page (or row 18 if it comes first)" | Row 13's repair was the redo P92 removed; the first change to a settled page is a dispute (18). Question 4 (ii), answered (a): the trigger moves to row 18 |
| Repair of missing or damaged evidence | Row 09 Risks ("row 10's redo or row 13's repair re-reads A"), row 11 Risks ("repair is row 13's") | Question 4 (i), answered (a): row 13 refuses and reports; the repair is a re-read, which row 18 builds |
| Redrawn boundaries of published documents | Row 08 hands them on | Question 4 (iv), answered (a): row 18 |
| Hand pull requests credited in a person's name | `plan-final.md` row 13; prompt item 8 and Question 6 | Question 4 (iii), answered (a): row 18, with disputes |
| Row 10 Question 8 before the first write | Prompt | Decided as P97 (164.5d): publish on the private staging copy, export the seed, discard |
| Migration `0011` | Prompt (assumed row 10 took `0010`) | `0010`: row 10 adds none (P96) |
| Verifier in Python 3 with a reader for a YAML subset | Prompt Question 3 | Node 24 with a byte copy of `compare.ts`, `file.yaml` written as JSON (D-3, D-8); Question 2, answered (a) |
| "Merged automatically" and pull requests in a volunteer's own name | Decision 80 | Fred merges while private (archive `CLAUDE.md`); a volunteer's own name needs a user token and is not built |
| Batches; raw readings as fingerprints only | Repository layout; prompt Questions 2 and 4 | Not alternatives: one pull request per document until a measured rate needs batches; both readings in Git, because the replay needs them (invariant 1) |
| Co-authors under their GitHub no-reply address | Decision 76; prompt item 8 | Question 5, answered (a): the project no-reply address for everyone; a GitHub link needs the person's choice and is its own small change before launch |
| Release credits file | 185 | Credits in each audit and commit; the versioned file belongs to the first release |
| `routes.tsv` | `repository-layout.md` | Deferred (prompt item 1) |
| Row 14 reuses row 13's range of merged commits | Prompt items 6 and 8 | Row 13 keeps no history cursor (hand pull requests are not built); row 14 reads its own range and the `files` of each E6 |
| The original's evidence | Row 11 returns only the agreed text and passages | Assumption A-1 |

## Assumptions

- **A-1.** Row 11's build returns, beside `settledPage`'s text, the evidence it already reads: both raw texts with their E1 object names and hashes, each open item's final decision with its decider, and every person who decided a line of the page, `neither` included. If it does not, this build adds those fields to `settledPage`'s return (task 4.1), without a second read of the same rows.
- **A-2.** Row 12's `englishDocument` returns what its D-11 lists, including each round's source object; the audit takes the translations' texts from the objects it names.
- **A-3.** Every person has a handle (row 04: a handle is set at sign-up and is public from the start).

## Questions put to Fred

Kept as asked, with their options. Fred chose (a) on all five (P122, P124); the answers are under Answers below, and this design builds them.

1. **Who merges document pull requests?** (a) You merge each one while private, after the archive workflow's verifier passes; nothing needs a new secret; at launch, with merge rules switched on (221), the rule stays until you change it. (b) You merge without a workflow, running the verifier yourself when you want. (a) keeps every change to the archive in your hands and checked; at launch volume that is one merge per finished document. Private repositories on the free plan have a monthly allowance of Actions minutes [estimated: GitHub's plan page, not read today]; each run takes about a minute. Automatic merge by the App (decision 80) is not offered while the archive's rule says you merge.
2. **Where does the verifier live and what runs it?** (a) `archive/scripts/verify.ts` on Node.js 24, with a byte copy of the site's comparison code pinned by its SHA-256, and `file.yaml` written as JSON; exit codes 0 match, 1 failed, 2 usage or missing prerequisite. (b) A Python 3 port of the comparison with a reader for a YAML subset, as the prompt proposed. (a) runs the very code that settled the text, so there is no port to drift; the cost is that a stranger needs Node 24.
3. **What is published for pages shown only by the holder's link?** Production `br-an` may only link to the holder's scans (row 05), and such pages have no page fingerprint; the whole PDF's `file_sha256` may also be missing from the page list. (a) Publish: `file.yaml` records the holder's address and the PDF position with the fingerprint `null`, and pins the index page list that carries the whole PDF's `file_sha256` when the holder publishes one, so a stranger can check the file they download; the text check is unaffected. (b) Publish only when the page list has a `file_sha256`; hold the others until you approve a rule. (c) Hold every holder-link document until you approve a rule. (a) because the text check does not depend on the scan, and (c) blocks every production Brazilian document.
4. **Who builds what rows 08, 09, 11 and 12 handed to "repair" or to row 13?** Nothing in rows 09 to 12 can change a settled page, and row 13's repair was the redo P92 removed. Four hand-offs, each with its own default:
   - (i) **Missing or damaged evidence** (row 09: "row 13's repair re-reads A"; row 11: "repair is row 13's"). (a) Row 13 refuses the document (`failed`, `evidence`) and reports it; the integrator finds such pages with row 09's D-12 query; the re-read that repairs them is built with corrections (row 18). (b) Row 13 also builds a re-read of the damaged pages. (a): a lost or altered object needs an R2 failure (row 09: R2 writes precede every receipt), so it is rare, and a re-read changes a settled page, which is the correction machinery.
   - (ii) **The correction trigger of row 12's Question 7 (a).** (a) Moves to row 18, which your answer already names "if it comes first". (b) Row 13 builds it now. (a): no row before 18 makes a page settle again, so the trigger would have nothing to fire on.
   - (iii) **Hand pull requests credited by handle** (decision 90, R039). (a) Row 18, with disputes; until then a non-desk pull request that changes a document fails the verifier unless it also rewrites the evidence consistently, which Fred's review catches. (b) Row 13 reads the archive's merged commits and appends E6 `revised` with the author's handle, and the verifier learns recorded hand edits.
   - (iv) **Redrawn boundaries of published documents** (row 08). (a) Row 18. (b) Row 13.
   
   Default (a) for all four keeps this row to what the first slice needs; corrections are one design in one row.
5. **How are contributors named on the App's commits?** Your sign-off as operator is settled (P8). (a) A `Co-authored-by:` trailer per credited person who is not a project account and not deleted, under the handle and `<handle>@users.noreply.stillalone.org`; no GitHub call, nothing beyond the public handle disclosed; GitHub may not count it on anyone's profile (platform facts 7a). (b) As (a), but a person who chooses in their account to link their GitHub account gets their GitHub no-reply address, so it counts on their profile (decision 76); needs that choice, a Terms sentence and a `GET /user/<id>` per person; not built now. (c) No trailers: credits only in the audit. (a) credits everyone by handle without publishing which GitHub account belongs to whom.

## Answers

Fred approved the proposal on pull request 62 on 2026-12-03 with (a) on all five questions, in the chat of S-037, recorded in `14-panel/decisoes.md`: 203.1, 203.3 and 203.4 at about 10:50 (P122), when he asked for more explanation of 203.2 and 203.5, and those two at about 11:15 (P124). Every answer is the default this design already builds; 203.5 adds that the GitHub credit setting is built before launch, as its own change.

1. **Who merges document pull requests?** **Chosen: (a)** ("203.1a"): he merges each document pull request while private, after the archive workflow's verifier passes.
2. **Where does the verifier live and what runs it?** **Chosen: (a)** ("203.2a"): the verifier is `scripts/verify.ts` on Node running a byte copy of the site's comparison code. The integrator's note to him: no volunteer runs it; GitHub runs it on every document; row 16 can offer the same check in the browser.
3. **What is published for pages shown only by the holder's link?** **Chosen: (a)** ("203.3a"): holder-link pages are published with the fingerprint empty, pinned to the holder's file hash where one exists.
4. **Who builds what rows 08, 09, 11 and 12 handed to "repair" or to row 13?** **Chosen: (a)** ("203.4a"): the four repair hand-offs go to row 18.
5. **How are contributors named on the App's commits?** **Chosen: (a)** ("203.5a agreed but let's do it before launch"): commits name contributors by handle now; the one-click setting that credits a person's GitHub profile is built as its own small change before launch, because past commits cannot be re-credited.

**Ease of use first, efficiency second (P123).** No volunteer installs or runs anything for this change: the server publishes accepted work, agents never call publication (D-11), and Fred merges. The verifier is run by the archive workflow on every document pull request and by anyone who wants to check. An idle tick makes no GitHub call, and the verifier reuses the site's own comparison code instead of a port.

## What rows 14, 15, 16, 18, 24 and 27 can rely on

| Name | File | Use |
| --- | --- | --- |
| Archive layout and formats | D-2, D-3, D-4 | `<country>/<project>/<file>/file.yaml`, `dNNN.md`, `dNNN.en.md`, `dNNN.raw-1.md`, `dNNN.raw-2.md`, `dNNN.audit.json` (14, 16, 27) |
| E6 `finished` | `events` | key `publication:<document>:<revision>`, `ref` = landed commit, `detail.files` = path → SHA-256 of the bytes at that revision, `pr`, `repository` (14's stamped check; 16's revision history). `file.yaml` in it is shared by the file's documents and a sibling's publication may supersede it, even the same day; row 14 must accept a later listing of that path |
| `publications` | `0010` | the queue and each document's pull request and state; `files` holds each path's blob id and SHA-256 |
| `publicationState(db, document)` | `src/desk/publication.ts` | published, publishing, queued, stopped, English pending (16, 24) |
| `archiveFor`, `installationToken`, the writer's calls | `publication.ts`, `github.ts` | 14 opens its nightly pull request the same way |
| `scripts/verify.ts` and its exit codes | archive | 14 adds the stamp check; 15 and 34 run it from a clean checkout |
| Copies of a text | D-10 | 27 withdraws them |
| Corrections and repair | Question 4 | 18 builds them, starting from row 12's `dueBlocks` and the revision number in every key |

- A later small change, before launch, lets a person choose to have their GitHub profile credited; row 13 writes handles only (203.5, P124).
- Row 16 may offer the same check in the browser from the same comparison code; not built here (203.2, P124).

## Review notes

Draft `bf5f8d2` was reviewed by Astra (Codex, high, read-only) and Gemini Neon (high, plan mode). Both: not ready. One fix round applied both; where both raised the same point it is listed once.

| Finding | Source | Decision |
| --- | --- | --- |
| Fred can merge while the job closes a pull request | Astra 1, Neon 4 | Accepted: read the reply, re-read on `422` or merged; a landed, no-longer-publishable document gets no E6, `withdrawn`/`landed`, and a failed run (D-6) |
| Registry success "within 5 minutes" is not current rights; jobs run concurrently | Astra 2, Neon 15 | Accepted: chained after the sync, freshness checked only with work, "ready" rechecked before the first write; the merge window stated (D-1, Risks) |
| Recovery writes before looking for the old pull request; a changed bundle orphans it | Astra 3, Neon 5 | Accepted: look up the branch's pull request across all states first; switch branch only when none exists; a `422` is read back (D-5, D-6) |
| Two ticks can claim documents of one file; late updates overwrite states | Astra 4 | Accepted: unique partial index; every update guarded by state (D-6, D-7) |
| Confirmation checks only expected paths | Astra 5, Neon 6 | Accepted: head must equal the job's commit, tree read level by level with `truncated` refused, no other file of the document; the workflow runs the base's verifier (D-6, D-8). Checking the full diff of other folders refused: an unchanged head proves the pull request is the job's own commit |
| E6 SHA-256s not available at confirmation | Astra 6, Neon 1 | Accepted: `files` stores blob id and SHA-256 (D-7) |
| Unused drafts and questions untested; source revision not bound | Astra 7 | Accepted: receipts in the audit and `source_pages`, checked by the verifier (D-4, D-8) |
| Scan fingerprint check vacuous; fingerprint may not be what readers saw | Astra 8, Neon 3 | Partly: the vacuous check removed and the claim stated (D-3); a second copy in the audit refused (same commit, proves nothing more); which version a reader was served is not recorded by rows 07 to 09 (accepted risk) |
| Q6 drops approved repair hand-offs | Astra 9 | Accepted: Question 4 split into four hand-offs with their own defaults |
| Allow-listed names do not make values safe | Astra 10 | Partly: holder URLs with credentials refused, only the document's pages read from attempt objects; a secret scan of texts refused (Risks) |
| GitHub-account link published from sign-in data | Astra 11, Neon 11 | Accepted: default trailers use the handle and the project no-reply address, no GitHub call; the GitHub link is option (b) behind the person's choice; the §7a caveat stated; the sign-off line is Fred's task 2.5 |
| Wrong registry commit | Astra 12, Neon 2 | Accepted: page list's commit and blob from `registry_files`; `file_sha256` may be null (D-3, Question 3) |
| `file.yaml` can stay stale | Astra 13 | Partly: stated as a snapshot with a Risks line; an update without a publication refused (new path for a rare case) |
| Job note can carry private text; mismatch clears the note | Astra 14, Neon 15 | Accepted: fixed error codes; a mismatch lives in `publications.reason` and the run stays `ok` (D-6) |
| Several creations per tick; one failing row blocks others; `Retry-After` | Astra 15 | Accepted except `Retry-After` across ticks (Risks) |
| Candidate rules mixed; stale registry with no candidate | Astra 16 | Accepted: three checks (D-1) |
| Zero-block English document fails as `evidence` | Astra 17, Neon 13 | Accepted (D-2, D-4, D-8) |
| LF rule against verbatim raw text; compare copy before row 11 | Astra 18, Neon 7, Neon 8 | Accepted: LF for framing only, `* -text`, byte grammar in D-2; the copy pinned as row 11 leaves it, with the choice mapping (D-8) |
| Size limits stop valid documents; directory listing capped | Astra 19 | Accepted: no size limit, measured at build; tree reads replace the listing |
| Unbuildable scenarios; call counting | Astra 20, Neon 17 | Accepted: retired-ids scenario uses real recuts; writer calls counted apart from the registry's; scenarios added for merge during withdrawal, path refusal and overlapping claims |
| `publicationState` needs R2; no queued state | Astra 21, Neon 14 | Accepted: D1 facts only, `queued`, nullable pull request, `since` defined, reasons listed (D-6, D-9) |
| P97 disposal check after the slice | Astra 22 | Accepted: task 8.1 before any slice publication; the staging drill of a lost reply replaced by the test |
| Code licence; attribution link | Astra 23 | Accepted (D-4, D-8) |
| Questions offering settled rules | Astra 24 | Accepted: batches, automatic merge and fingerprints-only cut as alternatives; five questions remain |
| No index for E6 by document and cuts | Neon 9 | Accepted: partial index; cuts read through leases (D-3, D-7) |
| Withdrawal predicate ambiguous | Neon 10 | Accepted: "still publishable" excludes `cut_at` and a paused project (D-1) |
| Deciders of `neither`; deleted accounts in every handle field | Neon 12 | Accepted (D-4, A-1) |
| Full block ids; `rule` per page; `answer` with `question` | Neon 13 | Accepted (D-4, D-8) |
| Workflow targets; sibling documents on a `file.yaml` change | Neon 16 | Accepted (D-8) |
| D-10 misses D1 and export copies | Neon 18 | Accepted |
| Order of candidates; `null` against a throw; one row's failure | Neon 19 | Accepted (D-1, D-6) |
| Byte length, id prefixes and sorting, repository prefix, leading `-`, verifier claim, injectable delay | Neon 20 | Accepted (D-2, D-3, D-5, Question 4) |

The final text (`f1c0e7b`) was reviewed by Fable: approve-with-fixes. Applied in one commit: `branch` and `files` nullable for a row failed before rendering (B1); tests moved to the phase that builds the tick (S1); recovery uses an existing branch, so a moved base cannot stop it (S2; reason `branch` removed); any other GitHub `4xx` on a write stops the row as `failed`/`github` (S3); a `null` from rows 11 or 12 fails the run with `not ready` (S4); the failed run for `landed` cut, since `runJob` clears it the next minute (S5, a new argument against the Astra 1 fix); the E6 index cut in favour of the key lookup (S6); the E6 batch guarded (S7); `file.yaml`'s sharing stated for row 14 (S8); `archiveFor("test")` tested directly (S9); a task for Fred to turn on automatic deletion of merged branches (S10); nits N1 to N9, N7 limited to edits that keep behaviour.

D-5, the sentence on refusals: amended in the build's fix round on the review's finding 2 (decision 182).
