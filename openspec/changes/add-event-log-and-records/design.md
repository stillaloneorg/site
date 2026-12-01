## Context

The site is a Hono Worker with one placeholder page and a health response. Checked on the accumulator `feat/add-event-log-and-records` at `90abf12`:

- `wrangler.jsonc` has `staging` and `production` environments. Each binds D1 as `DB` (`stillalone-staging`, `stillalone-production`) and R2 as `SCANS` (`stillalone-scans-staging`, `stillalone-scans-production`). Both `database_id` values are still zeros: the staging database is created by row 01 (T4, approved in P12) and does not exist in the config yet. No production resource exists.
- The marked blocks `// row 03: event log and records` exist at the top level of `wrangler.jsonc` and near the end of `src/index.tsx`. `package.json` has no comment syntax and no marked block; the implementation adds its scripts as plain lines.
- Tests: `npm test` runs `vitest run` with `@cloudflare/vitest-plugin` 1.10.1 against the `staging` environment of `wrangler.jsonc`, in the Workers runtime. No migration directory exists.
- The Cloudflare dashboard confirmed Workers Paid on 2026-12-01 (question 1 closed).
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
| `detail` | text | short JSON for kind-specific fields: E2 result (`passed_checks`, `failed_checks`, `failed_test`, `rejected`; "accepted" is never an E2 result, because under 224 a reading is accepted only when its page settles), hidden-test result, hash of what was sent, program hash; E3 the E2 attempts or E5 decisions it holds or releases |

Left out of `sources.md` §2a: `points`. Under decision 224 a reading's points are known only when its page settles, after its E2 row is written, so the ledger (R6) is the only place points live.

Contributor handles, emails and account display names stay on R5 (D-4). A gift's display name is the name supplied for that gift and is stored in E12 `detail.display_name` (`sources.md` E12).

Each page comparison writes one E4, including when the readings agree. Its `kind` is `items`, `action` is `compared`, `idem_key` is `comparison:<page-id>:<second-attempt-id>`, `collection` and `document` name the source, `item` is the page id and `n` is the number of lines in disagreement (0 on agreement). Retries use the same key.

### D-2. Append-only by trigger

`BEFORE UPDATE` and `BEFORE DELETE` on `events` raise an error. A third trigger, `BEFORE INSERT`, raises an error if the incoming id or `(kind, idem_key)` already exists. This guards `INSERT OR REPLACE` before SQLite can delete the conflicting row. Rejected: a rule in code only, because a later change or a hand-run `wrangler d1 execute` could still change history. The staging reset drops the table (D-11), which the triggers do not block.

### D-3. Repeat-safe writes: one `idem_key` column, unique per kind

`UNIQUE (kind, idem_key)`. The caller builds the key from what it is about (`attempt:<id>`, `decision:<id>`, `vote:<id>`; a commit that finishes two documents gives two keys). The write function:

1. Looks up `(kind, idem_key)`. Found: returns that row's receipt (`id`, `at`) and writes nothing.
2. Otherwise sends one `db.batch()`: the event insert followed by the record and ledger statements in the order the write needs (D-6). Later statements find the new event id by `(kind, idem_key)` in a subquery, so no round trip is needed inside the batch.
3. On batch failure, look up the requested `(kind, idem_key)` again. Return its receipt if found (a concurrent retry), otherwise propagate the error.

D1 runs a batch as one transaction: if any statement fails, none applies. Rejected: one global key column unique across kinds (a caller would have to prefix the kind itself; the per-kind pair says the same with no convention to remember).

### D-4. Contributor id = the opaque person id; deletion blanks R5 only

`people.id` is random and opaque. Events and ledger rows store it. Deleting an account writes E10 `deleted` and blanks `handle`, `email` and `display_name` on the person row, sets `deleted_at`, and keeps the row. Counts, ledger rows and team credit stay under the same id; nothing in `events` changes. Rejected: a second `contributor` column beside `person` (two ids for one person, and the event row would still need its `person` blanked, which the trigger forbids).

### D-5. Records created here

Only the columns this change writes or reads:

