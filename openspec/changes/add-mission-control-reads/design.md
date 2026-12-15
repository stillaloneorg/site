# Design: private aggregate reads for Mission control

Round 1 of review (Astra and Fable, 15 Dec 2026) narrowed the catalogue to v1 = `totals`, `collection-totals`, `hours`,
`queues`, `collections`. `outcomes`, `page-notes`, `publication`, audience and jobs are deferred until their metrics and
incremental semantics are settled.

## Files
- `src/mission-control/catalogue.ts`: one map from query name to its SQL or reader, its input rule and its declared output
  (key → type). `src/mission-control/reads.ts`: the route, the Access check, the envelope and the output validator. No
  module per query.
- `src/index.tsx`: the route is the first thing registered after `const app = new Hono(...)`, before `indexing`,
  `measurement`, `session` and every other middleware and route.

## Route and middleware order
`app.route("/internal/mission-control", reads)` mounted first. The sub-app answers every method and path under the prefix,
including its own fallback, so nothing under it reaches the consent, session or rate-limit code that reads D1 or sets
cookies. Every refusal answers with the site's `notFoundHandler` (anonymous 404 page; `c.var.person` is unset because
`session` never ran) and runs zero D1 statements. `/internal` joins the left-outs of `eligiblePath()`
(`src/tracking/consent.tsx`, `underneath`) and `indexingRules` (`src/discovery/indexing.ts`, `{ path: "/internal", below:
true, indexing: "noindex" }`); the route also sets `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` itself,
because the `indexing` middleware runs after it.

