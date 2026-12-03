## Context

Row 09 gives each page a blind second reading. It extends rows 03, 05, 06, 07 and 08 and rebuilds none of them. The facts below were read on `main` at `24874f3` (rows 01 to 08 and the audit fixes of PR 30). Nothing is archived yet (P61), so the contracts of earlier rows are their `openspec/changes/<id>/` folders and the code. Each fact the row prompt asked me to check was checked on disk; where it differed, the disk wins and the row says so.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `ask` runs `cuttingChoiceSql`, then `queueChoiceSql`; the first-read `taken` statement stores `{"expires_at", "pages": {"<unit>": "<scan_use>"}}` and no kind; `leases.kind` defaults to `reading`. | `src/desk/leases.ts` (`ask`), `src/desk/cutting.ts`, `migrations/0006_document_cutting.sql` | A second-read choice runs between them (D-4). A lease, E1 or reply without a pass stays a first read (D-3). |
| `currentJob` returns `document` only when `kind === "reading"`, and treats every other kind as a file job (`file`, `flagged`). | `src/desk/leases.ts` (`currentJob`) | A second-read reply, including on `lease_held`, needs `document`: the test becomes `kind === "cutting"` (D-3). |
| A first send stores `[{page, text, sha256}]` in one private object `attempts/<lease id>-<SHA-256 of the object>.json` (named after its content since the audit fixes; row 07's staging send may carry the older name). E1 `submitted` (`<lease>:ended`) holds the name in `detail.texts` and each page's text SHA-256 in `detail.pages`. | `src/desk/leases.ts` (`send`) | A's text is found by reading the name from E1, never by rebuilding it (D-6). The prompt's `attempts/<lease>.json` is the older name; the later audit fix wins. |
| E2 `work` / `reading`, key `attempt:<lease>:<page>`, holds person (owner), agent, family, model, team, `detail = {"result"}`; no effort. `units.reading_a` points to it and the state becomes `read_once`. A first reading opens no line, E4 or ledger row. | `src/desk/reading.ts` (`readingStatements`) | Effort is added to E2 `detail` at submit (Answer 1). The page's A side is copied to new `units` columns for the choice and the totals (D-1). |
| `readingStatements(db, {…, comparison: {reading, lines: string[]}})` checks `reading_a = comparison.reading`, an empty B slot and different owners; fills `reading_b`, sets `waiting`, writes E4 `items` / `compared` (key `comparison:<page>:<attempt>`, `n` = line count), inserts `lines` and runs its private `settlePage`. No family test. `recordReading` wraps it; `send` composes it into the lease batch. | `src/desk/reading.ts` | The slot guard gains the family test (157 makes it mandatory). `lines` becomes a list of items with spans (D-8). Nothing calls the comparison path from the desk yet. |
| `settlePage` writes one `reading` ledger row per non-project owner of the two E2s, with `effectiveTeam` and the month at the accepting event, and sets `read_twice` and `settled_at` once no line is open. `ledger` is `UNIQUE (source, work, unit)`. | `src/desk/reading.ts`, `src/desk/accept.ts`, `migrations/0001_desk.sql` | Pay needs no new code (D-9). |
| `lines(id, unit, status, opened_at, closed_at)`; `decideLine` bars either reader's owner; `a` or `b` closes the line `decided`; `neither` closes it `returned` and opens a replacement `crypto.randomUUID()` on the same unit, then checks settlement. | `migrations/0001_desk.sql`, `src/desk/reading.ts` (`decideLine`) | A line has no offsets and no collection. D-8 adds both; the replacement copies them. A queue id is not a passage id (row 08 D-2). |
| `agents.owner`, `family`, `model`, `effort` exist. Family is fixed (`409 family_fixed`); model and effort change through `POST /agents/me`. Families are one of `claude`, `gpt`, `gemini`, `grok`, `muse`, `other`; model and effort are trimmed text without control characters, at most 60 and 20 characters. | `src/agents/routes.tsx`, `src/agents/pairing.ts` | The pair is matched on the model and effort recorded with A's reading, not the agent's current ones (D-2). |
| `sendOutcome` names `slot_taken` when any sent page has `reading_a` set. | `src/desk/leases.ts` | It checks the B slot for a second read and names `same_owner` and `same_family` (D-6). |
| `returnLease` accepts `boundary` only when `kind === "reading"` and clears `files.cut_at`; `sendCut` ends only `l.kind = 'reading'` leases on retired documents. | `src/desk/leases.ts`, `src/desk/cutting.ts` | Both widen to every kind but `cutting` (D-10). |
| `publishTotals` computes every total in one scan of `units` filtered by `text_use <> 'held'`; `pages_read_twice` already counts `waiting`; `lines_waiting` counts open lines on pages not held. `readTotals` returns `null` for any missing value. | `src/desk/totals.ts` | Waits by family join the same scan, from `units` columns, with no join (D-12). |
| `fooFighter()` in `test/desk-fixtures.ts` gives every agent family `claude`; `second()` and `waiting()` fill B from the same family. | `test/desk-fixtures.ts` | With the family guard those positive fixtures fail. The fixture takes a family; `secondReader` uses `gpt`; one negative case keeps two `claude` readers. |
| Row 07's staging send: Claude Code on the project account read all 20 pages of ARX 0197 in one send (receipts 13 to 32, version 3) [measured: `docs/job-desk-cost.md`]. Row 08's staging cut placed them in `d001` to `d004` (pages 1, 2, 3–17, 18–20; receipt 35) [measured: `14-panel/prompts/review-fixes/stg08-cut.out.md`]. All 20 pages are `read_once` with E2s that carry no effort. | staging runs | The staging second read is Codex on the test account, through the unmeasured path (D-4); the project agent can never fill B on pages its own account read. |
| `agents.txt` is version 4, 16,372 bytes [measured: `wc -c src/agents/agents.txt`]. Its pairing command selects `.version == 4`. | `src/agents/agents.txt` | Version 5 (D-13). |
| Workers Paid is confirmed [measured: row 03 design, dashboard check 2026-12-01]. | `openspec/changes/add-event-log-and-records/design.md` | The server-side comparison runs inside the send's CPU allowance; its bound is in D-7. |

**The pair table (prompt: verify axes, ordering, coverage, revision).** Decision 157 names `11-benchmark/build/scoreboard-latest/pairs-high.md`; Fred's Answer 1 (b) takes its source, `pairs.json` in the same folder, at every measured effort. Checked on 2026-12-02:

- **Axes.** "Wrong together" (`mean_over_run_pairs.both_wrong_same` in `pairs.json`: both readers write the same wrong word, so a second read cannot catch it) and "sent to a person" (`disagree`: the readers disagree), means over the 9 run-1..3 × run-1..3 combinations, words compared loosely, on real pages with an answer key [measured: `pairs.json`, `pairs-high.md`].
- **Ordering.** Ascending by "wrong together": across families, 0.0081 (Opus 5.5 high or medium + Astra 6.2 high) to 0.0453 (Luna 6 high + Grok low) [measured: `pairs.json`]. The ranking here uses that axis; "sent to a person" is not used.
- **Coverage.** `pairs.json` holds 528 pairs: 435 among 30 project rows (10 models × low, medium, high), 297 of them across families and 138 within one, which 157 rules out, each over 18 documents, 9,263 word positions and 9 run pairs, plus 93 pairs involving three `smoke` rows of one document [measured: `pairs.json`]. The 297 cross-family pairs have 150 distinct rates, so ties are common. Each Claude or GPT key has 18 cross-family partners, each Grok or Muse key 27 [measured: `pairs.json`]. `pairs-high.md` is the 45 high-effort rows of the same file (33 across families), equal to `pairs.json` to the printed precision [measured: comparison script, 2026-12-02].
- **Revision.** Neither file carries a revision or digest. `pairs.json` was written 2026-12-02 08:23, 240,502 bytes, SHA-256 `6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38`; `pairs-high.md` is dated 2026-11-30, SHA-256 `56467f648cfc42b7c483f231ff5ee1b0ef17537f73461e8fe31206703616ed63` [measured: `shasum -a 256`, `wc -c`]. The copy pins the `pairs.json` digest (Answer 1). Its Grok row has run 3 at 37 of 42 documents [measured: `pairs-high.md` header].
- **Missing ranks.** No Gemini row and no `other` row, so a Gemini or `other` agent is always unmeasured. No effort other than low, medium and high (an agent declaring `default`, `xhigh` or `max` is unmeasured). Grok's row is the unversioned id `grok`. Decision 157 itself calls the table preliminary: the answer key was adjudicated by Opus, which likely favours Claude readers, and Fred's B2 audit is the independent check (decision 157).

Planning sources read: `12-plan/README.md`, `00-brief.md`, `plan-final.md` (rows 09 to 13, "Note for the integrators"), the row 07 and 08 prompts; `data-inventory/sources.md` (E1, E2, E4, E5, R3, R4, R7, F-02, F-03, F-10, F-11, F-12), `freshness.md`, `gaps.md`, `figures.md`; `walkthrough/results.md` (R021, R054, R067, R073, R083, R084, R087, R088, R113); `14-panel/decisoes.md` P1 to P77; `INTEGRACAO.md` (queue suggestion, row 03 review carry notes); `comum-executoras.md` (Performance); `08-brainstorm/decisions-2026-11-28.md` (58, 85, 93, 95, 102, 125, 157, 178, 182, 187, 199, 200, 202, 205, 212, 217, 224) and `points-badges-site/settled.md` (fairness rules 1 and 4); `11-benchmark/build/scoreboard-latest/pairs-high.md` and `pairs.json`; `06-pilot/digitisation/pilot-results.md`, `followup-results.md` (section A), `settle-exp/REPORT.md` ("Document replay") and `settle-exp/linebreaks/REPORT.md`; `14-panel/prompts/review-fixes/stg08-cut.out.md`; for the answers, `14-panel/decisoes.md` P81 and P82.

## Goals / Non-Goals

Goals: every readable page of a cut document gets a second reading from an agent of another owner and another family, without seeing the first; each caller is offered its best measured pair first, and a page that has waited a day goes first to anyone eligible for it; the two texts are compared on the server by a fixed rule that settles spacing and, outside numbers, marks and checkboxes, punctuation and case, and the safe kinds of layout-only difference (P84); a page that agrees settles and pays at once, other differences open lines anchored to A's lines with exact spans into both raw texts; first reads slow down when lines pile up; the integrator sees how long pages wait by family.

Non-goals (owned elsewhere): agents settling lines (item 122, P70, P75, its own later row); the hidden test pool, holds, redo and release (10); the settle page and the order people see (11); English (12); Git, `file.yaml`, published texts and audit (13); rate limits, a desk-wide pause and pair reports (17); queue choice on screen (23); opening collections (29).

Left out to keep the change small: a `pairs` table in D1 (the ranked copy lives in code, D-2); a separate queue table (indexes on `units` serve the choice, D-4); holding work for a better partner (rejected, Answer 2); a stored per-page "who can read this" report (the waits by family, the day-old count and one read-only integrator query show a fallback that found nobody, D-12); storing the agreed text (it is derived from the raw pair, the rule and the decisions, D-7); a time window for the mean wait (all time, D-12); a check that a declared family matches the model (declared, not verified, R021); settling lines in another order or a word split at a line end without a hyphen (P84), and the pilot's rules R2 and R3 (Answer 4); skipping the cutting choice for volunteers' agents (one indexed query, row 08's behaviour; not this row's).

## Decisions

### D-1. Migration `0007_reading_pipeline.sql`

```sql
ALTER TABLE units ADD COLUMN a_family TEXT;   -- family of the reading in reading_a
ALTER TABLE units ADD COLUMN a_pair TEXT;     -- json_array(model, effort) of that reading; NULL when effort was not recorded
ALTER TABLE units ADD COLUMN a_at INTEGER;    -- time of that reading (E2 at)
ALTER TABLE units ADD COLUMN b_family TEXT;   -- family of the reading in reading_b
ALTER TABLE units ADD COLUMN b_wait INTEGER;  -- seconds from a_at to the reading in reading_b
ALTER TABLE lines ADD COLUMN collection TEXT;
ALTER TABLE lines ADD COLUMN comparison INTEGER; -- id of the E4 `compared` event that opened the item
ALTER TABLE lines ADD COLUMN a_start INTEGER; -- UTF-8 byte offsets into A's raw text
ALTER TABLE lines ADD COLUMN a_end INTEGER;
ALTER TABLE lines ADD COLUMN b_start INTEGER; -- UTF-8 byte offsets into B's raw text
ALTER TABLE lines ADD COLUMN b_end INTEGER;

CREATE INDEX units_second_pair ON units(collection, a_pair, a_at, id) WHERE state = 'read_once';
CREATE INDEX units_second_family ON units(collection, a_family, a_at, id) WHERE state = 'read_once';
CREATE INDEX lines_open_collection ON lines(collection, unit) WHERE status = 'open';

-- The backfill, repeatable: it fills only empty columns.
UPDATE units SET a_family = e.family, a_at = e.at FROM events e
  WHERE e.id = units.reading_a AND units.a_family IS NULL;
UPDATE units SET b_family = e.family, b_wait = e.at - units.a_at FROM events e
  WHERE e.id = units.reading_b AND units.b_family IS NULL;
UPDATE lines SET collection = u.collection FROM units u
  WHERE u.id = lines.unit AND lines.collection IS NULL;
```

- The `units` columns copy immutable facts of the E2s in `reading_a` and `reading_b`; they are written in the same statement that fills the slot (D-6, D-9) and never change after, except when row 10 empties a slot (see "What rows 10, 11 and 12 can rely on"). `a_pair` is `CASE WHEN effort IS NOT NULL THEN json_array(model, effort) END`. A page's collection never changes (a recut changes only `document`), so `lines.collection` is safe to copy.
- Existing E2s carry no effort, so the backfill leaves `a_pair` `NULL` and those pages take the unmeasured path (Answer 1). On staging that is the 20 pages of ARX 0197. Lines opened before `0007` have no comparison or spans (none exist outside tests: no caller opened lines before this row).
- **Rollout.** An old Worker still serving after `0007` (or after a rollback) can fill an A slot without these columns, and such a page would be invisible to the second choice. The three backfill statements of `0007` are therefore repeatable and are re-run by hand (`wrangler d1 execute`, copied from the migration; no new file) after the new Worker serves and after any roll-forward [cross-review A11]; the staging check is `SELECT count(*) FROM units WHERE reading_a IS NOT NULL AND a_family IS NULL` = 0.
- No `CHECK` on new columns and no table rebuild: `units` and `lines` keep their rows.
- The nightly export reads `SELECT *`, so the new columns travel with no change to `export.ts` or its round-trip test (the prompt asks for that only when a table is added).

### D-2. The pair table: a pinned ranked copy in code (Answer 1)

- `src/desk/pairs.ts` holds the 297 cross-family pairs of `pairs.json` among its 30 `project/<model>/<effort>` rows, at low, medium and high effort (Answer 1 (b); full SHA-256 `6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38`, written in a header comment), each as `[model a, effort a, model b, effort b, rate]` with `rate` = `mean_over_run_pairs.both_wrong_same` exactly as the file writes it [measured: `pairs.json`]. Model ids are the file's (`claude-opus-5-5`, `gpt-6.2-astra`, `grok`, `muse-wonder-full-1.0`, …) and efforts its `low`, `medium`, `high`. Each model has a family (`claude-*` → `claude`, `gpt-*` → `gpt`, `grok` → `grok`, `muse-*` → `muse`). Same-family pairs (138) and the 93 pairs with a `smoke` row are left out (157; `smoke` is one document). A refresh is a reviewed pull request that replaces the rows, the fixture and the digest; nothing is fetched at run time.
- A **pair key** is `json_array(model, effort)` in SQL and `JSON.stringify([model, effort])` in TypeScript; model and effort contain no control characters, so both produce the same string. A test asserts this for every key in the table, and that the table equals the cross-family project pairs of `test/fixtures/pairs.json`, a byte-for-byte copy of the source whose SHA-256 is the header's (240,502 bytes of figures and model ids [measured]; parsed by the test, filtered to `project/` rows of different families, compared pair by pair and rate by rate).
- `partners(model, effort)` returns the measured partners of other families at every effort, lowest rate first, as `[{k, r}]`. Equal rates are equal ranks; the choice breaks the tie oldest first.
- Matching is exact: the A side is A's E2 model and effort at submit time, the caller side is the caller's current model and effort. Anything else (another effort string, a model id the table lacks, a model id with a suffix the tool adds, an old E2 without effort) is **unmeasured**.
- `projectWinners(aKey, projectAgents)` returns the pair keys among the project's registered agents (not removed, owner not deleted, held or paused included) that have the lowest rate with `aKey` in another family; every project agent on a winning key qualifies, so tied and parallel agents all qualify [cross-review A4, G6]. A held or paused winner does not promote the runner-up: the page waits and shows in the waits (D-12). It runs only when the caller is a project agent.

Sample ranks, rates as fractions [measured: `pairs.json`]: Astra 6.2 high's partners begin Opus 5.5 high and Opus 5.5 medium (0.0081, tied), Opus 5.5 low (0.0085), Sonnet 5.5 low and medium (0.0086). Opus 5.5 medium's, the benchmark's top row, begin Astra 6.2 high (0.0081), Astra 6.2 low (0.0110), Sol 6.2 medium (0.0114). Grok high's begin Astra 6.2 high (0.0104), Astra 6.2 low (0.0119), Fable 5.2 high and Sol 6.2 medium (0.0138); Opus 5.5 high is 0.0142.

### D-3. A second-read job: kind `second_reading`

- `leases.kind`, E1 `taken` `detail.kind` and the reply's `kind` take the new value `second_reading`. A lease, E1 or reply without a pass stays what row 07 wrote: `reading` is a first read, and an E1 `taken` with no `kind` is a first read. No old row is rewritten (invariant 12).
- The reply, `201 leased`, has the shape of a first read: lease, expiry, `kind`, `document`, project, language, and per page `page`, `holder_page` and either `scan` and `scan_sha256` or `holder_link`. Nothing about A: no text, no hash, no object name, no line count, no reader.
- `currentJob` returns `document` for every kind but `cutting`, so `lease_held` repeats a second-read job as a document. Its page filter is the first read's (still readable).
- Same limits as row 07: 20 minutes, kept every 5, at most 2 hours, one live lease per agent of any kind, the minute sweep, Remove and paused projects end it.

### D-4. Choosing a second read (Answer 2)

**Queue order.** For every caller `ask` runs: the cutting choice (project agents, row 08 D-4), then the second-read choice, then the first-read choice (P57: second reads before first reads; row 08: cutting first). A named project limits all three. Within the second-read choice the order is R113's, with Fred's day rule (Answer 2): the named project filters, then a page that has waited a day goes first, oldest first; before a day, the pair rule, then oldest first.

**Eligible page.** A unit `f` in an open collection with `state = 'read_once'` and `reading_a` set, readable (`text_use = 'publish'` and shown, or holder-linked with a stored link), its file cut, its document with no live lease and not returned by this agent with `unreadable`, `out_of_time`, `other` or `boundary`, and no readable `read_once` page of the same document read first by the caller's owner or the caller's family (so the caller qualifies for every page the job would carry, Answer 3). A's owner is E2's `person`; A's family is `units.a_family`.

**Overdue page.** An eligible page whose A was sent at least a day before the ask: `a_at <= now − 86400`, with `now` the ask's time and the clock starting at A's passing send. The same threshold is the project fallback's.

**Ranking.**

1. **A volunteer's agent** (owner without `people.project`), three statements, each run only after the one before found nothing:
   1. **Overdue first**: the oldest overdue page of any family other than the caller's, measured or not (Fred: "ideally we're always clearing the oldest first").
   2. **Best measured pair**: its measured partners (Answer 1: at every measured effort), lowest rate first, then oldest A first.
   3. **Oldest**: the oldest eligible page of any other family, measured or not [cross-review A5: this walk runs only after a measured miss].
   An unmeasured caller (a Gemini agent, an unknown effort) skips step 2. No eligible volunteer is turned away (157).
2. **A project agent** (decisions 58, 199): only documents in which **every** readable `read_once` page is overdue and has an A key whose `projectWinners` include this agent's key [cross-review A3, G7: no page rides along on another page's eligibility], oldest first (every such page is overdue, so the day rule orders them; the rate does not). A document with any unmeasured, younger or other-winner page is not offered to project agents: it waits for volunteers and shows in the waits (D-12).
3. "Oldest" is the lowest `a_at`, then the lowest unit id (the brief's "oldest passing A send, then stable page id") [cross-review A7, G2]. A send passes one `at` to every page's `readingStatements`, so all pages of one send share `a_at`. The job is the document of the chosen page; for a volunteer, its other waiting pages ride along whatever their age.
4. Rejected (Answer 2): holding work for one polling interval for a better-ranked partner.

Worked cases, with rates from `pairs.json` [measured]; every A is by another owner and nothing is overdue unless stated:

- Waiting: page X, A by Opus 5.5 high, sent 10:00; page Y, A by Sonnet 5.5 high, sent 09:00; page V, A by Opus 5.5 medium, sent 09:30; page Z, A by an Opus agent that declared effort `default`, sent 08:00. A volunteer's Astra 6.2 high asks: rates Opus high and Opus medium 0.0081 (tied), Sonnet high 0.0092, Z unmeasured. It gets V (tie, older), then X, then Y, then Z.
- A volunteer's Gemini agent asks: no measured partner; it gets Z, the oldest of the other families.
- The next morning Z has waited a day and X has not been read: Astra 6.2 high asks and gets Z before X, although X is its best measured pair.
- Page W, A by a volunteer's Grok high, waiting 26 hours; the project has Claude Code on Opus 5.5 high and Codex on Astra 6.2 high. Rates with Grok high: Astra high 0.0104, Opus high 0.0142. The winner is Astra; only Codex is offered W. Had A been the project's own Codex, no project agent could fill B (same owner).

**The choice, two statements, three calls** (`secondChoiceSql` and `secondFallbackSql`, in `src/desk/leases.ts` next to `queueChoiceSql`):

```sql
-- secondChoiceSql (measured):
-- ?1 now  ?2 named project or NULL  ?3 caller  ?4 caller's owner  ?5 caller's family
-- ?6 ranked keys [{"k": <pair key>, "r": <rate>}]; for a project agent every "r" is 0, so the order is oldest first
-- ?7 latest a_at allowed: ?1 for a volunteer (step 2), ?1 − 86400 for a project agent
SELECT u.collection, u.document
FROM projects p JOIN json_each(?6) k
JOIN units u ON u.id = (SELECT f.id FROM units f
  WHERE f.collection = p.id AND f.state = 'read_once' AND f.a_pair = k.value ->> '$.k'
    AND f.a_at <= ?7 AND <waiting f>
  ORDER BY f.a_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
ORDER BY k.value ->> '$.r', u.a_at, u.id LIMIT 1

-- secondFallbackSql (volunteers only): the same with json_each(?6) over the other
-- families, f.a_family = k.value, and ORDER BY u.a_at, u.id. Called twice:
-- step 1 (overdue) with ?7 = ?1 − 86400, and step 3 (oldest, after a measured miss) with ?7 = ?1.
```

`<waiting f>` is: readable; `EXISTS (files c WHERE c.id = f.file AND c.cut_at IS NOT NULL)`; no live lease on `f.document` (`leases_document`); no return of `f.document` by `?3` with the four reasons (`leases_document`, event key); and `NOT EXISTS (SELECT 1 FROM units g JOIN events ga ON ga.id = g.reading_a WHERE g.document = f.document AND g.state = 'read_once' AND <readable g> AND (ga.person = ?4 OR g.a_family = ?5))` (`units_document`, primary key). For a project agent, `?6` holds only the keys whose winners include the caller, and `<waiting f>` adds `NOT EXISTS` a readable `read_once` page `g` of `f.document` with `g.a_at > ?7` or `g.a_pair` not in `?6`. Each correlated subquery seeks `units_second_pair` or `units_second_family` on `(collection, key)` with `a_at` as a range, and reads in `(a_at, id)` order. For the overdue call the range `a_at <= ?1 − 86400` ends each seek at the first page younger than a day, so with no overdue page it reads one index row per collection and family. Seeks per ask: open collections × 5 families for the overdue call, then open collections × ranked keys, at most 27 keys per caller (a Grok or Muse caller at any effort; 18 for a Claude or GPT caller) [measured: `pairs.json`], plus, on a miss, open collections × 5 families. The caller's family, model, effort, owner and project mark come from the read `currentJob` already makes (it gains those columns); a project agent's `ask` adds one read of the project's registered agents (a handful of rows) for `projectWinners`.

**Cost bound.** A candidate page that fails `<waiting f>` (its document leased, returned by this caller, uncut, or barred by owner or family) is stepped over, one index row and a few primary-key probes each. A backlog of such pages in one collection and key is walked on each ask; the build measures D1 rows read on an all-ineligible backlog of 100 and 1,000 pages and records it in `docs/reading-pipeline-cost.md` (task 4.1.5) [cross-review A5]. The plans of all three calls (the fallback statement explained once with each `?7`) are asserted to search `units_second_pair` or `units_second_family` and to contain no `SCAN` of `units`, `lines` or `events` (a subquery co-routine or `json_each` may scan) [cross-review G3].

**Taking.** The first-read `taken` statement gains a pass: for `second_reading` its `pages` CTE selects the document's readable `read_once` pages in a cut file and counts those whose A `person` is the caller's owner or whose `a_family` is the caller's family, and, for a project agent, those with `a_at > ?7` or an `a_pair` outside the bound keys; the key is `NULL` unless that count is zero and the rest of row 07's guard holds (agent active and not held, owner not deleted, project open, no live lease for agent or document, not returned by this agent). The lease row gets `kind = 'second_reading'`; E1 `detail` is `{"kind":"second_reading","expires_at":…,"pages":{…}}`. The rank among volunteers is queue policy and stays in the choice; the guard re-checks what protects invariants 3 and 4, fairness rule 1, 157 and the project fallback (owner, family, age and winner for project agents, cut, readable, leases). A lost race refuses the batch and `ask` chooses again, as row 07 D-4.

### D-5. Which pages travel after a recut (Answer 3)

A second-read job is one current document and carries every readable `read_once` page of it, one atomic send (P57). After a recut a document can hold pages in every state and first readings from different sends, owners and families:

- `not_started` pages go to a first read; `waiting`, `read_twice` and `finished` pages keep their filled slots and are not offered.
- The caller must qualify for every B page (D-4); if one A shares its owner or family, the document is not offered to it. If no single eligible agent qualifies for all, the document waits and its pages show in the waits by A's family (D-12). Splitting a document into separate jobs is rejected: a job is a whole document (P57).
- A first read and a second read of one document never run at once: a document has at most one live lease.

### D-6. The blind send

`POST /desk/send` on a `second_reading` lease reads `pages` exactly as a first read (row 07 D-5 steps 1 to 4: lease, ownership, ending, format, fingerprints, 64 KB per text). Then:

1. **Resolve A, one read.** For each offered page: `units.reading_a`, the E2 key `attempt:<A lease>:<page>`, the A lease id parsed from it (lease ids hold no `:`), E1 `<A lease>:ended` with action `submitted`, its `detail.texts` (object name) and `detail.pages` entry for the page (A's text SHA-256). Pages of one B lease can come from several A sends after a recut. A page whose `reading_a` is empty or whose E1 is not found answers `409 reading_missing`.
2. **Fetch A, grouped.** One R2 `get` per distinct object; parse; for each page take its entry and check `SHA-256(text)` equals E1's hash. A missing object, text that is not JSON, an array whose entries are not `{page, text, sha256}` strings, a missing or repeated entry for the page, or a different hash answers `409 reading_missing` with `page`, writes nothing and stores nothing [cross-review A13, G10]. Parsing is caught inside the send, so no exception message (which could quote the text) reaches the error handler or a log; the desk writes no log line for it (invariant 6: Workers Logs exclude `/desk/*`). Missing or damaged A leaves B unaccepted (Risks).
3. **Compare** each page with D-7: `compare(aText, bText)` returns the open items with their spans, and apart the items settled with B's span (D-7 step 7.5), which are not stored; items settled with A's text are not returned.
4. **Store B's texts** in `attempts/<lease id>-<SHA-256>.json`, as a first read.
5. **One batch**, `write(db, "lease", "<lease>:ended", …)`: E1 `submitted` with `{texts, pages}` under row 07's guard (lease live and this agent's, agent not removed or held, project open, permissions and fingerprints unchanged); the lease end; then per page `readingStatements(db, {page, attempt: "<lease>:<page>", agent, result: "passed_checks", at, comparison: {reading: <A's E2 id read in step 1>, items}})`, with one `at` for every page of the send. `items` is `Item[]`, `Item = {a_start, a_end, b_start, b_end}` in item order; `readingStatements` names the lines `<lease>:<page>:<n>` and writes their collection and E4 id. The shared slot guard requires `reading_a` equal to that id, `reading_b` empty, A's owner different from the caller's owner and `a_family` different from the caller's family. All pages commit or none.
6. **Outcome.** `sendOutcome` reads back once, as today. For a `second_reading` lease the per-page checks become: B slot filled or `reading_a` no longer the id of step 1 → `409 slot_taken`; A's owner equals the caller's → `409 same_owner`; A's family equals the caller's → `409 same_family`; each with `page`. `scan_changed`, `lease_expired`, `project_paused`, `held`, `removed`, `not_your_lease` keep their meaning. A send on a lease that ended `submitted` answers the first receipts when every text SHA-256 equals E1's, and `400 bad_submission` (`text`) otherwise, before any R2 read (row 07 D-5 step 3). "Same body" means the same page texts, as in row 07: a retry that changes only an echoed fingerprint also gets the first receipts [cross-review A20]. The reply is row 07's: `{"status":"received","lease":…,"receipts":[{page, receipt}]}`, with no line count.

**Holder links in the send guard.** Row 07's `changedPage` checks `text_use`, `scan_use` and a shown page's fingerprint, but not that a holder-linked page still has its stored link, so a page whose link was removed during the lease could still be sent. The guard and its read-back add `OR (u.scan_use = 'holder_link' AND u.holder_url IS NULL)`, answered `scan_changed`, for both reading kinds [cross-review A18; one predicate, no new status].

`same_owner` and `same_family` are reachable only when records change under a live lease (a row 10 redo, a hand fix): the taken guard already refuses both. They exist so the read-back names the guard that failed instead of a database error (row 07 D-7). Agent's action for each: return the job and ask again.

Exclusions (invariant 3, decision 182): no offer, repeated ask, scan, receipt, retry reply or refusal carries A's text, its hash, its object name, a diff or a line count. B's scans and holder links are served as for a first read. Raw texts stay in private R2 until row 13 (P57).

### D-7. The comparison rule `layout-2` (Answer 4, P84)

`src/desk/compare.ts`, a pure function of the two raw texts, with its rule name recorded in E4 so row 13 can re-run it from Git. Fred's Answer 4 (b) settles horizontal spacing, line edges and, by the pilot's rule R1, differences only in punctuation or case, taking A's text, and the exclusions of step 7 keep checkboxes, marks, numbers and word-inner apostrophes and hyphens with a person (P81, P82; the line-break measurement's "Outside this question"). Version 2 of the rule, `layout-2` (P84, "148a"), also settles the safe kinds of layout-only difference the line-break measurement found (step 7.5): a blank line on one side only, lines joined or split, and a line break moved past words, keeping A's lines; and a word hyphenated across a line end on one side, keeping the hyphenated side. Lines in another order, a word split without a hyphen and every difference in words stay with a person [cross-review A10 is superseded for these kinds by P84]. Version 1, `punctuation-case-1`, never ran anywhere and is not built.

