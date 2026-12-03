## Why

Decision 97 starts the public timestamp with Bitcoin through the free OpenTimestamps calendars, and decision 101 fixes what is stamped: once a night, one stamp over a list of every archive file changed that day (texts, raw readings, check records, scan fingerprints), the proof kept in the repository and each Document page showing the Bitcoin block for its revision. Row 13 puts each finished document in the archive and records, in its E6, the SHA-256 of every file it landed; nothing yet stamps those files, nothing writes E9, and F-23 ("stamped" per document, otherwise "stamp pending") has no source. R070 asks for one recipe a stranger can run, and R071 for the stamp's states and the day's cutoff.

## What Changes

- **A nightly workflow in the archive** (`.github/workflows/stamp.yml`, 02:30 UTC, in `archive-staging` and `archive` separately) with the OpenTimestamps reference client at a pinned version (Question 1). It lists every path changed on `main` since the head the previous manifest covered, with the SHA-256 of each file's bytes, writes `proofs/YYYY-MM-DD/manifest.txt`, stamps it with `ots stamp`, upgrades every earlier pending proof with `ots upgrade`, writes each night's `status.json`, and opens one pull request touching only `proofs/` for Fred to merge, as every archive change while private. A night with no change writes no manifest and still upgrades. `proofs/` is never listed, so a proof commit never starts another stamp.
- **The manifest** is plain text with a fixed byte format: a header (format, repository, date, base and covered head commits) and one line per changed path, `<SHA-256> A <path>` for a file added or changed and `<SHA-256> D <path>` for a removed one with its last bytes' hash, sorted by path, LF, final newline. The proof commits to the manifest's SHA-256.
- **The desk mirrors what landed.** Once an hour the minute cron reads the archive's `proofs/` (2 GitHub calls when nothing changed) and appends E9 `written` when a night's manifest and pending proof are on `main`, and E9 `confirmed` with block height and time when its upgraded proof is; it stores each manifest's lines in a new table `stamp_files` so F-23 is a D1 query.
- **F-23 for rows 16 and 25:** `stampState(db, document)` says "stamped" with the latest block among the manifests that cover every file of the document's published revision, or "stamp pending" with its reason (waiting for the nightly stamp, waiting for Bitcoin), or nothing before publication. A failed read is a gap.
- **The stranger's check** joins row 13's verifier: `node scripts/verify.ts <document> --stamp` finds, for each of the document's files, the manifest listing its exact bytes and checks that the proof commits to that manifest; exit 3 means pending. Then `ots verify proofs/<date>/manifest.txt.ots` checks the block against the stranger's own Bitcoin node.
- **Migration `0011_nightly_stamp.sql`:** the table `stamp_files` and its index; it goes into the nightly export.

Not built: a stamp written by the Worker itself (Question 1 (b)); Algorand and per-event stamps (97); the Document page (16) and Status page (25) that show the state; removals (27); production writes before launch.

## What Fred should know

- **Six questions, each with a default the design builds** (`design.md` → Open Questions). The ones that change the build: 1 (the stamp runs as an archive workflow with the reference client, not in the Worker as the prompt proposed) and 3 (a night covers everything merged since the previous manifest, up to the run at 02:30 UTC, not the calendar day). You merge one stamp pull request a night, carrying every night not yet merged; the workflow does not merge its own, because the archive's rule is that you merge.
- **Your hands:** in each archive repository, Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests" switched on, so the workflow can open its pull request; merge the pull request that adds the workflow; merge each night's stamp pull request; apply migration `0011` to staging.
- **What a stamp proves:** that the listed bytes existed before the Bitcoin block. A stranger needs the reference client and, for the full check, their own Bitcoin node (a pruned one is enough) [estimated: `platform-facts.md` section 8]; the block time on the site comes from one public explorer and says so (Question 4).
- **Depends on row 13** (archive layout, E6 `files`, `installationToken`, `verify.ts`), which is not built; this branch is cut from row 13's proposal branch (pull request 62) and carries it.

## Capabilities

### New Capabilities

- `nightly-stamp`: the nightly manifest and its proof in the archive, their upgrade, the desk's E9 mirror and `stamp_files`, the stamp state of a document, and the stranger's stamp check.

### Modified Capabilities

None in `openspec/specs/` (P61). Row 13's `verify.ts` gains a `--stamp` mode and exit code 3; its other codes are unchanged.

## Impact

- **New files (site):** `migrations/0011_nightly_stamp.sql`; `src/desk/stamps.ts` (`mirrorStamps`, `stampState`); `test/nightly-stamp.test.ts`; `test/fixtures/archive/proofs/` (a recorded pending and an upgraded proof with their manifest and status); `docs/nightly-stamp-cost.md`.
- **Edits (site), with callers:**
  - `src/index.tsx`: in the minute case, `runJob(env.DB, "stamps", …)` at minute 7 of each hour, its failure logged as a fixed line.
  - `src/desk/jobs.ts`: the job name `stamps`. Caller: the scheduled handler.
  - `src/desk/export.ts`: `stamp_files` in `tables`; the export and restore tests.
  - Row 13's `src/desk/publication.ts` and `src/registry/github.ts`: `archiveFor` and `installationToken` are reused with `contents: read`; no change to their behaviour.
- **Not touched:** `wrangler.jsonc` (no new cron, binding or secret), `accept.ts`, `totals.ts`, `agents.txt`, pages, styles, production.
- **Archive repositories (Fred merges):** `.github/workflows/stamp.yml`, `scripts/manifest.ts`, `scripts/stamp-status.ts`, their tests and fixtures, `scripts/verify.ts` (`--stamp`), `README.md` (the recipe), `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`.
- **Depends on:** row 13 built and merged (and rows 10 to 12 before it).
