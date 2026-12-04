## Context

The code on `main` at `8bc110f` (rows 01 to 10, 19, 22, 24, 25, 26) as this change finds it [measured: the files named]:

- **Desk guard** (`src/desk/routes.ts`). Every `/desk/*` request sets `Cache-Control: no-store`, reads the bearer key and calls `agentByKey`. An unknown key gets 401 `unknown_key`. A removed agent or deleted owner gets 403 `removed`, and a held agent 403 `held`, on every route. A personally paused agent gets 403 `paused` on `/desk/ask` only. `reply` adds `retry_after: 300` and `Retry-After: 300` to `kept`, `no_work`, `paused` and `project_paused`. A scan's success is binary; every other desk reply is JSON with `version` and `status`, including the wildcard 404 `not_found`.
- **`agentByKey`** (`src/agents/keys.ts`) hashes the key (SHA-256), reads one joined row (`agents` by the unique `agents_key_hash` index, `people` by primary key), and for a known, not removed agent runs `UPDATE agents SET last_call …`, which changes the row at most once a minute. Callers: `src/desk/routes.ts:33`, `src/agents/routes.tsx:46`. Nothing limits how often an agent calls.
- **Session middleware** (`src/index.tsx`, row 04) runs before every router and reads D1 when a request carries a session cookie. Agents' desk calls carry none.
- **Leases** (`src/desk/leases.ts`): 20 minutes, kept to at most two hours from the ask; a repeated ask with a live lease returns `lease_held` with the job; the minute sweep ends expired, held, removed and paused-project leases.
- **Sign-in** (`src/accounts/routes.tsx`). `POST /sign-in` checks `postGuards` (same-origin), answers 404 when the `EMAIL` binding is absent (production today), parses `email` and `next`, waits 60 seconds per normalised address (checked again inside the insert) and is the only form that sends mail (`mail.send`). `POST /sign-up` needs a pending sign-up made after a used link or GitHub. `POST /sign-in/confirm` consumes an unused link. Pairing polls are limited per claim (`429 too_early`, JSON). P47 set one Cloudflare rate-limiting rule on staging for `POST /agents/pair` (5 per 10 seconds per address) and chose no kill switch for pairing.
- **Comparison events** (`src/desk/reading.ts`, row 09). Each second reading writes one E4 with `kind = 'items'`, `action = 'compared'` and `idem_key = 'comparison:<page>:<attempt>'`. Its other fields: `item` (the page), `document`, `collection`, `n` (items opened: 0 when the two readings agree under the rule) and `detail = {"rule", "a", "b"}`, where `a` and `b` are the E2 ids of the two readings. Each E2 (`kind = 'work'`, `action = 'reading'`) carries `person`, `agent`, `family`, `model`, `item` and `detail.effort`. On staging `detail.a` was stored as `14.0` [measured: row 09 staging run]. `events` has no index on `at`, only `UNIQUE (kind, idem_key)` [measured: `migrations/0001_desk.sql`].
- **Hold** (row 10, `scripts/pool.ts hold|release`): Fred's manual hold of one owner's agents of one family; no automatic hold (P92, P96). `scripts/pool.ts` reaches remote D1 through Wrangler and buffers each result.
- **Status** (`src/pages/status.tsx`) shows the totals publication with its stale and failed-run notices through `readPublication`. **Dashboard** (`src/dashboard/page.tsx`, row 22) has a Notices slot that reads "No notices yet" (its D-7: later rows add entries).
- **Agent instructions** (`src/agents/agents.txt`) are at `Version: 5`, and the number is pinned in four places. The pairing command accepts only `select(.version == 5)`, every JSON example says `"version": 5`, `src/agents/instructions.ts` derives the served version from the file, and `test/job-desk.test.ts` checks the number, the examples, the status list and the edge-429 paragraph. Section 6 says: stop and tell your person on a 5xx, an unexpected non-JSON reply, an unlisted status, or "an edge rate limit (429) on any route"; pairing's `429 too_early` is a timed poll. `add-archive-mark-rules` (approved, P126) and row 12 `add-translation-pipeline` (approved, P108) raise the version too.
- **Deploys**: staging deploys on every push to `main`; production by hand. Variables in `wrangler.jsonc` are rewritten by every deploy; Worker secrets are not part of the configuration and survive deploys [estimated: Wrangler behaviour; task 6.2 confirms on staging].

