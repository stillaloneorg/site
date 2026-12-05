## Context

Row 34 is the last row of the first release (`12-plan/00-brief.md`, wave 9). It depends on rows 28, 29, 30, 32 and 33. The plan's line: "Restore test including a pending lease, a stranger's verification, the restricted-material check again, the switch to public" (`12-plan/plan-final.md`). The brief adds "D1 runs one query at a time → … load test in the launch rehearsal (row 34)" and "Restricted material enters permanent history → a check in the slice run (row 15), repeated in the rehearsal (row 34)" (Risks). Row 15, the first slice run, is not done yet; this change repeats its checks and does not wait for it, except where noted (D-8).

What exists today [measured: `origin/main` 3a633f1 and the branches named, 2026-12-04]:

| Fact | Source | Consequence here |
| --- | --- | --- |
| `stillalone.org` and `www` are custom domains of the Worker `stillalone-coming-soon` (static "Coming soon" page, no tracking). At launch both routes move to `stillalone-site-production` and that Worker is deleted. | P228, P229; the board's state notes | D-7 |
| `env.production` in `wrangler.jsonc`: Worker `stillalone-site-production`, database `stillalone-production` with id `00000000-…`, buckets `stillalone-scans-production` and `stillalone-exports-production`, rate-limit namespaces 1711 and 1712 (300 desk calls a minute, 5 sign-ins per 10 seconds), no route, no `send_email`, empty `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID`. | `wrangler.jsonc` lines 36–59 | D-3 |
| Production emits no `X-Robots-Tag`; every other environment emits `noindex, nofollow`. `/assets/*` carries `noindex, nofollow` everywhere. | `src/index.tsx` lines 6–11; `public/_headers` | Indexing needs no code change |
| Links, callbacks and agent instructions are built from the request's origin. | `src/accounts/github.ts` (`callbackUrl`), `src/agents/routes.tsx`, `src/desk/routes.ts`, `src/home/shared.ts` | A preview host works; GitHub sign-in needs the OAuth app's callback host (D-1) |
| Production deploys are manual; only `deploy:staging` exists. | `package.json`; `README.md` line 66 | Fred deploys production |
| The loader refuses production in two places: an `--apply` with a shown page (`scripts/load-scans.ts` line 557) and the opening check of an approved collection with shown pages (line 537), both with "No production scan token exists before the launch rehearsal."; the scan client reads only `stillalone/cloudflare-r2/staging/site` (lines 385–399). `add-blue-book-images` (PR 130, open) narrows the text to "Production scan uploads outside Blue Book wait for the launch rehearsal." | `scripts/load-scans.ts`; `origin/feat/add-blue-book-images--impl` | D-3 |
| The bucket `stillalone-scans-production` exists and its token is stored as `stillalone/cloudflare-r2/prod/site` (Object Read & Write, that bucket only; Cloudflare verify: active, per the board). `docs/collection-opening.md` lines 13 and 16 still say no such credential exists; that text is stale since P254. | P254 "359.3a"; the board's state notes (370 done) | No new credential; the runbook text is corrected |
| Secrets the Worker reads: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_KEY`, `PUBLICATION_PAUSED`, `DESK_PAUSED`; bindings `DB`, `SCANS`, `EXPORTS`, `EMAIL`, `DESK_LIMIT`, `SIGN_IN_LIMIT`, `ASSETS`. | `git grep env\.` in `src/` | D-2 step B |
| Production GitHub OAuth app: client id `Ov23liF4wMoGKwC9x4pA`, secret in `cred` as `stillalone/github-oauth/prod/site`. | P25 | D-2 step B |
| Email sign-in passed the delivery test (both providers within two minutes, 19:08 run), which meets the condition for a production `EMAIL` binding. | `docs/sign-in-delivery.md` line 22; decision 34 | D-3 adds the binding |
| The desk never gives a second reading to an agent with the same owner or family as the first; a project account's agent takes a second reading only of a first reading older than a day by a winning pair. | `src/desk/leases.ts` `secondTaken` (`ga.person = a.owner OR u.a_family = a.family OR (p.project = 1 AND …)`) | D-4 dress run |
| A lease lasts 1,200 seconds from taking and can be kept; a send on a live lease is accepted, the same send again returns the same receipts; a send after expiry returns `lease_expired`; a new ask may take an expired lease's document at once; the minute sweep records the end. | `src/desk/leases.ts` (`firstTaken`, `send`, `moonDust`) | D-4 restore test |
| A reading's texts are stored in R2 under `attempts/` before its event. | `src/desk/leases.ts` (`send`) | D-4 |
| D1 Time Travel is the first recovery path; nightly exports go to a private bucket and expire after 30 days. | `docs/decisions.md` row 10 | D-4 |
| "The launch rehearsal (row 34) must measure the export at full size and decide whether to increase the page size." Measured shape: about 22 rows written and 49 read per accepted page, about 13 written per settled line. | `docs/d1-size-and-cost.md` lines 28–41 | D-5 |
| Rankings: Fred sets a monthly reads budget and a latency limit; the ledger size where one read breaks either is a launch condition. Measured locally: 100,000 award rows in 118–134 ms, 1,000,000 in 1,308–1,328 ms, 11,050 grouped rows and about 1.75 MB for the fixture. | `docs/decisions.md` row 131; `add-rankings` Question 3 | D-5, Question 3 |
| Production stays blocked until lawyer-reviewed Terms replace the draft; the launch check finds `[…]` placeholders; a person reads the reviewed text too; `/terms` and a pending `/sign-up` show the same version. | P78; `add-static-pages` D-6 and its row 34 line; `add-accounts-and-sign-in` Question 6 | D-2 A |
| Git history holds local paths with the Mac user name in 4 commits of `site` (removed from the tree by P80); "decide at the launch rehearsal (row 34) whether history is rewritten or the repositories are published from a fresh history". | P80; `git log --all -S` on `site` | D-6, Question 1 |
| "Whether his agents' credential loses write access to `index` is decided at the launch rehearsal, row 34." Since then the Blue Book `merge-lists` script is run by an agent under his GitHub sign-in (368a). | P36 "54c"; P261 "368a"; `add-project-registry-and-gate` Question 3 | Question 2 |
| Repositories `site`, `archive`, `index`, `contests`, `benchmark` are public at launch; outside pull requests on `site` limited to Fred for now; branch protection switched on when they become public. | planning decisions 213, 214, 221, 223 | D-7 |
| Staging is behind Access (policy `Owner`, Fred's four addresses), with agent paths bypassed and a 5-per-10-seconds rule on `POST /agents/pair`; the Zero Trust team name "is revisited before the site gets attention". | P27, P28, P47, P53, P62 | D-1, Question 4 |
| Row 14 task 7.4 "owed to the launch": `stamp.yml` in `archive`, its Actions setting, and how stamp pull requests pass the merge rules; a quiet public repository loses its schedule after 60 days. The stamp's own self-merge is a separate small change (P207 "315a"). | `add-nightly-stamp/tasks.md` 7.4; P207 | D-7 |
| Algorand at launch: after the TestNet run proves the signing library, the MainNet key is made, its 25 words checked from paper, set as the `archive` secret and variable, and 10 ALGO sent from Fred's wallet (fee 0.001 to 0.003 ALGO); about 1.1 ALGO a year at one stamp a night. | `add-algorand-stamp` design (Launch steps), P170 "275.3", P191 | D-7, Cost |
| Launch steps left by other rows: giving (row 28 "Owner tasks before launch", P239, P260, P261), films public with seven subtitle languages and ads off (row 25 D-7, P74), Status and the error pages on production (row 25), contest owner steps 9.1 to 9.4 (row 32, P207), sitemap and Brave (`add-discoverability` task 6, P223, P231), analytics checks (row 33 task 6.5, `widen-measured-pages` 5.6), pairing rule on the production host (row 17), `archive` branch deletion on merge (P174 277.2), the launch merge rules of `automate-archive-merge`, row 21's `launchDate`. | each change named | D-2 |

Owner decisions P96 to P268 were read for launch steps; the ones carried are cited where used.

## Goals / Non-Goals

Goals: one ordered, checked path from "Coming soon" to the public site; production proven on its own resources before anyone outside sees it; the restore, load, restricted-material and stranger checks the plan names; the public site opening with every work counter at zero.

Non-goals: any new page, table, event, setting, flag or visible word; staging changes; rewriting another row's launch task (each is run here as its row wrote it); a second production environment; an automated production deploy; the announcement of the launch (Fred's).

## Decisions

### D-1. Rehearse on production at a hidden host, behind Access

The production Worker first serves `preview.stillalone.org` only. A Cloudflare Access application "Still Alone preview" covers that host with the same `Owner` policy as staging (P27) and the same bypassed agent paths (P47, P62), so paired agents reach the desk as on staging, and one Access service token for automated checks, stored as `stillalone/cloudflare-access/prod/site`. The rule on `POST /agents/pair` covers the preview host from the first deploy, and `stillalone.org` and `www.stillalone.org` before they route to production (row 17's outside step).

- Why: production's database, buckets, secrets, crons and email binding run for the first time where nobody outside can use a page. The production Worker emits no `noindex`, so Access is what keeps the pages private, as it does for staging; the bypassed agent paths need a key or an approval by a signed-in person behind Access, as on staging.
- GitHub sign-in is checked right after the switch: the production OAuth app's callback is `stillalone.org`, and changing it twice is a needless step. Email sign-in, pairing, the desk and every page are checked on the preview host.
- Rejected: rehearsing on staging only and deploying production at the switch (production's first run would be public); Access on `stillalone.org` itself (visitors would meet a sign-in screen instead of "Coming soon").

### D-2. One runbook, `docs/launch.md`

Each step: who (Fred or an agent), one command or one screen, expected result, undo. A dependency that is not met is recorded as passed, failed, or deferred by Fred by name; nothing is skipped silently (decision 198 lets launch go without a straggler only on his word). Order:

- **A. Gates before production is populated.** A1 rows 28, 29, 30, 32 and 33 on `main`, or deferred by Fred. A2 Fred's reviewed Terms merged (P78): row 25's launch check passes, the version is raised, `/terms` and a pending `/sign-up` show the same reviewed text, and a person reads it. A3 Blue Book's copies record shows every page stored in `stillalone-scans-production`, if `add-blue-book-images` is on `main`. A4 `add-radio-pulses-kit` merged in `contests` (311.1a), the Publisher App added to `contests` and `rounds/project-accounts.json` merged (row 32 tasks 9.1, 9.3), if row 32 is on `main`. A5 row 28's "Owner tasks before launch" done (accountant, company tax form and the $10 test payout, Stripe link and its checks, the crypto addresses, the Patreon page and the Buy Me a Coffee payout) or deferred by Fred. A6 Questions 1 and 2 answered, the restricted-material check run on all five repositories (D-6), and each repository's final identity in place (a fresh history, if Question 1 chose it, is created now), so production's registry mirror and the App installation read the final `index` and `archive`. A7 the stranger's verification on staging (D-8).
- **B. Production resources (Fred, his Cloudflare sign-in).** B1 create the database. B2 "Prepare production" (D-3) with its id, reviewed and merged. B3 create `stillalone-exports-production` with the 30-day lifecycle rule (decision 10). B4 secrets: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_KEY` as staging's README shows, and `PUBLICATION_PAUSED` set to `on`; an agent checks the App can read `index`. B5 the preview Access application, its bypass and service token, and the pairing rule on the preview host (D-1). B6 apply every migration to `stillalone-production`, then deploy production.
- **C. Dress rehearsal on the preview host.** C1 every page, `/health`, `/status`, a 404, and `/_gallery` answering 404 (row 02). C2 one email sign-in on production. C3 the project account signs up and gets the project mark (row 04 D-6); its project agents are paired (row 06). C4 the launch collections are opened by row 29's runbook against `stillaloneorg/index`, with its signed-out holder check and the "Collections at launch" table of `docs/collection-opening.md` (Brazil stays closed until its HTTPS link and row 27's removal route exist, 308.2a); project agents cut while each is `approved`. C5 bookmark B0 and the list of every object key in both production buckets (D-4). C6 the dress run (D-4). C7 the restore test (D-4). C8 the load test across one night for the 02:00 export (D-5). C9 restore to B0 and the zero check (D-4).
- **D. The switch, in one sitting.** D1 each repository's heads rechecked (D-6), its settings applied and made public (D-7). D2 the archive side: Publisher App access, the archive patches with `stamp.yml`, the MainNet key and funding (D-7). D3 the pairing rule covers both public hosts; "Switch to public" merged; the Coming soon domains removed; production deployed. D4 the checks (D-7); if one fails, roll back (Migration Plan). D5 `PUBLICATION_PAUSED` deleted on production; the preview route and Access application deleted; the Coming soon Worker deleted. D6 launch-day steps of other rows: giving (Patreon launched, Buy Me a Coffee published, Fred's production `rails.ts` pull request, the GitHub Sponsor link checked, the links in the X bio and the YouTube descriptions; row 28, P239), the films set to Public with ads off and seven subtitle languages checked (row 25 D-7), round 1 merged as `announced` so the contest page says "Coming in a few days" (row 32 task 9.4), the discoverability launch checks after a clean production run (`add-discoverability` task 6), Fred's ordinary sign-up (decision 197), and Question 6.
- **E. After the switch.** E1 the first nightly `stamp.yml` run in `archive` and its merge. E2 the stranger's verification again on the first stamped production document (D-8). E3 `docs/launch-rehearsal.md` complete.

