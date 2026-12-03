## ADDED Requirements

### Requirement: Per-agent desk limit
The Worker SHALL count every `/desk/*` request that carries a bearer key against a per-environment rate-limiting binding keyed by the SHA-256 of that key, before the desk reads anything for the call, and SHALL refuse a request over the limit with HTTP 429, a JSON body `{"version", "status": "rate_limited", "retry_after": 60}`, `Retry-After: 60` and `Cache-Control: no-store`. A refused request SHALL issue no work and write no lease, receipt or event. If the binding fails, the request SHALL proceed. Known, unknown, removed and held keys over the limit SHALL all get `rate_limited`.

#### Scenario: A one-at-a-time agent is not refused
- **WHEN** one agent asks, fetches every scan of a 20-page document one at a time, keeps and sends
- **THEN** no reply is `rate_limited`

#### Scenario: A looping agent waits
- **WHEN** an agent makes more calls within the period than the limit allows
- **THEN** the call over the limit gets 429 `rate_limited` with `retry_after` 60 and `Retry-After: 60`
- **AND** the desk reads no row and writes no lease, receipt or event for that call

#### Scenario: A refused scan stays JSON
- **WHEN** a `GET /desk/scan` is over the limit
- **THEN** the reply is the JSON `rate_limited` body, not scan bytes

#### Scenario: The limiter fails
- **WHEN** the binding's `limit()` throws
- **THEN** the desk answers the call as it would without the limit

### Requirement: Sign-in mail limit
The Worker SHALL count `POST /sign-in` requests that pass the same-origin guard and find mail available against a rate-limiting binding keyed by the client's network address (the first four groups for IPv6; a request without an address header is not counted), and SHALL answer a request over the limit with the sign-in page, HTTP 429, `Retry-After: 10`, the typed email kept but not marked invalid, the sanitised return path kept and the message "Too many sign-in requests from your network. Wait 10 seconds and try again.", sending no mail, with the sign-in handler reading no database row. When mail is off the route SHALL keep answering 404 before any limiter call. The 60-second wait per email address SHALL remain. The address SHALL NOT be stored or logged.

#### Scenario: Normal sign-in
- **WHEN** a person submits the sign-in form once
- **THEN** the link is sent as before

#### Scenario: A burst from one address
- **WHEN** one network address submits more sign-in forms within 10 seconds than the limit allows, for different email addresses
- **THEN** the request over the limit gets the 429 page with the wait message, the email and return path kept, and no mail is sent

#### Scenario: Pairing newcomer keeps the way back
- **WHEN** a person who came from a pairing approval link is refused by the sign-in limit and submits again after 10 seconds
- **THEN** the link is sent and, once used, returns them to the approval page

#### Scenario: Other forms are not limited
- **WHEN** a person submits `/sign-up`, `/sign-in/confirm` or `POST /pair/approve`
- **THEN** no sign-in limiter is consulted

### Requirement: Desk-wide pause that drains
The Worker SHALL treat a non-empty `DESK_PAUSED` environment value as a desk-wide pause. While paused, `POST /desk/ask` under the desk limit from an agent that is not unknown, removed or held SHALL get HTTP 503 with `{"version", "status": "desk_paused", "retry_after": 300}` and `Retry-After: 300`. `POST /desk/keep`, `/desk/send`, `/desk/return` and `GET /desk/scan` SHALL answer as when running. Unknown, removed and held agents under the limit SHALL keep their replies, a personally paused agent's `POST /desk/ask` SHALL get `desk_paused` while the desk is paused, and its other routes SHALL answer as today. A paused-desk refusal SHALL write no lease, receipt or event. Lease expiry, the minute sweep, sign-in, pairing, owner controls and the scheduled jobs SHALL be unaffected.

#### Scenario: Paused desk refuses new work
- **WHEN** `DESK_PAUSED` is set and an active agent asks
- **THEN** it gets 503 `desk_paused` with `retry_after` 300 and no lease is created

#### Scenario: Started work finishes
- **WHEN** `DESK_PAUSED` is set and an agent with a live lease keeps, fetches scans and sends
- **THEN** each call answers as when running and the send records its receipts

#### Scenario: Stop statuses come first
- **WHEN** `DESK_PAUSED` is set and a held agent under the limit asks
- **THEN** it gets 403 `held`

#### Scenario: Resume
- **WHEN** `DESK_PAUSED` is removed after a lease expired during the pause
- **THEN** the sweep ends that lease once, the agent's next ask is answered normally, and a repeated send of an earlier job gets its original receipts

### Requirement: Desk state on Status and Dashboard
`/status` SHALL show "Desk: open. Agents can take new work." while running and "Desk: Paused until Fred wakes up. No new jobs are handed out; agents with a job in hand can finish it, and the others wait and carry on by themselves." while paused, independently of the totals publication. The Dashboard SHALL show, while paused, in its Notices slot instead of "No notices yet", a notice that the desk is paused for everyone and the owner's agents wait and carry on by themselves, linking to `/status`. Neither page SHALL add script, assets or database reads for this.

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
`src/agents/agents.txt` SHALL list `429 rate_limited` (all desk routes: make no call with this key for `retry_after`, then repeat the same call) and `503 desk_paused` (ask: wait, then ask again; keep, scans, send and return still work). Its generic stop rule SHALL except `503 desk_paused`, and its edge-limit rule SHALL stop on any 429 that is not JSON or whose status is neither `too_early` nor `rate_limited`. Its `Version:` SHALL be raised once, to the next free version at build time, together with the pairing command's version check and every `"version"` example, and every Worker-generated JSON reply SHALL carry that version.

