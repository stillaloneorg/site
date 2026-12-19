# Contest rounds cost

Measurements for row 32 (`add-contest-rounds`), task 8.2. On 2026-12-05 the conductor ran a throwaway test in the local Workers test pool (workerd through Vitest, an Apple M-series laptop under other load). The test was not committed. It recorded every D1 statement of one page view, then ran each one again with `.all()` to sum `meta.rows_read` and with `EXPLAIN QUERY PLAN`. Rows are Miniflare's counts, index entries included. Statements of one view run in parallel, so a page's wall time is not the sum of its statements.

## Fixture

One open contest project with round 1 `open`, the radio fixture kit, and N entry pull requests. Each has an entry file and three head observations. A second set of pull requests has no eligible observation: they are in `contest_prs` with no project, three heads each, and stand for the rest of the repository's history.

## Page views measured on 2026-12-05

| View | Entries | Other pull requests | Statements | Rows read | HTML bytes | Wall |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/contests/<project>` signed out | 10 | 0 | 7 | 120 | 32,035 | 30 ms |
| `/contests/<project>` signed in | 10 | 0 | 8 | 124 | 32,932 | 6 ms |
| `/contests/<project>` signed out | 50 | 2,000 | 7 | 4,561 | 106,741 | 11 ms |
| `/contests/<project>` signed in | 50 | 2,000 | 8 | 4,565 | 107,638 | 11 ms |
| Home `/` (contest part: 2 statements) | 50 | 2,000 | 11 | 2,116 | 28,483 | 4 ms |
| Work `/work` (contest part: 2 statements) | 50 | 2,000 | 8 | 2,111 | 16,424 | 3 ms |
| Docs `/docs` | 50 | 2,000 | 3 | 2,106 | 16,613 | 1 ms |

The signed-in view adds the session read and one Your entries lookup by author id (`contest_prs_author`). Every contest statement searches an index: `projects`, `contest_rounds`, `contest_entries`, `contest_kits` and `contest_batches` by key, and observations through `contest_heads_pr`. The exception is `contest_prs`. The strip's received count and the entries read scan it whole (`SCAN p`), about one row per pull request ever seen in the `contests` repository. With 50 entries and 2,000 other pull requests, that is 2,103 rows for the strip and 2,450 for the entries. Home, Take part and Docs now pay the strip's share once per contest through `readContestSlots`. The former Work route `/work` redirects before any D1 read. At hundreds of pull requests the scan costs a few hundred rows per view. If the repository's pull requests reach the thousands, the fix is one index, `contest_prs(project, pr)`, in a new migration. It is not added now: the design names two indexes, and nothing measured needs a third yet.

HTML grows by about 1.9 KB per entry (32 KB with 10 entries, 107 KB with 50; measured before the screenshot check's fixes, which add a few count lines and tags). The design estimated 25 to 45 KB with ten entries and about 1.5 KB per further entry. The two chart drawings appear only on a scored round.

## Stylesheet

`public/assets/contests/v1/contests.css`: 14,805 bytes raw, 4,085 bytes with `gzip -9`, after the screenshot check's fixes to match the drawing (13,243 and 3,699 before). The design estimated about 12 KB raw and 3 KB gzip. Home and Take part load it when the registry has a contest. Home also loads it if the contest read fails. Take part adds `public/assets/take-part/v1/contest-rows.css` for the rows. No contest script: the copy button uses row 23's `public/assets/static-pages/v2/pages.js`.

## Minute job

Staging reads no repository, and its `contests` job makes no request (invariant 9). In production the job makes no GitHub request in an idle minute. While an open contest has a round file (in every phase, so a head pushed during preparing or scoring is seen in its minute), the design estimates three to five requests a minute: a token, one head read and one or more pull request pages, plus one compare per new head and the import reads after a merge. That is about 130,000 to 200,000 requests a month, within the installation's hourly limit [estimated: design, Expected cost]. An unchanged active minute costs 6 + P D1 statements (P = pull requests returned): the event check revisits only rounds imported at or after the last fully successful run (decision 308) [from the build review of `src/contests/sync.ts`, not measured on the remote database].

## Not measured here

Lighthouse on staging for the gallery's contest states and for Home and Take part remains to be measured (`add-contest-rounds` task 10.2).