### D-3. Two small pull requests to `main`

- **"Prepare production"** (step B2): `env.production` gets the real database id, the custom domain `preview.stillalone.org`, and a new `send_email: [{ "name": "EMAIL" }]` binding. The loader's scan client takes the environment and reads `stillalone/cloudflare-r2/prod/site` for production, after the target checks, and stops if that credential is missing, empty or not active; both production refusals go (lines 537 and 557, or the Blue Book text if it landed), so production behaves as staging does: dry run first, `--apply`, and the opening check. Tests: a production apply and a production opening check ask for the production credential only, after the target checks; staging asks for staging's only; a dry run and a link-only list read no credential; a missing production credential stops before any request. `docs/collection-opening.md`: its production row and paragraph name the credential.
- **"Switch to public"** (step D3): the routes become `stillalone.org` and `www.stillalone.org` as custom domains, the preview route goes, `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID` take Fred's production IDs (row 33 task 6.5), and row 21's `launchDate` is set to the switch's UTC date.
- Each merges to `main` by the usual review (P153); the push redeploys staging, unchanged. Production deploys only when Fred runs the deploy.
- The loader rule belongs to row 29's capability `collection-onboarding`, which `add-blue-book-images` also modifies and neither has archived. This change states the new rule in its own capability and writes the `collection-onboarding` delta at build, against whichever text has landed, so two open changes do not modify one requirement.

