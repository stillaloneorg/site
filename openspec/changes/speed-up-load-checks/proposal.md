## Why

In production the loader's two read-only checks HEAD every stored object one at a time, about 0.229 s each [measured: staging batch 4, 62,328 HEADs in 14,271 s]. For Blue Book's 128,733 pages that is about 16.4 h for the opening check (`--ready --pages`, 257,466 HEADs) and about 33 h for `--originals-check` (514,932 HEADs), about 49 h of waiting on the critical path before opening and before the originals are deleted [estimated: `launch-collections-ready.out.md`]. The time is network round trips, not work: the loader is idle while each HEAD travels. Fred approved running these HEADs eight at a time, proposal and build together ("632a", P467).

## What Changes

- **Eight pages at a time.** In `--ready` with `--inventory` or `--pages` (the opening check) and in `--originals-check`, the loader checks up to eight pages at once. A page's own HEADs stay one after another (the scan then `.read`; the four copies), so at most eight requests are in flight.
- **Same results, same order.** Each page's outcome is kept and applied in page order once its turn comes, so every `fail` line, every `404 <key>` line, the final `opening check:` or `originals check:` line and the exit code are exactly what the one-at-a-time run prints for the same bucket.
- **A failed HEAD still fails.** In `--originals-check` a HEAD that errors still prints `fail copy <page><suffix>`. In the opening check a HEAD that errors still stops the run with today's message and no `opening check:` line; no new HEAD starts after the error, the ones in flight finish, and the message is the first error in page order, as today.
- **Expected time:** about 2.1 h for the opening check and 4.1 h for the originals check, about 6 h together instead of 49 h [estimated: the same HEADs, eight in flight, if R2's answer time does not change at that load; to measure on the first production run].

Not built: a `--concurrency` flag (eight is fixed in the script; a flag waits for a run that needs another number), concurrency in `--apply` or the Blue Book batch `--apply` (its HEADs and uploads stay as they are), any retry, any change to `scripts/blue-book.ts` (it sends no HEAD in either check).

## What Fred should know

- **Cost:** unchanged. The same HEADs (R2 Class B) are sent, only sooner.
- **Load on R2:** eight HEADs at once from one Mac, each to a different object; the copies run already keeps two to sixteen pages' uploads in flight on the same bucket. Nothing else changes on the bucket.
- **Approval:** this scope was approved in advance with the build ("632a", P467), so the build follows this proposal without a second gate.

## Capabilities

### Modified Capabilities

- `collection-onboarding` (in `add-collection-onboarding`): the opening check's HEADs run eight pages at a time with the same output.
- `blue-book-images` (in `add-blue-book-images`): the originals check's HEADs run eight pages at a time with the same output.

## Impact

- **Code (in the build):** `scripts/load-scans.ts` only: a small ordered pool, used by `readyStatus` and `originalsCheck`. `head()` and its callers in `--apply` are unchanged.
- **Tests (in the build):** `scripts/load-scans-test.ts` and `scripts/blue-book-test.ts`; `scripts/load-scans-fixtures.ts` gains a hold on HEAD answers so a test can keep requests in flight. Two existing tests that compare HEAD arrival order compare the set instead, since concurrent requests may arrive in any order.
- **Docs (in the build):** `docs/collection-opening.md` and `README.md` say the checks HEAD eight pages at a time.
- **Not touched:** `scripts/blue-book.ts`, the Worker, the database, `wrangler.jsonc`, the index repositories.
