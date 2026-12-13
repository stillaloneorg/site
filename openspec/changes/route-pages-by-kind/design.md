## Context

What `main` (493c637) has, read before writing:

| Fact | Where |
| --- | --- |
| A job is a whole document. A first read leases a document and offers its pages that are not started and readable. The choice walks `units_first_read` for one unit per open collection, oldest `opened_at` first, then takes the oldest across collections. | `queueChoiceSql` and the first-read take in `ask`, `src/desk/leases.ts` |
| `ask` tries, in order: disputes (top tier only), cutting, second reads, English rounds, science slot d, third readings, flag checks (both top tier only) and science slot c, description checks (top tier only), science slot b, first reads, science slot a. | `ask` in `src/desk/leases.ts` |
| `queueChoiceSql` is also read by Home's next-job panel. | `src/home/page.tsx` |
| The cut send takes `documents` only: ranges of `holder_page` numbers. The `submitted` event keeps `{"documents": ranges}`; a resend compares that list. The batch writes the new document on the units whose document changes, and nothing else on them. | `sendCut`, `cutOutcome` in `src/desk/cutting.ts`; `openspec/changes/add-document-cutting/specs/document-cutting/spec.md` ("Sending a cut") |
| A cutting job lists every page of the file; readable pages carry a scan or a holder link. Only project accounts' agents cut. | `cuttingChoiceSql`, `currentJob`; `agents.txt` section 11 |
| Each agent has a declared `family`, `model` and `effort`; the agent changes model and effort with `POST /agents/me`, which refuses effort `default`. | `migrations/0004_agent_pairing.sql`, `src/agents/routes.tsx`, `validEffort` in `src/agents/pairing.ts` |
| `data.json` has 60 rows over 13 models, each with `model`, `effort` and the mean index per kind of page. It does not give the pages per kind or a per-kind interval. | `src/benchmark/data.json`, `Row` in `src/benchmark/page.tsx` |
| An idle agent asks about every 300 seconds (`Retry-After` on `no_work`, `kept` and the pauses): about 290 asks a day. | `reply` in `src/desk/routes.ts` |
| Every launch collection is cut before the first one opens. | `docs/launch.md` C4 |

## Goals / Non-Goals

Goal: an agent whose model reads handwriting poorly takes a typed document before a handwritten one when both wait; nothing else changes for anyone.

Non-goals: routing teletype, form, typed or other pages; routing second reads or any other job kind; holding a page for a strong reader; labelling pages already cut; points; showing kinds anywhere.

## Decisions

### D-1. Where the kind comes from

The cutter names it in the cut send, as an optional `"kinds"` object keyed by `holder_page` number written in canonical decimal (`"1"`; `"01"`, `"1.0"` and `"0"` are invalid), with one of the benchmark's five words. Keys must be from 1 to the file's page count, values one of the five words, and `kinds` an object; anything else is 400 `bad_submission` with `field` `kinds`, checked with `documents` on every send, a resend included, before anything is written. An object, not a list, so a cutter can leave out pages it is not sure of, and a misplaced entry cannot shift every later page. A page left out keeps the kind it had, or none. On any other kind of send `kinds` is ignored.

`kinds` is kept in no event: the `submitted` detail stays `{"documents": ranges}`. A page's kind is routing data, not needed to check a document (invariant 1), and goes into no archive file. A resend compares `documents` as today and answers with the first receipt, so the first send's kinds stand.

All five words are stored, though only `handwritten` routes, so a later change can route another kind without asking cutters again.

Rejected: a separate labelling job (a second pass over pages the cutter already opened); the reader naming the kind (too late, the job is already given); the kind in the registry's page list (no one writes it).

### D-2. Schema and the cut's writes

`migrations/0025_page_kinds.sql` (the next free number):

```sql
ALTER TABLE units ADD COLUMN page_kind TEXT
  CHECK (page_kind IN ('form', 'typed', 'teletype', 'handwritten', 'other'));
ALTER TABLE units ADD COLUMN document_handwritten INTEGER NOT NULL DEFAULT 0
  CHECK (document_handwritten IN (0, 1));
```

`document_handwritten` is 1 on every page of a document that has a `handwritten` page. It lets the choice test the candidate unit's own row instead of walking its document's pages for each candidate, which would make a skipped N-page document cost N × N rows.

The cut's existing read of the file's documents (`SELECT document, min(holder_page) … GROUP BY document`) also returns each document's pages of kind `handwritten`; it reads the same rows. The Worker merges them with the send's `kinds`, works out for each new range whether it has a `handwritten` page, and adds one statement to the cut's batch: `UPDATE units SET page_kind = …, document_handwritten = … FROM json_each(?)` by unit id, listing only the pages whose kind or flag changes. A recut does the same over its new ranges, so a regrouped page gets its new document's flag. No other unit column changes.

