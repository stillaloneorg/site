## Context

Facts read on `main` at `a763e22` (rows 01 to 10, 22, 24, 25 and 26) and on row 13's approved design (`feat/add-git-publication--proposal`, `c6a951b`, merged into this branch).

| Fact | Where |
| --- | --- |
| `people` has `github_id INTEGER` (partial unique index), `handle`, `project` (0 or 1) and `deleted_at`. No GitHub login is stored. | `migrations/0001_desk.sql`, `migrations/0003_accounts_and_sign_in.sql` |
| The OAuth app asks only for `user:email`. Its callback reads `GET /user` (for `id`) and `GET /user/emails`, then discards the access token. | `src/accounts/github.ts`; decision 14 |
| `GET /auth/github` writes the `sa_oauth` cookie as `<state>.<next>` and redirects to GitHub; the callback checks the state, then signs the person in or starts sign-up. | `src/accounts/routes.tsx` |
| POST routes use `postGuards` (same-origin check, `no-store`). `requirePerson` guards signed-in pages. The session lookup reads `p.id`, `p.handle` and the month's points in one query. | `src/accounts/routes.tsx`, `src/accounts/session.ts` |
| `/dashboard` is the only signed-in page with sections; its body is marked `data-private`. Its budget: no script beyond the shell's, one versioned stylesheet, one batch of reads besides the session lookup. | `src/dashboard/page.tsx`; row 22 spec "Dashboard budget" |
| `deleteAccount` clears `github_id` with the other identifying fields in one batch, so no deleted row keeps a GitHub id. | `src/desk/people.ts`; row 04 D-12 |
| Terms version `"1"`; its last line says a deleted account's handle stays in past commits "with a project no-reply address". Row 04's rule: a change of Terms text raises the version in the same commit. | `src/accounts/terms.tsx`; `add-accounts-and-sign-in/design.md` |
| Row 13 D-4: one `Co-authored-by: <handle> <<handle>@users.noreply.stillalone.org>` trailer per credited person who is not a project account and not deleted; no GitHub call. A retry whose branch exists reuses that branch's commit (D-5 step 4). | `add-git-publication/design.md` |
| `GET /auth/github/callback` hands a new GitHub person to `finishSignIn`, which writes `pending_sign_ups` (`person`, `email`, `github_id`, `next`; 30 minutes) and redirects to `/sign-up`. `signupPage` shows the handle field (new accounts only), the Terms and "I accept these Terms."; the same page titled "The Terms have changed" serves an existing account. `POST /sign-up` creates the person in one batch with the `joined` event; a re-render after an error keeps the submitted handle. `pending_sign_ups` is not in the nightly export. | `src/accounts/routes.tsx`, `src/accounts/github.ts`, `migrations/0003_accounts_and_sign_in.sql`, `src/desk/export.ts` |
| The Privacy text on `/terms` repeats the deletion line: past commits keep the handle "with a project no-reply address". The Docs page lists its sections in `contents`; Agent setup shows "Three steps" and a tinted `Notice` after them. Row 22's Notices take entries only from a dated fact recorded by the row that owns it (row 22 D-7). | `src/pages/terms.tsx`, `src/pages/docs.tsx`, `src/agents/routes.tsx`, `add-dashboard-and-agent-setup/design.md` |
| The approved account mockup has a GitHub row: "Connect GitHub. Optional. So your name appears as co-author on the commits of documents you worked on." | `13-design/round2/account.html` (row 21) |

GitHub facts [measured: GitHub Docs, read 2026-12-03]:

- G1. A commit counts on a profile when its address is one of the account's addresses or its GitHub no-reply address, it is on the default branch, and the repository is not a fork; and in addition at least one of: the person is a collaborator on the repository or a member of its organisation, has forked it, or has opened a pull request or issue in it ("Profile contributions reference"; "Troubleshooting missing contributions" omits the second part). Co-authored commits count ("Contributions on your profile"; "Creating a commit with multiple authors": "use an email address associated with their account"). Whatever the profile shows, the commit page names and links the account.
- G2. For an account created after 18 July 2017 the no-reply address is `ID+USERNAME@users.noreply.github.com`; an older account gets the ID form by turning "Keep my email address private" off and on. Commits already made with the ID form stay attributed after a username change; the older form without the ID does not ("Email addresses reference"; "Username reference"). The Docs do not say whether NEW commits that use the old username in the ID form count.
- G3. "For users who have authorized scopes for the application, the user won't be shown the OAuth authorization page" ("Authorizing OAuth apps", the `scope` parameter). The sentence sits in the text about an omitted `scope`; the site sends `scope=user:email`, which the person already granted, so one click is [estimated: this sentence; checked on staging in task 5.2]. GitHub still asks a person who is signed out of GitHub, or has several GitHub accounts signed in, to sign in or pick one.
- G4. Unauthenticated REST calls are limited to 60 an hour per IP address ("Rate limits for the REST API").

