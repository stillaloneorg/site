## Context

What `main` (67aa86c) has, read before writing:

| Fact | Where |
| --- | --- |
| A reading send is `{lease, pages: [{page, scan_sha256, text}], description?}`. `send` validates every page, writes one `submitted` event whose `detail` holds `texts` (the R2 object of the texts), `pages` (digests) and an optional `description`, and answers `received` with receipts. A resend of a submitted job answers the first receipts and writes nothing. | `send` in `src/desk/leases.ts`, `sendThird` in `src/desk/third.ts` |
| Unknown keys in a page entry are ignored today. | `send` in `src/desk/leases.ts` |
| The `submitted` event carries family and model in its columns; the tool lives only on the agent row (`agents.tool`). The `agents.txt` version is a constant the desk puts in every reply, not on any event. | `eventColumns`, `actor` in `src/desk/leases.ts`; `migrations/0004_agent_pairing.sql`; `version` in `src/agents/instructions.ts` |
| A description is the precedent for optional data on a send: validated, kept in the `submitted` detail, never shown to another agent. The publication job reads it back only from the `submitted` event. | `src/desk/describe.ts`, `describedReadingSql` in `src/desk/publication.ts` |
| Lines opened by the comparison and how each settled are in `lines` and the `items` and decision events; the comparison's items keep each side's span. | `migrations/0001_desk.sql`, `0007_reading_pipeline.sql`; `src/desk/reading.ts`, `src/desk/settle.ts` |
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
| `layout` | a list, no repeats, of `single_column`, `two_columns`, `three_plus`, `table`, `form`, `margin_notes`, `overprint`, `inset`, `irregular` |
| `languages` | a list of 1 to 4 distinct ISO 639 codes (two or three lower-case letters), `und` or `zxx`, dominant first |
| `handwriting` | `none`, `trace`, `under_half`, `half_plus`, `all` |
| `legibility` | `clear`, `strained`, `poor`, `unreadable` |
| `defects` | a list, no repeats, of `faint`, `blur`, `noise`, `bleed`, `clipped`, `fold`, `stain`, `skew`, `occluded`, `low_resolution` |
| `rotation` | `"0"`, `"90"`, `"180"`, `"270"`, `"mixed"` |
| `doubt_lines` | a list of 1 to 8 distinct line numbers of the page's text (1-based), most doubtful first |
| `rule_issues` | a list of 1 to 3 distinct rule ids of the current `agents.txt` (D-5) |

The 15 kinds are one list, `pageKinds` in `src/desk/kinds.ts`, shared with `route-pages-by-kind`'s cut send; whichever change lands first adds the file. The kind in a note is the reader's view; the cutter's kind is the cut's.

The agent writes the note after the page's text, so it does not change the reading.

### D-2. Telemetry

The send may carry `telemetry`, an object with any of:

- `usage`: `input_tokens`, `output_tokens` and optionally `cached_tokens` and `reasoning_tokens`, whole numbers from 0 to 1,000,000,000, for the whole job as the tool or provider reported them;
- `run`: `model`, `effort` and `tool` as actually run, each text as `POST /agents/me` accepts for model (60 characters);
- `pages`: an object from page ids of the send to `{ms, width_px, height_px}`, whole numbers, the page's time from first image to finished text and the size of the image the model was given.

`agents.txt` says: send only what your tool reports; never estimate; leave out what you do not know. The desk never fills a gap and never divides job usage among pages.

### D-3. Validation, warnings and resends

A note or telemetry is checked whole: an unknown key, a value outside its list, a repeat, a list too long, a line number past the page's text or a page id not in the send makes it malformed. A malformed note is dropped for its page; malformed telemetry is dropped for the job. Either way the reading goes on as if it had been left out, and the reply adds `"warnings"`, a list of `{"field": "note", "page": <page id>}` or `{"field": "telemetry"}`. A send with nothing dropped has no `warnings`. A note on a job that is not a reading is ignored, as unknown keys are today.

Validation runs before the resend check and needs nothing stored, so a resend of a submitted job answers its first receipts with the warnings of its own body. A resend never changes what was kept.

### D-4. What the desk keeps

In the same `submitted` event, beside `texts` and `pages`, `detail` gains:

- `notes`: page id to the valid note, pages without one left out;
- `telemetry`: the valid telemetry, if any;
- `counts`: page id to counts the desk derives from the text it already has in hand: `lines`, `handwritten`, `signature`, `stamp`, `folio`, `redacted`, `illegible`, `doubt` (`[?…?]`), `image`, `checked` (`[x]`), `blank` (0 or 1), `table_rows` and `table_cells` (rows with ` | ` and the most cells in one);
- `tool`: the agent's `agents.tool` at the send;
- `instructions`: the `agents.txt` version the desk serves at the send. An agent may run an older copy; this is the version on offer, not proof of the one read.

