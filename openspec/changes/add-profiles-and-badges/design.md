## Context

On `main` (73a36c2, rows 01 to 10, 19, 22, 24, 25, 26, 33):

- `people` (`migrations/0001_desk.sql`, `0003_accounts_and_sign_in.sql`): `id, handle, email, display_name, joined_at, team, team_next, team_next_from, project, deleted_at, github_id, terms_version, terms_accepted_at`. No index on `handle`; `handles(handle)` keeps every handle ever taken (inserted at account creation, `src/accounts/routes.tsx`). Handles: `handlePattern` `^[a-z0-9_]{3,20}$`, `reservedHandles` (`src/accounts/handle.ts`).
- `ledger` (R6): one row per award with `person`, `team`, `work`, `collection`, `unit`, `points`, `month`, `at`, `status`; index `(person, status)`. Writers: `settlePage` (reading, per non-project reader's owner) and `decideLine` (settling) in `src/desk/reading.ts`; `setHold` in `src/desk/holds.ts` moves awards to `held` or `released`, keeping month and `at`.
- Row 19 (`src/rankings/board.ts`): `readBoards(db, at)` (the one grouped read, kept 60 seconds per isolate, keyed by month); `placing(db, { person | handle, period, collection, at, kept? })` returns `placed` (per open board: place, points; per opened kind: points and units), `no_place`, `unknown` (not found, deleted or project) or `unavailable`, plus the season and `asOf`; `openedKinds` = reading and settling; `rankingsUrl`. Its Question 2 was answered (b): row 21 decides who qualifies for Season top ten; no closed month is read anywhere.
- `src/accounts/session.ts`: the session person carries `points` (all counted and released awards this UTC month); `requirePerson`; `safeNext` (fixed list, no `/account`). `src/accounts/github.ts` stores only `github_id`; no GitHub login name is kept.
- `src/design/shell.tsx`: the avatar menu and the second row list "Dashboard", "Review", "Profile and team" (`/account`, shown as "Profile" in the avatar menu), "Agent setup".
- `src/dashboard/page.tsx` and row 22's design D-7: "A badge earned" notice, producer row 21, "an actual award record (F-28)", recipient the person, date the award time, destination the profile.
- `src/benchmark/page.tsx` (row 26) builds downloadable SVG charts whose colours are copied at request time from `tokens.css` (`imageStyle`), so no colour literal lives outside the token sheet.
- `src/agents/owned.ts`: `ownedAgents(db, person)` lists a person's agents with family names, removed ones included, and their live jobs (for the Dashboard).

Approved design: `13-design/round2/profile.html` ("Public profile: A with the badges from C", Fred's round-1 note), `13-design/round2/spec-round2.md` (profile: round archive stamps, 64 px, at most six, then "+N"; 40 px outlines in "still to earn"), `13-design/screens/spec-profile.md` (common rules, variation A), `13-design/round2/account.html` and `13-design/screens/spec-logged-in.md` section 3 (Profile and Account parts of variation B). Sources: decisions 43, 102 to 105, 151, 163, 175 to 177, 181, 182, 189, 197, 199; `08-brainstorm/points-badges-site/settled.md` (the fifteen badges); P21, P80, P96, P109, P122, P123, P124 in `14-panel/decisoes.md`; `12-plan/walkthrough/results.md` R002, R006, R010, R012, R053, R057 to R061, R101. The prompt is `12-plan/21-prompt-add-profiles-and-badges.md`; where it and the code or the mockup differ, they win (D-12).

## Goals / Non-Goals

**Goals:** a profile and card that are true and shareable with zero awards; every figure from row 19 or from the person's own accepted awards; badges with no store of their own; the editor with no page script.

**Non-Goals:** the featured-work picker and the card picture, languages, the live-view opt-out, connecting or disconnecting GitHub, accuracy or test scores, reports, export and deletion pages, team management (row 20), Open Graph images, a badge table, the seven badges whose evidence other rows produce.

## Decisions

### D-1. Routes

One `// row 21` block in `src/index.tsx`, handlers in `src/profiles/`:

| Route | Who | What |
| --- | --- | --- |
| `GET /:handle{@[A-Za-z0-9_]+}` | anyone | the public profile (D-4 to D-8) |
| the same pattern plus `/card-wide.svg`, `/card-square.svg` | anyone | the card downloads (D-6) |
| `GET /account` | signed in (`requirePerson`) | the editor: Profile part, switches, Account part (D-9) |
| `POST /account/profile` | signed in | save one field: `display_name`, `line` or `links` |
| `POST /account/switch` | signed in | save one switch: its name and its new value |

Hono reads `/@:handle` as a literal path, so the routes use a regex parameter (a reviewer checked this on the pinned 4.13; the build's route tests confirm it); the handler strips the `@`, lower-cases and validates with `handlePattern`; anything else answers row 25's 404 page. A live, non-project person is found by `people.handle` (new index, D-3); every other handle (never held, deleted, a project account, or a project account's earlier handle kept in `handles`) answers the 404 page, and so do both downloads: `handles` keeps spellings, not who held them, so it cannot prove a deletion (`docs/sign-in-delivery.md`: a project account's first handle stays there while the account is live). Failing to read the person answers row 25's 500 page. The profile answers `Cache-Control: private, no-cache`, as rows 19 and 20 do for pages that change with the viewer's theme and switches. POSTs run `postGuards` then `requirePerson` (the order of `src/accounts/routes.tsx`), save, and redirect back to `/account` with a short result code (post, redirect, get); an invalid value re-renders the editor with the person's input kept, the title prefixed "Error: " and one `role="alert"` line. Every save is an `UPDATE … WHERE id = ? AND deleted_at IS NULL` and checks that one row changed, so a request authorised before a deletion writes nothing after it. `safeNext` gains `/account` (exact path), so either sign-in returns to the editor (R006). The editor answers `private, no-store` and the site's default referrer policy, never `no-referrer` (a browser posts a form from such a page with `Origin: null`, which `postGuards` refuses); the route scan in `test/agent-pairing.test.ts` gains the editor and its two POST routes.

Ownership with row 20 (`add-teams`): row 21 owns `GET /account`, its exact sign-in return and its Profile and Account parts; row 20 owns `/account/team` and does not register `/account`. The tab strip reads "Profile", "Team", "Account"; "Team" is plain text until row 20 is on `main`, then a link to `/account/team` (whichever row lands second turns the tab names into links). Both rows add lines to `safeNext` and to `deleteAccount`, a notice producer to the Dashboard's Notices slot and pages to the route scan of `test/agent-pairing.test.ts`; the second to land runs the combined check of task 2.9. Member handles on `/team/<id>` link to `/@<handle>` (row 20's D-6: "row 21 links them to profiles"); row 20's tasks have no combined check, so whichever row lands second adds those links and runs task 2.9, and if that is row 20, the integrator puts task 2.9 in its build brief.

### D-2. What each part reads

| Figure | Source |
| --- | --- |
| Place (best named), points this month, points and units by kind | one `readBoards(db, at)` per request, then `placing(db, { person, period, collection: null, at, kept })` for `month` and for `all` with that same `at` and `kept` (row 19); mapped as in D-4 |
| Badges and their dates, accepted work, weekly strip | the person's own `counted` and `released` ledger rows (D-7, D-8), read by `person`; accepted work joins `ledger.source` to `events.document`, as row 22's Dashboard does |
| Team chip | `effectiveTeam(at)` (row 03) joined to `teams.name`; linked to `/team/<id>` once row 20 is on `main` |
| Agents | `SELECT name, family FROM agents WHERE owner = ? AND state != 'removed' ORDER BY created_at, id`; not row 22's `ownedAgents`, which also returns removed agents and live jobs; a missing name reads "Unnamed agent", never the agent id |
| Collection titles | `projects` of kind `collection`, title from registry data, as row 19's page reads them |

"Volunteer since" is the month of `people.joined_at`. The shell's header keeps its own figure (all the person's work this month, session source); the profile's "points this month" is row 19's Overall points, which count only opened kinds of non-project people. Today the two are equal for a volunteer (only reading and settling have writers); the profile says "points for accepted work".

### D-3. Storage

One migration, the next free number at build time:

```sql
ALTER TABLE people ADD COLUMN line TEXT;
ALTER TABLE people ADD COLUMN links TEXT;           -- JSON array, at most five {kind, url}
ALTER TABLE people ADD COLUMN show_agents INTEGER NOT NULL DEFAULT 1 CHECK (show_agents IN (0, 1));
ALTER TABLE people ADD COLUMN show_team INTEGER NOT NULL DEFAULT 1 CHECK (show_team IN (0, 1));
ALTER TABLE people ADD COLUMN show_activity INTEGER NOT NULL DEFAULT 1 CHECK (show_activity IN (0, 1));
CREATE INDEX people_handle ON people(handle);
```

Existing people get empty fields and every switch on [defaults: `13-design/screens/spec-logged-in.md`, section 3]. The handle index serves the profile lookup and row 19's finder (which today scans `people`, row 19 D-8). It is not unique: `handles` stays the one uniqueness check, so the sign-up race in `src/accounts/routes.tsx` keeps its "handle taken" answer instead of a new constraint error. Whether the badge and record reads need a ledger index is measured in the build with `EXPLAIN QUERY PLAN` on a 10,000-award person (task 1.2); one is added only if the plan or the time needs it.

Profile edits are settings, not events: no text from a profile enters `events` (append-only, invariant 12), so deletion can remove it. `display_name` already exists and is cleared by `deleteAccount`; this row adds `line = NULL, links = NULL` to that statement.

### D-4. The card ("The signed line")

At launch the card is the mockup's left part, full width, because its right part (one finished line or page with the person's part in it) needs finished documents from rows 13, 14 and 16: in its place the card reads "No finished work to show yet." (R101). It shows: display name (or the handle when empty), `@handle`, the team chip (when `show_team` and in a team), links as small labelled marks, "Volunteer since December 2026", the best named place ("1st overall, December 2026"), points this month in mono, up to six earned stamps then "+N", and the footer line "stillalone.org/@handle · points for accepted work". The one line about yourself sits under the card on the page, never on the card or in a download.