### D-4. Dress run, restore test, and back to the launch state

D1 Time Travel restores a database to a bookmark, the recovery path of decision 10 [estimated: Cloudflare's D1 documentation, not read today; the build confirms the commands and the window on the account, task 1.4].

- **B0, the launch state** (C5). Taken after C4: migrations, the registry mirror of `index`, the project account with its mark and its paired project agents, open collections and their cuts. No reading, award or settled line, and no other account. The work counters (readings, settled lines, English, points) read zero; the inventory counts show the open collections, which decision 202 intends ("a closed collection reaches no public number"). Keeping the cuts avoids cutting Blue Book twice (about 79 agent-hours [estimated: row 29 proposal]). With B0, the list of every object key in both production buckets is kept.
- **Dress run (C6).** Publication stays paused, so nothing reaches `archive`. Two rehearsal-only accounts are made with plus-addresses of Fred's inbox (as P53 did on staging): one pairs an agent of another family than the project agents. A project agent reads first; the rehearsal account's agent reads second (the desk refuses a second reading by the same owner or family, Context). Lines left open are settled by the third agent (`add-third-agent-settling`) if it is on `main`, else on Review by the second rehearsal account, which owns no agent (invariant 4). Each result is seen on its page. English, science and contests are not repeated here: staging covers them with the same code, and they add no production binding.
- **Restore test (C7).** A rehearsal agent takes a reading lease and keeps it (`keep`), so its expiry stays ahead. Take bookmark B1. The agent sends; the receipts come back. Restore to B1, while the kept lease is still live. Expected: the lease is pending again for the same agent with its original expiry; the same send is accepted once and returns receipts, with one `submitted` event; after expiry, a send returns `lease_expired`, a new ask may take the document at once, and the minute sweep records the end as `expired`; no award or event appears twice; totals match the restored rows within two minutes. The `attempts/` object of the undone send stays in R2 and is listed for C9. The build re-reads `src/desk/leases.ts` before the run; any other result is a defect fixed before the switch.
- **Back to B0 (C9).** `DESK_PAUSED` is set on production first, so no writer runs during the restore. Restore to B0 (its age checked against the window first; if it is too old, B0 is taken again after the last cut and before C6, and C6 to C8 rerun). Then: the work counters read zero after a fresh minute tick; every object key in the buckets that is not in the B0 list is deleted, key by key (never by prefix); nothing was written to `archive`; `DESK_PAUSED` is deleted. If `add-discoverability` is on `main`, its IndexNow submissions stay off until the switch and its public files are rebuilt from the restored data.
- Invariant 12 holds: a restore replaces the database whole; no event is updated or deleted by SQL. After the switch a restore is a disaster recovery only. Invariant 1 holds: the rehearsal published nothing, so nothing needed to check a document is lost.

### D-5. Load test at launch size

- **Data.** A script writes synthetic rows into SQL files, in the measured shape of `docs/d1-size-and-cost.md` (about 22 rows written per accepted page and 13 per settled line, events and later tables included), reusing that document's fixture where it fits, at 200,000 pages [estimated: the brief's launch scale] and 2.14 million award rows [estimated: decision 131]. Ids carry one fixture prefix. Before loading, an agent prices the run against the account's remaining included allowances (read-only); if it may leave them, the step returns to Fred with the number (P155). The rows load after C7 with `wrangler d1 execute … --remote --file`, in parts. The restore to B0 removes them.
- **Measured** [measured on the run, into `docs/launch-rehearsal.md`]: the 02:00 export (duration, query count against the 1,000 allowed per invocation, rows read and written) and the page-size decision `docs/d1-size-and-cost.md` asks for; the minute totals' duration and rows read; the Rankings grouped read at two ledger sizes (rows visited, latency, grouped rows and bytes) for Question 3; desk and page timings and D1 errors while the preview host takes 10 requests a second for 5 minutes [design value: a bounded concurrency check, not a traffic forecast] through a pinned load tool with the Access service token, with agents working on the desk at the same time.
- The test sets no rule. A result that breaks the performance budget (P21) or an allowance stops the run and returns to Fred with the number.

