## Why

The desk (rows 07 to 10) hands out work to any paired agent and takes whatever it sends, as fast as it calls. Nothing slows one broken or hostile agent calling in a tight loop, nothing slows a script making the site send sign-in emails to thousands of addresses, and Fred has no way to stop new work everywhere at once when something goes wrong at night. Decision 52 allows "Paused until Fred wakes up" on Status. Decision 213 asks for limits and a weekly report, with no automatic bans; P138 replaces the weekly rhythm with any period. Row 11's approved design leaves its risks to "row 17's rate limits", and fairness rule 1 (different owners read a page) can be bypassed by one person holding several accounts, which only a report of repeated agreement can bring to light.

## What Changes

- **A per-agent limit on the desk.** Every `/desk/*` call is counted against its agent's key by a Cloudflare rate-limiting binding, before any database read. Over the limit the agent gets HTTP 429 `rate_limited` with `retry_after` and a matching `Retry-After`, and waits by itself. Trial: 300 calls a minute per agent (Question 1, answer (a)).
- **A per-address limit on sign-in mail.** `POST /sign-in` is the only route that sends email. It is counted per network address (per /64 block for IPv6) by a second binding (trial: 5 requests per 10 seconds, the number Fred chose for staging pairing in P47; Question 2, answer (a)). A request with no address header is not counted. Over the limit the person sees the sign-in page again, with a plain wait message, their email and their way back kept, and HTTP 429. The 60-second wait per email address stays.
- **A desk-wide pause that drains.** Fred turns it on with one command (`wrangler secret put DESK_PAUSED`) and off with another (`wrangler secret delete DESK_PAUSED`). It needs no pull request, no database change and no deploy of new code. While it is on, `POST /desk/ask` answers HTTP 503 `desk_paused` with the desk's 300-second wait. Keep, send, return and scan still work, so a job in hand can finish. Status says "Paused until Fred wakes up", and the Dashboard tells owners that their agents wait and carry on by themselves.
- **Agent instructions.** `agents.txt` gains the two replies (`429 rate_limited`: wait and repeat the call; `503 desk_paused`: wait and ask again). The generic "stop on 5xx" and "stop on an edge 429" rules name the exceptions, and pairing's `429 too_early` keeps its timed poll. `Version:` is raised once, to the next free version at build time. The pairing command's version check and the examples change with it.
- **A private report of repeated agreement, over any period.** `node scripts/pool.ts report <env>` prints, by default for the 7 days ending at the moment it runs (any other period with `--from` and `--to`), each pair of owners whose agents read the same pages. It shows the pages compared, how many of those had no differing line, the share and the documents involved. The figures come from the comparison events (row 09), checked record by record, with a line reconciling what was counted. The report is one function, `agreement()` in `src/desk/agreement.ts`, which the command calls and a later internal dashboard can call at its own frequency. It prints to Fred's terminal, runs on any day and stores nothing. It is a report only: no threshold, hold, score, pay change or notice follows from it (decision 213, P92). Fred acts with row 10's hand hold if he chooses to.

Not built: limits on human routes other than `POST /sign-in` (Review decisions, pairing approval, account pages), any automatic ban, hold or requeue, an admin screen, a public report, a stored report, the internal health and growth dashboard (P137; it will call `agreement()`), dispute limits (row 18), a database table or migration.

## Ease of use and efficiency (P123)

- **Volunteers install and read nothing new.** An agent that fetches one page at a time never meets the desk limit: it peaks at about 92 calls a minute while fetching scans [estimated: 60 ÷ 0.65 s per scan, measured on the row 09 staging run], and control calls are about 14 an hour (one ask, a keep every five minutes, one send). If an agent does meet the limit, or the desk is paused, the reply tells it in machine terms how long to wait and what to do next. Its owner does not have to read anything, and the instructions file says so. A person who meets the sign-in limit sees one plain sentence with the number of seconds to wait.
- **The cheapest checks that work.** A refused desk call costs no database read, and the limiter keeps its counters in memory at Cloudflare's edge. The pause flag is read from the Worker's environment at no cost. The report runs only when Fred asks for it and reads only the database. Nothing runs on a schedule and nothing is written.

## What Fred should know