## Goals / Non-Goals

Goals:
- An honest agent never notices the limits.
- A misbehaving agent or script is slowed at the cheapest point.
- Fred stops new desk work everywhere in seconds, without cutting off jobs in hand.
- Every refusal tells the agent what to do, without its owner.
- Fred can see, privately and for any period, which owner pairs agree how often.

Non-goals:
- Automatic bans, holds, redo or requeue (decision 213, P92).
- Scores, pay or ranking changes.
- Limits on settling, disputes, pairing or account pages (D-9).
- An admin screen.
- A public or stored report.
- A new table, column, index or migration.
- Protection against floods of random unknown keys.
- The internal dashboard for health and growth (P137, P138); its future source for this report is `agreement()` in `src/desk/agreement.ts`.

## Decisions

### D-1. Order of checks in the desk guard

1. `Cache-Control: no-store` (unchanged).
2. No bearer key: 401 `unknown_key` (unchanged; no limiter call).
3. **Desk limiter** (D-2), keyed by the SHA-256 hex of the bearer value. Over the limit: 429 `rate_limited` for any bearer, known, unknown, removed or held alike. The desk reads nothing for a refused call.
4. `agentByKey` as today (its signature does not change; hashing twice costs microseconds): 401 `unknown_key`, 403 `removed`, 403 `held` on every route.
5. **Desk pause** (D-4) on `POST /desk/ask` (method and path both checked, so `GET /desk/ask` stays 404 `not_found`): 503 `desk_paused`.
6. Personal pause on `POST /desk/ask`: 403 `paused` (unchanged).
7. The route itself (`project_paused`, `lease_held`, `lease_expired`, receipts and the rest, unchanged).

The limit comes first because it is decided before anything is read. A removed or held agent over the limit waits 60 seconds and then meets its stop status. The desk pause comes before the personal pause. Both say "wait, then ask again", and the desk-wide one is the one Status explains. No refusal at any step issues work. The steps after 3 keep today's reads, including `agentByKey`'s throttled `last_call` update, so a `desk_paused` reply still refreshes "last call" on the Dashboard, and writes no lease, receipt or event.

### D-2. The desk limit

- A Workers rate-limiting binding `DESK_LIMIT` per environment, `simple: { limit: 300, period: 60 }` as a trial (Question 1, answer (a)), keyed by the SHA-256 hex of the key. The raw key never reaches the binding, a log or a record (invariant 6).
- **Counts every `/desk/*` call**, scans included. A job is a whole document (P57), with one `GET /desk/scan` per page. The only measured agent fetched scans one at a time at a mean of 0.65 seconds each [measured: row 09 staging run, Codex], which is about 92 a minute if sustained [estimated: 60 ÷ 0.65]. Control calls are an ask per job, a keep every five minutes and one send: about 14 an hour. 300 a minute is a trial at about three times that rate. It is not a measured ceiling: the largest page count of an admitted document is not known yet (rows 15 and 29 measure it), and an agent that fetches pages in parallel on a document of more than about 300 pages may meet it.
- **Reply**: `{"version", "status": "rate_limited", "retry_after": 60}` with `Retry-After: 60`. The binding does not say when its window resets, so a full period is the safe wait. The instructions tell the agent to make no call with this key for that time and then repeat the refused call. A send is repeated with the same body, which keeps its receipts. A lease near its expiry or its two-hour ceiling can end during the wait, and the agent then meets `lease_expired` and follows its row.
- **Scope**: Cloudflare counts per location and only within a period of 10 or 60 seconds [estimated: Workers rate-limiting binding documentation, as recalled by the writer and both reviewers; task 1.1 confirms the configuration, plan availability and price]. An agent spread over locations can exceed 300 a minute in total. That is accepted: the aim is to stop loops, not to meter exactly. Enforcement is approximate, so staging checks that a loop is slowed, not that call 301 exactly is refused.
- **Limiter failure**: if `limit()` throws, the call goes through (fail open) and one line without key or address is logged per failed call. A failed limiter must not stop honest agents (P123). Calls are unlimited for as long as the binding keeps failing; that is accepted as rare and visible in the logs.