1. **Line breaks.** `\r\n`, `\r` and `\n` each end a line; line breaks before the first and after the last token of the page are ignored (page edges are line edges).
2. **Tokens.** A **word token** is a maximal run of characters other than space (U+0020), tab (U+0009) and line breaks. Each line break between two word tokens is a **break token** (a blank line is two). Two tokens are **equal** when both are break tokens (all three forms of break are equal to each other) or both are word tokens with the same characters. Each token keeps its exact characters, its UTF-8 byte start and end in its raw text, and its line number, counted from 1; a break token's line is the line it ends. Steps 3 to 6 compare tokens exactly: punctuation, case, accents, digits, marks such as `[illegible]` and every other character stay as written; only step 7 folds punctuation and case, item by item, by its fixed lists. No dictionary, no model, not the pilot's loose scorer.
3. **Alignment** [second review 3]. `N` and `M` are the token counts of A and B. The edit script is the one this greedy forward form of Myers' algorithm ("An O(ND) difference algorithm", 1986, section 2) returns; an implementation may be faster but must return the same script, and a property test compares it with this reference on random pairs (task 5.1.8):

   ```text
   V[d][k] is the furthest x reached on diagonal k = x − y with d edits (undefined until set).
   for d = 0, 1, 2, …
     if d × (N + M) > W: stop; the page takes the line-pair fallback (step 9)
     for k = −d, −d + 2, …, d
       if d = 0: x = 0
       else
         down  = V[d−1][k+1]       when it is defined and V[d−1][k+1] − k ≤ M   (inserts B's token x − k − 1)
         right = V[d−1][k−1] + 1   when it is defined and V[d−1][k−1] + 1 ≤ N  (deletes A's token x − 1)
         neither defined: V[d][k] stays undefined; next k
         x = the larger of those defined; when both are defined and equal, down
       y = x − k
       while x < N and y < M and token A[x] equals token B[y]: x = x + 1, y = y + 1
       V[d][k] = x
       if x = N and y = M: D = d; trace back and stop
   ```

   The trace-back starts at (D, N − M) and, for d = D down to 1, repeats the choice made at (d, k) (down → k + 1, right → k − 1), emitting in reverse the equal tokens of the run, then the insertion or deletion; the equal tokens before the first edit come last. So equal tokens are matched as early as possible, the furthest-reaching path wins, and on a tie the step into the diagonal is the insertion, which puts a hunk's deletions from A before its insertions from B. The trace holds at most (D + 1) × (N + M + 1) integers, which the bound of step 9 also caps; this replaces the linear-space form, whose equal-cost choices differ from this one [cross-review G11; second review 3]. A **hunk** is a maximal run of non-equal steps. Because break tokens align, a change on one line and a change on the next make two hunks whenever the readers broke the line in the same place [cross-review A2].
