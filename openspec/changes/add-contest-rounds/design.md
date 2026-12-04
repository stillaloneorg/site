## Context

Row 32 opens detector contests to volunteers. It builds on row 31 (`add-contest-scorer` in `stillaloneorg/contests`, proposal merged into its base `feat/add-contest-scorer` on 2026-12-02 by Fred; not built), which designs one sealed scorer and one frozen kit (solar M061) for a private proof. This change adds what row 31 leaves out (its "Non-goals (row 32)"): pull-request intake, rounds and their timing, standings, project entries, publication and forwarding candidates for checking. The facts below were read on 2026-12-04 at site `origin/main` a5e41b3 and `contests` `feat/add-contest-scorer` 31c11fe.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `projects` mirrors each registry project's id, kind, state, validated data and commit; states run draft → approved → open ⇄ paused. `validateProject` requires `kit.sha256` (64 lowercase hex) for a contest and refuses `kit` elsewhere; `test_set` with size 0 must have a null fingerprint. | `migrations/0002_registry.sql`, `src/registry/validate.ts` | The page reads title, state and kit fingerprint from `projects`. A contest's registry `test_set` is size 0 and null (D-2). |
| `syncRegistry` walks the first-parent chain of `index` (at most 25 commits a tick), checks each commit came from a pull request Fred merged (`client.approval`), and refuses anything else. `installationToken` mints a token for one named repository of the Publisher App's installation. | `src/registry/sync.ts`, `src/registry/github.ts` | The contest job reuses both (D-7). The App must be granted `contests` once (288.2a). |
| `pointsPerUnit("contest")` is 0; `acceptance("contest", e)` is `now` for `kind: "work"`, `action: "contest"` and a truthy `programHash`. Events kinds include `work` (E2) and `round` (E8); triggers refuse updates, deletes and replacements; `write` in `src/desk/write.ts` is idempotent by `(kind, idem_key)`. | `src/desk/accept.ts`, `migrations/0001_desk.sql`, `src/desk/write.ts` | One E2 per admitted entry and E8 milestones, no ledger row (D-7). |
| `people.github_id` is unique where set; `findAccount` matches it to the GitHub user of a sign-in. | `migrations/0003_accounts_and_sign_in.sql`, `src/accounts/github.ts` | "Your entries" matches a signed-in person's `github_id` to pull request authors, privately (D-8). |
| `/benchmark` draws server SVG charts with a same-origin SVG download (`chartSvg`, `/benchmark/chart/:file`); `/rankings` renders captioned boards with places. | `src/benchmark/page.tsx`, `src/rankings/page.tsx` | Presentation is borrowed; no data is (D-9). |
| `eligiblePath` leaves `/l` and `/pair` out of measurement; decision 146 asks Fred about each parameterised GET. | `src/tracking/consent.tsx` | `/contests` is left out by name (Q8a, D-13). |
| `/docs` lists "Detector contests" as Planned with "Kits, entry rules and closing times will appear when published. Candidates will await human checking." `agents.txt` is `Version: 8` and has no contest text. | `src/pages/docs.tsx:114-116`, `src/agents/agents.txt` | D-11, D-12, Departure 1. |
| Row 31: an entry is one `detect.py` run as `python detect.py DAYDIR OUT.json`; an agent reviews it on the operator's Mac and writes `review.json` with a fixed reason code; `run.py` refuses an entry, review or set not named in `freeze.json`; `result.v1` stays private and only its D-13 subset leaves; D-8's bootstrap replaces the champion only when the lower bound of the paired 95% interval is above 0; the scoring machine has no agent and no credentials (D-10 steps 1, 2); a second operator's offline replay is the reproduction row 32 waits for (D-10 step 9). | row 31 `design.md` D-3, D-5, D-8, D-9, D-10, D-13 | Rounds are built on these interfaces and change none of them. |
| `contests` is private, `allow_forking: false`, `web_commit_signoff_required: false` [measured: GitHub API, 2026-12-04]. Its main branch holds only the skeleton. | GitHub | Rehearsal with collaborators while private; two owner settings before launch (task 9). |
| Row 23 (`add-home-and-work`, proposal merged into its base on 2026-12-04, not built) reserves the science slots for "30, 32" (its D-3) and brings `static-pages/v2/pages.js` with the copy button the mockup reuses. | `origin/feat/add-home-and-work`, `openspec/changes/add-home-and-work/design.md` D-3, D-4 | Home and Work parts wait for row 23 on `main` (D-11). |

## Goals / Non-Goals

Goals: a volunteer finds a contest from Work, reads its kit and rules, enters by pull request from a browser, follows practice and weekly results, and sees standings that trace to committed evidence; no hidden data ever reaches a page, a repository or a log; Fred's weekly work is a fixed runbook with no judgement in it.

Non-goals: any scorer, kit, private preparation or replay (row 31); building the first public kit (Question 1); checking decisions, the checking queue or leads (row 30); a `contests-staging` repository; points, badges or boards for contests (R062, Q5a); project opening and launch rehearsal (rows 29, 34).