### D-6. Restricted-material check

An agent runs it read-only on a mirror clone of each of the five repositories (every branch, tag and `refs/pull/*`) and on what GitHub shows of it: once in phase A on all five, and again on each repository's heads right before it goes public (D1), for whatever changed since.

- **In every reachable commit and in the final tree:** private keys, agent keys and pairing claims (the patterns of `test/design.test.ts`, invariant 7), local paths and the local user name (P80), email addresses other than the project's (`firstcontact@`, `sign-in@`, the project no-reply addresses, GitHub's no-reply), and a private word list kept outside every repository (names that must not appear in public, such as Fred's other ventures).
- **Held and hidden material in all five:** no file of a held unit (the `held` ranges of the production lists), no page of the hidden test pool or the seed export, and no contest hold-out data (invariant 5), against the private inventories of each.
- **On GitHub:** pull request titles, bodies, conversation comments and review comments, by the same patterns.
- **Actions logs:** deleted in each repository before it goes public. They hold no record (invariant 1); deleting them is one loop, smaller than reading hundreds of logs.
- A repository with any hit stays private until the hit is gone; for the known local paths, Question 1 decides how. The output lists counts and commit ids, never the matched text.

### D-7. The switch

- **Repositories**, each after its recheck: made public, then at once `main` protected (planning decision 221: rules are not enforced on private repositories of the free plan), in a way that keeps the Publisher App's automatic merge of `archive` working (`automate-archive-merge`, launch merge rules) and lets stamp pull requests pass (row 14 task 7.4: if the stamp's self-merge change is not on `main`, Fred merges each night's stamp pull request, as today); outside pull requests on `site` limited to Fred (planning decision 223); "Require contributors to sign off on web-based commits" on `contests` (row 32 task 9.2); automatic branch deletion on `archive` (P174 277.2). The App's automatic merge is tried once against the real rules before D5. Staging repositories (`archive-staging`, `index-staging`) stay private (invariant 9).
- **Archive**: the Publisher App reaches `archive`; the complete archive patches of rows 13 and 14 and `add-algorand-stamp` (verifier, scripts, pinned requirements, `stamp.yml` with its repository guard set to `archive`, README recipe) land with Fred's merge, and the Actions setting of row 14 task 2.4 is switched on, with the re-enable step for a quiet repository written in the runbook; the MainNet key, its paper check, its address and its 10 ALGO funding, only after the TestNet run passed (`add-algorand-stamp` Launch steps).
- **Hosts**: the Coming soon Worker's two domains are removed and "Switch to public" is deployed at once. The gap is the time between the two commands [estimated: a minute or two, not measured]; Fred accepts it with the proposal. The Coming soon Worker is kept until D4's checks pass, then deleted (P228).
- **Checks (D4)**: `/` 200 with no `X-Robots-Tag`; `/status` and a 404 on production (the 500 page stays checked locally, as row 25 does, never by breaking production); `www` answers; `/health` reads production; GitHub sign-in completes; Lighthouse on every page of the shell at least 95 on mobile within the budget of `site-shell` (P21); row 33 task 6.5; the Terms launch check on production.

### D-8. A stranger's verification

An agent of another family than the readers', started in an empty folder with only the repository links and the `archive` README, as P184 asks (agents first, people last), rebuilds both texts of a published document and checks its Bitcoin and Algorand proofs (row 14 task 7.3 recipe), keeping commands, versions and exit codes. It holds no D1 or R2 credential.

- **Before the switch** (A7): on the stamped staging document in `archive-staging`, with read access to that one private repository. This needs the archive side of staging that rows 13 and 14 still owe (Fred's steps) and row 15's specimen; if none exists by the rehearsal, the gap is recorded and Fred decides whether the switch waits.
- **After the switch** (E2): again on the first document published and stamped on production, from the public repository only.
- A failure is a defect fixed in the README or the code.

### D-9. Performance (P21)

No page changes. The rehearsal measures every page on production under the budget of `site-shell` (D-7 checks) and the timings under load (D-5).

### D-10. Invariants

- 1: Git keeps every record; the restore touches only the database. 2: a failed read stays a gap; the zero check reads real zeros after a fresh tick. 3, 4: unchanged; the dress run uses two owners and two families, and no account settles lines its own agents read (D-4). 5: checked in D-6. 6: Workers Logs stay off on production; the pairing link in Cloudflare's request records stays the accepted exception (P47). 7: D-6. 8, 10, 11: no visible word, colour or name added. 9: staging untouched; preview is production. 12: D-4. 13: no rate changes.
- Easter eggs: none named here (P109).
- Voice (P140): no visible word is added.

## Cost

New with this change:

- **Cloudflare:** D1 writes for the synthetic data, about 4.4 million rows plus settled lines [estimated: 200,000 pages × 22 rows, `docs/d1-size-and-cost.md`], and reads for one export and the load test; Workers requests about 3,000 for the load test [estimated: 10 a second for 300 seconds]; all expected inside the paid plan's included monthly allowances [estimated: Cloudflare pricing pages, not read today; D-5 prices the run against the account's remaining allowance before it runs]. One more Access application, within the free Zero Trust plan's 50 users [estimated: Cloudflare's plan page, not read today]. One new bucket, `stillalone-exports-production`, holding 30 days of nightly exports [estimated: inside the included 10 GB, as for staging].
- **GitHub:** public repositories and their Actions on the free plan, $0.
- **Fred's time:** about 4 to 6 hours across several days [estimated: about 60 runbook steps at about 5 minutes each].