How `placing()` maps to the card, for each period separately: `placed`, the place and points of Overall and of each board it lists, and the points and units of the kinds it returns (kinds it does not return are 0, since `placed` lists only positive opened kinds); `no_place`, a verified 0 and no place; `unknown`, the person stopped being eligible between the lookup and the board read (deleted or marked project), so the page answers 404; `unavailable`, "Not available right now" for the place and points, and both downloads answer 503. Labels of opened kinds come from `openedKinds`; the card shows `asOf` as "as of HH:MM UTC"; "See on Rankings" uses the lookup's `url`. Best named place: among the open boards where the person is placed this month, the lowest place, written with the board's name and the month, e.g. "1st overall, December 2026"; when two or more boards share that place, all are named ("4th in reading and settling, December 2026"), the prompt's proposed answer to its Question 6, so no board is preferred over another. The ids `badges` (the badge list) and `account` (the Account part) are fixed, as row 20 and the Dashboard notice link to them.

Under the card: the profile address in a read-only field (select to copy) and two download links, "Download image" (wide) and "Square" (R059: visitors may download; nothing on someone else's page changes the owner's card).

### D-5. Stamps

Round archive stamps (decision 163; `spec-round2.md`, profile): double ring, the badge name in uppercase Courier Prime around the edge, the earned date in the centre, a fixed slight rotation per badge, 64 px on the card (at most six, then "+N") and 40 px faint outlines with their rules under "Still to earn". Each badge carries one of the small motifs decision 163 chose from the files; never a saucer or an alien. The two stamp inks are defined in `profiles.css` with `color-mix()` of existing tokens, lightened for the dark theme; `tokens.css` is not edited (invariant 10). Motif names appear only where invariant 11 allows them (CSS, class names in `src/design/` and the checks in `test/design.test.ts`), so the stamp classes live in `src/design/`; the integrator adds the stamp motifs to the easter-egg list (`08-brainstorm/easter-eggs/list.md`), which has no stamp entry today. Order on the card: the order of D-7.

