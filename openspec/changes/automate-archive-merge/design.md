## Context

Facts read on `main` at `922bb2d` (2026-12-04):

| Fact | Where |
| --- | --- |
| The minute case runs `publish(env, at)` after the registry sync, as `runJob(env.DB, "publication", …)`; a failure is one fixed line in the log and a fixed note in `job_runs` (R8). | `src/index.tsx` (row 05 block), `src/desk/jobs.ts` |
| Each tick reads at most 10 rows in `opening` or `open`, oldest `checked_at` first, sets each row's `checked_at` before working on it, then makes at most one creation. | `publish` in `src/desk/publication.ts` |
| `inspect(row)` on an `open` row: `GET pulls/<n>`; open and still publishable → nothing; open and not publishable → close, `withdrawn`; closed → `closed`; merged → base must be this archive's `main` and `head.sha` the row's `head`, the landed tree's blobs must equal the row's `files`, then the guarded E6 batch (`finish`). | `inspect`, `finish` |
| The row's `head` is the commit the job created (or the existing branch's commit when the ref already existed, or the head of a pull request found by branch name on recovery). | `create`, `open`, `recover` |
| The archive token asks for `contents: write, pull_requests: write` on the environment's archive only; `installationToken` takes `{ contents, pull_requests? }`. | `archiveClient`, `src/registry/github.ts` |
| The Publisher App (`still-alone-publisher`, app 6007780, installation 187843965, selected repositories) has `contents: write`, `metadata: read`, `pull_requests: write`. | [measured: `gh api orgs/stillaloneorg/installations`, 2026-12-04] |
| Both archives are private, `allow_auto_merge: false`, `allow_merge_commit: true`, `delete_branch_on_merge: true`. | [measured: `gh api repos/stillaloneorg/<archive>`, 2026-12-04] |
| The archive's workflow is named "Verify archive" (`.github/workflows/verify.yml`), runs on `pull_request` to `main` only, has one job `verify`, `contents: read`, no secret, and runs the base commit's `scripts/verify.ts` on every document the pull request touches. | [measured: `archive-staging` `main` 5a4640f; `archive` `main` d0c07e2] |
| `DESK_PAUSED` (any non-empty value) refuses only `POST /desk/ask`; Status and the Dashboard say so. | `src/desk/safeguards.ts`, `src/pages/status.tsx`, `src/dashboard/page.tsx` |
| No page, email or agent instruction names who merges a document pull request. | `git grep -i "merge\|pull request"` over `src/pages`, `src/dashboard`, `src/agents/agents.txt`, `src/design`, `src/analytics`, `src/benchmark`, `src/rankings`, `src/desk/review.tsx`, `src/desk/flags.tsx`, `src/accounts` |

Fred's orders: P197 (no hand merge of document pull requests), P198 "305a" (the job merges its own pull request once the verifier passes; one pull request and one commit per document stay; a pause switch stops it), P184 (agent-first), P155 (any extra cost needs his approval), P123 (ease of use first, efficiency second).

## Goals / Non-Goals

Goals: the job merges exactly the commit it wrote, only after the archive's verifier passed on that commit, at most one merge a tick; one switch stops it; everything after the merge stays as row 13 built it.

Non-goals (each a possible later change, nothing built): landing documents in batches without pull requests; a third agent reviewing publication; per-document Algorand records; merging the nightly stamp pull request (Question 1); GitHub's own auto-merge.

## Decisions

### D-1. Where the merge sits

In `inspect`, after `GET pulls/<n>` and the existing "open and still publishable" test, the branch that today returns does this instead, in order, stopping at the first that fails:

1. **Not paused** (D-3) and **no merge yet this tick** (a tick-wide `mergeUsed`, like `creationUsed`). Else return, as today. One merge a tick keeps merges as spaced as creations and avoids GitHub's "base branch was modified" refusal that back-to-back merges invite.
2. **The pull request is the job's, unchanged:** `pull.head.sha === row.head`; `pull.head.ref` is the row's `branch` in this archive (`pull.head.repo.full_name`); `pull.base.repo.full_name` is this archive and `pull.base.ref` is `main`. Else the note `Archive head moved` (D-4); never merged. All from the reply already read; `Pull` and `parsePull` gain `head.ref` and `head.repo.full_name`, parsed only on this open branch, so a merged or closed reply still confirms as today. Who opened the pull request is not checked: with the head pinned, the bytes exact (step 4) and the verifier green on that head, a pull request someone opened from the job's branch lands the same bytes.
3. **The verifier passed on this head:** `GET actions/workflows/verify.yml/runs?head_sha=<row.head>&event=pull_request`. The workflow's own endpoint lists only "Verify archive" runs, so no path or name is matched by hand; the workflow runs only on pull requests to `main` (`verify.yml`), so any such run on this head is the same verification. Take the run with the highest `id`. Its `pull_requests` field is not used: GitHub fills it by matching head, not by the pull request that started the run. None, or not `completed` → if the row's `opened_at` is more than 3,600 seconds old, the note `Verify archive missing`, else return quietly. `completed` with any `conclusion` other than `success` → the note `Verify archive failed`. A re-run keeps the run's `id` and reports its latest attempt, so a successful re-run is taken on a later tick [estimated: GitHub's workflow-runs reference, read 2026-12-04; observed on staging, task 3.3].
4. **The head brings exactly the job's files:** `GET compare/main...<row.head>`. It must report `ahead_by` 1, that one commit's `sha` equal to `row.head`, and a file list that holds every path of the row's `files` except `file.yaml` with status `added` and `sha` equal to its stored blob id, `file.yaml` either absent (byte-identical to `main`) or `added`/`modified` with its stored blob id, and nothing else. Else `Archive head moved`. A revision-1 document's `dNNN.*` files are new by construction (row 13 D-1), so an empty or partial diff is refused. This is the check a person's eye did before: a `publish/` branch the job adopted on recovery (row 13 D-5 call 4), or a commit that also touches `.github/` or `scripts/` (for which a green check "proves nothing about documents", archive README), is never merged. It pins the bytes, not the commit's message or author: a commit with the job's exact bytes made by someone else could be merged [accepted: only archive collaborators can push a branch, and they can merge anyway].
5. **Merge:** set `mergeUsed`, then `PUT pulls/<n>/merge` with `merge_method: "merge"`, `sha: row.head` (GitHub refuses with `409` if the head is no longer that commit, and with `405` if the pull request cannot be merged [measured: GitHub REST reference, "Merge a pull request", read 2026-12-04]), `commit_title: "Publish <document id> (revision 1) (#<n>)"` and `commit_message` = the operator's `Signed-off-by:` line (`signOff`, the archive's rule that every commit carries one). A `200` reply ends the row's work for this tick; no D1 write. The call passes `[405, 409]` as `request`'s allowed statuses, so those two come back as numbers: GitHub merged nothing, `mergeUsed` is cleared, so the next verified row may still be merged this tick, and the row then throws `Archive GitHub HTTP <status>` through the existing per-row path. Any other status or a lost reply keeps `mergeUsed` (the merge may have happened) and also fails through the existing path; the row stays `open` and the next tick reads what GitHub did. So a row GitHub keeps refusing never blocks the others, and each row gets at most one merge call a tick.

The next tick finds the pull request merged and runs today's confirmation unchanged: base, head, landed blobs, still publishable, then the one guarded E6 batch. The merge is therefore never counted on the tick that made it, and the E6 is never written without GitHub reporting the merge.

Order of calls is cheapest first: steps 1 and 2 use the reply already read; step 3 is one read per waiting row per tick; step 4 and the merge are made once a document is verified, again only while GitHub refuses.

`PublisherEnvironment` in `publication.ts` gains `PUBLICATION_PAUSED?: string`, as `src/desk/env.d.ts` does for both environments.

### D-2. What can and cannot be merged

