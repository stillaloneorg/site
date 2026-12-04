## 1. Before code

- [x] 1.1 Fred's answers (P201, 2026-12-04: 308.1a, 308.2a, 308.3) are recorded in `design.md` → Answers.
- [x] 1.1a Fred's approval of the proposal (P208 "318a"; merged into its base).
- [x] 1.2 Names for new classes, functions and fixtures come from the easter-egg list where the meaning fits; the build brief has the rule.
- [x] 1.3 Read the landed state of rows 14, 16, 23 and 27 and of `match-review-mockup` at build time: the next free `agents.txt` version, any new key or predicate in `publishTotals`, and whether row 27's removal route exists (the runbook's Brazil step names it either way).
- [x] 1.4 On staging, merge one invented 1,500-page list to `index-staging` with today's code and record whether the mirror applies it, its D1 statements and rows. If it applies, drop D-3 and the 100-list cap (and tasks 3.1 and 5.4; the cap becomes row 05's fewer than 200 everywhere) and record it in `design.md`. Settled by documentation: a D1 batch counts as one query (design → Build notes); D-3 dropped, the cap is 199; the batch time is measured in 7.2.
- [x] 1.5 Run the page rule and the render check on the PURSUE fact sheet's 13 sample files [measured: PURSUE fact sheet]; record how many pass; if many fail, take PURSUE's route back to Fred before building. Measured: 4 of 13 pass; PURSUE's route went back to Fred: holder links at launch (329c, P225; design → Answers).

## 2. Tests first: desk (`test/collection-onboarding.test.ts`, Workers pool, `test/desk-fixtures.ts`, `test/registry-github-fake.ts`)

- [x] 2.1 An approved collection with one uncut file: a project agent's unnamed ask gets the cutting job; its named ask for that collection gets it too; an ordinary agent's unnamed ask gets `no_work` and its named ask `project_paused`; a guessed lease id gets `not_your_lease` on keep, send and scan, and the ordinary agent's owner cannot fetch the collection's scans from Review.
- [x] 2.2 The project agent keeps the lease across a minute sweep (not ended as `project_paused`), fetches each shown scan, sends the cut and receives receipts; a repeated send returns the same receipts; a repeated ask returns `lease_held`; an `unreadable` return works; the lease expires normally when not kept; removing the owner's project mark refuses keep, scan and a new cut at once and ends the lease at the next sweep, while a repeated identical send still returns its receipts; a lease whose project row is missing gets `project_paused`. No ledger row is written.
- [x] 2.3 On an approved collection no reading, second-reading, English or settling job is offered to anyone, and a project agent with no uncut file left gets `no_work`.
- [x] 2.4 A file whose pages are all held, and a file with no image and no link, are never offered for cutting (open or approved), and a direct take of one is refused; an older wholly held file does not hide a newer readable one; a taken file's offered map still lists its held pages as `none`.
- [x] 2.5 Pause with a pending recut: an open collection with a boundary-returned document is paused (no cut offered) and resumed; the recut is offered again and the file's pages are not offered for reading until it lands.
- [x] 2.6 Pause after all reading: resume succeeds, the desk offers no new job for it, and held pages stay held.
- [x] 2.7 Totals (`test/shared-totals.test.ts` or the new file): a draft and an approved collection add nothing to any unit count (`first_event_at` and `project_readers_last_seen` are clock fields, not counts); opening adds their non-held pages to `pages_known`; pausing keeps them; a held page counts in none of these states; units with no `projects` row still count. `test/registry-pages.test.ts`'s held-page case moves its project to `open`.
- [x] 2.8 An unnamed project ask takes an uncut file of an open collection before an older file of an approved one; a project agent naming an approved collection after a lost race gets the cut or `no_work`, never `project_paused`.
- [x] 2.9 An approved collection with a live cutting lease is absent from Rankings, Analytics, Review and Translation flags, leaves a Roadmap entry bound to it showing its planned stage unchanged, and shows on the project owner's Dashboard only.

## 3. Tests first: mirror (`test/registry-sync.test.ts`, `test/registry-pages.test.ts`)

- [ ] 3.1 (Only if task 1.4 fails.) The batch holds one unit statement per list; a 2,000-page list and a 100-list commit sync in one run each; ids, documents, permissions, `holder_url` and timestamps equal what the per-page write produced; a permission change on one page updates only that row's `changed_at`. Not built: task 1.4 dropped D-3.
- [x] 3.2 The existing sync tests pass unchanged (wrong merger, direct push, mixed refusal, `base_changed`, cursor retry).

## 4. Tests first: loader (`scripts/load-scans-test.ts`, `node --test`)

