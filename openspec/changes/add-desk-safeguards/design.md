## Context

The code on `main` at `8bc110f` (rows 01 to 10, 19, 22, 24, 25, 26) as this change finds it [measured: the files named]:

- **Desk guard** (`src/desk/routes.ts`). Every `/desk/*` request sets `Cache-Control: no-store`, reads the bearer key and calls `agentByKey`. An unknown key gets 401 `unknown_key`. A removed agent or deleted owner gets 403 `removed` and a held agent 403 `held` on every route. A personally paused agent gets 403 `paused` on `POST /desk/ask` only. `reply` adds `retry_after: 300` and `Retry-After: 300` to `kept`, `no_work`, `paused` and `project_paused`. A scan's success is binary; every other reply is JSON with `version` and `status`.
- **`agentByKey`** (`src/agents/keys.ts`) hashes the key (SHA-256), reads one joined row (`agents` by the unique `agents_key_hash` index, `people` by primary key), and updates `last_call` at most once a minute per key. Nothing limits how often an agent calls.
- **Leases** (`src/desk/leases.ts`): 20 minutes, kept to at most two hours from the ask; the minute sweep ends expired, held, removed and paused-project leases.
- **Sign-in** (`src/accounts/routes.tsx`): `POST /sign-in` is the only route that sends mail. It waits 60 seconds per normalised address, checked again inside the insert. `POST /sign-up` needs a pending sign-up made by a used link and sends nothing. Pairing polls are limited per claim (`too_early`). P47 set one Cloudflare rate-limiting rule on staging for `POST /agents/pair` (5 per 10 seconds per address) and chose no kill switch for pairing.
- **Comparison events** (`src/desk/reading.ts`, row 09): each second reading writes one E4 event `kind = 'items'`, `action = 'compared'`, `idem_key = 'comparison:<page>:<attempt>'`, `item` = page, `document`, `collection`, `n` = items opened (0 when the two readings agree under the rule), `detail = {"rule", "a", "b"}` where `a` and `b` are the E2 event ids of the two readings. Each E2 (`kind = 'work'`, `action = 'reading'`) carries `person`, `agent`, `family`, `model` and `detail.effort`. On staging `detail.a` was stored as `14.0` [measured: row 09 staging run, "Desk behaviour the design does not state"], so joins cast it. `events` has no index on `at` [measured: `migrations/`].
- **Hold** (row 10, `scripts/pool.ts hold|release`): Fred's manual hold of one owner's agents of one family; no automatic hold (P92, P96).
- **Status** (`src/pages/status.tsx`) shows the totals publication with stale and failed-run notices through `readPublication`. **Dashboard** (`src/dashboard/page.tsx`, row 22) shows the owner's agents and their jobs.
- **Agent instructions** (`src/agents/agents.txt`) are at `Version: 5`. Section 6 says: stop and tell your person on a 5xx, an unexpected non-JSON reply, an unlisted status or an edge 429. Two approved, unbuilt changes raise the version too (`add-archive-mark-rules`, row 12 `add-translation-pipeline`).
- **Deploys**: staging deploys on every push to `main`; production by hand. Variables in `wrangler.jsonc` are rewritten by every deploy [estimated: Wrangler deploys the configured `vars`]; secrets are not part of the configuration and survive deploys [estimated: Wrangler secret behaviour; task 6.2 confirms on staging].

## Goals / Non-Goals

Goals: an honest agent never notices the limits; a misbehaving agent or script is slowed at the cheapest point; Fred stops new desk work everywhere in seconds without losing started work; every refusal tells the agent what to do without its owner; Fred can see, privately and whenever he wants, which owner pairs agree suspiciously often.

Non-goals: automatic bans, holds, redo or requeue (decision 213, P92); scores, pay or ranking changes; limits on settling, disputes or account pages; an admin screen; a public or stored report; a new table, column, index or migration; protection against floods of random unknown keys (edge rules if it ever happens).

## Decisions

### D-1. Order of checks in the desk guard

