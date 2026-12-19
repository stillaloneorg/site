## Why

At 155,374 pages the two publications already read 15.56 billion rows in 30 days. At the same mix a million pages would cost about $75 a month in D1 reads above the included 25 billion, and the archive is meant to grow further.

### What the jobs read today

[Local D1 measurements, 17 December 2026](../../../docs/d1-size-and-cost.md#document-totals-add-running-totals-pr-2), **after** migration 0027. These are the published figures for the main statements. [Design](design.md) lists the companion statements and the local check of which rows each visits.

| Statement | Runs in 30 days | Real seed | Seed plus C8 | What grows |
| --- | ---: | ---: | ---: | --- |
| `publishTotals` upsert, ordinary minute | 42,480 | 177,535 | 229,537 | Every document, pages awaiting a second read, open lines and today's decisions |
| Same upsert with `means`, first minute of the hour | 720 | 487,828 | 939,831 | Also every page |
| `writeCollectionTotals` upsert, every fifth minute | 8,640 | 887,433 | 927,445 | Every document, English lookups, waiting pages and documents, open lines |
| **Billions of rows per month** | | **15.56** | **18.44** | |

C8 adds 200,000 settled pages in a paused collection. The audit's 100–118 billion at a million scales both columns from 155,374. The upper figure scales the extra load too. We use the real seed for the forecast.

## What Changes

- Sum the contributions of `document_totals` into one running row per collection as documents change. Both publications read those rows. Project visibility still takes effect at publication.
- Keep the first-read page count and two ordering keys on each document. Use an ordered index to stop at three eligible first reads per open collection, then merge with second reads. Today even a collection with no activity groups its entire first-read queue.
- Count translated pages starting with English rounds. Keep the newest-round rule, including a newer round that is still open.
- Compare against fresh counts both ways before switching readers. Rebuild in one atomic batch. A failed publication leaves the last good snapshot intact. A failed read remains a gap.

### What we cut

No new job, cursor, lease timer, cache or change to a published key or schedule. Keep the hourly mean scan. It adds only 0.223 billion reads a month here. Keep second reads, lines and family exclusions live because they depend on the active queue, time and leases. No change to the ledger, `hours`, the desk's choice of work or page assets.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `shared-totals` adds the collection sums and the cost and correctness rules for both publications. It builds on the document counts in the merged, unarchived `add-running-totals`.

## Impact

One migration extends the document triggers and adds one partial index and one derived table. `src/desk/totals.ts` and `src/home/counts.ts` change their reads. No caller, export format or dependency changes. Fred approves the proposal before implementation.

### Monthly D1 read cost in USD

| Pages | Billion reads today | Billion after | Charge today | Charge after |
| ---: | ---: | ---: | ---: | ---: |
| 155,374 | 15.56 | 0.40 | $0 | $0 |
| 500,000 | 50.07 | 0.89 | $25.07 | $0 |
| 1,000,000 | 100.15 | 1.61 | $75.15 | $0 |

Estimates for the three rows of the measurement table with the whole account allowance available. [Cloudflare D1 pricing, Workers Paid](https://developers.cloudflare.com/d1/platform/pricing/#billing-metrics), read 2026-12-19, includes 25 billion reads a month, then $0.001 per million. With the allowance already used, a million pages would cost $1.61 for these reads after the change.

The forecast holds five collections and little active work fixed while the first-read queue grows. The new figures are estimates to test, with the arithmetic, extra writes and sensitivity to other workloads in [design.md](design.md). They exclude other jobs, traffic and storage.
