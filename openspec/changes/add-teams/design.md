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

**Goals:** the approved Team tab, a public team page and invite landing that are true with no teams at all; decision 193 enforced at commit time; team points from row 19's one source; no new table, cron or page script.

**Non-Goals:** "Ask to join" and founder approval (Question 1), the "Points per day" chart (Question 2), the Profile and Account tabs (row 21), Dashboard notices (row 22), reports of team names (row 27), deletion pages (row 27), tracking (row 33), team badges, chat, email.

## Decisions

### D-1. Routes and ownership with row 21

All in one `// row 20` block of `src/index.tsx`, handlers in `src/teams/`:

| Route | Who | What |
| --- | --- | --- |
| `GET /team/:id` | anyone | public team page (D-6) |
| `GET /join/:token` | anyone | invite landing (D-7) |
| `POST /join/:token` | signed in | join through the invite |
| `GET /account/team` | signed in (`requirePerson`) | Team tab (D-5); `?q=` searches teams |
| `POST /account/team/create`, `/join`, `/leave`, `/cancel`, `/edit`, `/invite`, `/remove`, `/founder`, `/close` | signed in | the writes of D-3 and D-4 |
| `GET /account` | signed in | 302 to `/account/team` until row 21 serves its Profile view at `/account` and removes this line |

Every POST runs `requirePerson` and `postGuards`, carries a hidden `intent` value (16 random bytes, made when the form is rendered), and answers with a redirect to the page it came from (post, redirect, get), carrying a short result code in the query (`?done=joined`) that the page turns into one sentence. An unknown team id answers row 25's 404 page; a failed read of the team row answers row 25's 500 page; a failed read of anything else on the page shows that part as "Not available right now" (D-8). Pages render in `Shell` with `cookieTheme(c)` and the session user as `benchmarkPage` does, `current="Profile and team"` on the Team tab. The Team tab's tab strip shows "Profile", "Team", "Account" as links (`/account`, `/account/team`, `/account#account`); row 21 owns the other two, and until it ships, "Profile" and "Account" are shown as plain text, not links.

`safeNext` gains `/account`, `/account/team`, `/team/<id>` (id pattern of D-2) and `/join/<token>` (token pattern of D-2), checked by pattern, so "Sign in to join" returns the visitor to the page they came from, by either sign-in.

### D-2. Storage

One migration, the next free number at build time:

- `teams` gains `name_key TEXT` (unique index where not null), `description TEXT`, `founder TEXT REFERENCES people(id)`, `open INTEGER NOT NULL DEFAULT 0 CHECK (open IN (0, 1))` (1 = anyone may join from the list), `invite TEXT` (unique index where not null), `created_at INTEGER`, `closed_at INTEGER`.
- `people` gains `team_since INTEGER` (when the current membership took effect), `left_team TEXT REFERENCES teams(id)` and `left_at INTEGER` (the last voluntary departure, D-3).
- Indexes: `people(team)`, `people(team_next)`, `people(team_next_from) WHERE team_next_from IS NOT NULL`.

New teams get `open = 1` unless the founder picks "By invite link only". Existing rows (production has none; staging may have test rows): the migration fills `name_key` from the name (lower case, trimmed) and leaves `founder`, `invite` and `created_at` empty and `open = 0`, so such a team keeps its id, name, members and credit, shows "Founder: none", and accepts no joins until Fred sets a founder by hand (Risks). A duplicate name on staging makes the unique index fail; the build runs the duplicate check on staging first and resets staging if needed (`scripts/reset-db.sh`).

**Team id.** Made once at creation from the name: ASCII letters and digits of the normalised name joined by `-`, at most 30 characters (`southern-cross`); if that is empty or taken, the same with `-` and four random lowercase letters or digits (`team-k7q2`). Pattern `[a-z0-9-]{1,35}`. It never changes; a rename keeps every link.

**Names.** Stored trimmed with inner runs of spaces made one; 2 to 30 characters [mockup limit: `account.html`, "Team name"], any script; no control or format characters. `name_key` is the NFKC form, lower-cased, spaces made one: two names equal under it cannot both exist, closed teams included, and the unique index decides a race. A name whose `name_key` with spaces, `-` and `_` removed is in `reservedHandles` (`stillalone`, `admin`, `staff`, …) is refused. Description: 0 to 100 characters, one line [mockup]. Offensive names go to row 27's reports (decision 189); this row adds no word list.

