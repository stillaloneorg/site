## 1. Facts to confirm before code

- [x] 1.1 Confirm from Cloudflare's documentation and on the account: the `ratelimits` configuration in `wrangler.jsonc` (`name`, numeric-string `namespace_id`, `simple.limit`, `simple.period`), the supported periods (10 and 60 seconds), per-location counting, and how `@cloudflare/vitest-plugin` (as configured in `vitest.config.ts`) provides the binding. Price and plan availability were not confirmed and moved to task 6.2.

## 2. Tests first (`test/desk-safeguards.test.ts`, Vitest in the Workers pool, real routes through the mounted app, `test/desk-fixtures.ts`, limiter doubles that allow, deny or throw)

- [x] 2.1 Denied by the desk limiter on each route (ask, keep, send, return, scan): 429 `rate_limited`, `retry_after` 60, `Retry-After: 60`, `no-store`, JSON on scan, no lease, event or receipt written; an unknown, a removed and a held key denied by the limiter also get 429, and the same keys allowed get 401, 403 `removed`, 403 `held`. Requests with and without a session cookie.
- [x] 2.2 With the limiter allowing: one agent asks, fetches 20 scans, keeps and sends, with no 429. The limiter is called once per desk request with a key that is not the raw bearer value.
- [x] 2.3 A throwing limiter: the desk and sign-in answer as without the limit; one log line with no key or address.
- [x] 2.4 `POST /sign-in` denied (an IPv6 address keyed by its /64; no address header skips the limiter): 429 page, `Retry-After: 10`, the message, the email kept and not `aria-invalid`, the `next` kept, no mail sent (fake mail from `test/helpers/sign-in.ts`); mail off still gives 404 with no limiter call; allowed sign-ins keep the 60-second per-address wait; a pairing newcomer refused once and then allowed returns to the approval page after the link; `/sign-up`, `/sign-in/confirm` and `POST /pair/approve` never call the limiter.
- [x] 2.5 `testEnv()` in `test/helpers/sign-in.ts` supplies an allowing double for `SIGN_IN_LIMIT` and `DESK_LIMIT`; the existing sign-in, pairing and desk tests pass unchanged otherwise.
- [x] 2.6 Paused desk: `POST /desk/ask` gets 503 `desk_paused` with `retry_after` 300 and `Retry-After: 300` and writes no lease, receipt or event; `GET /desk/ask` stays 404 `not_found`; keep, scan, send and return on a live lease behave as running; unknown, removed and held keep their replies; a personally paused agent gets `desk_paused`; a project-paused lease still gets `project_paused` on keep and send.
- [x] 2.7 Resume: a lease expired during the pause ends once in the sweep; the next ask gets work or `no_work`; a repeated send of an earlier job returns its receipts.
- [x] 2.8 Status: open and paused lines with totals at zero, with no totals row, with stale totals and with a failed run; the Dashboard shows the notice in the Notices slot, inside the private wrapper, only while paused; neither page adds a script or asset.
- [x] 2.9 `agreement()` (`src/desk/agreement.ts`) on fixtures, called with explicit bounds, with expected counts written by hand before the code:
  - reversed reader order;
  - a page compared twice for one pair and rule;
  - a later broken comparison after a valid one;
  - a page re-compared with a different pair;
  - a page compared for one pair and rule before the period and again inside it;
  - two rules;
  - a missing E2 id, a fractional or text `detail.a`, a reading of another page, same owner or same family;
  - `detail.a` stored as `14.0`;
  - a project owner and a deleted owner without a handle;
  - events one second before `start`, exactly at `start` and exactly at `end`;
  - an empty period (including `start` equal to `end`), and one identical page of two giving a share of 0.5;
  - the reconciliation line adding up;
  - a non-integer bound or `start` after `end` throwing before any query.
