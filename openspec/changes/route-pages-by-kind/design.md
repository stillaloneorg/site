## Context

What `main` (493c637) has, read before writing:

| Fact | Where |
| --- | --- |
| A job is a whole document. A first read leases a document and offers its pages that are not started and readable. The choice checks each open collection's first-read limit (about 350 rows a collection with no held pages, 1,350 with 500 open lines on held pages [measured: `docs/reading-pipeline-cost.md`]), walks `units_first_read` past uncut, leased and returned documents for one unit per collection, oldest `opened_at` first, then takes the oldest across collections. | `queueChoiceSql`, `firstReadAllowed` and the first-read take in `ask`, `src/desk/leases.ts` |
| `ask` tries, in order: disputes (top tier only), cutting, second reads, English rounds, science slot d, third readings, flag checks (both top tier only) and science slot c, description checks (top tier only), science slot b, first reads, science slot a. | `ask` in `src/desk/leases.ts` |
| `queueChoiceSql` is also read by Home's next-job panel. | `src/home/page.tsx` |
| A named ask for an `approved` collection proceeds for a project account's agent, and its cutting lease is sent as on an `open` one. | `ask` in `src/desk/leases.ts`, `projectAllowed` in `src/desk/leases.ts`; `add-collection-onboarding` ("Cutting before opening") |
| The cut send takes `documents` only: ranges of `holder_page` numbers. The `submitted` event keeps `{"documents": ranges}`; a resend compares that list. The batch writes the new document on the units whose document changes, and nothing else on them. | `sendCut`, `cutOutcome` in `src/desk/cutting.ts`; `add-document-cutting` ("Documents and their identifiers", "Sending a cut", "Recuts") |
| `send` answers 410 `lease_expired` for an ended lease that was not submitted before it reads any field. | `send` in `src/desk/leases.ts` |
| Each agent has a declared `family`, `model` and `effort`; the agent changes model and effort with `POST /agents/me`, which refuses effort `default`. | `migrations/0004_agent_pairing.sql`, `src/agents/routes.tsx`, `validEffort` in `src/agents/pairing.ts` |
| `data.json` has 60 rows over 13 models, each with `model`, `effort` and the mean index per kind of page. It does not give the pages per kind or a per-kind interval. | `src/benchmark/data.json`, `Row` in `src/benchmark/page.tsx` |
| An idle agent asks about every 300 seconds (`Retry-After` on `no_work`, `kept` and the pauses), about 290 asks a day; a working agent asks again after each job, which can be more often. | `reply` in `src/desk/routes.ts`; `agents.txt` ("After each job, take the next one") |
| Every launch collection is cut before the first one opens. | `docs/launch.md` C4 |

## Goals / Non-Goals

Goals: every page cut from now on has a kind (Fred, D-818); an agent whose model reads handwriting poorly takes an unflagged document before a handwritten one when both wait; nothing else changes for anyone.

Non-goals: routing any kind but `handwritten_text` and `form_handwritten`; routing second reads or any other job kind; a bound on how long a handwritten document waits; labelling pages already cut by any way but the one-off load of D-6 (Fred 771a); points; showing the label anywhere.

## Decisions

### D-1. Where the kind comes from

The cutter names the kind of every page it could see in the cut send, as `"kinds"`: an object whose keys are the `holder_page` numbers, in canonical decimal (`"1"`; `"01"`, `"1.0"` and `"0"` are invalid), of exactly the pages the lease offered with a scan or a holder link, and whose values are one of 15 kinds. A page offered with neither (held back, or listed without an image) gets no key and keeps `page_kind` NULL: none of the 15 kinds means unknown, and `blank` asserts no content. The set is read from the lease's own `taken` event (each page's offered `scan_use`, `none` for a page without an image), so it never changes during the lease and a file that grew still answers 409 `scan_changed`. Uniqueness is that of the parsed object: `JSON.parse` keeps the last of duplicate keys, and the desk does not look for duplicates in the raw body. The kinds are the 15 of list v2 (Fred 745a), from the page-type survey (`ai/claude/20261213-sa-page-type-survey.md`: 346 production pages of the six open collections labelled blind by Opus 5.5 and GPT-6.3 Astra, 85.8% agreement, the 49 disputes settled by Fable 5.2). The kind is the page's layout, never its subject. Names and definitions are the list's, word for word:

