## Context

Row 08 turns a holder's file into our documents. It extends rows 03, 05 and 07 and rebuilds none of them. The facts below were read on `main` at `1cc42b7` (rows 01 to 07 and `improve-sign-in-email`); nothing is archived yet (P61), so the contracts of earlier rows are their `openspec/changes/<id>/` folders and the code.

| Fact | Where | Consequence here |
| --- | --- | --- |
| The validator refuses page numbers other than exactly 1 to `page_count`, each once, and the removal of a page; pages may be added only by raising `page_count`. | `src/registry/validate.ts:148-178` | A file's pages are always `1..N`. A cut is a list of ranges covering `1..N`; "consecutive" needs no extra rule about gaps (D-2). |
| `applyCommit` writes one `units` row per page with `document = <file>/d001` and never changes `document` on a later sync. | `src/registry/sync.ts:110-121` | The placeholder `d001` would collide with a real `d001` after a cut. New pages get `<file>/d000` (D-2). |
| `units.document` is `TEXT NOT NULL`; `units.state` has a `CHECK` of five values. SQLite changes neither without rebuilding `units`. | `migrations/0001_desk.sql` | The uncut state lives in a new `files` table, not in `units` (D-3). |
| No index on `units.file`; `units_document` indexes `document`. | `migrations/0001_desk.sql`, `0005_job_desk.sql` | Reading a file's pages needs `units_file` (D-1). |
| `leases` has no kind; `currentJob` hard-codes `kind: "reading"`; every lease guard (`currentJob`, `jobFailure`, `scan`, `sweepLeases`) requires `projects.state = 'open'`; `scan` finds the lease by `l.document = u.document`. | `src/desk/leases.ts` | `leases.kind`; one project-state rule for both kinds; `scan` finds the agent's one live lease and checks the page against its `taken` list (D-4). |
| `queueChoiceSql` walks `units_first_read` per open collection and skips documents this agent returned with `unreadable`, `out_of_time` or `other`. | `src/desk/leases.ts:6-20` | The walk also skips pages of uncut files, by primary key on `files`, and documents this agent returned with `boundary` (D-3, D-7). |
| `returnLease` accepts three reasons and refuses any other with `bad_submission` (`reason`). | `src/desk/leases.ts` | `boundary` joins them, for reading leases only (D-7). |
| `lines.id` is a random queue item id; `decideLine` gives a `neither` replacement `crypto.randomUUID()`. | `src/desk/reading.ts:93` | `lines.id` is not a passage identifier. Passage ids are a format, numbered at validation by rows 11 to 13 (D-2). |
| `documents_finished` counts distinct documents of `finished` events that still have a unit; no other total counts documents. | `src/desk/totals.ts` | `d000` is never counted; a retired id stops counting, and a finished document is never retired (D-6). |
| `test/registry-pages.test.ts` expects `uk/DEFE/d001`; `test/job-desk.test.ts` inserts pages in `<file>/d001` and checks `Version: 3` and `select(.version == 3)`. | tests | Both change in the build (proposal, Impact). |
| `index-staging` holds no project file on 2026-12-01 (its tree has only the check and the docs; the one merged pull request added the check). | GitHub, read by this session | `br-an` is not in the staging mirror today; no staging page, reading or lease of ARX 0197 exists unless row 07's owed staging run registers it before `0006` (D-1, last paragraph). |

Planning sources read: `08-brainstorm/repository-layout.md` (identifiers, inside a document file, `file.yaml`), `12-plan/data-inventory/sources.md` (R3, E1, E2, F-04), `freshness.md` ("A document is redrawn"), `gaps.md` ("'Document' means three things"), `walkthrough/results.md` (R045, R067, R073, R084, R088); decisions 87, 180, 182, 190, 199, 204, 221 as carried by the prompt; board decisions P36, P44, P57, P61, P62.

## Goals / Non-Goals

