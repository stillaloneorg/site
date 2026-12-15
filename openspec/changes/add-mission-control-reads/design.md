# Design: private aggregate reads for Mission control

Round 1 of review (Astra and Fable, 15 Dec 2026) narrowed the catalogue to v1 = `totals`, `collection-totals`, `hours`,
`queues`, `collections`. `outcomes`, `page-notes`, `publication`, audience and jobs are deferred until their metrics and
incremental semantics are settled. Round 2 (same reviewers) is applied below; where both proposed different fixes for the
same point, Fable's was taken.

## Files
- `src/mission-control/catalogue.ts`: one map from query name to its SQL or reader, its input rule and its declared output
  (key → type), and the constant `TOTALS_KEYS`. `src/mission-control/reads.ts`: the route, the Access check, the envelope and
  the output validator. No module per query.
- `src/index.tsx`: the route is the first thing registered after `const app = new Hono(...)`, before `indexing`,
  `measurement`, `session` and every other middleware and route.
- Reused, with two small exports added: `src/desk/totals.ts` exports the predicates its `counts` use for the shared queues
  (below), and `counts` uses the exported strings, so they are shared rather than copied; `src/desk/cutting.ts` exports the
  file predicate of `cuttingChoiceSql` as `cuttableFile(agent)`: with the choosing agent it is today's predicate unchanged
  (used by `cuttingChoiceSql`); without one, its return check covers a return by any agent (used by the `cutting` queue). `readTotals`
  gains an optional third argument `{ strict: true }`; without it, existing callers behave as today.

## Route and middleware order
`app.route("/internal/mission-control", reads)` is mounted first. A sub-app mounted with `app.route` falls back to the
parent's `notFound`, so `reads` registers its own catch-all last: `reads.all("*", refuse)`. Every refusal, including that
catch-all, calls the site's `notFoundHandler` (anonymous 404 page; `c.var.person` is unset because `session` never ran) and
runs zero D1 statements. `staticPage` (`src/pages/page.tsx`) clears existing headers when it renders the 404, so `refuse` sets
`X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store` on the Response `notFoundHandler` returns; successful reads set
the same two headers. Nothing under the prefix reaches the consent, session or rate-limit code that reads D1 or sets
cookies. `/internal` joins the left-outs of `eligiblePath()` (`src/tracking/consent.tsx`, `underneath`) and `indexingRules`
(`src/discovery/indexing.ts`, `{ path: "/internal", below: true, indexing: "noindex" }`); the ordered `privatePaths` list in
`test/discoverability.test.ts` gains `/internal` at its rule's position, with the descendant checks (`/internal/child`
noindex, `/internal-help` not).