## Goals / Non-Goals

Goals: a person can choose, and later stop, having their GitHub account credited on the archive's future commits; one click for a person who signed in with GitHub; one unticked box for a person who signs up with GitHub, so credit can start with their first commit; the choice, its permanence and the one step left on GitHub (forking the archive) said wherever a volunteer meets the choice; row 13's commit step uses it with no GitHub call.

Non-goals: a profile or account page and its "Disconnect GitHub" control (row 21); badges; any change to past commits; a history of the choice; crediting deleted or project accounts; checking whether a person has forked the archive; a Dashboard notice for the first credited commit (D-12); anything in sign-in or sign-up beyond the callback branch and the sign-up box below.

## Out of scope

- Reminder emails about the fork step: options are with the owner (P136), and nothing about email is built or changed here.

## Decisions

### D-1. Where the switch lives, and its states

A section "GitHub credit" (`id="github-credit"`) on `/dashboard`, in the third column after "My points". It is not shown on a project account. Two states, read from the session (D-2); their words are in "Copy" below:

- **Off.** The Off words, which name the public, permanent credit and the one step on GitHub that follows. For an account with no GitHub link, the connect sentence (answer 1 (a)). A form `POST /account/github-credit` with `on=1` and the button "Credit my GitHub account".
- **On.** The login, the On words and the fork line with the link "Fork the archive on GitHub" to `https://github.com/stillaloneorg/<archive>/fork` (`archive-staging` on staging, `archive` in production, as row 13's `archiveFor`; the same rule from `ENVIRONMENT` if that helper is not on `main` when this is built) (answer 4 (a)). A form `POST /account/github-credit` with `on=0` and the button "Stop crediting". The site cannot tell a person who has forked from one who has not (D-12), so the fork line stays for as long as credit is on, worded to be true either way.

The section shows On only when `github_credit` matches `CREDIT_ADDRESS` (D-4), and takes the login from that match. After an attempt that changed nothing it shows one fixed line from `?github_credit=<code>` (D-3) in a `Notice` of kind `error`. Existing classes (`btn btn-quiet`, `Notice`) only: no new stylesheet, no script, no colour. When row 21 builds the account page, its GitHub row takes over this control; that is row 21's work.

### D-2. Turning it on: one pass through GitHub's existing authorisation

The stored identity is not enough: `people` keeps `github_id` but not the login, and the address needs both (G2). Ways to get the login, compared:

| Way | Verdict |
| --- | --- |
| Send the person once through the existing OAuth app when they turn credit on | **Chosen.** One code path for everyone (answer 1 (a)). For a person who signed in with GitHub, GitHub normally returns at once (G3): one click, no typing. It also proves, at the moment of consent, that the person controls that GitHub account. |
| `GET /user/<id>` without a token | Refused: 60 calls an hour per IP, shared by every Worker on that IP (G4); a failure would be common and unexplainable. |
| `GET /user/<id>` with the Publisher App's token | Refused: ties sign-in data to the publishing secret, which decision 14 keeps apart. |
| Store the login at every GitHub sign-in | Refused: a write on every sign-in, and the OAuth pass is still needed for email accounts and for accounts linked before this lands. |

Flow:

1. `POST /account/github-credit` (`postGuards`, `requirePerson`). `on=0`: `UPDATE people SET github_credit = NULL WHERE id = ?`, then 303 to `/dashboard`. `on=1` on a project account: 403. Any other `on`: 400. `on=1`: write `sa_oauth` as `<state>.credit.<person id>` (a person id is base64url, without dots) and answer 303 to GitHub's authorise URL, as `GET /auth/github` does with `<state>.<next>`. No new cookie.
2. `GET /auth/github/callback` checks the state and clears `sa_oauth` as today. Immediately after that, before its `access_denied`, missing-code and `matchGitHub` steps, it takes the credit branch (D-3) when the part after the state starts with `credit.`. `safeNext` returns only paths that start with `/`, so a sign-in never takes this branch and a credit flow never reaches `matchGitHub`, `GET /user/emails` or `finishSignIn`.

The intent comes from a same-origin POST, never from a link: because GitHub can return without a page (G3), a link alone could otherwise turn credit on without the person seeing anything. The person id in the cookie stops a sign-out and another sign-in in the same browser, before GitHub returns, from crediting or linking the second person.

### D-3. The credit branch of the callback

In this order, each step ending the branch with a 303:

1. The signed-in person is not the one in the cookie: signed out → `/sign-in?next=/dashboard`; another person → `/dashboard?github_credit=failed`. No code is exchanged.
2. `error=access_denied` → `cancelled`; any other `error`, or no `code` → `failed`.
3. Exchange the code through the existing `identity()`, which now also returns `login` from the `GET /user` it already reads (the emails it reads are unused here). `creditAddress(id, login)` returns `null` → `failed`.
4. One guarded write, chosen by the person's `github_id` from the session:

| Person's `github_id` | Write | Result when exactly one row changed | Otherwise |
| --- | --- | --- | --- |
| equals `id` | `UPDATE people SET github_credit = ?1 WHERE id = ?2 AND github_id = ?3 AND project = 0 AND deleted_at IS NULL` | credit on | `failed` |
| null | `UPDATE people SET github_id = ?3, github_credit = ?1 WHERE id = ?2 AND github_id IS NULL AND project = 0 AND deleted_at IS NULL` | GitHub linked and credit on (answer 1 (a)) | a `people.github_id` unique-index error → `taken`; any other → `failed` |
| another id | none | | `linked_other` |

Lines shown on the Dashboard, by code: `linked_other` "GitHub signed in as another account than the one linked to @<handle>. Nothing changed."; `taken` "That GitHub account belongs to another Still Alone account. Nothing changed."; `cancelled` "GitHub credit was not turned on."; `failed` "GitHub credit could not be turned on. Try again." Success answers 303 to `/dashboard` with no query. Deleted accounts hold no `github_id` (`deleteAccount`), so the unique index is only ever held by a live account and `taken` is accurate.

A failure logs one fixed line, never the code, the state, the token, the login or the address (invariant 6). The access token is discarded as today. Linking `github_id` in the second row means that account can also sign in with GitHub from then on; the Off state says so before the click (D-1).

### D-4. The address

`src/accounts/github.ts` exports one anchored pattern, `CREDIT_ADDRESS` = `^([1-9][0-9]{0,15})\+([A-Za-z0-9_-]{1,39})@users\.noreply\.github\.com$`, and `creditAddress(id, login)`, which builds `<id>+<login>@users.noreply.github.com` from a positive safe integer and a string and returns it only if the whole result matches the pattern; otherwise `null`. The id part fits a JavaScript safe integer [estimated: `Number.MAX_SAFE_INTEGER` has 16 digits]. The login part is wider than GitHub's sign-up rule so that legacy logins (with `--` or a trailing hyphen) and managed-account logins (with `_`) still pass [estimated: GitHub's sign-up rule is 1 to 39 letters, digits and single inner hyphens]. The pattern admits no space, `<`, `>` or line break. The Dashboard (D-1) and the commit step (D-6) use the same pattern on the stored value.

