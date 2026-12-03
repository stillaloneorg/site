# Git publication cost

Measurements for row 13 (`add-git-publication`), taken on 2026-12-03 in the local Workers test pool (workerd through Vitest on an Apple M-series laptop under other load) with a throwaway test that wrapped `env.DB` and `env.SCANS`, counted every D1 statement and batch and every R2 `get` and `head`, summed each D1 result's `meta.rows_read` and `meta.rows_written`, and counted the calls the fake archive received. Miniflare's counts, index entries included; the test was deleted after the run. The document is the shared fixture: two Portuguese pages, one typed-text choice, one decided translation flag. Staging numbers are owed (tasks 8.2 to 8.4).

## Per step (task 7.1)

Each row is one minute tick of the publication job, `runJob`'s two `job_runs` writes included [measured].

| Step | D1 calls | Rows read | Rows written | R2 | GitHub calls (writes) |
| --- | ---: | ---: | ---: | ---: | --- |
| Idle tick: no live row, no candidate | 4 | 2 | 3 | 0 | 0 |
| Opening: claim, bundle, calls 1 to 5 | 54 | 107 | 9 | 16 `get` | 7 (5: the token, tree, commit, ref, pull request) |
| Each tick while Fred has not merged | 8 | 4 | 4 | 0 | 2 (1: the token) |
| Confirmation: merged pull request, landed tree, E6 batch | 12 | 22 | 11 | 0 | 7 (1: the token): pull request, merge commit, 4 tree levels |

These match the design's table ("Expected cost"). An idle tick makes no GitHub call and needs no registry success: the two D1 reads are the live rows (`publications_live`) and the candidate (`units_publish`). Opening is the expensive step, as designed: row 11's `settledDocument` and row 12's `englishDocument` read and check every raw object and English object, and the bundle reads the drafts once more through `readTranslation` for the audit; 16 R2 reads for this two-page document. The token request counts as a GitHub write; GitHub does not count it against content creation [estimated: platform facts 7c].

Wall time inside the pool: idle 2 ms, opening 45 ms, waiting 3 ms, confirmation 5 ms [measured, one run, delay 0]. In production the writes are spaced 1 s apart, so an opening tick spends about 4 s waiting on purpose [estimated: four content writes after the first].

## Bytes

Fixture files [measured]: `d001.audit.json` 2,783 B, `file.yaml` 748 B, `d001.md` 101 B, `d001.en.md` 71 B, `d001.raw-1.md` 65 B, `d001.raw-2.md` 63 B; 3,831 B in the commit. The inline tree request (`POST git/trees`) is 5,014 B of JSON.

For a 20-page document at about 2 KB of text a page, the design estimates about 290 KB of files and a tree request of 300 to 400 KB [estimated: `repository-layout.md` density]. The largest valid document (64 KiB a raw page, P66: 20 pages, two raw readings at 1.28 MB each, the settled text, the English and an audit with three drafts) would send roughly 8 to 10 MB in one tree request [estimated: arithmetic, not measured]. GitHub's limit for inline tree content is not confirmed; a refused tree stops that document as `failed`/`github` without holding the tick. Measuring it on staging is owed (task 8.4), and only a measured failure would add a path or a limit for Fred.

No scan byte enters Git: `file.yaml` carries each scan's address and SHA-256 only.

## Limits

- One creation a tick and at most 10 live rows read: at most 60 new pull requests an hour and 240 content writes, against GitHub's 500 content-creating requests an hour and 80 a minute [estimated: platform facts 7c].
- While a pull request waits for Fred: 2 GitHub calls a minute, 120 an hour, beside the registry's, against 5,000 an hour for the installation [estimated: `docs/scans-and-sync-cost.md`].
- A tick stays well under 100 subrequests and 1,000 D1 queries: the opening tick used 54 D1 calls and 23 subrequests (16 R2, 7 GitHub) [measured].
- No page gains a query: the job runs off the request path, and `publicationState` is one indexed read when the document is published (more, all by key or index, for the other states) [measured: the published case].

## Query plans

[measured, `EXPLAIN QUERY PLAN` in the pool]

- Candidate: `SCAN u USING INDEX units_publish`, then per document `units_document`, `lines_unit_status` (covering), the `publications` primary key and `publications_file`, `projects` and `files` by primary key, `english_document`; a temporary B-tree for the `GROUP BY` and the `ORDER BY`. It reads the settled, unfinished backlog only, never every unit.
- Live rows: `SCAN publications USING INDEX publications_live` (the partial index holds only `opening` and `open` rows).
- `publicationState` of a published document: `SEARCH events USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)`.

## Status query (read-only, for the integrator)

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "SELECT document, state, reason, pr, head, landed, opened_at, checked_at FROM publications ORDER BY coalesce(checked_at, opened_at) DESC LIMIT 50"
```

The `publication` row of `job_runs` gives the job's last attempt, last success, outcome and note; every note is one of a fixed set (`Archive GitHub HTTP <status>`, `Archive GitHub reply`, `rate limited`, `registry stale`, `not ready`, `unknown environment`, the token helper's messages, `publication failed`) and never quotes a document or a reply.

## Clearing a stopped row (only on Fred's word)

The job never retries a row in `closed`, `withdrawn`, `changed` or `failed`. Once the cause is repaired and Fred says so, this one statement deletes that row, and the next tick treats the document as a new candidate. Replace the document id; the statement touches only a stopped row.

```sh
npx wrangler d1 execute stillalone-staging --env staging --remote --command "DELETE FROM publications WHERE document = 'br-an/ARX.0.0.197/d001' AND revision = 1 AND state IN ('closed', 'withdrawn', 'changed', 'failed')"
```

The E6 of a merged document is append-only and is never deleted.

## Owed on staging

Before the staging run: Fred's tasks 2.4 (the Publisher App's repository access includes `archive-staging` and `archive`), 2.5 (confirm the `Signed-off-by:` line in `src/desk/publication.ts`), 2.7 (automatic deletion of merged branches in both archives) and 8.1 (what "discarded" means for `archive-staging`); the archive pull requests of task 6.3, merged; migration `0010` applied to staging from this change's branch:

```sh
npx wrangler d1 migrations apply stillalone-staging --env staging --remote
```

Then tasks 8.3 to 8.5: the four documents of ARX 0197 published to `archive-staging` only, with GitHub calls, bytes per file and per request and tick times recorded here, and the verifier run on a clean machine from the archive's README.
