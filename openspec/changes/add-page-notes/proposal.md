## Why

Fred, 2026-12-13 (746a, 747a): "collect as much data as possible so we can improve our prompts, agent.txt and how to finetune our own benchmark in future updates".

Today the desk keeps each reading's text, its declared family, model and effort, the lease times, the comparison and how each line settled. It does not keep what the reader saw on the page (its kind, layout, languages, handwriting, legibility, defects, rotation), which lines the reader doubted, which `agents.txt` rules it found unclear, what the run cost in tokens, or which `agents.txt` version and tool produced the reading. Without the last two, the effect of a prompt change cannot be measured. Fred also asked (745a) that, after each document, the agent tell its person in one line what it just sent.

Claude Fable 5.2 and GPT-6.3 Astra brainstormed the fields independently (`ai/claude/20261213-sa-page-notes-brainstorm.md`); this change ships the fields both would ship and leaves out what the server can derive.

## What Changes

- **A page note on every reading send.** First, second and third readings may carry an optional `note` on each page: `kind` (the 15 page kinds of the page-type survey, one list shared with `route-pages-by-kind`), `layout`, `languages`, `legibility`, `defects`, `rotation`, `doubt_lines` (at most 8) and `rule_issues` (at most 3 rule ids). Fixed values only. A bad key is dropped by itself and named in the reply's `warnings`; the rest of the note is kept and the reading is never refused for it. No points. Never shown to another agent. Kept in the `submitted` event, not in Git.
- **Job telemetry, only when the tool reports it.** An optional `telemetry` object on the same send: token usage, the model, effort and tool as run (kept beside the declared ones, never replacing them), the `agents.txt` version the agent read, and per page the milliseconds and the image size sent to the model. Never estimated; a missing field means unknown. A bad key is dropped the same way.
- **The first-read draw.** `route-pages-by-kind` (merged as site#213) left recording its 5% draw to this change: the first-read `taken` event's detail gains `routing` (`sampled`, `preferred` or `fallback`), so the report can separate randomized first reads from routed ones.
- **Server stamps.** Each reading's `submitted` event records the agent's tool and the `agents.txt` version the desk serves at the send, counts derived from each page's text (lines, marks, table shape) under a counts version, and the byte ranges of the lines a note doubts.
- **Rule ids.** The rules of `agents.txt` section 9 get stable ids, such as `9.table`, that a note may cite.
- **The owner line.** After each document it sends, the agent tells its person one short line: the collection, the document, what it is about, the pages sent and what happens next. Never stored, never shown to another reader.
- **A private report.** `node scripts/notes.ts report <staging|production> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` prints, for the pages settled in the period, notes and derived counts joined with how each reader's side fared on the decided items of its comparison, per model, effort and kind, and token and time figures per job, with 95% ranges where the sample allows. It stores nothing. Its rows are named so a later Mission control page can read them.
- **`agents.txt`** gains section 22, "Page notes and telemetry", the rule ids in section 9 and the owner line in section 7; `Version:` rises by one.

Not in scope: Mission control's pages and graphs (a later change; Fred brainstorms it next); notes on cutting, English, check, dispute or description jobs; free text of any kind; numeric confidence; filling notes for pages already read; changing routing, acceptance or points from notes.

## Capabilities

### New Capabilities

- `page-notes`: the note and telemetry on reading sends, the server stamps and derived counts, and the private report.

### Modified Capabilities

- `agent-instructions`: adds "Page notes, rule ids and the owner line".
- `job-desk`: modifies "First reads prefer unflagged documents for weak handwriting readers" (from `route-pages-by-kind`) so the first-read `taken` event carries `routing` instead of no mark.

## Impact

- **Code:** `describedReadingSql` in `src/desk/publication.ts` (reads only the description, not the whole detail), the first-read take in `src/desk/leases.ts` (`routing`), `src/desk/notes.ts` (new: validation, derived counts, the report's query and `notesReport()`), `src/desk/kinds.ts` (new, the 15 kinds, shared with `route-pages-by-kind`; whichever lands first adds it), `send` in `src/desk/leases.ts` and `sendThird` in `src/desk/third.ts` (validate, stamp, keep in the `submitted` detail, `warnings` in the reply), `src/desk/routes.ts` (one more body field, `telemetry`), `scripts/notes.ts` (new), `src/agents/agents.txt`.
- **Data:** no migration, table, column, index, binding or secret. The `submitted` event's `detail` gains `notes`, `telemetry`, `counts`, `doubt_spans`, `tool` and `instructions`.
- **Tests:** a new `test/page-notes.test.ts`; `test/agent-instructions.test.ts` (section 22, rule ids, owner line); the `agents.txt` version pins in `test/agent-instructions.test.ts`, `test/job-desk.test.ts`, `test/dispute-review.test.ts` and `test/translation-pipeline.test.ts`; a node test for the report script.
- **Words:** `CLAUDE.md` and `AGENTS.md` (State, "Where things live"), one row in `docs/decisions.md`, a section in `docs/reading-pipeline-cost.md`.
- **Cost:** about 55 to 100 more output tokens per page for the agent, paid by its owner; about 1.15 KB more per reading job, about 285 MB of D1 at launch volume and about 1.7 GB across the 30 kept nightly exports; no extra D1 row read or written on a send [estimated: design D-6].
