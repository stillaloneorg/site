## Why

Invariant 1 says nothing needed to check a document lives only in the database: finished text, raw readings, audit and proofs live in Git. After rows 09 to 12 a document can be read twice, settled and given its English, but all of it still sits in D1 and in private R2 objects (P57: sent texts wait in private storage until this row). Decision 205 counts a document in another language as finished only when its English is published with it, and `documents_finished` counts E6 events that nothing writes yet. Decisions 76, 80 and 87 make the document the unit of publication, one pull request each, with contributors credited, and decision 88 (with 213 and 214) puts every country in one `archive` repository. Row 08 left the file's cut to this row (repository decision 53), and R070 asks for one recipe a stranger can run to rebuild a document from Git.

## What Changes

- **A publication job in the minute cron**, run after the registry sync of the same tick. It picks the oldest finished document that has not been published (every page settled with publishable text, no open line, the file cut, the project open, and for a project not in English its English ready from row 12), builds its files from D1 and private R2, checks it again, and opens one pull request for it in the environment's archive repository. At most one pull request creation per tick and one open pull request per holder file. With nothing to do it makes no GitHub call.
- **Fred merges.** On a later tick the job reads the pull request; once it is merged with the job's own commit as head, it checks the landed files against the candidate's Git blob ids and only then appends one E6 `finished` (with each file's SHA-256, for row 14) and marks the document's pages `finished`, in one batch. `documents_finished` then counts it once (its query is unchanged). A document whose text is held before the merge has its pull request closed; one merged in that race is recorded in its row and not counted.
- **The files.** One folder per holder file under a folder per country: `br/br-an/ARX.0.0.197/` holds `file.yaml` (the current cut, retired document ids, page order, scan addresses and fingerprints), and per document `d001.md` (the settled text with page markers and line ids), `d001.en.md` (only for a project not in English), `d001.raw-1.md` and `d001.raw-2.md` (the two readings, byte for byte) and `d001.audit.json` (every choice, every English draft with its receipt hash and decision, and the credits, by handle). Generated framing uses LF; texts keep their own bytes.
- **The writer** reuses `src/registry/github.ts`: the same App and secret (P19), a separate token limited to `stillaloneorg/archive-staging` on staging or `stillaloneorg/archive` in production with `contents: write` and `pull_requests: write`. The registry reader keeps its read-only token.
- **One verifier for strangers** in the archive: `node scripts/verify.ts <document>` re-runs row 09's comparison on the two raw files with a byte copy of `compare.ts`, applies the recorded choices and English decisions, and must reproduce `d001.md` and `d001.en.md` byte for byte; exit codes 0, 1 and 2. An archive workflow runs the base commit's verifier on every pull request, and Fred merges only when it passes. The scripts are Apache 2.0.
- **Migration `0010_git_publication.sql`:** one table `publications` (one row per document and revision, with its branch, pull request, each candidate file's blob id and SHA-256, and state), a unique partial index allowing one live publication per holder file, a partial index of live publications by last check, and a partial index on settled, unfinished pages. The table is in the nightly export.
- **A status read** for rows 16 and 24, from D1 only: published (commit, pull request, revision), publishing, queued, stopped with a reason, or English pending. A failed read is a gap, never a state.

Not built here: corrections of published text of any kind and repair of lost evidence (hand pull requests, re-settled lines, re-translation, redrawn document boundaries, re-reads) (Question 4); the nightly stamp (14); the slice run (15); Archive and Document pages (16); disputes (18); removals (27); automatic merge; batches; `routes.tsx` and the index repository's `routes.tsv`; a release credits file; any change to `agents.txt`, points or `accept.ts`.

## What Fred should know

- **Five questions, answered (a) on all five** (P122, P124; `design.md` → Answers). The ones that change the build: 2 (the verifier in Node 24 with a byte copy of the comparison, not a Python port), 3 (pages shown only by the holder's link are published with their fingerprint recorded as missing), 4 (repair of lost evidence and every correction of published text move to row 18, which changes how your answer 7a on row 12 is carried out) and 5 (co-authors named by handle under a project no-reply address, with no GitHub account published; crediting a person's GitHub profile by their choice is its own small change before launch).
- **Your hands, before the staging run:** check that the Publisher App's installation includes `archive-staging` and `archive` (its permissions are already contents and pull requests write [measured: `GET /orgs/stillaloneorg/installations`, 2026-12-03]; which repositories are selected could not be read); give the exact `Signed-off-by:` line for the App's commits; turn on automatic deletion of merged branches in both archives; say whether P97's "discarded" deletes `archive-staging` or only empties it; merge the archive pull requests that add the verifier and its workflow; apply migration `0010` to staging; merge the document pull requests the staging run opens.
- **You merge every document pull request while private** (Question 1). At launch volume that is one merge per finished document; batches wait for a measured need.
- **Rows 10 to 12 are not on `main`.** This proposal is written against their approved designs, merged into its branch. Row 11's build must return the evidence its `settledPage` already reads (a stated assumption, A-1); if it does not, this build adds it.

## Capabilities

### New Capabilities

- `git-publication`: the first publication of a finished document to the archive, its files and evidence, the writer and its pull request, confirmation of the merge and the E6 it writes, the verifier, and the publication state.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). `src/registry/github.ts` gains an exported token helper; `registryClient` keeps its signature and behaviour.

## Impact

- **New files:** `migrations/0010_git_publication.sql`; `src/desk/publication.ts` (eligibility, bundle, file rendering, the job, `publicationState`); `test/git-publication.test.ts`; `test/fixtures/archive/` (one invented document's rendered files, shared with the archive); `docs/git-publication-cost.md`.
- **Edits, with the callers of changed interfaces:**
  - `src/registry/github.ts`: `signJwt`, `checked` and the token request become one exported `installationToken(env, repository, permissions, label, fetchFn)`; `registryClient` calls it with `contents: read, pull_requests: read`. Callers of `registryClient`: `syncRegistry` (`src/registry/sync.ts`) and its tests; unchanged.
  - `src/desk/jobs.ts`: the job name `publication`. Callers of `runJob`: the scheduled handler in `src/index.tsx`.
  - `src/index.tsx`: one `runJob(env.DB, "publication", …)` in the minute case, in the registry sync's `ctx.waitUntil` after it settles, its failure logged as a fixed line.
  - `src/desk/export.ts`: `publications` in `tables`; `test/` export and restore tests.
  - Row 11's `src/desk/settle.ts` only under assumption A-1.
- **Not touched:** `accept.ts` and the rate table, `totals.ts`, `compare.ts`, `cutting.ts`, `translation.ts`, `src/agents/agents.txt`, `src/accounts/`, pages, styles, `wrangler.jsonc` (no new binding or cron; the secret exists), production.
- **Other repositories (Fred merges):** `archive-staging` and `archive` gain `LICENSE` (Apache 2.0), `.gitattributes`, `scripts/verify.ts`, `scripts/rules/layout-2.ts`, `scripts/rules/SHA256SUMS`, `scripts/verify.test.ts`, `test/fixtures/`, `.github/workflows/verify.yml`, and updated `README.md`, `CLAUDE.md`, `AGENTS.md` and `docs/decisions.md`.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 09 (on `main`), 10, 11 and 12 built and merged; P97's handling of the first slice.
