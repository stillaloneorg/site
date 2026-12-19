## Context

### Statement inventory before the change

The [D1 report](../../../docs/d1-size-and-cost.md#document-totals-add-running-totals-pr-2) measured the three expensive reads after migration 0027 on 17 December 2026. The hourly read replaces an ordinary minute, including on a fifth minute. The first publication also takes that path.

To check the smaller statements I ran the current SQL at `f7fb232` against SQLite 3.54.0 in memory on 2026-12-19. As in `scripts/measure/navigation.ts`, use all migrations, five open collections and a fixed clock. This reconstruction uses [the rehearsal's](../../../docs/launch-rehearsal.md#local-runs-of-c8s-10-requests-a-second-add-running-totals) 155,374 pages, 138,529 shown and awaiting a first read in 87,674 documents, the remainder uncut with no scan. Assume 1,055 uncut files among 11,855, one current hour, warm totals, no ledger activity, leases, lines or rounds. The earlier prototype used different cuts.

**D1** below means the published measurement for that path. **Local** counts persistent source rows visited (`.scanstats on`), excluding temporary rows and write conflicts. These check the shape of the query and cannot be added to D1's billing figures.

| Job and statement, in order | Rows per run at seed | Growth |
| --- | ---: | --- |
| Every job, `runJob` attempt upsert | One key conflict, no source scan | Fixed |
| Minute, `SELECT data FROM totals` | 1 local | Fixed |
| Minute, `INSERT INTO totals … RETURNING` | 177,535 D1 | 88,729 document rows locally and collection membership tests |
| Hour boundary, same statement with `means` | 487,828 D1 | 155,374 additional page visits locally, plus membership tests |
| Fifth minute, `DELETE FROM collection_totals` | 5 snapshots + 5 projects local | Collections and projects |
| Fifth minute, `collectionSql` upsert | 887,433 D1 | Document pass and current queues below |
| Minute, `recordHours` max cursor | 1 local | Retained hours |
| Group ledger above cursor, join people | 0 local | New ledger rows, whole ledger on first run |
| Guarded upsert per earlier hour | 0 executions | Hours with late work, cursor check per write |
| Carry cursor into current hour | 1 local | Retained hours |
| Prune expired hours | 0 local | Expired rows and cursor check if needed |
| Upsert current hour with snapshot | 1 hour + 1 totals row local | Retained hours and one snapshot |
| Every job, success or failure update | 1 by job key | Fixed |

`recordHours` runs **every minute** (`src/index.tsx`), independently of the hourly mean. It and `job_runs` stay outside both sides of the report's comparison. For scale, [an older load with 718 hours](../../../docs/home-and-work-cost.md#the-original-minute-job) measured 2,166 reads on an idle tick.

The two upserts include the following work.

- **Minute.** `waits` visits `read_once` pages via `units_second_family` (0 here). `line_counts` and the two global open-line counts visit open lines and their pages. `lines_settled_today` visits today's decisions (all 0). English, flag and dispute counts depend on their queues and held-page lookups. Closures stop at 50 visible results. Remaining probes follow projects, science items and parents, people and agents, or single keys for the ledger, events and saved means.
- **Fifth minute.** `page_counts` visits 88,729 documents and probes `english_document` once each. `line_counts` visits open lines and pages (0). `second_documents` visits once-read pages and their documents' pages for barred families (0), then six family sums use the eligible documents. `first_documents` visits 138,529 pages with file, lease and queue checks. `waiting` orders 87,674 first and 0 second documents to return 15.

## Goals / Non-Goals

Remove the two document scans and the grouping of the entire first-read queue. Keep the same JSON, publication times and project filters. Keep the hourly mean scan, which costs 720 × (487,828 − 177,535) = 223,410,960 reads per month on the seed. Second reads, lines and family exclusions stay live because eligibility changes with time and leases.

## Decisions

### Part A. Sum document contributions by collection

Keep `units` → `document_totals` → `collection_counts` in one transaction. Leave 0027's unit triggers alone. Key the new table by collection. On `document_totals`, add the contribution after insert, subtract it after delete and apply the difference on `AFTER UPDATE OF pages, held, read_once, read_twice, finished, settled, unread, shown` only. A recut or key correction already changes the old and new document counts through 0027. Never check `meta.changes` on writes to `units` or `ledger`.

- Sum `pages`, `held`, `read_once`, `read_twice`, `settled`, `unread` and `shown`. Pages to read are pages less read twice. Only `unread` requires a scan other than `none` among the two measures of remaining work.
- Count one known document when `pages > 0`, `held = 0` and the id does not end in `/d000`. If also `finished = pages`, count one finished document and all its pages as finished. A transient empty document contributes nothing.
- The minute excludes draft and approved projects and counts unread only for open collections. The fifth minute still publishes open and paused collections together. Keep the `LEFT JOIN` and `coalesce(…, 0)` in `src/home/counts.ts`. An absent sum and an all-zero row give the same counts. The comparison below detects drift outside the publication path.
- For `pages_translated`, start with `english`, select the newest round per document by descending `opened_at, id`, then test readiness. Look up that document's non-held pages by key. A pending newer round supersedes a ready one.

### Part B. Stop at the third distinct first-read document

For each open collection with at most 174 lines waiting for people, use three nested `LIMIT 1` probes in the fifth-minute statement. Follow `units_first_read(collection, opened_at, id)` (0005), as the desk does in `src/desk/leases.ts`. No new column, trigger or index is needed for Part B.

1. Seek the earliest eligible page in `(opened_at, id)` order. Use the index predicate (`not_started`, publishable text, scan other than `none`) and check readability including the holder URL, a cut file, no live lease at the tick and no entry in `second_documents`.
2. Resume after each winning page's key and exclude the documents already picked. Stop at three distinct documents or exhaustion. Three pages can belong to one document.
3. Count eligible first-read pages for only those documents via `units_document`, including each winning page. Merge with second reads and take the oldest three. A fourth first read already has three predecessors. Keep the full second queue for family totals and the barred families in menu order.

## Risks / Trade-offs

First reads now break ties with the id of the earliest eligible page, replacing the document's independent `min(id)` across all eligible pages. This can change which three items Take part displays (`src/home/take-part.tsx`, line 196). Desk assignment and second-read ordering stay unchanged.

The cost grows with each skipped page. We estimate that a permanently skipped prefix of 100,000 pages adds roughly 0.9 billion reads per month at one index visit per page × 8,640 runs. Eligibility lookups can add more. We accept this cost to avoid maintaining per-document queue state.

### Read model

The measured seed gives (42,480 × 177,535 + 720 × 487,828 + 8,640 × 887,433) ≈ 15.56 billion reads per 30 days. At the same mix, that reaches 25 billion near 250,000 pages and about 100 billion at one million.

All figures below are **estimates to measure** for the two main publication statements at one million pages, five collections, little active work and a short skipped prefix.

| Work | Reads in 30 days | Billions |
| --- | ---: | ---: |
| Minute base, including hourly ticks | 3,000 × 43,200 | 0.13 |
| Hourly mean increment, retained | (487,828 − 177,535) × (1,000,000 / 155,374) × 720 | 1.44 |
| Fifth minute | 10,000–20,000 × 8,640 | 0.09–0.17 |

The sum is 1.654–1.740 billion. Rounding each end up to the next tenth gives a planning estimate of **1.7–1.8 billion reads per month ($0)** for both parts. If only Part A ships, grouping all first reads still costs roughly 39–40 billion reads per month, bringing the fallback to **about 41 billion ($16)**. Both assume the full [Workers Paid D1 allowance](https://developers.cloudflare.com/d1/platform/pricing/#billing-metrics) of 25 billion reads, then $0.001 per million. Busy second queues, open lines and English rounds can increase either estimate.

Each changed document contribution also writes a collection row. With one insert and five changes per page, 0027 can produce about 11 such writes per page processed. Measure the added reads and writes on the seed.

## Migration Plan

1. In one batch, create `collection_counts`, `DELETE` its contents, then use plain `INSERT … SELECT` grouped from `document_totals`. Install the collection triggers in that batch. Leave the existing document rows intact.
2. Before switching readers, run the two-way comparison once per environment, staging then production, as for 0027. Group fresh units by document and then by collection. Check every key and count with `stored EXCEPT fresh` and `fresh EXCEPT stored`. Ignore only rows with every count zero. Any difference indicates drift.
3. On drift, keep the old reader and rebuild in one atomic batch. Delete document rows, clear residual collection sums, then insert fresh document counts from units once. The installed triggers refill the collection sums. For the fill and every rebuild use **plain INSERT after DELETE**, never `INSERT OR REPLACE` as in 0027 line 64. Without `recursive_triggers`, an implicit replacement delete skips the delete trigger and the insert can double-count the contribution. Both tables stay out of the nightly export. Restoring units fills both.

## Decisions made during the build

- **One row per update.** `collection_counts_changed` writes the difference to `NEW.collection` only: 0027 never changes a `document_totals` row's collection or document, and the trigger fires on the count columns only.
- **The walk is a recursive CTE of `LIMIT 1` probes.** Each step resumes after the last winning page with the row value `(opened_at, id) > (…)`, which the local D1 runtime seeks on `units_first_read` even when every page shares one `opened_at` (324 rows for the collection figures on the seed), and skips the documents already picked from a JSON list of at most three.
- **`pages_translated` joins `document_totals` by key with `CROSS JOIN`.** Without it the planner scanned `document_totals` per collection and probed the rounds; `CROSS JOIN` keeps the rounds outside.
- **The bounded-reads scenario allows one row.** Once a fourth document exists, each index seek reads one more step to end its range, so the collection run reads 1 row more than with exactly three documents and then stays flat at 10,003. The test checks that one step and the equality from four documents to 10,003.
- **Measurement harness kept out of the repository.** The before and after figures come from a throwaway Vitest file that seeds the reconstruction in the local D1 runtime and reads `meta.rows_read` from the jobs' own batches, run at `113dbce` and on this branch; the seed is described in `docs/d1-size-and-cost.md` so it can be rebuilt.
- **Task 3.3 is left to Fred.** Applying the migration and running the comparison on staging and production need the remote databases.
