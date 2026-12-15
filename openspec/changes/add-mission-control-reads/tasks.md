# Tasks

## 1. Route and access
- [ ] 1.1 `src/mission-control/reads.ts`: route `GET /internal/mission-control/:query`, Access JWT check (audience from an environment variable `MC_ACCESS_AUD`), 404 otherwise.
- [ ] 1.2 Exclude `/internal/*` from Workers Logs and analytics loaders; `X-Robots-Tag: noindex, nofollow`; `Cache-Control: no-store`.

## 2. Catalogue
- [ ] 2.1 One module per query with its SQL, parameter bounds and output schema: totals, collection-totals, hours, queues, outcomes, page-notes, publication.
- [ ] 2.2 Privacy guard test: no output field matches an email, a handle column, a key, a URL or page text.

## 3. Tests
- [ ] 3.1 HTTP tests in the Workers runtime: no token → 404; wrong audience → 404; unknown query → 404; each query on fixtures returns its schema.
- [ ] 3.2 Page-notes aggregation on fixtures with known counts (two models, three files, one pending page).

## 4. Measure
- [ ] 4.1 Rows read per query on a staging copy with realistic volume; write `docs/mission-control-reads-cost.md`.

## 5. Docs
- [ ] 5.1 README, both instruction files and the decision log.