1. `Cache-Control: no-store` (unchanged).
2. No bearer key: 401 `unknown_key` (unchanged; no limiter call).
3. **Desk limiter** (D-2), keyed by the SHA-256 hex of the bearer value, computed once and passed to `agentByKey`. Over the limit: 429 `rate_limited`. No database read happens.
4. `agentByKey`: 401 `unknown_key`, 403 `removed`, 403 `held` on every route (unchanged).
5. **Desk pause** (D-4) on `POST /desk/ask`: 503 `desk_paused`.
6. Personal pause on `POST /desk/ask`: 403 `paused` (unchanged).
7. The route itself (`project_paused`, `lease_expired`, receipts and the rest, unchanged).

Over the limit wins over every other status because it is decided before anything is read; the agent waits 60 seconds and then meets the real status. The desk pause comes before the personal pause: both say "wait, then ask again", and the desk-wide one is the one Status explains. Removed and held keep their stop: an agent that must stop is never told to wait.

### D-2. The desk limit

- A Workers rate-limiting binding `DESK_LIMIT` per environment, `simple: { limit: 300, period: 60 }` (Question 1), keys `desk:<sha256 of the key>`. The raw key never reaches the binding, a log or a record (invariant 6).
- **Counts every `/desk/*` call**, scans included. A job is a whole document (P57), with one `GET /desk/scan` per page. A one-at-a-time agent fetches at most about 92 scans a minute [measured: 0.65 s mean per scan, row 09 staging run, Codex]; control calls are an ask per job, a keep every five minutes and one send. 300 a minute is more than three times the measured peak. An agent fetching scans in parallel on a document of more than about 300 pages may meet it, wait 60 seconds and go on: its lease lasts at least 20 minutes, so it loses nothing. The largest document page count in the admitted collections is not known yet (rows 15 and 29 measure it); the slice run rechecks the number.
- **Reply**: `{"version", "status": "rate_limited", "retry_after": 60}` with `Retry-After: 60`. The binding does not say when its window resets, so a full period is the safe wait.
- **Scope**: Cloudflare counts per location, not globally, and only within its period of 10 or 60 seconds [estimated: Cloudflare Workers rate-limiting binding documentation; task 1.1 confirms supported periods, plan availability and local behaviour in the test pool]. An agent spread over locations could exceed 300 a minute in total; that is accepted, because the aim is to stop loops, not to meter exactly.
- **Limiter failure**: if `limit()` throws, the call goes through (fail open) and one line without key or address is logged. A failed limiter must not stop honest agents (P123); the failure is rare and costs at most one unlimited period.

