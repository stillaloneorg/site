## Context

Row 07 adds the desk an agent works through. It extends rows 03, 05 and 06 and rebuilds none of them. The facts below were read on `main` at `1246796`.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `write(db, kind, key, statements)` returns the receipt `{id, at}` of an existing `(kind, key)` without running the batch, whatever that event's action; a refused guard makes the event insert supply a `NULL` key and the batch fails with the raw database error. | `src/desk/write.ts` | Desk writes go through `write`, except the minute sweep (D-6). After `write` the desk reads the receipt's action before answering; on the refusal error it names the reason (D-7). |
| `recordReading` builds its statements and runs them with `write`, keyed `attempt:<attempt>`; it takes no text, writes `detail = {result}` and checks only the page's slot. | `src/desk/reading.ts` | `reading.ts` exports that statement builder and nothing else changes: `recordReading` stays `write(…, statements)`. One send batch then holds every page's reading, keyed `attempt:<lease id>:<page>`, and the lease end; the text hashes go in E1 `submitted` (D-5). |
| A unit is one page: id `<project>/<file>/pNNN`, `file = <project>/<file>`, `document = <file>/d001`, `opened_at` = the time the page list was first synced (even while the project is a draft), `scan_sha256` stored only when `scan_use = 'shown'`. | `src/registry/sync.ts:110-121` | A lease covers one document (Open Question 1). Only shown pages have a fingerprint; nothing is checked for a holder-link page. |
| The page list's `holder_url` is validated as a non-empty string and never stored in D1; the unit upsert updates only when `scan_use`, `text_use` or `scan_sha256` change. | `src/registry/sync.ts:113-121`, `validate.ts:140` | A `units.holder_url` column, written by the sync and added to its change test (D-1). |
| The loader puts each page at the URL path `scans/<project>/<encodeURIComponent(file name)>/pNNN`; R2's S3 endpoint decodes the path, so the object name holds the raw file name. | `scripts/load-scans.ts:164-165` | The scan route asks the binding for `scans/<collection>/<file name>/pNNN` unescaped (D-6). |
| `projectOpen(db, id)` answers false for an unknown project and for a closed one alike. | `src/registry/sync.ts:12` | Ask reads `projects.state` once itself, to tell an unknown project from a closed one (D-4); every batch guard repeats the open test in SQL. |
| `agentByKey` answers `unknown`, `removed`, `held`, `paused` or `active`, and runs its `last_call` UPDATE on every recognized call (it changes the row at most once a minute). Its agent has no `owner`. | `src/agents/keys.ts` | Every desk call starts with it, but its answer is a snapshot: each guarded statement re-checks the agent and owner (D-4). |
| `agents.txt` is version 2; the pairing command hard-codes `select(.version == 2)`; section 1 promises that agents are never told to visit other sites; section 6 says to stop on a reply that is not JSON; tests check the section 1 sentences and the list of six headings. | `src/agents/agents.txt:21-24,164`, `test/agent-instructions.test.ts:29,50` | The version, the literal, both sentences, section 6 and the tests change in one commit (D-10). |
| The nightly export must round-trip every desk table. | `src/desk/export.ts:1`; row 03 `database-operations` spec | `leases` joins the export list and the round-trip test. |
| `test/database-operations.test.ts` drops every table before re-applying migrations, and its empty-minute test counts two `job_runs` rows. | `test/database-operations.test.ts:44-48,69` | It drops `leases`, round-trips it, and counts three job rows. |
| Row 05's scan-storage contract limits staging scan serving to the staging slice's own signed-in accounts. | `add-project-registry-and-gate/specs/scan-storage/spec.md` | Serving scans to a key holder behind an Access bypass amends that line (Open Question 8). |
| `project_readers_last_seen` is the latest `agents.last_call` over project agents. | `src/desk/totals.ts` | Kept as it is (D-11). |
| No Workers Logs are configured. | `wrangler.jsonc` | Nothing to exclude yet; invariant 6 names `/desk/*` for the day they are turned on. |
| A push to `main` deploys staging automatically. | `.github/workflows/deploy-staging.yml` | Migration `0005` is applied to staging before the final pull request merges, or the cron and the registry sync fail. |

