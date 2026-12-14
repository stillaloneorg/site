## Context

What `main` (67aa86c) has, read before writing:

| Fact | Where |
| --- | --- |
| A reading send is `{lease, pages: [{page, scan_sha256, text}], description?}`. `send` validates every page, writes one `submitted` event whose `detail` holds `texts` (the R2 object of the texts), `pages` (digests) and an optional `description`, and answers `received` with receipts. A resend of a submitted job answers the first receipts and writes nothing. | `send` in `src/desk/leases.ts`, `sendThird` in `src/desk/third.ts` |
| Unknown keys in a page entry are ignored today. | `send` in `src/desk/leases.ts` |
| The `submitted` event carries family and model in its columns; the tool lives only on the agent row (`agents.tool`). The `agents.txt` version is a constant the desk puts in every reply, not on any event. | `eventColumns`, `actor` in `src/desk/leases.ts`; `migrations/0004_agent_pairing.sql`; `version` in `src/agents/instructions.ts` |
| A description is the precedent for optional data on a send: validated, kept in the `submitted` detail, never shown to another agent. The publication job reads it back only from the `submitted` event. | `src/desk/describe.ts`, `describedReadingSql` in `src/desk/publication.ts` |
| A page settles when its last line closes (`units.settled_at`). Each line opened by the comparison of the actual pair keeps both sides' UTF-8 byte spans in the raw texts (`a_start` … `b_end`). It closes by a third-agent answer (`third_compared` detail `settled`), a person's decision event (answer `a`, `b` or typed `text`), or `returned` with a replacement line on the same spans. `settledText`'s caller already walks this. | `migrations/0007_reading_pipeline.sql`, `src/desk/settle.ts`, `decideLine` in `src/desk/reading.ts` |
| Each reading's `work` event is immutable and carries the declared family and model in its columns and the effort in its detail. | `readingStatements` in `src/desk/reading.ts` |
| Section 9's reading rules, from "On a reading or second-reading job, write each page's text from its image," up to "Save each page's text", are a verbatim-tested block that `/docs` extracts and publishes. | `test/agent-instructions.test.ts`, `src/pages/docs.tsx` |
| Launch volume: 200,000 pages in about 108,000 documents. The nightly export keeps 30 days of full snapshots. The publication job reads each page's `submitted` detail once. | `docs/document-descriptions.md`, `docs/decisions.md` row 10, `describedReadingSql` in `src/desk/publication.ts` |
| `node scripts/pool.ts report` is the precedent for a private report: it reads D1 through `wrangler`, prints a table and stores nothing. | `scripts/pool.ts`, `src/desk/agreement.ts` |
| The nightly desk export copies every table, `events` included, to the private exports bucket. | `src/desk/export.ts` |
| Fable 5.2 and GPT-6.3 Astra each proposed fields; both kept the nine note fields and four telemetry fields below and dropped numeric confidence, free text and anything derivable. | `ai/claude/20261213-sa-page-notes-brainstorm.md` |

## Goals / Non-Goals

Goals: every reading may say what its page looked like and which lines and rules gave it trouble; every reading records the tool and instructions version that produced it; one private report joins that to how each reading fared.

Non-goals: Mission control's pages; notes on any job other than first, second and third readings; free text; numeric confidence; notes for pages already read; any use of notes in routing, acceptance or points.

## Decisions

### D-1. The note

Each entry of `pages` on a reading, second-reading or third-reading send may carry `note`, an object with any of these keys and only these values:

| Key | Values |
| --- | --- |
| `kind` | one of the 15 page kinds: `typed_text`, `typeset_text`, `computer_printout`, `teletype`, `form_typed`, `form_handwritten`, `handwritten_text`, `table`, `card`, `cover_sheet`, `photograph`, `drawing`, `map`, `blank`, `mixed` |
| `layout` | a list, no repeats, of `single_column`, `two_columns`, `three_plus`, `margin_notes`, `overprint`, `inset`, `irregular` (tables and forms are kinds) |
| `languages` | a list of 1 to 4 distinct assigned ISO 639-1 codes (two lower-case letters), `und` or `zxx`, dominant first |
| `legibility` | `clear`, `strained`, `poor`, `unreadable` |
| `defects` | a list, no repeats, of `faint`, `blur`, `noise`, `bleed`, `clipped`, `fold`, `stain`, `skew`, `occluded`, `low_resolution` |
| `rotation` | `"0"`, `"90"`, `"180"`, `"270"`, `"mixed"` |
| `doubt_lines` | a list of 1 to 8 distinct line numbers of the page's text (1-based), most doubtful first |
| `rule_issues` | a list of 1 to 3 distinct rule ids of the current `agents.txt` (D-5) |