- **R3 `units`**: `id` (permanent page or unit id), `collection`, `document`, `state` (`not_started`, `read_once`, `read_twice`, `waiting`, `finished`), `reading_a`, `reading_b` (event ids of the two readings that passed their automatic checks), `settled_at`, `opened_at`, `changed_at`. `read_twice` means both readings are in and the page is settled; `waiting` means both are in and lines wait for a person.
- **R4 `lines`**: `id`, `unit`, `status` (`open`, `decided`, `returned`), `opened_at`, `closed_at`. Under rule 6 a “neither” decision closes the old row as `returned` and opens a new row for the same line with a fresh id in that batch. The E5 keeps the original id in `item` and the fresh id in `detail.replacement_line`. The original award remains as history.
- **R5 `people`**: `id`, `handle`, `email`, `display_name`, `joined_at`, `team`, `team_next`, `team_next_from`, `project` (0 or 1, decision 199), `deleted_at`. **`agents`**: `id`, `owner`, `family`, `model`, `state`, `last_call`. **`teams`**: `id`, `name`. An agent is a project agent when its owner has `project = 1`; the agent has no mark of its own. Row 04 documents the command that sets the mark on the project's account.
- **R6 `ledger`**: `id`, `event` (the accepting event), `source` (the work event it pays: the E2 reading, the E5 decision, the E7 vote), `person`, `team`, `work`, `collection`, `unit`, `points` (`CHECK (points >= 0)`), `month` (`YYYY-MM`, UTC), `at`, `status` (`counted`, `held`, `released`). `UNIQUE (source, work, unit)` stops a second payment for the same reading on the same page and lets holds and releases find ledger rows by source. For settling, `unit` is the line id, and a partial unique index on `(unit) WHERE work = 'settling'` makes a second decision on the same line fail its whole batch, E5 included, so a line pays once whatever keys its callers sent. Row 18 adds the filer-per-page unique index with its `dispute_accepted` insert-if-absent, so a second accepted dispute on the same page still closes.

`document` in R3 and on events is the full document id (file plus `dNNN`, `sources.md` §2b), so `d001` in two files are two documents.
- **R8 `job_runs`**: `job` (primary key), `last_attempt`, `last_success`, `outcome` (`ok`, `failed`), `items_changed`, `note`.
- **C1 `totals`**: one row (`id = 1`), `as_of`, `data` (JSON object of total name to value). A later change adds a total by adding a key, with no migration.

Indexes: `units(state)`, `units(document)`, `lines(status)`, `lines(unit, status)`, `ledger(person, status)`, `agents(owner)`. Each is there for a query in D-8 or D-9.

### D-6. One definition of acceptance and one rate table (`src/desk/accept.ts`)

| Work | Accepted when | Points per unit | Ledger row written in the batch of |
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

Rows 09 to 14 import two functions from `src/desk/accept.ts`:
- `acceptance(work: Work, event: { kind: string, action: string, result?: string, verdict?: string, programHash?: string }): 'on_settlement' | 'now' | 'none'`. For an E2 reading with `result = 'passed_checks'` it returns `on_settlement`: only the batch that settles the page may pay it. Other readings return `none`. For other work it returns `now` when the event meets the table's condition, else `none`. A contest entry can be accepted at rate 0.
- `pointsPerUnit(work: Work): number` returns the table's rate. The exported `Work` type admits `reading`, `settling`, `translation`, `arbitration`, `bilingual_passage`, `dispute_review`, `dispute_accepted`, `check`, `science_decision` and `contest`, in table order.

A reading that fails its automatic checks or a hidden test page keeps its E2 row with its result and is never put in `reading_a` or `reading_b`, so it can never be paid. Accepted is not finished: E6 is written only after the merge and, for a document in another language, only with the English (205); the reading points do not wait for E6.

Reading and line-decision writes, in one batch each:
- Take the free slot with an SQL predicate inside the write batch: `reading_a IS NULL` for the first reading, or `reading_a = :compared_reading AND reading_b IS NULL` for the second. The second slot also requires different owners. For a passing reading, the E2 insert supplies its non-null `idem_key` with `CASE WHEN` the slot predicate holds; otherwise it supplies `NULL` and the constraint aborts the batch. The slot update uses the same predicate. An earlier JavaScript read cannot reserve the slot. The second reading writes one E4 per comparison (D-1) and one open R4 row per line in disagreement.
- A decision on an open R4 row writes the E5 and the settler's row, then closes the line (and opens its replacement on “neither”). After the slot or line changes, the reading awards use `INSERT … SELECT` and the settlement uses `UPDATE units`, in that order in the same batch. Both use `reading_a IS NOT NULL AND reading_b IS NOT NULL AND settled_at IS NULL AND NOT EXISTS (SELECT 1 FROM lines WHERE unit = units.id AND status = 'open')` for the target page. These SQL predicates see all prior changes in the batch. When the last two decisions arrive together, the first still sees an open line and the second pays both readings and sets `settled_at`.
- The write refuses, without committing any change, a second reading whose agent has the same owner as the first (fairness rule 1) and a decision by a person who owns either reading's agent (rule 3). The queue (rows 07 and 11) should never offer such work; this is the one place every path goes through. Model family is a preference in the queue, never a lock (`sources.md` F-11), so the write does not check it.
- Project agents: a reading by an agent whose owner has the project mark writes no ledger row. The exclusion is for agent work only (199); a person's own decision is paid as the table says.

