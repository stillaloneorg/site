## Context

Row 10 lets Fred hold an owner's agents of one family by hand and keeps a private export of the pages he settled. It follows decision P92 (Fred, "160c": only Fred holds, by hand; no automatic hold, no automatic redo) and P96 (Fred, "164b"): "build now only the hold Fred places and lifts by hand and the private export of the seed pages; hidden tests (blind test documents, withheld pages, scores) wait for the measurement after the first slice run." The tests half of `e0b1099` is therefore not designed here.

The earlier draft (`66463c0`) held automatically on any open item. The hold-rate measurement, made on the pilot data outside this repository, found that the four main readers opened zero items on 0 of 47 real page-readings, about 5 to 15 items per page being normal, and that no tolerance separated good from bad readings [measured: `06-pilot/digitisation/settle-exp/hold-rate/REPORT.md`].

It extends rows 03, 06 and 09 and rebuilds none of them. Facts were read on `main` at `0a7a5d6` and on row 09 as approved, merged into `feat/add-reading-pipeline` at `9043f63`. Nothing is archived yet (P61).

**Row 09 is approved (P82, P84), not built.** This design uses:

| Row 09 | What row 10 uses |
| --- | --- |
| D-6 | raw texts in `attempts/<lease>-<SHA-256>.json` in `SCANS`, named in E1 `submitted` `detail.texts`, hashes in `detail.pages` |
| D-7 | `compare`, `normalize` and the rule name in E4 `detail.rule` (`punctuation-case-1`); its step 7.1 exclusion test, exported by row 09's build (D-2) |
| D-7 step 8 | the agreed text, used by the seed (D-2) |
| D-8 | `lines` spans and `comparison`; E4 `a`, `b`; a `neither` replacement copies the spans |

| Fact on `main` | Where | Consequence here |
| --- | --- | --- |
| `agents.held` (0/1), separate from `agents.state`; pairing sets it when any agent of the same owner and family is held, removed agents included; `agentByKey` reports `removed` before `held`; the desk middleware refuses every call of a held agent with 403 `held`; `sweepLeases` ends its live leases with E1 `returned` reason `held` (a lease already past its expiry ends `expired`); pause and resume are refused while held; Agent setup shows "Held". Nothing in the code sets it today. | `migrations/0004_agent_pairing.sql`, `src/agents/keys.ts:12-13`, `src/agents/routes.tsx:178-180`, `src/desk/routes.ts:34`, `src/desk/leases.ts:186-190` | Fred's hold sets this flag (D-7); every desk effect already exists and is tested |
| `setHold` writes E3 and flips `ledger.status` by source; its only caller is a test. | `src/desk/holds.ts` | Not used: Fred's hold changes no ledger row (D-7) |
| E5 `decision` / `line_settled`: `person` is the decider, `item` the line, `detail {"answer","replacement_line"}`. | `src/desk/reading.ts` (`decideLine`) | The seed reads each line's choice and decider from E5 (D-2) |
| `exportDesk` copies D1 tables to `exports/<date>/` in `EXPORTS`; the lifecycle rule covers `exports/` only [measured: P33]. | `src/desk/export.ts`, `wrangler.jsonc` | The seed lives under `pool/` in `EXPORTS` (164.1a) |

**What this folder does not say.** It names no real page, document or text of the seed, nor the dossier the seed comes from. Every id below is invented (invariant 5).

## Goals / Non-Goals

Goals: a hold Fred places and lifts by hand with the desk behaviour rows 06 and 07 already define; a private, versioned export of every settled page Fred names, holding everything a later test design or benchmark could use.

Non-goals: hidden tests of any kind (blind test documents, withheld pages, activation of a set, scores, test instructions in `agents.txt`), which wait for the measurement after the first slice run (P96); any automatic hold, redo, release or change to pay (P92); spot-scoring itself (a later measurement on first-slice data, required before the tests change is proposed); a hold of a person's settling; settle page (11), English (12), publication (13).

## Decisions

D-3 to D-6 and D-9 were the tests half of `e0b1099`; the others keep their numbers.

### D-1. Private storage (164.1a)

All under `pool/` in the environment's `EXPORTS` bucket, outside the expiring `exports/` prefix. The Worker never reads or writes it; only `scripts/pool.ts` does, with Fred's R2 token.

| Object | Content | Written by |
| --- | --- | --- |
| `pool/<project>/pages/<sha256>.json` | one page record (D-2), canonical JSON, named by the SHA-256 of its bytes | `seed`, `copy` |
| `pool/<project>/sets/<digest>.json` | one **revision**, immutable, named by the SHA-256 of its bytes | `seed`, `copy` |

