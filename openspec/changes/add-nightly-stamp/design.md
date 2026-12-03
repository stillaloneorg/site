## Context

Row 14 stamps, once a night, the list of archive files that changed, keeps the Bitcoin proof in the archive, and lets the desk and a stranger tell whether a document's published revision is stamped. It builds on row 13 (`add-git-publication`), whose proposal this branch carries and which is not built; where this design calls row 13's names it uses the signatures row 13's design fixes. Facts were read on `main` at `5ea7a4c` (since then `main` took only staging fixes, `6828230`, P121), on row 13's proposal as fixed after its three reviews (`9ff9a02`, pull request 62) and on the archive repositories. Nothing is archived yet (P61).

| Fact | Where | Consequence here |
| --- | --- | --- |
| The crons are `* * * * *` (totals, registry, lease sweep; row 13 adds publication) and `0 2 * * *` (the export); each job runs through `runJob`, which writes R8 (`job_runs`). | `wrangler.jsonc`, `src/index.tsx`, `src/desk/jobs.ts` | The desk's mirror runs inside the minute case once an hour; no new cron (D-6). |
| `events` admits `kind = 'stamp'` with any `action` and `UNIQUE (kind, idem_key)`; triggers refuse update, delete and replacement. The data inventory names E9 `written` and `confirmed`, with the manifest of changed-file hashes, block height and block time. | `migrations/0001_desk.sql`, `12-plan/data-inventory/sources.md` E9 | Two actions, one key each per night (D-6). |
| Row 13: one folder per holder file, `<country>/<project>/<file>/` with `file.yaml`, `dNNN.md`, `dNNN.en.md`, `dNNN.raw-1.md`, `dNNN.raw-2.md`, `dNNN.audit.json`; E6 `finished` keyed `publication:<document>:<revision>` with `detail.files` = path → SHA-256 of the bytes it landed; a published document's range cannot change (row 08 D-6); there are no corrections before row 18 (row 13 Question 4); `file.yaml` in an E6's `files` is shared by the file's documents and a sibling's publication may supersede it the same day (row 13 hand-off); `archiveFor(environment)` gives `archive-staging` or `archive`, and `installationToken(env, repository, permissions, label, fetchFn)` mints a token for one `stillaloneorg/` repository; every error the job throws is a fixed message (row 13 D-6); the archive's `.gitattributes` holds `* -text`; `scripts/verify.ts` exits 0, 1 or 2; Fred merges every archive pull request while private and turns on automatic deletion of merged branches (row 13 task 2.7). Row 13 keeps no cursor over the archive's history. | row 13 `design.md` D-2 to D-8 | The manifest lists those files; F-23 matches E6 `files` against stamped lines (D-7); `verify.ts` gains the stamp check (D-8). |
| The archive repositories are private and hold the skeleton; their rule is that Fred merges every change; GitHub's free plan does not enforce merge rules on private repositories (221). | archive `CLAUDE.md`, decision 221 | The nightly pull request is Fred's to merge, as every archive change (D-4). |
| OpenTimestamps: free public calendars, no account or wallet, no node needed to stamp; a proof is pending first and is upgraded "a few hours" later with `ots upgrade`; full verification needs a Bitcoin node, a pruned one is enough. | `08-brainstorm/platform-facts.md` section 8 [read 2026-11-29] | The reference client does both steps (Question 1); the stranger's check names the node (D-8). |
| The reference client's default calendars, its minimum number of answers, the random nonce it adds before submitting, the binary layout of a `.ots` file and the text of `ots info` are not in the planning sources. | — | Not relied on as facts: each is read from the pinned client at build and recorded (task 3.1); the design depends only on the client's commands and exit codes. |