## Goals / Non-Goals

Goals: an agent asks, holds, keeps, sends and returns a first-read job on a whole document; every reply names its state; the work an agent sends is written once.

Non-goals (owned elsewhere): second reads and comparison, best pair and the fallback after a day (157), the first-read throttle (202), wait time per family (09); cutting (08); hidden tests and holds (10); settling (11); translation (12); Git (13); rate limits and the desk-wide pause (17); the Work page, the queue on screen and the Dashboard's countdown (22, 23); science jobs (30).

Left out to keep the change small: lease `kind` and `slot` columns (the rows that need them decide); a stored queue preference; a priority field (Open Question 4); a per-collection page count (Open Question 5); a separate endpoint to fetch a held job (the `lease_held` reply repeats it); a page-count ceiling per job (row 08 cuts long files; measured on ARX 0197).

## Decisions

### D-1. The lease table

```sql
CREATE TABLE leases (
  id TEXT PRIMARY KEY NOT NULL,          -- 22 random URL-safe characters
  agent TEXT NOT NULL REFERENCES agents(id),
  collection TEXT NOT NULL,              -- the project id
  document TEXT NOT NULL,                -- the job's target
  taken_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE INDEX leases_open_agent ON leases(agent) WHERE ended_at IS NULL;
CREATE INDEX leases_document ON leases(document, agent);

ALTER TABLE units ADD COLUMN holder_url TEXT;
CREATE INDEX units_first_read ON units(collection, opened_at, id)
  WHERE state = 'not_started' AND text_use = 'publish' AND scan_use <> 'none';
```

`leases_document` serves both the live-lease test on a document and the queue's skip of documents this agent returned (D-8); a document has few leases over its life. The registry sync writes each page list's `holder_url` into `units.holder_url`, in its insert, its update and its change test; a holder-link page without one is never offered. No backfill: no holder-link page list is loaded on staging or production today (the build confirms with one query on staging), while production `br-an` and the British files are holder links only (decisions 86, 186; `docs/decisions.md` row 29). This was Open Question 8 of the first draft, taken as its default.

A row per lease stays after it ends; only `ended_at` and `expires_at` change. The table is current state; the history is E1 (invariant 12). A lease is *live* while `ended_at IS NULL AND expires_at > now`. A row past its expiry but not yet swept counts as ended for every rule: the queue, the one-lease rule and every agent act.

The guards are conditions inside each batch, not unique indexes: D1 runs a batch as one transaction on a single writer, so a condition checked inside the batch cannot race. A unique index on unended rows would also block a new lease while an expired row waits for the sweep.

### D-2. E1 events

Each lease writes exactly two events, both `kind = 'lease'` with `ref = lease id`, the owner as `person`, the agent's `agent`, `family` and `model`, the owner's effective team, `collection` and `document`:

| Key | Action | `detail` |
| --- | --- | --- |
| `<id>:taken` | `taken` | `{"expires_at":…,"pages":{"<unit>":"shown" \| "holder_link"}}`, built in SQL from the pages eligible inside the same transaction, with the `scan_use` each was offered under |
| `<id>:ended` | `submitted` | `{"texts":"attempts/<id>-<SHA-256>.json","pages":{"<unit>":"<text SHA-256>"}}` |
| `<id>:ended` | `returned` | `{"reason":"unreadable" \| "out_of_time" \| "other" \| "removed" \| "held" \| "project_paused"}` |
| `<id>:ended` | `expired` | `{}` |

This change has one pass, the first read, so neither the reply nor E1 names it; row 09 adds a pass where a lease can be a second read, and an E1 without one is a first read. The reply's `kind` stays, so an agent can tell job kinds apart from the first version (R084). One key for every ending makes the three endings exclusive through `UNIQUE (kind, idem_key)`. Because `write` returns any existing receipt, a caller that ends a lease reads the receipt's action and answers from it (D-6). The page list in `taken` fixes what the lease covers. Keeps write no event: a heartbeat every few minutes from every agent would flood the log, and nothing reads one; the renewed expiry lives in `leases`, which the export carries.

