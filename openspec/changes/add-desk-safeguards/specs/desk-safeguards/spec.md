## ADDED Requirements

### Requirement: Per-agent desk limit
The Worker SHALL count every `/desk/*` request that carries a bearer key against a per-environment rate-limiting binding keyed by the SHA-256 of that key, before any database read, and SHALL refuse a request over the limit with HTTP 429, a JSON body `{"version", "status": "rate_limited", "retry_after": 60}`, `Retry-After: 60` and `Cache-Control: no-store`. A refused request SHALL write nothing and issue no work. If the binding fails, the request SHALL proceed.

#### Scenario: An honest agent is never refused
- **WHEN** one agent asks, fetches every scan of a 20-page document one at a time, keeps and sends
- **THEN** no reply is `rate_limited`

#### Scenario: A looping agent waits
- **WHEN** an agent makes more calls within the period than the limit allows
- **THEN** the call over the limit gets 429 `rate_limited` with `retry_after` 60 and `Retry-After: 60`
- **AND** no database row is read or written for that call

#### Scenario: A refused scan stays JSON
- **WHEN** a `GET /desk/scan` is over the limit
- **THEN** the reply is the JSON `rate_limited` body, not scan bytes

#### Scenario: The limiter fails
- **WHEN** the binding's `limit()` throws
- **THEN** the desk answers the call as it would without the limit

### Requirement: Sign-in mail limit
The Worker SHALL count `POST /sign-in` requests that pass the same-origin guard against a rate-limiting binding keyed by the client's network address, and SHALL answer a request over the limit with the sign-in page, HTTP 429, `Retry-After: 10`, the email field kept and the message "Too many sign-in requests from your network. Wait 10 seconds and try again.", sending no mail and reading no database row. The 60-second wait per email address SHALL remain. The address SHALL NOT be stored or logged.

#### Scenario: Normal sign-in
- **WHEN** a person submits the sign-in form once
- **THEN** the link is sent as before

#### Scenario: A burst from one address
- **WHEN** one network address submits more sign-in forms within 10 seconds than the limit allows, for different email addresses
- **THEN** the request over the limit gets the 429 page with the wait message and no mail is sent

#### Scenario: Other forms are not limited
- **WHEN** a person submits `/sign-up`, `/sign-in/confirm` or a pairing approval
- **THEN** no sign-in limiter is consulted

### Requirement: Desk-wide pause that drains
The Worker SHALL treat a non-empty `DESK_PAUSED` environment value as a desk-wide pause. While paused, `POST /desk/ask` from an agent that is not unknown, removed or held SHALL get HTTP 503 with `{"version", "status": "desk_paused", "retry_after": 300}` and `Retry-After: 300`. `POST /desk/keep`, `/desk/send`, `/desk/return` and `GET /desk/scan` SHALL answer as when running. Unknown, removed and held agents SHALL keep their replies, and a personally paused agent SHALL get `desk_paused` while the desk is paused. Lease expiry, the minute sweep, sign-in, pairing, owner controls and the scheduled jobs SHALL be unaffected.

#### Scenario: Paused desk refuses new work
- **WHEN** `DESK_PAUSED` is set and an active agent asks
- **THEN** it gets 503 `desk_paused` with `retry_after` 300 and no lease is created

#### Scenario: Started work finishes
- **WHEN** `DESK_PAUSED` is set and an agent with a live lease keeps, fetches scans and sends
- **THEN** each call answers as when running and the send records its receipts

#### Scenario: Stop statuses come first
- **WHEN** `DESK_PAUSED` is set and a held agent asks
- **THEN** it gets 403 `held`

#### Scenario: Resume
- **WHEN** `DESK_PAUSED` is removed after a lease expired during the pause
- **THEN** the sweep ends that lease once, the agent's next ask is answered normally, and a repeated send of an earlier job gets its original receipts

### Requirement: Desk state on Status and Dashboard
`/status` SHALL show "Desk: open. Agents can take new work." while running and "Desk: Paused until Fred wakes up. Agents finish their current jobs and wait; nothing is lost." while paused, independently of the totals publication. The Dashboard SHALL show, while paused, a notice that the desk is paused for everyone and the owner's agents wait and carry on by themselves, linking to `/status`. Neither page SHALL add script, assets or database reads for this.

#### Scenario: Paused with every counter at zero
- **WHEN** the desk is paused and the totals publication holds zeros
- **THEN** Status shows the paused line, "Finished documents" 0 and the publication time in UTC

#### Scenario: Running with no totals
- **WHEN** the desk is running and no totals row exists
- **THEN** Status shows the open line and "No totals available"

#### Scenario: Dashboard while paused
- **WHEN** a signed-in owner opens the Dashboard while the desk is paused
- **THEN** the pause notice with its Status link appears and the agents' own states are unchanged

### Requirement: Agent instructions for the new replies
`src/agents/agents.txt` SHALL list `429 rate_limited` (all desk routes: wait `retry_after`, then repeat the same call) and `503 desk_paused` (ask: wait, then ask again; keep, send and return still work). Its generic stop rule SHALL except `503 desk_paused` and JSON `rate_limited`, and still stop on a non-JSON 429. Its `Version:` SHALL be raised once, to the next free version at build time, and every reply SHALL carry that version.

#### Scenario: Every desk status is documented
- **WHEN** the instruction test reads the desk's status codes
- **THEN** each status, including `rate_limited` and `desk_paused`, appears in the served `agents.txt`

### Requirement: Private agreement report
`node scripts/pool.ts report <env> [--week <Monday>]` SHALL print, for one completed UTC week, one row per unordered owner pair and comparison rule with: compared pages (latest comparison per page in the week), pages with no item opened, their share and distinct documents, each owner's handle and project mark, sorted by identical pages then compared pages, and a line counting comparisons it could not count. It SHALL read only `events` and `people`, write nothing anywhere, and trigger no hold, score, pay, queue change or notice. No route SHALL serve it.

#### Scenario: Reader order does not matter
- **WHEN** owner X read A and owner Y read B on one page, and Y read A and X read B on another page
- **THEN** both pages count in one row for the pair X and Y

#### Scenario: Repeated comparison of a page
- **WHEN** one page has two comparison events in the week
- **THEN** only the later one is counted

#### Scenario: Incomplete records
- **WHEN** a comparison event names a reading id that does not exist
- **THEN** it is counted only in the "not counted" line

#### Scenario: Different rules stay apart
- **WHEN** a pair's pages were compared under two rules in the week
- **THEN** the report prints one row per rule

#### Scenario: Empty week
- **WHEN** the week has no comparison events
- **THEN** the report says so and prints no rows
