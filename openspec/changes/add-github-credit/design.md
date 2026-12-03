## Context

Facts read on `main` at `a763e22` (rows 01 to 10, 22, 24, 25 and 26) and on row 13's approved design (`feat/add-git-publication--proposal`, `c6a951b`, merged into this branch).

| Fact | Where |
| --- | --- |
| `people` has `github_id INTEGER` (partial unique index), `handle`, `project` (0 or 1) and `deleted_at`. No GitHub login is stored. | `migrations/0001_desk.sql`, `migrations/0003_accounts_and_sign_in.sql` |
| The OAuth app asks only for `user:email`. Its callback reads `GET /user` (for `id`) and `GET /user/emails`, then discards the access token. | `src/accounts/github.ts`; decision 14 |
| `GET /auth/github` writes the `sa_oauth` cookie as `<state>.<next>` and redirects to GitHub; the callback checks the state, then signs the person in or starts sign-up. | `src/accounts/routes.tsx` |
| POST routes use `postGuards` (same-origin check, `no-store`). `requirePerson` guards signed-in pages. The session lookup reads `p.id`, `p.handle` and the month's points in one query. | `src/accounts/routes.tsx`, `src/accounts/session.ts` |
| `/dashboard` is the only signed-in page with sections; its body is marked `data-private`. Its budget: no script beyond the shell's, one versioned stylesheet, one batch of reads besides the session lookup. | `src/dashboard/page.tsx`; row 22 spec "Dashboard budget" |
| Terms version `"1"`; its last line says a deleted account's handle stays in past commits "with a project no-reply address". Row 04's rule: a change of Terms text raises the version in the same commit. | `src/accounts/terms.tsx`; `add-accounts-and-sign-in/design.md` |
| Row 13 D-4: one `Co-authored-by: <handle> <<handle>@users.noreply.stillalone.org>` trailer per credited person who is not a project account and not deleted; no GitHub call. A retry whose branch exists reuses that branch's commit (D-5 step 4). | `add-git-publication/design.md` |
| The approved account mockup has a GitHub row: "Connect GitHub. Optional. So your name appears as co-author on the commits of documents you worked on." | `13-design/round2/account.html` (row 21) |

GitHub facts [measured: GitHub Docs, read 2026-12-03]:

- G1. A commit counts on a profile when its address is one of the account's addresses or its GitHub no-reply address, it is on the default branch, and the repository is not a fork ("Troubleshooting missing contributions"). Co-authored commits count ("Contributions on your profile"; "Creating a commit with multiple authors": "use an email address associated with their account").
- G2. For an account created after 18 July 2017 the no-reply address is `ID+USERNAME@users.noreply.github.com`. Commits with the ID form stay attributed after a username change; the older form without the ID does not ("Email addresses reference"; "Username reference").
- G3. For a person who already authorised the OAuth app's scopes, GitHub completes the authorisation step without showing its page ("Authorizing OAuth apps", the `scope` parameter).
- G4. Unauthenticated REST calls are limited to 60 an hour per IP address ("Rate limits for the REST API").

## Goals / Non-Goals

Goals: a person can choose, and later stop, having their GitHub account credited on the archive's future commits; one click for a person who signed in with GitHub; the choice and its permanence said in one sentence; row 13's commit step uses it with no GitHub call.

Non-goals: a profile or account page and its "Disconnect GitHub" control (row 21); badges; any change to past commits; a history of the choice; crediting deleted or project accounts; anything in sign-in or sign-up beyond the callback branch below.

## Decisions

### D-1. Where the switch lives

A section "GitHub credit" on `/dashboard`, in the third column after "My points". It is not shown on a project account. Two states:

- **Off.** "Optional. Commits of documents you worked on can name your GitHub account, so they count on your GitHub profile. This shows publicly, and permanently, which GitHub account is @<handle>." A form `POST /account/github-credit` with `on=1` and the button "Credit my GitHub account".
- **On.** "On: new commits credit GitHub account <login>. Commits already made keep what they say." A form `POST /account/github-credit` with `on=0` and the button "Stop crediting".

After a failed attempt the section shows one fixed line from the query `?github_credit=<code>` (D-3). Existing classes (`btn btn-quiet`, `Notice`) only: no new stylesheet, no script, no colour. When row 21 builds the account page, its GitHub row takes over this control; that is row 21's work.

### D-2. Turning it on: one pass through GitHub's existing authorisation

The stored identity is not enough: `people` keeps `github_id` but not the login, and the address needs both (G2). Ways to get the login, compared:

| Way | Verdict |
| --- | --- |
| Send the person once through the existing OAuth app when they turn credit on | **Chosen.** One code path for everyone (Question 1). For a person who signed in with GitHub, GitHub returns at once (G3): one click, no typing. It also proves, at the moment of consent, that the person controls that GitHub account. |
| `GET /user/<id>` without a token | Refused: 60 calls an hour per IP, shared by every Worker on that IP (G4); a failure would be common and unexplainable. |
| `GET /user/<id>` with the Publisher App's token | Refused: ties sign-in data to the publishing secret, which decision 14 keeps apart. |
| Store the login at every GitHub sign-in | Refused: a write on every sign-in, and the OAuth pass is still needed for email accounts and for accounts linked before this lands. |

Flow:

1. `POST /account/github-credit` with `on=1` (`postGuards`, `requirePerson`; refused with 403 on a project account). It writes `sa_oauth` as `<state>./dashboard`, as `GET /auth/github` does, and a second cookie `sa_credit` = `<state>` with the same attributes and the same 10-minute life as `sa_oauth`, then answers 303 to GitHub's authorise URL.
2. `GET /auth/github/callback` checks the state as today. When `sa_credit` equals that state, it clears both cookies and takes the credit branch (D-3) instead of `finishSignIn`. With no `sa_credit`, or one that does not match, the callback behaves exactly as today.

The intent comes from a same-origin POST, never from a link: because GitHub can return without a page (G3), a link alone would let any site turn credit on without the person seeing anything.

### D-3. The credit branch of the callback

It needs a signed-in person; without one it redirects to `/sign-in` and changes nothing. It reads `id` and `login` from `GET /user` (the identity read gains `login`; `GET /user/emails` is not called in this branch). Then:

| Case | Result | Line shown on the Dashboard |
| --- | --- | --- |
| The person's `github_id` equals `id` | `github_credit` set | none (the section shows On) |
| The person's `github_id` is null and no live account has `id` | `github_id` and `github_credit` set in one `UPDATE … WHERE id = ? AND github_id IS NULL AND deleted_at IS NULL` | none |
| The person's `github_id` is another id | nothing changes | `linked_other`: "GitHub signed in as another account than the one linked to @<handle>. Nothing changed." |
| Another live account has `id` (found first, or the unique index refuses the update) | nothing changes | `taken`: "That GitHub account belongs to another Still Alone account. Nothing changed." |
| GitHub answered `access_denied` | nothing changes | `cancelled`: "GitHub credit was not turned on." |
| Any other failure, or a login that fails D-4's check | nothing changes | `failed`: "GitHub credit could not be turned on. Try again." |

Every outcome answers 303 to `/dashboard` (with `?github_credit=<code>` when a line is shown). A failure logs one fixed line, never the code, the state, the token, the login or the address (invariant 6). The access token is discarded as today.

Linking `github_id` in the second case means that account can also sign in with GitHub from then on; that is the intended "Connect GitHub" (Question 1).

### D-4. The address

`creditAddress(id, login)` in `src/accounts/github.ts` returns `<id>+<login>@users.noreply.github.com` when `id` is a positive safe integer and `login` matches GitHub's username rule `^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$` [estimated: GitHub's sign-up rule, 1 to 39 characters, letters, digits and single inner hyphens]; otherwise `null`. The whole address is stored. A later username change needs nothing: the ID form stays attributed (G2), so no refresh and no GitHub call at commit time. The login shown on the Dashboard is read back from the stored address and may be the old one after a rename; that is accepted.

### D-5. A setting, not an event

`people.github_credit TEXT` (null = off) is a setting: it states how future commits name the person, and last write wins. Invariant 12 governs events, the append-only record of work; this choice records no work and has no reader of its history. The permanent public record of each credit is the commit itself. Turning off sets it to null and touches nothing already committed.

### D-6. What row 13's commit step reads

When row 13 builds a commit, it reads for each credited person `handle`, `project`, `deleted_at` and `github_credit` from `people`, in the same read that already gives the handle. The trailer is:

- deleted account or project account: none (unchanged);
- `github_credit` not null and matching D-4's address pattern: `Co-authored-by: <handle> <github_credit>`;
- otherwise: `Co-authored-by: <handle> <<handle>@users.noreply.stillalone.org>` (unchanged).

The choice is read when the commit is made. A commit already made keeps its trailers, including when a retry finds its branch and reuses it (row 13 D-5 step 4). The name stays the handle. The pattern check before writing means a stored value can never add a line to the message.

### D-7. Deleted accounts and project accounts

A deleted account gets no trailer (row 13). Row 27, which builds deletion, also sets `github_credit` to null; until then the trailer rule above is the guarantee. A project account never sees the section, its POST is refused, and the commit step ignores the column.

### D-8. Spec deltas