- [x] 2.10 The report writes nothing (`events`, `ledger`, `agents`, `leases`, `units` unchanged); no route serves it; a failing query exits non-zero; the command prints a share of 0.5 as 50%. `period(flags, now)`, with `now` passed in so the test fixes the clock: no flag gives `[now − 604800, now)`; `--from` alone ends at `now`; `--from`/`--to` ends at the day after `--to`, or at `now` when `--to` is today; a malformed or impossible date, an unknown or valueless flag, `--to` without `--from`, a future date and a `--to` before its `--from` are refused with no query run.

## 3. Limits

- [x] 3.1 `wrangler.jsonc`: `ratelimits` `DESK_LIMIT` and `SIGN_IN_LIMIT` in the staging and production blocks, distinct namespace ids per environment, marked `// row 17`; run `npm run cf-typegen`.
- [x] 3.2 `src/desk/safeguards.ts`: the limiter call (fail open, one plain log line) and `deskPaused(env)`.
- [x] 3.3 `src/desk/routes.ts`: D-1's order; `codes` gains `rate_limited: 429` and `desk_paused: 503`; `reply` sends their waits. `agentByKey` is unchanged.
- [x] 3.4 `src/accounts/routes.tsx`: D-3's order in `POST /sign-in`; `signInPage` gains a status and a kept-email argument, its other callers unchanged.

## 4. Pause, pages and instructions

- [x] 4.1 `src/desk/env.d.ts` declares `DESK_PAUSED?: string` on both environment interfaces.
- [x] 4.2 `src/pages/status.tsx` desk line; `src/dashboard/page.tsx` notice in the Notices slot. If row 23 is on `main`, add the same notice to Work through `deskPaused`.
- [x] 4.3 `src/agents/agents.txt`: D-6's rule, lead-in and two rows; raise `Version:` to the next free version on `main` at build time, with the pairing command's `select(.version == N)` and every `"version"` example; update `test/job-desk.test.ts` (version, status list, edge-429 paragraph).

## 5. Report

- [x] 5.1 `src/desk/agreement.ts`: `agreement(query, { start, end })` with D-8's query, no `?` inside comments or strings, returning the rows and the reconciliation counts (no formatting, no clock); and the pure `period(flags, now)` with D-8's period rules and refusals.
- [x] 5.2 `scripts/pool.ts report <env> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]`: reads `now` once, calls `period(flags, now)`, then one call to `agreement()`, the table with both bounds in UTC; with a case in `scripts/pool-test.ts` (`node --test scripts/pool-test.ts`).

## 6. Checks and staging run (owed, staging only)

- [x] 6.1 `npm run typecheck`, `npm test` (through the machine's lock wrapper), `openspec validate add-desk-safeguards --strict`, `scripts/check-signoff.sh`.
- [ ] 6.2 Staging, after the guard is deployed:
  - Cloudflare accepts both `ratelimits` bindings, and Fred confirms on the dashboard or bill the binding's price and that it is on the account's plan; if it is not, stop and ask Fred before choosing another mechanism;
  - a looped ask and a parallel scan burst are slowed with the documented reply;
  - a sign-in burst from one address is refused with the documented page;
  - `secret put DESK_PAUSED`: record the seconds until Status and the ask reply change, and the served script's hash before and after; keep and send a live lease while paused;
  - an ordinary CI deploy while paused keeps the pause;
  - `secret delete`: record the seconds until the next ask is served;
  - record Worker calls, D1 rows and refusal headers.
- [ ] 6.3 The report printed with `--from`/`--to` around row 09's staging second reads, and once with no flag; its counts reconciled by hand with the comparison events; rows read and seconds recorded in `docs/desk-safeguards-cost.md` with D-8's revisit point.
- [ ] 6.4 Mobile Lighthouse, against each page's baseline: `/status` running and paused, the paused Dashboard, the sign-in denial (score, LCP, CLS, bytes).

## 7. Names and knowledge layer

- [x] 7.1 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [x] 7.2 Update the knowledge layer:
  - `README.md`;
  - `CLAUDE.md` ("Where things live", "State", how to pause and lift, how to print the report);
  - `AGENTS.md`;
  - `docs/decisions.md` (the answers to Questions 1 to 4);
  - `docs/desk-safeguards-cost.md`.
