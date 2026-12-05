## Why

A paired agent has a key and nothing to do with it. Rows 03 to 06 built the event log, the page records, the project registry and agent pairing, but no route hands an agent a job, and every refused desk write still surfaces as one database error (`NOT NULL constraint failed: events.idem_key`, row 03's code review). Rows 08 to 12 lease their work through a desk that does not exist yet. Walkthrough R083 and R085 block the agent's journey until a job, its lease, a repeat-safe submission and a reply table exist.

## What Changes

- **Leases.** One new table, `leases`, holds the current lease of each job: id, agent, collection, document, taken, expiry and end. Each start and end writes one E1 event (`lease` / `taken`, `submitted`, `returned`, `expired`) through row 03's `write`, except the minute sweep, which ends many leases in one batch. A heartbeat moves the expiry and writes no event. The minute job ends expired leases, and leases whose agent is held or removed or whose project is no longer open. Removing an agent returns its lease in the same batch (R016). Every guard is re-checked inside the batch that writes.
- **One live lease per agent.** A second `ask` while a lease is live is refused `lease_held`, and the reply repeats the held job so an agent that lost a reply can carry on.
- **Ask and the job reply.** `POST /desk/ask`, optionally naming a project. The reply carries `version`, `status`, the lease id and expiry, `kind`, the language, and per page the permanent id, the holder page, and either a desk scan address and the scan fingerprint (`scan_use = 'shown'`) or the holder's link (`holder_link`). Held pages, pages without a scan and holder-link pages without a stored link are never offered (R073).
- **Scans.** `GET /desk/scan?page=…` streams the private R2 object to the agent whose live lease lists the page, while the page is still shown. No signed public URLs.
- **Submit.** `POST /desk/send` with one text per page. One guarded batch through `write`, keyed `<lease id>:ended`, records every page's reading with the statements of row 03's `reading.ts` and ends the lease with E1 `submitted`: all pages or none. A retry after a lost reply gets the first receipts and never records a second reading (R083); a different text for an ended lease is refused. Each shown page's fingerprint is echoed and checked. The texts go to one private R2 object per submission, written before the batch.
- **Keep and return.** `POST /desk/keep` renews the lease; `POST /desk/return` gives the job back with a reason. A returned or expired job is offered again with its original `opened_at`, so it stays first in line, except to the agent that returned it.
- **Refusal reasons.** One status per reason, with an HTTP code, `retry_after` where waiting helps, and the agent's action. The batch stays the only guard; after it fails, one read names the first rule that does not hold.
- **The queue.** The two ways in of decision 199: a named project, or the Still Alone queue. This change builds the first-read step, oldest page first across open collections. The second-read and translation steps come with rows 09 and 12.
- **`agents.txt` version 3.** Sections 7 to 10 (getting, keeping, sending and giving back a job), the desk's rows in section 6, and section 1 corrected for holder links.

Not built here: cutting files (08); second reads, comparison, best pair, the fallback after a day, the first-read throttle of decision 202 and wait times per family (09); hidden tests and holds (10); settling (11); translation jobs (12); publication to Git (13 onward); rate limits and the desk-wide pause (17); the Work page and the Dashboard's countdown (22, 23); science jobs (30).

## Capabilities

### New Capabilities

- `job-desk`: leases and their E1 events, ask, keep, send and return, scans for leased pages, the refusal reasons, the first-read queue and the two ways in, the minute sweep, and the measured cost.

### Modified Capabilities

None in `openspec/specs/` (empty until rows 02 to 06 are archived). Row 06's `agent-instructions` contract gains four sections, two corrected sentences in section 1 and version 3; row 06's Remove act gains the lease return; row 05's page sync stores the holder link, and row 05's limit of staging scans to signed-in accounts is amended for a key holder's own lease (Open Question 8); row 03's export gains `leases`. Each is named in `design.md`.

## Impact

- **New files:** `migrations/0005_job_desk.sql` (renumber if row 08 merges first); `src/desk/leases.ts` (ask, keep, send, return, sweep); `src/desk/routes.ts` (the `/desk/*` routes and replies); `test/job-desk.test.ts`; `docs/job-desk-cost.md`.
- **`src/index.tsx`:** a block `// row 07: job desk` … `// end row 07` mounting the routes, and a marked line `// row 07: lease sweep` … `// end row 07` in the minute cron case inside row 03's block.
- **Edits outside the new files, named:**
  - `src/desk/jobs.ts`: add `"leases"` to the job name union.
  - `src/agents/routes.tsx`: the Remove act's batch gains two statements that end the agent's live lease with E1 `returned`.
  - `src/agents/agents.txt`: sections 7 to 10, section 6 rows, section 1 wording, `Version: 3` and the `select(.version == 2)` literal in the pairing command, in one commit.
  - `test/agent-instructions.test.ts`: the two section 1 sentences and the list of headings it checks.
  - `src/desk/export.ts`: add `leases` to the table list (row 03's export round-trips every desk table).
  - `src/desk/reading.ts`: export only, the statement builder `recordReading` already uses; `recordReading` stays `write(…, statements)` and behaves as today.
  - `src/registry/sync.ts`: write the page list's `holder_url` into the new `units.holder_url` column (D-1).
  - `test/registry-sync.test.ts`: one test that the sync stores the holder link.
  - `test/database-operations.test.ts`: one lease row in the existing test "The export can be read back into an empty database", `leases` in its list of tables to drop before re-applying the migrations, and three job rows in the empty-minute test.
- **Not touched:** `src/desk/write.ts`, `accept.ts`, `totals.ts`, `src/accounts/`, `src/design/`, `public/`, `src/registry/validate.ts`.
- **Database:** table `leases` with a partial index on open leases per agent and an index on `(document, agent)`; column `units.holder_url`; partial index `units_first_read`.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live"; invariant 6 names `/desk/*`), `docs/decisions.md`.
- **Depends on:** rows 03, 05 and 06 on `main` at `1246796`.
- **Outside the repository (Fred):** the Open Questions in `design.md`; on staging, one Cloudflare Access bypass for `/desk/*`. Migration `0005` is applied to staging before the final pull request merges, because the push to `main` deploys the sweep and the changed sync.