## Access verification (RS256, fail closed)
Three plain vars, set only in production's `vars` in `wrangler.jsonc`: `MC_ACCESS_TEAM_DOMAIN`
(`https://<team>.cloudflareaccess.com`), `MC_ACCESS_AUD` (the `mission-control-reads` application's audience tag),
`MC_ACCESS_CLIENT_ID` (the service token's client id). Staging sets none, so staging always answers 404. The Access
application has one service-token-only policy. A request passes only when every step holds; otherwise 404:
1. `ENVIRONMENT = production`, the three vars non-empty, method `GET`.
2. `Cf-Access-Jwt-Assertion` present, three base64url parts, header `alg = RS256` with a `kid`.
3. The key with that `kid` from `<MC_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs`, kept in module memory for 10 minutes and
   refetched once on an unknown `kid`; a failed fetch refuses.
4. Signature verified with `crypto.subtle` (RSASSA-PKCS1-v1_5, SHA-256).
5. Claims: `iss = MC_ACCESS_TEAM_DOMAIN`; `aud` contains `MC_ACCESS_AUD`; `exp > now`; `nbf` and `iat ≤ now + 60 s`;
   `common_name = MC_ACCESS_CLIENT_ID`.
A request with a session cookie is treated the same; the cookie is never read.

## Envelope
`200 {query, as_of, rows, next}`: `query` the catalogue name; `as_of` unix seconds of the data read; `rows` an array of the
query's declared rows; `next` an opaque cursor string or null. At most 5,000 rows a response (server constant); no caller
`limit`. Any query parameter other than `since` on `collections` answers `400 {error: "bad_parameter"}`. A failed read answers
`503 {query, as_of: null, rows: [], next: null, error: "unavailable"}`. A null inside a successful read stays null, never 0.
Before sending, the validator checks every row against the declared keys and types: numbers are integers ≥ 0 or null;
strings are a collection id (`^[a-z0-9][a-z0-9-]{0,63}$`), an enum below, or the cursor; any other value makes the response
`503 unavailable`. No query returns an email, a handle, a key, a link, page text, a document id, a model name, raw JSON, a
lease reference or an internal helper name.

## Catalogue v1
| Query | Input | Reuses | Rows: field (type) | Units and windows | Ordering | Poll |
|---|---|---|---|---|---|---|
| `totals` | none | `readTotals(db, TOTALS_KEYS)` (`src/desk/totals.ts`), table `totals` | `key` (enum `TOTALS_KEYS`), `value` (int \| null) | as published by the minute job; `as_of` = `totals.as_of` | by key | 5 min |
| `collection-totals` | none | `readCollectionTotals(db, at)` (`src/home/counts.ts`), table `collection_totals` | `collection` (id), `as_of` (int), `pages_known`, `pages_read_once`, `pages_read_twice`, `pages_settled`, `pages_to_read`, `pages_translated`, `lines_open`, `lines_waiting`, `pages_scan_shown`, `documents_known`, `documents_finished` (int), `second_claude`, `second_gpt`, `second_gemini`, `second_grok`, `second_muse`, `second_other` (int, from `second_by_family`); `oldest` omitted | pages, lines, documents; rows written every fifth minute | by collection | 5 min |
| `hours` | none | `readHours(db, at, 744)` (`src/home/counts.ts`), table `hours` | `hour` (int, unix start), `pages`, `decisions` (int), `lines_waiting`, `agents_24h`, `snap_at` (int \| null); `ledger_id` omitted | the retained 31 days (≤ 744 rows); the caller replaces its copy by hour, since `recordHours()` updates earlier hours | by hour ascending | 30 min |
| `queues` | none | predicates of `src/desk/totals.ts` and `hasPair` (`src/desk/settle.ts`), `firstReadLimit` (`src/desk/leases.ts`); tables `files`, `units`, `lines`, `english`, `flags`, `projects` | `kind` (`queue`): `queue` (enum), `unit` (enum `files` \| `pages` \| `lines` \| `documents` \| `flags`), `waiting`, `lt_1h`, `h1_6`, `h6_24`, `d1_3`, `ge_3d` (int), `oldest_wait_s` (int \| null); `kind` (`stop`): `collection` (id), `lines_waiting`, `limit`, `headroom` (int), `blocked` (0 \| 1) | age = `as_of` − origin, half-open buckets [0, 1 h), [1 h, 6 h), [6 h, 24 h), [1 d, 3 d), [3 d, ∞) | queues in the order below, then stops by collection | 5 min |
| `collections` | `since` (opaque cursor, `^[A-Za-z0-9_-]{1,400}$`) | tables `projects` (`kind`, `state`), `files` (`collection`, `cut_at`), `units` (`collection`, `file`, `text_use`) | `collection` (id), `state` (enum `approved` \| `open` \| `paused`), `files`, `files_cut` (int \| null), `cut_by_day` (28 ints \| null), `pages`, `held`, `pages_in_cut_files` (int) | files, pages; `cut_by_day` = files whose current `cut_at` falls on each of the last 28 São Paulo days (UTC−3), oldest first; a recut file counts on its latest cut day | by collection | 30 min |

`TOTALS_KEYS`: `pages_known`, `pages_read_once`, `pages_read_twice`, `pages_unread`, `lines_waiting`, `lines_third_check`,
`lines_settled_today`, `documents_known`, `documents_finished`, `collections_open`, `english_waiting`,
`english_oldest_wait`, `flags_waiting`, `flags_oldest_wait`, `agents_24h`, `volunteers`, `second_waiting_day`, and for each
family `claude`, `gpt`, `gemini`, `grok`, `muse`, `other`: `second_waiting_<family>`, `second_oldest_wait_<family>`,
`second_mean_wait_<family>`. `readTotals` returns exactly these keys, null where the stored row lacks one.

Queues (all exclude pages with `text_use = 'held'`; origin in brackets):
`cutting` files with `cut_at IS NULL` in approved and open collections [`files.opened_at`] · `first_reads` pages
`not_started`, `text_use = 'publish'`, `scan_use <> 'none'`, file cut, open collection [`units.opened_at`] · `second_reads`
pages `read_once` [`units.a_at`] · `third_readings` lines open, `third IS NULL`, `hasPair` [`lines.opened_at`] · `people`
lines open, `third IS NOT NULL` [`lines.opened_at`] · `english` rounds with `ready_at IS NULL` [`english.opened_at`] ·
`flags` open with `third IS NOT NULL` [`flags.opened_at`]. The predicates are the ones `src/desk/totals.ts` publishes, shared
rather than copied, so `waiting` equals the published figure read at the same instant. An empty queue is a row with zeros and
`oldest_wait_s` null. Stops: one row per open collection with `lines_waiting` = open lines with `third IS NOT NULL` on pages
not held, `limit = firstReadLimit` (174), `headroom = max(0, limit − lines_waiting)`, `blocked = lines_waiting > limit` (first
reads still run at exactly 174).

`collections` reads in slices so each call stays inside the bound: a call reads at most 25,000 `units` rows in id order after
the cursor (none on the first call), groups them by collection and file, joins `files` once per file and `projects` once per
collection, and returns per collection the slice's `pages`, `held` and `pages_in_cut_files`. The first call (no `since`) also
carries `state`, `files`, `files_cut` and `cut_by_day` from `files`; later slices carry them null. `next` encodes the last unit
id read; null ends the sweep. The caller sums `pages`, `held` and `pages_in_cut_files` over one sweep. Collections of kind
`collection` in state `approved`, `open` or `paused` only.

## Measurement bounds
Each call reads at most 50,000 rows and runs within 1 s. SA measures every query with `npx wrangler d1 execute
stillalone-staging --env staging --remote --json --command "<query SQL>"` (`meta.rows_read`, `meta.duration`) and `EXPLAIN
QUERY PLAN`, on staging's own data (never production's), and records the figures in `docs/mission-control-reads-cost.md`. A
query over its bound is not shipped. SA rebases on `main` and measures again before Fred merges.

## Not in v1
`outcomes`, `page-notes`, `publication`, audience and jobs queries.
