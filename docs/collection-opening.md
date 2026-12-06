# Opening a collection

This runbook takes one collection from its rights record to open work, and through pause and resume. Every step has one command or one check, its expected result, and its undo before the merge. The index pull requests and every merge are Fred's. The loader never pushes, opens a pull request or touches `main` of any repository.

## Before you start

- **Tools on Fred's Mac:** Git, Node.js and npm (`npm ci` in a checkout of this repository), Poppler (`pdfinfo`, `pdfimages`, `pdftocairo`, `pdftoppm`), OpenJPEG (`opj_decompress`, for Blue Book's JPEG 2000 pages), `cred`, a signed-in `wrangler` (for `--ready`, which reads the environment's database), his GitHub account with merge rights on the index, and the Cloudflare dashboard.
- **A clean checkout of the environment's index**, on `main`, with `origin` naming it for both fetch and push:

  | `--env` | Index repository | Bucket | Database | Scan credential (`cred` name) |
  | --- | --- | --- | --- | --- |
  | `staging` | `stillaloneorg/index-staging` | `stillalone-scans-staging` | `stillalone-staging` | `stillalone/cloudflare-r2/staging/site` |
  | `production` | `stillaloneorg/index` | `stillalone-scans-production` | `stillalone-production` | `stillalone/cloudflare-r2/prod/site` |

  After every index merge: `git -C <checkout> switch main` and `git -C <checkout> pull --ff-only`.
- **Production** reads the production scans token `stillalone/cloudflare-r2/prod/site` (Object Read & Write on `stillalone-scans-production` only, P254 "359.3a") after the target checks, as staging reads its own; a missing token stops the run before any request and an inactive one after its verify call, and the run goes on only if a HEAD of `stillalone-scans-staging` with that key gets 403 and one of `stillalone-scans-production` gets 200. Its database is created at the launch rehearsal (`docs/launch.md`, step B1); until its id replaces the zeros in `wrangler.jsonc`, the opening check cannot read production's mirror.
- **The inventory** is a tab-separated file kept outside the index checkout (it holds private paths; the loader refuses one inside the checkout). Header, exactly:

  ```
  file	url	source	pages	held	checked
  ```

  `file` is the list name; `url` the holder's address for the file; `source` a local copy (needed when any page is shown); `pages` the page count (needed when no page is shown, from the holder's record); `held` page ranges such as `1-10;25`; `checked` page ranges compared by eye after the render check. A dry run or `--apply` takes at most 199 rows; `--ready` takes any number.

## The commands

```sh
# a batch: dry run (the default), then the same command with --apply
npm run load-scans -- --env staging --project <id> --inventory <file.tsv> --index <checkout> [--scan shown|holder_link|none] [--text publish|held] [--apply]
# one file, as before (the default is now a dry run)
npm run load-scans -- --env staging --project br-an --file ARX.0.0.197 --url <holder address> --index <checkout> [--source <local copy>] [--apply]
# status after each merge, and the opening check (with --inventory, on an approved collection)
npm run load-scans -- --ready --env staging --project <id> --index <checkout> [--inventory <file.tsv>]
```

A project id needs a hyphen after its first character (`br-an`): publication refuses any other, so the loader stops on it first.

`--ready` always prints `state <state>`, `cursor <commit> main <commit> equal|behind`, one `differs <path>` per project or list file whose accepted blob differs from Git's, `last-state-change <state> <time>` and one `refused <path> <reason> <time>` per registry refusal of the collection, oldest first. It writes nothing, and a status run sends no bucket request.

The dry run reads no credential, sends nothing to the bucket or Cloudflare's API and changes nothing in the checkout. It fetches the index from GitHub, and in one-file mode without `--source` it downloads the holder's file. It prints, one fact per line: `lists new= changed= unchanged=`, `pages shown= holder_link= none= publish= held=`, `upload pages= bytes=` (the most bytes `--apply` could send), `requests head= put=` (the most requests), `flagged <file> p<N>` (pages the render check flags), `link-only <file> pages=<N>`, `repeated <file> p<N> = <file> p<M>` (byte-identical images) and `write <path>` per list.

## Steps

1. **Rights record.** Privately, per collection: the whole inventory built from the holder's own file or roll list (the opening check compares the inventory with the accepted lists, not with the holder): file or range, dated source, terms, permitted route, credit, redactions, reviewer, and separate verdicts for scans, original text and English. Public-safe findings go into `projects/<id>.yaml` comments and `gate.criteria`. Correspondence and inventories stay private.
   *Expected:* every file of the collection has a row and a verdict. *Undo:* nothing is sent.