A revision is canonical JSON (keys sorted, no spaces, pages sorted by id); ids invented:

```json
{"project":"sample","language":"pt","files":["sample/f1"],"pages":[
  {"page":"sample/f1/p003","record":"<sha256 of the page record>"}]}
```

- `language` is the project file's (`projects.data` `$.language`, validated by the registry). `files` are the files named to `seed`; `pages` are their settled pages.
- A later seed of more files is a new revision; nothing is overwritten or deleted.

### D-2. Seed, verify and copy (164.2a, 164.5)

Three functions in `src/desk/pool.ts`, `seedSet`, `verifySet` and `copySet`, take a minimal query interface and minimal bucket interfaces (`get`, `head`, `put`), so the Workers tests call them with the local bindings. `scripts/pool.ts` is a thin Node adapter over `wrangler d1 execute --remote --json` and the R2 S3 API, run like `scripts/load-scans.ts`. It never prints page text.

- `seed <env> <project> <file>…`: for each page of the named files, reads from D1 the unit, its two E2s, their E1 `submitted` events, its E4 and its lines with their E5 decisions; reads both raw texts from `SCANS` and checks each SHA-256 against E1; builds the settled text with row 09's step 8; writes one record per page and a new revision, and prints digest and size. It skips a page that is not settled (`settled_at` empty) and prints how many it skipped; a later run writes a new revision. It refuses a page whose raw text is missing or does not match, or whose E4 `detail.rule` differs from the `rule` of the imported `compare.ts`, so a record never mixes two rules. It exports the settled pages of any file named on the command line, so it works however 164.5 is answered. For the first slice the decider is Fred (217).
- `verify <env> <project> <digest>`: reads the revision and every record back, checks each SHA-256, the count and the canonical form; prints `pages`, `digest`, `ok`.
- `copy <env> <project> <digest> --to <bucket>`: copies the revision and its records byte for byte into `pool/<project>/` of another bucket and verifies them there; the digest is unchanged. Person and agent ids stay those of the source environment: a record is history, and mapping people across environments belongs to the tests change. Needed to keep the seed, made on staging, in production's private bucket, since staging resources are disposable; it runs with a token Fred gives at that time that can write the target bucket.

**What a record stores** (164.2a: "save privately everything that can be useful in the future to create a new version of the benchmark fine tuning our tests weights"); ids and texts invented:

```json
{"page":"sample/f1/p003","file":"sample/f1","document":"sample/f1/d001",
 "scan_use":"shown","scan_sha256":"<64 hex or null>","rule":"punctuation-case-1","settled_at":1764000000,
 "text":"<settled text>",
 "readings":[
  {"slot":"a","event":101,"agent":"<agent id>","owner":"<person id>","family":"claude","model":"<model>","effort":"high","at":1763990000,"sha256":"<hex>","text":"<raw text>"},
  {"slot":"b","event":140,"agent":"<agent id>","owner":"<person id>","family":"gpt","model":"<model>","effort":"medium","at":1763995000,"sha256":"<hex>","text":"<raw text>"}],
 "lines":[
  {"line":"<id>","a":[28,29],"b":[27,28],"kind":"mark","status":"returned","answer":"neither","decider":"<person id>","at":1763999000,"replacement":"<id>"},
  {"line":"<id>","a":[28,29],"b":[27,28],"kind":"mark","status":"decided","answer":"b","decider":"<person id>","at":1763999500,"replacement":null}]}
```

