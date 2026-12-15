# Add private aggregate reads for Mission control

## Why
Mission control, Fred's private panel (repository `stillaloneorg/mission-control`), needs production figures: queue counts,
the desk's flow, published totals and each collection's progress. D1 has no read-only binding, so the panel must never hold
production database credentials (decision 719a). The site already computes most of these figures; it should hand them out
as aggregates through one private, read-only endpoint. Page notes, introduced in v28 of `agents.txt`, wait for a later
change.

## What changes
- `GET /internal/mission-control/<query>`: a fixed catalogue of read-only aggregate queries in one map
  (`src/mission-control/catalogue.ts`) served by `src/mission-control/reads.ts`. Unknown query names answer 404.
- Catalogue v1: `totals`, `collection-totals`, `hours`, `queues` (counts only, from the published minute totals, with their
  `as_of`), `collections` (approved, open and paused collections: state, files, files cut, pages, pages in cut files, held,
  files cut per day for 28 days; `files_eligible` in the contract, always null in v1). Exact inputs, fields, types,
  sources, ordering, cursor, failure behaviour and polling are in `design.md`.
- One envelope `{query, as_of, rows, next}`, at most 5,000 rows by a server constant, no caller limit; declared output keys
  and types checked before sending; a failed read answers `503 unavailable`, never zeros.
- Access: full RS256 verification of `Cf-Access-Jwt-Assertion` against the team's keys, issuer, audience, lifetime and the
  service token's client id, from three plain vars set only in production; fail closed; staging sets none.
- The route is mounted before the session, consent and rate-limit middleware; a refusal is the site's 404 and runs no D1
  statement. `/internal` joins `eligiblePath()`'s left-outs and `indexingRules`; Workers Logs exclude `/internal/*`
  (invariant 6).
- Bound: at most 50,000 rows read and 1 s per call, projected from table sizes at 153,487 units and 11,141 files and
  measured on staging.
- One small change in a reused module: an optional strict mode of `readTotals`; existing callers unchanged.

## Not in this change
`outcomes`, `page-notes`, `publication`, audience and jobs queries, until their metrics and incremental semantics are settled.
Later, each in its own change: queue age buckets, oldest waits and the `cutting` queue, computed in the minute publication
(bucketing at request time is uncapped once Blue Book opens); `files_eligible`, with a partial index on `units(file)` with
the `readable` predicate. This change adds no index and no migration.

## Impact
- Site only; no schema change; no change to any public page or to the desk's behaviour.
- Deploys only after C9 and the launch (Fred's order of 15 Dec 2026: the rehearsed production is what launches). SA rebases
  and re-measures before Fred merges.
- Cost: per 30 minutes, six calls each of `totals`, `collection-totals` and `queues`, one of `hours` and one sweep of
  `collections`, each call within the bound; measured in task 4.