The whole address is stored. After a GitHub username change, commits already made stay attributed (G2); whether new commits under the old username count is not documented [estimated: GitHub keys the ID form by id], and turning credit off and on again stores the new username. No GitHub call is made at commit time.

### D-5. A setting, not an event

`people.github_credit TEXT` (null = off) is a setting: it states how future commits name the person, and last write wins. Invariant 12 governs events, the append-only record of work; this choice records no work and has no reader of its history. The permanent public record of each credit is the commit itself. Turning off sets it to null and touches nothing already committed.

### D-6. What row 13's commit step reads

When row 13 builds a commit, it reads for each credited person `handle`, `project`, `deleted_at` and `github_credit` from `people`, in the same read that already gives the handle. The trailer is:

- deleted account or project account: none (unchanged);
- `github_credit` matching `CREDIT_ADDRESS` (D-4): `Co-authored-by: ` + handle + ` <` + address + `>`, for example `Co-authored-by: ana <12+ana-gh@users.noreply.github.com>`;
- otherwise: `Co-authored-by: <handle> <<handle>@users.noreply.stillalone.org>` (unchanged).

The choice is read when the commit is made. A commit already made keeps its trailers, including when a retry finds its branch and reuses it (row 13 D-5 step 4 and D-6 step 3). The name stays the handle. Checking the stored value against the anchored pattern before writing means it can never add a line to the message.