### D-6. Downloads

`/@handle/card-wide.svg` (1200 × 630) and `/@handle/card-square.svg` (1080 × 1080) draw the same privacy-filtered card component as the page, from the same reads. Colours: row 26's method (`imageStyle` and its handler in `src/benchmark/page.tsx`, private to that file, so the card keeps its own small copy): at request time the handler fetches `public/assets/v2/tokens.css` and `profiles.css` from the site's own assets, takes the card and stamp-ink rules of `profiles.css`, and copies from the token sheet, for the viewer's theme (`cookieTheme(c)`), only the declarations those rules use as `var(--…)`, resolved to their values, so no token name reaches the file; no token is named in `src/profiles/` (some token names are easter-egg names, which invariant 11 and `test/design.test.ts` keep out of that folder and out of downloads); no colour literal outside the token sheet. Links on the card are plain text (host only), never an `href`. Fonts: the SVG names the site's faces with local fallbacks (a monospace and a sans-serif); embedding subset fonts is done only if the offline comparison (task 3.2) shows the fallback breaks the card. No external resource; `Content-Type: image/svg+xml; charset=utf-8`, `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`, `Cache-Control: private, no-cache` (row 26's headers). If the token sheet, the person, the badge read or row 19's read fails, the download answers 503 with "Not available right now. Try again in a minute." rather than an image with a gap. The card downloads as SVG only, for now (answer 1 (a)): no PNG, no page script; a PNG can follow if volunteers ask.

### D-7. Badges

Computed on each view from the person's `counted` and `released` ledger rows with `work != 'contest'`, decided here: a contest entry is accepted at 0 points (`src/desk/accept.ts`), it is a detector program for the side track, which is not open (`openedKinds`), and counting it would give First contribution, Founding volunteer and Three seasons to someone who did no work on the files; a project account earns none, its profile is a 404 and the Dashboard producer gives it no badge notice. Held awards do not count. Nothing is stored. The earned date is the `at` of the award that meets the rule now (ordered by `at`, then `id`): if Fred holds the 1,000th reading and a later reading exists, the badge stays, dated at the new 1,000th; a release puts the date back. Row 10's manual agent hold (`src/desk/pool.ts`) does not touch awards, so it changes no badge. Rules [`08-brainstorm/points-badges-site/settled.md`, decision 104]:

| Badge | Rule | Read |
| --- | --- | --- |
| Reader 10,000 | 10,000 accepted readings (`work = 'reading'`) | the 10,000th reading row's `at` |
| Settler 1,000 | 1,000 accepted settling decisions (`work = 'settling'`) | the 1,000th settling row |
| Founding volunteer | first accepted work in the launch month | the person's first award, when its `month` is the UTC month of `launchDate` |
| Three seasons | accepted work in three different months | first award of the third distinct `month` |
| Reader 1,000 | 1,000 accepted readings | the 1,000th reading row |
| Settler 100 | 100 accepted settling decisions | the 100th settling row |
| Collection: name | any accepted work in a collection (one per collection) | first award per `collection` id; the `projects` read gives only its title |
| First contribution | first accepted work of any kind | the first award |

That table order is the card order (catalogue order with the larger thresholds first; the approved "rarest first" needs measured rarity, which no badge has at launch, and the build switches to it when a measurement exists); several Collection stamps follow in the order earned. A reading row is one credited reading of one page (row 19, D-5), so "1,000 pages accepted from your agents" is 1,000 reading rows. `launchDate` is one constant in `src/profiles/badges.ts`, the production launch date (UTC), `null` until row 34 sets it; the launch month and launch week derive from it. While it is `null` (staging, and production before launch) nobody earns Founding volunteer and it is not listed under "Still to earn"; staging never shares production's database (invariant 9), so its awards never count. Settler badges are computed now, because their evidence is already in the ledger, but no route calls `decideLine` yet, so they are shown only when earned and appear under "Still to earn" when row 11 opens settling.

"Still to earn" lists the badges of this table not yet earned, each with its rule as written in `settled.md`; "Collection: name" appears once, as "Collection", while the person has none. If the `projects` read for collection titles fails, the Collection stamps read "Not available right now". If any award read fails, the badges, the strip and the record each read "Not available right now" in their place, never "No activity yet" or "No accepted work yet", and both downloads answer 503. The other seven are not listed until their producer exists, so no newcomer is shown a badge nobody can earn.

Cost per view: four reads, each visiting the person's rows once through the `(person, status)` index: one grouped read (`GROUP BY work, collection, month` with `count`, `min(at)`), one threshold read (`row_number() OVER (PARTITION BY work ORDER BY at, id)` kept where it is 1, 100, 1,000 or 10,000), the weekly read and the document read (D-8). For a person with 10,000 awards that is about 40,000 index entries per view or download [estimated: one ledger row per award]; the build measures the whole set (task 1.2), and row 19's Question 3 limits, still to be set by Fred (`docs/decisions.md`), apply.

### D-8. The record

- **Points by kind of work**, this month: from `placing()` (D-2), one bar with each opened kind's points and its units in words ("120 points · 12 pages read"); "Not open yet:" and the kinds not in `openedKinds`. All time beside it. A verified zero reads "0 points this month"; `unavailable` reads "Not available right now".
- **Activity by week** (when `show_activity`): one read, `SELECT (at - ?) / 604800 AS week, sum(points) … GROUP BY week` over the person's rows from the start of the strip (Monday 00:00 UTC of the launch week, or 52 weeks back if later; 52 weeks back while `launchDate` is unset); one cell per UTC week with five shades from tokens, text for each week in a visually hidden table; "since launch" until 52 weeks exist (decision 182); "No activity yet" on a verified empty read.
- **Agents** (when `show_agents` and the person has any): name and model family. No pages per agent (row 22 left them out: it needs a join through `events`), no scores (P96, decision 176).
- **Documents and projects** (the approved record table): one read joining the person's rows to `events` by `ledger.source` for `events.document`, grouped by document and kind, newest first: collection title, document id, "Pages read by agents" or "Lines settled", count with its unit, last date; eight rows, then `?more=1` shows up to 200 [a chosen cap, not measured]. No link to a document until the archive pages exist (row 16). "No accepted work yet" when empty.
- **Badges** earned (stamps with rule and date) and **Still to earn** (D-7).

The mockup's seeded collection ticks, fixed week bins, sky checks, sample people and "Preview as" switch are not built.

### D-9. The editor (`/account`)

The page is the public profile as the owner sees it (`current="Profile and team"`, content marked `data-private` for row 33's masking, decision 181), with the parts below. A project account (which signs in but has no public profile) sees only the Account part and one line: "Project accounts have no public profile."

- **Pencils** beside the display name, the one line and the links. Each pencil is a `<details>` whose `<summary>` is the pencil and whose body is a small form with that field and Save; Cancel is a link to `/account`, which closes it with no script. The links form has five fixed rows of kind and address; an emptied address removes that link. Only the edited field is sent and saved. Rules: display name 0 to 40 characters, one line, no control characters; one line about yourself 0 to 140 characters [both `13-design/round2/account.html`]; links: up to five [same mockup], each a kind (Website, X, GitHub, Other) and an `https://` address without user name or password, at most 2,048 characters [the common browser and server address limit, not a product rule], shown as text with its host and `rel="nofollow ugc noopener"`; never fetched; an address on the site's own host is refused (sign-in, pairing, invite and OAuth links never become public, invariant 6; the profile address is already on the card). "Handles cannot be changed. Links to your page stay valid." beside the fixed handle.
- **What your public page shows**: three switches, on by default, each its own small form that posts its own name and new value, so an old tab can never turn another switch back on: "My agents", "My team (the chip on your card)", "My activity by week". Off removes the value from the visitor's HTML, its accessible text and labels, the owner's view of the public page, links and both downloads; the profile is read fresh on each request (`private` caching only). One line under them: "Your handle still appears on Rankings, team pages, each document's record and the archive's Git history. Live activity gets its own switch later." (R061, decision 175; the shorter wording by answer 5, "391.1b").
- **"View my public page"** link (R012).
- **Account** part: email, read-only, "Private. Used for your sign-in link and nothing else."; "Sign-in methods: email link" and, when `github_id` is set, "GitHub"; a reserved place for the GitHub credit control that `add-github-credit` builds (this row designs no part of that setting, P124): its proposal puts the control on the Dashboard and expects the account page to take it over, so whichever of the two lands second renders that change's own control in this place, unchanged, and the Dashboard keeps or drops it as that change says; "Sign out everywhere" (row 04's `/sign-out-everywhere`). Export and deletion appear with row 27.

Two saves of the same field from two tabs: the last one wins; accepted (one person, own data).

### D-10. Menus, links and the badge notice

- `src/design/shell.tsx`: the avatar menu reads "Profile and team" (`/account`) and "My public page" (`/@handle`), as R012 asks; the second row is unchanged. Row 33's fix to the menu's accessible label (P122) is on `main` (73a36c2); the label stays without the handle.
- `src/rankings/page.tsx` (row 19): on the People view only (`BoardTable` also draws team rows), each handle links to `/@handle`; the finder's sentence links its `@handle` whenever a volunteer is found, placed or not (today it drops the handle on `no_place`); "You" links to the signed-in person's own profile.
- `src/dashboard/page.tsx` (row 22): the "A badge earned" producer: every badge of D-7 the person holds, each with its earned date as the award time, its badge name as its stable id and `/@handle#badges` as destination, handed to row 22's existing ordering (up to three entries, newest first, ties by producer then id; `openspec/changes/add-dashboard-and-agent-setup/design.md`, D-7), one line each ("You earned Reader 1,000 on 3 December 2026."); a failed read shows "Not available right now" in that entry's place, as row 22 requires. The badge evidence is the ledger rows themselves, so no award record is stored (row 22 named "an actual award record (F-28)").

### D-11. Look and budget

`public/assets/profiles/v1/profiles.css`, under 8 KiB raw [estimated: card, stamps, record bar and strip, against row 19's `rankings.css` at 6,140 bytes raw, measured in row 19's build]; colours only through tokens and `color-mix()`. No image files: stamps and motifs are inline SVG drawn with `currentColor` and CSS classes. Fonts: the body face is preloaded by the shell; Courier Prime is already self-hosted (`public/assets/fonts/v1/`) and loads with `font-display: swap`. Names of new classes, functions and fixtures follow P109 (tasks).

### D-12. Where this departs from the prompt or the mockup

- The prompt's "Season top ten" producer is not built in this change: it is the small follow-up of answer 2 (a) (D-13); its "deleted or project: missing page" (its Question 8) is kept: 404 for both.
- The prompt's live-view opt-out (its Question 3) waits for its first consumer, row 23; the featured-work picker (its Question 9) waits for rows 13, 14 and 16; GitHub connect (its Question 2) is row 04's and `add-github-credit`'s. "Disconnect GitHub" is not built at launch by either change (`add-github-credit` answer 1 (a): "Stop crediting" leaves the account connected); the Account part's "Sign-in methods" line (D-9) leaves room for it beside "GitHub". Link rules (its Question 1) are decided here: HTTPS only, no credential-bearing site path (D-9). Equal best places (its Question 6): its proposed (a), every tied board is named (D-4). Badge history (its Question 7): its proposed (a), recomputed on read, catalogue order until rarity is measured (D-7). Deleted and project people (its Question 8): its proposed (a), a missing page and no downloads; the draft's stub for a deleted handle is dropped, because `handles` cannot tell a deleted holder from a project account's earlier handle, so both answer 404 (D-1).
- Contest entries do not count toward any badge (D-7), decided here: decision 104 says "first accepted work of any kind", and no contest writer exists yet; listed for Fred's confirmation in the pull request.
- From the mockup: no languages field (row 12), no hidden-test scores or pages per agent, no email change (out of scope, as the prompt says), no live preview while typing (it needs script; the page itself is the preview after Save), no "Download everything" or "Delete my account" until row 27.

### D-13. Season top ten: frozen once, in a small follow-up (answer 2 (a))

Built as the small follow-up the question named, not in this change's tasks: this change adds no table and no job step (Goals; the proposal's "Left out"), and its badge list stays the eight of D-7. The follow-up must be on `main` before the launch month closes. Its rule, as decided:

