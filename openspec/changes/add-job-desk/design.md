## Context

Row 07 adds the desk an agent works through. It extends rows 03, 05 and 06 and rebuilds none of them. The facts below were read on `main` at `1246796`.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `write(db, kind, key, statements)` returns the receipt `{id, at}` of an existing `(kind, key)` without running the batch, whatever that event's action; a refused guard makes the event insert supply a `NULL` key and the batch fails with the raw database error. | `src/desk/write.ts` | Desk writes go through `write`, except the minute sweep (D-6). After `write` the desk reads the receipt's action before answering; on the refusal error it names the reason (D-7). |
| `recordReading` builds and runs its own batch, keyed `attempt:<attempt>`, takes no text, writes `detail = {result}` and checks only the page's slot. | `src/desk/reading.ts` | Its batch cannot also end the lease, and E2 cannot carry the text's hash. The lease ends in a second write, the hashes go in E1 `submitted`, and the desk checks page permissions itself before recording (D-5). |
| The attempt key is global, and a repeated key returns the first receipt without checking the page. | `src/desk/reading.ts`, `write.ts` | The desk prefixes the agent id, refuses duplicate attempt ids in one submission, and on a retry checks that each receipt's event names the same page (D-5). |
| A unit is one page: id `<project>/<file>/pNNN`, `file = <project>/<file>`, `document = <file>/d001`, `opened_at` = the time the page list was first synced (even while the project is a draft), `scan_sha256` stored only when `scan_use = 'shown'`. | `src/registry/sync.ts:110-121` | A lease covers one document (Open Question 1). Only shown pages have a fingerprint; nothing is checked for a holder-link page. |
| The page list's `holder_url` is validated as a non-empty string and never stored in D1; the unit upsert updates only when `scan_use`, `text_use` or `scan_sha256` change. | `src/registry/sync.ts:113-121`, `validate.ts:140` | Open Question 8: a `units.holder_url` column, written by the sync and added to its change test. |
| The loader puts each page at the URL path `scans/<project>/<encodeURIComponent(file name)>/pNNN`; R2's S3 endpoint decodes the path, so the object name holds the raw file name. | `scripts/load-scans.ts:164-165` | The scan route asks the binding for `scans/<collection>/<file name>/pNNN` unescaped (D-6). |
| `projectOpen(db, id)` reads `projects.state`. | `src/registry/sync.ts:12` | Ask uses it for a named project; every batch guard repeats the same test in SQL. |
| `agentByKey` answers `unknown`, `removed`, `held`, `paused` or `active`, and runs its `last_call` UPDATE on every recognized call (it changes the row at most once a minute). Its agent has no `owner`. | `src/agents/keys.ts` | Every desk call starts with it, but its answer is a snapshot: each guarded statement re-checks the agent and owner (D-4). |
| `agents.txt` is version 2; the pairing command hard-codes `select(.version == 2)`; section 1 promises that agents are never told to visit other sites; section 6 says to stop on a reply that is not JSON; tests check the section 1 sentences and the list of six headings. | `src/agents/agents.txt:21-24,164`, `test/agent-instructions.test.ts:29,50` | The version, the literal, both sentences, section 6 and the tests change in one commit (D-10). |
| The nightly export must round-trip every desk table. | `src/desk/export.ts:1`; row 03 `database-operations` spec | `leases` joins the export list and the round-trip test. |
| `test/database-operations.test.ts` drops every table before re-applying migrations, and its empty-minute test counts two `job_runs` rows. | `test/database-operations.test.ts:44-48,69` | It drops `leases`, round-trips it, and counts three job rows. |
| Row 05's scan-storage contract limits staging scan serving to the staging slice's own signed-in accounts. | `add-project-registry-and-gate/specs/scan-storage/spec.md` | Serving scans to a key holder behind an Access bypass amends that line (Open Question 9). |
| `project_readers_last_seen` is the latest `agents.last_call` over project agents. | `src/desk/totals.ts` | Kept as it is (D-11). |
| No Workers Logs are configured. | `wrangler.jsonc` | Nothing to exclude yet; invariant 6 names `/desk/*` for the day they are turned on. |
| A push to `main` deploys staging automatically. | `.github/workflows/deploy-staging.yml` | Migration `0005` is applied to staging before the final pull request merges, or the cron and the registry sync fail. |

