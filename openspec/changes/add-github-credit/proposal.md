## Why

Row 13 (`add-git-publication`) names each contributor on the archive's commits by their Still Alone handle with a project no-reply address, `<handle>@users.noreply.stillalone.org`. GitHub counts a commit on a person's profile only when its address belongs to their GitHub account [measured: GitHub Docs, "Profile contributions reference", read 2026-12-03], so that trailer credits nobody on GitHub. Fred approved row 13 with "203.5a agreed but let's do it before launch" (P124): a person may choose to have their GitHub account credited, and that choice is built as its own small change before public work starts. A commit's message is part of its hash, so past commits cannot be re-credited without rewriting the archive's history; whatever is published before this lands stays credited by handle only.

## What Changes

- **One switch on the Dashboard.** A "GitHub credit" section on `/dashboard` with one button. Off: "Credit my GitHub account". On: the GitHub login it credits and "Stop crediting". One sentence says what it publishes. Plain forms, no script, no new stylesheet.
- **One unticked box at GitHub sign-up (answer 3 (b)).** A person who signs up with GitHub finds, under the handle field, one box that is never ticked by the site: "Credit my GitHub account <login> …". Ticked, credit is on from their first commit; past commits can never be re-credited, so a volunteer who finds the switch late would lose credit for earlier work. A person who signs up by email link sees no box; the Dashboard switch is their way in.
- **Turning it on goes once through GitHub's existing authorisation.** The button posts to the site, which sends the person through the same GitHub OAuth app that signs people in. For a person who already signed in with GitHub, GitHub normally returns at once without showing a page, so it is one click with no typing (checked on staging, task 5.2). The site keeps the GitHub no-reply address `<id>+<login>@users.noreply.github.com` from GitHub's answer. A person who signed in by email link connects GitHub in the same step (answer 1 (a)).
- **Turning it off** clears the address at once and affects only commits made afterwards.
- **GitHub's second condition.** GitHub counts the commit on a profile only if the person is a collaborator or member, or has forked the archive, or opened an issue or pull request in it. The On state says so with a link "Fork the archive on GitHub" (answer 4 (a)); the sign-up box, Docs and Agent setup say it too, so a volunteer who turns credit on and sees nothing on their profile knows the one step left.
- **Row 13's commit step** writes `Co-authored-by: <handle> <id+login@users.noreply.github.com>` for a person who chose credit, the project no-reply address for everyone else, and nothing for deleted and project accounts, as row 13 already says. It reads the choice when it makes the commit and makes no GitHub call.
- **Migration (the next free number at build time):** two nullable columns, `people.github_credit` and `pending_sign_ups.github_credit` (the address the sign-up box would store).
- **Terms:** one sentence about the choice, and the deletion lines of the Terms and of the Privacy text name the GitHub account for people who chose credit; by row 04's rule the version rises to `2` (answer 2 (a)).
- **Copy pending (P136).** `design.md` carries one version of the words, marked "copy pending the owner's choice (P136)"; the owner chooses the words for each place before the build ships them.

Not built here: a profile or account page, a badge, a "Disconnect GitHub" control, any change to past commits, a record of when the choice was made, a GitHub call at commit time or to check a fork, a Dashboard notice for the first credited commit, a new cookie, reminder emails (the owner's choice is pending, P136).

## What Fred should know

- **Answered (P134 to P136):** 1 (a) people who signed in by email use the same button and connect GitHub once; 2 (a) the Terms gain the sentence and go to version `2`; 3 (b) GitHub sign-up also offers one unticked box; 4 (a) the page tells the volunteer to fork the archive once, with a link. The answers are recorded under "Answers" in `design.md`.
- **Copy is yours to choose (P136).** Three versions of the words for each place are in the review folder, outside the repository; `design.md` carries one version marked as pending your choice. The placement differs from the mockup: it has "Connect GitHub" on row 21's account page; this change uses "Credit my GitHub account" on the Dashboard and at GitHub sign-up, and row 21 moves the control to the account page.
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
  - `src/accounts/github.ts`: `identity()` also returns `login` from the `GET /user` it already reads (callers: `matchGitHub` and the new credit branch); `matchGitHub` also returns `credit`, the address from `creditAddress`, when it starts a new GitHub sign-up (caller: the callback, which passes it to `finishSignIn`); new exports `CREDIT_ADDRESS` (one anchored pattern) and `creditAddress(id, login)`.
  - `src/accounts/routes.tsx`: `POST /account/github-credit`; a credit branch in `GET /auth/github/callback`, right after the state check, taken only when `sa_oauth` holds `<state>.credit.<person id>` written by that POST; `finishSignIn` stores the sign-up address in `pending_sign_ups`; the sign-up page shows the box and `POST /sign-up` stores the address only when the box was ticked (D-11).
  - `src/accounts/session.ts`: the session lookup reads `p.github_id`, `p.github_credit` and `p.project`; `Person` gains `githubId: number | null`, `githubCredit: string | null` and `project: boolean`. Callers of `c.var.person`: every signed-in page; they ignore the new fields.
  - `src/dashboard/page.tsx`: the "GitHub credit" section.
  - `src/pages/docs.tsx`: a "Credit on GitHub" section; `src/agents/routes.tsx`: one line on Agent setup (D-12).
  - `src/pages/terms.tsx`: the Privacy text's deletion sentence (D-9).
  - `src/accounts/terms.tsx`: one sentence and the deletion line; `TERMS_VERSION` `"2"`.
  - `src/desk/people.ts`: `deleteAccount` also clears `github_credit` (caller: row 27's deletion page, not built; tests).
  - Row 13's `src/desk/publication.ts` (not on `main` yet): the trailer builder reads `github_credit`.
- **Not touched:** sign-in by email, GitHub sign-in of an existing account, email sign-up (no box; its pending row stores null), `accept.ts`, points, `agents.txt`, the archive repositories, `wrangler.jsonc` (no new secret, binding or cron), styles, production.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** row 04 (on `main`); row 22's Dashboard (on `main`, `a763e22`); row 13's build for task group 4 only.
- **Extends:** row 13's approved design (`feat/add-git-publication--proposal`, `c6a951b`), merged into this branch.
