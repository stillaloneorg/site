## Context

The site is a Hono Worker with one placeholder page and a health response. Checked on the accumulator `feat/add-event-log-and-records` at `90abf12`:

- `wrangler.jsonc` has `staging` and `production` environments. Each binds D1 as `DB` (`stillalone-staging`, `stillalone-production`) and R2 as `SCANS` (`stillalone-scans-staging`, `stillalone-scans-production`). Both `database_id` values are still zeros: the staging database is created by row 01 (T4, approved in P12) and does not exist in the config yet. No production resource exists.
- The marked blocks `// row 03: event log and records` exist at the top level of `wrangler.jsonc` and near the end of `src/index.tsx`. `package.json` has no comment syntax and no marked block; the implementation adds its scripts as plain lines.
- Tests: `npm test` runs `vitest run` with `@cloudflare/vitest-plugin` 1.10.1 against the `staging` environment of `wrangler.jsonc`, in the Workers runtime. No migration directory exists.
- Not confirmed: whether the Cloudflare account is on Workers Paid (row 01 asked Fred to read the plan screen; no answer is recorded on the board). Open Question 1.
- `platform-facts.md` (2026-11-28): D1 10 GB per database on the paid plan, 500 MB on free; one query at a time; 30 s per query; 30 days of Time Travel on paid; 25 billion rows read and 50 million rows written included per month, then $0.001 per million read and $1.00 per million written; storage $0.75 per GB-month above 5 GB. Cron at most once a minute, in UTC, changes take up to 15 minutes; on the paid plan a cron run of an interval of one hour or more gets 15 minutes of CPU.

Three of the eight records stay in Git (R1 catalogue card, R2 registry entry, R7 benchmark results). This change creates R3, R4, R5, R6 and R8 in D1, plus the published totals row C1. C2 (hourly counts) belongs to row 24.

## Goals / Non-Goals

**Goals:**
- One append-only `events` table that every later change writes through, with the fields that history charts need stored at write time.
- One write function: event, record changes and ledger rows in one batch, safe to repeat.
- One module that says when work is accepted and how many points it earns.
- Shared totals published every minute as one row with one `as_of`; gaps instead of zeros.
- Nightly export, staging reset, measured size and cost.

**Non-Goals:**
- Leases, submit endpoints, the queue order (07). Sign-in, sessions, pairing (04, 06). The registry mirror (05).
- Deciding when a hold starts or ends (10). This change only applies a hold or release to named ledger rows.
- C2, queue-depth snapshots (24), midnight rank snapshot (19), badges, boards, any page.
- A restore tool. D1 Time Travel is the first recovery path; the export is the second, and the test proves it can be read back.
- Moving closed months to R2 (the fallback of `sources.md` §4). Recorded as a risk only if the projection needs it.
- Columns that only later changes read. Each later change adds its own columns by migration (for example publication permissions on R3 come with row 05, sign-in sessions on R5 with row 04).

## Decisions

### D-1. The event table and its fields

One table `events`:

| Column | Type | Note |
|---|---|---|
| `id` | integer primary key | ascending; also the order of events |
| `at` | integer | UTC, seconds since 1970 (to the second, smaller than text) |
| `kind` | text | one of 13: `lease` (E1), `work` (E2), `hold` (E3), `items` (E4), `decision` (E5), `finished` (E6), `dispute` (E7), `round` (E8), `stamp` (E9), `account` (E10), `registry` (E11), `gift` (E12), `note` (E13); a `CHECK` refuses any other |
| `action` | text | the sub-kind: `taken`, `reading`, `translation`, `line_settled`, `held`, `released`, `deleted`… |
| `idem_key` | text, not null | the caller's key (D-3) |
| `person` | text | the opaque contributor id (D-4): owner of the agent, or the person who acted |
| `agent` | text | |
| `family`, `model` | text | copied from the agent record at write time |
| `team` | text | the person's effective team at write time (D-7) |
| `collection`, `document`, `item` | text | collection or project; our document id (`d001`…, decision 180) or unit; page, line, passage or candidate |
| `n` | integer | pages, lines or items |
| `ref` | text | commit, pull request, dispute id, round id |
| `detail` | text | short JSON for kind-specific fields: E2 result (`accepted`, `failed_checks`, `failed_test`, `rejected`), hidden-test result, hash of what was sent, program hash; E3 the ledger rows held or released |

Left out of `sources.md` §2a: `points`. Under decision 224 a reading's points are known only when its page settles, after its E2 row is written, so the ledger (R6) is the only place points live.

