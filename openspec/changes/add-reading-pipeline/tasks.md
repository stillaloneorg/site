TDD: the executor writes the tests first; the green suite ends each phase. Each scenario in `specs/reading-pipeline/spec.md` has one test with its exact title in `test/reading-pipeline.test.ts` (29 tests), plus the unit tests of `compare.ts` and `pairs.ts` named below, in the same file; the modified requirements of `job-desk` and `document-cutting` keep their existing tests in `test/job-desk.test.ts` and `test/document-cutting.test.ts`, updated where the delta changed a scenario, and the new "Desk instructions" scenario replaces the version test in `test/agent-instructions.test.ts`. Use minimal invented data, `app.request(req, undefined, env)` with the migrated local `DB` and `SCANS`, `test/desk-fixtures.ts` and row 06's key helpers. Seed readings at the wanted time through `readingStatements`' `at` (events are append-only and are never moved); other fixture rows may be moved. Run the minute job through `worker.scheduled`. The full suite runs once at the end of each phase.

Writer: the executor the integrator names at build time. The Claude session reviews the diff, runs the checks and commits. Every commit carries `Signed-off-by:`.

## 1. Proposal

- [x] 1.1 Read `main` at `24874f3`, the designs and code of rows 03 to 08, the planning files named by the prompt, decisions P1 to P77 and the staging cut run's notes. Recorded in `design.md` → Context
- [x] 1.2 Write `proposal.md`, `design.md` (D-1 to D-15, six Open Questions, "What rows 10, 11 and 12 can rely on") and the `reading-pipeline`, `job-desk` and `document-cutting` deltas
- [x] 1.3 `openspec validate add-reading-pipeline --strict` green
- [x] 1.4 One cross-review round in parallel (P14, P75): Astra high (Codex) and Gemini Neon high (Antigravity), read-only; matrix in `design.md` → Cross-review; accepted findings applied; validation green again
- [x] 1.5 Pull request `feat/add-reading-pipeline--proposal` → `feat/add-reading-pipeline`: PR 33, merged as `9043f63`

## 2. Gate: Fred approves the proposal

- [x] 2.1 Fred approves and answers Open Questions 1 to 6 (P81, P82: 1b, 2 refined, 3a, 4b, 5a, 6a); answers recorded in `design.md` → Answers and applied to the proposal, design, specs and tasks
- [x] 2.2 Proposal merged into the accumulator; `main` merged in. Implementation starts after this. Proof: `9043f63` (PR 33) on `feat/add-reading-pipeline`; `main` at `24874f3` is its ancestor (`git merge-base --is-ancestor`)

## 3. Schema, pair table, fixtures

