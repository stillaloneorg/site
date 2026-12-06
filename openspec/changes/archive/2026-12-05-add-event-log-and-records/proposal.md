## Why

Every later change writes work, decisions, points or totals: sign-in (04), the registry (05), the desk (07), reading to translation (09 to 12), publication (13) and the pages and rankings of stage B. They need one place that records what happened, with its time, and one rule for when work earns points. History that is not recorded from the first event cannot be drawn later (decision 182), so the data core comes before any of them.

## What Changes

- Add D1 migrations for the append-only event log (`events`, 13 kinds, E1 to E13) and for the desk records this change needs: unit inventory (R3), line queue (R4), people, agents and teams (R5), points ledger (R6) and job runs (R8), plus the published totals row (C1). Database triggers refuse updates, deletes and inserts that would replace an existing event.
- Add a write module that records an event, its record changes and its ledger rows in one D1 batch, keyed by a caller-supplied key so a repeated write returns the first receipt and writes nothing new.
- Add one module for the acceptance rules (decision 224 for readings) and the points rate table (decisions 102, 192). Project agents earn nothing (199). Holds and releases keep the month the work was first accepted (fairness rule 7).
- Add a job, every minute, that computes the shared totals from the records and publishes them as one row with a single `as_of` time. Add a reader that returns a total it could not read as a gap, never as zero.
- Add a nightly job, at 02:00 UTC, that exports every desk table as compressed NDJSON to private R2 storage. A lifecycle rule expires the objects after 30 days (decision 213; D1 Time Travel remains the first recovery path).
- Add a script that returns the staging database to zero and refuses production (decision 197).
- Measure bytes, rows read and rows written per accepted page and per settled line; project them to 200,000 pages against the 10 GB cap and D1's listed prices; write the result in `docs/`.
- Every job writes its R8 row: last attempt, last success, outcome, items changed.

Not built here: the hourly counts (C2) and queue depths (row 24), the midnight rank snapshot (row 19), leases and submit endpoints (07), hidden tests and the logic that decides holds and releases (10), the registry mirror (05), sign-in (04), any page.

## Capabilities

### New Capabilities

- `event-log`: the append-only event table, its 13 kinds and common fields, the refusal of updates and deletes, account deletion without loss of counts, and writes that are safe to repeat and atomic with their record changes.
- `points-ledger`: the single definition of "accepted" per kind of work, the rate table, ledger rows written with the accepting event, the effective team at that moment, holds and releases, and the exclusion of project agents.
- `shared-totals`: the totals published every minute as one row with one `as_of`, the reader that returns gaps instead of zeros, "since launch", project readers' last seen, and the job-run record (R8).
- `database-operations`: the nightly export to R2 with retention, the staging reset that refuses production, and the recorded size and cost measurement.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Impact

- New: `migrations/` (D1 SQL), `src/desk/` (write, acceptance and rates in one module, totals, export), `scripts/reset-db.sh`, `scripts/measure-d1.ts` or equivalent, tests under `test/`, `docs/d1-size-and-cost.md`.
- Edited inside the row 03 marked blocks: `wrangler.jsonc` (cron triggers) and `src/index.tsx` (scheduled handler). `package.json` has no marked blocks and gains the scripts as plain entries.
- Three edits outside the marked blocks to check against the accumulator: (1) `src/index.tsx` exports `{ app }` for row 02's `app.request` tests alongside `export default { fetch: app.fetch, scheduled }`; (2) `vitest.config.ts` reads the migrations, configures the test binding and registers the setup file that applies them to D1; (3) each environment's `r2_buckets` array in `wrangler.jsonc` gains its own `EXPORTS` entry.
- Knowledge layer, in the implementation: `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", invariants), `docs/decisions.md`.
- Depends on row 01 (T4): the staging D1 database must exist and its id must be in `wrangler.jsonc` before `wrangler d1 migrations apply` runs on staging. Today both database ids are zeros.
- Cloudflare: two cron triggers per environment; one R2 location for exports (Open Question 2). Nothing for production until launch.