| Kind | Definition | Benchmark group |
| --- | --- | --- |
| `typed_text` | running text from a typewriter: letters, memoranda, reports, statements, transcripts, summaries, continuation pages. A typed page with a few printed headings but no blanks to fill is typed_text. | typed |
| `typeset_text` | a printed publication: newspaper or magazine clipping, journal or book page, newsletter, press release, printed bulletin. Anything from a computer printer is computer_printout, not typeset_text. | typed |
| `computer_printout` | text from a computer or word processor: database or incident record printouts, emails, modern reports with fields and headings. | typed |
| `teletype` | a teletype, telex or cable message, in capitals, with routing lines and date-time groups. | teletype |
| `form_typed` | a pre-printed form with blanks to fill, filled mainly by typewriter or computer. | form |
| `form_handwritten` | a pre-printed form with blanks to fill, filled mainly by hand. | form |
| `handwritten_text` | running text written by hand: letters, notes, logs, manuscripts. | handwritten |
| `table` | rows and columns of values, or a list laid out as a table (document indexes, data tables). | other |
| `card` | an index card or record card, including Blue Book's project record cards, typed or handwritten. | other |
| `cover_sheet` | a sheet that routes or labels another document: cover sheets, routing slips, envelopes, title sheets, title slides. | other |
| `photograph` | a photograph or a video or sensor frame, with or without a caption. | other |
| `drawing` | a sketch, diagram or illustration, by hand or printed, with or without notes. | other |
| `map` | a map or chart of a place. | other |
| `blank` | nothing to read: an empty page, show-through, punch holes, a stray mark, or a pre-printed form left unfilled. | other |
| `mixed` | two or more of the above, each taking a large part of the page. | other |

The benchmark group column is the mapping to `data.json`'s five kinds: `typed_text`, `typeset_text` and `computer_printout` to typed; `form_typed` and `form_handwritten` to form; `handwritten_text` to handwritten; `teletype` to teletype; the rest to other. Only handwriting routes: a document is flagged when any page is `handwritten_text` or `form_handwritten`. The mapping is documented, not coded.

The field is optional on the wire, so an agent on an older `agents.txt` keeps cutting; section 11 asks for it on every cut. Anything other than a complete, valid object (a missing key for a page offered with an image, a key for a page offered without one or outside the file, a non-canonical key, a word outside the 15, a non-object) is 400 `bad_submission` with `field` `kinds`. `documents` is checked first, then `kinds`, before anything is written.

Precedence follows `send`: a lease that ended without a submission keeps its 410 `lease_expired` before any field is read. A live send and a resend of a submitted cut both check `kinds`; a valid resend compares `documents` only and answers with the first receipt, so the first send's kinds stand.

A send with `kinds` replaces the file's kinds: each named page gets its kind and every other page of the file NULL. A send without it changes no `page_kind`, even on a page held since its last cut. A page never labelled stays NULL.

A hold or release during the lease can make the lease reply (`currentJob` rebuilds it from the units) differ from the `taken` pages that validation uses, so a cutter that follows the reply may get 400 `kinds`. Validation stays on `taken`; section 11 tells the cutter to send the same cut again without `kinds`, which is accepted and leaves the kinds as they were.

Routing coverage is lost only for pages nobody can see: a page without an image has no kind, so it never flags its document.

No event keeps `kinds`: the `submitted` detail stays `{"documents": ranges}`. A kind is routing data, not needed to check a document (invariant 1), and goes into no archive file.

