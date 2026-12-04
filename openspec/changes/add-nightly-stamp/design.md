## Context

Row 14 stamps, once a night, the list of archive files that changed, keeps the Bitcoin proof in the archive, and lets the desk and a stranger tell whether a document's published revision is stamped. It builds on row 13 (`add-git-publication`), whose proposal this branch carries and which is not built; where this design calls row 13's names it uses the signatures row 13's design fixes. Facts were read on `main` at `5ea7a4c` (since then `main` took only staging fixes, `6828230`, P121), on row 13's proposal as fixed after its three reviews (`9ff9a02`, pull request 62), approved with (a) on all five questions (P122, P124) and merged in with its recorded answers (`c6a951b`), and on the archive repositories. Nothing is archived yet (P61).

| Fact | Where | Consequence here |
| --- | --- | --- |
| The crons are `* * * * *` (totals, registry, lease sweep; row 13 adds publication) and `0 2 * * *` (the export); each job runs through `runJob`, which writes R8 (`job_runs`) and clears the note at each attempt. `/status` (row 25, on `main`) reads only the `totals` job. | `wrangler.jsonc`, `src/index.tsx`, `src/desk/jobs.ts`, `src/pages/status.tsx` | The desk's mirror runs inside the minute case once an hour; no new cron (D-6). Showing `stamps` on `/status` is a page change left to a later row. |
| `events` admits `kind = 'stamp'` with any `action` and `UNIQUE (kind, idem_key)`; triggers refuse update, delete and replacement. The data inventory names E9 `written` and `confirmed`, with the manifest of changed-file hashes, block height and block time; F-23 shows block height, time and files stamped. | `migrations/0001_desk.sql`, `12-plan/data-inventory/sources.md` E9, F-23 | Two actions, one key each per night (D-6). |
| D1 allows 100 bound parameters per statement and 1,000 queries per Worker invocation on the paid plan. | `platform-facts.md` section 2, `docs/scans-and-sync-cost.md` | A night's lines go in multi-row inserts of at most 25 rows (D-6). |
| Row 13: one folder per holder file, `<country>/<project>/<file>/` with `file.yaml`, `dNNN.md`, `dNNN.en.md`, `dNNN.raw-1.md`, `dNNN.raw-2.md`, `dNNN.audit.json`; E6 `finished` keyed `publication:<document>:<revision>` with `detail.files` = path → SHA-256 of the bytes it landed; a published document's range cannot change (row 08 D-6); there are no corrections before row 18 (row 13 Question 4); `file.yaml` in an E6's `files` is shared by the file's documents and a sibling's publication may supersede it the same day (row 13 hand-off); `archiveFor(environment)` gives `archive-staging` or `archive`, and `installationToken(env, repository, permissions, label, fetchFn)` mints a token for one `stillaloneorg/` repository; every error the job throws is a fixed message (row 13 D-6); the archive's `.gitattributes` holds `* -text`; `scripts/verify.ts` exits 0, 1 or 2; `verify.yml` runs on pull requests to `main`; Fred merges every archive pull request while private and turns on automatic deletion of merged branches (row 13 task 2.7); the operator's `Signed-off-by:` line is Fred's (row 13 task 2.5). Row 13 keeps no cursor over the archive's history. | row 13 `design.md` D-2 to D-8, tasks | The manifest lists those files; F-23 matches E6 `files` against stamped lines (D-7); `verify.ts` gains the stamp check (D-8). |
| The archive repositories are private and hold the skeleton; their rule is that Fred merges every change; GitHub's free plan does not enforce merge rules on private repositories (221). A pull request opened with a workflow's `GITHUB_TOKEN` starts no other workflow run [estimated: GitHub Actions documentation, cited by both reviewers]. | archive `CLAUDE.md`, decision 221 | The nightly pull request is Fred's to merge, as every archive change; `verify.yml` does not run on it (D-4). |
| OpenTimestamps: free public calendars, no account or wallet, no node needed to stamp; a proof is pending first and is upgraded "a few hours" later with `ots upgrade`; full verification needs a Bitcoin node, a pruned one is enough. | `08-brainstorm/platform-facts.md` section 8 [read 2026-11-29] | The reference client does both steps (Question 1); the stranger's check names the node (D-8). |
| Client 0.7.2 (the newest tag the Astra review read) submits to four calendar endpoints and needs two answers; `ots stamp` refuses to overwrite an existing `.ots`; `ots upgrade` exits non-zero while a proof is still incomplete and keeps a `.bak` of a changed proof. | the client's source at tag `opentimestamps-client-v0.7.2`, `otsclient/args.py` and `cmds.py` [estimated: read by the Astra review, not by this author] | Pinned and confirmed at build (task 3.1); each proof is handled on its own and only named files are committed (D-4). |