## Access verification (RS256, fail closed)
Three plain vars, set only in production's `vars` in `wrangler.jsonc`: `MC_ACCESS_TEAM_DOMAIN`
(`https://<team>.cloudflareaccess.com`), `MC_ACCESS_AUD` (the `mission-control-reads` application's audience tag),
`MC_ACCESS_CLIENT_ID` (the service token's client id). Staging sets none, so staging always answers 404. The Access
application has one service-token-only policy. A request passes only when every step holds; otherwise 404:
1. `ENVIRONMENT = production`, the three vars non-empty, method `GET`.
2. `Cf-Access-Jwt-Assertion` present, three base64url parts, header `alg = RS256` with a `kid`.
3. The key with that `kid` from `<MC_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs`, kept in module memory for 10 minutes and
   refetched once on an unknown `kid`. The fetch has a 3 s timeout; a failed or timed-out fetch refuses (404).
4. Signature verified with `crypto.subtle` (RSASSA-PKCS1-v1_5, SHA-256).
5. Claims: `iss = MC_ACCESS_TEAM_DOMAIN`; `aud` contains `MC_ACCESS_AUD`; `exp > now`; `nbf` and `iat ≤ now + 60 s`;
   `common_name = MC_ACCESS_CLIENT_ID`.

The session cookie is never read: an invalid assertion with a session cookie answers 404 with zero D1 statements; a valid
assertion with the same cookie succeeds without reading or updating the session (`sessions.last_seen` unchanged).

## Envelope
`200 {query, as_of, rows, next}`: `query` the catalogue name; `as_of` unix seconds of the data read (per query below);
`rows` an array of the query's declared rows; `next` an opaque cursor string or null. At most 5,000 rows a response (server
constant); no caller `limit`. Any query parameter other than `since` on `collections` answers `400 {error: "bad_parameter"}`.
A failed read answers `503 {query, as_of: null, rows: [], next: null, error: "unavailable"}`. A null inside a successful read
stays null, never 0. Before sending, the validator checks every row against the declared keys and types: numbers are
integers ≥ 0, or null where the type allows null; `cut_by_day` is an array of 28 such integers or null; strings are a
collection id (`^[a-z0-9][a-z0-9-]{0,63}$`), an enum below, or the cursor; any other value makes the response
`503 unavailable`. No query returns an email, a handle, a key, a link, page text, a document id, a model name, raw JSON, a
lease reference or an internal helper name.

## Catalogue v1
| Query | Input | Reuses | Rows: field (type) | Units and windows | Ordering | Poll |
|---|---|---|---|---|---|---|
| `totals` | none | `readTotals(db, TOTALS_KEYS, { strict: true })` (`src/desk/totals.ts`), table `totals` | `key` (enum `TOTALS_KEYS`), `value` (int \| null) | as published by the minute job; `as_of` = `totals.as_of` | by key | 5 min |
| `collection-totals` | none | `readCollectionTotals(db, at)` (`src/home/counts.ts`), table `collection_totals` | `collection` (id), `as_of` (int), `pages_known`, `pages_read_once`, `pages_read_twice`, `pages_settled`, `pages_to_read`, `pages_translated`, `lines_open`, `lines_waiting`, `pages_scan_shown`, `documents_known`, `documents_finished` (int), `second_claude`, `second_gpt`, `second_gemini`, `second_grok`, `second_muse`, `second_other` (int, from `second_by_family`); `oldest` omitted | pages, lines, documents; rows written every fifth minute | by collection | 5 min |
| `hours` | none | `readHours(db, at, 744)` (`src/home/counts.ts`), table `hours` | `hour` (int, unix start), `pages`, `decisions` (int), `lines_waiting`, `agents_24h`, `snap_at` (int \| null); `ledger_id` omitted | the retained 31 days (≤ 744 rows); the caller replaces its copy by hour, since `recordHours()` updates earlier hours | by hour ascending | 30 min |
| `queues` | none | `readTotals` (`pages_unread`), the predicates exported from `src/desk/totals.ts`, `hasPair` (`src/desk/settle.ts`), `cuttableFile` (`src/desk/cutting.ts`), `readable` and `firstReadLimit` (`src/desk/leases.ts`); tables `files`, `units`, `lines`, `english`, `flags`, `projects`, `leases`, `events` | `kind` (`queue`): `queue` (enum), `unit` (enum `files` \| `pages` \| `lines` \| `documents` \| `flags`), `waiting` (int), `not_cuttable` (int \| null), `lt_1h`, `h1_6`, `h6_24`, `d1_3`, `ge_3d` (int \| null), `oldest_wait_s` (int \| null); `kind` (`stop`): `collection` (id), `lines_waiting`, `limit`, `headroom` (int), `blocked` (0 \| 1) | age = `as_of` − origin, half-open buckets [0, 1 h), [1 h, 6 h), [6 h, 24 h), [1 d, 3 d), [3 d, ∞) | queues in the order below, then stops by collection | 5 min |
| `collections` | `since` (opaque cursor, `^[A-Za-z0-9_-]{1,400}$`) | tables `projects` (`kind`, `state`), `files` (`collection`, `cut_at`), `units` (`collection`, `file`, `text_use`, `scan_use`, `holder_url`); `readable` (`src/desk/leases.ts`) | `collection` (id), `state` (enum `approved` \| `open` \| `paused` \| null), `files`, `files_cut`, `files_eligible` (int \| null), `cut_by_day` (28 ints \| null), `pages`, `held`, `pages_in_cut_files` (int) | files, pages; `cut_by_day` = files whose current `cut_at` falls on each of the last 28 São Paulo days (UTC−3), oldest first; a recut file counts on its latest cut day | by collection | 30 min |

`TOTALS_KEYS` (defined in `src/mission-control/catalogue.ts`): `pages_known`, `pages_read_once`, `pages_read_twice`,
`pages_unread`, `lines_waiting`, `lines_third_check`, `lines_settled_today`, `documents_known`, `documents_finished`,
`collections_open`, `english_waiting`, `english_oldest_wait`, `flags_waiting`, `flags_oldest_wait`, `agents_24h`,
`volunteers`, `second_waiting_day`, and for each family `claude`, `gpt`, `gemini`, `grok`, `muse`, `other`:
`second_waiting_<family>`, `second_oldest_wait_<family>`, `second_mean_wait_<family>`.

### Failure and freshness per query
- `totals`: `readTotals` swallows a failed query and unreadable JSON and returns `as_of: null`; `as_of` null (failed read,
  absent or unreadable publication) answers `503 unavailable`, the same as `null` from `readCollectionTotals` and
  `readHours`. In strict mode a present key whose value is neither a number nor null fails the read (503); a key missing
  from the stored row and a stored null stay `null`.
- `collection-totals` and `hours`: the reader returning `null` (failed query or unreadable JSON) answers 503. An empty table
  is a successful read: `200` with `rows: []` and `as_of` = the request time. Otherwise `as_of` = the newest row's `as_of`
  (`collection-totals`) or the newest `hour` (`hours`). Stale rows stay visible with their own timestamps (`as_of` per
  collection row, `hour` per hour row); the site never filters by age, the panel judges staleness.
- `queues` and `collections`: any failed statement answers 503. `as_of` = the request time (they read live tables).

### Queues
Shared with a published figure (the predicate is exported from `src/desk/totals.ts` and used by both `counts` and this
query, with the same outer filter `counts` applies: page not held, collection not `draft` or `approved`):
- `first_reads` (pages): `waiting` = the published `pages_unread` read through `readTotals` (pages `not_started` or
  `read_once`, `text_use = 'publish'`, `scan_use <> 'none'`, in open collections, uncut files included). The five buckets and
  `oldest_wait_s` are null: the age of an unread page is its list-sync date, not a wait, and bucketing every unread page is
  O(unread pages).
- `second_reads` (pages): Σ of the published `second_waiting_<family>` predicates (`state = 'read_once'`) [origin
  `units.a_at`].
- `third_readings` (lines): the published `lines_third_check` predicate (open, `third IS NULL`, page not held, `hasPair`)
  [`lines.opened_at`].
- `people` (lines): the published `lines_waiting` predicate (open, `third IS NOT NULL`, page not held) [`lines.opened_at`].
- `english` (documents): the published `english_waiting` predicate (`ready_at IS NULL`, no held page in the document)
  [`english.opened_at`].
- `flags` (flags): the published `flags_waiting` predicate (open, `third IS NOT NULL`, no held page in the round's document)
  [`flags.opened_at`].

For these six, `waiting` equals the published figure computed at the same instant (for `first_reads`, the published value
itself). Not published:
- `cutting` (files): uncut files in approved and open collections that satisfy `cuttableFile()` (`cut_at IS NULL`, at least
  one `readable` page, not returned `unreadable` or `out_of_time` by any agent) [`files.opened_at`]. `not_cuttable` = the
  other uncut files in those collections, so files the desk will never offer do not sit in the queue with a growing age.
  `not_cuttable` is null on every other queue row.

An empty queue is a row with zeros and `oldest_wait_s` null. Stops: one row per open collection with `lines_waiting` = open
lines with `third IS NOT NULL` on pages not held, `limit = firstReadLimit` (174), `headroom = max(0, limit − lines_waiting)`,
`blocked = lines_waiting > limit` (first reads still run at exactly 174).

### Collections (slices and cursor)
`collections` reads in slices so each call stays inside the bound. A call reads at most `SLICE` `units` rows (a constant,
25,000, lowered if the measured or projected cost exceeds the bound) in id order after the cursor (none on the first call),
groups them by collection and file, joins `files` once per file and `projects` once per collection.
- First call (no `since`): one row for every collection of kind `collection` in state `approved`, `open` or `paused`, with
  `state`, `files`, `files_cut`, `files_eligible` (files with at least one page matching `readable`, the test the cutting
  choice uses) and `cut_by_day` from `files` and `units`, and `pages`, `held`, `pages_in_cut_files` = that slice's counts,
  possibly 0. A collection whose units all sort after the first slice (us-bluebook sorts last), or one with files and no
  units yet, still gets its row.
- Later slices: rows only for collections with units in the slice; `state`, `files`, `files_cut`, `files_eligible` and
  `cut_by_day` are null.
- `next` encodes the last unit id read; null ends the sweep. The caller sums `pages`, `held` and `pages_in_cut_files` over
  one sweep.

## Measurement bounds
Each call reads at most 50,000 rows and runs within 1 s. In `docs/mission-control-reads-cost.md` SA gives, for every query,
the rows read as a formula of table sizes, evaluated at 153,487 units and 11,141 files (the five approved collections) and,
for `queues`, at a large backlog (Blue Book open: about 128,000 unread pages); a query passes only if that projection is
within the bound, otherwise it is redesigned before shipping. SA also measures every query with `npx wrangler d1 execute
stillalone-staging --env staging --remote --json --command "<query SQL>"` (`meta.rows_read`, `meta.duration`) and `EXPLAIN
QUERY PLAN`, on staging's own data (never production's), summing all statements of a call, with the first and a
continuation call of `collections` measured separately. SA rebases on `main` and measures again before Fred merges.

## Not in v1
`outcomes`, `page-notes`, `publication`, audience and jobs queries; age buckets and oldest wait for `first_reads`.
