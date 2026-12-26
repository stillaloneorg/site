# Git publication cost

Measurements for row 13 (`add-git-publication`), taken on 2026-12-03 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under other load) with a throwaway test that wrapped `env.DB` and `env.SCANS`, counted every D1 statement and batch and every R2 `get` and `head`, summed each D1 result's `meta.rows_read` and `meta.rows_written`, and counted the calls the fake archive received. Miniflare's counts, index entries included; the test was deleted after the run. The document is the shared fixture: two Portuguese pages, one typed-text choice, one decided translation flag. Staging numbers are owed (tasks 8.2 to 8.4).

## Per step (task 7.1)

Each row is one minute tick of the publication job, `runJob`'s two `job_runs` writes included [measured].

| Step | D1 calls | Rows read | Rows written | R2 | GitHub calls (writes) |
| --- | ---: | ---: | ---: | ---: | --- |
| Idle tick: no live row, no candidate | 4 | 2 | 3 | 0 | 0 |
| Opening: claim, bundle, calls 1 to 5 | 54 | 107 | 9 | 16 `get` | 7 (5: the token, tree, commit, ref, pull request) |
| Each tick while the verifier has not finished | 8 | 4 | 4 | 0 | 3 (1: the token): pull request, verifier runs |
| Confirmation: merged pull request, landed tree, E6 batch | 12 | 22 | 11 | 0 | 7 (1: the token): pull request, merge commit, 4 tree levels |

These match the design's table ("Expected cost"), except the waiting tick's third GitHub call, which `automate-archive-merge` added [estimated: one read, D-7 of that change]. Once the verifier passed, the merging tick adds 2 calls (the comparison and the merge, 1 write) and no D1 call; the confirmation follows on the next tick unchanged. A tick with work needs a registry run of the same minute that reached the head it read: a run still catching up counts as `registry stale`. An idle tick makes no GitHub call and needs no registry success: the two D1 reads are the live rows (`publications_live`) and the candidate (`units_publish`). Opening is the expensive step, as designed: row 11's `settledDocument` and row 12's `englishDocument` read and check every raw object and English object, and the bundle reads the drafts once more through `readTranslation` for the audit; 16 R2 reads for this two-page document. The token request counts as a GitHub write; GitHub does not count it against content creation [estimated: platform facts 7c].

Wall time inside the pool: idle 2 ms, opening 45 ms, waiting 3 ms, confirmation 5 ms [measured, one run, delay 0]. In production the writes are spaced 1 s apart, so an opening tick spends about 4 s waiting on purpose [estimated: four content writes after the first].

## Bytes

Fixture files [measured]: `d001.audit.json` 2,783 B, `file.yaml` 748 B, `d001.md` 101 B, `d001.en.md` 71 B, `d001.raw-1.md` 65 B, `d001.raw-2.md` 63 B; 3,831 B in the commit. The inline tree request (`POST git/trees`) is 5,014 B of JSON.

For a 20-page document at about 2 KB of text a page, the design estimates about 290 KB of files and a tree request of 300 to 400 KB [estimated: `repository-layout.md` density]. The largest valid document (64 KiB a raw page, P66: 20 pages, two raw readings at 1.28 MB each, the settled text, the English and an audit with three drafts) would send roughly 8 to 10 MB in one tree request [estimated: arithmetic, not measured]. GitHub's limit for inline tree content is not confirmed; a tree GitHub refuses with `413` or `422` stops that document as `failed`/`github` without holding the tick, and any other error status is retried each minute until the row is an hour old, when it stops as `failed`/`github` too. Measuring it on staging is owed (task 8.4), and only a measured failure would add a path or a limit for Fred.

No scan byte enters Git: `file.yaml` carries each scan's address and SHA-256 only.

## Limits

- One creation a tick and at most 10 live rows read: at most 60 new pull requests an hour and 240 content writes, against GitHub's 500 content-creating requests an hour and 80 a minute [estimated: platform facts 7c].
- While a pull request waits for its verifier: 3 GitHub calls a minute, 180 an hour, beside the registry's, against 5,000 an hour for the installation [estimated: `docs/scans-and-sync-cost.md`].
- At most one merge a tick. Worst case, every one of the 10 live rows verified and refused each tick (`Archive head moved` after the comparison, or `405`/`409` from the merge): 3 more calls a row, 30 a tick, 1,800 an hour, at most 10 merge calls a tick against GitHub's 80 content writes a minute; each such row also fails the run, so it is seen [estimated: `automate-archive-merge` D-7].
- A tick stays well under 100 subrequests and 10,000 D1 queries: the opening tick used 54 D1 calls and 23 subrequests (16 R2, 7 GitHub) [measured].
- No page gains a query: the job runs off the request path, and `publicationState` is one indexed read when the document is published (more, all by key or index, for the other states) [measured: the published case].

