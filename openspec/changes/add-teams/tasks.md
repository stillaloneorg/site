## 1. Membership (tests first)

- [x] 1.1 Tests in `test/teams.test.ts` (Vitest in the Workers pool; awards through the real writers in `src/desk/reading.ts`; times passed as `at`):
  - "Invite joins after leave or removal and team creation respect the switch date": every row of the D-3 table, including same-team return (with a booking elsewhere cleared), removal counted as leaving, a create refused after leaving this month, a booking that a later switch replaces, a stale form (`expect`) refused, and founder actions on a member whose booking is due but not yet copied.
  - "A move is effective at midnight with no scheduled job": reads at 00:00:10 UTC; a later team write by the same person copies the due booking once; an award and a team write whose request time is before midnight committing after it.
  - "A retried create opens founder view once and concurrent names stay unique": same intent twice; two names equal under the key; a reserved name; a non-ASCII name and its key.
  - "Other members block founder departure and deletion. A sole founder's departure closes joins and keeps past credit".
  - "Private controls, unsafe returns and cross-origin writes are refused": a member posting founder actions, signed-out and cross-origin posts, a `next` outside the allowed patterns.
  - "An accepted request is a join under the timing rule": ask, cancel and ask again; accept of a person with no team (now), of a member of another team (booked for the first, with `team_ask_accepted` carrying that instant), of a person who left or was removed this month (booked), of a person returning to the team they left (now), of a person with a booking elsewhere (replaced); an Accept refused when the asker was meanwhile made founder of a team with others; a retried Accept or Decline with the same `intent` returns the first receipt.
  - "Request limits stop flooding": a second open request to one team, a fourth open request, a re-ask after a decline this month (allowed from 00:00 UTC on the first), and asks to an open, closed or founderless team are refused with no event.
  - "Requests end with the team, the founder's change or another join": Create, Join, Switch, an invite join and another team's Accept withdraw the asker's open requests; Close and the deletion of a sole founder answer them `closed`; opening the team answers them `opened`; Make founder keeps them; leaving or removal elsewhere keeps them; each in the causing write's batch with no extra event.
- [x] 1.2 The migration (next free number): the columns, indexes and `team_requests` table of D-2 (existing teams keep an empty `name_key`); check `EXPLAIN QUERY PLAN` for the roster, invite, search, founder's waiting-list and Dashboard notice reads and record it.
- [x] 1.3 `src/teams/` membership writes (D-3), `currentTeam` and `foundedTeamWithMembers`.
- [x] 1.4 `src/teams/` request writes (D-12): ask, cancel, accept and decline, and the request clean-up inside the D-3 writes.
- [x] 1.5 `src/desk/people.ts` `deleteAccount` (D-9), including deletion against a join and against an Accept in both orders, and the deletion of the person's requests; run the six test files that call it.

## 2. Pages

- [x] 2.1 Tests:
  - "Empty launch, zero awards, no place and failed reads render distinctly": the Team tab, team page and invite page with no teams, with a team and no awards, with the board read failing, with the roster read failing.
  - "Both periods match row 19 after a move, deletion, late settlement or project award": team page figures equal `placing()` and the Teams boards at one observation; a project member listed without points.
  - "Signed-out, reset and closed invites give the right landing without a write": each D-7 state; GET writes nothing; sign-in returns to the link.
  - Rankings: team names link to `/team/<id>`; the new empty line; row 19's tests still pass.
  - No email, booking, join date or language on the public page; escaped names and descriptions; no page script; headers of D-2 and D-6.
  - "Asker and founder see each request state": "Ask to join", "Asked on … · Cancel request", the three-request line, the declined line, "Your requests" with zero to three rows, "Sign in to ask to join" signed out; the founder's "Asked to join" with "N waiting", oldest first, at most 50 then "and more waiting", "No one is waiting." and a failed read; members and visitors see no request.
  - Dashboard (`test/dashboard.test.ts`): each D-12 notice line with its date and `/team/<id>` link, answers older than 30 days not listed, at most three entries merged newest first, "Not available right now" when the request read fails while the rest of the page renders, and row 22's "No notices yet" test still passes.
- [x] 2.2 `src/teams/` views and routes (D-1, D-5 to D-8, D-12), registered in one `// row 20` block of `src/index.tsx`, with `GET /join` for the invite cookie.
- [x] 2.3 `src/accounts/session.ts`: `safeNext` whole-path checks for `/account/team`, `/join` and `/team/<id>` (with tests for suffixes, encoded separators and other origins); the `sa_invite` cookie lifetime.
- [x] 2.4 `src/rankings/page.tsx`: team name links and the empty line with its "Create or join a team" link.
- [x] 2.5 `public/assets/teams/v1/teams.css` from tokens; record raw and gzipped bytes.
- [x] 2.6 `test/agent-pairing.test.ts`: its scan of pages holding guarded forms visits the Team tab in its no-team, member, booked and founder views, the public team page and the invite landing, and the founder view with a request waiting, so every new guarded action (`/create`, `/join`, `/leave`, `/cancel`, `/edit`, `/invite`, `/remove`, `/founder`, `/close`, `/ask`, `/unask`, `/accept`, `/decline`, `POST /join`) is reached.
- [x] 2.7 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [x] 2.8 `src/dashboard/page.tsx`: the team request read and its entries in the Notices slot (D-12).

## 3. Records

- [x] 3.1 Test "Restoring the desk preserves teams, moves, requests and credit" in `test/database-operations.test.ts` (export with the new columns and `team_requests`, restore, same pages, boards, waiting lists and notices).
- [x] 3.2 `src/desk/export.ts`: `team_requests` in `tables`, before `people`.

## 4. Checks before the pull request

- [x] 4.1 `npm run typecheck`, `npm test`; local Lighthouse (mobile, throttled) on `/team/<id>`, `/join` (with the invite cookie set) and `/account/team`: score, LCP, CLS, requests, bytes, page JavaScript (expected 0).
- [ ] 4.2 Staging: clean, founder, member, invite, request (asked, waiting, accepted, declined), closed and failed states, and the Dashboard notice, at 1440, 1024 and 390 px, light and dark; keyboard, no JavaScript, phone overflow, sign-in return; D1 rows read per view. Captures outside Git.
- [x] 4.3 Knowledge layer: `README.md`, `CLAUDE.md` ("Where things live", "State", invariant 6's `/join/` line), `AGENTS.md`, `docs/decisions.md`.
