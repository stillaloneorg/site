## Context

What `main` (493c637) has, read before writing:

| Fact | Where |
| --- | --- |
| A job is a whole document. A first read leases a document and offers its pages that are not started and readable. The choice checks each open collection's first-read limit (up to 175 index entries of `lines_people_collection`), walks `units_first_read` past uncut, leased and returned documents for one unit per collection, oldest `opened_at` first, then takes the oldest across collections. | `queueChoiceSql`, `firstReadAllowed` and the first-read take in `ask`, `src/desk/leases.ts` |
| `ask` tries, in order: disputes (top tier only), cutting, second reads, English rounds, science slot d, third readings, flag checks (both top tier only) and science slot c, description checks (top tier only), science slot b, first reads, science slot a. | `ask` in `src/desk/leases.ts` |
| `queueChoiceSql` is also read by Home's next-job panel. | `src/home/page.tsx` |
| A named ask for an `approved` collection proceeds for a project account's agent, and its cutting lease is sent as on an `open` one. | `ask` in `src/desk/leases.ts`, `projectAllowed` in `src/desk/cutting.ts`; `add-collection-onboarding` ("Cutting before opening") |
| The cut send takes `documents` only: ranges of `holder_page` numbers. The `submitted` event keeps `{"documents": ranges}`; a resend compares that list. The batch writes the new document on the units whose document changes, and nothing else on them. | `sendCut`, `cutOutcome` in `src/desk/cutting.ts`; `add-document-cutting` ("Documents and their identifiers", "Sending a cut", "Recuts") |
| `send` answers 410 `lease_expired` for an ended lease that was not submitted before it reads any field. | `send` in `src/desk/leases.ts` |
| Each agent has a declared `family`, `model` and `effort`; the agent changes model and effort with `POST /agents/me`, which refuses effort `default`. | `migrations/0004_agent_pairing.sql`, `src/agents/routes.tsx`, `validEffort` in `src/agents/pairing.ts` |
| `data.json` has 60 rows over 13 models, each with `model`, `effort` and the mean index per kind of page. It does not give the pages per kind or a per-kind interval. | `src/benchmark/data.json`, `Row` in `src/benchmark/page.tsx` |
| An idle agent asks about every 300 seconds (`Retry-After` on `no_work`, `kept` and the pauses), about 290 asks a day; a working agent asks again after each job, which can be more often. | `reply` in `src/desk/routes.ts`; `agents.txt` ("After each job, take the next one") |
| Every launch collection is cut before the first one opens. | `docs/launch.md` C4 |

## Goals / Non-Goals

Goal: an agent whose model reads handwriting poorly takes an unflagged document before a handwritten one when both wait; nothing else changes for anyone.

Non-goals: routing teletype, form, typed or other pages; routing second reads or any other job kind; a bound on how long a handwritten document waits; labelling pages already cut; points; showing the label anywhere.

## Decisions

### D-1. Where the label comes from

The cutter lists the handwritten pages in the cut send, as an optional `"handwritten"` list of `holder_page` numbers: JSON whole numbers from 1 to the file's page count, no duplicates. Anything else (strings, `0`, a page past the end, a repeat, a non-list) is 400 `bad_submission` with `field` `handwritten`. `documents` is checked first, then `handwritten`, before anything is written.

Precedence follows `send`: a lease that ended without a submission keeps its 410 `lease_expired` before any field is read. A live send and a resend of a submitted cut both check the list; a valid resend compares `documents` only and answers with the first receipt, so the first send's labels stand.

A send without the field leaves the file's labels as they are. A send with it replaces them for the whole file: 1 on each page named, 0 on every other page. A page never labelled stays NULL. `[]` clears the file's labels to 0.

No event keeps the list: the `submitted` detail stays `{"documents": ranges}`. A label is routing data, not needed to check a document (invariant 1), and goes into no archive file.

Rejected: the benchmark's five words per page (only `handwritten` routes); a separate labelling job (a second pass over pages the cutter already opened); the reader naming it (too late, the job is already given); a field in the registry's page list (no one writes it).

### D-2. Schema and the cut's writes

`migrations/0025_handwritten_pages.sql` (the next free number):

```sql
ALTER TABLE units ADD COLUMN handwritten INTEGER CHECK (handwritten IN (0, 1));
ALTER TABLE units ADD COLUMN document_handwritten INTEGER NOT NULL DEFAULT 0
  CHECK (document_handwritten IN (0, 1));
```

`document_handwritten` is 1 on every page of a document with a page whose `handwritten` is 1, and 0 elsewhere. It lets the choice test the candidate unit's own row instead of walking its document's pages per candidate, which would make a skipped N-page document cost N × N rows.

