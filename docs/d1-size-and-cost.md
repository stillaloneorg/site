# D1 size and cost

**Fits under 10 GB: yes.** At 200,000 accepted pages and 8.7 settled lines per page, the projected database uses 1.081 GB and monthly D1 usage costs $0 with the full account allowances available [estimated: local load B and the design's paid-plan prices].

## Local loads

The architect ran `npm run measure` on 2026-12-01 in the local Workers runtime with `@cloudflare/vitest-plugin` 1.10.1 [measured]. Commit `5995c6e1a926e3f55b6a38be87c5e8bc9631e254` contains the script at `scripts/measure-d1.ts`. Both loads started from the same empty schema and recorded two passing readings and one comparison per page [measured]. In A the readings agreed. In B a third person settled every disagreement. Ingestion includes setup, records and indexes. Jobs were measured separately, including their job-run writes.

| Metric | A [measured] | B [measured] |
| --- | ---: | ---: |
| Accepted pages | 50 | 50 |
| Settled lines | 0 | 435 |
| Empty database, bytes | 122,880 | 122,880 |
| After ingestion, bytes | 159,744 | 393,216 |
| Ingestion rows read | 2,450 | 14,195 |
| Ingestion rows written | 1,112 | 6,767 |
| Minute job queries | 4 | 4 |
| Minute job rows read | 69 | 69 |
| Minute job rows written | 4 | 4 |
| Minute job elapsed, ms | 4 | 1 |
| Export queries | 11 | 11 |
| Export rows read | 311 | 1,615 |
| Export rows written | 3 | 3 |
| Export elapsed, ms | 26 | 30 |
| Export peak memory, bytes | `null` | `null` |

The local runtime does not report peak memory.

| Unit cost | Per accepted page [measured] | Per additional settled line [measured] |
| --- | ---: | ---: |
| Bytes, including indexes | (159,744 − 122,880) / 50 = 737.28 | (393,216 − 159,744) / 435 ≈ 536.72 |
| Rows read | 2,450 / 50 = 49 | (14,195 − 2,450) / 435 = 27 |
| Rows written | 1,112 / 50 = 22.24 | (6,767 − 1,112) / 435 = 13 |

D1's `size_after` moves in 4,096-byte database pages, giving about ±82 bytes per accepted page at 50 pages and about ±9 bytes per settled line [estimated: one database page divided by 50 pages or 435 lines].

## Capacity and export risk

- Settled lines = 200,000 × 8.7 = 1,740,000 [estimated: design workload].
- Size = 122,880 + 200,000 × 737.28 + 1,740,000 × (233,472 / 435) = 1,081,466,880 bytes, leaving 8,918,533,120 bytes under the 10 GB cap [estimated: indexed growth from both loads, decimal GB].
- At 200,000 pages, the nightly export uses about 653 of the 1,000 queries allowed per invocation for this change’s tables alone [estimated from 651 table reads at 10,000 rows per query and two job-run writes]. Later tables, including leases and votes, add queries. The launch rehearsal (row 34) must measure the export at full size and decide whether to increase the page size.
- At the query limit, D1 can also refuse the update that records the failure. An empty `outcome` on a started run means failed. No alert monitors that condition.

## Monthly D1 cost in USD

Assume the entire workload arrives in a 30-day month, with 43,200 minute jobs and 30 nightly exports [estimated: configured schedules]. Storage and scheduled reads use the final inventory throughout the month. Workers subscription and R2 charges are separate.

| Monthly quantity | Calculation and result |
| --- | --- |
| Ingestion rows read | 200,000 × 49 + 1,740,000 × 27 = 56,780,000 [estimated: measured ingestion rates] |
| Ingestion rows written | 200,000 × 22.24 + 1,740,000 × 13 = 27,068,000 [estimated: measured ingestion rates] |
| Minute-job rows read at either local load | 43,200 × 69 = 2,980,800 [estimated: local inventory held for the month] |
| Minute-job rows read at projected inventory | 43,200 × 69 × (200,000 / 50) = 11,923,200,000 [estimated: linear scaling of B, including fixed probes] |
| Export rows read | 30 × 1,615 × (200,000 / 50) = 193,800,000 [estimated: linear scaling of B] |
| Scheduled rows written | 43,200 × 4 + 30 × 3 = 172,890 [estimated: first publication and export writes per run] |
| Total rows read | 56,780,000 + 11,923,200,000 + 193,800,000 = 12,173,780,000 [estimated: ingestion and scheduled reads] |
| Total rows written | 27,068,000 + 172,890 = 27,240,890 [estimated: ingestion and scheduled writes] |
| Read charge | max(0, 12,173,780,000 − 25,000,000,000) / 1,000,000 × $0.001 = $0 [estimated: paid-plan read allowance and rate] |
| Write charge | max(0, 27,240,890 − 50,000,000) / 1,000,000 × $1.00 = $0 [estimated: paid-plan write allowance and rate] |
| Storage charge | max(0, 1.08146688 − 5) × $0.75 = $0 [estimated: included GB and GB-month rate] |
| **Monthly D1 usage charge** | **$0** = $0 reads + $0 writes + $0 storage [estimated: full account allowances available] |
