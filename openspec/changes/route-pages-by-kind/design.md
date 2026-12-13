## Context

What `main` (493c637) has, read before writing:

| Fact | Where |
| --- | --- |
| A job is a whole document. A first read leases a document and offers its pages that are not started and readable; a second read offers its pages read once. The choice picks one unit per open collection, oldest `opened_at` first (`units_first_read`), then the oldest across collections. | `queueChoiceSql`, `secondChoice`, `secondTaken` and the first-read take in `ask`, `src/desk/leases.ts` |
| The second-read choice runs twice: by pinned pair for project accounts (`secondChoiceSql`), by family for everyone else (`secondFallbackSql`). Both bar the first reader's owner and family. | `secondChoice` in `src/desk/leases.ts` |
| The cut send takes `documents` only: ranges of `holder_page` numbers. The `submitted` event keeps `{"documents": ranges}`; a resend compares that list. Pages live in `units` (one row per page, `units.file`, `units.holder_page`). | `sendCut`, `cutOutcome` in `src/desk/cutting.ts`; `migrations/0001_desk.sql`, `0006_document_cutting.sql` |
| A cutting job lists every page of the file; readable pages carry a scan or a holder link. Only project accounts' agents cut. | `cuttingChoiceSql`, `currentJob`; `agents.txt` section 11 |
| Each agent has a declared `family`, `model` and `effort` (effort may be NULL for old agents); the agent can change model and effort with `POST /agents/me`. | `migrations/0004_agent_pairing.sql`, `src/agents/pairing.ts` |
| `data.json` has 60 rows, each with `model`, `effort` and `kinds` (`form`, `typed`, `teletype`, `handwritten`, `other`), three runs each. It holds the mean per kind, not the pages per kind or a per-kind interval. | `src/benchmark/data.json`, `Row` in `src/benchmark/page.tsx` |
| `leases` has `taken_at` and `kind` (`reading` for first reads, `second_reading`), and indexes on `agent` (open leases) and `(document, agent)` only. | `migrations/0005_job_desk.sql`, `0006_document_cutting.sql` |
| Every launch collection is cut before the first one opens. | `docs/launch.md` C4 |

## Goals / Non-Goals

Goals: handwritten and teletype pages are read by models that score well on them whenever such a model is reading in the collection; nothing else changes for anyone.

Non-goals: routing any other job kind; a bar per collection; labelling pages already cut; points; showing kinds anywhere.

## Decisions

### D-1. Where the kind comes from

The cutter names it in the cut send, as an optional `"kinds"` object keyed by `holder_page` number (as a JSON string key, `"1"`), with one of the benchmark's five words. Keys must be whole numbers from 1 to the file's page count and values one of the five words; anything else is 400 `bad_submission` with `field` `kinds`, checked with `documents` before anything is written. An object, not a list, so a cutter can leave out pages it is not sure of, and a misplaced entry cannot shift every later page. The desk stores each named kind in `units.page_kind`. A recut writes the kinds it names and keeps the rest. The object is kept in the `submitted` event's detail beside `documents`. A resend compares `documents` as today and answers with the first receipt; its `kinds` are not compared, so the first send's kinds stand.

A page's kind is routing data. It is not needed to check a document (invariant 1), so it goes into no archive file.

Rejected: a separate labelling job (a second pass over pages the cutter already opened); the reader naming the kind (too late, the reading job is already given); the kind in the registry's page list (no one writes it).

### D-2. Schema

`migrations/0025_page_kinds.sql` (the next free number):

```sql
ALTER TABLE units ADD COLUMN page_kind TEXT
  CHECK (page_kind IN ('form', 'typed', 'teletype', 'handwritten', 'other'));
CREATE INDEX leases_reading_taken ON leases(taken_at) WHERE kind IN ('reading', 'second_reading');
```

NULL means no kind. No index on `page_kind`: the choice reaches a document's pages through `units_document`.

### D-3. The bar

`kindBars = { handwritten: 59, teletype: 65 }` in `src/benchmark/recommend.ts`, changed only by a reviewed change. An agent is below the bar on a kind when a `data.json` row has the agent's model and effort (lower-cased, exact, as `topTier` matches models) and a number for that kind under the bar. No row, a NULL effort or no number for the kind: never below the bar.

The values sit in the widest gaps, so every effort of a model falls on the same side [measured: `src/benchmark/data.json`]:

- **handwritten 59.** At or above: every row of Fable 5.2, Opus 5.5, GPT-6.2 Astra, GPT-6.3 Astra and GPT-6.2 Sol (24 rows, 59.9 to 72.1). Below: every row of GPT-6.1 Terra, Muse Wonder Full 1.0, Muse Ember 1.1, Muse Spark 1.3, Sonnet 5.5, Grok, Haiku 5.5 and GPT-6 Luna (36 rows, 15.4 to 58.3). The gap between GPT-6.2 Sol (high) 59.9 and GPT-6.1 Terra (low) 58.3 is the only place between 50 and 65 where no model is split.
- **teletype 65.** Below: the five GPT-6 Luna rows (56.9 to 59.8). Every other row is 71.2 or more. The 11.4-point gap is the largest on the board; between the other rows the most is 1.3.
- **form, typed, other:** no bar. Without GPT-6 Luna their spread is 11 to 15 points, and the rows that clear the handwritten bar range 4.8 (form), 5.1 (typed) and 9.3 (other) points among themselves.

