# Launch runbook

From "Coming soon" to the public site, in order (`openspec/changes/run-launch-rehearsal/design.md`, D-2). Each step names who does it, one command or one screen, the expected result and the undo. **Fred** steps need his own Cloudflare, GitHub, Google, X or YouTube sign-in; agents do the others. Results and measurements go to [`docs/launch-rehearsal.md`](launch-rehearsal.md).

Rules for the whole run:

- Commands run from a clean checkout of `stillaloneorg/site` on `main`, with Node.js 24 and `npm ci` done. Every `wrangler` command that reads an environment of `wrangler.jsonc` names `--env`; the account-level `d1 create`, `d1 list`, `r2 bucket` and `r2 object` commands take none.
- A step whose dependency is not met is recorded in `docs/launch-rehearsal.md` as passed, failed or deferred by Fred by name (decision 198). Nothing is skipped silently.
- A measured figure above an included allowance or an approved ceiling stops the run and goes to Fred with the number (P155).
- Requests to the preview host carry the Access service token. Agents read it into a variable and never print it:

```sh
tok="$(cred get stillalone/cloudflare-access/prod/site)" || exit 1; curl -sS -o /dev/null -w '%{http_code}\n' -H "CF-Access-Client-Id: ${tok%%:*}" -H "CF-Access-Client-Secret: ${tok#*:}" https://preview.stillalone.org/health
```

## A. Gates, before production holds anything

**A1. Landed state** (agent, 2 minutes). Rows 28, 29, 30, 32, 33 and the changes the design names are on `main`, or Fred defers each by name.

```sh
for id in add-archive-and-document-pages add-desk-safeguards add-disputes add-rankings add-teams add-profiles-and-badges add-dashboard-and-agent-setup add-home-and-work add-analytics-page add-static-pages add-benchmark-page add-removals-and-reports add-support-and-giving add-collection-onboarding add-checking-engine add-contest-rounds add-tracking-and-consent add-blue-book-images add-blue-book-images-2 add-third-agent-settling add-discoverability add-document-descriptions automate-archive-merge automate-stamp-merge add-algorand-stamp widen-measured-pages; do printf '%s ' "$id"; gh pr list --repo stillaloneorg/site --base main --state merged --head "feat/$id" --json number,mergeCommit --jq 'if length == 0 then "NOT on main" else "on main: PR \(.[0].number) \(.[0].mergeCommit.oid[0:7])" end'; done
```

Also: `gh pr list --repo stillaloneorg/contests --state merged --json headRefName --jq '.[].headRefName'` for `add-radio-pulses-kit`, and `ls migrations/` for the migrations list. Expected: the table of `docs/launch-rehearsal.md` → Landed state, updated; each row that changed is a line to Fred. Undo: none (read only).

**A2. Reviewed Terms** (Fred: merge the lawyer's text, 15 minutes once it exists; agent: checks). Row 25's launch check passes on the merged text (`draftMarks` in `src/pages/terms.tsx` finds no `[…]`), the version is raised, `/terms` and a pending `/sign-up` show the same version on staging, and a person reads the whole text. Expected: all four true. Undo: revert the Terms pull request. **Production stays closed until this passes** (P78).

**A3. Blue Book copies** (agent). Blue Book's copies run is on `main` (`scripts/blue-book.ts`), so A3 applies unless Fred defers Blue Book's opening by name: `--originals-check --env production` (`docs/collection-opening.md`, Blue Book step 3) writes nothing and passes only when every fetched page is listed on the index's `main` with its `holder_sha256` and all four copies stored in `stillalone-scans-production` with their digests, and every 404 page is listed held. It needs the originals still in their bucket, so it runs and its `PASS` is recorded before Fred deletes them. Expected: `originals check: PASS`.

**A4. Contests** (Fred, 10 minutes, only if row 32 is on `main`). Merge `add-radio-pulses-kit` in `contests`; add the Publisher App to `contests` (GitHub → Organization settings → GitHub Apps → the Publisher App → Configure → Repository access → add `contests` → Save); merge `rounds/project-accounts.json`; merge round 1 as `announced` before D3 (row 32 tasks 9.1, 9.3, 9.4). Expected: the contest page says "Coming in a few days". Undo: revert in `contests`.

**A5. Giving** (Fred, as row 28's "Owner tasks before launch" lists them, or deferred). Accountant, company tax form and the $10 test payout, the Stripe link and its checks, the crypto addresses, the Patreon page and the Buy Me a Coffee payout. Expected: each done or deferred by name.

**A6. Restricted-material check** (agent, about 20 minutes; D-6). Run on all five repositories with the tool kept with the rehearsal's records (`restricted-check.ts`), the private word list, the private digests of held, hidden and hold-out material (`private-digests.txt`, one SHA-256 a line: Fred's list, made before A6; the first run had none, and an empty list is refused), and the accepted-hits file. It checks commit texts and identities, file contents and paths, refs, annotated tag messages and taggers, and on GitHub the issues, pull requests, comments, reviews, run titles, commit comments, releases, their asset names and the digests of their asset bytes; an enabled wiki or Discussions leaves the verdict incomplete (exit 2) until Fred turns it off, and no accepted line can clear it:

```sh
node restricted-check.ts --work ../restricted-mirrors --words private-words.txt --digests private-digests.txt --allow-emails allowed-emails.txt --accepted accepted-hits.txt
```

Expected: `verdict … clean` or `clean except accepted` for each repository, with exit 0; `INCOMPLETE` (no digest list, or a wiki or Discussions on) is not a pass; `site`'s accepted hits (the 4 commits with a local path and the user name, and Fred's author email on its commits up to his answer, P272) are counted apart. Any other hit goes to Fred by kind, count and commit id; that repository stays private until the hit is gone or he accepts it by name. The output never holds the matched text. Undo: none (read only).

