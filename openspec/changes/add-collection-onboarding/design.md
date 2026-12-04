## Context

The code on `main` at `1fd5b20` (rows 01 to 13, 17, 19, 22, 24, 25, 26, 33; migrations to 0010) as this change finds it [measured: the files named], re-checked on 922bb2d (2026-12-04): rows 14 and `match-review-mockup` landed since, and of the files this change edits only `src/desk/totals.ts` changed (D-2):

| Fact | Where |
| --- | --- |
| `projects` mirrors `projects/<id>.yaml` with `kind` and `state`. States move draft → approved → open ⇄ paused; a same-state edit is allowed; a file is never deleted. `registry_files` keeps each path's last accepted blob, `registry_cursor` the last processed commit. | `migrations/0002_registry.sql`, `src/registry/validate.ts` |
| `syncRegistry` walks first parents of `main` (at most 25 commits a run) and applies each commit in one `db.batch()`. Per changed path it reads `registry_files` once (and `projects` once for a list); an accepted page list then adds **one `INSERT … ON CONFLICT` statement per page**, one `files` upsert and one `registry_files` row. A successful list merge writes no event; E11 is written for a state change or a refusal (`not_approver`, `base_changed`, `invalid`). | `src/registry/sync.ts` |
| A page list holds `file`, `holder_url` (must start with `http://` or `https://`), `file_sha256`, `page_count`, file defaults `scan` (`shown`, `holder_link`, `none`) and `text` (`publish`, `held`), and per-page exceptions. Pages are exactly 1 to `page_count`; none is ever removed. A page whose effective scan is `shown` needs its fingerprint and the file's. Production `br-an` must be `holder_link` on the file and every page, held pages included. The mirror copies `holder_url` to every `holder_link` unit. | `src/registry/validate.ts`, `src/registry/sync.ts` |
| Publication refuses a file name starting with `.`, containing `..`, a control character or a backslash, longer than 100 bytes or equal to another file of the collection except for case (`refused: "path"`), and a file with any `holder_link` page whose address is not `https://` or carries a user name or password (`refused: "url"`). A document publishes only when every one of its pages is `publish` and settled. | `src/desk/publication.ts` |
| A new file's units start in `<file>/d000` with `files.cut_at` NULL. `cuttingChoiceSql` and `cuttingTaken` offer an uncut file only to an agent whose owner has `people.project = 1`, only on a `kind = 'collection'` project in state `open`; the offered map lists every page, unreadable ones as `none`. A cut covers every page of the file. A boundary return sets `cut_at` back to NULL. Reading, second reading, English and settling all require `state = 'open'`; `currentJob`, `ask` (named project), `jobFailure` (used by `keep`, `send`, `sendCut`), `scan` and `moonDust` refuse or end a lease whose project is not `open` with `project_paused`. `returnLease` checks only the lease and agent. A cut earns no points. | `src/desk/cutting.ts`, `src/desk/leases.ts`, `src/desk/accept.ts` |
| `publishTotals` computes every unit count `FROM units WHERE text_use <> 'held'`, whatever the project's state; `pages_known` counts inventory, readable or not. The test "A held PURSUE item adds nothing to pages known" counts the pages of a `draft` project. | `src/desk/totals.ts`, `test/registry-pages.test.ts` |
| Pages that read `projects` list only `open` (Review, Translation flags, desk) or `open` and `paused` (Rankings, Analytics, Roadmap's bound ids). An `approved` project is shown nowhere. | `src/desk/settle.ts`, `src/desk/flags.tsx`, `src/rankings/page.tsx`, `src/analytics/page.tsx`, `src/pages/roadmap.tsx` |
| `scripts/load-scans.ts`: `--env staging` only (production refused before any credential), one `--file` and one `--url`; requires a clean `index-staging` checkout at its fetched `origin/main` (a `git fetch` of the index); downloads the PDF, accepts exactly one JPEG, Flate or CCITT image per page covering the page, extracts losslessly, HEADs each shown page's object and PUTs it with `If-None-Match: *`, then writes the page list with `yaml.stringify` (comments are not kept). | `scripts/load-scans.ts`, `scripts/load-scans-test.ts` |
| The 20-page staging dossier: 3,146,229 PDF bytes, 3,917,574 extracted bytes, 38.76 s total load; the mirror updated within two minutes of the merge [measured]. A 20-page shown cut is about 77 D1 binding calls (7 + 3 + 20 × 3 + 7) and 20 R2 GETs with one keep [estimated in that document]; link-only drops the scan term, about 17 [estimated: the change prompt]. | `docs/scans-and-sync-cost.md`, `docs/document-cutting-cost.md` |
| D1 allows 1,000 queries per Worker invocation; the minute totals at a projected 200,000 pages stay inside the read allowance [estimated: that document's linear projection]. | `docs/d1-size-and-cost.md` |
| Production's database id is all zeros; only staging has the `EMAIL` binding; `agents.txt` is at `Version: 8`, with asking in section 7 and cutting in section 11. | `wrangler.jsonc`, `src/agents/agents.txt` |

## Goals / Non-Goals

Goals:
- Fred takes a collection from cleared files to open work with one command per step, a printed result and an undo before each merge.
- Project agents cut a collection while it is closed, so the first volunteer read can start the minute it opens.
- Nothing about a closed collection reaches a public number, page or job.
- No request that may cost money runs before Fred has seen its size.
- No scan is stored that may show what the holder's page hides.

Non-goals:
- Opening any real collection (later runbook runs, in readiness order).
- A new page, table, column, index, event kind, score, flag or binding.
- Loading folders of page images or JPEG 2000: Blue Book comes through its own change, `add-blue-book-images` (Answers, 308.3).
- Storing production scans before the launch rehearsal (row 34): the production upload stays refused in code until the rehearsal lifts it (Answers, 308.1a; D-6).
- Page-level holder addresses and any change to either validator (Answers, 308.2a).
- A tool that deletes scans, opens pull requests or merges.
- The daily feeder and rows 30 and 32 (they may reuse the runbook's shape).

## Answers (P201 and P225, 2026-12-04)

Fred answered the three Open Questions on 2026-12-04 (decision P201) and PURSUE's route after task 1.5 (decision P225). Nothing of an unchosen option is built or kept.

- **308.1a** "you are asking if we should host everything in our archives and pay for that storage? i believe so at least for documents in the archive": we store the cleared originals ourselves, in stages. Collections whose rights allow it show scans from our private bucket; volunteers' agents fetch them from the desk; holders' viewers break (UK, P31), so one stable store comes first.
  - **Approved cost:** up to about $0.59 a month [estimated: the proposal's figure, the change prompt's table below, about 39.1–39.2 GB of everything shown before holds with Blue Book counted at the slice's bytes per page, at $15 per TB-month; it is the ceiling, not a forecast: without Blue Book the shown collections at launch are about 5.9 GB, below]. Anything above it returns to Fred with a measured number before it is spent (P155). Blue Book's own storage is not part of this approval: `add-blue-book-images` brings its measured cost first (308.3).
  - **Sizes** [estimated: the change prompt's table, from slice bytes per page and 38.76 s per 20 pages in `docs/scans-and-sync-cost.md` and page counts from the Blue Book, UK, Spain, PURSUE and Nordic fact sheets and the archives results for Brazil]: Blue Book about 128,700 pages, UK 52,000, Spain 1,900–2,000, Brazil 3,300–3,800, PURSUE 13,248 PDF pages plus 30 images, Denmark 329 unique pages; about 107–108 load hours at the slice's rate. Blue Book at its native size alone is about 422 GB, $6.33 a month [estimated: Blue Book fact sheet]. The collections shown at launch without Blue Book, UK and Brazil (UK and Brazil use holder links) are about 5.9 GB [estimated: PURSUE 5.4 GB measured in its fact sheet + Spain 0.39 + Denmark 0.064 GB from the change prompt's table], inside the free 10 GB, which is account-wide and shared with staging scans and exports.
  - **Planning rates** [estimated: to verify on the account at the rehearsal]: R2 Standard 10 GB-month, 1 million Class A and 10 million Class B operations free each month, then $0.015 per GB-month, $4.50 per million A, $0.36 per million B; D1 as in `docs/d1-size-and-cost.md`.
  - **Requests:** per 20 new shown pages, at most 40 HEAD and 20 PUT at apply, 20 HEAD per opening check, and per cut 20 GET and about 77 D1 calls [estimated: D-4, D-5, `docs/document-cutting-cost.md` with one keep]. The approval covers the scans' whole monthly R2 cost, storage and requests.
  - **Fred's part:** Git, Node, Poppler, `cred`, a signed-in `wrangler` for the remote database, his GitHub account with merge rights on the index, the Cloudflare dashboard, and the cleared inputs. At the rehearsal, about 15 minutes of his time to create the production database and a bucket-only key [estimated: assumption]; the small change of D-6 is a reviewed code change he deploys by hand, not counted in that figure; then about 10 minutes of his hands-on time a batch plus the rights checks [estimated: assumption until the staging run], while the loader runs about 39 s per 20 shown pages [measured: 38.76 s, `docs/scans-and-sync-cost.md`] and the mirror lands a merge within two minutes [measured: same document]; the render check's run time is not measured yet (task 7.3). A link-only batch has neither cost. Project agents also spend time cutting (runbook step 3).
- **308.2a**: a collection whose holder fails the signed-out page test (runbook step 6), or serves only plain HTTP, which publication refuses, stays closed until its link passes. Brazil is in that case today (its staging address is `http://`). No change to either validator; a retest takes about 10 minutes [estimated: assumption].
- **308.3** "without this we cant launch with Blue Book? I want to launch with Blue Book": **Blue Book is a launch collection.** It is brought in by its own change, `add-blue-book-images`, which starts now with a sample measurement (formats, sizes, reading quality, load time and cost) and returns to Fred with measured costs before anything is built or paid. This change builds nothing for folders of page images or JPEG 2000 (rolls 49–94 are JPEG 2000 [measured: Blue Book fact sheet]; the model families agents use take JPEG, PNG, GIF and WebP [estimated: their published image formats, not re-checked]). What this change leaves for it, checked against D-1 to D-8:
  - **The loader's page rule** is per source type: PDFs keep one image per page, a single `.jpg`, `.jpeg` or `.png` is one page, anything else stops the run with its type named (D-4). A folder or a converted JPEG 2000 page is a new source type beside these; nothing here assumes a PDF.
  - **The page list's and units' fields** are unchanged (the list's `file_sha256`, `holder_url` and per-page `scan`, `text` and fingerprint; the unit's `scan_sha256`). A page stored as a converted image keeps its own fingerprint, so that change must make its converted bytes reproducible (a stored object with another fingerprint is refused); what `file_sha256` means for a folder or a bulk zip is its choice, inside the validator's existing rule.
  - **The opening check** takes an inventory of any size and opens Blue Book whole (D94; D-5 item 4). Its bucket check is one HEAD per shown page and runs only for the opening check: about 128,700 Class B requests a run for Blue Book, 257,400 for the two runs before opening [estimated: one per page], inside the 10 million free a month [estimated: planning rates above].
  - **One thing weighs on it:** a list pull request holds at most 100 lists if D-3 is built, else fewer than 200 (row 05), merged one at a time by Fred (index merges stay his; P197 and P198 automate only archive document merges) (D-3, runbook step 4). Blue Book's 10,716 file units [measured: Blue Book fact sheet] then take about 54 to 108 list pull requests [estimated: 10,716 ÷ 199 or ÷ 100]. Its own change measures this with task 1.4's and 7.2's results; this change does not raise the cap.
- **329c** (P225, after task 1.5 found 4 of PURSUE's 13 sample files pass the page rule): **PURSUE opens at launch with holder links.** Agents fetch each PDF from the Internet Archive's per-file copies; nothing is built and nothing is stored for it [estimated: $0]. The signed-out holder check (runbook step 6) still decides whether it may open. A small follow-up change right after launch stores a rendered image of every page on our own storage (13,248 pages, 2.6 to 5.4 GB, about $0.04 to $0.08 a month [estimated]); its measured figure returns to Fred before it is built (P155). Nothing is built for it here.

## Decisions

### D-1. Cutting before opening

A collection in state `approved` is offered for cutting, and for nothing else:

- `cuttingChoiceSql` and `cuttingTaken` accept `p.state IN ('open', 'approved')`. The project-account test on the agent's owner stays, so only project agents ever see an `approved` collection.
- A file is offered only if it has **at least one readable page** (the existing `readable` predicate: `text_use = 'publish'` and a shown scan or a stored holder link). The test is an `EXISTS` on `units_file` inside the candidate subquery, before its `LIMIT 1`, so an old file with no readable page never hides a later one. `cuttingTaken` counts readable pages separately and requires at least one; its offered map still lists every page, held ones as `none`, so the cut still covers the whole file. A file with no readable page is never cut and never read; the opening check (D-5) lists it.
- One NULL-safe SQL fragment says when a lease may work: `j.state IS 'open' OR (j.state IS 'approved' AND j.kind IS 'collection' AND l.kind IS 'cutting' AND p.project IS 1)`, where `p` is the lease agent's owner. Every comparison uses `IS`, so a missing project or lease yields false, never NULL. `jobFailure` becomes `CASE WHEN NOT (<fragment>) THEN 'project_paused' END` inside its `coalesce`; `scan` and `moonDust` use the same fragment; `currentJob` uses its JavaScript twin (`state === "open" || (state === "approved" && project_kind === "collection" && kind === "cutting" && project_account === 1)`). A cutting lease on an approved collection can therefore be kept, fetch its scans, be sent, be returned and expire normally, and the sweep does not end it as `project_paused`; if Fred removes the owner's project mark, the lease ends at the next sweep.
- A **named** ask (`{"project": "<id>"}`) from an agent seeking new work: for an `approved` collection it proceeds for a project agent and gets `project_paused` for anyone else, as today. An agent with a live lease still gets `lease_held` first, as today. `choice_closed` in `currentJob`, read only when the agent has no live lease, uses the owner's project mark, not the lease: the named project counts as available when it is `open`, or `approved` and the caller's owner has `people.project = 1`. For a project agent only the cutting choice can match an approved collection, because every other choice still requires `open`; with no uncut file the reply is `no_work`.
- An **unnamed** ask from a project agent takes an uncut file of an `open` collection first (a recut there blocks volunteers' reading of that file), then the oldest uncut file of an `approved` collection; within each, `files.opened_at`, then id, as today.
- Pause stops cutting as it stops reading. A collection is never `approved` again after it opens (the validator allows only forward moves), so a recut after opening happens while it is open, under row 08's rules.

Rejected: a separate "preparing" state (a validator change in two repositories and a migration for what `approved` already means); offering approved collections to every agent (volunteers would cut and could read before Fred opens).

### D-2. Totals count open and paused collections

`publishTotals` reads `FROM units WHERE text_use <> 'held' AND collection NOT IN (SELECT id FROM projects WHERE state IN ('draft', 'approved'))`.

- The subquery is uncorrelated and runs once per minute job over the `projects` table, one row per collection or science project [measured: `migrations/0002_registry.sql`].
- The negative form keeps units without a `projects` row counted, so the fixtures of rows 03 and 07, which insert units directly, keep their totals.
- The other totals need no predicate: lines, English rounds, flags and finished documents exist only for pages that were read, a page is read only while its collection is open, and a collection never returns to `approved` once open. A fixture that writes a line on a draft project's page describes a state the desk cannot reach; the one that does today (`test/registry-pages.test.ts`) moves its project to `open`. Rejected: repeating the predicate in each subquery for states that cannot occur.
- Paused collections stay in: their pages, reads and history remain real work.
- `pages_known` keeps counting inventory: a `publish` page with no image and no link counts once its collection opens, as row 05 defined. Only work counts need readable pages, and they already require them.
- `match-review-mockup` landed on `main` at 922bb2d: its `pages_unread` already requires an `open` collection, and `lines_settled_today` and the per-collection `lines_waiting:<collection>` keys read `lines`, which exist only for opened collections; none needs the predicate [measured: `src/desk/totals.ts` at 922bb2d]. Row 16's per-collection progress and row 27's withdrawals are not on `main`; when they land they extend this producer and inherit the predicate; this change does not wait for them.

### D-3. One statement per page list in the mirror (only if a measurement shows it is needed)

**Measure first.** Before any other build step, one invented page list of 1,500 pages is merged to `index-staging` with today's code (task 1.4). If the mirror applies it, D-3 and the 100-list cap are cut and row 05 D-5's rule of under 200 lists stands. If it fails, D-3 is built as below.

`applyCommit` writes all units of an accepted page list with one statement: `INSERT INTO units (…) SELECT … FROM json_each(?) WHERE <cursor guard> ON CONFLICT(id) DO UPDATE SET … WHERE <a permission, fingerprint or link changed>`, binding one JSON array of `{page, sha256, scan, text, url}` built as today (`sha256` only for a `shown` page, `url` only for a `holder_link` page, otherwise NULL) plus the parent commit for the cursor guard. Ids, documents, the `IS NOT` update rule (`SET` and `WHERE` as today) and the cursor guard are unchanged; `printf('%03d', page)` gives the same zero-padded id as today's `padStart(3, "0")` (`p001`, `p2000`). The reviewer ran this form in SQLite with a NULL cursor and identical rows [measured: SQLite in memory, draft review]; D1 behaviour is measured on staging (tasks 1.4 and 7.2).

Why it may be needed: today a list of N pages adds N statements to its commit's batch. Blue Book's largest file unit is the 487-page sightings index and a bulk archive holds a 755-frame case file not checked for duplicates [measured: Blue Book fact sheet], and a PURSUE PDF averages about 39 pages [estimated: 13,248 pages ÷ 338 PDFs]. Against D1's 1,000 queries per invocation [measured: `docs/d1-size-and-cost.md`], a merge of 50 lists of 40 pages is about 2,000 unit statements [estimated], if D1 counts each statement of a batch as a query [estimated: not measured; task 1.4 measures it]. With one statement per list, a list costs about five statements whatever its length [estimated: two reads, the units, `files` and `registry_files`, from `src/registry/sync.ts`].

**Pull-request size.** Because the registry, totals and publication jobs share one minute invocation, a page-list pull request stays at **100 lists or fewer** [estimated: about five statements a list, so about 500 of the 1,000, leaving room for the other jobs]. The loader refuses a larger inventory (D-4). Row 05 D-5's 200 counted reads only. A commit that still fails would stop the registry at that commit every minute (row 05 D-5's existing risk); the staging run measures a 100-list commit and a 2,000-page list before any real batch.

Rejected: keeping per-page statements and capping pages per pull request (a file over the cap could never be merged). **One list pull request at a time:** the sync applies up to 25 commits a run, so the runbook merges one list pull request and waits for `--ready`'s status before the next. **If a commit still fails,** the registry stops at it every minute (a failed batch never advances the cursor), so a later pause merge waits behind it; the emergency stop is then the `DESK_PAUSED` secret, which does not depend on the mirror, followed by a code fix and deploy.

### D-4. The loader

One script, `scripts/load-scans.ts`, run as `npm run load-scans -- …`:

```
# one file (today's flags, plus --apply to send and write)
npm run load-scans -- --env staging --project br-an --file ARX.0.0.197 --url <holder address> --index <checkout> [--source <local copy>] [--apply]
# a batch of up to 100 files
npm run load-scans -- --env <staging|production> --project <id> --inventory <file.tsv> --index <checkout> [--scan shown|holder_link|none] [--text publish|held] [--apply]
# status and the opening check (D-5)
npm run load-scans -- --ready --env <staging|production> --project <id> --index <checkout> [--inventory <file.tsv>]
```

**All checks before any send.** Every run first checks the whole input (every row of an inventory, every source, every list it would write, validated with the site's own `validatePageList`), then the target (D-6). `--apply` sends nothing until every file of the batch has passed.

**Batch size.** The 100-row cap (D-3, if built) applies to the dry run and `--apply`; `--ready` takes an inventory of any size, so a whole collection (PURSUE's 368 files, Blue Book's 10,716 file units [measured: their fact sheets]) can be reconciled at once.

**Dry run by default.** Without `--apply` the script reads no credential, sends nothing to the scan bucket or Cloudflare's API, and changes nothing in the checkout's working tree. It fetches the index from GitHub (free and read-only; needed to compare with what is merged). In inventory mode every row with a shown page needs a local `source`, so the dry run downloads nothing; Fred fetches holder files with his own tools or the holder's bulk downloads, which is faster for a whole collection. The single-file mode keeps today's download from `--url` when no `--source` is given. It extracts into a temporary folder it removes. It prints: lists new, changed and unchanged; pages by effective `scan` and `text`; the shown pages to upload; the most bytes it could upload; the most requests `--apply` could send (two HEADs and one PUT per shown page, the second HEAD only after a lost race); the pages the render check flags; and the page count of every link-only list, for Fred to compare with the holder's record before the merge (positions are permanent, so a wrong count cannot be corrected later). Prices are not in the script; the runbook turns these counts into money with the planning rates in Answers (308.1a).

**Render check.** The loader serves the image embedded in a PDF page, which can lack a box or stamp drawn over it (row 05 D-7). For each page that would be shown, the dry run renders the page with Poppler's `pdftocairo -svg` and flags it when the page draws anything visible besides its one image (a filled shape, a line or a visible glyph outside clip paths). Invisible text (an OCR layer, text render mode 3) is ignored: 99.5% of PURSUE pages carry one [measured: PURSUE fact sheet]. `--apply` refuses to upload a flagged page unless it is held or listed in the inventory's `checked` column, which Fred fills only after comparing the page with a `pdftoppm` rendering by eye. Single-image sources draw nothing else and are not flagged. Fixtures: a PDF whose box is drawn over the image (flagged), a PDF with an invisible OCR layer (not flagged) and the staging dossier's pages (not flagged).

**Apply.** `--apply` repeats every check, then for each file in input order: HEADs each shown page's object, PUTs a missing one with `If-None-Match: *`, and on `412` HEADs again and compares; then writes that file's page list. A stored object with another fingerprint stops the run: "The saved scan differs. Nothing was replaced." A list whose `file_sha256` differs from the source stops it: "The holder file changed. Check the new copy before loading it." A stopped run leaves earlier files' objects and lists in place; the same command repeated skips every stored page.

**Inputs.**
- `--inventory`: a tab-separated file (no quoting; a tab in a field is refused) with the header `file url source pages held checked`, at most 100 rows for the dry run and `--apply` if D-3 is built, else fewer than 200 (row 05 D-5's rule), kept **outside** the index checkout (it holds private paths; the loader refuses an inventory inside it). `file` is the list name; `url` the holder's address for the file (`holder_url`); `source` a local copy (required when a page is shown); `pages` the page count (required when no page is shown, taken from the holder's record, checked against the source otherwise); `held` page ranges such as `1-10;25`; `checked` page ranges Fred has compared by eye (render check).
- **Holds.** Each page in `held` gets `text: held` on every run; when the file's default scan is `shown` it also gets `scan: none`, so a held scan is never uploaded. A `holder_link` default is kept, so production `br-an`'s rule holds for held pages too.
- **Sources.** A PDF, as today (pdfimages rules unchanged), or one `.jpg`/`.jpeg`/`.png` file, which becomes a one-page file stored byte for byte. Anything else stops the run with its file and type named. The source is read only when at least one page is shown after all defaults and exceptions are resolved.
- **Link-only lists.** When no page is shown, the script writes `page_count` from `pages`, `file_sha256: null` and no page fingerprints, and downloads nothing. Mixed lists (a `holder_link` default with shown exceptions) are allowed and need the source, as today.
- **Holder links.** A list with any `holder_link` page must have a credential-free `https://` `holder_url`, the rule publication applies (`src/desk/publication.ts`). Shown-only lists keep today's `http(s)` rule (the staging dossier's address is `http://`).
- **Names.** A list name must pass publication's path rule: 1 to 100 bytes, no leading `.`, no `..`, no control character or backslash, not equal to another list of the project except for case. A source or list path that is a symbolic link stops the run.
- **Existing lists.** The defaults `scan` and `text`, every exception and every comment are kept: the script edits the parsed YAML document instead of re-serialising a plain object. `--scan` and `--text` set the defaults of new lists only.

**Checkout.** `--index` must be the root of a checkout of the environment's index repository (D-6) whose `HEAD` equals its freshly fetched `origin/main` (after committing a batch on a branch, and after each index merge, Fred switches back to `main` and runs `git -C <checkout> pull --ff-only`). The only uncommitted changes allowed are to the list files this same inventory writes, so a stopped batch can be repeated before it is committed; any other change stops the run. Undo before a commit: `git -C <checkout> checkout --` and `git -C <checkout> clean -f --` on the exact list paths the run printed discard the batch's lists and nothing else.

**Unchanged:** lossless extraction, the fingerprint in the object's metadata, the object key `scans/<project>/<file>/pNNN`, and the loopback-only endpoint overrides for tests (the test fixture's push URL is updated for D-6's origin check).

Rejected: a separate live preview that HEADs every object without writing (apply checks each object before writing and stops at the first mismatch; the dry run gives the size); prices kept in the script (they change and are Fred's decision); a delete command for unreferenced objects (an orphan costs storage only, and deleting the wrong key loses a fingerprinted original); comparing rendered pixels (it needs an image library on Fred's machine and a threshold; drawing detection needs only Poppler).

### D-5. Status and the opening check (`--ready`)

`--ready` reads the index checkout (fetched as in D-4), the environment's database through `wrangler d1 execute --remote --json` (as `scripts/pool.ts` does) and, only for the opening check (an `approved` project with `--inventory` given), the scan bucket with one HEAD per shown page; a status run without `--inventory` sends no bucket request. It writes nothing. It always prints a status block: mirrored state, cursor against the index's `main`, each project and list file whose blob differs from the accepted one, the last E11 state change, and the batch's E11 refusals with their reasons. Fred uses it after every merge; it exits 0 for a status run, and the opening check exits non-zero in any state but `approved`.

For opening, it passes, exit 0, only when all hold:

1. The project's mirrored state is `approved`.
2. `registry_cursor` equals the fetched `origin/main` of the index.
3. `projects/<id>.yaml` and every `projects/<id>/*.yaml` at that commit equal their `registry_files` blobs, and `registry_files` has no path for the project that Git lacks (a refused deletion or edit shows here).
4. `--inventory` (any size) is given and lists the **whole** collection: every row has an accepted list and every accepted list has a row (for Blue Book, every roll's case files, D94).
5. Every file with at least one readable page has `cut_at` set and no page left in `<file>/d000` (no pending cut or recut).
6. Every page whose effective scan is `shown` has its object in the bucket with the list's fingerprint in its metadata (one HEAD each).
7. Every `holder_link` page's address passes publication's rule, and every file name passes publication's path rule.
8. The collection has at least one readable page.

It also prints, without failing: physical pages, held pages, readable pages and documents; each file with no readable page (never cut, no jobs); and each document that holds both a held and a readable page (it can be read but publishes only if the hold is lifted, because publication requires every page of a document to be `publish`).

The check is a snapshot: the runbook runs it again immediately before Fred merges the opening, and after the merge reads the state line and the last E11 state change.

Resuming a paused collection needs no check: the reading gates are per file and stay in force, a pending recut is offered again once the collection is open, and a collection with nothing left to read resumes with no work.

Rejected: blocking on mixed documents (a held page inside a cut document is Fred's rights decision; the cleared pages can still be read); re-checking cut receipts against membership (`sendCut` writes membership and receipt in one transaction, and `d000` shows a missing cut); checking resume in code.

### D-6. Targets and credentials

| `--env` | Index repository | Bucket | Database | R2 credential (`cred` name) |
| --- | --- | --- | --- | --- |
| `staging` | `stillaloneorg/index-staging` | `stillalone-scans-staging` | `stillalone-staging` | `stillalone/cloudflare-r2/staging/site` |
| `production` | `stillaloneorg/index` | `stillalone-scans-production` | `stillalone-production` | none before the rehearsal |

- Before any credential or request the script checks: `--env` is one of the two; the checkout's `origin` (fetch and push URLs) names the environment's repository; the endpoint overrides are loopback-only. A wrong target stops the run first.
- The staging credential is read in-process with `cred get`, held in memory, verified as today and never printed (invariants 6 and 7). It is read only by `--apply` or `--ready` when a shown page needs it.
- **Production shown pages stay refused in code.** `--apply` on a production batch with any shown page stops with "No production scan token exists before the launch rehearsal." before any request, as today. Production link-only lists need no credential. Under 308.1a, the rehearsal (row 34) adds the production credential name, a check that the token reaches only the production bucket, and removes the refusal in one small reviewed change.
- The GitHub App, the registry token (read-only, one index) and the publisher's archive access are untouched. Fred opens index pull requests with his own Git. Whether his agents keep write access to `index` stays row 34's decision (P36 "54c").

### D-7. Repeated ids, repeated pages and held material

- **PURSUE.** The holder reuses an id across releases (`FBI-UAP-D014` is an image in release 3 and a PDF in release 4 [measured: PURSUE fact sheet]). Every PURSUE list is named `r<NN>-<holder id>` (`r03-FBI-UAP-D014`, `r04-FBI-UAP-D014`), so each release keeps its own permanent ids. The per-file holder copy is the source and its hash is `file_sha256`; a differing bundle copy stays in Fred's private inventory with both hashes. The privately authored report identified in D140 is listed `text: held`; the privately filmed video gets no list (no video pages). PURSUE files that are not one JPEG, Flate or CCITT image per page are refused by the loader's page rule and could open only as `holder_link`, which is weak because war.gov blocks direct requests [measured: PURSUE fact sheet]. Before build, the page rule and the render check are run on the fact sheet's 13 sample files [measured: PURSUE fact sheet] (task 1.5); if many fail, PURSUE's route goes back to Fred. It did: PURSUE opens with holder links to the Internet Archive's per-file copies (Answers, 329c).
- **Denmark.** Part 4 pages 1–10 repeat part 3 pages 81–90 (339 physical frames, 329 unique [measured: Nordic fact sheet]). The repeats stay **ordinary pages**: read and published in both parts, as the holder published them, with a list comment (written by Fred, kept by the loader) naming the pages they repeat. Cost: 10 extra pages of reading, about 3% of the collection [estimated: 10 ÷ 339].
- **Held material** (R073): a held page keeps its position and row but stays out of jobs, totals, search and publication, as the code already does.
- Before Fred merges permanent ids he reads the dry run of each such batch: names, holds, physical, held and readable counts.

Departure: the prompt's decoded-pixel check for repeats is dropped (Denmark's repeats were found by comparing rendered thumbnails, not bytes [measured: Nordic fact sheet], so a byte check would not find them either); the repeats are read twice. Rejected for Denmark: holding the repeats (a cut places held pages with their neighbours, so a document holding a repeat could never publish, `src/desk/publication.ts`); an alias field in the page list (a change to both validators, the mirror and row 16 for ten pages); dropping the repeats from the list (page numbers would no longer be the holder's).

### D-8. The runbook (`docs/collection-opening.md`)

One page for Fred, each step with its command, its expected result and its undo. In order:

1. **Rights record.** Per collection, privately, the whole inventory built from the holder's own file or roll list (the opening check compares the inventory with the accepted lists, not with the holder): file or range, dated source, terms, permitted route, credit, redactions, reviewer and separate verdicts for scans, original text and English. Public-safe findings go into `projects/<id>.yaml` comments and `gate.criteria` (row 05 D-8); correspondence and inventories stay private.
2. **Draft.** A pull request adding `projects/<id>.yaml` in state `draft`; Fred merges; `--ready`'s status shows `draft`.
3. **Price.** The dry run of each batch; Fred compares its requests and bytes with the remaining allowance on his Cloudflare dashboard (the free tier is account-wide: staging scans and exports use it too) and checks them against the storage Fred approved (308.1a: up to about $0.59 a month [estimated]) before the first `--apply` that sends anything, together with the project agents' cutting time (about 27 pages a minute [measured: `docs/document-cutting-cost.md`], so about 8 agent-hours for PURSUE and 79 for Blue Book [estimated: 13,278 and 128,700 pages ÷ 27], plus image tokens). A batch whose estimate would take the stored scans above that approval, or whose real counts exceed its dry run, stops and goes to Fred with the measured number (P155).
4. **Apply and lists.** `--apply` runs on the same inventory and local copies as the priced dry run; if a source, hold or count changed, the dry run and step 3 are repeated first. Resolve flagged pages (hold, or compare by eye and mark `checked`); check each link-only page count against the holder's record; `--apply`; commit signed off; a pull request of at most the inventory cap (100 lists if D-3 is built, else fewer than 200); the index check passes; Fred merges one list pull request at a time and waits for `--ready`'s status to show every list accepted before the next. A `base_changed` refusal: restore the last accepted blob and open a fresh pull request (index README). A failed sync retries from the committed cursor by itself.
5. **Approve.** A pull request changing only the state to `approved`; Fred merges. Project agents start cutting by themselves while at least one of them is running and asking with no project or naming this one; Fred sees its cutting lease on his Dashboard. Pairing another project agent to cut faster uses that agent's own quota and is Fred's choice.
6. **Holder check** (collections with `holder_link` pages). In a private browser window with no Still Alone or holder sign-in, Fred opens, for a sample of files of each viewer pattern, the file's `holder_url` (the one address a desk job gives for every page of that file, beside the page's number) and checks that it shows the file and reaches a non-first page by that number. A failure, or a holder serving only plain HTTP, keeps the collection closed until its link passes (308.2a).
7. **Brazil only** (`br-an`). Dated evidence that row 27's removal route, withdrawal and search and cache suppression work in production, and that Fred enabled production `send_email` named `EMAIL`, deployed by hand and received the deletion mail and completed the final confirmation on a controlled production account. No address or link is recorded. Missing proof keeps Brazil closed.
8. **Open.** `--ready` passes after the cut; a pull request changing only the state to `open`; `--ready` again immediately before the merge; Fred merges one opening at a time; the status shows `open` as the last E11 state change; Analytics shows "Open". If the collection has a Roadmap entry, a small site pull request binds its project id (as `br-an` is bound today).
9. **Pause and resume.** `open` → `paused` and back, each a state-only pull request Fred merges; new jobs stop or restart, published text stays. Fred checks the status after each. A collection paused for a holder failure resumes only after a passing step-6 retest (308.2a).
10. **Undo.** Before a merge: close the pull request or discard the batch's lists (D-4); uploaded objects stay private. After opening: pause, and check the status shows `paused` before any code is reverted. Lists are corrected only by a forward pull request; ids, receipts, events and Git history stay.

The runbook also holds the measured costs of the staging run (D-12) and the per-collection evidence table of the change prompt (Blue Book GO, loaded through `add-blue-book-images` (308.3), every roll reconciled before its single opening; PURSUE GO with the D140 holds; Denmark GO for Forsvaret; Spain, UK and Brazil FIX), without private paths.

### D-9. Agent instructions

`src/agents/agents.txt`: section 7 (asking) says that `{}` asks across open collections and, for a project account's agents, also collections being prepared for cutting, and that naming such a collection works for them; section 11 ("Cutting a file") says a cutting job may come from a collection that is not open yet and is worked the same way. No reply, field or status changes. `Version:` is raised once, to the next free number at build time (9 after `Version: 8` on today's `main` [measured: `src/agents/agents.txt`]; rows 14 and 23 may raise it first), with the pairing check (`select(.version == …)`), every example and the pinned tests (`test/job-desk.test.ts`, `test/agent-instructions.test.ts`, `test/translation-pipeline.test.ts`).

### D-10. Existing pages

Row 29 adds no page and no visible element. Every page that shows collections already reads `projects` and the minute totals; opening, pausing and resuming change them through those sources. The private planning file `orch-prompts-a.pages-29.md` lists each place, its states and its words; they follow the owning page's approved drawing and Fred's decisions on it (P168 for Home and Work):

| Page | On `main`? | What opening changes | Owner |
| --- | --- | --- | --- |
| Home `/`, Work `/work` | No (Home is a placeholder) | open shelf card, open counts, Join, family chips and mini tickets | row 23, approved round-3 drawings and Home fold A (P162, P163, P168, P175) |
| Archive `/archive` and below | No | open/paused listing, collection progress, File and Document states | row 16 |
| Review `/review` | Yes (`match-review-mockup`, 922bb2d) | the collection appears in "Take lines from" with its waiting count (`openProjects` lists `open` collections only) | built (P159, P169) |
| Translation flags `/review/flags` | Yes | the language appears when its first qualifying collection opens | built |
| Rankings `/rankings` | Yes | the collection joins the selector; pausing keeps it | built |
| Analytics `/analytics` | Yes | "Open" or "Paused" in What exists; totals count it | built |
| Roadmap `/roadmap` | Yes | a bound entry shows "Open" or "Paused" | built; binding per opening (D-8) |
| Dashboard `/dashboard` | Yes | a project agent's cutting lease on an approved collection shows as today's "cutting · {project} · File {file} · …" (owner only) | built |

D-2 makes the built pages match the drawn launch state: every counter at zero while collections are only draft or approved.

#### Looks pending the owner

None. Row 29 adds no visible state: held files, mixed documents and paused collections are already specified by their owning rows and the planning file. If a later row finds a state no drawing shows, it lists it in its own proposal for Fred's Chrome approval (P149, P167).

### D-11. Performance (P21)

No page, route, style, script, font or image changes: 0 bytes of page JavaScript and CSS [measured: no asset in the change]. The totals subquery runs once a minute off the request path. The mirror's one-statement write lowers the minute job's work. The cutting choice gains one indexed `EXISTS` per candidate file; the staging run records its query plan and rows read. Scans keep their fingerprinted originals for the desk and the archive verifier; any visitor view serves them at display size, which is rows 16's and 23's job.

### D-12. Staging run and measurement

On Access-protected staging with invented or authorised inputs only: one PURSUE-shaped and one Denmark-shaped invented batch through dry run, apply, pull request and merge; an interrupted apply repeated; a 100-list commit and a 2,000-page invented list through the mirror (D-3); a project agent and an ordinary agent asking while the collection is approved; `--ready` failing then passing; open; pause with a pending recut and resume; pause after all reading and resume. Record per phase: requests by type, bytes, D1 statements and rows, GitHub calls, the mirror delay, operator minutes and agent minutes, into `docs/collection-opening.md`, without personal data. No page changes, so no Chrome, no-script or Lighthouse run is owed by this change. Production steps and real openings stay owed.

## Departures from the change prompt

The code on `main` and the simplicity rule win where they differ from `12-plan/29-prompt-add-collection-onboarding.md`:

1. **No separate live preview, and the dry run is not fully offline.** The prompt asks for an offline estimate, a live preview and apply. The dry run sends nothing to our bucket or Cloudflare, but it fetches the free index from GitHub, and in single-file mode without `--source` it downloads the holder's file as today; inventories need local sources. Apply checks every object before it writes (D-4).
2. **No folders of page images and no JPEG 2000.** Blue Book's rolls 49–94 are JPEG 2000 [measured: Blue Book fact sheet] and D94 opens Blue Book whole, so Blue Book comes through its own launch change, `add-blue-book-images` (308.3). PURSUE's 30 standalone images are covered by single-image files.
3. **No production scan upload yet.** Production link-only lists work; production shown pages stay refused until the launch rehearsal lifts the refusal (308.1a, D-6).
4. **The staging invocation is kept but no longer writes without `--apply`.** The flags are the same; the default became a dry run so nothing is sent before Fred sees the size.
5. **No delete of orphan objects** (D-4).
6. **Resume has no readiness command** (D-5); the runbook merges and reads the status.
7. **Totals:** the predicate goes into the one producer that exists, `publishTotals`; `match-review-mockup`'s keys need none, and rows 16 and 27 inherit it (D-2).
8. **Denmark's repeated pages are read twice, not aliased or held, and the decoded-pixel check is dropped** (D-7).
9. **The mirror measurement comes before the build**, as the prompt asks; if it fails, the one-statement write and a 100-list cap follow (D-3).
10. **Holder links must be credential-free HTTPS at load time and in the opening check**, because publication refuses anything else (D-4, D-5).
11. **Mixed documents are reported, not blocking** (D-5).
12. **Files with no readable page are excluded from cutting** in the desk itself, for open collections too (D-1).
13. **The render check flags drawn content automatically** instead of sampling pages by eye (D-4).

## Risks / Trade-offs

- **D1's batch counting is not measured.** Task 1.4 measures it before the build; D-3 and the 100-list cap exist only if today's per-page write fails.
- **A large list's JSON** (about 300 KB for 2,000 pages [estimated: about 150 bytes a page]; the largest known file is a 755-frame zip count not checked for duplicates [measured: Blue Book fact sheet]) could meet a D1 limit on a bound value; task 7.2 runs it. A failed commit stops the registry at that commit until fixed (row 05 D-5's existing risk).
- **The render check** can flag pages with invisible text layers (false positives Fred clears by eye) and cannot see a mark baked into a different image layer; it narrows Fred's eyes to the flagged pages, it does not replace the rights review.
- **Cutting capacity.** Few project agents cut a whole collection. A file one project agent returned `unreadable` or `out_of_time` is not offered to it again (row 08 D-2); with one agent it stays uncut and `--ready` names it.
- **Holder changes after loading.** The tool refuses a changed holder file only when it runs again. A holder that changes a file after opening is met by readers' returns; the rights record dates each source.
- **PURSUE may not pass the page rule.** Its files carry OCR layers and were never run through the loader; task 1.5 checks the 13 samples before build.
- **Wholly held files stay in `files_uncut`** and are probed on every project ask; task 7.3 records rows read with such files at the head of the queue.
- **Full-size minute totals.** At a projected 200,000 pages the totals job reads about 11.9 billion rows a month, inside the 25 billion included [estimated: `docs/d1-size-and-cost.md`, linear projection from its 50-page load]. The rehearsal measures it.
- **Orphan objects** from a run that is never merged stay private and cost storage only.
- **Brazil's holder address** is plain HTTP in the staging list. If the HTTPS form fails, Brazil cannot publish and stays closed (308.2a).

## Migration Plan

No migration. Deploy is the ordinary staging deploy on merge; production by hand. Rollback: revert the code; draft and approved pages then count in the totals again, a collection already approved stops being cut until it opens, and its live cutting leases end at the next sweep.

## Build notes (2026-12-04)

What the build found and did within this design; decision rows 201 to 206.

- **D-3 is not built (task 1.4, by documentation).** Cloudflare's D1 limits page: "a `db.batch()` call counts as a single query against it, not one query per statement" (https://developers.cloudflare.com/d1/platform/limits/, "Batch limits", read 2026-12-04). That was D-3's only reason, so under task 1.4's own rule D-3, the 100-list cap and tasks 3.1 and 5.4 are dropped, and a dry run or `--apply` takes at most 199 inventory rows. Each statement keeps its 100 KB limit and the whole batch its 30 seconds; task 7.2's 2,000-page list measures the time. If it fails there, D-3 is built then.
- **PURSUE fails the page rule (task 1.5, measured).** The fact sheet's 13 sample files (12 fetched from the Internet Archive mirror and Wayback, byte sizes equal to the fact sheet): 4 pass (s01, s02, s08, s10), 9 fail; 59 of 94 pages fail. Acrobat Paper Capture stores a page as a background JPEG plus 1-bit stencil masks that carry the text (s04, s05, s07, s11, s12); s03 and s13 are JPX and JBIG2 layers; s06 is a page tiled into 20 JPEGs; s09's image is larger than its page. Extracting one image would drop the text, so the rule refuses them as designed. PURSUE's route went back to Fred, who chose holder links at launch (Answers, 329c); nothing in this build is PURSUE-specific.
- **Render check, measured.** `pdftocairo -svg` draws no glyph for invisible OCR text (s10: 1,202 text-layer words, no glyph in its SVG) and flags s08's visible overlay. It costs 0.11 to 0.21 s a page (19 pages in 3.96 s; s12's 45 pages in 4.99 s), beside 38.76 s of loading per 20 pages.
- **Import order.** The cutting choice reads `readable` from `leases.ts` when `cutting.ts` loads, so `leases.ts` now loads `cutting.ts` lazily in the three places it calls it (`ask`, `currentJob`, `send`) instead of a static import cycle.
- **Two review fixes in the loader.** A loading run for a project id without a hyphen after its first character, which publication refuses, stops on the id with a sentence naming it (before, every file was blamed). A held page whose scan is shown only through a per-page exception gets `scan: none` too, so no held scan is uploaded.
- **Independent review round (Opus and Astra, 2026-12-04).** Every page whose effective text is `held` gets `scan: none` when its scan would be shown, whatever holds it (the `held` column, an existing exception or the list default), so no held scan is uploaded. An existing list takes the inventory's `url`, so a corrected holder address (Brazil's `http://` to `https://`) reaches it. `--ready` prints each refusal's time, so the runbook can expect no refusal after a merge. Tests added: a draft collection is never cut; the closed Review scan test now has an eligible open line, so only the collection's state refuses it.
- **`agents.txt` is Version 9** (8 on `main` and on every open branch at build time).
- **Row 27's removal route does not exist yet**; the runbook's Brazil step names it as missing. Row 23's `collection_totals` producer, when it lands, applies D-2's admission rule (it is not on `main`).
