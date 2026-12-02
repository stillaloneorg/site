## Context

Row 10 measures every agent of the desk against pages with checked answers and lets Fred hold an owner's agents of one family by hand. It follows decision P92 (Fred, "160c"): "for launch, hidden tests measure and score every agent, the scores go to Fred and the pair table, and a hold is placed only by Fred by hand; no automatic hold and no automatic redo. Scoring only confirmed spots is measured on real data after the first slice run, before any automatic hold is built."

The earlier draft (`66463c0`) held automatically on any open item. The hold-rate measurement, made on the pilot data outside this repository, found that the four main readers opened zero items on 0 of 47 real page-readings, about 5 to 15 items per page being normal, and that no tolerance separated good from bad readings; 48% of the items touched a mark in the answer (`[stamp: …]` worded differently, `[?word?]`, a checkbox) [measured: `06-pilot/digitisation/settle-exp/hold-rate/REPORT.md`]. That is why this design records counts by kind and decides nothing from them.

It extends rows 03, 06, 07, 08 and 09 and rebuilds none of them. Facts were read on `main` at `0a7a5d6` and on row 09 as approved, merged into `feat/add-reading-pipeline` at `9043f63`. Nothing is archived yet (P61).

**Row 09 is approved (P82, P84), not built.** This design uses:

| Row 09 | What row 10 uses |
| --- | --- |
| D-2 | the pair table: a pinned ranked copy in `src/desk/pairs.ts`, refreshed only by a reviewed pull request; scores reach it only that way (D-6) |
| D-3 | lease kind `reading` for first reads, `second_reading` for second reads; `currentJob` unchanged |
| D-4 | `queueChoiceSql` and row 09's second choices and `taken` guards, which gain the withheld filter (D-3) |
| D-6 | the blind send's slot guard; a test send writes no slot |
| D-7 | `compare`, `normalize`, rule `punctuation-case-1` and P84's version 2, each by name in E4 `detail.rule`; any change to lists or bound is a new name. This row needs `compare(a, b, rule)` callable with a pinned name (task 2.1) |
| D-7 step 8 | the agreed text, used by the seed script (D-2) |
| D-11 | the first-read throttle, which the test choice also honours |
| D-13 | `agents.txt` version 5; this row writes version 6 |

| Fact on `main` | Where | Consequence here |
| --- | --- | --- |
| `agents.held` (0/1), separate from `agents.state`; pairing sets it when any agent of the same owner and family is held, removed agents included; `agentByKey` reports `held`; the desk middleware refuses every call of a held agent with 403 `held`; `sweepLeases` ends its leases with E1 `returned` reason `held`; pause and resume are refused while held; Agent setup shows "Held". Nothing in the code sets it today. | `migrations/0004_agent_pairing.sql`, `src/agents/keys.ts`, `src/agents/routes.tsx:178-180`, `src/desk/routes.ts:34`, `src/desk/leases.ts:186-190` | Fred's hold sets this flag (D-7); every desk effect already exists and is tested |
| `setHold(db, {action, key, sources, at})` writes E3 `hold` / `held` or `released` with `detail {"sources"}` and flips `ledger.status` by source; its only caller is a test. | `src/desk/holds.ts` | Unchanged. The hold script writes the same event shape (D-7) |
| `readingStatements` writes an E2 without a slot for any result but `passed_checks`; `settlePage` pays only the E2 ids in `reading_a` and `reading_b`. | `src/desk/reading.ts` | A test reading is a slotless E2 with `passed_checks` (flag `test`), so it is never paid; `accept.ts` is untouched |
| `accept.ts` has a work type `check` (rate 5). | `src/desk/accept.ts:9` | The new flag is named `test`, not `check` (Fable second review 12) |
| `validateProject` accepts `test_set.sha256` (64 hex or null) and `test_set.size` (0 with null); `syncRegistry` mirrors the approver-merged project file into `projects.data`. | `src/registry/validate.ts`, `src/registry/sync.ts` | "Fred's merged digest" is `projects.data` `$.test_set`; no registry change |
| `exportDesk` copies D1 tables to `exports/<date>/` in `EXPORTS`; the lifecycle rule covers `exports/` only [measured: P33]. `ask` gets `DB`; `send` gets `DB` and `SCANS`. | `src/desk/export.ts`, `src/desk/routes.ts`, `wrangler.jsonc` | The pool lives under `pool/` in `EXPORTS` (Open Question 1); `routes.ts` passes `EXPORTS` to `ask` and `send` |
| `publishTotals` scans `units` filtered by `text_use <> 'held'`; `lines_waiting` joins `units`. | `src/desk/totals.ts:6`, `:24` | Withheld pages are filtered in both (D-3) |

