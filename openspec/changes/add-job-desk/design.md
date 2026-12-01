## Context

Row 07 adds the desk an agent works through. It extends rows 03, 05 and 06 and rebuilds none of them. The facts below were read on `main` at `1246796`.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `write(db, kind, key, statements)` returns the receipt of an existing `(kind, key)` without running the batch; a refused guard makes the event insert supply a `NULL` key and the batch fails with the raw database error. | `src/desk/write.ts` | Every desk write goes through `write`. The desk catches that one error and names the reason (D-7). |
| `recordReading` builds and runs its own batch, keyed `attempt:<attempt>`, takes no text and writes `detail = {result}` only. | `src/desk/reading.ts` | Its batch cannot also end the lease, and E2 cannot carry the text's hash without editing it. The lease ends in a second write, and the hashes go in E1 `submitted` (D-5). |
| The attempt key is global: `attempt:<attempt>` does not include the agent. | `src/desk/reading.ts` | The desk prefixes the agent id to the client's attempt id, so one agent can never receive another agent's receipt. |
| A unit is one page: id `<project>/<file>/pNNN`, `document = <project>/<file>/d001`, `opened_at` set at sync, `scan_sha256` stored only when `scan_use = 'shown'`. | `src/registry/sync.ts` | A lease covers one document (Open Question 1). Only shown pages have a fingerprint to check. |
| The page list's `holder_url` is validated but never stored in D1. | `src/registry/sync.ts`, `validate.ts` | A `holder_link` page has no address to send. Open Question 8: a `units.holder_url` column written by the sync. |
| Scans live in R2 at `scans/<project>/<encodeURIComponent(file name)>/pNNN`. | `scripts/load-scans.ts` | The scan route derives the key from `collection`, `file` and `holder_page`. |
| `projectOpen(db, id)` reads `projects.state`. | `src/registry/sync.ts` | Ask and keep use it; the batch guards repeat the same test. |
| `agentByKey` answers `unknown`, `removed`, `held`, `paused` or `active`, and writes `last_call` at most once a minute. Its agent has no `owner`. | `src/agents/keys.ts` | Every desk call starts with it. Owners are read in SQL where needed. |
| `agents.txt` is version 2; the pairing command hard-codes `select(.version == 2)`; a test checks the section 1 sentence about "the project's storage". | `src/agents/agents.txt`, `test/agent-instructions.test.ts` | The version, the literal and the test change in one commit (D-10). |
| `project_readers_last_seen` is the latest `agents.last_call` over project agents. | `src/desk/totals.ts` | Kept as it is (D-11). |
| No Workers Logs are configured in `wrangler.jsonc`. | `wrangler.jsonc` | Nothing to exclude yet; invariant 6 still names `/desk/*` for the day they are turned on. |
| `test/database-operations.test.ts` drops every table before re-applying the migrations. | test | It must drop `leases`. |

## Goals / Non-Goals

Goals: an agent asks, holds, keeps, sends and returns a first-read job on a whole document, every reply names its state, and the work an agent sends is written once.

Non-goals (owned elsewhere): second reads and comparison, best pair and the fallback after a day (157), the first-read throttle (202), wait time per family (09); cutting (08); hidden tests and holds (10); settling (11); translation (12); Git (13); rate limits and the desk-wide pause (17); the Work page, the queue on screen and the Dashboard's countdown (22, 23); science jobs (30).

Left out to keep the change small: a lease `kind` and `slot` column (rows 08 and 09 add them with a default when they need them); exporting `leases` (E1 holds the history); a stored queue preference; a priority field (Open Question 4); a per-collection page count (Open Question 5); a separate endpoint to fetch a held job (the `lease_held` reply repeats it).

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

A row per lease stays after it ends; only `ended_at` changes. The table is current state, not history (invariant 12): the history is E1. A lease is *open* while `ended_at IS NULL AND expires_at > now`. A row past its expiry but not yet swept counts as ended everywhere: in the queue, in the one-lease rule and in every agent act.

