## Why

Decision 54 puts teams at launch: create, join, leave, a team page and a team ranking. Decisions 152 and 193 fix the rules: one team at a time; a first join is immediate; a switch, or leaving and joining another team in the same month, takes effect on the first of next month; points stay with the team the person was in when the work was accepted. Fred approved the Team tab of `13-design/round2/account.html` (variation B, reworked in round 2 so creating, managing and switching are visible). Row 03 already stores `teams` (id and name), each person's current and booked team (`people.team`, `team_next`, `team_next_from`) and the team at acceptance on every award (`ledger.team`). Row 19 (`add-rankings`, on `main`) ranks teams from `ledger.team` and leaves team names unlinked "until row 20". Today nothing lets a person create or join a team, and the shell's "Profile and team" link (`/account`) answers 404.

## What Changes

- **Team tab at `/account/team`** (signed in): three views from the session, as in the approved mockup. No team: "Create a team" and "Join a team" (search and a short list). Member: the team card, members, "Switch team", "Leave team", and "Moving to … on 1 January 2027 · Cancel" while a switch is booked. Founder: the member view plus editing the name and one-line description, "Who can join" (anyone, or by invite link only), the invite link with "Reset link", "Remove" and "Make founder" on each member, and "Close the team" (shown disabled, with the reason, while others are in the team). Plain forms, no page script.
- **Public team page at `/team/<id>`**: name, description, founder and current members, This month and All time points and place from row 19's lookup, the season and the "as of" time, and a Join button where the visitor may join. The id is fixed at creation, so a rename keeps the link.
- **Invite landing at `/join/<token>`**: keeps the invite in a short-lived cookie, then explains the team and what joining does for this visitor (join now, join on the first of next month, already a member, link reset, team closed), then joins on a button press.
- **The timing rule enforced in the write**, not in the page: first join now; switch, or join another team after leaving or being removed this month, on the first of next month (00:00 UTC); a due booking becomes current at that instant for every read, without any scheduled job.
- **One small migration** (next free number at build time) adds columns to `teams` (description, founder, who can join, invite token, created and closed times, a normalised name key with a unique index) and to `people` (date joined, and the team left and when, to tell a first join from a same-month move), plus two indexes. No new table, cron, job or binding.
- **Rankings links**: row 19's team names link to `/team/<id>`; its Teams-view empty line drops "Teams open with the team pages." and links "Create or join a team" to `/account/team`.
- **Deletion**: `deleteAccount` clears membership and bookings in the same batch, closes a team whose sole member was its founder, and refuses while the person founds a team with other members (R009).
- **`/account`** stays row 21's: row 20 serves only `/account/team`; until row 21 lands, the Team tab is reached from the Rankings Teams view (its empty line links "Create or join a team"), team pages and invite pages.

Questions 4 and 5 ask Fred about two rules that limit people: whether removal counts as leaving, and whether a person who left a team this month may found one at once.

Left out: "Ask to join" with founder approval (Question 1), the mockup's "Points per day" chart (Question 2), acceptance of the founder role (Question 3), team badges, chat, notifications, a second board, a membership history table.

## How this serves newcomers first, then efficiency (P123)

A volunteer who only lends compute never has to touch teams: work and points are the same with no team. A newcomer who wants one joins an open team with one button, or opens a friend's invite link that says in one sentence what will happen and when, and comes back to the same page after signing in. Nothing to install, nothing to configure; the move date is written out in words ("Moving to Plate Readers on 1 January 2027"). For efficiency: no new table, cron or script; team points reuse row 19's one grouped read kept for 60 seconds; every team read is indexed and bounded; a booked move needs no scheduled job, because every read already computes the team at the request time.

## Capabilities

### New Capabilities

- `teams`: team membership, timing rule, team pages, invite links, founder controls, and the links from Rankings.

### Modified Capabilities

None. (`rankings` is not yet an archived spec; the two line changes to row 19's page are stated as `teams` requirements.)

## Impact

- **New files (build):** `src/teams/` (routes, views, membership writes), `public/assets/teams/v1/teams.css`, `test/teams.test.ts`, one migration in `migrations/`.
- **Edits outside the new files:** `src/index.tsx` (one `// row 20` block for the routes); `src/accounts/session.ts` (`safeNext` accepts `/account/team`, `/join` and `/team/<id>`, whole-path checks; one cookie lifetime for a pending invite);  `src/desk/people.ts` (`deleteAccount`: membership clean-up, sole-founder closure, founder refusal; callers today are tests only: `test/accounts.test.ts`, `test/agent-keys.test.ts`, `test/agent-pairing.test.ts`, `test/event-log.test.ts`, `test/rankings.test.ts`, `test/sign-in.test.ts`); `src/rankings/page.tsx` (team name links, one empty-state line) and its test; `test/agent-pairing.test.ts` (its scan of guarded forms covers row 20's pages). `scripts/gallery-screenshots.sh` is not changed: it runs signed out on an empty database, so team captures belong to the staging run.
- **Not touched:** `src/desk/export.ts` (it exports `teams` and `people` with `SELECT *`, so new columns travel; the restore test gains a case), award writers, `src/desk/accept.ts`, shell, tokens, Terms, `wrangler.jsonc`, other rows' blocks.
- **Interfaces for other rows:** `currentTeam(db, person, at)` for rows 21 and 22 (name, link, or none, or unavailable); `foundedTeamWithMembers(db, person)` for row 27's deletion page.
- **Knowledge layer, in the build:** `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.