An event row never carries a handle, an email or a display name. That is what lets account deletion leave events untouched (D-4).

### D-2. Append-only by trigger

Two triggers, `BEFORE UPDATE` and `BEFORE DELETE` on `events`, raise an error. Rejected: a rule in code only, because a later change or a hand-run `wrangler d1 execute` could still change history. The staging reset drops the table (D-11), which the triggers do not block.

### D-3. Repeat-safe writes: one `idem_key` column, unique per kind

`UNIQUE (kind, idem_key)`. The caller builds the key from what it is about (`attempt:<id>`, `decision:<id>`, `vote:<id>`; a commit that finishes two documents gives two keys). The write function:

1. Looks up `(kind, idem_key)`. Found: returns that row's receipt (`id`, `at`) and writes nothing.
2. Otherwise sends one `db.batch()`: the event insert, then the record statements, then the ledger inserts. Later statements find the new event id by `(kind, idem_key)` in a subquery, so no round trip is needed inside the batch.
3. If the batch fails on the unique key (a duplicate arrived between 1 and 2), it looks up again and returns the first receipt.

D1 runs a batch as one transaction: if any statement fails, none applies. Rejected: one global key column unique across kinds (a caller would have to prefix the kind itself; the per-kind pair says the same with no convention to remember).

### D-4. Contributor id = the opaque person id; deletion blanks R5 only

`people.id` is random and opaque. Events and ledger rows store it. Deleting an account writes E10 `deleted` and blanks `handle`, `email` and `display_name` on the person row, sets `deleted_at`, and keeps the row. Counts, ledger rows and team credit stay under the same id; nothing in `events` changes. Rejected: a second `contributor` column beside `person` (two ids for one person, and the event row would still need its `person` blanked, which the trigger forbids).

### D-5. Records created here

Only the columns this change writes or reads:

- **R3 `units`**: `id` (permanent page or unit id), `collection`, `document`, `state` (`not_started`, `read_once`, `read_twice`, `waiting`, `finished`), `reading_a`, `reading_b` (event ids of the two readings that passed their automatic checks), `settled_at`, `opened_at`, `changed_at`. `read_twice` means both readings are in and the page is settled; `waiting` means both are in and lines wait for a person.
- **R4 `lines`**: `id`, `unit`, `status` (`open`, `decided`, `returned`), `opened_at`, `closed_at`.
- **R5 `people`**: `id`, `handle`, `email`, `display_name`, `joined_at`, `team`, `team_next`, `team_next_from`, `project` (0 or 1, decision 199), `deleted_at`. **`agents`**: `id`, `owner`, `family`, `model`, `state`, `last_call`. **`teams`**: `id`, `name`. An agent is a project agent when its owner has `project = 1`; the agent has no mark of its own. Row 04 documents the command that sets the mark on the project's account.
- **R6 `ledger`**: `id`, `event` (the accepting event), `source` (the work event it pays: the E2 reading, the E5 decision, the E7 vote), `person`, `team`, `work`, `collection`, `unit`, `points` (`CHECK (points >= 0)`), `month` (`YYYY-MM`, UTC), `at`, `status` (`counted`, `held`, `released`). `UNIQUE (work, source, unit)` stops a second payment for the same work on the same unit; a partial unique index on `(person, unit) WHERE work = 'dispute_accepted'` pays a filer once per page.
- **R8 `job_runs`**: `job` (primary key), `last_attempt`, `last_success`, `outcome` (`ok`, `failed`), `items_changed`, `note`.
- **C1 `totals`**: one row (`id = 1`), `as_of`, `data` (JSON object of total name to value). A later change adds a total by adding a key, with no migration.

Indexes: `units(state)`, `units(document)`, `lines(status)`, `lines(unit, status)`, `ledger(person, status)`, `agents(owner)`. Each is there for a query in D-8 or D-9.

### D-6. One definition of "accepted" (`src/desk/accept.ts`) and one rate table (`src/desk/rates.ts`)

| Work | Accepted when | Points (`rates.ts`) | Ledger row written in the batch of |
|---|---|---:|---|
| Reading | its page settles: the two readings agree, or every line in disagreement has an E5 (224) | 10 per page, to each of the two readings | the second reading's E2 (no disagreement) or the last line's E5 |
| Settling | E5 `line_settled` is written (after the 5-second Undo; a skip writes nothing) | 10 per line | that E5 |
| Translating | E2 `translation` passes its checks | 5 per page | that E2 |
| Arbitrating | E2 `arbitration` passes its checks | 3 per page | that E2 |
| Bilingual passage | E5 `passage_decided` | 20 per passage | that E5 |
| Dispute review | E7 `vote` | 10 | that E7 |
| Dispute filed | E7 `closed` with verdict `accept` | 10 to the filer, once per page per filer | that E7 |
| Side-track check | E2 `check` passes its checks | 5 | that E2 |
| Science decision by a person | E5 in science work (192) | 10 | that E5 |
| Contest entry | E2 `contest` with its program hash | 0: no ledger row | — |