## Query plans

[measured, `EXPLAIN QUERY PLAN` in the pool]

- Candidate: `SCAN units USING INDEX units_publish` grouped into one row a document first (`MATERIALIZE settled`), then per document `units_document`, `lines_unit_status` (covering), the `publications` primary key and `publications_file`, `projects` and `files` by primary key, `english_document`; a temporary B-tree for the `GROUP BY` and the `ORDER BY`. It reads the settled, unfinished backlog only, never every unit.
- Live rows: `SCAN publications USING INDEX publications_live` (the partial index holds only `opening` and `open` rows).
- `publicationState` of a published document: `SEARCH events USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)`.

## Status query (read-only, for the integrator)

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "SELECT document, state, reason, pr, head, landed, opened_at, checked_at FROM publications ORDER BY coalesce(checked_at, opened_at) DESC LIMIT 50"
```

The `publication` row of `job_runs` gives the job's last attempt, last success, outcome and note; every note is one of a fixed set (`Archive GitHub HTTP <status>`, `Archive GitHub reply`, `Verify archive failed`, `Verify archive missing`, `Archive head moved`, `rate limited`, `registry stale`, `not ready`, `unknown environment`, the token helper's messages, `publication failed`) and never quotes a document or a reply. A note about one document ends with ` (document <k>)`, `<k>` the first 16 hex characters of the SHA-256 of the document id, which also starts the document's branch name `publish/<k>/…`; the document id itself is never written there, since it holds the holder file's name. Find the document with:

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "SELECT document, state, reason, pr FROM publications WHERE branch LIKE 'publish/0123456789abcdef/%'"
```

Replace `0123456789abcdef` with the key from the note. A forgotten pause is silent (runs `ok`, nothing opened or merged); check it with:

```sh
npx wrangler secret list --env staging
```

## Merging and the pause

The job merges its own document pull request (`automate-archive-merge`): on a tick that reads an `open` row whose pull request is open and still publishable, it merges with a merge commit and the row's `head` pinned, only when the pull request's head, branch and base are the job's, the comparison of `main` with that head lists that one commit and exactly the row's files with their stored blob ids, and the latest "Verify archive" run on that head succeeded. At most one merge a tick; a `405` or `409` frees the tick's merge for the next row. The merge writes nothing to D1; the next tick confirms it as above. Three notes show a pull request that waits, each ending ` (document <k>)`:

- `Verify archive failed`: the latest verifier run on the job's head finished other than `success`. The job merges it only if a later run on the same head succeeds (re-run the workflow once the cause is fixed); a red check from an earlier document of the same holder file is never merged by the job, and Fred either merges on it or has the held text removed first.
- `Verify archive missing`: no finished run on the job's head an hour after the claim (the workflow missing on `main`, Actions disabled, a long queue, or a conflict, for which GitHub starts no run).
- `Archive head moved`: the head, branch or base differs, or the head does not bring exactly the job's files. Never merged by the job; a person closes it, or merges it and the confirmation decides.

Pause opening and merging with `echo on | npx wrangler secret put PUBLICATION_PAUSED --env staging` (lift it with `npx wrangler secret delete PUBLICATION_PAUSED --env staging`). A paused tick reads only `open` rows: it still confirms merges made by hand and closes pull requests of documents no longer publishable, and claims, creates, recovers and merges nothing. Ticks that started on the old Worker version can still make one creation and one merge each; wait two minutes after the `put` and check that the `publication` row of `job_runs` has a `last_attempt` newer than it before treating the archive as still. A note about a document that has no row yet (the token request failed before its claim) matches no branch; check a suspected document with `printf '%s' 'br-an/ARX.0.0.197/d001' | shasum -a 256 | cut -c1-16`.

## Clearing a stopped row (only on Fred's word)