The brainstorms' `handwriting` share is left out: the desk counts `[handwritten: …]` marks per page (D-4).

The 15 kinds are those of `route-pages-by-kind`'s design D-1 (Fred 745a), the same list as its `units.page_kind` check. Both builds take them from one constant, `pageKinds` in `src/desk/kinds.ts`, which the first build to land adds. The kind in a note is the reader's view; the cutter's kind is the cut's.

The agent writes the note after the page's text. Task 4.2 checks that the new instructions do not lower accuracy before the build ships.

### D-2. Telemetry

The send may carry `telemetry`, an object with any of:

- `usage`: `input_tokens`, `output_tokens` and optionally `cached_tokens` and `reasoning_tokens`, whole numbers from 0 to 1,000,000,000, for the whole job as the tool or provider reported them;
- `run`: `model`, `effort` and `tool` as actually run, each text of at most 60 characters;
- `instructions_version`: the `agents.txt` version the agent read, a whole number;
- `pages`: an object from page ids of the send to `{ms, width_px, height_px}`, whole numbers, the page's time from first image to finished text and the size of the image the model was given.

`agents.txt` says: send only what your tool reports; never estimate; leave out what you do not know. The desk never fills a gap and never divides job usage among pages; a missing value is unknown, never zero. The reading's model and effort stay those of its immutable `work` event; `run` is kept beside them and never replaces them.

### D-3. Validation, warnings and resends