- **Who qualifies.** Everyone placed 10th or better on any unfiltered monthly people board of a calendar month (Overall and each opened kind, all collections; decision 104), as row 19 builds them (`readBoards` with a time inside that month, then `buildBoards` for the month period). Ties at tenth qualify: row 19 gives equal points the same place, so every person sharing 10th is in. The step keeps place 10 or better from each board's full ranking (Overall lists 20 places on the page), and calls `clearKept()` before and after its read, so it neither reuses nor leaves a kept month. Nobody claims anything.
- **When a month closes.** 48 hours after it ends: 00:00 UTC on the 3rd of the next month (R058).
- **Storage.** One table, one row per month, board and person, with the place, the points and the freeze time, plus one marker row per recorded month (no board, no person) written in the same batch, so a month with nobody placed is not read again; nothing else stores the badge.
- **The step.** One step in the existing minute job (`scheduled`, row 03 block of `src/index.tsx`): on each tick, a closed month with no marker row in the table, from the launch month on (while `launchDate` is unset, only the month that closed last), is recorded once, in one batch. A missed or failed run is recorded on the next tick that finds the month unrecorded.
- **After the freeze.** A later hold, release, correction or deletion does not change the badge. The profile reads the person's rows of the table, dates the badge by its month, uses the freeze time as the notice date, and hands it to the Dashboard notice as D-10 does for the other badges. `deleteAccount` leaves the rows (the profile is a 404).

