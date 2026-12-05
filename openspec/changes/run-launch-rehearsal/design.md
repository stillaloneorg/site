## Context

Row 34 is the last row of the first release (`12-plan/00-brief.md`, wave 9). It depends on rows 28, 29, 30, 32 and 33. The plan's line: "Restore test including a pending lease, a stranger's verification, the restricted-material check again, the switch to public" (`12-plan/plan-final.md`). The brief adds "D1 runs one query at a time → … load test in the launch rehearsal (row 34)" and "Restricted material enters permanent history → a check in the slice run (row 15), repeated in the rehearsal (row 34)" (Risks). Row 15, the first slice run, is not done yet; this change does not wait for it but repeats its checks.

What exists today [measured: `origin/main` 3a633f1 and the open branches named, 2026-12-04]:

| Fact | Source | Consequence here |
| --- | --- | --- |
| `stillalone.org` and `www` are custom domains of the Worker `stillalone-coming-soon` (static "Coming soon" page, no tracking). At launch both routes move to `stillalone-site-production` and that Worker is deleted. | P228, P229; `ESTADO_ATUAL.md` "launch runbook" lines | D-7 step order |
| `env.production` in `wrangler.jsonc`: Worker `stillalone-site-production`, database `stillalone-production` with id `00000000-…`, buckets `stillalone-scans-production` and `stillalone-exports-production`, rate limits 1711 and 1712, no route, no `send_email`, empty `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID`. | `wrangler.jsonc` | D-3 |
| Production emits no `X-Robots-Tag`; every other environment emits `noindex, nofollow`. `/assets/*` carries `noindex, nofollow` everywhere. | `src/index.tsx` lines 6–11; `public/_headers` | Indexing needs no code change |
| Links, callbacks and agent instructions are built from the request's origin. | `src/accounts/github.ts` (`callbackUrl`), `src/agents/routes.tsx`, `src/desk/routes.ts`, `src/home/shared.ts` | A preview host works; GitHub sign-in needs the OAuth app's callback host (D-1) |
| Production deploys are manual; only `deploy:staging` exists. | `package.json`; `README.md` line 66 | Fred deploys production |
| The loader refuses production scan uploads with "No production scan token exists before the launch rehearsal."; `add-blue-book-images` (PR 130, open) narrows it to "Production scan uploads outside Blue Book wait for the launch rehearsal." The scan client reads only `stillalone/cloudflare-r2/staging/site`. | `scripts/load-scans.ts` lines 13, 385–399; `origin/feat/add-blue-book-images--impl` | D-3 |
| The bucket `stillalone-scans-production` exists and its token is stored as `stillalone/cloudflare-r2/prod/site` (Object Read & Write, that bucket only; Cloudflare verify: active). | P254 "359.3a"; `ESTADO_ATUAL.md` 19:35 (370 done) | No new credential for scans |
| Secrets the Worker reads: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_KEY`, `PUBLICATION_PAUSED`, `DESK_PAUSED`; bindings `DB`, `SCANS`, `EXPORTS`, `EMAIL`, `DESK_LIMIT`, `SIGN_IN_LIMIT`, `ASSETS`. | `git grep env\.` in `src/` | D-2 step B3 |
| Production GitHub OAuth app: client id `Ov23liF4wMoGKwC9x4pA`, secret in `cred` as `stillalone/github-oauth/prod/site`. | P25 | D-2 step B3 |
| Email sign-in passed the delivery test (both providers within two minutes, 19:08 run), which meets the condition for the production `EMAIL` binding. | `docs/sign-in-delivery.md` line 22; decision 34 | D-3 |
| D1 Time Travel is the first recovery path; nightly exports go to a private bucket and expire after 30 days. | `docs/decisions.md` row 10 | D-4 |
| "The launch rehearsal (row 34) must measure the export at full size and decide whether to increase the page size." | `docs/d1-size-and-cost.md` line 41 | D-5 |
| Rankings: Fred sets a monthly reads budget and a latency limit; the ledger size where one read breaks either is a launch condition. Measured locally: 100,000 award rows in 118–134 ms, 1,000,000 in 1,308–1,328 ms; about 2.8 s at the projected 2.14 million [estimated: linear]. | `docs/decisions.md` row 131; `add-rankings` Question 3 | D-5, Question 3 |
| Production stays blocked until lawyer-reviewed Terms replace the draft; the launch check finds `[…]` placeholders; a person reads the reviewed text too. | P78; `add-static-pages` D-6 and its row 34 line; `add-accounts-and-sign-in` Question 6 | D-2 step A2 |
| Git history holds local paths with the Mac user name in 4 commits (removed from the tree by P80); "decide at the launch rehearsal (row 34) whether history is rewritten or the repositories are published from a fresh history". | P80; `git log --all -S` on `site` | D-6, Question 1 |
| "Whether his agents' credential loses write access to `index` is decided at the launch rehearsal, row 34." Since then the Blue Book `merge-lists` script is run by an agent under his GitHub sign-in (368a). | P36 "54c"; P261 "368a"; `add-project-registry-and-gate` Question 3 | Question 2 |
| Repositories `site`, `archive`, `index`, `contests`, `benchmark` are public at launch; outside pull requests on `site` limited to Fred for now; merge rules switched on when public. | decisions 213, 214, 221, 223 | D-7 |
| Staging is behind Access (application "Still Alone staging", policy `Owner`, Fred's four addresses), with agent paths bypassed and a 5-per-10-seconds rule on `POST /agents/pair`; the Zero Trust team name `oportunidados` "is revisited before the site gets attention". | P27, P28, P47, P53, P62 | D-1, Question 5 |
| Row 14 task 7.4 "owed to the launch": `stamp.yml` in `archive`, its Actions setting, and how stamp pull requests pass the merge rules (closed and reopened, or an administrator's bypass); a quiet public repository loses its schedule after 60 days. | `add-nightly-stamp/tasks.md` 7.4 | D-7 |
| Algorand: one stamp a night at launch; MainNet key as the `archive` secret `ALGORAND_STAMP_MNEMONIC`, its address as a variable, funded from Fred's wallet at launch. | P191; `add-algorand-stamp` design and proposal | D-7 |
| Launch-day steps left by other rows: giving pages and rails (row 28, P239, P260, P261), films public with subtitles and ads off (row 25 D-7, P74), round 1 announced "Coming in a few days" (row 32 task 9.4, P207), sitemap and Brave (`add-discoverability` task 6, P221, P231), analytics checks (row 33 task 6.5, `widen-measured-pages` 5.6), pairing rule on the production host (row 17), `archive` branch deletion on merge (P174 277.2), the launch merge rules of `automate-archive-merge`, the founding volunteer's launch date (row 21). | each change named | D-2 |

Decisions P96 to P268 were read for launch steps; the ones carried are cited where used.

## Goals / Non-Goals

Goals: one ordered, checked path from "Coming soon" to the public site; production proven on its own resources before anyone outside sees it; the restore, load and restricted-material checks the plan names; the public site opening with every counter at zero.

Non-goals: any new page, table, event, setting, flag or word; staging changes; rewriting another row's launch task (each is run here as its row wrote it); a second production environment; an automated deploy for production; the announcement of the launch (Fred's).

## Decisions

### D-1. Rehearse on production at a hidden host, behind Access

The production Worker first serves `preview.stillalone.org` only. A Cloudflare Access application "Still Alone preview" covers that host with the same `Owner` policy as staging (P27) and the same bypassed agent paths (P47, P62), and one Access service token for automated checks, stored as `stillalone/cloudflare-access/prod/site`. The existing rate-limit rule on `POST /agents/pair` gains the preview host, and later `stillalone.org` (row 17's outside step).

- Why: production's database, buckets, secrets, crons and email binding run for the first time where nobody outside can see a failure. The production Worker emits no `noindex`, so Access is what keeps the host private, as it does for staging.
- GitHub sign-in is checked after the switch: the production OAuth app's callback is `stillalone.org`, and changing it twice is a needless step. Email sign-in, pairing, the desk and every page are checked on the preview host.
- Rejected: rehearsing on staging only and deploying production at the switch (production's first run would be public); putting Access on `stillalone.org` itself (visitors would meet a sign-in screen instead of "Coming soon").

### D-2. One runbook, `docs/launch.md`

Each step: who (Fred or an agent), one command or one screen, expected result, undo. Steps that a row not on `main` owns are marked skipped with the row's name (decision 198). Order:

- **A. Gates before the rehearsal.** A1 rows 28, 29, 30, 32 and 33 on `main`, or skipped by name. A2 Fred's reviewed Terms merged (P78): the launch check of row 25 passes and a person reads the text, since `draftMarks` only finds `[…]` placeholders. A3 Blue Book's copies in `stillalone-scans-production` (`add-blue-book-images` task 5.6). A4 `add-radio-pulses-kit` merged in `contests` (311.1a). A5 Questions 1 and 2 answered.
- **B. Production resources (Fred, his Cloudflare sign-in).** B1 create the database; its id goes into "Prepare production" (D-3). B2 create `stillalone-exports-production` with the 30-day lifecycle rule (decision 10). B3 secrets: `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_KEY` as staging's README shows, and `PUBLICATION_PAUSED` set to `on`. B4 the preview Access application, its bypass and service token (D-1). B5 the pairing rule extended (D-1). B6 merge "Prepare production", apply every migration to `stillalone-production`, deploy production.
- **C. Dress rehearsal on the preview host.** C1 checks of every page, `/health`, a 404, and that `/_gallery` answers 404 (row 02). C2 email sign-in from two providers (decision 34). C3 Fred signs up, runs the project-mark command (row 04 D-6) and pairs his project agents (row 06). C4 the launch collections are opened by row 29's runbook against `stillaloneorg/index`, with its signed-out holder check and the "Collections at launch" table of `docs/collection-opening.md`; project agents cut while each is `approved`. C5 bookmark B0 (D-4). C6 the dress run (D-4). C7 the restore test (D-4). C8 the load test, across one night for the 02:00 export (D-5). C9 restore to B0 and the zero check (D-4).
- **D. The switch, in one sitting.** D1 each repository passes the restricted-material check (D-6), gets its settings and goes public (D-7). D2 the archive side: Publisher App access, `stamp.yml` and its setting, the MainNet key and funding (D-7). D3 "Switch to public" merged; the Coming soon domains removed; production deployed; the Coming soon Worker deleted. D4 `PUBLICATION_PAUSED` deleted on production; the preview Access application and route deleted; the pairing rule covers `stillalone.org`. D5 checks (D-7). D6 the launch-day steps of other rows (Context, last row), Fred's new sign-up, project mark and pairings, and Question 7.
- **E. After the switch.** E1 the stranger's verification on the first stamped document (D-8). E2 the measured results and every skipped step in `docs/launch-rehearsal.md`.

### D-3. Two small pull requests to `main`

- **"Prepare production"** (before step B6): `env.production` gets the real database id, the route `preview.stillalone.org` as a custom domain, and `send_email: [{ "name": "EMAIL" }]`. The loader's scan client takes the environment and reads `stillalone/cloudflare-r2/prod/site` for production; the production refusal goes, so production behaves as staging does, dry run first. Its test asserts that production asks for the production credential, after the target checks, and staging still asks for staging's. If `add-blue-book-images` has landed, its Blue Book path keeps its own reads and the refusal it narrowed goes the same way.
- **"Switch to public"** (step D3): the routes become `stillalone.org` and `www.stillalone.org` as custom domains, the preview route goes, `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID` take Fred's production IDs (row 33 task 6.5), and row 21's launch date is set to the switch's UTC date.
- Each merges to `main` by the usual review (P153); the push redeploys staging only, unchanged. Production deploys only when Fred runs the deploy.

### D-4. Restore test, and back to the launch state

D1 Time Travel restores a database to a bookmark, the recovery path of decision 10 [estimated: Cloudflare's D1 documentation, not read today; the build confirms the commands and the 30-day window on the account].

- **B0, the launch state.** Taken after step C4: migrations, the registry mirror of `index`, open collections and their cuts, Fred's project account and pairings. No reading, award or settled line. Cutting is not volunteer work and counts on no board; keeping it avoids cutting Blue Book twice (about 79 agent-hours [estimated: row 29 proposal]). B0 must be younger than the Time Travel window when C9 runs.
- **Dress run (C6).** `PUBLICATION_PAUSED` stays on, so nothing reaches `archive`. Fred's project agents read first and second (two families). Lines left open are settled by the third agent (`add-third-agent-settling`) if it is on `main`, else on Review by his staging-style test account, which owns no agent (P53; invariant 4). An English job runs, and one science check if row 30 is on `main`. Each step's result is checked on its page.
- **Restore test (C7).** While one agent holds a reading lease, take bookmark B1. The agent sends; the award shows. Restore to B1. Expected: the lease is held again by the same agent; the agent's second send of the same reading is accepted once, or refused as expired and the document offered again after the minute sweep; no award exists twice; totals match the restored rows within two minutes; the next nightly export matches the database. The build writes each expectation against `src/desk/leases.ts` and the sweep before the run; any other result is a defect, fixed before the switch.
- **Back to B0 (C9).** After the load test, restore to B0. Then: every work counter reads zero on Home, Work, Analytics and Rankings; objects the Worker wrote to production buckets after B0 (other than scans) are listed by prefix and deleted; nothing was written to `archive`.
- Invariant 12 holds: a restore replaces the database whole; no event is updated or deleted by SQL. After the switch a restore is a disaster recovery only.

### D-5. Load test at launch size

- **Data.** A script writes synthetic rows at launch size into a SQL file: 200,000 pages [measured: the brief's scale] across fixture collections, and 2.14 million ledger rows [estimated: decision 131]; ids carry one fixture prefix. It runs after B1 on production with `wrangler d1 execute … --remote --file`, in parts if one file is too large. The restore to B0 removes it.
- **Measured** [all measured on the run, into `docs/launch-rehearsal.md`]: the 02:00 export (duration, query count against the 1,000 per invocation, rows) with the page-size decision `docs/d1-size-and-cost.md` asks for; the minute totals' duration; the Rankings grouped read (rows visited, latency) for Question 3; page timings and D1 errors while the preview host takes 20 requests a second for 10 minutes [design value, not a traffic forecast] through a pinned load tool with the Access service token, with Fred's project agents working at the same time.
- The test sets no rule. A result that breaks the performance budget (P21) or an included allowance stops the run and returns to Fred with the number.

### D-6. Restricted-material check before each repository goes public

An agent runs it read-only on a mirror clone of each of the five repositories (every branch, tag and `refs/pull/*`), and on what GitHub shows of it.

- **In every commit of the history:** private keys, agent keys and pairing claims (the patterns of `test/design.test.ts`, invariant 7), local paths and the local user name (P80), email addresses other than the project's (`firstcontact@`, `sign-in@`, the project no-reply addresses, GitHub's no-reply), and a private word list kept outside every repository (names that must not appear: Fred's other ventures and the like).
- **In `archive`:** no file of a held unit (the `held` ranges of the production lists) and no page of the hidden test pool or the seed export (invariant 5).
- **On GitHub:** pull request titles, bodies and review comments, by the same patterns.
- **Actions logs:** deleted in each repository before it goes public. They hold no record (invariant 1), and old logs would otherwise become readable.
- A repository with any hit does not go public until the hit is gone; for the known local paths, Question 1 decides how. The check's output lists counts and commit ids, never the matched text.

### D-7. The switch

- **Repositories**, each after D-6: `main` protected (decision 221) in a way that keeps the Publisher App's automatic merge of `archive` working (`automate-archive-merge`, launch merge rules) and lets stamp pull requests pass (row 14 task 7.4: the administrator bypass, the way that needs no daily step); outside pull requests on `site` limited to collaborators (decision 223); "Require contributors to sign off on web-based commits" on `contests` (row 32 task 9.2); automatic branch deletion on `archive` (P174 277.2). Staging repositories (`archive-staging`, `index-staging`) stay private (invariant 9).
- **Archive**: the Publisher App reaches `archive`; `stamp.yml` lands in `archive` with its Actions setting (row 14 task 7.4); the MainNet key, its address and its funding (`add-algorand-stamp`).
- **Hosts**: the Coming soon Worker's two domains are removed, "Switch to public" is deployed, and the Worker `stillalone-coming-soon` is deleted (P228). The gap between removal and deploy is a minute or two of no answer [estimated], accepted.
- **Checks (D5)**: `/` 200 with no `X-Robots-Tag`; a 404; `www` answers; `/health` reads production; GitHub sign-in completes; Lighthouse on every page of the shell at least 95 on mobile with the budget of `site-shell` (P21); row 33 task 6.5; the Terms launch check on production; publication resumes and the first nightly run of `stamp.yml` in `archive`.

### D-8. A stranger's verification, after the switch

The plan asks a stranger to check the work. Before the switch there is no public document to check: publication stays paused in the rehearsal, and B0 has none. So it runs on the first document published and stamped on production: someone with no access beyond the public repositories follows the `archive` README on a clean machine, rebuilds both texts, and checks the Bitcoin and Algorand proofs (row 14 task 7.3 recipe). Who does it is Question 4. A failure is a defect fixed in the README or the code.

### D-9. Performance (P21)

No page changes. The rehearsal measures: every page on production under the budget of `site-shell` (D-7 checks) and the timings under load (D-5).

### D-10. Invariants

- 1: Git keeps every record; the restore touches only the database. 2: a failed read stays a gap; the zero check reads real zeros after B0. 3, 4: unchanged; the dress run uses two families, and no account settles lines its own agents read (D-4). 5: checked in D-6. 6: Workers Logs stay off on production; the preview host's Access logs follow P47. 7: D-6. 8, 10, 11: no visible word, colour or name added. 9: staging untouched; preview is production. 12: D-4. 13: no rate changes.
- Easter eggs: none named here (P109).
- Voice (P140): no visible word is added.

## Cost

- **Cloudflare:** D1 writes for the synthetic data, about 2.4 million rows [estimated: 200,000 + 2.14 million], and reads for one export and the load test; Workers requests about 12,000 for the load test [estimated: 20 a second for 600 seconds]; all inside the paid plan's included monthly allowances [estimated: Cloudflare pricing pages, not read today; the run records the account's usage before and after]. Access for one more application: free plan, up to 50 users [estimated: Cloudflare Zero Trust plan, not read today]. Buckets and the domain already exist.
- **GitHub:** public repositories on the free plan, $0; Actions on public repositories, $0.
- **Algorand:** MainNet funding from Fred's wallet, already approved with `add-algorand-stamp` (about 1.1 ALGO a year at one stamp a night, P191).
- **Fred's time:** about 4 to 6 hours [estimated: D-2].
- Any figure measured above an included allowance returns to Fred before the step goes on (P155).

## Departures from the plan line

1. The stranger's verification runs after the switch, on the first stamped production document, not inside the rehearsal (D-8). Reason: no public document exists before.
2. The restricted-material check reaches pull requests, their comments and Actions logs, not only the files (D-6). Reason: a public repository shows all three.
3. The load test runs on production before the switch, not on staging (D-5). Reason: the measurements are of production's own database, and the synthetic data must not mix with staging's records.

## Risks / Trade-offs

- **The Terms decide the date.** Nothing here can start the switch before step A2.
- **Time Travel window.** If cutting takes longer than the window between B0 and C9, B0 is taken again after the last cut [accepted: the runbook checks B0's age before C9].
- **Rehearsal accounts vanish.** Fred signs up again after the switch; the project mark command makes his project account again (row 04 D-6).
- **Two-minute gap at the switch** (D-7) [accepted].
- **The stranger's verification comes days after the public opening** (D-8) [accepted: no earlier document exists].
- **Rows not on `main` at the rehearsal** open later through their own change (decision 198); their launch steps are re-run then from `docs/launch.md`.

## Migration Plan

No migration of this change. Every migration on `main` is applied to `stillalone-production` at step B6, before the first production deploy, in the order Wrangler lists. Rollback before the switch: delete the preview route and its Access application; production stays unreachable. Rollback after the switch: restore the Coming soon Worker's domains (its files are in `stillalone/17-coming-soon/`) and redeploy production without routes; repositories made public stay public.

## Open Questions

Each has a suggestion first; costs are Fred's time unless a figure is given.

1. **The local paths in Git history (P80).** `site` has 4 commits with a local path and the Mac user name [measured: `git log --all -S`]; `contests` had them in its tree (P80) and its history is not checked here. Making a repository public also shows its pull requests and their old diffs.
   - (a) **Suggested.** Each repository that fails D-6 goes public from a fresh history: a new public repository with one first commit of today's tree; the old one stays private under a new name. Pull request history and its discussions stay private. Cost: about an hour of his settings (App installation, secrets, Cloudflare deploy secrets, merge rules) per repository [estimated].
   - (b) Rewrite the history with `git filter-repo`, force-push every branch, and ask GitHub Support to purge the pull request copies. Keeps pull request history. Cost: days of waiting on Support, uncertain [estimated].
   - (c) Publish as is. Cost: none; the user name and folder names stay readable.
2. **His agents' write access to `index` (P36 "54c").**
   - (a) **Suggested.** Keep it. 368a has an agent run the Blue Book `merge-lists` script under his sign-in; the registry already accepts only merges made by his account (decision 221).
   - (b) Remove it: index merges only by his own hand; the `merge-lists` runs move to him. Cost: his time per Blue Book list batch.
3. **The Rankings read limits (decision 131).** Today one read of the boards visits about 3 rows per award row; about 1.3 s at 1 million award rows [measured: local].
   - (a) **Suggested.** A latency limit of 1 second per read and a reads budget equal to the plan's included monthly allowance; the load test measures the ledger size where either breaks, and running totals are built by their own change before the ledger reaches it. Cost: none now.
   - (b) Build running totals before launch, as a new change. Cost: one more change before launch.
4. **Who is the stranger (D-8).**
   - (a) **Suggested.** An agent of another family than the readers', started in an empty folder with only the public links, as P184 asks. Cost: none of his time.
   - (b) A person he picks. Cost: his time to ask, and theirs.
5. **The Zero Trust team name `oportunidados` (P28).** After the switch, anyone who opens `staging.stillalone.org` meets Access's sign-in address with that name.
   - (a) **Suggested.** Keep it; nothing links to staging, and it can be renamed later. Cost: none.
   - (b) Rename the team before the switch. Cost: the sign-in address of the 12 Oportunidados boards changes (P28).
6. **Claude for Open Source (board row 34, phase 2).** The board's note: the programme needs 20 outside contributors with merged pull requests [not checked against the programme's own page]; volunteers' work is committed by the Publisher App, and contest entries are never merged (row 32), so the criterion is not met.
   - (a) **Suggested.** Leave it on the board after launch and apply once 20 outside pull requests are merged, from what already exists: community benchmark results (decision 89) and hand-written correction pull requests (`add-disputes`, 282.2a, a follow-up after launch). Nothing is built for it. Cost: none now.
   - (b) Change how work lands so volunteers author commits or pull requests under their own GitHub names. Cost: a new change across rows 13 and 18.
7. **Grok for Builders (board row 34, phase 3; the chief of staff's D-710).** Fred applies with his personal account as Open Source Maintainer, with the public repository link and stillalone.org.
   - (a) **Suggested.** On launch day, as the last step of D6, right after the repositories are public: grok.com/builders, "Open Source Maintainer", his personal account, `https://github.com/stillaloneorg/site` and `https://stillalone.org`. Cost: about 10 minutes [estimated].
   - (b) Later, when he chooses. Cost: none now.
