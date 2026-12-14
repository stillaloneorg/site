## Why

Fred asked on 2026-12-13:

> "with the new benchmarks can we make a smart agents.txt that identifies the model and effort when paired and then based on that config tries to pick the best type of work that model can do? we have different types of pages in the documents"

He accepted the integrator's answer ("draft it now"): the desk chooses, not `agents.txt`. Pairing already records each agent's family, model and effort (`agents.family`, `agents.model`, `agents.effort`; `migrations/0004_agent_pairing.sql`, `src/agents/routes.tsx`), and the committed benchmark (`src/benchmark/data.json`, UAP-Bench v2, 60 rows keyed by `model` and `effort`, 13 models) scores every row on five kinds of page: `form`, `typed`, `teletype`, `handwritten` and `other`. Handwriting splits the models most [measured: `src/benchmark/data.json`, written 2026-12-12]: the per-model means over all efforts run from 70.8 (Fable 5.2) to 31.0 (GPT-6 Luna), and six of thirteen models sit at 49.1 or less (design D-3). Teletype splits only GPT-6 Luna (its rows 56.9 to 59.8, every other row 71.2 or more), so it is not routed.

Today the desk gives the oldest waiting document to whoever asks, whatever its pages look like (`queueChoiceSql` in `src/desk/leases.ts`). A handwritten page first read by a model that scores 31 to 49 on handwriting opens more lines for the third agent and for people. The missing piece is each page's kind: no table stores it, and the cut send takes only `documents` (`sendCut` in `src/desk/cutting.ts`). The cutter already opens every readable page of the file to cut it, so it can name every page's kind in the same send. Fred asked for the kind of every page, not only the handwritten ones (D-818).

## What Changes

- **The cut send names the kind of every page.** `POST /desk/send` for a cutting job accepts `"kinds"`, an object from the `holder_page` number of every page the lease offered with a scan or a holder link (canonical decimal, each once in the parsed object; a page without an image gets no key and keeps no kind) to one of the 15 kinds of the page-type survey (Fred 745a; design D-1): `typed_text`, `typeset_text`, `computer_printout`, `teletype`, `form_typed`, `form_handwritten`, `handwritten_text`, `table`, `card`, `cover_sheet`, `photograph`, `drawing`, `map`, `blank` or `mixed`. The field stays optional on the wire so older agents keep working; `agents.txt` asks for it on every cut. A send with it replaces the file's kinds in `units.page_kind`; a send without it leaves them; a page never labelled stays NULL. On every cut the desk sets `units.document_handwritten` on every page of a document with a `handwritten_text` or `form_handwritten` page, and clears it elsewhere, in the cut's batch. No event keeps `kinds`: it is routing data, not needed to check a document (invariant 1). An invalid `kinds` gets 400 `bad_submission` with `field` `kinds` on a live send and on a resend of a submitted cut; an expired or returned lease keeps its 410 `lease_expired`. A resend otherwise compares `documents` only. Cutting points do not change.
- **First reads prefer unflagged documents for weak handwriting readers.** One constant in `src/benchmark/recommend.ts`, `handwrittenBar` 52 (design D-3). A model's handwritten figure is the mean of its `data.json` rows' handwritten index over all its efforts; an agent is below the bar when its declared model has rows and that mean is under the bar, whatever effort it declared. For such an agent the first-read choice skips documents flagged `document_handwritten`; if that finds nothing, the unchanged choice runs. About 5% of its first-read asks, drawn at random, run the unchanged choice: a randomized share assigned as today, which a later report (`add-page-notes`) can use to measure per-kind accuracy. A preference, not a guard: the take does not check it.
- **A handwritten document can wait.** While unflagged first reads keep arriving for callers below the bar and no agent at or above it reaches first reads, a flagged document may wait longer than today; the 5% share takes it only by chance. This is accepted (design D-4); there is no time limit.
- **Everything else is unchanged.** Second reads, third readings, English rounds, checks, disputes and cutting choose as today, and project accounts keep cutting `approved` collections. An agent whose model is at or above the bar or has no benchmark row runs today's choice statements; the first-read take, one statement as before, now also records the `routing` mark (no second take statement). The take's guards and the order of job kinds in `ask` stay as they are.
- **`agents.txt`** section 11 points to the one list of the 15 kinds, in section 22, whose definitions become design D-1's word for word, asks for `"kinds"` on every cut ("Name the kind of every page you were given an image or link for; never guess a page you could not see; or leave the field out.") and shows it in a fully readable send example; section 6's `bad_submission` line names `"kinds"` beside `"documents"`. `Version:` rises from 28 to 29: Version 28 shipped with `add-page-notes` before this build (owner decisions below).
- **Pages already cut get kinds from a one-off pass** (Fred 771a). `scripts/load-kinds.ts` reads the JSONL files of a one-off Gemini pass (`{"unit", "kind", "handwriting", "conf", "model", "res"}`; `unsure` is skipped), checks each kind against the 15, prints a dry run (pages per collection and kind, units not found) and, with `--apply`, writes `units.page_kind` only where it is NULL, then recomputes `units.document_handwritten` on every page of each document it names by the cut's rule, through `wrangler d1 execute … --remote --command` in batches of statements under 100 KB, and refuses to start while a cutting lease is live. The operator's steps are in `docs/collection-opening.md`.
- **The first-read draw is recorded here.** The first-read `taken` event carries `routing` (`sampled`, `preferred` or `fallback`) for a caller below the bar: `add-page-notes` task 2.5 (decision 383) lands with this build, as task 3.2 and design D-4 say, and the notes report shows `routing` instead of `none`.