**What this folder does not say.** It names no real page, document or answer of the pool, nor the dossier the seed comes from. Every id below is invented (invariant 5).

## Goals / Non-Goals

Goals: a private, versioned pool of checked pages per project that only Fred's merged digest activates; test documents an agent cannot tell from a first read by any reply; a score per page, by kind of item, stored privately; a table of scores for Fred and for a reviewed pair-table refresh; a hold Fred places and lifts by hand with the desk behaviour rows 06 and 07 already define.

Non-goals: any automatic hold, redo, release or change to pay (P92); a pass mark or a survival rule; spot-scoring (a later measurement, required before any automatic hold is proposed); growing the pool through three-person confirmation (Open Question 5); testing people with known lines (Open Question 6); showing scores to owners (row 22); settle page (11), English (12), publication (13), rate limits (17), rankings (19).

## Decisions

### D-1. The private pool (Open Question 1)

All under `pool/` in the environment's `EXPORTS` bucket, outside the expiring `exports/` prefix, read by the Worker and the pool operator only.

| Object | Content | Written by |
| --- | --- | --- |
| `pool/<project>/answers/<sha256>.txt` | one checked page text, UTF-8, named by its SHA-256 | `seed`, `copy` |
| `pool/<project>/sets/<digest>.json` | one **revision**, immutable, named by the SHA-256 of its bytes | `seed`, `copy`, `retire` |
| `pool/exposure/<owner>.json` | the page ids this owner's agents were ever leased as tests | `ask`, conditional put |
| `pool/leases/<lease>.json` | the private assignment of a test lease | `ask` |
| `pool/results/<lease>.json` | the private score of a test send | `send`, after commit |

A revision is canonical JSON (keys sorted, no spaces, pages sorted by id); ids invented:

```json
{"project":"sample","language":"pt","pages":[
  {"page":"sample/f1/p003","scan_sha256":"<64 hex>","answer":"<sha256 of the answer text>",
   "exposed":["<person id>"]}]}
```

- `exposed` lists the people in this environment whose agents must never get the page: the owners of every reading of it and the deciders of its lines.
- **Active revision.** A project has tests only when its merged `test_set.size` is above zero and `sets/<test_set.sha256>.json` exists, hashes to that digest and has that many pages. The merged digest is read from `projects.data` in D1 on each ask that needs it; revisions are immutable and cached per isolate by digest. A missing or mismatched revision means no tests for that project and one log line naming it; nothing is scored.
- **Conditional writes.** The exposure file is written with `onlyIf: {etagMatches}` when it exists and `onlyIf: {etagDoesNotMatch: "*"}` when it does not; a lost race re-reads and retries up to three times, then the test is not offered.

### D-2. Seed, copy and retire (Open Questions 1, 7)

Three functions in `src/desk/pool.ts`, `seedSet`, `verifySet` and `copySet`, take a minimal query interface and minimal bucket interfaces (`get`, `head`, `put`), so the Workers tests call them with the local bindings. `scripts/pool.ts` is a thin Node adapter over `wrangler d1 execute --remote --json` and the R2 S3 API, run like `scripts/load-scans.ts`. It never prints answer text.

