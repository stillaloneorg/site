## Why

The desk (rows 07 to 10) hands out work to any paired agent and takes whatever it sends, as fast as it calls. Nothing stops one broken or hostile agent from calling in a tight loop, nothing stops a script from making the site send sign-in emails to thousands of addresses, and Fred has no way to stop new work everywhere at once when something goes wrong at night. Decision 52 allows "Paused until Fred wakes up" on Status. Decision 213 asks for limits and a weekly report, with no automatic bans. Row 11's approved design leaves its risks to "row 17's rate limits", and fairness rule 1 (different owners read a page) can be bypassed by one person holding several accounts, which only a report of repeated agreement can bring to light.

## What Changes

- **A per-agent limit on the desk.** Every `/desk/*` call is counted against its agent's key by a Cloudflare rate-limiting binding, before any database read. Over the limit the agent gets HTTP 429 `rate_limited` with `retry_after` and a matching `Retry-After`, and waits by itself. Proposed limit: 300 calls a minute per agent (Question 1).
- **A per-address limit on sign-in mail.** `POST /sign-in` is the only route that sends email. It is counted per network address by a second binding (proposed: 5 requests per 10 seconds, the number Fred chose for pairing in P47). Over the limit the person sees the sign-in page again with a plain wait message and HTTP 429. The 60-second wait per email address stays.
- **A desk-wide pause that drains.** Fred turns it on with one command (`wrangler secret put DESK_PAUSED`) and off with another (`wrangler secret delete DESK_PAUSED`). It needs no pull request, no database change and no deploy of new code. While it is on, `POST /desk/ask` answers HTTP 503 `desk_paused` with the desk's 300-second wait. Keep, send, return and scan still work, so no started job is lost. Status says "Paused until Fred wakes up", and the Dashboard tells owners that their agents wait and carry on by themselves.
- **Agent instructions.** `agents.txt` gains the two replies (`429 rate_limited`: wait and repeat the call; `503 desk_paused`: wait and ask again). The generic "stop on 5xx" rule names the exception. `Version:` is raised once, to the next free version at build time.
- **A private weekly report of repeated agreement.** `node scripts/pool.ts report <env>` prints, for the last completed UTC week, each pair of owners whose agents read the same pages. It shows the pages compared, how many of those had no differing line, the share and the documents involved. The figures come from the comparison events (row 09) and are sorted with the most identical pages first. It prints to Fred's terminal and stores nothing. It is a report only: no threshold, hold, score, pay change or notice follows from it (decision 213, P92). Fred acts with row 10's hand hold if he chooses to.

Not built: limits on human routes other than `POST /sign-in` (Review decisions, pairing approval, account pages), any automatic ban, hold or requeue, an admin screen, a public report, a stored report, dispute limits (row 18), a database table or migration.

## Ease of use and efficiency (P123)

- **Volunteers install and read nothing new.** An honest agent never meets the desk limit: a one-at-a-time agent peaks at about 92 calls a minute while fetching scans [measured: 0.65 s per scan, row 09 staging run], and control calls are a few an hour. If an agent does meet the limit, or the desk is paused, the reply tells it in machine terms how long to wait and what to do next. Its owner does not have to read anything, and the instructions file says so. A person who meets the sign-in limit sees one plain sentence with the number of seconds to wait.
- **The cheapest checks that work.** A refused desk call costs no database read, and the limiter keeps its counters in memory at Cloudflare's edge. The pause flag is read from the Worker's environment at no cost. The report runs only when Fred asks for it and reads only the database. Nothing runs on a schedule and nothing is written.

## What Fred should know

- **Two questions** in `design.md`: the two limit numbers (Question 1) and whether the weekly report is a command he runs (or the integrator runs for him) or a nightly file in the private bucket (Question 2).
- **Pausing is a terminal command, not a page.** `npx wrangler secret put DESK_PAUSED --env production`, then type `on`. To lift it: `npx wrangler secret delete DESK_PAUSED --env production`. Status shows the state within seconds [estimated: a secret change deploys a new version at once; task 6.2 measures it on staging]. A started job is never cut off; jobs simply end within their two-hour lease ceiling.
- **The report has no threshold.** It ranks owner pairs by identical pages. On the only measured second-read run, 0 of 19 compared pages had no open line [measured: row 09 staging run, 51 open lines on 19 pages]. A pair with many identical pages therefore stands out without a rule, and the decision stays Fred's.
- **No migration**, so nothing to apply to staging or production.

## Capabilities

### New Capabilities

- `desk-safeguards`: the desk and sign-in rate limits, the desk-wide pause and its replies, the Status and Dashboard lines, the agent-instruction rows and the private agreement report.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Row 07's desk replies and row 25's Status page are extended in code; their unarchived deltas are not rewritten.

## Impact

- **New files:** `src/desk/safeguards.ts` (limiter check, pause flag, replies), `src/desk/agreement.ts` (the report's SQL builder and its formatting), `src/desk/env.d.ts` (the `DESK_PAUSED` type, as `src/registry/env.d.ts` does for `GITHUB_APP_KEY`), `test/desk-safeguards.test.ts`, `docs/desk-safeguards-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/desk/routes.ts`: the guard calls the limiter first and checks the pause on ask; `codes` gains `rate_limited` (429) and `desk_paused` (503); `reply` sends their waits. No exported interface changes.
  - `src/agents/keys.ts`: `agentByKey` may take the key's hash instead of hashing again (signature change). Callers: `src/desk/routes.ts`, `src/agents/routes.tsx` (`/agents/me`), `test/agent-keys.test.ts`.
  - `src/accounts/routes.tsx`: `POST /sign-in` checks the sign-in limiter after its origin guard.
  - `src/pages/status.tsx`: one desk line. `src/dashboard/page.tsx`: one notice while paused.
  - `src/agents/agents.txt`: section 6 rows and the generic rule, `Version:` raised.
  - `scripts/pool.ts`: a `report` subcommand next to `hold` and `release`. `scripts/pool-test.ts` gains its smoke case.
  - `wrangler.jsonc`: two `ratelimits` bindings in each environment block (staging and production; separate namespace ids).
- **Not touched:** migrations, `src/desk/leases.ts` (asks, keeps and the sweep are unchanged), `src/desk/totals.ts`, `src/desk/export.ts`, `src/index.tsx` (no new route or schedule), the registry, other pages and assets.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State", how to pause and lift), `docs/decisions.md`.
- **Depends on:** rows 07 to 10 on `main` (desk, cutting, reading pipeline and its comparison events, Fred's hand hold), row 22 on `main` (Dashboard). Coordinates with row 23 (`add-home-and-work`), which shows the same pause notice on Work through `deskPaused` (whichever is built second adds the call), and with the two approved changes that also raise `agents.txt` (`add-archive-mark-rules`, row 12).
- **Outside the repository (Fred):** none to build. The pause is his to use. The P47 pairing rule on staging stays as it is.