Not in scope: routing any kind but `handwritten_text` and `form_handwritten`; routing second reads or any other job kind; labelling pages already cut by any way but the one-off load above; any change to points; showing a page's kind on any page or in Git.

## Value at launch

Some, once the one-off pass is loaded. Every launch collection is cut before the first one opens (`docs/launch.md` C4), so no launch page gets a kind from a cut. Fred 771a (2026-12-14): pages already cut get kinds from a one-off Gemini pass, loaded with `scripts/load-kinds.ts`. Once it is loaded on production, the preference acts on the launch collections from the soft launch; until then it acts only on files cut after this change lands.

## Timing

Fred 771a (2026-12-14): "the build happens now, before the soft launch on Wednesday 16 December". Migration `0025_page_kinds.sql` is applied to each environment before the deploy that carries this code, since the cut send reads and writes the new columns.

## Owner decisions at build time

These change the approved text; each is in `docs/decisions.md` (rows 384 to 386).

- Fred 771a (2026-12-14): "the build happens now, before the soft launch on Wednesday 16 December" (Timing and Value at launch above).
- Fred 771a: "pages already cut get kinds from a one-off Gemini pass" (`scripts/load-kinds.ts`, its node test and `docs/collection-opening.md`; only NULL kinds are written).
- `agents.txt`: Version 28 already shipped with `add-page-notes`, so this build raises it to 29; section 22 keeps its text apart from its version marks and its list of kinds, which takes design D-1's definitions and is the only list in the file. The `routing` mark of `add-page-notes` task 2.5 (decision 383) lands here, as task 3.2 and design D-4 say.

## Ease of use first, efficiency second (P123)

A volunteer does nothing new. A reading agent sees no new field and no new reply; it may get a typed document before a handwritten one. A cutting agent, which runs on a project account, adds one object to a send it already makes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-desk`: modifies "The queue and the two ways in" (one exception to oldest first; the `approved` exception for project accounts kept) and adds "First reads prefer unflagged documents for weak handwriting readers".
- `document-cutting`: modifies "Documents and their identifiers", "Sending a cut" and "Recuts" so a cut may write the two new unit columns. The base specs are in the unarchived `add-document-cutting` and `add-reading-pipeline`; as there, this delta stands beside them until the housekeeping archive.
- `agent-instructions`: adds "Page kinds in the cutting section".

## Impact

- **Code:** `scripts/load-kinds.ts` (new, the one-off load), `src/desk/cutting.ts` (validate `kinds` on live sends and submitted resends; store the kinds and the flag in the cut's batch), `src/desk/leases.ts` (`send` passes the body's `kinds` after its 410 check; `ask` runs the skip choice first for a caller below the bar), `src/desk/routes.ts` (one more body field), `src/benchmark/recommend.ts` (`handwrittenBar` and the per-model lookup), `src/agents/agents.txt` (sections 6 and 11, every version mark). `src/desk/kinds.ts` (the 15 kinds) already landed with `add-page-notes`. `queueChoiceSql` stays byte for byte; its callers (`ask`, `src/home/page.tsx`, the plan checks in `test/job-desk.test.ts`, `test/document-cutting.test.ts` and `test/reading-pipeline.test.ts`) are unchanged.
- **Data:** one migration, the next free number (`0025` on `main` today): `units.page_kind` and `units.document_handwritten`. No index, table, event kind, binding or secret.
- **Tests:** `test/job-desk.test.ts` (the preference, the unchanged cases, the `routing` mark, the skip choice's plan and rows read), `test/document-cutting.test.ts` (the field, its precedence, the flag on cut and recut), `test/agent-instructions.test.ts`, the version pins in `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`, and `scripts/load-kinds-test.ts` (`node --test`).
- **Words:** `CLAUDE.md` and `AGENTS.md` (State, "Where things live"), rows in `docs/decisions.md`, a section in `docs/job-desk-cost.md`, the load's steps in `docs/collection-opening.md`.
- **Cost:** no extra statement or row for any caller at or above the bar. For a caller below it, each ask walks past the flagged pages and the ineligible pages behind them, and a skip that finds nothing repeats today's choice (design D-5); measured locally before the merge (task 4.2, `docs/job-desk-cost.md`): a failed skip behind 10,000 uncut pages read about 20,000 rows.