## Performance budget (P21)

Mobile p75 LCP at most 2.5 s (aim 1.5 s), INP at most 200 ms, CLS at most 0.1, throttled mobile Lighthouse at least 95; shell inline script at most 1,024 raw bytes [`14-panel/comum-executoras.md`, Performance; `openspec/changes/add-design-system/specs/site-shell/spec.md`]. How: server-rendered HTML, 0 bytes of page JavaScript [estimated: links, forms, `<details>`]; one stylesheet under 8 KiB; inline SVG stamps with fixed sizes, so nothing shifts; no image request; same-origin only. Database per view: the session (signed in), the person by handle (index), row 19's kept rows (a grouped read only when missing or older than 60 seconds), one grouped read, one threshold read, one weekly read and one document read of the person's awards, the agents (indexed by owner), the team name. Downloads: the same reads plus the fetch of `tokens.css` and `profiles.css` from the site's own assets. Lighthouse locally before the pull request and on staging; field INP waits for traffic.

## Invariants

- 2: place and points come from row 19; badges and the record from the person's own accepted awards; a failed read is "Not available right now", never 0; zero is shown only after a successful read.
- 3 to 5: no reading text, no test page, no hold reason on a profile.
- 6, 7: no key, pairing link, sign-in link, OAuth token or email on a public page, in a download or in a log.
- 8, 11: stamp motifs only where invariant 11 allows; no egg name in visible text, ARIA, URLs or downloads.
- 10: colours from tokens, in HTML and in downloads.
- 12, 13: no event rewritten; badges count accepted work only and issue no points.