**Invite token.** 16 random bytes, base64url, stored as is in `teams.invite` (the founder must be able to see the link again). Reset writes a new token; closure clears it. It is a team capability, not a key, pairing or sign-in link (invariant 6 does not list it): a leaked link lets someone join, and the founder resets it and removes them. Pages carrying it answer `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`. If Workers Logs are ever turned on, `/join/` joins the excluded paths (written in `CLAUDE.md` invariant 6 at build time).

**Events.** E10 "team changed": kind `account`, one action per write (`team_created`, `team_joined`, `team_booked`, `team_cancelled`, `team_left`, `team_removed`, `team_founder`, `team_edited`, `team_invite_reset`, `team_closed`), `person` = the actor, `team` = the team acted on, `ref` = the other person where there is one (removed member, new founder), `n` = the instant the change takes effect. `idem_key` = `team:<actor>:<intent>`. No name, description, token or email in `detail`.

### D-3. The timing rule

Let `T` = `people.team`, `N` = `team_next`, `F` = `team_next_from`, `t` = the request time, `M` = the first instant of the next UTC month. The effective team at `t` is `effectiveTeam(t)` (row 03): `N` when `t >= F`, else `T`. "Left this month" = `left_at` at or after the first instant of the current UTC month.

| Action (actor) | Allowed when | Result | Event, `n` | The person sees |
| --- | --- | --- | --- | --- |
| Create team X (anyone) | no effective team, no booking, not left another team this month | X created, founder = actor, member now | `team_created`, `t` | founder view, "You founded X. Send this link to the people you want in it." |
| Join X (list if X open; invite always) | no effective team, no booking, and not left this month or left X itself | member of X now, `team_since = t` | `team_joined`, `t` | "You joined X." |
| Join X | no effective team, left another team this month | `N = X`, `F = M` | `team_booked`, `M` | "Joining X on 1 January 2027 (00:00 UTC) · Cancel" |
| Switch to X | effective team Y ≠ X, actor is not Y's founder | `N = X`, `F = M` (replaces an earlier booking) | `team_booked`, `M` | "Moving to X on 1 January 2027 (00:00 UTC) · Cancel" |
| Cancel | a booking not yet due | `N`, `F` cleared | `team_cancelled`, `t` | the card without the strip |
| Leave Y | effective member, not founder | `T` cleared, `left_team = Y`, `left_at = t`; a booking stays | `team_left`, `t` | "You left Y. Your past points stay with the team for the months you were in it." |
| Remove M from Y (founder) | M is an effective member, not the founder | M's `T` cleared; M's `left_*` unchanged; M's booking stays | `team_removed`, `t`, `ref` = M | founder: "Removed @m."; M: "You are no longer in Y." on the Team tab |
| Make M founder (founder) | M is an effective member with no booking | `teams.founder = M` | `team_founder`, `t`, `ref` = M | both see the new roles |
| Close Y (founder) | no other effective member | `closed_at = t`, `invite` cleared, inbound bookings (`N = Y`) cleared, founder leaves as in Leave | `team_closed`, `t` | "You closed Y. Its page and past points stay." |
| Edit Y (founder) | Y not closed | name, description or who can join changed | `team_edited`, `t` | the new values |
| Reset link (founder) | Y not closed | new token | `team_invite_reset`, `t` | the new link; the old one reads "This invite link no longer works." |