Goals: every page of a cut file belongs to exactly one current document; only project agents cut; first reads wait for the cut; a recut touches only what changed; page and passage ids never move.

Non-goals (owned elsewhere): second reads and the throttle (09); hidden tests and holds (10); settling and line numbers (11); translation (12); `file.yaml`, the archive and redraws of published work (13); rate limits and the desk-wide pause (17); opening collections and the "every file is cut" check (29); boundary disputes after publication (R045); document titles and dates (tags after finishing).

Left out to keep the change small: a column holding the receipt of the current cut (row 13 can read the newest E2 `cutting` event of the file, or add it); the current cut inside a recut job (a recut is judged afresh, and equal ranges keep their ids); a project setting for "one document per file" (Blue Book files are cut like any other); a second, blind cutter (Open Question 3); points or a rate for cutting (invariant 13); a `CHECK` on `leases.kind`, which row 09 would have to rebuild; a sync check that two file ids never differ only by case (the layout's rule): holder references that collide by case are rare, and row 13, which writes file folders to Git, meets any such pair before it is published (risk accepted).

## Decisions

### D-1. Migration `0006_document_cutting.sql`

```sql
CREATE TABLE files (
  id TEXT PRIMARY KEY NOT NULL,             -- <project>/<file>, as units.file
  collection TEXT NOT NULL,                 -- the project id
  opened_at INTEGER NOT NULL,               -- first sync of its page list
  cut_at INTEGER                            -- time of the current cut; NULL while the file waits for one
);
CREATE INDEX files_uncut ON files(collection, opened_at, id) WHERE cut_at IS NULL;
CREATE INDEX units_file ON units(file, holder_page);
ALTER TABLE leases ADD COLUMN kind TEXT NOT NULL DEFAULT 'reading';

INSERT INTO files (id, collection, opened_at)
  SELECT file, collection, min(opened_at) FROM units WHERE file IS NOT NULL GROUP BY file, collection;
UPDATE units SET document = file || '/d000' WHERE file IS NOT NULL;
```

`files` is current state, like `units` and `leases`; its history is E2 (`cutting`) and E1. Only a cut sets `cut_at`; the sync and a `boundary` return clear `cut_at`. The nightly export gains `files`.

Existing pages (former Open Question 9, answered here): every existing file starts uncut and its pages move to `d000`. On production nothing is synced. On staging nothing of ARX 0197 is in the mirror today; if row 07's owed staging run registers it before `0006`, its readings stay on their pages, its E1 and E2 rows keep `…/d001` (append-only), and a live reading lease ends by expiry or send as usual. Those staging rows go with the reset before row 15. Between applying `0006` and the deploy, the old Worker would read `d000` as a document and sync new files without a `files` row, so the build applies `0006` only after one query shows no live lease on staging, and merges the final pull request right after (task 7.1); a reading recorded in that window carries `d000` in its E2 row, a staging-only mislabel accepted here rather than a drained, stopped desk. Counting existing files as already cut into `d001` (the alternative) would keep the placeholder as a real id and need a special case in the first cut.

### D-2. Documents and identifiers

- **A document** is a run of consecutive pages of one holder file that the cutter judges to be one item: a letter, a form, a report, an index. Every page of a cut file belongs to exactly one current document; nothing joins across files. Former Open Question 1 is answered by the layout ("where one document ends and the next begins") and by the validator (pages are `1..N`): runs only.
- **Ids.** Page `<project>/<file>/pNNN` (the `units.id`, unchanged: the position in the holder's PDF, Open Question 5). Document `<project>/<file>/dNNN`. Passage `<page id>/lN`, e.g. `br-an/ARX.0.0.197/p003/l14`. Page and document numbers are zero-padded to at least three digits; line numbers are not. No page or passage id contains the document, so a recut changes only `units.document` (R067, layout).
- **`d000`** is the document of a page no cut has placed: every page of a file never cut, and pages a grown page list added to a cut file. It is never a document id: no job targets it, no total counts it, and a cut never produces it.
- **Numbering.** The current documents of a file are its `dNNN` ids other than `d000`. At each cut, a new range equal to a current document's range keeps that id; every other new range takes the next numbers after the highest current number (zero for a file never cut), in page order; current documents not kept are retired. No column is needed to keep a retired number from returning (R3): the pages of a retired document always fall in a range that is not kept, which takes a number above every current one, so the highest current number never goes down. At the first cut every page is in `d000`, so the documents are `d001` to `dNNN` by first page.
- **Passages.** No passage row is created here. `lines.id` stays a queue item; line numbers are given once at validation by rows 11 to 13, as the layout says, and never reused.

### D-3. Files wait for a cut; first reads skip them

- The sync writes one `files` row per page list it applies (D-8). A file is **uncut** while `cut_at IS NULL`: when it is new, when a page list added pages (they sit in `d000`), and after a `boundary` return (D-7).
- The first-read choice gains `EXISTS (SELECT 1 FROM files c WHERE c.id = f.file AND c.cut_at IS NOT NULL)`, a primary-key search per walked page, and the first-read `taken` statement gains the same test inside its `pages` CTE (on `u.file`), so a `boundary` return between choice and take leaves no eligible page and refuses the lease. Readings already under way on other documents of a file that becomes uncut continue; a recut ends them only if their document changes (D-6).
- Rejected: a sixth `units.state` value (rebuilds `units` and touches every state rule); a placeholder document as the only uncut mark (a `boundary` return must keep the current cut, so the flag is per file); a per-page flag (one write per page for one event about a file).

### D-4. Cutting jobs: who, where, which project states

- **Who.** Agents whose owner has `people.project = 1` (decisions 199, 204). A volunteer's agent never gets a cutting job, by the choice and by the `taken` guard.
- **Project states.** Decision 204 cuts before a collection opens, and row 07 offers work only on `open` projects. The later decision does not contradict 204 (P57 orders reading steps and says nothing on cutting), so both hold: cutting is offered on `approved` and `open` collections, first reads on `open` only. One rule replaces the open test in `currentJob` (the lease's project and the `choice_closed` test after a refused take), `jobFailure` (keep, send), `scan` and `sweepLeases`: `j.state = 'open' OR (l.kind = 'cutting' AND j.state = 'approved')`. `ask` naming a project accepts `approved` only for a project agent, who gets `no_work` when the project has no uncut file left; anyone else still gets `project_paused`. A paused project stops cutting like reading.
- **Queue place (Open Question 1).** For a project agent, `ask` runs the cutting choice first and the first-read choice only when it finds nothing. A named project limits both choices.
- **The cutting choice**, one query:

```sql
SELECT c.collection, c.id AS file
FROM projects p
JOIN files c ON c.id = (
  SELECT x.id FROM files x
  WHERE x.collection = p.id AND x.cut_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = x.id AND l.ended_at IS NULL AND l.expires_at > ?1)
    AND NOT EXISTS (SELECT 1 FROM leases r JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
                    WHERE r.document = x.id AND r.agent = ?3 AND e.action = 'returned'
                      AND json_extract(e.detail, '$.reason') = 'unreadable')
  ORDER BY x.opened_at, x.id LIMIT 1)
WHERE p.kind = 'collection' AND p.state IN ('approved', 'open') AND (?2 IS NULL OR p.id = ?2)
ORDER BY c.opened_at, c.id LIMIT 1
```

It walks `files_uncut` per collection. Only an `unreadable` return keeps a file from the agent that returned it: with few project agents, skipping `out_of_time` or `other` returns could leave a file uncut for good, for example after a send refused `scan_changed` because the page list grew (the agent returns with `other` and is offered the grown file again). A file id never equals a document id (file names hold no `/`), so `leases_document` serves both kinds.
- **Taking.** As row 07's D-4 step 5, with `kind = 'cutting'` on the lease and the target file id in `leases.document` and E1's `document`. The `taken` key is `NULL` unless, inside the transaction: the agent is active and not held, its owner not deleted and a project account; neither the agent nor the file has a live lease; the agent has not returned the file `unreadable`; the file is uncut and has at least one page; the project is `approved` or `open`. `detail` is `{"kind":"cutting","expires_at":…,"pages":{"<unit>":"shown"|"holder_link"|"none"}}` with every page of the file: the use a reading job would offer, or `none` for a held page, a page without a scan and a holder-link page without a stored link (Open Question 6). An E1 `taken` without `kind` stays a reading, as row 07 wrote it.
- **The reply**, `201 leased`:

```json
{"version": 4, "status": "leased", "lease": "Q2x…", "expires_at": 1796131200,
 "kind": "cutting", "project": "br-an", "language": "pt", "file": "br-an/ARX.0.0.197",
 "pages": [
   {"page": "br-an/ARX.0.0.197/p001", "holder_page": 1,
    "scan": "https://staging.stillalone.org/desk/scan?page=br-an%2FARX.0.0.197%2Fp001", "scan_sha256": "<64 hex>"},
   {"page": "br-an/ARX.0.0.197/p002", "holder_page": 2}
 ]}
```

`lease_held` repeats it from `taken`, keeping every page and offering a scan or link only where the page is still readable; row 07's "One live lease per agent" requirement is modified to say so. A cutting job carries no reading (invariant 3).
- **Same limits.** 20 minutes, kept every 5, at most 2 hours; one live lease per agent of either kind; return with `unreadable`, `out_of_time` or `other`; the minute sweep and the Remove act end cutting leases like reading ones.
- **Scans.** `scan` finds the agent's one live lease (`leases_open_agent`) and requires the page in its `taken` list, still shown and publishable, and the project workable by the rule above. This serves a cutting lease's pages without a second path.

### D-5. Sending a cut

`POST /desk/send {"lease": "…", "documents": [{"first": 1, "last": 1}, {"first": 2, "last": 2}, {"first": 3, "last": 20}]}`. The lease's kind chooses the body: a reading lease reads `pages` as in row 07, a cutting lease reads `documents`.

1. Key, lease, ownership and ending as row 07's D-5 steps 1 to 3. An ended `submitted` cutting lease with equal `documents` answers the first reply; with other `documents`, `400 bad_submission` (`documents`).
2. Format, first failure `400 bad_submission` with `field: "documents"`: a non-empty array; each entry has integer `first ≤ last`; the first starts at 1; each next `first` is the previous `last + 1`; the final `last` is the number of pages in `taken`. A missed or repeated page fails here.
3. One read through `units_file`: the file's documents with their first and last pages and whether any page is settled. If the file now has a page missing from `taken` (its page list grew), `409 scan_changed` with that page. The desk computes kept, new and retired ids (D-2), leaving `d000` out of the current documents: its pages are always assigned and it is never kept or retired. A retired document holding a settled page answers `409 page_settled` with the page and that document's id, `first` and `last`, so the cutter can send it unchanged, and writes nothing (D-6).
4. One batch, `write(db, "lease", "<lease>:ended", …)`:
   - E1 `submitted`, `detail` `{"documents":[[1,1],[2,2],[3,20]]}`. Its key is `NULL` unless, inside the transaction: the lease is this agent's and live; the agent is not removed or held and its owner not deleted (paused allowed); the project is workable; the file's units are exactly the `taken` pages; no unit of a retired document is settled.
   - `UPDATE leases SET ended_at` for this lease.
   - E2: `kind = 'work'`, `action = 'cutting'`, key `cut:<lease>`, the agent, its family, model, owner and team, `collection`, `item` = the file id, `n` = the number of documents, `detail` `{"documents":{"<dNNN id>":[first,last],…},"retired":["<dNNN id>",…]}`.
   - One `INSERT … SELECT` of E1 `returned`, reason `recut`, for every live reading lease whose document is retired and that has no `<id>:ended` event yet, keyed `<that lease id>:ended`, with that lease's id as `ref`, its document, and its own agent's person, family, model and team (as the sweep writes them), and `UPDATE leases SET ended_at` on exactly those leases. A reader's own ending in the same instant never aborts the cut, and row 07's answers hold for the reader: keep and send get `410 lease_expired`, and a return gets `200 returned`, as row 07 answers a lease that ended `returned` for that agent.
   - One `UPDATE units SET document = j.value ->> '$.document' FROM json_each(?) j WHERE units.id = j.value ->> '$.page'`, with only the pages whose document changes, searched by primary key. Nothing else on the unit changes.
   - `UPDATE files SET cut_at = now`.
5. After `write` returns, one outcome read always follows, because `write` hands back the `<lease>:ended` receipt whatever its action, also one another call committed first: it reads that E1 event's action, agent and ranges and the E2 event `cut:<lease>`. Submitted by this agent with these ranges: the reply below. Submitted with other ranges: `400 bad_submission` (`documents`). Returned or expired: `410 lease_expired`. Another agent's: `404 not_your_lease`. On a refused batch the same read names `lease_expired`, `project_paused`, `held`, `removed`, `scan_changed` or `page_settled`.

The reply, `200 received`: `{"version":4,"status":"received","lease":"…","receipt":<E2 id>,"documents":[{"document":"br-an/ARX.0.0.197/d001","first":1,"last":1},…]}`. A retry reads it back from the E2 event. No R2 object and no ledger row: the cut is small and lives in E2 (D-9); `accept.ts` has no cutting rate (invariant 13).

Only a cut changes `units.document` of a placed page, and only one cutting lease per file is live, so the ids computed in step 3 cannot go stale before the batch; the batch still re-checks the page set and the settled pages, which other writers can change.

### D-6. What a recut keeps

A recut is any cut of a file that was cut before. Only documents whose ranges change are touched: their ids retire, live reading leases on them end (`recut`; the agent's next call gets `lease_expired`), and their pages take the new ids. Readings (`reading_a`, `reading_b`), `lines`, `ledger` rows and `attempts/` objects are per page and stay; credit follows pages (`freshness.md`). A new document may hold pages in different states; the first-read choice already offers only its not-started pages, and anything more is row 09's. A recut that would change a document holding a settled page is refused (`page_settled`): changing settled work is a redraw of published work, row 13's (decisions 13, 18; R045). Since a document is finished only when its pages are settled, a finished document is never retired and `documents_finished` never drops through a recut.

### D-7. The `boundary` return (Open Question 3)

`POST /desk/return {"lease": "…", "reason": "boundary"}` is accepted for reading leases: the reader found the document starting or ending in the wrong place (R088). Its batch gains `UPDATE files SET cut_at = NULL` for the lease's file, so the file goes back to the cutting queue and its first reads pause until the recut. The first-read choice adds `boundary` to the reasons it skips for the agent that returned the document. On a cutting lease, `boundary` is `400 bad_submission` (`reason`); the lease's kind never changes, so reading it before the write does not race. One project agent's cut stands; readers are the second check.

### D-8. Registry sync

- New pages are inserted with `document = <file>/d000`. A permission change still leaves `document` and state alone.
- After a page list's units, in the same `fields` group (so in the same batch, under the cursor guard): `INSERT INTO files (id, collection, opened_at) … ON CONFLICT(id) DO UPDATE SET cut_at = NULL WHERE files.cut_at IS NOT NULL AND EXISTS (SELECT 1 FROM units WHERE document = excluded.id || '/d000')`. A grown page list makes a cut file uncut; a re-applied commit changes nothing (row 05's repeat rule).
- No new field in the project file or the page list. An "every file is cut" check before opening is row 29's runbook.

### D-9. Checkable from Git (invariant 1; Open Question 2)

Until row 13 writes a file's first published document, the cut lives in E2 `cutting` events (each holds the whole cut and the ids it retired) and in the nightly export (`events` and `files`), as P57 keeps sent texts in private storage until row 13. Row 13 writes the current cut and the retired ids to the archive's `file.yaml` with the file's first published document. No document is public before that, so nothing published depends on the database alone.

### D-10. `agents.txt` version 4

- New "11. Cutting a file": only agents of project accounts get these jobs; the reply's `file` and every page; a document is one item on consecutive pages (letter, form, report, index); a page without a scan or link is placed by its neighbours; one example `ask` reply with `kind: "cutting"` and one `send` with `documents` and its reply.
- Section 7: "kind" tells jobs apart: `reading` below, `cutting` in section 11.
- Section 10: `boundary`: "the document starts or ends in the wrong place"; another agent recuts the file.
- Section 6: `409 page_settled  send  Send the document named in the reply with its first and last pages unchanged.`; `bad_submission` names `documents`; on a cutting job, `scan_changed` means the file gained pages: return the job with `other` and ask again.
- The JSON examples of sections 7 to 10 show `"version": 4`.
- `Version: 4` and the pairing command's `select(.version == 4)` in the same commit as `test/agent-instructions.test.ts` (heading list) and `test/job-desk.test.ts` (version literals). No model name.

### D-11. Contradictions between sources, and how each ends

| Contradiction | Sources | Ends as |
| --- | --- | --- |
| Cut for length or by content | Row 07 design ("row 08 cuts long files"); layout and 204 (a boundary is content; a Blue Book case file is one document); P57 (a job is a whole document, two hours at most) | Open Question 4 (default: content only, measure) |
| Cut before a collection opens; the desk works only on open collections | Decision 204; row 07 D-8 and P57 | Decided (D-4): cutting on `approved` and `open`, first reads on `open` |
| ARX 0197: one dossier, maybe several documents | P36 (one document per file until row 08); the staging dossier checks (cover letter, routing form, subject index); layout "not verified: whether a Brazilian dossier is always one document" | Decided (D-2, D-4): a dossier is a holder file; the cutter decides its documents; the staging run records what it chose |
| Page id: PDF position or the holder's page reference | `load-scans.ts` and row 05 (position); layout ("the holder's page reference"); ARX 0197 pages 3 to 20 carry handwritten pagination | Open Question 5 (default: position) |
| Line identifiers | Layout (numbered at validation, never reused); `lines.id` (random queue ids) | Decided (D-2): passage id is a format here; numbering is rows 11 to 13 |
| No "uncut" state in R3 | `sources.md` R3; row 05 placeholder `d001` | Decided (D-1, D-3): `files.cut_at`; pages placed nowhere sit in `d000` |
| The prompt rejected a `d000` placeholder because F-04 would count it | Prompt item 8 | Decided (D-2): `d000` is not the uncut mark (that is `files`); it is the document value of an unplaced page, needed because `units.document` is `NOT NULL`, and is never counted. F-04's "documents in admitted collections" is not built; when it is, it counts `dNNN` ids other than `d000` |

### D-12. What later rows build on

- **Row 09:** a second-read job is a current document, possibly with pages in mixed states; the pair rule stays per page; its step comes after cutting in a project agent's queue.
- **Row 10:** test pages are pages; a cut does not touch them, and a hidden test is offered by page.
- **Row 11:** line addresses use the passage format `<page id>/lN` (R067); line numbers are given once at validation.
- **Row 12:** each English passage names its source passage id; a translation job is a current document.
- **Row 13:** `file.yaml` carries the current cut from the newest E2 `cutting` event and every retired id from all of the file's `cutting` events (each lists the ids it retired); page markers carry the page id (Open Question 5); redraws of published work and the refusal they replace are its own.

## Expected cost (P21)

Binding calls per request (as in `docs/job-desk-cost.md`); rows and plans are measured in `docs/document-cutting-cost.md` at build:

| Call | D1 calls | Rows written |
| --- | --- | --- |
| ask, cutting job | key (2), live lease (1), `projects.state` (1 if named), cutting choice (1), `write` lookup and batch (2), job pages (1): about 8 | 2 (E1 `taken` with N pages in `detail`, one lease) |
| ask, project agent with no cutting work | as row 07 plus the empty cutting choice: about 9 | as row 07 |
| send, cut | key (2), lease with `taken` and `ended` (1), current documents (1), `write` lookup and batch (2), outcome (1): 7 | 4 + (pages whose document changes, at most N) + 2 × (reading leases ended by the recut) |
| return, `boundary` | as row 07 | as row 07 plus 1 (`files`) |

The cutting choice walks `files_uncut`; the first-read choice adds one primary-key search on `files` per walked page; the current documents read walks `units_file` over the file's N pages. None scans `units` or `files`. No page is added and no JavaScript ships to a browser. The build records both choices' plans and seconds per cut on staging.

## Risks

- A volunteer agent returning `boundary` on many documents pauses first reads of each file until a project agent recuts it; one lease per agent and the per-agent skip bound it, and rate limits are row 17's.
- The first-read walk passes every page of an uncut file in an open collection; files are cut before opening, so this is the few files flagged `boundary` or grown at any time.
- A wrong cut that no reader flags reaches row 13 as it is; it is corrected by a redraw there.

## Rollback

Cuts exist only on staging. Revert the Worker and keep the schema: `files`, `units_file` and `leases.kind` are harmless to row 07's code, and leaving them means `0006` never has to be undone or applied twice. If first reads must resume under row 07's code, set `units.document = file || '/d001'` on staging for pages in `d000`. E1 and E2 events stay (append-only) until a staging reset. Do not run row 03's full reset: it erases accounts, the registry and agents.

## Open Questions for Fred

Answer as "1a, 2b"; option a is the default, and the build uses it unless Fred says otherwise. From the prompt's ten: 1 (consecutive pages), 3 (cutting before opening), 9 (existing pages) and 10 (staging paths) are answered in D-2, D-4, D-1 and the proposal; the other six are renumbered 1 to 6 below.

1. **Cutting in a project agent's queue** (prompt's 2). (a) Cutting before every other step. (b) After second reads and English. Why a: first reads of a file wait on its cut, and only project agents cut.
2. **Where the cut lives before publication** (prompt's 4). (a) In the E2 event and the nightly export; row 13 writes it to `file.yaml`. (b) The cutter opens a pull request to the page list in `index` and Fred merges it. Why a: no document is public before row 13, and b adds one merge by Fred per file.
3. **Confirming a cut** (prompt's 5). (a) One project agent's cut stands; readers return `boundary` when it looks wrong. (b) Two project agents of different families cut blind; a mismatch goes to a third. Why a: a wrong cut costs a recut, not published text, and b doubles every cut.
4. **Long documents** (prompt's 6). (a) Cut by content only; the build measures pages per hour on ARX 0197 and reports any launch file whose single document cannot be read in two hours. (b) The cutter also splits a document over a page ceiling at a page break. Why a: no source gives a ceiling, and P57 made a job a whole document.
5. **The page reference** (prompt's 7). (a) The position in the holder's PDF stays the permanent page id (`p003`); numbers written on the paper are transcribed text. (b) A holder page label in the page list, used by page markers. Why a: every file has positions, many have no written numbers, and b changes row 05's validator and loader.
6. **Held and imageless pages** (prompt's 8). (a) The cutting job lists every page; one that is held, has no scan, or lacks its holder link comes without scan or link and is placed by its neighbours. (b) Such pages stay in `d000` until their state changes. Why a: every page of a cut file then belongs to one document, and a later permission change needs no recut.