2. **Draft.** A pull request adding `projects/<id>.yaml` in state `draft`; Fred merges; then `--ready` without `--inventory`.
   *Expected:* `state draft`, `cursor … equal`, no `differs` line. Nothing about the collection appears on any page or in any total. *Undo before the merge:* close the pull request.

3. **Price.** The dry run of each batch. Fred compares `upload bytes=` and `requests head= put=` with the remaining allowance on his Cloudflare dashboard (the free tier is account-wide: staging scans and exports use it too) and with the storage he approved: **up to about $0.59 a month for stored scans, storage and requests together** (P201, 308.1a) [estimated]. Planning rates, to check on the account at the rehearsal [documented on https://developers.cloudflare.com/r2/pricing/ on 2026-12-04]: Standard storage 10 GB-month, 1 million Class A and 10 million Class B operations free each month, then $0.015 per GB-month, $4.50 per million Class A (PUT) and $0.36 per million Class B (HEAD, GET). The approval also weighs the project agents' cutting time: about 27 pages a minute [measured: `docs/document-cutting-cost.md`], so about 8 agent-hours for PURSUE's 13,278 pages [estimated], plus image tokens.
   *Expected:* the figures fit the approval. **A batch whose estimate would take the stored scans above the approval, or whose real counts later exceed its dry run, stops here and goes to Fred with the measured number (P155).** *Undo:* nothing is sent.

4. **Apply and lists.** `--apply` runs on the same inventory and local copies as the priced dry run; if a source, a hold or a count changed, repeat the dry run and step 3 first. Before it:
   - resolve every `flagged` page: hold it, or compare it by eye with `pdftoppm -f <N> -l <N> -png <source> <out>` and add it to `checked`;
   - check each `link-only … pages=` count against the holder's record (positions are permanent: a wrong count cannot be corrected later).

   Then `--apply`; commit the printed `write` paths signed off on a branch of the index checkout; one pull request with the batch's lists (at most 199); the index check passes; Fred merges **one list pull request at a time** and runs `--ready` until no `differs` line remains before the next.
   *Expected:* `pages= bytes= uploaded= skipped=` with `uploaded` at most the dry run's `upload pages=`; after the merge, no `differs` line and no `refused` line timed after the merge. A stopped apply ("The saved scan differs. Nothing was replaced." or "The holder file changed. Check the new copy before loading it.") leaves earlier files' objects and lists in place; the same command repeated uploads nothing already stored. A `base_changed` refusal: restore the last accepted blob and open a fresh pull request (index README). A failed sync retries from the committed cursor by itself.
   *Undo before the merge:* close the pull request, or `git -C <checkout> checkout -- <printed paths>` and `git -C <checkout> clean -f -- <printed paths>`. Uploaded objects stay private and cost storage only.

5. **Approve.** A pull request changing only the state to `approved`; Fred merges; `--ready` shows `state approved` and `last-state-change`. Project agents start cutting by themselves while at least one of them is running and asking with no project or naming this one; Fred sees its cutting lease on his Dashboard. No volunteer is offered anything, and no page or total shows the collection.
   *Undo before the merge:* close the pull request.

6. **Holder check** (collections with `holder_link` pages). In a private browser window with no Still Alone or holder sign-in, Fred opens, for a sample of files of each viewer pattern, the file's `holder_url` (the one address a desk job gives for every page of that file, beside the page's number) and checks that it shows the file and reaches a non-first page by that number.
   *Expected:* every sample passes and every address is `https://`. **A failure, or a holder that serves only plain HTTP, keeps the collection closed until its link passes (308.2a).** A retest takes about 10 minutes [estimated].

7. **Brazil only** (`br-an`). Dated evidence, without any address or link, that row 27's removal route, withdrawal and search and cache suppression work in production, and that Fred enabled production `send_email` named `EMAIL`, deployed by hand, received the deletion mail and completed the final confirmation on a controlled production account. Row 27 is not built yet (2026-12-04), and the staging list's Arquivo Nacional address is plain HTTP, which publication refuses. **Missing proof, or a holder address that is not credential-free HTTPS, keeps Brazil closed: step 8 is not reached for `br-an`.**

