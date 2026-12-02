## Context

Row 10 tests the agents and the people of the desk against checked answers, holds the work of whoever fails, sends that work back for another reading or decision, releases the contributor after the required passes, and pays only work that survives. It extends rows 03, 05, 06, 07, 08 and 09 and rebuilds none of them. Facts were read on `main` at `24874f3` and on row 09's proposal branch at `0aab6b9`, and re-read on row 09 as approved, merged into `feat/add-reading-pipeline` at `9043f63` (`openspec/changes/add-reading-pipeline/`). Nothing is archived yet (P61), so the contracts of earlier rows are their change folders and the code.

**Row 09 is approved (P82), not built.** This design depends on these of its decisions; a change to any of them in its build changes this row:

| Row 09 decision | What row 10 uses |
| --- | --- |
| D-1 | `units.a_family`, `a_pair`, `a_at`, `b_family`, `b_wait`; `lines.collection`, `comparison`, `a_start`, `a_end`, `b_start`, `b_end`; migration `0007` precedes `0008` |
| D-2 | the pair table covers every measured effort, low, medium and high (P82, Answer 1 (b)); a redo's second read is ranked by it like any other |
| D-3 | lease kind `second_reading`; an E1 `taken` without `kind` is a first read; `currentJob` returns `document` for every kind but `cutting` |
| D-4 | `secondChoiceSql`, `secondFallbackSql`, `<waiting f>` and the second `taken` guard, which gain the withheld and redo exclusions (D-5, D-10); the day rule (P82): a page whose `a_at` is a day old or more goes first, oldest first |
| D-6 | the first text is found from the E2 key `attempt:<lease>:<page>` through E1 `<lease>:ended` `detail.texts` and `detail.pages`; the slot guard of `readingStatements`; `slot_taken` and `reading_missing` when the slots changed under a live lease |
| D-7 | `compare(a, b)`, `normalize`, rule `punctuation-case-1` (P82, with P83's exclusions) with its work bound, recorded in E4 `detail.rule`; any change to its lists or bound is a new rule name; the agreed text (step 8). This row calls `compare` with a rule name (D-6, D-13) |
| D-8 | E4 `detail {"rule","a","b"}`; a `neither` replacement copies `unit`, `collection`, `comparison` and spans |
| D-9 | `settlePage` pays both slots at settlement |
| D-11 | the first-read throttle (174 open lines), which a test claim also honours (D-5) |
| D-13 | `agents.txt` version 5 with section 12; this row writes version 6 |
| "What rows 10, 11 and 12 can rely on", row 10 paragraph | clearing A clears `reading_a`, `a_family`, `a_pair`, `a_at` and sets `not_started`; clearing B clears `reading_b`, `b_family`, `b_wait` and sets `read_once`; open lines close `returned` with no replacement |

**Decision P84** (Fred, "148a") adds to row 09's build a version 2 of the rule, not yet written in row 09's text: a blank line on one side only, lines joined or split with the same words, a line break moved by a few words, and a line-end hyphen (the hyphenated side is kept, never rejoined) also settle; lines in a different order and a word split without a hyphen still go to a person. Its name is row 09's to choose. This row never names a version: a test is scored with the rule current at its claim, a survival with the rule its page's comparison recorded.

One deliberate departure from that paragraph: when A fails and B is present, B is kept and becomes the anchor (the row prompt, item 6: "If B becomes the anchor, point the comparison to its E2 and raw text"); row 09's paragraph would have cleared both. D-10 says how.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `setHold(db, {action, key, sources, at})` writes E3 `hold` / `held` or `released` with `detail {"sources"}` through `write` and flips `ledger.status` by `source`. Its only caller is `test/points-ledger.test.ts`. | `src/desk/holds.ts` | Split into `holdStatements` (statements for a larger batch) and `setHold` (unchanged signature and behaviour, calls `write`); checks never call `setHold`, D-9 |
| E3 is `kind = 'hold'` in the `events` CHECK; `events.action` has no CHECK; `ledger.status` is `counted`, `held` or `released` under a CHECK. Unpaid work has no ledger row. | `migrations/0001_desk.sql` | New E3 actions `survived` and `rejected` need no migration; `ledger.status` keeps its three values (a new value would rebuild `ledger`), D-13 |
| `readingStatements` writes E2 without a slot for any result but `passed_checks`. `settlePage` inserts reading rows with no conflict clause under `UNIQUE (source, work, unit)`. A passing E2 always filled a slot when it was written (the batch is refused otherwise). | `src/desk/reading.ts`, `0001` | A check reading gets a slotless E2 through a new `check` flag (D-6); an ordinary E2 is recognisable by its slot, ledger row or `redo` row (D-9); re-settling a reopened page needs `ON CONFLICT DO NOTHING` (D-10) |
| `decideLine` bars either reader's current owner; a `neither` closes the line `returned` and opens a replacement with a random UUID id; `lines.id` is text (`<lease>:<page>:<n>` or a UUID); `ledger_settling_line` allows one settling award per line id. | `src/desk/reading.ts`, `0001`, row 09 D-8 | Line ids do not order decisions: `lines.decision` records the deciding E5 (D-8, D-11) |
| `agents.held` (0/1) is separate from `agents.state`; pairing sets `held` when any agent of the same owner and family has `held = 1`, removed agents included; `agentByKey` reports `held` before `paused`; the desk middleware refuses every call of a held agent; `agentFailure` makes `ask`, the lease guards and `scan` refuse it; `sweepLeases` ends its leases with reason `held`; pause and resume are refused while held. | `src/agents/routes.tsx`, `src/agents/keys.ts`, `src/desk/routes.ts`, `src/desk/leases.ts` | Re-pairing already inherits a hold (tested, not rebuilt). The hold batch ends live leases itself, so every live lease of a held agent is a recovery lease (D-12) |
| `validateProject` accepts `gate.criteria`, `gate.thresholds`, `test_set.sha256` (64 hex or null) and `test_set.size` (0 with null); `syncRegistry` refuses every change of a commit not merged by the approver and mirrors the project file into `projects.data`. | `src/registry/validate.ts`, `src/registry/sync.ts` | "Fred's merged digest" is `projects.data` `$.test_set`; no registry change |
| `exportDesk` writes every row of its table list to `exports/<date>/` in `EXPORTS`; the lifecycle rule `expire-exports-30d` covers the prefix `exports/` only [measured: P33]. `ask` gets only `DB`; `send` gets `DB` and `SCANS`. | `src/desk/export.ts`, `src/desk/routes.ts`, `wrangler.jsonc` | The pool lives under `pool/` in `EXPORTS`, outside the expiring prefix (Open Question 1); `routes.ts` passes `EXPORTS` to `ask` and `send`; the new table `redo` joins the export list |
| `publishTotals` is one scan of `units` filtered by `text_use <> 'held'`, plus scalar subqueries (`lines_waiting` joins `units` itself); row 09 adds its waits to the same scan. | `src/desk/totals.ts`, row 09 D-12 | Withheld pages are excluded in the scan and in `lines_waiting` (D-14) |
| The four cron jobs are `totals`, `registry`, `leases`, `export`, each through `runJob`. | `src/index.tsx`, `src/desk/jobs.ts` | One more minute job, `checks` (D-2, D-13) |
| `agents.txt` is 16,372 bytes, version 4 [measured: `wc -c src/agents/agents.txt`]; section 3 says a held agent takes no work; section 6 lists `403 held` for every call. Row 09 plans version 5. | `src/agents/agents.txt` | Version 6 (D-15) |

Planning sources read: `12-plan/README.md`, `00-brief.md`, `plan-final.md` rows 09 to 15, `09-prompt-add-reading-pipeline.md`, the row 10 prompt; `data-inventory/sources.md` (E1 to E5, R3 to R6, F-27, F-30, F-31), `gaps.md` (question 5, item 16); `walkthrough/results.md` R017, R019, R020, R030, R054, R086, R089, R097; `14-panel/decisoes.md` P1 to P84; `INTEGRACAO.md` (row 03 carry: "a held, unpaid attempt is still paid when its page settles"); `comum-executoras.md` (Performance); `08-brainstorm/decisions-2026-11-28.md` (85, 95, 102, 144, 150, 152, 157, 176, 178, 182, 187, 190, 193, 197, 199, 200, 202, 211, 213, 216, 217, 220, 221, 224) and `points-badges-site/settled.md` (fairness rules 1 to 7). The pilot figures in the row prompt cite `06-pilot/digitisation/`; this design uses none of them.

**What this folder does not say.** It names no real page, document, cut or answer of the pool. Every id below is invented. The first slice's pages seed the pool (217); which ones, and how they were cut, stays in private storage (invariant 5).

## Goals / Non-Goals

Goals: a private, versioned pool of checked pages per project that only Fred's merged digest activates; test documents that look like any first read; scoring inside the send; one guarded batch that holds the failed contributor's window of work, removes held readings from their slots, holds paid credit and ends live leases; a blind redo of every held reading and decision by someone else; recovery through the ordinary desk calls; release after five passing pages or twenty right known lines; pay for held work only once it has survived its redo and its contributor is released, with the same final ledger in either order, in the month and team of its actual acceptance.

Non-goals (owned elsewhere): serving known lines and the settle page (11); English (12); publication and redo of published work (13); the Git proof of the seed (15, Open Question 8); rate limits and near-identical accounts (17); disputes (18); rankings (19); notices and the owner's accuracy view (22, F-30); practice settling (23); agents settling lines (item 122, its own later row); contest data.

Left out to keep the change small: a D1 table of test pages or answers (Open Question 1 keeps both out of D1; option 1c would add one); a separate hold mechanism or a new ledger status; an admin route (operators use one script); per-project sample rates or streaks in `gate.thresholds` (one constant each in code); monthly rotation of test pages (R089, a suggestion); a person checking a failed test before the hold; a notice to the owner (row 22); a report of held subjects with no test left (it needs private data; the staging run checks it by hand); a separate path for very large windows (no evidence it is needed; measured at build); test documents with holder-linked pages (no fingerprint to pin, D-5).

## Decisions

### D-1. The private pool: one versioned set per project, in R2 (Open Question 1)

All under `pool/` in the environment's `EXPORTS` bucket, which only the Worker and pool operators read; the lifecycle rule `exports/` does not reach it.

| Object | Content | Written by |
| --- | --- | --- |
| `pool/<project>/answers/<sha256>.txt` | one checked page text, UTF-8, named by its SHA-256 and carrying it as `customMetadata.sha256` | seed script, `enrol` |
| `pool/<project>/sets/<digest>.json` | one **set revision**, immutable, named by the SHA-256 of its bytes | seed script, `reserve`, `enrol`, `retire` |
| `pool/<project>/head.json` | the same bytes as the latest revision | the same, by conditional put |
| `pool/<project>/verified/<digest>` | empty marker: every answer of that revision was found with its hash | the `checks` job (D-2) |
| `pool/leases/<lease>.json` | the private assignment of a test lease (D-5) | `ask` |
| `pool/results/<lease>-<sha256 of the sent texts>.json` | the private result of one scored send (D-6) | `send` |
| `pool/subjects/<owner>-<family>.json` | the subject's streak and each of its agents' boundary (D-9, D-12) | `send`, conditional put |
| `pool/exposure/<owner>.json` | the page ids this owner's agents were ever leased as tests | `ask`, conditional put |

A **set revision** is canonical JSON (keys sorted, no spaces, pages sorted by id); the ids here are invented:

```json
{"project":"sample","language":"pt","pages":[
  {"page":"sample/f1/p003","file":"sample/f1","document":"sample/f1/d002","comparison":812,
   "scan_sha256":"<64 hex>","answer":"<sha256 of the answer text>",
   "checkers":["<person id>"],"exposed":["<person id>"]}],
 "reserved":["<page id>"],"retired":["<page id>"]}
```

- It binds language, page, scan fingerprint (shown pages only), the cut and comparison at enrolment, the checked text (by hash) and the checkers (provenance, never rewritten). `exposed` lists the people in this environment who must never get the page: its checkers, the owners of every reading of it and the deciders of its lines. `reserved` pages are withheld but have no answer yet (D-4). `retired` pages are never enrolled again ("enrol it once").
- **Digest and size** are what Fred merges into the project file: `test_set.sha256` = the revision's SHA-256, `test_set.size` = the number of `pages` entries. The **active** revision is the merged one, once verified (D-2); the **head** is the latest written.
- **Offered pages** = entries present with identical content in both active and head: a page added to head waits for Fred's merge; a page removed from head (retired, corrected) stops being offered at the next claim, which reads head fresh (D-5).
- **Withheld pages** = every page in active or head, entries and `reserved` alike. They are kept out of ordinary reading jobs (D-5), shared totals and row 09's waits (D-14), English (row 12) and publication (row 13) until they leave both.
- **Cache.** Per isolate, for 60 seconds [estimated: the cron period], each open project's head, read for every open project whatever its size (a project can hold reservations before its first merge); it serves only the withheld filter of ordinary asks. Merged digests are read from `projects.data` in D1 on every ask that needs them, never cached. Revisions and positive verified markers are immutable and cached by digest; a missing marker is not cached. A warm ask reads no R2 object; no bucket listing anywhere at run time.
- **Conditional writes.** Every mutable object (`head.json`, subjects, exposure) is written with `onlyIf: {etagMatches}` when it exists and `onlyIf: {etagDoesNotMatch: "*"}` when it does not; a lost race re-reads and retries up to three times.

### D-2. Activation and a broken set (Open Questions 1–2)

- A project has tests only when its merged `test_set.size` is above zero and `pool/<project>/sets/<digest>.json` exists, hashes to the merged digest, has `size` entries, and `pool/<project>/verified/<digest>` exists. Otherwise its agents are judged by agreement alone (217); nothing is scored and nothing is held.
- The minute job `checks` (D-13) verifies each open project's merged revision once: it reads it, checks digest and size, reads each answer's metadata (`head`) and its `customMetadata.sha256`, and writes the marker. A missing, mis-hashed or wrong-sized revision or a missing answer fails the job with the note `inactive set <project>` on every run until fixed, so `job_runs` shows it to the integrator. No public total names it.
- Answers are checked again where they are used: the send reads each scored page's answer and its SHA-256 (D-6). A failure there is a **service failure**: ordinary receipts, a private result recording it, nobody scored.

### D-3. Seed: export, read back, restore without D1 (Open Questions 1, 8)

Three functions in `src/desk/pool.ts`, `seedSet`, `verifySet` and `copySet`, take a minimal query interface and minimal bucket interfaces (`get`, `head`, `put`), so the Workers tests call them with the `DB`, `SCANS` and `EXPORTS` bindings. `scripts/pool.ts` is a thin Node command line (run like `scripts/load-scans.ts`) that passes adapters over `wrangler d1 execute --remote --json` and the R2 S3 API. It never prints answer text.

- `seed <project> <page>…`: reads the settled pages from the environment's D1 (`wrangler d1 execute --remote --json`): each page's current comparison (the E4 whose `detail.b` is `reading_b`), per item the decided line with the highest `lines.decision` and its E5 answer, the readers' E1 object names; reads the raw pair from `SCANS`; builds each agreed text with `agreedText` (D-13); under Open Question 5's default (c) skips, and names on its output, a page whose agreed text holds a checkbox or tick glyph of row 09 D-7 step 7 or a `[` or `]`; writes the answers and a new revision (checkers = the deciders; `exposed` = deciders and readers' owners); prints digest and size. For the first slice the decider is Fred (217).
- `verify <project> <digest>`: reads the revision and every answer back, checks each SHA-256, the count and the canonical form; prints `pages`, `digest`, `ok`.
- `copy <project> <digest> --to <bucket> --exposed <person id>…`: copies the answers and writes a revision into another bucket, empty or not (production, or a replacement staging bucket). Person ids do not cross environments, so `--exposed` replaces only `exposed` with the target environment's people (for the seed: Fred's and the two slice accounts' new ids); `checkers` stay as provenance. The new digest is merged in that environment's registry.
- **After a staging D1 reset** nothing under `pool/` is touched, but every person and lease is new: the operator runs `copy --exposed` with the new ids and Fred merges the new digest. The registry reloads the pages, the project agent cuts the file again, and the pages are offered again as soon as their current documents contain only offered pages with the bound fingerprints (D-5).
- The script needs R2 access to `EXPORTS`; the existing scripts token covers the scans bucket only [measured: P26]. Owner step: a token for the exports bucket, stored by Fred as `stillalone/cloudflare-r2-pool/staging/site` (task 8.1).

### D-4. Replenishment: reserve, enrol, retire (Open Question 3)

Three functions in `src/desk/pool.ts`; row 11 calls the first two, an operator or a later row the third. Each writes a new revision and `head.json` by conditional write (D-1).

- `reserve(env, {project, document})`: puts every page of a settled document in `reserved` before anyone outside its readers and deciders sees its final text, so row 13 does not publish it and row 12 does not translate it. Candidates are whole documents. Refused unless the document has at least one page and every page is in `project`, `read_twice` with `settled_at`, `text_use = 'publish'` and `scan_use = 'shown'`; refused for a page that is `finished` (published) or already in `pages`, `reserved` or `retired`.
- `enrol(env, {project, page, comparison, scan_sha256, text, confirmations: [{person, text_sha256}]})`: row 11 provides the comparison it showed, the scan fingerprint it showed, and one confirmation per checker. `enrol` refuses unless the page is reserved, settled and shown; `comparison` is the page's current comparison and `scan_sha256` its current fingerprint; there are three distinct people, existing and not deleted, none an owner of a current or `redo` reading of the page (fairness rule 3) and none held; the page is still `read_twice` in `project` with `text_use = 'publish'`; and every `text_sha256` equals the SHA-256 of `text`; under Open Question 5's default (c), `text` holds no checkbox or tick glyph of row 09 D-7 step 7 and no `[` or `]`. It writes the answer, moves the page from `reserved` to `pages` with `exposed` computed from D1 (checkers, the owners of the page's current and `redo` readings, and the deciders recorded in `lines.decision` for the page's lines). The page is offered only after Fred merges the new digest.
- `retire(env, {project, page})`: a corrected answer or a leak moves the page to `retired`. A changed scan or rights are also caught without it: the claim compares the unit's current fingerprint and readability with the entry, and the send compares the fingerprint pinned at claim (D-5, D-6). A retired page leaves the withheld set once Fred merges a revision without it, and is then read and published like any other page.
- **For row 13:** a withheld page's raw readings, comparison, decisions and final text stay out of Git, not only its final text.

### D-5. Serving a test (Open Questions 2, 4)

**Who and when.** `ask` keeps row 09's order: cutting, then second reads, then first reads. At the first-read position, for an agent that is not held, the desk draws a random number; with probability 1/20 [estimated: R086 sample copy, "about one job in twenty"] it tries a test before the ordinary first-read choice. A held agent tries only a test (D-12). Only projects with an active set are tried, a named project is honoured, and a collection over row 09's first-read throttle offers no test, so a test never jumps a queue an ordinary first read could not. Project agents are tested like any agent (85: "hidden test documents to measure every agent"). Without an eligible test document the ask falls through to the ordinary first-read choice, so the real rate is lower while the pool is small.

**Which document.** The desk reads head fresh, the active revision (cached by digest) and `pool/exposure/<owner>.json`; it binds the offered pages minus those whose `exposed` names the caller's owner and minus those in the owner's exposure record, as `{page: scan_sha256}`. `testChoiceSql` returns one current document, at random among the eligible, such that every page of the document (`units_document`) is in the bound set, readable, shown, with the bound fingerprint, its file is cut (row 08), its project is open (and named, if named), it is under the throttle, and it has no live lease (`leases_document`, ended leases skipped). No owner gets a test page twice, across recuts too.

**Claim.** The lease id is drawn. The desk puts `pool/exposure/<owner>.json` with the document's pages added (conditional put; written before the claim, so a refused claim only over-excludes), then `pool/leases/<lease>.json` = `{"project","digest","rule","pages":{"<page>":{"answer":"<sha256>","scan_sha256":"<64 hex>"}}}` (answers, scans and the name of row 09's current rule pinned at claim), then the `taken` batch: the same E1 `taken` (`{"expires_at","pages"}`, no `kind`), the same `leases` row (kind `reading`) and the same reply as a first read, under row 07's guard with the document's conditions re-checked, without requiring `not_started`, and with `recoveryFailure` (`removed`, then `paused`) in place of `askFailure`, so a held agent may take it. A refused batch leaves objects for a lease that never existed, which nothing reads. A lost race chooses again (row 07 D-4).

**Blindness.** Same kind, ids, scan URLs, fingerprints, headers, `lease_held` repeat, keep, return reasons (including `boundary`), refusals, receipts and retry replies as an ordinary first read. No reply carries a digest, an answer, a difference, a marker or a score, and no request field selects or reveals a test. A held agent can infer that its jobs are tests, since it gets nothing else; that is inherent in 187 and stated in `agents.txt` (D-15).

**Withheld pages in ordinary work.** Both ordinary reading choices (`queueChoiceSql`, row 09's second choices) and both ordinary `taken` guards gain `NOT EXISTS (SELECT 1 FROM units w WHERE w.document = <document> AND w.id IN (SELECT value FROM json_each(?w)))`, with `?w` the cached withheld page ids of open projects: a document holding any withheld page is never ordinary work, so a seed page loaded fresh in production stays unread and a recut cannot mix one in.

### D-6. Scoring inside the send (Open Question 5)

`send` on a lease of kind `reading` reads `pool/leases/<lease>.json` (one R2 `get`, whatever the pool's current state; a lease pinned at claim stays a test after a retirement or a new merge). Not found → row 07's ordinary path. Any other R2 error → 500, nothing written. With an assignment:

1. Row 07 D-5 steps 1 to 4 unchanged: lease, ownership, ending, format, fingerprints, 64 KB per text. A send on a lease that ended `submitted` answers the first receipts for the same page texts and 400 `bad_submission` (`text`) for others, before any R2 read, also after a hold.
2. Store the texts in `attempts/<lease>-<SHA-256>.json` in `SCANS` exactly as an ordinary first read (row 07 D-5).
3. Each page's current `scan_sha256` must equal the one pinned at claim; read each answer and check its SHA-256. A changed scan or a bad answer makes the send **unscored** (D-2's service failure).
4. Score: a page **passes** when `compare(answer, text)` under the rule named in the assignment opens no item; the document passes when every page passes (Open Question 5). A rule the Worker no longer runs leaves the send unscored (D-2's service failure).
5. Put `pool/results/<lease>-<SHA-256 of the stored object>.json` = `{"lease","object","digest","owner","agent","family","unscored","pages":[{"page","passed","items"}]}`. Two sends racing on one lease write two results; the one whose `object` E1 `submitted` names is the committed one.
6. Read the subject (`pool/subjects/<owner>-<family>.json`, with its etag). On a failed document, put the subject with `streak` emptied **before** the batch (a refused batch then only delays a release).
7. One batch through `write`, keyed `<lease>:ended`: E1 `submitted` under row 07's guard; the lease end; per page `readingStatements({…, check: true})`, a slotless E2 with result `passed_checks`, the receipt; then: a failed document by an agent not held adds the hold (D-9); a passing document that brings a held subject's streak to five pages or more adds the release (D-12); anything else adds nothing.
8. After commit, on a pass: put the subject (conditional on the etag of step 6, re-read and re-applied once on conflict) with this agent's `boundary` = the largest receipt id of this send and, while held, the passing page ids added to `streak` (emptied after a release). A lost write delays a release or widens the next window; both fail safe.
9. Reply: row 07's `{"status":"received","lease","receipts"}`. The agent learns of a hold by its next calls (D-12, D-15); its owner sees "Held" on Agent setup (row 06).

`acceptance("reading", {…, check: true})` returns `none` (Open Question 7): a check alone earns nothing, fills no slot and adds no page to any total.

### D-7. What D1 holds, and what it never does

- **Never in D1 or the nightly export:** an answer, a revision, the list of test pages or documents, an assignment, a per-page result, a boundary, a streak or an exposure record. P24's export stays a lossless copy of D1, including E1 and E2, because nothing of the pool is in D1. The SHA-256 of each sent text is in E1 `detail.pages` as for every send; when a text equals its answer byte for byte the two hashes coincide, which says nothing without the pool.
- **In D1, as for any work:** the lease, E1, the slotless E2 receipts, and, when the outcome changes someone's standing, E3 and the eligibility flags. E3 keys are opaque (`check:<random id>`, `release:<random id>`), so no key joins an E3 to a lease. Someone reading D1 can still match an E3 to the send committed at the same second, or read a held agent's leases as tests. No row names the pages of the pool, an answer or a score (Open Question 9).
- **Known lines** are row 11's. Their outcome is on E5, as the row prompt says (D-11); their answers stay out of D1.

### D-8. Migration `0008_hidden_tests_and_holds.sql`

```sql
ALTER TABLE people ADD COLUMN held INTEGER NOT NULL DEFAULT 0 CHECK (held IN (0, 1)); -- settling held; sign-in kept
ALTER TABLE lines ADD COLUMN decision INTEGER REFERENCES events(id);  -- the E5 that decided or returned this line

CREATE TABLE redo (
  source INTEGER PRIMARY KEY REFERENCES events(id),  -- a held E2 (reading) or E5 (line_settled)
  hold INTEGER NOT NULL REFERENCES events(id),       -- the E3 that held it
  unit TEXT NOT NULL,                                -- its page
  line TEXT,                                         -- for an E5: the open line that redoes it
  outcome TEXT CHECK (outcome IN ('survived', 'rejected'))
);
CREATE INDEX redo_open ON redo(unit) WHERE outcome IS NULL;
CREATE INDEX redo_line ON redo(line) WHERE outcome IS NULL AND line IS NOT NULL;
CREATE INDEX events_person ON events(person, kind, family, id) WHERE person IS NOT NULL;

-- Lines closed before 0008 learn their deciding E5 (staging holds only a few).
UPDATE lines SET decision = (SELECT e.id FROM events e WHERE e.kind = 'decision' AND e.action = 'line_settled' AND e.item = lines.id)
  WHERE status <> 'open' AND decision IS NULL;
```

- `redo` is the only new table: "this held source waits for its redo", its redo line and its outcome, mirrored by E3 events. It holds no test page.
- `lines.decision` orders decisions by commit (event ids), which text line ids cannot.
- `events_person` serves a contributor's window (D-9) and a settler's streak (D-12) as index seeks. It adds one index entry per event with a person [estimated]; the build measures insert cost.
- No column on `agents`, no change to `ledger` (no rebuild).
- `redo` joins `tables` in `export.ts` before `events`, and the round-trip test.

### D-9. An agent's hold: one batch (Open Question 6)

**Subject and window.** The restriction and the streak belong to the owner and family (re-pairing inherits them, row 06). The window belongs to the failed agent: its E2 readings with `id` above **its own** boundary (the largest receipt of its last passing test send, or 0: "the agent's first eligible reading") and below this send's E1, that are ordinary work, i.e. still in their page's slot or with a ledger row, and that have no `redo` row from an earlier hold (so work already held, redone or released is never held twice). Check E2s have no slot and no ledger row, so they never enter a window, and no private list is needed. Commit order breaks clock ties: ids, never `at`.

**`holdStatements(db, {person, family, agent, reason, boundary, at, withheld})`** in `holds.ts` returns, in order, for the send's batch:

1. E3 `hold` / `held`, idem key `check:<random id>`, `person` = owner, `family`, `detail {"reason":"check","sources":[<window E2 ids>]}`, the list built in SQL with `json_group_array` over `events_person`.
2. `UPDATE ledger SET status = 'held'` for those sources (paid readings).
3. `INSERT INTO redo (source, hold, unit) … ON CONFLICT DO NOTHING`, one row per source.
4. The slot changes of D-10, one set-based `UPDATE units`, skipping withheld and `finished` pages.
5. `UPDATE lines SET status = 'returned', closed_at = ?` for open lines on the pages of the window's sources (their E2 `item`) that are not withheld or `finished`, the same set step 4 changed.
6. `UPDATE agents SET held = 1 WHERE owner = ? AND family = ?`.
7. E1 `returned` with reason `held` for every other live lease of those agents, and their `ended_at` (the sweep's two statements, filtered by owner and family).

The E3 insert is conditional in SQL on no agent of that owner and family being held already, and steps 2 to 7 key on that E3, so two failures committing at once write one hold. `setHold` keeps its signature and behaviour for its caller. Checks never call it.

**Bound.** Every step is one set-based statement, so no held unpaid slot is left payable whatever the window's size. The build measures the batch at 100, 1,000 and 10,000 sources (task 4.2); E3 `detail` grows by about 7 bytes per source [estimated: digits and comma]. An agent sampled once in twenty asks has a window of about twenty jobs since its last pass [estimated: the sample rate].

**Settlement racing the hold.** D1 runs each batch as one transaction. If the page's settlement commits first, A has a ledger row and step 2 holds it; if the hold commits first, the slot is empty or the lines are `returned`, so neither `settlePage` nor `decideLine` pays it (row 03 carry). Both orders are tested.

### D-10. Redo of a reading

Step 4 of D-9, for each page whose `reading_a` or `reading_b` is in the window, not `finished` (a published page is row 13's: its ledger is held, its redo stays open) and not withheld (an enrolled page's text was confirmed by three people independently, so its source is judged against that text without reopening it, D-13):

| Case | Before | After |
| --- | --- | --- |
| A failed, no B | `read_once` | A cleared (`reading_a`, `a_family`, `a_pair`, `a_at`); `not_started`. The old text stays in R2 and E2, off the slot |
| A failed, B present | `waiting` or `read_twice` | **B becomes the anchor:** `reading_a` = B's E2, `a_family` = `b_family`, `a_pair` from B's E2, `a_at` kept (the page's age, so P82's day rule still serves it oldest first; the next `b_wait` counts from it); B's columns cleared; `settled_at` cleared; `read_once`. Row 09's second send resolves the first text from B's E2 key and E1 |
| B failed | `waiting` or `read_twice` | B's columns and `settled_at` cleared; `read_once` |

- **The sound partner keeps its credit.** Its ledger row stays `counted`; `settlePage`'s insert gains `ON CONFLICT (source, work, unit) DO NOTHING`, so it is not paid twice when the page settles again, and the new reader is paid once.
- **Who may redo.** Both ordinary reading choices and both ordinary reading `taken` guards (first, second) gain, for each page of the document, `NOT EXISTS (SELECT 1 FROM redo r JOIN events e ON e.id = r.source WHERE r.unit = <page> AND r.outcome IS NULL AND (e.person = <caller's owner> OR e.family = <caller's family>))` (`redo_open`, primary key). Row 09's owner and family rules apply against the anchor. If nobody qualifies the page waits and shows in row 09's waits.
- **Who may settle.** `decideLine` also bars the owner of any unresolved `redo` reading on the line's page (D-11), so the failed reader's owner cannot decide the disagreement that judges their own reading (invariant 4).
- **Stale work.** A live second-read lease on a changed page was ended by step 7 only if it was the held subject's; another agent's live lease on a document whose page changed fails at send with row 09's `reading_missing` (A cleared) or `slot_taken` (A changed), and its pages stay unread. Lines of the old comparison are `returned`, so `decideLine` refuses them.
- **When settlement comes again,** `settlePage` also inserts, for each unresolved `redo` row of that page whose source is an E2 (`kind = 'work'`) and whose owner is not a project account, a ledger row with `status = 'held'`, the accepting event, its time, month and `effectiveTeam` at that moment, `ON CONFLICT DO NOTHING` (D-13).
- A recut keeps all of this on its pages (row 08 D-6).

### D-11. A person's hold and the redo of decisions

Row 11 serves known lines; row 10 records them and holds.

- **`recordKnownLine(db, {person, line, key, right, at, withheld})`** (`withheld` from `pool.withheld(env)`) writes E5 `decision` / `known_line`, idem key `decision:<key>`, `item` = `line` (row 11's stable id of the known line, distinct from the request key), `detail {"right": true|false}`, no ledger row, and in the same batch:
  - wrong → the hold, every statement conditional in SQL on `people.held = 0` read in the batch (a concurrent hold makes them no-ops): E3 `held` (key `check:<random id>`, `person`, `family` NULL, `detail {"reason":"known_line","sources":[…]}`) over the person's E5 `line_settled` (`family IS NULL`) with `id` above their last right known line and no `redo` row; ledger held; one `redo` row per source (`unit` = the line's page); then, for sources whose line's page is not `finished` or withheld and whose `comparison` is still the page's current one (E4 `detail.b` = `reading_b`): where no open line of the same item (same `comparison`, `a_start`, `b_start`) exists, one copy per distinct item with a fresh id (`lower(hex(randomblob(16)))`) and status `open`; each such `redo` row's `line` set to that item's open line; those pages back to `waiting` with `settled_at` cleared; `people.held = 1`. Sign-in and sessions are untouched.
  - right → the release (D-12), conditional in SQL on `people.held = 1` and on twenty or more distinct right known lines counted in the batch.
- **`decideLine`** gains three guards — the decider's `held = 0`; the decider is not the person of any unresolved `redo` row whose `line` is this line; the decider is not the owner of any unresolved `redo` reading on the page — and two writes: it sets `lines.decision` to its E5 on the line it closes, and for each unresolved `redo` row whose `line` is this line it writes E3 `survived` or `rejected` (key `redo:<source>`, `detail {"sources":[<source>],"by":<this E5>}`), sets the outcome, and if survived and the settler is not held flips that source's ledger row to `released`.
- **Survived** means the same answer on the same pair and spans. For `a` and `b` that is the same chosen text under the rule named in the line's E4 `detail.rule`, because that rule opened the item only where the two spans differ beyond what it settles (row 09 D-7). A held `neither` survives only if the redo is also `neither`. A `neither` on a redo line resolves its sources; the replacement it opens carries none.
- Replacement and redo lines are new line ids, so `ledger_settling_line` pays each once; the held E5 and its row stay (invariant 12).
- **Which decision counts.** Per item, the decided line with the highest `lines.decision` (D-13); rows 11 to 13 rely on that.

### D-12. Recovery and release (Open Questions 6, 7)

**Recovery.** The hold batch ends every live lease of the subject's agents (D-9 step 7), and the ordinary `taken` guards refuse held agents, so every live lease of a held agent was taken after its hold by the test claim.

- The desk middleware stops refusing `held`; `agentByKey` is unchanged. `currentJob` (through `recoveryFailure`) still answers `removed` first and `paused` for a paused agent, held or not.
- `ask` for a held agent: only the test choice; with no eligible document, 403 `held`, now with `retry_after: 300` and `Retry-After` like `no_work`.
- `agentFailure` and `askFailure` are unchanged, so every ordinary `taken` guard (cutting in `cutting.ts`, first, second) still refuses `held` with no edit to `cutting.ts`. A new `leaseAgentFailure` (`removed` only) replaces `agentFailure` in the lease guards (`keep`, `send`, `return`, the send's read-back) and `scan`; a new `recoveryFailure` (`removed`, then `paused`) is used by `currentJob` and the test `taken` guard.
- `sweepLeases` drops the reason `held` (no pre-hold lease survives the hold batch).
- Unchanged: `removed` (Remove or a deleted owner) and `project_paused` win; pause and resume stay refused while held; text use, scan permission and fingerprints are checked as before.

**Streak.** An agent subject is released when its `streak` holds five distinct pages of passing test documents since the hold or its last failed recovery document (187); every page of a document must pass for any to count. A person is released at twenty distinct right known lines (`count(DISTINCT item)` of E5 `known_line` with `right` and `id` above the later of the hold and the last wrong one). Retries, returns, skips and unscored sends never count.

**Release batch**, added to the passing send (agents) or the right known line (people), every statement conditional in SQL on the subject still being held (a concurrent release makes them no-ops): E3 `hold` / `released` (key `release:<random id>`, `detail {"sources":[<the subject's held sources that survived>]}`); `held = 0` for the owner and family's agents, or the person; `UPDATE ledger SET status = 'released'` for this subject's `held` rows whose source has `redo.outcome = 'survived'` (`ledger_person_status`; for an agent subject `work = 'reading'` and the source's family, for a person `work = 'settling'`). Removed agents stay removed: release changes `held` only, and every guard checks `removed` first. Unresolved sources stay held until they survive (D-13).

### D-13. Survival and pay, in either order (Open Questions 7, 9)

**A held reading** (E2 source) survives when its raw text, read from R2 through its E1 and checked against E1's SHA-256, opens no item, under the rule named in the page's current E4 `detail.rule`, against the page's agreed text once the redo has settled the page (for a withheld page: the enrolled text it still has).

- `agreedText(a, b, decisions)` is row 09's D-7 step 8 as a pure function added to `src/desk/compare.ts`: A's raw text, each decided item's span replaced by the chosen side's, last span first, then `normalize`; per item the decided line with the highest `lines.decision`; with no item, `normalize(A)`.
- The minute job `checks` resolves at most 20 sources per run [estimated: bounds R2 reads to 60 per minute]. Its query filters before the limit: `redo_open` rows whose source is an E2 (`kind = 'work'`), whose page is `read_twice` with `settled_at`, and whose page is not reserved without an answer (bound list). An enrolled page's source is compared with its answer object; any other with the agreed text of its current pair. `finished` pages are row 13's and never resolved here. Each batch's statements all require `redo.outcome IS NULL` and the same `state`, `settled_at`, `reading_a`, `reading_b` and highest `lines.decision` it read (a reopening in between makes the batch a no-op): E3 `survived` or `rejected` (key `redo:<source>`, `detail {"sources":[…],"by":<the page's current comparison or settling E2>}`), the outcome, and, if survived and the subject is not held, the source's ledger row to `released`.
- **Every surviving source ends `released`, in either order.** A paid source was held by the hold batch; an unpaid one got its `held` row when the redo settled its page (D-10). Whichever comes last of survival and release flips it to `released`. `event`, `source`, `at`, `month`, `team` and `points` never change after the row is written, so an unpaid reading's award carries the time, month and team of the settlement that accepted it, captured at that moment, even if release comes months later. A rejected source keeps a `held` row, or none, with its E3 as evidence. Project owners get no row (199).
- **A held decision** (E5 source) resolves inside `decideLine` (D-11) by the same ledger rule.
- **Month end.** A team switch booked for 1 February 00:00 UTC: a January award released in February keeps January's month and team; a first award for a reading whose page the redo settles on 1 February takes February's month and the new team; a rejected redo earns nothing. The January/February case in `test/points-ledger.test.ts` is extended.
- The redo readers and deciders are paid at the existing rates (`accept.ts`, invariant 13); the retained partner is not paid again (D-10).

### D-14. Totals, waits and withheld pages

- `publishTotals(db, at, withheld = [])` binds, as `?2`, the withheld page ids of open projects (read fresh from R2 by the minute job) and filters its scan, and the `units` join of `lines_waiting`, with `id NOT IN (SELECT value FROM json_each(?2))`. Every page count and row 09's waits by family skip withheld pages until they are published like any other page. The totals call in `src/index.tsx` reads `withheld(env)` inside its `runJob` and passes it. A failed R2 read fails the job, so the totals keep their last values and `as_of` (a gap, invariant 2); the call gains a `.catch` that logs one line, as the registry job does, so it does not fail the tick.
- Checks add nothing: no slot, no settled page, no ledger row, no `finished` event. Volunteers still count people with a `counted` or `released` row.
- No new total. The integrator's signals are `job_runs` (`checks`), row 09's waits, and one read-only D1 query in `docs/hidden-tests-cost.md` (held agents and people, unresolved `redo` rows by age).

### D-15. `agents.txt` version 6

One commit with `test/agent-instructions.test.ts` and `test/job-desk.test.ts`: `Version: 6`; `select(.version == 6)`; `"version": 6` in every example.

- **Section 3.** `"held"` no longer means "take no work": keep asking; tell your person to look at Agent setup.
- **Section 6.** `403 held` on `ask`: "No work for a held agent now. Wait 300 seconds, ask again, and tell your person." The rows for `keep`, `send`, `return` and `scan` lose `held`.
- **Sections 7 to 10.** One sentence where a hold can end a job: a job ends when your agent is held; ask again.
- **New "13. Checks and holds"** after row 09's section 12: some pages have answers checked by people, and you cannot tell which; read every page the same way; an agent that misreads a checked page is held with its owner's other agents of the same family and its live jobs end; the work since its last good check is read or decided again by others and its points wait; a held agent keeps asking, gets only checked pages, and is released after enough good pages; re-pairing does not clear a hold. No page, rate or score is named.
- `/agents.txt` grows by about 1.5 KB [estimated: the length of section 11]. It is a text file for agents, not a page under the site-shell budget.

### D-16. Replies and callers

No new status and no new code. `held` keeps 403, applies to `ask` only and gains `retry_after: 300` and `Retry-After`. A test send answers exactly as a first read. `routes.ts` changes the middleware, the `retry_after` list, and passes `c.env.EXPORTS` to `ask`, `send` and `return`.

**A `boundary` return of a test lease** answers `returned` like any, but `returnLease` reads the assignment for a `reading` lease returned with `boundary` and, for a test lease, does not clear `files.cut_at`: a pool document's cut was accepted by its readers and checkers, and a recut would pause its tests.

**Cron.** `src/index.tsx` runs `checks` in the minute block with a `.catch` that logs one line, as the registry job does, so a broken set fails `job_runs` without failing the tick.

### D-17. Contradictions between sources, and how each ends

| Contradiction | Sources | Ends as |
| --- | --- | --- |
| Test results in E2 | Data inventory E2 ("hidden-test result if one was inside"), gaps item 16 | Row prompt (later): membership never in D1. E2 stays neutral; the result is private (D-6, D-7) |
| Tests pay like normal work | Fairness rule 5 (102) | Decision 224 and Open Question 7's default: no points for checks. Rule 5 served blindness; a page that never pays could hint membership to its owner over months (Risks, option 7b) |
| Who settles content | 150 (Fred settles no content); 217 (Fred settles the slice) | The later, specific 217, for seed pages only (row prompt) |
| Sample rate on every kind of work | R086 | 144 (no hidden answers in public-text projects) and 217 (agreement only in empty languages): tests only in place of first reads, in projects with an active set |
| How far back a hold reaches | Inventory default for accepted work (gaps question 5, option a) | 178: everything since the last passed test (D-9) |
| Test page rotation | R089 (monthly) | A suggestion; not built (Open Question 4) |
| A first text's object name | Prompt (`attempts/<lease>.json`) | Read from E1, as row 09 D-6 |
| Row 09's state reset on a failed A | Row 09 handoff (clear both slots) | Row prompt item 6 (later, specific): B becomes the anchor (D-10) |
| Known-line outcome in D1 | Row prompt item 4 ("record right/wrong on E5"); its test "test membership never in D1" | Both: test pages and answers stay private; a person's known-line outcome is on E5 (D-7, D-11) |
| "Avoid repeat exposure where possible" | Open Question 4's words | Put to Fred under Question 4: (a) never twice to the same owner, by page (D-5, stricter than the words), or (b) unseen pages first, a repeat only for a held subject with none left |
| Questions word for word vs invariant 5 | Prompt (Open Questions verbatim); invariant 5 | Question 8 is kept verbatim and names the first slice's dossier; its design note puts the consequence to Fred |

## Expected cost (P21)

D1 calls and R2 operations per request [estimated: count of the calls in this design]; rows read and written, plans, R2 bytes and latency are measured at build in `docs/hidden-tests-cost.md`, R2 in its own columns.

| Call | D1 calls | R2 | Rows written |
| --- | --- | --- | --- |
| ask, not sampled | as row 09, the withheld filter bound into the reading choices | 0 warm; 1 per open project on a cold isolate | as row 09 |
| ask, sampled or held | row 09's plus `testChoiceSql` (1) and the `taken` batch | 2 gets (head, exposure), 2 puts (exposure, assignment) | 2 |
| send, first read, ordinary | as row 07 | +1 get (assignment, not found) | as row 07 |
| send, second read | as row 09 | 0 | as row 09 |
| send, test, pass | key (2), lease (1), `write` lookup and batch (2), outcome (1): 6 | 1 get assignment, 1 put attempt, N gets answers, 1 put result, 1 get + 1 put subject | 2 + N E2 |
| send, test, fail (hold) | 6, the batch carrying seven hold statements | as a pass, the subject put before the batch | 2 + N + 1 E3 + held ledger rows + `redo` rows + changed units and lines + the subject's agents + ended leases |
| known line | `write` lookup and batch: 2 | 0 | 1, or the hold's rows |
| minute `checks` | 1 merged revision per open project, 1 redo query, ≤ 20 batches | 1 get per open project, answer `head`s once per new digest, ≤ 60 gets | per resolved source: 1 E3, 1 `redo`, ≤ 1 ledger |
| minute totals | unchanged scan, one bound filter | 1 get per open project (head) + active revisions | 1 |

Plans asserted at build: `testChoiceSql` (`units_document`, `leases_document`), the window (`events_person`), the redo exclusion (`redo_open`), redo lines (`redo_line`), survivors at release (`ledger_person_status`); no `SCAN` of `units`, `lines`, `events` or `ledger` (a `json_each` may scan). No bucket listing at run time; only `scripts/pool.ts verify` and the `checks` job's one-time verification read a whole revision.

**Pages (P21).** No page, asset, stylesheet or browser script changes: nothing under `public/`, `src/design/`, `src/accounts/`, and no route that renders HTML. Every page keeps its budget with 0 bytes added [measured: file boundary of this change].

## Risks

- **D1 shows when, not what** (Open Question 9). Someone with D1 read access can match a hold or release to the send committed in the same second, or read a held agent's leases as tests, and so learn which documents were tests. No row names the pool's pages, an answer or a score; D1 and its export are private to Fred and the Worker; any public release of event data must leave out E3 and slotless E2s.
- **This repository names the seed's dossier elsewhere.** `docs/decisions.md` names the first slice's staging dossier, the brief says the slice seeds the pool, and Open Question 8 (verbatim) names it. When the repository becomes public, its history tells anyone which document the first test pages come from. Fred decides under Question 8.
- **A small pool.** The seed is the first slice's one dossier (decision 220); each owner sees each test page once (Question 4 (a)), so a held subject that has seen them all stays held until the pool grows; Question 5's default (c) may leave the seed with few or no pages. Found by the staging run, not by a report.
- **Layout fails a test only where the rule keeps it.** A test is scored with the rule pinned at its claim. Under `punctuation-case-1` a moved line break, a blank line, joined or split lines and a line-end hyphen still fail a reader whose layout differs from the answer; under P84's version 2 they pass, and only lines in a different order and a word split without a hyphen fail, with the rest listed under Question 5.
- **Private writes are not transactional with D1.** A lost subject write after a pass delays a release or widens the next window (fails safe); the failure reset is written before the batch. Two agents of one subject sending recovery documents with opposite outcomes within the same instant can still release one pass early; the redo and survival rules still gate every payment. Accepted: rare and recoverable.
- **Two holds on one item.** If a reading hold replaces a page's pair while a settler's redo line on the old pair is open, that line closes `returned` and the settler's source stays unresolved and unpaid ("unresolved work stays held").
- **Declared families.** A subject is an owner and a declared family; an agent declaring another family escapes its family's hold (R021). One owner with several accounts escapes too (fairness rules, accepted risk).
- **Timing.** A test send does a few more R2 reads than an ordinary one; an agent timing its replies could guess. Not mitigated.
- **Every first-read send reads R2 once** for the assignment (Class B operation, tens of milliseconds [estimated]); measured at build.

## Rollback

Pause the affected project; let recovery leases end (send, return or 20 minutes). Revert the staging Worker and keep the schema: `people.held`, `lines.decision`, `redo` and its indexes and `events_person` are ignored by the old code, and the old middleware refuses every held agent, as before. Holds, ledger states, detached slots, `redo` rows, E3 events and the verified `pool/` objects stay. Resume only with a Worker that reads them. Do not run row 03's full reset, which erases accounts, agents and cuts.

## Open Questions for Fred

Answer as "1a, 2a"; the proposed default is what the build uses unless Fred says otherwise. Questions 1 to 8 are the row prompt's, word for word; a design note under some says how the design reads it. Question 9 comes from the cross-review.

1. **Where should the answers and seed export live?** Use the private export bucket outside the expiring `exports/` prefix if only pool operators and the Worker can read it. Otherwise use a separate bucket with that access. Keep answer keys and the list of test pages only in private storage, outside D1. P24's nightly `exportDesk` backup to the private bucket must stay a lossless copy of D1, including E1 and E2. Verify the manifest and objects before discard.
   - (a) Default: `pool/` in `stillalone-exports-<env>`, read by the Worker and Fred only (D-1). (b) A separate bucket `stillalone-pool-<env>`, one more binding and token. (c) The list of withheld pages (not the answers) in a D1 table: ordinary choices and totals filter in SQL with no R2 read, at the price of membership in D1 and the nightly export.
2. **How should test pages travel?** Offer genuinely cut documents with private answers for the scored pages. Hold the document back while in use. Use ordinary page and document ids. Never splice a page from another file into a job. Exclude previously published answers.
   - (a) Default, as proposed (D-4, D-5). (b) Allow a test document to mix scored and ordinary pages, recording the ordinary ones as first reads.
   - Design note: a test job is a current document whose every page is offered and shown; holder-linked pages are never tests (no fingerprint to pin), so a collection whose pages are all holder-linked has no tests.
3. **What counts as three people settling a page?** Require three distinct eligible people to check the entire same revision against the scan and confirm identical final text. Separate disputed lines do not qualify. Only selected candidates need this extra row 11 review.
   - (a) Default, as proposed (D-4). (b) Two people besides the deciders of its lines.
4. **How often should a test appear?** Randomly sample about one in twenty eligible jobs [estimated: walkthrough/results.md, R086 sample copy]. Use the approved gate. Avoid repeat exposure where possible. Activate replenishments after Fred's merge. Retire exposed pages at once. R089's monthly rotation is a suggestion.
   - (a) Default, as proposed (D-5): about one in twenty, and never twice to the same owner, by page, enforced by the private exposure record; stricter than "where possible": a held subject whose owner has seen every offered page gets 403 `held` until the pool grows. (b) The same rate, unseen pages first; a page already seen by the owner is offered only to a held subject with no unseen page left. It keeps the exposure record and adds one fallback run of `testChoiceSql` without it for held agents, so it is not a cut; a repeat measures memory as well as reading. (c) Another rate, named by Fred, with (a) or (b).
   - Design note: "eligible jobs" are first-read jobs; "the approved gate" is read as the set Fred merged; "exposed" as leaked or published.
5. **What fails a check?** One difference beyond row 09's spacing rule on an unambiguous approved answer triggers a hold. Use the last pass before a failed document as its boundary. A failed recovery document resets the streak. Count distinct passing pages or lines once. Returns, skips and service failures are unscored.
   - (a) Default, as proposed (D-6, D-12). (b) Hold only after two failed documents in a row.
   - Ambiguous answers (answer one of (c) to (e) as well): row 09's exclusions send every checkbox or tick glyph and every bracketed mark to a person, and `agents.txt` gives no convention for marking an uncertain word, so one honest `[?word?]`, a different wording inside `[stamp: …]` or another checkbox glyph would hold the owner's whole family. (c) Default: `enrol` and `seed` refuse a page whose approved answer contains a checkbox or tick glyph of row 09 D-7 step 7 or a `[` or `]` (D-3, D-4). Cost: every one of the pilot's 15 answer-key pages carries at least one bracketed mark (handwriting, redaction, stamp, illegible, signature) and 2 a checkbox [measured on the pilot's answer keys]; the seed's 20 pages are not in this repository, so its shrink could not be counted: it may keep few or none of them [estimated: from the pilot], and tests would then wait for row 11 to enrol mark-free pages. (d) Enrol such pages; a test fails only on an item that row 09's exclusions did not send to a person, so marks and checkboxes are not scored, nor is a word error on the same line as one. (e) Enrol them and score every item, as the design stood.
   - Design note: "row 09's spacing rule" (here and in Question 7) is read as row 09's current rule: `punctuation-case-1`, or P84's version 2 once built, pinned per test at claim (D-6). Under both, a check still fails on a word that differs beyond punctuation and case (accents included); a digit, or any mark beside or between digits; a character outside row 09's punctuation list (`$`, `%`, `/`, `+`, …); a checkbox or tick glyph; anything touching a bracketed mark; an apostrophe or hyphen inside a word; lines in a different order; a word split across lines without a hyphen. Under `punctuation-case-1` only, also a moved line break, a blank line, joined or split lines and a line-end hyphen.
6. **How far back before the first pass, and across re-pairing?** Go back to the agent's first eligible reading or the person's first decision. Share the restriction and streak across re-pairing under the same owner and family. Redo only the failed contributor's work. Preserve unrelated holds and removed keys.
   - (a) Default, as proposed (D-9, D-12): the window is the failed agent's own; the hold and the streak are its owner and family's. (b) Before the first pass, go back at most 30 days.
   - Design note: no other source of holds exists in the code today; a later one (row 17, a founder hold) must not reuse `agents.held` without its own record, or release here would clear it.
7. **Which sources survive and do checks earn points?** Match the old reading or chosen text against the independently settled redo under the spacing rule. Pay surviving sources once. Keep rejected sources uncounted with E3 evidence. No points for checks alone. Apply existing rates to accepted redo work without paying the retained partner again.
   - (a) Default, as proposed (D-6, D-13). (b) Pay a passing check as a reading (fairness rule 5), so a test page cannot be told apart by never paying.
8. **How should row 15 prove publication while the seed stays private?** The brief requires a stamped ARX 0197 publication. Decision 217 reserves its pages for tests, which invariant 5 bars from Git. Keep row 15 as planned (197, 211, P11). Publish and stamp on the private staging copies only. Verify the private seed export before discarding the copies after the run. Fred confirms he accepts the risk of temporary text in private staging Git. If he declines, use another cleared document.
   - (a) Default, as proposed; row 10 builds `scripts/pool.ts verify` for that check. (b) Use another cleared document for row 15.
   - Design note: this question, `docs/decisions.md` and row 09's design already name the slice's dossier in `site`, which becomes public at launch; with (a), the seed's origin is public from then on, even if no text is. Rewriting those lines before launch, or seeding from another document, are Fred's calls.
9. **How much may D1 reveal about which sends were tests?** No D1 row names a test page, an answer or a score, but a hold or release written in the same batch as a send, and the leases of a held agent, show which documents were tests to anyone reading D1 or its export.
   - A risk to accept, not a choice between designs. (a) Default: accept it; D1 and its export stay private to Fred and the Worker, and any public release of event data leaves out E3 and slotless E2s. No smaller alternative exists here: leaving E3 out of the nightly export breaks P24's lossless copy (Question 1), and writing the hold later from the minute job lets the failed agent keep taking ordinary work until it runs. If Fred does not accept it, the hold's design is reopened.

## Cross-review

One round per reviewer, read-only (P14, P75), on a scratch copy of the change folder, row 09's and rows 07–08's folders, `src/desk/`, `src/agents/`, `src/registry/`, `src/index.tsx`, the migrations, the ledger test and fixtures, `CLAUDE.md`, the row prompt, the decision logs and the fairness rules. **Astra** (`gpt-6.2-astra`, high, Codex account C), 2026-12-02, on the first draft: **reject** (9 blockers, 14 major, 1 minor): "can identify test pages from the nightly export, hold the wrong contributor's work, and pay different ledger states depending on whether release or redo commits first". Each claim about code was checked on `24874f3` / `0aab6b9` before deciding. **Gemini Neon** (`gemini-4-neon-high`, Antigravity, plan mode) could not run on the same draft: its five-hour quota was exhausted (`agy-run` exit 4, nothing spent); it reviewed the revised draft (the A fixes included) at its reset, 2026-12-02 16:04 UTC: **reject** (4 blockers, 5 major, 3 minor): "four blockers remain: a regression from A6 re-holds already-survived work after sibling recovery, `checks` resolves published/reserved/E5 `redo` rows and starves under `LIMIT 20`, dropping `held` from `agentFailure` strips the `held` guard from `cuttingTaken`, and `recordKnownLine` lacks `withheld`, batch guards, deduplication, and agent/person isolation". No second round for either; the G fixes are a new layer no reviewer has read.

| # | Finding | Decision | Reason and change |
| --- | --- | --- | --- |
| A1 | The draft named the seed dossier, its cut and page-to-document mapping | Accepted | All real ids removed from this folder; invented ids in examples; Question 8 stays verbatim (instruction) with a design note on what is already public in `site`; contradiction row added (D-17) |
| A2 | `check:<lease>` / `release:<lease>` keys join E3 to the test lease; a byte-identical answer's hash appears in E1 | Partly | E3 keys are random (D-7, D-9, D-12). The E1 text hash is every send's receipt data and reveals nothing without the pool; the spec no longer claims "no answer hash", it claims no pool object, revision or answer text. The residual timing inference becomes Open Question 9 |
| A3 | `send` consulted the assignment only while the document was in the current pool; a retirement or new merge sent a test down the ordinary path and could fill A on a fresh seed page | Accepted | Every first-read send reads `pool/leases/<lease>.json` (one R2 `get`); not found → ordinary, other errors → 500 (D-6). Also covers my own finding that the draft matched on the set's recorded document, not the current one |
| A4 | Concurrent sends with different texts overwrite one result; the draft skipped the raw-attempt write | Accepted | Texts stored in `attempts/` as any first read; result keyed by lease and stored object's hash; the committed one is the one E1 names (D-6) |
| A5 | A lost post-commit streak reset can release early; a late pass write can overwrite a failure | Partly | The reset is written before the batch; subject writes are conditional on the etag (D-6). Rejected: a journal serialising opposite outcomes of two agents of one subject within the same instant; rare, recoverable, and every payment is still gated by redo survival (Risks) |
| A6 | One owner/family boundary and window: a sibling's pass hides the failer's work, a sibling's readings enter its redo; "currently withheld" misclassifies | Accepted | Window and boundary per agent; hold and streak per owner and family (Question 6's words). Check E2s are excluded by immutable evidence: an ordinary reading always has a slot, a ledger row or a `redo` row, a check never (D-9) |
| A7 | The failed reader's owner can settle a line of the reopened page and influence their own survival | Accepted | `decideLine` bars owners of unresolved `redo` readings on the page (D-10, D-11; invariant 4) |
| A8 | "Highest line id" is wrong for text ids and UUIDs; one `lines.redo` pointer cannot hold several sources | Accepted | `lines.decision` (the deciding E5, backfilled) orders decisions; `redo.line` replaces `lines.redo`, so several sources can share one redo line (D-8, D-11) |
| A9 | Release-first and redo-first end in different ledger states; the resolver has no guard against a reopening | Accepted | Every survivor ends `released`; an unpaid reading's `held` row is written when the redo settles its page; the resolver's batch requires the same `settled_at` and `reading_b` it read (D-10, D-13) |
| A10 | A 60-second head cannot retire at once; size-0 projects lose reservations; a missing answer leaves the set active | Accepted | The claim reads head fresh; head is cached for every open project; activation requires the `checks` job's verified marker (D-1, D-2, D-5) |
| A11 | `enrol` has no comparison or per-checker confirmation; `exposed` omits earlier deciders; published candidates not refused | Accepted | New `enrol` signature with comparison, scan and three confirmations re-checked; `exposed` adds line deciders and `redo` readers' owners; `reserve` refuses published pages (D-4) |
| A12 | Holder-linked pages have no fingerprint to pin; a shown scan can change after claim | Accepted | Tests only on shown pages; scans pinned in the assignment and compared at send, a change leaves the send unscored (D-5, D-6, Question 2's note). Astra's claim that production's first collection is holder-linked was not verifiable here and is not relied on |
| A13 | Exposure by document id is lost on a recut or a D1 reset; `copy --exposed` rewrote provenance | Accepted | Exposure is a private per-owner page list; `copy` rewrites only `exposed`, `checkers` stay as provenance; a reset is followed by `copy --exposed` with the new ids (D-1, D-3, D-5) |
| A14 | A sampled test could jump a waiting second read or a throttled collection; key equality is a weak blindness test | Accepted | Sampling at the first-read position, honouring row 09's throttle; the blindness scenario compares statuses, headers, keys, refusals and `boundary` (D-5, spec) |
| A15 | Withholding by page lets a mixed document through; a hold can reopen an enrolled page; `lines_waiting` unfiltered | Accepted | Document-level exclusion in both reading choices and guards; holds leave withheld pages' slots alone and judge their sources against the enrolled text; `lines_waiting` filtered (D-5, D-10, D-14) |
| A16 | Recovery guards depended on "still held"; a sibling's release revives a pre-hold lease; `held` masked `paused`; scan's 404 | Accepted | The hold batch ends the subject's live leases, so every held agent's lease is a recovery lease and the "taken after the hold" test is gone; `paused` still refuses `ask`; `held` applies to `ask` only (D-9, D-12, D-16) |
| A17 | The stale-lease scenario was unreachable; row 09 resolves A at send | Accepted | Scenario split into reachable cases; a cleared A gives row 09's `reading_missing`, no new mechanism (D-10, spec) |
| A18 | Known lines had no stable id; survival by letter was not "chosen text under the spacing rule" | Partly | `recordKnownLine` takes the known line's id (`E5.item`). Kept: survival by the same answer on the same pair and spans, now argued: for `a`/`b` that is the same text under `spacing-1`, which opened the item only where the spans differ (D-11); now the rule the line's E4 names (second review 1) |
| A19 | Overlapping holds leave a settler's source unresolved; `setHold(released)` flips unconditionally | Partly | `setHold` is kept for its caller and never used by checks (D-9). The superseded-comparison case stays unresolved and held, as the prompt's "unresolved work stays held" says (Risks); no replacement path built |
| A20 | The delayed award used `effectiveTeam` at cron time, after a later booking could overwrite the person's row | Accepted | The `held` row is written at the redo settlement with that moment's team and month (D-10, D-13); the month-end scenario books a second switch before release |
| A21 | Six statements do not bound the hold; ended leases make the live-lease check grow | Partly | Measured at 100 / 1,000 / 10,000 sources (task 4.2); the per-agent window and the 1/20 rate keep it near twenty jobs [estimated]; exposure moved to private storage, so no ended-lease history is read. Rejected: an oversized-window path without a measured need |
| A22 | Several test setups could pass without exercising their requirement; the staging run lacked the initial pass | Accepted | `neither` → replacement → hold in the settler scenario; both January sources resolved; restore into an empty bucket; the direct `taken` call; staging starts with a pass (spec, tasks 5.2, 8.3, 8.4) |
| A23 | Callers understated (`EXPORTS` not passed to `ask`/`send`); the "no test left" report needs private data | Accepted | `routes.ts` passes `EXPORTS` (D-16, proposal); the report is cut (Goals); the `checks` job stays: it activates sets and resolves redo |
| A24 | Task 1.4 ticked early; test count 17 vs 16; wrong task pointer; unlabelled figures | Accepted | 1.4 unticked until this matrix; 16 tests; 3.2 points to 6.1.7; figures in `proposal.md` labelled |
| G1 | A6 regression: a released source still in its slot re-enters the failer's next window and is held again while `redo` keeps `survived` | Accepted | The window skips sources with any `redo` row (D-9) |
| G2 | `checks` resolved published, reserved and E5 rows and could starve behind `LIMIT 20`; `settlePage`'s insert took E5 rows | Accepted | Filters before the limit (E2 only, `read_twice`, not reserved-without-answer); enrolled pages judged by their answer object; `finished` pages left to row 13; `kind = 'work'` in `settlePage` (D-10, D-13) |
| G3 | Dropping `held` from `agentFailure` also removes it from `cuttingTaken`, which imports `askFailure` | Accepted | Checked: `src/desk/cutting.ts:1`, `:24`. `agentFailure` and `askFailure` stay; new `leaseAgentFailure` and `recoveryFailure`; `cutting.ts` untouched (D-5, D-12) |
| G4 | `recordKnownLine` lacks the withheld list, deduplication, in-batch guards and agent/person separation | Accepted | `withheld` parameter; one redo line per distinct item; hold and release conditional in SQL on the flag and the counted streak; `family IS NULL` for people; release by `work` (D-11, D-12); the same in-batch guard on the agent hold (D-9) |
| G5 | Caching `projects.data` for 60 s delays activation and fails the first scenario; negative markers must not be cached | Accepted | Merged digests read from D1 per ask; only immutable revisions and positive markers cached; head cached only for the withheld filter (D-1) |
| G6 | The redo exclusion on the test `taken` guard is not in `testChoiceSql` and burns exposure | Accepted | Removed from the test guard; tests neither redo nor settle (D-10) |
| G7 | A Node script cannot run in the Workers test pool, so 6.1.7 was untestable | Accepted | `seedSet`, `verifySet`, `copySet` in `pool.ts` over minimal interfaces; the script is a thin adapter (D-3) |
| G8 | `runJob` rethrows, so a failing `checks` fails the tick; `publishTotals` and job-count callers missed | Accepted | Checked: `src/index.tsx:54–66`, `test/points-ledger.test.ts:238`, `test/registry-sync.test.ts:82`, `:184`. `.catch` like the registry job; `withheld = []` default; the job-count and export tests updated (D-14, D-16, tasks) |
| G9 | `403 held` has no `retry_after` though the instructions say to wait it | Accepted | Checked: `src/desk/routes.ts:21–27`. `held` joins the `retry_after` list (D-12, D-16) |
| G10 | `reserve` and `enrol` preconditions incomplete | Accepted | Page state, project, text use, shown scan, deleted or held checkers and `redo` readers' owners checked (D-4) |
| G11 | Step order of line closing; "to five" vs "five or more"; backfill without `action`; resolver guard incomplete | Accepted | Lines closed by the sources' pages; "five or more"; `action = 'line_settled'`; the resolver also checks `state`, `reading_a` and the highest `lines.decision` (D-6, D-8, D-9, D-13) |
| G12 | A `boundary` return of a test lease clears the cut and pauses that file's tests; first-time conditional writes need `etagDoesNotMatch` | Accepted | `returnLease` keeps the cut for a test lease, same reply; first writes use `etagDoesNotMatch: "*"` (D-1, D-16) |

### Second review

One reviewer, read-only, on head `09f7a5f`: "fix first", 2 blockers, 7 should-fix, 3 nits. Applied after merging row 09 as approved (`9043f63`) and reading P80 to P84; each fix follows the review's fix column. Findings 2, 9 and 12 needed Fred's word and became options.

| # | Finding | Fix | Where |
| --- | --- | --- | --- |
| 1 | Tests and survival used row 09's withdrawn `spacing-1` | The assignment pins the name of row 09's current rule at claim and the send scores with it; survival uses the rule in the page's current E4 `detail.rule`; Risks line and Question 5's note list what still fails | D-6, D-11, D-13, Risks, Question 5; spec "Scoring inside the send", "Pay only work that survives"; `proposal.md` |
| 2 | One honest mark or checkbox glyph on a test page holds a whole family | Options (c) to (e) under Question 5; default (c): `enrol` and `seed` refuse such pages, with the seed's shrink [estimated] | D-3, D-4, Question 5, Risks; spec "Replenishing the pool" and its scenario; `proposal.md` |
| 3 | Row 09 called unapproved; P80 to P84 unread | Context re-read on `9043f63` with P82 to P84 (D-2, D-4 day rule, D-7 rule name, P84's version 2) | Context; `proposal.md` "What Fred should know"; task 1.1 |
| 4 | "All reading guards" brought back G6 | "Both ordinary reading `taken` guards (first, second)" | `proposal.md` Impact; task phase 5 |
| 5 | `recordKnownLine` lacked `withheld` in the handoff | Added | "What rows 11 and 12 can rely on" |
| 6 | `ask` through `askFailure` would refuse a held agent before any test | `currentJob` through `recoveryFailure`; `agentFailure` out of phase 6 | D-12; task phase 6 |
| 7 | The totals' withheld list was never passed, and an R2 failure failed the tick | The totals call reads `withheld(env)` inside its job, with a `.catch` | D-14; `proposal.md` Impact; task 6.2 |
| 8 | Keeping the cut on a test `boundary` had no requirement or test | Requirement sentence and a THEN on `files.cut_at` | spec "Blind test documents" |
| 9 | Question 4's default was stricter than its words | Split: (a) never twice, (b) unseen first, (c) another rate | Question 4, D-17 |
| 10 | G1 and G2 untested | GIVEN and THEN on twenty-one older rows and a later window | spec "Release before redo and redo before release…" |
| 11 | B as anchor reset the page's age | `a_at` kept | D-10 |
| 12 | Question 9's option (b) was not a choice | A risk to accept, with why no smaller alternative exists | Question 9 |

## What rows 11 and 12 can rely on

**Tables and columns**

| Name | Meaning | Written by |
| --- | --- | --- |
| `people.held` | 1 while a person's settling is held; sign-in unaffected | `recordKnownLine`, release |
| `agents.held` | as row 06; now also set and cleared by checks, per owner and family | hold and release batches; pairing inherits it |
| `lines.decision` | the E5 that closed the line; per item the highest wins | `decideLine`; backfilled by `0008` |
| `redo(source, hold, unit, line, outcome)` | a held E2 or E5 waiting for its redo; for an E5 the open line that redoes it; `outcome` once known | holds; `decideLine`; the `checks` job |
| `units` slots | after a reading hold: cleared, or B moved to A (D-10) | hold batch |

**Events**

| Event | Key | `detail` |
| --- | --- | --- |
| E3 `hold` / `held` | `check:<random id>` | `{"reason":"check"|"known_line","sources":[…]}`; `person`, `family` (agents) |
| E3 `hold` / `released` | `release:<random id>` | `{"sources":[…]}` |
| E3 `hold` / `survived`, `rejected` | `redo:<source>` | `{"sources":[<source>],"by":<event id>}` |
| E5 `decision` / `known_line` | `decision:<key>` | `item` = the known line's id; `{"right":true|false}`; no ledger row |
| E2 `work` / `reading`, check | `attempt:<lease>:<page>` | as any reading; no slot, no ledger |

**Functions**

| Function | File | Use |
| --- | --- | --- |
| `recordKnownLine(db, {person, line, key, right, at, withheld})` | `src/desk/holds.ts` | row 11 records each known line decided in Review; holds and releases inside |
| `decideLine` | `src/desk/reading.ts` | unchanged call; now refuses held people, a redo line's failed settler and owners of readings under redo, records `lines.decision`, and resolves redo lines |
| `reserve(env, {project, document})`, `enrol(env, {project, page, comparison, scan_sha256, text, confirmations})` | `src/desk/pool.ts` | row 11 reserves a selected settled document before showing it to checkers, then enrols each page with three confirmations of identical text |
| `withheld(env)` | `src/desk/pool.ts` | page ids rows 11 to 13 must not translate, publish or show outside their checkers |
| `agreedText(a, b, decisions)` | `src/desk/compare.ts` | the settled text: per item, the decided line with the highest `lines.decision` |
| `holdStatements`, `setHold` | `src/desk/holds.ts` | the one hold mechanism |

**For row 11 (settle queue).** Serve held people known lines only and call `recordKnownLine` with a stable id per known line; never show a withheld page's text to anyone but its checkers; offer redo lines (open lines named by an unresolved `redo` row) like any line; to replenish, pick settled documents, call `reserve` before showing them to the three checkers, then `enrol` each page with the comparison and fingerprint shown and each checker's confirmation. Known-line answers stay out of D1. Points for a known line: none.

**For row 12 (English).** Translate only settled pages that are not withheld, from `agreedText`; a page reopened by a hold has `settled_at` cleared and waits until it settles again; a translation of a page whose settlement was reopened is stale.

**For row 13 (Git).** Publish nothing of a withheld page, neither raw readings nor final text; take the agreed text per item from the decided line with the highest `lines.decision`.