Rejected: a list of handwritten pages only (version 3; Fred wants every page's kind); a separate labelling job (a second pass over pages the cutter already opened); the reader naming it (too late, the job is already given); a field in the registry's page list (no one writes it).

### D-2. Schema and the cut's writes

`migrations/0025_page_kinds.sql` (the next free number):

```sql
ALTER TABLE units ADD COLUMN page_kind TEXT CHECK (page_kind IN ('typed_text', 'typeset_text', 'computer_printout',
  'teletype', 'form_typed', 'form_handwritten', 'handwritten_text', 'table', 'card', 'cover_sheet', 'photograph',
  'drawing', 'map', 'blank', 'mixed'));
ALTER TABLE units ADD COLUMN document_handwritten INTEGER NOT NULL DEFAULT 0
  CHECK (document_handwritten IN (0, 1));
```

`document_handwritten` is 1 on every page of a document with a `handwritten_text` or `form_handwritten` page, and 0 elsewhere. It lets the choice test the candidate unit's own row instead of walking its document's pages per candidate, which would make a skipped N-page document cost N × N rows.

The cut's existing read of the file's documents (`SELECT document, min(holder_page) … GROUP BY document`) also returns every page's stored `page_kind` and `document_handwritten` (one small JSON object per document); it reads the same rows. The Worker compares them with the new values, so any change, such as `form_typed` to `table`, is written. It takes the send's `kinds` if present, else the stored kinds, works out each new range's flag, and adds one statement to the cut's batch: `UPDATE units SET page_kind = …, document_handwritten = … FROM json_each(?)` by unit id, listing only the pages whose kind or flag changes. Every cut recomputes the flag, so a recut that regroups pages, or one that only changes kinds, leaves every flag right. No other unit column changes beyond the existing `document`.

No index: the skip tests a column of the row the walk already reads.

### D-3. The bar

`handwrittenBar = 52` in `src/benchmark/recommend.ts` (Fred chose 52, 735a), changed only by a reviewed change. A model's handwritten figure is the mean of the handwritten index of all its `data.json` rows, every effort counted once, `default` included. An agent is below the bar when its declared model (lower-cased, exact, as `topTier` matches) has rows and that mean is under 52, whatever effort it declared, measured or not, NULL included. A model with no rows is never below the bar.

Per-model means [measured: `src/benchmark/data.json`, written 2026-12-12]:

| Model | Rows | Mean | Lowest and highest effort | Gap to the next model |
| --- | ---: | ---: | --- | ---: |
| claude-fable-5-2 | 4 | 70.84 | 68.2–72.1 | 2.83 |
| gpt-6.2-astra | 6 | 68.01 | 65.4–71.1 | 1.73 |
| claude-opus-5-5 | 4 | 66.28 | 64.6–67.5 | 0.52 |
| gpt-6.3-astra | 6 | 65.76 | 62.2–69.3 | 3.91 |
| gpt-6.2-sol | 4 | 61.85 | 59.9–63.5 | 4.56 |
| gpt-6.1-terra | 6 | 57.29 | 55.5–58.3 | 1.63 |
| muse-wonder-full-1.0 | 4 | 55.66 | 53.1–57.3 | **6.57** |
| muse-ember-1.1 | 6 | 49.09 | 44.3–51.8 | 1.50 |
| muse-spark-1.3 | 4 | 47.59 | 46.4–49.0 | 0.97 |
| claude-sonnet-5-5 | 4 | 46.62 | 36.2–53.9 | 0.26 |
| grok | 3 | 46.36 | 44.0–48.2 | 10.36 |
| claude-haiku-5-5 | 4 | 36.00 | 33.6–38.8 | 5.01 |
| gpt-6-luna | 5 | 30.99 | 15.4–37.5 | — |

The bar is chosen between 45 and 65. Above 65 a top-tier model (GPT-6.3 Astra, 65.76) would fall below it. Below 45 it would route only Haiku and GPT-6 Luna and leave Ember, Spark, Sonnet and Grok (46.4 to 49.1, 15 to 20 points under the lowest top-tier mean) on handwritten pages. In that range the widest gap between adjacent models is 6.57, between Wonder Full (55.66) and Ember (49.09); 52 sits in it. Below the bar: Ember, Spark, Sonnet, Grok, Haiku and GPT-6 Luna. At or above: the other seven.

The gap does not beat effort noise. It is smaller than the spread between one model's efforts for GPT-6 Luna (22.1), Sonnet (17.7), Ember (7.6) and GPT-6.3 Astra (7.1), and Sonnet at `high` and `xhigh` (53.4, 53.9) scores above Wonder Full at `xhigh` (53.1) while Sonnet is below the bar at every effort. Matching by model keeps every effort of a model on one side and covers efforts with no row; the price is that a model's best efforts are judged by its mean. `data.json` does not give how many pages each kind has, so the noise on a kind's figure is not known [not confirmed: the count is in the lab's `scoreboard.json`, not in the repository].

