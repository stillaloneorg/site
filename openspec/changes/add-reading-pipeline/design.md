## Context

Row 09 gives each page a blind second reading. It extends rows 03, 05, 06, 07 and 08 and rebuilds none of them. The facts below were read on `main` at `24874f3` (rows 01 to 08 and the audit fixes of PR 30). Nothing is archived yet (P61), so the contracts of earlier rows are their `openspec/changes/<id>/` folders and the code. Each fact the row prompt asked me to check was checked on disk; where it differed, the disk wins and the row says so.

| Fact | Where | Consequence here |
| --- | --- | --- |
| `ask` runs `cuttingChoiceSql`, then `queueChoiceSql`; the first-read `taken` statement stores `{"expires_at", "pages": {"<unit>": "<scan_use>"}}` and no kind; `leases.kind` defaults to `reading`. | `src/desk/leases.ts` (`ask`), `src/desk/cutting.ts`, `migrations/0006_document_cutting.sql` | A second-read choice runs between them (D-4). A lease, E1 or reply without a pass stays a first read (D-3). |
| `currentJob` returns `document` only when `kind === "reading"`, and treats every other kind as a file job (`file`, `flagged`). | `src/desk/leases.ts` (`currentJob`) | A second-read reply, including on `lease_held`, needs `document`: the test becomes `kind === "cutting"` (D-3). |
| A first send stores `[{page, text, sha256}]` in one private object `attempts/<lease id>-<SHA-256 of the object>.json` (named after its content since the audit fixes; row 07's staging send may carry the older name). E1 `submitted` (`<lease>:ended`) holds the name in `detail.texts` and each page's text SHA-256 in `detail.pages`. | `src/desk/leases.ts` (`send`) | A's text is found by reading the name from E1, never by rebuilding it (D-6). The prompt's `attempts/<lease>.json` is the older name; the later audit fix wins. |
| E2 `work` / `reading`, key `attempt:<lease>:<page>`, holds person (owner), agent, family, model, team, `detail = {"result"}`; no effort. `units.reading_a` points to it and the state becomes `read_once`. A first reading opens no line, E4 or ledger row. | `src/desk/reading.ts` (`readingStatements`) | Effort is added to E2 `detail` at submit (Open Question 1). The page's A side is copied to new `units` columns for the choice and the totals (D-1). |
| `readingStatements(db, {…, comparison: {reading, lines: string[]}})` checks `reading_a = comparison.reading`, an empty B slot and different owners; fills `reading_b`, sets `waiting`, writes E4 `items` / `compared` (key `comparison:<page>:<attempt>`, `n` = line count), inserts `lines` and runs its private `settlePage`. No family test. `recordReading` wraps it; `send` composes it into the lease batch. | `src/desk/reading.ts` | The slot guard gains the family test (157 makes it mandatory). `lines` becomes a list of items with spans (D-8). Nothing calls the comparison path from the desk yet. |
| `settlePage` writes one `reading` ledger row per non-project owner of the two E2s, with `effectiveTeam` and the month at the accepting event, and sets `read_twice` and `settled_at` once no line is open. `ledger` is `UNIQUE (source, work, unit)`. | `src/desk/reading.ts`, `src/desk/accept.ts`, `migrations/0001_desk.sql` | Pay needs no new code (D-9). |
| `lines(id, unit, status, opened_at, closed_at)`; `decideLine` bars either reader's owner; `a` or `b` closes the line `decided`; `neither` closes it `returned` and opens a replacement `crypto.randomUUID()` on the same unit, then checks settlement. | `migrations/0001_desk.sql`, `src/desk/reading.ts` (`decideLine`) | A line has no offsets and no collection. D-8 adds both; the replacement copies them. A queue id is not a passage id (row 08 D-2). |
| `agents.owner`, `family`, `model`, `effort` exist. Family is fixed (`409 family_fixed`); model and effort change through `POST /agents/me`. Families are one of `claude`, `gpt`, `gemini`, `grok`, `muse`, `other`; model and effort are trimmed text without control characters, at most 60 and 20 characters. | `src/agents/routes.tsx`, `src/agents/pairing.ts` | The pair is matched on the model and effort recorded with A's reading, not the agent's current ones (D-2). |
| `sendOutcome` names `slot_taken` when any sent page has `reading_a` set. | `src/desk/leases.ts` | It checks the B slot for a second read and names `same_owner` and `same_family` (D-6). |
| `returnLease` accepts `boundary` only when `kind === "reading"` and clears `files.cut_at`; `sendCut` ends only `l.kind = 'reading'` leases on retired documents. | `src/desk/leases.ts`, `src/desk/cutting.ts` | Both widen to every kind but `cutting` (D-10). |
| `publishTotals` computes every total in one scan of `units` filtered by `text_use <> 'held'`; `pages_read_twice` already counts `waiting`; `lines_waiting` counts open lines on pages not held. `readTotals` returns `null` for any missing value. | `src/desk/totals.ts` | Waits by family join the same scan, from `units` columns, with no join (D-12). |
| `agent()` in `test/desk-fixtures.ts` gives every agent family `claude`; `second()` and `waiting()` fill B from the same family. | `test/desk-fixtures.ts` | With the family guard those positive fixtures fail. The fixture takes a family; `secondReader` uses `gpt`; one negative case keeps two `claude` readers. |
| Row 07's staging send: Claude Code on the project account read all 20 pages of ARX 0197 in one send (receipts 13 to 32, version 3) [measured: `docs/job-desk-cost.md`]. Row 08's staging cut placed them in `d001` to `d004` (pages 1, 2, 3–17, 18–20; receipt 35) [measured: `14-panel/prompts/review-fixes/stg08-cut.out.md`]. All 20 pages are `read_once` with E2s that carry no effort. | staging runs | The staging second read is Codex on the test account, through the unmeasured path (D-4); the project agent can never fill B on pages its own account read. |
| `agents.txt` is version 4, 16,372 bytes [measured: `wc -c src/agents/agents.txt`]. Its pairing command selects `.version == 4`. | `src/agents/agents.txt` | Version 5 (D-13). |
| Workers Paid is confirmed [measured: row 03 design, dashboard check 2026-12-01]. | `openspec/changes/add-event-log-and-records/design.md` | The server-side comparison runs inside the send's CPU allowance; its bound is in D-7. |

**The pair table (prompt: verify axes, ordering, coverage, revision).** Decision 157 names `11-benchmark/build/scoreboard-latest/pairs-high.md`. Checked on 2026-12-02:

- **Axes.** "Wrong together %" (both readers write the same wrong word: a second read cannot catch it) and "Sent to a person %" (the readers disagree), means over the 9 run-1..3 × run-1..3 combinations, words compared loosely, on real pages with an answer key [measured: `pairs-high.md`].
- **Ordering.** Ascending by "Wrong together", 0.81 (Opus 5.5 + Astra 6.2) to 4.37 (Luna 6 + Terra 6.1) [measured: `pairs-high.md`]. The ranking here uses that axis; "sent to a person" is not used.
- **Coverage.** 45 rows: every pair of 10 models at high effort, 33 across families and 12 within one (Claude–Claude 6, GPT–GPT 6), which 157 rules out [measured: `pairs-high.md`]. Its source `pairs.json` holds every effort: 435 pairs among 30 project rows (10 models × low, medium, high), 297 of them across families, each over 18 documents, 9,263 word positions and 9 run pairs, plus 93 pairs involving three `smoke` rows of one document [measured: `pairs.json`]. All 45 high rows of the markdown equal `pairs.json` to the printed precision [measured: comparison script, 2026-12-02].
- **Revision.** Neither file carries a revision or digest. `pairs-high.md` is dated 2026-11-30 and is 3,488 bytes, SHA-256 `56467f648cfc42b7c483f231ff5ee1b0ef17537f73461e8fe31206703616ed63`; `pairs.json` was written 2026-12-02 08:23, SHA-256 `6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38` [measured: `shasum -a 256`]. By default the copy pins the `pairs-high.md` digest (Open Question 1). Its Grok row has run 3 at 37 of 42 documents [measured: `pairs-high.md` header].
- **Missing ranks.** No Gemini row and no `other` row, so a Gemini or `other` agent is always unmeasured. No effort other than low, medium and high (an agent declaring `default`, `xhigh` or `max` is unmeasured). Grok's row is the unversioned id `grok`. Decision 157 itself calls the table preliminary: the answer key was adjudicated by Opus, which likely favours Claude readers, and Fred's B2 audit is the independent check (decision 157).

Planning sources read: `12-plan/README.md`, `00-brief.md`, `plan-final.md` (rows 09 to 13, "Note for the integrators"), the row 07 and 08 prompts; `data-inventory/sources.md` (E1, E2, E4, E5, R3, R4, R7, F-02, F-03, F-10, F-11, F-12), `freshness.md`, `gaps.md`, `figures.md`; `walkthrough/results.md` (R021, R054, R067, R073, R083, R084, R087, R088, R113); `14-panel/decisoes.md` P1 to P77; `INTEGRACAO.md` (queue suggestion, row 03 review carry notes); `comum-executoras.md` (Performance); `08-brainstorm/decisions-2026-11-28.md` (58, 85, 93, 95, 102, 125, 157, 178, 182, 187, 199, 200, 202, 205, 212, 217, 224) and `points-badges-site/settled.md` (fairness rules 1 and 4); `11-benchmark/build/scoreboard-latest/pairs-high.md` and `pairs.json`; `06-pilot/digitisation/pilot-results.md`, `followup-results.md` (section A) and `settle-exp/REPORT.md` ("Document replay"); `14-panel/prompts/review-fixes/stg08-cut.out.md`.

## Goals / Non-Goals

Goals: every readable page of a cut document gets a second reading from an agent of another owner and another family, without seeing the first; each caller is offered its best measured pair first; the two texts are compared on the server by a fixed spacing rule; a page that agrees settles and pays at once, other differences open lines anchored to A's lines with exact spans into both raw texts; first reads slow down when lines pile up; the integrator sees how long pages wait by family.

Non-goals (owned elsewhere): agents settling lines (item 122, P70, P75, its own later row); the hidden test pool, holds, redo and release (10); the settle page and the order people see (11); English (12); Git, `file.yaml`, published texts and audit (13); rate limits, a desk-wide pause and pair reports (17); queue choice on screen (23); opening collections (29).

Left out to keep the change small: a `pairs` table in D1 (the ranked copy lives in code, D-2); a separate queue table (indexes on `units` serve the choice, D-4); holding work for a better partner (Open Question 2 rejects it); a stored per-page "who can read this" report (the waits by family, the day-old count and one read-only integrator query show a fallback that found nobody, D-12); storing the agreed text (it is derived from the raw pair, the rule and the decisions, D-7); a time window for the mean wait (all time, D-12); a check that a declared family matches the model (declared, not verified, R021); rule R1, settling moved line breaks, or any rule beyond horizontal spacing (Open Question 4); skipping the cutting choice for volunteers' agents (one indexed query, row 08's behaviour; not this row's).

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
- Existing E2s carry no effort, so the backfill leaves `a_pair` `NULL` and those pages take the unmeasured path (Open Question 1). On staging that is the 20 pages of ARX 0197. Lines opened before `0007` have no comparison or spans (none exist outside tests: no caller opened lines before this row).
- **Rollout.** An old Worker still serving after `0007` (or after a rollback) can fill an A slot without these columns, and such a page would be invisible to the second choice. The three backfill statements of `0007` are therefore repeatable and are re-run by hand (`wrangler d1 execute`, copied from the migration; no new file) after the new Worker serves and after any roll-forward [cross-review A11]; the staging check is `SELECT count(*) FROM units WHERE reading_a IS NOT NULL AND a_family IS NULL` = 0.
- No `CHECK` on new columns and no table rebuild: `units` and `lines` keep their rows.
- The nightly export reads `SELECT *`, so the new columns travel with no change to `export.ts` or its round-trip test (the prompt asks for that only when a table is added).

### D-2. The pair table: a pinned ranked copy in code (Open Question 1)

- `src/desk/pairs.ts` holds, by default, the 33 cross-family rows of the table decision 157 names, `pairs-high.md` (full SHA-256 `56467f648cfc42b7c483f231ff5ee1b0ef17537f73461e8fe31206703616ed63`, written in a header comment), each as `[model a, model b, rate]` with effort `high` on both sides and `rate` = "Wrong together %" [measured: `pairs-high.md`]. Its short names map to the model ids of its source `pairs.json` (`opus-5-5` → `claude-opus-5-5`, `6.2-astra` → `gpt-6.2-astra`, `grok` → `grok`, `muse-wonder-full` → `muse-wonder-full-1.0`, and so on) [measured: `pairs.json` row ids]. Each model has a family (`claude-*` → `claude`, `gpt-*` → `gpt`, `grok` → `grok`, `muse-*` → `muse`). Same-family rows are left out (157). Option 1b would take the 297 cross-family pairs of `pairs.json` at all three efforts instead [cross-review A9: 157 names the high table]. A refresh is a reviewed pull request that replaces the rows and the digest; nothing is fetched at run time.
- A **pair key** is `json_array(model, effort)` in SQL and `JSON.stringify([model, effort])` in TypeScript; model and effort contain no control characters, so both produce the same string. A test asserts this for every key in the table, and that every row's rate equals `pairs-high.md` (parsed in the test from a copy of the 33 rows in `test/fixtures/pairs-high.md`, whose SHA-256 is the header's).
- `partners(model, effort)` returns the measured partners of other families, lowest rate first, as `[{k, r}]`. Equal rates are equal ranks; the choice breaks the tie oldest first.
- Matching is exact: the A side is A's E2 model and effort at submit time, the caller side is the caller's current model and effort. Anything else (another effort string, a model id the table lacks, a model id with a suffix the tool adds, an old E2 without effort) is **unmeasured**.
- `projectWinners(aKey, projectAgents)` returns the pair keys among the project's registered agents (not removed, owner not deleted, held or paused included) that have the lowest rate with `aKey` in another family; every project agent on a winning key qualifies, so tied and parallel agents all qualify [cross-review A4, G6]. A held or paused winner does not promote the runner-up: the page waits and shows in the waits (D-12). It runs only when the caller is a project agent.

