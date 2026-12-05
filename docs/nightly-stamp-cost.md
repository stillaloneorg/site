# Nightly stamp cost

Row 14 (`add-nightly-stamp`). The stamp itself runs in the archive repository's workflow; the Worker only mirrors what landed, once an hour. Figures are labelled: **[counted]** from the code and the tests, **[measured]** on this build, **[estimated]** from the design, **[owed]** to the staging run (task 7.2).

## The archive workflow (`stamp.yml` in `archive-staging`)

| Item | Figure |
| --- | --- |
| Runs | One a night at 02:30 UTC, plus any started by hand; one at a time [counted] |
| Minutes | About a minute a run, mostly installing the pinned client; about 30 minutes a month for `archive-staging` [estimated: design]. Private repositories on GitHub's free plan have a monthly Actions allowance and a default spending limit of zero, so the run cannot be billed [estimated: GitHub plan documentation, not re-read]. Measured minutes [owed] |
| Calendar calls per stamp | 4 submissions (the client's four default aggregators), 2 answers needed, 5 s timeout [counted: client 0.8.0 source] |
| Calendar calls per upgrade | One per pending attestation of each pending proof, every night until confirmed [counted: client source] |
| Explorer calls | 2 per proof that names a Bitcoin block (hash at the height, then the header) [counted] |
| Commits and pull requests | None on a night with nothing new; else one commit on `stamp/nightly` and, if none is open, one pull request [counted] |
| What leaves the runner | Only the SHA-256 of the manifest's digest with a 16-byte random nonce [counted: client source] |

Manifest bytes: the archive's fixture night (the invented document's six files) is 766 bytes; the site's fixture night (60 lines) is 6,231 bytes [measured]. A launch night of 1,200 lines is about 130 KB [estimated: design D-3]. The staging night [owed].

Time from submission to confirmation: [owed]. OpenTimestamps documents "a few hours" [estimated: `platform-facts.md` section 8].

## The desk's hourly mirror (`stamps` job, minute 7)

Counted from `src/desk/stamps.ts` and asserted by the test "Idle reads are bounded by unconfirmed nights".

| Hour | GitHub | D1 |
| --- | --- | --- |
| No `proofs/` yet | 1 token, 3 reads (ref, commit, root tree) | 1 nights lookup, 2 health queries, `runJob`'s 2 writes |
| Nothing new | 1 token, 4 reads (+ the `proofs` tree) | the same |
| Each unconfirmed night | + 1 tree, 1 blob (`status.json`) | — |
| A night first written | + 1 blob (the manifest) | 1 lookup + 1 batch: 1 event and `ceil(A lines / 25)` inserts of up to 25 rows (75 bound parameters each) |
| A night confirmed | — | 1 read of its `written` event (skipped when both are written in the same run) + 1 lookup + 1 event |

A 1,200-line night is 1 event and 48 inserts in one batch, far under D1's 1,000 queries per invocation and 100 parameters per statement [counted]. Rows written per night: 1 event and one `stamp_files` row per `A` line; 1 more event at confirmation [counted].

Rows read: the nights lookup reads the `stamp` events (two a night, about 730 a year) through the `(kind, idem_key)` index; `proof overdue` reads the `written` events the same way; `stamp overdue` reads the `finished` events through the `kind` part of that index and keeps those of the last 7 days, so it reads one row per published document, once an hour [counted: query plans below]. At 200 documents a night that is about 73,000 rows an hour after a year, about 53 million a month, inside the paid plan's included 25 billion [estimated: design figure of 200 a night]. A `finished`-by-time index would bound it to the window; it is not built, since the design names only `stamp_files_path` (TODO for the row that finds it costly).

## The stamp state of a document (`stampState`, for row 16)

Two statements, D1 only, no page calls it yet (row 16 will, once per Document page) [counted]:

1. The E6 by its key: `SEARCH events USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)`.
2. The matches: `SEARCH s USING INDEX stamp_files_path (path=?)` for each of the document's files (six), `SEARCH … (path=? AND sha256=?)` for the earliest own night, and `SEARCH events USING INDEX sqlite_autoindex_events_1 (kind=? AND idem_key=?)` for each matching night's `written` and `confirmed`.

Rows read per call: 1 event, the `stamp_files` rows of the document's six paths (one per night that listed each path) and two events per such night [counted]. Plans recorded with SQLite 3.54.0 on the migrations of this branch, and asserted in the Workers pool by the test "stampState query plans scan neither stamp_files nor events" [measured].

## Pages

No page changes; 0 bytes added to any page, script or style [measured: file boundary of this change].

## Owed

Rollout order on staging (production waits for launch, task 7.4):

1. Apply `0011` to `stillalone-staging` before the merge to `main` deploys this Worker: list first with `npx wrangler d1 migrations list stillalone-staging --env staging --remote`, then `npx wrangler d1 migrations apply stillalone-staging --env staging --remote` (it applies every pending file; if `0010` is still pending, row 13's own order applies to it). `deploy-staging.yml` applies no migration. The Worker on `main` never reads `stamp_files`, so nothing changes for it between this step and the deploy. The reverse order fails the 02:00 export on its first table (`stamp_files`), so that night exports nothing, and every minute-7 run fails as `stamps failed`; both recover once `0011` is applied.
2. Merge the pull request, which deploys the Worker and starts the hourly mirror. Until the Publisher App can read `archive-staging` (row 13 task 2.4) it fails quietly once an hour as `Archive GitHub HTTP <status>`.
3. Row 13's staging run first, then decision 184's deletion and recreation of `archive-staging`, then row 13's verifier patches on the new repository. Only then the row 14 archive patches: a night mirrored before the deletion would keep its `written` event (append-only) while its proof disappears, and `proof overdue` would fail the staging `stamps` job for good unless staging D1 is reset.
4. Fred's setting of task 2.4, then the archive pull request (merged by Fred), then each morning's "Stamp proofs" pull request; tasks 7.2 and 7.3 are recorded from those nights.
