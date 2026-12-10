## Why

A Blue Book list batch's `--apply` HEADs each listed page's four stored copies one at a time, about 0.229 s each [measured: staging batch 4, 62,328 HEADs in 14,271 s, about 4 h of the batch]. The time is round trips: the loader is idle while each HEAD travels. `speed-up-load-checks` (#197) already runs the opening and originals checks eight pages at a time with identical output. Fred approved the same for listing, proposal and build together ("639b", P472).

## What Changes

- **Eight pages at a time.** In the list batch's `--apply` (`--pages … --copies-record … --batch N --apply`), the stored-digest check runs up to eight pages at once with the same ordered pool as the two checks. A page's four HEADs stay one after another, so at most eight requests are in flight.
- **Same output, same order.** The lists written, every printed line and the exit code are those of the one-at-a-time run. A digest that differs or a HEAD that errors still stops the batch before any list is written; no new page starts after it, the pages in flight finish, and the message is that of the first such page in page order, as today.
- **Expected time:** batch 4's 14,271 s of HEADs would take about an eighth, about 30 min [estimated: the same HEADs, eight in flight, if R2's answer time does not change at that load; to measure on the next batch].

Not built: concurrency in the PDF loader's `--apply` (`displayCopies` and `applyPlans`: their HEADs interleave with uploads and they are not on Blue Book's path), any change to PUT uploads, a `--concurrency` flag, any retry. The dry run and `scripts/blue-book.ts` send no HEAD while listing, so they are unchanged.

## What Fred should know

- **Cost:** unchanged. The same HEADs (R2 Class B) are sent, only sooner.
- **Load on R2:** eight HEADs at once from one Mac, as the two checks already do.
- **Approval:** approved in advance with the build ("639b", P472); the build follows this proposal without a second gate.

## Capabilities

### Modified Capabilities

- `blue-book-images` (in `add-blue-book-images`): a list batch's `--apply` checks its stored digests eight pages at a time with the same output.

## Impact

- **Code (in the build):** `scripts/load-scans.ts` only: `recordLists` uses the existing `inOrder` pool.
- **Tests (in the build):** `scripts/blue-book-test.ts`, with the existing `holdHeads` fixture.
- **Docs (in the build):** `docs/collection-opening.md` and `README.md`.
- **Not touched:** `scripts/blue-book.ts`, the Worker, the database, `wrangler.jsonc`, the index repositories.