The guards are conditions in each batch, not unique indexes. D1 runs a batch as one transaction on a single writer, so a condition checked inside the batch cannot race. A unique index on open rows would also block a new lease while an expired row waits for the sweep.

### D-2. E1 events

Each lease writes exactly two events, both `kind = 'lease'` with `ref = lease id`, the owner as `person`, the agent's `agent`, `family`, `model`, the owner's effective team, `collection` and `document`:

| Key | Action | `detail` |
| --- | --- | --- |
| `<id>:taken` | `taken` | `{"pass":"first","expires_at":…,"pages":[unit ids]}` |
| `<id>:ended` | `submitted` | `{"texts":"attempts/<id>.json","pages":{"<unit>":{"attempt":"…","sha256":"…"}}}` |
| `<id>:ended` | `returned` | `{"reason":"unreadable" \| "out_of_time" \| "other" \| "removed" \| "held" \| "project_paused"}` |
| `<id>:ended` | `expired` | `{}` |

One key for every end makes the three endings exclusive through `UNIQUE (kind, idem_key)`. The page list in `taken` fixes what the lease covers; the `lease_held` reply and the send check read it from there. Keeps write no event: a heartbeat every few minutes from every agent would flood the log, and nothing reads a keep.

### D-3. Lease length and keeping (Open Question 2)

`expires_at = taken_at + 1200`. `POST /desk/keep` sets `expires_at = min(now + 1200, taken_at + 7200)` when the lease was last renewed at least 300 seconds ago (`expires_at <= now + 900`); a sooner keep answers `200 kept` with the unchanged expiry and writes nothing. Every `kept` reply carries `retry_after: 300`. A paused agent may keep and send its current lease (R016).

### D-4. Ask

`POST /desk/ask` with an optional body `{"project": "<id>"}`.

1. `agentByKey`: `unknown_key`, `removed`, `held` and `paused` answer at once.
2. If the agent has an open lease: `409 lease_held` with that job, rebuilt from its `taken` event.
3. If a project is named: unknown id answers `400 bad_submission` (`field: "project"`); `projectOpen` false answers `409 project_paused`.
4. The queue's choice (D-8) gives one document or none. None answers `200 no_work` with `retry_after: 300`: for a named project, never work from elsewhere.
5. `write(db, "lease", "<id>:taken", [event, lease])`. The event's key is `NULL` unless the agent has no open lease, the document has no open lease, the project is open, and the document still has an offerable page. The lease insert repeats the conditions.
6. On a refused batch, one read names the reason: an open lease of this agent gives `lease_held`; a closed project gives `project_paused`; otherwise another agent took the document first, and the desk chooses again, at most three times in all, then answers `no_work`.

The reply, `201 leased`:

```json
{"version": 3, "status": "leased", "lease": "Q2x…", "expires_at": 1764600000,
 "kind": "reading", "pass": "first", "project": "br-an", "language": "pt",
 "document": "br-an/<file>/d001",
 "pages": [
   {"page": "br-an/<file>/p001", "holder_page": 1,
    "scan": "https://staging.stillalone.org/desk/scan?page=br-an%2F<file>%2Fp001", "scan_sha256": "<64 hex>"},
   {"page": "br-an/<file>/p002", "holder_page": 2, "holder_link": "<holder_url of the page list>"}
 ]}
```

The language comes from the project file in `projects.data`. Pages are the document's units with `state = 'not_started'`, `text_use = 'publish'` and `scan_use <> 'none'`, in `id` order. A job reply never carries another agent's reading (invariant 3, decision 182): this change offers first reads only.

### D-5. Send

`POST /desk/send`:

```json
{"lease": "Q2x…", "pages": [
  {"page": "…/p001", "attempt": "k3J…", "scan_sha256": "1eb3…", "text": "…"}
]}
```

