# Tasks

## 1. Route and access
- [ ] 1.1 `src/mission-control/reads.ts`: sub-app for `/internal/mission-control/*` with its own fallback; mounted first in `src/index.tsx`, before `indexing`, `measurement`, `session` and every other middleware and route.
- [ ] 1.2 RS256 Access verification of `design.md` (production only, three plain vars `MC_ACCESS_TEAM_DOMAIN`, `MC_ACCESS_AUD`, `MC_ACCESS_CLIENT_ID`, key cache, claims, `common_name`); every refusal is the site's 404 with no D1 statement.
- [ ] 1.3 `/internal` in `eligiblePath()`'s left-outs and in `indexingRules`; the route sets `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`.

## 2. Catalogue
- [ ] 2.1 `src/mission-control/catalogue.ts`: one map with `totals` (`readTotals` with `TOTALS_KEYS`), `collection-totals` (`readCollectionTotals`, `oldest` dropped), `hours` (`readHours(db, at, 744)`, `ledger_id` dropped), `queues` (shared predicates of `src/desk/totals.ts`, `hasPair`, `firstReadLimit`), `collections` (slices of 25,000 units with cursor).
- [ ] 2.2 Envelope, 5,000-row server constant, `bad_parameter`, `503 unavailable`, output validator over declared keys and types.

## 3. Tests (Workers runtime)
- [ ] 3.1 Access: missing configuration, staging, missing or malformed assertion, wrong `alg`, unknown `kid`, bad signature, wrong issuer, wrong audience, expired, wrong `common_name`, method other than GET, a request carrying a session cookie: each answers 404 with zero D1 calls; an authorised request writes nothing.
- [ ] 3.2 Expected-value fixtures for every query: `totals` with missing, malformed and genuine zero values; `collection-totals` and `hours` missing, malformed and stale rows; `queues` at 174 and 175 waiting lines, held pages, unchecked third readings and empty queues; `collections` over two slices with a held page, a cut and an uncut file and a recut.
- [ ] 3.3 Forbidden values inside permitted fields (an email, a URL, a document id in a string field) make the response `503 unavailable`.
- [ ] 3.4 Unknown query → 404; unknown parameter → 400.

## 4. Measure
- [ ] 4.1 `wrangler d1 execute stillalone-staging --env staging --remote --json` and `EXPLAIN QUERY PLAN` for each query; each within 50,000 rows read and 1 s; write `docs/mission-control-reads-cost.md`. Re-measure after rebasing, before Fred merges.

## 5. Docs
- [ ] 5.1 Invariant 6 in both instruction files: Workers Logs also exclude `/internal/*`. A "Where things live" row: Mission control reads → `src/mission-control/catalogue.ts`, `src/mission-control/reads.ts`, the first block of `src/index.tsx`.
- [ ] 5.2 README and the decision log.
