# Tasks

## 1. Route and access
- [ ] 1.1 `src/mission-control/reads.ts`: sub-app for `/internal/mission-control/*` with its catch-all `reads.all("*", refuse)` registered last (a mounted sub-app otherwise falls back to the parent's `notFound`); `refuse` calls `notFoundHandler` and sets `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` on the returned Response; mounted first in `src/index.tsx`, before `indexing`, `measurement`, `session` and every other middleware and route.
- [ ] 1.2 RS256 Access verification of `design.md` (production only, three plain vars `MC_ACCESS_TEAM_DOMAIN`, `MC_ACCESS_AUD`, `MC_ACCESS_CLIENT_ID`, key cache, certs fetch with a 3 s timeout, claims, `common_name`); every refusal is the site's 404 with no D1 statement.
- [ ] 1.3 `/internal` in `eligiblePath()`'s left-outs and in `indexingRules`; `test/discoverability.test.ts` gains `/internal` in its ordered `privatePaths` list and the descendant checks; successful reads also set `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`.

## 2. Catalogue
- [ ] 2.1 `src/mission-control/catalogue.ts`: one map and `TOTALS_KEYS`, with `totals` (`readTotals(db, TOTALS_KEYS, { strict: true })`), `collection-totals` (`readCollectionTotals`, `oldest` dropped), `hours` (`readHours(db, at, 744)`, `ledger_id` dropped), `queues` (predicates exported from `src/desk/totals.ts` and used by its `counts`, `pages_unread` from `readTotals`, `hasPair`, `cuttableFile()` with `not_cuttable`, `firstReadLimit`), `collections` (first call with a row for every approved, open and paused collection incl. `files_eligible`; later slices of `SLICE` = 25,000 units with cursor; nullable first-call fields).
- [ ] 2.2 Small exports in the reused modules: the queue predicates in `src/desk/totals.ts`, `cuttableFile(agent)` in `src/desk/cutting.ts` (used by `cuttingChoiceSql`), the optional strict mode of `readTotals`; existing callers unchanged.
- [ ] 2.3 Envelope with `as_of` per query as in `design.md`, 5,000-row server constant, `bad_parameter`, `503 unavailable` (including `as_of` null from `readTotals` and `null` from the two readers), output validator over declared keys and types (nullable fields, 28-int `cut_by_day`).

## 3. Tests (Workers runtime)
- [ ] 3.1 Access: missing configuration, staging, missing or malformed assertion, wrong `alg`, unknown `kid`, certs fetch timing out, bad signature, wrong issuer, wrong audience, expired, wrong `common_name`, method other than GET, an invalid assertion with a session cookie: each answers 404 with zero D1 calls and `noindex, nofollow` and `no-store` headers; a valid assertion with the same cookie succeeds without reading or updating the session; an authorised request writes nothing; an unknown path under the prefix reaches `refuse`.
- [ ] 3.2 Expected-value fixtures for every query: `totals` with an absent row and unreadable JSON (503), a non-numeric present value (503), a missing key and a stored null (null) and genuine zeros; `collection-totals` and `hours` with a failed read (503), an empty table (200, `rows: []`) and stale rows kept with their own timestamps; `queues` at 174 and 175 waiting lines, held pages, unchecked third readings, a file with no readable page and a file returned `unreadable` (both in `not_cuttable`), `first_reads` equal to the published `pages_unread` with null buckets, and empty queues; `collections` over two slices with a held page, a cut and an uncut file, a recut, a collection appearing only in slice two (its first-call row carries metadata and zero counts) and a collection with files and no units.
- [ ] 3.3 Forbidden values inside permitted fields (an email, a URL, a document id in a string field) make the response `503 unavailable`.
- [ ] 3.4 Unknown query → 404; unknown parameter → 400.

## 4. Measure
- [ ] 4.1 `docs/mission-control-reads-cost.md`: rows read per call as a formula of table sizes, evaluated at 153,487 units and 11,141 files, and for `queues` at a large backlog (about 128,000 unread pages); a query over the bound is redesigned before shipping (`SLICE` lowered for `collections`). Then `wrangler d1 execute stillalone-staging --env staging --remote --json` and `EXPLAIN QUERY PLAN` for each query on staging, summing all statements of a call, the first and a continuation call of `collections` separately; each within 50,000 rows read and 1 s. Re-measure after rebasing, before Fred merges.

## 5. Docs
- [ ] 5.1 Invariant 6 in both instruction files: Workers Logs also exclude `/internal/*`. A "Where things live" row: Mission control reads → `src/mission-control/catalogue.ts`, `src/mission-control/reads.ts`, the first block of `src/index.tsx`.
- [ ] 5.2 README and the decision log.