Holds: E3 names the E2 attempts or E5 decisions it holds or releases (`sources.md` E3) and, in the same batch, sets their existing ledger rows to `held` or `released`; month and points never change. Row 03 records an E3 for a held, unpaid reading but leaves its slot occupied. If its page settles, the otherwise payable reading gets a `counted` row. Row 10 (`add-hidden-tests-and-holds`) must remove the held attempt from the slot and return the page to the queue before it can settle and pay that attempt; it owns the five-test and twenty-line release rules (178, 187).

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

The prompt and `freshness.md` §1 propose that each write also updates stored totals in its batch and that the minute job reconciles them. Since every page reads C1, which the minute job writes, a counter updated between runs is never read; it adds a statement to every write path of every later change and a second copy that can drift. Cut: the minute job computes, and the measurement (D-12) records the rows read and elapsed time of the whole job on the local loads. Rough check: the largest query, `units` by state, reads about 200,000 index rows a run, about 8.6 billion a month, inside the 25 billion included; the others touch open lines only (by index), `finished` events (one per document) and one probe per person [estimated: `platform-facts.md` prices; D-12 measures it]. If the measurement shows otherwise, counters come back as a change of their own. Open Question 3.

Today `units` holds only collection pages and `lines` only settling lines. The change that adds another kind of unit (science projects) or of queue item (bilingual passages, row 12) adds its kind column and scopes these queries in the same change.

"Read once" and "read twice" count pages whose readings passed their automatic checks. Page copy never calls a page "accepted" on the strength of either count. Reading points wait for settlement (224). Open Question 4.

The reader `readTotals(db)` returns `{ as_of, values }`. A name with no value in the row, a missing row or a failed read gives `null` for that total, never `0`.

### D-9. Jobs and R8

`wrangler.jsonc`, row 03 block: `"triggers": { "crons": ["* * * * *", "0 2 * * *"] }` (top-level `triggers` is inherited by both environments; the implementation checks this with `wrangler deploy --dry-run` per environment). `src/index.tsx` keeps the Hono app as a named export (`export { app }`) alongside `export default { fetch: app.fetch, scheduled }`. Row 02's tests import `{ app }` for `app.request`, and the row 03 block holds `scheduled`, which picks the job by `controller.cron`.

Every job writes its R8 row: `last_attempt` first, then on success `last_success`, `outcome = 'ok'` and `items_changed` (0 is a success); on failure `outcome = 'failed'` and a short `note`, with `last_success` untouched. The minute job counts as changed items the totals whose value differs from the previous row.

### D-10. Nightly export