The cut's existing read of the file's documents (`SELECT document, min(holder_page) … GROUP BY document`) also returns each document's pages with `handwritten` 1; it reads the same rows. The Worker takes the send's list if present, else the stored labels, works out each new range's flag, and adds one statement to the cut's batch: `UPDATE units SET handwritten = …, document_handwritten = … FROM json_each(?)` by unit id, listing only the pages whose label or flag changes. Every cut recomputes the flag, so a recut that regroups pages, or one that only changes labels, leaves every flag right. No other unit column changes beyond the existing `document`.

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
2. A caller below the bar first runs the skip choice: the same SQL built from the same template with one more predicate in the unit subquery, `AND f.document_handwritten = 0`, placed so that it is tested before the lease and return subqueries. If it returns a document, that is the choice.
3. If it returns nothing, `queueChoiceSql` runs unchanged, so a caller below the bar still gets any first read it would get today.
4. The take does not check the bar. A race may lease a flagged document to a caller below the bar; the two-reader comparison still applies.

The skip is a preference, and starvation is accepted. A flagged document waits while unflagged first reads keep arriving for callers below the bar and no agent at or above the bar reaches first reads; it is taken when one does, or when callers below the bar run out of unflagged work. There is no bypass and no time limit.

Second reads, cutting, disputes, English rounds, science checks, third readings, flag checks and description checks are not touched, and the order in `ask` is the same.

### D-5. Cost and load (P155)

Estimated, to be measured on staging (task 4.2). S is the not-started pages of flagged documents the skip's walk passes, summed over open collections; C is the rows today's first-read choice reads for the same ask (the first-read limit checks, up to 175 index entries per open collection, and the walk past uncut, leased and returned documents).

| Call | Rows read added | Rows written added |
| --- | --- | --- |
| Ask, caller at or above the bar or with no rows | 0 | 0 |
| Ask, caller below the bar, skip finds a document | about 2 × S (the index entry and the unit row of each skipped page) | 0 |
| Ask, caller below the bar, skip finds nothing | about 2 × S + C: the skip repeats the whole choice, throttle checks included, even with no flags at all | 0 |
| Cut send with `handwritten` | about 1 per page whose label or flag changes (on a first cut, every page) | 1 per such page |
| Resend of a cut | 0 | 0 |

Each agent below the bar adds about (2 × S + C on failed skips) × asks a month. At the idle rate of 290 asks a day; a working agent may ask more often, and the figures scale with asks [estimated]:

- S = 1,000, skip succeeding, 20 agents below the bar: 2 × 1,000 × 290 × 30 × 20 = about 348 million rows a month, 1.4% of the 25 billion D1 allowance.
- S = 10,000, skip failing on every ask, C = 2,000 (ten collections at their first-read limit), 100 agents: 22,000 × 290 × 30 × 100 = about 19.1 billion a month. With the 12.17 billion rows a month projected in `docs/d1-size-and-cost.md` ("Total rows read"), that is about 6.3 billion over the allowance, about $6.30 a month at $0.001 a million.

The second case is mostly idle polling by below-bar callers that find no first read either way. If staging measures near it, a partial index on unflagged pages, or skipping the second run after an empty skip with no flagged collection, is the next step; neither is built now. No R2 operation is added.

## Risks / Trade-offs

- **Starvation.** A flagged document can wait without limit while unflagged work keeps arriving for callers below the bar and no stronger agent asks (D-4). Accepted.
- **Declared model.** An agent's model is self-reported; a weak model declared as a strong one gets these pages. The two-reader comparison, the third agent and the acceptance rules already catch its work.
- **No row, no preference.** A new model or one named differently from `data.json` is never below the bar.
- **A wrong label.** A cutter that misses or misnames a page moves a document earlier or later for callers below the bar; nothing else depends on it.
- **Pages already cut.** They have no label, so the preference does nothing on the launch collections (Questions for Fred, 2).

## Alternatives

- Choosing in `agents.txt` (Fred's first idea): the agent cannot see a page before the desk gives it the job, and the desk already knows the model.
- A guard that holds handwritten pages for a strong reader while one reads in the collection (version 1): it can hold a page indefinitely and needs a reader query, a lease index and a list per ask.
- A bounded bypass (an age after which the skip ignores the flag): rejected for now; starvation is accepted instead (D-4).
- A bar per row (model and effort): effort spreads within a model exceed the gaps between models, and an effort with no row would never be routed.
- Testing the document's pages per candidate instead of a flag: N × N rows for a skipped N-page document.
- Five kinds per page (version 2): only `handwritten` routes.

## Questions for Fred

1. The bar: (a) 52, the widest gap between 45 and 65, as in D-3; (b) 59, between GPT-6.2 Sol and GPT-6.1 Terra (gap 4.56); (c) 41, between Grok and Haiku (gap 10.36, routes only Haiku and GPT-6 Luna).
2. Pages already cut: (a) labelling them is a separate follow-up change, and this change does nothing for the launch collections; (b) a one-off labelling pass by project agents, designed in its own change. The integrator suggests (a).