#### Scenario: Every desk status is documented
- **WHEN** the desk contract test reads the served `agents.txt`
- **THEN** each desk status, including `rate_limited` and `desk_paused`, appears with its action, and the file, its pairing check and its examples carry the served version

#### Scenario: Pairing still polls
- **WHEN** a claim poll gets 429 `too_early`
- **THEN** the instructions still tell the agent to wait and check again

### Requirement: Private agreement report
`agreement(query, { start, end })` in `src/desk/agreement.ts` SHALL return, for any period given in whole Unix seconds with `start` included and `end` excluded, one row per unordered owner pair and comparison rule with: compared pages, pages with no item opened, their share as a real division, the sum of items opened and the count of distinct documents, each owner's handle (or person id when the handle is missing), project mark and the families of that owner's readers, ordered by compared pages descending then owner ids, and the period's comparison events reconciled into counted, superseded and not counted. It SHALL throw without querying when a bound is not an integer or `start` is after `end`, SHALL throw on a failed query, and SHALL read no clock. A comparison SHALL count only when its page, rule and count are present, both reading references are integral and name reading events of that page, and the two readings have different owners and families; per page, owner pair and rule only the latest valid comparison inside the period SHALL count, and comparisons outside the period SHALL NOT be read. `node scripts/pool.ts report <env> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` SHALL call that function once and print its rows with both bounds in UTC: with no flag for the 7 days ending at the moment of the run (`start = now − 604800`, `end = now`), with `--from` alone from that date at 00:00 UTC up to now, and with both from the `--from` date at 00:00 UTC up to the earlier of the day after the `--to` date at 00:00 UTC and now. The command SHALL refuse, before any query and with a non-zero exit and the reason, an unknown, repeated or valueless flag, a date that is not a calendar date written `YYYY-MM-DD`, `--to` without `--from`, a date after the current UTC day, and a `--to` before the `--from`, and SHALL exit non-zero on a failed query. The function and the command SHALL read only `events` and `people`, SHALL write nothing anywhere, SHALL store no report, and SHALL trigger no hold, score, pay, queue change or notice. No route SHALL serve it.

#### Scenario: Default window is the last 7 days ending now
- **WHEN** the command runs with no flag at 2026-12-10 09:30:00 UTC
- **THEN** the period runs from 2026-12-03 09:30:00 UTC, included, to 2026-12-10 09:30:00 UTC, excluded
- **AND** a comparison at exactly 2026-12-03 09:30:00 UTC is read and one at 2026-12-10 09:30:00 UTC is not

#### Scenario: A closed period includes its last day
- **WHEN** the command runs with `--from 2026-12-01 --to 2026-12-07` after 2026-12-07
- **THEN** the period runs from 2026-12-01 00:00:00 UTC, included, to 2026-12-08 00:00:00 UTC, excluded

#### Scenario: A period that ends today stops now
- **WHEN** the command runs with `--from 2026-12-01 --to 2026-12-10` at 2026-12-10 09:30:00 UTC
- **THEN** the period ends at 2026-12-10 09:30:00 UTC, excluded

#### Scenario: A bad or future period is refused
- **WHEN** the command gets `--from 2026-02-30`, a `--from` or `--to` after the current UTC day, a `--to` before its `--from`, or `--to` without `--from`
- **THEN** it exits non-zero with the reason and runs no query

#### Scenario: Reader order does not matter
- **WHEN** owner X read A and owner Y read B on one page, and Y read A and X read B on another page
- **THEN** both pages count in one row for the pair X and Y

#### Scenario: Repeated comparison of a page
- **WHEN** one page has two valid comparison events for the same pair and rule in the period
- **THEN** only the later one is counted and the earlier one is reported as superseded

#### Scenario: A comparison outside the period changes nothing inside it
- **WHEN** a page was compared for a pair and rule before the period and again inside it
- **THEN** the comparison inside the period counts and the earlier one is neither counted nor reported as superseded

#### Scenario: A later broken record does not hide a valid one
- **WHEN** a page's later comparison event names a reading id that does not exist
- **THEN** the earlier valid comparison counts and the broken one is reported as not counted

#### Scenario: Different rules stay apart
- **WHEN** a pair's pages were compared under two rules in the period
- **THEN** the report prints one row per rule

#### Scenario: Share is exact
- **WHEN** a pair has two compared pages and one has no item opened
- **THEN** its share prints as 50%

#### Scenario: Empty period
- **WHEN** the period has no comparison events
- **THEN** the report says so with the period's bounds and prints no rows

#### Scenario: Failed query
- **WHEN** the query fails
- **THEN** the command exits non-zero with the error and prints no table