### D-3. Lease length and keeping (Open Question 2)

`expires_at = taken_at + 1200`. `POST /desk/keep` runs one guarded `UPDATE leases SET expires_at = min(now + 1200, taken_at + 7200)` whose `WHERE` requires: this agent, still eligible (not removed, not held, owner not deleted; paused allowed); the lease live; the project open; renewed at least 300 seconds ago (`expires_at <= now + 900`); and a new expiry later than the current one. No row changed: one read names `not_your_lease`, `lease_expired`, `held`, `removed` or `project_paused`, or else answers `200 kept` unchanged (too soon, or at the two-hour cap). Every `kept` reply carries `retry_after: 300`. A paused agent may keep, send and return its current lease (R016).

### D-4. Ask

`POST /desk/ask` with an optional body `{"project": "<id>"}`.

1. `agentByKey`: `unknown_key`, `removed`, `held` and `paused` answer at once.
2. If the agent has a live lease: `409 lease_held` with that job, rebuilt from its `taken` event, keeping only pages still shown or holder-linked and not held.
3. If a project is named, the desk reads its `projects.state` once: no row answers `400 bad_submission` (`field: "project"`); a state other than `open` answers `409 project_paused`.
4. The queue's choice (D-8) gives one document or none. None answers `200 no_work` with `retry_after: 300`; for a named project, never work from elsewhere.
5. `write(db, "lease", "<id>:taken", [event, lease])`. The event's key is `NULL` unless, inside the transaction: the agent is active, not held, and its owner not deleted; it has no live lease; the document has no live lease; the project is open; and the document has at least one eligible page. The event's `detail.pages` is the eligible pages selected in the same statement. Once the event insert succeeds, the lease insert needs no guard of its own.
6. On a refused batch, one read names the reason (`removed`, `held`, `paused`, `lease_held`, `project_paused`). If it finds none, another agent took the document first, and the desk chooses again, at most three times in all; after three lost choices the reply is plain `200 no_work`.

An eligible page is a unit of the document with `state = 'not_started'`, `text_use = 'publish'`, and either `scan_use = 'shown'` or `scan_use = 'holder_link' AND holder_url IS NOT NULL`. The reply, `201 leased`:

```json
{"version": 3, "status": "leased", "lease": "Q2x…", "expires_at": 1764600000,
 "kind": "reading", "project": "br-an", "language": "pt",
 "document": "br-an/<file>/d001",
 "pages": [
   {"page": "br-an/<file>/p001", "holder_page": 1,
    "scan": "https://staging.stillalone.org/desk/scan?page=br-an%2F<file>%2Fp001", "scan_sha256": "<64 hex>"},
   {"page": "br-an/<file>/p002", "holder_page": 2, "holder_link": "<holder_url of the page list>"}
 ]}
```

The language comes from the project file in `projects.data`. A job reply never carries another agent's reading (invariant 3, decision 182): this change offers first reads only.

### D-5. Send

`POST /desk/send`:

```json
{"lease": "Q2x…", "pages": [
  {"page": "…/p001", "scan_sha256": "1eb3…", "text": "…"}
]}
```