- **Files:** `migrations/0007_reading_pipeline.sql` (D-1), `src/desk/pairs.ts` (D-2: the 297 cross-family pairs at low, medium and high), `test/fixtures/pairs.json` (a byte-for-byte copy of the benchmark's `pairs.json`, for the pair and rate test), `src/desk/reading.ts` (effort in E2, A and B columns, family in the slot guard, `Item[]` with spans, `at` for every page, E4 rule and E2 ids, `lines.comparison`, replacement copies comparison and spans; D-6, D-8, D-9), `test/desk-fixtures.ts` (`agent(id, owner, family = 'claude', model, effort)`; `secondReader` uses `gpt`; `second()` and `waiting()` keep their signatures and build synthetic items inside, so their callers do not change [cross-review A22]), `test/reading-pipeline.test.ts`.

- [x] 3.1 Write the tests below first; record the red run. Red 2026-12-02 13:31: `test/reading-pipeline.test.ts` failed to load (`Cannot find module '../src/desk/compare'`); 17 ledger, event-log, totals and database-operations tests failed on `comparison.lines` (fixtures now pass items)
- [x] 3.1.1 Another account in the same family and another family on the same account cannot fill B (the `recordReading` half; the desk halves in 4.1 and 5.1)
- [x] 3.1.2 A neither decision opens a replacement and keeps the passage waiting
- [x] 3.1.3 Keep one negative fixture with two `claude` readers of different owners and assert `recordReading` refuses it; correct the positive fixtures to `claude` + `gpt`
- [x] 3.1.4 Unit test of `pairs.ts`: every key equals SQLite's `json_array(model, effort)`; the header digest is `6bd478718ebb06190ffa7bd287e0ec9ed4bb45c5d95d80b2bb46c54ebac32c38` and equals the SHA-256 of `test/fixtures/pairs.json`; the table equals that file's cross-family `project/` pairs, 297 of them, pair by pair and rate by rate (`mean_over_run_pairs.both_wrong_same`), with no same-family or `smoke` pair; `partners('gpt-6.2-astra', 'high')` begins with the tied `claude-opus-5-5` `high` and `medium`; an effort outside low, medium and high returns no partner; ties in `partners` and `projectWinners` return every tied key
- [x] 3.2 Migration `0007`, `pairs.ts` and the `reading.ts` changes; record the green run and that the existing ledger, event-log, totals and database-operations tests pass unchanged. Green 2026-12-02 13:36: `npm run typecheck` clean, `npm test` 17 files, 214 tests, 12.2 s [measured]. Not quite unchanged: generated line ids `<attempt>:<n>` (D-8) replaced the literal ids `l1`, `l2`, `line-b`, `line-c` in `test/points-ledger.test.ts` and `test/database-operations.test.ts`, and the race test's third reader became `gemini` so two eligible readers still race; no assertion was weakened

## 4. Second-read offer and claim

- **Files:** `src/desk/leases.ts` (`secondChoiceSql` and `secondFallbackSql`; `ask` order cutting → second → first; the volunteer's three calls, overdue (`secondFallbackSql` with `?7` = now − 86400), measured and oldest, and the project agent's one call with every rate 0; `currentJob` returns `document` for every kind but `cutting` and the caller's family, model, effort, owner and project mark; the `taken` statement with a pass, the owner and family count and, for project agents, the age and winner count; the project-agent read for `projectWinners`), `test/reading-pipeline.test.ts`.

- [ ] 4.1 Write the tests below first; record the red run
- [ ] 4.1.1 An asking agent gets its best measured eligible second read at any measured effort, oldest first on ties
- [ ] 4.1.2 Another account in the same family and another family on the same account cannot fill B (the `ask` half and the `taken` statement bound directly to a barred document, which proves the claim guard on its own [cross-review A16])
- [ ] 4.1.3 An unmeasured volunteer gets eligible work and the day-old project fallback respects both guards
- [ ] 4.1.4 A repeated ask and a scan reveal nothing about the first reading
- [ ] 4.1.5 The second-read choice, the throttle and lines per document use indexes (the overdue call explained with `?7` = now − 86400); in the same phase a throwaway counting test records D1 rows read by one ask over an all-ineligible backlog (leased, returned, uncut, owner-barred) of 100 and 1,000 pages, written to `docs/reading-pipeline-cost.md` [cross-review A5]
- [ ] 4.1.6 A page that has waited a day goes first to any eligible agent
- [ ] 4.2 Implement D-3 to D-5; record the green run; mutations: removing the family test from the `taken` count turns 4.1.2 red; skipping the overdue call turns 4.1.6 red; a table filtered to `high` turns 4.1.1 red

## 5. Blind send and comparison

- **Files:** `src/desk/compare.ts` (D-7), `src/desk/leases.ts` (`send` for `second_reading`: A resolution, grouped R2 reads, safe parse, digest check, comparison, items to `readingStatements`; `sendOutcome` for the B slot, `same_owner`, `same_family`; the holder-link predicate in `changedPage`), `src/desk/routes.ts` (409 `same_owner`, `same_family`, `reading_missing`), `test/reading-pipeline.test.ts` (with a `describe` of pure `compare` unit tests), `test/job-desk.test.ts` (its scan_changed test, line 375 at `24874f3`, gains the holder-link half of the `job-desk` delta) [second review 4].

- [ ] 5.1 Write the tests below first; record the red run
- [ ] 5.1.1 Mixed pages after a recut keep their first receipts and the whole offer commits together
- [ ] 5.1.2 A retry returns the original receipt and a later send with changed text fails
- [ ] 5.1.3 Missing first text, a bad digest or a changed scan leaves the second slot empty
- [ ] 5.1.4 Accents, order, numbers, marks and a split word leave open lines while case and punctuation settle
- [ ] 5.1.5 An insertion found only in B and repeated words keep both exact spans
- [ ] 5.1.6 A spacing-only page settles and pays each eligible reader once
- [ ] 5.1.7 A waiting page counts as read twice and pays only after its last open line closes
- [ ] 5.1.8 `compare` unit tests: the worked page of D-7 (offsets, the `hrs`/`hrs.` item and the line-2 break settled by step 7, and the agreed text after B); `red car`/`red fast car`; an insertion and a deletion at the start of the page; an earlier length-changing decision before a later one; accented text with UTF-8 offsets; two adjacent changed lines that need opposite choices; every worked case of D-7, including `the the report` (A `[3, 8)`), a break moved one word later (`x y\nz w`/`x y z\nw`, one item on line 1 from `align`, either choice restoring that side, settled with A by `compare`) and a join followed by a change (`a b\nc d`/`a b c e`, one item); step 7, one case each: every character of P dropped at a word's edge and every character outside P kept; case folding of `Field`, `ÍNDICE`/`índice` settled and `ÍNDICE`/`INDICE` kept, `İ` unchanged; a run touching a digit kept (`21.40`, `1952.`, `-5`, `5200,10`); an inner apostrophe and each inner dash kept, `U.S.A.`/`USA` settled; a token folding to nothing left out; `word,word`/`word, word` kept; each glyph and stand-in of exclusion (a); a span starting inside an unclosed `[` kept; a line-break difference inside an otherwise punctuation-only item kept; the fallback of step 9 settles nothing; a property test on random pairs: the script equals the reference pseudocode of D-7 step 3, and choosing A or B everywhere gives `normalize(A)` or `normalize(B)`; at D × (N + M) just above W the page gets one item per line pair, and just below it does not [cross-review A1, A2, G1, G9; second review 1, 2, 3]
- [ ] 5.1.9 Another account in the same family and another family on the same account cannot fill B (the send half: on a two-page job, `same_owner`, `same_family` and B-slot `slot_taken`, each naming the first page, and neither page filled) [cross-review G8; second review 4]
- [ ] 5.1.10 Differences only in punctuation or case settle with the first reading's text
- [ ] 5.1.11 A checkbox difference goes to a person
- [ ] 5.1.12 A difference in or about a mark goes to a person
- [ ] 5.1.13 A number that differs only by a separator goes to a person
- [ ] 5.1.14 An apostrophe or hyphen inside a word goes to a person
- [ ] 5.1.15 A blank line on one side only settles with the first reading's lines
- [ ] 5.1.16 Lines joined or split with the same words settle with the first reading's lines
- [ ] 5.1.17 A line break moved past a few words settles with the first reading's lines
- [ ] 5.1.18 A word hyphenated across a line end on one side keeps the hyphenated side
- [ ] 5.1.19 Lines in a different order go to a person
- [ ] 5.1.20 A word split at a line end without a hyphen goes to a person
- [ ] 5.1.21 A layout difference that comes with a different word goes to a person
- [ ] 5.1.22 `compare` unit tests of step 7.5 (P84): every worked example of D-7 step 7.5 with its spans and side; settled sides swapped for (i), (ii) and (iv); a hyphen break on both sides kept; `well-⏎known`/`well-known` kept and `well-⏎known`/`wellknown` settled with the hyphenated side; each of `-`, `‐`, `‑` makes a hyphen break and `–` does not; a hyphen after a digit (`12-⏎13`) makes none; an item with an exclusion settles layout only with words equal as written (`[stamp: A⏎B]`/`[stamp: A B]` settles, `[?Sighting?]⏎here`/`[?sighting?] here` stays); punctuation or case together with a layout change settles; the line-pair fallback settles no layout; the property test of 5.1.8 extended: with A chosen on every open item, the agreed text's folded words joined with no separator equal A's, so no settled item changes a word
- [ ] 5.2 Implement D-6 to D-9 (the greedy forward alignment of D-7 step 3; `align` exported for the tests and the measurement of 7.5; the rule `layout-2`); record the green run; in the Workers runtime, measure CPU time and peak memory of `compare` on one page at D × (N + M) = W (two texts with nothing in common, and two 64 KB texts) and of a whole 20-page send of 64 KB texts at W, with its R2 bytes; if one page takes more than 50 ms, lower W in the rule before the first comparison runs anywhere and record why; W is then fixed [cross-review A17, G11; second review 2]

## 6. Wrong cut, throttle and waits

- **Files:** `src/desk/leases.ts` (`returnLease` accepts `boundary` on every kind but `cutting`; the throttle in `queueChoiceSql` and the first-read `taken` guard), `src/desk/cutting.ts` (`l.kind <> 'cutting'` in the recut ending), `src/desk/totals.ts` (D-12), `test/reading-pipeline.test.ts`, and three named exceptions to the prompt's file list: `test/document-cutting.test.ts` (its recut scenario gains a live second-read lease; `boundary` on a cutting lease still 400), `test/shared-totals.test.ts` (its exact list of totals gains the 19 new keys) [cross-review A22, G13] and `test/job-desk.test.ts` (its queue plan test, line 292 at `24874f3`, also asserts a search of `lines_open_collection`) [second review 4].

- [ ] 6.1 Write the tests below first; record the red run
- [ ] 6.1.1 Either reader can return a wrong cut and a retired lease cannot send
- [ ] 6.1.2 A collection over its limit refuses new first reads and resumes at the limit
- [ ] 6.1.3 Minute totals show waiting pages, oldest wait and mean send-to-send time by family, with a gap on read failure
- [ ] 6.2 Implement D-10 to D-12, with the throttle's limit as the constant `firstReadLimit` = 174 in `leases.ts`; record the green run; mutations: `firstReadLimit` changed to 173 (`OFFSET 173`) turns 6.1.2 red; `sendCut` back to `l.kind = 'reading'` turns 6.1.1 and the `document-cutting` recut test red; measure the throttle's rows visited with 175 counted lines and 500 open lines on held pages

## 7. Instructions, knowledge layer and cost

- **Files:** `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts` (version literals) in one commit (D-13); `README.md`, `CLAUDE.md`, `AGENTS.md`, `docs/decisions.md`, `docs/reading-pipeline-cost.md`.

- [ ] 7.1 `agents.txt` version 5 in one commit: `Version: 5`, `select(.version == 5)`, `"version": 5` in every JSON example; section 6 rows `same_owner`, `same_family`, `reading_missing`; sections 7 to 10 as D-13; new "12. A second reading" with a `second_reading` reply, a send, a retry and a `boundary` return; the test of the heading list gains section 12. Every example checked against `routes.ts`, `leases.ts` and `cutting.ts`. Test: "The agent file, its examples and desk replies agree on version 5"
- [ ] 7.2 In the same commit, the wording slips the staging cut run found (2026-12-02, `stg08-cut.out.md`, last section), each checked against the code:
  - [ ] 7.2.1 Section 11, received example: say that ids start with the project id (`sample/notes` is file `notes` of project `sample`). Keep `"lease"`: the run said the real reply has none, but `cutOutcome` returns it (checked at `558f289` and `24874f3`)
  - [ ] 7.2.2 Section 11, `flagged`: absent on a first cut; present on a recut and possibly an empty list when the file only gained pages
  - [ ] 7.2.3 Sections 8 and 11, keep cadence: keeping more often than every five minutes is accepted and moves the expiry only once five minutes have passed
  - [ ] 7.2.4 Sections 7 and 11, `language`: the language the pages are written in, for every kind, cutting included
  - [ ] 7.2.5 Section 6 (outside section 11, same run): each wait is the reply's `retry_after`; an edge rate limit (429) on any route means stop and tell the person, while pairing's `429 too_early` still means wait and check again [cross-review A21]
  - [ ] 7.2.6 Section 11: the cutting job is offered "before any reading job", not "before a first read" [cross-review G13]
- [ ] 7.3 `README.md`, `CLAUDE.md` and `AGENTS.md`: "Where things live" (`compare.ts`, `pairs.ts`, `0007`, cost note, the reading-pipeline test) and "State" (second reads, comparison, settling by rule, throttle, waits); list the affected callers of `readingStatements`, `recordReading`, `decideLine`, `currentJob`, `returnLease` and `sendCut`
- [ ] 7.4 `docs/decisions.md`: one row per accepted design decision and one for Fred's answers
- [ ] 7.5 `docs/reading-pipeline-cost.md`: D1 calls, statements, rows read and written and R2 operations and bytes per second-read ask and send as a formula of N pages, from a throwaway counting test as in `docs/job-desk-cost.md`; the plans of the second choices, the throttle and lines per document; the backlog walk of 4.1.5; the `compare` CPU and memory of 5.2; the saving of `layout-2`: a throwaway script runs `align` and `compare` on the pilot's 73 page pairs of both pairs (`06-pilot/digitisation`) and records the share of items step 7's punctuation and case test settles against the pilot's 45%, how many it keeps for each exclusion, and the share and per-page decisions step 7.5 settles against the line-break measurement's 5.5 to 5.9 per page (P84); minute-job CPU and rows read before and after; the integrator's read-only "why a page waits" query of D-12
- [ ] 7.6 `npm run typecheck`, `npm test` and `openspec validate add-reading-pipeline --strict` green, times [measured]; P21 checked: no file under `public/`, `src/design/`, `src/accounts/` changed and no HTML route added; `/agents.txt` bytes before and after [measured]

## 8. Staging (owed after the final merge, on Fred's word)

- [ ] 8.1 Before anything else, with no live lease on staging: one query counts ARX 0197 pages by state, live leases, and the E2s in `reading_a` with their agents; then apply `0007` (as P62 and P76 did) and record how many units it backfilled (expected 20 with `a_family = 'claude'`, `a_pair` `NULL`). Merge the final pull request right after; once the new Worker serves, re-run the three backfill statements and check `SELECT count(*) FROM units WHERE reading_a IS NOT NULL AND a_family IS NULL` is 0 [cross-review A11]
- [ ] 8.2 The integrator session (never the Codex session that will read B) verifies row 07's 20 first readings before counting them: each E2's E1 `submitted` names an object that exists; each page's text SHA-256 in that object equals E1's; and each text is the page it names (read against the scan, no private person's name copied into the report). Nothing of A goes into the Codex prompt, which carries only `/agents.txt` version 5 and the agent's key [cross-review A14]
- [ ] 8.3 Codex on the test account (P63, decision 216) reads `/agents.txt` version 5, asks, and gets second reads of the four documents of ARX 0197 (`d001` to `d004`), through the unmeasured path; Claude Code on the project account asks and is offered none of them (same owner and family as A). Every page ends with two readings by different owners and families
- [ ] 8.4 Before its send on one document, the second reader returns that document with `boundary`; the project agent recuts (the flag-and-recut part P76 left for this row); then the re-offered document's second read [cross-review A15]
- [ ] 8.5 Record per page the open lines including zeros, their mean, and compare the mean with the pilot figure that applies under Answer 4 (b) and P84, 5.5 (Opus + Astra) to 5.9 (Sonnet + Sol) line decisions per page with the safe layout kinds settled and the pilot's looser punctuation rule [measured: `settle-exp/linebreaks/REPORT.md`]; count the open items whose words are equal but whose lines are in another order or split without a hyphen; the waits by family read back from the totals with their units; boundary returns; seconds per call; D1 and R2 cost. Staging does not reach 174 lines; the limit is covered by 6.1.2
- [ ] 8.6 Verify slot pairs (owner and family differ on every page), `pages_read_twice`, and settled credit: no ledger row for the project account, one `reading` row for the test account per page settled by rule. Fred settles the open lines later as himself (row 11). Keep private persons' names, page texts and any future test answer out of the report
