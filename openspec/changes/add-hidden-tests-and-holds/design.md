## Context

Row 10 measures every agent of the desk against pages with checked answers and lets Fred hold an owner's agents of one family by hand. It follows decision P92 (Fred, "160c"): "for launch, hidden tests measure and score every agent, the scores go to Fred and the pair table, and a hold is placed only by Fred by hand; no automatic hold and no automatic redo. Scoring only confirmed spots is measured on real data after the first slice run, before any automatic hold is built."

The earlier draft (`66463c0`) held automatically on any open item. The hold-rate measurement, made on the pilot data outside this repository, found that the four main readers opened zero items on 0 of 47 real page-readings, about 5 to 15 items per page being normal; that no tolerance separated good from bad readings; and that 48% of the items touched a mark in the answer [measured: `06-pilot/digitisation/settle-exp/hold-rate/REPORT.md`]. That is why this design records counts by kind and decides nothing from them, and why nothing in the Worker reads a score.

It extends rows 03, 06, 07, 08 and 09 and rebuilds none of them. Facts were read on `main` at `0a7a5d6` and on row 09 as approved, merged into `feat/add-reading-pipeline` at `9043f63`. Nothing is archived yet (P61).

**Row 09 is approved (P82, P84), not built.** This design uses:

| Row 09 | What row 10 uses |
| --- | --- |
| D-2 | the pair table: rates of two models of different families giving the same wrong word (`both_wrong_same`), pinned in `src/desk/pairs.ts` and refreshed only by a reviewed pull request; per-reader scores cannot replace a row (D-6) |
| D-3 | lease kind `reading` for first reads; `currentJob` unchanged |
| D-4 | `queueChoiceSql`, row 09's second choices and both ordinary `taken` guards, which gain the withheld filter (D-3) |
| D-6 | the slot guard of the send; a test send writes no slot |
| D-7 | `compare` and `normalize` with the rule named in E4 `detail.rule` (`punctuation-case-1`; P84's version under the name row 09 gives it); the script imports them (D-5) |
| D-7 step 8 | the agreed text, used by the seed script (D-2) |
| D-11 | the first-read throttle, which the test choice also honours |
| D-13 | `agents.txt` version 5; this row writes version 6 |

| Fact on `main` | Where | Consequence here |
| --- | --- | --- |
| `agents.held` (0/1), separate from `agents.state`; pairing sets it when any agent of the same owner and family is held, removed agents included; `agentByKey` reports `removed` before `held`; the desk middleware refuses every call of a held agent with 403 `held`; `sweepLeases` ends its live leases with E1 `returned` reason `held` (a lease already past its expiry ends `expired`); pause and resume are refused while held; Agent setup shows "Held". Nothing in the code sets it today. | `migrations/0004_agent_pairing.sql`, `src/agents/keys.ts:12-13`, `src/agents/routes.tsx:178-180`, `src/desk/routes.ts:34`, `src/desk/leases.ts:186-190` | Fred's hold sets this flag (D-7); every desk effect already exists and is tested |
| `setHold` writes E3 and flips `ledger.status` by source; its only caller is a test. | `src/desk/holds.ts` | Not used: Fred's hold changes no ledger row (D-7) |
| `readingStatements` writes an E2 without a slot for any result but `passed_checks`; `settlePage` pays only the E2 ids in `reading_a` and `reading_b`. | `src/desk/reading.ts` | A test reading is a slotless E2 with `passed_checks` (flag `test`), so it is never paid; `accept.ts` is untouched |
| `accept.ts` has a work type `check` (rate 5). | `src/desk/accept.ts:9` | The flag is named `test` |
| `validateProject` accepts `test_set.sha256` and `test_set.size`; `syncRegistry` mirrors the approver-merged project file into `projects.data`. A holder-linked collection requires `holder_link` and forbids a scan fingerprint. | `src/registry/validate.ts:148`, `:168`, `:174`, `src/registry/sync.ts` | "Fred's merged digest" is `projects.data` `$.test_set`; tests run only on shown pages (Open Question 7) |
| The send checks the submitted scan fingerprints against the current ones (`scan_changed`) and answers a retry of a `submitted` lease before any bucket read. | `src/desk/leases.ts:210`, `:237`, `:284` | Unchanged for tests |
| `exportDesk` copies D1 tables to `exports/<date>/` in `EXPORTS`; the lifecycle rule covers `exports/` only [measured: P33]. | `src/desk/export.ts`, `wrangler.jsonc` | The pool lives under `pool/` in `EXPORTS` (Open Question 1) |
| `publishTotals` scans `units` filtered by `text_use <> 'held'`, including `pages_read_once`; `lines_waiting` joins `units`. | `src/desk/totals.ts:4`, `:6`, `:24` | Withheld pages are filtered (D-3); the totals as a test oracle is a Risk |

**What this folder does not say.** It names no real page, document or answer of the pool, nor the dossier the seed comes from. Every id below is invented (invariant 5).

## Goals / Non-Goals

Goals: a private, versioned pool of checked pages per project that only Fred's merged digest activates; test documents an agent cannot tell from a first read by any reply; scores per page by kind of item, computed by an operator script and never stored in D1; a hold Fred places and lifts by hand with the desk behaviour rows 06 and 07 already define.

Non-goals: any automatic hold, redo, release or change to pay (P92); a pass mark or a survival rule; scoring inside the Worker; spot-scoring (a later measurement, required before any automatic hold is proposed); growing the pool through three-person confirmation and testing people with known lines (both later, with spot-scoring); a hold of a person's settling; showing scores to owners (row 22); settle page (11), English (12), publication (13), rate limits (17), rankings (19).

## Decisions

### D-1. The private pool (Open Question 1)

All under `pool/` in the environment's `EXPORTS` bucket, outside the expiring `exports/` prefix. The Worker only reads it.

| Object | Content | Written by |
| --- | --- | --- |
| `pool/<project>/answers/<sha256>.txt` | one checked page text, UTF-8, named by its SHA-256 | `seed`, `copy` |
| `pool/<project>/sets/<digest>.json` | one **revision**, immutable, named by the SHA-256 of its bytes | `seed`, `copy`, `retire` |

A revision is canonical JSON (keys sorted, no spaces, pages sorted by id); ids invented:

```json
{"project":"sample","language":"pt","files":["sample/f1"],"pages":[
  {"page":"sample/f1/p003","scan_sha256":"<64 hex>","answer":"<sha256 of the answer text>",
   "exposed":["<person id>"]}]}
```

- **Whole files.** A revision holds every page of each file it names, so a recut never mixes pool pages with ordinary pages (Astra review S5). `seed` and `retire` act on whole files.
- `exposed` lists the people in this environment whose agents must never get the page: the owners of every reading of it and the deciders of its lines.
- **Active revision.** A project has tests only when its merged `test_set.size` is above zero and `sets/<test_set.sha256>.json` exists, hashes to that digest and has that many pages. The merged digests of open projects are read from `projects.data` in D1 on each ask and send that needs them; revisions are cached per isolate by digest. A merged revision that cannot be read or does not match is **fail-closed**: no test is offered and every reading choice skips that project's documents until it can be read; one log line per isolate and digest names the project (Astra review B4).

### D-2. Seed, copy and retire (Open Questions 1, 5)

Three functions in `src/desk/pool.ts`, `seedSet`, `verifySet` and `copySet`, take a minimal query interface and minimal bucket interfaces (`get`, `head`, `put`), so the Workers tests call them with the local bindings. `scripts/pool.ts` is a thin Node adapter over `wrangler d1 execute --remote --json` and the R2 S3 API, run like `scripts/load-scans.ts`. It never prints answer text.

- `seed <env> <project> <file>…`: reads each settled page's raw pair and decided lines from D1 and `SCANS`, builds its agreed text with row 09's step 8 (per item, the line closed `decided`; a `neither` replacement is the only decided line of its item), writes the answers and a new revision (`exposed` = deciders and readers' owners), and prints digest and size. It refuses a file with a page that is not settled. For the first slice the decider is Fred (217).
- `verify <env> <project> <digest>`: reads the revision and every answer back, checks each SHA-256, the count and the canonical form; prints `pages`, `digest`, `ok`.
- `copy <env> <project> <digest> --to <bucket> --exposed <person id>…`: copies answers and writes a revision into another bucket with `exposed` replaced by the target environment's people (ids do not cross environments). Needed after a staging reset and to take the seed from staging to production.
- `retire <env> <project> <digest> <file>…`: writes a new revision without those files and prints digest and size. A wrong answer, a changed scan or a leak ends when Fred merges it.
- **Order in an environment:** where the seed's pages are not already settled, Fred merges the digest before the registry loads them, so no seed page is ever ordinary work (D-3). In the source environment the pages are settled and offer no reading work.

### D-3. Withheld pages

**Withheld pages** are the pages of the active revisions of open projects. A document holding any withheld page is never ordinary reading work: `queueChoiceSql`, row 09's second choices and both ordinary `taken` guards (first, second) gain `NOT EXISTS (SELECT 1 FROM units w WHERE w.document = <document> AND w.id IN (SELECT value FROM json_each(?w)))`, plus the fail-closed project list of D-1. Each `taken` guard also binds the digests the list was built from and requires `projects.data` `$.test_set.sha256` and `$.test_set.size` to be unchanged for that project, so a merge between choice and claim refuses the claim and the ask chooses again (Astra review B4).

`publishTotals(db, at, withheld = [])` filters its scan and the `units` join of `lines_waiting` with the same list. The totals call in `src/index.tsx` builds the list inside its job; a failure fails the job, so the totals keep their last values and `as_of` (a gap, invariant 2); the call gains a `.catch` that logs one line, as the registry job does.

### D-4. Serving a test (Open Question 3)

**When.** `ask` keeps row 09's order: cutting, second reads, first reads. At the first-read position the ordinary choice runs first. Only when it found a document, and the project of that document's collection has an active revision, the desk draws a random number; with probability 1/20 it tries a test document of that project in place of the ordinary one. Without an eligible test it leases the ordinary document. A test therefore never appears when no ordinary first read was available, and project agents are tested like any agent (85).

**Which document.** `testChoiceSql` returns one current document of that project (under Open Question 7 (a), also of the pool project when the ask named no project or named the pool project), at random among the eligible, such that every page of it (`units_document`) is in the active revision, does not name the caller's owner in `exposed`, and is readable and shown with the revision's `scan_sha256`; its file is cut (row 08); its collection is under row 09's first-read throttle; it has no live lease; and no agent of the caller's owner ever held a lease on that document (`leases_document` joined to `agents.owner`). A recut gives new document ids, so an owner may see a page again after a recut [accepted: recuts of pool files are rare].

**Claim.** The same `taken` batch as a first read: E1 `taken` (`{"expires_at","pages"}`, no `kind`), the `leases` row (kind `reading`), the same reply, under row 07's guard with the document's conditions and the digest re-checked, without requiring `not_started`. Nothing is written to R2. A lost race chooses again (row 07 D-4).

**Blindness.** Same kind, ids, scan URLs, fingerprints, headers, `lease_held` repeat, keep, return reasons (including `boundary`, which recuts the file as for any first read), refusals, receipts and retry replies as an ordinary first read. No reply carries a digest, an answer, a score or a marker, and no request field selects or reveals a test. A sampled ask makes one more D1 query and, warm, no R2 call.

### D-5. The send, and scoring by the operator (Open Question 4)

**Send.** A lease of kind `reading` whose document holds a withheld page (the list of D-3) is a **test send**. It follows row 07 D-5 exactly (lease, ownership, ending, format, fingerprints including `scan_changed`, 64 KB per text, retries answered before any bucket read), stores the texts in `attempts/<lease>-<SHA-256>.json` in `SCANS`, and writes one batch: E1 `submitted`, the lease end, per page `readingStatements({…, test: true})`: an E2 with result `passed_checks`, no slot, the receipt. No ledger row, no hold, nothing in R2's `pool/`. The reply is row 07's. A page retired while its lease was live is no longer withheld at send, so it is sent as an ordinary first read; a retired page is ordinary work from then on.

**Scoring** happens only in `node scripts/pool.ts scores <env> [--rule <name>] [--rows <file>]`, at operator time:

1. Read the merged revision and answers of each open project.
2. From D1, list the test receipts of the revision's pages: first-read E2s (E1 `taken` without `kind`) that are neither the page's `reading_a` nor its `reading_b`, so the ordinary readings that settled a seed page in its source environment are left out; with their E1 `submitted` object names, agent, owner, family, model and effort.
3. Read each object from `SCANS` and check its SHA-256 against E1; check that the page's current `scan_sha256` in D1 equals the revision's (the send already refused a fingerprint other than the current one, and the claim required the revision's, so a scan change since the claim shows here and makes every reading of the page unscored). A mismatch or a missing object makes that page-reading **unscored**.
4. Compare the answer (side A) with the text (side B) under the rule named by `--rule` (default: row 09's current rule), importing `src/desk/compare.ts`, and count the open items by kind (below).

A score is keyed by page and answer hash, so a `retire` or `copy` keeps every score whose page and answer are unchanged. Scores are never written to D1 or to R2; Fred keeps what he prints.

**Kinds of item**, assigned in this order to each open item (the hold-rate report's categories, so first-slice scores can be read against it):

| Kind | The item's spans |
| --- | --- |
| `mark_answer` | the answer's span holds a checkbox or tick glyph of row 09 D-7's exclusions, a `[` or `]`, or starts inside a bracketed mark |
| `mark_reading` | the same, in the reading's span only |
| `order` | the same words in another line order |
| `layout` | the same words, different breaks or blank lines (opens only under `punctuation-case-1`) |
| `hyphen` | a line-end hyphen against the joined word (same) |
| `split` | a word boundary moved, or a word split without a hyphen |
| `word` | any other difference: words, digits, separators, signs, accents, table pipes |

The classifier is a pure function in `src/desk/pool.ts`, tested in the Workers pool and imported by the script.

### D-6. What Fred gets (Open Question 2)

`scores` prints to the terminal two Markdown tables, one per rule:

- **Per agent:** owner, agent, family, model, effort; test documents sent, pages scored, unscored; median items per page and per 1,000 answer words; total items by kind. Active agents with no test page are listed with zeros, so an owner whose agents have seen the whole pool shows as unmeasured (Astra review S3).
- **Per model and effort:** the same, pooled.

`--rows <file>` writes one CSV row per scored page-reading (page id, model, effort, items by kind) to a local file outside every repository, to compare readers on pages they have in common.

**The pair table.** Row 09's table ranks a pair by how often both models give the same wrong word; per-reader item counts cannot produce that joint rate, and row 09's tests pin the table to its source file. So scores inform Fred; the table keeps its rates until a reviewed refresh. A later refresh could estimate joint rates from test pages two families both read, once enough exist (Open Question 2).

**Why a script:** it is the smallest form that keeps scores out of D1 and out of any page, and it removes all scoring work from the Worker. A D1 query would need scores in D1; an export line would mix private data into P24's copy of D1; a page needs an admin route, a sign-in role and its own budget. Fred already runs scripts with the environment's tokens.

### D-7. A hold placed and lifted by Fred

`node scripts/pool.ts hold <env> --owner <person id> --family <family> --note "<text>"` and `release <env> --owner … --family …` are run by **Fred** with his Cloudflare token for that environment (P92: "only by Fred by hand"). Each sends one `wrangler d1 execute --remote --file` with two statements, both idempotent and order-safe, keyed on the subject's latest manual hold event:

1. `INSERT INTO events (at, kind, action, idem_key, person, family, detail) SELECT ?, 'hold', <'held' | 'released'>, 'manual:<command id>', <owner>, <family>, json_object('reason','manual','note',<text>,'sources',json('[]'))` only when no event has that key, and an agent row of that owner and family exists (removed included) and the subject's latest E3 with `detail.reason = 'manual'` is not already that action (for a release: is `held`).
2. `UPDATE agents SET held = (<latest manual E3 of the subject>.action = 'held') WHERE owner = ? AND family = ?`.

The script draws a command id, prints it before running, and a retry after a lost response passes it back with `--retry <id>`; because no event is written twice under one key and the flag is set from the latest event, a retry or a partial run repairs the flag without a second event, and an old command replayed after a release changes nothing (Astra reviews B5 and rev10d). A hold of a subject with no agent row is refused (pairing inherits only from an existing agent, `src/agents/routes.tsx:180`). Owner and family are validated against their patterns (family one of row 06's six); the note is at most 200 characters, single quotes doubled, no control characters; it goes to D1 and the nightly export, so it carries no personal data or secret. The script reads back the flag and the event and prints both.

**What the held agents get** (all existing, rows 06 and 07): 403 `held` on every desk call (a removed agent still gets `removed`); their live leases ended by the minute sweep with E1 `returned` reason `held`, or `expired` if already past expiry; pause and resume refused; "Held" on Agent setup; a new agent paired by the same owner in that family is held from pairing. Release clears `held` only; a removed agent stays removed.

**Readings and points:** untouched (P92: no change to pay). A held agent's reading still in a slot goes through row 09's comparison and is paid when its page settles, which needs an independent reader's agreement or a person's decision; paid points stay `counted`. This supersedes row 09's hand-off sentence that row 10 detaches a held unpaid reading, and closes the row 03 carry note as intended behaviour. No test outcome writes an event other than the receipts, sets a flag or changes a ledger row.

### D-8. What D1 holds

- **Never in D1 or the nightly export:** an answer, a revision or a score.
- **In D1, as for any first read:** the lease, E1 `taken` and `submitted` with page ids and text hashes, and the slotless E2 receipts. A first-read E2 with `passed_checks` and no slot exists only for a test, so anyone reading D1 or its export can list the pages served as tests and the agents that read them. Open Question 6 puts this to Fred. P24's export stays a lossless copy of D1.
- **Fred's holds** are E3 events like any hold.

### D-9. `agents.txt` version 6

One commit with `test/agent-instructions.test.ts` and `test/job-desk.test.ts`: `Version: 6`; `select(.version == 6)`; `"version": 6` in every example. New "13. Checked pages" after row 09's section 12: some pages have answers checked by people, and you cannot tell which; read every page the same way; results go to the project, not to you, and earn no points (or, under Open Question 4 (b), as any reading); a held agent is held by a person (section 3). No page, rate or score is named. About 500 bytes [estimated: four sentences].

## What the scores can and cannot say

- **Counts may not rank quality.** A good reader opened about 5 to 15 items per real page in the pilot, most of them marks and conventions; a reading with one injected error (a changed digit, a dropped line) scored like its clean version at every threshold, and no tolerance separated good from bad [measured: hold-rate report, Answer and Tables 1, 3, 5]. A score alone is no ground for a hold.
- **An item is a line decision, not an error.** One misread word and a punctuation difference on the same line make one item.
- **`word` is not only misreadings.** It includes separators beside digits, accents, table pipes and possible errors in the answer itself. A misread word inside a mark's line is filed under `mark_*` by the kind order, so "fewer `word`" alone is not "better".
- **The answer is a settled pair, never measured as a reference.** The seed's answers come from two readings settled by Fred, not from the pilot's model-made references; how well a third reader matches such answers was not measured. The pair's own owners never get the page (`exposed`); other agents of those models may match its layout better.
- **Per-agent figures are anecdotes.** A 20-page seed in about four documents, one test in twenty first reads, and each owner seeing each document once give an owner at most 20 pages, split across its agents; pages are not independent (a reader repeats its conventions). Only the pooled model rows may mean anything, and only on pages read in common (`--rows`).
- **Tests are recognisable at launch.** Every test comes from the seed's file, whose dossier is named in public documents (Question 5), so an agent that cares can spot tests and read them more carefully than real work.
- **Rules differ.** `layout` and `hyphen` open only under `punctuation-case-1`; scores under different rules are printed apart.
- **Spot-scoring** (counting only spots a person confirmed) is the later measurement on first-slice data that decides whether any score can support an automatic hold.

## Findings of the reviews

**Of the automatic-hold draft.** A second review on `09f7a5f` (12 findings, applied at `66463c0`) and Astra and Fable on `66463c0` (P89; 12 findings each, both "fix first"). The first-round matrices (A1–A24, G1–G12) and the second review's table are in that commit's `design.md`. This design keeps: no real ids (A1), texts stored as any first read (A4), exposure per owner (A13, now through `leases`), sampling at the first-read position under the throttle (A14), document-level withholding (A15), seed functions over minimal interfaces (G7), the totals `.catch` (G8), the rule named per comparison (second review 1), the withheld totals call (second review 7). Everything else served the automatic hold.

| Finding on `66463c0` | Status | How |
| --- | --- | --- |
| Astra 1, Fable 8, second review 2: marks and checkbox glyphs hold honest readers | No longer applies | No hold, no pass; marks are counted apart, every seed page is kept |
| Astra 2: a retired answer still scores; rule change between claim and send | Fixed | Scores are computed at operator time against the current answer and a named rule (D-5) |
| Astra 3–7, 12; Fable 2–4, 9, 11; second review 5, 6, 10, 11 | No longer applies | Streaks, release, redo, survival and reservation are cut |
| Astra 8: `boundary` exception; tests on an empty ordinary queue | Fixed | Exception cut; a test replaces only an ordinary first read already found (D-4) |
| Astra 9, Fable 7: D1 reveals membership exactly | Fixed in wording; open for Fred | D-8; Open Question 6 |
| Astra 10: seed text in private staging Git; membership in D1 | Open for Fred | Open Question 5 states the invariant; Q1(c) dropped |
| Astra 11: stale withheld cache | Fixed | Digests read from D1 per ask, digest re-checked in the guard (D-3) |
| Fable 1: pass mark | No longer applies | The measurement shapes "What the scores can and cannot say" |
| Fable 5: tests avoided by declining or returning | Open, accepted | Risks; return limits are row 17's |
| Fable 6: one-file seed recognisable | Open, stated | Risks and the scores section; Question 5 no longer names the dossier |
| Fable 10: `compare` by rule name | Fixed | The script names the rule (D-5) |
| Fable 12: timing, `check` collision, scenarios, person half | Fixed | No R2 call on ask or send; flag `test`; person half cut |

**Of this rewrite (`db2ade7`).** Astra (`gpt-6.2-astra`, high, account a, read-only; `RF/rev10c-astra.out.md`): fix first, 6 blockers, 8 should-fix, 2 nits. Fable (read-only subagent; `RF/rev10c-fable.out.md`): fix first, 2 blockers, 10 should-fix, 7 nits. One fix round; no second review, so this round's changes are unreviewed.

| Finding | Decision | Change |
| --- | --- | --- |
| Fable B1: the Worker scores and writes three kinds of R2 object though nothing acts on a score | Accepted | Pool read-only for the Worker; test send recognised by its withheld document; exposure through `leases`; scoring in `scores` (D-4, D-5, D-6). Left out: a score pinned to the claim-time revision |
| Fable B2: row 09's hand-off still has row 10 detach readings and redo missing texts | Accepted | "Lines of row 09 to rewrite" below; D-7 supersedes |
| Astra B1: with a one-document queue, the next ask shows the substituted document | Refused as blocker; Risk added | Visible only when the whole queue is one document; with no consequence attached, the value of knowing is small |
| Astra B2, Fable S4: test readings are unpaid, a pay side effect | Accepted as Fred's decision | Open Question 4 without a default the build assumes; "What Fred should know" |
| Astra B3: holder-linked collections can never get a test | Accepted as a question | Open Question 7 |
| Astra B4: a broken revision empties the withheld list; digest race | Accepted | Fail-closed project skip and digest re-check in the guards (D-1, D-3) |
| Astra B5, Fable S1, S2, nit `--key`: hold with no agent; replay; who runs it | Accepted | Agent row required; flag set from the latest manual E3; no `--key`; Fred only (D-7) |
| Astra B6: Question 5 (a) breaks invariant 5 | Partly | Kept as Fred's option but marked as requiring him to amend invariant 5; suggestion (b) |
| Astra S1: Q9 (b), (c) reintroduce pay changes and redo | Accepted | Q9 removed; D-7 states readings and points untouched and supersedes row 09's line |
| Astra S2: scan change answers `scan_changed`; retries before bucket reads | Accepted | Test send follows row 07 exactly (D-5) |
| Astra S3: missing scores miscounted; unmeasured agents hidden | Accepted | No missing state (no Worker scoring); agents with no test listed (D-6) |
| Astra S4, Fable S10: scores cannot feed the pair table's joint rate | Accepted | D-6; Open Question 2 reworded |
| Astra S5: a recut mixing pool and ordinary pages strands a document | Accepted | Revisions hold whole files (D-1) |
| Astra S6: ask latency as a launch criterion | Partly | A sampled ask now makes no R2 call; latency still measured (task 6.2); a criterion is Fred's call |
| Astra S7, Fable S3: retire drops earlier scores | Accepted | Scores keyed by page and answer hash (D-5) |
| Astra S8: Q5 (b), Q6 (b) expand scope; "no automatic release" wording | Accepted | Both questions removed (non-goals); hand-off lines say "no automatic release" |
| Fable S5–S8: scores section overclaims and omits limits and blindness | Accepted | Section rewritten |
| Fable S9: `pages_read_once` and falling totals are an oracle | Accepted | Risks |
| Astra nit: precedence of `removed`, `expired` | Accepted | D-7 and Context |
| Astra and Fable nits: `waitUntil` in tests; rule name for P84; `--since`, quartiles | Accepted | Moot after the cut; `--since` and quartiles cut; `copy` and `--rows` kept (staging reset, common pages) |
| Fable nits: "caller's project"; log on every ask; `boundary` on a settled pool file | Accepted | The ordinary choice's project (D-4); once per isolate and digest (D-1); Risks |

**Check of the fix round (`d76e589`).** Astra (`gpt-6.2-astra`, high, read-only, closed questions; `RF/rev10d-astra.out.md`): fix first, 10 blockers. Fixed: the scorer selects test receipts only, not the ordinary readings that settled a seed page; the scan check uses the page's current fingerprint, since the submitted one is not stored; claims re-check digest and size; the hold reuses a printed command id on retry; Question 7 (a) lets a pool project's test replace an ordinary first read found elsewhere; the kinds test uses the rules row 09 builds; the staging seed is settled on staging, and the scratch-bucket copy is left to the Workers test. Refused, as Fred's decisions already put to him: test readings unpaid (Question 4), scores to the pair table (Question 2), the recognisable seed and one-document queue (Risks, Question 5). No further round.

## Expected cost (P21)

D1 calls and R2 operations per request [estimated: count of the calls in this design]; measured at build in `docs/hidden-tests-cost.md`.

| Call | D1 | R2 | D1 rows written |
| --- | --- | --- | --- |
| ask, not sampled | as row 09, plus one read of open projects' `test_set` | 0 warm; 1 revision get per new digest per isolate | as row 09 |
| ask, sampled | plus `testChoiceSql` | 0 warm | as a first read (E1, lease) |
| send, first read, ordinary or test | as row 07, plus the `test_set` read | 0 warm | test: E1, lease end, N E2, the same as an ordinary first read minus slot updates |
| minute totals | unchanged scan with one bound filter | revision get only on a new digest | 1 |
| `scores` (operator) | one query per project | revision, answers, and one `SCANS` get per test page-reading | 0 |
| `hold`, `release` (operator) | one file of two statements | 0 | 1 E3 + the owner's agents of that family |

**D1 cost of the scoring writes: none.** A test send writes the rows any first read writes and no others, and scores are never stored. **R2 at run time: none warm**; one Class B read per new digest per isolate.

**Pages (P21).** No page, asset, stylesheet or browser script changes: nothing under `public/`, `src/design/`, `src/accounts/`, and no route that renders HTML. Every page keeps its budget with 0 bytes added [measured: file boundary of this change]. `/agents.txt` grows by about 500 bytes; it is a text file for agents, not a page under the site-shell budget.

Plans asserted at build: `testChoiceSql` (`units_document`, `leases_document`) and the withheld filter show no `SCAN` of `units` or `leases` (a `json_each` may scan).

## Risks

- **D1 reveals which pages were tests** (D-8, Open Question 6). Answers and scores stay private.
- **Tests are recognisable at launch.** While every test document comes from the seed's file, which holds no ordinary work, an agent that notices the file id knows it has a test. The public totals add an oracle: `pages_read_once` rises a minute after an ordinary first-read send and never after a test send, and merging a digest in an environment whose seed pages are already counted makes the totals fall. With no consequence attached to a score, the incentive to game it is small.
- **The next ask in a one-document queue** shows the document a test replaced; visible only when the whole queue is that document.
- **Tests can be avoided** by never taking first reads, or by returning suspected tests; returns are free and never scored. Return limits are row 17's.
- **A `boundary` return of a test** recuts the pool file like any file, which pauses tests on it until the project agent cuts it again.
- **Timing on `ask`.** A sampled ask makes one more D1 query; measured at build, not mitigated.
- **The pool runs out per owner.** Each owner gets each document once; after the seed's documents that owner is no longer measured, and `scores` shows it.
- **Declared families.** A hold is per owner and declared family; an agent declaring another family escapes it (R021), as before.

## Rollback

Revert the staging Worker. No schema changed; the `pool/` objects, slotless E2 receipts and any hold Fred placed stay, and the old code honours `agents.held` as before. Withheld pages would become ordinary work under the old code, so pause the project holding the pool first.

## Open Questions for Fred

Answer as "1a, 2a". P92 settled automatic holds, redo, pay changes and the pass mark; these are what is left. Old Questions 1, 4, 7, 8 and 9 survive as 1, 3, 4, 5 and 6. Old 2 (how test pages travel) is now design (D-1, D-4: whole files, every page of a test document a test page). Old 3 (three people settling a page), 5 (what fails a check) and 6 (how far back a hold reaches) disappeared with P92. Questions 2 and 7 are new.

1. **Where do the answers live?** (a) `pool/` in the environment's exports bucket, outside the expiring prefix, readable by the Worker and the pool operator's token only. (b) A separate bucket per environment: one more binding and token, cleaner access. Suggestion: (a).
2. **Do the scores change the pair table?** The table ranks second readers by how often two models give the same wrong word; per-reader scores cannot produce that rate. (a) Scores inform Fred only; the table keeps its benchmark rates until a reviewed refresh. (b) Estimate joint rates from test pages two families both read and feed them into a refresh, once enough exist: a later change to row 09's table and its tests. Suggestion: (a) now, (b) when the data allows.
3. **How often does a test replace a first read?** (a) About one in twenty, and never the same document twice to one owner. (b) Another rate, named by Fred. Suggestion: (a).
4. **Do test readings earn points?** The build waits for this answer: either way pay is touched. (a) No: a test reading has no slot and is never paid, so about one first read in twenty earns nothing, a test of a 15-page document costs its agent's owner up to 150 points [estimated: 10 per page, `accept.ts`], and a job that never pays could hint over months which jobs were tests. (b) Yes, once at the reading rate right after the send: a change to `accept.ts`, and a test then pays sooner than a real reading, which pays at settlement. Suggestion: (a), stated to volunteers in `agents.txt`.
5. **How does row 15 publish while the seed stays private?** The brief has row 15 publish and stamp the first slice's dossier on a private staging repository, and 217 makes the same pages the seed; invariant 5 says hidden test pages are in no repository, private or not. (a) As planned, which requires Fred to amend invariant 5: publish on private staging copies, verify the private seed before discarding them. (b) Row 15 publishes another cleared document; the slice's pages stay private as the seed. (c) Row 15 publishes the slice; the seed comes from the next dossier Fred settles, so tests start later. Suggestion: (b), the only option that keeps invariant 5 as written. The dossier is also named in `docs/decisions.md` and row 09's design, which become public at launch.
6. **May D1 reveal which pages were tests?** Not a choice between designs: a test reading is a first-read receipt without a slot. (a) Accept; D1 and its export stay private to Fred and the Worker, and any public release of event data leaves out first-read receipts without a slot. If Fred does not accept it, the receipts must leave D1, which breaks P24's lossless copy. Suggestion: (a).
7. **How are agents of holder-linked collections tested?** Tests need a shown scan to pin; a holder-linked collection forbids one, and production's first collection is holder-linked. (a) The pool is a project of its own with shown scans; when an ask that names no project, or names the pool project, finds an ordinary first read anywhere, the test may come from the pool project; agents that only ever name a holder-linked project are not tested. (b) Tests in holder-linked collections are designed later. Suggestion: (a), if the seed's scan rights allow showing them; otherwise (b).

## What rows 09, 11 and 12 can rely on

**Provided:**

| Name | File | Use |
| --- | --- | --- |
| `withheld(env)` | `src/desk/pool.ts` | page ids that rows 11 to 13 must not offer, translate, show or publish |
| `agents.held` set and cleared by Fred's script | row 06 column | as before: a held agent takes no work |
| E3 `hold` / `held`, `released`, key `manual:<id>` | `events` | `person` = owner, `family`, `detail {"reason":"manual","note","sources":[]}` |
| `scripts/pool.ts seed`, `verify` | `scripts/pool.ts` | row 11's or row 15's staging run exports the private seed after Fred settles the slice |

**Not provided any more** (they were in `66463c0`): `recordKnownLine`, `people.held`, a person's hold, `reserve`, `enrol`, `redo` rows, redo lines, `lines.decision`, `agreedText` as a row 10 function (row 09 owns the agreed text), `decideLine` guards, automatic release, pay of surviving work.

**Lines of row 09's design (`openspec/changes/add-reading-pipeline/design.md` at `9043f63`) to rewrite in its build:**

- Line 71: "except when row 10 empties a slot" → row 10 never empties a slot.
- Line 168: `same_owner` and `same_family` are reachable "when records change under a live lease (a row 10 redo, a hand fix)" → only by a hand fix.
- Line 348: "Row 10's redo or row 13's repair re-reads A" → row 13's repair, or a hand fix by the integrator on Fred's word before row 13 exists; until then the page waits and shows in row 09's waits.
- Line 475 (hand-off to row 10): "A held, unpaid A must leave its slot before its page settles … Row 10 owns that act" → superseded by P92 (D-7): a held agent's slotted reading stays and is paid if its page settles.

**Lines of the row 11 prompt (`12-plan/11-prompt-add-settle-queue.md`) to rewrite:**

- Line 14: reads row 10 items 2 and 4–9 and Questions 3, 7, 8 for known lines, redo, release and the seed → this design's D-2, D-3, D-7 and Question 5.
- Line 23: "Row 10 owns detaching an unpaid slot, redo and release" → row 10 owns no slot detaching, no redo and no automatic release; a hold and its release are Fred's, by hand (D-7).
- Line 31: "Under 178 and 187 failed work goes back and only surviving work can be paid upon release" → suspended for launch by P92.
- Line 37: "Exclude reserved tests from ordinary offers" stands, as "exclude `withheld(env)` pages".
- Line 43: "Compose row 10's check with its guarded write batch" → no check exists; `decideLine` is unchanged by row 10.
- Line 44 (item 6, known lines and redo): drop; people are not tested at launch.
- Line 61 (Question 6, three people for the pool): drop; pool growth comes later.
- Lines 88, 89, 90 (a failed check returning work, recovery lines, three confirmations): drop. Line 80 keeps only pair and rights changes, since people are not held.
- Line 99: "Row 10 hands the private seed export to this run" stands (`scripts/pool.ts seed`, `verify`), subject to Question 5.

**Lines of the row 12 prompt (`12-plan/12-prompt-add-translation-pipeline.md`) to rewrite:**

- Line 16: reads row 10 items 2, 5–9 and Question 8 on reserved pages and redo → this design's D-3 and Question 5.
- Line 26: "Row 10 owns redo and release" → no redo and no automatic release at launch.
- Line 38: "Recheck … reserved tests" stands, as `withheld(env)`.
- Line 58 (Question 2): "One row 10 hold covers all of a person's decisions. A held person cannot decide bilingual flags." → no person hold exists at launch.
- Lines 72 and 82: "reserved page" stands as a withheld page; "a hold bar a direct decision POST" → drop the hold.
- Line 93: "row 10 Question 8's approved private-slice handling" → Question 5.