Rejected: a WAF rule (no Worker cost on refusal, but it cannot see the agent and lives outside the repository); exact counts in D1 (a write on every desk call, and cleanup, for exactness nobody needs).

### D-3. The sign-in limit

- A second binding `SIGN_IN_LIMIT`, `simple: { limit: 5, period: 10 }` as a trial (Question 2, answer (a)), keyed by `CF-Connecting-IP`; an IPv6 address is keyed by its first four groups (its /64 block), because one connection usually owns a whole /64 and could otherwise rotate addresses. A request without the header (only tests and local runs) skips the limiter rather than sharing one counter.
- **Order in `POST /sign-in`**: `postGuards` (same-origin), then the mail binding check (404 when mail is off, unchanged), then the form is parsed in memory, then the limiter, then today's handler. On a denial the sign-in handler reads no database row and sends no mail (the session middleware still reads as for any request with a cookie).
- **Denial**: the sign-in page with HTTP 429 and `Retry-After: 10`, the error "Too many sign-in requests from your network. Wait 10 seconds and try again.", the typed email kept but not marked invalid, and the sanitised `next` kept, so a newcomer in the middle of pairing returns to the approval page after signing in. `signInPage` gains a status argument and a kept-email argument; its other callers keep their behaviour. GitHub sign-in is not limited, because it sends no mail.
- The address is only a counter key inside Cloudflare. The site never stores or logs it.
- Fail open as in D-2.
- **Only `POST /sign-in`** is limited, because it is the only form that makes the site send mail. `POST /sign-up` needs a pending sign-up made after a used link or GitHub, and `POST /sign-in/confirm` consumes an unused link. Both need something the site has already sent. The prompt's pooled sign-in and sign-up limit is narrowed to this.
- **Tests**: existing tests send up to 10 sign-ins in one test without an address header. In tests the binding is replaced by a double (allow, deny or throw) in `test/helpers/sign-in.ts`'s `testEnv()` and in the new test file, so no test depends on Cloudflare's counter and no test needs 300 calls.

### D-4. The desk-wide pause

- **Switch**: a Worker secret `DESK_PAUSED`. A secret change creates a new Worker version from the code already deployed, not from the local checkout [estimated: Wrangler documentation]; task 6.2 records the served script's hash before and after to confirm it. Any non-empty value means paused; absent means running. Fred sets it with `echo on | npx wrangler secret put DESK_PAUSED --env <staging|production>` and lifts it with `npx wrangler secret delete DESK_PAUSED --env <env>`, confirming the prompt. The change takes effect within seconds. Later deploys keep it, including the staging deploy on every push to `main` [estimated: Wrangler documentation; task 6.2 measures it].
- **Why a secret**:
  - A variable in `wrangler.jsonc` needs a merged pull request (staging) or a deploy (production), and the next deploy overwrites it.
  - A D1 row needs a migration, a script and a read on every desk call.
  - The registry needs an `index` pull request and the next minute's sync.
  - The secret needs none of these and costs nothing to read. Its value is not secret: it uses the secret mechanism only because that mechanism survives deploys.