### D-7. Deleted accounts and project accounts

A deleted account gets no trailer (row 13). `deleteAccount` in `src/desk/people.ts` also sets `github_credit` to null, in the `UPDATE people` that already clears `github_id`, so a deleted row keeps no GitHub address in D1 or the nightly export. A project account never sees the section, its POST is refused, the callback's writes require `project = 0`, and the commit step ignores the column.

### D-8. Spec deltas

Row 04's `accounts` spec and row 13's `git-publication` spec are not archived (`openspec/specs/` is empty, P61), and neither has a requirement that names a GitHub setting or the commit trailer: row 13 fixes the trailer only in its design (D-4). A MODIFIED delta would have to copy a requirement unrelated to the trailer. So both deltas are ADDED requirements on those capabilities, and this design replaces row 13 D-4's sentence "no GitHub call is made" only in this sense: still no call at commit time, and a chosen GitHub address in place of the project address.

### D-9. Terms and Privacy (answer 2 (a))

One sentence added to `src/accounts/terms.tsx`, after the handle line, and the deletion line extended; `TERMS_VERSION` rises to `"2"` in the same commit (row 04's rule), so each existing account sees "The Terms have changed" once at its next sign-in. The Privacy text in `src/pages/terms.tsx` gets the same extension of its deletion sentence, so the two never disagree. The words are in "Copy" below. A person already signed in can turn credit on before accepting version 2; the switch's own words give the same notice.

### D-10. Migration

`migrations/<next>_github_credit.sql`, numbered with the next free number at build time: `ALTER TABLE people ADD COLUMN github_credit TEXT;` and `ALTER TABLE pending_sign_ups ADD COLUMN github_credit TEXT;` (D-11). No index (both are read by their key). `people` is already in the nightly export, so its column goes with it to the private bucket; it holds an address that is public on commits once used. `pending_sign_ups` is not exported and its rows live 30 minutes.

### D-11. The box at GitHub sign-up (answer 3 (b))

- **Where.** On `/sign-up`, only for a new account (`existing` null) whose pending row holds a credit address matching `CREDIT_ADDRESS`, which only a GitHub sign-up has. It sits after the handle field and before the Terms: a `<fieldset>` with the legend, one `<input type="checkbox" name="github_credit">` with its label naming the login (taken from the stored address by the pattern's match), and the note with the link "Fork the archive on GitHub" (`target="_blank" rel="noopener"`, as the Terms link on that page). Words in "Copy" below. Existing classes only.
- **Never pre-ticked.** The first render has no `checked`. The re-renders after a stale Terms version, a taken or invalid handle or Terms not accepted keep what the person submitted, as the handle field does; the re-render for a form from another sign-in ("This form was for another sign-in") shows the box unticked, as it drops the handle, because the tick was given under another sign-in's label. Nothing else ticks it.
- **What it stores.** At the callback, `matchGitHub` returns `credit: creditAddress(id, login)` with `githubId` when it starts a new sign-up (`login` comes from the `GET /user` that `identity()` already reads, D-3 step 3). `finishSignIn` writes it to `pending_sign_ups.github_credit`; `null` (an unusual login) shows no box. On the new-account path, `POST /sign-up` puts `people.github_credit` in the INSERT it already makes: the pending address when the field is `on`, the pending row has a `github_id` and the address matches `CREDIT_ADDRESS`; `null` otherwise. No new statement, no event (D-5); the `joined` event's detail is unchanged.
- **Consent.** The tick in the site's own same-origin form is the consent; there is no second pass through GitHub. The id and login came from GitHub's answer at the callback that started this sign-up, at most 30 minutes before.
- **Email sign-up, and the "Terms have changed" page.** No box. A posted `github_credit` is ignored there; those people use the Dashboard switch.
- **Failure.** None new: the existing `people.github_id` unique-index path ("GitHub sign-up could not finish") covers the INSERT.

### D-12. The places that explain the fork step

GitHub counts a credited commit on a profile only once the person has forked the archive (or is a member, or opened an issue or pull request there; G1), and most volunteers will not know this. So every place where a volunteer meets the choice names that one step, in the order they meet it:

| Place | Who sees it | When | Can the site know the person forked? |
| --- | --- | --- | --- |
| Sign-up box (D-11) | a person signing up with GitHub | once, at sign-up | No: no GitHub call; the note names the step |
| Dashboard, Off (D-1) | a signed-in person who is not a project account, credit off | every visit | No; names the step that follows |
| Dashboard, On (D-1) | the same, credit on | every visit while on | No: the fork line stays while credit is on, true either way |
| Agent setup | a signed-in person | every visit | No; one line pointing to the Dashboard section |
| Docs, "Credit on GitHub" | anyone | any time | No; links to the Dashboard section and the fork page |
| Terms and Privacy (D-9) | everyone accepting the Terms | sign-up and version 2 | Not a place for instructions: states what credit makes public |

The site does not check for a fork: a call per Dashboard view is refused (G4: 60 an hour per IP without a token), and listing the archive's forks with the Publisher App's token would tie sign-in data to the publishing secret (decision 14) and add a job; not built. A Dashboard notice for the first credited commit is not built: row 22's Notices take entries only from a dated fact the owning row records, and nothing records that a commit carried a person's GitHub address (D-5 keeps no time; row 13's E6 names the document, not each trailer), so it would need new storage. The Docs section and the Agent setup line link to `/dashboard#github-credit`; the Docs section also links to the fork page.

## Copy (chosen by the owner, P139 and P140)

The words the owner chose for each place (P139, P140). `<login>` and `<handle>` are filled by the page; "Fork the archive on GitHub" is a link to the fork page of D-1.

Voice (P140): the sign-up box and the Dashboard switch speak directly to a volunteer, so they are friendly, as short as they can be and carry at most one self-contained nudge to the mystery; Agent setup, Docs, the Terms and the Privacy sentence stay in the house voice, dry and exact, because P140 keeps Terms, Docs and Agent setup so and legal text plain (invariant 8).

- **Sign-up box** (GitHub sign-ups only, never pre-ticked). Legend: "GitHub credit (optional)". Label: "Credit my GitHub account <login> from my first document." Note: "Leave a trace. Every file you help bring to light can carry your GitHub name, publicly and for good. Work done before you tick this can never be credited. To see it on your profile: Fork the archive on GitHub, then press Create fork. One click, once." The link opens in a new tab.
- **Dashboard, Off.** "Unidentified? You don't have to be. Turn this on and the documents you help with carry your GitHub account, publicly and for good. After that, GitHub needs one click from you before it shows on your profile." With no GitHub link, also: "This also connects your GitHub account for signing in." Button: "Credit my GitHub account".
- **Dashboard, On** (the same words whether or not the person has forked). "On. New documents credit <login>, publicly and for good." Then: "Nothing on your profile yet? GitHub wants one sign from you: Fork the archive on GitHub, then press Create fork. It makes your own copy of the archive. One click, once. Already forked? Then there is nothing more to do." Then, for every account: "Stopping credit leaves your GitHub account connected for signing in." (answer 1 (a): the Off words no longer say it, and once credit is on the site cannot tell an account that connected GitHub through the switch from one that signed up with GitHub). Button: "Stop crediting".
- **Agent setup**, a paragraph at the end of "Three steps": "Documents your agents work on are published to the archive on GitHub with your handle. To have them credit your GitHub account too, publicly and permanently, turn on GitHub credit on your Dashboard, then fork the archive on GitHub (a copy of it under your GitHub account): one click, once." Link: "GitHub credit on your Dashboard".
- **Docs**, a section "Credit on GitHub" (`id="github-credit"`, added to `contents` before "Planned work"): "Each finished document is published to the archive on GitHub with the handle of each person whose work went into it. You can have those commits credit your GitHub account too: tick the box when you sign up with GitHub, or turn on GitHub credit on your Dashboard. Credit starts with the next commit; commits already made never change. Each credited commit shows publicly, and permanently, which GitHub account is your handle." Then: "GitHub counts these commits on your profile only once you have forked the archive. A fork is your own copy of the archive under your GitHub account; it is public, and you never need to open it. Fork the archive on GitHub, then press Create fork: one click, once. It can take up to a day to show." Links: "GitHub credit on your Dashboard" and "Fork the archive on GitHub".
- **Terms**, after the handle line: "If you choose GitHub credit, commits made after that name your GitHub account with your handle. This shows publicly, and permanently, which GitHub account is yours. Turning it off changes only later commits." Deletion line: "If you delete your account, your handle stays in past Git commits with a project no-reply address, or with your GitHub account on commits made while you had GitHub credit on, never your email, and the site shows "former volunteer"."
- **Privacy**, deletion sentence: "After you delete your account, past Git commits keep your handle with a project no-reply address, or with your GitHub account on commits made while you had GitHub credit on, never your email."
- **Lines after an attempt that changed nothing** (D-3) are unchanged.

## Ease of use first, efficiency second (P123)

- **Ease.** One unticked box at GitHub sign-up, so a newcomer who wants credit has it from the first commit without finding a setting later. One button and one short paragraph on a page the person already uses. Every place names the one step left on GitHub (fork the archive, one click, once), so nobody who turns credit on and sees nothing on their profile is left to think it is broken. Nothing to install, type or understand: no GitHub settings, no address to copy. A person who signed in with GitHub clicks once and is normally back on the Dashboard without seeing GitHub (G3); one who signed in by email sees GitHub's own authorisation page once (answer 1 (a)). Turning off is one click.
- **Efficiency.** No GitHub call at commit time, no background job, no refresh after renames. The Dashboard's reads are unchanged: the session lookup gains three columns. The sign-up box adds no call and no statement: one column in a pending row and in the INSERT that creates the person. No check for a fork.

## Invariants

- **6.** The OAuth `state` and `code` travel only in GitHub's authorise URL and the callback URL, as for sign-in today; no code, state or token goes into a log line, a page or a redirect the site makes, and the login and address go into no log line or redirect, and into no page except the person's own Dashboard and GitHub sign-up page, which show the login. The section is inside the Dashboard's `data-private` body.
- **12.** The choice is a setting, not an event (D-5), whether made on the Dashboard or at sign-up; the `joined` event is unchanged.
- **Colours, totals, easter eggs.** No style change; no shared total; no easter egg in any of the new words (invariant 8: the Terms are legal text, and the switch and the sign-up box are instructions a person acts on).
- **Secrets.** No new secret; the OAuth app and its secret are the existing ones.

## Expected cost (P21)

- Dashboard: two short paragraphs and one form [estimated: under 1 KB of HTML]; no script, no stylesheet change, no new request. The page stays within row 22's budget.
- Turning on: one redirect to GitHub and back, the three GitHub calls of a sign-in (token exchange, `GET /user`, `GET /user/emails`) and one D1 write [estimated: `identity()` in `src/accounts/github.ts`]. Splitting out `GET /user/emails` would save one call once per person and edit the sign-in path, so it is not done.
- Sign-up box: no added call or statement; one column in `pending_sign_ups` and in the existing INSERT.
- Docs and Agent setup: one paragraph each [estimated: under 1 KB of HTML], no script, no stylesheet change.
- Commit step: no added call; one more column in a read row 13 already makes.

## Risks

- **Old and managed GitHub accounts.** An account created before 18 July 2017 may have no ID-form no-reply address until its owner turns "Keep my email address private" off and on in GitHub (G2), and an enterprise-managed account may not accept it. Their commits would then not count [accepted: rare; the fix is on GitHub's side; Docs can say so if anyone reports it].
- **Rename.** New commits under an old username may not count (D-4) [accepted: turning credit off and on fixes it].
- **Private archive.** While the archive repository is private, a person outside the organisation may not see the credit on their profile [unverified: the GitHub Docs copies read do not cover it].
- **Merge method.** Credit needs the trailer on the commit that lands on `main` (G1). A merge commit or a rebase keeps the App's commit; a squash keeps it only if the message is kept [estimated: GitHub Docs; checked on staging in task 5.2].
- **GitHub account deleted later.** The trailer then links to nobody [accepted].
- **Profile counting needs one more step.** Under G1 a volunteer who only runs agents is not a collaborator and has opened nothing in the archive, so their commits count on their profile only after they fork it (answer 4 (a): every place of D-12 except the Terms and Privacy says so). The commit page names their account either way. Task 5.2 runs with Fred's account, a member of the organisation, so it proves the trailer only; task 5.2a checks a non-member account.
- **The fork link while the archive is private.** It works only for members of the organisation until the archive is public, and GitHub may refuse forks of a private repository by organisation policy [accepted: public work, and with it these words, opens after the archive is public (task 5.4)].
- **What the fork does for earlier commits, and a deleted fork.** The Docs read do not say whether commits made before the fork count once it exists, or whether deleting the fork later removes them [unverified; task 5.2a looks at both]. The Off line states the fork as needed, not as enough ("After that, GitHub needs one click from you before it shows on your profile.", corrected on the owner's word); one On line still reads as enough ("Already forked? Then there is nothing more to do."), though old, managed or renamed accounts may still not count (above) and earlier commits may not either [open: put to the owner with the chosen words, P140].
- **Slow return from GitHub.** If GitHub returns after `sa_oauth` has expired [measured: 600 s, `lifetimes` in `src/accounts/session.ts`], the existing state check sends the person to `/sign-in?github=failed` and nothing changes [accepted: they press the button again].
- **Whichever GitHub session the browser holds.** For an email account, a GitHub account that already authorised the app returns without a page (G3), so the link goes to the GitHub account signed in in that browser; the person sees its login in the On state at once [accepted: "Stop crediting" undoes the credit; the link stays until row 21's "Disconnect"].

## Rollback

Revert the code; the column stays and is ignored, and the commit step falls back to the project address. Commits already made keep their trailers.

## Assumptions

- A-1. Row 13's commit step reads each credited person from `people` in one read, as its D-4 describes. If its build reads handles elsewhere, task 4.1 adds the column to that read.

## Answers

Put to Fred on 2026-12-03 (chat S-038) as Questions 1 to 4; recorded in `14-panel/decisoes.md` P134, P135 and P136. The proposal is approved with these answers (P136).

1. **Can a person who signed in by email link use GitHub credit?** (a), "217.1 .2a" (P134): yes, with the same button. GitHub asks them once to authorise Still Alone, and their GitHub account is then connected, so they can also sign in with GitHub; "Stop crediting" leaves it connected until row 21 adds "Disconnect" (D-1, D-3).
2. **Do the Terms gain the sentence of D-9?** (a), "217.1 .2a" (P134): yes. `TERMS_VERSION` rises to `"2"`, and each existing account accepts once at its next sign-in; production has no accounts yet (D-9).
3. **Is the choice offered at sign-up too?** (b), "217.3b" (P135): also one unticked box on the GitHub sign-up page, besides the Dashboard switch (D-11). The draft suggested (a); the reason given to Fred, and accepted: past commits can never be re-credited, so a volunteer who finds the switch late loses credit for earlier work.
4. **What does the page do about GitHub's fork condition (G1)?** (a), "217a let's work on the copy though in this page and wherever else needed so people understand and do it to get credit, we can also think about emails to send reminding people" (P136): the On state says so in one line with the link "Fork the archive on GitHub", and every place of D-12 except the Terms and Privacy names the same step. The words were drafted in versions for Fred, who chose them in P139 and P140 ("Copy"); reminder emails are options for him and are not built here ("Out of scope").

## Review notes

Draft `27d954a` was reviewed read-only by Astra (Codex, high): approve-with-fixes; Gemini Neon (high, plan mode): approve-with-fixes; Grok (high, second run after a watchdog stop on the first): not ready. One fix round applied what was accepted; a point raised by more than one is listed once.

| Finding | By | Outcome |
| --- | --- | --- |
| Credit intent not bound to the person: a sign-out and another sign-in before GitHub returns could credit or link the wrong person | Astra, Neon, Grok | Accepted: the person id is in `sa_oauth` and checked first (D-2, D-3 step 1); the separate `sa_credit` cookie is dropped (Neon's cut) |
| Credit branch placed "instead of `finishSignIn`" would still run sign-in error handling and `matchGitHub` | Neon, Grok | Accepted: right after the state check (D-2 step 2) |
| Writes need full guards and exactly one changed row; project accounts refused in the callback | Astra, Neon, Grok | Accepted (D-3 table) |
| `deleteAccount` should clear `github_credit` now, not in row 27 | Astra, Neon | Accepted (D-7, task 3.4a) |
| Tell email-only people that connecting also enables GitHub sign-in and stays after "Stop crediting" | Astra, Neon | Accepted (D-1, Question 1 (a)) |
| The spec banned code and state from "any URL", which OAuth itself needs | Astra, Neon | Accepted: narrowed (spec, Invariants) |
| Missing scenarios: signed-out or other person, cancelled, failed, Terms, deletion | Astra, Neon | Accepted: three scenarios added or widened |
| One anchored pattern for the whole stored address, shared by Dashboard and commit step | Neon, Grok | Accepted (`CREDIT_ADDRESS`, D-4) |
| Trailer notation read as missing angle brackets | Grok (blocker) | Accepted as a clarity fix: D-6 now spells the brackets and an example; the spec's example already had them |
| Rename: Docs prove only past commits; one-click claim rests on a sentence about an omitted `scope`; private-profile claim unsupported; managed accounts | Astra, Neon | Accepted: G2, G3, D-4 and Risks qualified; staging check in task 5.2 |
| Public work opens only after both halves are live | Astra | Accepted (task 5.4) |
| `on=0` and invalid `on`; Notice kind; cite row 13 D-6 step 3; split `GET /user` from `GET /user/emails` | Neon | Accepted (the split was later cut on Fable's review) |
| Drop Question 2: row 04's rule already decides the version | Astra, Neon | Refused: the integrator's brief puts the version to Fred because re-acceptance touches every account; the question now states the rule and suggests following it, and option (b) of the draft (text change under the same version) is removed |
| Clear the OAuth cookies on sign-out | Grok | Refused: the person id in the cookie already stops a swap; one less edit |
| Cut the `github_id` link for email accounts, and the Terms edit | Grok | Refused: the link is Question 1 for Fred; without the Terms edit the deletion line would be wrong for people who chose credit |
| D-3 and D-9 assume the suggested answers | Grok (nit) | Accepted: the Questions section says so and each option names what it changes |

The final text (`5de5860`) was then reviewed by Fable, because the three verdicts differed (P126): approve-with-fixes. One commit applied its findings:

| Finding | Outcome |
| --- | --- |
| Blocker: G1 missed GitHub's second condition (collaborator or member, fork, or an opened issue or pull request), so most volunteers' commits would not count and Fred's own staging check could not show it | Accepted after reading "Profile contributions reference" (2026-12-03): G1 corrected, the Off sentence softened, the On state's fork line, Question 4, a Risk, task 5.2a |
| The `git-publication` requirement sentence was garbled | Accepted: rewritten with the literal form |
| The proposal still asked whether the version rises | Accepted: aligned with Question 2 |
| The login pattern refused real legacy and managed logins | Accepted: `[A-Za-z0-9_-]{1,39}` (D-4) |
| An expired OAuth cookie on a slow return; the GitHub session the browser holds; turning credit on before re-accepting the Terms | Accepted: one line each (Risks, Question 2) |
| Copy and placement differ from the mockup and are the writer's | Accepted: put to Fred in the proposal |
| Splitting `GET /user` from `GET /user/emails` edits sign-in to save one call | Accepted: cut (D-3 step 3, Expected cost) |
| The four-case scenario; untagged figures | Accepted: split in two; figures tagged |

After Fred's answers (P134 to P136), commit `df83091` was reviewed read-only by Fable: approve-with-fixes, no blocker. One commit applied every finding:

| Finding | Outcome |
| --- | --- |
| The spec said credit turns on only through the OAuth POST, which contradicts the sign-up box | Accepted: "On the Dashboard, …", and the sign-up box is named as the only other way |
| The re-render for a form from another sign-in must not carry the tick over | Accepted: D-11 and the spec show it unticked there; the scenario covers it |
| Task 3.5a missed `pendingSignup`/`Pending` and the submitted tick; no test for a pending row without an address | Accepted (tasks 3.2, 3.5a) |
| "Cannot know" a fork was overstated | Accepted: D-12 gives the real reason for not checking |
| Terms and Privacy carry no instruction, so not "every place" names the fork step | Accepted (Answers 4, Risks) |
| The proposal's "Not touched" listed email sign-up | Accepted: "no box; its pending row stores null" |
| The copy read as if the fork were enough, and never said what a fork is; Docs gave no delay | Accepted: "only once you have forked"; a short gloss of "fork"; "It can take up to a day to show" on Docs [estimated: GitHub Docs as recalled; checked in task 5.2a] |

