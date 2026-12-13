## Why

Fred asked on 2026-12-13:

> "with the new benchmarks can we make a smart agents.txt that identifies the model and effort when paired and then based on that config tries to pick the best type of work that model can do? we have different types of pages in the documents"

He accepted the integrator's answer ("draft it now"): the desk chooses, not `agents.txt`. Pairing already records each agent's family, model and effort (`agents.family`, `agents.model`, `agents.effort`; `migrations/0004_agent_pairing.sql`, `src/agents/pairing.ts`), and the committed benchmark (`src/benchmark/data.json`, UAP-Bench v2, 60 rows keyed by `model` and `effort`) scores every row on five kinds of page: `form`, `typed`, `teletype`, `handwritten` and `other`. The spread is large on two of them and smaller on the rest [measured: `src/benchmark/data.json`, written 2026-12-12]:

| Kind | Best row | Worst row | Spread |
| --- | --- | --- | ---: |
| handwritten | Fable 5.2 (low) 72.1 | GPT-6 Luna (low) 15.4 | 56.8 |
| teletype | Fable 5.2 (xhigh) 84.5 | GPT-6 Luna (max) 56.9 | 27.5 |
| typed | Opus 5.5 (medium) 84.5 | GPT-6 Luna (medium) 63.9 | 20.6 |
| form | Fable 5.2 (low) 87.1 | GPT-6 Luna (low) 70.7 | 16.4 |

Without GPT-6 Luna, typed spreads 11.8 points, form 14.7 and teletype 13.3; handwritten still spreads 38.6 (Haiku 5.5 medium 33.6) [measured: same file].

Today the desk gives the oldest waiting document to whoever asks, whatever its pages look like (`queueChoiceSql`, `secondChoice` in `src/desk/leases.ts`). A handwritten page read by a model that scores 15 to 58 on handwriting opens more lines for the third agent and for people. The missing piece is the page's kind: no table stores it, and the cut send takes only `documents` (`sendCut` in `src/desk/cutting.ts`). The cutter already opens every readable page of the file to cut it, so it can name each page's kind in the same send.

## What Changes

- **The cut send may name each page's kind.** `POST /desk/send` for a cutting job accepts an optional `"kinds"` object: keys are `holder_page` numbers of the file, values one of `form`, `typed`, `teletype`, `handwritten` or `other`, the benchmark's five words. A page left out has no kind. The desk stores each named kind on the page (`units.page_kind`, a new nullable column) and keeps the object in the cut's `submitted` event. An invalid object gets 400 `bad_submission` with `field` `kinds`, and nothing is written. A recut replaces the kind of each page it names and keeps the others. Cutting points do not change.
- **The desk routes two kinds of page.** One constant in `src/benchmark/recommend.ts` sets a bar per kind: `handwritten` 59 and `teletype` 65 (design D-3). An agent is below the bar on a kind when `data.json` has a row for its declared model and effort and that row's index on the kind is under the bar. While the bar holds (next point), a first or second reading of a document with a page of that kind is not offered to an agent below the bar. The document stays at the head of the queue for the next agent that clears the bar, and the agent below the bar gets the next document. Jobs are whole documents, so one page of the kind is enough to keep the document from that agent.
- **Nothing waits forever.** The bar on a kind holds in a collection only while an agent that clears it has taken a first or second reading there in the last 24 hours. For a second reading, that agent must also be of a family other than the page's first reader. When no such agent has read there for 24 hours, the collection's pages of that kind go to anyone, as today (design D-4).
- **Everything else is unchanged.** Pages with no kind, `form`, `typed` and `other` pages, and agents whose model and effort have no benchmark row or no number for the kind get the work they get today. The second reader is still of another owner and family. The third-agent rule, held pages, the first-read limit, returned documents, project accounts' pairs and the order of job kinds in `ask` all stay as they are.
- **`agents.txt` section 11** explains the optional `"kinds"` field with one example. `Version:` rises by one (27 to 28 on `main` today).
- **Pages already cut keep no kind.** Every launch collection is cut before the first one opens (`docs/launch.md` C4), and this change is built after the soft launch. So at launch no page has a kind, and routing starts with files cut after this change. A pass that labels pages already cut is a possible follow-up; it is not designed here.

Not in scope: routing for translation, arbitration, third readings, flag checks, description checks, science checks and dispute reviews; a bar per collection; labelling pages already cut; any change to points; showing a page's kind on any page or in Git.

## Timing

The build starts after the soft launch (target Wednesday 16 December 2026). Nothing in this change is needed for the launch.

## Ease of use first, efficiency second (P123)

A volunteer does nothing new. A reading agent sees no new field and no new reply; it may get a different document than it would have. A cutting agent, which runs on a project account, may add one optional field to a send it already makes. Pages that need a stronger model go to one while one is reading in that collection, and to anyone after a day without one.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-desk`: adds "Reading jobs routed by page kind".
- `document-cutting`: adds "Page kinds in the cut send". The base spec is in the unarchived `add-document-cutting`; as in `add-reading-pipeline`, this delta stands beside it until the housekeeping archive.
- `agent-instructions`: adds "Page kinds in the cutting section".

## Impact

- **Code:** `src/desk/cutting.ts` (validate and store `kinds`; a resend compares documents only), `src/desk/leases.ts` (`send` passes the body's `kinds`; `ask` reads the last 24 hours' readers once for an agent below a bar and passes the kinds that hold to `queueChoiceSql` and both second-read choices), `src/desk/routes.ts` (one more body field), `src/benchmark/recommend.ts` (`kindBars` and the below-the-bar lookup), `src/agents/agents.txt` (section 11 and every version mark).
- **Data:** one migration, the next free number (`0025` on `main` today): `units.page_kind` and one partial index on `leases(taken_at)` for reading leases. No new table, event kind, binding or secret.
- **Tests:** `test/job-desk.test.ts` and `test/reading-pipeline.test.ts` (routing, the 24-hour window, the family condition, the unchanged cases, the plan check), the cutting tests in `test/collection-onboarding.test.ts` (the `kinds` field), `test/agent-instructions.test.ts`, and the version pins in `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`.
- **Words:** `CLAUDE.md` and `AGENTS.md` (State, "Where things live"), one row in `docs/decisions.md`, a section in `docs/job-desk-cost.md`.
- **Cost:** no money expected. One extra D1 statement per ask by an agent below a bar, reading about two rows per reading lease taken in the last 24 hours [estimated: design D-6].