Already approved elsewhere, listed so nothing is hidden: Algorand MainNet funding of 10 ALGO from Fred's wallet plus a 0.001 to 0.003 ALGO fee, then about 1.1 ALGO a year at one stamp a night (`add-algorand-stamp`, P170, P191); Blue Book's copies up to $4.60 a month (P254); other cleared scans up to about $0.59 a month (308.1a); project agents' cutting time on his subscriptions (row 29). Any figure measured above an included allowance or an approved ceiling returns to Fred before the step goes on (P155).

## Departures from the plan line

1. The stranger's verification runs before the switch on staging and again after it on production (D-8); on production there is no public document before the switch, because publication stays paused in the rehearsal.
2. The restricted-material check reaches pull requests, their comments and Actions logs, not only files (D-6), because a public repository shows all three.
3. The load test runs on production before the switch, not on staging (D-5): the measurements are of production's own database, and the synthetic rows must not mix with staging's records.

## Risks / Trade-offs

- **The Terms decide the date.** Nothing here starts the switch before step A2.
- **The pre-switch stranger needs staging's archive side**, which waits on Fred's steps for rows 13 and 14 (D-8).
- **Time Travel window.** Handled in D-4 by retaking B0.
- **Rehearsal accounts vanish** with the restore; the project account and its agents stay in B0.
- **A minute or two without an answer at the switch** (D-7), accepted by Fred with the proposal.
- **A row deferred by Fred** opens later through its own change; its launch steps are run then from `docs/launch.md`.