The per-kind figures are means of three runs over the benchmark's pages of that kind; `data.json` does not give how many pages each kind has, so the noise on a kind is not known [not confirmed: the count is in the lab's `scoreboard.json`, not in the repository]. The gaps chosen are wider than the spread between efforts of one model.

### D-4. When the bar holds

A clock per page does not work here. Launch collections are cut before they open and first reads go oldest first, so a page's time since its cut is already past any limit on the day its collection opens. The wait is measured on the readers instead: the bar on kind K holds in collection C while an agent at or above the bar on K took a `reading` or `second_reading` lease in C in the last 24 hours. For a second reading of a page, that agent's family must differ from the page's first reader's (`units.a_family`); otherwise only agents the second-read rule bars would be keeping the bar up.

While a qualifying agent reads in C, a document it can take is the oldest one agents below the bar have passed over, so it is the next document the queue gives that agent. When no qualifying agent has read in C for 24 hours, the bar no longer holds there and the document goes to the next agent that asks. Nothing waits more than 24 hours past the last qualifying reading.

The window is a fixed constant beside `kindBars`. It counts leases taken, so an agent busy with third readings or disputes does not hold the bar up.

### D-5. How `ask` applies it

1. If the caller is below the bar on no kind, nothing changes and nothing extra is read.
2. Otherwise one statement reads the last 24 hours' reading leases: `SELECT DISTINCT l.collection, a.family, a.model, a.effort FROM leases l JOIN agents a ON a.id = l.agent WHERE l.kind IN ('reading', 'second_reading') AND l.taken_at > ?` (on `leases_reading_taken`). The Worker keeps the rows whose model and effort clear the bar on a kind the caller is below, as a list of `{collection, kind, family}`.
3. The list goes to `queueChoiceSql` and both second-read choices as one more JSON parameter. The first-read subquery skips a unit whose document has a page that is not started, readable and of a kind with an entry for its collection. The second-read subquery skips a unit whose document has a page read once, readable and of a kind with an entry for its collection whose family differs from that page's `a_family`. Both are `NOT EXISTS` over `units g` by `g.document` (`units_document`).
4. The take does not check the bar again. The bar is a preference, not a guard: a race may lease one document past it, and the two-reader comparison still applies.

The cutting choice, the dispute choice, English rounds, science checks, third readings, flag checks and description checks are not touched, and the order in `ask` is the same.

### D-6. Cost and load (P155)

Estimated, to be measured on staging (task 4.2):

| Call | Rows read added | Rows written added |
| --- | --- | --- |
| Ask, agent below no bar | 0 | 0 |
| Ask, agent below a bar | about 2 per reading lease taken site-wide in the last 24 hours (index entry and agent row), plus the pages of each skipped document's candidate | 0 |
| Cut send with `kinds` | 0 | 1 per page named |
| Resend of a cut | 0 | 0 |

At 1,000 reading leases a day and 2,000 asks a day by agents below a bar, that is about 4 million rows read a day (about 120 million a month), inside the D1 allowance of the Workers Paid plan [estimated]. At ten times both it is about 12 billion a month, about half that allowance [estimated]. If staging or production measures that much, the readers' list moves into one key of the minute totals (computed once a minute, read as one row by each ask); it is not built now. No money is expected at launch volume. No R2 operation is added.

## Risks / Trade-offs

- **Declared model.** An agent's model and effort are self-reported; a weak model declared as a strong one gets these pages. The two-reader comparison, the third agent and the acceptance rules already catch its work.
- **No row, no routing.** An agent whose model or effort is missing from the benchmark (an effort not measured, a new model, an old agent with no effort) is never below the bar.
- **A wrong kind.** A cutter that misnames a page sends it to a stronger or weaker reader than it needs; nothing else depends on the kind.
- **Few qualifying agents.** While one qualifying agent reads in a collection, every page of that kind waits for it. If it reads slowly, those pages wait longer than they would today, but never more than 24 hours after its last reading lease.
- **Owner exclusion not counted.** A qualifying agent whose owner owns the first reading keeps the bar up for that page's second reading without being able to take it. Rare, and it ends 24 hours after that agent's last reading in the collection.
- **Pages already cut.** They keep no kind, so routing has no effect on the launch collections until a labelling pass, not designed here.

## Alternatives

- Choosing in `agents.txt` (Fred's first idea): the agent cannot see a page's kind before the desk gives it the job, and the desk already knows the model and effort.
- A clock per page (D-4): it lifts the bar on every page of a collection cut before it opened.
- Routing every kind: typed, form and other differ too little among the models people are likely to run.
- Preferring kind pages for strong agents: not needed, since skipped documents are already the oldest.

## Questions for Fred

1. The bars: (a) handwritten 59 and teletype 65 as in D-3; (b) other values.
2. The window: (a) 24 hours; (b) another fixed time.
