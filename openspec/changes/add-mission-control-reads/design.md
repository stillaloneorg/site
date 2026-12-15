# Design: private aggregate reads for Mission control

Round 1 of review (Astra and Fable, 15 Dec 2026) narrowed the catalogue to v1 = `totals`, `collection-totals`, `hours`,
`queues`, `collections`. `outcomes`, `page-notes`, `publication`, audience and jobs are deferred until their metrics and
incremental semantics are settled. Round 2 (same reviewers) is applied below; where both proposed different fixes for the
same point, Fable's was taken. Round 3 (Astra) cut without adding indexes or migrations: `queues` serves only counts already
in the published minute totals, and `files_eligible` is always null in v1 (both in § Later).

## Files
- `src/mission-control/catalogue.ts`: one map from query name to its SQL or reader, its input rule and its declared output
  (key → type), and the constant `TOTALS_KEYS`. `src/mission-control/reads.ts`: the route, the Access check, the envelope and
  the output validator. No module per query.
- `src/index.tsx`: the route is the first thing registered after `const app = new Hono(...)`, before `indexing`,
  `measurement`, `session` and every other middleware and route.
- Reused: `readTotals` (`src/desk/totals.ts`) gains an optional third argument `{ strict: true }`; without it, existing
  callers behave as today. No other module changes.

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
| `queues` | none | one `readTotals(db, undefined, { strict: true })` over the published row, table `totals`; `firstReadLimit` (`src/desk/leases.ts`); table `projects` (`kind`, `state`) for the open collections | `kind` (`queue`): `queue` (enum), `unit` (enum `pages` \| `lines` \| `documents` \| `flags`), `waiting` (int \| null); `kind` (`stop`): `collection` (id), `lines_waiting`, `limit`, `headroom` (int), `blocked` (0 \| 1) | counts as published by the minute job; `as_of` = `totals.as_of`; no ages | queues in the order below, then stops by collection | 5 min |
| `collections` | `since` (opaque cursor, `^[A-Za-z0-9_-]{1,400}$`) | tables `projects` (`kind`, `state`), `files` (`collection`, `cut_at`), `units` (`collection`, `file`, `text_use`) | `collection` (id), `state` (enum `approved` \| `open` \| `paused` \| null), `files`, `files_cut` (int \| null), `files_eligible` (always null in v1), `cut_by_day` (28 ints \| null), `pages`, `held`, `pages_in_cut_files` (int) | files, pages; `cut_by_day` = files whose current `cut_at` falls on each of the last 28 São Paulo days (UTC−3), oldest first; a recut file counts on its latest cut day | by collection | 30 min |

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
- `queues`: answers like `totals` (`as_of` null → 503; a failed `projects` read → 503); `as_of` = `totals.as_of`.
- `collections`: any failed statement answers 503. `as_of` = the request time (it reads live tables).

### Queues
Counts only, each taken from the minute publication that already exists (`publishTotals`, `src/desk/totals.ts`); the
query never reads `units`, `lines`, `english`, `flags` or `files`, so its cost does not grow with a backlog:
- `first_reads` (pages): the published `pages_unread`.
- `second_reads` (pages): Σ of the published `second_waiting_<family>` over the six families (null if any is null).
- `third_readings` (lines): the published `lines_third_check`.
- `people` (lines): the published `lines_waiting`.
- `english` (documents): the published `english_waiting`.
- `flags` (flags): the published `flags_waiting`.

A key missing from the published row, or a stored null, gives `waiting` null, never 0. Stops: one row per open collection
(`projects` of kind `collection` in state `open`) with `lines_waiting` = the published `lines_waiting:<collection>` (0 when
the key is absent from a present publication: the publication writes it only for collections with such lines),
`limit = firstReadLimit` (174), `headroom = max(0, limit − lines_waiting)`, `blocked = lines_waiting > limit` (first reads
still run at exactly 174). Age buckets, oldest waits and the `cutting` queue are not in v1 (§ Later).

### Collections (slices and cursor)
`collections` reads in slices so each call stays inside the bound. A call reads at most `SLICE` `units` rows (a constant,
25,000, lowered if the measured or projected cost exceeds the bound) in id order after the cursor (none on the first call),
groups them by collection and file, joins `files` once per file and `projects` once per collection.
- First call (no `since`): one row for every collection of kind `collection` in state `approved`, `open` or `paused`, with
  `state`, `files`, `files_cut` and `cut_by_day` from `files`, `files_eligible` null (§ Later), and `pages`, `held`,
  `pages_in_cut_files` = that slice's counts,
  possibly 0. A collection whose units all sort after the first slice (us-bluebook sorts last), or one with files and no
  units yet, still gets its row.
- Later slices: rows only for collections with units in the slice; `state`, `files`, `files_cut`, `files_eligible` and
  `cut_by_day` are null.
- `files_eligible` is always null in v1: counting files with a `readable` page can need every unit of a file with
  unreadable pages, beyond the bound, and `SLICE` cannot fix that. The field stays in the contract.
- `next` encodes the last unit id read; null ends the sweep. The caller sums `pages`, `held` and `pages_in_cut_files` over
  one sweep.

## Measurement bounds
Each call reads at most 50,000 rows and runs within 1 s. In `docs/mission-control-reads-cost.md` SA gives, for every query,
the rows read as a formula of table sizes, evaluated at 153,487 units and 11,141 files (the five approved collections); a
query passes only if that projection is within the bound, otherwise it is redesigned before shipping. `queues` reads the
one `totals` row and the `projects` rows whatever the backlog; a test with 128,000 `read_once` pages (Blue Book open)
shows it reads no `units` row. SA also measures every query with `npx wrangler d1 execute
stillalone-staging --env staging --remote --json --command "<query SQL>"` (`meta.rows_read`, `meta.duration`) and `EXPLAIN
QUERY PLAN`, on staging's own data (never production's), summing all statements of a call, with the first and a
continuation call of `collections` measured separately. SA rebases on `main` and measures again before Fred merges.

## Not in v1
`outcomes`, `page-notes`, `publication`, audience and jobs queries.

## Later
- Queue age buckets and oldest waits for every queue, and the `cutting` queue (uncut files the desk would offer, and those
  it would not): a later change computes them in the minute publication, and `queues` then serves them from it. Bucketing
  at request time is uncapped (128,000 `read_once` pages once Blue Book opens).
- `files_eligible`: a later change adds a partial index on `units(file)` with the `readable` predicate
  (`src/desk/leases.ts`) and fills the field. Until then it is null and the panel shows eligible files not connected.