Left out to keep the change small: a typed-receipt path for Fred (receipts come only from GitHub data; the prompt's "only for a demonstrated trust gap" has no incident behind it); a webhook; merging entry pull requests; a public JSON of receipts (Fred's freeze reads them with a script, D-4); a second review of an approved entry (row 31's sandbox holds after approval); carrying an entry over to later rounds without a new revision (the drawing enters each revision in one round, D-4).

## Decisions

### D-1. Where each part lives

| Part | Repository | Files |
| --- | --- | --- |
| Kits, scorer, sealed runner | `contests` | row 31: `kits/<kit>/`, `sealed/`, `scorer/` |
| Entry source (never merged) | `contests` pull requests | `entries/<kit>/detect.py`, one file per pull request |
| Round, entry and delivery records | `contests` | `rounds/<project>/round-NNN.json`, `rounds/<project>/entries/<pr>.json`, `rounds/<project>/checking/batch-NNN.json`, `rounds/project-accounts.json` |
| Fred's round tools and their tests | `contests` | `tools/rounds.py` (subcommands `open`, `review`, `practice`, `freeze`, `publish`, `correct`, `batch`), `tools/public.py` (D-13 allowlist and standings), `tests/test_rounds.py`, `docs/round-runbook.md` |
| Receipts, mirror and pages | `site` | `src/contests/` (`sync.ts`, `validate.ts`, `read.ts`, `page.tsx`), `scripts/contest-receipts.ts`, migration, `public/assets/contests/v1/contests.css`, `test/contests.test.ts` |

The tools are Python 3.12 with the standard library only, like row 31's `scorer/validate.py`, so the records are re-checked without NumPy. They run on the operator's Mac (which has Fred's GitHub login) except `practice`, which drives row 31's `run.py` on the scoring machine and writes its result to a USB stick, as row 31's runbook carries review records.

### D-2. The contest records in `contests`

All records are JSON, UTF-8, sorted keys, written only by `tools/rounds.py` and merged by Fred (`contests` golden rules). `tools/public.py` validates each record against a closed schema before it is written; any unknown field, at any depth, refuses the write. The site validates the same schemas on import (D-7).

- **Round file** `rounds/<project>/round-NNN.json` (`round.v1`): `project`, `round`, `kit` (the folder name under `kits/`), `kit_sha256`, `kit_commit`, `scorer_commit`, `close` (UTC instant), `practice_seed` (public integer), `incumbent` (`{"kind": "baseline"}` or `{"kind": "champion", "pr", "revision", "round"}`), `phase` (`open`, `preparing`, `scoring`, `paused`, `empty`, `scored`), `admitted` (list of `{pr, revision, received, author_id, project_entry, entry_sha256}`, set at the freeze), `results` (list of `{pr, revision, official}`), `baseline` and `champion_run` (the incumbent's and the kit baseline's `official` on the same set), `standings` (D-6), `earlier` (commits of earlier publications of this round). `official` is exactly row 31's D-13 subset: `status`, `reason`, `kit`, `kit_sha256`, `scorer_commit`, `entry_sha256`, `review` (`model`, `model_version`), `image` (`trusted`, `entry`), `set_sha256`, `limits`, `units`, `plants`, `recovered`, `candidates`, `set_aside`, `score`, `bins`, `bootstrap` (`conclusion`, `interval`), `measured` (the maxima), `replay` (`agreed`, `pending`, `did_not_agree`).
- **Entry file** `rounds/<project>/entries/<pr>.json` (`entry.v1`): `pr`, `project_entry` (true only when the pull request's author id is in `rounds/project-accounts.json`), and `revisions`, each `{revision, entry_sha256, review: {verdict, reason, model, model_version}, practice: {status, score, reason}}` with `practice.status` one of `running`, `scored`, `invalid`, `timeout`, `limit`, `waiting`. No free text, no note, no log line.
- **Delivery file** `rounds/<project>/checking/batch-NNN.json` (`batch.v1`): `program` (`{pr, revision}`), `source` (the public real-data source and release, as the kit names it), `candidates` (count), `sent`, `acknowledged`, `run` (`scorer_commit`, `image`). Counts only (D-10).
- **`rounds/project-accounts.json`**: the numeric GitHub user ids of the project's own accounts (decisions 58, 199). Fred edits it; it is an account matter.
- **Registry**: a contest project in `index` keeps `test_set` at size 0 and `sha256` null; each round's set fingerprint is in its round file, and the set itself in no repository (invariant 5). Its `kit.sha256` must equal the round file's `kit_sha256` and the kit's `MANIFEST` digest (row 31 D-2).

What a public kit supplies, beyond row 31's `kit.json` (each public kit arrives as its own approved kit change, Question 1): `summary` (the header line, for example "Short bursts hidden in telescope recordings"), `match_rule_text` (one sentence), `bin_labels` (one label per bin), `entry` (the entry path `entries/<kit>/detect.py`) and the practice loader with its injection tool. The page shows these words as the kit gives them.

### D-3. Receipts, withdrawals and authors from pull request data

The contest job (D-7) reads `contests` pull requests only while at least one registry project of kind `contest` is `open` and has an imported round file. Otherwise it makes no GitHub call.

- **Each active minute:** one token for `contests` (`installationToken`, contents and pull requests read), then `GET /repos/stillaloneorg/contests/pulls?state=all&sort=updated&direction=desc&per_page=100`, read until the first pull request whose `updated_at` is not newer than the newest one already seen.
- **A revision** is a pull request's head commit. For a head not seen before, one `GET …/pulls/{n}/files`: the revision is an entry to project P only when its only changed file is `entries/<kit>/detect.py` and `<kit>` is the kit of P's latest round file, P being `open`. Anything else is not recorded; `CONTRIBUTING.md` and the pull request template say one file only. A paused project's pull requests are not read, so a paused project takes no entries.
- **Receipt time** is the pull request's `updated_at` as returned on the first read that shows that head. GitHub sets it, it is never later than our read, and a push moves it, so it proves the head was there by then (task 1.1 checks this on GitHub before anything else is built; if it does not hold, the receipt is the read's own time). Neither the author's commit time nor a later head proves receipt.
- **Withdrawal** is the author closing the pull request unmerged; its time is GitHub's `closed_at`. A withdrawal at or after the close leaves a frozen revision entered.
- **Author** is the pull request's user id, shown by its current login. A rename moves nothing. GitHub's deleted-user placeholder shows "Deleted GitHub account". Commit authors and typed handles are never used.

Kept in two tables: `contest_prs` (one row per entry pull request: project, author id and login, `closed_at`, `merged`, `updated_at`) and `contest_revisions` (one row per revision: pull request, revision, `received_at`, `observed_at`). Both are refreshed by the job; rows are never deleted.

### D-4. The weekly round

- **Open.** Fred runs `tools/rounds.py open`: it checks the registry project is `open`, the kit's `MANIFEST` digest equals `kit.sha256` in the registry, and the scorer commit and incumbent exist; it writes the round file with the close (Sunday 23:59 UTC by default, 288.4a Q1a) and opens the pull request; Fred merges it. The close is announced before intake for that round. Intake needs no Still Alone account; entering needs a GitHub account (decision 188).
- **Which round a revision belongs to.** Round n's window runs from round n−1's close (exclusive) to round n's close (inclusive). A revision belongs to the round whose window holds its receipt time. A revision received after the latest round's close waits for the next round file; the page says "Received after close · This revision can enter a later open round."
- **Close.** At the close the page shows "Closed to entries" from the clock, whether or not Fred is there. Reviews of revisions received in time are finished after the close.
- **Freeze.** Fred runs `node scripts/contest-receipts.ts production <project> <round>` from his site checkout (it prints the round's receipts from the production database through `wrangler d1 execute --remote`, as `scripts/pool.ts` reads it), then `tools/rounds.py freeze`. For each pull request in the window, the frozen revision is its last revision received strictly before the close, provided the pull request was not withdrawn before the close, that revision was not frozen in an earlier round, its review is `approved` for exactly its bytes, and its head commit carries a `Signed-off-by:` line (Departure 2). The freeze writes `admitted` with each receipt time and moves the phase to `preparing`. A pull request may enter later rounds only with a new revision.
- **Empty round.** With no admitted entry the phase becomes `empty` and no set is drawn. "Closed with no entries" if nothing was received in the window, otherwise "No entries qualified for this round."
- **Scoring.** Fred follows row 31's runbook with the frozen entries, the incumbent and the kit baseline (the kit's `incumbent/`) on one fresh set: freeze, draw, run, score, replay. The phase moves to `scoring` when the draw is done (one merge). The round size is the kit's (Question 2).
- **Pause.** A registry pause hides the entry action and stops intake ("Intake paused"). A missing operator or machine (decision 52) sets the phase `paused` ("Scoring paused"); it resumes the same freeze and close.
- **Publication.** After Fred's replay agrees and row 31's independent replay is recorded, `tools/rounds.py publish` writes each result's D-13 subset, the baseline and incumbent results, the standings (D-6) and phase `scored`. A replay that did not agree blocks publication of new standings. A correction is a new commit of the same round file with the earlier commit added to `earlier`; the page links both ("Corrected result", "Earlier publication").
- **Entry pull requests are never merged.** Fred closes one only when its author asks or it was frozen and has had no new revision for four weeks [design value], with a comment linking its round.

### D-5. Review and practice (288.3a)

- **On receipt** Fred runs `tools/rounds.py review <pr>`: it fetches the revision's `detect.py` and the public kit into a folder, and row 31's review agent (D-3 there) reads them confined to that folder and writes `review.json`. The tool copies verdict, reason code, model and version into the entry file. Fred carries the entry and its record to the scoring machine (row 31's bundle) and runs `tools/rounds.py practice`, which builds the practice set from the kit's practice loader with plants placed by the kit's injection tool at the round file's public `practice_seed`, runs row 31's `run.py` and `score.py` on it, and writes the result. Practice plants are public and reproducible; they are not hold-out data. The entry file records `running` when Fred starts the run (merged with the review) and the outcome after.
- **Page wording** from the entry file: no review yet → "Received · Waiting for review."; review `refused` → "Review refused", the reason's fixed phrase, "Update the file in your pull request to request another review."; approved and no practice → "Practice queued"; `running` → "Practice running"; `scored` → "Practice score {score}" (a zero or negative score is shown as a number); `invalid`, `timeout`, `limit` → "Invalid output", "Timed out", "Limit reached" with "No score"; `waiting` → "Waiting for the operator" with "You do not need to send the file again."; a newer head with no review → "Revision changed · This revision needs a new review.", the older result kept under "Earlier revisions".
- **Reason phrases** (row 31 D-3 codes): `embedded_data` "Embedded data", `obfuscation` "Hidden or disguised code", `network` "Network access", `file_access` "File access outside the allowed folders", `processes` "Extra processes", `resources` "Resource use", `interface` "Program interface". Operator-side codes of `run.py`: `changed_after_review` "The file changed after review.", `not_approved` "Approval could not be verified.", `not_frozen` "The frozen inputs could not be verified.", `limit_unavailable` and `private_mounted` "The runner is unavailable.". A `limit` outcome appends the limit's kit label (for example "Memory"). An unknown code shows "Result unavailable." Review notes never leave the operator's Mac.

### D-6. Official results and standings

Computed once by `tools/public.py` from the round's `results` and written into the round file; the site and Work read only that (one source, invariant 2).

- **Ranked**: admitted entries that are not project entries, with status `scored`, ordered by published `score` descending, negative scores included. Equal published scores share a place and the next place skips (1, 1, 3); order inside a tie is by pull request number and carries no meaning (Q4a). Scores are shown with one decimal; when two different scores would show the same, both show as many decimals as tell them apart, at most four.
- **Project entries** are scored and listed under "Project entries" as "Project entry · unranked", never numbered, charted or made champion (decisions 58, 199). The kit baseline is listed there too, unranked.
- **Champion** (row 31 D-8, Q4a): the round's incumbent is the previous champion, or the kit's incumbent until a volunteer has beaten it. Each ranked challenger's `bootstrap.conclusion` is against that incumbent on the same set. Among challengers whose conclusion is `replaces`, the one with the highest unique score becomes champion ("New champion", "Previous champion" or "Kit baseline"); if the highest are tied, the champion is retained ("Qualifying challengers tied."); with challengers and no `replaces`, retained ("Challenger did not show a clear improvement."); with no ranked challenger, retained ("No qualifying challenger."); with no bootstrap, "No comparison available.". "Difference from the program to beat · Range {lower} to {upper}" shows the interval of the new champion, or of the top challenger when it is unique. An empty or failed round names no champion and keeps the last.
- **Past rounds** stay readable by their round files at their commits, grouped under "Scored with kit {kit fingerprint}. Scores compare only within one kit." Scores are never compared across kits.
- "Contest entries earn no site points or badges." (Q5a, R062).

### D-7. The contest job and the mirror

- **The job** `contests` runs in the minute case after the registry sync (`runJob`). Idle (no `open` contest project, no round file mirrored): one indexed query and no GitHub call. Otherwise: receipts (D-3); then the head of `contests` `main`; when it moved, the same first-parent walk and approval check as `syncRegistry` (`firstParents` exported, `registryClient` given the repository), reading only changed paths under `rounds/`. Each changed record is validated (D-2 schemas, the round file's project and kit against the registry, numbers finite, strings within fixed lengths); an invalid record is refused, logged by code only, and the last valid copy stays. `job_runs.last_success` is the page's "Updated" time.
- **Tables** (one migration, the next free number): `contest_rounds` (`project`, `round`, `phase`, `close`, `kit_sha256`, `data` JSON, `commit`, `imported_at`; primary key `project, round`), `contest_entries` (`project`, `pr`, `data`, `commit`), `contest_batches` (`project`, `batch`, `data`, `commit`), `contest_prs`, `contest_revisions` (D-3), `contest_cursor` (`commit`, `synced_at`, `pulls_seen_at`). Indexes: `contest_revisions(pr, received_at)`, `contest_prs(author_id, project)`, `contest_prs(project, updated_at)`. All are added to `src/desk/export.ts` `tables` before the tables they reference.
- **Events**: when a round file is first mirrored, E8 `round`/`opened`; when its `admitted` list appears, one E2 per admitted entry (`kind` `work`, `action` `contest`, `person` the matched person if any, `ref` the revision, `detail` `{programHash: entry_sha256, project, round, pr, author_id}`, accepted by `acceptance("contest", …)` at rate 0, no ledger row) and E8 `frozen`; on `scored` or `empty`, E8 `published`; on a correction, E8 `corrected`. Idempotency keys `contest:<project>:<round>:<action>` and `contest:<project>:<round>:<pr>`; a missed milestone is written on the next import; nothing is updated or deleted.
- **Staging** reads no repository: `contestRepository("staging")` is null, the job stays idle, and staging shows committed fixtures only in the gallery (invariant 9). Production reads `stillaloneorg/contests`.

### D-8. Who entered, and "Your entries"

- Ownership comes from the pull request's author id (D-3). A signed-in person whose `people.github_id` equals an author id sees "Your entries" for those pull requests; the match is a query on the session's person, never shown, never stored in a record, never sent. Email-only accounts have no match ("This account has no verified match to a GitHub author.").
- `?author=<GitHub user id>` shows "Entries by @{login}" for any author with an entry in this contest; an id with none is ignored. Ten rows a page, newest first, "Older entries" / "Newer entries".
- The section is marked `data-private` when it shows a signed-in person's own entries (as `src/dashboard/page.tsx` does). Every response of `/contests/…` sets its own `Cache-Control`: `private, no-cache` signed out, `private, no-store` signed in. Public reads are kept per Worker for 60 seconds, keyed by the mirror's commit, as `readBoards` keeps the boards.

### D-9. The contest page `/contests/<project>`

- **Route** `GET /contests/:project`, project id `[a-z0-9-]+`. A registry project of kind `contest` in state `approved`, `open` or `paused` renders; anything else gets the shared 404 (`notFoundHandler`). `?round=N` shows a past round's standings with "Back to current round"; `?author=` as D-8. `GET /contests/:project/chart/round-NNN.svg` returns the drawn chart as an attachment, as `/benchmark/chart/:file` does.
- **Layout A, as drawn**, top to bottom: breadcrumb "Work › {title}"; header (row 23's drawing for the project where one exists, "Science · Detector contest", the registry title, the kit's `summary`); round strip (phase tag, "Round {round}", close, one next-step line, one action, "Entries received", "Entries admitted" once frozen, "Updated"); Standings (only when the current round is scored: champion line, board "Current round", project entries, the chart "Official score" with "Save as image"); Entries; Your entries; Candidates for checking (its own section, mockup Q6b); Past rounds; How to enter; Kit and rules. Before the first round opens, Entries is left out, as drawn.
- **States** (pages file "Contest and round"): A registry `approved`, or `open` with no round file → "Not open yet", "Opening date pending." (or the close if announced), "This contest is waiting to open.", "Read the rules"; B to D `open` within the window → "Open for entries" with "Enter on GitHub" and "You need a GitHub account to enter."; E after the close → "Closed to entries" with "Preparing the round" (phases `open` and `preparing`) or "Scoring in progress" (`scoring`); F registry `paused` → "Intake paused", phase `paused` → "Scoring paused", both "Waiting for the operator."; G `empty`; H `scored` → "Round scored", the champion line, "See standings"; I a failed read or a kit that differs from the registry → "Round information is unavailable." / "Kit information is unavailable." / "The published kit does not match the approved kit.", the entry action disabled, the last scored round linked; J the shared 404.
- **No script of its own.** Entry rows open with `<details>` (the drawn chevron on the summary). The chart is drawn on the server twice, at a wide and a phone width with the drawn label and tick rules, and CSS shows the one that fits. The copy button reuses row 23's `static-pages/v2/pages.js` (the drawn tick and "Copied" for two seconds); without scripts the line stays selectable and the button stays hidden.
- **Links**: "Enter on GitHub" opens GitHub's new-file page for `entries/<kit>/detect.py` on `contests`, which makes the copy and the pull request in the browser; "Open the contest repository", "Read the rules", "Practice data", "Injection tool", "Scoring code", "Kit baseline" / "Current champion", "View round record", "Published result", "View pull request" and "View revision" open the files or commits on GitHub at the pinned commits.
- **Figures**: kit fingerprint and set and program fingerprints as their first 12 hex characters; scorer commit as its first 7; limits with units from `kit.json`; bins labelled from the kit and counted from `official.bins`. Failed figures show "—" with the drawn explanation, never 0.

### D-10. Candidates for checking (Q7a)

Only the champion runs on a rights-cleared real-data batch Fred authorises, outside Cloudflare, with row 31's sealed runner (no plants, no key). `tools/rounds.py batch` writes the delivery file with counts. The section shows "No run on real data yet." with no file, "No candidates found in this run." with zero candidates, "Waiting for the checking queue." while candidates wait, "{sent} sent · {waiting} waiting" when some are acknowledged, "To be checked · {count} sent for checking" when all are, and "Checking hand-off unavailable." on a failed read. "Awaiting delivery" and "Sent for checking" come from the file; a count with no producer shows "—". No hidden-set figure is ever shown here, and nothing here is a lead or a check (decision 53, R081).

Row 30's intake does not exist and its shape is not approved (A-3). Until it is, every real candidate stays in the private run folder and on the drive, and the file says `sent: 0`. Sending, acknowledgement and duplicate-free retries are connected in the first change after row 30's intake is approved; this change builds only the record and the section.

### D-11. Home, Work and Docs

- **Home and Work** (once row 23 is on `main`): the contest parts of row 23's "30, 32" slots, as round three draws them (`13-design/round3-row23/home.html`, `work.html`; the expanded preview of `13-design/round2/work.html`), with the pages file's words: atlas markers only where row 23 has a drawn position; Science shelf cards (title, kind, phase, entry count); the science rows of "Where the work is" (title, unit, phase, close, link); Work's Science column rows, the phone switch's open count and the count line; the expanded row ("How a round works", "Standings · top three detectors", "More programs share this place" linked to the tie, "See all standings", "Enter the contest" / "View contest"). Open looks (a) on both (288.4a). The sky ticket, "Sky candidates checked", Before and after, the explanations chart and Side track stay row 30's (R018: a contest never supplies a desk job). A slot shared with row 30 shows what each landed producer gives; counts say only what is verified. Until row 23 lands, these parts live in the staging gallery.
- **Docs**, the "Detector contests" item, four states from the registry and the mirror: A "Planned" with the built sentence changed as Departure 1; B "Submit a detector program by pull request. The kit explains how to prepare the file. Practice scores are separate from weekly standings." with "Find a contest on Work"; C "No contest is taking entries now." with "View contests on Work"; D "Contest openings could not be read." with "View Work".

### D-12. Agent instructions

A dry "Detector contests" section in `src/agents/agents.txt` (R084), `Version:` raised by one and the paste-line test updated: a contest takes a program, not a reading; prepare one `detect.py` to the linked kit's contract, with no data, network, installs or other files; give the person the file and the browser steps ("Enter on GitHub", paste, sign off in their own name, open the pull request); the person who signs off is the entrant; follow the pull request and the contest page for review, practice and weekly results; to change the program, update the same file in the same pull request; the desk at `/desk/*` has no contest jobs. Existing protections are unchanged.

### D-13. Measurement (Q8a)

`/contests` is added to the left-out paths in `eligiblePath`. Nothing is measured on contest pages and no notice is shown; `test/tracking.test.ts` lists the route.

### D-14. What does not change

Row 31's files and interfaces; `accept.ts` and every rate; boards, profiles and badges; the desk and `/desk/*`; existing migrations; the registry validator's rules.

## Agent-first (P184)

Fred's rule, 2026-12-04: "it must be a strong rule for us that everything we do must be agent-first, human time will be super limited (if any) and the archives and work are huge, we must try to fix everything with agents even if it means having more runs, disputes that can only be settled by Fable/Astra level models, etc, this applies to everything in the site, humans must be absolutely last resort when models cant agree or cant be fully trusted".

| Step | Who | Why |
| --- | --- | --- |
| Receipt, withdrawal, author | GitHub data, read by the job | No person types or checks a receipt; the prompt's typed-receipt path is not built. |
| Entry review | Row 31's review agent | Fred starts it and carries its record; he makes no judgement. A refusal is fixed by the entrant with a new revision. |
| Practice, official run, scoring, replay, standings | Mechanical runs and fixed rules | The scoring machine has no agent by row 31's design (D-10 step 2), so no agent ever holds the hidden set (invariant 5); Fred operates it and judges nothing. |
| Independent replay | A second operator Fred authorises (row 31 D-10 step 9) | A rerun, not a judgement; it stays a person because a copy of the private drive goes only to someone Fred authorises (invariant 5). Not changed here. |
| Candidates found on real data | Row 30's agents first (287.4a) | A person sees one only when row 30's third agent disagrees with both judges or cannot tell. |
| Opening a contest, its kit and gate | Fred | Decision 150 and the repositories' golden rules keep every project's approval and every merge to `main` his. |
| Project accounts and project marks | Fred | An account matter. |

Visible words that change with this rule: Departure 1.

## Departures from the approved mockup

The mockup's design fixtures (title, kit line, match rule, limits, bins, handles, numbers, fingerprints, dates, the refusal reason) are replaced by live values of the same shape and are not listed. For each departure: **(a)** build as drawn, **(b)** the departure. Nothing of a departure is built without Fred's yes.

1. **Who checks candidates (Docs, agent-first).** Built and in the pages file: "Candidates will await human checking." (b) "Candidates will be checked by agents, and by a person only when the agents cannot agree." Why: P184 and row 30's 287.4a. Suggested: (b).
2. **A missing sign-off.** Drawn: the seven review reasons. (b) An eighth reason, "Missing sign-off", shown like the others with "Update the file in your pull request to request another review.", when the frozen revision's commit has no `Signed-off-by:` line. (a) The rules ask for a sign-off and nothing checks it. Why: decision 207 asks for the responsible person's sign-off on every contribution, and once Fred turns on GitHub's web sign-off setting a browser entrant gets it without typing. Suggested: (b).

## States and parts the mockup does not draw

Each is built in a drawn layout with the pages file's words; Fred sees them at the build's screenshot check (P149).

- **Round strip:** "Preparing the round"; "Scoring paused" (mockup question 8a: the paused layout, one word changed); "Closed with no entries"; "Kit information is unavailable."; "The published kit does not match the approved kit.".
- **Entries:** "Limit reached" with its limit label; "Waiting for the operator" with "You do not need to send the file again."; "Result unavailable."; the operator-side reasons of D-5; "Received after close" as a row of its own.
- **Standings:** "Only project entries scored this round."; "No qualifying challenger."; "No comparison available."; "Standings unavailable." / "Evidence unavailable."; a past round opened with "View this round" and "Back to current round".
- **Your entries:** "This account has no verified match to a GitHub author." with "You can still find your entry through its pull request."; "Entry history is unavailable."; "Newer entries".
- **Candidates for checking:** "No candidates found in this run."; "{sent} sent · {waiting} waiting".
- **Home, Work and Docs** (D-11): the round-three frames with the pages file's words; the Docs states A to D.

## Ease of use first, efficiency second (P123)

Reading a contest, its kit, rules, entries and standings needs no account. Entering needs only a GitHub account and a browser: "Enter on GitHub" makes the copy and the pull request, the person pastes one file and signs off; no Git command, install, desk pairing or subscription. Their own agent can write the program from one copied line. Results arrive on the page and the pull request with nothing to send again. Efficiency: one imported release serves every reader; an idle minute costs one query and no GitHub call; an active minute costs three GitHub calls; the page reads a handful of indexed rows, kept for 60 seconds.

## Performance (P21)

- Targets: mobile p75 LCP ≤ 2.5 s (aim 1.5 s), INP ≤ 200 ms, CLS ≤ 0.1, Lighthouse mobile ≥ 95 (`14-panel/comum-executoras.md`, site-shell spec).
- Server HTML with ordinary links, `<details>` and captioned tables. No contest script; the only script is row 23's shared `pages.js` v2 for the copy button, deferred. `contests.css` about 12 KB raw and 3 KB gzip [estimated: the mockup's contest rules without Work's shell rules]. No new font, no preload, no third-party request.
- HTML about 25 to 45 KB raw with ten entries and two past rounds, of which the two inline chart drawings take about 6 KB and the header drawing what row 23 measures for it [estimated: the mockup's rendered page without its review bar]. Each further entry adds about 1.5 KB raw, each past round about 0.3 KB [estimated]. If the header drawing pushes the page over the budget, it is served as a versioned same-origin SVG file with explicit dimensions.
- Database per view: the project row, the current round row, the past rounds' summary columns, the round's pull requests and revisions, its entry rows, and for a signed-in person one indexed lookup by author id; `EXPLAIN QUERY PLAN` shows index use and no scan of all receipts.
- Before the build's pull request: Lighthouse mobile on staging for the gallery's contest states and, once row 23 is on `main`, Home and Work, both themes, with and without scripts.

## Expected cost

All $0 in new services (P155):

- GitHub: an idle minute none; an active minute one token, one head read and one pull request list, plus one files read per new revision and the import reads on a merge: about 130,000 requests a month while a contest is open [estimated: three a minute], within the installation's hourly limit and free.
- Cloudflare: D1 reads about 50 to 300 rows a view [estimated], writes only on change; inside the included allowances at launch size [estimated: `docs/d1-size-and-cost.md`]. No new binding, bucket, key or secret.
- Fred's time (288.3a): about 10 to 15 minutes hands-on per entry (review, transfer, practice) and 20 to 30 minutes per week (freeze, draw, oversee scoring and replay, publish) [estimated: prompt Q3]. Machine time per round about 3.5 to 5 hours for 20 units with replay, plus 1 to 1.6 hours per further entry [estimated: row 31 D-14, not measured on the scoring machine]. Power for 5 to 20 hours a week of a 2012 laptop is under 1.5 kWh [estimated: 30 to 60 W under load].
- The build writes `docs/contest-rounds-cost.md` with the measured figures.

## Risks

- If GitHub does not move `updated_at` on every push to a fork's pull request, receipt falls back to our read's time (task 1.1); a revision pushed in the last minute before the close may then be received after it.
- A reader outage over the close followed by a comment on the pull request after the close moves `updated_at` past the close, and that revision is late. Rare and recoverable with the next round.
- A pull request closed and reopened before the close counts as not withdrawn.
- A pull request that changes more than the one entry file is not recorded; the template and `CONTRIBUTING.md` say so.
- The 2012 scoring machine is slow (row 31 D-14): many entries in one week lengthen "Scoring in progress"; the page says so and nothing is lost.
- `contests` stays private until launch (decisions 213, 214), so its links do not open for visitors before then; no contest page is reachable before a contest opens.

## Rollback

Close the unapproved proposal. At build: pause the registry project (intake stops), or set the round `paused`; keep pull requests, frozen evidence and pending batches; the page serves the last valid records and the paused or gap state. A wrong publication is corrected by a new commit of the round file; events are never rewritten or deleted, and no scored set is replaced.

## Assumptions

- A-1. Row 31 is built as designed (D-1, D-3, D-5, D-8, D-9, D-13): `run.py` with an entry, its review record and a packed set; `review.json` with a fixed reason code; `result.v1` and its D-13 subset. Where its merged code differs, this build follows the code.
- A-2. Row 23 is on `main` before this build's pull request: its Home and Work modules carry the slots of its D-3, and `static-pages/v2/pages.js` the copy button. If not, the Home and Work parts stay in the gallery and the copy button stays hidden until it lands.
- A-3. Row 30 (`add-checking-engine`, proposal being written) owns the checking queue; no route, schema, key or timing of it is assumed (D-10).
- A-4. The brief that launched this proposal said row 31 had no proposal yet; `stillaloneorg/contests` pull request 1 (row 31's proposal) was merged into `feat/add-contest-scorer` by Fred on 2026-12-02, and this design builds on that text.
- A-5. Fred adds `contests` to the Publisher App's installation (288.2a); the contest job mints its own token for that one repository.
- A-6. The first public kit arrives as its own approved kit change carrying D-2's words (Question 1).

## Contradictions between sources, and how each ends

- Row 23 D-3 gives the sky ticket, the checked counter and other science frames to "30, 32"; R018 says a contest never supplies a desk job: row 32 fills only the contest parts (D-11).
- The prompt lets Fred type receipts for a demonstrated trust gap; P184 and the simplicity rule: not built (receipts are GitHub data).
- Prompt Q3 (a) says "Fred reviews on receipt"; under P184 and row 31 D-3 the review is the agent's, and Fred starts it.
- Row 31 says practice days carry no plants; the prompt asks for practice on public reproducible injections: practice sets add plants with the kit's own injection tool at a public seed, for practice only (D-5).
- The pages file's first checking look is the strip; the owner took the mockup's suggestion, its own section (mockup question 6b).
- The mockup's "In review" entry state draws the sheet's "Practice queued" row; the owner took (a): no separate "In review" words (mockup question 9a).
- Row 31 leaves round size to row 32, and no measurement sets it: Question 2.

## Questions for Fred

1. **Which change builds the first public kit, and when?** Row 31 builds only the solar proof kit, and solar opens as a checking project, so no contest can take entries until a second kit exists. Radio pulses (M072) is the first public contest you chose (288.4a, Q2a). (a) Its own kit change in `contests`, written and reviewed like row 31 (prompt, proposal, build), right after this proposal is approved and before the launch rehearsal; it needs your rights check of the M072 data and about 3.5 to 5 machine hours to calibrate on the scoring machine [estimated: row 31 D-14]; no money. (b) Launch with no contest open; start the kit after launch; nothing extra before launch, and the Science column shows "No detector contests are open yet." at launch. Suggested: (a), so the contest page has a contest at launch.
2. **How is a round's size set?** Round size decides how reliably a round tells programs apart and how many machine hours it takes; nothing has measured it (row 31 D-12 left it here). (a) Each kit change measures it on its practice data with the bootstrap of row 31 D-8 and fixes it in `kit.json`; the round file copies it; no extra work beyond the kit change. (b) Start every kit at 20 units, the proof's size: about 1 to 1.6 machine hours per program per round [estimated: row 31 D-14], with rounds that often cannot tell close programs apart. Suggested: (a), a measured number.

## Answers

Fred answered this row's questions on 2026-12-04 (P183, "288.1a 288.2a 288.3a 288.4a"). 288.4 covered the prompt's bundled defaults; the integrator's brief records that every question of the prompt and of the mockup report takes its suggested option. Quoted in full:

- **Layout (288.1a, mockup question 1):** "(a) Round first": the phase, close and action in one strip at the top.
- **Results to the site (288.2a, prompt Q6):** "(a) Fred adds `contests` to the existing Publisher App once (cf. P174, 277.3b). Each production minute use `installationToken` in `src/registry/github.ts` as for `index`, scoped to `contests` with read-only contents and PR access. Visitors see updates. No new key or binding. $0 setup [estimated: existing App]. Allow 43,200 head checks/30 days [estimated: one/minute], plus token requests, changed files and writes. Fred verifies allowances." Built as D-3 and D-7.
- **Practice (288.3a, prompt Q3):** "(a) Fred reviews on receipt and starts approved practice immediately on his machine. Entrants watch the queue. Added service fees $0 [estimated: existing host/subscription]. Fred approves the measured load." Built as D-5, with the review done by row 31's agent (P184).
- **Weekly close (Q1):** "(a) Sunday at 23:59 UTC [estimated: R080 recommendation]. Fred publishes each close; entrants submit before it." D-4.
- **First public kit (Q2):** "(a) Start with radio pulses (M072), then open each kit as Fred approves it [estimated: contest-engine shortlist after solar]. Fred qualifies one public kit first. Entrants can use it while others wait." Who builds it: Question 1.
- **Shared places and champion (Q4):** "(a) Equal published scores share a place; skip occupied places. Use PR order only for display. Compare qualifying volunteers with the same starting incumbent. Highest unique score among bootstrap winners succeeds; tied winners leave champion unchanged. Fred runs one baseline per set [estimated: common incumbent]; no extra entrant work." D-6.
- **Points (Q5):** "(a) Keep the zero rate [measured: site src/desk/accept.ts]. R062 excludes badges and volunteer boards. No extra entrant or operator work." D-6, D-7.
- **Real-data workload (Q7):** "(a) Fred runs the incumbent champion on an authorised batch. One pass per unit [estimated: champion alone]. Entrants do nothing; checkers receive deduplicated candidates. For 100 solar-like units allow 4.8–8.1 machine hours [estimated: 58 s/unit in pilot 2 × D-14 slowdown of 3–5; excludes fetch/replay]. Measure bytes, power and checking time before scaling." D-10.
- **Measurement (Q8):** "(a) Exclude the route by name. Nothing is sent. Nobody has to act." D-13.
- **Mockup questions 2 to 14**, suggestions taken: 2a phase and close together above the rules; 3a two labelled result columns, expand for reason; 4a table first, chart below; 5a history after standings, linked near How to enter; 6b checking as its own section; 7a route left out of measurement; 8a "Scoring paused" is the paused layout with one word changed; 9a no separate "In review" words; 10a the close shown once, in the strip; 11a a retained champion in the champion line, not as a board row; 12a the kit baseline in the champion line and the chart, and as an unranked row; 13b the project's real account handle once it exists; 14a the header is the shell's.
- **Home and Work open looks** (mockup report, "Not redrawn"): (a) on both. D-11.

## Review notes

To be filled after the draft reviews.
