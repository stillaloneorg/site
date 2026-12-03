## Why

Row 13 (`add-git-publication`) names each contributor on the archive's commits by their Still Alone handle with a project no-reply address, `<handle>@users.noreply.stillalone.org`. GitHub counts a commit on a person's profile only when its address belongs to their GitHub account [measured: GitHub Docs, "Profile contributions reference", read 2026-12-03], so that trailer credits nobody on GitHub. Fred approved row 13 with "203.5a agreed but let's do it before launch" (P124): a person may choose to have their GitHub account credited, and that choice is built as its own small change before public work starts. A commit's message is part of its hash, so past commits cannot be re-credited without rewriting the archive's history; whatever is published before this lands stays credited by handle only.

## What Changes

- **One switch on the Dashboard.** A "GitHub credit" section on `/dashboard` with one button. Off: "Credit my GitHub account". On: the GitHub login it credits and "Stop crediting". One sentence says what it publishes. Plain forms, no script, no new stylesheet.
- **Turning it on goes once through GitHub's existing authorisation.** The button posts to the site, which sends the person through the same GitHub OAuth app that signs people in. For a person who already signed in with GitHub, GitHub normally returns at once without showing a page, so it is one click with no typing (checked on staging, task 5.2). The site keeps the GitHub no-reply address `<id>+<login>@users.noreply.github.com` from GitHub's answer. A person who signed in by email link connects GitHub in the same step (Question 1).
- **Turning it off** clears the address at once and affects only commits made afterwards.
- **GitHub's second condition.** GitHub counts the commit on a profile only if the person is a collaborator or member, or has forked the archive, or opened an issue or pull request in it. The On state says so with a link to fork the archive (Question 4).
- **Row 13's commit step** writes `Co-authored-by: <handle> <id+login@users.noreply.github.com>` for a person who chose credit, the project no-reply address for everyone else, and nothing for deleted and project accounts, as row 13 already says. It reads the choice when it makes the commit and makes no GitHub call.
- **Migration (the next free number at build time):** one nullable column, `people.github_credit`.
- **Terms:** one sentence about the choice; by row 04's rule the version then rises to `2` (Question 2 asks whether the Terms change at all).

Not built here: a profile or account page, a badge, a "Disconnect GitHub" control, any change to past commits, a record of when the choice was made, a GitHub call at commit time, a new cookie.

## What Fred should know

- **Four questions** (`design.md` → Questions put to Fred): 1, whether people who signed in by email get the same button (suggested: yes, the same click connects GitHub); 2, whether the Terms gain the sentence, which by row 04's rule raises the version to `2` (suggested: yes; only staging accounts accept again); 3, whether GitHub sign-up also offers the choice (suggested: no, Dashboard only); 4, what the page does about GitHub's rule that a volunteer must have forked the archive (or be a member, or have opened an issue or pull request there) for the commits to count on their profile (suggested: one line with a "Fork the archive on GitHub" link).
- **Copy and place are the writer's.** The approved account mockup has a "Connect GitHub" row on the account page (row 21) with "So your name appears as co-author". This change puts the control on the Dashboard, the only signed-in page with sections today, with the button "Credit my GitHub account", and the trailer names the handle, not a display name (row 13). Say if you want other words; row 21 moves the control to the account page.
- **Disclosure is permanent.** Once a commit with a person's GitHub address is public, it shows which GitHub account belongs to which handle, and that commit cannot be changed. The switch says so in one sentence.
- **Credit on profiles while the archive is private is unverified.** The trailers are written from the first commit; whether a person outside the organisation sees them on their profile before the archive is public is not in the GitHub Docs read.
- **Your hands:** apply the migration to staging; on staging, turn credit on with your own GitHub account, merge one document pull request, and check that the commit on `main` carries your no-reply address (task 5.2; it proves the trailer, not profile counting, since you are a member); after the archive is public, one non-member test account checks its profile (task 5.2a). Public work opens only after both halves are live in production (task 5.4).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). This change adds one requirement to `accounts` (row 04) and one to `git-publication` (row 13); both are written as ADDED because neither change's spec has a requirement that names the commit trailer or a GitHub setting (see `design.md` D-8).

## Impact

- **New files:** `migrations/<next>_github_credit.sql`; `test/github-credit.test.ts`.
- **Edits, with the callers of changed interfaces:**
  - `src/accounts/github.ts`: `identity()` also returns `login` from the `GET /user` it already reads (callers: `matchGitHub`, unchanged in behaviour, and the new credit branch); new exports `CREDIT_ADDRESS` (one anchored pattern) and `creditAddress(id, login)`.
  - `src/accounts/routes.tsx`: `POST /account/github-credit`; a credit branch in `GET /auth/github/callback`, right after the state check, taken only when `sa_oauth` holds `<state>.credit.<person id>` written by that POST.
  - `src/accounts/session.ts`: the session lookup reads `p.github_id`, `p.github_credit` and `p.project`; `Person` gains `githubId: number | null`, `githubCredit: string | null` and `project: boolean`. Callers of `c.var.person`: every signed-in page; they ignore the new fields.
  - `src/dashboard/page.tsx`: the "GitHub credit" section.
  - `src/accounts/terms.tsx`: one sentence and the deletion line; `TERMS_VERSION` per Question 2.
  - `src/desk/people.ts`: `deleteAccount` also clears `github_credit` (caller: row 27's deletion page, not built; tests).
  - Row 13's `src/desk/publication.ts` (not on `main` yet): the trailer builder reads `github_credit`.
- **Not touched:** sign-in by email or GitHub, sign-up, `accept.ts`, points, `agents.txt`, the archive repositories, `wrangler.jsonc` (no new secret, binding or cron), styles, production.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** row 04 (on `main`); row 22's Dashboard (on `main`, `a763e22`); row 13's build for task group 4 only.
- **Extends:** row 13's approved design (`feat/add-git-publication--proposal`, `c6a951b`), merged into this branch.