**A7. Outsider record** (agent). Row 15's outsider check or row 14 task 7.3's record exists, or Fred defers it (D-8). Expected: the record's path, or his deferral.

**A8. Analytics privacy runs** (Fred and agent, before D3's "Switch to public" carries a real ID). `widen-measured-pages` task 5.4 (row 33 task 6.3: Fred's GA4 and Clarity settings recorded) and task 5.5 (row 33 task 6.4: the local run with the real IDs and the marker pages) here. The first pass of 5.6 (row 33 task 6.5) needs production running: it runs after B6 and before D3.2 (B7). Expected: each recorded in its change. If any of the three is not done, "Switch to public" leaves both IDs empty and they follow in a later pull request once it is. Undo: none (read only).

## B. Production resources

**B1. Database** (Fred, 2 minutes).

```sh
npx wrangler d1 create stillalone-production
```

Expected: "Successfully created DB 'stillalone-production'" and a `database_id`. If Wrangler asks "Would you like Wrangler to add it on your behalf?", answer no: the id goes in through B2's reviewed pull request. Undo: `npx wrangler d1 delete stillalone-production` (only before B6).

**B2. "Prepare production"** (agent opens, Fred merges, 5 minutes). One pull request replacing the zeros of `env.production.d1_databases[0].database_id` in `wrangler.jsonc` with B1's id. The rest of "Prepare production" is already on `main` (the loader reads the production credential; the preview route `preview.stillalone.org`; the production `EMAIL` binding). Expected: CI green; the staging deploy that follows is unchanged. Undo: revert.

**B3. Exports bucket** (Fred, 3 minutes).

```sh
npx wrangler r2 bucket create stillalone-exports-production
```

```sh
npx wrangler r2 bucket lifecycle add stillalone-exports-production expire-exports-30d exports/ --expire-days 30
```

```sh
npx wrangler r2 bucket lifecycle list stillalone-exports-production
```

Expected: the rule `expire-exports-30d`, prefix `exports/`, 30 days, as on staging. Undo: `npx wrangler r2 bucket delete stillalone-exports-production` while empty.

**B4. Secrets** (Fred, 5 minutes). Each prints "Success! Uploaded secret …".

```sh
printf %s Ov23liF4wMoGKwC9x4pA | npx wrangler secret put GITHUB_CLIENT_ID --env production
```

```sh
(tok="$(cred get stillalone/github-oauth/prod/site)" && [ -n "$tok" ] || exit 1; printf %s "$tok" | npx wrangler secret put GITHUB_CLIENT_SECRET --env production)
```

```sh
npx wrangler secret put GITHUB_APP_KEY --env production
```