Sample ranks at high effort [measured: `pairs-high.md`]: Astra 6.2's partners begin Opus 5.5 (0.81 %), Sonnet 5.5 (0.92 %), Haiku 5.5 (1.01 %), Grok (1.04 %). Opus 5.5's begin Astra 6.2 (0.81 %), Grok (1.42 %), Terra 6.1 (1.51 %), Sol 6.2 (1.54 %). Grok's begin Astra 6.2 (1.04 %), Fable 5.2 (1.38 %), Opus 5.5 (1.42 %). Each Claude or GPT model has 6 cross-family partners, Grok and Muse 9.

### D-3. A second-read job: kind `second_reading`

- `leases.kind`, E1 `taken` `detail.kind` and the reply's `kind` take the new value `second_reading`. A lease, E1 or reply without a pass stays what row 07 wrote: `reading` is a first read, and an E1 `taken` with no `kind` is a first read. No old row is rewritten (invariant 12).
- The reply, `201 leased`, has the shape of a first read: lease, expiry, `kind`, `document`, project, language, and per page `page`, `holder_page` and either `scan` and `scan_sha256` or `holder_link`. Nothing about A: no text, no hash, no object name, no line count, no reader.
- `currentJob` returns `document` for every kind but `cutting`, so `lease_held` repeats a second-read job as a document. Its page filter is the first read's (still readable).
- Same limits as row 07: 20 minutes, kept every 5, at most 2 hours, one live lease per agent of any kind, the minute sweep, Remove and paused projects end it.

