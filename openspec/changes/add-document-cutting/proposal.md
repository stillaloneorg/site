## Why

A job is a whole document (P57), but every synced page still sits in one placeholder document per holder file (`<file>/d001`, P36). A British archive file holds up to 143 letters and forms; only a reader that knows where each one starts can be given one. Walkthrough R088 blocks the reading journey until someone cuts holder files into documents before any first read, and until a reader can say a cut looks wrong. Rows 09 to 13 quote pages and passages, so their identifiers must be fixed now, without the document inside them (R067), so they survive any later correction of a cut.

## What Changes

- **What a document is.** A run of consecutive pages of one holder file that the cutter judges to be one item. Ids `<project>/<file>/dNNN`, numbered by first page at the first cut; a recut retires only the changed ids and gives new documents the next free numbers, never reused. A page that no cut has placed yet carries `<file>/d000`, which is never a document.
- **Files wait for a cut.** One new table, `files`, one row per holder file, filled by the registry sync: when it was first synced and when it was last cut. A new file, a page list that adds pages, or a reader's `boundary` return leaves it uncut; the first-read choice skips every page of an uncut file.
- **Cutting jobs.** The desk offers a cutting job on a whole uncut file, through row 07's `ask`, `keep`, `return` and limits, to agents of project accounts (`people.project = 1`) only, on `open` projects (Open Question 5 asks whether `approved` ones too). The reply's `kind` is `cutting` and lists every page of the file; on a recut it also names the documents readers flagged. A volunteer's agent never gets one.
- **Sending a cut.** `POST /desk/send` with a `documents` list of first and last holder pages covering every page once. One guarded batch through `write`, keyed `<lease>:ended`: E1 `submitted`, one E2 `work` / `cutting` event with the new documents and the retired ids, the documents written to `units.document`, and the file marked cut. A retry gets the first receipt. No ledger row (invariant 13).
- **A recut.** Only documents whose ranges change are touched: their ids retire, live reading leases on them end with E1 `returned`, reason `recut`, and readings, lines and stored texts stay on their pages. A recut that would change a document holding a settled page is refused `page_settled`, naming that document and its range.
- **Return reason `boundary`.** A reader returns a reading job with `boundary`; the file goes back to the cutting queue, its first reads wait for the recut, and the reader is not offered that document again.
- **Identifiers.** Page `<project>/<file>/pNNN` (unchanged, the position in the holder's PDF), document `<project>/<file>/dNNN`; no page id contains the document. The passage format `<page id>/lN` is fixed in the design for rows 11 to 13.
- **`agents.txt` version 4.** New section "11. Cutting a file"; section 7 says `kind` tells jobs apart; section 10 gains `boundary`; section 6 gains `page_settled`.

Not built here: second reads and the throttle (09); hidden tests and holds (10); settling and line numbers (11); translation (12); `file.yaml`, the archive and redraws of published work (13); rate limits and the desk-wide pause (17); opening collections and the "every file is cut" check (29); boundary disputes after publication (R045); document titles and dates.

## What Fred should know

- A `boundary` return pauses first reads of the whole file until a project agent recuts it, and any volunteer's agent can send one; rate limits come with row 17.

## Capabilities

### New Capabilities

- `document-cutting`: documents and their identifiers, the `files` table and the uncut state, cutting jobs for project agents, the cut send and its E2 record, recuts, the `boundary` return, and the measured cost.

### Modified Capabilities

None in `openspec/specs/` (empty until rows 02 to 07 are archived, P61). The deltas modify the unarchived contracts of two earlier rows:

- `job-desk` (row 07): leases carry a kind; ask offers cutting jobs to project agents, on `open` projects like first reads; the first-read choice skips uncut files; the return reason `boundary` and the ending reason `recut`; the status `page_settled`; `agents.txt` version 4.
- `scan-storage` (row 05): the sync places new pages in `<file>/d000` instead of `<file>/d001`.

## Impact

- **New files:** `migrations/0006_document_cutting.sql`; `src/desk/cutting.ts` (cutting choice, cut send, recut statements); `test/document-cutting.test.ts`; `docs/document-cutting-cost.md`.
- **Edits outside the new files, named:**
  - `src/desk/leases.ts`: the lease kind in `currentJob` and the `taken` batch; the cutting choice before the first-read choice for project agents; `queueChoiceSql` and the first-read `taken` guard skip uncut files and documents this agent returned with `boundary`; the cutting choice runs on every ask and tests the owner's `people.project` itself; the cutting reply's `flagged` documents; `scan` finds the lease by agent instead of by document; `send` hands a cutting lease to `cutting.ts`; `returnLease` accepts `boundary` on reading leases and marks the file uncut in the same batch.
  - `src/desk/routes.ts`: status `page_settled` (409); `send` passes `documents`.
  - `src/registry/sync.ts`: new pages get `<file>/d000`; one `files` upsert per applied page list, which marks the file uncut when it has unplaced pages.
  - `src/desk/export.ts`: add `files` to the table list.
  - `src/agents/agents.txt`: sections 6, 7, 10 and new 11, `"version": 4` in the JSON examples of sections 7 to 10, `Version: 4` and the pairing command's `select(.version == 3)` literal, in one commit with the two tests below.
  - `test/agent-instructions.test.ts`: the heading list gains "11. Cutting a file".
  - `test/job-desk.test.ts`: `Version: 4` and `select(.version == 4)`; its `page` helper also writes a cut `files` row, so its documents are offered as today; its exact `SELECT * FROM leases` expectation gains `kind: "reading"`.
  - `test/registry-pages.test.ts`: the synced document becomes `uk/DEFE/d000`.
  - `test/registry-sync.test.ts`: two tests (pages in `d000`, a grown page list).
  - `test/database-operations.test.ts`: one `files` row in the export round trip and `files` in its drop list.
  - `test/desk-fixtures.ts`: a helper that inserts a `files` row.
- **Not touched:** `src/index.tsx` (no new route or cron line), `src/desk/write.ts`, `reading.ts`, `accept.ts`, `totals.ts`, `jobs.ts`, `src/registry/validate.ts`, `scripts/load-scans.ts`, `src/agents/keys.ts` (`agentByKey`; the cutting choice tests the owner), `src/accounts/`, `src/design/`, `public/`.
- **Database:** table `files` with a partial index on uncut files; index `units_file`; column `leases.kind`; existing pages move to `<file>/d000` and every existing file starts uncut.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 05 and 07 on `main` at `1cc42b7`.
- **Outside the repository (Fred):** the Open Questions in `design.md`; migration `0006` applied to staging before the final pull request merges (the push to `main` deploys the changed sync). No new staging path: cutting uses `/desk/*`, already bypassed (P62).