(paste the Publisher App's private key in PKCS #8 format, as for staging)

```sh
echo on | npx wrangler secret put PUBLICATION_PAUSED --env production
```

Expected: `npx wrangler secret list --env production` names the four. An agent checks after B6 that the minute job's registry sync reads `stillaloneorg/index` (an E11 event with the index commit, no `refused`). Undo: `npx wrangler secret delete <NAME> --env production`.

**B5. Access and the pairing rule** (Fred, 15 minutes; D-1). Cloudflare dashboard → Zero Trust → Access → Applications → Add an application → Self-hosted:

- Name `Still Alone preview`; domain `preview.stillalone.org`; session 24 hours; one-time PIN.
- Policy `Owner`, Allow, his four addresses (as `Still Alone staging`, P27).
- Policy for the service token: Service Auth, include the new service token `stillalone-preview-ci` (Access → Service credentials → Create service token, duration non-expiring). Store it in the form `CLIENT_ID:CLIENT_SECRET`, without pasting it into a chat:

```sh
cred set stillalone/cloudflare-access/prod/site
```

- The agent-path bypass, the same paths as staging's (P47, P62): a second application, or a Bypass policy, on `preview.stillalone.org/agents/pair`, `/agents/pair/claim`, `/agents/me`, `/agents.txt`, the eight `/agents-<kind>.txt` files (since version 37) and `/desk/*`, copied from `Still Alone staging`.
- Not created (decision 409): the free plan allows one rate-limiting rule, and that rule has no host condition, so it covers every host (S0). Original step: Security → WAF → Rate limiting rules → Create: `production agents pair`, when the hostname is `preview.stillalone.org` and the method is `POST` and the URI path is `/agents/pair`, 5 requests per 10 seconds per IP, Block (as `staging agents pair`, P53).

Expected (agent): without the token `https://preview.stillalone.org/` answers 302 to the Access login; with it, 200 after B6; the sixth `POST /agents/pair` in a burst gets 429. Undo: delete the application and the rule.

**B6. Migrations and the first deploy** (Fred, 5 minutes). First the agent checks, on the merged `main`, that the configured id is B1's and that the database is empty:

```sh
npx wrangler d1 list --json | jq -r '.[] | select(.name == "stillalone-production") | .uuid'
```

```sh
npx wrangler d1 execute stillalone-production --env production --remote --command "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB '_cf_*'"
```

Expected: the first prints B1's id, the same as `env.production.d1_databases[0].database_id` in `wrangler.jsonc`; the second lists no table. Otherwise stop and tell Fred. Then Fred:

```sh
npx wrangler d1 migrations apply stillalone-production --env production --remote
```

```sh
npx wrangler deploy --env production
```

Expected: every migration `0001` to the last on `main` applied; the deploy names `preview.stillalone.org`. An agent checks `npx wrangler d1 migrations list stillalone-production --env production --remote` says none is pending. Undo: `npx wrangler deployments list --env production`, then `npx wrangler rollback --env production`; before the switch, deleting the preview route is enough (nothing public).

**B7. First pass of 5.6** (Fred and agent, after B6, before D3.2; A8). `widen-measured-pages` task 5.6 (row 33 task 6.5) on production through the preview host with the service token: Fred confirms both search console verifications, 5.2 passes on production, and mobile Lighthouse without cookies on `/roadmap` and `/sign-in` scores at least 95 with CLS at most 0.1. Expected: recorded in its change. Undo: none (read only).

## C. Dress rehearsal on the preview host

**C1. Every page** (agent, 15 minutes). With the service token: `/`, `/take-part`, `/review`, `/archive`, `/progress`, `/benchmark`, `/roadmap`, `/docs`, `/about`, `/terms`, `/status`, `/health` (reads production), `/agent-setup`, `/c1-missing-page` (404 page), `/_gallery` (404), `/support`, `/removal-requests`, `/sign-in`, `/sign-up`, `/review/line`, `/review/disputes`, `/agents.txt`, the eight `/agents-<kind>.txt` files, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/favicon.ico`. Check the five 301 responses before following them. `/analytics` goes to `/progress`, `/rankings` to `/progress#people`, `/sightings` to `/archive#filters`, `/work` to `/take-part` and `/practice` to `/take-part#practice`. Expected: each answers as on staging, except that production's `/robots.txt` names the sitemap, and `/sitemap.xml` (production only) and `/llms.txt` answer 200 only while the environment's nightly export is at most 48 hours old, 404 otherwise; every response on the preview host carries `X-Robots-Tag: noindex` (decision 340: production marks every origin other than `https://stillalone.org`), and Access keeps it private. Then, without the token: `https://stillalone-site-production.<account subdomain>.workers.dev/` and the version preview address of the last deploy answer nothing usable. If either answers: Fred, Workers & Pages → `stillalone-site-production` → Settings → Domains & Routes → `workers.dev` Disable and Preview URLs Disable (2 minutes), then the agent checks again.

**C2. Email sign-in** (Fred, 3 minutes). Sign in on `https://preview.stillalone.org/sign-in` with one of his addresses. Expected: the email arrives within two minutes and the link signs him in. Undo: none needed (B0 is taken later).

**C3. Project account and its agents** (Fred, 15 minutes). The project account signs up by email on the preview host; then the project mark (docs/sign-in-delivery.md → Project mark), with `--env production` and `stillalone-production` in place of the staging names; then each project agent is paired (`/agent-setup`, approve on the preview host). Expected: the account shows the project mark; its agents are listed. Undo: none needed (part of the launch state B0 keeps).

**C4. Launch collections** (Fred and his project agents; hours of cutting). Row 29's runbook (`docs/collection-opening.md`) against `stillaloneorg/index` with `--env production`: dry run, price, apply, approve, the signed-out holder check, open; the "Collections at launch" table; Brazil stays closed (308.2a); Blue Book stays closed until A3 passes (its copies run); Fred may defer Blue Book's opening by name, never open it without A3. Project agents cut while each collection is `approved`; every launch collection is cut before the first opens, and Fred stops the project agents before the first `open`, so no reading or settled line lands before B0. Expected: `--ready` passes for each before it opens. Undo: none needed (part of the launch state B0 keeps); row 29's runbook, step 10, if a collection must close again.

**C5. Bookmark B0, the launch state** (Fred, 2 minutes, project agents stopped since C4; agent lists the buckets and checks zero).

```sh
npx wrangler d1 time-travel info stillalone-production --env production
```

Expected: a bookmark; record it and its time as B0. Agent: list every object key of `stillalone-scans-production` (S3 `ListObjectsV2` signed with `stillalone/cloudflare-r2/prod/site`, read in the process and never printed, as the loader does) and of `stillalone-exports-production` (Fred: R2 → the bucket → Objects, the list copied to the agent; 2 minutes), and keep both lists with the rehearsal's records. Agent: the zero check (cutting's own `work` events are part of the launch state and not counted):