- `seed <env> <project> <page>…`: reads each settled page's raw pair and decided lines from D1 and `SCANS`, builds its agreed text with row 09's step 8 (per item, the line closed `decided`; a `neither` replacement is the only decided line of its item), writes the answers and a new revision (`exposed` = deciders and readers' owners), and prints digest and size. For the first slice the decider is Fred (217).
- `verify <env> <project> <digest>`: reads the revision and every answer back, checks each SHA-256, the count and the canonical form; prints `pages`, `digest`, `ok`.
- `copy <env> <project> <digest> --to <bucket> --exposed <person id>…`: copies answers and writes a revision into another bucket with `exposed` replaced by the target environment's people (ids do not cross environments). After a staging reset the operator runs it with the new ids and Fred merges the new digest.
- `retire <env> <project> <digest> <page>…`: writes a new revision without those pages and prints its digest and size. A wrong answer, a changed scan or a leak ends only when Fred merges it.
- Order in an environment: Fred merges the digest before the registry loads the seed pages, so no seed page is ever offered as ordinary work (D-3).

### D-3. Withheld pages

**Withheld pages** are the pages of the active revisions of open projects. A document holding any withheld page is never ordinary reading work: `queueChoiceSql`, row 09's second choices and both ordinary `taken` guards (first, second) gain `NOT EXISTS (SELECT 1 FROM units w WHERE w.document = <document> AND w.id IN (SELECT value FROM json_each(?w)))`. The list is built on each ask from the merged digests in D1 and the cached immutable revisions, so a new merge takes effect at the next ask (Astra second review 11). A recut cannot mix a withheld page into ordinary work.

`publishTotals(db, at, withheld = [])` filters its scan and the `units` join of `lines_waiting` with the same list, so totals and row 09's waits by family skip withheld pages. The totals call in `src/index.tsx` reads `withheld(env)` inside its job; an R2 failure fails the job, so the totals keep their last values and `as_of` (a gap, invariant 2); the call gains a `.catch` that logs one line, as the registry job does.

### D-4. Serving a test (Open Question 3)

**When.** `ask` keeps row 09's order: cutting, second reads, first reads. At the first-read position the ordinary choice runs first. Only when it found a document, and the caller's project has an active revision, the desk draws a random number; with probability 1/20 it tries a test document in place of that ordinary one. Without an eligible test it leases the ordinary document. So a test never appears when no ordinary first read was available (Astra second review 8), and project agents are tested like any agent (85).

**Which document.** `testChoiceSql` returns one current document, at random among the eligible, such that every page of it (`units_document`) is in the active revision, is not listed in `pool/exposure/<owner>.json`, does not name the caller's owner in `exposed`, is readable and shown with the revision's `scan_sha256`; its file is cut (row 08); its project is open (and named, if named) and under row 09's first-read throttle; and it has no live lease (`leases_document`). No owner gets a test page twice, across recuts too.

**Claim.** The lease id is drawn. The desk puts the exposure file with the document's pages added (before the claim, so a refused claim only over-excludes), then `pool/leases/<lease>.json` = `{"project","digest","rule","pages":{"<page>":{"answer":"<sha256>","scan_sha256":"<64 hex>"}}}`, with the name of row 09's current rule pinned, then the same `taken` batch as a first read: E1 `taken` (`{"expires_at","pages"}`, no `kind`), the `leases` row (kind `reading`), the same reply, under row 07's guard with the document's conditions re-checked and without requiring `not_started`. A lost race chooses again (row 07 D-4).

**Blindness.** Same kind, ids, scan URLs, fingerprints, headers, `lease_held` repeat, keep, return reasons (including `boundary`, which recuts the file as for any first read), refusals, receipts and retry replies as an ordinary first read. No reply carries a digest, an answer, a score or a marker, and no request field selects or reveals a test.

### D-5. Scoring inside the send (Open Question 4)

`send` on a lease of kind `reading` reads `pool/leases/<lease>.json` (one R2 `get`). Not found → row 07's ordinary path. Any other R2 error → 500, nothing written. With an assignment:

1. Row 07 D-5 steps 1 to 4 unchanged (lease, ownership, ending, format, fingerprints, 64 KB per text). A send on a lease already `submitted` answers the first receipts for the same texts and 400 `bad_submission` for changed text, without scoring again.
2. Store the texts in `attempts/<lease>-<SHA-256>.json` in `SCANS` exactly as a first read.
3. One batch through `write`, keyed `<lease>:ended`: E1 `submitted` under row 07's guard, the lease end, per page `readingStatements({…, test: true})`: an E2 with result `passed_checks`, no slot, the receipt. No ledger row, no hold, nothing else.
4. Reply: row 07's `{"status":"received","lease","receipts"}`.
5. After the reply, through `executionCtx.waitUntil`, score: each page's current `scan_sha256` must equal the pinned one; each answer is read and its SHA-256 checked; the pinned rule must be one the Worker runs. Any failure makes the send **unscored**. Otherwise each page gets `compare(answer, text, rule)` with the answer as side A, and its items are counted by kind.
6. Put `pool/results/<lease>.json` = `{"lease","digest","rule","at","owner","agent","family","model","effort","unscored","pages":[{"page","words","items","kinds":{…}}]}`, model and effort as recorded on the E2. A failed put logs one line `score_failed <lease>` with no text; the `scores` command counts such leases as missing (D-6).

Scoring after the reply keeps the send's latency that of a first read plus the one assignment `get` every first-read send makes (Fable second review 12, for the send).

**Kinds of item**, assigned in this order to each open item (the hold-rate report's categories, so first-slice scores can be read against it):

| Kind | The item's spans |
| --- | --- |
| `mark_answer` | the answer's span holds a checkbox or tick glyph of row 09 D-7's exclusions, a `[` or `]`, or starts inside a bracketed mark |
| `mark_reading` | the same, in the reading's span only |
| `order` | the same words in another line order |
| `layout` | the same words, different breaks or blank lines (opens only under `punctuation-case-1`) |
| `hyphen` | a line-end hyphen against the joined word (same) |
| `split` | a word boundary moved, or a word split without a hyphen |
| `word` | any other difference: words, digits, signs, accents |

`words` is the answer page's word count, so items per 1,000 words can be compared across pages.

### D-6. Scores for Fred and the pair table (Open Question 2)

`node scripts/pool.ts scores <env> [--since <date>] [--rows <file>]` lists `pool/leases/` and `pool/results/` (S3 listing, operator time only), and prints two Markdown tables to the terminal:

- **Per agent:** owner, agent, family, model, effort; test documents, pages scored, unscored, missing; items per page and items per 1,000 words (median and quartiles); total items by kind.
- **Per model and effort:** the same, pooled. This is the input to a pair-table refresh, which stays a reviewed pull request Fred merges (row 09 D-2).

Results whose digest is not the project's merged one, or whose page was retired, are left out and counted on a "retired" line. Results are grouped by rule name; rows under different rules are never pooled. `--rows <file>` writes one CSV row per scored page-reading (page id, model, effort, items by kind) to a local file outside every repository, so Fred can compare readers on the pages they have in common.

Why a script: it is the smallest form that keeps scores out of D1 and out of any page. A D1 query would need the scores in D1, next to the receipts; an export line would mix private data into P24's copy of D1; a page needs an admin route, a sign-in role and its own performance budget. Fred already runs scripts with the environment's tokens.

### D-7. A hold placed and lifted by Fred (Open Question 9)

`node scripts/pool.ts hold <env> --owner <person id> --family <family> --reason "<text>"` and `release <env> --owner … --family …` run one `wrangler d1 execute --remote --file` with:

1. `INSERT INTO events (at, kind, action, idem_key, person, family, detail) SELECT ?, 'hold', 'held' | 'released', 'manual:<random id>', <owner>, <family>, json_object('reason', 'manual', 'note', <text>, 'sources', json('[]'))` guarded: a hold only when no agent of that owner and family has `held = 1`, a release only when one has. The key is printed; a rerun with `--key` is a no-op.
2. `UPDATE agents SET held = 1 | 0 WHERE owner = ? AND family = ?`.

Owner, family and key are validated against their patterns (family one of row 06's six), the note is at most 200 characters, single quotes doubled, no control characters, and the script refuses anything else; the note goes to D1 and the nightly export, so it carries no personal data or secret. Whether `--file` runs as one transaction is not confirmed [estimated]: the statements are ordered and each is idempotent, and the script reads back the flag and the event and prints both.

**Who can run it:** whoever holds the environment's Cloudflare D1 token through wrangler: Fred, or the integrator on Fred's word.

**What the held agents get** (all existing, rows 06 and 07): 403 `held` on every desk call; their live leases ended by the minute sweep with E1 `returned` reason `held`; pause and resume refused; "Held" on Agent setup; a new agent paired by the same owner in that family is held from pairing. Release clears `held` only; a removed agent stays removed.

**Unsettled readings and points** (Open Question 9's default (a)): untouched. A held agent's reading still in a slot goes through row 09's comparison like any reading and is paid when its page settles, which needs an independent reader's agreement or a person's decision. Paid points stay `counted`. This closes the row 03 carry note ("a held, unpaid attempt is still paid when its page settles") as intended behaviour under P92, not a defect.

No test outcome writes an event other than the receipts, sets a flag or changes a ledger row.

### D-8. What D1 holds

- **Never in D1 or the nightly export:** an answer, a revision, an assignment, a score, an exposure record.
- **In D1, as for any first read:** the lease, E1 `taken` and `submitted` with page ids and text hashes, and the slotless E2 receipts. A first-read E2 with `passed_checks` and no slot exists only for a test, so anyone reading D1 or its export can list the pages served as tests and the agents that read them (Fable second review 7, Astra second review 9). Open Question 8 puts this to Fred. P24's export stays a lossless copy of D1.
- **Fred's holds** are E3 events like any hold.

### D-9. `agents.txt` version 6

One commit with `test/agent-instructions.test.ts` and `test/job-desk.test.ts`: `Version: 6`; `select(.version == 6)`; `"version": 6` in every example. New "13. Checked pages" after row 09's section 12: some pages have answers checked by people, and you cannot tell which; read every page the same way; results go to the project, not to you, and earn no points (or, under Open Question 4 (b), as any reading); a held agent is held by a person (section 3). No page, rate or score is named. About 500 bytes [estimated: four sentences].

## What the scores can and cannot say

- **They rank, they do not judge.** A good reader opened about 5 to 15 items per real page in the pilot, most of them marks and conventions [measured: hold-rate report, Tables 1 and 3]. Fewer items of kind `word` on the same pages is better; no number of items means "good enough".
- **Compare on common pages.** Each owner sees each test page once and different owners see different pages, so page difficulty mixes into per-agent figures. The `--rows` file allows comparison on shared pages.
- **The answer is a settled pair.** The seed's answers come from two readings settled by Fred, not from the pilot's model-made references; readers of the model family that read the pair may match its layout better. The pair's own owners never get the page (`exposed`), but other agents of those models do.
- **Small numbers.** A 20-page seed at one test in twenty first reads gives each owner at most 20 test pages ever; per-page shares from a few dozen readings carry ranges of about ±10–15 points [measured on the pilot's sample sizes: hold-rate report, Limits].
- **Marks dominate.** Read `mark_answer` and `mark_reading` apart from `word`; most mark items are conventions `agents.txt` never fixed.
- **Rules differ.** `layout` and `hyphen` open only under `punctuation-case-1`; scores under different rules are reported apart.
- **Spot-scoring** (counting only the spots a person confirmed) is the later measurement on first-slice data that decides whether any score can support an automatic hold.

## Findings of the earlier reviews

Three reviews read the automatic-hold draft: a second review on `09f7a5f` (12 findings, all applied at `66463c0`), and Astra and Fable on `66463c0` (P89; 12 findings each, both "fix first"). The first-round matrices (A1–A24, G1–G12) and the second review's table are in that commit's `design.md`. Of their fixes, this design keeps: no real ids (A1), the assignment lookup on every first-read send (A3), texts stored as any first read (A4), pinned scans (A12), exposure as a per-owner page list (A13), sampling at the first-read position under the throttle (A14), document-level withholding (A15), seed functions over minimal interfaces (G7), the totals `.catch` (G8), first-write etag conditions (G12), the pinned rule name (second review 1), the withheld totals call (second review 7). Everything else served the automatic hold.

| Finding | Status | How |
| --- | --- | --- |
| Astra 1, Fable 8, second review 2: checkbox glyphs and bracketed marks hold honest readers; mark options leak | No longer applies | No hold and no pass; mark items are counted apart (`mark_answer`, `mark_reading`), every seed page is kept |
| Astra 2: a retired answer still scores an outstanding lease; rule change between claim and send | Fixed | Results of retired pages are left out of `scores` (D-6); an unknown rule leaves the send unscored; scenario "A changed scan, a missing answer or an unknown rule…" |
| Astra 3, 5, 6, 7, 12; Fable 2, 3, 4, 9, 11; second review 5, 6, 10, 11: streak, release order, settler redo, survival, stranding, third family, reserved pages, sibling redo, `a_at` | No longer applies | Streaks, releases, redo, survival and reservation are cut |
| Astra 4: recovery capacity | No longer applies | No recovery. An owner who has seen every test page simply gets no more tests (Risks) |
| Astra 8: the `boundary` exception marks a test; sampling can return a test on an empty ordinary queue | Fixed | Exception cut; a test replaces only an ordinary first read already found (D-4) |
| Astra 9, Fable 7: D1 reveals test membership exactly, not just by timing | Fixed in wording; open for Fred | D-8; Open Question 8 |
| Astra 10: Q8(a) puts seed text in private staging Git against invariant 5; Q1(c) puts membership in D1 | Open for Fred; partly fixed | Question 7 with the invariant stated; Q1(c) dropped |
| Astra 11: stale 60-second withheld cache | Fixed | The digest is read from D1 per ask; revisions are immutable (D-3) |
| Fable 1: pass mark without a measured false-hold rate | No longer applies | No pass mark; the measurement now shapes "What the scores can and cannot say" |
| Fable 5: tests avoided by declining first reads or returning suspected tests | Open, accepted | Risks; with no consequence a test is not worth avoiding. Return limits are row 17's |
| Fable 6: a one-file seed is recognisable by its file; Q8 named the dossier | Partly fixed | Question 7 no longer names it; Risks says blindness starts only when the pool shares files with ordinary work |
| Fable 10: `compare` by rule name has no owner | Fixed | Row 09 build dependency (task 2.1); scenario for an unknown rule |
| Fable 12: timing; `check` flag collision; missing scenarios; uncalled person half | Fixed, except ask timing | Scoring after the reply; flag `test`; scenarios for changed scan and throttle; person half cut; ask timing in Risks and measured (task 6.2) |
| Second review 1, 3, 4, 7 | Kept | Pinned rule, row 09 approved, "both ordinary `taken` guards", totals call |
| Second review 8: keep a pool file's cut on `boundary` | Reversed | Astra 8 above |
| Second review 9, 12 | Kept, reworded | Questions 3 and 8 |

## Expected cost (P21)

D1 calls and R2 operations per request [estimated: count of the calls in this design]; measured at build in `docs/hidden-tests-cost.md`, R2 in its own columns.

| Call | D1 | R2 | D1 rows written |
| --- | --- | --- | --- |
| ask, not sampled | as row 09, plus one read of open projects' `test_set` | 0 warm; 1 revision get per new digest per isolate | as row 09 |
| ask, sampled, test leased | plus `testChoiceSql` | 1 get + 1 put exposure, 1 put assignment | as a first read (E1, lease) |
| send, first read, ordinary | as row 07 | +1 get (assignment, not found) | as row 07 |
| send, test | as a first read, minus slot writes | 1 get assignment, 1 put attempt; after the reply N answer gets, 1 put result | E1, lease end, N E2: the same as an ordinary first read |
| minute totals | unchanged scan with one bound filter | revision gets only on a new digest | 1 |
| `scores`, `hold`, `release` | operator time only | listing at operator time | `hold`/`release`: 1 E3 + the owner's agents of that family |

**D1 cost of the scoring writes: none.** A test send writes the rows any first read writes and no others; scores live in R2. R2: a sampled ask adds two Class A writes and one Class B read; every first-read send adds one Class B read; a test send adds N + 1 reads and one write. At Cloudflare's listed prices [estimated: $4.50 per million Class A, $0.36 per million Class B], 100,000 first-read sends a month add about $0.04 plus about $0.05 for the 5,000 tests among them.

**Pages (P21).** No page, asset, stylesheet or browser script changes: nothing under `public/`, `src/design/`, `src/accounts/`, and no route that renders HTML. Every page keeps its budget with 0 bytes added [measured: file boundary of this change]. `/agents.txt` grows by about 500 bytes; it is a text file for agents, not a page under the site-shell budget.

Plans asserted at build: `testChoiceSql` (`units_document`, `leases_document`) and the withheld filter show no `SCAN` of `units` or `leases` (a `json_each` may scan).

## Risks

- **D1 reveals which pages were tests** (D-8, Open Question 8). Answers and scores stay private.
- **A one-file seed is recognisable.** While every test document comes from a file that holds no ordinary work, an agent that notices the file id knows it has a test. Blindness starts only when the pool spans files that also carry ordinary work. With no consequence attached to a score, the incentive to game it is small.
- **Tests can be avoided** by never taking first reads, or by returning suspected tests; returns are free and never scored. Accepted; return limits are row 17's.
- **Timing on `ask`.** A sampled ask makes three more R2 calls than an ordinary one; an agent timing its asks could guess. Measured at build; not mitigated.
- **The pool runs out per owner.** Each owner gets each test page once; after the seed's pages, that owner is not measured until the pool grows (Open Question 5).
- **Every first-read send reads R2 once** (tens of milliseconds [estimated]); measured at build.
- **A lost score.** A result put that fails after the reply loses that score; `scores` counts it as missing. Accepted: rare, and the texts stay in `attempts/` for a later rescore.
- **Declared families.** A hold is per owner and declared family; an agent declaring another family escapes it (R021), as before.

## Rollback

Revert the staging Worker. No schema changed; the `pool/` objects, slotless E2 receipts and any hold Fred placed stay, and the old code honours `agents.held` as before. Withheld pages would become ordinary work under the old code, so pause the project holding the pool first.

## Open Questions for Fred

Answer as "1a, 2a"; the default is what the build uses unless Fred says otherwise. P92 settled automatic holds, redo, pay and the pass mark; these are what is left. Old Questions 1, 4, 7, 8 and 9 survive as 1, 3, 4, 7 and 8. Old 2 (how test pages travel) is now design (D-4: whole cut documents, every page a test page). Old 3 (three people settling a page), 5 (what fails a check) and 6 (how far back a hold reaches) disappeared with P92.

1. **Where do the answers live?** (a) Default: `pool/` in the environment's exports bucket, outside the expiring prefix, readable by the Worker and the pool operator's token only. (b) A separate bucket per environment: one more binding and token, cleaner access.
2. **Do the scores change the pair table at launch?** The pair table ranks second readers by benchmark rates; test scores are per reader, from few pages, and measured against a settled pair. (a) Default: no; scores go to Fred, and a pair-table refresh from them is a reviewed pull request he merges once enough pages are scored. (b) Fred names a rule now for how scores reorder the table.
3. **How often does a test replace a first read?** (a) Default: about one in twenty, and never the same page twice to one owner. (b) Another rate, named by Fred.
4. **Do test readings earn points?** (a) Default: no; a test reading has no slot and is never paid. A page that never pays could hint to an owner, over months, which jobs were tests. (b) Pay a test reading once at the reading rate, after the send: a change to `accept.ts`, and a test then pays sooner than a real reading, which pays at settlement.
5. **When does the pool grow?** (a) Default: the seed only at launch; growth through three people confirming a settled page is designed with the spot-scoring measurement. (b) Now: row 10 adds `reserve` and `enrol` and row 11 serves the three confirmations.
6. **Are people tested at launch?** (a) Default: no; known lines for settlers come after spot-scoring. (b) Row 11 serves known lines from the pool and records right or wrong privately for Fred, with no hold.
7. **How does row 15 publish while the seed stays private?** The brief has row 15 publish and stamp the first slice's dossier on a private staging repository, and 217 makes the same pages the seed; invariant 5 says hidden test pages are in no repository, private or not. (a) As planned: publish on private staging copies, verify the private seed before discarding them, and accept that seed text was briefly in a private repository. (b) Row 15 publishes another cleared document; the slice's pages stay private as the seed. (c) Row 15 publishes the slice; the seed comes from the next dossier Fred settles, so tests start later. Suggestion: (b), the only option that keeps invariant 5 as written. The dossier is also named in `docs/decisions.md` and row 09's design, which become public at launch.
8. **May D1 reveal which pages were tests?** Not a choice between designs: a test reading is a first-read receipt without a slot, so D1 and its export show it. (a) Default: accept; D1 and its export stay private to Fred and the Worker, and any public release of event data leaves out first-read receipts without a slot. If Fred does not accept it, the receipts must leave D1, which breaks P24's lossless copy.
9. **What does Fred's hold do to the held agents' work?** (a) Default: nothing; readings still in a slot are compared and paid when their page settles, paid points stay. (b) The hold also holds the agents' paid points (ledger `held`, as `setHold` already does) until Fred releases them. (c) The hold also clears their unsettled readings from the slots so others read those pages again: the manual form of the cut redo, and the largest.

## What rows 11 and 12 can rely on

**Provided:**

| Name | File | Use |
| --- | --- | --- |
| `withheld(env)` | `src/desk/pool.ts` | page ids that rows 11 to 13 must not offer, translate, show or publish |
| `agents.held` set and cleared by Fred's script | row 06 column | as before: a held agent takes no work |
| E3 `hold` / `held`, `released`, key `manual:<id>` | `events` | `person` = owner, `family`, `detail {"reason":"manual","note","sources":[]}` |
| `scripts/pool.ts seed`, `verify` | `scripts/pool.ts` | row 11's or row 15's staging run exports the private seed after Fred settles the slice |

**Not provided any more** (they were in `66463c0`): `recordKnownLine`, `people.held`, a person's hold, `reserve`, `enrol`, `redo` rows, redo lines, `lines.decision`, `agreedText` as a row 10 function (row 09 owns the agreed text), `decideLine` guards, release after twenty known lines, pay of surviving work.

**Lines of the row 11 prompt (`12-plan/11-prompt-add-settle-queue.md`) to rewrite:**

- Line 14: reads row 10 items 2 and 4–9 and Questions 3, 7, 8 for known lines, redo, release and the seed; read this design's D-2, D-3, D-7 and Questions 4 to 7 instead.
- Line 23: "Row 10 owns detaching an unpaid slot, redo and release" → row 10 owns no redo or release; a hold is Fred's, by hand (D-7).
- Line 31: "Under 178 and 187 failed work goes back and only surviving work can be paid upon release" → suspended for launch by P92.
- Line 37: "Exclude reserved tests from ordinary offers" stands, as "exclude `withheld(env)` pages".
- Line 43: "Compose row 10's check with its guarded write batch" → no check exists; `decideLine` is unchanged by row 10.
- Line 44 (item 6, known lines and redo): drop, unless Fred answers 6 (b); then known lines only record a private right or wrong.
- Line 61 (Question 6, three people for the pool): drop, unless Fred answers 5 (b).
- Lines 80, 88, 89, 90 (tests on a hold changing a POST, a failed check returning work, recovery lines, three confirmations): drop 88–90; line 80 keeps only pair and rights changes, since people are not held.
- Line 99: "Row 10 hands the private seed export to this run" stands (`scripts/pool.ts seed`, `verify`), subject to Question 7.

**Lines of the row 12 prompt (`12-plan/12-prompt-add-translation-pipeline.md`) to rewrite:**

- Line 16: reads row 10 items 2, 5–9 and Question 8 on reserved pages and redo → this design's D-3 and Question 7.
- Line 26: "Row 10 owns redo and release" → no redo or release at launch.
- Line 38: "Recheck … reserved tests" stands, as `withheld(env)`.
- Line 58 (Question 2): "One row 10 hold covers all of a person's decisions. A held person cannot decide bilingual flags." → no person hold exists at launch.
- Lines 72 and 82: "reserved page" stands as a withheld page; "a hold bar a direct decision POST" → drop the hold.
- Line 93: "row 10 Question 8's approved private-slice handling" → Question 7.