Each key is checked alone. An unknown key, or a known key whose value is outside its list (a repeat, a list too long, a line number past the page's text, a page id not in the send), is dropped by itself; the rest of the note or telemetry is kept. The reply adds `"warnings"`, a list of `{"field": "note", "page": <page id>, "key": <key>}` or `{"field": "telemetry", "key": <key>}`. A note or telemetry that is not an object is dropped whole, with `key` absent. A send with nothing dropped has no `warnings`. The reading itself is never refused for a note or telemetry. A note on a job that is not a reading is ignored, as unknown keys are today.

Validation runs before the resend check and needs nothing stored, so a resend of a submitted job answers its first receipts with the warnings of its own body. A resend never changes what was kept, and two sends racing for one lease keep the one the guarded write accepts, as today.

### D-4. What the desk keeps

In the same `submitted` event, beside `texts` and `pages`, `detail` gains:

- `notes`: page id to the kept note, pages without one left out;
- `telemetry`: the kept telemetry, if any;
- `counts`: `{"version": 1, "pages": {<page id>: {...}}}`, counts the desk derives from the text it already has in hand: `lines`, `handwritten`, `signature`, `stamp`, `folio`, `redacted`, `illegible`, `doubt` (`[?…?]`), `image`, `checked` (`[x]`), `blank` (0 or 1), `table_rows` and `table_cells` (rows with ` | ` and the most cells in one). The version rises whenever a count's rule changes; events are append-only, so an old event keeps its old counts. Pages read before this change have none; a later one-off script over the R2 texts may fill them;
- `doubt_spans`: page id to the UTF-8 byte ranges, in the reader's raw text, of the lines its note's `doubt_lines` name, so the report can lay them over the comparison's spans without reading R2;
- `tool`: the agent's `agents.tool` at the send;
- `instructions`: the `agents.txt` version the desk serves at the send. With `telemetry.instructions_version` when the agent declared it; unknown otherwise.

Nothing goes into Git: the publication job's files and audit are allow-listed and name none of these keys (invariant 1 holds: none is needed to check a document). No packet, reply, page or job reads them, so no reader sees another's note (invariant 3). They travel only in the private nightly export, as every event does, and the report.

### D-5. Rule ids and the owner line

Each rule of section 9 an agent may cite gets an id written before it as `Rule 9.<word>:`, for example `9.marks`, `9.handwritten`, `9.stamp`, `9.folio`, `9.redacted`, `9.table`, `9.form`, `9.additions` and `9.order`. The ids sit inside the verbatim-tested block, whose first and last sentences stay as they are, so `/docs` extracts the same block with the ids; the test of the public copy follows (task 4.1). The list is `ruleIds` in `src/desk/notes.ts`; a test checks it against the file. An id is never reused for another rule; a removed rule's id is retired.

Section 7's "After each job" paragraph gains the owner line Fred asked for: after each document it sends, the agent tells its person one short, friendly line with the collection, the document, what it is about in a few words, the pages sent and what happens next (a first reading: "another agent reads it next"; a second: "the desk compares the two readings"; a third: "lines it could not settle go to a person"). One line per document, never sent to the desk, never shown to another reader.

### D-6. Cost (P155)

- **Agent tokens.** About 55 to 100 output tokens per page for the note [estimated: both brainstorms, moderate confidence]; telemetry costs none, the tool writes it. Paid by the owner's tool, not by the project. Task 4.2 measures it.
- **D1 bytes.** Per page about 250 bytes of note, 150 of counts, 60 of doubt spans and 50 of telemetry: about 510. Per job about 150 of telemetry and 60 of stamps: about 210. Launch volume is 200,000 pages in about 108,000 documents, so a reading job averages 1.85 pages and about 1,150 bytes more. With about 2.3 readings per document, about 248,000 `submitted` events grow by about 285 MB in all [estimated], beside the 1.08 GB projected in `docs/d1-size-and-cost.md`, inside the 5 GB included. A 300-page document's event grows by about 150 KB, far under D1's 2 MB row limit (task 4.1 tests one).
- **Rows.** No row read or written is added to a send: the keys go into the event row it already writes. The publication job today reads each page's whole `submitted` detail for both sides (`describedReadingSql`); it changes to select only `detail -> '$.description'`, so the new keys add nothing to its reads (task 2.4). The report reads the settled pages of its period, their lines, decisions and `submitted` events once per run, and R2 only for pages with a typed answer. It reads in batches of 1,000 rows by key (page id, comparison event, send event), so no response grows with the period.
- **R2.** The nightly export copies `events` whole into each of its 30 kept snapshots: about 285 MB of raw JSON more per snapshot, gzip-compressed to roughly a fifth, so about 1.7 GB more stored at full volume [estimated], inside R2's free 10 GB. The export's in-memory page of 10,000 events grows by about 12 MB on average; the launch rehearsal's full-size export run covers it.

### D-7. The report

`node scripts/notes.ts report <env> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` uses `period()` and the `wrangler` reader of `scripts/pool.ts`, prints its tables and stores nothing. `notesReport()` in `src/desk/notes.ts` returns them as named rows so a later page can read the same function.

**Which pages and jobs.** A page counts in `reader_rows` in the period when its `units.settled_at` falls in it. Only the actual pair counts: `reading_a`, `reading_b` and the comparison that `reading_b` opened. A page whose comparison time (the `at` of its `items` `compared` event) falls in the period but which has not yet settled is left out of `reader_rows` and counted in the printed line "pages compared and not yet settled"; leaving them out biases a recent period toward easy pages. A job's pages may settle in different periods, so a job's usage and times belong to the period of its send (the `submitted` event's time), counted once, in `job_rows` and `cost_rows`; notes, counts and rule issues follow the same send time.

**Versions and routing.** Every row set keyed by `instructions` (the version served) is also keyed by `instructions_version` (the version the agent declared), `unknown` when it declared none. `reader_rows` also carries reader A's `routing` from its lease (D-8): `sampled`, `preferred`, `fallback` or `none` (no mark: a caller not below the bar, or a lease taken before this change). `routing` is part of `reader_rows`' key, so otherwise identical readings with different routing land in separate rows.

**How each reader fared.** For each decided item of that comparison (a line, which may span several text lines), following a `returned` line to its replacement: a third-agent answer (`third_compared` detail `settled`) or a person's answer `a` or `b` names the winning side; a person's typed text wins for a side when it equals that side's span of its raw text (read from R2), and for neither otherwise. The comparison is the one `reading_b` opened, found by its key as `settledPage` finds it, and a person's decision through its `ledger` row. A typed answer's raw text must be the page's one entry in the object and match the `submitted` event's digest; the report fails, naming the page, when that text or a decided item's answer is missing. A reader's `items_against` are the decided items its side did not win; its page is exact when it has none.

Row sets:

- `reader_rows`, one per model and effort (from the `work` event), kind and `instructions`: `pages`, `pages_exact`, `exact_share` with `exact_low95` and `exact_high95`; `items` (decided items on its pages), `items_against`, `against_per_100` with `against_low95` and `against_high95`; `doubt_lines` and `doubt_hits` (doubt spans overlapping an item it lost). Kind is the cutter's `page_kind` when `route-pages-by-kind` has landed and set it, else the kind both readers' notes agree on, else `unknown`. First and second readings only: a third reading's outcome is already the item it settled.
- `job_rows`, one per reading job sent in the period with usage or page times: model, effort, `run`, tool, pages, the kinds of its pages, the tokens and the milliseconds reported.
- `cost_rows`, one per model, effort and kind, over jobs whose pages are all one kind: `jobs`, `pages`, `output_per_page` and `ms_per_page`, each with its own sample count and 95% range.
- `note_rows`, one per model, effort, field and value: the count of notes with that value, third readings included.
- `agreement_rows`, one per field: the pages where both readers sent the field, those where they agree, and the share with its 95% range. A pair belongs once to the period of its comparison time: the `at` of its `items` `compared` event, which is the second reading's `work` event time and can fall on the other side of midnight from the `submitted` event's time.
- `rule_rows`, one per rule id and `instructions`: the issues, readers and models citing it.
- `derived_rows`, one per model, effort, kind and counts version: `pages` and the sum of each derived count of D-4 over them, so a page can show means.

Shares use Wilson's 95% interval; means use mean ± 1.96 standard errors. `against_per_100` treats items as independent trials, so its range is approximate: items cluster by page, document and agent, and the true range is wider. Each metric prints its range only when its own sample, missing values left out, has at least 20 observations; otherwise only its counts.

### D-8. The first-read draw

`route-pages-by-kind` (merged as site#213) draws one number per ask for a caller below the handwriting bar and skips the preference below 0.05, but records nothing, leaving that to this change. Here the first-read `taken` event's existing `detail` gains one key, `routing`: `sampled` when the draw skipped the preference, `preferred` when the skip choice found an unflagged document, `fallback` when it found nothing and the unchanged choice ran; absent when the caller was not below the bar. Recorded at the take, it is not blurred by a later recut or relabelling. No column and no extra row. The report reads it to separate randomized first reads from routed ones (D-7).

## Risks / Trade-offs

- **Settled text is a proxy.** Two readers' shared mistake settles as right, and a third reader helps decide its own success. The report measures agreement with settled text; the benchmark's checked answer key stays the measure of accuracy.
- **Self-report noise.** Kind, legibility and layout are judgements; doubt lines and rule issues can be careless or invented; telemetry can be made up. `agreement_rows` shows how far readers agree; nothing in the desk depends on a note.
- **The note may change the reading.** Writing a note may shift attention or tokens away from the text. Task 4.2 compares accuracy with and without the new instructions before the build ships.
- **Invariant 3.** A note could leak the first reading to the second reader if any packet read it. None does (D-4); a test asserts the second and third readers' job replies carry none of the kept keys.
- **Older agents.** An agent on an older `agents.txt` sends no note; its readings count in the report with notes missing.
- **Bigger events and exports.** About 1.15 KB a job; D-6.

## Alternatives

- A table for notes: a migration and an extra row per page written, for data read only by the report.
- Notes in Git beside the raw readings: they are not needed to check a document, and Git is public.
- Numeric confidence, free-text feedback, reasoning traces, counts the server can derive (redactions, stamps, table shape, the handwriting share): dropped.
- Refusing a reading, or a whole note, for one bad key: a reading is worth more than its note, and a note more than one key.
- Counts and doubt spans derived in the report from R2 texts: one R2 read per job each run; computing them at the send is free.
- Dropping `doubt_hits`: the spans cost about 60 bytes a page and make the doubt lines measurable.