4. **Groups and spans** [cross-review A1, G1; second review 1]. Hunks are read in script order. A hunk whose tokens on both sides are all break tokens, and which did not join the hunk before it, joins the next hunk when no equal break token lies between them; the two make one **group**, and a hunk joins at most once. Every other hunk is a group of its own. So a line break moved past one or more words (a deleted break and an inserted break with only equal words between them) is one decision, and so is a join of two lines followed by a change before the next shared break. A group spans, on each side, from the end of the equal token before its first hunk to the start of the equal token after its last hunk: the differing tokens and the separators around them, up to the shared tokens. With no equal token before, the span starts at that side's first token in the group, or, if the side has none there, at the start of the equal token after (at 0 when the side has no token); with no equal token after, it ends at the end of that side's last token in or before the group (where it starts when there is none). Replacing A's span with B's therefore puts back exactly B's text between the same shared tokens: no choice can join two words or drop a line break.
5. **Anchor to A's line** (the pilot's grouping, `followup-results.md` section A). A group is anchored by its first hunk: to the line of that hunk's first A word token, or of its first A break token when it has no A word token, or, with no A token, to the line of the A token before it, or at the start of the page the A token after it, or line 1 when A has no token.
6. **Items.** Groups with the same anchor line make one item: several changes on one line are one decision. An item spans, on each side, from its first group's span start to its last group's span end, so equal tokens between two groups are inside the item and keep their order. Items keep script order, which is also the order of their A spans.
7. **Settled by rule.** Everything outside the items: runs of spaces and tabs, spacing at line edges, and line breaks at the page edges. Then each item of step 6 is tested, whole, for punctuation and case only (Answer 4 (b), the pilot's R1, made strict); an item that passes is settled by taking A's span and opens no line; the others stay items, in their order:
   1. **Excluded items go to a person.** An item is never settled here when, on either side:
      - **(a) checkbox:** its span contains a tick or box glyph, `☐` U+2610, `☑` U+2611, `☒` U+2612, `✓` U+2713, `✔` U+2714, `✗` U+2717, `✘` U+2718, or a typed stand-in matching `\[[ \t]*(?:[xX][ \t]*)?\]` or `\([ \t]*(?:[xX][ \t]*)?\)` (`[ ]`, `[x]`, `( )`, `(x)`, `( x )`, `[ x ]` and their forms with no space, more spaces or tabs, or `X`) [review of pull request 40, row 2]: `Yes ☐ No ☒` against `☐ Yes ☑ No` changes a form's answer, and so does `Yes x No` against `Yes ( x ) No`;
      - **(b) mark:** its span contains `[` or `]`, or starts inside a mark. A **mark** runs, in each raw text, from a `[` to the first `]` after it on the same line, or to the line's end when there is none; so a mark found on one side only, any difference inside a mark (`[?word?]`, `[illegible]`, `[stamp: …]`, `[handwritten: …]`, `[redacted]`, `[signature]`) and a change to its brackets all stay. Every square-bracket run counts, so no list of mark names is needed (`agents.txt` version 4 names none).
      - **(c) number** (P83: digits, what stands beside or between digits, currency and mathematical signs) [review of pull request 40, row 1]: its span contains a punctuation or symbol character (`\p{P}` or `\p{S}`) whose nearest character before it or after it in that raw text, skipping only spaces and tabs (not line breaks, and looking outside the span), is a digit (`\p{Nd}`); or it contains any mathematical sign (`\p{Sm}`) or currency sign (`\p{Sc}`). So `5 - 3 = 2`/`5 3 = 2`, `21 . 40`/`21 40`, `21 : 40`/`21 40`, `3 , 5`/`3 5`, `- 5`/`5`, `1950 – 1952`/`1950 1952`, `item ( 1 ) here`/`item 1 here` and `REPORT no. 12`/`Report No 12` stay, while `field.`/`field` and `21.40 hrs.`/`21.40 hrs` settle.
      - `excluded(raw, start, end)` in `compare.ts` is this test for one side, with the span in UTF-8 bytes; `compare` uses the same code.
   2. **Folding a word token.** Its code points are taken in order:
      - **Case:** each code point is replaced by its Unicode simple lowercase mapping (`UnicodeData.txt`, Unicode 15.1, no locale); a code point whose lowercase is more than one code point (`İ`) stays. Accents are not case: `ÍNDICE` and `INDICE` still differ.
      - **Punctuation that may be ignored**, the set **P** and nothing else: `.` `,` `;` `:` `!` `?` `¡` `¿` `…` `(` `)`; the quotes `"` `'` `‘` `’` `‚` `“` `”` `„` `«` `»` `‹` `›`; the hyphen and dashes `-` U+002D, `‐` U+2010, `‑` U+2011, `‒` U+2012, `–` U+2013, `—` U+2014, `―` U+2015. Every other character is kept, among them `[` `]` `{` `}` `/` `\` `%` `‰` `°` `º` `$` `€` `£` `¥` `+` `−` `×` `÷` `=` `<` `>` `±` `#` `№` `§` `&` `*` `_` `@` `|` `¦` and every letter, mark and digit.
      - A maximal run of P characters inside the token is dropped only when (i) the code point just before it and the one just after it in the token (where there is one) are not digits (`\p{Nd}`), so a mark beside or between digits is kept (`21.40`, `31/05/1998`, `5200.10`, `1952.`, `-5`), and a mark beside a digit across spaces or tabs sends the item to a person by exclusion (c) of step 1; and (ii) if it stands between two letters (`\p{L}` or `\p{M}`), it holds no apostrophe (`'` `‘` `’`) and no hyphen or dash, so `O'Brien`, `don't` and `well-known` keep theirs. Runs at the start or end of the token, or between two letters without an apostrophe or dash (`U.S.A.`), are dropped. A token that folds to nothing is left out of the sequence.
      - Break tokens are kept as they are, so a moved line break or a missing or extra blank line still differs in this test; step 5 of this list judges layout.
   3. **The test.** The item's tokens on each side are those whose bytes lie inside its span on that side. If no exclusion applies and the folded sequences of the two sides are equal, the item is settled with A's text; otherwise it stays, whole, with its span unchanged. The test judges whole items: a line with a word change and a comma change is one decision for a person.
   4. **What it settles.** `field.`/`field`, `Field`/`field`, `“bright”`/`"bright"`, `REPORT no.`/`Report No`, `U.S.A.`/`USA`. **What it keeps:** `21.40`/`21,40`, `5 - 3`/`5 3`, `no. 12`/`No 12`, `1952.`/`1952`, `$25`/`25`, `O'Brien`/`OBrien`, `well-known`/`wellknown`, `word,word`/`word, word` (a word boundary), `[stamp: Received.]`/`[stamp: RECEIVED]`, `Approved (x)`/`Approved ( x )`, `Yes x No`/`Yes ( x ) No`, and, in this test, any break or blank line, which step 5 of this list then judges. The line-pair fallback of step 9 opens every line pair and does not apply this step.
   5. **Layout (version 2, P84)** [measured: `settle-exp/linebreaks/REPORT.md`]. An item that step 3 of this list did not settle is tested for layout. Its **words** on each side are its word tokens inside that side's span, in order, with break tokens left out; each is folded as in step 2 of this list, unless an exclusion of step 1 applies to the item, in which case words are compared exactly as written and nothing folds (a checkbox or a mark may move to another line, but never change). A **hyphen break** on one side is a break token inside that side's span whose preceding token on that side is a word token ending in a letter (`\p{L}`) followed by `-` U+002D, `‐` U+2010 or `‑` U+2011.
      - **Same words in the same order** (the report's kinds i, ii, iii, vii and iv-b): when the two sides' words are equal, the item is settled. It takes the span of the one side that has a hyphen break when exactly one side has one, so a hyphen is never published mid-line (`TENE-⏎MOS` is kept against `TENE- MOS`); otherwise A's span, so A's lines are kept. This covers (i) a blank line present on one side only, (ii) two lines joined or one line split, and (iii) a line break moved past one or more words. A break moved past any number of words is a split and a join with the same words in the same order, so no word count is set; the pilot's moves were of one to three words [measured: REPORT.md, examples].
      - **A word hyphenated across a line end on one side and whole on the other** (the report's iv-a): when the words differ, exactly one side has hyphen breaks, and on that side each hyphen break whose preceding and following tokens are both word tokens of the item merges those two words into one (the first without its final hyphen, then the second, before folding), and the merged words equal the other side's, the item is settled with the hyphenated side's span: the hyphen and the break stay as printed and the word is never rejoined (`TENE-⏎MOS` is kept against `TENEMOS`, whichever side wrote which).
      - **Kept for a person:** lines in a different order (columns, headers, stamps, marginal notes), whose words are not in the same order; a word split at a line end without a hyphen (`PA⏎RADO`/`PARADO`, `SKY⏎Type`/`SKYType`), whose words differ with no hyphen break; a hyphen break on both sides when the words differ (`TENE-⏎MOS`/`TE-⏎NEMOS`); a hyphenated word whose other side keeps the hyphen inside the word (`well-⏎known`/`well-known`, a word question); and every item whose words differ in any other way. The tests are fixed: the hyphen list, the exclusions and the folding are part of the rule, so the same raw pair always settles the same items from the same sides.
      - **Worked examples** (invented text after the report's pages; `⏎` is a line break; offsets in UTF-8 bytes, counted by hand from the tokens of step 2):
        - (i) A `RECORD CARD⏎1. DATE: 14 May 1952`, B `RECORD CARD⏎⏎1. DATE: 14 May 1952`: B's extra break is inserted after the shared break, one item on line 1, A `[12, 12)` empty, B `[12, 13)` `⏎`; settled with A, whose lines are kept. With the sides swapped it is settled with A too, keeping A's blank line.
        - (ii) A `Intelligence Office⏎61st Troop Carrier Group`, B `Intelligence Office 61st Troop Carrier Group`: one item on line 1, A `[19, 20)` `⏎`, B `[19, 20)` ` `; settled with A (two lines). With the sides swapped, A's one line is kept.
        - (iii) A `x y⏎z w`, B `x y z⏎w` (D-7's worked case): one item on line 1, A `[3, 6)` `⏎z `, B `[3, 6)` ` z⏎`; settled with A.
        - (iv) A `Y TENEMOS UNA`, B `Y TENE-⏎MOS UNA`: one item on line 1, A `[1, 10)` ` TENEMOS `, B `[1, 12)` ` TENE-⏎MOS `; settled with B's span, so the agreed text is `Y TENE-⏎MOS UNA`. A `Y TENE- MOS UNA`, B `Y TENE-⏎MOS UNA`: the same words, one item, A `[7, 8)` ` `, B `[7, 8)` `⏎`; B has the hyphen break, so it is settled with B's span and `TENE- MOS` is not published.
        - Kept: A `DOD DIR 5200.10⏎0 INCLS.`, B `0 INCLS.⏎DOD DIR 5200.10` (order: two items, lines 1 and 2); A `SE HAN PA⏎RADO MUY`, B `SE HAN PARADO MUY` (no hyphen: one item, A `[6, 15)` ` PA⏎RADO `, B `[6, 14)` ` PARADO `); A `Intelligence Office⏎61st`, B `Intelligence Officer 61st` (a word differs: one item, A `[12, 20)` ` Office⏎`, B `[12, 21)` ` Officer `).
8. **Agreed text** (`agreedText(a, b, choices)` in `compare.ts`). First replace each lone `\r` (one not followed by `\n`) with `\n` in both raw texts; both are one byte, so every offset stays valid and a kept `\r` can no longer meet a spliced `\n` and read as one break [review of pull request 40, row 5]. Start from A's raw text; replace each decided item's A span with the chosen side's span, and each item step 7.5 settled with B's span with B's span, last span first so earlier offsets stay valid; then `normalize` once: per line, runs of spaces and tabs become one space and line edges are trimmed; blank lines are kept; lines join with `\n`; the page is trimmed of leading and trailing line breaks. A page with no item has the agreed text `normalize(A)`. Nothing is stored: the raw pair, the rule and the decisions reproduce it.
9. **Bound** [second review 2]. Step 3 does at most about (N + M) × (D + 1) steps and keeps at most (D + 1) × (N + M + 1) integers, so the cap is a work bound: when D × (N + M) > W, with D the length of the shortest edit script, the comparison stops at the first such d and returns the line-pair fallback instead. D is a property of the two texts, so whether a page falls back does not depend on the implementation. **W = 2,000,000.** It lets a 3 KB page, about 1,100 tokens on the two sides [estimated: about 6 bytes per token with its separator], reach D = 1,818 token edits, about 200 times the pilot's highest pair mean of 8.7 decisions per page at R0, each a few words [estimated; `followup-results.md` section A], and a 64 KB page, about 22,000 tokens on the two sides [estimated], D = 90. The worst shape at W, two texts of 707 tokens with nothing in common (D = 1,414), took 12 ms and 6 MB of trace in a typed-array prototype on Node 26 [measured 2026-12-02, not in the Workers runtime]. W is chosen once: the build measures one page at W and a whole 20-page send of 64 KB texts at W in the Workers runtime (task 5.2) before Fred approves the implementation, and if one page takes more than 50 ms [estimated budget] W is lowered before the first comparison runs anywhere. From then W is part of `layout-2`, as are the lists, the hyphen list and the Unicode version of step 7; a change to any of them is a new rule name [cross-review A17].
   **Line-pair fallback.** Each side's tokens are split at its break tokens into lines numbered from 1 (a side with tokens has one line more than it has break tokens; a side without tokens has none). A line spans from its first word token's start to its last word token's end; a blank line is empty at the end of the break token before it. With `L` the smaller line count, item i < L spans line i on each side and is anchored to line i; item L spans, on each side, from the start of line L to the end of that side's last line, so the longer side's extra lines join the last item [cross-review A2]. When one side has no line, one item anchored to line 1 spans the other side from its first token's start to its last token's end, against an empty span at 0. Every line pair is an item, equal or not, and each line stays decidable on its own.

Worked page (invented text; byte offsets [measured: the reference implementation of steps 1 to 9 and `node` byte counts, 2026-12-02]):

```text
A: "REPORT  NO. 12\nDate: 3 March 1952 \nObject seen at 21.40 hrs\nover the  north field."            (82 bytes)
B: "REPORT NO. 12\nDate: 3 March\n1952\nObject seen at 21.40 hrs.\nover the north feild.\n[signature]" (92 bytes)
```

- The double spaces and the trailing space after `1952` are settled by rule.
- Step 6 item on A line 2: B broke the line before `1952`. A `[28, 29)` ` ` (between `March` and `1952`), B `[27, 28)` `\n`. Step 7.5 settles it (same words, no hyphen break) and keeps A's line; no line opens.
- Step 6 item on A line 3: A `[55, 59)` ` hrs`, B `[53, 58)` ` hrs.`. Step 7 settles it (a full stop at a word's end, beside a letter) and keeps A's ` hrs`; no line opens.
- Item, A line 4: the change `field.`/`feild.` and the line `[signature]` found only in B, at the end of the page, are one hunk: A `[75, 82)` ` field.`, B `[73, 92)` ` feild.\n[signature]`. Step 7 keeps it twice over: the words differ, and B's span holds a mark.
- Agreed text if a person chooses B: `REPORT NO. 12\nDate: 3 March 1952\nObject seen at 21.40 hrs\nover the north feild.\n[signature]`. One line opens; the page goes to `waiting`.

Repeated words, edges and moved breaks, each with the script step 3 gives and the items of step 6, before step 7 [measured: reference implementation]:

- A `the the report` against B `the report`: the first `the` is matched and the second deleted. A `[3, 8)` ` the `, B `[3, 4)` ` `; choosing B gives `the report`, choosing A keeps both words.
- A `red car` against B `red fast car`: A `[3, 4)` ` `, B `[3, 9)` ` fast `; choosing B gives `red fast car`.
- A `new start of page` against B `start of page`: A `[0, 4)` `new `, B empty at 0. The reverse is the same with the sides swapped.
- A `x y\nz w` against B `x y z\nw` (a break moved one word later): `x`, `y` equal; A's break deleted; `z` equal; B's break inserted; `w` equal. The two break-only hunks have only `z` between them, so they make one item on line 1: A `[3, 6)` `\nz `, B `[3, 6)` ` z\n`. Choosing A gives `x y\nz w`, choosing B `x y z\nw`; step 7.5 settles it with A.
- A `o p\nq r s` against B `o\np q r s2`: the moved break is one item on line 1, A `[1, 4)` ` p\n`, B `[1, 4)` `\np `; `s`/`s2` is a second item on line 2, A `[7, 9)` ` s`, B `[7, 10)` ` s2`; step 7.5 settles the first and keeps the second.
- A `a b\nc d` against B `a b c e` (lines joined, then a change before the next shared break): one item on line 1, A `[3, 7)` `\nc d`, B `[3, 7)` ` c e`, kept: a word differs.
- Case (`Field`/`field`) and punctuation at a word's edge (`hrs`/`hrs.`) are settled by step 7. Order (`12 NO.`/`NO. 12`), numbers (`1952`/`1925`), a separator between digits (`21.40`/`21,40`), accents (`ÍNDICE`/`INDICE`, offsets counted in UTF-8 bytes) and conflicting marks (`[illegible]`/`north`) each leave an item (R2 and R3 are not applied).

### D-8. What a line points to

- **A line row** (R4) gains `collection` (for the throttle, D-11), `comparison` (the id of its E4 `compared` event) and `a_start`, `a_end`, `b_start`, `b_end`: UTF-8 byte offsets into the two raw texts.
- **E4** `items` / `compared` keeps its key and `n` and gains `detail` `{"rule":"layout-2","a":<A's E2 id>,"b":<B's E2 id>}`. The E2 ids are fixed in an append-only event, so a line resolves its raw pair through `lines.comparison` → E4 → the two E2 keys → their E1 `submitted` events (object names and SHA-256s), even after row 10 empties a slot [cross-review A12]. That pair, the offsets and the rule name are the least data that recovers both ordered spans. The anchor line (1-based, D-7 step 5) is not stored and cannot be read off the offsets, since a span can start on the line before its anchor (it starts at the end of the shared token before it); re-running `compare` on the raw pair gives it [second review 6].
- **Line ids** are `<B lease>:<page>:<n>`, `n` from 1 in item order: one second read per page, so they never repeat; replacements keep `crypto.randomUUID()`. Neither is a passage id (row 08 D-2).
- **A `neither` decision** closes the line `returned` and its replacement copies `unit`, `collection`, `comparison` and the four offsets, so row 11 never follows a chain to show it; E5 `detail.replacement_line` still links them for audit.
- **After a recut** a line follows its page: `lines.unit` joined to today's `units.document`.
- **Passage numbers** (row 08 D-2 left them to rows 11 to 13) [cross-review A19]: `lN` is the 1-based line number in the page's agreed text (D-7 step 8). The agreed text is fixed once the page settles, by its second send or by the last decision, so the numbers are fixed then on both paths and never reused; rows 12 and 13 compute the same numbers from the same inputs. Nothing is stored here.
- **Counts for row 11.** Open lines of one document: `units_document` for its pages, then `lines_unit_status` per page. Open lines of one collection: `lines_open_collection`. Open lines per document of a collection: `lines_open_collection` joined to `units` by primary key, grouped by `document`. Each reads only open lines [cross-review A6]. Nearest-to-finished first matters: in the human-only replay it finished six documents instead of two in the first ten simulated minutes [measured in a replay simulation, at an assumed 10 s per decision: `settle-exp/REPORT.md`, Document replay]. Ordering the settle queue is row 11's; P57's "oldest first, no steering by hand" governs the agents' job queue only.

### D-9. Settle and pay

No new pay code. In the same batch as the send, `readingStatements` with `comparison` fills `reading_b`, writes `b_family` and `b_wait`, sets `waiting`, writes E4, inserts the items and runs `settlePage`:

- **No item** (`layout-2` found only differences it settles: spacing, punctuation and case outside its exclusions, or the layout kinds of D-7 step 7.5): the page settles in that batch: `settled_at`, `read_twice`, and one `reading` ledger row per non-project owner of the two E2s, each with its E2 as `ledger.source`, `acceptance` and `pointsPerUnit` from `accept.ts`, the effective team and month at the accepting event, under `UNIQUE (source, work, unit)` (decisions 95, 202, 224; invariant 13).
- **Items open:** the page stays `waiting` with no reading credit; `decideLine` (row 11's caller) settles and pays when the last line closes. `pages_read_twice` already counts waiting pages (P24). No `finished` event here; a foreign-language document counts as finished only with English and publication (205, rows 12 and 13).
- Project owners earn nothing (`p.project = 0`, decisions 58, 199).

### D-10. A wrong cut on a second read

- `returnLease` accepts `boundary` on every kind but `cutting` (which keeps `400 bad_submission`, `reason`), writes E1 `returned` and clears `files.cut_at` in the same batch, as row 08 D-7.
- `sendCut`'s statement that ends live leases on retired documents takes every kind but `cutting` (`l.kind <> 'cutting'`), with reason `recut`.
- `flagged`, `recut` and `page_settled` are reused unchanged: `flagged` already reads `boundary` returns of any lease on the document.
- New reads wait for the recut: both choices and both `taken` guards require a cut file.
- A recut keeps readings, lines, their spans, `a_at`, `b_wait`, ledger rows and stored texts on their pages (row 08 D-6). A retired lease's later send gets `410 lease_expired` before anything is stored.

### D-11. Slowing first reads (Answer 5)

- `queueChoiceSql` and the first-read `taken` guard gain, for the collection: `NOT EXISTS (SELECT 1 FROM lines l JOIN units w ON w.id = l.unit WHERE l.collection = <collection> AND l.status = 'open' AND w.text_use <> 'held' LIMIT 1 OFFSET 174)`, with 174 the constant `firstReadLimit` [cross-review G3; second review 7]. Above 174 open lines new first reads in that collection are refused; at 174 they may start; as decisions close lines they resume, read on fresh records at choice and claim. It runs once per candidate collection.
- Rows visited: at most 175 counted lines plus the open lines on held pages of that collection, which the filter steps over [cross-review A6]; `lines_open_collection(collection, unit)` gives the unit without reading `lines`, and `units` is probed by primary key. Held pages are row 10's and few; the build measures a held-heavy case.
- Live jobs, second reads, cutting and other collections continue. A refused first read gives `no_work` (or the next collection's work).
- The predicate is `lines_waiting`'s (open, page not held), restricted to the collection through `lines_open_collection`.
- 174 = 20 pages × 8.7 line decisions per page [estimated: ARX 0197 page count × pilot R0 rate, Sonnet + Sol, `followup-results.md` section A], about 29 person-minutes at 10 s each [estimated: `followup-results.md` assumption]; Fred kept it (Answer 5 (a)). **The pilot figure that applies now, under Answer 4 (b):** 8.3 (Opus + Astra) to 10.0 (Sonnet + Sol) line decisions per page, D-7's items with the pilot's loose punctuation and case rule and with line breaks still going to a person [measured: `settle-exp/linebreaks/REPORT.md`, 73 pages]. It is a floor for this rule, whose exclusions settle less. So 174 open lines is about 17 to 21 pages at that rate, close to the 20 the limit assumed. With the layout kinds of P84 also settled, the pilot's figure is 5.5 (Opus + Astra) to 5.9 (Sonnet + Sol) per page, hyphen rejoins included [measured: `settle-exp/linebreaks/REPORT.md`, Answer], again with the loose rule, so a floor; 174 open lines is then about 29 to 32 pages. Fred's 174 stands (Answer 5 (a)); row 11's timing revisits it. The pilot's R1 figure, 4.3 to 4.8 per page [measured: `followup-results.md` section A], counted word differences only and does not apply to D-7, which also compares line breaks. One constant, `firstReadLimit` = 174, in `leases.ts`, used as the `OFFSET` above [second review 7]; revisit with row 11's timing.

### D-12. Waits in the minute totals (Answer 6)

`publishTotals` keeps its one scan of `units` (`text_use <> 'held'`) and gains, for each family `f` of `claude`, `gpt`, `gemini`, `grok`, `muse`, `other`, with `?1` the publish time (the statement's one binding, `.bind(at)`) [cross-review G4]:

| Total | SQL in the same scan | Unit |
| --- | --- | --- |
| `second_waiting_<f>` | `count(*) FILTER (WHERE state = 'read_once' AND a_family = 'f')` | pages, by A's family |
| `second_oldest_wait_<f>` | `?1 - min(a_at) FILTER (WHERE state = 'read_once' AND a_family = 'f')` | seconds since A's send, by A's family |
| `second_mean_wait_<f>` | `round(avg(b_wait) FILTER (WHERE b_family = 'f'))` | seconds from A's send to B's send, by B's family, all time |
| `second_waiting_day` | `count(*) FILTER (WHERE state = 'read_once' AND a_at <= ?1 - 86400)` | pages whose A is at least a day old and still has no B |

Values are numbers or `null`: a family with no waiting page has count 0 and oldest wait `null`; a read failure gives `null` for every total (invariant 2, row 03). No join and no new index: the columns of D-1 make these filters on the scan that already runs. The staging run reads both figures back with their units. `test/shared-totals.test.ts` lists every total and gains the 19 new keys.

**Why a page waits** (Answer 3, "report why") [cross-review A8]. The day count is an age, not a diagnosis. `docs/reading-pipeline-cost.md` carries one read-only query for the integrator (`wrangler d1 execute`, no route): for each read-once document older than a day, whether it has a live lease, its pages' A owners, families and pair keys, and the registered project agents' keys, to set against `pairs.ts`. Nothing is stored for it.

### D-13. `agents.txt` version 5

One commit with `test/agent-instructions.test.ts` (heading list) and `test/job-desk.test.ts` (version literals):

- `Version: 5`; `select(.version == 5)`; `"version": 5` in every JSON example.
- **Section 6.** Rows `409 same_owner  send  Return the job and ask again.`, `409 same_family  send  Return the job and ask again.`, `409 reading_missing  send  Return the job with "other" and ask again.`; "Each wait below is 300 seconds" becomes "Where the table says wait, wait the reply's "retry_after" (300 seconds)"; "an edge rate limit (429) during creation" becomes "an edge rate limit (429) on any route, other than pairing's own `429 too_early`, which still means wait and check again" [cross-review A21].
- **Section 7.** `kind` is `reading`, `second_reading` (section 12) or `cutting` (section 11); `language` is the language the pages are written in, for every kind.
- **Section 8.** Keeping more often is allowed; the expiry moves only once five minutes have passed since the last move.
- **Sections 9 and 10.** A second reading is sent and returned the same way; `boundary` applies to both reading kinds.
- **Section 11.** "offers you an available cutting job before a first read" becomes "before any reading job" [cross-review G13]; ids start with the project id (`sample/notes` is file `notes` of project `sample`); `flagged` is absent on a first cut, and on a recut present and possibly empty (the file gained pages); keeping as in section 8.
- **New "12. A second reading".** You read the pages as for a first reading and never see the first reader's text, its fingerprint or how many lines differ; an example `ask` reply with `"kind": "second_reading"`, the send, a retry with the same body that gets the same receipts, and a `boundary` return.
- The file still names no model (decision 212).

Wording slips from the staging cut run (2026-12-02), each checked against the code: (1) section 11's received example: ids are project-prefixed, which the new sentence says; the run's claim that the real reply has no `lease` field is wrong (`cutOutcome` in `src/desk/cutting.ts` returns `lease`, also at `558f289`), so the field stays; (2) `flagged` absent rather than empty on a first cut; (3) the keep cadence: more frequent keeps are accepted and change nothing (`keep` in `leases.ts`); (4) `language` on a cutting job; and, in section 6, (5) the `retry_after` source and 429 on desk routes (pairing's `too_early` keeps its meaning).

### D-14. Replies and refusal reasons

Row 07's table (D-7) and row 08's `page_settled` stand. Added, all on `send`, no `retry_after`:

| Status | HTTP | Agent's action |
| --- | --- | --- |
| `same_owner` | 409 | Return the job; ask again. |
| `same_family` | 409 | Return the job; ask again. |
| `reading_missing` | 409 | Return the job with `other`; ask again. |

`routes.ts` adds the three codes. Every other status keeps its code and meaning.

### D-15. Contradictions between sources, and how each ends

| Contradiction | Sources | Ends as |
| --- | --- | --- |
| Family a preference or a rule | Row 03 design and F-11 ("a family is shown as a preference, never a lock"); decision 157 (different family mandatory) | Decided by 157, the later decision: family is a guard; only the rank is a preference (D-4, D-6) |
| Object name of a first send | Prompt (`attempts/<lease>.json`); audit fix on `main` (`attempts/<lease>-<SHA-256>.json`) | The name is read from E1, so both work (D-6) |
| What 157's table measures | 157 ("42 documents"); `pairs.json` (18 documents with truth, 9,263 positions) | Both stand: 42 is the benchmark, 18 the real pages with an answer key behind the pair axes; the copy pins `pairs.json` at every measured effort (Answer 1 (b), D-2) |
| Which table 157's rank uses | 157 names `pairs-high.md` (high effort); Fred's Answer 1 (b) (P82) | Decided by P82, the later decision: the 297 cross-family pairs of `pairs.json` at low, medium and high; `pairs-high.md` is their high-effort subset |
| Pair table by model or by family | R021 (Agent setup recorded only a family); row 06 now records model and effort | Decided: pairs match model and effort recorded with A's reading (D-2) |
| Line breaks as spacing | 202 ("spacing-only") and the prompt's default (horizontal spacing, line order kept); the pilot's R0 counted word differences only, not line breaks (`followup-results.md` section A) | Decided by Answer 4 (b), then by P84, the later decision: a blank line on one side, a join or split, a moved break and a line-end hyphen settle by rule; lines in another order and a split without a hyphen go to a person; staging counts break-only items apart (D-7 step 7.5, task 8.5) |
| What "spacing-only" settles | 202 ("spacing-only"); Fred's Answer 4 (b) (P81, P82: punctuation and case too) | Decided by P82, the later decision: spacing, then punctuation and case by the strict lists of D-7 step 7, with its exclusions |
| A cutting reply's `lease` field | Staging cut run ("no `lease` field"); `cutOutcome` returns it | The code wins; only the id wording changes (D-13) |

## Expected cost (P21)

Binding calls per request, counted as in `docs/job-desk-cost.md` [estimated: count of the calls in this design; corrected after the cross-review, A22]; rows, plans, bytes and seconds are measured in `docs/reading-pipeline-cost.md` at build.

| Call | D1 calls | R2 | Rows written |
| --- | --- | --- | --- |
| ask, second read | key (2), current job (1), project state (1 if named), cutting choice (1), project agents (1, project agents only), overdue choice (1, volunteers), measured choice (1, volunteers after an overdue miss; project agents), oldest choice (1, volunteers after a measured miss), `write` lookup and batch (2), job pages (1): 8 to 11 | | 2 (E1 `taken`, lease) |
| ask, first read | as row 08 plus the second-read choices (3 for a volunteer, 1 for a project agent, empty) and the throttle inside the first choice | | as row 07 |
| send, second read of N pages | key (2), lease (1), A resolution (1), `write` lookup and batch (2), outcome (1): 7 | 1 get per distinct A object (1 unless a recut mixed sends), 1 put | 2 + N × (E2, unit, E4) + items + settle (≤ 2 ledger rows + 1 unit per agreeing page) |
| send, retry | as row 07: 4 | none | 0 |
| minute totals | unchanged: one scan of `units`, 19 more aggregates | | 1 |

Diff: at most about W = 2,000,000 steps and a trace of at most (D + 1) × (N + M + 1) integers per page, capped by the work bound (D-7 step 9); the build measures CPU, peak memory and R2 bytes of a whole 20-page send at W. Second choice: index seeks on `units_second_family` for the overdue call, open collections × 5, then on `units_second_pair`, at most open collections × 27, then on a miss `units_second_family` again, open collections × 5 [measured key count: `pairs.json`; estimated seeks]. Step 7 of the comparison folds only the tokens inside items, a linear pass over their bytes. Throttle: at most 175 counted rows per collection plus open lines on held pages (D-11). Minute job: CPU and rows read before and after, on the test database and on staging. Lines per document: open lines only. No plan scans `units`, `lines` or `events`; no benchmark fetch per call; no shared counter in a batch (P24).

**Pages (P21).** No page, asset, stylesheet or browser script changes: no file under `public/`, `src/design/` or `src/accounts/` and no route that renders HTML. Every page keeps its budget with 0 bytes added [measured: file boundary of this change]. `/agents.txt` is a text file for agents, not a page under the site-shell budget; it grows from 16,372 bytes [measured] by about 3 KB for section 12 and the slips [estimated: section 11's size].

## Risks

- **A second read can wait without end.** A page whose A is unmeasured, or whose best project partner is barred, is offered only to volunteers. It shows in `second_waiting_<f>`, `second_oldest_wait_<f>` and `second_waiting_day`; paid server readers are the plan's fallback and are not built (plan-final, "Note for the integrators").
- **Missing or damaged first text blocks a document.** Every second reader of it gets `reading_missing` and returns it with `other`, which skips it for that agent. Row 10's redo or row 13's repair re-reads A; the integrator finds such pages with the query of D-12 (accepted: R2 writes precede every receipt, so this needs a lost or altered object).
- **Walking past ineligible pages.** The choice steps over, a few primary-key probes each, pages whose document is leased, returned by the caller, uncut, or holds an A of the caller's owner or family. A large such backlog is walked on each ask; measured at build on 100 and 1,000 pages (D-4, task 4.1.5) before Fred approves the implementation.
- **Model ids must match exactly.** An agent that declares a model id the table lacks, with a suffix or another spelling, is unmeasured and gets the oldest walk; `agents.txt` already asks for the id "as your tool reports it".
- **One owner, several accounts** can still fill both slots (fairness rules, accepted risk at launch; hidden tests are row 10's).
- **Declared family.** Family is declared, not checked (R021); a mislabelled agent passes the family guard. Accepted risk (review of pull request 40, row 7).
- **A's punctuation and case are published unchecked** where step 7 settles them (Answer 4 (b)): the pilot's loose scoring cannot tell which side's punctuation is right [measured: `followup-results.md`]. Numbers, marks, checkboxes and word-inner apostrophes and hyphens stay with a person; a character outside the lists of D-7 step 7 is never ignored.
- **A's layout is published where step 7.5 settles it** (P84): a table row may be published wrapped as A wrapped it, and a blank line as A placed it; words and their order never change. Accepted by Fred; the layout of the published text is not checked against the page [measured: `settle-exp/linebreaks/REPORT.md`, Limits].
- **The day rule can take a page from its best pair.** After a day the oldest page goes to whoever is eligible, measured or not (Answer 2). Accepted: Fred chose clearing the oldest over the rank after a day; nothing counts these offers.
- **The pair table is preliminary** (157): Opus adjudicated the answer key, which likely favours Claude readers; refreshes are reviewed pull requests.
- **Race of two sends with different texts on one lease** leaves an unreferenced object (row 07 Risks, P72). Unchanged.
- **A mean over all time** lags a recent change in waits; the oldest wait is the live signal.
- **Unicode tables.** Case folding and the letter and digit classes of step 7 use the runtime's Unicode tables, not a pinned copy of 15.1; characters added in a later Unicode version could fold differently. The test "The runtime's Unicode tables give the sampled classes and lowercase mappings" pins a sample, among them a Unicode 16.0 lowercase pair (U+A7CB → U+0264) that the Workers runtime of this build already applies [measured 2026-12-02], so a runtime upgrade that changes the sample fails CI; such a change is a new rule name (step 9).

## Rollback

Second leases exist only on staging. Before reverting the staging Worker, let live `second_reading` leases end (send, return, or expire within 20 minutes): the old `currentJob` would show one as a file job. Revert the Worker and keep the schema: the new columns and indexes are ignored by the old code, and `0007` never has to be undone. Readings, receipts, raw attempts, E4, lines, ledger rows and events stay (append-only). Do not run row 03's full reset, which erases accounts, agents and cuts.

## Answers

Fred approved the proposal on 2026-12-02 (P82, "147a") after partial answers (P81), in the chat of S-030, recorded in `14-panel/decisoes.md`. His words are quoted; where the record holds only a summary, the summary is quoted. Each answer is applied above; the questions were the row prompt's.

| # | Question | Answer, his words | Applied in |
| --- | --- | --- | --- |
| 1 | Which pair table and effort? | **(b)**: "the pair table covers all measured efforts" (P82). His reason, as relayed: the benchmark's top row is Opus at medium effort (S-030's case in P81), and an agent at a measured effort must not count as unmeasured. | D-2: the 297 cross-family pairs of `pairs.json` at low, medium and high, pinned by its SHA-256; lookup by model and effort on both sides; fixture `test/fixtures/pairs.json`; up to 27 keys per caller (D-4, Expected cost). Effort is recorded in every new E2; an old E2 without effort, or an effort outside low, medium and high, is unmeasured. The cross-review's default (a) (A9) is replaced. |
| 2 | Which second read does a caller get? | **(a), refined**: "2a but ideally we're always clearing the oldest first" (P81); approved as "best measured pair first while a page has waited under a day, the oldest first once a page has waited a day" (P82). | D-4: for a volunteer, the oldest overdue eligible page first (a day or more since A's send), then the best measured pair, then the oldest; for a project agent, the day-old fallback stays and takes the oldest first. Holding work for a better partner stays rejected. Overdue call in the plan test. |
| 3 | Which pages travel after a recut? | **(a)**: "3a" (P81), "the whole document in one send after a recut". | D-5, unchanged. |
| 4 | What spacing and punctuation can be settled? | **(b)**: "4b but can we also refine it (test) to cover c)? c) has a lot cases?" (P81); approved as 4b (P82). | D-7: rule `punctuation-case-1` (version 1; version 2, `layout-2`, after P84, row 7), step 7: differences only in punctuation or case take A's text, by an explicit character list, with four exclusions that go to a person (checkboxes, bracketed marks, digits and what touches them, apostrophes and hyphens inside a word). Line breaks and blank lines went to a person under 4b; P84 (row 7 below) settles their safe kinds in version 2, `layout-2`. |
| 5 | How many waiting lines stop first reads? | **(a)**: "5a" (P81): 174 per collection. | D-11, unchanged; the pilot figure that applies under 4b is labelled there. |
| 6 | Which wait does the integrator see? | **(a)**: "6a" (P81), with the count of pages waiting over a day. | D-12, unchanged. |
| 7 | After 4b's test of line breaks (P81's "can we also refine it (test) to cover c)?"), which layout differences settle? | **(a)**: "148a" (P84, 2026-12-02): "the safe kinds of line-break difference also settle automatically, as version 2 of the rule, added to row 09's build ('148a'): a blank line on one side only, lines joined or split with the same words, a break moved by a few words, and a line-end hyphen (keep the hyphenated side, never rejoin); lines in a different order and a word split without a hyphen go to a person" (the record's summary). | D-7 step 7.5 and the rule name `layout-2` (E4, D-8, D-9); worked examples per kind; one scenario per settled kind and per excluded kind; D-11's pilot figure; tasks 5.1.4, 5.1.8, 5.1.15 to 5.1.21, 7.5 and 8.5. A break moved past any number of words counts, since it is a join and a split with the same words (step 7.5). |

**What 4b saves.** The pilot's R1 removed about 45% of the line decisions [measured: `followup-results.md` section A]. Applied naively, the pilot's rule also settled 14 checkbox line pairs (`Yes ☐ No ☒` / `☐ Yes ☑ No`) and 57 `[?word?]` marks [measured: `settle-exp/linebreaks/REPORT.md`, "Limits"], which the exclusions now send to a person, together with every separator next to a digit and every inner apostrophe or hyphen. The saving of the punctuation and case test is therefore somewhat below 45%; the build measures it on the pilot's page pairs and records it in `docs/reading-pipeline-cost.md` (task 7.5).

**What P84 saves.** With the pilot's loose rule, the layout kinds were 40% (Sonnet + Sol) and 32% (Opus + Astra) of the line decisions left after punctuation and case, 41% and 34% with hyphen rejoins: 10.0 → 5.9 and 8.3 → 5.5 decisions per page; on the 15 reference pages no settled item changed a word [measured: `settle-exp/linebreaks/REPORT.md`]. Layout fidelity is not measured: the references copy the layout of the model they were drafted from. The build measures `layout-2`'s saving on the pilot's pairs (task 7.5).

The cross-review rows A9, A10 and A17 and the second review below record the design before these answers; the defaults they name are replaced as stated above, and the rule they call `spacing-1` became `punctuation-case-1` and, after P84, `layout-2`.

## Open Questions for Fred

None. Questions 1 to 6 are answered above.

## Cross-review

One round, in parallel, read-only, on the same draft (P14, P75), 2026-12-02: Astra (`gpt-6.2-astra`, high, Codex) and Gemini Neon (`gemini-4-neon-high`, Antigravity, plan mode). Both got the change folder, the code of `src/desk/`, the migrations, `agents.txt`, the fixtures, the designs of rows 07 and 08, the row prompt, the decisions, `pairs-high.md`, `followup-results.md` and the staging cut notes. **Astra: reject** (3 blockers, 16 major, 3 minor): "can reconstruct the wrong text, lease a project reader pages it cannot take under decision 157, and walk the full waiting queue on an ask". **Gemini: reject** (5 blockers, 6 major, 2 minor): "break text reconstruction, SQLite query plans, D1 bindings, project-fallback indexing, and recut test coverage". Each claim about code was checked on `main` before deciding. No second round; the fixes below are a new layer that no reviewer has read.

| # | Finding | Decision | Reason and change |
| --- | --- | --- | --- |
| A1, G1 | An insertion spliced into an empty span loses its separator; row 12 handoff spliced into `normalize(A)` | Accepted | Checked with `red car`/`red fast car`. A one-sided run now carries the separator before it (after it at page start); items span min..max of their hunks; the agreed text splices raw A last-first, then normalizes once (D-7 steps 4, 6, 8); handoff fixed; unit tests 5.1.8. Span rule superseded by second review 1: every span runs between the shared tokens around it |
| A2 | A multi-line hunk becomes one decision; the cap's whole-page item cannot be decided line by line | Accepted | Line breaks are now break tokens, so lines broken in the same place stay separate items; at the cap, one item per line pair (D-7 steps 2, 3, 9) |
| A3, G7 | One day-old page lets a whole document, with younger or other-winner pages, reach a project agent | Accepted | Every readable `read_once` page must meet the day and winner rules, at choice and in `taken` (D-4); the fallback scenario now uses a mixed document |
| A4, G6 | `projectBest` promotes a runner-up when the winner is absent; ties undefined | Partly | Ties: every project agent on a winning key qualifies. Winner set over registered agents, held or paused included, so a paused winner does not promote the runner-up. Rejected: ranking against the whole table regardless of the project's agents, because the prompt's default says "the project reader that makes the best measured pair with A" and 157 says "today Astra, or Opus when Astra read first" (design note under Open Question 2) |
| A5 | The family walk runs even when a measured match exists; an ineligible backlog is walked on each ask | Partly | The fallback is a second statement run only after a measured miss. The walk over ineligible pages stays (the same shape as row 07's first-read choice) and is measured on 100 and 1,000 pages before implementation approval (task 4.1.5, Risks); no new access path without a measured problem |
| A6 | The throttle's 175-row bound ignores held pages; a global `GROUP BY document` is unbounded | Accepted | Bound restated (175 counted plus open lines on held pages), measured in 6.2; per-document counts start from `units_document` and `lines_unit_status` (D-8, D-11) |
| A7, G2 | Ordering by `reading_a` follows submission order, not "oldest A send, then page id"; the day filter walks recent pages | Accepted | Indexes on `(collection, key, a_at, id)`, `a_at <= ?7` as an index range for everyone, one `at` per send (D-1, D-4) |
| A8 | The day count cannot say why a page waits | Accepted | Kept, labelled as an age; one read-only integrator query in the cost note, no route (D-12) |
| A9 | The default table widens 157's named high table to 297 cross-effort pairs; the test checks a truncated digest | Accepted | Default is now the 33 rows of `pairs-high.md` with its full digest and a rate-by-rate test; the 297 pairs become option 1b |
| A10 | Moved line breaks and blank lines were settled and paid without Fred's word; the prompt's default is horizontal spacing | Accepted | Default narrowed to the prompt's words; settling line breaks is option 4c; staging counts break-only items apart |
| A11 | An old Worker can fill A without the new columns after the one-time backfill | Accepted | The backfill is repeatable and re-run after deploy and any roll-forward, with a zero-count check (D-1, 8.1) |
| A12 | Spans bound to current slots break when row 10 clears a slot | Accepted | `lines.comparison` and E4 `a`, `b` fix the raw pair; the row 10 handoff states the state reset and the closing of open lines (D-8, last section) |
| A13 | Malformed A JSON reaches the 500 handler, which logs the message; the design asked for a desk log line | Accepted | Not JSON, wrong shape, repeated entry → `reading_missing`, parsed inside the send; no log line (D-6) |
| A14 | The staging operator reads A before Codex reads B; the blindness test skips the offer, receipt and retry | Accepted | Verification by the integrator session only, nothing of A in the Codex prompt (8.2); the scenario covers offer, receipt and retry |
| A15, G5 | The recut test returns B before the recut, so the widened `sendCut` is never exercised | Accepted | B stays live while a sibling document is flagged and its document is retired; the cutting scenario holds a live second-read lease; mutation in 6.2; on staging B returns before its send (8.4) |
| A16 | The family mutation cannot reach the claim guard; atomic failure untested; moving E2 times breaks append-only | Accepted | The `taken` statement is tested directly on a barred document; refusals on a two-page job fill no page; readings are seeded with `at` |
| A17 | Size checked for one page only; lowering the cap changes items | Accepted | The cap is part of `spacing-1`; a whole 20-page send is measured (CPU, memory, R2 bytes) before staging compares anything (D-7 step 9, 5.2) |
| A18 | A holder-linked page whose link vanished can still be sent and paid | Accepted | Checked in `changedPage` (`leases.ts`): one predicate added for both reading kinds, answered `scan_changed`; a pre-existing gap of row 07 closed here because the second send pays |
| A19 | No point at which row 12 can rely on passage numbers | Accepted | `lN` = line of the agreed text, fixed at settlement on both paths; nothing stored (D-8) |
| A20 | "Changed body" quietly became "changed text" | Accepted, no test | Stated: same page texts, as row 07 built; no new test, since row 07's tests cover the behaviour |
| A21 | "Any 429 means stop" contradicts pairing's `429 too_early` | Accepted | Wording keeps `too_early` (D-13, 7.2.5) |
| A22 | Fixture changes churn four suites; cost sum wrong and unlabelled | Accepted | Fixture signatures stay; two indispensable test files named as exceptions; the sum is 8 to 10 and labelled as an estimate |
| G3 | `LIMIT 175` count and the outer `FROM (…UNION ALL…)` add subquery scans, so "only scans are projects" fails | Accepted | Throttle as `NOT EXISTS … LIMIT 1 OFFSET 174`; the choice split in two statements; plans asserted to have no `SCAN` of `units`, `lines` or `events` |
| G4 | A bare `?` in the totals would not bind with `.bind(at)` | Accepted | Checked in `totals.ts`; the SQL uses `?1` |
| G8 | No send test reaches `same_owner`, `same_family` or B-slot `slot_taken` | Accepted | Added to the scenario on owners and families |
| G9 | Only ASCII examples; no start-of-page insertion, deleted line, accents or cap test | Accepted | Accented text and a deleted line in the spans scenario; the rest in the `compare` unit tests (5.1.8) |
| G10 | Truncated digest; `Item` type, effort and collection writes, empty `reading_a`, state reset unspecified | Accepted | Full digest; `Item` defined; empty `reading_a` → `reading_missing` and not eligible; `a_pair` NULL without effort; state reset in the row 10 handoff |
| G11 | Myers' trace at D = 2,000 may need tens of MB per page | Accepted | Linear-space form required; peak memory measured (D-7, 5.2). Superseded by second review 3: the greedy form with its trace, memory capped by the work bound W |
| G12 | Skip the cutting choice for volunteers; fixtures churn; `lines_open_collection` lacks `unit` | Partly | Index gains `unit`; fixtures as A22. Rejected: skipping the cutting choice, which is row 08's behaviour and one indexed query |
| G13 | Day count wording and test; 17 vs 16 tests; blindness on `leased`/`received`; "first reads wait"; `agents.txt` "before a first read"; `a_pair` vs effort; shared-totals test | Accepted | All fixed: "at least a day" and a test with one; 16; covered with A14; "reads of either kind wait"; 7.2.6; `a_pair` NULL; the totals test listed |

### Second review

One reviewer, read-only, on head `0aab6b9`: "fix first", 3 should-fix and 5 nits. Every fix below follows the review's fix column. While checking the worked cases against a reference implementation of D-7 (scratch, not in the repository), one more defect surfaced inside finding 1: under the old span rule, choosing B on a moved break joined two words (`x y\nzw`); the new span rule closes it, and choosing A everywhere or B everywhere reproduced `normalize(A)` and `normalize(B)` on 20,000 random pairs [measured 2026-12-02]. No fix needed a decision Fred has not taken: Open Questions 1 to 6 are unchanged.

| # | Finding | Fix | Where |
| --- | --- | --- | --- |
| 1 | A line break moved by one word still opened two items | A break-only hunk joins the next hunk when no equal break lies between them (one join per hunk); each span now runs between the shared tokens around it, so no choice joins words or drops a break; the seven-line scenario expects the moved break's item to cover the word it crossed; moved-break and join-then-change cases in the unit tests | D-7 steps 4 to 6 and worked cases; `reading-pipeline` spec, "Comparison by the spacing rule" and its two scenarios; task 5.1.8 |
| 2 | The cap counted edits, but the cost is length × edits | Work bound: fall back when D × (N + M) > W, W = 2,000,000, fixed once by the 5.2 measurement before the first comparison; the same bound caps the trace's memory | D-7 step 9; Expected cost; spec requirement; tasks 5.1.8, 5.2 |
| 3 | The tie rule was too loose and the `the the report` offsets were wrong | The script is the greedy forward Myers form, written out with its tie (furthest x; on a tie the insertion step; equal tokens matched as early as possible); it replaces the linear-space form (G11 row noted); every worked offset recomputed with the reference; a property test compares the build's `compare` with the reference | D-7 step 3 and worked cases; spec requirement and the exact-span scenario; task 5.1.8 |
| 4 | Tasks and file lists missed `test/job-desk.test.ts` and the send half of G8 | The file added to phases 5 and 6 and to Impact; task 5.1.9 | `proposal.md` Impact; `tasks.md` 5, 5.1.9, 6 |
| 5 | Two scenarios could pass without proving their point | Distinct ages, 27 h against 26 h; collection 1's first-read page the oldest | `reading-pipeline` spec, fallback and throttle scenarios |
| 6 | Line numbers counted from different bases | 1-based everywhere: worked page lines 2 to 4, "line 1 when A has no token"; D-8 no longer derives the anchor line from a count of breaks | D-7 steps 2, 5 and worked page; D-8 |
| 7 | Three slips in the handoff | `lines_unit_status`; `firstReadLimit` named in D-11 and task 6.2; E1 `submitted` names the older object name | D-11; "What rows 10, 11 and 12 can rely on"; task 6.2 |
| 8 | The cap's basis was mislabelled | "the pilot's highest pair mean" | D-7 step 9 |

## What rows 10, 11 and 12 can rely on

**Tables and columns**

| Name | Meaning | Written by |
| --- | --- | --- |
| `units.reading_a`, `reading_b` | E2 ids of the two readings | `readingStatements` |
| `units.a_family`, `a_pair`, `a_at` | A's family, `json_array(model, effort)` and send time | the A slot update; backfilled by `0007` |
| `units.b_family`, `b_wait` | B's family and seconds from A's send to B's | the B slot update |
| `units.state` | `read_once` → `waiting` (items open) or `read_twice` (settled) | `readingStatements`, `settlePage` |
| `lines.collection`, `comparison`, `a_start`, `a_end`, `b_start`, `b_end` | collection; the E4 that opened the item; item spans in UTF-8 bytes of the raw pair named by that E4 | the second send; copied by a `neither` replacement |
| `leases.kind` | `reading`, `second_reading`, `cutting` | `ask` |
| indexes `units_second_pair`, `units_second_family` on `(collection, key, a_at, id)`; `lines_open_collection(collection, unit)` | the second choice, the throttle, open lines per collection | `0007` |

**Events**

| Event | Key | `detail` |
| --- | --- | --- |
| E1 `lease` / `taken` | `<lease>:taken` | `{"kind":"second_reading","expires_at","pages":{unit: scan_use}}` (no `kind` = first read) |
| E1 `lease` / `submitted` | `<lease>:ended` | `{"texts":"attempts/<lease>-<SHA-256>.json" (or the older name, D-15),"pages":{unit: text SHA-256}}` for both passes |
| E1 `lease` / `returned` | `<lease>:ended` | reasons of rows 07 and 08; `boundary` on both reading kinds; `recut` on both |
| E2 `work` / `reading` | `attempt:<lease>:<page>` | `{"result","effort"}`; person, agent, family, model, team, collection, document, item columns |
| E4 `items` / `compared` | `comparison:<page>:<lease>:<page>` | `n` = items opened; `{"rule":"layout-2","a":<A's E2 id>,"b":<B's E2 id>}` |
| E5 `decision` / `line_settled` | `decision:<id>` | unchanged (row 03); `replacement_line` on `neither` |

**Statuses.** `second_reading` (job kind); `same_owner`, `same_family`, `reading_missing` (409, send).

**Functions**

| Function | File | Use |
| --- | --- | --- |
| `readingStatements(db, {page, attempt, agent, result, at?, comparison?: {reading, items: Item[]}})` | `src/desk/reading.ts` | the only way to fill a slot; guard: B empty, A as given, owner and family differ |
| `recordReading` | `src/desk/reading.ts` | the same through `write` |
| `decideLine` | `src/desk/reading.ts` | row 11's settle act; bars both owners; settles and pays on the last line |
| `align(a, b)`, `compare(a, b)`, `normalize(text)`, `agreedText(a, b, choices)`, `excluded(raw, start, end)`, `rule` | `src/desk/compare.ts` | the items of D-7 step 6; the open items and the items settled with B's span, after spacing, punctuation, case and layout are settled by rule; the line normalization of step 8; the agreed text of step 8 from the decided and B-settled spans (`Choice` = `{span, side}`); the exclusion test of step 7.1 for one side; `"layout-2"` |
| `partners(model, effort)`, `projectWinners(aKey, agents)` | `src/desk/pairs.ts` | the ranked copy of `pairs.json` at every measured effort (digest in its header) |
| `secondChoiceSql`, `secondFallbackSql`, `queueChoiceSql`, `firstReadLimit` (174) | `src/desk/leases.ts` | the choices and the throttle |
| `setHold(db, {action, key, sources})` | `src/desk/holds.ts` | unchanged: flips ledger status by `source` (an E2 id) |

**For row 10 (hidden tests and holds).** A test page is a page: its E2 receipt, page, agent, owner (`person`), family, model, effort, check result and time are all in E2, so the private pool joins on the E2 id; no reply, total or column here names test membership, and none may (invariant 5). A held, unpaid A must leave its slot before its page settles (row 03 carry note). Row 10 owns that act; what it must do in one batch, so nothing here is left pointing at a removed reading [cross-review A12, G10]: clearing A clears `reading_a`, `a_family`, `a_pair`, `a_at` and, if B is filled, B's columns too, and sets `state` back to `not_started`; clearing only B clears `reading_b`, `b_family`, `b_wait` and sets `state` back to `read_once`; either way the page's open lines close (status `returned`, as `neither` does, with no replacement), so the throttle and row 11 stop counting them. Old lines keep resolving their raw pair through `lines.comparison` → E4 `a`, `b`. `setHold` already flips ledger rows by source for work already paid.

**For row 11 (settle queue).** Open lines with spans, per page and, through today's `units.document`, per document; counts by `lines_unit_status` or `lines_open_collection`; `decideLine` unchanged except that a replacement copies the spans; the throttle reads the same open lines, so settling releases first reads.

**For row 12 (English).** A settled page has `settled_at`; its agreed text is A's raw text with each decided item's span replaced by the chosen side's span, and each item `compare` settled with B's span by B's, last first, then `normalize` once (D-7 step 8), from the raw pair in R2 (names in E1, through E4 `a` and `b`) and the E5 decisions [cross-review A1, G1]. Source passages are `<page id>/lN` with `lN` the line number in that agreed text, fixed at settlement (D-8); a page with no item is settled the moment its second send commits.

**For row 13 (Git).** Raw readings in R2 named by E1 `detail.texts`, their hashes in E1 `detail.pages`, the comparison rule in E4, the spans in `lines`, the decisions in E5: enough to rebuild every settled text and check it (invariant 1).