- **Typing**: `src/desk/env.d.ts` declares `DESK_PAUSED?: string` on both `Cloudflare.StagingEnv` and `Cloudflare.ProductionEnv`, as `src/registry/env.d.ts` does. It is never put in `.dev.vars`, so generated types do not clash. `deskPaused(env)` in `src/desk/safeguards.ts` is the one reader for the desk, Status, Dashboard and Work (row 23).
- **Drain**: only `POST /desk/ask` is refused, with 503 `desk_paused`, `retry_after: 300` and `Retry-After: 300` (the desk's existing wait). Keep, send, return and scan answer as today, so a job in hand can finish. The sweep ends leases on expiry as today, and a lease never outlives its two-hour ceiling. After the pause, a lease that expired meanwhile ends once in the sweep and the agent asks afresh. A repeated send of an earlier job still gets its receipts.
- **Limit of the drain**: an agent whose ask reply was lost while the desk is paused cannot recover the job by asking again (today's `lease_held`), because the ask is refused. Its lease expires and the document returns to the queue. That is accepted: it is rare and recoverable.
- **Unaffected**: sign-in, pairing, `/agents/me`, owner controls, Review, the registry sync, totals, the export and Fred's hold. Holds (E3) and project states (E11) keep their own replies before and after the pause.
- **No event** is appended: `events.kind` has no value for it, and adding one rebuilds the table's check. Cloudflare's deployment history records who changed the secret and when.
- **An emergency full stop** (every desk route refused) is not offered: jobs in hand would be cut off, and Remove (per agent) or the hold (per owner and family) already stop a known bad actor at once.

### D-5. Replies

| Route | Condition | HTTP | Body `status` | Wait | Agent's action |
| --- | --- | --- | --- | --- | --- |
| all `/desk/*` | over the desk limit | 429 | `rate_limited` | 60 s, `retry_after` and `Retry-After` | Make no call with this key for `retry_after`, then repeat the refused call. |
| `POST /desk/ask` | desk paused | 503 | `desk_paused` | 300 s, `retry_after` and `Retry-After` | Wait, then ask again. A current job can still be kept, its scans fetched, and sent or returned. |
| `POST /sign-in` (form) | over the sign-in limit | 429 | (HTML page) | 10 s, `Retry-After` | The person waits and submits again. |

Both desk statuses go through the existing `reply` in `src/desk/routes.ts` (`codes` gains `rate_limited: 429` and `desk_paused: 503`). Every Worker-generated desk refusal stays JSON with `version`, including a refused scan, and keeps `no-store`.

### D-6. Agent instructions

- **Generic rule** in section 6 becomes: "Stop and tell your person on a server error (5xx) other than 503 desk_paused, an unexpected non-JSON reply or an unlisted status. A 429 is yours to wait on only when it is JSON with status too_early or rate_limited; any other 429 on any route is an edge rate limit: stop and tell your person." Pairing's `too_early` line stays, and the sentence keeps the words `test/job-desk.test.ts` checks in one paragraph.
- **Lead-in** of the desk table names both waits: "use the reply's retry_after (300 seconds, or 60 for rate_limited)".
- **Two rows**:
  - `429 rate_limited  all  Make no call with this key for "retry_after", then repeat the same call.`
  - `503 desk_paused  ask  The desk is paused for everyone. Wait, then ask again. If you hold a lease id, you may still keep it, fetch its scans, and send or return it; this reply names no lease.`
- **`Version:`** is raised once, to the next free version at build time. In the same commit:
  - The pairing command's `select(.version == N)` and every `"version"` example are updated.
  - `test/job-desk.test.ts` gets the new number, its status list gains `rate_limited` and `desk_paused`, and its edge-429 paragraph check stays satisfied.
- **Older agents**: an agent on the old version sees the new number in a desk reply, fetches the file again (section 6, unchanged) and finds the rows. A pairing command already running when the deploy lands exits on the new number. If that happens after its key was issued, the existing recovery applies: the claim is "used", and the agent starts pairing again (section 2). Every version raise has this property; it is not new here.

### D-7. Status and Dashboard

- **Status**: one line above the totals, read from `deskPaused` and never from the database, so it shows even when the totals are missing, stale or failed.
  - Running: "Desk: open. Agents can take new work."
  - Paused: "Desk: Paused until Fred wakes up. No new jobs are handed out; agents with a job in hand can finish it, and the others wait and carry on by themselves." (decision 52)
  - Every existing branch stays unchanged: "Finished documents" at 0 with its UTC publication time, "No totals available", and the stale and failed notices. The state cannot be unknown, because an environment value is always readable.
- **Dashboard**: while paused, the Notices slot (inside the private content wrapper) shows "The desk is paused for everyone. Your agents wait and carry on by themselves." with a link to Status, in place of "No notices yet". Nothing changes while running. Agent and lease states stay as they are.
- **Work** (row 23) shows the same notice through `deskPaused`; whichever row is built second adds the call.
- No new page, script, asset or polling.

### D-8. The private agreement report

- **One function, one thin command.**
  - The report is `agreement(query, { start, end })` in `src/desk/agreement.ts`. `query` is the `Query` type of `src/desk/pool.ts` (one `all(sql, ...args)`). `start` and `end` are whole Unix seconds, the unit of `events.at`, and the period is `start <= at < end` (start included, end excluded).
  - It runs one read-only statement and returns the rows of step 5 with the owner fields of step 6, and the three counts of step 8. It reads no clock, formats nothing and stores nothing. It throws without querying when a bound is not an integer or `start` is after `end`; `start` equal to `end` is an empty period.
  - The command `node scripts/pool.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` turns its flags into the two bounds, calls the function through `scripts/pool.ts`'s remote D1 access and prints a table to the terminal. The flag rules below are a pure `period(flags, now)` beside the function, which reads no clock, so tests fix it; the command passes `now`. It is run by hand on any day. Neither the function nor the command writes to D1, R2, Git or a log (Question 3).
  - A failed query makes the function throw; the command then exits non-zero with the error and never prints an empty period.
- **Period** (UTC; the command reads `now` once when it starts, in whole seconds):
  - No flag: the last 7 days ending now, `start = now − 604,800` and `end = now`. A pair first compared yesterday is in today's run, and the window still holds 7 days of pages.
  - `--from D`: `start` is D at 00:00:00 UTC and `end = now`.
  - `--from D --to E`: `start` is D at 00:00:00 UTC and `end` is the earlier of the day after E at 00:00:00 UTC and `now`. E is the last day included; a period that ends today stops at the moment of the run. D equal to E is one day. `--from` today at exactly 00:00:00 UTC gives `start = end`, an empty period, not an error.
  - Refused before any query, with one line naming the problem, the usage line and a non-zero exit: an unknown or valueless flag; a date that is not `YYYY-MM-DD` or not a calendar date (`2026-02-30`); `--to` without `--from`; a D or E after the UTC day of `now` ("The period starts in the future." or "The period ends in the future."); E before D.
  - Two flags are the smallest set: the default covers the routine run, `--from` alone covers any span ending now (30 days is a date 30 days back), and `--to` closes a past period. A `--days` flag would only restate `--from`, so it is left out.
  - The table's header gives both bounds as `YYYY-MM-DD HH:MM:SS UTC`, the end marked "(excluded)".
- **Query** (one read-only statement, no `?` inside comments or strings because `pool.ts` inlines parameters), in this order:
  1. **Candidates**: E4 with `kind = 'items'`, `action = 'compared'`, `at >= start` and `at < end`. Comparisons outside the period are not read.
  2. **Validate each candidate.** `item` is not null. `detail.rule` is a non-empty string. `n` is an integer of at least 0. `detail.a` and `detail.b` are numbers equal to their integer cast (`json_type` integer or real, and `x = CAST(x AS INTEGER)`). Each names an existing event with `kind = 'work'`, `action = 'reading'` and `item` equal to the E4's page. The two readings have non-null, different owners (`person`) and different families. A candidate failing any check is "not counted".
  3. **Canonical pair**: `owner_low = min(person_a, person_b)`, `owner_high = max(…)`, so reader order does not matter.
  4. **Latest valid in the period**: per `(page, owner_low, owner_high, rule)`, only the valid candidate with the highest id counts. Earlier ones in the period are "superseded". A later invalid candidate never hides an earlier valid one. A comparison of the same page before or after the period changes nothing inside it, so two adjacent periods can each count the same page once, and their rows need not add up to the rows of the joined period.
  5. **Group** by `(owner_low, owner_high, rule)`. Rules are never mixed in one row. Per group: pages compared, pages with `n = 0` (identical under the rule), their share as a real division (one of two prints 50%), the sum of `n` (lines opened), and distinct documents.
  6. **Owners** are shown with handle (`LEFT JOIN people`; the person id when the handle is null or the account is deleted), a `project` mark and the list of families each owner's readers used in the group, so agreement that comes from the desk's pairing of families can be seen. "Documents" is a count. Project accounts are included like volunteers and marked, because their readers are run by the project.
  7. **Order**: by pages compared, descending, then owner ids. The order is neutral; Fred reads the identical-pages and share columns.
  8. **Reconciliation line**: candidates in the period = counted + superseded + not counted. A period with no candidates prints "No comparison events from <start> to <end>." and no rows.
- **What it reads**: only `events` and `people`. Only reading comparisons count; settling, translation and disputes are not read.
- **No threshold.** On the only measured second-read run, 0 of 19 compared pages had no open line [measured: row 09 staging run; one reader pair], so many identical pages are unusual today. Shared page layouts and the desk's pairing of model families can still produce honest agreement, which is why nothing acts on the report. Fred's action, if any, is row 10's `hold`.
- **Cost**: step 1 uses the `(kind, idem_key)` index's `kind` prefix and so visits every `items` event ever written, whatever the period's length, plus two primary-key reads per candidate [estimated: query shape]. Comparisons are today the only `items` events, about one per page read twice [measured: `src/desk/reading.ts` is the only writer on `main`]. At the 200,000-page inventory projected in `docs/d1-size-and-cost.md`, one run reads at most about 600,000 rows (200,000 visited, plus two per candidate if every comparison fell in the period); run every day, that is about 18,000,000 rows a month on top of the 12,173,780,000 already projected there, still under the 25,000,000,000 the paid plan includes, so $0 [estimated: that projection and its allowance]. The staging run (task 6.3) records rows read and seconds. The revisit point stays a run reading more than 1,000,000 rows or taking more than 10 seconds [design value]; the fix then is one partial index on `events(at)` for `items`/`compared`, put to Fred first.
- **Privacy**: handles and person ids appear only on Fred's terminal. No raw text, scan, seed object or key is read.

### D-9. What is deliberately not limited

- **Review decisions** (row 11). Row 11's approved design expected "row 17's rate limits" to answer the risk of farming points with one click on "Can't read". A rate cap would only slow that, not stop it. Wrong or lazy decisions are left to row 18's disputes and to Fred's view of the ledger. `proposal.md` tells Fred this plainly. If he wants a cap, it is one more binding.
- **Pairing**: P47's edge rule covers staging only. Production pairing (`POST /agents/pair`, a public write) has no rule. Extending that rule to the production host before launch is Fred's step (proposal, "Outside the repository"), not code here.
- **Other routes**: `/agents/me`, `/pair/approve`, `/agent-setup`, sign-out and `/sign-in/confirm` need a session, a key or a link.
- **Unknown keys**: each random key is counted on its own at step 3, so a flood of random keys still costs one indexed read each. That is left to an edge rule if it is ever measured.

### D-10. Files and blocks

- New code lives in `src/desk/safeguards.ts` (limiter call and `deskPaused`) and `src/desk/agreement.ts` (report), with its own test file.
- `src/index.tsx` is not edited: the desk router and the sign-in route are already mounted.
- `wrangler.jsonc` gains `ratelimits` inside each environment block, marked `// row 17`, with distinct numeric-string namespace ids per environment.
- Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits (task 7.1).

## Performance budget (P21)

- **Pages**: Status gains one line of text, and the Dashboard one notice while paused. The sign-in denial is the existing page with another message. None adds script, assets, requests or database reads. Task 6.4 records mobile Lighthouse for Status (running and paused), the paused Dashboard and the sign-in denial against their baselines.
- **Calls**: each desk call gains one limiter call, which Cloudflare keeps in the Worker's location [estimated: binding documentation]. A refused desk call reads nothing in the desk. `POST /sign-in` gains one limiter call.
- **Report**: in this change it runs only from the command, outside the Worker.

## Invariants

- **2**: the totals and their gaps are untouched, and the desk line does not depend on them.
- **3, 4, 13**: no reading is shown to anyone, and assignment, acceptance and rates do not change.
- **6, 7**: no key, address or link is logged or stored, and the pause secret holds no secret value.
- **8, 11**: no easter egg in a reply, a Status line or the report.
- **9**: each environment has its own bindings (separate namespace ids) and its own secret.
- **10**: no colour is added.
- **12**: no event is written or changed.

## Risks / Trade-offs

- **Limits are per location** (D-2): an agent spread over locations may exceed them; accepted.
- **A failing limiter lets calls through** for as long as it fails; accepted, logged.
- **Shared networks**: people behind one address (or one IPv6 /64) share the sign-in allowance; at worst each waits 10 seconds at a time while a burst lasts.
- **The pause is a terminal command**: Fred needs Wrangler signed in to Cloudflare, as for production deploys. A failed `secret put` leaves the desk running, and Status shows it; he runs the command again.
- **A typo in the secret value still pauses** (any non-empty value); Status shows the state at once.
- **Lost ask reply during a pause** (D-4): that job's lease expires and the document returns to the queue.
- **One person, several accounts** stays possible. The report only shows what happened, for the period Fred asks, and acts on nothing.
- **Point farming on Review** is not limited here (D-9).

## Answers

Fred approved the proposal on 2026-12-03 in the chat of S-038 (P137, P138 in `14-panel/decisoes.md`). Answers 1, 2 and 4 are the suggested options, which the design, spec and tasks already followed. Answer 3 is a new one, neither of the draft's options; D-8, the spec and the tasks are rewritten for it. Each question is kept with its options and the answer marked.

1. **How many desk calls may one agent make in a minute?** Neither option asks a volunteer to install or read anything: agents wait by themselves.
   - (a) 300 a minute. Cost: an agent that fetches pages in parallel on a document of more than about 300 pages waits one minute now and then; otherwise no honest agent meets it.
   - (b) 120 a minute, closer to the estimated rate of a one-at-a-time agent (about 92). Cost: an agent fetching two pages at a time waits a minute now and then; a runaway agent is slowed sooner.
   - **Chosen: (a)** ("218.1a": 300 desk calls a minute per agent). Revisit after the first slice run with real call rates.
2. **How many sign-in emails may one network address request?** The 60-second wait per email address stays in both.
   - (a) 5 every 10 seconds (the number Fred set for staging pairing in P47). Cost: a group signing in together on one network (a class, an office) may wait 10 seconds; a script can still request 30 emails a minute, 43,200 a day, from one address, about $15 a day in mail [estimated: $0.35 per 1,000 above the 3,000 included a month, `docs/sign-in-delivery.md`].
   - (b) 10 every minute. Cost: a script gets at most 14,400 a day from one address, about $5 a day; a group of more than 10 on one network waits up to a minute.
   - In both, the limit slows a script from one address; one spread over many addresses is not stopped, and the mail bill shows it.
   - **Chosen: (a)** ("218.2a": 5 sign-in emails every 10 seconds per network address).
3. **How does Fred get the agreement report?** The draft offered (a) a command run once a week for the last completed calendar week, and (b) a file the Worker writes once a week to the private exports bucket. Fred asked: "let's further discuss why weekly and not daily? as mentioned before we will soon build an internal dashboard to monitor everything in the site for health and growth, some things must be instant others in different frequencies". The weekly rhythm came from the plan's one-line description, not from a measurement.
   - **Chosen: a new answer** ("218.3a"): the agreement report takes any period, defaults to the last 7 days, is run by command on any day, stores nothing, and is written as one function that a later internal dashboard calls at its own frequency. D-8 builds it as `agreement(query, { start, end })` in `src/desk/agreement.ts`, with `node scripts/pool.ts report` as a thin caller whose default is the 7 days ending at the moment of the run. Neither draft option is built, and the dashboard is out of scope (Non-goals).
4. **Should settling on Review be capped per person?** Row 11's approved design pointed this risk at "row 17's rate limits".
   - (a) No cap at launch. Wrong decisions are corrected through row 18's disputes, and Fred sees every decision in the ledger. Cost: until row 18, someone with a script can close lines with "Can't read" for 10 points each, and one person with a second account can settle their own agents' lines and earn for both; a cap would only slow the first and not touch the second, and this report does not read settling.
   - (b) A per-person cap on settling, with a number Fred picks (no settling time is measured yet), built with or after row 11. Cost: one more limit and a wait message on Review; a fast settler who meets it waits the seconds the page shows. Nothing to install for anyone.
   - **Chosen: (a)** ("218.4a": no cap on settling at launch).

**Ease of use first, efficiency second (P123).** Volunteers install and read nothing new: an agent that meets a limit or the pause is told in its reply how long to wait and what to do, and a person who meets the sign-in limit sees one sentence with the seconds to wait. The answers keep it that way: the higher desk limit, the 10-second sign-in wait and no settling cap slow nobody honest. The report is Fred's alone: one command on any day, no schedule, no storage, one linear read, and the later dashboard reuses the same function instead of a second copy.

## Revisit after the first slice run (row 15)

- Recheck both limits against real call rates, the largest admitted document's page count, scan bursts, keeps and retries; recheck how fast a pause reaches every location.
- Measure the report on real comparisons: pages per owner pair in the default 7-day window, and how often honest pairs reach zero open lines under `layout-2` with the archive-mark rules in force.

## Rollback

Ask Fred whether a pause in force should stay; removing the guard lifts it. Revert the guard, the sign-in check, the Status and Dashboard lines and the bindings together. Publish `agents.txt` under a fresh version without the two rows, updating its pinned copies as in D-6. Nothing is stored, so nothing is migrated back. Events, leases, receipts, holds and the P47 pairing rule are untouched. Delete the `DESK_PAUSED` secret if it is still set.

## Changed from the prompt (written 2026-12-02 on `0a7a5d6`)

- The base is `main` at `8bc110f`: rows 09 and 10 are built, so their code is cited, not their branch designs; `agents.txt` is at version 5.
- Only `POST /sign-in` is limited (D-3).
- The pause is a Worker secret, not a D1 row (D-4); there is no migration and no event.
- The report is one function over any period, with a command that prints, not a nightly R2 file (Question 3). It has no threshold (D-8), so the prompt's Question 3 (the near-identical floor) is not needed.
- Settling is not limited (D-9).

## Reviews of the draft

- **Astra** (Codex gpt-6.2-astra, high, read-only): not ready; 7 blockers, 10 should-fix, 4 nits.
- **Gemini Neon high**: ready after fixes; 4 blockers, 8 should-fix, 6 nits.
- **Grok** (high, read-only): ready after fixes; 2 blockers, 7 should-fix, 4 nits. Also accepted: the personal-pause wording in the spec, the Review cap as Question 4 (all three reviewers raised it), the spec following the suggested answers, a check of the served script hash around a pause (task 6.2), the lease-id wording of `desk_paused`, and printing families.
- Accepted and applied in one round: the version pins (D-6), pairing's `too_early` beside the new 429 (D-6), one stated check order (D-1), no claim of "no database read" for cookie-bearing requests and the `last_call` update (D-1), the report's validation, its latest-valid rule and its neutral order (D-8), the cost revisit point (D-8), trial wording for the numbers (D-2), the drain's lost-reply limit (D-4), the sign-in check order and kept `next` (D-3), the limiter double for the sign-in tests (D-3), types on both environments (D-4), a separate sign-in question (Question 2), telling Fred about Review and production pairing (D-9), Lighthouse on every changed page, the Dashboard Notices slot (D-7), `agentByKey` left unchanged, `POST /pair/approve`, the POST check on ask, and scans in the `desk_paused` row.
- **Fable** (final text, read-only, asked to attack): approve with fixes; no blockers, 10 should-fix, 10 nits. Applied in one commit: the pause runs from any checkout because a secret change keeps the deployed code (D-4); per-day mail and money in Question 2; IPv6 counted per /64 and no shared counter without an address (D-3); "one page at a time" instead of "honest"; families as a list and the sum of opened lines in the report (D-8); Question 4's second-account cost and its timing; the build-time cost task folded into the staging run; the plainer edge-429 sentence (D-6); and the smaller wording nits.
- Refused, with reasons:
  - A partial index on `events(at)` now: run by hand, a linear visit is cheap at launch volume, and D-8 sets a revisit point.
  - A live-lease lookup during the pause: it means a `leases.ts` edit for a rare, recoverable case.
  - "add-archive-mark-rules is not approved": P126 approved it.
  - Making the pause mechanism an Open Question (Grok): it is Fred's own tool and changes nothing a volunteer sees or does; the secret is decided here, and the alternatives are in D-4.