Planning sources read: `12-plan/14-prompt-add-nightly-stamp.md` (written 2026-12-02, before row 13's design; every difference is in the Contradictions table), `00-brief.md`, `plan-final.md` rows 13 to 16 and 25; `data-inventory/sources.md` (E6, E9, R8, F-23, the proof files), `freshness.md`; walkthrough R070, R071 and R099; `08-brainstorm/decisions-2026-11-28.md` (71, 73, 97, 101, 182, 210, 214) and `platform-facts.md` sections 2, 7 and 8; `14-panel/decisoes.md` through P121 (P8, P19, P21, P24, P118); `comum-executoras.md` (Performance).

## Goals / Non-Goals

Goals: every archive file that changes is listed by its path and the SHA-256 of its bytes in one nightly manifest whose Bitcoin proof is in the archive; proofs are upgraded until confirmed; the desk knows, without reading Git on a page request, which manifests are written and confirmed and which files they list; a document's revision is "stamped" only when every file it landed is in a confirmed manifest; a stranger checks it all from a clean checkout with the reference client and their own node.

Non-goals: Algorand and per-event stamps (97); the Document and Status pages that show the state (16, 25); removals (27); stamps of anything outside the archive repository; production writes before launch.

## Decisions

### D-1. Where the stamp runs (Question 1)

A scheduled workflow in each archive repository, `.github/workflows/stamp.yml`, at `30 2 * * *` UTC and on manual dispatch, runs the OpenTimestamps reference client at a version pinned in the workflow (`pip install opentimestamps-client==<version>` with its hash, read at build). It needs a full checkout of the repository (`fetch-depth: 0`), Node.js 24 for the archive's scripts and Python for the client. No secret: it uses the workflow's own `GITHUB_TOKEN` with `contents: write` and `pull-requests: write`, which needs the repository setting "Allow GitHub Actions to create and approve pull requests" (Fred, task 2.4) [estimated: GitHub Actions documentation, to confirm at build]. Staging and production each run their own copy on their own repository (invariant 9).

Why not the Worker: the Worker would need its own OpenTimestamps serialiser and parser, kept compatible with the reference client by fixtures, and the full list of changed files with one GitHub call per changed blob to hash its bytes; the workflow has the files on disk and the reference client itself. The Worker keeps only a read-only mirror (D-6).

### D-2. What a night covers (Question 3)

- **Base:** the `head` line of the newest manifest under `proofs/` on the branch the workflow writes to (D-4); for the first manifest, none.
- **Covered head:** `main`'s head when the workflow starts.
- **Changed paths:** `git diff --name-status --no-renames <base> <head>`, or every path at the head when there is no base; any path under `proofs/` is left out, so proof commits never cause a stamp. A path changed and changed back inside the range is not listed, and its intermediate bytes are not stamped; they stay in Git history.
- **Name:** `proofs/<YYYY-MM-DD>/`, the UTC date of the run. A night whose workflow fails writes nothing; the next run's base is still the last manifest's head, so its manifest covers both nights. There is no frozen range to retry.
- **No change:** no manifest, no proof; the run still upgrades pending proofs.

A merge between midnight and 02:30 UTC belongs to the manifest dated that morning (R071's cutoff at the job hour). Truncated history cannot occur: the workflow reads the local clone, and `git diff` fails if the base commit is not in it, which stops the run.

### D-3. The manifest bytes (Question 6)

UTF-8, LF line ends, final newline, no trailing spaces:

```
stillalone-manifest 1
repository stillaloneorg/archive-staging
date 2026-12-04
base 3f2c…(40 hex)
head 9a1d…(40 hex)
4be1…(64 hex) A br/br-an/ARX.0.0.197/d001.audit.json
77c0…(64 hex) A br/br-an/ARX.0.0.197/d001.md
0d3a…(64 hex) D br/br-an/ARX.0.0.197/d004.md
```

- `base` is `none` for the first manifest. Hex is lowercase. The archive uses SHA-1 Git object ids [estimated: GitHub's default object format, checked at build with `git rev-parse --show-object-format`]; a commit names a whole tree, so `base` and `head` locate every listed file.
- Bytes are the Git blob's, read with `git cat-file blob <commit>:<path>`, never the working tree (row 13's `* -text` makes them equal anyway).
- One line per changed path: the SHA-256 of the file's bytes at `head`, `A`, the path, for a path added or changed; the SHA-256 of its bytes at `base`, `D`, the path, for a path removed (the stranger checks the old bytes at `base` and their absence at `head`). A rename is a removal and an addition (`--no-renames`).
- Lines sorted by the path's UTF-8 bytes; each path once. A path with a control character, a tab or a newline stops the run (row 13 never writes one).
- The manifest's SHA-256 is what the proof commits to. `scripts/manifest.ts` builds it; its test compares a fixture byte for byte.

For the 20-page dossier: each document adds 6 lines at about 64 + 3 + 40 = 107 bytes each [estimated: row 13's paths for `br/br-an/ARX.0.0.197/`], so four documents and `file.yaml` about 2.7 KB with the header; a launch night with 200 documents published about 130 KB [estimated: 200 a night is a design figure, not a measured rate; 00-brief's 200,000 pages over months].

### D-4. The nightly run and its pull request

1. Check out the branch `stamp/nightly` if a pull request from it is open; else start it from `main`, replacing any leftover branch of that name (automatic deletion removes it after each merge).
2. Build the manifest (D-2, D-3). If there is one: `ots stamp proofs/<date>/manifest.txt`, which writes `manifest.txt.ots` with the client's default calendars (Question 2). A run where no calendar answers fails, writes nothing for that night, and is reported by GitHub's failed-run notice; the next night covers it (D-2).
3. `ots upgrade` every `proofs/*/manifest.txt.ots` whose `status.json` says `pending`, oldest first, at most 30 [estimated: a design choice; one night a month of backlog]. A proof is replaced at its own path; the client keeps the calendar branches it does not upgrade.
4. Write `proofs/<date>/status.json` for each night stamped or upgraded: `{"state": "pending" | "confirmed", "calendars": [the pending calendars' URLs], "height": n | null, "block_time": unix seconds | null, "block_time_source": "Blockstream Explorer" | null, "checked_at": unix seconds}`, from the client's `ots info` and, for a new height, the block header time read from Blockstream Explorer's public API (Question 4). `scripts/stamp-status.ts` parses `ots info` with fixtures recorded from the pinned client (task 3.1).
5. Commit what changed under `proofs/` (signed off by the operator, as row 13's commits) and push `stamp/nightly`; open its pull request if none is open, titled "Stamp <date>" (or "Upgrade proofs <date>" on a night with only upgrades). One pull request carries every night not yet merged, so Fred merges at most one at a time.

Fred merges the pull request, as every archive change while private (the archive's rule; row 13 Question 1). The workflow never writes to `main` and never touches a path outside `proofs/`; row 13's verify workflow finds no document in it and runs only the script tests.

**Overdue (Question 5):** a proof still pending 24 hours after its night is listed as overdue in `status.json` (`"overdue": true`) and stays pending; it is upgraded again every night.

### D-5. Migration `0011_nightly_stamp.sql`

Row 13 takes `0010`. If another change lands `0011` first, this one takes the next free number.

```sql
CREATE TABLE stamp_files (
  night TEXT NOT NULL,              -- YYYY-MM-DD, the proofs/ folder
  path TEXT NOT NULL,
  sha256 TEXT NOT NULL,             -- bytes at the manifest's head, or at its base for a removal
  removed INTEGER NOT NULL CHECK (removed IN (0, 1)),
  PRIMARY KEY (night, path)
);
CREATE INDEX stamp_files_path ON stamp_files(path, sha256);
```

The table mirrors manifest lines already in Git; it is rebuilt from the archive at any time. It goes into `export.ts`'s `tables`.

### D-6. The desk's mirror and E9

`mirrorStamps(env, at)` in `src/desk/stamps.ts` runs as `runJob(env.DB, "stamps", at, …)` in the minute case when the minute of `at` is 7, so once an hour; its failure is recorded in R8 and logged as one fixed line, as row 13's job, and every error it throws is a fixed message (`Archive GitHub HTTP <status>`, `Archive GitHub reply`, `stamp manifest`, `stamp overdue`), so no text of a file reaches `job_runs.note`.

1. Mint a token with `installationToken` for `archiveFor(env.ENVIRONMENT)` with `contents: read`; `GET git/ref/heads/main`. No cursor is kept: the next step is one listing an hour.
2. `GET contents/proofs?ref=<head>` lists the nights. For each night without an E9 `confirmed`: read `status.json`; if the night has no E9 `written`, read `manifest.txt`, check that its `repository` line names this environment's repository, and write in one batch through `write(db, "stamp", "<night>/written", …)` the E9 `written` (`item` = night, `ref` = the commit that added the manifest, from `GET commits?path=proofs/<night>/manifest.txt&sha=<head>&per_page=1`, `detail` = `{"manifest_sha256", "base", "head", "calendars"}`) and the manifest's lines in `stamp_files`. If `status.json` says `confirmed`: `write(db, "stamp", "<night>/confirmed", …)` with `ref` = the commit that last changed the `.ots` and `detail` = `{"height", "block_time", "block_time_source"}`.
3. Count the events written.

Idle cost: 1 token and 1 ref read and 1 directory listing an hour; reading only when a night is unconfirmed [estimated: count of the calls above]. Overlap and retries are safe: each E9 key admits one event, `write` returns the first receipt, and `stamp_files` rows are written in the same batch as their `written` event, so a failed batch writes neither.

R8 for `stamps`: last attempt, last success, outcome. When an E6 is more than 36 hours old and no E9 `written` has been appended after it, the run ends `failed` with the note `stamp overdue`, so the Status page (25) shows a dead stamp as a failure, not as idle [estimated: 36 h is a design choice, one missed night plus margin].

E9 has two actions, `written` and `confirmed` (the inventory's E9). A failed night writes no E9: there is nothing in Git to mirror; GitHub's failed-run notice and R8's `stamp overdue` carry it (Question 5); the note is recomputed every hour, so it stays while the condition lasts.

### D-7. The stamp state of a document (F-23)

`stampState(db, document)` in `stamps.ts`, D1 only:

- No E6 → `null` (not published).
- For each `path`, `sha256` in the latest E6's `detail.files`: a match is a `stamp_files` row with that path and SHA-256 and `removed = 0`. For `file.yaml` only, a row with that path in a night at or after the E6's night also matches, because a published document's range and pages cannot change while the file's other documents change `file.yaml` (row 08 D-6, row 13 D-3).
- Every file matched in nights that have E9 `confirmed` → `{state: "stamped", night, height, block_time, block_time_source}` for the latest block among those nights (two nights may name one block).
- Otherwise `{state: "pending", reason}`: `nightly` while some file has no match ("waiting for the nightly stamp"), `bitcoin` while every file matches but some night is only `written` ("waiting for Bitcoin"), with the oldest such night's age.
- A failed query raises; the page shows "—" and a reason, never a state (invariant 2).

An older block of a revision never shows as current; with one revision per document at launch (row 13 Question 4) a document cannot change after its stamp, and the row that builds corrections extends the rule to later revisions (each E6 names its own files).

### D-8. The stranger's check

Row 13's `scripts/verify.ts <document> --stamp` adds, after its text checks:

1. For each of the document's files at the checked-out commit, the SHA-256 of its bytes; find under `proofs/` a manifest with an `A` line for that path and hash (`file.yaml`: as D-7).
2. For each manifest found: its SHA-256 equals the digest its `.ots` file commits to (read from the file's header by the layout recorded from the pinned client, task 3.1), and its `status.json` says `confirmed`.
3. Print each manifest path and the next command.

Exit codes: `0` every file is in a manifest whose proof commits to it and whose status is confirmed; `1` a hash or digest differs; `2` usage or a missing file (unchanged); `3` pending: a file in no manifest yet, or a manifest not yet confirmed, with the reason printed.

The recipe in the archive's README, which row 16 and About link (R070):

```
git clone https://github.com/stillaloneorg/archive && cd archive
git checkout <commit of the document's revision or later>
node scripts/verify.ts br/br-an/ARX.0.0.197/d001 --stamp
pip install opentimestamps-client==<pinned version>
ots verify proofs/2026-12-04/manifest.txt.ots
```

`ots verify` checks the proof against the stranger's own Bitcoin node and prints the block and its time; without a node it can say only that a node is needed, and an explorer would ask the stranger to trust its view of the chain [estimated: `platform-facts.md` section 8].

## Expected cost (P21)

[estimated: count of the steps in this design; measured on staging in `docs/nightly-stamp-cost.md`]

| Night | Workflow | Calendars | Desk (hourly) |
| --- | --- | --- | --- |
| Idle (nothing changed, nothing pending) | one short run | 0 | 3 GitHub calls, 1 D1 read |
| Stamp | `git diff`, hashing the changed files, 1 commit, 1 pull request | the client's submissions | +1 read of `status.json`, 1 of the manifest, 1 commit lookup, 1 batch |
| Upgrade | 1 commit | 1 request per pending calendar branch [estimated: OpenTimestamps protocol, to confirm] | +1 read of `status.json`, 1 commit lookup, 1 event |

- **Hashing.** Row 13's 20-page document is about 290 KB of files [estimated: row 13 Expected cost]; hashing it takes milliseconds on the runner.
- **Actions minutes.** One run a night of about a minute, mostly installing the client; private repositories on the free plan have a monthly allowance [estimated: GitHub's plan page, not read today], so about 30 minutes a month per repository; at launch the repositories are public.
- **Waiting for Bitcoin** is reported apart from cost: the time from submission to an upgradable proof, measured on staging (task 8.2).
- **Pages.** None changes: 0 bytes added to any page, script or style [measured: file boundary of this change]. Nothing runs on a page request; F-23 is one D1 query per document page (row 16).

## Risks

- **Fred's nightly merge.** Until he merges, a night's proof is not on `main` and the desk shows "waiting for the nightly stamp"; nights accumulate on one pull request, so a late merge loses nothing.
- **The client and calendars change.** The client is pinned; a calendar that stops answering is absent from that night's `calendars`; with none answering the night fails and the next one covers it.
- **The explorer's block time** is a claim of one third party; it is labelled and the stranger's own node is the check (Question 4).
- **`status.json` is the workflow's reading** of the proof, not proof itself; the desk shows it, and `ots verify` is what a stranger trusts.
- **`file.yaml`'s exception** in D-7 relies on row 08's refusal to recut a document with a settled page; a scan fingerprint changed in the registry after publication would make a later `file.yaml` match anyway [accepted: rare; the document's own five files must match exactly].
- **Actions on private repositories** depend on the free plan's allowance until launch.

## Rollback

Disable the workflow in each archive repository (or merge a pull request that removes it); remove the `stamps` line from the minute case and deploy. Keep `proofs/`, E9 and `stamp_files`. Pending proofs resume from their own files when the workflow returns. No archive history rewrite.

## Contradictions between sources, and how each ends

| Topic | Sources | Ends as |
| --- | --- | --- |
| Worker cron submits, combines and upgrades proofs with `fetch` and `crypto.subtle` | Prompt items 4 and Question 1 (default Worker; an archive Action only "if reference-client interoperability or the paid limits rule it out") | Question 1: the default is the archive workflow with the reference client, because the Worker path needs a hand-written proof format that no source has checked and one GitHub call per changed file; the Worker keeps a mirror |
| Close the preceding UTC civil day; retry each missed day's frozen range | Prompt item 1 and Question 3 | Question 3: R071's cutoff at the run; a night covers everything since the previous manifest's head; a missed night folds into the next |
| E9 `failed` with key `…/failed/<scheduled-at>` | Prompt item 5 | The inventory names E9 `written` and `confirmed`; a failed night leaves nothing in Git to mirror; R8 and GitHub's run notice carry it (D-6) |
| Keys `<env>/<day>/…` | Prompt item 5 | `<night>/…`: each environment has its own database (invariant 9) |
| Reuse row 13's range of merged commits | Prompt "Facts to check" | Row 13 keeps no cursor; the range is the previous manifest's head (D-2) |
| E6 `revised`, an English correction with an unchanged raw | Prompt items 3 and 7 | No corrections before row 18 (row 13 Question 4); D-7's rule is per E6 and extends to revisions unchanged |
| The verifier in Python | Prompt items 6 and 9 of row 13 | Row 13's `verify.ts` (row 13 Question 2) gains `--stamp` |
| Row 14 opens its nightly pull request the way row 13's writer does | Row 13's hand-off table | The archive workflow opens it with its own `GITHUB_TOKEN` (Question 1); the Worker only reads, with `installationToken` |
| The workflow merges its own `proofs/` pull request | Prompt Question 4 | Not offered: the archive's rule is that Fred merges every change while private, as row 13 Question 1 keeps for documents |
| `src/desk/stamp.ts` with the calendars, a new cron if needed | Prompt "Boundary of files" | `src/desk/stamps.ts` mirrors only; no new cron |
| Overdue at "the next nightly upgrade" | Prompt Question 6 | 24 hours after the night, marked in `status.json`; 36 hours without a manifest fails R8 (D-4, D-6) |

## Open Questions for Fred

Each has a proposed default, (a), which this design builds.

1. **Where does the stamp run?** (a) A nightly workflow in each archive repository with the OpenTimestamps reference client at a pinned version; it writes the manifest and proofs and opens the pull request; the Worker only reads what landed. (b) The Worker's cron submits to the calendars and upgrades proofs itself, as the prompt proposed. (a) uses the reference client itself, so no proof format has to be rewritten and checked, and hashes files on disk instead of downloading each one through the API; it needs Actions on the private repositories and one setting. (b) needs no Actions but a serialiser and parser kept compatible with the client by fixtures.
2. **Which calendars, and how many answers suffice?** (a) The pinned client's default calendars and its default minimum; each night's `status.json` lists those that answered. (b) A list chosen by you. (a): the client's list is what strangers' clients trust.
3. **What does a night cover?** (a) Everything merged to `main` since the head the previous manifest covered, up to the run at 02:30 UTC; the folder is named by the run's date (R071). (b) Exactly the preceding UTC calendar day, which needs `main`'s head at midnight recorded by the desk, because a merge's commit date does not say when it reached `main`. (a) needs nothing recorded outside Git, and a failed night folds into the next.
4. **How is block time shown?** (a) The height from the upgraded proof and the time of that block from Blockstream Explorer, labelled "Block time from Blockstream Explorer"; a stranger's own node is the check. (b) Height only. (a) answers "when" for readers without a node.
5. **When is a pending proof overdue?** (a) 24 hours after its night it is marked overdue and keeps being upgraded every night; 36 hours with archive changes and no manifest fails the desk's `stamps` job. (b) Other limits. (a) sits above the "few hours" the client documents [estimated: `platform-facts.md` section 8].
6. **How does the manifest show removed and renamed paths?** (a) A removal is a line with the SHA-256 of the last bytes and `D`; a rename is a removal and an addition. (b) Removals are not listed. (a) lets a stranger see what was withdrawn and check its old bytes (row 27).

## What rows 15, 16, 25 and 27 can rely on

| Name | File | Use |
| --- | --- | --- |
| `proofs/<date>/manifest.txt`, `.ots`, `status.json` | archive | 15's and 34's stranger check; 27's withdrawals appear as `D` lines |
| E9 `stamp` `written`, `confirmed` | `events` | key `<night>/written`, `<night>/confirmed`; `item` = night; `confirmed` carries height, block time and source |
| `stamp_files` | `0011` | the files each manifest lists |
| `stampState(db, document)` | `src/desk/stamps.ts` | F-23 on the Document page (16) |
| R8 `stamps` | `job_runs` | the Status page (25): last mirror, `stamp overdue` |
| `verify.ts --stamp`, exit 3 | archive | the recipe (R070) |