- [x] 4.1 The dry run (single file and inventory) reads no credential, sends no request to the bucket or Cloudflare's API, leaves the checkout unchanged, removes its temporary folder, and prints the counts, bytes, requests, flagged pages and repeated fingerprints of D-4; with a shown row last in the batch, nothing is sent before every row passed.
- [x] 4.2 A wrong `--env`, an origin naming the other environment's repository, and a non-loopback endpoint override each stop before the credential is read.
- [x] 4.3 Production: a link-only inventory writes lists with no credential and no request to the bucket; `--apply` on a batch with a shown page stops with "No production scan token exists before the launch rehearsal." before any request, even when a production credential exists in `cred`.
- [x] 4.4 Inventory: more than 100 rows (199 if task 1.4 drops D-3), an inventory inside the checkout, a bad header, a name publication refuses (`a..b`, leading `.`, over 100 bytes), a name equal to another list except for case, a symbolic-link source, an unsupported source type, a link-only row without `pages`, and an `http://` or credential-bearing holder address on a list with a `holder_link` page are each refused with the row named; a `holder_link` default with a shown exception reads its source; a held range on production `br-an` keeps `holder_link`; a held range on a shown file gives `scan: none`.
- [x] 4.4a The inventory is tab-separated; a tab inside a field, a missing column and an unknown header are refused; the dry run prints each link-only page count.
- [x] 4.5 A single JPEG and a single PNG load as one-page files stored byte for byte; an inventory row with a shown page and no `source` is refused; the single-file mode without `--source` still downloads `--url`.
- [x] 4.6 The PURSUE fixture (an invented image in `r03-X` and an invented PDF in `r04-X` with the same holder id) and the Denmark fixture (an invented part whose pages 1–10 repeat another part's 81–90 byte for byte) produce the expected lists and counts. Render check: a PDF with a box drawn over its image is flagged and refused at apply until held or checked; a PDF with an invisible OCR layer and the staging dossier's pages are not flagged.
- [x] 4.7 Re-running on an existing list keeps its defaults, exceptions and comments; the `held` column adds holds on every run.
- [x] 4.8 `--apply`: a stored object with another fingerprint stops the run with "The saved scan differs. Nothing was replaced."; a changed holder file stops it with "The holder file changed. Check the new copy before loading it."; a `412` on PUT followed by a matching HEAD counts as stored; an interrupted batch repeated with the same inputs uploads nothing twice; uncommitted changes other than this inventory's own lists stop the run (a hand edit to another list of the project included); the fixture's push URL follows the origin check.
- [x] 4.9 `--ready` against a fake `wrangler` (as `scripts/pool-test.ts` does) and a loopback bucket: prints the status for draft, approved, open and paused; passes on a cut approved collection; fails, naming the cause, for a project not `approved`, a cursor behind `origin/main`, an unaccepted or refused list or project file, an accepted path missing from Git, a missing inventory, an inventory row with no list and a list with no row, an uncut file with readable pages, a file with pages in `d000`, a missing or mismatched scan object, an `http://` holder link on a sibling page, a file name publication refuses, and a collection with no readable page; an inventory of 400 rows is accepted by `--ready`; the database, bucket and checkout are unchanged after any `--ready` run; prints but does not fail on a wholly held file and a mixed document.
- [x] 4.10 The existing loader tests pass, updated only where the dry-run default and the production rule change them.

## 5. Build

- [x] 5.1 `src/desk/cutting.ts`: D-1 in `cuttingChoiceSql` and `cuttingTaken`.
- [x] 5.2 `src/desk/leases.ts`: the shared lease predicate in `jobFailure`, `scan`, `moonDust` and `currentJob` (including `choice_closed`); the named-ask rule in `ask`.
- [x] 5.3 `src/desk/totals.ts`: D-2's predicate.
- [ ] 5.4 (Only if task 1.4 fails.) `src/registry/sync.ts`: D-3's one-statement write. Not built: task 1.4 dropped D-3.
- [x] 5.5 `scripts/load-scans.ts`: D-4 to D-6.
- [x] 5.6 `src/agents/agents.txt`: D-9 (sections 7 and 11) and the version, its pins and examples (the test that the served sections name the new rule is written first, with section 2).
- [x] 5.7 `docs/collection-opening.md`: D-8, with the prompt's per-collection evidence table and no private path; a reviewer walks it step by step against D-8 and the spec's runbook requirement (Brazil stays closed without the mail proof) before the pull request. The conductor walked it against D-8 and the spec; an independent review is owed with the pull request's reviews.

## 6. Checks

- [x] 6.1 Through the lock wrapper: `npm run typecheck`, `npm test`, `node --test scripts/load-scans-test.ts`, both validators' existing tests (`test/registry-validate.test.ts` and `stillaloneorg/index` `npm test`, unchanged).
- [x] 6.2 `npx --yes --package=@fission-ai/openspec@1.3.1 -- openspec validate add-collection-onboarding --strict`.
- [x] 6.3 No page or asset changed (P21): the gallery, Chrome, no-script and Lighthouse runs are not needed; say so in the pull request with the asset diff.

## 7. Staging run (owed after merge, on Access-protected staging)

- [ ] 7.1 D-12's run with invented PURSUE-shaped and Denmark-shaped batches: dry run, apply, interrupt and repeat, pull request, merge, `--ready`, approve, cut by a project agent while an ordinary agent asks, open, pause with a pending recut and resume, pause after all reading and resume.
- [ ] 7.2 A 2,000-page invented list and a 100-list commit through the mirror; record D1 statements and rows for the commit and whether D1 counted the batch's statements against the 1,000-query limit.
- [ ] 7.3 Record requests by type, bytes, D1 statements and rows, the cutting choice's query plan and rows read (also with wholly held files at the head of the queue), GitHub calls, the mirror delay and operator and agent minutes in `docs/collection-opening.md`; stop and bring to Fred any count above what he approved.

## 8. Knowledge layer

- [x] 8.1 `docs/scans-and-sync-cost.md` (its D1 batch note, with task 1.4's result), `README.md` (the loader command, whose default becomes a dry run), `CLAUDE.md` ("Where things live": loader, runbook, opening check; "State": cutting before opening, totals), `AGENTS.md`, `docs/decisions.md` (D-1 to D-3 and Fred's answers).

## 9. Launch dependency (not built here)

- [ ] 9.1 Blue Book opens through its own change, `add-blue-book-images` (308.3): a sample measurement first (formats, sizes, reading quality, load time and cost), its measured costs to Fred before anything is built or paid. This change builds nothing for folders of page images or JPEG 2000.