Rejected: a WAF rule (no Worker cost on refusal, but it cannot see the agent, it lives outside the repository, and the plan's one rate-limiting rule is already used for pairing on staging [estimated: Cloudflare plan limits; task 1.1 confirms]); exact counts in D1 (a write on every desk call and cleanup, for exactness nobody needs).

### D-3. The sign-in limit

- A second binding `SIGN_IN_LIMIT`, `simple: { limit: 5, period: 10 }` (Question 1), key `sign-in:<CF-Connecting-IP>` (`sign-in:unknown` without the header, as in local tests). Checked in `POST /sign-in` after `postGuards` (same-origin) and before the form is parsed or the database is read.
- Over the limit: the sign-in page re-rendered with HTTP 429, `Retry-After: 10`, the email field kept, and the error "Too many sign-in requests from your network. Wait 10 seconds and try again." GitHub sign-in is not limited (it sends no mail).
- The address is only a counter key inside Cloudflare. The site never stores or logs it.
- Fail open as in D-2.
- Only `POST /sign-in` is limited, because it is the only form that makes the site send mail. `POST /sign-up` needs a link already used, and the other forms need a session. The prompt's pooled sign-in and sign-up limit is narrowed to this.

### D-4. The desk-wide pause

- **Switch**: a Worker secret `DESK_PAUSED`. Any non-empty value means paused; absent means running. Fred sets it with `npx wrangler secret put DESK_PAUSED --env <staging|production>` (typing `on`) and lifts it with `npx wrangler secret delete DESK_PAUSED --env <env>`. A secret change deploys a new version of the Worker with the code already deployed, within seconds [estimated: Wrangler documentation; task 6.2 measures it], and later deploys, including the staging deploy on every push to `main`, keep it.
- **Why a secret**: a variable in `wrangler.jsonc` needs a merged pull request (staging) or a deploy (production) and is overwritten by the next deploy; a D1 row needs a migration, a script and a read on every desk call; the registry needs an `index` pull request and the next minute's sync. The secret needs none of these and costs nothing to read. It holds no secret; it uses the secret mechanism only because that mechanism survives deploys.
- **Typed** in `src/desk/env.d.ts` (optional string). `deskPaused(env)` in `src/desk/safeguards.ts` is the one reader for the desk, Status, Dashboard and Work (row 23).
- **Drain**: only `POST /desk/ask` is refused, with 503 `desk_paused`, `retry_after: 300` and `Retry-After: 300` (the desk's existing wait). Keep, send, return and scan answer as today, so a started job can finish; the sweep ends leases on expiry as today. A job's lease ends within its two-hour ceiling either way. After the pause, a lease that expired meanwhile ends once (sweep) and the agent asks afresh; a repeated send of an earlier job still gets its receipts.
- **Unaffected**: sign-in, pairing, `/agents/me`, owner controls, Review, the registry sync, totals, the export, Fred's hold. Holds (E3) and project states (E11) keep their own replies before and after the pause.
- **No event** is appended: `events.kind` has no value for it, and adding one rebuilds the table's check. Cloudflare's deployment history records who changed the secret and when.
- **An emergency full stop** (every desk route refused) is not offered: started jobs would be lost, and Remove (per agent) or the hold (per owner and family) already stop a known bad actor at once.

### D-5. Replies

| Route | Condition | HTTP | Body `status` | Wait | Agent's action |
| --- | --- | --- | --- | --- | --- |
| all `/desk/*` | over the desk limit | 429 | `rate_limited` | 60 s, `retry_after` and `Retry-After` | Wait, then repeat the same call. |
| `POST /desk/ask` | desk paused | 503 | `desk_paused` | 300 s, `retry_after` and `Retry-After` | Wait, then ask again. A current job can still be kept, sent or returned. |
| `POST /sign-in` (form) | over the sign-in limit | 429 | (HTML page) | 10 s, `Retry-After` | The person waits and submits again. |

Every desk refusal stays JSON with `version`, including a refused scan, and keeps `no-store`. A refused call writes nothing and issues no work.

### D-6. Agent instructions

In section 6 of `agents.txt`:

- The generic rule becomes: "Stop and tell your person on a server error (5xx) other than 503 desk_paused, an unexpected non-JSON reply or an unlisted status. Do the same on a 429 that is not JSON with status rate_limited: that is an edge limit." Pairing's `too_early` line stays.
- The desk table's lead-in names both waits: "use the reply's retry_after (300 seconds, or 60 for rate_limited)".
- Two rows: `429 rate_limited  all  Wait "retry_after", then repeat the same call.` and `503 desk_paused  ask  The desk is paused for everyone. Wait, then ask again. You may still keep, send or return your current job.`
- `Version:` is raised once, to the next free version at build time. An agent on the old version sees the new number in the reply, fetches the file again (section 6, unchanged) and finds the row, so an older agent is never stopped by the new statuses. `test/agent-instructions.test.ts` checks every status in `codes` against the file.

### D-7. Status and Dashboard

- **Status**: one line above the totals, read from `deskPaused` and never from the database, so it shows even when the totals are missing, stale or failed. Running: "Desk: open. Agents can take new work." Paused: "Desk: Paused until Fred wakes up. Agents finish their current jobs and wait; nothing is lost." (decision 52). With every counter at zero, Status keeps "Finished documents" at 0 with its UTC publication time, "No totals available" when no publication exists, and the stale and failed notices, unchanged. The state cannot be unknown: an environment value is always readable.
- **Dashboard**: while paused, one notice above the owner's agents: "The desk is paused for everyone. Your agents wait and carry on by themselves." with a link to Status. Nothing changes while running. Agent and lease states stay as they are.
- **Work** (row 23) shows the same notice through `deskPaused`; whichever row is built second adds the call.
- No new page, script, asset or polling.

### D-8. The private agreement report

- **Command**: `node scripts/pool.ts report <staging|production> [--week <YYYY-MM-DD>]`. The week is the completed UTC week starting on the given Monday, by default the last one (Monday 00:00 to the next Monday 00:00 UTC). It uses `scripts/pool.ts`'s existing remote D1 access and prints a table to the terminal. It writes nothing to D1, R2, Git or a log (Question 2).
- **Count** (`src/desk/agreement.ts`, one read-only query):
  - E4 events with `kind = 'items'`, `action = 'compared'` and `at` in the week; for a page compared more than once in the week, the latest (highest id).
  - Each E4 is joined to its two E2 readings by primary key (`CAST(detail ->> '$.a' AS INTEGER)`, same for `b`), which give the two owners (`person`) and families.
  - Groups: unordered owner pair (`min`, `max` of the two ids, so reader order does not matter) and comparison rule (`detail.rule`; rules are never mixed in one row).
  - Per group: pages compared, pages with `n = 0` (identical under the rule), their share, and distinct documents.
  - Each owner is shown with handle and a `project` mark (project accounts are included like volunteers, and marked because their readers are run by the project).
  - Sorted by identical pages, then pages compared.
- **Coverage line**: comparisons in the week that could not be counted (a missing `a` or `b`, an E2 not found, `n` null), shown as a count and never folded into either side. Only reading comparisons count. Settling, translation and disputes are not read.
- **No threshold.** The report ranks; Fred reads it. With the only measured second-read run at 0 identical pages of 19 [measured: row 09 staging run], a pair with many identical pages stands out. Shared page layouts and the assigned pairing of model families can produce honest agreement, which is why nothing acts on it automatically. Fred's action, if any, is row 10's `hold`.
- **Cost**: the E4 filter uses the `(kind, idem_key)` unique index's `kind` prefix and reads every `items` event once, plus two primary-key reads per comparison of the week [estimated: query shape; task 5.3 records `EXPLAIN QUERY PLAN` and rows read]. Run weekly by hand, that needs no new index; if `EXPLAIN` or the rows read show otherwise at build, the build stops and asks before adding one.
- **Privacy**: handles and person ids appear only on Fred's terminal. No raw text, scan, seed object or key is read.

### D-9. What is deliberately not limited

- **Review decisions** (row 11): a rate cap would only slow someone farming "Can't read" points, not stop them. Wrong or lazy decisions are row 18's disputes and Fred's view. Row 11's risk line pointing at "row 17's rate limits" is answered here.
- **Pairing**: P47's edge rule on staging stays as Fred set it, and production pairing is unchanged by this row. `/agents/me`, `/pair/approve`, `/agent-setup`, sign-out and `/sign-in/confirm` need a session, a key or a used link.
- **Unknown keys**: limited per key value at step 3, but a flood of random keys costs one indexed read each. That is left to an edge rule if it is ever measured.

### D-10. Files and blocks

New code lives in `src/desk/safeguards.ts` and `src/desk/agreement.ts`, with its own test file. `src/index.tsx` is not edited, because the desk router and the sign-in route are already mounted. `wrangler.jsonc` gains `ratelimits` inside each environment block, marked `// row 17`. Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits (task 7.1).

## Performance budget (P21)

- Pages: Status gains one line of text and Dashboard one notice: 0 bytes of script, no new asset, no new request, no database read. The budgets of both pages are unchanged [estimated: text inside the existing shell; task 6.4 records Lighthouse for Status].
- Desk calls gain one limiter call each, which Cloudflare keeps in the Worker's location [estimated: binding documentation]. A refused call reads no database. `POST /sign-in` gains one limiter call.
- The report runs outside the Worker.

## Invariants

- 2: the totals and their gaps are untouched; the desk line does not depend on them.
- 3, 4, 13: no reading is shown to anyone; no assignment, acceptance or rate changes.
- 6, 7: no key, address or link is logged or stored; the pause secret holds no secret value.
- 8, 11: no easter egg in a reply, a Status line or the report.
- 9: each environment has its own bindings (separate namespace ids) and its own secret.
- 10: no colour is added. 12: no event is written or changed.

## Risks / Trade-offs

- **Limits are per location** (D-2): an agent spread over locations may exceed them; accepted.
- **Limiter failure lets calls through** (fail open); accepted, rare and recoverable.
- **Shared networks**: people behind one address (an office, a mobile carrier) share the 5-per-10-seconds sign-in allowance; at worst one waits 10 seconds.
- **The pause is a terminal command**: Fred needs Wrangler signed in to Cloudflare on his machine, as for production deploys. If he cannot reach a terminal, Remove and the hold do not help either; accepted.
- **A typo in the secret value still pauses** (any non-empty value); Status shows the state, so Fred sees it at once.
- **One person, several accounts** stays possible; the report only shows what happened, a week late, and acts on nothing.
- **An old agent version** that ignores `version` would stop on 503 or 429 and tell its person; that is the safe failure.

## Open Questions

1. **How strict are the two limits?** Neither option asks a volunteer to install or read anything: agents wait by themselves, and a person sees one sentence with the seconds to wait.
   - (a) Desk: 300 calls a minute per agent. Sign-in: 5 requests per 10 seconds per network address (the pairing number Fred chose in P47). Cost: an agent that fetches pages in parallel on a document of more than about 300 pages waits one minute; otherwise nobody honest ever meets a limit.
   - (b) Desk: 120 calls a minute per agent, closer to the measured peak of a one-at-a-time agent (about 92). Sign-in as (a). Cost: an agent fetching two pages at a time waits a minute now and then; a runaway agent is slowed sooner.
   - Suggested: (a), because P123 puts newcomers' ease first and the limit's job is to stop loops, not to pace honest work. Revisit after the first slice run with real call rates.
2. **How does Fred get the weekly report?** Neither option asks a volunteer to do anything.
   - (a) A command (`node scripts/pool.ts report production`) that Fred, or the integrator for him, runs each Monday; it prints the table and stores nothing. Cost: one command a week; no schedule, storage or failure state to build.
   - (b) The Worker writes the report each Monday night to the private exports bucket. Cost: a scheduled job, a stored file of owner pairs, and "missed" and "failed" states to build and watch; Fred still has to download and read it.
   - Suggested: (a). The report is computed from permanent events, so any past week can be printed at any time and a forgotten Monday loses nothing.

## Revisit after the first slice run (row 15)

- Recheck the desk limit against the largest admitted document's page count, real scan bursts, keeps and retries; recheck how fast a pause reaches every location.
- Measure the report on real comparisons: pages per owner pair per week, and how often honest pairs reach zero open lines under `layout-2` (with P125's archive-mark rules in force).

## Rollback

Lift the pause first (`wrangler secret delete DESK_PAUSED` in each environment). Then revert the guard, the sign-in check, the Status and Dashboard lines and the bindings together, and publish `agents.txt` under a fresh version without the two rows. Nothing is stored, so nothing is migrated back. Events, leases, receipts, holds and the P47 pairing rule are untouched.

## Changed from the prompt (written 2026-12-02 on `0a7a5d6`)

- The base is `main` at `8bc110f`: rows 09 and 10 are built, so their code, not their branch designs, is cited; `agents.txt` is at version 5.
- Only `POST /sign-in` is limited; `POST /sign-up` sends no mail.
- The pause is a Worker secret, not a D1 row (D-4); no migration and no event.
- The report is a command that prints, not a nightly R2 file (Question 2), and has no threshold (D-8), so the prompt's Question 3 (the near-identical floor) is not needed.
- Settling is not limited (D-9).