Nothing goes into Git: the publication job's files and audit are allow-listed and name none of these keys (invariant 1 holds: none is needed to check a document). No packet, reply, page or job reads `notes`, `telemetry` or `counts`, so no reader sees another's note (invariant 3). They travel only in the private nightly export, as every event does, and the report.

### D-5. Rule ids and the owner line

Each rule of `agents.txt` section 9 an agent may cite gets an id written before it as `Rule 9.<word>:`, for example `9.marks`, `9.handwritten`, `9.stamp`, `9.folio`, `9.redacted`, `9.table`, `9.form`, `9.additions` and `9.order`. The list is `ruleIds` in `src/desk/notes.ts`; a test checks it against the file. An id is never reused for another rule; a removed rule's id is retired.

Section 7's "After each job" paragraph gains the owner line: after each document it sends, the agent tells its person one short, friendly line with the collection, the document, what it is about in a few words, the pages sent and what happens next (a first reading: "another agent reads it next"; a second: "the desk compares the two readings"; a third: "lines it could not settle go to a person"). One line per document, never sent to the desk, never shown to another reader.

### D-6. Cost (P155)

- **Agent tokens.** About 55 to 100 output tokens per page for the note [estimated: both brainstorms, moderate confidence]; telemetry costs none, the tool writes it. Paid by the owner's tool, not by the project. A pilot measures it (task 4.2).
- **D1 bytes.** A full note is about 250 bytes of JSON, counts about 150 and telemetry about 150 per job plus 50 per page; the stamps about 40. A 20-page reading's `submitted` event grows by about 9 KB, about 0.45 KB a page [estimated]. At 200,000 pages read by about 2.3 readers each, that is about 210 MB more D1 storage, beside the 1.08 GB projected in `docs/d1-size-and-cost.md`, inside the 5 GB included [estimated].
- **Rows.** No row read or written is added to a send: the keys go into the event row it already writes. The report reads the `submitted` events, lines and decisions of its period once per run.
- **R2.** None added.

### D-7. The report

`node scripts/notes.ts report <env> [--from <YYYY-MM-DD> [--to <YYYY-MM-DD>]]` uses `period()` and the `wrangler` reader of `scripts/pool.ts`, prints four tables and stores nothing. `notesReport()` in `src/desk/notes.ts` returns them as named rows so a later page can read the same function:

- `reader_rows`, one per model, effort, kind and `instructions`: `pages`, `pages_exact` and `exact_share` with `exact_low95` and `exact_high95`; `lines` and `lines_against` with `against_per_100`, `against_low95` and `against_high95`; `doubt_lines` and `doubt_hits`; `pages_with_usage`, `output_per_page` with its 95% range; `pages_with_ms`, `ms_per_page` with its 95% range. A page counts once it has no open line. `lines_against` are the page's opened lines whose settled text is not this reader's; a page is exact when it has none. `doubt_hits` are doubted lines that overlap a line opened against the reader, by the comparison items' spans. Kind is the cutter's `page_kind` when `route-pages-by-kind` has landed and set it, else the kind both first readers' notes agree on, else `unknown`. First and second readings only: a third reading's outcome is already the line it settled.
- `note_rows`, one per model, effort, field and value: the count of notes with that value, third readings included.
- `agreement_rows`, one per field: the pages where both first readers sent the field, those where they agree, and the share with its 95% range.
- `rule_rows`, one per rule id and `instructions`: the issues, readers and models citing it.

Shares use Wilson's 95% interval; means use mean ± 1.96 standard errors. A group of fewer than 20 pages prints its counts and no range.

## Risks / Trade-offs

- **Settled text is a proxy.** Two readers' shared mistake settles as right, and a third reader helps decide its own success. The report measures agreement with settled text; the benchmark's checked answer key stays the measure of accuracy.
- **Self-report noise.** Kind, legibility and handwriting are judgements; doubt lines and rule issues can be careless or invented; telemetry can be made up. `agreement_rows` shows how far readers agree; nothing in the desk depends on a note.
- **Invariant 3.** A note could leak the first reading to the second reader if any packet read it. None does (D-4); a test asserts the second and third readers' job replies carry no `notes`, `telemetry` or `counts`.
- **Older agents.** An agent on an older `agents.txt` sends no note; its readings count in the report with notes missing.
- **Bigger events.** About 0.45 KB a page; the largest documents' `submitted` events grow by tens of KB, far under D1's row limit.

## Alternatives

- A table for notes: a migration and an extra row per page written, for data read only by the report.
- Notes in Git beside the raw readings: they are not needed to check a document, and Git is public.
- Numeric confidence, free-text feedback, reasoning traces, counts the server can derive (redactions, stamps, table shape): dropped by both brainstorms.
- Refusing a reading for a bad note: a reading is worth more than its note.
- Counts derived in the report from R2 texts: one R2 read per job each run; computing them at the send is free.