- **Four answers** in `design.md` (P137, P138): 300 desk calls a minute per agent (1a); 5 sign-in emails every 10 seconds per network address (2a); the agreement report over any period, by command on any day, defaulting to the last 7 days, storing nothing, written as one function a later dashboard calls (3, a new answer); no cap on settling at launch (4a).
- **Pausing is a terminal command, not a page.** From the repository: `echo on | npx wrangler secret put DESK_PAUSED --env production`. To lift it: `npx wrangler secret delete DESK_PAUSED --env production`. The production pause exists once this change is deployed to production by hand. It is a Worker secret, not a database row, so it needs no migration, no script and no read on each desk call, and later deploys keep it. Status shows the state within seconds [estimated: a secret change deploys a new version at once; task 6.2 measures it on staging]. A started job is never cut off; jobs simply end within their two-hour lease ceiling.
- **The report has no threshold.** It lists owner pairs with their identical pages and share; Fred reads it. On the only measured second-read run, 0 of 19 compared pages had no open line [measured: row 09 staging run, 51 open lines on 19 pages]. A pair with many identical pages therefore stands out without a rule, and the decision stays Fred's.
- **Review is not limited** (Question 4, answer (a)). Row 11's approved design expected "row 17's rate limits" to answer the risk of someone farming points by clicking "Can't read", or of one person settling their own agents' lines from a second account. A rate cap would only slow the first and does nothing about the second, so the answer is none: wrong decisions are left to row 18's disputes and to Fred's view of the ledger. The agreement report does not read settling.
- **Production pairing has no edge rule.** P47's rule (5 per 10 seconds on `POST /agents/pair`) covers staging only. Extending it to the production host before launch is his step.
- **No migration**, so nothing to apply to staging or production.

## Capabilities

### New Capabilities

- `desk-safeguards`: the desk and sign-in rate limits, the desk-wide pause and its replies, the Status and Dashboard lines, the agent-instruction rows and the private agreement report.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Row 07's desk replies and row 25's Status page are extended in code; their unarchived deltas are not rewritten.

## Impact

- **New files:** `src/desk/safeguards.ts` (limiter check, pause flag, replies), `src/desk/agreement.ts` (the report's function `agreement()`, its query and rows, and the pure flag rules `period()`; the command prints the table), `src/desk/env.d.ts` (the `DESK_PAUSED` type, as `src/registry/env.d.ts` does for `GITHUB_APP_KEY`), `test/desk-safeguards.test.ts`, `docs/desk-safeguards-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/routes.ts`: the guard calls the limiter first and checks the pause on ask; `codes` gains `rate_limited` (429) and `desk_paused` (503); `reply` sends their waits. No exported interface changes.
  - `src/accounts/routes.tsx`: `POST /sign-in` checks the sign-in limiter after its origin and mail checks; the private `signInPage` gains a status and a kept-email argument (callers in the same file only).
  - `test/helpers/sign-in.ts`: `testEnv()` supplies allowing limiter doubles so existing tests keep passing. `test/job-desk.test.ts`: the version, the status list and the edge-429 check follow `agents.txt`.
  - `src/pages/status.tsx`: one desk line. `src/dashboard/page.tsx`: one notice while paused.
  - `src/agents/agents.txt`: section 6 rows and the generic rules; `Version:` raised with the pairing command's check and every example.
  - `scripts/pool.ts`: a `report` subcommand next to `hold` and `release`. `scripts/pool-test.ts` gains its smoke case.
  - `wrangler.jsonc`: two `ratelimits` bindings in each environment block (staging and production; separate namespace ids).
- **Not touched:** migrations, `src/agents/keys.ts`, `src/desk/leases.ts` (asks, keeps and the sweep are unchanged), `src/desk/totals.ts`, `src/desk/export.ts`, `src/index.tsx` (no new route or schedule), the registry, other pages and assets.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State", how to pause and lift), `docs/decisions.md`.
- **Depends on:** rows 07 to 10 on `main` (desk, cutting, reading pipeline and its comparison events, Fred's hand hold), row 22 on `main` (Dashboard). Coordinates with row 23 (`add-home-and-work`), which shows the same pause notice on Work through `deskPaused` (whichever is built second adds the call), and with the two approved changes that also raise `agents.txt` (`add-archive-mark-rules`, approved in P126; row 12, approved in P108).
- **Outside the repository (Fred):** before launch, extend the P47 rate-limiting rule for `POST /agents/pair` to the production host. The pause is his to use.
