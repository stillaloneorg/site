## 1. Membership (tests first)

- [ ] 1.1 Tests in `test/teams.test.ts` (Vitest in the Workers pool; awards through the real writers in `src/desk/reading.ts`; times passed as `at`):
  - "Invite joins after leave or removal and team creation respect the switch date": every row of the D-3 table, including same-team return, removal as a first join, a create refused after leaving this month, and a booking that a later switch replaces.
  - "A move is effective at midnight before a late tick and applies once": reads at 00:00:10 UTC before the fold, the fold, a second fold, a missed day of ticks.
  - "A retried create opens founder view once and concurrent names stay unique": same intent twice; two names equal under the key; a reserved name; a non-ASCII name and its key.
  - "Other members block founder departure and deletion. A sole founder's departure closes joins and keeps past credit".
  - "Private controls, unsafe returns and cross-origin writes are refused": a member posting founder actions, signed-out and cross-origin posts, a `next` outside the allowed patterns.
- [ ] 1.2 The migration (next free number): the columns and indexes of D-2, the fill of `name_key` for existing rows; check `EXPLAIN QUERY PLAN` for the roster, invite, search and fold reads and record it.
- [ ] 1.3 `src/teams/` membership writes (D-3), `currentTeam` and `foundedTeamWithMembers`; the fold for the minute tick (D-4) in a nested `// row 20` block of `src/index.tsx` with job key `teams`.
- [ ] 1.4 `src/desk/people.ts` `deleteAccount` (D-9); run the five test files that call it.

## 2. Pages

- [ ] 2.1 Tests:
  - "Empty launch, zero awards, no place and failed reads render distinctly": the Team tab, team page and invite page with no teams, with a team and no awards, with the board read failing, with the roster read failing.
  - "Both periods match row 19 after a move, deletion, late settlement or project award": team page figures equal `placing()` and the Teams boards at one observation; a project member listed without points.
  - "Signed-out, reset and closed invites give the right landing without a write": each D-7 state; GET writes nothing; sign-in returns to the link.
  - Rankings: team names link to `/team/<id>`; the new empty line; row 19's tests still pass.
  - No email, booking, join date or language on the public page; escaped names and descriptions; no page script; headers of D-2 and D-6.
- [ ] 2.2 `src/teams/` views and routes (D-1, D-5 to D-8), registered in one `// row 20` block of `src/index.tsx`, with `GET /account` redirecting to `/account/team`.
- [ ] 2.3 `src/accounts/session.ts` `safeNext`: the four patterns of D-1.
- [ ] 2.4 `src/rankings/page.tsx`: team name links and the empty line.
- [ ] 2.5 `public/assets/teams/v1/teams.css` from tokens; record raw and gzipped bytes.
- [ ] 2.6 `scripts/gallery-screenshots.sh`: `/account/team` and one `/team/<id>` capture.
- [ ] 2.7 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.

## 3. Records

- [ ] 3.1 Test "Restoring the desk preserves teams, moves and credit" in `test/database-operations.test.ts` (export with the new columns, restore, same pages and boards).

## 4. Checks before the pull request

- [ ] 4.1 `npm run typecheck`, `npm test`; local Lighthouse (mobile, throttled) on `/team/<id>`, `/join/<token>` and `/account/team`: score, LCP, CLS, requests, bytes, page JavaScript (expected 0).
- [ ] 4.2 Staging: clean, founder, member, invite, closed and failed states at 1440, 1024 and 390 px, light and dark; keyboard, no JavaScript, phone overflow, sign-in return; D1 rows read per view and the fold's timing after a delayed tick. Captures outside Git.
- [ ] 4.3 Knowledge layer: `README.md`, `CLAUDE.md` ("Where things live", "State", invariant 6's `/join/` line), `AGENTS.md`, `docs/decisions.md`.