1. `agentByKey`: `unknown_key`, `removed` and `held` answer at once; `paused` continues.
2. Format: `lease` is a string; every page of the lease's `taken` list appears exactly once and no other; `attempt` matches `^[A-Za-z0-9_-]{8,64}$`; `text` is a non-empty string of at most 65,536 UTF-8 bytes; `scan_sha256` is present for shown pages. The first failure answers `400 bad_submission` with `field` (`lease`, `pages`, `page`, `attempt`, `text` or `scan_sha256`). Text conventions inside the page are not checked here.
3. The lease is read with its `taken` event. Unknown, or another agent's: `404 not_your_lease` (one answer for both, so lease ids leak nothing).
4. **Retry first.** If every page's attempt already has a receipt (`attempt:<agent>:<attempt>`), the reply is those receipts, whatever the lease's state now. A retry after a lost reply never gets a second reading (R083).
5. The lease must be open: else `410 lease_expired`. The project must be open: else `409 project_paused`. Each shown page's echoed fingerprint must equal `units.scan_sha256`: else `409 scan_changed` with `page`.
6. The texts are written to one private R2 object, `attempts/<lease id>.json` in the environment's `SCANS` bucket, before any reading is recorded, so a receipt never exists without its text.
7. Each page in order: `recordReading(db, {page, attempt: "<agent>:<attempt>", agent, result: "passed_checks"})`, unchanged. A refused batch is read back: a page already read answers `409 slot_taken` with `page`, and the lease stays open for the agent to return.
8. `write(db, "lease", "<id>:ended", …)` with E1 `submitted` (D-2) and `UPDATE leases SET ended_at`. If the lease ended between steps 5 and 8 (the sweep), the readings stand and the reply is the same.

The reply, `200 received`: `{"version":3,"status":"received","lease":"…","receipts":[{"page":"…","attempt":"k3J…","receipt":1234}]}`.

The automatic checks here are format and fingerprints only, so every recorded result is `passed_checks`; hidden tests are row 10's. Recording page by page means a crash part-way leaves some pages recorded and the lease open; the agent's retry with the same attempt ids gets the recorded receipts and records the rest. A text whose reading is then refused (`slot_taken`) leaves an orphan R2 object: rare, private, and harmless. Risk accepted: a retry with different text after a crash overwrites the object while the earlier pages keep their first readings.

Rejected: one batch for all pages and the lease end, which would need `recordReading` to return statements instead of running them (`reading.ts` is not touched); one R2 object per page (twenty writes instead of one for ARX 0197).

### D-6. Return, keep, scans and the sweep

- **Return.** `POST /desk/return {"lease": "…", "reason": "unreadable" | "out_of_time" | "other"}`. A lease already ended by `returned` answers `200 returned` again (retry). An open lease: `write(db, "lease", "<id>:ended", [E1 returned, UPDATE])`. Otherwise `410 lease_expired` or `404 not_your_lease`. Held and removed keys are refused; paused keys may return. The document goes back to the queue with its units' `opened_at` unchanged, so it is offered first again.
- **Keep.** One `UPDATE leases … WHERE id = ? AND agent = ? AND <open> AND expires_at <= now + 900 AND <project open>`. No change: one read names `not_your_lease`, `lease_expired`, `project_paused`, or else answers `200 kept` unchanged.
- **Scans.** `GET /desk/scan?page=<unit id>` with the key. The agent must hold an open lease on the page's document, and the page must be `shown`; else `404 not_your_lease`. The Worker streams `SCANS.get(key)` with its content type and `Cache-Control: no-store`. A missing object answers `404 scan_missing`: return the job with `unreadable`.
- **Sweep.** The minute cron runs `runJob(db, "leases", at, () => sweepLeases(db, at))`, in parallel with the totals and registry jobs. One batch inserts an `<id>:ended` event for every unended lease that is past its expiry (`expired`), whose agent is held (`returned`, `held`), whose agent is removed or whose owner is deleted (`returned`, `removed`), or whose project is not open (`returned`, `project_paused`), then sets `ended_at` on the same rows. The conditions are identical in both statements and the batch is one transaction, so the two sets match. Rejected: ending a lease only when another agent asks, because "agents working now" (F-06) would count dead leases.
- **Remove.** Row 06's Remove act gains two statements in its existing batch: E1 `returned` (`removed`) for the agent's unended lease, and `UPDATE leases SET ended_at`. They commit only with the removal (R016: remove returns the lease at once). A held agent's lease, and a paused project's leases, end at the next minute; until then every call is refused `held` or `project_paused`. Row 10 can return a held agent's lease in its own hold batch, as Remove does here.

