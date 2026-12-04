## Context

The code on `main` at `1fd5b20` (rows 01 to 13, 17, 19, 22, 24, 25, 26, 33; migrations to 0010) as this change finds it [measured: the files named]:

| Fact | Where |
| --- | --- |
| `projects` mirrors `projects/<id>.yaml` with `kind` and `state`. States move draft → approved → open ⇄ paused; a same-state edit is allowed; a file is never deleted. `registry_files` keeps each path's last accepted blob, `registry_cursor` the last processed commit. | `migrations/0002_registry.sql`, `src/registry/validate.ts` |
| `syncRegistry` walks first parents of `main` (at most 25 commits a run) and applies each commit in one `db.batch()`. A page list writes **one `INSERT … ON CONFLICT` statement per page**, plus one `files` upsert and one `registry_files` row. A successful list merge writes no event; E11 is written for a state change or a refusal (`not_approver`, `base_changed`, `invalid`). | `src/registry/sync.ts` |
| A page list holds `file`, `holder_url` (must start with `http://` or `https://`), `file_sha256`, `page_count`, file defaults `scan` (`shown`, `holder_link`, `none`) and `text` (`publish`, `held`), and per-page exceptions. Pages are exactly 1 to `page_count`; none is ever removed. Production `br-an` must be `holder_link` on the file and every page. The mirror copies `holder_url` to every `holder_link` unit. | `src/registry/validate.ts`, `src/registry/sync.ts` |
| Publication refuses a document whose `holder_link` page's address is not `https://` or carries a user name or password (`refused: "url"`). | `src/desk/publication.ts` |
| A new file's units start in `<file>/d000` with `files.cut_at` NULL. `cuttingChoiceSql` and `cuttingTaken` offer an uncut file only to an agent whose owner has `people.project = 1`, only on a `kind = 'collection'` project in state `open`. A boundary return sets `cut_at` back to NULL. Reading, second reading, English and settling all require `state = 'open'`; `currentJob`, `ask` (named project), `jobFailure` (used by `keep`, `send`, `sendCut`), `scan` and `moonDust` refuse or end a lease whose project is not `open` with `project_paused`. A cut earns no points. | `src/desk/cutting.ts`, `src/desk/leases.ts`, `src/desk/accept.ts` |
| `publishTotals` computes every unit count `FROM units WHERE text_use <> 'held'`, whatever the project's state; the test "A held PURSUE item adds nothing to pages known" counts the pages of a `draft` project. | `src/desk/totals.ts`, `test/registry-pages.test.ts` |
| Pages that read `projects` list only `open` (Review, Translation flags, desk) or `open` and `paused` (Rankings, Analytics, Roadmap's bound ids). An `approved` project is shown nowhere. | `src/desk/settle.ts`, `src/desk/flags.tsx`, `src/rankings/page.tsx`, `src/analytics/page.tsx`, `src/pages/roadmap.tsx` |
| `scripts/load-scans.ts`: `--env staging` only (production refused before any credential), one `--file` and one `--url`; requires a clean `index-staging` checkout at its fetched `origin/main`; downloads the PDF, accepts one JPEG, Flate or CCITT image per page, extracts losslessly, HEADs each shown page's object and PUTs it with `If-None-Match: *`, then writes the page list with `yaml.stringify` (comments are not kept). | `scripts/load-scans.ts`, `scripts/load-scans-test.ts` |
| The 20-page staging dossier: 3,146,229 PDF bytes, 3,917,574 extracted bytes, 38.76 s total load; the mirror updated within two minutes of the merge. A 20-page shown cut costs about 77 D1 binding calls and 20 R2 GETs with one keep; link-only about 17. | `docs/scans-and-sync-cost.md`, `docs/document-cutting-cost.md` |
| D1 allows 1,000 queries per Worker invocation; the minute totals at 200,000 pages stay inside the read allowance. | `docs/d1-size-and-cost.md` |
| Production's database id is all zeros; only staging has the `EMAIL` binding; `agents.txt` is at `Version: 8`. | `wrangler.jsonc`, `src/agents/agents.txt` |

## Goals / Non-Goals

Goals:
- Fred takes a collection from cleared files to open work with one command per step, a printed result and an undo before each merge.
- Project agents cut a collection while it is closed, so the first volunteer read can start the minute it opens.
- Nothing about a closed collection reaches a public number, page or job.
- No request that may cost money runs before Fred has seen its size.

Non-goals:
- Opening any real collection (later runbook runs, in readiness order).
- A new page, table, column, index, event kind, score, flag or binding.
- Loading folders of page images or JPEG 2000 (Open Question 3).
- Page-level holder addresses and any change to either validator (Open Question 2, default (a)).
- A tool that deletes scans, opens pull requests or merges.
- The daily feeder and rows 30 and 32 (they may reuse the runbook's shape).

## Decisions

### D-1. Cutting before opening

A collection in state `approved` is offered for cutting, and for nothing else:

- `cuttingChoiceSql` and `cuttingTaken` accept `p.state IN ('open', 'approved')`. The project-account test on the agent's owner stays, so only project agents ever see an `approved` collection.
- A file is offered only if it has **at least one readable page** (the existing `readable` predicate: `text_use = 'publish'` and a shown scan or a stored holder link). `cuttingTaken` re-checks it inside its guard. A file with every page held, or with no image and no link, is never cut and never read; the opening check (D-5) lists it instead of waiting for a cut that cannot come.
- One shared SQL fragment says when a lease may work: `j.state = 'open' OR (j.state = 'approved' AND l.kind = 'cutting')`. It replaces the bare open test in `jobFailure` (so `keep`, `send` and `sendCut`), `scan` and `moonDust`, and its JavaScript twin replaces `row.state !== "open"` in `currentJob`. A cutting lease on an approved collection can therefore be kept, fetch its scans, be sent and expire normally, and the sweep does not end it as `project_paused`.
- A **named** ask (`{"project": "<id>"}`) for an `approved` collection proceeds for a project agent and gets `project_paused` for anyone else, as today. `choice_closed` in `currentJob` follows the same rule. For a project agent only the cutting choice can match an approved collection, because every other choice still requires `open`; with no uncut file the reply is `no_work`.
- An **unnamed** ask from a project agent takes the oldest uncut file across open and approved collections (`files.opened_at`, then id), as today across open ones.
- Pause stops cutting as it stops reading. A collection is never `approved` again after it opens (the validator allows only forward moves), so a recut after opening happens while it is open, under row 08's rules.

Rejected: a separate "preparing" state (a validator change in two repositories and a migration for what `approved` already means); offering approved collections to every agent (volunteers would cut and could read before Fred opens).

### D-2. Totals count open and paused collections

`publishTotals` reads `FROM units WHERE text_use <> 'held' AND collection NOT IN (SELECT id FROM projects WHERE state IN ('draft', 'approved'))`.

- The subquery is uncorrelated and runs once per minute job over at most a few dozen project rows.
- The negative form keeps units without a `projects` row counted, so the fixtures of rows 03 and 07, which insert units directly, keep their totals.
- The other totals need no predicate: lines, English rounds, flags and finished documents exist only for pages that were read, and a page is read only while its collection is open. A collection never returns to `approved` once open.
- Paused collections stay in: their pages, reads and history remain real work.
- Row 16's per-collection progress and row 27's withdrawals are not on `main`. When they land they extend this producer and inherit the predicate; this change does not wait for them.

`test/registry-pages.test.ts`: the held-page test moves its PURSUE project to `open` (three commits), and a new case shows a draft and an approved project adding nothing.

### D-3. One statement per page list in the mirror

`applyCommit` writes all units of an accepted page list with one statement: `INSERT INTO units (…) SELECT … FROM json_each(?) WHERE <cursor guard> ON CONFLICT(id) DO UPDATE SET … WHERE <a permission, fingerprint or link changed>`, binding one JSON array of `{page, sha256, scan, text, url}`. Ids, documents, the update rule and the cursor guard are unchanged; `printf('%03d', page)` gives the same zero-padded id as today's `padStart(3, "0")`.

Why now: today a list of N pages costs N statements in its commit's batch. A Blue Book case file runs up to 487 pages [measured: Blue Book fact sheet, largest record], a PURSUE PDF averages about 39 [estimated: 13,248 pages ÷ 338 PDFs], and row 05 D-5's "under 200 lists a pull request" counted reads per list but not these per-page writes. Against D1's 1,000 queries per invocation [measured: `docs/d1-size-and-cost.md`] a 200-list pull request of 40-page lists is about 8,000 statements [estimated], if D1 counts each statement of a batch as a query [estimated: not measured; task 7.2 measures it on staging]. With one statement per list the 200-list rule holds whatever the page counts. The JSON for a 2,000-page list is about 300 KB [estimated: about 150 bytes a page], under D1's 2 MB limit for a bound value [estimated: Cloudflare D1 limits as recalled; task 7.2 confirms with a 2,000-page invented list].

Rejected: lowering the pull-request cap to fit pages (a 1,000-page file could never be merged); measuring first and fixing later (the arithmetic already fails for ordinary batches, and the change is one statement).

### D-4. The loader

One script, `scripts/load-scans.ts`, run as `npm run load-scans -- …`:

```
# one file (today's flags, plus --apply to write)
npm run load-scans -- --env staging --project br-an --file ARX.0.0.197 --url <holder address> --index <checkout> [--source <local copy>] [--apply]
# a batch of up to 200 files
npm run load-scans -- --env <staging|production> --project <id> --inventory <file.csv> --index <checkout> [--scan shown|holder_link|none] [--text publish|held] [--apply]
# the opening check (D-5)
npm run load-scans -- --ready --env <staging|production> --project <id> --index <checkout> [--inventory <file.csv>]
```

**Dry run by default.** Without `--apply` the script reads no credential, sends nothing to the bucket, Cloudflare's API or GitHub, and writes nothing. It still downloads a holder file when no `--source` is given, as today. It prints, per run: lists new, changed and unchanged; pages by effective `scan` and `text`; shown pages to check; the most bytes it could upload; the HEAD and PUT requests `--apply` would send (at most one HEAD and one PUT per shown page); and any two pages in the run with the same image fingerprint. Prices are not in the script; the runbook turns these counts into money with the rates in Open Question 1.

**Apply.** `--apply` repeats every dry-run check, then for each file in input order: reads the credential (only if the file has a shown page), HEADs each shown page's object, PUTs a missing one with `If-None-Match: *`, and on `412` HEADs again and compares, then writes that file's page list. A stored object with another fingerprint stops the run: "The saved scan differs. Nothing was replaced." A list whose `file_sha256` differs from the source stops it: "The holder file changed. Check the new copy before loading it." A stopped run leaves earlier files' objects and lists in place; the same command repeated skips every stored page.

**Inputs.**
- `--inventory`: a CSV with the header `file,url,source,pages,held`, at most 200 rows (row 05 D-5). `file` is the list name; `url` the holder's address for the file (`holder_url`); `source` a local copy (optional for shown pages, where the script then downloads `url`; ignored for link-only lists); `pages` the page count (required for a link-only list, checked against the source otherwise); `held` page ranges such as `1-10;25`, each given `scan: none` and `text: held` on every run.
- **Sources.** A PDF, as today (pdfimages rules unchanged), or one `.jpg`/`.jpeg`/`.png` file, which becomes a one-page file stored byte for byte. Anything else stops the run with its file and type named.
- **Link-only lists.** With an effective file `scan` of `holder_link` or `none`, the script writes `page_count` from `pages`, `file_sha256: null` and no page fingerprints, and downloads nothing.
- **Holder links.** A list with any `holder_link` page must have an `https://` `holder_url` without user name or password, the rule publication applies. Shown-only lists keep today's `http(s)` rule (the staging dossier's address is `http://`).
- **Names.** A list name must match `^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$` and must not equal another list of the project except for case. A source or list path that is a symbolic link stops the run.
- **Existing lists.** The defaults `scan` and `text`, every exception and every comment are kept: the script edits the parsed YAML document instead of re-serialising a plain object. `--scan` and `--text` set the defaults of new lists only.

**Checkout.** `--index` must be the root of a checkout of the environment's index repository (D-6) whose `HEAD` equals its freshly fetched `origin/main`. Uncommitted changes are allowed only under `projects/<project>/`, so a stopped batch can be repeated before it is committed.

**Unchanged:** lossless extraction, the fingerprint in the object's metadata, the object key `scans/<project>/<file>/pNNN`, the loopback-only endpoint overrides for tests, and the rule that the operator renders a few pages with `pdftoppm` and compares them with the extracted images before the pull request (row 05 D-7).

Rejected: a separate live preview that HEADs every object without writing (apply already checks each object before writing and stops at the first mismatch; the dry run gives the size); prices kept in the script (they change and are Fred's decision, not the tool's); a delete command for unreferenced objects (an orphan costs storage only, about $0.015 per GB a month beyond the free allowance [estimated: R2 Standard rate, Open Question 1], and deleting the wrong key loses a fingerprinted original).

### D-5. The opening check (`--ready`)

`--ready` reads the index checkout (fetched as in D-4) and the environment's database through `wrangler d1 execute --remote --json`, as `scripts/pool.ts` does, and writes nothing. It passes, exit 0, only when all hold:

1. The project's mirrored state is `approved`.
2. `registry_cursor` equals the fetched `origin/main` of the index.
3. Every `projects/<id>/*.yaml` blob at that head equals its `registry_files` blob (every list merged and accepted). A refused list shows here; the batch's E11 refusals are printed with their reasons.
4. With `--inventory`, every row has an accepted list (the whole inventory is reconciled; for Blue Book, every roll's case files, D94).
5. Every file with at least one readable page has `cut_at` set and no page left in `<file>/d000` (no pending cut or recut).
6. The collection has at least one readable page.

It also prints, without failing: physical pages, held pages, readable pages and documents; each file with no readable page (never cut, no jobs, no counts); and each document that holds both a held and a readable page (it can be read but will never be published, because publication requires every page of a document to be `publish`).

Resuming a paused collection needs no check (D-8): the reading gates are per file and stay in force, a pending recut is offered again once the collection is open, and a collection with nothing left to read resumes with no work.

Rejected: blocking on mixed documents (a held page inside a cut document is Fred's rights decision, and the cleared pages can still be read; the cutter can split them only if the content allows, P66 "115a"); checking resume in code (it would add a rule for a state the desk already handles).

### D-6. Targets and credentials

| `--env` | Index repository | Bucket | Database | R2 credential (`cred` name) |
| --- | --- | --- | --- | --- |
| `staging` | `stillaloneorg/index-staging` | `stillalone-scans-staging` | `stillalone-staging` | `stillalone/cloudflare-r2/staging/site` |
| `production` | `stillaloneorg/index` | `stillalone-scans-production` | `stillalone-production` | `stillalone/cloudflare-r2/production/site` |

- Before any credential or request the script checks: `--env` is one of the two; the checkout's `origin` (fetch and push URLs) names the environment's repository; the endpoint overrides are loopback-only. A wrong target stops the run first.
- The credential is read in-process with `cred get`, held in memory, verified as today and never printed (invariants 6 and 7). It is read only by `--apply` on a file with a shown page.
- **Production shown pages** need the production credential, which does not exist before the launch rehearsal (row 05 D-7; row 34). Until Fred creates it under Open Question 1 (a), `--apply` on a production file with a shown page stops with "No production scan credential exists before the launch rehearsal." before any request. Production link-only lists need no credential.
- The GitHub App, the registry token (read-only, one index) and the publisher's archive access are untouched. Fred opens index pull requests with his own Git. Whether his agents keep write access to `index` stays row 34's decision (P36 "54c").

### D-7. Repeated ids, repeated pages and held material

- **PURSUE.** The holder reuses an id across releases (`FBI-UAP-D014` is an image in release 3 and a PDF in release 4 [measured: PURSUE fact sheet]). Every PURSUE list is named `r<NN>-<holder id>` (`r03-FBI-UAP-D014`, `r04-FBI-UAP-D014`), so each release keeps its own permanent ids. The per-file holder copy is the source and its hash is `file_sha256`; a differing bundle copy stays in Fred's private inventory with both hashes. The privately authored report identified in D140 is listed `text: held`, `scan: none`; the privately filmed video gets no list (no video pages).
- **Denmark.** Part 4 pages 1–10 repeat part 3 pages 81–90 (339 physical frames, 329 unique [measured: Nordic fact sheet]). Every physical page keeps its list position, so `holder_page` stays the holder's page. In the later part's list the repeated pages are `held` (through the inventory's `held` column) with a comment naming the pages they repeat. They make no unit job, count or document; removing the hold reverses it. The dry run prints the pairs whose image fingerprints are identical, so byte-identical repeats show without a census; differently encoded repeats are found by eye during the rights check.
- **Held material** (R073): a held page keeps its position and row but stays out of jobs, totals, search and publication, as the code already does.
- Before Fred merges permanent ids he reads the dry run of each such batch: names, holds, physical, held and readable counts.

Rejected: an alias field in the page list (a change to both validators, the mirror and row 16 for ten pages); dropping repeated pages from the list (page numbers would no longer be the holder's).

### D-8. The runbook (`docs/collection-opening.md`)

One page for Fred, each step with its command, its expected result and its undo. In order:

1. **Rights record.** Per collection, privately: file or range, dated source, terms, permitted route, credit, redactions, reviewer and separate verdicts for scans, original text and English. Public-safe findings go into `projects/<id>.yaml` comments and `gate.criteria` (row 05 D-8); correspondence stays private.
2. **Draft.** A pull request adding `projects/<id>.yaml` in state `draft`; Fred merges; `--ready` prints the mirrored state.
3. **Price.** The dry run of each batch; Fred approves its requests and bytes under Open Question 1 before the first `--apply` that sends anything.
4. **Apply and lists.** `--apply`; render-check a few pages; commit signed off; a pull request of at most 200 lists; the index check passes; Fred merges; `--ready` shows every list accepted. A `base_changed` refusal: restore the last accepted blob and open a fresh pull request (index README). A failed sync retries from the committed cursor by itself.
5. **Approve.** A pull request changing only the state to `approved`; Fred merges. Project agents start cutting by themselves.
6. **Holder check** (collections with `holder_link` pages). In a private browser window with no Still Alone or holder sign-in, Fred opens the holder address a desk job would give for a sampled non-first page of each viewer pattern and compares it with the expected page. A failure keeps the collection closed (Open Question 2, default (a)).
7. **Brazil only** (`br-an`). Dated evidence that row 27's removal route and withdrawal work in production, and that Fred enabled production `send_email` named `EMAIL`, deployed by hand and received the deletion mail and completed the final confirmation on a controlled production account. No address or link is recorded. Missing proof keeps Brazil closed.
8. **Open.** `--ready` passes; a pull request changing only the state to `open`; Fred merges one opening at a time; `--ready`'s state line and Analytics show "Open". If the collection has a Roadmap entry, a small site pull request binds its project id (as `br-an` is bound today).
9. **Pause and resume.** `open` → `paused` and back, each a state-only pull request Fred merges; new jobs stop or restart, published text stays.
10. **Undo.** Before a merge: close the pull request or `git checkout -- projects/<id>` in the checkout; uploaded objects stay private. After opening: pause. Lists are corrected only by a forward pull request; ids, receipts, events and Git history stay.

The runbook also holds the measured costs of the staging run (D-12) and the per-collection evidence table of the change prompt (Blue Book GO with every roll reconciled; PURSUE GO with the D140 holds; Denmark GO for Forsvaret; Spain, UK and Brazil FIX), without private paths.

### D-9. Agent instructions

`src/agents/agents.txt`: section 3 ("ask") says that `{}` asks across open collections and, for a project account's agents, collections being prepared for cutting; section 11 ("Cutting a file") says a cutting job may come from a collection that is not open yet and is worked the same way. No reply, field or status changes. `Version:` is raised once, to the next free number at build time (9 on today's `main`; rows 14 and 23 may raise it first), with the pairing check, every example and the pinned tests (`test/job-desk.test.ts`, `test/agent-instructions.test.ts`, `test/translation-pipeline.test.ts`).

### D-10. Existing pages

Row 29 adds no page and no visible element. Every page that shows collections already reads `projects` and the minute totals; opening, pausing and resuming change them through those sources. `orch-prompts-a.pages-29.md` (private planning file) lists each place, its states and its words; they follow the owning page's approved drawing exactly:

| Page | On `main`? | What opening changes | Owner |
| --- | --- | --- | --- |
| Home `/`, Work `/work` | No (Home is a placeholder) | open shelf card, open counts, Join, family chips and mini tickets | row 23, approved round-3 drawings and Home fold A (P162, P163, P168, P175) |
| Archive `/archive` and below | No | open/paused listing, collection progress, File and Document states | row 16 |
| Review `/review` | Partly (signed-in picker) | the collection appears in "Take lines from" with its waiting count | `match-review-mockup` (P159, P169) |
| Translation flags `/review/flags` | Yes | the language appears when its first qualifying collection opens | built |
| Rankings `/rankings` | Yes | the collection joins the selector; pausing keeps it | built |
| Analytics `/analytics` | Yes | "Open" or "Paused" in What exists; totals count it | built |
| Roadmap `/roadmap` | Yes | a bound entry shows "Open" or "Paused" | built; binding per opening (D-8) |
| Dashboard `/dashboard` | Yes | a project agent's cutting lease on an approved collection shows as today's "cutting · {project} · File {file} · …" (owner only) | built |

D-2 makes the built pages match the drawn launch state: every counter at zero while collections are only draft or approved.

#### Looks pending the owner

Two states this change makes possible have no approved drawing. Neither is shown by any page on `main`; each blocks only that state's build in its owning row:

1. **A page held because it repeats another page** (D-7, Denmark). Row 16's drawings label held pages "Held back: rights not cleared", which would be wrong for a repeat. Row 16 draws it or the owner accepts that label.
2. **A document that can be read but will never be published** (a cut document holding a held page, D-5). Row 16's Document drawing shows reading states and "finished" only. Row 16 draws it or the owner accepts that such a document shows its reading state and never "finished".

### D-11. Performance (P21)

No page, route, style, script, font or image changes: 0 bytes of page JavaScript and CSS [measured: no asset in the change]. The totals subquery runs once a minute off the request path. The mirror's one-statement write lowers the minute job's work. The desk predicates add one comparison to rows already read. Scans keep their fingerprinted originals for the desk and the archive verifier; any visitor view serves them at display size, which is rows 16's and 23's job.

### D-12. Staging run and measurement

On Access-protected staging with the invented or authorised inputs only: one PURSUE-shaped and one Denmark-shaped invented batch through dry run, apply, pull request and merge; an interrupted apply repeated; a 2,000-page invented list through the mirror (D-3); a project agent and an ordinary agent asking while the collection is approved; open; pause with a pending recut and resume; pause after all reading and resume. Record per phase: requests by type, bytes, D1 statements and rows, GitHub calls, the mirror delay, operator minutes and agent minutes, into `docs/collection-opening.md`, without personal data. Production steps and real openings stay owed.

## Departures from the change prompt

The code on `main` and the simplicity rule win where they differ from `12-plan/29-prompt-add-collection-onboarding.md`:

1. **No separate live preview.** The prompt asks for an offline estimate, a live preview and apply. The dry run gives the size without any request to our services, and apply checks every object before it writes (D-4).
2. **No folders of page images and no JPEG 2000.** Blue Book's rolls 49–94 are JPEG 2000 [measured: Blue Book fact sheet] and D94 opens Blue Book whole, so Blue Book waits (Open Question 3). PURSUE's 30 standalone images are covered by single-image files.
3. **The staging invocation is kept but no longer writes without `--apply`.** The flags are the same; the default became a dry run so nothing is sent before Fred sees the size.
4. **No delete of orphan objects** (D-4).
5. **Resume has no readiness command** (D-5); the runbook merges and checks the state.
6. **Totals:** `main` has no per-collection breakdown, so the predicate goes into the one producer that exists; rows 16 and 27 inherit it (D-2).
7. **Repeated pages are held, not aliased** (D-7).
8. **The one-statement mirror write is built, not left to a measurement** (D-3).
9. **Holder links must be credential-free HTTPS at load time**, because publication refuses anything else (D-4); the prompt's "credential-free HTTPS" applied to publication only.
10. **Mixed documents are reported, not blocking** (D-5).
11. **Files with no readable page are excluded from cutting** in the desk itself, for open collections too (D-1).

## Risks / Trade-offs

- **D1's batch counting is not measured.** If D1 counts a batch as one query, D-3 still saves round trips; if it counts statements, D-3 is what lets a real batch merge. Task 7.2 measures it.
- **A large list's JSON** could meet a D1 value limit not checked here; task 7.2 runs a 2,000-page list. The largest known file is 755 pages [measured: Blue Book fact sheet].
- **Cutting capacity.** Few project agents cut a whole collection. A file one project agent returned `unreadable` or `out_of_time` is not offered to it again (row 08 D-2); with one agent it stays uncut and `--ready` names it. Accepted: Fred pairs another project agent.
- **Holder changes after loading.** The tool refuses a changed holder file only when it runs again. A holder that changes a file after opening is met by readers' returns; the rights record dates each source.
- **Full-size minute totals.** At 200,000 pages the totals job reads about 11.9 billion rows a month, inside the 25 billion included [estimated: `docs/d1-size-and-cost.md`]. The rehearsal measures it.
- **Orphan objects** from a run that is never merged stay private and cost storage only.
- **Brazil's holder address** is plain HTTP in the staging list. If the HTTPS form fails, Brazil cannot publish and stays closed (Open Question 2's default).

## Migration Plan

No migration. Deploy is the ordinary staging deploy on merge; production by hand. Rollback: revert the code; a collection already approved simply stops being cut until it opens.

## Open Questions

Each costs money or time or changes what a visitor sees. Default (a) each; nothing beyond the defaults is built. Numbers keep the change prompt's order.

**1. Which cleared scans should we store?** Size of everything shown, before holds [estimated: slice bytes per page and 38.76 s per 20 pages, `docs/scans-and-sync-cost.md`; page counts from the fact sheets]: Blue Book about 128,700 pages, UK 52,000, Spain 1,900–2,000, Brazil 3,300–3,800, PURSUE 13,248 PDF pages plus 30 images, Denmark 329 unique pages; about 39.1–39.2 GB and 107–108 load hours at the slice's rate, about $0.59 a month [estimated: $15 per TB-month]. Blue Book at its native size alone is about 422 GB, $6.33 a month [estimated: Blue Book fact sheet]. UK and Brazil need holder links at launch either way. Planning rates [estimated: to verify on the account at the rehearsal]: R2 Standard 10 GB-month, 1 million Class A and 10 million Class B operations free each month, then $0.015 per GB-month, $4.50 per million A, $0.36 per million B; D1 as in `docs/d1-size-and-cost.md`.
- **(a) Store cleared originals in stages (suggested).** Collections whose rights allow it show scans from our private bucket; volunteers' agents fetch them from the desk. Per 20 new shown pages: up to 20 HEAD and 20 PUT at apply, 20 GET and about 77 D1 calls per cut [estimated: D-4, `docs/document-cutting-cost.md`]. Fred: Git, Node and Poppler, the cleared inputs, and at the rehearsal the production database and a bucket-only key, about 15 minutes, then about 10 minutes a batch plus the rights checks [estimated: assumption until the staging run]. Why first: agents read faster and more reliably from one stable store, and holders' viewers break (UK, P31).
- **(b) Open only collections with usable holder links.** No scan key, no stored scans, $0 added storage; about 17 D1 calls per 20-page cut [estimated: `docs/document-cutting-cost.md`]. Fred: Git, Node, the verified lists, a browser and the rights evidence, about 10 minutes a batch plus the link checks [estimated: assumption]. Collections that need hosting wait.

**2. If a holder fails the signed-out page test, do we wait or add page addresses?** This includes a holder that serves only plain HTTP, which publication refuses.
- **(a) Keep that collection closed (suggested)** until access works. No extra cost; a retest takes about 10 minutes [estimated: assumption]. Why first: no change to either validator, and nothing reaches volunteers that they cannot open.
- **(b) Use verified page addresses for that holder.** A later change adds an optional credential-free HTTPS address per page to both validators and the mirror; Fred reviews both pull requests and samples from the desk. About 120 implementer minutes and 20 of Fred's [estimated: assumption], plus one holder check per affected page.

**3. How are Blue Book's JPEG 2000 rolls read?** Rolls 49–94 are JPEG 2000: about 50,755 case-file pages plus the admin files and rolls 88–94 [measured: Blue Book fact sheet]. The model families agents use do not take JPEG 2000 images [estimated: their published image formats are JPEG, PNG, GIF and WebP], and D94 opens Blue Book whole.
- **(a) Blue Book waits for its own later change (suggested).** This change loads PDFs and single images only. $0 now. Why first: the other five collections need nothing more, and Blue Book's choice of format deserves a sample measurement first.
- **(b) This change also loads folders of page images and converts each JPEG 2000 page to lossless PNG at load.** About one more day of build [estimated]; PNG of these 8-bit greyscale pages is several times the JPEG 2000 size, roughly 0.4–0.6 TB for the JPEG 2000 rolls and $6–9 a month more [estimated: about 15.5 megapixels a page, an assumed PNG ratio of 40–60%; low confidence until measured on a sample].
