## Context

On `main` (8bc110f, rows 01 to 10, 19, 22, 24, 25, 26):

- `migrations/0001_desk.sql`: `teams(id, name)` with no unique name; `people.team`, `people.team_next`, `people.team_next_from` reference it; `ledger.team` holds the team at acceptance; `events` is append-only (triggers) with kind `account` allowed and free-text `action`.
- `src/desk/people.ts`: `effectiveTeam(at)` returns the booked team once `at >= team_next_from`; `deleteAccount` records the effective team on its event and clears identity and sessions, leaving membership fields set. Its callers are tests only (row 27 will call it).
- `src/desk/reading.ts`: `settlePage` and `decideLine` write `ledger.team` from the effective team at the accepting event, so a booked switch already counts from its first instant even if nothing copies it into `people.team`.
- `src/desk/write.ts`: `write(db, kind, key, statements)` returns the receipt of an earlier event with the same key, so a retried request never repeats a change; the first statement inserts the event, and a guard that yields a `NULL` key aborts the whole batch (the `deleteAccount` pattern).
- `src/rankings/board.ts` (row 19): `readBoards(db, at)` is the one grouped read of counted and released awards of non-project people, kept 60 seconds per isolate and keyed by month; `buildBoards(kept, scope)` builds the boards (team boards keep deleted members' rows and drop rows with no team); `placing(db, { team, period, collection, at, kept? })` returns `placed`, `no_place`, `unknown` or `unavailable` with per-board place and points, the season and `asOf`; `rankingsUrl(scope)`. `src/rankings/page.tsx` prints team names unlinked and, in Teams view with no team rows, "No team has accepted work yet. Teams open with the team pages." (row 19 Question 5, chosen (a)).
- `src/accounts/session.ts`: `requirePerson`, `safeNext` (a fixed list; anything else returns `/`); `src/accounts/routes.tsx`: `postGuards` (headers and same origin). `src/accounts/handle.ts`: `reservedHandles`.
- The shell links "Profile and team" to `/account`, which has no handler.
- The minute cron runs totals, registry sync and lease sweep through `runJob` (`src/index.tsx`, row 03 block, with nested row 05 and 07 blocks); the nightly export dumps `teams` and `people` with `SELECT *` (`src/desk/export.ts`).

Approved design: `13-design/round2/account.html`, Team tab (decision 166; Fred's notes: "Profile and team: B, but how do people create, manage and switch teams?", answered by round 2), `13-design/round2/spec-round2.md` (account). No mockup draws the public team page; it reuses the Team tab's card, read-only. Sources: decisions 54, 152, 175, 176, 177, 181, 189, 193, 197, 199 in `08-brainstorm/decisions-2026-11-28.md`; P21, P80, P109, P123 in `14-panel/decisoes.md`; `12-plan/walkthrough/results.md` R009, R046 to R052, R061; `12-plan/data-inventory/` (E10, R5, R6, F-32). The prompt is `12-plan/20-prompt-add-teams.md`; where it and the approved mockup differ, the mockup wins and the difference is stated here (D-11).

## Goals / Non-Goals

**Goals:** the approved Team tab, a public team page and invite landing that are true with no teams at all; "Ask to join" for invite-only teams with the founder's answer on the asker's Dashboard (Answer 1, D-12); decision 193 enforced at commit time; team points from row 19's one source; one small table for requests and no cron or page script.

**Non-Goals:** the "Points per day" chart (Answer 2), the Profile and Account tabs (row 21), the Dashboard itself (row 22; this row adds only its team notice to row 22's slot, D-12), reports of team names (row 27), deletion pages (row 27), tracking (row 33), team badges, chat, email.

**Newcomers first, then efficiency (P123).** A volunteer who only lends compute never meets teams. One who wants a team joins an open one with one button, opens a friend's invite link, or asks an invite-only team with one button and is told in one sentence what happens next and where the answer will appear; a founder answers each request with one button. Every date is written out in words. Efficiency: one small table and one indexed read per view for requests, no cron, job or page script; team points reuse row 19's kept read.

## Decisions

### D-1. Routes and ownership with row 21

All in one `// row 20` block of `src/index.tsx`, handlers in `src/teams/`:

| Route | Who | What |
| --- | --- | --- |
| `GET /team/:id` | anyone | public team page (D-6) |
| `GET /join/:token` | anyone | keeps the token in a cookie and redirects to `/join` (D-7) |
| `GET /join` | anyone | invite landing, from the cookie (D-7) |
| `POST /join` | signed in | join through the invite in the cookie |
| `GET /account/team` | signed in (`requirePerson`) | Team tab (D-5); `?q=` searches teams |
| `POST /account/team/create`, `/join`, `/leave`, `/cancel`, `/edit`, `/invite`, `/remove`, `/founder`, `/close` | signed in | the writes of D-3 |
| `POST /account/team/ask`, `/unask`, `/accept`, `/decline` | signed in | the request writes of D-12 |

Every POST runs `requirePerson` and `postGuards`, carries a hidden `intent` value (16 random bytes, made when the form is rendered) and, on the person's own Join, Switch and Cancel, the state the form was drawn from (`expect`: their effective team and booking), and answers with a redirect to the page it came from (post, redirect, get; a successful invite join goes to the Team tab instead, D-7), carrying a short result code in the query (`?done=joined`) that the page turns into one sentence. An unknown team id answers row 25's 404 page; a failed read of the team row answers row 25's 500 page; a failed read of anything else on the page shows that part as "Not available right now" (D-8). Pages render in `Shell` with `cookieTheme(c)` and the session user as `benchmarkPage` does, `current="Profile and team"` on the Team tab.

`safeNext` gains `/account/team`, `/join` and `/team/<id>`, each matched against the whole path (`^/team/[a-z0-9](?:[a-z0-9-]{0,33}[a-z0-9])?$`; no query, suffix, encoded separator or other origin), so "Sign in to join" returns the visitor to the page they came from, by either sign-in. An invite token never enters a sign-in address or a page address after the first redirect: D-7 carries it in a cookie.

An invalid Create or Edit (name taken, too long, reserved) re-renders the Team tab with the person's input kept, the title prefixed "Error: " and one `role="alert"` line, as rows 04 and 06 do; `write()` runs first, so a retried `intent` still returns the first receipt. Every page holding one of these forms answers `Referrer-Policy: same-origin` or the site default, never `no-referrer`, because a browser posts a form from a `no-referrer` page with `Origin: null`, which `postGuards` refuses (`src/agents/routes.tsx`, the `/pair/approve` note); the route scan in `test/agent-pairing.test.ts` ("No page holding a guarded form sends no-referrer") gains row 20's pages and forms.

`/account` itself (the shell's "Profile and team" link and its exact sign-in return) belongs to row 21, which serves the Profile and Account parts there and links its "Team" tab to `/account/team`. Until row 21 is on `main`, `/account` keeps answering 404, as it does today; the Team tab is reached from the Rankings Teams view, whose empty line gains "Create or join a team" linking to `/account/team` (so it is reachable at a clean launch, with no team yet), and from team and invite pages. The Team tab's own tab strip shows "Profile" and "Account" as plain text until then. Whichever of rows 20 and 21 lands second turns the tab names into links.

### D-2. Storage

One migration, the next free number at build time:

- `teams` gains `name_key TEXT` (unique index where not null), `description TEXT`, `founder TEXT` (a person id, checked by the writes; no declared foreign key, because `people` already references `teams` and the export and restore order in `src/desk/export.ts` and `test/database-operations.test.ts` needs each table before the tables it references), `open INTEGER NOT NULL DEFAULT 0 CHECK (open IN (0, 1))` (1 = anyone may join from the list), `invite TEXT` (unique index where not null), `created_at INTEGER`, `closed_at INTEGER`.
- `people` gains `team_since INTEGER` (when the current membership took effect), `left_team TEXT REFERENCES teams(id)` and `left_at INTEGER` (the last departure, by leaving or removal, D-3).
- Indexes: `people(team)`, `people(team_next)`.
- A new table `team_requests` for "Ask to join" (D-12): `person TEXT NOT NULL REFERENCES people(id)`, `team TEXT NOT NULL REFERENCES teams(id)`, `asked_at INTEGER NOT NULL`, `answer TEXT CHECK (answer IN ('accepted', 'declined', 'closed', 'opened'))` (`NULL` while open), `answered_at INTEGER`, `PRIMARY KEY (person, team)`, and the index `team_requests(team, asked_at) WHERE answer IS NULL` for the founder's list.

New teams get `open = 1` unless the founder picks "By invite link only". Existing rows (production has none; staging may have test rows) keep `name_key`, `founder`, `invite` and `created_at` empty and `open = 0`: such a team keeps its id, name, members and credit, shows no founder and no founding date, accepts no joins, and does not block a new team's name (SQLite cannot apply the NFKC normaliser in a migration, and a second normaliser would disagree with the first). Fred can set a founder by hand if one is ever needed (Risks).

**Team id.** Made once at creation from the name: ASCII letters and digits of the normalised name joined by `-`, at most 30 characters (`southern-cross`); if that is empty or taken, the same with `-` and four random lowercase letters or digits (`team-k7q2`); a primary-key collision in a race ("Night-Shift" and "Night Shift" both making `night-shift`) is retried once with the random suffix. An id made from a name survives a rename, so an offensive name leaves its id behind until Fred changes it by hand (row 27's reports). Pattern `^[a-z0-9](?:[a-z0-9-]{0,33}[a-z0-9])?$`. It never changes; a rename keeps every link.

**Names.** Stored trimmed with inner runs of spaces made one; 2 to 30 characters [mockup limit: `account.html`, "Team name"], any script; no control or format characters. `name_key` is the NFKC form, lower-cased, spaces made one: two names equal under it cannot both exist, closed teams included, and the unique index decides a race. A name whose `name_key` with spaces, `-` and `_` removed is one of the impersonation entries of `reservedHandles` with `_` removed (`admin`, `staff`, `moderator`, `stillalone`, `formervolunteer`) is refused; route names in that list ("Archive", "Work", "Docs") stay allowed, because teams live under `/team/<id>`. Description: 0 to 100 characters, one line [mockup]. Offensive names go to row 27's reports (decision 189); this row adds no word list.

**Invite token.** 16 random bytes, base64url (`^[A-Za-z0-9_-]{22}$`), stored as is in `teams.invite` (the founder must be able to see the link again; the nightly export, which already holds emails, is private). Reset writes a new token; closure clears it, so a closed team's old link reads like a reset one. It is a team capability, not a key, pairing or sign-in link (invariant 6 does not list it): a leaked link lets someone join, and the founder resets it and removes them. It never enters a sign-in address, a stored `next` value or the GitHub sign-in state (D-7). `GET /join/<token>`, whose address carries it, answers `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow` in every environment, and only redirects; the founder's Team tab, which shows it, answers `private, no-store`. If Workers Logs are ever turned on, `/join/` joins the excluded paths (written in `CLAUDE.md` invariant 6 at build time).

**Events.** E10 "team changed": kind `account`, one action per write (`team_created`, `team_joined`, `team_booked`, `team_cancelled`, `team_left`, `team_removed`, `team_founder`, `team_edited`, `team_invite_reset`, `team_closed`, and for D-12 `team_asked`, `team_ask_cancelled`, `team_ask_accepted`, `team_ask_declined`), `person` = the actor, `team` = the team acted on, `ref` = the other person where there is one (removed member, new founder, the asker a founder answers), `n` = the instant the change takes effect (for an accepted request, when the asker's membership takes effect). `idem_key` = `team:<actor>:<intent>`. No name, description, token or email in `detail`.

### D-3. The timing rule

Let `T` = `people.team`, `N` = `team_next`, `F` = `team_next_from`, `t` = the request time, `M` = the first instant of the next UTC month. The effective team at `t` is `effectiveTeam(t)` (row 03): `N` when `t >= F`, else `T`. "Left this month" = `left_at` at or after the first instant of the current UTC month.

| Action (actor) | Allowed when | Result | Event, `n` | The person sees |
| --- | --- | --- | --- | --- |
| Create team X (anyone) | no effective team, no booking, not left a team this month | X created, founder = actor, member now | `team_created`, `t` | founder view, "You founded X. Send this link to the people you want in it." |
| Join X (list if X open; invite always) | no effective team and no booking, and not left a team this month; or left X itself this month (with or without a booking) | member of X now, `team_since = t`; a booking to another team, if any, cleared | `team_joined`, `t` | "You joined X." (and "Your move to B is cancelled." when a booking was cleared) |
| Join X | no effective team, left another team this month (a booking not yet due is replaced) | `N = X`, `F = M` | `team_booked`, `M` | "Joining X on 1 January 2027 (00:00 UTC) · Cancel" |
| Switch to X | effective team Y ≠ X, actor is not Y's founder (a founder closes the team or hands it on first) | `N = X`, `F = M` (replaces an earlier booking) | `team_booked`, `M` | "Moving to X on 1 January 2027 (00:00 UTC) · Cancel" |
| Cancel | a booking not yet due | `N`, `F` cleared | `team_cancelled`, `t` | the card without the strip |
| Leave Y | effective member, not founder | `T` cleared, `left_team = Y`, `left_at = t`; a booking stays | `team_left`, `t` | "You left Y. Your past points stay with the team for the months you were in it." |
| Remove M from Y (founder) | M is an effective member, not the founder | M's due booking copied first; then M's `T` cleared, `left_team = Y`, `left_at = t`; a booking of M's not yet due stays | `team_removed`, `t`, `ref` = M | founder: "Removed @m."; M: "You are no longer in Y (since 12 December)." on the Team tab, from `left_team` and `left_at`, until M joins a team or the month ends |
| Make M founder (founder) | M is an effective member with no booking | `teams.founder = M` | `team_founder`, `t`, `ref` = M | both see the new roles |
| Close Y (founder) | no other effective member | `closed_at = t`, `invite` cleared, bookings into Y not yet due (`N = Y`, `F > t`) cleared (`team_next` and `team_next_from` together), founder leaves as in Leave | `team_closed`, `t` | "You closed Y. Its page and past points stay." |
| Edit Y (founder) | Y not closed | name, description or who can join changed | `team_edited`, `t` | the new values |
| Reset link (founder) | Y not closed | new token | `team_invite_reset`, `t` | the new link; the old one reads "This invite link no longer works." |

"A booking" means `team_next_from > t`; a booking with `team_next_from <= t` is the person's effective team (D-4). Every row also requires the actor, and any other person named, to be live (`deleted_at IS NULL`), and the person's own Join, Switch and Cancel to match the form's `expect` value: a Join drawn when the person had no team is refused once they have one, instead of turning into a switch, and a Cancel drawn for one booking never clears a newer one.

A founder cannot switch or leave while others are in the team: the buttons are replaced by "Pass the founder role or remove the other members first." (the mockup's rule for "Close the team"). A sole founder's "Leave" is "Close the team" with the same confirmation. Creating, joining or switching into a closed team is refused; a booking into a team that closes is cleared by the closure.

**Same-team return** after leaving this month is immediate (`left_team = X`): it moves nothing between teams, and making it wait would only cost the person the rest of the month's team credit. **Removal** counts as leaving (the prompt's rule, "after leave or removal"; Answer 4): the removed member may return to the same team at once if the founder lets them, and joins any other team on the first of next month. **Create after leaving this month** is refused until the first of next month ("You can create a team from 1 January 2027."; Answer 5): a founder must be a member from the first instant.

**Open requests (D-12).** Every write of this table that gives the actor an effective team or a booking (Create, Join, Switch, and an invite join) also deletes the actor's open requests in the same batch; Close and an Edit that opens the team end the team's open requests as D-12 says.

**Enforced at commit.** Each write is one `write()` batch (one D1 transaction) whose first statement inserts the event with `idem_key` computed by a sub-select that yields `NULL` unless every condition of the table holds, evaluated at the request time `t` against the database as it is when the batch commits (effective team, booking, `left_*`, founder, closed, open or token, other members, `expect`, live accounts), so a stale page, a second tab or a concurrent write cannot break the rule; the batch then applies the change, writing each touched person's columns from their effective values (D-4), with `WHERE` clauses repeating the conditions. A refused batch aborts whole; the handler re-reads the state and says why in one sentence. A retried request with the same `intent` returns the first receipt (`write()` returns its id and time); the handler reads that event's `action` to say what happened, so a double click creates one team. A request that starts before midnight and commits after it is judged at its own `t`, like the award writers, which also take their time from the request (Risks).

**With no effective team, credit is personal only**: the award writers already store `ledger.team` = `NULL`, and row 19's team boards drop such rows.

### D-4. A booking that comes due

Membership is always computed at the request time. The roster of team X at `t` is

```sql
SELECT id, handle, project, CASE WHEN team_next = ?1 AND team_next_from <= ?2 THEN team_next_from ELSE team_since END AS since
FROM people
WHERE deleted_at IS NULL
  AND ((team = ?1 AND (team_next_from IS NULL OR team_next_from > ?2)) OR (team_next = ?1 AND team_next_from <= ?2))
ORDER BY since, id LIMIT 201
```

(partial indexes on `people(team)` and `people(team_next)`, each `WHERE … IS NOT NULL`, so the planner keeps them after `ANALYZE` when most people have no team; review S2); 201 rows tell the page there are more than 200; it then says "and more members" (no exact count, no second read, no paging; a founder of a team above 200 cannot reach the later members' controls, Risks). A person's own team uses `effectiveTeam(t)`.

Nothing copies a due booking on a schedule. Every reader already treats it as current from `F` (`effectiveTeam`, this roster, the award writers), so a scheduled copy would only rewrite columns, and at every midnight it would erase the old team that an award requested just before `F` and committed just after it still needs. A booking that has come due is copied into `team` (and `team_since = F`, `team_next` and `team_next_from` cleared together) only by the next team write that touches that person (D-3), in the same batch, before the change itself. No event: the booking event recorded the move with its date. No cron, job key or index on `team_next_from`.

### D-5. The Team tab (`/account/team`)

Three views, chosen from the session person's effective team and `teams.founder`:

- **No team:** "You have no team." Two cards. "Create a team": name, one line, who can join (Anyone / By invite link only), "Create team". "Join a team": a GET search field (`?q=`, matching `name_key` with `instr()` (so `%` and `_` in a search are plain characters) among teams not closed, at most 20 results; a scan of `teams`, small at launch [estimated: no team exists at launch, decision 197], timed in the build, "No team by that name."), then up to five teams not closed: those with the most points on row 19's Teams Overall board this month, then, if fewer than five have points, the most recently created open teams; closed teams are dropped from the board's list before the five are chosen (the board keeps them for their past credit); each with "Join" when open, "Ask to join" (D-12) when invite-only with a founder; a team with no founder (D-2) shows "Not taking members" and no control. The three rule lines of the mockup: "You are in one team at a time." · "A switch takes effect on the first day of next month (00:00 UTC), so a month's ranking never moves mid-season." · "Points stay with the team you were in when you earned them." With a booking: the "Joining X on …" strip and Cancel instead of the cards. With a departure this month, the Create card reads "You can create a team from 1 January 2027." and each Join says it takes effect then.
- **Member:** the team card (name, one line, "Founded <date>", place this month "N of M teams" or "No place yet", points this month), the members table (handle, role "Founder" or "Member", points this month, joined date), "Switch team" (a `<details>` panel with the same search and list) and "Leave team" (a `<details>` confirmation: "Leave X? Your past points stay with the team for the months you were in it." · "Leave team" · "Stay"). While a switch is booked: "Moving to X on 1 January 2027 (00:00 UTC) · Cancel". A founder's own row reads "Founder" (R050).
- **Founder:** the member view plus: name and one line as a form (Save), "Who can join" (Anyone / By invite link only, with the mockup's note for the choice shown: "Anyone can join with one click from the team list. The invite link works too." or "People must ask to join, and you accept or decline. Anyone with the invite link joins directly."), "Asked to join" while the team is invite-only (D-12), the invite link in a read-only field with "Reset link" ("A new link stops the old one."), per member "Remove" and "Make founder" each behind a `<details>` confirmation, and "Close the team" (enabled only when no one else is in the team, otherwise the disabled button and "Pass the founder role or remove the other members first.").
- **Team ranking** box (founder and member views; the no-team view shows its two cards at full width with no box, as the drawing does, review M12; only the person's own row carries a second line, "N members · you"): the top five teams of row 19's Teams Overall board this month and "and N more teams", or "No team has accepted work this month yet."

The tab content carries `data-private` (as row 22's Agent setup), so row 33's signed-in masking covers it (decision 181). Before joining, the join controls say once: "Team pages list current members' handles. Your profile's team switch hides only the chip on your profile." (R061, decision 175).

### D-6. The public team page (`/team/<id>`)

Shows, in order: name; one line; "Founded <date>" (none for a team without `created_at`); a closed team's line "This team is closed. Its page and past points stay."; the action for this visitor (signed out: "Sign in to join" to `/sign-in?next=/team/<id>` when the team is open, "Sign in to ask to join" to the same address when it is invite-only with a founder, "Not taking members" and no control for a team with no founder (D-2); signed in: "Join", "Ask to join" or the asker's request line (D-12), "Your team", "Moving here on …", "Pass the founder role first" for a founder of a team with others, or "Close your team first" for a sole founder elsewhere; next to any join control, the line of D-5 on public membership (R061)); This month and All time, each with points and "N of M teams" or "No place yet", from row 19 (D-8); the season ("December 2026, closes 00:00 UTC on 1 January") and "as of HH:MM UTC"; a link to row 19's Teams board of the same period (`rankingsUrl`); the members (handle, role, points this month), "No current members" when the roster read succeeded and was empty, at most 200 rows then "and more members" [a chosen cap, not measured]. Handles are escaped text; row 21 links them to profiles. No email, language, accuracy, booking or join date on the public page (decision 176; join dates are shown only inside the Team tab, `12-plan/data-inventory/gaps.md`). Members whose accounts are deleted are not listed (D-9); project accounts are listed with "project account, not ranked" and no points (the prompt's Question 8, decided here: they may join; row 19 already keeps their awards out of every team sum).

Responses: `private, no-cache` for visitors, `private, no-store` signed in. The tab and the page share one view component for the card.

### D-7. Invite landing (`/join/<token>`)

`GET /join/<token>` stores the token in a host-only, HTTP-only, same-site `sa_invite` cookie for 45 minutes (the sign-in link's 15 and sign-up's 30 minutes, `src/accounts/session.ts`; a new entry in `lifetimes` in `src/accounts/session.ts`) and redirects to `/join`, as row 06's `/pair` redirects to `/pair/approve`; the token then appears in no page address, sign-in address, stored return value or form. `GET /join` reads the cookie. A successful `POST /join` clears the cookie and lands on `/account/team` with its result sentence ("You joined X." or the booked line); a refused one keeps the cookie and the landing shows the refusal once (review S1). The invite form names the team it shows, and the write joins that team only if the cookie's token is still that team's at commit (review S4). No cookie reads "Open your invite link again." (an email sign-in link opened in another browser carries no cookie); a token that matches no team (never issued, reset, or cleared by closure) reads "This invite link no longer works. Ask the team's founder for a new one." (200, no team named). Otherwise the team card (D-6, without members) and one action by state, each saying what will happen before any write: signed out, "Sign in to join X" linking to `/sign-in?next=/join`, which brings the visitor back to this landing after either sign-in; no team, "Join X" (now, or "on 1 January 2027" after a departure this month); in another team, "Switch to X on 1 January 2027"; founder of a team with others, the founder line; already in X, "You are in X."; booked to X, the strip with Cancel; booked to another team Z, "Moving to Z on 1 January 2027" and "Join X instead on 1 January 2027" (replaces the booking); a sole founder elsewhere, "Close your team first". Beside the join button, the line of D-5 on public membership (R061). The GET never writes. `POST /join` re-checks the cookie's token inside the write's guard (D-3), so a link reset between GET and POST is refused, and clears the cookie. `/join` answers `private, no-store`, `Referrer-Policy: same-origin` and `X-Robots-Tag: noindex, nofollow` in every environment.

### D-8. Points, places and the one source

Every team figure comes from row 19, never a local sum (invariant 2; R052). The two `placing()` calls each read the team's row by primary key, counted in the budget:

- Team points and place: one `readBoards(db, t)`; then `placing(db, { team: id, period, collection: null, at: t, kept })` for This month and All time (the Overall board's place and points), and `buildBoards(kept, { view: "teams", period, collection: null })` for "of M teams" (the Overall ranking's length) and for the Team ranking box and the list of D-5. One kept result per request, so all figures share one "as of" time.
- Member points this month: the kept rows with `team = id`, `person = member`, `this_month = 1` and an opened kind, summed, the same rows `buildBoards` counts for the team. These are the member's awards earned for this team, so a member who joined this month shows only what they earned here, and the members' rows can add up to less than the team's points, because people who left or deleted their accounts keep their credit on the team; the card says so in one line ("The team's points include work by former members.") when the two differ.
- `no_place` with a successful read: 0 points and "No place yet" for that period, and, when both periods are zero, "No points yet" (row 19 ranks only opened kinds of non-project people, so a team whose only awards are a project member's still reads 0). `unavailable` (including `readBoards` returning nothing): "Not available right now" for points and places, never 0. Every figure shows the kept rows' own time (`asOf`, at most 60 seconds old). When `readBoards` returns nothing, each member's points cell reads "—" with the page's "Not available right now", never 0.
- Credit stays where it was earned: a move, removal, deletion or closure leaves `ledger.team` untouched, so past points stay on the team page and boards.

### D-9. Deletion

`deleteAccount` (row 03, `src/desk/people.ts`) gains, in its one batch and in this order: the guard in the event insert's `idem_key` sub-select refuses while the person founds a team that is not closed and has another effective member; a sole founder's team is closed (`closed_at`, `invite` cleared, bookings into it not yet due cleared, its open requests answered `closed`, D-12); `team`, `team_next`, `team_next_from`, `team_since`, `left_team` and `left_at` are cleared; the person's rows in `team_requests`, open or answered, are deleted (D-12). Every team write of D-3 also requires the actor and any person it names to be live, so a request signed in before a deletion and committed after it changes nothing; a deletion retried after a join keeps its first receipt (`write()`). The event still records the effective team first, as today. When the batch is refused, `deleteAccount` checks `foundedTeamWithMembers` and throws a named error (`founder_with_members`) instead of the database's constraint message, so row 27 can tell this refusal from an unknown person. `foundedTeamWithMembers(db, person)` returns that team's id and name so row 27's page can say "Pass the founder role or remove the other members first." before offering deletion (R009). Rosters read `deleted_at IS NULL`. Past team credit and Git credit are untouched (decision 177).

### D-10. Look and budget

`public/assets/teams/v1/teams.css`, under 4 KiB raw [estimated: the mockup's team card, table, panel and strip rules, against row 19's `rankings.css` at 6,140 bytes raw, measured in row 19's build; measured after the review's fix round: 6,353 B raw, about 2.1 KB gzipped, with every drawn rule; the test caps it at 6,400 B; the estimate's miss waits for the owner's exception, review S6]; colours only through tokens and `color-mix()` (invariant 10). Shared components from `src/design/components.tsx` where they fit; a new shared component only if needed, then one gallery specimen. Names of new classes, functions and fixtures follow P109 (tasks).

### D-11. Where this departs from the prompt or the mockup

- From the prompt: joining from the team list for open teams, "Who can join", "Make founder" and "Close the team" follow the approved mockup instead of the prompt's invite-only default (prompt Questions 4 to 6); "Make founder" takes effect without the other's acceptance, as drawn (R050 suggested acceptance; Answer 3). Team ids are a fixed readable slug (prompt Question 1 (a) with a readable id). Roster privacy (prompt Question 7) is (a): joining is explained as public before every join control. Event wording (prompt Question 9) is (b), one action per write under kind `account`. Legacy teams (prompt Question 10): kept, closed to joins, no founder.
- Also from the prompt: no minute-tick copy of due bookings (its item 2; D-4); its Questions 2 and 3 answered here (name rules; same-team return immediate), and the two rules it set that limit people kept, as Fred chose (Answers 4 and 5).
- From the mockup: "Pass the founder role" kept as worded; "Ask to join" is built (Answer 1, D-12), but the founder's list does not show the asker's languages ("reads Spanish and English"), because nothing in this row shows a person's languages to another person (D-6) and the list stays a handle and a date; the asker's "Asked on 3 December · Cancel request" replaces the mockup's disabled "Asked" and its "Request sent to the founder of X" toast (cancel is in P133, and a toast needs script), and dates are written out ("asked 3 December", not "asked 2 days ago") with the founder's result line "Accepted @a. They are in X now." for the mockup's "@a joined the team", because an accepted switch may wait for the first; "Points per day" is left out (Answer 2); "Copy" buttons are left out (they need script; the field is selectable); hidden-test scores are not shown (P96).

### D-12. Ask to join (Answer 1)

A signed-in person asks to join an invite-only team with one button and can cancel; the team's founder accepts or declines with one button each; the answer reaches the asker as row 22's Dashboard notice. An accepted request is a join by the asker under D-3, nothing more.

**Stored state.** The table `team_requests` of D-2, not columns on `people`: a person may hold up to three open requests, and a decline is remembered per team for the month; columns on `people` would hold one request and forget a decline as soon as the person asked elsewhere. One row per person and team, reused when the same person asks the same team again. `answer IS NULL` is an open request; `accepted`, `declined`, `closed` (the team closed) and `opened` (the team was opened to anyone) are answers given at `answered_at`, which the notice reads. A cancelled request, and the open requests of a person who joins or books a team, are deleted, since nobody is told about them. Rows are state; the events are the history (invariant 12). `src/desk/export.ts` lists `team_requests` before `people` (it references `people` and `teams`), so the nightly export and restore carry it.

**Writes.** Each is one `write()` batch with the guards of every other team write: `requirePerson`, `postGuards`, a hidden `intent`, the actor and the asker live, every condition checked in the event insert's `idem_key` sub-select at commit (D-3), and a redirect back with a result code.

| Action (actor) | Allowed when | Result | Event, `n` | The person sees |
| --- | --- | --- | --- | --- |
| Ask X (asker) | X not closed, invite-only, with a founder; the asker is not in X or booked to X and could join or switch to X under D-3 apart from the invite (not a founder of a team with others, not a sole founder elsewhere); no open request to X; fewer than three open requests; X has not declined the asker this UTC month | row (asker, X) open, `asked_at = t` | `team_asked`, `t` | "You asked to join X. Its founder accepts or declines; the answer appears on your Dashboard." and, from the D-3 row a Join would take now, "If they accept, you join at once." or "If they accept, you join on the first day of the month after they answer." (with "Your move to Z is then cancelled." when a move is booked) |
| Cancel request (asker) | the asker's request to X is open | row deleted | `team_ask_cancelled`, `t` | "Request cancelled." and "Ask to join" again |
| Accept (X's founder) | the request is open, X is not closed, the actor is X's founder, and the asker could join X under D-3 at `t` | the D-3 change a Join of X by the asker at `t` would make: member now, or `N = X`, `F = M` (replacing a booking), with the asker's due booking copied first (D-4); `answer = 'accepted'`, `answered_at = t`; the asker's other open requests deleted | `team_ask_accepted`, `n` = `t` or `M`, `ref` = asker | founder: "Accepted @a. They are in X now." or "Accepted @a. They join X on 1 January 2027 (00:00 UTC), as anyone changing team mid-month does."; asker: the notice, and the member or booked view on the Team tab |
| Decline (X's founder) | the request is open, the actor is X's founder | `answer = 'declined'`, `answered_at = t` | `team_ask_declined`, `t`, `ref` = asker | founder: "Declined @a."; asker: the notice |

A refused Accept (the asker was meanwhile made founder of a team with others) says "@a cannot join now. Their request stays until they cancel it or you decline it." The accept follows the same timing as any join: a first join or a return to the team left this month is immediate; a switch, or a join after leaving or removal this month, is booked for the first of next month, and the asker is told that date in the notice and on the Team tab ("Moving to X on 1 January 2027 (00:00 UTC) · Cancel").

**Limits.** One open request per person and team (the primary key); at most three open requests per person [an assumption: enough to try a few invite-only teams at once, while one person sits on at most three founders' lists]; after a decline, the asker cannot ask that team again until the first of next month. A cancelled request may be asked again at once: it is still one line on the founder's list. Requests do not expire; the asker cancels or the founder answers.

**How a request ends without an answer**, each in the batch of the write that causes it, with that write's own event and no extra one:

- the asker creates, joins or books any team (Create, Join, Switch, an invite join, another team's Accept): their open requests are deleted;
- X closes (Close, or the deletion of its sole founder, D-9): its open requests get `answer = 'closed'`;
- X's founder opens X to anyone (Edit): its open requests get `answer = 'opened'`, and the askers can now join with one button;
- the asker's account is deleted: all their rows are deleted (D-9); the founder's list reads live accounts only, and an Accept racing the deletion is refused by the live-account guard;
- the founder role moves (Make founder): requests stay with the team and the new founder answers them;
- the asker leaves or is removed from another team: their requests stay, and an Accept then follows D-3 as above.

**What each person sees.**

- **Asker** (Team tab lists and switch panel, team page): "Ask to join" on an invite-only team; with an open request, "Asked on 3 December · Cancel request" in its place; with three open requests, other invite-only teams read "You have asked three teams. Cancel a request to ask another."; after a decline this month, "Declined · you can ask again from 1 January 2027". The Team tab shows "Your requests" above the cards (team, date asked, Cancel request), at most three, and nothing when there are none. A signed-out visitor on an invite-only team page reads "Sign in to ask to join". The invite landing (D-7) still joins directly.
- **Founder** (founder view, while the team is invite-only): "Asked to join" and "N waiting" counted from the rows read ("more than 50 waiting" at the cap, "none waiting" with none, as drawn), then each live asker oldest first (handle, "asked 3 December", Accept, Decline; one button each, no confirmation, as drawn), at most 50 then "and more waiting" [a chosen cap, not measured]; with none, "No one is waiting."; a failed read, "Not available right now".
- **Members and visitors** see no requests; the public team page lists none.

**The Dashboard notice.** Row 22's contract names this entry: "A team request answered", recipient the person who asked, date the answer time, destination the team page (`openspec/changes/add-dashboard-and-agent-setup/design.md` D-7 on `main`; the Notices slot in `src/dashboard/page.tsx`). Row 20 adds there one read, run apart from row 22's batch so that a failure of either stays apart (row 22, D-6). It is one indexed read beyond that batch, as row 22's D-7 provides ("small reads that the row owning each fact adds"); row 22's "Dashboard budget" sentence ("one batch of indexed reads besides the session's lookup"), written before any producer existed, is read as its batch plus one indexed read per producer, and gains those words when row 22's change is archived:

```sql
SELECT r.team, t.name, r.answer, r.answered_at, p.team_next, p.team_next_from
FROM team_requests r JOIN teams t ON t.id = r.team JOIN people p ON p.id = r.person
WHERE r.person = ?1 AND r.answer IS NOT NULL AND r.answered_at >= ?2
ORDER BY r.answered_at DESC LIMIT 3
```

(the primary key's `person` prefix), with `?2` = 30 days before the request [an assumption: there is no read state (row 22, Question 2), so an answer stays listed for a month of visits]. Each entry is one line written by the page, the team name as escaped text, dated `answered_at`, linking to `/team/<id>`: accepted and booked to X with `F` after now, "X accepted your request. You join it on 1 January 2027 (00:00 UTC)."; accepted otherwise, "X accepted your request."; declined, "X declined your request."; closed, "X closed, so your request ended."; opened, "X is now open to everyone. Join it from its page." Entries merge with other producers' by row 22's rule (up to three, newest first); a failed read shows "Not available right now" in their place, as row 22's spec requires.

**Invariants.** 12: each of the four writes appends one `account` event and no event is changed; request rows are state beside the events. 4: answering a request settles no work and moves no credit. 6: no key, pairing or sign-in link and no invite token appears on any request control or notice.

## Performance budget (P21)

Mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95 per page; shell inline script at most 1,024 raw bytes [`14-panel/comum-executoras.md`, Performance; `openspec/changes/add-design-system/specs/site-shell/spec.md`]. How the three pages keep it (and the Dashboard's added notice read): server-rendered HTML, 0 bytes of page JavaScript [estimated: forms, links, `<details>`], one stylesheet under 4 KiB, fixed table layouts, same-origin resources, no image. Database per view: the session lookup (signed in), one team row by primary key or by `invite`, one roster read (indexed, at most 201 rows), the person's own row, the search or suggestion read on the Team tab (a scan of `teams`, D-5), two `placing()` calls (each reads the team's row by primary key), row 19's kept rows (a grouped read only when missing or older than 60 seconds, the exception row 19 recorded under its Question 3), and for D-12 the person's own requests (primary-key prefix) and, in the founder view, the waiting list (the partial index, at most 51 rows); the Dashboard gains one read by the primary-key prefix (D-12). Writes: one batch of at most six statements for a team write [estimated: event, change, closure clean-up, request clean-up]; `deleteAccount` grows from five statements (`src/desk/people.ts`) to about ten (D-9, with the request clean-up of D-12). Lighthouse runs locally before the pull request and on staging; field INP waits for traffic.

## Invariants

- 2: every team figure is row 19's; a failed read is a gap; a zero is shown only after a successful read (D-8).
- 4, 13: this row writes no award and changes no rate; credit stays with `ledger.team`; answering a request settles no work (D-12).
- 6, 7: no key, pairing or sign-in link on these pages or in the Dashboard notice; no secret; invite tokens handled as in D-2.
- 8, 11: no egg name in visible text, ARIA, URLs, events or records; names in CSS, class names and code only (P109, P110).
- 10: colours only from tokens.
- 12: every change, the four request writes included, appends one event; nothing updates or deletes an event; `team_requests` rows are state, not events (D-12).

## Risks / Trade-offs

- **"Make founder" without acceptance** (Answer 3) can hand the role to someone who does not want it, and a founder must hand it on before leaving, switching or deleting their account; they can pass it on with one form, or close the team once alone.
- **Midnight**: a team write or an award whose request starts before 00:00 UTC on the first and commits seconds after it is judged at its request time; no schedule rewrites the columns (D-4), so the data that judgement needs is still there unless the same person makes a team write in those same seconds, which is accepted.
- **A founder who goes quiet** leaves nobody able to remove members, edit, reset the link, close or answer requests (an asker can cancel and ask elsewhere); Fred sets `teams.founder` by hand if asked, as for legacy teams.
- **Teams above 200 members**: the founder sees the first 200 only (D-4); no team exists at launch, and paging comes when a team nears that size.
- **Teams from before this change** have no founder and accept no joins until Fred sets one by hand (production has none).
- **Team page latency** inherits row 19's grouped read on a miss (row 19, D-6 and Question 3).
- **A leaked invite link** lets someone join; the founder resets the link and removes them.
- **Notices outlive their news**: an answer stays on the Dashboard for 30 days, so "X is now open to everyone. Join it from its page." can still show after the person has joined X; accepted, as row 22 has no read state.

## Answers

Fred approved the proposal on 2026-12-03 (P133, `14-panel/decisoes.md`): "216.1b, all others a)".

1. **"Ask to join" for invite-only teams: (b), build it as drawn** (ask, cancel, accept, decline, a Dashboard notice), against the draft's suggestion (a). Designed in D-12.
2. **"Points per day" on the Team tab: (a)**, left out at launch; members see the month's total, the place and each member's points.
3. **"Make founder" without the other member's agreement: (a)**, as drawn: the role moves at once after the founder confirms; the new founder can pass it on with one button.
4. **A member removed by a founder, joining another team: (a)**, removal counts as leaving: they may rejoin the same team at once, and join other teams from the first of next month (D-3).
5. **Founding a team after leaving one this month: (a)**, refused until the first of next month (D-3).

## Open Questions

None. Questions 1 to 5 are answered above.

## Migration Plan

One additive migration; deploy with the Worker. Rollback: remove the row 20 block and the notice read in `src/dashboard/page.tsx`; `/team/*`, `/join*` and `/account/team*` answer 404 again. Bookings already made keep working: they live in row 03's columns, which every reader honours. Columns, the `team_requests` table (and its entry in `src/desk/export.ts`), events, ledger credit and the asset folder stay.