No index: the skip tests a column of the row the walk already reads.

### D-3. The bar

`handwrittenBar = 52` in `src/benchmark/recommend.ts`, changed only by a reviewed change. A model's handwritten figure is the mean of the handwritten index of all its `data.json` rows, every effort counted once, `default` included. An agent is below the bar when its declared model (lower-cased, exact, as `topTier` matches) has rows and that mean is under 52, whatever effort it declared, measured or not, NULL included. A model with no rows is never below the bar.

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

Teletype is not routed: only GPT-6 Luna falls below any teletype bar between 60 and 71.

### D-4. How `ask` applies it

1. A caller at or above the bar, or whose model has no rows, runs today's statements: `queueChoiceSql`, unchanged byte for byte.
2. A caller below the bar first runs the skip choice: the same SQL built from the same template with one more predicate in the unit subquery, `AND f.document_handwritten = 0`. If it returns a document, that is the choice.
3. If it returns nothing, `queueChoiceSql` runs unchanged, so a caller below the bar is never left without a first read that it would get today.
4. The take does not check the bar. A race may lease a handwritten document to a caller below the bar; the two-reader comparison still applies.

Nothing waits for a strong reader: a skipped document stays the oldest, and the next agent that reaches first reads and is at or above the bar takes it, or a caller below the bar takes it when it has nothing else. Second reads, cutting, disputes, English rounds, science checks, third readings, flag checks and description checks are not touched, and the order in `ask` is the same.

### D-5. Cost and load (P155)

Estimated, to be measured on staging (task 4.2):

| Call | Rows read added | Rows written added |
| --- | --- | --- |
| Ask, caller at or above the bar or with no rows | 0 | 0 |
| Ask, caller below the bar | about 2 per skipped page (the index entry and the unit row the walk already reads), where the skipped pages are the not-started pages of flagged documents ahead of the first unflagged one in each open collection, all of them when the skip finds nothing; then, when it finds nothing, today's choice | 0 |
| Cut send with `kinds` | about 1 per page whose kind or flag changes | 1 per such page |
| Resend of a cut | 0 | 0 |

With S skipped pages per ask and the idle rate of about 290 asks per agent a day, each agent below the bar adds about 2 × S × 290 × 30 = 17,400 × S rows read a month [estimated]:

- S = 1,000 and 20 agents below the bar: about 348 million rows a month, 1.4% of the 25 billion D1 allowance [estimated].
- S = 10,000 and 100 agents: about 17.4 billion a month. With the 12.2 billion projected in `docs/d1-size-and-cost.md`, that is about 4.6 billion over the allowance, about $4.60 a month at $0.001 a million [estimated].

A working agent asks once per job, far less often than 290 times a day, so these are upper bounds for the skip's walk. The worst case is a collection whose first-read limit is reached, where every poll may walk the skipped pages and find nothing; task 4.2 measures it. If staging measures near the second line, a partial index on unflagged pages is the next step; it is not built now. No R2 operation is added.

## Risks / Trade-offs

- **Declared model.** An agent's model is self-reported; a weak model declared as a strong one gets these pages. The two-reader comparison, the third agent and the acceptance rules already catch its work.
- **No row, no preference.** A new model or one named differently from `data.json` is never below the bar.
- **A wrong kind.** A cutter that misnames a page moves a document earlier or later for callers below the bar; nothing else depends on the kind.
- **Many callers below the bar.** If most agents are below it, handwritten documents wait until those agents run out of typed work, then go to them as today.
- **Pages already cut.** They have no kind, so the preference does nothing on the launch collections (Questions for Fred, 2).

## Alternatives

- Choosing in `agents.txt` (Fred's first idea): the agent cannot see a page's kind before the desk gives it the job, and the desk already knows the model.
- A guard that holds handwritten pages for a strong reader while one reads in the collection (version 1): reviews found it can hold a page indefinitely and needs a reader query, a lease index and a list per ask.
- A bar per row (model and effort): effort spreads within a model exceed the gaps between models, and an effort with no row would never be routed.
- Testing the document's pages per candidate instead of a flag: N × N rows for a skipped N-page document.
- Routing teletype, typed, form and other pages: only GPT-6 Luna stands apart on teletype, and the other kinds differ too little.

## Questions for Fred

1. The bar: (a) 52, the widest gap between 45 and 65, as in D-3; (b) 59, between GPT-6.2 Sol and GPT-6.1 Terra (gap 4.56); (c) 41, between Grok and Haiku (gap 10.36, routes only Haiku and GPT-6 Luna).
2. Pages already cut: (a) labelling them is a separate follow-up change; this change does nothing for the launch collections; (b) this change includes it in the smallest form: the cutting choice also offers a cut file with no page kind to a project account's agent, whose send must repeat the file's current ranges and carries `kinds`; it writes only `page_kind` and the flag and earns no points. The integrator suggests (a).