Planning sources read: `12-plan/14-prompt-add-nightly-stamp.md` (written 2026-12-02, before row 13's design; every difference is in the Contradictions table), `00-brief.md`, `plan-final.md` rows 13 to 16 and 25; `data-inventory/sources.md` (E6, E9, R8, F-23, the proof files), `freshness.md`; walkthrough R070, R071 and R099; `08-brainstorm/decisions-2026-11-28.md` (71, 73, 97, 101, 182, 210, 214) and `platform-facts.md` sections 2, 7 and 8; `14-panel/decisoes.md` through P121 (P8, P19, P21, P24, P87, P118); `comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: every archive file that changes is listed by its path and the SHA-256 of its bytes in one nightly manifest whose Bitcoin proof is in the archive; proofs are upgraded until confirmed; the desk knows, without reading Git on a page request, which manifests are written and confirmed and which files they list; a document's revision is "stamped" only when every file it landed is in a confirmed manifest; a stranger checks it all from a clean checkout with the reference client and their own node.

Non-goals: Algorand and per-event stamps (97); the Document and Status pages that show the state (16, 25's later extension); removals (27); stamps of anything outside the archive repository; a stamp of the production archive before launch.

## Decisions

### D-1. Where the stamp runs (Question 1)

A scheduled workflow, `.github/workflows/stamp.yml`, at `30 2 * * *` UTC and on manual dispatch, in `archive-staging` only until launch: the same file reaches `archive` with the launch (task 7.4), so the production skeleton is never stamped before there is anything to stamp. It runs one at a time per repository (`concurrency: {group: stamp, cancel-in-progress: false}`). It needs a full checkout (`fetch-depth: 0`), Node.js 24 for the archive's scripts and Python 3 for the OpenTimestamps reference client, installed from `scripts/stamp-requirements.txt`, which pins the client and every dependency with hashes (`pip install --require-hashes -r scripts/stamp-requirements.txt` in a virtual environment).

No secret: it uses the workflow's own `GITHUB_TOKEN` with `contents: write` and `pull-requests: write`, which needs the setting "Allow GitHub Actions to create and approve pull requests" on the organisation and on the repository (Fred, task 2.4; the repository's is greyed out while the organisation's is off) [estimated: GitHub documentation, not re-read] [estimated: GitHub Actions documentation, to confirm at build]. Commits carry author and committer `github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>` and the operator's `Signed-off-by:` line from row 13 task 2.5. Staging and production each run their own copy on their own repository (invariant 9).

This adds a second writer identity on the archive beside the Publisher App of P19 (Question 1).

Why not the Worker: the Worker would need its own OpenTimestamps serialiser and parser, kept compatible with the reference client by fixtures, and one GitHub call per changed blob to hash its bytes; the workflow has the files on disk and the reference client itself. The Worker keeps only a read-only mirror (D-6), and row 13's writer is unchanged.

### D-2. What a night covers (Question 3)

- **Base:** the `head` line of the newest manifest under `proofs/` on the branch the run starts from (D-4); for the first manifest, none.
- **Covered head:** `main`'s head when the run starts (a delayed or manual run covers up to its own start). The base must be an ancestor of the head (`git merge-base --is-ancestor`), else the run stops.
- **Changed paths:** `git diff -z --name-status --no-renames <base> <head>`, or `git ls-tree -r -z --name-only <head>` when there is no base; paths are read as NUL-separated bytes, never Git's quoted form. Any path under `proofs/` is left out, so proof commits never cause a stamp. A path that is not a regular file at its side, or that holds a control character, stops the run (row 13 never writes one). A path changed and changed back inside the range is not listed; its intermediate bytes stay in Git history.
- **Name:** `proofs/<YYYY-MM-DD>/`, the UTC date of the run. A date's manifest is written once: if `proofs/<date>/manifest.txt` exists on `main` or on the branch, a later run that date only upgrades, and the newer changes wait for the next date. A night whose run fails writes nothing; the next run's base is still the last manifest's head, so its manifest covers both nights.
- **No change:** no manifest, no proof; the run still upgrades pending proofs.

### D-3. The manifest bytes

UTF-8 framing, LF line ends, final newline:

```
stillalone-manifest 1
repository stillaloneorg/archive-staging
date 2026-12-04
base <40 hex>
head <40 hex>
<64 hex> A br/br-an/ARX.0.0.197/d001.audit.json
<64 hex> A br/br-an/ARX.0.0.197/d001.md
<64 hex> D br/br-an/ARX.0.0.197/d004.md
```

- `base` is `none` for the first manifest. Hex is lowercase. The archive uses SHA-1 Git object ids [estimated: GitHub's default object format, checked at build with `git rev-parse --show-object-format`]; a commit names a whole tree, so `base` and `head` locate every listed file.
- Bytes are the Git blob's, read with `git cat-file blob <commit>:<path>`, never the working tree.
- One line per changed path: the SHA-256 of the file's bytes at `head`, `A`, the path, for a path added or changed; the SHA-256 of its bytes at `base`, `D`, the path, for a path removed, so a stranger can check what was withdrawn (row 27). A rename is a removal and an addition. The path is written as its bytes, a trailing space included.
- Lines sorted by the path's bytes (`Buffer.compare`), each path once.
- The manifest's SHA-256 is what the proof commits to. `scripts/manifest.ts` builds it; its test compares a fixture byte for byte.

For the 20-page dossier: each document adds 5 lines at about 64 + 3 + 40 = 107 bytes each [estimated: row 13's paths for `br/br-an/ARX.0.0.197/`], and the file adds one `file.yaml` line, so four documents about 2.3 KB with the header; a launch night with 200 documents published about 1,000 to 1,200 lines and 130 KB [estimated: 200 a night is a design figure, not a measured rate].

### D-4. The nightly run and its pull request

1. **Branch.** Read the open pull request from `stamp/nightly`, if any. With one, continue from its branch. Without one, start `stamp/nightly` again from `main`, replacing any leftover branch: a run whose pull request was lost costs that night, which the next manifest covers (D-2).
2. **Upgrade first**, as step 4 describes, so a calendar outage at the stamp cannot block it.
3. **Stamp.** Build the manifest (D-2, D-3). If there is one: `ots stamp proofs/<date>/manifest.txt`, which writes `manifest.txt.ots` with the pinned client's calendars (Question 2), and `status.json` with `{"state": "pending", "manifest_sha256", "submitted_at", "calendars": [the pending attestations' calendar URIs, as `ots info` names them]}`. A stamp that does not get the client's minimum of answers writes nothing for that date; the run commits the upgrades of step 2 and then exits with failure, reported by GitHub's failed-run notice; the next date covers it (D-2).
4. **The upgrade step** (run second). `ots upgrade` each pending `proofs/*/manifest.txt.ots` on its own: a non-zero exit with the client's "still pending" output leaves the proof as it is; any other failure is logged by night and does not stop the others or the new stamp. Every pending proof is tried every night. A proof that names a Bitcoin block becomes `confirmed` in its `status.json` only when the Merkle root it commits to at that height equals the root of the block header at that height read from Blockstream Explorer (two requests: the block hash at the height, then its header), and the block time is that header's own time: `"height"`, `"block_time"`, `"block_time_source": "Blockstream Explorer"`, `"confirmed_at"` (Question 4). With two Bitcoin attestations the lowest height is kept. If the explorer does not answer, or the roots differ, `status.json` stays `pending`; the upgraded `.ots` is still committed, and the check is tried again the next night [estimated: the client's library checks an attestation against a block header (`verify_against_blockheader`, as the Fable review read it); confirmed at build, task 3.1, and if it cannot, `confirmed` waits for Fred's decision].
5. **Commit.** Stage only the named files (`manifest.txt`, `manifest.txt.ots`, `status.json` of the nights that changed); delete the client's `.bak` files. Files change only when a night is stamped, its proof is upgraded or it is confirmed, so a night with nothing new makes no commit, no push and no pull request.
6. **Push and pull request.** Push `stamp/nightly` with `--force-with-lease` against the tip read in step 1; open its pull request if none is open, titled "Stamp proofs"; each commit names its date. One pull request carries every night not yet merged. If the lease fails (Fred merged or the branch moved), the run stops and the next night starts again from step 1.

Fred merges the pull request, as every archive change while private (the archive's rule; row 13 Question 1). The workflow never writes to `main` and never touches a path outside `proofs/`. Because the pull request is opened with `GITHUB_TOKEN`, row 13's `verify.yml` does not run on it; `stamp.yml` runs `node --test scripts/` before committing, Required checks cannot depend on paths, so when merge rules are switched on at launch (221) Fred either closes and reopens the stamp pull request, which runs `verify.yml` with no document to check, or merges it with an administrator's bypass; chosen at launch (task 7.4).

### D-5. Migration `0011_nightly_stamp.sql`

Row 13 takes `0010`. If another change lands `0011` first, this one takes the next free number.

```sql
CREATE TABLE stamp_files (
  night TEXT NOT NULL,              -- YYYY-MM-DD, the proofs/ folder
  path TEXT NOT NULL,
  sha256 TEXT NOT NULL,             -- bytes at the manifest's head
  PRIMARY KEY (night, path)
);
CREATE INDEX stamp_files_path ON stamp_files(path, sha256);
```

The table mirrors the manifest's `A` lines, written in the same batch as the night's E9 `written`; `D` lines stay in Git, where row 27 reads them. It goes into `export.ts`'s `tables`.

### D-6. The desk's mirror and E9

`mirrorStamps(env, at)` in `src/desk/stamps.ts` runs as `runJob(env.DB, "stamps", at, …)` in the minute case when the minute of `at` is 7, so once an hour; its failure is recorded in R8 and logged as one fixed line, as row 13's job, and every error it throws is a fixed message (row 13's `Archive GitHub HTTP <status>` and token messages, `archiveFor`'s `unknown environment`, `Archive GitHub reply`, `stamp manifest`, `stamp overdue`, `proof overdue`), so no text of a file reaches `job_runs.note`.

1. Mint a token with `installationToken` for `archiveFor(env.ENVIRONMENT)` with `contents: read`; `GET git/ref/heads/main` gives the pinned head; `GET git/commits/<head>` and `GET git/trees/<root>` find `proofs`. No `proofs` entry → nothing to mirror (healthy idle). Else `GET git/trees/<proofs sha>`, refused if `truncated`, lists the nights (`YYYY-MM-DD` trees only).
2. For each night without an E9 `confirmed`, on its own (a failure on one night is recorded and stops the run after the nights already written): read the night's tree and its `status.json` blob, which must parse with the fields of D-4 (`stamp manifest` otherwise).
   - No E9 `written`: `manifest.txt`, `manifest.txt.ots` and `status.json` must all be in the night's tree. Read `manifest.txt` with `GET git/blobs/<sha>`; its `repository` line must name this environment's repository and its SHA-256 must equal `status.json`'s `manifest_sha256`. Then one `write(db, "stamp", "<night>/written", …)`: the E9 `written` (`item` = night, `n` = lines, `ref` = the pinned head, `detail` = `{"manifest_sha256", "manifest_blob", "proof_blob", "base", "head", "submitted_at", "calendars"}`) and the manifest's `A` lines in `stamp_files`, as multi-row inserts of at most 25 rows (4 bound parameters each, 100 per statement).
   - `status.json` says `confirmed` (with the three files present; possibly in the same run as `written`, when a night first reaches `main` already confirmed), and its `manifest_sha256` and the night's `manifest.txt` blob are the `manifest_sha256` and `manifest_blob` of the night's E9 `written` (`stamp manifest` otherwise): `write(db, "stamp", "<night>/confirmed", …)` with `ref` = the pinned head and `detail` = `{"proof_blob", "height", "block_time", "block_time_source", "confirmed_at"}`.
3. The count is the number of nights the run wrote for; under overlap two runs may both count one night, since `write` returns the same receipt to both [accepted: a count, not a total].

The desk mirrors the workflow's reading; it does not check the proof against Bitcoin (the stranger's node does, D-8). Idle cost: 1 token and 4 reads an hour, plus 1 tree and 1 blob read for each unconfirmed night; in D1 the nights lookup, the health queries below and `runJob`'s 2 writes [estimated: count of the calls above]. Overlap and retries are safe: each E9 key admits one event, `write` returns the first receipt, and `stamp_files` rows are written in the same batch as their `written` event, so a failed batch writes neither.

**Health in R8**, checked after the mirror so an overdue cause never blocks writing new nights, and recomputed each hour, so a note stays while its cause lasts (up to the 7-day window): the run fails with `stamp overdue` when an E6 written in the last 7 days and more than 60 hours ago still has a file without a match (D-7's rule, any night), in one set-based query whose plan is recorded at build (minute 7 shares the invocation's query budget with the other minute jobs); with `proof overdue` when a night has been `written` for more than 72 hours without `confirmed` (Question 5). A failed night writes no E9: there is nothing in Git to mirror; GitHub's failed-run notice and `stamp overdue` carry it.

### D-7. The stamp state of a document (F-23)

For each `path`, `sha256` in the document's latest E6 `detail.files`:

- **A document file** (`dNNN.*`) matches an `A` line with that path and SHA-256.
- **`file.yaml`** matches an `A` line with that path and SHA-256, or any `A` line of that path in the night that matches the document's own files or a later one: a sibling's publication may supersede it, even in the same night (row 13 hand-off), and a published document's range cannot change (row 08 D-6). `D` lines never match.

The verifier (D-8) needs only exact matches: it hashes the checked-out bytes, which are the latest listed ones or not yet stamped.

`stampState(db, document)` in `stamps.ts`, D1 only: it finds the E6 by its key `publication:<document>:1` (row 13's lookup), then:

- No E6 → `null` (not published).
- Each file takes, among its matches in nights with E9 `confirmed`, the lowest height (the earliest confirmation); a pending copy never hides a confirmed one. Every file with such a match → `{state: "stamped", night, height, block_time, block_time_source, files}` for the highest of those heights, the later night on a tie.
- Otherwise `{state: "pending", reason, since}`: `nightly` while some file has no match ("waiting for the nightly stamp"; `since` = the E6's time), `bitcoin` while every file matches but some only in a `written` night ("waiting for Bitcoin"; `since` = the latest such night's `submitted_at`).
- A failed query raises; the page shows "—" and a reason, never a state (invariant 2).

With one revision per document at launch (row 13 Question 4) a document cannot change after its stamp; the row that builds corrections extends the rule to later revisions (each E6 names its own files).

### D-8. The stranger's check

Row 13's `scripts/verify.ts <document> --stamp` adds, after its text checks, at the checked-out commit:

1. Each of the document's files hashed from its blob; for each, a manifest under `proofs/` with an `A` line of that path and SHA-256.
2. For each manifest used: `manifest.txt.ots` and `status.json` exist (else exit 2); `ots info manifest.txt.ots` (the pinned client, found in `.ots/bin/` or on `PATH`, which `--stamp` requires) names the manifest's SHA-256 as the file digest, and `status.json`'s `manifest_sha256` equals it (else exit 1); `status.json` says `confirmed` (else exit 3). Among several matches of one file, a confirmed manifest is used before a pending one.
3. Print each manifest used and its `ots verify` command.

Exit codes, the first that applies in the order 2, 1, 3: `2` usage or a missing file (unchanged); `1` a hash or digest differs; `3` pending: a file in no manifest yet, or a manifest not yet confirmed, with the reason printed; `0` every file is in a manifest whose proof commits to it and whose status is confirmed.

The recipe in the archive's README, which row 16 and About link (R070); the stranger checks out `main`, or any commit holding the confirmed proofs:

```
git clone https://github.com/stillaloneorg/archive && cd archive
python3 -m venv .ots && .ots/bin/pip install --require-hashes -r scripts/stamp-requirements.txt
node scripts/verify.ts br/br-an/ARX.0.0.197/d001 --stamp
.ots/bin/ots verify proofs/2026-12-04/manifest.txt.ots
```

`ots verify` checks each proof against the stranger's own Bitcoin node and prints the block and its time; without a node it can say only that a node is needed, and an explorer would ask the stranger to trust its view of the chain [estimated: `platform-facts.md` section 8]. The staging run follows the same recipe on `archive-staging` (task 7.3).

## Expected cost (P21)

[estimated: count of the steps in this design; measured on staging in `docs/nightly-stamp-cost.md`]

| Night | Workflow | Calendars | Desk (hourly) |
| --- | --- | --- | --- |
| Idle (nothing changed, nothing pending) | one short run, no commit | 0 | 1 token, 4 GitHub reads; the nights lookup, 2 health queries and `runJob`'s 2 writes in D1 |
| Stamp | `git diff`, hashing the changed files, 1 commit, 1 pull request | the client's submissions (four endpoints in 0.7.2) | + per unconfirmed night 1 tree and 1 blob read; once, the manifest and 1 batch of about `lines / 25` inserts |
| Upgrade | 1 commit when a proof is upgraded or confirmed; 2 explorer requests per new height | 1 request per pending calendar branch [estimated: OpenTimestamps protocol, to confirm] | + 1 event |

- **Hashing.** Row 13's 20-page document is about 290 KB of files [estimated: row 13 Expected cost]; hashing it takes milliseconds on the runner.
- **D1 per night written.** 1,200 lines are 48 inserts and 1 event in one batch, far under 1,000 queries [estimated: D-3's launch figure].
- **Actions minutes.** One run a night of about a minute, mostly installing the client; private repositories on the free plan have a monthly allowance [estimated: GitHub's plan page, not read today], so about 30 minutes a month for `archive-staging`; at launch the repositories are public.
- **Waiting for Bitcoin** is reported apart from cost: the time from submission to a confirmed proof, measured on staging (task 7.2).
- **Pages.** None changes: 0 bytes added to any page, script or style [measured: file boundary of this change]. Nothing runs on a page request; F-23 is one D1 query per document page (row 16).

## Risks

- **Fred's nightly merge.** Until he merges, a night's proof is not on `main` and the desk shows "waiting for the nightly stamp"; nights accumulate on one pull request, so a late merge loses nothing.
- **The client and calendars change.** The client is pinned with its dependencies; a calendar that stops answering is absent from that night's `calendars`; below the client's minimum the night fails and the next one covers it.
- **The explorer's header and block time** are one third party's; they are labelled, and the stranger's own node is the check (Question 4).
- **`status.json` and E9 are the workflow's reading** of the proof, not proof itself; `ots verify` is what a stranger trusts.
- **`file.yaml`'s rule** accepts a later listing of the path; a scan fingerprint changed in the registry and written by a sibling's publication would then match [accepted: rare; the document's own files must match exactly, and the index history shows any reload].
- **R8 is last-writer-wins.** `runJob` updates by job name, so two overlapping runs can leave the older one's outcome [accepted: as every job on `main`; the hourly run corrects it].
- **A same-date manual run** after the night's manifest waits a day for its changes (D-2).
- **A lost stamp pull request** (pushed, never opened) costs its night; the next manifest covers it (D-4).
- **A proof whose Bitcoin header check fails** (a lying calendar or a reorganisation) never confirms, since the client stops asking once its proof is complete; `proof overdue` then stays. Recovery is by hand, as the archive README says: stamp the same manifest again on a branch and merge it [accepted: rare].

## Rollback

Disable the workflow in `archive-staging` (or merge a pull request that removes it); remove the `stamps` line from the minute case and deploy. Keep `proofs/`, E9 and `stamp_files`. Pending proofs resume from their own files when the workflow returns. No archive history rewrite.

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Worker cron submits, combines and upgrades proofs with `fetch` and `crypto.subtle` | Prompt items 4 and Question 1 (default Worker; an archive Action only "if reference-client interoperability or the paid limits rule it out") | Question 1, answered (a): the archive workflow with the reference client, because the Worker path needs a hand-written proof format that no source has checked and one GitHub call per changed file; the Worker keeps a mirror |
| Close the preceding UTC civil day; retry each missed day's frozen range | Prompt item 1 and Question 3 | Question 3, answered (a): a night covers everything since the previous manifest's head up to the run's start; a missed night folds into the next |
| E9 `failed` with key `…/failed/<scheduled-at>` | Prompt item 5 | The inventory names E9 `written` and `confirmed`; a failed night leaves nothing in Git to mirror; R8 and GitHub's run notice carry it (D-6) |
| Keys `<env>/<day>/…` | Prompt item 5 | `<night>/…`: each environment has its own database (invariant 9) |
| Reuse row 13's range of merged commits | Prompt "Facts to check" | Row 13 keeps no cursor; the range is the previous manifest's head (D-2) |
| E6 `revised`, an English correction with an unchanged raw | Prompt items 3 and 7 | No corrections before row 18 (row 13 Question 4); D-7's rule is per E6 and extends to revisions unchanged |
| The verifier in Python | Prompt items 6 and 9 of row 13 | Row 13's `verify.ts` (row 13 Question 2, answered (a)) gains `--stamp` and uses the pinned client for the proof |
| Row 14 opens its nightly pull request the way row 13's writer does | Row 13's hand-off table | The archive workflow opens it with its own `GITHUB_TOKEN` (Question 1, answered (a)); the Worker only reads, with `installationToken` |
| Who merges the nightly pull request | Prompt Question 4 (default: Fred) | A decision, not a question: the archive's rule is that Fred merges every change while private, as row 13 Question 1, answered (a), keeps for documents |
| How removed paths appear | Prompt Question 7 (default: old path, last hash, deletion marker) | A decision, not a question: every changed path is listed, a removal by its last bytes (D-3), so row 27's withdrawals are stamped |
| `src/desk/stamp.ts` with the calendars, a new cron if needed | Prompt "Boundary of files" | `src/desk/stamps.ts` mirrors only; no new cron |
| Overdue at "the next nightly upgrade" | Prompt Question 6 | Question 5, answered (a): 60 hours for a published file without a manifest, 72 hours for a written night without confirmation, both in R8 |
| One answer of three calendars suffices | Prompt Question 2 | Question 2, answered (a): the pinned client's own minimum (two in 0.7.2) |
| R8 tracks submit and upgrade separately | Prompt item 5 | One `stamps` job in R8 with `stamp overdue` and `proof overdue`; the workflow's own failures show in GitHub's run notice |
| Status page shows the stamp | Plan row 25 | Row 25 is on `main` and reads only `totals`; R8 `stamps` is ready for a later change to `/status` |

## Questions put to Fred

Kept as asked, with their options. Fred chose (a) on all five (P126); the answers are under Answers below, and this design builds them.

1. **Where does the stamp run?** (a) A nightly workflow in the archive repository with the OpenTimestamps reference client at a pinned version, using the workflow's own token; it writes the manifest and proofs and opens the pull request; the Worker only reads what landed; `verify.yml` does not run on that pull request; a second writer identity on the archive beside the Publisher App (P19). (b) The Worker's cron submits to the calendars and upgrades proofs itself, as the prompt proposed, and opens the pull request with the Publisher App like row 13. (a) uses the reference client itself, so no proof format has to be rewritten and checked, and hashes files on disk instead of downloading each one; it needs Actions on the private repository and one setting. (b) needs no Actions but a serialiser and parser kept compatible with the client by fixtures.
2. **Which calendars, and how many answers suffice?** (a) The pinned client's defaults: in 0.7.2, four calendar endpoints and two answers [estimated: client source read by the Astra review; confirmed at pin, task 3.1]; each night's `status.json` lists those that answered; only the manifest's digest, blinded by the client, leaves the runner. (b) A list and minimum chosen by you. (a): the client's list is what strangers' clients trust.
3. **What does a night cover?** (a) Everything merged to `main` since the head the previous manifest covered, up to the run's actual start (02:30 UTC, later if GitHub delays it or you start it by hand); the folder is named by the run's date. (b) Exactly up to a fixed cutoff (for example midnight UTC), which needs `main`'s head at that moment recorded by the desk, because a merge's commit date does not say when it reached `main`. (a) needs nothing recorded outside Git, and a failed night folds into the next.
4. **How is block time shown?** The proof's height, the explorer's header check and its block time are stored either way. (a) The Document page shows the height and the time, labelled "Block time from Blockstream Explorer"; a stranger's own node is the check. (b) Height only. (a) answers "when" for readers without a node.
5. **When is a stamp overdue?** (a) A published file still in no manifest 60 hours after its E6, or a written night not confirmed 72 hours after it, fails the desk's `stamps` job in R8 and keeps being retried. (b) 36 and 48 hours. (c) 96 hours and 7 days. (a): a file published just after a run waits about 24 hours for the next manifest plus Fred's merge and the hourly mirror, so 60 hours allows one missed night or a late merge; 72 hours is many times the "few hours" the client documents for confirmation [estimated: `platform-facts.md` section 8].

## Answers

Fred approved the proposal on pull request 66 on 2026-12-03 at about 11:25 with (a) on all five questions ("207a"), in the chat of S-037, recorded in `14-panel/decisoes.md` as P126. Every answer is the default this design already builds.

1. **Where does the stamp run?** **Chosen: (a)** ("207a"): the stamp runs in a nightly workflow of the archive repository with the pinned OpenTimestamps client.
2. **Which calendars, and how many answers suffice?** **Chosen: (a)** ("207a"): the client's default calendars, and its own minimum of answers.
3. **What does a night cover?** **Chosen: (a)** ("207a"): a night covers everything merged since the previous manifest, up to the run's start.
4. **How is block time shown?** **Chosen: (a)** ("207a"): block height and time are shown with their source, "Block time from Blockstream Explorer".
5. **When is a stamp overdue?** **Chosen: (a)** ("207a"): overdue at 60 hours unstamped or 72 hours unconfirmed.

**Ease of use first, efficiency second (P123).** No volunteer installs, runs or reads anything for this change: agents' instructions are unchanged, the stamp runs in the archive's own workflow, the desk mirrors it on its own, and row 16's Document page will show "stamped" or "stamp pending" from `stampState`. Only a stranger who wants to check the proof installs the client, through the four-line recipe, and needs their own Bitcoin node for the full check. One stamp a night covers every changed file through free calendars, the Worker carries no proof code, an idle hour costs the desk one token and four GitHub reads, and no page gains a byte; after the one-time setup (task 2.4), Fred's part is one merge a night, and a late merge carries every night not yet merged.

## What rows 15, 16, 25 and 27 can rely on

| Name | File | Use |
| --- | --- | --- |
| `proofs/<date>/manifest.txt`, `.ots`, `status.json` | archive | 15's and 34's stranger check; 27's withdrawals appear as `D` lines |
| E9 `stamp` `written`, `confirmed` | `events` | key `<night>/written`, `<night>/confirmed`; `item` = night; `n` = lines; `confirmed` carries height, block time and source |
| `stamp_files` | `0011` | the files each manifest lists as added or changed |
| `stampState(db, document)` | `src/desk/stamps.ts` | F-23 on the Document page (16) |
| R8 `stamps` | `job_runs` | a later change to `/status` (25): last mirror, `stamp overdue`, `proof overdue` |
| `verify.ts --stamp`, exit 3 | archive | the recipe (R070) |

- Row 16 shows the height and the block time labelled "Block time from Blockstream Explorer" (Question 4 (a), P126); `stampState` returns both and the source.

## Review notes

Draft `8ab1001` was reviewed by Astra (Codex, high, read-only) and Gemini Neon (high, plan mode). Both: not ready. One fix round applied both; where both raised the same point it is listed once.

| Finding | Source | Decision |
| --- | --- | --- |
| The mirror trusts `status.json`; a missing or swapped proof can be marked confirmed | Astra 1, Neon 14 | Partly: the manifest, proof and status must be present together, the manifest's SHA-256 must match `status.json`, blob ids are recorded, `confirmed` needs a changed proof blob (D-6). Parsing the proof in the Worker refused: the stranger's `ots verify` is the check |
| A height plus a block time does not prove the block commits to the manifest | Astra 2 | Accepted: `confirmed` needs the proof's root at that height to equal the explorer header's (D-4), confirmed at build |
| `file.yaml` exception too loose; lives only in D1 | Astra 3, Neon 3 | Accepted: `A` lines only, `file.yaml` matched from the document's own night on, from Git facts (D-7; simplified after Fable's review). Comparing fingerprints at both commits refused (accepted risk) |
| The first production run stamps the skeleton | Astra 4 | Accepted: the workflow goes to `archive-staging` only; `archive` at launch (task 7.4) |
| A same-date run overwrites the manifest | Astra 5, Neon 2 | Accepted: a date's manifest is written once (D-2) |
| Branch races, deletion after merge, lost pull request creation | Astra 6, Neon 10 | Accepted: `concurrency`, `--force-with-lease`, a leftover branch with unmerged proofs is reused (D-4) |
| The recipe checks out a commit without proofs | Astra 7, Neon 3 | Accepted: check out `main` or a commit holding the proofs; staging follows it on `archive-staging`. A separate `--at` commit refused: one revision per document at launch |
| `ots upgrade` exits non-zero while pending; `.bak` files; empty commits | Astra 8, Neon 5 | Accepted (D-4) |
| Overdue measured by event order, not coverage; upgrade stalls unseen | Astra 9, Neon 8 | Accepted: coverage-based `stamp overdue` and `proof overdue` (D-6, Question 5) |
| Contents listing absent before the first proof, capped at 1,000 | Astra 10, Neon 4 | Accepted: tree reads, absent `proofs` is idle |
| "A GitHub failure writes no E9" cannot hold across nights | Astra 11 | Accepted: per night |
| Overlapping runs: shared receipts, R8 last writer | Astra 12 | Partly: the count is nights written; R8's last-writer behaviour is `main`'s, a Risks line |
| Cap of 30 upgrades starves later proofs | Astra 13, Neon 13 | Accepted: every pending proof every night |
| Submission time and calendars lost on a late merge | Astra 14 | Accepted: `submitted_at` and answering calendars written at submission; `ref` is the pinned head |
| Path bytes, quoting, ancestry, sorting | Astra 15, Neon 7 | Accepted (D-2, D-3); trailing spaces allowed and written as bytes |
| Q1 bundles where hashing runs and who publishes; `GITHUB_TOKEN` starts no checks | Astra 16, Neon 1 | Partly: the no-checks fact and the launch rule stated (D-4, Question 1); row 13's writer is unchanged; a second writer path refused |
| Q2 has no named default | Astra 17 | Accepted: 0.7.2's defaults named, labelled as read by the reviewer |
| Verifier tests do not exercise the stamp checks | Astra 18 | Accepted: tests change only a digest, a proof or a status; the same-block test renamed to what it measures |
| No rule among several matching nights | Astra 19, Neon 12, Neon 23 | Accepted (D-7, D-8) |
| One insert per line exceeds D1 limits | Astra 20, Neon 6 | Accepted: inserts of at most 25 rows; the "rebuilt at any time" claim removed |
| Options do not match the build | Astra 21, Neon 15 | Accepted: Question 3 names the actual start, Question 4 is display only, Question 5 has concrete options, the removal question became a decision |
| A second proof reader in Node; noisy `status.json` rewrites | Astra 22, Neon 15 | Accepted: `--stamp` uses `ots info`; `status.json` changes only on stamp or confirmation; `overdue` and `checked_at` cut |
| Explorer failure undefined | Neon 9 | Accepted: the proof stays pending |
| `pip` hash syntax, dependencies, PEP 668 | Neon 11 | Accepted: hashed requirements file, virtual environment |
| `stampState` E6 lookup, tie-break, `since` | Neon 12 | Accepted |
| Git identity and sign-off on a fresh runner | Neon 16 | Accepted (D-1, task 4.1) |
| Missing scenarios | Neon 17 | Accepted for wrong repository, absent `proofs`, sibling `file.yaml`, `D` lines; the rest as untitled tests |
| Status page already on `main` | Neon 18 | Accepted: stated; wiring `stamps` into `/status` left to a later change |
| Call counts, task number, easter-egg task placement, `n`, error list | Neon 19 to 22 | Accepted |

The final text (`a83a52c`) was reviewed by Fable: approve-with-fixes, one blocker. Applied in one commit: E9 `confirmed` no longer needs a changed proof, so a night that reaches `main` already upgraded or confirmed is still confirmed (B1); the `file.yaml` rule simplified to the document's own night or later, `started` cut, the verifier exact-match only (S1, S2); exit-code order and the status digest check (S3); overdue at 60 hours with the rationale corrected (S4); with no open pull request the branch always restarts from `main` (S5); the organisation-level Actions setting (S6); upgrades before the stamp (S7); the client found in `.ots/bin` (S8); the launch merge mechanism named (S9); nits N1 to N10, including `stamp_files` holding only `A` lines and the site's proof fixtures as placeholders.

D-6, the `confirmed` bullet: amended in the build's fix round on the review's finding 3 (decision 188).
