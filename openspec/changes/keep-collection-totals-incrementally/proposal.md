## Why

At 155,374 pages, [the two jobs after migration 0027](../../../docs/d1-size-and-cost.md#document-totals-add-running-totals-pr-2) already use 15.56 billion reads in 30 days, 62% of the 25 billion included. At today's mix, charges start near 250,000 pages.

## What Changes

- **Part A.** Maintain collection sums from `document_totals` for both jobs. Count `pages_translated` starting from English rounds.
- **Part B.** Follow `units_first_read` to three distinct eligible documents per open collection under the brake. Count their pages via `units_document`. Only the Take part display changes on ties. The desk keeps its own choice.

**What was cut** — Per-document first-read counts and minima, changes to unit triggers, a new partial index, empty-row cleanup, the missing-sum prefix check, larger seeds, long-prefix test matrices and rollback rehearsal.

## Capabilities

### Modified Capabilities

- `shared-totals` extends the document counts in `add-running-totals` with collection sums and ordered first-read selection.

## Impact

One migration adds a derived table and triggers on `document_totals`. The readers in `src/desk/totals.ts` and `src/home/counts.ts` keep their schedules, keys and callers.

At one million pages, [estimates to measure](design.md#read-model) are **1.7–1.8 billion reads per month ($0)** for both parts or **41 billion (about $16)** for Part A alone, assuming the full allowance is available.