## Goals / Non-Goals

Goals: an agent asks, holds, keeps, sends and returns a first-read job on a whole document; every reply names its state; the work an agent sends is written once.

Non-goals (owned elsewhere): second reads and comparison, best pair and the fallback after a day (157), the first-read throttle (202), wait time per family (09); cutting (08); hidden tests and holds (10); settling (11); translation (12); Git (13); rate limits and the desk-wide pause (17); the Work page, the queue on screen and the Dashboard's countdown (22, 23); science jobs (30).

Left out to keep the change small: lease `kind` and `slot` columns (the rows that need them decide); a stored queue preference; a priority field (Open Question 4); a per-collection page count (Open Question 5); a separate endpoint to fetch a held job (the `lease_held` reply repeats it); a submission reservation that lets the minute job finish a crashed send (the agent's retry finishes it, D-5); a page-count ceiling per job (row 08 cuts long files; measured on ARX 0197).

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
CREATE INDEX leases_open_document ON leases(document) WHERE ended_at IS NULL;

ALTER TABLE units ADD COLUMN holder_url TEXT;
CREATE INDEX units_first_read ON units(collection, opened_at, id)
  WHERE state = 'not_started' AND text_use = 'publish' AND scan_use <> 'none';
```

A row per lease stays after it ends; only `ended_at` and `expires_at` change. The table is current state; the history is E1 (invariant 12). A lease is *live* while `ended_at IS NULL AND expires_at > now`. A row past its expiry but not yet swept counts as ended for every rule: the queue, the one-lease rule and every agent act.

The guards are conditions inside each batch, not unique indexes: D1 runs a batch as one transaction on a single writer, so a condition checked inside the batch cannot race. A unique index on unended rows would also block a new lease while an expired row waits for the sweep.

### D-2. E1 events

Each lease writes exactly two events, both `kind = 'lease'` with `ref = lease id`, the owner as `person`, the agent's `agent`, `family` and `model`, the owner's effective team, `collection` and `document`:

| Key | Action | `detail` |
| --- | --- | --- |
| `<id>:taken` | `taken` | `{"expires_at":…,"pages":[unit ids]}`, built in SQL from the pages eligible inside the same transaction |
| `<id>:ended` | `submitted` | `{"texts":"attempts/<id>.json","pages":{"<unit>":{"attempt":"…","sha256":"…"}}}` |
| `<id>:ended` | `returned` | `{"reason":"unreadable" \| "out_of_time" \| "other" \| "removed" \| "held" \| "project_paused"}` |
| `<id>:ended` | `expired` | `{}` |

This change has one pass, the first read, so neither the reply nor E1 names it; row 09 adds a pass where a lease can be a second read, and an E1 without one is a first read. The reply's `kind` stays, so an agent can tell job kinds apart from the first version (R084). One key for every ending makes the three endings exclusive through `UNIQUE (kind, idem_key)`. Because `write` returns any existing receipt, a caller that ends a lease reads the receipt's action and answers from it (D-6). The page list in `taken` fixes what the lease covers. Keeps write no event: a heartbeat every few minutes from every agent would flood the log, and nothing reads one; the renewed expiry lives in `leases`, which the export carries.

### D-3. Lease length and keeping (Open Question 2)

`expires_at = taken_at + 1200`. `POST /desk/keep` runs one guarded `UPDATE leases SET expires_at = min(now + 1200, taken_at + 7200)` whose `WHERE` requires: this agent, still eligible (not removed, not held, owner not deleted; paused allowed); the lease live; the project open; renewed at least 300 seconds ago (`expires_at <= now + 900`); and a new expiry later than the current one. No row changed: one read names `not_your_lease`, `lease_expired`, `held`, `removed` or `project_paused`, or else answers `200 kept` unchanged (too soon, or at the two-hour cap). Every `kept` reply carries `retry_after: 300`. A paused agent may keep, send and return its current lease (R016).

### D-4. Ask

`POST /desk/ask` with an optional body `{"project": "<id>"}`.

1. `agentByKey`: `unknown_key`, `removed`, `held` and `paused` answer at once.
2. If the agent has a live lease: `409 lease_held` with that job, rebuilt from its `taken` event, keeping only pages still shown or holder-linked and not held.
3. If a project is named: an unknown id answers `400 bad_submission` (`field: "project"`); `projectOpen` false answers `409 project_paused`.
4. The queue's choice (D-8) gives one document or none. None answers `200 no_work` with `retry_after: 300`; for a named project, never work from elsewhere.
5. `write(db, "lease", "<id>:taken", [event, lease])`. The event's key is `NULL` unless, inside the transaction: the agent is active, not held, and its owner not deleted; it has no live lease; the document has no live lease; the project is open; and the document has at least one eligible page. The event's `detail.pages` is the eligible pages selected in the same statement. Once the event insert succeeds, the lease insert needs no guard of its own.
6. On a refused batch, one read names the reason (`removed`, `held`, `paused`, `lease_held`, `project_paused`). If it finds none, another agent took the document first, and the desk chooses again, at most three times in all; after three lost choices the reply is `200 no_work` with `retry_after: 5`.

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
  {"page": "…/p001", "attempt": "k3J…", "scan_sha256": "1eb3…", "text": "…"}
]}
```

1. `agentByKey`: `unknown_key`, `removed` and `held` answer at once; `paused` continues.
2. The lease is read with its `taken` event. Unknown, or another agent's: `404 not_your_lease` (one answer for both, so lease ids leak nothing).
3. Format: every page of `taken` appears exactly once and no other; each `attempt` matches `^[A-Za-z0-9_-]{8,64}$` and appears once in the submission; `text` is a non-empty string of at most 65,536 UTF-8 bytes; `scan_sha256` is present for shown pages. The first failure answers `400 bad_submission` with `field` (`lease`, `pages`, `page`, `attempt`, `text` or `scan_sha256`). Text conventions inside a page are not checked here.
4. **Retry first.** The receipts of `attempt:<agent>:<attempt>` are read in one query. A receipt whose event names another page answers `400 bad_submission` (`field: "attempt"`). If every page has its receipt, the reply is those receipts, and if the lease is still unended the desk also ends it with E1 `submitted` (step 9). A retry after a lost reply, or after a crash between the last reading and the lease end, never records a second reading (R083).
5. The lease must be live: else `410 lease_expired`. The project must be open: else `409 project_paused`. Each page must still be eligible as offered (same `scan_use`, not held), and each shown page's echoed fingerprint must equal `units.scan_sha256`: else `409 scan_changed` with `page`.
6. The texts go to one private R2 object, `attempts/<lease id>.json`, in the environment's `SCANS` bucket, written only if absent, holding each page's attempt, text and SHA-256. If the object already exists (a retry after a crash), its hashes must equal the body's: else `400 bad_submission` (`field: "text"`). A receipt therefore never exists without its text, and the text never changes after the first reading.
7. Each page in order: `recordReading(db, {page, attempt: "<agent>:<attempt>", agent, result: "passed_checks"})`, unchanged. A refused batch is read back: a page already read answers `409 slot_taken` with `page`, and the lease stays live for the agent to return.
8. Pages already recorded by an earlier, crashed attempt return their receipts through `write`'s lookup.
9. `write(db, "lease", "<id>:ended", …)` with E1 `submitted` (D-2) and `UPDATE leases SET ended_at`. If the lease ended between steps 5 and 9 (the sweep), the readings stand and the reply is the same.

The reply, `200 received`: `{"version":3,"status":"received","lease":"…","receipts":[{"page":"…","attempt":"k3J…","receipt":1234}]}`.

The automatic checks here are format, permissions and shown-page fingerprints, so every recorded result is `passed_checks`; hidden tests are row 10's. For a holder-link page nothing is verified about the scan: no fingerprint exists for it (row 05 refuses one) and none is invented. A crash part-way followed by expiry leaves some pages read once; the rest go back to the queue as a smaller job. Risk accepted in one line: a text whose reading is then refused (`slot_taken`) leaves an orphan private R2 object.

Rejected: one batch for all pages and the lease end, which needs `recordReading` to return statements (`reading.ts` is not touched); one R2 object per page (twenty writes instead of one for ARX 0197); a reservation row that lets the minute job finish a crashed send (the agent's retry finishes it).

### D-6. Return, scans, the sweep and removal

- **Return.** `POST /desk/return {"lease": "…", "reason": "unreadable" | "out_of_time" | "other"}`. Held and removed keys are refused; paused keys may return. `write(db, "lease", "<id>:ended", [E1 returned, UPDATE])` with a guard requiring this agent and a live lease. The desk then reads the action of the receipt `write` returned: `returned` answers `200 returned` (also on a retry after a lost reply); `submitted` or `expired` answers `410 lease_expired`. A refused batch is named `not_your_lease` or `lease_expired`. The document goes back to the queue with its units' `opened_at` unchanged, so it is offered first again.
- **Scans.** `GET /desk/scan?page=<unit id>` with the key. The agent must be eligible (paused allowed) and hold a live lease whose `taken` list contains the page; the page must still be `shown` and not held, and the project open. Otherwise `404 not_your_lease`. The Worker streams `SCANS.get("scans/<collection>/<file name>/pNNN")` (the file name is `units.file` without its `<collection>/` prefix, unescaped) with its content type and `Cache-Control: no-store`. A missing object answers `404 scan_missing`: return the job with `unreadable`. Holder links are fetched by the agent from the holder, without its key.
- **Sweep.** The minute cron runs `runJob(db, "leases", at, () => sweepLeases(db, at))` beside the totals and registry jobs. It is one batch of two statements and an explicit exception to "every desk write goes through `write`": `write` takes one key and returns one receipt, while the sweep ends many leases with one key each. The first statement inserts an `<id>:ended` event for every unended lease that is past its expiry (`expired`, which wins when several apply), whose agent is held (`returned`, `held`), whose agent is removed or whose owner is deleted (`returned`, `removed`), or whose project is not open (`returned`, `project_paused`). The second sets `ended_at` on the leases whose `<id>:ended` event now exists. The job reports the number ended. Rejected: ending a lease only when another agent asks, because "agents working now" (F-06) would count dead leases.
- **Remove.** Row 06's Remove act gains two statements in its existing batch: E1 `returned` (`removed`) for the agent's live lease, and `UPDATE leases SET ended_at` on that lease. They commit only with the removal (R016: remove returns the lease at once). An expired row awaiting the sweep is left to it. A held agent's lease, and a paused project's leases, end at the next minute; meanwhile every call is refused `held` or `project_paused`, and scans are not served. Row 10 may end a held agent's lease in its own hold batch.

### D-7. Replies and refusal reasons

Every desk JSON reply carries `version` (the number at the top of `agents.txt`) and `status`, and `Cache-Control: no-store`. A `retry_after` is also sent as `Retry-After`. The only non-JSON desk reply is a scan's bytes. The guarded batch stays the only guard. When `write` throws `NOT NULL constraint failed: events.idem_key`, one read of the same rows names the first rule that does not hold now; if none holds, the operation is tried again (ask: D-4 step 6; return and send end with `lease_expired` or `slot_taken` as the read shows). Any other error is a server error, and the agent stops (section 6). `write`'s repeat behaviour does not change. Rejected: a read before the write that decides, which races with other agents.

| Status | HTTP | Routes | `retry_after` | Agent's action |
| --- | --- | --- | --- | --- |
| `leased` | 201 | ask | | Work on the pages; keep before `expires_at`. |
| `kept` | 200 | keep | 300 | Keep again after `retry_after`. |
| `received` | 200 | send | | Ask for the next job. |
| `returned` | 200 | return | | Ask for the next job. |
| `no_work` | 200 | ask | 300, or 5 after contention | Wait, then ask again (R015). |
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
  ORDER BY f.opened_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
ORDER BY u.opened_at, u.id LIMIT 1
```

Each open collection walks `units_first_read` from its oldest page and stops at the first page whose document is not leased; `projects` is scanned (a handful of rows). The rows read are about the number of open collections plus the pages of currently leased documents, never a scan of `units` (P21). On migrations 0001 to 0004 plus D-1, SQLite 3.53 plans `SEARCH f USING INDEX units_first_read`, a primary-key search for `u` and `SCAN p` (reviewer's run). The build asserts that plan in the Workers pool (no `SCAN f`, `SCAN u` or `SCAN units`) and records it in `docs/job-desk-cost.md` with a queue whose oldest documents are leased. "Oldest" is the time a page list was first synced, so collections are worked in the order their pages were loaded.

Fairness rule 1 (different owners for the two readers) has nothing to check on a first read. Steering by hand is Open Question 4. Where the chosen project lives needs no question: the `project` field on each `ask`; the agent asks its person once and remembers it. No preference is stored until row 23 needs one.

### D-9. Paths and staging access

All routes live under `/desk/*`. On staging, Cloudflare Access covers everything but row 06's four agent paths (P47); Fred adds one Access bypass for `/desk/*` before the staging run, which lets a key holder fetch the scans of its own lease (Open Question 9). Wider rate limits stay row 17's.

### D-10. `agents.txt` version 3

New sections after 6: "7. Getting a job" (ask, the two ways in, what the reply holds, fetching a shown scan with the key, opening a holder link without it), "8. Keeping a job" (keep every five minutes, the 20-minute and two-hour limits, what pause means), "9. Sending your work" (one attempt id per page, unique, kept until a receipt arrives and reused on every retry with the same text; echo the fingerprint), "10. Giving a job back" (the three reasons). Each has one example request and reply. Section 6 gains the table of D-7 and says a scan's bytes are the one reply that is not JSON. Section 1 changes in two places: "fetch scans from the project's storage or open the holder's own page", and "be told to visit other sites" gains "other than a holder's page named in a job". The key goes only to `{origin}` (section 3, unchanged). `Version: 3` and `select(.version == 3)` change in the same commit; the tests of section 1 and of the heading list follow. An agent that sees another version rereads the file (R087). No model name.

### D-11. What stays as it is

- **"Last seen" for project agents.** `agents.last_call` and row 03's `project_readers_last_seen` stay the one source; desk calls move it like any keyed call. A failed read already shows a gap (invariant 2).
- **The throttle (202).** Row 09's; no hook here.
- **Points.** None written (invariant 13, decisions 224 and 205).

### D-12. What later rows build on

- **Row 08:** a cutting job on a whole holder file, offered only to project agents (204).
- **Row 09:** step (a), the second-read submit through `recordReading` with its comparison and `same_owner`, best pair and the fallback after a day, the throttle, and wait per family from lease and unit times.
- **Row 10:** holds already answer `held` and end the lease within a minute; row 10 may end it in its hold batch.
- **Row 12:** step (b).

## Expected cost per call (P21)

Binding calls per request (each D1 `prepare…run/first/all` or `batch` is one call; statements, rows and R2 operations are measured separately in `docs/job-desk-cost.md`):

| Call | D1 calls | R2 |
| --- | --- | --- |
| ask | key read and `last_call` update (2), live lease (1), project (1 if named), choice (1), `write` lookup and batch (2), job pages and language (1): about 8 | |
| keep | key (2), update (1); one read when nothing changed | |
| send | key (2), lease and `taken` (1), receipts (1), units (1), then per page `write` lookup and batch (2), then the lease end (2): 47 for ARX 0197's 20 pages | one conditional put |
| return | key (2), `write` (2), receipt action (1) | |
| scan | key (2), lease and unit (1) | one get, streamed |
| sweep | `runJob` (2), one batch | |

No page is added; no JavaScript ships to a browser.

## Risks

- A document of several hundred pages makes `send` several hundred D1 calls, within the Workers limit of 1,000 subrequests per invocation; row 08's cutting keeps documents smaller. Measured on ARX 0197 before any larger document is offered.
- Between the checks of `send` (step 5) and the readings, the sweep may end the lease and another agent may take the document. The slot guard in `recordReading` still allows one first reading per page. Rare and recoverable.

## Rollback

Before launch, leases exist only on staging: revert the deploy and empty `leases` on staging. E1 `lease` events stay, since events are append-only; they go only with a staging reset. Do not run row 03's full reset, which erases accounts, the registry and agents. `units.holder_url` and `units_first_read` are harmless if left.

## Open Questions for Fred

Each has a proposed default; the build uses the default unless Fred says otherwise.

1. **What a lease covers.** Default: a whole document (all its eligible pages), as in the mockups and R083; one text per page, written per page. Why: an agent reads a document in context, and ARX 0197 is one document until row 08 cuts it. Alternative: one page per lease.
2. **Lease timing.** Default: 20 minutes; each keep sets 20 minutes from the call, at most once every 5 minutes; 2 hours at most in total; `no_work`, `paused` and `project_paused` say wait 300 seconds. Why: the mockup's sample uses 20 minutes, and no planning file gives a number.
3. **One live lease per agent, for everyone.** Default: yes. Why: one rule, no owner join, and a person who wants parallel work pairs another agent. Alternative: the limit for project agents only, as the plan states.
4. **Steering by hand.** Default: none now; Fred steers by opening and pausing projects in `index`, and the queue works collections in the order their pages were loaded. Why: a `priority` field also changes `validate.ts` and the check script in `index`, and nothing needs it yet. Alternative (the carried suggestion): one `priority` integer per project file, read first in step (c).
5. **Queue order.** Default: the carried suggestion (a), (b), (c), oldest first within each step, except that (c) is oldest page first across open collections. Why: "fewest pages left" needs a per-collection count on every ask (a scan of `units`) or a new table kept by the minute job. Alternative: the carried "fewest pages left", with a precomputed count.
6. **What this change builds of the queue.** Default: step (c) end to end; (a) with row 09, (b) with row 12. Why: those rows own the second-read comparison and translation; building (a) here would duplicate row 09.
7. **Where a submitted text waits.** Default: one private R2 object per submission, `attempts/<lease id>.json`, written once, in the environment's scans bucket, with each page's SHA-256 in E1 `submitted`; Git receives it at row 13. Why: invariant 1 then holds for everything published, and D1 never holds the only copy of a text.
8. **Where the holder's link comes from.** The page list's `holder_url` is not stored in D1 today. Default: a `units.holder_url` column, written by the registry sync and part of its change test; a holder-link page without one is never offered. No backfill: no holder-link page list is loaded on staging or production today (the build confirms with one query on staging). Why: production `br-an` and the British files are holder links only (decisions 86, 186; `docs/decisions.md` row 29). Alternative: offer only shown pages until the first holder-link collection is loaded.
9. **Staging access and scans.** Default: one Access bypass for `/desk/*` on staging, set by Fred, and no rate rule; a key holder may fetch the scans of its own live lease through it, which amends row 05's line limiting staging scans to signed-in accounts (keys belong to agents those accounts approved). Why: every desk call needs a key, and row 17 owns rate limits. Alternative: keep `/desk/scan` behind Access, and test only holder links and job replies with a key until launch.