## Risks / Trade-offs

- **Badges can disappear**: a hold removes the awards behind a badge until release. Accepted: badges show accepted work only (invariant 13).
- **Busy owners**: badge reads grow with one person's awards; measured in the build; a stored badge record is the cure if a measurement asks for it.
- **SVG downloads** cannot be posted directly on some social sites. Accepted (answer 1 (a)): the volunteer takes a screenshot there; a PNG can follow if volunteers ask.
- **Founding volunteer** waits for `launchDate` to be set at launch (row 34); if it is forgotten, nobody earns it until it is set, and the dates stay right because they come from the ledger.

## Answers

Put to Fred on 2026-12-03 (chat S-038) as Questions 1 and 2; recorded in `14-panel/decisoes.md` P141. The proposal is approved with these answers: "222a, approve".

1. **What the "Download image" button gives: (a)**, within "222a": the share card downloads as SVG only for now (P141). The volunteer downloads an SVG file; where a site refuses SVG, they take a screenshot; the page stays script-free; a PNG can follow if volunteers ask (D-6, Risks).
2. **Season top ten: (a)**, within "222a": the badge is frozen once when each month closes, by the existing minute job, with ties at tenth qualifying and a month closing 48 hours after it ends (R058); as he was told, the answer also accepts those two R058 rules (P141). Built in a small follow-up before the first month closes, not in this change (D-13).