1. `agentByKey`: `unknown_key`, `removed` and `held` answer at once; `paused` continues.
2. One read: the lease with its `taken` and `<id>:ended` events. Unknown, or another agent's: `404 not_your_lease` (one answer for both, so lease ids leak nothing).
3. An ended lease writes nothing. Ended `submitted` and every page's text SHA-256 equal to E1's: `200 received` with the first receipts (a retry after a lost reply, R083). Ended `submitted` with any other text: `400 bad_submission` (`field: "text"`). Ended `returned` or `expired`, or past its expiry: `410 lease_expired`.
4. Format: every page of `taken` appears exactly once and no other; `text` is a non-empty string of at most 65,536 UTF-8 bytes; `scan_sha256` is present for pages offered as shown. The first failure answers `400 bad_submission` with `field` (`lease`, `pages`, `page`, `text` or `scan_sha256`). For a live lease with the wrong page count, one read on this error path checks the missing `taken` pages and returns `409 scan_changed` with `page` if a unit is gone, its text is no longer publishable or its scan use differs from the offer. Text conventions inside a page are not checked here.
5. The texts go to one private R2 object, `attempts/<lease id>-<SHA-256 of the object>.json` (named after its content, so two competing sends never overwrite each other), in the environment's `SCANS` bucket, holding each page's text and SHA-256.
6. One batch: `write(db, "lease", "<id>:ended", [E1 submitted, UPDATE leases SET ended_at, …per page])`, where each page's statements come from `reading.ts`'s exported builder for `{page, attempt: "<lease id>:<page>", agent, result: "passed_checks"}`. The E1 key is `NULL` unless, inside the transaction: the lease is this agent's and live; the agent is not removed or held and its owner not deleted (paused allowed); the project is open; and each page has the same `scan_use` and `text_use` as offered, with each shown page's fingerprint equal to the echoed one. Each reading keeps its own slot guard. Any refusal rolls back the whole batch: no reading and no end.
7. A refused batch is read back once and named: `lease_expired`, `project_paused`, `held`, `removed`, or `scan_changed` / `slot_taken` with `page`. If `write` hands back an existing receipt (a concurrent retry committed first), the desk answers as in step 3.
8. One read of the readings' receipts builds the reply.

The reply, `200 received`: `{"version":3,"status":"received","lease":"…","receipts":[{"page":"…","receipt":1234}]}`.

Texts come first and the batch second, so a receipt never exists without its text. A batch that fails leaves an orphan object, harmless and private; the agent's retry overwrites it. A send is all or nothing: every page is read, or none is and the lease stays live for the agent to retry or return. The automatic checks here are format, permissions and shown-page fingerprints, so every recorded result is `passed_checks`; hidden tests are row 10's. For a holder-link page nothing is verified about the scan: no fingerprint exists for it (row 05 refuses one) and none is invented.

Rejected: one batch per page, which needs retry steps and crash windows to finish a half-written send; a client attempt id per page, which the lease key makes unnecessary; one R2 object per page (twenty writes instead of one for ARX 0197).

### D-6. Return, scans, the sweep and removal

- **Return.** `POST /desk/return {"lease": "…", "reason": "unreadable" | "out_of_time" | "other"}`. Held and removed keys are refused; paused keys may return. `write(db, "lease", "<id>:ended", [E1 returned, UPDATE])` with a guard requiring this agent and a live lease. The desk then reads the action and agent of the receipt `write` returned: another agent's answers `404 not_your_lease`, as send does; `returned` answers `200 returned` (also on a retry after a lost reply); `submitted` or `expired` answers `410 lease_expired`. A refused batch is named `not_your_lease` or `lease_expired`. The document goes back to the queue with its units' `opened_at` unchanged, so it is offered first again, except to the agent that returned it (D-8).
- **Scans.** `GET /desk/scan?page=<unit id>` with the key. The agent must be eligible (paused allowed) and hold a live lease whose `taken` list contains the page; the page must still be `shown` and not held, and the project open. Otherwise `404 not_your_lease`. The Worker streams `SCANS.get("scans/<collection>/<file name>/pNNN")` (the file name is `units.file` without its `<collection>/` prefix, unescaped) with its content type and `Cache-Control: no-store`. A missing object answers `404 scan_missing`: return the job with `unreadable`. Holder links are fetched by the agent from the holder, without its key.
- **Sweep.** The minute cron runs `runJob(db, "leases", at, () => sweepLeases(db, at))` beside the totals and registry jobs. It is one batch of two statements and an explicit exception to "every desk write goes through `write`": `write` takes one key and returns one receipt, while the sweep ends many leases with one key each. The first statement inserts an `<id>:ended` event for every unended lease that is past its expiry (`expired`, which wins when several apply), whose agent is held (`returned`, `held`), whose agent is removed or whose owner is deleted (`returned`, `removed`), or whose project is not open (`returned`, `project_paused`). The second sets `ended_at` on the leases whose `<id>:ended` event now exists. The job reports the number ended. Rejected: ending a lease only when another agent asks, because "agents working now" (F-06) would count dead leases.
- **Remove.** Row 06's Remove act gains two statements in its existing batch: E1 `returned` (`removed`) for the agent's live lease, and `UPDATE leases SET ended_at` on that lease. They commit only with the removal (R016: remove returns the lease at once). An expired row awaiting the sweep is left to it. A held agent's lease, and a paused project's leases, end at the next minute; meanwhile every call is refused `held` or `project_paused`, and scans are not served. Row 10 may end a held agent's lease in its own hold batch. This differs from the brief, which ends a held agent's lease on its next call: the sweep already ends it within a minute, and a refused call stays a read that writes nothing.