The routing of `form_handwritten` rests on indirect evidence: the benchmark scores forms as one group, typed and handwritten together, so handwriting on forms is assumed to be as hard as running handwriting. The 5% share is what lets a later report check it.

Teletype is not routed: only GPT-6 Luna falls below any teletype bar between 60 and 71.

At build time (2026-12-14) `data.json` has 64 rows: decision 382 added the four Claude models at `max`. The means move (Fable 5.2 70.52, Opus 5.5 66.09, Sonnet 5.5 49.74, Haiku 5.5 37.97) but every model stays on the same side of 52 [measured: `src/benchmark/data.json`]. Sonnet at `max` scores 62.24 and is still below the bar by its model's mean.

### D-4. How `ask` applies it

1. A caller at or above the bar, or whose model has no rows, runs today's choice statements: `queueChoiceSql`, unchanged byte for byte. The first-read take stays one statement for every caller and now records the `routing` mark (item 5), absent for this caller; there is no second take statement.
2. A caller below the bar first runs the skip choice: the same SQL built from the same template with one more predicate in the unit subquery, `AND f.document_handwritten = 0`, placed before the file, lease and return subqueries so that a skipped page costs its index entry and row only. If it returns a document, that is the choice.
3. If it returns nothing, `queueChoiceSql` runs unchanged, so a caller below the bar still gets any first read it would get today.
4. The take does not check the bar. A race may lease a flagged document to a caller below the bar; the two-reader comparison still applies.
5. About 5% of first-read asks by a caller below the bar skip the preference and run `queueChoiceSql` unchanged. The ask draws one number at its start and keeps it across its retries; below 0.05 the preference is off for that ask. This gives a randomized share of first reads assigned as today. Measuring per-kind accuracy on that share is a later report (`add-page-notes`), not this change; the first-read `taken` event's detail carries `routing` (`sampled`, `preferred` or `fallback`), which `add-page-notes` defers to this build (its task 2.5, decision 383).

The skip is a preference, and starvation is accepted. A flagged document may wait longer than today while unflagged first reads keep arriving for callers below the bar and no agent at or above the bar reaches first reads; it is taken when one does, when callers below the bar run out of unflagged work, or by chance on the 5% share. There is no time limit, and the share is not a bound on the wait.

Second reads, cutting, disputes, English rounds, science checks, third readings, flag checks and description checks are not touched, and the order in `ask` is the same.

### D-5. Cost and load (P155)

Estimated, to be measured on staging (task 4.2). For one ask by a caller below the bar:

- S: the not-started pages of flagged documents the skip's walk passes, about 2 rows each (index entry and unit row).
- T: the unflagged pages the skip's walk passes and rejects (uncut files, leased or returned documents) beyond where today's choice would have stopped, about 3 rows each (index entry, unit row, a file or lease probe). On a successful skip, those between the first flagged page and the document it finds; on a failed one, the whole tail of the walk. One flagged page ahead of 10,000 unflagged pages of uncut files makes T 10,000 where today's choice stops at once.
- C: today's choice, run again when the skip finds nothing, even with no flags at all: its first-read limit checks (about 350 rows a collection with no held pages, 1,350 with 500 open lines on held pages [measured: `docs/reading-pipeline-cost.md`]) and its walk.

| Call | Rows read added | Rows written added |
| --- | --- | --- |
| Ask, caller at or above the bar or with no rows | 0 | 0 |
| Ask, caller below the bar, skip finds a document | about 2 × S + 3 × T | 0 |
| Ask, caller below the bar, skip finds nothing | about 2 × S + 3 × T + C | 0 |
| Cut send with `kinds` | about 1 per page whose kind or flag changes (on a first cut, every page) | 1 per such page |
| Resend of a cut | 0 | 0 |

Figures at the idle rate of 290 asks a day; a working agent may ask more often, and every figure scales with asks [estimated]:

- S = 1,000, T = 0, skip succeeding, 20 agents below the bar: 2 × 1,000 × 290 × 30 × 20 = about 348 million rows a month, 1.4% of the 25 billion D1 allowance.
- One flagged page ahead of 10,000 unflagged pages of uncut files, skip failing, one open collection (C about 350), 20 agents: (2 + 30,000 + 350) × 290 × 30 × 20 = about 5.3 billion rows a month, 21% of the allowance, beside the 12.17 billion a month projected in `docs/d1-size-and-cost.md` ("Total rows read").