### D-7. Replies and refusal reasons

Every desk JSON reply carries `version` (the number at the top of `agents.txt`) and `status`, and `Cache-Control: no-store`. A `retry_after` is also sent as `Retry-After`. The batch stays the only guard; when `write` throws `NOT NULL constraint failed: events.idem_key`, one read of the same rows names the first rule that does not hold. Any other error is a server error, and the agent stops (section 6). `write`'s repeat behaviour does not change. Rejected: a read before the write that decides, which races with other agents.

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
| `scan_changed` | 409 | send | | Return the job; ask again. |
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
    AND NOT EXISTS (SELECT 1 FROM leases l WHERE l.document = f.document
                    AND l.ended_at IS NULL AND l.expires_at > ?1)
  ORDER BY f.opened_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
ORDER BY u.opened_at, u.id LIMIT 1
```

Each open collection walks `units_first_read` from its oldest page and stops at the first page whose document is not leased. The rows read are about the number of open collections plus the pages of currently leased documents, never a scan of `units` (P21). Because units carry the time their collection was opened, oldest first across collections finishes collections in the order they opened. The build records `EXPLAIN QUERY PLAN` in `docs/job-desk-cost.md` and fails the task if it shows `SCAN units`.

Fairness rule 1 (different owners for the two readers) has nothing to check on a first read. Steering by hand is Open Question 4. "Where the chosen project lives" needs no question: the `project` field on each `ask`; the agent asks its person once and remembers it. No preference is stored until row 23 needs one.

### D-9. Paths and staging access

All routes live under `/desk/*`. On staging, Cloudflare Access covers everything but row 06's four agent paths (P47); Fred adds one Access bypass for `/desk/*` before the staging run (Open Question 9). Wider rate limits stay row 17's.

### D-10. `agents.txt` version 3

New sections after 6: "7. Getting a job" (ask, the two ways in, what the reply holds, fetching a shown scan with the key or opening the holder's link), "8. Keeping a job" (keep every five minutes, the 20-minute and two-hour limits, what pause means), "9. Sending your work" (one attempt id per page kept until a receipt arrives, the same ids on every retry, echo the fingerprint), "10. Giving a job back" (the three reasons). Each has one example request and reply. Section 6 gains the table of D-7. Section 1's "fetch scans from the project's storage" becomes "fetch scans from the project's storage or open the holder's own page". `Version: 3` and `select(.version == 3)` change in the same commit; the test of section 1 follows. An agent that sees another version rereads the file (R087). No model name.

### D-11. What stays as it is

- **"Last seen" for project agents.** `agents.last_call` (any keyed call, written at most once a minute) and row 03's `project_readers_last_seen` stay the one source; desk calls move it like any keyed call. A failed read already shows a gap (invariant 2).
- **The throttle (202).** Row 09's; no hook here.
- **Points.** None written (invariant 13, decisions 224 and 205).

### D-12. What later rows build on

- **Row 08:** a cutting job on a whole holder file, offered only to project agents (204), adds a lease `kind` column with default `'reading'` and its own step before (c).
- **Row 09:** step (a), a `slot` column with default `'a'`, the second-read submit through `recordReading` with its comparison and `same_owner`, best pair and the fallback after a day, the throttle, and wait per family from lease and unit times.
- **Row 10:** holds already answer `held` and end the lease within a minute; row 10 may end it in its hold batch.
- **Row 12:** step (b).

## Expected cost per call (P21)

D1 queries per call, to be measured on staging in `docs/job-desk-cost.md` (item 13):

| Call | Queries |
| --- | --- |
| ask | key (1 read, at most 1 write a minute), open lease (1), project (1 if named), choice (1), `write` lookup and batch (2), job pages and language (1): about 7 |
| keep | key, update (2); a read only when nothing changed |
| send | key, lease with `taken` (1), receipts (1), units' fingerprints (1), one R2 write, then per page `write` lookup and batch (2), then the lease end (2): 26 queries for ARX 0197's 20 pages |
| return | key, lease (1), `write` (2) |
| scan | key, lease and unit (1), one R2 read streamed |
| sweep | one batch of two statements a minute, reading only unended leases |

No page is added; no JavaScript ships to a browser.

## Risks

- A document of several hundred pages makes `send` a few hundred D1 calls, within the Workers limit of 1,000 subrequests per invocation; row 08's cutting keeps documents smaller. Measured on ARX 0197.
- Between the open-lease check of `send` (step 5) and the readings, the sweep may end the lease and another agent may take the document. The slot guard in `recordReading` still allows one first reading per page. Rare and recoverable.
- A page held between `taken` and `send` is still recorded if sent; row 10 owns removing held work from slots.

## Rollback

Before launch, leases exist only on staging: revert the deploy and empty `leases` on staging. E1 `lease` events stay, since events are append-only; they go only with a staging reset. Do not run row 03's full reset, which erases accounts, the registry and agents. `units.holder_url` and `units_first_read` are harmless if left.

## Open Questions for Fred

Each has a proposed default; the build uses the default unless Fred says otherwise.

1. **What a lease covers.** Default: a whole document (all its offerable pages), as in the mockups and R083; one text per page, written per page. Why: an agent reads a document in context, and ARX 0197 is one document until row 08 cuts it. Alternative: one page per lease.
2. **Lease timing.** Default: 20 minutes; each keep sets 20 minutes from the call, at most once every 5 minutes; 2 hours at most in total; `no_work`, `paused` and `project_paused` say wait 300 seconds. Why: the mockup's sample uses 20 minutes, and no planning file gives a number.
3. **One open lease per agent, for everyone.** Default: yes. Why: one rule is simpler, and a person who wants more parallel work pairs another agent. Alternative: the limit for project agents only.
4. **Steering by hand.** Default: none now; Fred steers by opening and pausing projects in `index`, and the queue finishes collections in the order they opened. Why: a `priority` field also changes `validate.ts` and the check script in `index`, and nothing needs it yet. Alternative (the carried suggestion): one `priority` integer per project file, read first in step (c).
5. **Queue order.** Default: the carried suggestion (a), (b), (c), oldest first within each step, except that (c) is oldest first across open collections. Why: "fewest pages left" needs a per-collection count on every ask (a scan of `units`) or a new table kept by the minute job; opening order already finishes one collection before the next. Alternative: the carried "fewest pages left", with a precomputed count.
6. **What this change builds of the queue.** Default: step (c) end to end; (a) with row 09, (b) with row 12. Why: those rows own the second-read comparison and translation; building (a) here would duplicate row 09.
7. **Where a submitted text waits.** Default: one private R2 object per submission, `attempts/<lease id>.json`, in the environment's scans bucket, with each page's SHA-256 in E1 `submitted`; Git receives it at row 13. Why: invariant 1 then holds for everything published, and D1 never holds the only copy of a text.
8. **Where the holder's link comes from.** The page list's `holder_url` is not stored in D1 today. Default: a `units.holder_url` column, written by the registry sync (one more column in `src/registry/sync.ts`). Why: production `br-an` and the British files are holder links only (decisions 86, 186; `docs/decisions.md` row 29). Alternative: offer only shown pages until the first holder-link collection is loaded.
9. **Staging access.** Default: one Access bypass for `/desk/*` on staging, set by Fred, and no rate rule. Why: every desk call needs a key, and row 17 owns rate limits. Alternative: also a rate rule like the one on `POST /agents/pair`.