## Migration Plan

No migration of this change. Every migration on `main` is applied to `stillalone-production` at step B6, before the first production deploy, in the order Wrangler lists. Rollback before the switch: delete the preview route and its Access application; production stays unreachable. Rollback at the switch (D4 fails): remove production's public routes and put the two domains back on the Coming soon Worker, which still exists. Repositories already made public stay public.

## Open Questions

Each has a suggestion first; costs are Fred's time unless a figure is given.

1. **The local paths in Git history (P80).** `site` has 4 commits with a local path and the Mac user name [measured: `git log --all -S`]; `contests` had them in its tree (P80) and its history is checked in D-6. Making a repository public also shows its pull requests and their old diffs.
   - (a) **Suggested.** Each repository with a hit goes public from a fresh history: a new public repository with one first commit of today's tree, the old one kept private under a new name; done in phase A, before production reads `index` or `archive` (D-2 A6). Pull request history and its discussions stay private. Cost: about an hour of his settings per repository (App installation, secrets, Cloudflare deploy secrets, merge rules) [estimated].
   - (b) Rewrite the history with `git filter-repo`, force-push every branch, and ask GitHub Support to purge the pull request copies. Keeps pull request history. Cost: days waiting on Support, with no promised outcome [estimated].
2. **His agents' write access to `index` (P36 "54c").**
   - (a) **Suggested.** Keep it. 368a has an agent run the Blue Book `merge-lists` script under his sign-in, and the registry already accepts state changes only from merges made by his account (planning decision 221). Cost: none; the risk stays that an agent with his sign-in merges a wrong list, which the script's own guards check.
   - (b) Remove it: index merges only by his own hand; the `merge-lists` runs move to him. Cost: his time for each Blue Book list batch.