### D-4. Choosing a second read (Open Question 2)

**Queue order.** For every caller `ask` runs: the cutting choice (project agents, row 08 D-4), then the second-read choice, then the first-read choice (P57: second reads before first reads; row 08: cutting first). A named project limits all three. Within the second-read choice the order is R113's: the named project filters, then the pair rule, then oldest first.

**Eligible page.** A unit `f` in an open collection with `state = 'read_once'` and `reading_a` set, readable (`text_use = 'publish'` and shown, or holder-linked with a stored link), its file cut, its document with no live lease and not returned by this agent with `unreadable`, `out_of_time`, `other` or `boundary`, and no readable `read_once` page of the same document read first by the caller's owner or the caller's family (so the caller qualifies for every page the job would carry, Open Question 3). A's owner is E2's `person`; A's family is `units.a_family`.

**Ranking.**

1. **A volunteer's agent** (owner without `people.project`): its measured partners first, lowest rate first, then oldest A first; only if none is eligible, a second statement offers the oldest eligible page of any other family, measured or not [cross-review A5: the fallback walk runs only after a measured miss]. An unmeasured caller (a Gemini agent, an unknown effort) goes straight to the oldest walk. No eligible volunteer is turned away (157).
2. **A project agent** (decisions 58, 199): only documents in which **every** readable `read_once` page has an A sent at least a day ago (`a_at <= now − 86400`, the clock starting at A's passing send) and an A key whose `projectWinners` include this agent's key [cross-review A3, G7: no page rides along on another page's eligibility]. A document with any unmeasured, younger or other-winner page is not offered to project agents: it waits for volunteers and shows in the waits (D-12).
3. "Oldest" is the lowest `a_at`, then the lowest unit id (the brief's "oldest passing A send, then stable page id") [cross-review A7, G2]. A send passes one `at` to every page's `readingStatements`, so all pages of one send share `a_at`. The job is the document of the chosen page; for a volunteer, its other waiting pages ride along whatever their age.
4. Rejected (Open Question 2): holding work for one polling interval for a better-ranked partner.

Worked cases, with rates from `pairs-high.md` [measured]:

- Waiting: page X, A by Opus 5.5 high, sent 10:00; page Y, A by Sonnet 5.5 high, sent 09:00; page Z, A by an Opus agent that declared effort `default`, sent 08:00. A volunteer's Astra 6.2 high asks: rates Opus 0.81 %, Sonnet 0.92 %, Z unmeasured. It gets X, then Y, then Z.
- A volunteer's Gemini agent asks: no measured partner; it gets Z, the oldest of the other families.
- Page W, A by a volunteer's Grok high, waiting 26 hours; the project has Claude Code on Opus 5.5 high and Codex on Astra 6.2 high. Rates with Grok: Astra 1.04 %, Opus 1.42 %. The winner is Astra; only Codex is offered W. Had A been the project's own Codex, no project agent could fill B (same owner).

**The choice, two statements** (`secondChoiceSql` and `secondFallbackSql`, in `src/desk/leases.ts` next to `queueChoiceSql`):

```sql
-- secondChoiceSql (measured):
-- ?1 now  ?2 named project or NULL  ?3 caller  ?4 caller's owner  ?5 caller's family
-- ?6 ranked keys [{"k": <pair key>, "r": <rate>}]
-- ?7 latest a_at allowed: ?1 for a volunteer, ?1 − 86400 for a project agent
SELECT u.collection, u.document
FROM projects p JOIN json_each(?6) k
JOIN units u ON u.id = (SELECT f.id FROM units f
  WHERE f.collection = p.id AND f.state = 'read_once' AND f.a_pair = k.value ->> '$.k'
    AND f.a_at <= ?7 AND <waiting f>
  ORDER BY f.a_at, f.id LIMIT 1)
WHERE p.state = 'open' AND p.kind = 'collection' AND (?2 IS NULL OR p.id = ?2)
ORDER BY k.value ->> '$.r', u.a_at, u.id LIMIT 1

-- secondFallbackSql (volunteers only, after a measured miss): the same with
-- json_each(?6) over the other families, f.a_family = k.value, and ORDER BY u.a_at, u.id.
```

`<waiting f>` is: readable; `EXISTS (files c WHERE c.id = f.file AND c.cut_at IS NOT NULL)`; no live lease on `f.document` (`leases_document`); no return of `f.document` by `?3` with the four reasons (`leases_document`, event key); and `NOT EXISTS (SELECT 1 FROM units g JOIN events ga ON ga.id = g.reading_a WHERE g.document = f.document AND g.state = 'read_once' AND <readable g> AND (ga.person = ?4 OR g.a_family = ?5))` (`units_document`, primary key). For a project agent, `?6` holds only the keys whose winners include the caller, and `<waiting f>` adds `NOT EXISTS` a readable `read_once` page `g` of `f.document` with `g.a_at > ?7` or `g.a_pair` not in `?6`. Each correlated subquery seeks `units_second_pair` or `units_second_family` on `(collection, key)` with `a_at` as a range, and reads in `(a_at, id)` order. Seeks per ask: open collections × ranked keys, at most 9 keys per caller (a Grok or Muse caller) [measured: `pairs-high.md`], plus, on a miss, open collections × 5 families. The caller's family, model, effort, owner and project mark come from the read `currentJob` already makes (it gains those columns); a project agent's `ask` adds one read of the project's registered agents (a handful of rows) for `projectWinners`.

**Cost bound.** A candidate page that fails `<waiting f>` (its document leased, returned by this caller, uncut, or barred by owner or family) is stepped over, one index row and a few primary-key probes each. A backlog of such pages in one collection and key is walked on each ask; the build measures D1 rows read on an all-ineligible backlog of 100 and 1,000 pages and records it in `docs/reading-pipeline-cost.md` (task 4.1.5) [cross-review A5]. The plans are asserted to contain no `SCAN` of `units`, `lines` or `events` (a subquery co-routine or `json_each` may scan) [cross-review G3].

**Taking.** The first-read `taken` statement gains a pass: for `second_reading` its `pages` CTE selects the document's readable `read_once` pages in a cut file and counts those whose A `person` is the caller's owner or whose `a_family` is the caller's family, and, for a project agent, those with `a_at > ?7` or an `a_pair` outside the bound keys; the key is `NULL` unless that count is zero and the rest of row 07's guard holds (agent active and not held, owner not deleted, project open, no live lease for agent or document, not returned by this agent). The lease row gets `kind = 'second_reading'`; E1 `detail` is `{"kind":"second_reading","expires_at":…,"pages":{…}}`. The rank among volunteers is queue policy and stays in the choice; the guard re-checks what protects invariants 3 and 4, fairness rule 1, 157 and the project fallback (owner, family, age and winner for project agents, cut, readable, leases). A lost race refuses the batch and `ask` chooses again, as row 07 D-4.

### D-5. Which pages travel after a recut (Open Question 3)

A second-read job is one current document and carries every readable `read_once` page of it, one atomic send (P57). After a recut a document can hold pages in every state and first readings from different sends, owners and families:

- `not_started` pages go to a first read; `waiting`, `read_twice` and `finished` pages keep their filled slots and are not offered.
- The caller must qualify for every B page (D-4); if one A shares its owner or family, the document is not offered to it. If no single eligible agent qualifies for all, the document waits and its pages show in the waits by A's family (D-12). Splitting a document into separate jobs is rejected: a job is a whole document (P57).
- A first read and a second read of one document never run at once: a document has at most one live lease.

### D-6. The blind send

`POST /desk/send` on a `second_reading` lease reads `pages` exactly as a first read (row 07 D-5 steps 1 to 4: lease, ownership, ending, format, fingerprints, 64 KB per text). Then:

1. **Resolve A, one read.** For each offered page: `units.reading_a`, the E2 key `attempt:<A lease>:<page>`, the A lease id parsed from it (lease ids hold no `:`), E1 `<A lease>:ended` with action `submitted`, its `detail.texts` (object name) and `detail.pages` entry for the page (A's text SHA-256). Pages of one B lease can come from several A sends after a recut. A page whose `reading_a` is empty or whose E1 is not found answers `409 reading_missing`.
2. **Fetch A, grouped.** One R2 `get` per distinct object; parse; for each page take its entry and check `SHA-256(text)` equals E1's hash. A missing object, text that is not JSON, an array whose entries are not `{page, text, sha256}` strings, a missing or repeated entry for the page, or a different hash answers `409 reading_missing` with `page`, writes nothing and stores nothing [cross-review A13, G10]. Parsing is caught inside the send, so no exception message (which could quote the text) reaches the error handler or a log; the desk writes no log line for it (invariant 6: Workers Logs exclude `/desk/*`). Missing or damaged A leaves B unaccepted (Risks).
3. **Compare** each page with D-7: `compare(aText, bText)` returns the items with their spans.
4. **Store B's texts** in `attempts/<lease id>-<SHA-256>.json`, as a first read.
5. **One batch**, `write(db, "lease", "<lease>:ended", …)`: E1 `submitted` with `{texts, pages}` under row 07's guard (lease live and this agent's, agent not removed or held, project open, permissions and fingerprints unchanged); the lease end; then per page `readingStatements(db, {page, attempt: "<lease>:<page>", agent, result: "passed_checks", at, comparison: {reading: <A's E2 id read in step 1>, items}})`, with one `at` for every page of the send. `items` is `Item[]`, `Item = {a_start, a_end, b_start, b_end}` in item order; `readingStatements` names the lines `<lease>:<page>:<n>` and writes their collection and E4 id. The shared slot guard requires `reading_a` equal to that id, `reading_b` empty, A's owner different from the caller's owner and `a_family` different from the caller's family. All pages commit or none.
6. **Outcome.** `sendOutcome` reads back once, as today. For a `second_reading` lease the per-page checks become: B slot filled or `reading_a` no longer the id of step 1 → `409 slot_taken`; A's owner equals the caller's → `409 same_owner`; A's family equals the caller's → `409 same_family`; each with `page`. `scan_changed`, `lease_expired`, `project_paused`, `held`, `removed`, `not_your_lease` keep their meaning. A send on a lease that ended `submitted` answers the first receipts when every text SHA-256 equals E1's, and `400 bad_submission` (`text`) otherwise, before any R2 read (row 07 D-5 step 3). "Same body" means the same page texts, as in row 07: a retry that changes only an echoed fingerprint also gets the first receipts [cross-review A20]. The reply is row 07's: `{"status":"received","lease":…,"receipts":[{page, receipt}]}`, with no line count.

**Holder links in the send guard.** Row 07's `changedPage` checks `text_use`, `scan_use` and a shown page's fingerprint, but not that a holder-linked page still has its stored link, so a page whose link was removed during the lease could still be sent. The guard and its read-back add `OR (u.scan_use = 'holder_link' AND u.holder_url IS NULL)`, answered `scan_changed`, for both reading kinds [cross-review A18; one predicate, no new status].

`same_owner` and `same_family` are reachable only when records change under a live lease (a row 10 redo, a hand fix): the taken guard already refuses both. They exist so the read-back names the guard that failed instead of a database error (row 07 D-7). Agent's action for each: return the job and ask again.

Exclusions (invariant 3, decision 182): no offer, repeated ask, scan, receipt, retry reply or refusal carries A's text, its hash, its object name, a diff or a line count. B's scans and holder links are served as for a first read. Raw texts stay in private R2 until row 13 (P57).

### D-7. The comparison rule `spacing-1` (Open Question 4)

`src/desk/compare.ts`, a pure function of the two raw texts, with its rule name recorded in E4 so row 13 can re-run it from Git. The default follows the row prompt's Open Question 4 word for word: horizontal spacing and line edges only; line breaks and line order are kept [cross-review A10].

1. **Line breaks.** `\r\n`, `\r` and `\n` each end a line; line breaks before the first and after the last token of the page are ignored (page edges are line edges).
2. **Tokens.** A **word token** is a maximal run of characters other than space (U+0020), tab (U+0009) and line breaks. Each line break between two word tokens is a **break token** (a blank line is two). Two tokens are **equal** when both are break tokens (all three forms of break are equal to each other) or both are word tokens with the same characters. Each token keeps its exact characters, its UTF-8 byte start and end in its raw text, and its line number, counted from 1; a break token's line is the line it ends. Nothing is lowercased, stripped or looked up: punctuation, case, accents, digits, marks such as `[illegible]` and every other character stay as written. No dictionary, no model, not the pilot's loose scorer.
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
7. **Settled by rule.** Everything outside the items: runs of spaces and tabs, spacing at line edges, and line breaks at the page edges. A moved line break or a missing or extra blank line is a difference (option 4c would settle it).
8. **Agreed text.** Start from A's raw text; replace each decided item's A span with the chosen side's span, last span first so earlier offsets stay valid; then `normalize` once: per line, runs of spaces and tabs become one space and line edges are trimmed; blank lines are kept; lines join with `\n`; the page is trimmed of leading and trailing line breaks. A page with no item has the agreed text `normalize(A)`. Nothing is stored: the raw pair, the rule and the decisions reproduce it.
9. **Bound** [second review 2]. Step 3 does at most about (N + M) × (D + 1) steps and keeps at most (D + 1) × (N + M + 1) integers, so the cap is a work bound: when D × (N + M) > W, with D the length of the shortest edit script, the comparison stops at the first such d and returns the line-pair fallback instead. D is a property of the two texts, so whether a page falls back does not depend on the implementation. **W = 2,000,000.** It lets a 3 KB page, about 1,100 tokens on the two sides [estimated: about 6 bytes per token with its separator], reach D = 1,818 token edits, about 200 times the pilot's highest pair mean of 8.7 decisions per page at R0, each a few words [estimated; `followup-results.md` section A], and a 64 KB page, about 22,000 tokens on the two sides [estimated], D = 90. The worst shape at W, two texts of 707 tokens with nothing in common (D = 1,414), took 12 ms and 6 MB of trace in a typed-array prototype on Node 26 [measured 2026-12-02, not in the Workers runtime]. W is chosen once: the build measures one page at W and a whole 20-page send of 64 KB texts at W in the Workers runtime (task 5.2) before Fred approves the implementation, and if one page takes more than 50 ms [estimated budget] W is lowered before the first comparison runs anywhere. From then W is part of `spacing-1`; a change to it is a new rule name [cross-review A17].
   **Line-pair fallback.** Each side's tokens are split at its break tokens into lines numbered from 1 (a side with tokens has one line more than it has break tokens; a side without tokens has none). A line spans from its first word token's start to its last word token's end; a blank line is empty at the end of the break token before it. With `L` the smaller line count, item i < L spans line i on each side and is anchored to line i; item L spans, on each side, from the start of line L to the end of that side's last line, so the longer side's extra lines join the last item [cross-review A2]. When one side has no line, one item anchored to line 1 spans the other side from its first token's start to its last token's end, against an empty span at 0. Every line pair is an item, equal or not, and each line stays decidable on its own.

Worked page (invented text; byte offsets [measured: the reference implementation of steps 1 to 9 and `node` byte counts, 2026-12-02]):

```text
A: "REPORT  NO. 12\nDate: 3 March 1952 \nObject seen at 21.40 hrs\nover the  north field."            (82 bytes)
B: "REPORT NO. 12\nDate: 3 March\n1952\nObject seen at 21.40 hrs.\nover the north feild.\n[signature]" (92 bytes)
```

- The double spaces and the trailing space after `1952` are settled by rule.
- Item 1, A line 2: B broke the line before `1952`. A `[28, 29)` ` ` (between `March` and `1952`), B `[27, 28)` `\n`.
- Item 2, A line 3: A `[55, 59)` ` hrs`, B `[53, 58)` ` hrs.` (punctuation stays a difference).
- Item 3, A line 4: the change `field.`/`feild.` and the line `[signature]` found only in B, at the end of the page, are one hunk: A `[75, 82)` ` field.`, B `[73, 92)` ` feild.\n[signature]`.
- Agreed text if a person chooses A, B and B: `REPORT NO. 12\nDate: 3 March 1952\nObject seen at 21.40 hrs.\nover the north feild.\n[signature]`. Three lines open; the page goes to `waiting`.

Repeated words, edges and moved breaks, each with the script step 3 gives [measured: reference implementation]:

- A `the the report` against B `the report`: the first `the` is matched and the second deleted. A `[3, 8)` ` the `, B `[3, 4)` ` `; choosing B gives `the report`, choosing A keeps both words.
- A `red car` against B `red fast car`: A `[3, 4)` ` `, B `[3, 9)` ` fast `; choosing B gives `red fast car`.
- A `new start of page` against B `start of page`: A `[0, 4)` `new `, B empty at 0. The reverse is the same with the sides swapped.
- A `x y\nz w` against B `x y z\nw` (a break moved one word later): `x`, `y` equal; A's break deleted; `z` equal; B's break inserted; `w` equal. The two break-only hunks have only `z` between them, so they make one item on line 1: A `[3, 6)` `\nz `, B `[3, 6)` ` z\n`. Choosing A gives `x y\nz w`, choosing B `x y z\nw`.
- A `o p\nq r s` against B `o\np q r s2`: the moved break is one item on line 1, A `[1, 4)` ` p\n`, B `[1, 4)` `\np `; `s`/`s2` is a second item on line 2, A `[7, 9)` ` s`, B `[7, 10)` ` s2`.
- A `a b\nc d` against B `a b c e` (lines joined, then a change before the next shared break): one item on line 1, A `[3, 7)` `\nc d`, B `[3, 7)` ` c e`.
- Case (`Field`/`field`), order (`12 NO.`/`NO. 12`), numbers (`1952`/`1925`), accents (`ÍNDICE`/`INDICE`, offsets counted in UTF-8 bytes) and conflicting marks (`[illegible]`/`north`) each leave an item (R1, R2 and R3 are not applied).

### D-8. What a line points to

- **A line row** (R4) gains `collection` (for the throttle, D-11), `comparison` (the id of its E4 `compared` event) and `a_start`, `a_end`, `b_start`, `b_end`: UTF-8 byte offsets into the two raw texts.
- **E4** `items` / `compared` keeps its key and `n` and gains `detail` `{"rule":"spacing-1","a":<A's E2 id>,"b":<B's E2 id>}`. The E2 ids are fixed in an append-only event, so a line resolves its raw pair through `lines.comparison` → E4 → the two E2 keys → their E1 `submitted` events (object names and SHA-256s), even after row 10 empties a slot [cross-review A12]. That pair, the offsets and the rule name are the least data that recovers both ordered spans. The anchor line (1-based, D-7 step 5) is not stored and cannot be read off the offsets, since a span can start on the line before its anchor (it starts at the end of the shared token before it); re-running `compare` on the raw pair gives it [second review 6].
- **Line ids** are `<B lease>:<page>:<n>`, `n` from 1 in item order: one second read per page, so they never repeat; replacements keep `crypto.randomUUID()`. Neither is a passage id (row 08 D-2).
- **A `neither` decision** closes the line `returned` and its replacement copies `unit`, `collection`, `comparison` and the four offsets, so row 11 never follows a chain to show it; E5 `detail.replacement_line` still links them for audit.
- **After a recut** a line follows its page: `lines.unit` joined to today's `units.document`.
- **Passage numbers** (row 08 D-2 left them to rows 11 to 13) [cross-review A19]: `lN` is the 1-based line number in the page's agreed text (D-7 step 8). The agreed text is fixed once the page settles, by its second send or by the last decision, so the numbers are fixed then on both paths and never reused; rows 12 and 13 compute the same numbers from the same inputs. Nothing is stored here.
- **Counts for row 11.** Open lines of one document: `units_document` for its pages, then `lines_unit_status` per page. Open lines of one collection: `lines_open_collection`. Open lines per document of a collection: `lines_open_collection` joined to `units` by primary key, grouped by `document`. Each reads only open lines [cross-review A6]. Nearest-to-finished first matters: in the human-only replay it finished six documents instead of two in the first ten simulated minutes [measured in a replay simulation, at an assumed 10 s per decision: `settle-exp/REPORT.md`, Document replay]. Ordering the settle queue is row 11's; P57's "oldest first, no steering by hand" governs the agents' job queue only.

### D-9. Settle and pay

No new pay code. In the same batch as the send, `readingStatements` with `comparison` fills `reading_b`, writes `b_family` and `b_wait`, sets `waiting`, writes E4, inserts the items and runs `settlePage`:

- **No item** (`spacing-1` found only spacing): the page settles in that batch: `settled_at`, `read_twice`, and one `reading` ledger row per non-project owner of the two E2s, each with its E2 as `ledger.source`, `acceptance` and `pointsPerUnit` from `accept.ts`, the effective team and month at the accepting event, under `UNIQUE (source, work, unit)` (decisions 95, 202, 224; invariant 13).
- **Items open:** the page stays `waiting` with no reading credit; `decideLine` (row 11's caller) settles and pays when the last line closes. `pages_read_twice` already counts waiting pages (P24). No `finished` event here; a foreign-language document counts as finished only with English and publication (205, rows 12 and 13).
- Project owners earn nothing (`p.project = 0`, decisions 58, 199).

### D-10. A wrong cut on a second read

- `returnLease` accepts `boundary` on every kind but `cutting` (which keeps `400 bad_submission`, `reason`), writes E1 `returned` and clears `files.cut_at` in the same batch, as row 08 D-7.
- `sendCut`'s statement that ends live leases on retired documents takes every kind but `cutting` (`l.kind <> 'cutting'`), with reason `recut`.
- `flagged`, `recut` and `page_settled` are reused unchanged: `flagged` already reads `boundary` returns of any lease on the document.
- New reads wait for the recut: both choices and both `taken` guards require a cut file.
- A recut keeps readings, lines, their spans, `a_at`, `b_wait`, ledger rows and stored texts on their pages (row 08 D-6). A retired lease's later send gets `410 lease_expired` before anything is stored.

### D-11. Slowing first reads (Open Question 5)

- `queueChoiceSql` and the first-read `taken` guard gain, for the collection: `NOT EXISTS (SELECT 1 FROM lines l JOIN units w ON w.id = l.unit WHERE l.collection = <collection> AND l.status = 'open' AND w.text_use <> 'held' LIMIT 1 OFFSET 174)`, with 174 the constant `firstReadLimit` [cross-review G3; second review 7]. Above 174 open lines new first reads in that collection are refused; at 174 they may start; as decisions close lines they resume, read on fresh records at choice and claim. It runs once per candidate collection.
- Rows visited: at most 175 counted lines plus the open lines on held pages of that collection, which the filter steps over [cross-review A6]; `lines_open_collection(collection, unit)` gives the unit without reading `lines`, and `units` is probed by primary key. Held pages are row 10's and few; the build measures a held-heavy case.
- Live jobs, second reads, cutting and other collections continue. A refused first read gives `no_work` (or the next collection's work).
- The predicate is `lines_waiting`'s (open, page not held), restricted to the collection through `lines_open_collection`.
- 174 = 20 pages × 8.7 line decisions per page [estimated: ARX 0197 page count × pilot R0 rate, Sonnet + Sol, `followup-results.md` section A], about 29 person-minutes at 10 s each [estimated: `followup-results.md` assumption]. One constant, `firstReadLimit` = 174, in `leases.ts`, used as the `OFFSET` above [second review 7]; revisit with row 11's timing.

### D-12. Waits in the minute totals (Open Question 6)

`publishTotals` keeps its one scan of `units` (`text_use <> 'held'`) and gains, for each family `f` of `claude`, `gpt`, `gemini`, `grok`, `muse`, `other`, with `?1` the publish time (the statement's one binding, `.bind(at)`) [cross-review G4]:

| Total | SQL in the same scan | Unit |
| --- | --- | --- |
| `second_waiting_<f>` | `count(*) FILTER (WHERE state = 'read_once' AND a_family = 'f')` | pages, by A's family |
| `second_oldest_wait_<f>` | `?1 - min(a_at) FILTER (WHERE state = 'read_once' AND a_family = 'f')` | seconds since A's send, by A's family |
| `second_mean_wait_<f>` | `round(avg(b_wait) FILTER (WHERE b_family = 'f'))` | seconds from A's send to B's send, by B's family, all time |
| `second_waiting_day` | `count(*) FILTER (WHERE state = 'read_once' AND a_at <= ?1 - 86400)` | pages whose A is at least a day old and still has no B |

Values are numbers or `null`: a family with no waiting page has count 0 and oldest wait `null`; a read failure gives `null` for every total (invariant 2, row 03). No join and no new index: the columns of D-1 make these filters on the scan that already runs. The staging run reads both figures back with their units. `test/shared-totals.test.ts` lists every total and gains the 19 new keys.

**Why a page waits** (Open Question 3, "report why") [cross-review A8]. The day count is an age, not a diagnosis. `docs/reading-pipeline-cost.md` carries one read-only query for the integrator (`wrangler d1 execute`, no route): for each read-once document older than a day, whether it has a live lease, its pages' A owners, families and pair keys, and the registered project agents' keys, to set against `pairs.ts`. Nothing is stored for it.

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
| What 157's table measures | 157 ("42 documents"); `pairs.json` (18 documents with truth, 9,263 positions) | Both stand: 42 is the benchmark, 18 the real pages with an answer key behind the pair axes; the copy pins `pairs-high.md` by default, `pairs.json` under option 1b (D-2) |
| Pair table by model or by family | R021 (Agent setup recorded only a family); row 06 now records model and effort | Decided: pairs match model and effort recorded with A's reading (D-2) |
| Line breaks as spacing | 202 ("spacing-only") and the prompt's default (horizontal spacing, line order kept); the pilot's R0 counted word differences only, not line breaks (`followup-results.md` section A) | Default: a moved line break is a difference; settling it is option 4c; staging counts break-only items apart to compare with R0 (D-7, Open Question 4) |
| A cutting reply's `lease` field | Staging cut run ("no `lease` field"); `cutOutcome` returns it | The code wins; only the id wording changes (D-13) |

## Expected cost (P21)

Binding calls per request, counted as in `docs/job-desk-cost.md` [estimated: count of the calls in this design; corrected after the cross-review, A22]; rows, plans, bytes and seconds are measured in `docs/reading-pipeline-cost.md` at build.

| Call | D1 calls | R2 | Rows written |
| --- | --- | --- | --- |
| ask, second read | key (2), current job (1), project state (1 if named), cutting choice (1), project agents (1, project agents only), measured choice (1), fallback choice (1, volunteers after a measured miss), `write` lookup and batch (2), job pages (1): 8 to 10 | | 2 (E1 `taken`, lease) |
| ask, first read | as row 08 plus the measured and fallback choices (2, empty) and the throttle inside the first choice | | as row 07 |
| send, second read of N pages | key (2), lease (1), A resolution (1), `write` lookup and batch (2), outcome (1): 7 | 1 get per distinct A object (1 unless a recut mixed sends), 1 put | 2 + N × (E2, unit, E4) + items + settle (≤ 2 ledger rows + 1 unit per agreeing page) |
| send, retry | as row 07: 4 | none | 0 |
| minute totals | unchanged: one scan of `units`, 19 more aggregates | | 1 |

Diff: at most about W = 2,000,000 steps and a trace of at most (D + 1) × (N + M + 1) integers per page, capped by the work bound (D-7 step 9); the build measures CPU, peak memory and R2 bytes of a whole 20-page send at W. Second choice: index seeks on `units_second_pair`, at most open collections × 9, then on a miss `units_second_family`, open collections × 5 [measured key count: `pairs-high.md`; estimated seeks]. Throttle: at most 175 counted rows per collection plus open lines on held pages (D-11). Minute job: CPU and rows read before and after, on the test database and on staging. Lines per document: open lines only. No plan scans `units`, `lines` or `events`; no benchmark fetch per call; no shared counter in a batch (P24).

**Pages (P21).** No page, asset, stylesheet or browser script changes: no file under `public/`, `src/design/` or `src/accounts/` and no route that renders HTML. Every page keeps its budget with 0 bytes added [measured: file boundary of this change]. `/agents.txt` is a text file for agents, not a page under the site-shell budget; it grows from 16,372 bytes [measured] by about 3 KB for section 12 and the slips [estimated: section 11's size].

## Risks

- **A second read can wait without end.** A page whose A is unmeasured, or whose best project partner is barred, is offered only to volunteers. It shows in `second_waiting_<f>`, `second_oldest_wait_<f>` and `second_waiting_day`; paid server readers are the plan's fallback and are not built (plan-final, "Note for the integrators").
- **Missing or damaged first text blocks a document.** Every second reader of it gets `reading_missing` and returns it with `other`, which skips it for that agent. Row 10's redo or row 13's repair re-reads A; the integrator finds such pages with the query of D-12 (accepted: R2 writes precede every receipt, so this needs a lost or altered object).
- **Walking past ineligible pages.** The choice steps over, a few primary-key probes each, pages whose document is leased, returned by the caller, uncut, or holds an A of the caller's owner or family. A large such backlog is walked on each ask; measured at build on 100 and 1,000 pages (D-4, task 4.1.5) before Fred approves the implementation.
- **Model ids must match exactly.** An agent that declares a model id the table lacks, with a suffix or another spelling, is unmeasured and gets the oldest walk; `agents.txt` already asks for the id "as your tool reports it".
- **One owner, several accounts** can still fill both slots (fairness rules, accepted risk at launch; hidden tests are row 10's).
- **Declared family.** Family is declared, not checked (R021); a mislabelled agent passes the family guard.
- **The pair table is preliminary** (157): Opus adjudicated the answer key, which likely favours Claude readers; refreshes are reviewed pull requests.
- **Race of two sends with different texts on one lease** leaves an unreferenced object (row 07 Risks, P72). Unchanged.
- **A mean over all time** lags a recent change in waits; the oldest wait is the live signal.

## Rollback

Second leases exist only on staging. Before reverting the staging Worker, let live `second_reading` leases end (send, return, or expire within 20 minutes): the old `currentJob` would show one as a file job. Revert the Worker and keep the schema: the new columns and indexes are ignored by the old code, and `0007` never has to be undone. Readings, receipts, raw attempts, E4, lines, ledger rows and events stay (append-only). Do not run row 03's full reset, which erases accounts, agents and cuts.

## Open Questions for Fred

Answer as "1a, 2a"; the proposed default is what the build uses unless Fred says otherwise. The six questions are the row prompt's, word for word; a design note under some says how the design reads it.

1. **Which pair table and effort?** Proposed: a small ranked copy pinned to a checked benchmark revision, refreshed by review. Record effort at submit. An old E2 missing effort follows the unmeasured path.
   - (a) Default: the 33 cross-family rows of `pairs-high.md`, the table decision 157 names, in `src/desk/pairs.ts`, pinned by its full SHA-256; effort recorded in every new E2; an agent not on `high` is unmeasured. (b) The 297 cross-family pairs of its source `pairs.json` at low, medium and high, pinned by that file's SHA-256: more agents measured, but a wider table than 157 named.
   - Design note: Gemini and `other` agents are unmeasured under both (Context, "Missing ranks"). The cross-review moved the default from (b) to (a) (A9).
2. **Which second read does a caller get?** Proposed: offer the eligible read where the caller makes the best measured pair with A, oldest first on ties. With no measured pair, offer the oldest eligible read. No eligible volunteer is turned away (157). After a day also offer the work to the project reader that makes the best measured pair with A. If absent or ineligible, report the wait and keep offering to volunteers. Reject holding work for one polling interval for a higher-ranked partner.
   - (a) Default, as proposed (D-4). (b) Hold a page for one polling interval for a higher-ranked partner: rejected in the proposal; it adds a reservation state and slows every second read.
   - Design note: "the project reader that makes the best measured pair with A" is read as the winner among the project's registered agents (decision 157: "today Astra, or Opus when Astra read first"); every project agent on the winning model and effort qualifies; a held or paused winner makes the page wait rather than promoting the runner-up. For a project agent every page of the document must meet the day and winner rules.
3. **Which pages travel after a recut?** Proposed: one current document, all readable pages still needing that pass, one atomic send. B must qualify for every B page. Preserve filled slots. If no single reader qualifies, leave the job waiting and report why.
   - (a) Default, as proposed (D-5). (b) Split such a document into one job per group of pages a reader qualifies for: against P57's whole-document job.
   - Design note: "report why" is the waits by A's family in the totals plus the integrator's read-only query of D-12; no per-document reason is stored.
4. **What spacing and punctuation can be settled?** Proposed: “spacing only, as decided in 202”. Collapse horizontal space or tab runs between the same tokens and trim line edges. Preserve word boundaries and line order. R1 punctuation/case alone removed about 45% of line decisions, with word residual unchanged at 0.118 to 0.142% [measured: followup-results.md]. This includes words both dropped and numbers both misread. Loose scoring ignores punctuation and cannot establish correct published punctuation. Only Fred can extend 202 to R1. R2 (reading order) and R3 (a mark on one side wins) were measured and are not proposed. R3 replaces correctly read words with `[illegible]` [measured: followup-results.md].
   - (a) Default: spacing only (`spacing-1`, D-7): spaces and tabs between the same words and at line edges; a moved line break or a missing blank line stays a difference. (b) Also R1: differences only in punctuation or case take A's text. (c) Also settle moved line breaks and blank lines between the same words in the same order, keeping A's lines.
   - Design note: the pilot's R0 counted word differences only, so under (a) staging may open more lines per page than R0 where readers broke lines differently; the staging report counts break-only items apart so the two can be compared. The cross-review narrowed the default from (c) to (a) (A10).
5. **How many waiting lines stop first reads?** Under 202, use R0 (every difference) as the expected rate: 7.3 (Opus + Astra) to 8.7 (Sonnet + Sol) line decisions per page. The other rules, R1 to R3, gave 3.1 to 4.8 [measured: followup-results.md, section A]. Proposed: 20 pages × 8.7 = 174 waiting lines per collection [estimated: ARX 0197 page count × pilot R0 rate], about 29 person-minutes at an assumed 10 s per decision [estimated: followup-results.md assumption]. Revisit with row 11 timing.
   - (a) Default: 174 per collection (D-11). (b) Another number, named by Fred.
6. **Which wait does the integrator see?** Proposed: in the minute totals, group pages waiting for B by A's model family and show their count and oldest wait since A sent. For pages with both sends, show the mean time from A's send to B's send by B's model family. Read back both figures and their units on staging.
   - (a) Default, as proposed (D-12), plus one count of pages waiting over a day. (b) Without the day count.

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
| E4 `items` / `compared` | `comparison:<page>:<lease>:<page>` | `n` = items opened; `{"rule":"spacing-1","a":<A's E2 id>,"b":<B's E2 id>}` |
| E5 `decision` / `line_settled` | `decision:<id>` | unchanged (row 03); `replacement_line` on `neither` |

**Statuses.** `second_reading` (job kind); `same_owner`, `same_family`, `reading_missing` (409, send).

**Functions**

| Function | File | Use |
| --- | --- | --- |
| `readingStatements(db, {page, attempt, agent, result, at?, comparison?: {reading, items: Item[]}})` | `src/desk/reading.ts` | the only way to fill a slot; guard: B empty, A as given, owner and family differ |
| `recordReading` | `src/desk/reading.ts` | the same through `write` |
| `decideLine` | `src/desk/reading.ts` | row 11's settle act; bars both owners; settles and pays on the last line |
| `compare(a, b)`, `normalize(text)`, `rule` | `src/desk/compare.ts` | items with spans; agreed text; `"spacing-1"` |
| `partners(model, effort)`, `projectWinners(aKey, agents)` | `src/desk/pairs.ts` | the ranked copy (digest in its header) |
| `secondChoiceSql`, `secondFallbackSql`, `queueChoiceSql`, `firstReadLimit` (174) | `src/desk/leases.ts` | the choices and the throttle |
| `setHold(db, {action, key, sources})` | `src/desk/holds.ts` | unchanged: flips ledger status by `source` (an E2 id) |

**For row 10 (hidden tests and holds).** A test page is a page: its E2 receipt, page, agent, owner (`person`), family, model, effort, check result and time are all in E2, so the private pool joins on the E2 id; no reply, total or column here names test membership, and none may (invariant 5). A held, unpaid A must leave its slot before its page settles (row 03 carry note). Row 10 owns that act; what it must do in one batch, so nothing here is left pointing at a removed reading [cross-review A12, G10]: clearing A clears `reading_a`, `a_family`, `a_pair`, `a_at` and, if B is filled, B's columns too, and sets `state` back to `not_started`; clearing only B clears `reading_b`, `b_family`, `b_wait` and sets `state` back to `read_once`; either way the page's open lines close (status `returned`, as `neither` does, with no replacement), so the throttle and row 11 stop counting them. Old lines keep resolving their raw pair through `lines.comparison` → E4 `a`, `b`. `setHold` already flips ledger rows by source for work already paid.

**For row 11 (settle queue).** Open lines with spans, per page and, through today's `units.document`, per document; counts by `lines_unit_status` or `lines_open_collection`; `decideLine` unchanged except that a replacement copies the spans; the throttle reads the same open lines, so settling releases first reads.

**For row 12 (English).** A settled page has `settled_at`; its agreed text is A's raw text with each decided item's span replaced by the chosen side's span, last first, then `normalize` once (D-7 step 8), from the raw pair in R2 (names in E1, through E4 `a` and `b`) and the E5 decisions [cross-review A1, G1]. Source passages are `<page id>/lN` with `lN` the line number in that agreed text, fixed at settlement (D-8); a page with no item is settled the moment its second send commits.

**For row 13 (Git).** Raw readings in R2 named by E1 `detail.texts`, their hashes in E1 `detail.pages`, the comparison rule in E4, the spans in `lines`, the decisions in E5: enough to rebuild every settled text and check it (invariant 1).
