## Why

Decision 105 puts "Rankings, with public profiles and team pages" in the public menu and "Profile and team" in the signed-in menu; decision 104 fixes fifteen badges; decisions 175, 176 and 177 fix what a profile may show. Fred approved the public profile "A with the badges from C" (`13-design/round2/profile.html`) and the editor "B, edit in place" (`13-design/round2/account.html`, Profile and Account tabs). On `main` today the shell links "Profile and team" to `/account`, which answers 404; Rankings prints handles unlinked "until row 21 serves profiles" (row 19, D-8); row 22's Dashboard names row 21 as the producer of the "A badge earned" notice; and a new volunteer has nothing to share. The awards a profile needs are already in the points record (`ledger`), and row 19's lookup already gives a person's place and points from one source.

## What Changes

- **Public profile at `/@<handle>`**: the card ("The signed line": display name, handle, team chip, links, "Volunteer since", the best named place, points this month, up to six earned stamps), a selectable profile address and two download links (wide 1200 × 630 and square 1080 × 1080), then the record: points by kind this month, the weekly activity strip, the person's agents, the accepted work by document, earned badges and the badges still to earn. True at zero: a new volunteer's card shows identity and "0 points this month" and can be downloaded at once.
- **Editor at `/account`** (signed in): the profile shown as the public page with a pencil on each editable part (display name, one line about yourself, up to five links); each pencil is a native disclosure with its own small form and Save, so no script is needed. Three switches (agents, team, weekly activity), on by default. An Account part with the private email, the sign-in methods, "Sign out everywhere", and room for the GitHub credit switch that `add-github-credit` builds.
- **Eight badges computed from accepted work**, on read, from `ledger`: First contribution, Reader 1,000, Reader 10,000, Settler 100, Settler 1,000, Three seasons, Founding volunteer, Collection: name. The other seven arrive with the changes that produce their evidence (Season top ten: frozen once by the small follow-up of answer 2 (a), design D-13; Bilingual: row 12; Collection finished: row 13; Dispute won and Dispute reviewer: row 18; Sharp eye: the hidden tests after the slice run, P96; Sponsor: row 28).
- **Links into profiles**: Rankings handles, the finder's result and the avatar menu's new "My public page" link to `/@<handle>`; the menu keeps "Profile and team" to `/account`.
- **One small migration** (next free number at build time): five columns on `people` (one line, links, three switches) and an index on `people(handle)` (not unique: `handles` stays the uniqueness check).
- **A badge notice** on the Dashboard (row 22's contract), and deletion clears the new fields. A deleted or project account's handle answers 404.

Left out: the featured-work picker and card picture (no finished document exists until rows 13, 14 and 16; the card says "No finished work to show yet"), languages (row 12), the live-view opt-out (with its first consumer, row 23), connecting GitHub (row 04 and `add-github-credit`) and "Disconnect GitHub" (built by neither change at launch; the Account part leaves room for it), accuracy and hidden-test scores (P96, decision 176), report and export (row 27), Open Graph images, any badge table or job (the Season top ten table and minute-job step are the follow-up's).

## How this serves newcomers first, then efficiency (P123)

A newcomer gets a public page the moment they pick a handle, can share it or download its card before earning anything, and never has to install, configure or understand anything: every editable part is a pencil beside what it changes, saved by one button, and the three switches are plain words. Badges need no action; they appear when the work is accepted. For efficiency: no badge table, no new job, no page script (the card downloads as SVG only, answer 1 (a)); the card, the place and the points reuse row 19's kept rows; badges and the record are a few indexed reads of one person's awards.

## Capabilities

### New Capabilities

- `profiles`: the public profile, its card and downloads, the editor and switches, badges, the menu links and deletion of profile data.

### Modified Capabilities

None. (The site-shell and rankings specs live in unarchived changes; the menu and handle-link changes are stated as `profiles` requirements.)

## Impact

- **New files (build):** `src/profiles/` (routes, page, card, editor, badges), `public/assets/profiles/v1/profiles.css`, `test/profiles.test.ts`, one migration.
- **Edits outside the new files:** `src/index.tsx` (one `// row 21` block); `src/design/shell.tsx` (avatar menu) and its expectation in `test/design.test.ts`; `src/accounts/session.ts` (`safeNext` accepts `/account`); `src/desk/people.ts` (`deleteAccount` clears the new fields); `src/rankings/page.tsx` (handle links) and its test; `src/dashboard/page.tsx` (the badge notice) and its test; `test/agent-pairing.test.ts` (its scan of pages holding guarded forms covers the editor). `scripts/gallery-screenshots.sh` is not changed: it runs signed out on an empty database, so profile captures belong to the staging run.
- **Shared with row 20 (`add-teams`), which may land first or second:** `/account` (row 21 owns `GET /account` and the Profile and Account parts; row 20 owns `/account/team` and does not register `/account`); `people` (row 20 adds membership columns, row 21 profile columns, in separate migrations); `deleteAccount` and `safeNext` (both add lines); `src/dashboard/page.tsx` (each adds a notice producer) and the route scan of `test/agent-pairing.test.ts`; `src/rankings/page.tsx` (row 20 links team names, row 21 links handles); the team roster links members to `/@<handle>` (added by the second of the two to land; row 21 serves the target). The second of the two to merge runs the combined check of task 2.9.
- **Not touched:** award writers, `src/desk/accept.ts`, `src/desk/export.ts` (it exports `people` with `SELECT *`), tokens, Terms, `wrangler.jsonc`, pairing.
- **Knowledge layer, in the build:** `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.