- **Only rows of `publications` in `open`**, so only pull requests the job opened or found by its own branch name. A pull request someone else opened from that branch can be adopted by recovery, as today, and merged only with the job's head and exact bytes (steps 2 and 4).
- **Only `row.head`**: GitHub's `sha` parameter makes the merge fail unless the head is that commit, so a push between step 2 and step 5 cannot be merged.
- **Only the job's bytes**: step 4.
- **Only after "Verify archive" succeeded on that commit**: step 3, through the workflow's own runs endpoint, filtered by head and event.
- **Not stopped by a project's pause in the index.** "Still publishable" deliberately leaves out the project's state and the cut (`publication.ts`, "Existing publications survive a cleared cut and a paused project"), so a pull request already open when a project is paused is still merged; under row 13 Fred's click was the gate. `PUBLICATION_PAUSED` stops it.
- **Remaining races, in milliseconds between the reads and the merge** [accepted: each needs a person with write access to the archive, who can merge anything anyway]: the base retargeted, or a re-run started after the success was read. GitHub's merge endpoint pins only the head; pinning the base would need branch protection, which the Free plan does not enforce on private repositories (decision 221).
- **Not while paused**: D-3.
- **Not when the document stopped being publishable**: the existing D1 check runs first on the same tick. A hold that lands between that check and the merge (milliseconds, plus the registry's own minute) lands the text and the next tick records `withdrawn` with `landed`, as today when Fred's merge won that race; the window was up to a minute before.

What the verifier saw: the run checks out the pull request's head commit (`verify.yml`, `ref: …head.sha`) and runs the base commit's `scripts/verify.ts` on every document the pull request touches. The merge commit adds this head's files to a `main` that may have moved; other documents touch other folders (one open pull request per holder file, row 13 D-6), so the document's files land as verified. A person's hand merge to the same folder in between is the remaining case: GitHub then refuses the merge (`405`, a conflict) or the next tick's landed-blob check records `changed` with no E6 [accepted: hand pull requests to document folders are row 18's].

The workflow passes without verifying anything when the base has no `scripts/verify.ts` (its first pull request). The archive patch (D-8) makes that branch fail when the pull request touches any `dNNN.*` or `file.yaml`, so a document pull request can never be green unverified.

### D-3. The pause

One new Worker secret, `PUBLICATION_PAUSED`: any non-empty value pauses, as `DESK_PAUSED` does; declared in `src/desk/env.d.ts` on both environment interfaces; never in `.dev.vars` or `wrangler.jsonc`.

Not `DESK_PAUSED`: that switch stops volunteers' new jobs, and an archive problem must not idle every volunteer, nor a desk pause hold documents that are finished and checked.

`publish` reads the secret once, at the start of the tick. While paused, the job:

- opens no pull request: no claim, no creation, and no recovery of an `opening` row (`recover` is not called, so neither `find` nor `create` runs; only `open` rows go to `inspect`) (on a public archive an open pull request already publishes the text, so the pause must stop text leaving the site);
- merges nothing (D-1 step 1);
- still reads `open` rows: confirms a merge a person made by hand (today's rule), closes the pull request of a document that stopped being publishable, records `closed`. These only bring D1 in line with GitHub.

While paused the tick reads only rows in `open` (not `opening`, so skipped rows do not fill the `LIMIT 10`) and not the candidate; with no `open` row it returns before the registry check and makes no GitHub call, as an idle tick does.

**When it takes effect.** A secret change creates a new Worker version [estimated: Wrangler documentation, as `add-desk-safeguards` D-4]; ticks that started before it run to their end. Each such tick can still make its one creation and one merge, and two may overlap (row 13 D-6, "Overlap"). The pause holds from the first tick that starts on the new version; the operator waits two minutes after `secret put` and then reads the `publication` row of `job_runs` (`last_attempt` newer than the `put`) before treating the archive as still. This is the bound the switch gives [accepted: at most two documents land after the command].

An `opening` row left over a pause longer than an hour stops as `failed`/`github` on the first tick after the pause if its pull request is not found, as any opening row older than an hour does [accepted: only a row claimed in the minute before the pause with a lost reply; the cost note's `DELETE` re-queues it].

No page shows the pause: the operator sets it and `npx wrangler secret list --env <env>` shows it. A forgotten pause is silent (runs `ok`, nothing published) [accepted: the cost note's status query adds the `secret list` line].

### D-4. Waiting, failure and visibility

No new state, column, migration or page. A pull request that waits stays `open` and is read each tick, as today. Three fixed sentences are added to the alternation in `fixedPublicationError`; `inspect` throws the bare sentence and the existing per-row catch in `publish` appends ` (document <k>)`, as row 13's notes do (decision 183), so the outer sanitising pass keeps them:

| Note | When | The pull request |
| --- | --- | --- |
| `Verify archive failed` | the latest verifier run on the job's head finished other than `success` | stays open; merged by the job only if a later run on the same head succeeds (a person re-runs it) |
| `Verify archive missing` | no finished verifier run on the job's head 3,600 s after the claim (the workflow missing on `main`, Actions disabled, a run queued for an hour, or a merge conflict, for which GitHub starts no `pull_request` run) | stays open; merged once a run succeeds |
| `Archive head moved` | step 2 or step 4 of D-1 fails: the head, branch or base differs, or the head does not bring exactly the job's files | stays open and is never merged by the job; a person closes it, or merges it, and today's rule then decides (`changed`, or an E6 if the landed bytes are the candidate's) |

Each note fails the tick's run as row 13's per-row errors do: `firstError` keeps the first, so R8 shows one note a tick; the other rows and the tick's creation go on. A red verifier keeps the run failed for as long as its pull request waits, on purpose: the owner asked that a failed check be shown, and R8 is where publication problems show. `job_runs` and the cost note's status query are where publication state already shows; Status shows neither today and does not start to. No retry storm: the job never re-runs a workflow, a waiting row costs one extra read a tick, and each row gets at most one merge call a tick, with at most one merge a tick.

A failed verifier on a pull request the job opened means one of two things. (i) The site and the archive's verifier disagree about this document (a bug on one side): it needs a developer, not a click; once fixed, re-running the workflow lets the job merge, or close the pull request and clear the row with the cost note's `DELETE`. (ii) The red comes from an earlier document of the same holder file, as the archive README says: a changed `file.yaml` re-verifies the whole folder, and a page held after its document was published fails the page-text check. The job then never merges, and the holder file publishes nothing more until a person either merges on that red check (today's confirmation counts it, since the head and bytes are the job's) or has the held text removed first (row 27) [accepted: it needs a hold after publication, which is rare; the README sentence changes with D-8].

A `405` in R8 is not always a conflict: an overlapping tick merging the same row (the `checked_at` update is not a lock), or GitHub's "base branch was modified" just after the previous merge moved `main`, also answer `405` and heal on the next tick [accepted].

### D-5. The App permission and the token

`installationToken`'s `permissions` type becomes `{ contents: "read" | "write"; pull_requests?: "read" | "write"; actions?: "read" }`. Callers: `registryClient` (unchanged, `contents: read, pull_requests: read`), `mirrorStamps` in `src/desk/stamps.ts` (unchanged, `contents: read`), `archiveClient` (now `contents: write, pull_requests: write, actions: read`).

- **Merge** needs the Contents write permission, which the App has [estimated: GitHub's "Permissions required for GitHub Apps" page, the Contents section, read in summary 2026-12-04; confirmed on staging, task 3.3].
- **Reading workflow runs** needs Actions read [estimated: the same page; the row was not read verbatim]. The App lacks it today [measured]. **Owner step (task 1.1):** in the App's settings add the repository permission "Actions: Read-only", then approve the new permission for the organisation's installation; GitHub asks every installation to approve, and the new permission does not apply until it is approved [measured: GitHub, "Modifying a GitHub App registration", read 2026-12-04]. No repository is added: the installation keeps its selected repositories.
- `compare/…` needs Contents read, which `contents: write` includes.

If the deploy comes before the approval, every token request with `actions: read` is refused and the job fails each minute before any claim, as row 13's rollout step 7 describes for a missing selection [estimated: `422`, unmeasured]. Nothing else is touched.

GitHub's own auto-merge is not used: it waits for required checks, which need branch protection, and GitHub's plans page does not say auto-merge is available on private repositories of the Free plan [unverified: GitHub's "githubs-plans" and auto-merge pages read 2026-12-04 name no plan]; both archives have `allow_auto_merge: false` [measured].

### D-6. What does not change

The candidate, the bundle, creation (one a tick), recovery, one open pull request per holder file, closing a no-longer-publishable document's pull request, the confirmation (base, head, landed blobs, still publishable), the E6 `finished` batch and its key, the page marks, the states `opening` … `failed`, `publicationState`, the export, migration `0010`, row 14's nightly stamp and its mirror, the registry gate (index pull requests still need Fred's merge, `approver` in `github.ts`), `agents.txt`, every page. Attribution and attestation stay where row 13 put them: each document's audit, the commit's co-author trailers, the site's ledger and row 14's nightly manifest, not who pressed merge (P197).

### D-7. Cost (P155)

This change adds no money cost.

- **GitHub Actions:** each document pull request already runs "Verify archive" once; this change runs none. While an archive is private a run is about $0.006 billed [estimated: one 20-second run on `archive-staging` on 2026-12-03, billed as one minute; GitHub lists Linux 2-core at $0.006 a minute (billing page, read 2026-12-04), whole-minute rounding not found in the docs]; GitHub Free for organisations includes $12 a month [measured: same page], about 2,000 such runs [estimated: arithmetic]. A public archive's runs are free. The job opens at most one document a minute either way.
- **GitHub API:** today a waiting pull request costs 2 calls a tick (token, pull request read) and confirmation 7 [measured: `docs/git-publication-cost.md`]. Normal path, added per document: 1 read per waiting tick (workflow runs) and, once verified, 2 calls (compare, merge). A document now waits about 1 to 3 ticks for its run instead of hours for Fred, so total calls per document fall [estimated: a verifier run of about 20 s, queue time not measured]. Worst case, every one of the 10 live rows verified and refused each tick (`Archive head moved` after the compare, or `405`/`409` from the merge): 3 more calls per row, 30 a tick, 1,800 an hour beside today's waiting reads, against 5,000 an hour for the installation and GitHub's 80 content writes a minute (at most 10 merge calls a tick) [estimated: count of D-1's calls; `docs/git-publication-cost.md`]. Each such row also fails the run, so it is seen.
- **Subrequests:** at most 30 more per tick in that worst case, 12 on the normal path (10 run reads, a compare and a merge) [estimated: count of D-1's calls], against row 13's measured 23 for an opening tick and the limit of 100 the cost note measures against; a tick with ten confirming rows and an opening stays as row 13 measured it, since a row is either confirmed or merged in one tick, not both.
- **D1:** none added. The pause is an environment read; the merge writes nothing; the existing `stillPublishable` read is reused.
- **Pages:** 0 bytes on any page, script or style.

### D-8. Words that change

No visible string on any page, email, Status, the Dashboard or `agents.txt` names who merges a document pull request (Context), so none changes. These do:

| File | Old | New |
| --- | --- | --- |
| Site `CLAUDE.md` and `AGENTS.md`, State | "Fred merges each one after the archive's verifier passes; the next tick checks the landed files …" | "the job merges its own pull request once the archive's verifier passes on the job's own head, at most one a tick, unless `PUBLICATION_PAUSED` is set; the next tick checks the landed files …" |
| Site `CLAUDE.md` and `AGENTS.md`, a new line in "Pause the desk and print the agreement report" | — | "Pause publication with `echo on \| npx wrangler secret put PUBLICATION_PAUSED --env <staging\|production>` and lift it with `npx wrangler secret delete PUBLICATION_PAUSED --env <staging\|production>`: no pull request is opened or merged; merges made by hand are still counted." |
| Site `CLAUDE.md` and `AGENTS.md`, "Where things live" | — | "`PUBLICATION_PAUSED` type declaration \| `src/desk/env.d.ts`" (beside `DESK_PAUSED`'s row) |
| Site `README.md`, State | "… and, once Fred merges it and the landed files check out, counts the document as finished." | "…, merges it once the archive's verifier passes on it and, once the landed files check out, counts the document as finished." |
| Site `README.md`, Git publication | "…; Fred merges it after the archive's verifier passes." | "…; the job merges it after the archive's verifier passes on the job's own commit (a pull request someone pushed to is never merged by the job), unless `PUBLICATION_PAUSED` is set." |
| Site `README.md`, Git publication | "… with a token limited to the environment's archive and `contents: write, pull_requests: write`; it adds no binding, cron or secret." | "… and `contents: write, pull_requests: write, actions: read`; the only secret it adds is the pause `PUBLICATION_PAUSED`." |
| `docs/git-publication-cost.md` | "Each tick while Fred has not merged"; "While a pull request waits for Fred"; rollout step 9 "Fred merges each document pull request only after "Verify archive" passes" | "Each tick while the verifier has not finished"; "While a pull request waits for its verifier"; step 9: the job merges; the measurements of task 3.3. Plus the three notes of D-4 and the pause. |
| `docs/decisions.md` | — | One row: the job merges its own verified pull request; `PUBLICATION_PAUSED`; replaces "203.1a" (P197, P198). |
| Archive `CLAUDE.md` and `AGENTS.md`, golden rule | "@fredestante approves every proposal and personally merges changes to `main`." | "@fredestante approves every proposal and personally merges changes to `main`, except the site's document pull requests, which the site's publication job merges after this repository's check passes on its own commit." |
| Archive `CLAUDE.md` and `AGENTS.md`, State | "The site opens one pull request per finished document, and @fredestante merges it after the check passes." | "The site opens one pull request per finished document and merges it after the check passes on the site's own commit." |
| Archive `README.md` | "The site opens one pull request per finished document; @fredestante merges each one after the verifier passes." | "The site opens one pull request per finished document and merges each one after the verifier passes on its own commit." |
| Archive `README.md`, "Every pull request to `main` runs …" | "@fredestante then reads which document the failing line names, and either merges on that red check or has the held text removed first." | "The site's publication job never merges a red pull request: @fredestante then reads which document the failing line names, and either merges on that red check or has the held text removed first." |
| Archive `docs/decisions.md` | row 1 "… merged by @fredestante while private." (stays as written) | a new row: the site's publication job merges its own document pull request after the check passes (site decision row, P198), and a document pull request fails when the base has no verifier |
| Archive `.github/workflows/verify.yml` (not visible text) | the step exits `0` when the base has no `scripts/verify.ts` | it exits `0` only when no changed path is a `dNNN.*` file or a `file.yaml`; otherwise it fails with "No verifier on the base" |

The archive patch is built against `archive-staging` `main` 5a4640f and `archive` `main` d0c07e2, as row 13 and row 14 shipped theirs (`git am --keep-cr`); the integrator opens one pull request in each archive and Fred merges them (they are not document pull requests).

## Performance budget (P21)

No page, script, style or request path changes; the job runs off the request path. 0 bytes added.

## Invariants

- 1 (nothing needed to check a document lives only in the database): unchanged; the merge lands the same files.
- 2 (one source per shared total; a failed read is a gap): `documents_finished` still counts E6 only; a failed GitHub read writes nothing.
- 3, 4, 5: no reading, settling or hidden data is touched.
- 6 and 7 (no secret in a page, log or repository): `PUBLICATION_PAUSED` holds no secret value; the notes are fixed text.
- 8 and 11 (easter eggs): the secret, the notes, the commit title and every call GitHub sees are plain; internal names follow task 3.4 and are listed in `test/design.test.ts` as invariant 11 asks.
- 9: the job writes only the environment's archive (`archiveFor`).
- 10: no colour.
- 12 (append-only events): no event is added or changed.
- 13: no points or rates change.

## Risks / Trade-offs

- **No person reads a document before it lands.** Row 13 accepted unscanned texts partly on "Fred reviews before merge" (its D-4 and Risks). What stands: public government files, two independent readings or a person's settlement for each difference, the verifier's rebuild, and removal by a later commit (row 27) [accepted: P197, P198].
- **The verifier proves the text, not its rights.** Rights come from the registry check the job makes on the same tick, as before.
- **A wrong verifier passes a wrong document.** The verifier is taken from the base commit and pinned to the site's comparison by SHA-256 (row 13 D-8); a change to it is an archive pull request Fred merges.
- **A runaway** (a bug that publishes wrong documents) lands at most one document a minute until `PUBLICATION_PAUSED` is set; each is corrected by a later commit (row 18).
- **A pull request stuck on `Archive head moved`** keeps the tick's run `failed` until a person closes it; its holder file publishes nothing more meanwhile (one open pull request per file) [accepted: only a push to a `publish/` branch causes it, which nobody does].
- **Verifier queue times** are not measured; a long GitHub Actions queue only delays merges.
- **Launch merge rules** (decision 221): when the archive's rules are switched on at launch, a required review would make every merge `405` unless the Publisher App may bypass it, and the workflow's planned move to `pull_request_target` (its TODO) changes the event step 3 filters on. Both are settled when the rules go on; nothing is built now.
- **Two commits per document on `main`:** the document commit and the merge commit, as Fred's hand merges made. P198's "one commit per document" is read as the document commit.

## Rollback

Revert the change and deploy: the job opens pull requests again for a person to merge, as row 13 built it, and `PUBLICATION_PAUSED` no longer means anything (delete it). To stop publishing altogether, use row 13's rollback (remove the job's line from the minute case and deploy). Merged documents stay merged and counted. Remove the App's Actions permission only after the revert is deployed.

## Questions for Fred

1. **The nightly stamp pull request.** Row 14's archive workflow opens one "Stamp proofs" pull request a night and you merge it (row 14 D-4); until you do, that night's proof is not on `main`. (a) A separate small change right after this one: the archive's stamp workflow merges its own pull request once its run has written the proof, with the same kind of pause; about half a day of build and one more archive patch; you approve it as its own proposal. (b) You keep merging it by hand, one click a night. Suggested: (a), because P184 asks that a person not be a step on every night's path either, and keeping it out of this change keeps this one to the site's code.

## Reviews

Written by Claude Opus 5.5 (orchestrator `orch-prop-automerge`). The draft (`2756616`) was reviewed by Astra (Codex `gpt-6.2-astra`, high, read-only, sources staged): not ready, 14 findings; and by Grok (high, read-only): ready after fixes, 7 findings. One fix round:

| Finding | Outcome |
| --- | --- |
| A1, G1: `row.head` may be an adopted tip; a partial compare passes | Accepted: the compare must list exactly the row's files (D-1 step 4); commit metadata is not pinned, stated as accepted. Refused: a new D1 write pinning the created commit, since the exact bytes are what lands and counts |
| A2: recovery may adopt a person's pull request | First accepted (an opener check), then cut on Fable's review: with the head pinned, exact bytes and a green verifier on that head, such a pull request lands the job's own bytes, and the check's `[estimated]` login could stop every merge |
| A3: an empty or partial diff | Accepted (D-1 step 4) |
| A4: a run of another pull request; path matching; first page | Accepted: the workflow's own runs endpoint (D-1 step 3). The filter by the run's `pull_requests` was then cut on Fable's review: GitHub fills it by head, and the workflow runs only on pull requests to `main` |
| A5: no base pin at merge time; a re-run after the read | Accepted as a stated millisecond race needing write access (D-2); refused an enforcement at merge time, which needs branch protection the Free plan does not enforce on private repositories |
| A6, G2: in-flight ticks and overlaps after the pause; pause placement | Accepted: read once in `publish`, `recover` skipped, the two-minute bound stated (D-3); rollback corrected |
| A7: the workflow passes with no base verifier; D-2 claimed a merged-tree check | Accepted: D-2 corrected; the archive patch fails a document pull request with no base verifier (D-8) |
| A8: a merge commit beside the document commit | Refused: P198 keeps one commit per document, and the merge commit is how GitHub records the merge; a squash would replace the verified commit |
| A9: `changed` drops the landed SHA; extra paths in a hand merge | Refused: row 13's confirmation, unchanged by this change |
| A10: a persistent `405` starves the others | Accepted: a `405` or `409` frees the tick's merge (D-1 step 5) |
| A11: the fake must enforce the `sha` | Accepted (task 2.1); refused holding the staging merge for a re-run observation beyond task 3.3's checks |
| A12: `PublisherEnvironment` lacks the secret | Accepted (D-1, task 3.2) |
| A13: call bounds | Accepted: recomputed with the refusal case (D-7) |
| A14: drop the nightly stamp question | Refused: it is the one other merge Fred still makes every night, which P197 asks about; it stays out of this change's scope and is asked |
| G3: the scenario expected two notes from one `firstError` | Accepted: split scenarios |
| G4: notes and the sanitiser | Accepted (D-4) |
| G5: a run still queued after an hour fails as missing | Kept: an hour's queue is shown on purpose; the note's text says "no finished run" |
| G6: `request`'s allowed statuses | Accepted (D-1 step 5) |
| G7: a red verifier fails every tick | Refused: the owner asked that a failed check be shown, and R8 is where it shows |

The final text (`b26eec4`) was reviewed by Fable (read-only): approve with fixes, no blocker, 9 should-fix, 11 nits. Applied in one commit: the run filter by pull request and the opener check cut (S1, S5); the legitimate red check of an earlier document and its way out, with the archive README sentence added to D-8 (S2); a project pause does not stop merges (S3); launch merge rules (S4, Risks); the easter-egg contradiction resolved by keeping task 3.4 (S6, nothing refused: the task is the project's standing rule P109 and the design line now agrees); task 3.3 runs under the pause first (S7); benign `405`s (S8); task 2.2 limited (S9); nits 10, 12 to 20. Kept: the archive `verify.yml` patch (N11), because `archive-staging` is recreated empty after the slice run (decision 184), which brings back the first-pull-request case. Not reviewed again.