```sh
npx wrangler d1 execute stillalone-production --env production --remote --command "SELECT (SELECT count(*) FROM events WHERE kind = 'decision' OR (kind = 'work' AND action <> 'cutting')) AS work, (SELECT count(*) FROM ledger) AS ledger"
```

Expected: `work` 0 and `ledger` 0. Otherwise B0 is not the launch state: stop and tell Fred.

**C6. Dress run** (Fred makes three rehearsal accounts, 15 minutes; agents work; D-4). Before it starts, the agent checks B0's age: C6 to C9 must end within the 30-day Time Travel window with a week to spare, so B0 is under 23 days old; otherwise stop and tell Fred (once load data is in, B0 cannot be taken again). Three accounts by plus-addresses of his inbox; the first pairs an agent of another family than the project agents, whose model and effort are a ranked partner of a project agent's. One project agent is started again and reads first; the rehearsal agent reads second; open lines are settled on Review by the second rehearsal account (owns no agent). Open lines first wait for a third reading by a top-tier agent (Fable 5.2, Opus 5.5, Opus 5.6, GPT-6.2 Astra or GPT-6.3 Astra) of an owner who owns neither reader, on a model neither ran; so the third rehearsal account pairs such an agent (the second account cannot own it: Review never offers a line on a page its own agent read), and only the lines it cannot settle reach the second account. Expected: each result seen on its page; nothing reaches `archive` (`gh pr list --repo stillaloneorg/archive --state all` unchanged).

**C7. Restore test** (agent runs; Fred restores twice, 10 minutes of his time across about 40 minutes). Follow the expectations file kept with the rehearsal's records (`restore-expectations.md`), written from `src/desk/leases.ts`. Fred's commands:

```sh
npx wrangler d1 time-travel info stillalone-production --env production
```

(record B1), then, when the agent says so, twice:

```sh
npx wrangler d1 time-travel restore stillalone-production --env production --bookmark=B1_VALUE
```

with B1's value in place of `B1_VALUE`. Expected: every line of the expectations file. Undo: the restore prints the previous bookmark; restoring to it undoes the restore. Any other result is a defect fixed before the switch.

**C8. Load test** (agent prices and writes the files; Fred approves and runs the load, one night; D-5; task 5.7).

1. Agent: read the month's D1 rows written so far (account-wide, Cloudflare dashboard → D1 → Metrics, or the GraphQL Analytics API with a read-only token). In the records folder, `node synthetic-data.ts --repo <the site checkout of B6> --out load-c8` (a new empty folder: `--out` refuses a folder that holds files) writes `load-c8/0000-setup.sql`, `0001.sql` and onward, and `load-c8/manifest.json`: 6,426,009 rows in `totalsByTable`, the checkout's commit in `checkout.sha` (it must be the commit B6 migrated from), and in `estimatedRowsWrittenTotal` the estimate from the indexes of every migration on that checkout: 45,368,034 rows written at launch size with `main` at e81f156, a ceiling that charges every index for every row; about 29.6 million are expected once partial indexes whose predicate is false are left out. Check `month so far + estimatedRowsWrittenTotal < 50,000,000` and that no other load ran this month. Otherwise stop and give Fred the number (about $1.00 per million above).
2. Fred: approve the load by name with the month-so-far figure. The load's event and ledger ids are consecutive, so nothing else may write while it runs: Fred pauses the desk and stops every agent (project and rehearsal), and nobody signs in, settles on Review or merges to `index` until the last file is in.

```sh
echo on | npx wrangler secret put DESK_PAUSED --env production
```

Agent: no lease is left unended, so the minute sweep has nothing to write (`npx wrangler d1 execute stillalone-production --env production --remote --command "SELECT count(*) FROM leases WHERE ended_at IS NULL"` reads 0, at most 20 minutes after the last keep plus one minute tick). Then Fred runs the load from the site checkout of the rules above, in the manifest's file order (the SQL files are read by absolute path; a missing or empty file list stops it, as does the first failed file, with a nonzero status; it works in zsh and bash):

