## Context

### Statement inventory before the change

The [D1 report](../../../docs/d1-size-and-cost.md#document-totals-add-running-totals-pr-2) gives the three expensive reads for the two jobs, without a breakdown of batch overhead or individual CTEs. The figures below use its built-code measurements. The hourly read replaces an ordinary minute, including on a fifth minute. The first publication also takes that path.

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

Remove both whole-document scans and the grouping of all first-read pages. Keep the same JSON, one consistent publication per job and today's freshness rules. The hourly mean alone costs 720 × (487,828 − 177,535) = 223,410,960 reads per month. Keeping it avoids six sets of sums and denominators and preserves the hourly test. A collection counter alone leaves most of the fifth-minute bill.

## Decisions

### One contribution per document

Extend 0027 in a new migration. Keep `units` → `document_totals` → `collection_counts` in the same transaction. The last table has one primary key, `collection`. Triggers on document insert, update and delete add, apply the difference or subtract the contribution below. Skip unchanged contributions. A move between keys removes the old contribution and adds the new one. A cursor would miss holds and recuts. Trigger writes count in `meta.changes`. Never check it on writes to `units` or `ledger`.

- Sum `pages`, `held`, `read_once`, `read_twice`, `settled`, `unread` and `shown`. Derive pages to read as pages less read twice. Only `unread` requires a scan other than `none` among the two measures of remaining work.
- A document contributes one known if it has pages, no hold and no `/d000` suffix. If also `finished = pages`, add one finished document and **all** its pages to pages finished. A transient empty row in 0027 contributes nothing. Drop an empty collection row when pages plus held reaches zero.
- Apply the current project predicates in the publishing statements. The minute excludes draft and approved, and counts unread only for open collections. The fifth minute still deletes obsolete snapshots and upserts open and paused rows together. For a missing count check the collection prefix in `document_totals` before publishing an empty collection. A missing sum for existing documents must fail the batch.
- For `pages_translated`, start with `english`, select the newest round per document by descending `opened_at, id`, then test readiness. Look up that document's non-held pages by key. This trades a probe for every document for a pass over English rounds. No triggers on translation writes.

### Take three first reads before merging

Extend the existing unit triggers to keep the count, minimum `opened_at` and minimum `id` of readable `not_started` pages on each document. Use `readable` from `src/desk/leases.ts`, including the holder URL check. Cover changes to both keys, state, permissions, URL, opening time and page id. Maintain the minima independently. On removal of a minimum, look up the remaining eligible pages of that document through `units_document`. No candidates means two null minima.

Index `(collection, first_at, first_id)` where `first_pages > 0`. For each open collection under the first-read brake (at most 174 lines waiting for people), walk that index in order. Check the candidate's file is cut via its first page, skip live leases at the tick and documents in `second_documents`, then stop at three. A document belongs to one file. Apply the brake before walking. Merge those three with eligible second reads in the same order and take three. A fourth first read already has three predecessors. Limiting pages instead can return three pages of one document.

Keep the entire second queue for family totals and the distinct barred families in menu order. Expiry and the 24-hour boundary can change an answer without a write. Keeping queue eligibility in triggers would need a clock.

## Risks / Trade-offs

### Read model

Let `r = pages / 155374`. The [proposal](proposal.md) scales today's measured mix as `r × (42480 × 177535 + 720 × 487828 + 8640 × 887433)`. After the change budget `43200 × 3000 + 720 × 310293 × r + 8640 × 5000` rows. Divide by a billion and charge $1 for each billion above 25, prorated.

- **Planning assumptions, pending local D1 verification.** About two reads per document at 87,674 cut documents leave 2,187 of the minute's 177,535 even before removing uncut documents. Round up to 3,000 including five collection rows. Allow 1,000 reads per collection on the fifth minute for joins and three early candidates with no skips. Test both budgets on the same seed before deployment.
- **Busy queues.** Every extra 10,000 reads per minute adds 0.432 billion a month. Every extra 10,000 per fifth minute adds 0.0864 billion. Many skipped candidates, open lines, second reads or English rounds can dominate. Carrying the entire measured C8 increment of 2.88 billion unchanged gives 4.49 billion at a million real pages **plus** C8. Scaling that increment with the audit instead gives 20.15 billion. Neither is a ceiling.
- **Write cost.** With one insert and five changes, 0027 makes about 11 document contributions per page. Budget about 11 extra collection writes per page before empty-row cleanup, plus index maintenance. At one million pages processed in a month those 11 million writes alone cost $0 with the full 50 million included or $11 with it exhausted. Inventory alone implies no monthly ingestion. [D1 prices](https://developers.cloudflare.com/d1/platform/pricing/#billing-metrics), read 2026-12-19, add $1 per million excess writes and $0.75 per GB-month above 5 GB. Measure index writes and bytes, trigger reads and repeated minimum removal on large cuts before rollout.

## Migration Plan

1. On staging and then production, apply the migration as one D1 batch before deploying the reader. Fill the extended document rows from grouped units and the collection sums from those rows. Install triggers in that transaction, avoiding double addition during the fill. Both tables are derived and omitted from export. Restoring units repopulates both.
2. Run two single-statement checks per level, each with a fresh CTE. Compare every key and field of the extended documents against 0027's fresh grouping plus the first-read fields. Compare collections against the contributions above grouped from **fresh units by document**, independently of stored documents. Run `stored EXCEPT fresh` and `fresh EXCEPT stored`. Require no rows, including no extra all-zero rows.
3. On a mismatch keep or restore the old Worker. Rebuild both levels from units in one atomic D1 batch. Delete the documents with collection triggers active, clear any residual sums, then insert fresh documents once so the triggers refill the sums. Never run the delete and fill separately or reuse the old fill without the new fields. Repeat both comparisons and compare both publications at the same tick before switching readers. A failed batch rolls back. Check deployed reads in D1 Insights.