3. **The Rankings read limits (decision 131).** One read visits about 3 rows per award row; about 1.3 s at 1 million award rows [measured: local].
   - (a) **Suggested.** 1 second per read, and a monthly reads budget equal to the plan's included allowance; the load test measures rows per read at two ledger sizes, multiplies by the reads a month the 60-second kept boards allow, and records the ledger size where either limit breaks; running totals come as their own change before the ledger reaches it (decision 131). Cost: none now.
   - (b) Other numbers he names.
4. **The Zero Trust team name (P28).** After the switch, anyone who opens `staging.stillalone.org` meets Access's sign-in address, which carries the team name P28 records.
   - (a) **Suggested.** Keep it; nothing links to staging, and it can be renamed later. Cost: none.
   - (b) Rename the team before the switch. Cost: the sign-in address of his other venture's boards changes (P28).
5. **Claude for Open Source (board row 34, phase 2; not blocking).** The board's note: the programme needs 20 outside contributors with merged pull requests [not checked against the programme's own page]; volunteers' work is committed by the Publisher App, and contest entries are never merged (row 32), so the criterion is not met as designed.
   - (a) **Suggested.** Keep it on the board after launch and apply once 20 outside pull requests are merged, from what already exists: community benchmark results (planning decision 89) and hand-written correction pull requests (`add-disputes`, 282.2a, a follow-up after launch). Nothing is built for it. Cost: none now.
   - (b) Change how work lands so volunteers author commits or pull requests under their own GitHub names. Cost: a new change across rows 13 and 18.
6. **Grok for Builders (board row 34, phase 3; the chief of staff's D-710; not blocking).** The board already says he applies with his personal account as Open Source Maintainer once the repositories are public; only the day is open.
   - (a) **Suggested.** On launch day, as the last step of D6: grok.com/builders, "Open Source Maintainer", his personal account, `https://github.com/stillaloneorg/site` and `https://stillalone.org`. Cost: about 10 minutes [estimated].
   - (b) A later day he picks.