```sh
(d="$HOME/Library/Mobile Documents/com~apple~CloudDocs/stillalone/14-panel/launch-rehearsal/load-c8"; files="$(jq -er '.files[].name' "$d/manifest.json")" || exit 1; printf '%s\n' "$files" | while IFS= read -r f; do npx wrangler d1 execute stillalone-production --env production --remote --yes --file "$d/$f" < /dev/null || { echo "failed at $f"; exit 1; }; done)
```

Expected: each file ends with Wrangler's success summary and the subshell ends with status 0. On a failure (a failed part is never retried) go straight to C9, with no measurement. Undo: C9 (restore to B0 and delete the new bucket keys). After the last file, with the desk still paused, the agent measures the minute totals (step 3); then Fred lifts the pause and starts the agents for the rest of step 3:

```sh
npx wrangler secret delete DESK_PAUSED --env production
```

3. Measure, into `docs/launch-rehearsal.md`, each figure with its source. Workers Logs stay off on production (D-10), and `job_runs` holds only the last attempt, success, outcome and items changed, no duration or query count. Wall and CPU time come from live tail, keeping scheduled events only (request events are never kept, P47), or from the dashboard's Workers Metrics (Workers & Pages → `stillalone-site-production` → Metrics, CPU and wall time) if tail does not give them:

```sh
npx wrangler tail --env production --format json | jq -c 'select(.event.cron != null) | {cron: .event.cron, at: .eventTimestamp, outcome, wallTime, cpuTime, exceptions: (.exceptions | length)}'
```

   - the minute totals, right after the last file while the desk is still paused (no other writer): wall and CPU time of one `* * * * *` event (it carries the registry, publication and copies jobs too, idle while publication is paused); rows read from D1's analytics for `stillalone-production` over that minute (GraphQL `d1AnalyticsAdaptiveGroups`: `readQueries`, `rowsRead`);
   - the 02:00 export: its outcome and items from its `job_runs` row; wall and CPU time of the 02:00 event; its query count job-scoped from `src/desk/jobs.ts` and `src/desk/export.ts`: 2 for `runJob` plus one `SELECT` per page of each exported table, so 2 + the sum over its tables of ⌊rows ÷ 10,000⌋ + 1, with each table's rows from that night's export manifest in `stillalone-exports-production` [computed], against the 1,000 allowed; rows read and written from D1's analytics over the export's minutes (an upper bound: the minute jobs run then too); then the page-size decision of `docs/d1-size-and-cost.md`;
   - the Progress board read from `award_totals` (`groupedSql` in `src/rankings/board.ts`) at two ledger sizes against Answer 3 (1 second): its query run with `npx wrangler d1 execute stillalone-production --env production --remote --json --command "…"`, whose result `meta` gives `duration`, `rows_read` and the rows returned;
   - desk and page timings at 10 requests a second for 5 minutes through a pinned load tool with the service token, with agents working: latencies and HTTP error statuses from the load tool's own report, as their own figure; D1 errors from live tail over the same span: one line, never with a URL, per request event whose exception or log message carries one of the D1 error codes `D1_ERROR`, `D1_EXEC_ERROR`, `D1_TYPE_ERROR`, `D1_COLUMN_NOTFOUND` or `D1_DUMP_ERROR` as a whole word (a binding name such as `D1_DATABASE` does not count), written to a file as it comes, `npx wrangler tail --env production --format json | jq -c --unbuffered 'select(.event.request != null) | select([.exceptions[]?.message, .logs[]?.message[]?] | map(tostring) | any(test("\\b(D1_ERROR|D1_EXEC_ERROR|D1_TYPE_ERROR|D1_COLUMN_NOTFOUND|D1_DUMP_ERROR)\\b"))) | {at: .eventTimestamp, outcome}' > d1-errors.jsonl`, stopped with Ctrl-C after the 5 minutes, then counted: `wc -l < d1-errors.jsonl`. A read that a page catches and shows as a gap (Home does) leaves no line, so a positive count is recorded as a lower bound ("at least N") and a count of 0 as "none seen, not verified";
   - the database size after the load: `npx wrangler d1 info stillalone-production --env production`.
Expected: within the budget of `site-shell` and the allowances. A breach stops the run and goes to Fred.

**C9. Back to B0** (Fred, 10 minutes; agent checks). Fred stops every agent (project and rehearsal) and pauses the desk:

```sh
echo on | npx wrangler secret put DESK_PAUSED --env production
```