Row 04's `accounts` spec and row 13's `git-publication` spec are not archived (`openspec/specs/` is empty, P61), and neither has a requirement that names a GitHub setting or the commit trailer: row 13 fixes the trailer only in its design (D-4). A MODIFIED delta would have to copy a requirement unrelated to the trailer. So both deltas are ADDED requirements on those capabilities, and this design replaces row 13 D-4's sentence "no GitHub call is made" only in this sense: still no call at commit time, and a chosen GitHub address in place of the project address.

### D-9. Terms

One sentence added to `src/accounts/terms.tsx`, after the handle line: "If you choose GitHub credit on your Dashboard, commits made after that name your GitHub account's no-reply address with your handle, which shows publicly and permanently which GitHub account is yours; turning it off changes only later commits." The deletion line gains "or, if you chose GitHub credit, your GitHub no-reply address". Whether `TERMS_VERSION` rises is Question 2.

### D-10. Migration

`migrations/<next>_github_credit.sql`, numbered with the next free number at build time: `ALTER TABLE people ADD COLUMN github_credit TEXT;`. No index (it is read by person id). `people` is already in the nightly export, so the column goes with it to the private bucket; it holds an address that is public on commits once used.

## Ease of use first, efficiency second (P123)

- **Ease.** One button and one sentence on a page the person already uses. Nothing to install, type or understand: no GitHub settings, no address to copy. A person who signed in with GitHub clicks once and is back on the Dashboard; one who signed in by email sees GitHub's own authorisation page once (Question 1). Turning off is one click.
- **Efficiency.** No GitHub call at commit time, no background job, no refresh after renames. The Dashboard's reads are unchanged: the session lookup gains two columns.

## Invariants

- **6.** No OAuth code, state, token, login or address in a log line or URL; the section is inside the Dashboard's `data-private` body. The pairing-link exception (P47) does not apply.
- **12.** The choice is a setting, not an event (D-5).
- **Colours, totals, easter eggs.** No style change; no shared total; no easter egg.
- **Secrets.** No new secret; the OAuth app and its secret are the existing ones.

## Expected cost (P21)

- Dashboard: two short paragraphs and one form [estimated: under 1 KB of HTML]; no script, no stylesheet change, no new request. The page stays within row 22's budget.
- Turning on: one redirect to GitHub and back, two GitHub calls (token exchange, `GET /user`) and one D1 write [estimated: the same calls as a GitHub sign-in minus `GET /user/emails`].
- Commit step: no added call; one more column in a read row 13 already makes.

## Risks

- **Old GitHub accounts.** An account created before 18 July 2017 may have no ID-form no-reply address until its owner turns "Keep my email address private" off and on in GitHub (G2). Its commits would then not count [accepted: rare; the fix is on GitHub's side and is one toggle; Docs can say so if anyone reports it].
- **Private archive.** Until the archive repository is public, no profile shows the credit [estimated: GitHub Docs; not tested].
- **Merge method.** Credit needs the trailer on the commit that lands on `main` (G1). A merge commit or a rebase keeps the App's commit; a squash keeps it only if the message is kept [estimated: GitHub Docs; checked on staging in task 5.2].
- **GitHub account deleted later.** The trailer then links to nobody [accepted].

## Rollback

Revert the code; the column stays and is ignored, and the commit step falls back to the project address. Commits already made keep their trailers.

## Assumptions

- A-1. Row 13's commit step reads each credited person from `people` in one read, as its D-4 describes. If its build reads handles elsewhere, task 4.1 adds the column to that read.

## Questions put to Fred

1. **Can a person who signed in by email link use GitHub credit?** (a) Yes, with the same button: GitHub asks them to authorise Still Alone once, and their GitHub account is then connected to their Still Alone account, so they can also sign in with GitHub. (b) Yes, but credit only: GitHub is not connected for sign-in; this needs its own check that two accounts do not credit the same GitHub account. (c) Not at launch: the section is shown only to people who signed in with GitHub. Suggested: (a). It is the same code as for GitHub sign-ins, newcomers who signed up by email get the same credit, and it matches the "Connect GitHub" row of the approved account mockup.
2. **Does the Terms version rise with the new sentence?** (a) Yes, to `2`, as row 04's rule says for any Terms text change: each existing account sees "The Terms have changed" once at its next sign-in. Production has no accounts yet, so only staging accounts see it. (b) No: add the sentence and keep version `1`. (c) No Terms change; the switch's own sentence is the only notice, and the deletion line stays as it is. Suggested: (a). It follows the rule already in force and costs nothing before launch; (c) would leave the deletion line wrong for people who chose credit.
3. **Is the choice offered at sign-up too?** (a) No, only on the Dashboard, off until the person turns it on. (b) Also an unticked box on the sign-up page of people who sign up with GitHub. Suggested: (a). Sign-up stays as short as it is now (P123), and the choice sits next to its explanation.