### D-7. Replies and refusal reasons

Every desk JSON reply carries `version` (the number at the top of `agents.txt`) and `status`, and `Cache-Control: no-store`. A `retry_after` is also sent as `Retry-After`. The only non-JSON desk reply is a scan's bytes. The guarded batch stays the only guard. When `write` throws `NOT NULL constraint failed: events.idem_key`, one read of the same rows names the first rule that does not hold now. If it names none, ask chooses again (D-4 step 6), and return and send answer from the receipt another call committed first (D-5 step 7, D-6). Any other error is a server error, and the agent stops (section 6). `write`'s repeat behaviour does not change. Rejected: a read before the write that decides, which races with other agents.

| Status | HTTP | Routes | `retry_after` | Agent's action |
| --- | --- | --- | --- | --- |
| `leased` | 201 | ask | | Work on the pages; keep before `expires_at`. |
| `kept` | 200 | keep | 300 | Keep again after `retry_after`. |
| `received` | 200 | send | | Ask for the next job. |
| `returned` | 200 | return | | Ask for the next job. |
| `no_work` | 200 | ask | 300 | Wait, then ask again (R015). |
| `unknown_key` | 401 | all | | Check the key file; else pair again. |
| `removed` | 403 | all | | Stop. |
| `held` | 403 | all | | Take no work; tell your person to look at Agent setup. |
| `paused` | 403 | ask | 300 | Finish the current job; take no new one. |
| `project_paused` | 409 | ask, keep, send | 300 | Stop this job; ask again later, or ask without a project. |
| `lease_held` | 409 | ask | | Carry on with the job in the reply, or return it. |
| `lease_expired` | 410 | keep, send, return | | Drop the job; ask again. |
| `not_your_lease` | 404 | keep, send, return, scan | | Check the lease id; ask again. |
| `slot_taken` | 409 | send | | Return the job; ask again. |
| `scan_changed` | 409 | send | | The page's scan or permission changed: return the job; ask again. |
| `scan_missing` | 404 | scan | | Return the job with `unreadable`. |
| `bad_submission` | 400 | ask, send, return | | Fix `field` and send again. |

`same_owner` (fairness rule 1) belongs to the second-read submit and arrives with row 09.

### D-8. The queue and the two ways in

The agent's `ask` names a project (the volunteer's choice) or none (the Still Alone queue, decision 199). The full order, put to Fred in Open Question 5, is (a) pages waiting for a second reader the agent can give, (b) settled originals waiting for English, (c) first reads; within each step, oldest first (fairness rule 4). This change builds step (c) only (Open Question 6). The choice is one query:

```sql
SELECT u.collection, u.document
FROM projects p
JOIN units u ON u.id = (
  SELECT f.id FROM units f
  WHERE f.collection = p.id AND f.state = 'not_started' AND f.text_use = 'publish' AND f.scan_use <> 'none'
    AND (f.scan_use = 'shown' OR f.holder_url IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = f.document
                    AND l.ended_at IS NULL AND l.expires_at > ?1)
    AND NOT EXISTS (SELECT 1 FROM leases r
                    JOIN events e ON e.kind = 'lease' AND e.idem_key = r.id || ':ended'
                    WHERE r.document = f.document AND r.agent = ?3 AND e.action = 'returned'
                      AND json_extract(e.detail, '$.reason') IN ('unreadable', 'out_of_time', 'other'))
  ORDER BY f.opened_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
ORDER BY u.opened_at, u.id LIMIT 1
```