At 02:00 UTC the job pages through each desk table by `rowid`, 10,000 rows a query (about 1.5 MB a result at the expected row size, far under D1's 50 MB; D-12 measures query count, memory peak and elapsed time, and the projection checks the 1,000-query limit per paid invocation with one E4 per comparison), and writes gzip NDJSON (one JSON object per line) to `exports/YYYY-MM-DD/<table>-NNNN.ndjson.gz`, at most 50,000 rows an object so a part never has to be held whole in the 128 MB of a Worker. It writes `exports/YYYY-MM-DD/manifest.json` (tables and row counts) last; a date without a manifest is an incomplete export. An R2 lifecycle rule on `exports/` expires all objects after 30 days. Tables, in this order, the ones that point at others first: `ledger`, `lines`, `units`, `agents`, `people`, `teams`, `events`, `job_runs`, `totals`. A row read early can only point at a row written earlier, which a later table read still includes, so every reference in the export resolves. The export is not a snapshot: work committed while it runs can appear in a later table without its record change in an earlier one. Accepted: D1 Time Travel is the consistent recovery; the export is the second line (213). Open Question 2 decides the bucket and the method.

Rejected: Time Travel alone (decision 213 asks for both); a `wrangler d1 export` run from outside Cloudflare (needs a machine and a token on a schedule).

### D-11. Staging reset

`scripts/reset-db.sh <environment>` exits with an error before any call unless the argument is exactly `staging`. Then, against the remote staging database, it drops every table except SQLite's and Cloudflare's internal ones (`sqlite_%`, `_cf_%`), including `d1_migrations`, and runs `wrangler d1 migrations apply DB --env staging --remote`. Totals read as gaps until the next minute run, which publishes zeros. Runbook line, not a check in the script: the slice's settled pages are exported to private storage first (decision 217, row 10 owns that export). The reset discards the first slice (197) and is never the rollback of a single change.

Vitest runs the minute job on an empty migrated local database: counts are `0` and “since launch” is `null`. The production refusal is checked in the shell: run the script with `production` and recording stubs for `wrangler` and `npx` first on `PATH`; require a non-zero exit and an empty call record. The staging run checks the real reset and the next minute's totals (task 7.4).

### D-12. Measurement

A script run by hand loads two fresh local databases with the same migrations and the same number of accepted pages through the write module. In load A every comparison agrees; in B the same pages have a known total of settled lines. Both write one E4 per comparison. Subtract the empty migrated size from A and divide by its page count for bytes per accepted page. Subtract A from B and divide by B's line count for additional bytes per settled line, indexes included. Use D1's `meta.size_after` for size and the same arithmetic on summed `rows_read` and `rows_written` for work. Record the minute job's rows read and elapsed time and the export's query count, memory peak and elapsed time separately for each load.

Project the empty size plus 200,000 times the page cost and 200,000 × 8.7 times the additional line cost. The page cost already includes one E4, regardless of line count. Compare with 10 GB and estimate monthly cost at the listed prices, stating the monthly volume assumed. Output: `docs/d1-size-and-cost.md`, every figure marked measured or estimated. If the projection passes 10 GB, record the fallback of `sources.md` §4 as a risk.

### D-13. The staging run

The verification run calls the same write module against the staging database from a Node script through Wrangler's remote bindings (`getPlatformProxy`), using a verification-only Wrangler config under `scripts/` that marks the staging D1 binding `remote: true`. `wrangler.jsonc` and Vitest keep local bindings. No route is added to the Worker. Each result is confirmed independently with `wrangler d1 execute DB --env staging --remote`, so a run that silently hit a local database cannot pass.

## Risks / Trade-offs

- [Staging database not created] → `migrations apply` and the staging checks wait for row 01's T4; local tests do not.
- [Minute job cost grows with R3] → measured in D-12; counters return only if the numbers say so.
- [Drift between Git and the desk] → out of scope here; the nightly mirror check belongs to the change that mirrors Git.
- [The write function trusts its caller's key] → a caller that reuses a key for different work gets the old receipt. Accepted: keys name their subject by contract (D-3), and the tests cover it.
- [Triggers on D1] → SQLite triggers are expected to work on D1; the first test proves the refusal before anything is built on it.
- [A hand edit to `ledger` or records] → no trigger there: they are current state and are meant to change.
- [Row 02 editing the same files] → check the three outside edits listed in `proposal.md` → Impact against the accumulator; row 02 uses the named Hono export (D-9).

## Migration Plan

Migrations `0001_…` onward under `migrations/`, applied with `wrangler d1 migrations apply DB --env staging --remote`. Rollback before launch: revert the deploy, remove the cron triggers and drop this change's tables and its entries in `d1_migrations` on staging. This change's migrations are the first ones, so nothing else is lost while no later change has built on them; after that, a later change is rolled back first. The staging reset is not the rollback (D-11). Production stays empty until launch.

## Open Questions

1. **Plan (closed).** Workers Paid, verified in the Cloudflare dashboard on 2026-12-01.
2. **Where the exports go.** Should exports use (a) the environment's `SCANS` bucket or (b) a private bucket per environment? **Proposal default: (b)**, `stillalone-exports-staging` now and production at launch, bound as `EXPORTS`. The Worker job writes the files; an R2 lifecycle rule expires objects after 30 days. Fred's go is needed to create the bucket. With (a), making scans public would also expose the exports, which hold emails. D1's own SQL export is an alternative to the Worker reading the tables: a consistent dump, but it needs an API token as a Worker secret and the database does not serve queries while it runs [not measured].
3. **Totals without running counters** (D-8). Should (a) the minute job compute totals from the records, or (b) each write update stored totals in its batch for the minute job to reconcile? **Proposal default: (a)**, no in-batch counters. D-12 measures the cost of the minute job.
4. **"Read once" and "read twice"** (D-8). Should the totals count (a) pages whose readings passed their automatic checks or (b) only accepted readings? **Proposal default: (a)**. Page copy never calls a "read once" or "read twice" page "accepted" on that basis. Under (b) both counts would rise together when the page settles.
