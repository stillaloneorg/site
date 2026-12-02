## Context

Row 08 turns a holder's file into our documents. It extends rows 03, 05 and 07 and rebuilds none of them. The facts below were read on `main` at `1cc42b7` (rows 01 to 07 and `improve-sign-in-email`); nothing is archived yet (P61), so the contracts of earlier rows are their `openspec/changes/<id>/` folders and the code.

| Fact | Where | Consequence here |
| --- | --- | --- |
| The validator refuses page numbers other than exactly 1 to `page_count`, each once, and the removal of a page; pages may be added only by raising `page_count`. | `src/registry/validate.ts:157-182` | A file's pages are always `1..N`. A cut is a list of ranges covering `1..N`; "consecutive" needs no extra rule about gaps (D-2). |
| `applyCommit` writes one `units` row per page with `document = <file>/d001` and never changes `document` on a later sync. | `src/registry/sync.ts:110-121` | The placeholder `d001` would collide with a real `d001` after a cut. New pages get `<file>/d000` (D-2). |
| `units.document` is `TEXT NOT NULL`; `units.state` has a `CHECK` of five values. SQLite changes neither without rebuilding `units`. | `migrations/0001_desk.sql` | The uncut state lives in a new `files` table, not in `units` (D-3). |
| No index on `units.file`; `units_document` indexes `document`. | `migrations/0001_desk.sql`, `0005_job_desk.sql` | Reading a file's pages needs `units_file` (D-1). |
| `leases` has no kind; `currentJob` hard-codes `kind: "reading"`; every lease guard (`currentJob`, `jobFailure`, `scan`, `sweepLeases`) requires `projects.state = 'open'`; `scan` finds the lease by `l.document = u.document`. | `src/desk/leases.ts` | `leases.kind`; the open test stays as it is for both kinds (Open Question 5); `scan` finds the agent's one live lease and checks the page against its `taken` list (D-4). |
| `queueChoiceSql` walks `units_first_read` per open collection and skips documents this agent returned with `unreadable`, `out_of_time` or `other`. | `src/desk/leases.ts:6-20` | The walk also skips pages of uncut files, by primary key on `files`, and documents this agent returned with `boundary` (D-3, D-7). |
| `returnLease` accepts three reasons and refuses any other with `bad_submission` (`reason`). | `src/desk/leases.ts` | `boundary` joins them, for reading leases only (D-7). |
| `lines.id` is a random queue item id; `decideLine` gives a `neither` replacement `crypto.randomUUID()`. | `src/desk/reading.ts:97` | `lines.id` is not a passage identifier. Passage ids are a format, numbered at validation by rows 11 to 13 (D-2). |
| `documents_finished` counts distinct documents of `finished` events that still have a unit; no other total counts documents. | `src/desk/totals.ts` | `d000` is never counted; a retired id stops counting, and a finished document is never retired (D-6). |
| `test/registry-pages.test.ts` expects `uk/DEFE/d001`; `test/job-desk.test.ts` inserts pages in `<file>/d001` and checks `Version: 3` and `select(.version == 3)`. | tests | Both change in the build (proposal, Impact). |
| `agentByKey` returns the agent and its state, not whether its owner is a project account. | `src/agents/keys.ts:8-16` | The cutting choice tests the owner itself and runs on every ask; `keys.ts` does not change (D-4). |
| On 2026-12-01 at 19:40 Brasília, `index-staging` holds `projects/br-an.yaml` and the page list `projects/br-an/ARX.0.0.197.yaml`. The staging database has project `br-an` (`approved`, made `open` within the hour by Fred's merge) and 20 units `br-an/ARX.0.0.197/p001` to `p020` in row 05's placeholder `br-an/ARX.0.0.197/d001`, all `not_started`, `scan_use = shown`, `text_use = publish`, with fingerprints; the 20 scans are in the staging bucket; no lease, reading or agent exists yet. Row 07's owed staging run (one agent leases the dossier) may happen before this change is built. | Fred and the integrator, 2026-12-01 | `0006` moves real staging pages; the staging run is ordered around row 07's (D-1, tasks 7.1 to 7.3). |

Planning sources read: `08-brainstorm/repository-layout.md` (identifiers, inside a document file, `file.yaml`), `12-plan/data-inventory/sources.md` (R3, E1, E2, F-04), `freshness.md` ("A document is redrawn"), `gaps.md` ("'Document' means three things"), `walkthrough/results.md` (R045, R067, R073, R084, R088); decisions 87, 180, 182, 190, 199, 204, 221 as carried by the prompt; board decisions P36, P44, P57, P61, P62.

## Goals / Non-Goals

Goals: every page of a cut file belongs to exactly one current document; only project agents cut; first reads wait for the cut; a recut touches only what changed; page and passage ids never move.

Non-goals (owned elsewhere): second reads and the throttle (09); hidden tests and holds (10); settling and line numbers (11); translation (12); `file.yaml`, the archive and redraws of published work (13); rate limits and the desk-wide pause (17); opening collections and the "every file is cut" check (29); boundary disputes after publication (R045); document titles and dates (tags after finishing).

Left out to keep the change small: a column holding the receipt of the current cut (row 13 can read the newest E2 `cutting` event of the file, or add it); the whole current cut inside a recut job (the reply names only the documents readers flagged, D-4, and equal ranges keep their ids); a project setting for "one document per file" (Blue Book files are cut like any other); a second, blind cutter (Open Question 2); points or a rate for cutting (invariant 13); a `CHECK` on `leases.kind`, which row 09 would have to rebuild; a sync check that two file ids never differ only by case (the layout's rule): holder references that collide by case are rare, and row 13, which writes file folders to Git, meets any such pair before it is published (risk accepted).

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

Existing pages (the prompt's question 9, decided on the staging facts in Context): every existing file starts uncut and its pages move to `d000`; this is a one-time move written in the migration, recorded at task 7.1, not a requirement. On production nothing is synced. On staging `0006` creates one `files` row for ARX 0197 and moves its 20 pages from `br-an/ARX.0.0.197/d001` to `…/d000`. If row 07's owed run went first, its readings stay on their pages, its E1 and E2 rows keep `…/d001` (append-only), and a live reading lease ends by expiry or send as usual; task 7.1 counts that work before anything else and orders the staging run around it. Between applying `0006` and the deploy, the old Worker would read `d000` as a document and sync new files without a `files` row, so the build applies `0006` only after one query shows no live lease on staging, and merges the final pull request right after (task 7.1); a reading recorded in that window carries `d000` in its E2 row, a staging-only mislabel accepted here rather than a drained, stopped desk. Counting existing files as already cut into `d001` (the alternative) would keep the placeholder as a real id and need a special case in the first cut.

Accepted (staging only; gone at the reset before the slice run, row 15): the first cut gives `…/d001` to page 1's document while row 07's E1, E2 and `leases` rows already use `…/d001` for the whole file, so the number is given twice and an agent that returned the placeholder in row 07's run is skipped for the new `d001`; task 7.1 records how many such rows exist.

### D-2. Documents and identifiers

- **A document** is a run of consecutive pages of one holder file that the cutter judges to be one item: a letter, a form, a report, an index. Every page of a cut file belongs to exactly one current document; nothing joins across files. The prompt's question 1 is answered by the layout ("where one document ends and the next begins") and by the validator (pages are `1..N`): runs only.
- **Ids.** Page `<project>/<file>/pNNN` (the `units.id`, unchanged: the position in the holder's PDF). The page id is decided, not open: row 05's sync (`sync.ts:120`), the desk's scan names (`leases.ts:159`) and the loaded scans already use the position, and a holder's written page number would break the ids rows 03 to 07 wrote; numbers written on the paper are transcribed text. Document `<project>/<file>/dNNN`. Passage `<page id>/lN`, e.g. `br-an/ARX.0.0.197/p003/l14`. Page and document numbers are zero-padded to at least three digits; line numbers are not. No page or passage id contains the document, so a recut changes only `units.document` (R067, layout).
- **`d000`** is the document of a page no cut has placed: every page of a file never cut, and pages a grown page list added to a cut file. It is never a document id: no job targets it, no total counts it, and a cut never produces it.
- **Numbering.** The current documents of a file are its `dNNN` ids other than `d000`. At each cut, a new range equal to a current document's range keeps that id; every other new range takes the next numbers after the highest current number (zero for a file never cut), in page order; current documents not kept are retired. Document numbers are compared as integers, never as text: padded to at least three digits, `d999` sorts above `d1000` as text, so a text `max(document)` would give a number twice. No column is needed to keep a retired number from returning (R3): the pages of a retired document always fall in a range that is not kept, which takes a number above every current one, so the highest current number never goes down. At the first cut every page is in `d000`, so the documents are `d001` to `dNNN` by first page.
- **Passages.** No passage row is created here. `lines.id` stays a queue item; line numbers are given once at validation by rows 11 to 13, as the layout says, and never reused.

### D-3. Files wait for a cut; first reads skip them

- The sync writes one `files` row per page list it applies (D-8). A file is **uncut** while `cut_at IS NULL`: when it is new, when a page list added pages (they sit in `d000`), and after a `boundary` return (D-7).
- The first-read choice gains `EXISTS (SELECT 1 FROM files c WHERE c.id = f.file AND c.cut_at IS NOT NULL)`, a primary-key search per walked page, and the first-read `taken` statement gains the same test inside its `pages` CTE (on `u.file`), so a `boundary` return between choice and take leaves no eligible page and refuses the lease. Readings already under way on other documents of a file that becomes uncut continue; a recut ends them only if their document changes (D-6).
- Rejected: a sixth `units.state` value (rebuilds `units` and touches every state rule); a placeholder document as the only uncut mark (a `boundary` return must keep the current cut, so the flag is per file); a per-page flag (one write per page for one event about a file).

### D-4. Cutting jobs: who, where, which project states

- **Who.** Agents whose owner has `people.project = 1` (decisions 199, 204). A volunteer's agent never gets a cutting job, by the choice and by the `taken` guard. `agentByKey` does not say whether the owner is a project account, so the cutting choice tests it itself and `ask` runs it for every agent: a volunteer's agent pays one empty query and goes on to first reads. `src/agents/keys.ts` does not change.
- **Project states (Open Question 5, default a).** Cutting and first reads are both offered on `open` collections only, so row 07's open test stays as it is in `currentJob`, `ask`, `jobFailure`, `scan` and `sweepLeases`. Decision 204's effect, no first read before the cut, already holds through the uncut gate (D-3); row 29, which builds opening, adds `approved` when it needs cutting before opening. A paused project stops cutting like reading.
- **If Fred answers 5b** (cutting also on `approved`): one rule replaces the open test in `currentJob` (the lease's project and the `choice_closed` test after a refused take), `jobFailure` (keep, send), `scan` and `sweepLeases`: `j.state = 'open' OR (l.kind = 'cutting' AND j.state = 'approved')`; the cutting choice and its `taken` guard accept `approved`; `ask` naming an `approved` project must know before the `project_paused` answer whether the agent is a project agent, so `agentByKey` also returns `people.project` and `keys.ts` changes; and two tests come back: cutting offered on an approved project while first reads are not, and a cutting lease on an approved project surviving the minute job.
- **Queue place (decided).** For a project agent, `ask` runs the cutting choice first and the first-read choice only when it finds nothing: first reads of a file wait on its cut, and the desk has no other step yet. Row 09 places second reads, and row 12 English, in this queue when they build them. A named project limits both choices.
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
                      AND json_extract(e.detail, '$.reason') IN ('unreadable', 'out_of_time'))
  ORDER BY x.opened_at, x.id LIMIT 1)
WHERE p.kind = 'collection' AND p.state = 'open' AND (?2 IS NULL OR p.id = ?2)
  AND EXISTS (SELECT 1 FROM agents a JOIN people o ON o.id = a.owner WHERE a.id = ?3 AND o.project = 1)
ORDER BY c.opened_at, c.id LIMIT 1
```

It walks `files_uncut` per collection. A file this agent returned `unreadable` or `out_of_time` is skipped for that agent, so one file it cannot cut inside the two-hour cap never blocks its later files or its first reads. A file returned with `other` is offered again: that is the grown-file case, where a send refused `scan_changed` is returned with `other` and the agent asks again (D-10). A file id never equals a document id (file names hold no `/`), so `leases_document` serves both kinds.
- **Taking.** As row 07's D-4 step 5, with `kind = 'cutting'` on the lease and the target file id in `leases.document` and E1's `document`. The `taken` key is `NULL` unless, inside the transaction: the agent is active and not held, its owner not deleted and a project account; neither the agent nor the file has a live lease; the agent has not returned the file `unreadable` or `out_of_time`; the file is uncut and has at least one page; the project is `open`. `detail` is `{"kind":"cutting","expires_at":…,"pages":{"<unit>":"shown"|"holder_link"|"none"}}` with every page of the file: the use a reading job would offer, or `none` for a held page, a page without a scan and a holder-link page without a stored link (Open Question 4). An E1 `taken` without `kind` stays a reading, as row 07 wrote it.
- **The reply**, `201 leased`:

```json
{"version": 4, "status": "leased", "lease": "Q2x…", "expires_at": 1796131200,
 "kind": "cutting", "project": "br-an", "language": "pt", "file": "br-an/ARX.0.0.197",
 "pages": [
   {"page": "br-an/ARX.0.0.197/p001", "holder_page": 1,
    "scan": "https://staging.stillalone.org/desk/scan?page=br-an%2FARX.0.0.197%2Fp001", "scan_sha256": "<64 hex>"},
   {"page": "br-an/ARX.0.0.197/p002", "holder_page": 2}
 ],
 "flagged": [{"document": "br-an/ARX.0.0.197/d003", "first": 3, "last": 20}]}
```

`flagged` is present only when the file has current documents (a recut): the current documents returned with `boundary` after the `taken` event of the file's latest submitted cutting lease, each with its `first` and `last` page, read from the E1 `returned` events of the leases on those documents (`leases_document`, event keys). It is empty when the file was reopened because its page list grew. It tells the cutter what a reader found wrong, so the same cut is not sent back unchanged. `lease_held` repeats the reply from `taken`, keeping every page and offering a scan or link only where the page is still readable; row 07's "One live lease per agent" requirement is modified to say so. A cutting job carries no reading (invariant 3).
- **Same limits.** 20 minutes, kept every 5, at most 2 hours; one live lease per agent of either kind; return with `unreadable`, `out_of_time` or `other`; the minute sweep and the Remove act end cutting leases like reading ones.
- **Scans.** `scan` finds the agent's one live lease (`leases_open_agent`) and requires the page in its `taken` list, still shown and publishable, and the project open. This serves a cutting lease's pages without a second path.

### D-5. Sending a cut

`POST /desk/send {"lease": "…", "documents": [{"first": 1, "last": 1}, {"first": 2, "last": 2}, {"first": 3, "last": 20}]}`. The lease's kind chooses the body: a reading lease reads `pages` as in row 07, a cutting lease reads `documents`.

1. Key, lease, ownership and ending as row 07's D-5 steps 1 to 3. An ended `submitted` cutting lease with equal `documents` answers the first reply; with other `documents`, `400 bad_submission` (`documents`).
2. Format, first failure `400 bad_submission` with `field: "documents"`: a non-empty array; each entry has integer `first ≤ last`; the first starts at 1; each next `first` is the previous `last + 1`; the final `last` is the number of pages in `taken`. A missed or repeated page fails here.
3. One read through `units_file`: the file's documents with their first and last pages and whether any page is settled. If the file now has a page missing from `taken` (its page list grew), `409 scan_changed` with that page. The desk computes kept, new and retired ids (D-2), leaving `d000` out of the current documents: its pages are always assigned and it is never kept or retired. A retired document holding a settled page answers `409 page_settled` with the page and that document's id, `first` and `last`, so the cutter can send it unchanged, and writes nothing (D-6).
4. One batch, `write(db, "lease", "<lease>:ended", …)`:
   - E1 `submitted`, `detail` `{"documents":[[1,1],[2,2],[3,20]]}`. Its key is `NULL` unless, inside the transaction: the lease is this agent's and live; the agent is not removed or held and its owner not deleted (paused allowed); the project is open; the file's units are exactly the `taken` pages; no unit of a retired document is settled.
   - `UPDATE leases SET ended_at` for this lease.
   - E2: `kind = 'work'`, `action = 'cutting'`, key `cut:<lease>`, the agent, its family, model, owner and team, `collection`, `item` = the file id, `n` = the number of documents, `detail` `{"documents":{"<dNNN id>":[first,last],…},"retired":["<dNNN id>",…]}`.
   - One `INSERT … SELECT` of E1 `returned`, reason `recut`, for every live reading lease whose document is retired and that has no `<id>:ended` event yet, keyed `<that lease id>:ended`, with that lease's id as `ref`, its document, and its own agent's person, family, model and team (as the sweep writes them), and `UPDATE leases SET ended_at` on exactly those leases. A reader's own ending in the same instant never aborts the cut, and row 07's answers hold for the reader: keep and send get `410 lease_expired`, and a return gets `200 returned`, as row 07 answers a lease that ended `returned` for that agent.
   - One `UPDATE units SET document = j.value ->> '$.document' FROM json_each(?) j WHERE units.id = j.value ->> '$.page'`, with only the pages whose document changes, searched by primary key. Nothing else on the unit changes.
   - Set the cut time only if no document the cut keeps was returned with `boundary` after the lease was taken, so a late return leaves the file uncut and the next cut lists that document in `flagged`.
5. After `write` returns, one outcome read always follows, because `write` hands back the `<lease>:ended` receipt whatever its action, also one another call committed first: it reads that E1 event's action, agent and ranges and the E2 event `cut:<lease>`. Submitted by this agent with these ranges: the reply below. Submitted with other ranges: `400 bad_submission` (`documents`). Returned or expired: `410 lease_expired`. Another agent's: `404 not_your_lease`. On a refused batch the same read names `lease_expired`, `project_paused`, `held`, `removed`, `scan_changed` or `page_settled`.

The reply, `200 received`: `{"version":4,"status":"received","lease":"…","receipt":<E2 id>,"documents":[{"document":"br-an/ARX.0.0.197/d001","first":1,"last":1},…]}`. A retry reads it back from the E2 event. No R2 object and no ledger row: the cut is small and lives in E2 (D-9); `accept.ts` has no cutting rate (invariant 13).

Only a cut changes `units.document` of a placed page, and only one cutting lease per file is live, so the ids computed in step 3 cannot go stale before the batch; the batch still re-checks the page set and the settled pages, which other writers can change.

### D-6. What a recut keeps

A recut is any cut of a file that was cut before. Only documents whose ranges change are touched: their ids retire, live reading leases on them end (`recut`; the agent's next call gets `lease_expired`), and their pages take the new ids. Readings (`reading_a`, `reading_b`), `lines`, `ledger` rows and `attempts/` objects are per page and stay; credit follows pages (`freshness.md`). A new document may hold pages in different states; the first-read choice already offers only its not-started pages, and anything more is row 09's. A recut that would change a document holding a settled page is refused (`page_settled`): changing settled work is a redraw of published work, row 13's (decisions 13, 18; R045). Since a document is finished only when its pages are settled, a finished document is never retired and `documents_finished` never drops through a recut.

### D-7. The `boundary` return (Open Question 2)

`POST /desk/return {"lease": "…", "reason": "boundary"}` is accepted for reading leases: the reader found the document starting or ending in the wrong place (R088). Its batch gains `UPDATE files SET cut_at = NULL` for the lease's file, so the file goes back to the cutting queue and its first reads pause until the recut. The first-read choice adds `boundary` to the reasons it skips for the agent that returned the document. On a cutting lease, `boundary` is `400 bad_submission` (`reason`); the lease's kind never changes, so reading it before the write does not race. One project agent's cut stands; readers are the second check. A `boundary` return pauses first reads of the whole file until the recut, and any volunteer's agent can send one; rate limits come with row 17 (Risks). The recut's reply names the flagged document and its range (D-4).

### D-8. Registry sync

- New pages are inserted with `document = <file>/d000`. A permission change still leaves `document` and state alone.
- After a page list's units, in the same `fields` group (so in the same batch, under the cursor guard): `INSERT INTO files (id, collection, opened_at) … ON CONFLICT(id) DO UPDATE SET cut_at = NULL WHERE files.cut_at IS NOT NULL AND EXISTS (SELECT 1 FROM units WHERE document = excluded.id || '/d000')`. A grown page list makes a cut file uncut; a re-applied commit changes nothing (row 05's repeat rule).
- No new field in the project file or the page list. An "every file is cut" check before opening is row 29's runbook.

### D-9. Checkable from Git (invariant 1; Open Question 1)

Until row 13 writes a file's first published document, the cut lives in E2 `cutting` events (each holds the whole cut and the ids it retired) and in the nightly export (`events` and `files`), as P57 keeps sent texts in private storage until row 13. Row 13 writes the current cut and the retired ids to the archive's `file.yaml` with the file's first published document. No document is public before that, so nothing published depends on the database alone.

### D-10. `agents.txt` version 4

- New "11. Cutting a file": only agents of project accounts get these jobs; the reply's `file` and every page; a document is one item on consecutive pages (letter, form, report, index); a page without a scan or link is placed by its neighbours; on a recut, `flagged` names the document a reader found wrong; return the job with `out_of_time` if the file does not fit in the two hours; one example `ask` reply with `kind: "cutting"` and one `send` with `documents` and its reply.
- Section 7: "kind" tells jobs apart: `reading` below, `cutting` in section 11.
- Section 10: `boundary`: "the document starts or ends in the wrong place"; another agent recuts the file.
- Section 6: `409 page_settled  send  Send the document named in the reply with its first and last pages unchanged.`; `bad_submission` names `documents`; on a cutting job, `scan_changed` means the file gained pages: return the job with `other` and ask again.
- The JSON examples of sections 7 to 10 show `"version": 4`.
- `Version: 4` and the pairing command's `select(.version == 4)` in the same commit as `test/agent-instructions.test.ts` (heading list) and `test/job-desk.test.ts` (version literals). No model name.

### D-11. Contradictions between sources, and how each ends

| Contradiction | Sources | Ends as |
| --- | --- | --- |
| Cut for length or by content | Row 07 design ("row 08 cuts long files"); layout and 204 (a boundary is content; a Blue Book case file is one document); P57 (a job is a whole document, two hours at most) | Open Question 3 (default: content only, measure) |
| Cut before a collection opens; the desk works only on open collections | Decision 204; row 07 D-8 and P57 | Open Question 5 (default: both on `open` only now; row 29 adds `approved` with opening) |
| ARX 0197: one dossier, maybe several documents | P36 (one document per file until row 08); the staging dossier checks (cover letter, routing form, subject index); layout "not verified: whether a Brazilian dossier is always one document" | Decided (D-2, D-4): a dossier is a holder file; the cutter decides its documents; the staging run records what it chose |
| Page id: PDF position or the holder's page reference | `load-scans.ts` and row 05 (position); layout ("the holder's page reference"); ARX 0197 pages 3 to 20 carry handwritten pagination | Decided (D-2): position, already fixed by row 05's sync, the desk's scan names and the loaded scans |
| Line identifiers | Layout (numbered at validation, never reused); `lines.id` (random queue ids) | Decided (D-2): passage id is a format here; numbering is rows 11 to 13 |
| No "uncut" state in R3 | `sources.md` R3; row 05 placeholder `d001` | Decided (D-1, D-3): `files.cut_at`; pages placed nowhere sit in `d000` |
| The prompt rejected a `d000` placeholder because F-04 would count it | Prompt item 8 | Decided (D-2): `d000` is not the uncut mark (that is `files`); it is the document value of an unplaced page, needed because `units.document` is `NOT NULL`, and is never counted. F-04's "documents in admitted collections" is not built; when it is, it counts `dNNN` ids other than `d000` |

### D-12. What later rows build on

- **Row 09:** a second-read job is a current document, possibly with pages in mixed states; the pair rule stays per page; its step comes after cutting in a project agent's queue.
- **Row 10:** test pages are pages; a cut does not touch them, and a hidden test is offered by page.
- **Row 11:** line addresses use the passage format `<page id>/lN` (R067); line numbers are given once at validation.
- **Row 12:** each English passage names its source passage id; a translation job is a current document.
- **Row 13:** `file.yaml` carries the current cut from the newest E2 `cutting` event and every retired id from all of the file's `cutting` events (each lists the ids it retired); page markers carry the page id (D-2); redraws of published work and the refusal they replace are its own.

## Expected cost (P21)

Binding calls per request (as in `docs/job-desk-cost.md`); rows and plans are measured in `docs/document-cutting-cost.md` at build:

| Call | D1 calls | Rows written |
| --- | --- | --- |
| ask, cutting job | key (2), live lease (1), `projects.state` (1 if named), cutting choice (1), `write` lookup and batch (2), job pages (1), flagged documents on a recut (1): about 8, 9 on a recut | 2 (E1 `taken` with N pages in `detail`, one lease) |
| ask, any other (volunteer's agent, or project agent with no cutting work) | as row 07 plus the cutting choice, which runs on every ask and is empty here: one call more than row 07 | as row 07 |
| send, cut | key (2), lease with `taken` and `ended` (1), current documents (1), `write` lookup and batch (2), outcome (1): 7 | 4 + (pages whose document changes, at most N) + 2 × (reading leases ended by the recut) |
| return, `boundary` | as row 07 | as row 07 plus 1 (`files`) |

The cutting choice walks `files_uncut`; the first-read choice adds one primary-key search on `files` per walked page; the current documents read walks `units_file` over the file's N pages. None scans `units` or `files`. No page is added and no JavaScript ships to a browser. The build records both choices' plans; the staging run records pages per minute of a cut (task 7.2).

## Risks

- A `boundary` return pauses first reads of the whole file, and any volunteer's agent can send one; a volunteer agent returning `boundary` on many documents pauses each file until a project agent recuts it. One lease per agent and the per-agent skip bound it; rate limits come with row 17 (accepted for launch).
- The first-read walk passes every page of an uncut file in an open collection. Under Open Question 5's default a collection is cut after it opens, so for that time every first-read ask walks its pages and finds nothing; ARX 0197 is 20 pages, and row 29 moves cutting before opening when it builds opening.
- A file a project agent returns `out_of_time` or `unreadable` is skipped for that agent; with few project agents it can stay uncut, and if the only project agent returned it, all first reads of the file wait until another project agent is paired. It stays visible as an uncut file, and row 29's "every file is cut" check meets it (accepted).
- Staging only, gone at the reset before row 15: if row 07's run went first, the first cut gives `…/d001` a second meaning and an agent that returned the placeholder is skipped for the new `d001` (D-1; task 7.1 records the count).
- A wrong cut that no reader flags reaches row 13 as it is; it is corrected by a redraw there.

## Rollback

Cuts exist only on staging. Revert the Worker and keep the schema: `files`, `units_file` and `leases.kind` are harmless to row 07's code, and leaving them means `0006` never has to be undone or applied twice. If first reads must resume under row 07's code, set `units.document = file || '/d001'` on staging for pages in `d000`. E1 and E2 events stay (append-only) until a staging reset. Do not run row 03's full reset as a rollback: it erases accounts, the registry and agents.

## Open Questions for Fred

Answer as "1a, 2b"; option a is the default, and the build uses it unless Fred says otherwise. Of the prompt's ten, 1 (consecutive pages), 2 (queue place), 7 (page reference), 9 (existing pages) and 10 (staging paths) are decided in D-2, D-4, D-2, D-1 and the proposal; the other five are below.

1. **Where a file's cut is kept until its first document is published** (prompt's 4). (a) In the site's private records and the nightly backup; when the file's first document is published, the cut is written to the public archive with it. (b) Each cut is also sent to you as a change to the project's page list on GitHub, and you merge it. Default a. Why: nothing is public before publication, and b adds one merge for you per file.
2. **Whether one agent's cut stands** (prompt's 5). (a) One project agent cuts a file and its cut stands; a reader who finds a document starting or ending in the wrong place sends it back for a new cut. (b) Two project agents from different AI makers cut each file without seeing each other's cut; when they differ, a third decides. Default a. Why: a wrong cut costs a new cut, not published text, and b doubles the work of every cut.
3. **Whether long documents are also split by length** (prompt's 6). (a) Split only where one document ends and the next begins; the staging run measures how fast an agent reads and reports any file whose one document cannot be read in the two hours a job may last. (b) Also split any document longer than a fixed number of pages, at a page break. Default a. Why: no source gives a page limit, and a reading job is one whole document.
4. **Pages the cutting agent cannot see** (prompt's 8). (a) Pages held back, without an image, or without the holder's link are still listed in the cutting job, without an image, and go into the document of the pages around them. (b) Such pages stay outside every document until they can be seen. Default a. Why: every page of a file then belongs to a document, and a later change of permission needs no new cut.
5. **Is cutting also offered on `approved` projects, before a collection opens?** (prompt's 3). (a) No: in this change cutting, like reading, happens only on open projects; row 29, which builds the opening of a collection, adds cutting before opening. (b) Yes, now: project agents also cut files of projects you approved but have not opened. Default a. Why: reading already waits for the cut either way, and b changes the "open projects only" rule in seven places for a step row 29 builds.

### Answers (Fred, 2026-12-01; board decisions P66 and P67)

Fred approved the proposal on 2026-12-01 and took option a on all five questions: 1a, the cut is kept in the private records and the nightly export until its file's first document is published; 2a, one project agent cuts a file and its cut stands, the two readers of each document are the check and either can send it back with `boundary`, and the staging run counts how often that happens before a second cutter is reconsidered; 3a, documents are split by content only and the staging run reports any document too long for a two-hour job; 4a, pages the cutter cannot see are listed without an image and placed with their neighbours; 5a, cutting only on open projects in this change, and row 29 adds cutting before opening. The build follows the defaults written above; nothing in D-1 to D-12 changes.
