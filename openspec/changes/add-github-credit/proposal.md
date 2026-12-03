## Why

Row 13 (`add-git-publication`) names each contributor on the archive's commits by their Still Alone handle with a project no-reply address, `<handle>@users.noreply.stillalone.org`. GitHub counts a commit on a person's profile only when its address belongs to their GitHub account [measured: GitHub Docs, "Troubleshooting missing contributions", read 2026-12-03], so that trailer credits nobody on GitHub. Fred approved row 13 with "203.5a agreed but let's do it before launch" (P124): a person may choose to have their GitHub account credited, and that choice is built as its own small change before public work starts. A commit's message is part of its hash, so past commits cannot be re-credited without rewriting the archive's history; whatever is published before this lands stays credited by handle only.

## What Changes

- **One switch on the Dashboard.** A "GitHub credit" section on `/dashboard` with one button. Off: "Credit my GitHub account". On: the GitHub login it credits and "Stop crediting". One sentence says what it publishes. Plain forms, no script, no new stylesheet.
- **Turning it on goes once through GitHub's existing authorisation.** The button posts to the site, which sends the person through the same GitHub OAuth app that signs people in. For a person who already signed in with GitHub, GitHub returns at once without showing a page, so it is one click with no typing. The site keeps the GitHub no-reply address `<id>+<login>@users.noreply.github.com` from GitHub's answer. A person who signed in by email link connects GitHub in the same step (Question 1).
- **Turning it off** clears the address at once and affects only commits made afterwards.
- **Row 13's commit step** writes `Co-authored-by: <handle> <id+login@users.noreply.github.com>` for a person who chose credit, the project no-reply address for everyone else, and nothing for deleted and project accounts, as row 13 already says. It reads the choice when it makes the commit and makes no GitHub call.
- **Migration (the next free number at build time):** one nullable column, `people.github_credit`.
- **Terms:** one sentence about the choice (Question 2 asks whether the version rises).

Not built here: a profile or account page, a badge, a "Disconnect GitHub" control, any change to past commits, a record of when the choice was made, a GitHub call at commit time.

## What Fred should know

- **Three questions** (`design.md` → Questions put to Fred): 1, whether people who signed in by email get the same button (suggested: yes, the same click connects GitHub); 2, whether the Terms version rises with the new sentence (suggested: yes, to `2`; only staging accounts accept again); 3, whether GitHub sign-up also offers the choice (suggested: no, Dashboard only).
- **Disclosure is permanent.** Once a commit with a person's GitHub address is public, it shows which GitHub account belongs to which handle, and that commit cannot be changed. The switch says so in one sentence.
- **Credit appears on profiles once the archive is public.** While the archive repository is private, the trailers are written but no profile shows them [estimated: GitHub Docs on private contributions; not tested for a person outside the organisation].
- **Your hands:** apply the migration to staging; on staging, turn credit on with your own GitHub account, merge one document pull request, and check that the commit on `main` carries your no-reply address (task 5.2).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). This change adds one requirement to `accounts` (row 04) and one to `git-publication` (row 13); both are written as ADDED because neither change's spec has a requirement that names the commit trailer or a GitHub setting (see `design.md` D-8).

## Impact

- **New files:** `migrations/<next>_github_credit.sql`; `test/github-credit.test.ts`.
- **Edits, with the callers of changed interfaces:**
  - `src/accounts/github.ts`: the GitHub identity read returns `login` as well (callers: `matchGitHub` and the new credit branch); a new `creditAddress(id, login)` returns the address or `null`.
  - `src/accounts/routes.tsx`: `POST /account/github-credit`; a credit branch in `GET /auth/github/callback` taken only when the `sa_credit` cookie matches the OAuth state.
  - `src/accounts/session.ts`: the cookie `sa_credit` (10 minutes, like `sa_oauth`) joins `lifetimes`; the session lookup reads `p.github_credit` and `p.project`; `Person` gains `githubCredit: string | null` and `project: boolean`. Callers of `c.var.person`: every signed-in page; they ignore the new fields.
  - `src/dashboard/page.tsx`: the "GitHub credit" section.
  - `src/accounts/terms.tsx`: one sentence; `TERMS_VERSION` per Question 2.
  - Row 13's `src/desk/publication.ts` (not on `main` yet): the trailer builder reads `github_credit`.
- **Not touched:** sign-in by email or GitHub, sign-up, `accept.ts`, points, `agents.txt`, the archive repositories, `wrangler.jsonc` (no new secret, binding or cron), styles, production.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** row 04 (on `main`); row 22's Dashboard (on `main`, `a763e22`); row 13's build for task group 4 only.
- **Extends:** row 13's approved design (`feat/add-git-publication--proposal`, `c6a951b`), merged into this branch.
