## Why

Every page on the desk can be read once, and nothing reads it a second time. Rows 07 and 08 lease first reads of cut documents; row 03 built the slot guard, the comparison write and the settle-and-pay path, but nothing calls them from the desk, the guard does not check the reader's family, and a line has no way to point at the words that differ. Decisions 157, 182, 202 and 224 need a blind second reading by another owner and another model family, offered first to the best measured pair (and, once a page has waited a day, oldest first), compared on the server, paid when the page settles, and a brake on first reads while lines wait for people. The plan's note for integrators asks to watch how long pages wait for a second reader, by family. Walkthrough R021, R084 and R113 block the second-read journey until this exists.

## What Changes

- **Second-read jobs.** A new job kind, `second_reading`, in the lease, E1 and the reply, through the same `ask`, `keep`, `send`, `return` and `scan` and the same limits. A job is one current document with all its pages waiting for a second reading. An agent qualifies only if no first reading in the job is by its owner or its family (decision 157, fairness rule 1); the `taken` batch re-checks both.
- **Who gets which.** For every agent `ask` tries cutting (project agents), then second reads, then first reads (P57). A volunteer's agent is offered first the oldest page it is eligible for that has waited a day or more; otherwise the waiting page where it makes the best measured pair with the first reader, from a pinned copy of the benchmark's pair table at every measured effort, matched on model and effort (Fred's answer 1b), oldest first on ties; otherwise the oldest eligible page (answer 2). A project agent is offered a document, oldest first, only when every waiting page in it is a day old and the agent is that page's first reader's best measured partner among the project's agents (157).
- **Blind send.** The desk reads the first text from private storage, checks it against the first send's fingerprint, compares on the server and writes everything in the lease's one guarded batch. Nothing about the first reading reaches the second reader (invariant 3, 182). New refusals `same_owner`, `same_family`, `reading_missing`.
- **Comparison, `layout-2`.** Words and line breaks are compared exactly; runs of spaces and tabs and spacing at line edges are settled by rule (202), and so is a difference only in punctuation or case, by taking the first reading's text (Fred's answer 4b, the pilot's R1), from a fixed list of characters. Checkboxes, bracketed marks, digits and anything beside or between them, and apostrophes and hyphens inside a word always go to a person. Version 2 of the rule (P84) also settles layout with the same words in the same order (a blank line on one side, lines joined or split, a moved break) with the first reading's lines, and a word hyphenated across a line end on one side with the hyphenated side; lines in another order and a word split without a hyphen go to a person. Each other difference opens a line anchored to the first reading's line, storing byte offsets of both spans and the comparison event that names both readings, so rows 11 to 13 can show it and rebuild the agreed text.
- **Settle and pay.** A page that agrees settles in the same batch and pays both owners through row 03's ledger (224); a page with open lines waits for people (row 11).
- **Wrong cut.** Either reader can return a document with `boundary`; a recut ends second-read leases too.
- **Throttle.** No new first reads in a collection while it has more than 174 open lines (202, answer 5a).
- **Waits.** The minute totals add, by model family, pages waiting for a second reading, the oldest wait, and the mean time from first to second send, plus a count of pages waiting over a day; a read-only query tells the integrator why a page waits.
- **`agents.txt` version 5** with section "12. A second reading" and the wording slips the staging cut run found.

Not built here: agents settling lines (item 122, later row); the hidden test pool, holds and redo (10); the settle page (11); English (12); Git (13); rate limits, desk pause and pair reports (17); queue choice on screen (23); opening collections (29).

## What Fred should know

- The 20 staging pages read in row 07 have no recorded effort, so they go through the unmeasured path: Codex on the test account can second-read them; the project agent cannot (same account and family).
- A page whose first reader has no measured project partner waits for volunteers only; the waits by family and the "waiting over a day" count show it.
- The pair table is `pairs.json`, the source of the table 157 named, at low, medium and high effort (answer 1b): 297 cross-family pairs. It has no Gemini or `other` row, so those agents take the oldest-first path; an agent declaring another effort (`default`, `xhigh`, `max`) is unmeasured.
- The punctuation and case rule settles somewhat less than the pilot's 45%: the pilot's loose rule also settled checkbox answers and uncertainty marks, which now go to a person. The build measures the saving on the pilot's pages.
- Both cross-reviewers rejected the first draft; the accepted findings are applied and listed in `design.md` → Cross-review (spans that kept separators, line breaks now compared, project fallback per page, ordering by send time, safer parsing of the first text, tests that reach the claim guard and the recut).

## Capabilities

### New Capabilities

- `reading-pipeline`: second-read jobs and their choice, the hidden first reading, the blind send, the `layout-2` comparison and line spans, settling and paying second readings, the `boundary` return on a second read, the first-read throttle, and the waits by family.

### Modified Capabilities

None in `openspec/specs/` (empty until earlier rows are archived, P61). The deltas modify the unarchived contracts of rows 07 and 08:

- `job-desk` (row 07, as row 08 left it): the lease kind `second_reading`; `lease_held` repeats a second read as a document; the queue order; the throttle in the first-read choice; three refusal statuses; effort in E2; ledger rows on settlement; `agents.txt` version 5.
- `document-cutting` (row 08): `boundary` and `recut` apply to both reading kinds.

## Impact

- **New files:** `migrations/0007_reading_pipeline.sql`; `src/desk/compare.ts` (rule `layout-2`, `align`, `compare`, `normalize`, `agreedText`, `excluded`); `src/desk/pairs.ts` (pinned pair table at every measured effort, `partners`, `projectWinners`); `test/reading-pipeline.test.ts`; `docs/reading-pipeline-cost.md`.
- **Edits, named, with the callers of changed interfaces:**
  - `src/desk/reading.ts`: `readingStatements` takes `at` and `comparison: {reading, items: Item[]}` (items with spans instead of line ids), adds the family test to the slot guard, records effort in E2, writes the `units` A and B columns, `lines.comparison` and the E4 rule and E2 ids; `decideLine`'s replacement copies collection, comparison and spans. Callers: `src/desk/leases.ts` (`send`), `recordReading`, `test/desk-fixtures.ts` (`first`, `second`, `waiting`, whose signatures stay, so `test/points-ledger.test.ts`, `test/event-log.test.ts`, `test/database-operations.test.ts` and `test/job-desk.test.ts` call them unchanged).
  - `test/points-ledger.test.ts`: its expectations follow the new comparison (`lines` → `items`, line ids `a2:N`); nothing tested before goes untested [review of pull request 40, row 8].
  - `src/desk/leases.ts`: `secondChoiceSql` and `secondFallbackSql` (a volunteer's three calls: overdue, measured, oldest); `ask` order; `currentJob` (document for every kind but cutting; caller's family, model, effort, owner and project mark); the `taken` statement with a pass; `send` and `sendOutcome` for second reads; `returnLease` accepts `boundary` on every kind but cutting; the throttle in `queueChoiceSql` and the first-read guard; the holder-link predicate in `changedPage` (both reading kinds). Callers of `currentJob` and `returnLease`: `ask` and `src/desk/routes.ts` only.
  - `src/desk/cutting.ts`: the recut ends every non-cutting lease on a retired document.
  - `src/desk/routes.ts`: 409 `same_owner`, `same_family`, `reading_missing`.
  - `src/desk/totals.ts`: 19 new totals in the same scan; `test/shared-totals.test.ts` lists them.
  - `test/document-cutting.test.ts`: the recut test gains a live second-read lease.
  - `test/fixtures/pairs.json`: a byte-for-byte copy of the benchmark's `pairs.json` (240,502 bytes), which the pair test checks the 297 rows against.
  - `src/agents/agents.txt`, `test/agent-instructions.test.ts`, `test/job-desk.test.ts`: version 5 in one commit.
  - `test/job-desk.test.ts`, beyond the version literals: the scan_changed test gains the holder-link half (phase 5) and the queue plan test asserts `lines_open_collection` (phase 6), as the `job-desk` delta requires.
  - `test/desk-fixtures.ts`: `fooFighter` takes a family, model and effort; `secondReader` uses `gpt`; a negative same-family case stays.
- **Not touched:** `src/desk/write.ts`, `accept.ts`, `people.ts`, `holds.ts`, `export.ts` (new columns travel with `SELECT *`), `jobs.ts`, `src/registry/`, `src/index.tsx` (no route, page, cron or binding), `src/agents/keys.ts`, `src/accounts/`, `src/design/`, `public/`, other repositories.
- **Database:** five `units` columns, six `lines` columns, three partial indexes, a repeatable backfill of existing readings and lines.
- **Knowledge layer, in the implementation:** `README.md`, `CLAUDE.md` and `AGENTS.md` ("Where things live", "State"), `docs/decisions.md`.
- **Depends on:** rows 03 to 08 and the audit fixes on `main` at `24874f3`.
- **Outside the repository (Fred):** the six questions are answered (`design.md` → Answers, P81, P82); migration `0007` applied to staging before the final pull request merges. No new staging path: `/desk/*` is already bypassed (P62).
