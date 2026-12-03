## 1. Facts to confirm before code

- [ ] 1.1 Confirm from Cloudflare's documentation and on the account: the rate-limiting binding's configuration in `wrangler.jsonc` (`ratelimits`, `namespace_id`, `simple.limit`, `simple.period`), the supported periods (10 and 60 seconds), per-location counting, price and plan availability, and its behaviour in `@cloudflare/vitest-pool-workers`. If the binding is unavailable on the plan, stop and ask Fred before choosing another mechanism.
- [ ] 1.2 Confirm on staging that `wrangler secret put` deploys at once, that the next CI deploy keeps the secret, and that `secret delete` removes it. Record the seconds from command to changed reply.

## 2. Tests first (`test/desk-safeguards.test.ts`, Vitest in the Workers pool, real routes, `test/desk-fixtures.ts`)

- [ ] 2.1 Over the desk limit on each route (ask, keep, send, return, scan): 429 `rate_limited`, `retry_after` 60, `Retry-After: 60`, `no-store`, JSON on scan, no lease, event or receipt written; a removed or unknown key over the limit also gets 429.
- [ ] 2.2 One agent asks, fetches 20 scans one at a time, keeps and sends: no 429. Two agents share no counter.
- [ ] 2.3 A throwing limiter (stubbed binding): the desk and sign-in answer as without the limit.
- [ ] 2.4 `POST /sign-in` over the limit from one address with different emails: 429 page, `Retry-After: 10`, the message, the email kept, no mail sent (fake mail from `test/helpers/sign-in.ts`); the 60-second per-address wait still applies under the limit; `/sign-up`, `/sign-in/confirm` and `/agents/pair/approve` never call the limiter.
- [ ] 2.5 Paused desk: ask gets 503 `desk_paused` with `retry_after` 300 and `Retry-After: 300`; keep, scan, send and return on a live lease behave as running; unknown, removed and held keep their replies; a personally paused agent gets `desk_paused`; a project-paused lease still gets `project_paused` on keep and send.
- [ ] 2.6 Resume: a lease expired during the pause ends once in the sweep; the next ask gets work or `no_work`; a repeated send of an earlier job returns its receipts.
- [ ] 2.7 Status: open and paused lines with totals at zero, with no totals row, with stale totals and with a failed run; Dashboard shows the notice only while paused; neither page adds a script or asset.
- [ ] 2.8 Report SQL (`src/desk/agreement.ts`) on fixtures: reversed reader order, a page compared twice in the week, a project owner, two rules, a missing E2 id, `detail.a` stored as a float, comparisons just before and just after the week's bounds, an empty week. Expected counts are written by hand before the code.
- [ ] 2.9 The report writes nothing: `events`, `ledger`, `agents`, `leases` and `units` are unchanged after it runs; no route answers with it.

## 3. Limits

- [ ] 3.1 `wrangler.jsonc`: `ratelimits` `DESK_LIMIT` and `SIGN_IN_LIMIT` in the staging and production blocks, distinct namespace ids per environment, marked `// row 17`; run `npm run cf-typegen`.
- [ ] 3.2 `src/desk/safeguards.ts`: the limiter check (fail open, one plain log line), `deskPaused(env)`, the two reply builders.
- [ ] 3.3 `src/desk/routes.ts`: D-1's order; `codes` gains `rate_limited: 429` and `desk_paused: 503`; `reply` sends their waits. `src/agents/keys.ts`: `agentByKey` takes the hash; update its callers (`src/desk/routes.ts`, `src/agents/routes.tsx`, `test/agent-keys.test.ts`).
- [ ] 3.4 `src/accounts/routes.tsx`: the sign-in check after `postGuards`.

## 4. Pause, pages and instructions

- [ ] 4.1 `src/desk/env.d.ts` declares `DESK_PAUSED?: string`.
- [ ] 4.2 `src/pages/status.tsx` desk line; `src/dashboard/page.tsx` notice. If row 23 is on `main`, add the same notice to Work through `deskPaused`.
- [ ] 4.3 `src/agents/agents.txt`: D-6's rule, lead-in and two rows; raise `Version:` to the next free version on `main` at build time. `test/agent-instructions.test.ts` covers every status in `codes`.

## 5. Report

- [ ] 5.1 `src/desk/agreement.ts`: the D-8 query and table formatting.
- [ ] 5.2 `scripts/pool.ts report <env> [--week]`, with a case in `scripts/pool-test.ts` (`node --test scripts/pool-test.ts`).
- [ ] 5.3 On a staging-sized fixture and on staging: `EXPLAIN QUERY PLAN` and rows read, recorded in `docs/desk-safeguards-cost.md`. If the plan scans all of `events`, stop and ask before adding an index.

## 6. Checks and staging run (owed, staging only)

- [ ] 6.1 `npm run typecheck`, `npm test` (through the machine's lock wrapper), `openspec validate add-desk-safeguards --strict`, `scripts/check-signoff.sh`.
- [ ] 6.2 Staging: an agent's scan burst and a looped ask meet the limit with the documented reply; a sign-in burst from one address meets the sign-in limit; the pause set, Status and the desk reply changed (seconds recorded), a live lease kept and sent while paused, the pause lifted and the next ask served. Record Worker calls, D1 rows and refusal headers.
- [ ] 6.3 The report printed for the staging week of row 09's second reads; its counts reconciled by hand with the comparison events.
- [ ] 6.4 Mobile Lighthouse on `/status` (running and paused), against its baseline: score, LCP, CLS, bytes.

## 7. Names and knowledge layer

- [ ] 7.1 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [ ] 7.2 `README.md`, `CLAUDE.md` ("Where things live", "State", how to pause and lift, how to print the report), `AGENTS.md`, `docs/decisions.md` (the answers to Questions 1 and 2), `docs/desk-safeguards-cost.md`.