- **Who differed and how.** Every line is one item row 09 opened between reading A and reading B, with its UTF-8 byte spans into the two raw texts (`a`, `b`). `kind` is, in this order: `same` when the two spans are byte-equal (possible only in row 09's line-pair fallback, which opens every line pair); `checkbox` or `mark`, the clause of row 09 D-7 step 7.1 that kept it for a person, applied to both spans in their raw texts; else `text` (any other item). A finer kind is recomputed later from the stored texts and spans. The step 7.1 test is imported from `compare.ts` (task 3.2 exports it if row 09's build did not); the settled text is row 09's step 8 splice, written in `pool.ts` with row 09's `normalize`.
- **Decisions.** Each line's status, the answer (`a`, `b`, `neither`), the decider and time from its E5, and the replacement line a `neither` opened. A page with no item has `"lines":[]`.
- **Readers.** Each E2's agent, owner, family, model, effort and time; `effort` is null where the E2 has none (row 07's staging readings).
- **Scan.** `scan_sha256` is `units.scan_sha256` at export, null for a page without a shown scan.
- **Not stored:** the scan image (it stays in `SCANS` under its fingerprint), scores of any kind, and anything about tests.
- **Size** about 12 KB per page [estimated: a 3 KB page in row 09 D-7 step 9, so about 3 KB settled text and 6 KB for two raw texts, about 10 lines of 200 bytes, about 1 KB of fields], at most about 200 KB with 64 KB texts [estimated: row 07's limit]; a 50-page seed about 600 KB and one revision of about 2 KB. Measured at build (task 5.2).

### D-7. A hold placed and lifted by Fred

`node scripts/pool.ts hold <env> --owner <person id> --family <family> --note "<text>"` and `release <env> --owner … --family …` are run by **Fred** with his Cloudflare token for that environment (P92: "only by Fred by hand"). Each sends one `wrangler d1 execute --remote --file` with two statements, every value (including `at`) inlined by the builder function in `pool.ts`, both idempotent and order-safe, keyed on the subject's latest manual hold event:

1. `INSERT INTO events (at, kind, action, idem_key, person, family, detail) SELECT ?, 'hold', <'held' | 'released'>, 'manual:<command id>', <owner>, <family>, json_object('reason','manual','note',<text>,'sources',json('[]'))` only when no event has that key, and an agent row of that owner and family exists (removed included) and the subject's latest E3 with `detail.reason = 'manual'` is not already that action (for a release: is `held`).
2. `UPDATE agents SET held = COALESCE((<latest manual E3 of the subject, by event id>.action = 'held'), 0) WHERE owner = ? AND family = ?`, so a release before any hold changes nothing.

The script draws a command id, prints it before running, and a retry after a lost response passes it back with `--retry <id>`; because no event is written twice under one key and the flag is set from the latest event, a retry or a partial run repairs the flag without a second event, and an old command replayed after a release changes nothing (Astra reviews B5 and rev10d). A hold of a subject with no agent row is refused (pairing inherits only from an existing agent, `src/agents/routes.tsx:180`). Owner and family are validated against their patterns (family one of row 06's six); the note is at most 200 characters, single quotes doubled, no control characters; it goes to D1 and the nightly export, so it carries no personal data or secret. The script reads back the flag and the event and prints both.

**What the held agents get** (all existing, rows 06 and 07): 403 `held` on every desk call (a removed agent still gets `removed`); their live leases ended by the minute sweep with E1 `returned` reason `held`, or `expired` if already past expiry; pause and resume refused; "Held" on Agent setup; a new agent paired by the same owner in that family is held from pairing. Release clears `held` only; a removed agent stays removed.

**Readings and points:** untouched (P92: no change to pay). A held agent's reading still in a slot goes through row 09's comparison and is paid when its page settles, which needs an independent reader's agreement or a person's decision; paid points stay `counted`. This supersedes row 09's hand-off sentence that row 10 detaches a held unpaid reading, and closes the row 03 carry note as intended behaviour.

### D-8. What D1 holds

- **Never in D1 or the nightly export:** a record, a revision, a `pool/` object name or a seed digest. The seed only reads D1.
- **Fred's holds** are E3 events like any hold.

## Why the tests wait

The pilot's good readers opened about 5 to 15 items per real page, mostly marks and conventions, and a reading with one injected error scored like its clean version [measured: hold-rate report]; per-agent counts on a 20-page seed would be anecdotes. Spot-scoring (counting only spots a person confirmed) on first-slice data is the measurement required before the tests change is proposed (P92, P96); the records of D-2 hold what it needs.

## Answers (P96, P97)

- **164b:** build now only the hold and the private seed export; tests wait for the measurement after the first slice run.
- **164.1a:** private material lives under `pool/` in the environment's exports bucket, outside the expiring prefix (D-1).
- **164.2a**, with Fred's order to keep privately everything useful for a later benchmark or test weights: scores do not touch row 09's pair table; the seed keeps the settled text, both raw readings with model, effort and family, each line decision with its kind, the scan fingerprint and the rule (D-2).
- **164.7b:** tests for collections that may not show their scans are designed later.
- **164.5d (P97):** see the Open Question.

### Decided for the later tests change

Recorded so they are not asked again; nothing is built for them here.

- **164.3a:** about one test in twenty first reads, never the same document twice to one owner.
- **164.4a:** test readings earn no points, said plainly in `agents.txt`.
- **164.6a:** the private database may show which pages were tests.

## Expected cost (P21)

[estimated: count of the calls in this design]; measured at build (task 5.2).

| Call | D1 | R2 | D1 rows written |
| --- | --- | --- | --- |
| any Worker request or job | unchanged | unchanged | unchanged |
| `seed` (operator) | a few queries per file | 1 `SCANS` get per distinct `attempts/` object; 1 put per page record and 1 per revision | 0 |
| `verify`, `copy` (operator) | 0 | 1 get per object; `copy` also 1 put per object in the target | 0 |
| `hold`, `release` (operator) | one file of two statements | 0 | 1 E3 + the owner's agents of that family |

**Pages (P21).** No page, asset, stylesheet, browser script or Worker route changes: every page keeps its budget with 0 bytes added [measured: file boundary of this change].

## Risks

- **Seed pages in a repository.** Under P97 the first slice publishes on private staging copies, the seed is exported privately and the copies are discarded. Whether "discarded" deletes the staging archive repository or only empties it (its history would keep the pages) is owed before the slice run (P97); invariant 5 binds once those pages become test pages.
- **The scan image is not in the record.** A later benchmark needs `SCANS` to keep the image under its fingerprint; copying images is not asked for.
- **Ids are the source environment's.** A record copied to production names staging people and agents.
- **A stale retry.** `--retry` is for a lost response; a retry of a command that wrote nothing, run after a later release, places the hold again, and Fred releases again [accepted: rare, recoverable, Fred-only].
- **Declared families.** A hold is per owner and declared family; an agent declaring another family escapes it (R021), as before.

## Rollback

Revert the change: no Worker behaviour, schema or page changed. The `pool/` objects and any hold Fred placed stay, and the Worker honours `agents.held` as before; Fred runs `release` before the revert if a hold should end.

## Open Questions for Fred

1. **(164.5) How does the first slice publish while its pages become the seed?** Deferred by P97 ("164.5d"): decided after the first slice run, together with the tests design; until then the plan of D216 and D217 is built (publish on the private staging copies, export the seed privately, discard the copies). Owed before the slice run: whether "discarded" deletes the staging archive repository or only empties it. The seed export reads only D1 and `SCANS`, so it works under any answer.

## Findings of the reviews

The reviews of `66463c0`, `db2ade7` and `d76e589` are in `design.md` at `e0b1099`. What this cut keeps from them: the hold's command id, `--retry`, the latest-event flag and the agent-row check (Astra B5 and rev10d); seed functions over minimal interfaces (G7); no real ids (A1).

**Of this cut (`da671e5`).** Astra (`gpt-6.2-astra`, high, account c, read-only; `RF/rev10e-astra.out.md`): fix first, 5 blockers, 3 should-fix, 1 nit. Fable (read-only subagent; `RF/rev10e-fable.out.md`): fix first, 1 blocker, 6 should-fix, 8 nits. One fix round; its changes are unreviewed.

| Finding | Decision | Change |
| --- | --- | --- |
| Astra B2, Fable S3: the flag is NULL when a release comes before any hold | Accepted | `COALESCE(…, 0)`, latest by event id; scenario step (D-7) |
| Astra B3, Fable S6: row 09 does not promise the step 7.1 export; step 8 splice | Accepted | Task 3.2 adds the export if row 09 did not; `pool.ts` writes the splice (D-2) |
| Astra B4, Fable nit: effort and scan fingerprint can be absent | Accepted | Null, said in D-2 and the spec |
| Astra B5: the line-pair fallback opens identical line pairs | Accepted | Kind `same` for byte-equal spans (D-2) |
| Fable S4, S5: rule mix; `text` too narrow | Accepted | Refuse a page whose E4 rule differs; `text` is any other item (D-2) |
| Astra S1, Fable S2: one unsettled page blocks a file | Accepted | `seed` skips and counts unsettled pages; whole-file rule cut |
| Astra S1, Fable S1: cut `copy` | Refused | Fred's brief keeps it: the seed is made on staging, whose resources are disposable, and `copy` keeps it in production's private bucket; the token is given when it runs (D-2) |
| Astra B1: a stale `--retry` after a release re-holds | Refused as blocker | Rare, recoverable and Fred-only; Risks |
| Fable B1: `language` has no source | Refused as blocker | It is `projects.data` `$.language`, now named (D-1) |
| Astra S2: P97's disposal check missing from the hand-off | Accepted | Task 6.4 |
| Astra S3: the measurement as an unchecked task | Accepted | A note after the tasks |
| Nits: task 7.2; `collection`; inlined values; row 09 line 243; a 20-page example | Accepted | Fixed |
| Nits: `"sources":[]`; the capability name | Refused | D-7 stays as designed; the tests change extends `hidden-tests` (proposal) |

## What rows 09, 11 and 12 can rely on

**Provided:**

| Name | File | Use |
| --- | --- | --- |
| `agents.held` set and cleared by Fred's script | row 06 column | as before: a held agent takes no work |
| E3 `hold` / `held`, `released`, key `manual:<id>` | `events` | `person` = owner, `family`, `detail {"reason":"manual","note","sources":[]}` |
| `scripts/pool.ts seed`, `verify`, `copy` | `scripts/pool.ts` | row 11's or row 15's staging run exports the private seed after Fred settles the slice (P97) |

**Not provided any more:** `withheld(env)` and every test name of `e0b1099` (test documents, the withheld filter, `test_set` activation, scores); until the tests change, no page is withheld from ordinary work, settling, translation or publication. Also not provided (cut in `66463c0`): `recordKnownLine`, `people.held`, a person's hold, `reserve`, `enrol`, redo, `lines.decision`, `decideLine` guards, automatic release, pay of surviving work.

**Lines of row 09's design (`openspec/changes/add-reading-pipeline/design.md` at `9043f63`) to rewrite in its build:**

- Line 71: "except when row 10 empties a slot" → row 10 never empties a slot.
- Line 168: `same_owner` and `same_family` are reachable "when records change under a live lease (a row 10 redo, a hand fix)" → only by a hand fix.
- Line 243: "even after row 10 empties a slot" → drop the clause.
- Line 348: "Row 10's redo or row 13's repair re-reads A" → row 13's repair, or a hand fix by the integrator on Fred's word before row 13 exists; until then the page waits and shows in row 09's waits.
- Line 475 (hand-off to row 10): "A held, unpaid A must leave its slot before its page settles … Row 10 owns that act" → superseded by P92 (D-7): a held agent's slotted reading stays and is paid if its page settles.
- New: `compare.ts` exports its step 7.1 exclusion test, taking a raw text and a span and giving `checkbox`, `mark` or none, for the seed's `kind` (D-2); if row 09's build does not, row 10's task 3.2 adds the export.

**Lines of the row 11 prompt (`12-plan/11-prompt-add-settle-queue.md`) to rewrite:**

- Line 14: reads row 10 items 2 and 4–9 and Questions 3, 7, 8 → this design's D-2, D-7 and Open Question (P97).
- Line 23: "Row 10 owns detaching an unpaid slot, redo and release" → row 10 owns no slot detaching, no redo and no automatic release; a hold and its release are Fred's, by hand (D-7).
- Line 31: "Under 178 and 187 failed work goes back and only surviving work can be paid upon release" → suspended for launch by P92.
- Line 37: "Exclude reserved tests from ordinary offers" → drop; nothing is withheld until the tests change.
- Line 43: "Compose row 10's check with its guarded write batch" → no check exists; `decideLine` is unchanged by row 10.
- Line 44 (item 6, known lines, redo, check-only pay, reserved pool candidates): drop.
- Line 45: "Withhold reserved pages even after settlement" → drop.
- Line 61 (Question 6, three people for the pool): drop.
- Lines 88, 89, 90 (a failed check returning work, recovery lines, three confirmations): drop. Line 80 keeps only pair and rights changes, since people are not held.
- Line 99: "Row 10 hands the private seed export to this run" stands (`scripts/pool.ts seed`, `verify`); "Fred decides row 10 Question 8" → decided by P97.

**Lines of the row 12 prompt (`12-plan/12-prompt-add-translation-pipeline.md`) to rewrite:**

- Line 16: reads row 10 items 2, 5–9 and Question 8 on reserved pages and redo → this design's Open Question (P97) only.
- Line 26: "Row 10 owns redo and release" → no redo and no automatic release at launch.
- Line 38: "Recheck … reserved tests" → drop; nothing is withheld until the tests change.
- Line 58 (Question 2): "One row 10 hold covers all of a person's decisions. A held person cannot decide bilingual flags." → no person hold exists at launch.
- Line 72: "reserved page" → drop from the scenario. Line 82: "a hold bar a direct decision POST" → drop the hold.
- Line 93: "row 10 Question 8's approved private-slice handling" → P97; "Keep reserved pages out of ordinary offers" → drop; "seed answers out of reports" stands.