Put to Fred on 2026-12-04 (chat S-049) after the build, as the pull request's Questions 1 and 2; recorded in `14-panel/decisoes.md` P267.

3. **Bilingual and Collection finished: (a)** ("384.1a"): both badges come in a small follow-up change later, not in this one; this change keeps the eight badges of D-7 (decision 219).
4. **Contest work earns no badge: confirmed** ("384.2a"), as D-7 and D-12 decided and decision 223 listed.

Put to Fred on 2026-12-05 (chat S-050) after the review round; recorded in `14-panel/decisoes.md` P270.

5. **Switch note: (b)** ("391.1b"): the review's shorter line under the privacy switches, "Your handle still appears on Rankings, team pages, each document's record and the archive's Git history. Live activity gets its own switch later.", replaces the design's longer one.
6. **Profile words: approved** ("391.2a"): every other visible sentence the review round listed (record sub-line, strip, agents, editor tools, refusals and "None yet.") stands as built.
7. **Next step: (a)** ("391.3a"): the pull request goes to its base after the note change.

## Open Questions

None. Questions 1 to 7 are answered above.

## Migration Plan

One additive migration; deploy with the Worker. Rollback: remove the row 21 block and the menu, link and notice edits together; `/@<handle>` and `/account` answer 404 again. Columns, awards and the asset folder stay; downloaded cards stay with their owners.
