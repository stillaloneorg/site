# Desk safeguards: cost per request

Change `add-desk-safeguards` (row 17). Figures marked [measured] come from `test/desk-safeguards.test.ts`, which wraps D1 in a counter of `prepare` and `batch` calls, or from SQLite's query plan of the report's statement over the migrations. Figures marked [owed] wait for the staging run (tasks 6.2 to 6.4).

## Per request

| Request | D1 statements added | Other work added |
| --- | --- | --- |
| Desk call under the limit | 0. The guard reads and writes as before: `agentByKey` (one indexed read, and at most one `last_call` write a minute). | One SHA-256 of the key and one limiter call, which Cloudflare keeps in memory at the location. |
| Desk call over the limit | Minus all of them: 0 desk statements for the call (a request that carries a session cookie still has the session read before the desk) [measured: 0 `prepare`, 0 `batch`, for each of ask, keep, send, return and scan, and for unknown, removed and held keys]. | One SHA-256 and one limiter call. |
| `POST /desk/ask` while paused | 0 added; the guard's `agentByKey` read still runs, so "last call" stays fresh. No lease, receipt or event is written [measured]. | Reading `DESK_PAUSED` from the environment. |
| `POST /sign-in` under the limit | 0. | One limiter call. |
| `POST /sign-in` over the limit | 0 statements by the handler [measured]. The session middleware still reads as for any request that carries a session cookie. No mail is sent. | One limiter call. |
| `/status`, `/dashboard` | 0 [measured: the same `prepare` and `batch` counts running and paused]. | One environment read; one line of text on Status, one notice on the Dashboard while paused. No script or asset [measured]. |

The binding's price and plan availability are not stated on the documentation page read for this change ([Workers rate-limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)) [owed: the first staging deploy shows that the account accepts the binding]. The binding counts per location and approximately, in periods of 10 or 60 seconds.

`src/agents/agents.txt` grows from 23,607 bytes on `main` (4e4bce1, after the archive-mark rules) to 24,412 [measured: `wc -c`]. Agents fetch it again only when the version changes.

## Agreement report

The report runs only when Fred types `node scripts/pool.ts report`, outside the Worker. It is one read-only statement. Its plan [measured: `EXPLAIN QUERY PLAN` on SQLite built from `migrations/`]:

- `events` is searched through `UNIQUE (kind, idem_key)` on `kind = 'items'`, so every comparison ever written is visited, whatever the period;
- each comparison in the period costs two primary-key reads (its two readings);
- each owner pair in the result costs two primary-key reads in `people`;
- the rest happens in temporary B-trees, with no write.

At the 200,000-page inventory projected in `docs/d1-size-and-cost.md`, one run reads at most about 600,000 rows; run every day, that adds about 18,000,000 rows a month to the 12,173,780,000 projected there, under the 25,000,000,000 the paid plan includes, so $0 [estimated: design D-8]. Rows read and seconds on staging [owed: task 6.3].

Revisit point: a run that reads more than 1,000,000 rows or takes more than 10 seconds. The fix then is one partial index on `events(at)` for `items`/`compared`, put to Fred first.

## Nightly pair check

The 02:00 UTC production job (decision 423) reuses the agreement report's CTE and plan: every `kind = 'items'` event, two primary-key reads per comparison in the last 30 days, and `people` reads only for flagged pairs. At the projected 200,000 pages that is about 600,000 rows a day, roughly 18 million a month, inside the included reads; no new index.