8. **Open.**
   - `--ready --inventory <whole collection>` passes after the cut: `opening check: PASS`. It fails, naming the cause, for a state other than `approved` (`fail state`), a cursor behind `main` (`fail cursor`), a project or list file not accepted (`fail differs`), an inventory row without a list (`fail missing-list`) or a list without a row (`fail missing-row`), a file with readable pages not cut (`fail uncut`) or with a page left in its `d000` document (`fail d000`), a shown page whose object is missing or differs (`fail scan`), a holder link or file name publication refuses (`fail url`, `fail path`), and a collection with no readable page (`fail unreadable`). It prints `pages physical= held= readable= documents=` and notes, without failing, files with no readable page (never cut, never read) and documents holding both held and readable pages (readable, but they publish only if the hold is lifted).
   - A pull request changing only the state to `open`; `--ready --inventory …` again immediately before the merge; Fred merges one opening at a time.
   - *Expected after the merge:* `state open` and `last-state-change` naming the opening; Analytics shows "Open"; the next minute's totals count the collection's pages. If the collection has a Roadmap entry, a small site pull request binds its project id, as `br-an` is bound today.

9. **Pause and resume.** `open` → `paused` and back, each a pull request changing only the state; Fred merges and checks `--ready` after each. New jobs stop on pause and restart on resume; published text stays; paused collections keep counting in the totals. A pending recut is offered again once the collection is open, and its file is not read until the recut lands. **A collection paused for a holder failure resumes only after a passing step-6 retest.**

10. **Undo.** Before a merge: close the pull request or discard the batch's lists (step 4). After opening: pause, and check that the status shows `paused` before any code is reverted. Lists are corrected only by a forward pull request; ids, receipts, events and Git history stay. If a list commit stops the registry (it retries every minute from the committed cursor and a later pause merge waits behind it), the emergency stop is the `DESK_PAUSED` secret (README), then a code fix.

## Blue Book

Blue Book (`us-bluebook`, `openspec/changes/add-blue-book-images/design.md`) has no inventory: its records are the fetch's `pages.jsonl` (every catalogue page in order), the fetch manifest (each fetched page's key, SHA-256 and size) and `missing.jsonl` (the pages the holder answered 404 for, if any).

The fetch ended on 2026-12-05 with all 128,733 catalogue pages in the originals bucket: the manifest holds 128,733 lines and there is no `missing.jsonl` (no page answered 404).