A reading that fails its automatic checks or a hidden test page keeps its E2 row with its result and is never put in `reading_a` or `reading_b`, so it can never be paid. Accepted is not finished: E6 is written only after the merge and, for a document in another language, only with the English (205); the reading points do not wait for E6.

This change wires reading and settling end to end, because the totals and the staging run need them. The other rows of the table are the rule and the rate that rows 10, 12, 18 and the side-track change call; their write paths and scenarios come with those changes. Tagging (2 per page) is left out: tagging is a later phase.

### D-7. Effective team

`team` applies at once on a first join. A booked switch sets `team_next` and `team_next_from` (00:00 UTC on the first of next month, decisions 152 and 193). The team written on an event or ledger row is `team_next` when `at >= team_next_from`, else `team`. Booking a switch is row 20's; this change only reads it.

### D-8. Totals: the minute job computes them from the records (no running counters)

The minute job runs one batch of counting queries, so every value comes from the same snapshot, and replaces the C1 row with the values and one `as_of`:

| Total | Query |
|---|---|
| `pages_known` | rows in `units` |
| `pages_read_once` | `units` with `state <> 'not_started'` |
| `pages_read_twice` | `units` with `state IN ('read_twice', 'waiting', 'finished')` |
| `lines_waiting` | `lines` with `status = 'open'` |
| `documents_finished` | distinct `document` of `finished` events whose document is still a current id in `units` |
| `volunteers` | `people` with at least one ledger row not `held` (one index probe per person, not a scan of the ledger) |
| `project_readers_last_seen` | latest `agents.last_call` among agents whose owner has `project = 1` |
| `first_event_at` | `at` of the lowest event id ("since launch") |

The prompt and `freshness.md` §1 propose that each write also updates stored totals in its batch and that the minute job reconciles them. Since every page reads C1, which the minute job writes, a counter updated between runs is never read; it adds a statement to every write path of every later change and a second copy that can drift. Cut: the minute job computes, and the measurement (D-12) records its rows read at 200,000 pages. Rough check: the largest query, `units` by state, reads about 200,000 index rows a run, about 8.6 billion a month, inside the 25 billion included [estimated: `platform-facts.md` prices; D-12 measures it]. If the measurement shows otherwise, counters come back as a change of their own. Open Question 3.

"Read once" and "read twice" count readings that passed their automatic checks, not accepted readings: under 224 a reading is accepted only when its page settles, so "read once" by acceptance would always be zero. Open Question 4.

The reader `readTotals(db)` returns `{ as_of, values }`. A name with no value in the row, a missing row or a failed read gives `null` for that total, never `0`.

### D-9. Jobs and R8

`wrangler.jsonc`, row 03 block: `"triggers": { "crons": ["* * * * *", "0 2 * * *"] }` (top-level `triggers` is inherited by both environments; the implementation checks this with `wrangler deploy --dry-run` per environment). `src/index.tsx` changes its default export to `{ fetch: app.fetch, scheduled }`, and the row 03 block holds `scheduled`, which picks the job by `controller.cron`.

Every job writes its R8 row: `last_attempt` first, then on success `last_success`, `outcome = 'ok'` and `items_changed` (0 is a success); on failure `outcome = 'failed'` and a short `note`, with `last_success` untouched. The minute job counts as changed items the totals whose value differs from the previous row.

### D-10. Nightly export

At 02:00 UTC the job pages through each desk table by `rowid`, 1,000 rows a query, and writes gzip NDJSON (one JSON object per line) to `exports/YYYY-MM-DD/<table>-NNNN.ndjson.gz`, at most 50,000 rows an object so a part never has to be held whole in the 128 MB of a Worker. It writes `exports/YYYY-MM-DD/manifest.json` (tables and row counts) last; a date without a manifest is an incomplete export. Then it deletes the oldest complete exports beyond 30, and incomplete ones older than the oldest kept. Tables: `events`, `units`, `lines`, `people`, `agents`, `teams`, `ledger`, `job_runs`, `totals`. Open Question 2 decides the bucket.