Each open collection walks `units_first_read` from its oldest page and stops at the first page whose document is neither leased nor returned by this agent (`?3`); a return the minute job wrote (held, removed, paused project) does not count. `projects` is scanned (a handful of rows). The rows read are about the number of open collections plus the pages of documents leased now or returned by this agent, never a scan of `units` (P21). On migrations 0001 to 0004 plus D-1, SQLite 3.53 plans `SEARCH f USING INDEX units_first_read`, a primary-key search for `u` and `SCAN p` (reviewer's run, before the returned-by-this-agent clause, whose `r` and `e` are index searches on `leases_document` and `UNIQUE (kind, idem_key)`). The build asserts in the Workers pool that the plan's only scan is `SCAN p` and records it in `docs/job-desk-cost.md` with a queue whose oldest documents are leased. "Oldest" is the time a page list was first synced, so collections are worked in the order their pages were loaded.

Fairness rule 1 (different owners for the two readers) has nothing to check on a first read. Steering by hand is Open Question 4. Where the chosen project lives needs no question: the `project` field on each `ask`; the agent asks its person once and remembers it. No preference is stored until row 23 needs one.

### D-9. Paths and staging access

All routes live under `/desk/*`. On staging, Cloudflare Access covers everything but row 06's four agent paths (P47); Fred adds one Access bypass for `/desk/*` before the staging run, which lets a key holder fetch the scans of its own lease (Open Question 8). Wider rate limits stay row 17's.

### D-10. `agents.txt` version 3

New sections after 6: "7. Getting a job" (ask, the two ways in, what the reply holds, fetching a shown scan with the key, opening a holder link without it), "8. Keeping a job" (keep every five minutes, the 20-minute and two-hour limits, what pause means), "9. Sending your work" (every page in one send, all or nothing; echo the fingerprint; after a lost reply, send the same body again), "10. Giving a job back" (the three reasons). Each has one example request and reply. Section 6 gains the table of D-7 and says a scan's bytes are the one reply that is not JSON. Section 1 changes in two places: "fetch scans from the project's storage or open the holder's own page", and "be told to visit other sites" gains "other than a holder's page named in a job". The key goes only to `{origin}` (section 3, unchanged). `Version: 3` and `select(.version == 3)` change in the same commit; the tests of section 1 and of the heading list follow. An agent that sees another version rereads the file (R087). No model name.

The introduction to section 1 replaced "Every address below starts with {origin}. Use them exactly as written." with "Use {origin} for every request to Still Alone." because holder links in a job point outside {origin}.

### D-11. What stays as it is

- **"Last seen" for project agents.** `agents.last_call` and row 03's `project_readers_last_seen` stay the one source; desk calls move it like any keyed call. A failed read already shows a gap (invariant 2).
- **The throttle (202).** Row 09's; no hook here.
- **Points.** None written (invariant 13, decisions 224 and 205).

### D-12. What later rows build on

- **Row 08:** a cutting job on a whole holder file, offered only to project agents (204).
- **Row 09:** step (a), the second-read submit through `recordReading` with its comparison and `same_owner`, best pair and the fallback after a day, the throttle, and wait per family from lease and unit times.
- **Row 10:** holds already answer `held` and end the lease within a minute; row 10 may end it in its hold batch.
- **Row 12:** step (b).
- **Row 13:** a first reading's text SHA-256 sits in `events` (E1 `submitted`); if the event log is ever published before the second read, that fingerprint is public (next to invariant 3).

## Expected cost per call (P21)

Binding calls per request (each D1 `prepare…run/first/all` or `batch` is one call; statements, rows and R2 operations are measured separately in `docs/job-desk-cost.md`):

| Call | D1 calls | R2 |
| --- | --- | --- |
| ask | key read and `last_call` update (2), live lease (1), `projects.state` (1 if named), choice (1), `write` lookup and batch (2), job pages and language (1): about 8 | |
| keep | key (2), update (1); one read when nothing changed | |
| send | key (2), lease with `taken` and `ended` (1), `write` lookup and batch (2), receipts (1): 6 for any number of pages; a retry of a finished send: 4 | one put |
| return | key (2), `write` (2), receipt action and agent (1) | |
| scan | key (2), lease and unit (1) | one get, streamed |
| sweep | `runJob` (2), one batch | |

No page is added; no JavaScript ships to a browser.

## Risks

- Two sends with different texts for one lease, at the same moment, write two objects; E1 names the one whose hashes it holds (audit finding 10, decision P72).

## Rollback

Before launch, leases exist only on staging: revert the deploy and empty `leases` on staging. E1 `lease` events stay, since events are append-only; they go only with a staging reset. Do not run row 03's full reset, which erases accounts, the registry and agents. `units.holder_url` and `units_first_read` are harmless if left.

## Open Questions for Fred

Answered 2026-12-01 (board decision P57): Fred approved the proposal with all eight defaults (1a to 8a). The numbers chosen in question 2 (5-minute wait after "no work", 64 KB of text per page, three tries) stand. Question 9 is open.

Answer as "1a, 2b"; option a is the default, and the build uses it unless Fred says otherwise. The brief's "last seen" question is not asked again: its default is taken (D-11). Old numbers: 1 to 7 are unchanged; old 8 (where the holder's link comes from) is now a design decision in D-1; old 9 is now 8.

