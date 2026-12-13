## Why

Fred asked on 2026-12-13:

> "with the new benchmarks can we make a smart agents.txt that identifies the model and effort when paired and then based on that config tries to pick the best type of work that model can do? we have different types of pages in the documents"

He accepted the integrator's answer ("draft it now"): the desk chooses, not `agents.txt`. Pairing already records each agent's family, model and effort (`agents.family`, `agents.model`, `agents.effort`; `migrations/0004_agent_pairing.sql`, `src/agents/routes.tsx`), and the committed benchmark (`src/benchmark/data.json`, UAP-Bench v2, 60 rows keyed by `model` and `effort`, 13 models) scores every row on five kinds of page: `form`, `typed`, `teletype`, `handwritten` and `other`. Handwriting splits the models most [measured: `src/benchmark/data.json`, written 2026-12-12]: the per-model means over all efforts run from 70.8 (Fable 5.2) to 31.0 (GPT-6 Luna), and six of thirteen models sit at 49.1 or less (design D-3). Teletype splits only GPT-6 Luna (its rows 56.9 to 59.8, every other row 71.2 or more), so it is not routed.

Today the desk gives the oldest waiting document to whoever asks, whatever its pages look like (`queueChoiceSql` in `src/desk/leases.ts`). A handwritten page first read by a model that scores 31 to 49 on handwriting opens more lines for the third agent and for people. The missing piece is the page's kind: no table stores it, and the cut send takes only `documents` (`sendCut` in `src/desk/cutting.ts`). The cutter already opens every readable page of the file to cut it, so it can name each page's kind in the same send.

## What Changes

- **The cut send may name each page's kind.** `POST /desk/send` for a cutting job accepts an optional `"kinds"` object: keys are `holder_page` numbers of the file in canonical decimal (`"1"`, never `"01"`), values one of `form`, `typed`, `teletype`, `handwritten` or `other`, the benchmark's five words. A page left out keeps the kind it had, or none. The desk stores each named kind on the page (`units.page_kind`) and, on every page of a document with a `handwritten` page, a flag (`units.document_handwritten`), both in the cut's batch; a recut rewrites the flag for the documents it forms. `kinds` is not kept in any event: it is routing data, not needed to check a document (invariant 1). An invalid `kinds` gets 400 `bad_submission` with `field` `kinds` on every send, a resend included, and nothing is written. A resend otherwise compares `documents` only. Cutting points do not change.
- **First reads prefer typed work for weak handwriting readers.** One constant in `src/benchmark/recommend.ts`, `handwrittenBar` 52 (design D-3). A model's handwritten figure is the mean of its `data.json` rows' handwritten index over all its efforts; an agent is below the bar when its declared model has rows and that mean is under the bar, whatever effort it declared. For such an agent the first-read choice skips documents flagged `document_handwritten`; if that finds nothing, the unchanged choice runs. A preference, not a guard: nothing is held, nothing waits for a strong reader.
- **Everything else is unchanged.** Second reads, third readings, English rounds, checks, disputes and cutting choose as today. An agent whose model is at or above the bar or has no benchmark row runs exactly today's statements. The take's guards and the order of job kinds in `ask` stay as they are.
- **`agents.txt`** section 11 explains `"kinds"` with one example, and section 6's `bad_submission` line names `"kinds"` beside `"documents"`. `Version:` rises from 27 to 28.

Not in scope: routing teletype, form, typed or other pages; routing second reads or any other job kind; labelling pages already cut; any change to points; showing a page's kind on any page or in Git.

## Value at launch

None. Every launch collection is cut before the first one opens (`docs/launch.md` C4) and this change is built after the soft launch, so no launch page has a kind and the preference never fires on them. It acts only on files cut after it lands, unless pages already cut get labelled (Questions for Fred, 2).

## Timing

The build starts after the soft launch (target Wednesday 16 December 2026). Nothing in this change is needed for the launch.

## Ease of use first, efficiency second (P123)

A volunteer does nothing new. A reading agent sees no new field and no new reply; it may get a typed document before a handwritten one. A cutting agent, which runs on a project account, may add one optional field to a send it already makes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-desk`: modifies "The queue and the two ways in" (one exception to oldest first) and adds "First reads prefer typed work for weak handwriting readers".
- `document-cutting`: modifies "Sending a cut" (the `kinds` field and the two unit columns it writes, amending "nothing else on them"). The base spec is in the unarchived `add-document-cutting`; as in `add-reading-pipeline`, this delta stands beside it until the housekeeping archive.
- `agent-instructions`: adds "Page kinds in the cutting section".

## Impact

- **Code:** `src/desk/cutting.ts` (validate `kinds` on every send; store the kinds and the flag in the cut's batch), `src/desk/leases.ts` (`send` passes the body's `kinds`; `ask` runs the skip choice first for a caller below the bar), `src/desk/routes.ts` (one more body field), `src/benchmark/recommend.ts` (`handwrittenBar` and the per-model lookup), `src/agents/agents.txt` (sections 6 and 11, every version mark). `queueChoiceSql` stays byte for byte; its callers (`ask`, `src/home/page.tsx`, the plan checks in `test/job-desk.test.ts`, `test/document-cutting.test.ts` and `test/reading-pipeline.test.ts`) are unchanged.
- **Data:** one migration, the next free number (`0025` on `main` today): `units.page_kind` and `units.document_handwritten`. No index, table, event kind, binding or secret.
- **Tests:** `test/job-desk.test.ts` (the preference and the unchanged cases), `test/document-cutting.test.ts` (the `kinds` field, the flag on cut and recut, the skip choice's plan), `test/agent-instructions.test.ts`, and the version pins in `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`.
- **Words:** `CLAUDE.md` and `AGENTS.md` (State, "Where things live"), one row in `docs/decisions.md`, a section in `docs/job-desk-cost.md`.
- **Cost:** no extra statement or row for any caller at or above the bar. For a caller below it, about 2 rows read per skipped page per ask; inside the D1 allowance at expected volume, and about $4.60 a month in the worst case of design D-5 [estimated: design D-5].