The job never retries a row in `closed`, `withdrawn`, `changed` or `failed`. A `failed`/`evidence` row is not always damaged evidence: any error inside rows 11 and 12's readers (`settledDocument`, `englishDocument`, and an R2 error that `readSource` or `readTranslation` turns into `null`) stops the document as `evidence` too, as D-1 asks (decision 181); a `failed`/`github` row may be an opening that kept failing for an hour. Once the cause is repaired, or found to be passing, and Fred says so, this one statement deletes that row, and the next tick treats the document as a new candidate. Replace the document id; the statement touches only a stopped row.

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "DELETE FROM publications WHERE document = 'br-an/ARX.0.0.197/d001' AND revision = 1 AND state IN ('closed', 'withdrawn', 'changed', 'failed')"
```

The E6 of a merged document is append-only and is never deleted.

- **Branches.** A stopped row may leave its `publish/<k>/…` branch in the archive, holding the document's text: a `failed`/`github` row whose ref was made before the pull request failed, and every `closed` or `withdrawn` pull request (task 2.7 deletes merged branches only). The job never deletes one. If the document is not re-queued, or its text must not stay, delete the branch by hand: `gh api -X DELETE repos/stillaloneorg/archive-staging/git/refs/heads/publish/<k>/<rest>` (the branch name is in the row's `branch` column).
- **Re-queue.** A re-queued document whose bytes are unchanged gets the same branch name. Recovery ignores a closed, unmerged pull request opened more than a minute before the new row's claim, so an old closed pull request of that branch is not adopted and a new one opens. A merged one still is: if a re-queued `changed` row's first creation fails, the next tick adopts the old merged pull request, moved head included, and counts it when the landed bytes equal the candidate's. Re-queue a `changed` row only after checking its landed files by hand, or leave it stopped [inference from the code; GitHub's `head` filter on a deleted branch not measured].
- **After an outage.** A row still `opening` an hour after its claim stops as `failed`/`github`. While a row's GitHub read fails, the tick claims no other document, so an outage stops only the rows already opening; but a registry or GitHub outage longer than an hour stops those rows after one try. Clear them with the statement above once GitHub answers again.
- **A close that fails.** If an overlapping tick withdrew or moved a row while another tick was creating its pull request, the job closes that new pull request once; if that close fails (R8 shows `Archive GitHub reply (document <k>)` or `Archive GitHub HTTP <status> (document <k>)`), the pull request stays open with no row. It is rare (two overlapping ticks and a failed close); look for an open pull request on `publish/<k>/` and close it by hand. Merged, it would land text without an E6.

## Never push to a `publish/` branch

Nobody updates or pushes to a `publish/…` branch of an archive, and nobody presses "Update branch" on a document pull request: the job counts a merge only when the pull request's head is still its own commit, so a byte-identical merge of a moved head stays `changed` and is never counted. "Require branches to be up to date before merging" stays off in both archives.

## Owed: rollout order

From the review of pull request 97, as it stands after the build's fix round. Fred's steps are in `openspec/changes/add-git-publication/tasks.md`.

1. **Done, task 2.5:** the owner confirmed the `signOff` line as written (2026-12-03, decision 184).
2. **Done, task 8.1:** after the first slice run, `archive-staging` is deleted once, with its branches, pull requests and history, and recreated empty under the same name as the testbed for later staging runs, so the seed pages are in no repository (invariant 5); the verifier patches are applied to the new repository again and the Publisher App's access to it is selected again (decision 184).
3. **The integrator** reads the fix round's diff and runs `npm test` under the lock.
4. **Archive:** the integrator opens one pull request in each of `archive-staging` and `archive` from the three archive patches of the last layer (`git am --keep-cr` on `c04b170`). **Fred merges both (task 6.3)** before any document pull request exists: the workflow must be on `main` when a document pull request opens, or that pull request gets no check.
5. **Fred, task 2.7** in both archives (`delete_branch_on_merge` is `false` in both today).
6. **Migration `0010` on staging, before the merge**, from the branch:

   ```sh
   npx wrangler d1 migrations apply stillalone-staging --env staging --remote
   ```

   The old Worker ignores the new table in the minute between. The reverse order would fail every minute's publication as `publication failed` and break the nightly export at 02:00 (`publications` is in its `tables`). The file is one batch of one table and four indexes; `wrangler` records it, so a second apply skips it.
7. **Merge pull request 97** into `feat/add-git-publication`, then that into `main`; the push deploys staging. Without task 2.4 the job is inert and cheap: the token request fails before any claim, so no row is written, R8's `publication` row shows `failed` with `Archive GitHub HTTP <status> (document <k>)` (`422` expected, unmeasured), and the log carries the fixed line "Publication job failed". Totals, the registry and the lease sweep are not touched.
8. **Fred, task 2.4**, `archive-staging` only: the on-switch. The next minute opens the first document pull request.
9. **Tasks 8.3 to 8.5:** the job merges each document pull request only after "Verify archive" passes on its own head (`automate-archive-merge`; before that change, Fred did), and nobody presses "Update branch". The measurements of `automate-archive-merge` task 3.3 (the run list and the comparison from real replies, the seconds from opening to merge, the verifier's queue and run time, the merge commit's message, and that a paused tick opens and merges nothing) are owed to the staging run. Measure GitHub calls, bytes per file and per request, the tree request size and the D1 calls per tick, the largest document included (`settledDocument` runs twice for a document not in English, and D1's 10,000 queries per invocation are shared with the other minute jobs). Someone runs the verifier on a clean machine from the archive's README. Then the deletion of task 8.1: `archive-staging` deleted and recreated empty, the verifier patches applied to it again, the App's access selected again.
10. **Production** (manual deploy): `0010` on `stillalone-production` before that deploy; `archive` selected in task 2.4 only then, so the staging key never reaches a selected `archive` earlier; the archive pull request merged in `archive`.