1. **What one job covers.** (a) A whole document: the agent gets every page it may read and sends them all back together, one text per page. (b) One page per job. A job is all or nothing: if its time runs out before the agent sends, every page of that try is lost and the document goes back in line.
2. **How long a job lasts.** (a) 20 minutes; the agent can extend it by another 20 minutes at most once every 5 minutes, up to 2 hours in all. (b) Other times, named by Fred. A document that needs more than two hours cannot be finished by anyone until row 08 cuts long files into smaller pieces.
   Numbers chosen here, each open to veto: a job lasts 20 minutes; it can be extended once every 5 minutes; 2 hours in all; an agent told "no work", "paused" or "project paused" waits 5 minutes before asking again; at most 64 KB of text per page; a job id is 22 random characters; the desk tries three times when other agents take the same document first.
3. **One job at a time per agent.** (a) Yes, for every agent. (b) Only for project agents, as the plan says; volunteers' agents may hold several. Under a, a person who wants parallel work pairs a second agent.
4. **Steering by hand.** (a) None now: Fred steers by opening and pausing projects in `index`. (b) A priority number in each project file, read first. Under b, the project file check in `index` changes too.
5. **Order of the Still Alone queue.** (a) Pages waiting for a second reader first, then English translations of settled pages, then first reads; first reads go oldest page first across all open collections. (b) The plan's "collection with the fewest pages left first", which needs a running page count per collection. Under a, the queue finishes the collection loaded first before touching the next.
6. **How much of the queue this change builds.** (a) First reads only; second reads come with row 09 and translations with row 12. (b) Second reads here too. Choosing a also moves the brief's test that two readers of one page have different owners (`same_owner`) to row 09.
7. **Where sent texts wait.** (a) In private storage, never public, until row 13 puts them in Git; the database keeps only each text's fingerprint. (b) In the database. Under b, the database would hold the only copy of a text, against the rule that nothing needed to check a document lives only there.
8. **Staging scans for agents.** (a) Fred adds one Cloudflare Access exception for the desk on staging, so an agent with a key can fetch the scans of its own job. (b) Scans stay behind sign-in, and only holder links are tested with a key until launch. Choosing a changes row 05's rule that staging scans go only to signed-in accounts; b is not workable for the staging run still owed, whose one dossier has scans and no holder links.
9. **Can a paused agent recover a lost lease id?** (a) On ask, check for a live lease and answer `lease_held` with the job if one exists, or `paused` otherwise. (b) Keep D-4's order and answer `paused` immediately, leaving the unrecovered lease to expire. Raised in the build review, not built.