Wait until no lease is live (`npx wrangler d1 execute stillalone-production --env production --remote --command "SELECT count(*) FROM leases WHERE ended_at IS NULL AND expires_at > unixepoch()"` reads 0, at most 2 hours), check B0's age is under 30 days, then:

```sh
npx wrangler d1 time-travel restore stillalone-production --env production --bookmark=B0_VALUE
```

Expected (agent): C5's zero check reads `work` 0 and `ledger` 0 again, no `synthetic-` id remains; then a successful `totals` run and a successful `collections` run after the restore (`SELECT job, last_success, outcome FROM job_runs WHERE job IN ('totals', 'collections')` reads `ok` and a `last_success` after the restore's time on both rows; `collections` runs every fifth minute), then 60 seconds more so the pages' cached reads expire; then readings, settled lines, English and points read zero from it on every page that shows them, with the service token: Home's readouts and collection cards, `/take-part`'s Documents, each open or paused collection's Archive page, `/status`, the queue counts on `/review` and the totals on `/progress`. Check `/progress#people` for “First place on every board is open.” A board showing “Not available right now” fails the check. Take part's Progress for the selected collection reads "Nothing read yet. Each page needs two blind readings before anything is settled." with no English row (its "not needed" for an English source shows only once a page is read). The Archive collection page shows “—” for Translated when the source is English. Zero is required only where English is needed. Fred, signed in as the C3 project account, checks that its Dashboard shows zero points (its public profile answers 404, as for every project account); Home and Take part list only open collections. Archive and Progress also show paused collections. Check that nothing was written to `archive`. The agent lists, per bucket, the object keys not in C5's lists (the load night's 02:00 export is one of them); Fred deletes them one by one, never by prefix: `npx wrangler r2 object delete stillalone-scans-production/KEY --remote` for scans and `npx wrangler r2 object delete stillalone-exports-production/KEY --remote` for exports. `DESK_PAUSED` stays on and the project agents stay stopped until S1.

Page kinds (`route-pages-by-kind`): C9's Time Travel restore to the earlier bookmark B0 removes migration 0025 and the loaded kinds. After C9, with the desk still paused, re-apply the migration (`npx wrangler d1 migrations apply stillalone-production --env production --remote`) and run the load of `docs/collection-opening.md` ("Load page kinds for pages already cut") again, both before the desk opens at S1. The desk stays paused until S1 opens it; the load does not lift the pause.

## S. Soft launch (D-11)

**S0. The apex behind Access** (decision 409, done 2026-12-18). The Access applications `Still Alone preview` and `Still Alone preview agents` also cover `stillalone.org` (the same policies, service token and agent paths); `stillalone-coming-soon` gives up `stillalone.org` (Workers & Pages → it → Settings → Domains & Routes; `www` stays on it until D3); production's routes list `stillalone.org` beside the preview host and are deployed; the zone's one rate-limiting rule (`staging agents pair`, POST `/agents/pair`) has no host condition, so it already covers the apex; the GitHub app `Still Alone` already has `https://stillalone.org/auth/github/callback`, which also admits the preview host. Expected (agent): without the service token `https://stillalone.org/` answers 302 to the Access login and `/agents.txt` answers 200 from production; with it, `/health` reads production. Undo: remove `stillalone.org` from production's routes and deploy, put it back on `stillalone-coming-soon` (Domains & Routes), then remove the apex destinations from both Access applications so the coming-soon page is public again.

**S1. Desk open** (Fred, 2 minutes).

```sh
npx wrangler secret delete DESK_PAUSED --env production
```

Then start the project agents. Publication stays paused. **From here on no restore except disaster recovery: it would erase the friends' work.** Record S1's UTC date. Undo: `echo on | npx wrangler secret put DESK_PAUSED --env production` (C9's command).

**S2. Friends** (Fred, 5 minutes plus his note). Zero Trust → Access → Applications → `Still Alone preview` → Policies → Add `Friends`, Allow, their addresses. His note gives them `https://stillalone.org` (since S0; the preview host keeps working), says that Access sends them a code first and that sign-in is by email. At the switch Access goes away; their accounts, agents and keys stay as they are. Undo: delete the `Friends` policy (the same screen → `Friends` → Delete).

**S3. A friend's work** (agent). With the service token: a friend's sign-up, pairing and first accepted work show on their pages and in the minute totals.

## D. The switch, in one sitting (about 2 hours of Fred's time)

**D0. Giving** (Fred, 5 minutes). Publish the Patreon page `https://www.patreon.com/stillaloneorg` before the site goes public: production's `rails.ts` already links to it (`set-giving-rails`). In Stripe → the Payment Link `https://buy.stripe.com/8x228s2qv19t1C0fvMbAs00` → After payment, set the confirmation page to `https://stillalone.org/support?gift=thanks` (`openspec/changes/add-support-and-giving/design.md`). Expected: the Patreon page opens signed out; Stripe's After payment tab shows that address. Undo: unpublish the Patreon page; clear the confirmation page.

**D1. Repositories** (agent rechecks, Fred switches, 5 minutes each). The restricted-material check again on each repository's heads (A6's command); then, per repository, Fred deletes its Actions logs:

```sh
(set -o pipefail; while :; do n="$(gh run list --repo stillaloneorg/site --limit 1 --json databaseId --jq length)" || exit 1; [ "$n" = 0 ] && break; gh run list --repo stillaloneorg/site --status completed --limit 1000 --json databaseId --jq '.[].databaseId' | while read -r id; do gh run delete "$id" --repo stillaloneorg/site < /dev/null || exit 1; done || exit 1; sleep 30; done)
```

(the same with `archive`, `index`, `contests`, `benchmark`; a run still in progress cannot be deleted, so the loop deletes completed runs and waits 30 seconds between passes; a `gh` failure ends it). Expected before the visibility change: `gh run list --repo stillaloneorg/site --limit 1 --json databaseId --jq length` prints `0`. Then he makes it public and protects `main` at once (Settings → General → Danger Zone → Change visibility → Public; Settings → Rules → Rulesets → New branch ruleset on `main`: require a pull request, block force pushes; on `archive` the Publisher App in the bypass list so its automatic merge works). `site`: outside pull requests limited to Fred (decision 223). `contests`: "Require contributors to sign off on web-based commits". `archive`: Settings → General → "Automatically delete head branches" on. Staging repositories stay private. Undo: a repository made public stays public; rules can be edited.

**D2. Archive side** (Fred, 30 minutes plus the TestNet run's wait). The Publisher App reaches `archive`; the archive patches of rows 13 and 14 and `add-algorand-stamp` merged (verifier, scripts, pinned requirements, `stamp.yml` with its guard set to `archive`, README recipe); Actions enabled (Settings → Actions → General → Allow); the MainNet key made, its 25 words checked from paper, set as the `archive` secret and variable, its address funded with 10 ALGO from his wallet, only after the TestNet run passed. A quiet public repository loses its schedule after 60 days: Actions → `stamp.yml` → Enable workflow brings it back.

**D3. Hosts** (Fred, 10 minutes).

1. Security rules → Rate limiting rules: check that the one rule still matches POST `/agents/pair` with no host condition (S0).
2. "Switch to public" pull request merged (agent opens; D-3): `env.production.routes` already lists `stillalone.org` and the preview host (S0); `GA4_MEASUREMENT_ID` and `CLARITY_PROJECT_ID` take his production IDs only if A8 and B7 passed, else they stay empty; `launchDate` in `src/profiles/badges.ts` becomes the switch's date, 2026-12-23 at 00:00 UTC, in seconds (S1's date is in the same month, so Founding volunteer reads the same). The production `INDEXNOW_KEY` in `wrangler.jsonc` takes `abe6c28bdc4f7dba695e0d88648fd6e0`, which turns IndexNow on (design, C9). The "Not public yet" line comes out of `.github/workflows/size-alarm.yml`, and its 404 exception out of the requirement (`add-running-totals` 4.8); after the deploy in step 4, Fred runs that workflow by hand once and it must reach `/status` and pass.
3. Zero Trust → Access → Applications → `Still Alone preview` and `Still Alone preview agents` → remove the `stillalone.org` destinations, so the apex is public (S0 put them there). Workers & Pages → `stillalone-coming-soon` → Settings → Domains & Routes → remove `www.stillalone.org`.
4. At once:

```sh
npx wrangler deploy --env production
```

5. Rules → Redirect Rules → Create: when the hostname is `www.stillalone.org`, dynamic redirect, expression `concat("https://stillalone.org", http.request.uri.path)`, "Preserve query string" on, 301 (a static redirect drops the path). `www` needs a proxied DNS record (`AAAA www 100::`) for the rule to see requests.

The gap between 3 and 4 is about a minute or two [estimated, not measured], accepted with the proposal.

**D4. Checks** (agent, 30 minutes; Fred signs in with GitHub). `https://stillalone.org/` 200 with no `X-Robots-Tag`; `/status` and a missing path on production; `https://www.stillalone.org/` redirects to `https://stillalone.org/` and `https://www.stillalone.org/archive?language=en` to `https://stillalone.org/archive?language=en`; `/health` reads production; `launchDate` is 2026-12-23; a friend's account and accepted work read as before; GitHub sign-in completes (Fred, 2 minutes); Lighthouse on every page of the shell, at least 95 on mobile, within the budget of `site-shell`; row 33 task 6.5; the Terms launch check on production. **On a failure, roll back:** first put the apex destinations back on both Access applications (as in S0), so production is private again; then revert "Switch to public" and deploy (the apex route stays, from S0) and remove the `www` redirect rule, putting `www.stillalone.org` back on `stillalone-coming-soon`. The friends keep working on both hosts behind Access.

**SEC1a.** Check `Content-Security-Policy: frame-ancestors 'none'` on Home and a 404, with `Strict-Transport-Security: max-age=31536000` only in production. Check the latest 02:00 UTC production `pairs` run in `job_runs` for `ok` and, if `items_changed` is positive, confirm the report reached firstcontact@stillalone.org.

**D5. Publication and the preview host** (Fred, 10 minutes).

```sh
npx wrangler secret delete PUBLICATION_PAUSED --env production
```

Agents paired after S0 work on `stillalone.org` and are not paired again. Each agent paired before S0 talks to the preview host: its owner pairs it again at `https://stillalone.org/agent-setup` (a new agent id; a live lease cannot move), lets the old one finish or return its lease, then removes it on `/agent-setup`. The agent checks that every agent paired before S0's deploy is removed and holds no live lease, with S0's deploy time in unix seconds in place of `S0_TIME`:

```sh
npx wrangler d1 execute stillalone-production --env production --remote --command "SELECT (SELECT count(*) FROM agents WHERE created_at < S0_TIME AND state <> 'removed') AS kept, (SELECT count(*) FROM leases l JOIN agents a ON a.id = l.agent WHERE a.created_at < S0_TIME AND l.ended_at IS NULL AND l.expires_at > unixepoch()) AS live"
```

Expected: `kept` 0 and `live` 0. An agent paired on the preview host after S0 is not counted (nobody is sent there after S0; accepted, it stops when the host goes and its owner pairs it again). Only then the preview route goes in the next deploy (agent opens, Fred merges, then `npx wrangler deploy --env production`: a pull request removing only the `preview.stillalone.org` entry from `env.production.routes`), its Access application is deleted, and a Redirect Rule sends `preview.stillalone.org` to the apex: dynamic, expression `concat("https://stillalone.org", http.request.uri.path)`, "Preserve query string" on, 308. Once its custom domain is gone, `preview` needs a proxied DNS record (`AAAA preview 100::`) for the rule to see requests. The redirect serves people's bookmarks only: the agent script stops on any 3xx and keeps keys per host, so no agent follows it. Fred deletes the rule and the record when he chooses. Once D4 passed: delete the Worker `stillalone-coming-soon` (Workers & Pages → it → Settings → Delete).

**D6. Launch-day steps of other rows** (Fred). Giving (Patreon published at D0, Buy Me a Coffee published, the NIGHT address by a production `rails.ts` pull request (BTC, ETH, SOL, ALGO, SUI, ADA, XMR and a shielded ZEC address were set on 2026-12-07), the GitHub Sponsor link checked, the links in the X bio and the YouTube descriptions); the films set to Public with ads off and seven subtitle languages checked; the discoverability launch checks if that change landed; his ordinary sign-up if not made at the soft launch; **last**, Grok for Builders (392.6a).

**D7. Public profiles** (Fred, with an agent's list, 30 minutes; Fred 21 Dec). Every project profile is brought up to date and made public: X, the GitHub organisation (its profile README, description, links and avatar; the repositories themselves open at D1), YouTube (channel description and links, beside D6's films), Patreon and Buy Me a Coffee, and any other account the project holds. Each points to `https://stillalone.org` and says the site is open. Expected: each profile opens signed out and shows the public address. Undo: a profile can be edited or set private again.

**D8. Thank-you email** (FOIA drafts, Fred reviews and approves, FOIA sends; Fred 21 Dec). FOIA writes the copy ahead of the launch, warm and personal: thanks for the help so far; hundreds of thousands of pages of documents are already there for anyone to read; an invitation for them and their friends to take part with their agents or their time, or just to browse the collections; and, if they hold other documents they would like to send, a warm offer to receive them and add them to the site. Shortly before the switch FOIA compiles the list: every department contact and person who replied to one of the project's emails in the last week. Fred approves the copy and the list; FOIA sends after D4 passes, so every link works. Expected: Sent shows one message to each listed person, from the project's address. Undo: none once sent.

## E. After the switch

**E1.** The Publisher App's automatic merge on the first production document, against the real rules. Undo: `PUBLICATION_PAUSED` again (B4's command).

**E2.** The first nightly `stamp.yml` run in `archive` and its merge (by hand until the stamp's self-merge change lands).

**E3. The stranger's verification** (agent of another family than the readers', empty folder, only the public repository links and the `archive` README; D-8). Rebuild both texts of the first stamped production document and check its Bitcoin and Algorand proofs, keeping commands, versions and exit codes. A failure is a defect fixed in the README or the code.

**E4.** `docs/launch-rehearsal.md` complete; `README.md`, `CLAUDE.md`, `AGENTS.md` ("State": the site is public) and `docs/decisions.md` updated.
