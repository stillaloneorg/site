## Why

The site can mirror a project from `index` and load one staging PDF, but nothing lets Fred take a real collection from cleared files to open work. Three gaps stand in the way on `main`:

- **Cutting waits for opening.** Project agents cut files only on `open` collections (row 08 D-2, Open Question 5 answered "117a": "row 29 adds cutting before opening"). An opened collection therefore shows pages that no volunteer can read until a cut lands.
- **Closed collections already count.** The minute totals read every unit that is not held, whatever its project's state. A draft collection's page lists raise `pages_known` on Analytics before anything is open [measured: `src/desk/totals.ts`, `test/registry-pages.test.ts`]. At launch every work counter must start at zero [measured: `12-plan/plan-final.md`, "What launch is"].
- **The loader is a one-file staging tool.** `scripts/load-scans.ts` downloads one holder PDF, refuses production, cannot write a link-only list and cannot be priced before it touches the bucket. A real collection has hundreds of files (PURSUE: 338 PDFs and 30 images [measured: PURSUE fact sheet]).

Decision 204 and P66 ask for cutting before opening, D94 opens Blue Book whole, D150/D190/D221 keep every state change in Fred's merge, and P155 needs his approval before anything that may cost money.

## What Changes

- **Cutting before opening.** On a collection in state `approved`, the desk offers cutting jobs to agents whose person has a project account, and nothing else to anyone. Keep, scan, send, return and the minute sweep accept a cutting lease on an `approved` collection. Ordinary agents and every other kind of work stay on `open` collections only. Files with no readable page are no longer offered for cutting.
- **Totals count open and paused collections only.** The minute totals leave out units of `draft` and `approved` projects. Paused collections keep their inventory and history in the totals. Held pages stay out, as today.
- **The mirror is measured first.** One invented 1,500-page list is merged on staging before the build. Only if today's per-page write fails does the sync write each page list with one statement and list pull requests stay at 100.
- **The loader grows to a collection tool** (`npm run load-scans --`, the staging invocation kept):
  - a **dry run by default**: no credential, nothing sent to the scan bucket or Cloudflare's API, nothing written in the index checkout; it prints the page lists it would write, the pages it would upload, the most bytes and requests, for Fred's approval;
  - a **render check**: every page that would be shown is flagged when its PDF draws anything over the image (a redaction box, a stamp), and is not uploaded until Fred holds it or checks it by eye;
  - `--apply`: uploads missing shown pages with a conditional write, then writes the page lists into the index checkout, as today;
  - `--inventory <file>` (tab-separated): up to 100 files per dry run or apply (fewer than 200 if the mirror needs no change), any size for the opening check, each with its holder address, a local copy (required for shown pages), a page count for link-only files, and page ranges to hold or that Fred checked;
  - **link-only lists** (`holder_link` or `none`) written without downloading anything;
  - a single JPEG or PNG as a one-page file, beside PDFs;
  - **production targets** (`stillaloneorg/index`) for link-only lists, checked before any credential is read; production scan uploads stay refused until the launch rehearsal lifts the refusal (Fred's answer 308.1a);
  - `--ready`: a status after each merge, and the opening check, read from the index checkout, the environment's database and the bucket.
- **A runbook**, `docs/collection-opening.md`: rights record, estimate, Fred's approval, apply, pull requests, cutting, the opening check, opening, pause, resume, the Brazil gate and undo, one command and its expected result per step.
- **Agent instructions**: a project agent's ask may return a cutting job from a collection that is not open yet. `Version:` rises once.

Not built: any opening of a real collection; production scan uploads; a separate live preview; folders of page images and JPEG 2000 (Blue Book, below); page-level holder addresses (308.2a); a change to either validator; a new page, table, column, event kind, score or flag; the daily feeder.

## Ease of use and efficiency (P123)

- **Volunteers install, read and do nothing new.** Opening a collection shows up as more work in the queue they already use. Only Fred's project agents cut, and they need no new step: their ordinary ask returns the cut.
- **Fred has one command per step**, each with its expected output and its undo before the merge (close the pull request or `git checkout` the index checkout; uploaded objects stay private). The dry run is the default, so a mistyped command costs nothing.
- **Nothing is sent or paid before Fred sees the price.** The dry run sends nothing to our bucket or Cloudflare (it fetches the free index and, without a local copy, the holder's file) and prints the most requests and bytes `--apply` could cause. Apply skips every object already stored with the same fingerprint, so a retry repeats no upload.
- **Efficiency.** No new table, binding or schedule. The mirror's one-statement write cuts the statements a 1,000-page list adds to its commit's batch from about 1,000 to 1 [estimated: one statement per page today, `src/registry/sync.ts`]. The totals predicate adds one small subquery, run once a minute, to a query that already scans `units`.

## What Fred should know

- **His answers (P201, 2026-12-04)** are recorded in `design.md` → Answers: we store cleared originals ourselves, in stages, up to about $0.59 a month [estimated: `design.md` → Answers], anything above returning to him with a measured number (308.1a); a collection whose holder fails the signed-out page test or serves only plain HTTP stays closed until its link passes, Brazil today (308.2a); Blue Book is a launch collection (308.3, below). After task 1.5, PURSUE opens at launch with holder links, and a follow-up change after launch stores a rendered image of every page (329c, P225; `design.md` → Answers).
- **Opening stays his merge.** The tool never pushes, opens a pull request or touches `main` of any repository. Every state change is a pull request he merges on `index` or `index-staging`.
- **Brazil cannot open from this change alone.** It needs row 27's removal route, his production mail check (row 27, Question 3), and a holder address the publication job accepts: publication refuses a holder link that is not credential-free HTTPS [measured: `src/desk/publication.ts`], and the Arquivo Nacional address in the staging list is plain HTTP [measured: row 05 D-6 example]. The runbook checks the HTTPS form; if it fails, Brazil stays closed until its link passes (308.2a).
- **Production has no database yet** (its id is all zeros in `wrangler.jsonc`) and no scan credential. The production steps of the runbook wait for the launch rehearsal (row 34); under 308.1a the rehearsal also lifts the loader's production upload refusal in one small reviewed change.
- **Denmark's ten repeated pages are read in both parts**, about 3% extra reading [estimated: 10 ÷ 339], because holding them would stop the documents around them from ever publishing.
- **Cutting uses his project agents' time** from the moment he approves a collection: about 8 agent-hours for PURSUE and 79 for Blue Book [estimated: about 27 pages a minute measured on staging]. The runbook puts it beside the storage price for his approval.
- **No migration**, so nothing to apply to staging or production.

## Blue Book

Blue Book is a launch collection (308.3). It comes through its own change, `add-blue-book-images`, which starts with a sample measurement (formats, sizes, reading quality, load time and cost) and returns to Fred with measured costs before anything is built or paid. This change builds nothing for folders of page images or JPEG 2000, and nothing in it stands in that change's way; the one weight is the list pull-request cap, about 54 to 108 list pull requests for Blue Book's 10,716 file units [estimated] (`design.md` → Answers).

## Capabilities

### New Capabilities

- `collection-onboarding`: cutting before opening, the totals' admission rule, the one-statement page-list write, the loader's dry run, render check, apply, inventory, link-only lists, targets and opening check, and the runbook.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived). Rows 05 and 08 are extended in code; their unarchived deltas are not rewritten.

## Impact

- **Edits, with callers of changed interfaces:**
  - `src/desk/cutting.ts`: `cuttingChoiceSql` and `cuttingTaken` accept `approved` and skip files with no readable page. Callers: `ask` in `src/desk/leases.ts`.
  - `src/desk/leases.ts`: one shared predicate for "this lease may work on this project" used by `currentJob`, `ask` (named project), `jobFailure` (so `keep`, `sendCut`, `send`), `scan` and `moonDust`. No exported signature changes.
  - `src/desk/totals.ts`: the admission predicate in `publishTotals`. Its callers (`src/index.tsx` row 03 block, tests) are unchanged.
  - `src/registry/sync.ts`: the page-list write in `applyCommit`. `syncRegistry`'s signature is unchanged.
  - `scripts/load-scans.ts`, `scripts/load-scans-test.ts` (Poppler's `pdftocairo` joins `pdfinfo` and `pdfimages`; no new package).
  - `src/agents/agents.txt` (sections 7 and 11, `Version:`), with the version pinned in `test/job-desk.test.ts`, `test/agent-instructions.test.ts` and the examples.
- **New files:** `docs/collection-opening.md` (runbook and measured costs), `test/collection-onboarding.test.ts`.
- **Tests that change:** `test/registry-pages.test.ts` (draft projects no longer count; the held-page case moves to an open project), the loader tests where the dry-run default and the production rule change them, and the pinned instruction versions (`test/job-desk.test.ts`, `test/agent-instructions.test.ts`, `test/translation-pipeline.test.ts`).
- **Not touched:** migrations, `src/registry/validate.ts`, `stillaloneorg/index` `scripts/check.ts`, `src/desk/publication.ts`, `src/index.tsx`, every page and asset.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md`, `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Launch dependency:** `add-blue-book-images` (308.3) brings Blue Book; this change does not wait for it.
- **Depends on:** rows 05 and 08 (on `main`). Row 27 `add-removals-and-reports` (prompt only, no proposal yet) for the Brazil gate. Rows 16 and 23 own public views that change state when a collection opens and are not on `main`; the Review page (`match-review-mockup`) is on `main` at 922bb2d and lists open collections only. This change builds none of them (`design.md` D-10).
- **Outside the repository (Fred):** the rights record per collection, the price approval, the index pull requests and merges, the signed-out holder check, and at the rehearsal the production database and the production scan credential (308.1a).