Neither is a bound. If staging measures near the second, a partial index on unflagged pages, or skipping the second run when no open collection has a flagged page, is the next step; neither is built now. No R2 operation is added.

### D-6. Kinds for pages already cut (Fred 771a)

Fred 771a (2026-12-14): pages already cut get kinds from a one-off Gemini pass. `scripts/load-kinds.ts <staging|production> <kinds.jsonl>... [--apply]` reads its JSONL lines (`{"unit", "kind", "handwriting", "conf", "model", "res"}`; only `unit` and `kind` are loaded, `unsure` is skipped). A kind outside the 15, a malformed line or one unit given two kinds stops the run before any D1 call, naming the lines. The default is a dry run: pages to write per collection and kind, pages kept because a cut set their kind, and units not found. `--apply` writes `units.page_kind` only where it is NULL, so a kind a cut set is never overwritten, then sets `units.document_handwritten` on every page of every cut document the files name by the cut's rule (D-2); pages of uncut files (`d000`) keep 0, and their next cut recomputes it from the stored kinds. `--apply` refuses to start, writing nothing, unless `DESK_PAUSED` is among the environment's secret names (`wrangler secret list`, names only), then reads the live cutting leases and refuses while any remains: a cut between the load's read and its writes could leave a flag wrong, and only the pause stops a new lease after the check. The flag is computed once per document and written only on pages where it differs. It runs `wrangler d1 execute <db> --env <env> --remote --command` once per batch, each statement under 90 KB (D1's limit is 100 KB); an item that cannot fit its own statement stops the run before any D1 call. The flag pass covers every document named, not only those written, so a run repeated after a failed one still sets every flag. No event records the load: like the cut's kinds, it is routing data (invariant 1).

Rejected: a desk route for the load (a one-off needs no Worker code); writing over a cut's kind (the cutter saw the page whole, at reading resolution).

## Risks / Trade-offs

- **Starvation.** A flagged document may wait longer, with no bound, while unflagged work keeps arriving for callers below the bar and no stronger agent asks; the 5% share takes it only by chance (D-4). Accepted.
- **Gaps in the flag.** A handwritten `card`, or a `mixed` page with handwriting, does not flag its document. Accepted.
- **Declared model.** An agent's model is self-reported; a weak model declared as a strong one gets these pages. The two-reader comparison, the third agent and the acceptance rules already catch its work.
- **No row, no preference.** A new model or one named differently from `data.json` is never below the bar.
- **A wrong kind.** A cutter that misnames a page moves a document earlier or later for callers below the bar; nothing else depends on it.
- **Older cutters.** An agent on an older `agents.txt` cuts without `kinds`; its files' pages stay NULL and never route.
- **Pages already cut.** They have no kind until the one-off load of D-6 runs; until then the preference does nothing on the launch collections. A kind from the pass may be wrong, with the same effect as a cutter's wrong kind.

## Alternatives

- Choosing in `agents.txt` (Fred's first idea): the agent cannot see a page before the desk gives it the job, and the desk already knows the model.
- A guard that holds handwritten pages for a strong reader while one reads in the collection (version 1): it can hold a page indefinitely and needs a reader query, a lease index and a list per ask.
- A bypass by age (after which the skip ignores the flag): rejected for now; starvation is accepted instead (D-4).
- A bar per row (model and effort): effort spreads within a model exceed the gaps between models, and an effort with no row would never be routed.
- Testing the document's pages per candidate instead of a flag: N × N rows for a skipped N-page document.
- A handwritten list only (version 3): Fred asked for every page's kind (D-818).

## Fred's answers

1. The bar: 52 (735a).
2. Every page gets a kind, not only handwritten ones (D-818), from the survey's 15 kinds (745a).
3. Fred 771a (2026-12-14): "the build happens now, before the soft launch on Wednesday 16 December".
4. Fred 771a: "pages already cut get kinds from a one-off Gemini pass" (D-6).
5. `agents.txt` goes from 28 to 29: Version 28 shipped with `add-page-notes`; section 22's list of kinds takes D-1's definitions and section 11 points to it, so the file keeps one list. The `routing` mark of `add-page-notes` task 2.5 (decision 383) lands with this build (D-4, item 5).