1. **Copies (Fred, on his Mac).** `npm run load-scans -- --copies --apply --env production --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> [--missing <missing.jsonl>]`. Two pages at a time; per page it checks the original's SHA-256 against the manifest, decodes it (OpenJPEG for JPEG 2000), makes and checks the full-size copy (original slot, WebP 90), the reading copy (`.read`, WebP 90 at 2,576 px), and the `.page` and `.small` copies, uploads them signed with their SHA-256 and comparing each ETag, and only then appends the page's line to `~/bluebook-copies/production/copies.jsonl`. Stop it with `pkill -f "load-scans.ts --copies"` and start it again with the same command: pages already recorded are skipped. Never start a second copies run while one is running: each run trims the record to what it read at start and counts the 306 GB alone, so two at once can erase recorded lines (the erased pages are redone on the next run, and a list batch refuses a page with no line). It prints the projected storage every 1,000 pages and stops before it would pass 306 GB (Fred's $4.60 a month, fixed in the script); that number goes to Fred before any restart. Refused pages are listed at the end with their reasons. On staging it needs `--only <record>…`.
2. **Lists.** `npm run load-scans -- --env <env> --project us-bluebook --pages <pages.jsonl> --originals <fetch manifest> --copies-record <copies.jsonl> --batch <N> --index <checkout> [--missing <missing.jsonl>]`, dry run first, then with `--apply`. Batch N is the N-th 199 records in `pages.jsonl` order (54 batches). Each list gives every page its catalogue address, and each fetched page its `holder_sha256` and four digests; a 404 page is `scan: none`, `text: held`; `file_sha256` is the SHA-256 of one line per page holding its `holder_sha256` or `-`. A record with a page neither copied nor missing refuses the batch by name. `--apply` uploads nothing: it checks each page's four stored digests against the copies record, then writes the lists. The operator commits, pushes and opens one pull request per batch; they are merged with `merge-lists`, run by an agent on Fred's Mac under his GitHub sign-in (README).
3. **Before the originals are deleted.** `npm run load-scans -- --originals-check --env production --project us-bluebook --index <checkout> --pages <pages.jsonl> --originals <fetch manifest> [--missing <missing.jsonl>]` reads only the committed lists on the index's fetched `main` and the buckets (one LIST of the originals, ignoring `_manifest/`, and a HEAD of each copy) and writes nothing. It prints `index commit <sha> endpoint <R2 endpoint>`, `404 <key>` lines, one `fail <what> <key or page>` per failure and `originals check: PASS`, `PARTIAL` or `FAIL`. It passes only when the catalogue's keys are exactly the fetched and 404 keys, the originals bucket holds exactly the fetched keys, every fetched page is shown in its list with the manifest's `holder_sha256` and all four copies stored with their digests, and every 404 page is listed held. With `--only`, on staging or with `LOAD_SCANS_R2_ENDPOINT` or `LOAD_SCANS_CLOUDFLARE_API` set it prints "partial, not a deletion check", ends `originals check: PARTIAL` (or `FAIL`) and exits 1. Fred deletes the originals only after it passes on the then-current `main` (design, D-4).
4. **Opening.** As above, with `--ready --pages <pages.jsonl>` in place of `--inventory`: the records are the expected rows, and each listed reading copy is checked as well as each scan.

For Blue Book, the archive's `file.yaml` `sha256` of a page is our full-size copy's digest, not the holder file's; the page list's `holder_sha256` is the holder's.

### Blue Book's staging slice (design D-10)

Five records, 146 pages: roll 1 `28929152` (61 JPEG pages, holds page `0581`), roll 29 `28972252` (23 JPEG), roll 50 `302531944` (27 JPEG 2000), roll 71 `302564351` (20 JPEG 2000) and series 23857152 `446391411` (15 JPEG 2000).

- **Copies (2026-12-06).** Step 1's command with `--env staging` and `--only` each of the five records, under `/usr/bin/time -l`. 146 pages (84 JPEG, 62 JPEG 2000), none refused, in 410.5 s with two workers: 2.81 s a page. CPU 399.3 s user and 14.4 s system, about one core for the two workers on a Mac already busy with other jobs; peak memory footprint 2.62 GB. Stored: F 203.7 MB, R 77.4 MB, page 24.0 MB, small 1.8 MB, 307.0 MB in all, 2.10 MB a page (JPEG 2.31 MB: F 1,622 KB, R 528 KB, page 153 KB, small 11 KB; JPEG 2000 1.82 MB: F 1,088 KB, R 534 KB, page 181 KB, small 14 KB). Requests: 146 GETs of originals, 584 PUTs to the staging bucket and one token verification. R2 transfer time was not measured on its own: of the two workers' 821 s, 414 s were CPU, so at most about 2.8 s a page went to the GET, the four PUTs and waiting for a core [estimated]. The run printed a projected storage of 266.58 GB, $4.00 a month, inside the 306 GB ceiling. At this rate production's 128,733 pages take about 100 hours [estimated].
- **Lists.** Step 2's batch mode has no `--only`, so it was given `pages.jsonl` and the fetch manifest filtered to the five records' lines, in their order, which makes them batch 1 with unchanged positions and counts. The dry run planned 5 new lists and 584 HEADs; `--apply` HEADed the 584 objects one at a time in 135.6 s (0.23 s each), checked every digest and wrote the 5 lists (1,057 lines); the index check passed. At that pace production's 54 batches, 4 HEADs a page, take about 33 hours of HEADs [estimated].
- **Slice merge and mirror (2026-12-06).** The five lists merged on `index-staging` at 11:48:22Z and the minute job mirrored them in the next tick, 11:48:27Z: one D1 batch of 157 statements (146 units, 5 files, 5 accepted paths, the cursor). `--ready --project us-bluebook` then printed `state draft`, the cursor equal to `main`, no differing path and no refusal. D1 keeps only the tick's time, not the batch's duration.
- **Load batches (D-10, second staging project).** Batch 54 holds 169 records (14,002 pages; 10,716 records make 53 batches of 199 and a last of 169), batch 14 is the lightest (199 records, 913 pages) and batch 17 the next (199, 1,087). The record modes cannot write them (they need the copies of every page) and `merge-lists` takes only `us-bluebook`, so they are written in inventory mode under `us-bluebook-load`: an inventory of `file` (the record), `url` (`https://catalog.archives.gov/id/<record>`) and `pages` (its count in `pages.jsonl`), with `--scan holder_link`. No credential and no R2 request; each batch wrote in under 2 seconds. Batch 54's 169 lists are 212 KB. Each commit is lighter in bytes than production's (no holder addresses or digests per page) but makes the same unit rows: 14,341, 1,312 and 1,486 statements for batches 54, 14 and 17. Fred merges the three pull requests by hand back to back, batch 54 first.
- **Load measurement (2026-12-06).** The three pull requests merged by hand at 12:24:39Z (batch 54), 12:24:46Z (14) and 12:24:52Z (17). The next tick, 12:25:27Z, mirrored all three commits (169, 199 and 199 lists; 16,002 units, all with that tick's `opened_at`; the cursor on the third commit; no refusal): wall time 227.6 s, CPU 1.69 s, outcome ok, no exception [measured: `wrangler tail`, cron events only]. D1's own time was under a second: `INSERT INTO units` 15,592 runs over the day, 0.034 ms on average, 531 ms in all [measured: `wrangler d1 insights`]; nothing came near D1's 30 seconds, so batch 54 (14,341 statements) fits and D-6 needs no page cap on D1 grounds. The rest of the 228 s is outside D1, most likely the GitHub reads of the 567 lists [moderate: not split]. The three ticks that started while it ran (7.4 s, 32.5 s and 47.9 s) also ended ok, and from 12:29Z ticks took 2 to 3 s again. The queue drained in one tick: the sync follows the chain of commits until it reaches `main`.
- **Partial originals check (2026-12-06).** Step 3's command with `--env staging`, the index's `main`, and `--only` each of the five records (the fetch recorded no 404 page, so no `--missing`). It printed the index commit and the endpoint, "partial, not a deletion check", no `fail` line and `originals check: PARTIAL`, and exited 1, in 218.3 s (CPU 8.8 s): one LIST of the whole originals bucket, whose keys outside the five records it skips, and 584 HEADs of the staging copies.

## Collections at launch

| Collection | Evidence before opening |
| --- | --- |
| Blue Book | GO, loaded through its own change `add-blue-book-images` (308.3): every roll reconciled to file units before its single whole-collection opening (D94). Nothing here loads folders of page images or JPEG 2000. |
| PURSUE | GO for rights, with the D140 holds (the privately authored report listed `text: held`; the privately filmed video gets no list). Lists are named `r<NN>-<holder id>`, so a holder id reused across releases keeps one permanent id per release. **Holder links at launch** (329c, P225): only 4 of the fact sheet's 13 sample files pass the loader's page rule (one image per page); the others are Acrobat Paper Capture pages (a photo layer plus text masks) and similar layered files [measured 2026-12-04]. Agents fetch each PDF from the Internet Archive's per-file copies; the holder check (step 6) still decides whether it may open. A follow-up change right after launch stores a rendered image of every page on our own storage; nothing here builds it. |
| Denmark | GO for Forsvaret, holding uncleared clippings, private letters and third-party photos. Part 4 pages 1–10 repeat part 3 pages 81–90; the repeats stay ordinary pages, read in both parts, with a list comment naming the pages they repeat (the loader keeps comments). |
| Spain | FIX: official list, missing mirror files, per-file licence, attribution and redactions; Fred handles third-party legal review. |
| UK | FIX: holder links only at launch, if the signed-out check passes (step 6); no shared login. |
| Brazil | FIX: production `br-an` is `holder_link` on the file and every page, held pages included; step 7 keeps it closed until proven. |

## Measured costs

The staging run (tasks 7.1–7.3) records here, per phase: requests by type, bytes, D1 statements and rows, the cutting choice's query plan and rows read, GitHub calls, the mirror delay, and operator and agent minutes. Not run yet.

Known before it:
- A dry run sends no bucket or Cloudflare request. `--apply` sends at most two HEADs and one PUT per new shown page; a repeat sends one HEAD per stored page. The opening check sends one HEAD per shown page; a status run none.
- A D1 batch counts as one query against the 1,000 queries a Worker invocation may make (https://developers.cloudflare.com/d1/platform/limits/, "Batch limits"), so the mirror's write of one statement per page does not meet that limit; a batch must still finish within 30 seconds, which the staging run measures with a 2,000-page list.
- The loader's load time: 38.76 s for a 20-page dossier [measured: `docs/scans-and-sync-cost.md`].