Rejected: Time Travel alone (decision 213 asks for both); a `wrangler d1 export` run from outside Cloudflare (needs a machine and a token on a schedule).

### D-11. Staging reset

`scripts/reset-db.sh <environment>` exits with an error before any call unless the argument is exactly `staging`. Then, against the remote staging database, it drops every table except SQLite's and Cloudflare's internal ones (`sqlite_%`, `_cf_%`), including `d1_migrations`, and runs `wrangler d1 migrations apply DB --env staging --remote`. Totals read as gaps until the next minute run, which publishes zeros. Runbook line, not a check in the script: the slice's settled pages are exported to private storage first (decision 217, row 10 owns that export). The reset discards the first slice (197) and is never the rollback of a single change.

The Vitest suite runs in the Workers runtime, which cannot start a process, so the refusal on production is proven by running the script in the verification step, not by a Vitest test. The reset's effect (empty tables, migrations applied, zeros after the minute job) is a Vitest test on the local database.

### D-12. Measurement

A script, run by hand and not part of `npm test`, loads synthetic work through the write module in the Workers runtime at three sizes (for example 200, 400 and 800 pages at 8.7 decisions per page, the pilot's figure) and reads D1's `meta.size_after`, `rows_read` and `rows_written`. It fits a line for bytes per accepted page and per settled line (indexes included), rows read and written per page and per line, and rows read per minute-job run; projects to 200,000 pages against 10 GB and to a monthly cost at the listed prices; and calibrates with one small load on staging, reset afterwards. Output: `docs/d1-size-and-cost.md`, every figure marked measured or estimated. If the projection passes 10 GB, the document records the fallback of `sources.md` §4 as a risk; nothing is built for it.

### D-13. The staging run

The verification run calls the same write module against the staging database from a Node script through Wrangler's remote bindings (`getPlatformProxy`). No route is added to the Worker for it. Confidence that this works without changing the bindings in `wrangler.jsonc`: moderate; if it does not, the run uses `wrangler dev --env staging --remote` and the implementation reports the change.

## Risks / Trade-offs

- [Staging database not created] → `migrations apply` and the staging checks wait for row 01's T4; local tests do not.
- [Free plan] → 500 MB and 10 ms of CPU per cron run would break the export and the projection. Open Question 1.
- [Minute job cost grows with R3] → measured in D-12; counters return only if the numbers say so.
- [Drift between Git and the desk] → out of scope here; the nightly mirror check belongs to the change that mirrors Git.
- [The write function trusts its caller's key] → a caller that reuses a key for different work gets the old receipt. Accepted: keys name their subject by contract (D-3), and the tests cover it.
- [Triggers on D1] → SQLite triggers are expected to work on D1; the first test proves the refusal before anything is built on it.
- [A hand edit to `ledger` or records] → no trigger there: they are current state and are meant to change.
- [Row 02 editing the same files] → both add lines to `wrangler.jsonc`, `src/index.tsx` and `package.json`; the two lines outside a block (`export default`, `vitest.config.ts`) are checked against the accumulator before editing.

## Migration Plan

Migrations `0001_…` onward under `migrations/`, applied with `wrangler d1 migrations apply DB --env staging --remote`. Rollback before launch: revert the deploy, remove the cron triggers and run the staging reset at the previous migration set. Production stays empty until launch.

## Open Questions

1. **Plan.** Is the account on Workers Paid? Default: yes, as `platform-facts.md` assumes; row 01's reading of the plan screen answers it. If not, the export and the 10 GB projection do not hold and this change stops before implementation.
2. **Where the exports go** (prompt: open). (a) The environment's `SCANS` bucket under `exports/`: no new resource and no edit outside the row 03 block, but if scans ever get a public domain, the exports, which hold emails, go with them. (b) A private bucket per environment, `stillalone-exports-staging` now and production at launch, binding `EXPORTS`: one bucket to create with Fred's go, and the binding edits the environment blocks. **Suggested: (b).** Retention: keep 30 exports (prompt's default; nothing in the planning folder sets a number).
3. **Totals without running counters** (D-8). (a) The minute job computes the totals from the records; writes do not touch totals. (b) As the prompt says: each write updates stored totals in its batch and the minute job reconciles. **Suggested: (a)**; (b) returns if D-12's measurement shows the minute job too costly.
4. **"Read once" and "read twice"** (D-8). (a) Count pages whose readings passed their automatic checks; points still wait for the page to settle. (b) Count accepted readings only, which under 224 makes "read once" always zero. **Suggested: (a).**