A founder cannot switch or leave while others are in the team: the buttons are replaced by "Make another member founder or remove the other members first." (the mockup's rule for "Close the team"). A sole founder's "Leave" is "Close the team" with the same confirmation. Creating, joining or switching into a closed team is refused; a booking into a team that closes is cleared by the closure.

**Same-team return** after leaving this month is immediate (`left_team = X`): it moves nothing between teams, and making it wait would only cost the person the rest of the month's team credit. **Removal** does not count as leaving: the removed member may join any team at once, as a first join; leaving is the person's choice, removal is not, and decision 193 is about the person's own moves (Risks).

**Enforced at commit.** Each write is one `write()` batch whose first statement inserts the event with `idem_key` computed by a sub-select that yields `NULL` unless every condition of the table holds at `t` (effective team, booking, `left_*`, founder, closed, open or token, other members), so a stale page, a second tab or a concurrent write cannot break the rule; the batch then folds the actor's own due booking (as D-4 does) and applies the change with `WHERE` clauses repeating the conditions. A refused batch aborts whole; the handler re-reads the state and says why in one sentence. A retried request with the same `intent` returns the first receipt (`write()`), so a double click creates one team.

**With no effective team, credit is personal only**: the award writers already store `ledger.team` = `NULL`, and row 19's team boards drop such rows.

### D-4. Applying a due booking

Reads never wait for the tick: membership is always computed at the request time. The roster of team X at `t` is

```sql
SELECT id, handle, CASE WHEN team_next = ?1 AND team_next_from <= ?2 THEN team_next_from ELSE team_since END AS since
FROM people
WHERE deleted_at IS NULL
  AND ((team = ?1 AND (team_next_from IS NULL OR team_next_from > ?2)) OR (team_next = ?1 AND team_next_from <= ?2))
ORDER BY since, id LIMIT 201
```

(indexes `people(team)` and `people(team_next)`); a person's own team uses `effectiveTeam(t)`.

On the minute tick, inside a nested `// row 20` block, `runJob(env.DB, "teams", at, …)` runs one statement:

```sql
UPDATE people SET team = team_next, team_since = team_next_from, team_next = NULL, team_next_from = NULL
WHERE team_next_from IS NOT NULL AND team_next_from <= ?1
```

(index on `team_next_from`). It is idempotent, catches up after missed ticks, and changes nothing a reader sees, because reads already treated the booking as current from `F`. No event: the booking event recorded the move with its date. Each write of D-3 folds the actor's own due booking in the same batch, so a write just after midnight and before the tick sees the same state as the tick. The job key `teams` appears in `job_runs` like the others; a failed run is retried by the next tick.

### D-5. The Team tab (`/account/team`)

Three views, chosen from the session person's effective team and `teams.founder`:

- **No team:** "You have no team." Two cards. "Create a team": name, one line, who can join (Anyone / By invite link only), "Create team". "Join a team": a GET search field (`?q=`, matching `name_key` by substring among teams not closed, at most 20 results, "No team by that name."), then up to five teams: those with the most points on row 19's Teams Overall board this month, then, if fewer than five have points, the most recently created open teams; each with "Join" when open, "Invite only" when not. The three rule lines of the mockup: "You are in one team at a time." · "A switch takes effect on the first day of next month (00:00 UTC), so a month's ranking never moves mid-season." · "Points stay with the team you were in when you earned them." With a booking: the "Joining X on …" strip and Cancel instead of the cards. With a departure this month, the Create card reads "You can create a team from 1 January 2027." and each Join says it takes effect then.
- **Member:** the team card (name, one line, "Founded <date>", place this month "N of M teams" or "No place this month yet", points this month), the members table (handle, role "Founder" or "Member", points this month, joined date), "Switch team" (a `<details>` panel with the same search and list) and "Leave team" (a `<details>` confirmation: "Leave X? Your past points stay with the team for the months you were in it." · "Leave team" · "Stay"). While a switch is booked: "Moving to X on 1 January 2027 (00:00 UTC) · Cancel". A founder's own row reads "Founder" (R050).
- **Founder:** the member view plus: name and one line as a form (Save), "Who can join" (Anyone / By invite link only), the invite link in a read-only field with "Reset link" ("A new link stops the old one."), per member "Remove" and "Make founder" each behind a `<details>` confirmation, and "Close the team" (enabled only when no one else is in the team, otherwise the disabled button and "Make another member founder or remove the other members first.").
- **Team ranking** box (all views): the top five teams of row 19's Teams Overall board this month and "and N more teams", or "No team has accepted work this month yet."

The tab content carries `data-private` (as row 22's Agent setup), so row 33's signed-in masking covers it (decision 181). Before joining, the join controls say once: "Team pages list current members' handles. Your profile's team switch hides only the chip on your profile." (R061, decision 175).

### D-6. The public team page (`/team/<id>`)

Shows, in order: name; one line; "Founded <date>" (none for a team without `created_at`); a closed team's line "This team is closed. Its page and past points stay."; the action for this visitor (signed out: "Sign in to join" to `/sign-in?next=/team/<id>`, only when the team is open; signed in: "Join", "Invite only", "Your team", "Moving here on …", or "Make another member founder first" for a founder elsewhere); This month and All time, each with points and "N of M teams" or "No place yet", from row 19 (D-8); the season ("December 2026, closes 00:00 UTC on 1 January") and "as of HH:MM UTC"; a link to row 19's Teams board of the same period (`rankingsUrl`); the members (handle, role, points this month), "No current members" when the roster read succeeded and was empty, at most 200 rows then "and N more" [a chosen cap, not measured]. Handles are escaped text; row 21 links them to profiles. No email, language, accuracy, booking or join date on the public page (decision 176; join dates are shown only inside the Team tab, `12-plan/data-inventory/gaps.md`). Members whose accounts are deleted are not listed (D-9); project accounts are listed with "project account, not ranked" and no points (the prompt's Question 8, decided here: they may join; row 19 already keeps their awards out of every team sum).

Responses: `private, no-cache` for visitors, `private, no-store` signed in. The tab and the page share one view component for the card.

### D-7. Invite landing (`/join/<token>`)

A token that matches no team reads "This invite link no longer works. Ask the team's founder for a new one." (200, no team named). A closed team reads its closed line. Otherwise the team card (D-6, without members) and one action by state, each saying what will happen before any write: signed out, "Sign in to join X" (return to this link); no team, "Join X" (now, or "on 1 January 2027" after a departure this month); in another team, "Switch to X on 1 January 2027"; founder of a team with others, the founder line; already in X, "You are in X."; booked to X, the strip with Cancel. The GET never writes. `POST /join/<token>` re-checks the token inside the write's guard (D-3), so a link reset between GET and POST is refused. The page carries `noindex` like every staging page and the headers of D-2.

### D-8. Points, places and the one source

Every team figure comes from row 19, never a local sum (invariant 2; R052):

- Team points and place: one `readBoards(db, t)`; then `placing(db, { team: id, period, collection: null, at: t, kept })` for This month and All time (the Overall board's place and points), and `buildBoards(kept, { view: "teams", period, collection: null })` for "of M teams" (the Overall ranking's length) and for the Team ranking box and the list of D-5. One kept result per request, so all figures share one "as of" time.
- Member points this month: the kept rows with `team = id`, `person = member`, `this_month = 1` and an opened kind, summed. These are the member's awards earned for this team, so a member who joined this month shows only what they earned here.
- `no_place` with a successful read: 0 points and "No place yet" for that period, and, when both periods are zero, "No accepted work yet". `unavailable`: "Not available right now" for points and places, never 0. A stale kept result shows its own time.
- Credit stays where it was earned: a move, removal, deletion or closure leaves `ledger.team` untouched, so past points stay on the team page and boards.

### D-9. Deletion

`deleteAccount` (row 03, `src/desk/people.ts`) gains, in its one batch: the guard in the event insert's `idem_key` sub-select refuses while the person founds a team that is not closed and has another effective member; a sole founder's team is closed (`closed_at`, `invite` cleared, inbound bookings cleared); `team`, `team_next`, `team_next_from`, `team_since` are cleared. The event still records the effective team first, as today. `foundedTeamWithMembers(db, person)` returns that team's id and name so row 27's page can say "Make another member founder or remove the other members first." before offering deletion (R009). Rosters read `deleted_at IS NULL`. Past team credit and Git credit are untouched (decision 177).

### D-10. Look and budget

`public/assets/teams/v1/teams.css`, under 4 KiB raw [estimated: the mockup's team card, table, panel and strip rules, against row 19's `rankings.css` at 6,140 bytes raw, measured in row 19's build]; colours only through tokens and `color-mix()` (invariant 10). Shared components from `src/design/components.tsx` where they fit; a new shared component only if needed, then one gallery specimen. Names of new classes, functions and fixtures follow P109 (tasks).

### D-11. Where this departs from the prompt or the mockup

- From the prompt: joining from the team list for open teams, "Who can join", "Make founder" and "Close the team" follow the approved mockup instead of the prompt's invite-only default (prompt Questions 4 to 6); "Make founder" takes effect without the other's acceptance, as drawn (R050 suggested acceptance; the new founder can pass the role on). Team ids are a fixed readable slug (prompt Question 1 (a) with a readable id). Invite tokens may travel through sign-in returns (D-2), accepted as low-value.
- From the mockup: "Ask to join" and founder approval are left out (Question 1); "Points per day" is left out (Question 2); "Copy" buttons are left out (they need script; the field is selectable); hidden-test scores are not shown (P96).

## Performance budget (P21)

Mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95 per page; shell inline script at most 1,024 raw bytes [`14-panel/comum-executoras.md`, Performance; `openspec/changes/add-design-system/specs/site-shell/spec.md`]. How the three pages keep it: server-rendered HTML, 0 bytes of page JavaScript [estimated: forms, links, `<details>`], one stylesheet under 4 KiB, fixed table layouts, same-origin resources, no image. Database per view: the session lookup (signed in), one team row by primary key or by `invite`, one roster read (indexed, at most 201 rows), the person's own row, and row 19's kept rows (a grouped read only when missing or older than 60 seconds, the exception row 19 recorded under its Question 3). Writes: one batch of at most six statements. The minute fold: one indexed update. Lighthouse runs locally before the pull request and on staging; field INP waits for traffic.

## Invariants

- 2: every team figure is row 19's; a failed read is a gap; a zero is shown only after a successful read (D-8).
- 4, 13: this row writes no award and changes no rate; credit stays with `ledger.team`.
- 6, 7: no key, pairing or sign-in link on these pages; no secret; invite tokens handled as in D-2.
- 8, 11: no egg name in visible text, ARIA, URLs, events or records; names in CSS, class names and code only (P109, P110).
- 10: colours only from tokens.
- 12: every change appends one event; nothing updates or deletes an event.

## Risks / Trade-offs

- **Removal is not a departure** (D-3): a founder and a member could use removal to let the member join another team mid-month. Points never move between teams, so boards stay right; accepted as rare and harmless.
- **"Make founder" without acceptance** can hand the role to someone who does not want it; they can pass it on or close the team once alone.
- **Teams from before this change** have no founder and accept no joins until Fred sets one by hand (production has none).
- **Team page latency** inherits row 19's grouped read on a miss (row 19, D-6 and Question 3).
- **A leaked invite link** lets someone join; the founder resets the link and removes them.

## Open Questions

1. **"Ask to join" for invite-only teams.** The approved mockup lets a visitor ask to join an invite-only team, and the founder accepts or declines. (a) Leave it out at launch: an invite-only team is joined only through its link, and its list entry reads "Invite only". (b) Build it as drawn: "Ask to join", a pending line with Cancel for the asker, Accept and Decline for the founder, and the answer as a Dashboard notice (row 22's notice contract already names this producer). Proposed: (a). What it costs: (a) nothing to build; a newcomer who finds an invite-only team must reach its founder some other way. (b) one new table, four more writes, a notice producer, and about a third more tests; founders must answer requests.
2. **"Points per day" on the Team tab.** The mockup draws this month's points per day for the team. (a) Leave it out at launch: the team card already shows this month's points, and at launch the chart would be empty for days. (b) Build it: one more grouped read of the team's awards by day on each Team tab view, outside row 19's kept rows. Proposed: (a). What it costs: (a) nothing; members see no daily shape. (b) one more read per view, and a second source for team points that must be kept equal to row 19's.

## Migration Plan

One additive migration; deploy with the Worker. Rollback: remove the row 20 block and the nested minute call; `/team/*`, `/join/*` and `/account*` answer 404 again. Before retiring the minute fold, let every accepted booking reach its date (or run the fold once by hand), because reads already honour it. Columns, events, ledger credit and the asset folder stay.
